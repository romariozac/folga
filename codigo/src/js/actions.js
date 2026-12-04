// Operações sobre o estado (lançar, marcar contas, check-in, plano) + recompensas.
import { ctx, today, curMk } from './ctx.js';
import * as U from './util.js';
import * as M from './model.js';
import * as G from './game.js';
import { store } from './store.js';
import { toast, celebrate } from './ui.js';
import { goesToCard } from './importer.js';

const S = () => ctx.S;
export const xpOf = (events) => (events.find((e) => e.type === 'xp') || {}).amount || 0;

/** Medalhas, nível e mês no azul viram linhas discretas dentro do aviso (sem janela por cima da tela). */
function rewardLines(events) {
  const firstBlue = events.some((e) => e.type === 'badge' && e.badge && e.badge.id === 'azul');
  const out = [];
  for (const e of events) {
    if (e.type === 'badge' && e.badge && !(firstBlue && e.badge.id === 'azul')) out.push(`${e.badge.emoji} Medalha nova: <b>${U.esc(e.badge.name)}</b>`);
    else if (e.type === 'level') out.push(`⭐ Você subiu para o nível ${e.level}: <b>${U.esc(e.name)}</b>`);
    else if (e.type === 'monthBlue') out.push(`🔵 ${U.cap(U.monthName(e.mk))} fechou no azul: sobraram ${U.money(e.saldo, { cents: false })}`);
  }
  return out;
}

/**
 * Comemorações sem interromper: só a meta alcançada abre uma janela. Medalhas, nível e mês no azul
 * aparecem num aviso discreto (quiet: quem chamou já mostra essas linhas no próprio aviso).
 */
export function celebrateEvents(events, { quiet = false } = {}) {
  for (const e of events)
    if (e.type === 'goalDone')
      celebrate({ emoji: e.goal.emoji || '🎯', kicker: 'Meta alcançada', title: e.goal.name, text: `Você juntou ${U.money(e.goal.target, { cents: false })}. Quando usar o dinheiro, abra a meta e toque em “Concluir”.`, cta: 'Que demais!' });
  if (quiet) return;
  const lines = rewardLines(events);
  if (lines.length) toast(lines.join('<br>'), { xp: 0, ms: 5200 });
}

/** Aviso padrão, com as recompensas numa linha menor embaixo. */
export function notify(msgHtml, events = [], action = null, ms) {
  const cb = events.find((e) => e.type === 'comeback');
  const extra = [...(cb ? ['Que bom te ver de volta! Recomeçar conta.'] : []), ...rewardLines(events)];
  const msg = extra.length ? `${msgHtml}<br><small>${extra.join('<br>')}</small>` : msgHtml;
  toast(msg, { xp: xpOf(events), action, ms: (ms || 4200) + (extra.length ? 1800 : 0) });
  celebrateEvents(events, { quiet: true });
}

function checkAllBills(m, events) {
  const g = S().core.game;
  const c = M.monthCalc(S(), m);
  if (c.bills.length >= 2 && c.bills.every((b) => b.tx) && !g.billsDone[m]) {
    g.billsDone[m] = 1;
    G.gainXP(S().core, G.XP.allBills, events);
    G.giveBadge(S().core, 'contas', events);
  }
}

export function checkReserve(events) {
  const st = S();
  const cv = M.custoDeVida(st, curMk());
  if (!cv) return;
  const months = M.reserveBalance(st) / cv;
  if (months >= 1) G.giveBadge(st.core, 'reserva1', events);
  if (months >= 3) G.giveBadge(st.core, 'reserva3', events);
  if (months >= 6) G.giveBadge(st.core, 'reserva6', events);
}

export function checkVisao(events) {
  const st = S();
  if (!st.core.plan.some((l) => l.kind === 'receita')) return;
  if (M.projection(st, curMk(), 12).every((r) => r.saldo >= 0)) G.giveBadge(st.core, 'visao', events);
}

export function addTx({ v, k, c, d = today(), n = '', p = null, ap = false, pm = null, card = null }) {
  const st = S();
  // compra no cartão: conta quando a fatura é paga (no vencimento dela, enquanto não é paga)
  const cardObj = card && k === 'despesa' ? M.cardById(st, card) : null;
  const buy = d;
  let fat = null;
  if (cardObj) {
    fat = M.dueFor(cardObj, buy);
    const rec = M.fatPaidRec(st, cardObj.id, fat);
    d = rec ? rec.d : fat;
  }
  // regime de caixa: o lançamento fica no mês da data (quando o dinheiro entrou ou saiu); pm = o mês da conta do plano
  // que ele paga, quando é outro (a conta de novembro paga em dezembro)
  const m = U.mkOf(d);
  if (pm === m) pm = null;
  // guardou numa meta (ou na reserva) que está no plano e ainda não foi marcada neste mês: conta como o “Guardei” do mês
  if (!p && k === 'invest' && v > 0) {
    const due = M.monthCalc(st, m).bills.find((b) => !b.tx && b.line.kind === 'invest' && b.line.cat === c);
    if (due) p = due.line.id;
  }
  const bucket = (st.months[m] ||= { updatedAt: 0, tx: [] });
  const t = { id: U.uid(), d, v: Math.round(v), k, c, t: Date.now() };
  if (n && n.trim()) t.n = n.trim().slice(0, 80);
  if (p) t.p = p;
  if (pm) t.pm = pm;
  if (ap) t.ap = 1;
  if (cardObj) Object.assign(t, { card: cardObj.id, buy, fat });
  bucket.tx.push(t);
  const events = [];
  const core = st.core;
  const g = core.game;
  g.totalTx = (g.totalTx || 0) + 1;
  G.markActivity(core, today(), 'entry', events);
  if (p) G.gainXP(core, G.XP.bill, events);
  else G.entryXP(core, today(), events);
  G.giveBadge(core, 'primeiro', events);
  if (g.totalTx >= 25) G.giveBadge(core, 'relampago', events);
  // pague-se primeiro: guardar (um resgate, valor negativo, não conta)
  if (k === 'invest' && v > 0 && !g.paidMonths[m]) {
    g.paidMonths[m] = 1;
    G.gainXP(core, G.XP.pay, events);
    G.giveBadge(core, 'pague', events);
  }
  if (M.reserveIds(st).has(c)) checkReserve(events);
  if (k === 'invest') checkGoals(events);
  if (p) checkAllBills(pm || m, events);
  store.save(['core', 'm-' + m]);
  return { t, m, events };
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

/** Desfaz um lançamento recém-feito (inclusive o XP que ele deu). */
export function undoAdd(res) {
  removeTx(res.m, res.t.id);
  const g = S().core.game;
  g.xp = Math.max(0, g.xp - xpOf(res.events));
  g.totalTx = Math.max(0, (g.totalTx || 1) - 1);
  const w = g.weeks[U.weekKey(today())];
  if (w && w.e > 0) w.e--;
  if (g.xpDays && g.xpDays[today()]) g.xpDays[today()] = Math.max(0, g.xpDays[today()] - G.XP.entry);
  store.save(['core']);
}

export function updateTx(m, id, patch) {
  const st = S();
  const b = st.months[m];
  const t = b && b.tx.find((x) => x.id === id);
  if (!t) return m;
  const bm = t.p ? t.pm || m : null; // mês da conta que ele paga
  const { card, ...rest } = patch;
  const prevCard = t.card;
  const prevBuy = t.buy;
  Object.assign(t, rest);
  if (!t.n) delete t.n;
  // compra no cartão: a data do formulário é a da compra; o lançamento vai para o vencimento da fatura dela (ou para o
  // dia do pagamento, se ela já foi paga). Deixou de ser no cartão: volta para a data da compra
  const cardObj = card ? M.cardById(st, card) : card === undefined && t.card ? M.cardById(st, t.card) || { id: t.card } : null;
  if (cardObj && t.k === 'despesa') {
    const buy = rest.d || prevBuy || t.d;
    t.card = cardObj.id;
    t.buy = buy;
    if (!t.fat || prevCard !== cardObj.id || prevBuy !== buy) t.fat = cardObj.close ? M.dueFor(cardObj, buy) : t.fat || buy;
    const rec = M.fatPaidRec(st, t.card, t.fat);
    t.d = rec ? rec.d : t.fat;
  } else if (prevCard && card !== undefined) {
    t.d = rest.d || prevBuy || t.d;
    for (const k of ['card', 'buy', 'fat', 'rot', 'from']) delete t[k];
  }
  // regime de caixa: mudou a data para outro mês, o lançamento vai junto; continua pagando a conta do mês dela
  const nm = U.mkOf(t.d);
  if (t.p && bm !== nm) t.pm = bm;
  else delete t.pm;
  const keys = ['m-' + m];
  if (nm !== m) {
    b.tx = b.tx.filter((x) => x.id !== id);
    (st.months[nm] ||= { updatedAt: 0, tx: [] }).tx.push(t);
    keys.push('m-' + nm);
  }
  store.save(keys);
  return nm;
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

/** Muda a data de um lançamento (e o mês, no regime de caixa). */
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

export function findTx(m, id) {
  const b = S().months[m];
  return b ? b.tx.find((t) => t.id === id) : null;
}

export const lineById = (id) => S().core.plan.find((l) => l.id === id);

export function payBill(line, mk, amount = line.amount, d = null) {
  // regime de caixa: a data é a de hoje (quando foi marcada, ou a escolhida) e o lançamento fica no mês dela; a conta de
  // um mês anterior paga com atraso entra no mês em que o dinheiro saiu, ligada à conta (pm)
  const date = d || today();
  return addTx({ v: amount, k: line.kind, c: line.cat, d: date, n: line.name, p: line.id, pm: mk });
}

export function completeCheckin() {
  const st = S();
  const events = [];
  const wk = U.weekKey(today());
  const already = !!(st.core.game.weeks[wk] && st.core.game.weeks[wk].c);
  G.markActivity(st.core, today(), 'checkin', events);
  if (!already) {
    G.gainXP(st.core, G.XP.checkin, events);
    G.giveBadge(st.core, 'checkin', events);
  }
  store.save(['core']);
  return { events, already };
}

/** "Seguir daqui": recomeço sem acerto. Conta como volta. */
export function freshStart() {
  const events = [];
  G.markActivity(S().core, today(), 'fresh', events);
  store.save(['core']);
  return events;
}

/** Ao abrir num mês novo, fecha o mês anterior (só celebra; nunca pune). */
export function closePastMonths() {
  const st = S();
  const g = st.core.game;
  const events = [];
  const prev = U.addMonths(curMk(), -1);
  if (g.monthsClosed[prev]) return events;
  const c = M.monthCalc(st, prev);
  if (c.txs.length < 3 || !c.real.receita) return events;
  g.monthsClosed[prev] = c.saldoReal >= 0 ? 'azul' : 'vermelho';
  if (c.saldoReal >= 0) {
    G.gainXP(st.core, G.XP.monthBlue, events);
    G.giveBadge(st.core, 'azul', events);
    events.push({ type: 'monthBlue', mk: prev, saldo: c.saldoReal });
  }
  store.save(['core']);
  return events;
}

export function saveLine(line) {
  const st = S();
  const i = st.core.plan.findIndex((l) => l.id === line.id);
  if (i >= 0) st.core.plan[i] = line;
  else st.core.plan.push(line);
  const events = [];
  checkVisao(events);
  store.save(['core']);
  return events;
}

/**
 * Mudou o valor olhando um mês do plano e escolheu “desse mês em diante”: o item vira dois. O de antes fica como
 * estava e termina no mês anterior; o novo começa no mês, com o que foi editado. Lançamentos, restos de contas
 * pagas em parte e automáticos desmarcados desse mês em diante passam para o item novo (as contas continuam marcadas).
 */
export function splitLine(old, edited, mk) {
  const st = S();
  const cur = st.core.plan.find((l) => l.id === old.id) || old;
  const neu = { ...edited, id: U.uid(), start: mk };
  if (neu.end && neu.end < mk) delete neu.end;
  cur.end = U.addMonths(mk, -1);
  const i = st.core.plan.indexOf(cur);
  if (i >= 0) st.core.plan.splice(i + 1, 0, neu);
  else st.core.plan.push(neu);
  const keys = ['core'];
  for (const m of Object.keys(st.months)) {
    let moved = false;
    for (const t of st.months[m].tx || [])
      if (t.p === cur.id && (t.pm || m) >= mk) {
        t.p = neu.id;
        moved = true;
      }
    if (moved) keys.push('m-' + m);
  }
  for (const l of st.core.plan) if (l.rest && l.rest.line === cur.id && l.rest.mk >= mk) l.rest = { ...l.rest, line: neu.id };
  const skip = st.core.autoSkip || {};
  for (const k of Object.keys(skip)) {
    const [id, m] = k.split('@');
    if (id === cur.id && m >= mk) {
      skip[`${neu.id}@${m}`] = skip[k];
      delete skip[k];
    }
  }
  const events = [];
  checkVisao(events);
  store.save(keys);
  return { line: neu, events };
}

export function deleteLine(id) {
  S().core.plan = S().core.plan.filter((l) => l.id !== id);
  store.save(['core']);
}

/** Conferir o plano: “Não tenho” tira a sugestão da lista (e desfazer devolve). */
export function skipCheck(id, on = true) {
  const s = S().core.settings;
  const set = new Set(s.planSkip || []);
  if (on) set.add(id);
  else set.delete(id);
  s.planSkip = [...set];
  store.save(['core']);
}

export function applyOnboarding(lines, { name, reserveStart, replace }) {
  const st = S();
  const events = [];
  if (replace) st.core.plan = [];
  st.core.plan.push(...lines);
  if (name != null) st.core.settings.name = name;
  if (reserveStart) st.core.settings.reserveStart = reserveStart;
  st.core.settings.onboarded = true;
  if (lines.length && !st.core.game.badges.plano) {
    G.gainXP(st.core, G.XP.plan, events);
    G.giveBadge(st.core, 'plano', events);
  }
  checkVisao(events);
  checkReserve(events);
  store.save(['core']);
  return events;
}

export function setReserve(balance, goalMonths) {
  const st = S();
  const ids = M.reserveIds(st);
  let fromTx = 0;
  for (const mk in st.months) for (const t of st.months[mk].tx) if (ids.has(t.c)) fromTx += t.v;
  st.core.settings.reserveStart = balance - fromTx;
  if (goalMonths) st.core.settings.reserveGoalMonths = goalMonths;
  const events = [];
  checkReserve(events);
  store.save(['core']);
  return events;
}

/** “Saldo anterior” do mês mk informado (o que havia na conta no fim do mês anterior): os outros meses se ajustam juntos. */
export function setCarry(mk, value) {
  const st = S();
  st.core.settings.balanceStart = (st.core.settings.balanceStart || 0) + value - M.carryIn(st, mk);
  store.save(['core']);
}

/** Outros investimentos (fora reserva e metas): ajusta o saldo inicial para bater com o valor informado. */
export function setInvestStart(balance) {
  const st = S();
  const sv = M.savings(st, curMk());
  st.core.settings.investStart = (st.core.settings.investStart || 0) + balance - sv.other;
  store.save(['core']);
}

// ---------- metas ----------
/** Dia em que o salário cai (bom dia para guardar: pague-se primeiro). */
function payday() {
  const sal = S().core.plan.find((l) => l.kind === 'receita' && l.cat === 'salario' && l.day);
  return sal ? sal.day : 5;
}

function goalLine(g, monthly, old = null) {
  const l = { ...(old || {}), id: old ? old.id : U.uid(), name: g.name, kind: 'invest', cat: g.cat, amount: monthly, type: 'conta', rec: 'mensal', start: old ? old.start : curMk(), day: old && old.day ? old.day : payday(), goal: g.id };
  if (g.due) l.end = g.due;
  else delete l.end;
  return l;
}

/** Marca metas que acabaram de chegar no valor (celebra uma vez). */
export function checkGoals(events) {
  const st = S();
  const by = M.investByCat(st);
  let changed = false;
  for (const g of M.activeGoals(st)) {
    const info = M.goalInfo(st, g, curMk(), by);
    if (info.reached && !g.hit) {
      g.hit = today();
      changed = true;
      G.giveBadge(st.core, 'metaok', events);
      events.push({ type: 'goalDone', goal: g });
    } else if (!info.reached && g.hit) {
      delete g.hit;
      changed = true;
    }
  }
  return changed;
}

/** Reavalia as metas depois de desfazer um “Guardei”. */
export function refreshGoals() {
  if (checkGoals([])) store.save(['core']);
}

/**
 * Cria uma meta: uma subcategoria própria dentro de “Metas” (para os “Guardei”) e, com monthly > 0,
 * um item no plano que aparece em “Contas do mês” até o prazo.
 */
export function createGoal({ name, emoji, target, due = null, saved0 = 0, monthly = 0 }) {
  const st = S();
  const cat = addCustomCat({ name, emoji: emoji || '🎯', kind: 'invest', parent: 'sonhos' });
  cat.goal = 1;
  const g = { id: U.uid(), name: cat.name, emoji: cat.emoji, target, due: due || null, saved0: saved0 || 0, cat: cat.id, line: null, created: today() };
  if (monthly > 0) {
    const l = goalLine(g, monthly);
    st.core.plan.push(l);
    g.line = l.id;
  }
  st.core.goals.push(g);
  const events = [];
  G.giveBadge(st.core, 'meta', events);
  checkGoals(events);
  checkVisao(events);
  store.save(['core']);
  return { goal: g, events };
}

export function updateGoal(id, { name, emoji, target, due = null, saved, monthly = 0 }) {
  const st = S();
  const g = M.goalById(st, id);
  if (!g) return [];
  g.name = String(name || g.name).trim().slice(0, 40);
  g.emoji = (emoji || '').trim() || g.emoji || '🎯';
  g.target = target;
  g.due = due || null;
  const cat = st.core.cats.find((c) => c.id === g.cat);
  if (cat) Object.assign(cat, { name: g.name, emoji: g.emoji });
  if (saved != null) g.saved0 = (g.saved0 || 0) + saved - M.goalInfo(st, g, curMk()).saved;
  const old = g.line ? st.core.plan.find((l) => l.id === g.line) : null;
  if (monthly > 0) {
    const l = goalLine(g, monthly, old);
    if (old) st.core.plan[st.core.plan.indexOf(old)] = l;
    else {
      st.core.plan.push(l);
      g.line = l.id;
    }
  } else if (old) {
    st.core.plan = st.core.plan.filter((l) => l !== old);
    g.line = null;
  }
  // os “Guardei” ligados ao item do plano acompanham o nome novo da meta
  const keys = new Set(['core']);
  for (const mk in st.months)
    for (const t of st.months[mk].tx)
      if (t.c === g.cat && t.p && t.p === g.line && t.n !== g.name) {
        t.n = g.name;
        keys.add('m-' + mk);
      }
  const events = [];
  checkGoals(events);
  checkVisao(events);
  store.save([...keys]);
  return events;
}

/** “Guardei” numa meta: se o item do plano deste mês ainda não foi marcado, marca; senão, lança avulso. */
export function goalDeposit(id, amount) {
  const st = S();
  const g = M.goalById(st, id);
  if (!g || amount <= 0) return null;
  return addTx({ v: amount, k: 'invest', c: g.cat, n: g.name });
}

/**
 * Resgate do que a meta juntou: o dinheiro sai da meta e volta para a conta (investimento negativo, como o resgate
 * da reserva). Sem ele, quem guardou todo mês e depois pagou a viagem fica com o gasto contado duas vezes no saldo:
 * uma quando guardou e outra quando gastou. Devolve o lançamento (ou null, se não havia nada guardado).
 */
export function goalWithdraw(id) {
  const st = S();
  const g = M.goalById(st, id);
  if (!g || g.out) return null;
  const saved = M.goalInfo(st, g, curMk()).saved;
  if (saved <= 0) return null;
  const mk = curMk();
  const t = { id: U.uid(), d: today(), v: -saved, k: 'invest', c: g.cat, n: `Resgate: ${g.name}`.slice(0, 80), t: Date.now() };
  (st.months[mk] ||= { updatedAt: 0, tx: [] }).tx.push(t);
  g.out = { mk, id: t.id, v: saved };
  delete g.kept;
  store.save(['core', 'm-' + mk]);
  return t;
}

/**
 * Concluir: sai da lista e para de entrar no plano. used = usou o dinheiro (lança o resgate, que devolve o valor à
 * conta para pagar o que comprou); senão, o que juntou continua guardado e passa para “Outros investimentos”.
 */
export function concludeGoal(id, { used = true } = {}) {
  const st = S();
  const g = M.goalById(st, id);
  if (!g) return;
  g.done = today();
  const line = g.line ? st.core.plan.find((l) => l.id === g.line) : null;
  const undo = { id, line: line ? { ...line } : null };
  if (line) {
    const mk = curMk();
    const paidNow = !!M.billPay(st, line.id, mk);
    const end = paidNow ? mk : U.addMonths(mk, -1);
    if (end < line.start) st.core.plan = st.core.plan.filter((l) => l !== line);
    else line.end = end;
  }
  if (!used || !goalWithdraw(id)) g.kept = 1;
  store.save(['core']);
  return undo;
}

/** Desfaz o “Concluir”: a meta volta, sem o resgate, e o item do plano volta como estava. */
export function undoConclude(u) {
  const st = S();
  reopenGoal(u.id);
  if (u.line) {
    const i = st.core.plan.findIndex((l) => l.id === u.line.id);
    if (i >= 0) st.core.plan[i] = u.line;
    else st.core.plan.push(u.line);
  }
  store.save(['core']);
}

/** Desfaz o resgate da meta (o dinheiro volta para ela). */
export function undoWithdraw(id) {
  const st = S();
  const g = M.goalById(st, id);
  if (!g || !g.out) return;
  const b = st.months[g.out.mk];
  if (b) b.tx = b.tx.filter((t) => t.id !== g.out.id);
  store.save(['m-' + g.out.mk]);
  delete g.out;
  store.save(['core']);
}

export function reopenGoal(id) {
  const g = M.goalById(S(), id);
  if (!g) return;
  // o resgate feito ao concluir volta atrás: o dinheiro está de novo na meta
  undoWithdraw(id);
  delete g.done;
  delete g.kept;
  store.save(['core']);
}

/**
 * Apaga a meta. O que já foi guardado continua no histórico, em “Metas”, e o total guardado não muda: o que a meta
 * tinha (inclusive o que já havia antes do app) passa para “Outros investimentos”.
 */
export function deleteGoal(id) {
  const st = S();
  const g = M.goalById(st, id);
  if (!g) return;
  const before = M.savings(st, curMk()).total;
  if (g.line) st.core.plan = st.core.plan.filter((l) => l.id !== g.line);
  st.core.goals = st.core.goals.filter((x) => x.id !== id);
  removeCustomCat(g.cat);
  st.core.settings.investStart = (st.core.settings.investStart || 0) + before - M.savings(st, curMk()).total;
  store.save(['core']);
}

// ---------- exportações ----------
const csvNum = (c) => ((c || 0) / 100).toFixed(2).replace('.', ',');
const csvCell = (v) => (/[;"\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const toCSV = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');

export function backupJSON() {
  const st = S();
  return JSON.stringify({ app: 'folga', v: 1, exportedAt: new Date().toISOString(), core: st.core, months: st.months });
}

/** Planilha no formato previsto x realizado por categoria: 12 meses lado a lado, a partir de fromMk. */
export function planilhaCSV(fromMk) {
  const st = S();
  const months = Array.from({ length: 12 }, (_, i) => U.addMonths(fromMk, i));
  const calcs = months.map((mk) => M.monthCalc(st, mk));
  const head = ['Tipo', 'Categoria', ...months.flatMap((mk) => [`${U.monthShortYear(mk)} previsto`, `${U.monthShortYear(mk)} realizado`]), 'Total previsto', 'Total realizado'];
  const rows = [head];
  const totals = {};
  for (const kind of ['receita', 'invest', 'despesa']) {
    const kp = months.map(() => 0);
    const kr = months.map(() => 0);
    for (const cat of st.core.cats.filter((c) => c.kind === kind)) {
      const vals = calcs.map((c) => c.byCat[cat.id] || { prev: 0, real: 0 });
      if (vals.every((v) => !v.prev && !v.real)) continue;
      vals.forEach((v, i) => {
        kp[i] += v.prev;
        kr[i] += v.real;
      });
      rows.push([M.KIND_LABEL[kind], cat.name, ...vals.flatMap((v) => [csvNum(v.prev), csvNum(v.real)]), csvNum(U.sum(vals, (v) => v.prev)), csvNum(U.sum(vals, (v) => v.real))]);
    }
    totals[kind] = { kp, kr };
  }
  rows.push([]);
  const label = { receita: 'Total de receitas', invest: 'Total investido (pague-se primeiro)', despesa: 'Total de despesas' };
  for (const kind of ['receita', 'invest', 'despesa']) {
    const { kp, kr } = totals[kind];
    rows.push(['', label[kind], ...kp.flatMap((v, i) => [csvNum(v), csvNum(kr[i])]), csvNum(U.sum(kp)), csvNum(U.sum(kr))]);
  }
  const sp = months.map((_, i) => totals.receita.kp[i] - totals.invest.kp[i] - totals.despesa.kp[i]);
  const sr = months.map((_, i) => totals.receita.kr[i] - totals.invest.kr[i] - totals.despesa.kr[i]);
  rows.push(['', 'Saldo do mês', ...sp.flatMap((v, i) => [csvNum(v), csvNum(sr[i])]), csvNum(U.sum(sp)), csvNum(U.sum(sr))]);
  return toCSV(rows);
}

export function lancamentosCSV() {
  const st = S();
  // “No saldo”: o efeito de cada lançamento no saldo (entra +, sai −; estorno e resgate com o sinal certo), para a soma
  // da coluna na planilha bater com o saldo do app; compra no cartão de fatura ainda não paga ainda não saiu (0). “Mês”:
  // o mês em que ele conta (regime de caixa: o da data). “Conta de”: o mês da conta do plano que ele pagou, quando é
  // outro. “Cartão”: o cartão, o dia da compra e a fatura
  const dmy = (d) => d.split('-').reverse().join('/');
  const rows = [['Data', 'Mês', 'Tipo', 'Categoria', 'Descrição', 'Valor', 'No saldo', 'Conta de', 'Cartão', 'Aproximado']];
  for (const mk of Object.keys(st.months).sort()) {
    for (const t of st.months[mk].tx.slice().sort((a, b) => a.d.localeCompare(b.d))) {
      const cash = M.cashed(st, t);
      const card = t.card ? M.cardById(st, t.card) : null;
      const cardTxt = t.card ? `${card ? card.name : 'cartão'}${t.buy ? ` · compra em ${dmy(t.buy)}` : ''} · fatura de ${dmy(t.fat)}${cash ? ' (paga)' : ' (a pagar)'}` : '';
      rows.push([dmy(t.d), U.monthShortYear(mk), M.KIND_LABEL[t.k], M.catPath(st, t.c), t.n || '', csvNum(t.v), csvNum(!cash ? 0 : t.k === 'receita' ? t.v : -t.v), t.pm ? U.monthShortYear(t.pm) : '', cardTxt, t.ap ? 'sim' : '']);
    }
  }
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

/** Lançamentos ligados a um item do plano acompanham o detalhe (subcategoria) do item. */
export function syncLinkedTxCats() {
  const st = S();
  const lines = Object.fromEntries(st.core.plan.map((l) => [l.id, l]));
  const keys = [];
  for (const mk in st.months) {
    let ch = false;
    for (const t of st.months[mk].tx) {
      const l = t.p && lines[t.p];
      if (l && t.c !== l.cat && M.groupId(st, l.cat) === t.c) {
        t.c = l.cat;
        ch = true;
      }
    }
    if (ch) keys.push('m-' + mk);
  }
  if (keys.length) store.save(keys);
}

// ---------- débito automático ----------
/** Marca sozinhas as contas automáticas que já venceram (mês atual e anterior). */
export function autoPayDue() {
  const st = S();
  const cm = curMk();
  const dayNow = new Date().getDate();
  const since = U.mkOf(st.core.settings.createdAt || today());
  const done = [];
  const keys = new Set();
  const idx = M.payIndex(st);
  for (const mk of [U.addMonths(cm, -1), cm]) {
    if (mk < since) continue;
    for (const l of st.core.plan) {
      if (!l.auto || l.type === 'verba' || !l.day || !M.occurs(l, mk)) continue;
      const d = Math.min(l.day, U.daysInMonth(mk));
      if (mk === cm && d > dayNow) continue;
      if (st.core.autoSkip[`${l.id}@${mk}`]) continue;
      const id = `auto-${l.id}-${mk}`;
      if (M.billPay(st, l.id, mk, idx) || M.txOf(st, mk).some((t) => t.id === id)) continue;
      (st.months[mk] ||= { updatedAt: 0, tx: [] }).tx.push({ id, d: `${mk}-${U.pad(d)}`, v: l.amount, k: l.kind, c: l.cat, n: l.name, p: l.id, auto: 1, t: Date.now() });
      done.push(l.name);
      keys.add('m-' + mk);
    }
  }
  if (keys.size) store.save([...keys]);
  return done;
}

/**
 * Pagamento parecido (lançado pelo “+” ou vindo do extrato sem ligar): “É este” liga os lançamentos à conta do mês mk,
 * com a categoria dela. Devolve o que desfaz.
 */
export function confirmGuess(lineId, mk) {
  const st = S();
  const line = lineById(lineId);
  const list = line ? M.guessFor(st, lineId, mk) : [];
  if (!list.length) return null;
  const before = list.map((t) => ({ t, c: t.c }));
  for (const t of list) {
    t.p = line.id;
    t.c = line.cat;
  }
  store.save(['m-' + mk]);
  return { mk, before };
}

export function undoConfirmGuess(u) {
  for (const { t, c } of u.before) {
    delete t.p;
    t.c = c;
  }
  store.save(['m-' + u.mk]);
}

/** “Não é”: o lançamento parecido não paga esta conta; ela volta a ficar em aberto. Devolve as chaves (para desfazer). */
export function rejectGuess(lineId, mk) {
  const s = S().core.settings;
  const keys = M.guessFor(S(), lineId, mk).map((t) => `${lineId}@${mk}|${t.id}`);
  s.presumeSkip = [...(s.presumeSkip || []).filter((k) => !keys.includes(k)), ...keys].slice(-300);
  store.save(['core']);
  return keys;
}

export function undoRejectGuess(keys) {
  const s = S().core.settings;
  s.presumeSkip = (s.presumeSkip || []).filter((k) => !keys.includes(k));
  store.save(['core']);
}

/** Conta vencida de um mês anterior: “Não vou pagar” (ou “Não vou receber”) tira ela do que ainda falta; desfazer devolve. */
export function skipLate(lineId, mk, on = true) {
  const core = S().core;
  core.lateSkip ||= {};
  if (on) core.lateSkip[`${lineId}@${mk}`] = 1;
  else delete core.lateSkip[`${lineId}@${mk}`];
  store.save(['core']);
}

export function skipAuto(lineId, mk) {
  S().core.autoSkip[`${lineId}@${mk}`] = 1;
  store.save(['core']);
}

// ---------- o resto de uma conta paga em parte ----------
// Pagou só parte (ex.: metade da fatura): o resto vira um item “só em” do mês seguinte, ligado ao pagamento
// (tx.carry = id do item; item.rest = de onde veio). Mudar ou tirar o pagamento muda ou tira o resto junto.
const restName = (line, mk) => `${line.name.replace(/ · resto de [a-zç]{3}$/, '')} · resto de ${U.monthShort(mk)}`;
/** O item do plano com o resto deste pagamento (ou null). */
export const restLine = (tx) => (tx && tx.carry ? S().core.plan.find((l) => l.id === tx.carry) || null : null);
/** Dá para mandar o resto para o mês seguinte: gasto ou receita (não metas) pago abaixo do previsto (R$ 1 ou mais). */
export const canRest = (line, v) => !!line && line.kind !== 'invest' && !line.goal && line.amount - v >= 100;

/** Liga (on) ou desliga o resto deste pagamento. Devolve o item do mês seguinte (ou null). */
export function setRest(line, mk, tx, on) {
  const st = S();
  let l2 = restLine(tx);
  if (!on || !canRest(line, tx.v)) {
    if (l2) st.core.plan = st.core.plan.filter((l) => l !== l2);
    delete tx.carry;
    l2 = null;
  } else if (l2) l2.amount = line.amount - tx.v;
  else {
    l2 = { id: U.uid(), name: restName(line, mk), kind: line.kind, cat: line.cat, amount: line.amount - tx.v, type: 'conta', rec: 'unico', start: U.addMonths(mk, 1), rest: { line: line.id, mk } };
    if (line.day) l2.day = line.day;
    st.core.plan.push(l2);
    tx.carry = l2.id;
  }
  store.save(['core', 'm-' + mk, 'm-' + U.mkOf(tx.d)]);
  return l2;
}

/** Tirou o pagamento: o resto que ele mandou para o mês seguinte sai junto (devolve o item, para desfazer). */
export function dropRest(tx) {
  const l2 = restLine(tx);
  if (!l2) return null;
  S().core.plan = S().core.plan.filter((l) => l !== l2);
  store.save(['core']);
  return l2;
}

export function restoreRest(l2) {
  if (!l2 || S().core.plan.some((l) => l.id === l2.id)) return;
  S().core.plan.push(l2);
  store.save(['core']);
}

// ---------- fechamento do mês: como foi coberto o que faltou ----------
/** Tira tudo o que a resposta do mês criou (entradas de cobertura e itens do plano) e a própria resposta. */
function clearClose(mk) {
  const st = S();
  const b = st.months[mk];
  if (b) b.tx = b.tx.filter((t) => t.cv !== mk);
  st.core.plan = st.core.plan.filter((l) => l.cover !== mk);
  if (st.core.closes) delete st.core.closes[mk];
}

/** Como estava antes de mexer na resposta do mês (para desfazer). */
function closeSnap(mk) {
  const st = S();
  return JSON.stringify({ plan: st.core.plan, tx: (st.months[mk] && st.months[mk].tx) || null, rec: M.closeOf(st, mk) });
}

/**
 * Guarda como foi coberto o que faltou no mês mk (já fechado). parts: [{ how, v, juros?, n?, p?, repor? }].
 * Uma resposta só, de cartão, rotativo ou cheque especial, vale para o valor que faltar (all), mesmo que mude
 * ao importar mais coisas do mês. Devolve o que desfaz.
 */
export function saveClose(mk, parts) {
  const st = S();
  const undo = { mk, snap: closeSnap(mk) };
  clearClose(mk);
  const next = U.addMonths(mk, 1);
  const last = `${mk}-${U.pad(U.daysInMonth(mk))}`;
  const ms = U.monthShort(mk);
  const plan = (l) => st.core.plan.push({ id: U.uid(), type: 'conta', start: next, cover: mk, ...l });
  const cover = (t) => (st.months[mk] ||= { updatedAt: 0, tx: [] }).tx.push({ id: U.uid(), d: last, cv: mk, t: Date.now(), ...t });
  const single = parts.length === 1;
  const rec = { at: today(), parts: [] };
  for (const p of parts) {
    const out = { how: p.how, v: p.v };
    if (single && M.CLOSE_HOW[p.how].label) out.all = true;
    if ((p.how === 'rotativo' || p.how === 'cheque') && p.juros > 0) {
      // estimativa só para a previsão: os juros de verdade entram ao importar a fatura ou o extrato (mesma categoria)
      plan({ name: p.how === 'rotativo' ? `Juros do rotativo de ${ms} (estimativa)` : `Juros do cheque especial de ${ms} (estimativa)`, kind: 'despesa', cat: 'cartao', amount: p.juros, type: 'verba', rec: 'unico' });
      out.juros = p.juros;
    }
    if (p.how === 'parcelado') {
      cover({ v: p.v, k: 'receita', c: 'outras_rec', n: `Parcelamento: cobriu o que faltou em ${ms}` });
      plan({ name: `Parcelamento de ${ms}`, kind: 'despesa', cat: 'emprestimo', amount: p.p, rec: 'parcelas', count: p.n });
      Object.assign(out, { n: p.n, p: p.p });
    }
    if (p.how === 'reserva') {
      cover({ v: -p.v, k: 'invest', c: 'reserva', n: `Resgate da reserva: cobriu o que faltou em ${ms}` });
      if (p.repor > 0) {
        // repõe exatamente o que saiu: parcelas cheias e, se sobrar, uma última menor (R$ 1.000 a R$ 300 por mês são
        // 3 × 300 e 1 × 100, não 4 × 300 = 1.200)
        const n = Math.floor(p.v / p.repor);
        const left = p.v - n * p.repor;
        if (n > 0) plan({ name: 'Repor a reserva', kind: 'invest', cat: 'reserva', amount: p.repor, rec: 'parcelas', count: n });
        if (left > 0) plan({ name: 'Repor a reserva (última)', kind: 'invest', cat: 'reserva', amount: left, rec: 'unico', start: U.addMonths(next, n) });
        out.repor = p.repor;
      }
    }
    rec.parts.push(out);
  }
  (st.core.closes ||= {})[mk] = rec;
  store.save(['core', 'm-' + mk]);
  return undo;
}

/** Apaga a resposta do mês (e o que ela criou). Devolve o que desfaz. */
export function dropClose(mk) {
  const undo = { mk, snap: closeSnap(mk) };
  clearClose(mk);
  store.save(['core', 'm-' + mk]);
  return undo;
}

export function undoClose(u) {
  const st = S();
  const s = JSON.parse(u.snap);
  st.core.plan = s.plan;
  if (s.tx) (st.months[u.mk] ||= { updatedAt: 0, tx: [] }).tx = s.tx;
  else if (st.months[u.mk]) st.months[u.mk].tx = st.months[u.mk].tx.filter((t) => t.cv !== u.mk);
  st.core.closes ||= {};
  if (s.rec) st.core.closes[u.mk] = s.rec;
  else delete st.core.closes[u.mk];
  store.save(['core', 'm-' + u.mk]);
}

/** “Depois”: o cartão do fechamento some do Início por 3 dias. */
export function snoozeClose(mk) {
  const st = S();
  st.core.settings.closeSnooze = { mk, until: U.addDays(today(), 3) };
  store.save(['core']);
}

// ---------- conciliar depois (no mês) ----------
/**
 * O lançamento do extrato vira o pagamento da conta do plano, com a categoria dela. Regime de caixa: ele continua no
 * mês dele (quando o dinheiro saiu) e só passa a pagar a conta do mês mk (pm, se for outro). A marcação que havia (à
 * mão ou automática) sai. Devolve o que é preciso para desfazer.
 */
export function settleDouble({ mk, lineId, markId = null, markMk = null, txMk, txId }) {
  const st = S();
  const line = lineById(lineId);
  const b = st.months[txMk];
  const tx = b && b.tx.find((x) => x.id === txId);
  if (!tx || !line) return null;
  const keys = new Set(['m-' + txMk]);
  const before = { p: tx.p, c: tx.c, pm: tx.pm, carry: tx.carry };
  let mark = null;
  const mm = markMk || mk;
  if (markId && st.months[mm]) {
    mark = st.months[mm].tx.find((x) => x.id === markId) || null;
    if (mark) {
      st.months[mm].tx = st.months[mm].tx.filter((x) => x !== mark);
      keys.add('m-' + mm);
    }
  }
  tx.p = line.id;
  tx.c = line.cat;
  if (txMk !== mk) tx.pm = mk;
  else delete tx.pm;
  // a marcação tinha mandado um resto para o mês seguinte: ele continua, agora com o valor do extrato
  let rest = null;
  if (mark && mark.carry) {
    tx.carry = mark.carry;
    const l2 = restLine(tx);
    if (l2) {
      rest = { line: l2, amount: l2.amount };
      setRest(line, mk, tx, true);
    }
  }
  store.save([...keys]);
  return { mk, txMk, txId, before, mark, markMk: mm, rest };
}

export function unsettleDouble(u) {
  const st = S();
  const b = st.months[u.txMk];
  const tx = b && b.tx.find((x) => x.id === u.txId);
  if (tx)
    for (const k of ['p', 'c', 'pm', 'carry']) {
      if (u.before[k] === undefined) delete tx[k];
      else tx[k] = u.before[k];
    }
  if (u.rest) {
    u.rest.line.amount = u.rest.amount;
    restoreRest(u.rest.line);
    store.save(['core']);
  }
  if (u.mark) (st.months[u.markMk] ||= { updatedAt: 0, tx: [] }).tx.push(u.mark);
  store.save(['m-' + u.markMk, 'm-' + u.txMk]);
}

/** “Não é”: o par não aparece de novo (e desfazer devolve). */
export function skipDouble(key, on = true) {
  const s = S().core.settings;
  const list = (s.dupSkip || []).filter((k) => k !== key);
  if (on) list.push(key);
  s.dupSkip = list.slice(-300);
  store.save(['core']);
}

// ---------- importação ----------
export function commitImport(items, { replaceAcertos = null, learn = [], dropWrong = [], card = null } = {}) {
  const st = S();
  const g = st.core.game;
  const events = [];
  const keys = new Set(['core']);
  const added = [];
  const removed = [];
  const prevRules = [];
  const xp0 = g.xp;
  if (replaceAcertos && replaceAcertos.list.length) {
    for (const a of replaceAcertos.list) {
      const b = st.months[a.mk];
      if (!b) continue;
      for (const t of b.tx) if (t.id === a.id) removed.push({ mk: a.mk, t });
      b.tx = b.tx.filter((t) => t.id !== a.id);
      keys.add('m-' + a.mk);
    }
  }
  // compras negadas pelo banco que tinham entrado numa leitura anterior: saem (desfazer devolve)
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
  let linked = 0;
  let replaced = 0;
  const skips = [];
  let planBefore = null; // o plano antes de mexer em restos (para desfazer)
  const investMonths = new Set();
  for (const it of items) {
    if (it.status !== 'add' || !it.cat) continue;
    // regime de caixa: no mês da data do extrato; ligado a uma conta de outro mês, guarda o mês dela (pm). Fatura do
    // cartão (card = { id, due }): a compra fica no vencimento da fatura (ou no dia em que ela foi paga)
    const isCard = !!(card && it.kind === 'despesa');
    const cardRec = isCard ? M.fatPaidRec(st, card.id, card.due) : null;
    const cashD = isCard ? (cardRec ? cardRec.d : card.due) : it.date;
    const mk = U.mkOf(cashD);
    if (it.p) {
      linked++;
      // conciliação: a conta já estava marcada (à mão ou no automático) e o lançamento do extrato fica no lugar
      // da marcação, com o valor e a data reais (desfazer a importação devolve a marcação)
      const r = it.replaces;
      const b = r && st.months[r.mk];
      const old = b && b.tx.find((t) => t.id === r.id);
      if (old) {
        b.tx = b.tx.filter((t) => t !== old);
        removed.push({ mk: r.mk, t: old });
        keys.add('m-' + r.mk);
        replaced++;
        if (old.carry) it.oldCarry = old.carry;
      }
    }
    const t = { id: U.uid() + count, d: cashD, v: it.refund ? -it.amount : it.amount, k: it.kind, c: it.cat, n: it.desc, im: 1, fp: it.fp, t: Date.now() + count };
    if (isCard) Object.assign(t, { card: card.id, buy: it.date, fat: card.due });
    if (it.p) t.p = it.p;
    if (it.p && it.billMk && it.billMk !== mk) t.pm = it.billMk;
    (st.months[mk] ||= { updatedAt: 0, tx: [] }).tx.push(t);
    added.push({ mk, id: t.id });
    // “Não é” na conciliação: o cartão do mês não sugere de novo este par
    if (it.match && it.match.type === 'bill' && !it.link && it.decided) skips.push(`${it.match.key}|${t.id}`);
    // pagou só parte: o resto vai para o mês seguinte (ou continua lá, se a marcação substituída já tinha mandado)
    if (it.p && (it.carry || it.oldCarry)) {
      const line = lineById(it.p);
      if (line) {
        if (planBefore === null) planBefore = JSON.stringify(st.core.plan);
        if (it.oldCarry) t.carry = it.oldCarry;
        setRest(line, it.billMk || mk, t, !!it.carry);
      }
    }
    delete it.oldCarry;
    keys.add('m-' + mk);
    count++;
    if (it.kind === 'receita') inn += it.amount;
    else if (it.kind === 'despesa') out += it.refund ? -it.amount : it.amount;
    if (it.kind === 'invest' && !it.refund) investMonths.add(mk);
  }
  if (skips.length) st.core.settings.dupSkip = [...(st.core.settings.dupSkip || []), ...skips].slice(-300);
  // fatura: a compra que já tinha sido lançada à mão sem o 💳 (como débito) passa a ser compra no cartão desta fatura,
  // como as importadas: com a data da compra do banco, sai do saldo quando a fatura for paga e a fatura do app fica
  // igual à do banco. A categoria e a descrição continuam as que você escolheu. Desfazer devolve como estava.
  const toCard = [];
  if (card)
    for (const it of items) {
      if (!goesToCard(it)) continue;
      const b = st.months[it.match.mk];
      const t = b && b.tx.find((x) => x.id === it.match.tx.id);
      if (!t || t.card || t.p || t.k !== 'despesa') continue;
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
  if (toCard.length) st.core.settings.lastImport = today();
  if (count) {
    st.core.settings.lastImport = today();
    g.totalTx = (g.totalTx || 0) + count;
    G.markActivity(st.core, today(), 'entry', events);
    G.gainXP(st.core, G.XP.import, events);
    G.giveBadge(st.core, 'extrato', events);
    G.giveBadge(st.core, 'primeiro', events);
    if (g.totalTx >= 25) G.giveBadge(st.core, 'relampago', events);
    for (const m of investMonths) {
      if (g.paidMonths[m]) continue;
      g.paidMonths[m] = 1;
      G.gainXP(st.core, G.XP.pay, events);
      G.giveBadge(st.core, 'pague', events);
    }
    checkReserve(events);
    for (const m of new Set([...keys].filter((k) => k.startsWith('m-')).map((k) => k.slice(2)).concat(items.filter((it) => it.status === 'add' && it.p && it.billMk).map((it) => it.billMk)))) checkAllBills(m, events);
  }
  store.save([...keys]);
  return { events, count, out, inn, linked, replaced, dropped, toCard: toCard.length, undo: { added, removed, prevRules, xp: g.xp - xp0, count, plan: planBefore, fatsPaid, pendAdded, pendUsed, toCard } };
}

/** Desfaz uma importação: tira os lançamentos que ela criou, devolve os acertos trocados e as regras e o XP. */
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
  if (u.plan) st.core.plan = JSON.parse(u.plan);
  const g = st.core.game;
  g.xp = Math.max(0, g.xp - u.xp);
  g.totalTx = Math.max(0, (g.totalTx || 0) - u.count);
  store.save([...keys]);
}
