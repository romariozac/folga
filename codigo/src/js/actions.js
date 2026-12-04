// Operações sobre o estado: lançar, editar, cartão e fatura, saldo, planejamento, categorias, exportar e importar.
import { ctx, today } from './ctx.js';
import * as U from './util.js';
import * as M from './model.js';
import { store } from './store.js';
import { goesToCard } from './importer.js';

const S = () => ctx.S;

// ---------- lançamentos ----------
/**
 * Lança uma entrada ou saída. Compra no cartão (card): conta quando a fatura é paga, então o lançamento fica no
 * vencimento da fatura (ou no dia em que ela foi paga), com a data da compra em buy.
 */
export function addTx({ v, k, c, d = today(), n = '', card = null }) {
  const st = S();
  const cardObj = card && k === 'despesa' ? M.cardById(st, card) : null;
  const buy = d;
  let fat = null;
  if (cardObj) {
    fat = M.dueFor(cardObj, buy);
    const rec = M.fatPaidRec(st, cardObj.id, fat);
    d = rec ? rec.d : fat;
  }
  const m = U.mkOf(d);
  const t = { id: U.uid(), d, v: Math.round(v), k, c, t: Date.now() };
  if (n && n.trim()) t.n = n.trim().slice(0, 80);
  if (cardObj) Object.assign(t, { card: cardObj.id, buy, fat });
  (st.months[m] ||= { updatedAt: 0, tx: [] }).tx.push(t);
  store.save(['m-' + m]);
  return { t, m };
}

export function findTx(m, id) {
  const b = S().months[m];
  return b ? b.tx.find((t) => t.id === id) : null;
}

export function removeTx(m, id) {
  const b = S().months[m];
  if (!b) return null;
  const i = b.tx.findIndex((t) => t.id === id);
  if (i < 0) return null;
  const [t] = b.tx.splice(i, 1);
  store.save(['m-' + m]);
  return t;
}

/** Devolve um lançamento tirado (desfazer). */
export function restoreTx(t) {
  const m = U.mkOf(t.d);
  (S().months[m] ||= { updatedAt: 0, tx: [] }).tx.push(t);
  store.save(['m-' + m]);
}

/**
 * Muda um lançamento (valor, descrição, data, categoria, tipo, cartão). Compra no cartão: a data do formulário é a da
 * compra; o lançamento vai para o vencimento da fatura dela (ou para o dia do pagamento, se já foi paga). Deixou de ser
 * no cartão: volta para a data da compra. Devolve o mês em que ele ficou.
 */
export function updateTx(m, id, patch) {
  const st = S();
  const b = st.months[m];
  const t = b && b.tx.find((x) => x.id === id);
  if (!t) return m;
  const { card, ...rest } = patch;
  const prevCard = t.card;
  const prevBuy = t.buy;
  Object.assign(t, rest);
  if (!t.n) delete t.n;
  const cardObj = card ? M.cardById(st, card) : card === undefined && t.card ? M.cardById(st, t.card) || { id: t.card } : null;
  if (cardObj && t.k === 'despesa') {
    const buy = rest.d || prevBuy || t.d;
    t.card = cardObj.id;
    t.buy = buy;
    if (!t.fat || prevCard !== cardObj.id || prevBuy !== buy) t.fat = cardObj.close ? M.dueFor(cardObj, buy) : t.fat || buy;
    const rec = M.fatPaidRec(st, t.card, t.fat);
    t.d = rec ? rec.d : t.fat;
  } else if (prevCard && (card !== undefined || t.k !== 'despesa')) {
    t.d = rest.d || prevBuy || t.d;
    for (const k of ['card', 'buy', 'fat', 'rot', 'from']) delete t[k];
  }
  const nm = U.mkOf(t.d);
  const keys = ['m-' + m];
  if (nm !== m) {
    b.tx = b.tx.filter((x) => x.id !== id);
    (st.months[nm] ||= { updatedAt: 0, tx: [] }).tx.push(t);
    keys.push('m-' + nm);
  }
  store.save(keys);
  return nm;
}

// ---------- saldo ----------
/** Ajusta o saldo inicial para o saldo do app ficar igual ao do banco (value). */
export function setSaldo(value) {
  const st = S();
  st.core.settings.balanceStart = (st.core.settings.balanceStart || 0) + Math.round(value) - M.saldo(st);
  store.save(['core']);
}

export function setBalanceStart(v) {
  S().core.settings.balanceStart = Math.round(v) || 0;
  store.save(['core']);
}

export function markOnboarded() {
  S().core.settings.onboarded = true;
  store.save(['core']);
}

// ---------- cartão de crédito: cartões e faturas ----------
/** Cria ou atualiza um cartão: { id?, name, close, due }. */
export function saveCard({ id = null, name, close, due }) {
  const core = S().core;
  core.cards ||= [];
  const c = { id: id || 'k_' + U.uid(), name: String(name || 'Cartão').trim().slice(0, 30) || 'Cartão', close: U.clamp(+close || 1, 1, 31), due: U.clamp(+due || 1, 1, 31) };
  const i = core.cards.findIndex((x) => x.id === c.id);
  if (i >= 0) core.cards[i] = c;
  else core.cards.push(c);
  store.save(['core']);
  return c;
}

/** Tira o cartão da lista (as compras dele continuam, com as faturas delas). */
export function removeCard(id) {
  const core = S().core;
  core.cards = (core.cards || []).filter((c) => c.id !== id);
  store.save(['core']);
}

/** Muda a data de um lançamento (e o mês). */
function moveTx(t, fromMk, d, keys) {
  const st = S();
  t.d = d;
  const nm = U.mkOf(d);
  keys.add('m-' + fromMk);
  if (nm === fromMk) return;
  st.months[fromMk].tx = st.months[fromMk].tx.filter((x) => x !== t);
  (st.months[nm] ||= { updatedAt: 0, tx: [] }).tx.push(t);
  keys.add('m-' + nm);
}

/**
 * Paguei a fatura (cartão, vencimento): as compras dela passam a ter saído no dia do pagamento. Pagou menos (rest): o
 * que faltou vai para a próxima fatura (rotativo, com juros no banco): sai desta e entra na seguinte. Devolve a fatura
 * (ou null).
 */
export function payFatura(cardId, fat, v, d = today(), rest = true) {
  const st = S();
  const key = M.fatKey(cardId, fat);
  const f = M.faturaIndex(st).find((x) => x.key === key);
  if (!f) return null;
  (st.core.fatPaid ||= {})[key] = { d, v: Math.round(v) };
  const keys = new Set(['core']);
  for (const { t, mk } of f.txs) moveTx(t, mk, d, keys);
  const left = f.total - Math.round(v);
  if (rest && left >= 100) {
    const card = M.cardById(st, cardId);
    const nf = M.nextDue(card, fat);
    const nrec = M.fatPaidRec(st, cardId, nf);
    const now = Date.now();
    const out = { id: U.uid() + 'o', d, v: -left, k: 'despesa', c: 'cartao', n: `Resto para a fatura de ${U.monthShort(nf)} (rotativo)`, card: cardId, fat, rot: 'out', t: now };
    const inn = { id: U.uid() + 'i', d: nrec ? nrec.d : nf, v: left, k: 'despesa', c: 'cartao', n: `Resto da fatura de ${U.monthShort(fat)} (rotativo)`, card: cardId, fat: nf, buy: d, rot: 'in', from: fat, t: now };
    for (const t of [out, inn]) {
      const m = U.mkOf(t.d);
      (st.months[m] ||= { updatedAt: 0, tx: [] }).tx.push(t);
      keys.add('m-' + m);
    }
  }
  store.save([...keys]);
  return f;
}

/** Desmarca o pagamento da fatura: as compras voltam para o vencimento e o resto mandado para a próxima sai. Devolve o que refaz. */
export function unpayFatura(cardId, fat) {
  const st = S();
  const key = M.fatKey(cardId, fat);
  const rec = (st.core.fatPaid || {})[key] || null;
  if (st.core.fatPaid) delete st.core.fatPaid[key];
  const keys = new Set(['core']);
  let hadRest = false;
  for (const mk of Object.keys(st.months)) {
    const b = st.months[mk];
    const keep = b.tx.filter((t) => !(t.card === cardId && ((t.rot === 'out' && t.fat === fat) || (t.rot === 'in' && t.from === fat))));
    if (keep.length !== b.tx.length) {
      hadRest = true;
      b.tx = keep;
      keys.add('m-' + mk);
    }
  }
  for (const mk of Object.keys(st.months)) for (const t of [...st.months[mk].tx]) if (t.card === cardId && t.fat === fat) moveTx(t, mk, fat, keys);
  store.save([...keys]);
  return rec ? { cardId, fat, d: rec.d, v: rec.v, rest: hadRest } : null;
}

// ---------- planejamento ----------
export const lineById = (id) => S().core.plan.find((l) => l.id === id) || null;

export function saveLine(line) {
  const st = S();
  const i = st.core.plan.findIndex((l) => l.id === line.id);
  if (i >= 0) st.core.plan[i] = line;
  else st.core.plan.push(line);
  store.save(['core']);
}

/** Valor só no mês mk (0 = não tem neste mês). null volta ao valor de sempre. */
export function setLineMonth(id, mk, amount) {
  const l = lineById(id);
  if (!l) return;
  const over = { ...(l.over || {}) };
  if (amount == null || amount === l.amount) delete over[mk];
  else over[mk] = Math.max(0, Math.round(amount));
  if (Object.keys(over).length) l.over = over;
  else delete l.over;
  store.save(['core']);
}

/**
 * Deste mês em diante: o item termina no mês anterior e um novo (com o que foi editado) começa em mk. Os valores só de
 * um mês depois de mk passam para o novo. Sem novo (edited null), o item só termina antes de mk. Devolve o novo.
 */
export function splitLine(id, edited, mk) {
  const st = S();
  const cur = lineById(id);
  if (!cur) return null;
  // o valor só de mk sai (é o que está sendo mudado); os de depois continuam valendo no novo
  const later = Object.fromEntries(Object.entries(cur.over || {}).filter(([m]) => m > mk));
  const before = Object.fromEntries(Object.entries(cur.over || {}).filter(([m]) => m < mk));
  if (Object.keys(before).length) cur.over = before;
  else delete cur.over;
  let neu = null;
  if (edited) {
    neu = { ...edited, id: U.uid(), start: mk };
    // parcelas: o novo fica com as que faltam e continua a contagem (parcela 3 de 10 segue 3 de 10)
    if (cur.rec === 'parcelas' && neu.rec === 'parcelas') {
      const done = U.monthDiff(cur.start, mk) + (cur.pfrom || 0);
      neu.count = Math.max(1, (neu.count || 1) - U.monthDiff(cur.start, mk));
      neu.pfrom = done;
    } else delete neu.pfrom;
    if (neu.end && neu.end < mk) delete neu.end;
    if (Object.keys(later).length) neu.over = later;
    else delete neu.over;
  }
  if (cur.rec === 'parcelas') cur.count = Math.max(1, U.monthDiff(cur.start, mk));
  else cur.end = U.addMonths(mk, -1);
  const i = st.core.plan.indexOf(cur);
  if (neu) st.core.plan.splice(i + 1, 0, neu);
  store.save(['core']);
  return neu;
}

export function deleteLine(id) {
  const st = S();
  const i = st.core.plan.findIndex((l) => l.id === id);
  if (i < 0) return null;
  const [l] = st.core.plan.splice(i, 1);
  store.save(['core']);
  return { l, i };
}

/** Desfaz: devolve o plano como estava (cópia guardada antes da mudança). */
export function restorePlan(snapshot) {
  S().core.plan = JSON.parse(snapshot);
  store.save(['core']);
}
export const planSnapshot = () => JSON.stringify(S().core.plan);

// ---------- exportações ----------
const csvNum = (c) => ((c || 0) / 100).toFixed(2).replace('.', ',');
const csvCell = (v) => (/[;"\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const toCSV = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');

export function backupJSON() {
  const st = S();
  return JSON.stringify({ app: 'folga', v: 1, exportedAt: new Date().toISOString(), core: st.core, months: st.months });
}

/**
 * Todos os lançamentos, em .csv. “No saldo”: o efeito de cada um no saldo (entra +, sai −), para a soma da coluna bater
 * com o saldo do app (mais o saldo inicial); compra no cartão de fatura ainda não paga ainda não saiu (0).
 */
export function lancamentosCSV() {
  const st = S();
  const dmy = (d) => d.split('-').reverse().join('/');
  const rows = [['Data', 'Tipo', 'Categoria', 'Descrição', 'Valor', 'No saldo', 'Cartão']];
  for (const mk of Object.keys(st.months).sort()) {
    for (const t of st.months[mk].tx.slice().sort((a, b) => a.d.localeCompare(b.d))) {
      const cash = M.cashed(st, t);
      const card = t.card ? M.cardById(st, t.card) : null;
      const cardTxt = t.card ? `${card ? card.name : 'cartão'}${t.buy ? ` · compra em ${dmy(t.buy)}` : ''} · fatura de ${dmy(t.fat)}${cash ? ' (paga)' : ' (a pagar)'}` : '';
      rows.push([dmy(t.d), M.signed(t) >= 0 ? 'Entrada' : 'Saída', M.catPath(st, t.c), t.n || '', csvNum(Math.abs(t.v)), csvNum(cash ? M.signed(t) : 0), cardTxt]);
    }
  }
  return toCSV(rows);
}

/** O planejamento de 12 meses a partir de fromMk, em .csv: cada item numa linha, os meses lado a lado. */
export function planejamentoCSV(fromMk) {
  const st = S();
  const months = Array.from({ length: 12 }, (_, i) => U.addMonths(fromMk, i));
  const calcs = months.map((mk) => M.planMonth(st, mk));
  const rows = [['', 'Item', ...months.map(U.monthShortYear)]];
  const part = (label, key) => {
    const ids = [];
    for (const c of calcs) for (const x of c[key]) if (!ids.includes(x.l.id)) ids.push(x.l.id);
    for (const id of ids) {
      const l = st.core.plan.find((x) => x.id === id);
      rows.push([label, l.name, ...calcs.map((c) => csvNum((c[key].find((x) => x.l.id === id) || { v: 0 }).v))]);
    }
  };
  part('A receber', 'receber');
  part('A gastar', 'gastar');
  rows.push([]);
  rows.push(['', 'Total a receber', ...calcs.map((c) => csvNum(c.totR))]);
  rows.push(['', 'Total a gastar', ...calcs.map((c) => csvNum(c.totG))]);
  rows.push(['', 'Sobra', ...calcs.map((c) => csvNum(c.sobra))]);
  return toCSV(rows);
}

// ---------- categorias ----------
export function toggleFav(id) {
  const s = S().core.settings;
  if (!Array.isArray(s.favs)) s.favs = [...M.DEFAULT_FAVS];
  if (s.favs.includes(id)) s.favs = s.favs.filter((x) => x !== id);
  else {
    if (s.favs.length >= M.MAX_FAVS) return false;
    s.favs.push(id);
  }
  store.save(['core']);
  return true;
}

export function addCustomCat({ name, emoji, kind, parent }) {
  const st = S();
  const c = { id: 'u_' + U.uid(), name: name.trim().slice(0, 40), emoji: (emoji || '').trim() || (parent ? M.catById(st, parent).emoji : '🏷️'), kind, custom: true };
  if (parent) c.parent = parent;
  st.core.cats.push(c);
  store.save(['core']);
  return c;
}

export function removeCustomCat(id) {
  const st = S();
  const c = st.core.cats.find((x) => x.id === id);
  if (!c || !c.custom) return;
  const to = c.parent || { despesa: 'outros', receita: 'outras_rec', invest: 'investir' }[c.kind];
  const ids = new Set([id, ...st.core.cats.filter((x) => x.parent === id).map((x) => x.id)]);
  st.core.cats = st.core.cats.filter((x) => !ids.has(x.id));
  const keys = ['core'];
  for (const mk in st.months) {
    let ch = false;
    for (const t of st.months[mk].tx)
      if (ids.has(t.c)) {
        t.c = to;
        ch = true;
      }
    if (ch) keys.push('m-' + mk);
  }
  for (const l of st.core.plan) if (ids.has(l.cat)) l.cat = to;
  for (const k of Object.keys(st.core.rules)) if (ids.has(st.core.rules[k])) delete st.core.rules[k];
  st.core.settings.favs = (st.core.settings.favs || []).filter((x) => !ids.has(x));
  store.save(keys);
}

export function forgetRule(key) {
  delete S().core.rules[key];
  store.save(['core']);
}

// ---------- importação ----------
/**
 * Lança o que foi importado. card = { id, due }: fatura do cartão (as compras ficam no vencimento dela, ou no dia em que
 * foi paga). replaceAcertos: acertos aproximados de versões antigas trocados pelos valores reais. dropWrong: compras
 * negadas pelo banco que tinham entrado numa leitura anterior. learn: categorias para lembrar.
 */
export function commitImport(items, { replaceAcertos = null, learn = [], dropWrong = [], card = null } = {}) {
  const st = S();
  const keys = new Set(['core']);
  const added = [];
  const removed = [];
  const prevRules = [];
  if (replaceAcertos && replaceAcertos.list.length) {
    for (const a of replaceAcertos.list) {
      const b = st.months[a.mk];
      if (!b) continue;
      for (const t of b.tx) if (t.id === a.id) removed.push({ mk: a.mk, t });
      b.tx = b.tx.filter((t) => t.id !== a.id);
      keys.add('m-' + a.mk);
    }
  }
  let dropped = 0;
  for (const w of dropWrong) {
    const b = st.months[w.mk];
    const t = b && b.tx.find((x) => x.id === w.id);
    if (!t) continue;
    b.tx = b.tx.filter((x) => x !== t);
    removed.push({ mk: w.mk, t });
    keys.add('m-' + w.mk);
    dropped++;
  }
  let count = 0;
  let out = 0;
  let inn = 0;
  let replaced = 0;
  for (const it of items) {
    if (it.status !== 'add' || !it.cat) continue;
    // marcação automática de versões antigas (pelo valor do plano): o lançamento do extrato fica no lugar dela
    if (it.replaces) {
      const b = st.months[it.replaces.mk];
      const old = b && b.tx.find((x) => x.id === it.replaces.id && x.auto);
      if (old) {
        b.tx = b.tx.filter((x) => x !== old);
        removed.push({ mk: it.replaces.mk, t: old });
        keys.add('m-' + it.replaces.mk);
        replaced++;
      }
    }
    const isCard = !!(card && it.kind === 'despesa');
    const cardRec = isCard ? M.fatPaidRec(st, card.id, card.due) : null;
    const cashD = isCard ? (cardRec ? cardRec.d : card.due) : it.date;
    const mk = U.mkOf(cashD);
    const t = { id: U.uid() + count, d: cashD, v: it.refund ? -it.amount : it.amount, k: it.kind, c: it.cat, n: it.desc, im: 1, fp: it.fp, t: Date.now() + count };
    if (isCard) Object.assign(t, { card: card.id, buy: it.date, fat: card.due });
    (st.months[mk] ||= { updatedAt: 0, tx: [] }).tx.push(t);
    added.push({ mk, id: t.id });
    keys.add('m-' + mk);
    count++;
    if (M.signed(t) >= 0) inn += M.signed(t);
    else out -= M.signed(t);
  }
  // fatura: a compra que já tinha sido lançada à mão sem o 💳 (como débito) passa a ser compra no cartão desta fatura,
  // como as importadas: com a data da compra do banco, sai do saldo quando a fatura for paga e a fatura do app fica
  // igual à do banco. A categoria e a descrição continuam as que você escolheu. Desfazer devolve como estava.
  const toCard = [];
  if (card)
    for (const it of items) {
      if (!goesToCard(it)) continue;
      const b = st.months[it.match.mk];
      const t = b && b.tx.find((x) => x.id === it.match.tx.id);
      if (!t || t.card || t.k !== 'despesa') continue;
      const rec = M.fatPaidRec(st, card.id, card.due);
      toCard.push({ mk: it.match.mk, id: t.id, before: { ...t } });
      Object.assign(t, { card: card.id, buy: it.moved ? t.d : it.date, fat: card.due });
      moveTx(t, it.match.mk, rec ? rec.d : card.due, keys);
    }
  // extrato da conta: o pagamento da fatura (que não conta como gasto, porque as compras já estão lançadas) confirma a
  // fatura do cartão que vence perto daquele dia: as compras dela passam a ter saído no dia do pagamento
  const fatsPaid = [];
  const pendAdded = [];
  const pendUsed = [];
  const near = (a, b) => Math.abs(U.daysBetween(a, b)) <= 7;
  if (!card)
    for (const it of items) {
      if (it.status !== 'ignore' || !/^Pagamento da fatura do cartão/.test(it.reason || '')) continue;
      const f = M.faturaIndex(st)
        .filter((x) => !x.paid && near(x.fat, it.date))
        .sort((a, b) => Math.abs(U.daysBetween(a.fat, it.date)) - Math.abs(U.daysBetween(b.fat, it.date)))[0];
      if (f) {
        payFatura(f.card, f.fat, it.amount, it.date, true);
        fatsPaid.push({ card: f.card, fat: f.fat });
      } else if (!(st.core.fatPend || []).some((p) => p.fp === it.fp)) {
        // a fatura ainda não está no app: guarda o pagamento para quando ela for importada
        const p = { id: U.uid() + 'f' + pendAdded.length, d: it.date, v: it.amount, fp: it.fp };
        (st.core.fatPend ||= []).push(p);
        pendAdded.push(p.id);
      }
      keys.add('core');
    }
  // fatura importada: se o extrato já tinha mostrado o pagamento dela, ela fica paga com ele
  if (card && (count || toCard.length) && !M.fatPaidRec(st, card.id, card.due)) {
    const p = (st.core.fatPend || []).filter((x) => near(x.d, card.due)).sort((a, b) => Math.abs(U.daysBetween(a.d, card.due)) - Math.abs(U.daysBetween(b.d, card.due)))[0];
    if (p) {
      st.core.fatPend = st.core.fatPend.filter((x) => x !== p);
      pendUsed.push(p);
      payFatura(card.id, card.due, p.v, p.d, true);
      fatsPaid.push({ card: card.id, fat: card.due });
      keys.add('core');
    }
  }
  for (const r of learn) {
    prevRules.push([r.key, st.core.rules[r.key]]);
    st.core.rules[r.key] = r.cat;
  }
  if (count || toCard.length) st.core.settings.lastImport = today();
  store.save([...keys]);
  return { count, out, inn, dropped, replaced, toCard: toCard.length, fatsPaid: fatsPaid.length, undo: { added, removed, prevRules, fatsPaid, pendAdded, pendUsed, toCard } };
}

/** Desfaz uma importação: tira os lançamentos que ela criou e devolve o que ela trocou, apagou ou aprendeu. */
export function undoImport(res) {
  const st = S();
  const u = res.undo;
  const keys = new Set(['core']);
  for (const f of u.fatsPaid || []) unpayFatura(f.card, f.fat);
  // compras lançadas à mão que tinham passado para o cartão: voltam como estavam (o pagamento da fatura pode tê-las
  // mudado de mês, então procura em todos)
  for (const { mk, id, before } of u.toCard || []) {
    for (const m of Object.keys(st.months)) {
      const b = st.months[m];
      if (!b.tx.some((t) => t.id === id)) continue;
      b.tx = b.tx.filter((t) => t.id !== id);
      keys.add('m-' + m);
    }
    (st.months[mk] ||= { updatedAt: 0, tx: [] }).tx.push(before);
    keys.add('m-' + mk);
  }
  if (u.pendAdded && u.pendAdded.length) st.core.fatPend = (st.core.fatPend || []).filter((p) => !u.pendAdded.includes(p.id));
  if (u.pendUsed && u.pendUsed.length) st.core.fatPend = [...(st.core.fatPend || []), ...u.pendUsed];
  for (const { mk, id } of u.added) {
    const b = st.months[mk];
    if (!b) continue;
    b.tx = b.tx.filter((t) => t.id !== id);
    keys.add('m-' + mk);
  }
  for (const { mk, t } of u.removed) {
    (st.months[mk] ||= { updatedAt: 0, tx: [] }).tx.push(t);
    keys.add('m-' + mk);
  }
  for (const [k, v] of u.prevRules) {
    if (v === undefined) delete st.core.rules[k];
    else st.core.rules[k] = v;
  }
  store.save([...keys]);
}
