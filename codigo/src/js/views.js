// Telas principais: Início, Mês, Plano, Metas e Conquistas.
import { ctx, today, curMk } from './ctx.js';
import * as U from './util.js';
import * as M from './model.js';
import * as G from './game.js';
import * as IM from './importer.js';
import { IC, $$ } from './ui.js';
import { projectionSVG } from './charts.js';

const S = () => ctx.S;
const { esc, money } = U;
const m0 = (v) => money(v, { cents: false });
let rv = 0; // índice para a entrada escalonada dos cartões
const reveal = () => `reveal" style="--i:${rv++}`;

function heroMoney(v, { cents = true } = {}) {
  if (!cents) return money(v, { cents: false });
  const s = money(v);
  const i = s.lastIndexOf(',');
  return `${s.slice(0, i)}<small>${s.slice(i)}</small>`;
}

/**
 * Valor das tabelas (aba Mês e quadro do Plano): com centavos (pequenos), para a conta fechar centavo por centavo, e
 * sem o “R$” (a tabela é toda em reais), para caber no celular.
 */
const mc = (v) => {
  const s = money(v).replace(/^([−+]?)R\$\s/, '$1');
  const i = s.lastIndexOf(',');
  return `${s.slice(0, i)}<small>${s.slice(i)}</small>`;
};
/** Arredonda para reais inteiros, como m0 mostra: diferenças calculadas assim batem com os números na tela. */
const r0 = (v) => Math.round(v / 100) * 100;

/**
 * Quanto uma categoria passa do previsto (0 se não passa). No mês atual ou futuro (ahead), conta também o que ainda
 * vem pelo plano: as contas a pagar e o resto do dia a dia, a mesma conta do Início. Em reais inteiros, fechando com
 * os números mostrados na barra: gasto + falta pagar + resta − previsto.
 */
function catOver(b, ahead) {
  const end = ahead ? b.exp : b.real;
  if (end - b.prev < 100) return 0;
  const left = ahead ? Math.max(0, b.verba - b.free) : 0;
  const v = r0(b.real) + (ahead ? r0(b.open) + r0(b.card || 0) + (left >= 100 ? r0(left) : 0) : 0) - r0(b.prev);
  return Math.max(100, v);
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

export const legendHTML = () =>
  `<div class="legend"><span><i class="sw in"></i>Entradas</span><span><i class="sw out"></i>Despesas</span><span><i class="sw inv"></i>Investimento</span><span><i class="sw-line"></i>Acumulado</span></div>`;

// ---------- topo ----------
export function topbarHTML() {
  const g = S().core.game;
  const lv = G.levelOf(g.xp);
  return `
  <button class="brand" data-act="tab" data-tab="inicio" aria-label="Folga, início"><span class="brand-mark">f</span><span class="brand-word">folga</span></button>
  <div class="top-actions">
    <button class="chip chip-level" data-act="tab" data-tab="conquistas" aria-label="Nível ${lv.level}, ${g.xp} XP">
      <span class="ring" style="--p:${Math.round(lv.pct * 100)}"><span>${lv.level}</span></span><b>${g.xp}</b><span class="xp-unit">XP</span>
    </button>
    <button class="icon-btn" data-act="settings" aria-label="Ajustes">${IC.settings}</button>
  </div>`;
}

// ---------- início ----------
/**
 * O saldo do fim do mês em duas partes: o que veio do mês anterior e o resultado deste mês
 * (ex.: “Outubro +R$ 3,30 · Novembro −R$ 3.516,00”). Devolve { html, label }, ou null se o mês anterior fechou zerado.
 */
export function carryNote(carry, monthResult, mk, tail = '') {
  if (Math.abs(carry) < 100) return null;
  // com centavos, como o número grande: as duas partes somam exatamente o saldo
  const sm = (v) => U.money(v, { sign: true });
  const prevName = U.cap(U.monthName(U.addMonths(mk, -1)));
  const name = U.cap(U.monthName(mk));
  // tail (a setinha do Início) fica grudado na última parte: se a linha quebrar, não sobra sozinho embaixo
  const part = (n, v, end = '') => `<span class="cn-part">${n} <b class="${v < 0 ? 'neg' : ''}">${sm(v)}</b>${end}</span>`;
  return {
    html: `${part(prevName, carry)} <span class="cn-sep" aria-hidden="true">·</span> ${part(name, monthResult, tail)}`,
    label: `${prevName} ${sm(carry)}, ${name} ${sm(monthResult)}`,
  };
}

/**
 * O mês num olhar: o saldo previsto para o fim do mês (com o que sobrou ou faltou do mês anterior, como o saldo
 * final da aba Mês) e quanto já foi gasto do previsto. O detalhe (previsto x realizado) fica na aba Mês.
 */
function monthCardHTML(c, hasPlan, carry) {
  const result = hasPlan ? c.saldoExp : c.saldoReal;
  const hero = carry + result;
  const note = carryNote(carry, result, c.mk, `<span class="cn-go" aria-hidden="true">${IC.right}</span>`);
  const spent = c.real.despesa;
  const prev = c.prev.despesa;
  const pct = prev ? Math.round((spent / prev) * 100) : 0;
  const over = prev > 0 && spent > prev;
  return `<section class="card month-card ${reveal()}">
    <p class="eyebrow">${U.cap(U.monthName(c.mk))}</p>
    <p class="hero-label">${hasPlan ? 'Sobra prevista no fim do mês' : 'Saldo até agora'}</p>
    <p class="hero ${hero < 0 ? 'neg' : ''}">${heroMoney(hero)}</p>
    ${note ? `<button class="hero-note" data-act="tab" data-tab="mes" aria-label="${note.label}. Ver a conta na aba Mês">${note.html}</button>` : ''}
    ${hasPlan && hero < 0 ? '<p class="hero-sub"><span class="flag-ic crit">!</span> Pelo plano, este mês fecha no vermelho.</p>' : ''}
    ${
      prev
        ? `<div class="spent"><span>Gastou <b>${m0(spent)}</b> de ${m0(prev)}</span>${over ? `<span class="tile-flag"><span class="flag-ic crit">!</span>${m0(r0(spent) - r0(prev))} acima</span>` : ''}</div>
    <div class="meter out" role="img" aria-label="${pct}% do previsto"><i style="width:${Math.min(100, pct)}%"></i></div>`
        : ''
    }
  </section>`;
}

function planCTAHTML() {
  return `<section class="card cta-card ${reveal()}">
    <h2>Monte seu plano em 2 minutos</h2>
    <p>Renda, contas e os gastos do ano: o app projeta os próximos 12 meses.</p>
    <button class="btn primary" data-act="onboarding">Montar meu plano</button>
  </section>`;
}

function comebackHTML(gap) {
  return `<section class="card note-card ${reveal()}">
    <span class="note-emo">🪃</span>
    <div>
      <h2>${gap} dias sem lançar? Tudo bem.</h2>
      <p>Importe o extrato ou faça um acerto aproximado.${gap >= G.COMEBACK_DAYS ? ' Voltar vale <b>+30 XP</b>.' : ''}</p>
      <div class="row-btns"><button class="btn primary" data-act="import">Importar extrato</button><button class="btn ghost" data-act="catchup">Acerto rápido</button></div>
      <button class="link" data-act="fresh-start">Só seguir daqui</button>
    </div>
  </section>`;
}

function checkinWindow() {
  const day = S().core.settings.checkinDay ?? 0;
  const until = (day - new Date().getDay() + 7) % 7;
  return until <= 1 || until >= 5;
}

function checkinCardHTML() {
  return `<section class="card note-card ${reveal()}">
    <span class="note-emo">📋</span>
    <div>
      <h2>Check-in da semana</h2>
      <p>2 minutos: contas, extrato e uma olhada no mês. <b>+50 XP</b></p>
      <button class="btn lime" data-act="checkin">Fazer check-in</button>
    </div>
  </section>`;
}

function dueText(line, mk, kind) {
  // de um mês que já passou: continua em aberto (venceu e não foi paga, ou não entrou)
  if (mk < curMk()) {
    const when = line.day ? `${U.pad(Math.min(line.day, U.daysInMonth(mk)))}/${mk.slice(5)}` : U.monthName(mk);
    return kind === 'receita' ? `<span class="due late">não entrou em ${when}</span>` : `<span class="due late">venceu em ${when}</span>`;
  }
  if (!line.day) return kind === 'receita' ? 'a receber' : kind === 'invest' ? 'a guardar' : 'a pagar';
  if (mk !== curMk()) return `dia ${line.day}`;
  const d = Math.min(line.day, U.daysInMonth(mk));
  const diff = d - new Date().getDate();
  if (kind === 'receita') return diff < 0 ? `previsto p/ dia ${d}` : diff === 0 ? 'cai hoje' : `cai dia ${d}`;
  if (kind === 'invest') return diff < 0 ? `previsto p/ dia ${d}` : diff === 0 ? 'guardar hoje' : `guardar dia ${d}`;
  if (diff === 0) return '<span class="due today">vence hoje</span>';
  if (diff === 1) return 'vence amanhã';
  if (diff < 0) return `<span class="due late">venceu dia ${d}</span>`;
  return `vence dia ${d}`;
}

export function billRowHTML({ line, tx, mk: own, guess }, mk, attr = 'data-act') {
  // conta de um mês anterior que ficou em aberto (aparece junto com as deste mês)
  if (own) mk = own;
  const cat = M.catById(S(), line.cat);
  const verb = line.kind === 'receita' ? 'Recebi' : line.kind === 'invest' ? 'Guardei' : 'Paguei';
  const doneVerb = line.kind === 'receita' ? 'Recebido' : line.kind === 'invest' ? 'Guardado' : 'Pago';
  const par = M.parcelaOf(line, mk);
  // pagamento parecido, ainda sem confirmar: diz qual lançamento é e pede “Confirmar” (o toque na linha dá “Não é”)
  const g = !tx && guess && guess.length ? guess : null;
  const gv = g ? U.sum(g, (t) => t.v) : 0;
  const gTxt = g ? `<span class="due guess">${mk < curMk() ? `${U.monthShort(mk)} · ` : ''}${line.kind === 'receita' ? 'parece recebida' : 'parece paga'}: ${esc(g[0].n || M.catById(S(), g[0].c).name)}${g.length > 1 ? ` e mais ${g.length - 1}` : ''}, ${U.dayLabel(g[0].d).toLowerCase()} · confirme</span>` : '';
  const paidWhen = tx ? (tx.pm ? ` (em ${U.monthName(U.mkOf(tx.d))})` : '') : '';
  const nTxt = line.fatN != null ? ` · ${U.plural(line.fatN, 'compra', 'compras')}` : '';
  const sub = (tx ? `${tx.auto ? 'Automático' : tx.im ? 'Do extrato' : doneVerb} · ${U.dayLabel(tx.d).toLowerCase()}${paidWhen}` : g ? gTxt : dueText(line, mk, line.kind) + (line.auto ? ' · automático' : '')) + nTxt;
  const a = (act) => `${attr}="${act}" data-line="${line.id}" data-mk="${mk}"`;
  const tick = tx
    ? `<button class="tick on" ${a('bill-undo')} aria-label="Desmarcar ${esc(line.name)}">${IC.check}</button>`
    : g
      ? `<button class="tick guess" ${a('bill-confirm')} aria-label="Confirmar o pagamento de ${esc(line.name)}">Confirmar</button>`
      : `<button class="tick" ${a('bill-pay')} aria-label="${verb}: ${esc(line.name)}">${verb}</button>`;
  return `<li class="bill ${tx ? 'done' : ''}${g ? ' guessed' : ''} k-${line.kind}">
    <button class="bill-main" ${a('bill-open')}>
      <span class="emo">${cat.emoji}</span>
      <span class="bill-txt"><b>${esc(line.name)}</b><small>${sub}${par ? ` · ${par.n}/${par.total}` : ''}</small></span>
      <span class="bill-amt">${line.kind === 'receita' ? '+' : ''}${m0(tx ? tx.v : g ? gv : line.amount)}</span>
    </button>
    ${tick}
  </li>`;
}

/** Entradas, despesas e o que é guardado, sempre nesta ordem e com as cores da legenda (como na tabela da aba Mês). */
const FLOWS = [
  { k: 'receita', cls: 'in', label: 'Entradas', bill: 'A receber' },
  { k: 'despesa', cls: 'out', label: 'Despesas', bill: 'A pagar' },
  { k: 'invest', cls: 'inv', label: 'Investimento', bill: 'A guardar' },
];

/** A conta já venceu: é de um mês anterior ou o dia dela neste mês já passou (como em “venceu dia 9”). */
function isLate(line, mk) {
  if (mk < curMk()) return true;
  return mk === curMk() && !!line.day && Math.min(line.day, U.daysInMonth(mk)) < new Date().getDate();
}

/** Faixa de uma parte das contas que abre e fecha: quantas faltam, quanto e se alguma já venceu. */
function billsFlowTitle(f, items, mk, open) {
  // as que parecem pagas por um lançamento só pedem confirmação: não entram no que falta
  const conf = items.filter((b) => !b.tx && b.guess && b.guess.length).length;
  const pend = items.filter((b) => !b.tx && !(b.guess && b.guess.length));
  const n = pend.length;
  const left = U.sum(pend, (b) => b.line.amount);
  const late = f.k === 'despesa' ? pend.filter((b) => isLate(b.line, b.mk || mk)).length : 0;
  const allDone = { receita: 'tudo recebido', despesa: 'tudo pago', invest: 'tudo guardado' }[f.k];
  const amt = n ? `${f.k === 'receita' ? '+' : ''}${m0(left)}` : '';
  const lateTxt = late ? `${late} ${late === 1 ? 'vencida' : 'vencidas'}` : '';
  const confTxt = conf ? `${conf} a confirmar` : '';
  const say = [n ? `${n === 1 ? 'falta' : 'faltam'} ${n}, ${amt}` : conf ? '' : allDone, lateTxt, confTxt].filter(Boolean).join(', ');
  return `<h3 class="flow-title"><button class="flow-head flow-btn" data-act="bills-toggle" data-k="${f.k}" aria-expanded="${open}" aria-label="${f.bill}: ${say}. ${open ? 'Fechar' : 'Abrir'}">
    <i class="sw ${f.cls}"></i><span class="flow-name"><b>${f.bill}</b><small>${[n ? `${n === 1 ? 'falta' : 'faltam'} ${n}` : conf ? '' : allDone, confTxt].filter(Boolean).join(' · ')}</small>${lateTxt ? `<span class="flow-late"><span class="flag-ic crit">!</span>${lateTxt}</span>` : ''}</span><span class="flow-amt">${n ? amt : `<span class="flow-ok">${IC.check}</span>`}</span><span class="chev ${open ? 'up' : ''}">${IC.right}</span>
  </button></h3>`;
}

/**
 * Contas separadas em “A receber”, “A pagar” e “A guardar”, para não misturar o que entra com o que sai.
 * No Início (fold), cada parte começa fechada, como os lançamentos da aba Mês, e abre ao tocar na faixa.
 */
export function billsByFlowHTML(list, mk, attr = 'data-act', fold = false) {
  return FLOWS.map((f) => {
    const items = list.filter((b) => b.line.kind === f.k);
    if (!items.length) return '';
    const open = !fold || ctx.ui.openBills.has(f.k);
    const title = fold ? billsFlowTitle(f, items, mk, open) : `<h3 class="flow-head"><i class="sw ${f.cls}"></i><b>${f.bill}</b></h3>`;
    if (!open) return `<div class="flow f-${f.cls} shut">${title}</div>`;
    return `<div class="flow f-${f.cls}">
      ${title}
      <ul class="bills">${items.map((b) => billRowHTML(b, mk, attr)).join('')}</ul>
    </div>`;
  }).join('');
}

/** A fatura do cartão como uma conta em “A pagar”: o total das compras dela, paga quando você marca (ou o extrato mostra). */
export function fatItem(f) {
  const card = M.cardById(S(), f.card);
  const line = { id: `fat:${f.key}`, name: `Fatura ${card ? card.name : 'do cartão'}`, kind: 'despesa', cat: 'cartao', amount: f.total, day: +f.fat.slice(8, 10), fatN: f.n };
  return { line, tx: f.paid ? { v: f.paid.v, d: f.paid.d } : null, mk: f.fat.slice(0, 7), fat: f };
}

/** A fatura que ainda está aberta (vence depois deste mês): quanto já foi comprado nela. */
function nextFatHTML(st, cm) {
  const f = M.faturaIndex(st).find((x) => !x.paid && x.fat.slice(0, 7) > cm);
  if (!f) return '';
  const card = M.cardById(st, f.card);
  return `<button type="button" class="fat-next" data-act="fat-open" data-key="${esc(f.key)}"><span class="emo">💳</span><span class="fat-next-txt">Fatura ${esc(card ? card.name : 'do cartão')} que vence em ${f.fat.slice(8, 10)}/${f.fat.slice(5, 7)}<small>${U.plural(f.n, 'compra', 'compras')} até agora · conta quando for paga</small></span><b>${m0(f.total)}</b></button>`;
}

function billsHTML(c) {
  const st = S();
  // faturas do cartão deste mês (e as vencidas de antes, ainda não pagas) entram como contas
  const fats = c.faturas.map(fatItem);
  const lateF = (c.lateFat || []).map(fatItem);
  const done = c.bills.filter((b) => b.tx).length + fats.filter((b) => b.tx).length;
  const total = c.bills.length + fats.length;
  // as que ficaram em aberto nos meses anteriores vêm primeiro, junto com as deste mês
  const cur = [...c.bills, ...fats].sort((a, b) => !!a.tx - !!b.tx || (a.line.day || 99) - (b.line.day || 99));
  const list = [...c.late.map((x) => ({ line: x.line, tx: null, mk: x.mk, guess: x.guess })), ...lateF, ...cur];
  const lateOpen = [...c.late.filter((x) => !x.guess), ...lateF];
  const months = (arr) => U.listPT([...new Set(arr.map((x) => U.monthName(x.mk)))]);
  return `<section class="card ${reveal()}" id="contas">
    <div class="card-head"><h2>Contas do mês</h2><span class="pill">${done} de ${total}</span></div>
    ${lateOpen.length ? `<p class="card-sub">${U.plural(lateOpen.length, 'conta', 'contas')} de ${months(lateOpen)} ainda em aberto: ${lateOpen.length === 1 ? 'entra' : 'entram'} na sobra prevista até você marcar ou dizer que não vai pagar.</p>` : ''}
    ${billsByFlowHTML(list, c.mk, 'data-act', true)}
    ${nextFatHTML(st, c.mk)}
  </section>`;
}

export function txRowHTML(t) {
  const cat = M.catById(S(), t.c);
  const refund = t.k === 'despesa' && t.v < 0;
  const resg = t.k === 'invest' && t.v < 0; // tirou da reserva (ou de um investimento)
  const sign = t.k === 'receita' || refund ? '+' : t.k === 'despesa' || resg ? '−' : '';
  // conta do plano marcada no “Paguei”/“Recebi”/“Guardei” (não veio do extrato nem foi marcada sozinha)
  const marked = t.p && !t.im && !t.auto && !t.ap ? { receita: 'recebido', invest: 'guardado' }[t.k] || 'pago' : '';
  const card = t.card ? M.cardById(S(), t.card) : null;
  // compra no cartão: a data da compra na frente; depois o cartão e a fatura (a pagar, ou paga em tal dia)
  const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const cardTxt = t.card && !t.rot ? `${card ? `cartão ${esc(card.name)}` : 'cartão'} · ${M.cashed(S(), t) ? `fatura paga em ${dm(t.d)}` : `fatura de ${dm(t.fat)}, a pagar`}` : '';
  const when = t.card && t.buy && !t.rot ? t.buy : t.d;
  const tags = [cardTxt, t.ap ? 'aproximado' : '', t.im && !t.card ? 'extrato' : '', t.auto ? 'automático' : '', marked ? `marcado como ${marked}` : '', t.pm ? `conta de ${U.monthName(t.pm)}` : '', refund ? 'estorno' : '', resg ? 'resgate' : '', t.cv ? 'fechamento do mês' : ''].filter(Boolean).join(' · ');
  return `<li><button class="tx" data-act="tx-open" data-id="${t.id}" data-mk="${t.mk}">
    <span class="emo">${cat.emoji}</span>
    <span class="tx-txt"><b>${esc(t.n || cat.name)}</b><small>${t.n ? esc(cat.name) + ' · ' : ''}${U.dayLabel(when)}${tags ? ' · ' + tags : ''}</small></span>
    <span class="tx-amt k-${refund ? 'receita' : t.k}">${sign}${money(Math.abs(t.v))}</span>
  </button></li>`;
}

// ---------- importar: o hábito principal ----------
/** Sem importar há 7 dias (ou nunca): o lembrete aparece no Início. */
function importDays() {
  const last = S().core.settings.lastImport;
  return last ? U.daysBetween(last, today()) : null;
}
const importDue = () => {
  const d = importDays();
  return d == null || d >= 7;
};

function importCardHTML() {
  const d = importDays();
  return `<section class="card note-card import-card ${reveal()}">
    <span class="note-emo">📥</span>
    <div>
      <h2>${d == null ? 'Importe a fatura ou o extrato' : `Faz ${d} dias da última importação`}</h2>
      <p>O app lança tudo sozinho e só pergunta as dúvidas.</p>
      <button class="btn lime" data-act="import">Importar agora</button>
    </div>
  </section>`;
}

// ---------- fechamento do mês: como foi coberto o que faltou ----------
/** O mês passado terminou faltando e ainda falta responder como ficou: { mk, open, rec }; senão null. */
function closeDue(st) {
  const mk = U.addMonths(curMk(), -1);
  if (!M.txOf(st, mk).length) return null;
  const open = M.closeOpen(st, mk);
  if (open < 100) return null;
  const z = st.core.settings.closeSnooze;
  if (z && z.mk === mk && today() < z.until) return null;
  return { mk, open, rec: M.closeOf(st, mk) };
}

function closeCardHTML({ mk, open, rec }) {
  const mes = U.monthName(mk);
  return `<section class="card note-card close-card ${reveal()}">
    <span class="note-emo">🧮</span>
    <div>
      <h2>${rec ? `${U.cap(mes)}: faltam mais ${m0(open)}` : `${U.cap(mes)} terminou faltando ${m0(open)}`}</h2>
      <p>${rec ? 'Depois da sua resposta entrou mais coisa no mês. Como ficou o resto?' : 'No banco não existe saldo negativo: o que faltou virou dívida ou saiu da reserva. Como ficou?'}</p>
      <div class="row-btns"><button class="btn lime" data-act="close-open" data-mk="${mk}">Responder</button><button class="btn ghost" data-act="close-later" data-mk="${mk}">Depois</button></div>
      <p class="help close-help">Ainda vai importar a fatura ou o extrato de ${mes}? <button class="link small" data-act="import">Importe antes</button></p>
    </div>
  </section>`;
}

/** A resposta em palavras: “no cartão”, “R$ 600 no cartão e R$ 400 da reserva”, “parcelado em 6x de R$ 260”. */
function closeWords(rec, next) {
  const H = M.CLOSE_HOW;
  const one = (p) => (p.how === 'parcelado' ? `parcelado em ${p.n}x de ${m0(p.p)}` : p.how === 'cartao' && p.all ? `no cartão (fatura de ${U.monthName(next)})` : H[p.how].short);
  if (rec.parts.length === 1) return one(rec.parts[0]);
  return U.listPT(rec.parts.map((p) => `${m0(p.v)} ${one(p)}`));
}

/** Aba Mês, mês já fechado: quanto faltou e como ficou (ou o botão para responder). */
function closeLineHTML(st, mk) {
  const g = M.shortfall(st, mk);
  const rec = M.closeOf(st, mk);
  if (g < 100 && !rec) return '';
  const mes = U.cap(U.monthName(mk));
  const open = M.closeOpen(st, mk);
  const act = `data-act="close-open" data-mk="${mk}"`;
  if (!rec)
    return `<div class="close-line" role="note"><span class="cl-ic" aria-hidden="true">🧮</span><p><b>${mes} terminou faltando ${m0(g)}.</b> No banco isso virou dívida ou saiu da reserva.</p><button class="btn small primary" ${act}>Como ficou?</button></div>`;
  const words = closeWords(rec, U.addMonths(mk, 1));
  return `<div class="close-line done" role="note"><span class="cl-ic" aria-hidden="true">🧮</span><p>${g >= 100 ? `Faltaram ${m0(g)}: ${words}.` : `Resposta: ${words}.`}${open >= 100 ? ` <b>Faltam mais ${m0(open)} sem resposta.</b>` : ''}</p><button class="link small" ${act}>alterar</button></div>`;
}

/** Aba Mês: embaixo do saldo anterior negativo, onde ele está (no cartão, no rotativo, no cheque especial). */
function carryWhyHTML(st, mk, carry) {
  if (carry > -100) return '';
  const rec = M.closeOf(st, U.addMonths(mk, -1));
  if (!rec) return '';
  const H = M.CLOSE_HOW;
  const labels = rec.parts.filter((p) => H[p.how].label);
  if (!labels.length) return '';
  const txt =
    labels.length === 1 && labels[0].all
      ? labels[0].how === 'cartao'
        ? `No cartão: entra na fatura de ${U.monthName(mk)}`
        : `${U.cap(H[labels[0].how].short)}, com juros`
      : labels.map((p) => `${m0(p.v)} ${H[p.how].short}`).join(' · ');
  // linha própria, embaixo do saldo anterior: não mexe na largura das colunas de valores
  return `<tr class="carry-why"><td colspan="3"><span class="op" aria-hidden="true"></span>${txt}</td></tr>`;
}

export function homeHTML() {
  rv = 0;
  const st = S();
  const c = M.monthCalc(st, curMk());
  const hasPlan = st.core.plan.length > 0;
  const g = st.core.game;
  const gap = g.lastActive ? U.daysBetween(g.lastActive, today()) : null;
  const sk = G.streakOf(st.core, today());
  const name = st.core.settings.name;
  let h = `<section class="hello ${reveal()}"><p class="eyebrow">${U.longDate(today())}</p><h1>${greeting()}${name ? `, ${esc(name)}` : ''}</h1></section>`;
  if (!hasPlan) h += planCTAHTML();
  h += monthCardHTML(c, hasPlan, M.carryIn(st, c.mk));
  // um aviso por vez: a volta depois de uma pausa, a hora de importar ou o check-in da semana
  const cd = closeDue(st);
  if (cd) h += closeCardHTML(cd);
  else if (gap !== null && gap >= 2) h += comebackHTML(gap);
  else if (importDue()) h += importCardHTML();
  else if (!sk.checkinThisWeek && checkinWindow() && g.lastActive) h += checkinCardHTML();
  if (c.bills.length || c.late.length || c.faturas.length || (c.lateFat || []).length || M.faturaIndex(st).some((f) => !f.paid && f.fat.slice(0, 7) > c.mk)) h += billsHTML(c);
  return h;
}

// ---------- mês (previsto x realizado) ----------
/** Faixa que aparece quando os lançamentos estão filtrados por categoria, com o botão para ver todos de novo. */
function txFilterHTML(st, f) {
  const cat = M.catById(st, f.id);
  const gid = M.groupId(st, f.id);
  // num item, o grupo vai na linha de cima; “Geral” é o que foi lançado direto no grupo, sem escolher um item
  const geral = f.sub && gid === f.id;
  const where = f.sub ? ` · ${M.catById(st, gid).name}` : '';
  return `<div class="tx-filter" role="status">
    <span class="emo">${geral ? '•' : cat.emoji}</span>
    <span class="tf-txt"><small>Mostrando só${esc(where)}</small><b>${geral ? 'Geral' : esc(cat.name)}</b></span>
    <button class="btn small primary" data-act="tx-filter-clear">${IC.close}Ver todos</button>
  </div>`;
}

/**
 * Lançamentos separados em entradas, despesas e investimento; dentro de cada parte, por dia (o mais novo primeiro).
 * Cada parte começa fechada (só a faixa com quantos são e o total) e abre ao tocar na faixa. Filtrado por
 * categoria (fold = false), vem tudo aberto: a lista já é curta e foi pedida.
 */
function txsByFlowHTML(txs, mk, fold = true) {
  const st = S();
  const flows = [...FLOWS, { k: 'cartao', cls: 'out', label: 'No cartão (fatura a pagar)' }];
  return flows.map((fl) => {
    const unpaid = (t) => !M.cashed(st, t);
    const list = fl.k === 'cartao' ? txs.filter(unpaid) : txs.filter((t) => t.k === fl.k && !unpaid(t));
    if (!list.length) return '';
    const total = U.sum(list, (t) => t.v);
    // despesas saem (−), entradas entram (+); estornos podem deixar o total das despesas a favor
    const sign = fl.k === 'receita' ? '+' : fl.k === 'despesa' || fl.k === 'cartao' ? (total < 0 ? '+' : '−') : total < 0 ? '−' : '';
    const open = !fold || ctx.ui.openFlows.has(fl.k);
    const head = `<i class="sw ${fl.cls}"></i><b>${fl.label}</b><small>${list.length}</small><span class="flow-amt">${sign}${money(Math.abs(total))}</span>`;
    const title = fold
      ? `<h3 class="flow-title"><button class="flow-head flow-btn" data-act="flow-toggle" data-k="${fl.k}" aria-expanded="${open}" aria-label="${fl.label}: ${list.length} ${list.length === 1 ? 'lançamento' : 'lançamentos'}, ${sign}${money(Math.abs(total))}. ${open ? 'Fechar' : 'Abrir'}">${head}<span class="chev ${open ? 'up' : ''}">${IC.right}</span></button></h3>`
      : `<h3 class="flow-head">${head}</h3>`;
    if (!open) return `<div class="flow f-${fl.cls} shut">${title}</div>`;
    const byDay = {};
    for (const t of list) (byDay[t.d] ||= []).push({ ...t, mk });
    const days = Object.keys(byDay).sort().reverse();
    return `<div class="flow f-${fl.cls}">
      ${title}
      ${days.map((d) => `<h4 class="day">${U.dayLabel(d)}</h4><ul class="txs">${byDay[d].sort((a, b) => (b.t || 0) - (a.t || 0)).map(txRowHTML).join('')}</ul>`).join('')}
    </div>`;
  }).join('');
}

// a aba Mês redesenha a cada toque: só recalcula quando os lançamentos (do mês e vizinhos) ou o plano mudam
let dblMemo = { sig: '', list: [] };
function doubledCached(st, mk, unpaid) {
  const txSig = (m) => {
    const t = M.txOf(st, m);
    return `${m}:${t.length}:${U.sum(t, (x) => x.v)}:${U.sum(t, (x) => (x.p ? 1 : 0) + (x.c || '').length + (x.n || '').length)}`;
  };
  const sig = [
    mk,
    unpaid,
    st.core.plan.map((l) => `${l.id}:${l.amount}:${l.day || ''}:${l.cat}:${l.type}:${l.rec}:${l.start}:${l.end || ''}:${l.count || ''}`).join(','),
    (st.core.settings.dupSkip || []).length + ':' + (st.core.settings.dupSkip || []).slice(-1),
    ...[U.addMonths(mk, -1), mk, U.addMonths(mk, 1)].map(txSig),
  ].join('|');
  if (dblMemo.sig !== sig) dblMemo = { sig, list: IM.doubledIn(st, mk, { unpaid }) };
  return dblMemo.list;
}

/**
 * Mês: conciliar depois. Pagamentos que entraram em dobro (a conta estava marcada e o extrato trouxe o mesmo
 * pagamento) e, no mês atual e no anterior, lançamentos do extrato que pagam uma conta ainda em aberto.
 */
function doubleHTML(st, mk, cm) {
  if (mk > cm) return '';
  const list = doubledCached(st, mk, mk >= U.addMonths(cm, -1));
  if (!list.length) return '';
  const dbl = list.some((d) => d.mark);
  const open = { despesa: 'a pagar', receita: 'a receber', invest: 'a guardar' };
  const rows = list
    .map((d) => {
      const c = M.catById(st, d.line.cat);
      const mark = d.mark ? `${d.mark.auto ? 'marcada sozinha' : 'marcada por você'} · ${U.dayLabel(d.mark.d).toLowerCase()}` : `ainda ${open[d.line.kind]}`;
      const data = `data-mk="${mk}" data-line="${d.line.id}" data-mark="${d.mark ? d.mark.id : ''}" data-markmk="${d.markMk || ''}" data-txmk="${d.txMk}" data-tx="${d.tx.id}" data-key="${esc(d.key)}"`;
      return `<li class="dbl">
        <div class="cc-row"><span class="cc-tag">Plano</span><span class="cc-txt"><b>${c.emoji} ${esc(d.line.name)}</b><small>${mark}</small></span><span class="cc-amt">${money(d.mark ? d.mark.v : d.line.amount)}</span></div>
        <div class="cc-row"><span class="cc-tag">Extrato</span><span class="cc-txt"><b>${esc(d.tx.n || '')}</b><small>${U.dayLabel(d.tx.d)}</small></span><span class="cc-amt">${money(d.tx.v)}</span></div>
        <div class="row-btns"><button class="btn small lime" data-act="dbl-join" ${data}>${IC.check}${d.mark ? 'Juntar' : 'É esta conta'}</button><button class="btn small ghost" data-act="dbl-skip" ${data}>Não é</button></div>
      </li>`;
    })
    .join('');
  return `<section class="card dbl-card ${reveal()}">
    <div class="card-head"><h2>${dbl ? 'Lançado em dobro?' : 'Conciliar com o plano'}</h2><span class="pill">${list.length}</span></div>
    <p class="card-sub">${
      !dbl
        ? 'Estes lançamentos do extrato parecem pagar contas do plano que ainda estão em aberto.'
        : list.every((d) => d.mark)
          ? 'O extrato trouxe pagamentos que já estavam marcados no plano. Junte para contar uma vez só, com o valor do extrato.'
          : 'O extrato trouxe pagamentos que já estavam marcados no plano (junte para contar uma vez só) ou que pagam contas ainda em aberto.'
    }</p>
    <ul class="dbl-list">${rows}</ul>
  </section>`;
}

/**
 * Mês atual: o que ficou em aberto dos meses anteriores (contas, receitas e faturas do cartão vencidas). Não está no
 * previsto deste mês, que é só o plano dele, mas o Início já conta com isso: a linha diz quanto é, o que é e onde o
 * mês deve fechar. As que parecem pagas (só pedem confirmação) ficam de fora, como no Início.
 * Devolve null (nada em aberto) ou { ref, html(end, close) }: ref é como o aviso do gasto a mais se refere a elas;
 * close = false quando é esse aviso que diz onde o mês fecha (ou quando não há plano: aí o Início mostra o saldo até
 * agora, e não a sobra prevista).
 */
function lateOpenNote(st, c) {
  const items = c.late.filter((x) => !x.guess).map((x) => ({ name: x.line.name, kind: x.line.kind, v: x.v, mk: x.mk }));
  for (const f of c.lateFat || []) {
    const card = M.cardById(st, f.card);
    items.push({ name: `Fatura ${card ? card.name : 'do cartão'}`, kind: 'despesa', v: f.total, mk: f.fat.slice(0, 7) });
  }
  if (!items.length) return null;
  const pay = items.filter((x) => x.kind !== 'receita');
  const rec = items.filter((x) => x.kind === 'receita');
  const mks = [...new Set(items.map((x) => x.mk))].sort();
  const when = U.listPT(mks.map((m) => U.monthName(m)));
  const now = U.monthName(c.mk);
  // com uma só, o total já é o valor dela; com mais, cada uma com o seu (as três primeiras). De mais de um mês, o mês
  // de cada uma (a mesma conta pode estar em aberto em outubro e em novembro)
  const names = (arr) => {
    const label = (x) => esc(x.name) + (mks.length > 1 ? ` de ${U.monthShort(x.mk)}` : '');
    const shown = arr.slice(0, 3).map((x) => (arr.length > 1 ? `${label(x)} ${money(x.v)}` : label(x)));
    return arr.length > 3 ? `${shown.join(', ')} e mais ${arr.length - 3}` : U.listPT(shown);
  };
  const one = items.length === 1;
  let head;
  let tail;
  let ref;
  if (!rec.length) {
    head = `<b>${one ? 'Conta' : 'Contas'} de ${when} em aberto: ${money(-U.sum(pay, (x) => x.v))}</b> (${names(pay)})`;
    tail = one ? 'Não está no previsto de ' + now + ', mas ainda vai sair' : 'Não estão no previsto de ' + now + ', mas ainda vão sair';
    ref = one ? `a conta de ${when} em aberto` : `as contas de ${when} em aberto`;
  } else if (!pay.length) {
    head = `<b>${one ? 'Receita' : 'Receitas'} de ${when} que não ${one ? 'entrou' : 'entraram'}: ${money(U.sum(rec, (x) => x.v), { sign: true })}</b> (${names(rec)})`;
    tail = one ? 'Não está no previsto de ' + now + ', mas ainda deve entrar' : 'Não estão no previsto de ' + now + ', mas ainda devem entrar';
    ref = one ? `a receita de ${when} que não entrou` : `as receitas de ${when} que não entraram`;
  } else {
    head = `<b>Em aberto de ${when}: ${money(-U.sum(pay, (x) => x.v))} a pagar</b> (${names(pay)}) <b>e ${money(U.sum(rec, (x) => x.v), { sign: true })} a receber</b> (${names(rec)})`;
    tail = 'Não estão no previsto de ' + now + ', mas ainda vão sair e entrar';
    ref = `o que está em aberto de ${when}`;
  }
  const them = one ? 'ela' : rec.length && pay.length ? 'isso' : 'elas';
  const kinds = [...new Set(items.map((x) => x.kind))].join(',');
  return {
    ref,
    html: (end, close) => `<div class="over-note late-open" role="note">
      <span class="flag-ic crit">!</span>
      <p>${head}. ${tail}${close ? `: contando ${them}, o mês deve fechar em <b class="${end < 0 ? 'neg' : ''}">${money(end)}</b>, como no Início` : ''}. <button class="link small" data-act="late-go" data-k="${kinds}">${one ? 'Ver a conta' : 'Ver as contas'}</button></p>
    </div>`,
  };
}

/**
 * Aviso embaixo do previsto x realizado: quanto passou do planejado nas despesas e onde (o previsto não muda).
 * No mês atual, conta também o que ainda vai ser pago (a mesma conta das barras) e diz onde o mês deve fechar:
 * o mesmo número do Início (que também conta o que ficou em aberto dos meses anteriores: lateRef).
 */
function overNoteHTML(st, c, carry, isCur, lateRef = '') {
  if (!c.lines.length) return '';
  // os mesmos valores das barras, em reais inteiros (a soma bate com as partes mostradas)
  const overs = Object.values(c.byCat)
    .filter((b) => b.kind === 'despesa' && catOver(b, isCur) > 0)
    .map((b) => ({ b, v: catOver(b, isCur) }))
    .sort((x, y) => y.v - x.v);
  if (!overs.length) return '';
  const total = U.sum(overs, (o) => o.v);
  const names = overs.slice(0, 3).map(({ b, v }) => `${esc(M.catById(st, b.id).name)} (+${m0(v)}${b.prev ? '' : ', fora do plano'})`);
  const more = overs.length - names.length;
  const where = more ? `${names.join(', ')} e mais ${U.plural(more, 'categoria', 'categorias')}` : U.listPT(names);
  const end = carry + c.saldoExp;
  return `<div class="over-note" role="note">
    <span class="flag-ic crit">!</span>
    <p><b>${isCur ? `Este mês deve passar ${m0(total)} do planejado` : `Você passou ${m0(total)} do planejado`}</b> em ${where}.${isCur ? ` Contando isso${lateRef ? ` e ${lateRef}` : ''}, o mês deve fechar em <b class="${end < 0 ? 'neg' : ''}">${money(end)}</b>, como no Início.` : ''}</p>
  </div>`;
}

export function monthHTML() {
  rv = 0;
  const st = S();
  const mk = ctx.ui.mk;
  const c = M.monthCalc(st, mk);
  const cm = curMk();
  const isCur = mk === cm;
  const future = mk > cm;
  const tr = (op, cls, label, p, r) => `<tr><th>${opHTML(op)}<i class="sw ${cls}"></i>${label}</th><td>${mc(p)}</td><td><b>${mc(r)}</b></td></tr>`;
  // como no extrato do banco: o saldo do fim do mês anterior entra no começo deste
  const carry = M.carryIn(st, mk);
  const neg = (v) => (v < 0 ? 'neg' : '');
  // mês atual: o que ficou em aberto dos meses anteriores e o gasto a mais; o último deles diz onde o mês fecha
  const late = isCur ? lateOpenNote(st, c) : null;
  const over = future ? '' : overNoteHTML(st, c, carry, isCur, late ? late.ref : '');

  const f = ctx.ui.txFilter;
  const cats = Object.values(c.byCat)
    .filter((b) => b.kind === 'despesa' && (b.prev || b.real || b.card))
    .sort((a, b) => Math.max(b.prev, b.real) - Math.max(a.prev, a.real));
  const bullets = cats
    .map((b) => {
      const cat = M.catById(st, b.id);
      // mês atual ou futuro: além do que já foi (barra cheia), o que ainda vem pelo plano (listrado): as contas a
      // pagar e o que resta do dia a dia. A barra inteira é onde a categoria deve fechar, a mesma conta do Início.
      const ahead = mk >= cm;
      const spent = Math.max(0, b.real);
      const left = ahead ? Math.max(0, b.verba - b.free) : 0;
      const coming = ahead ? b.open + (b.card || 0) + left : 0;
      const max = Math.max(b.prev, spent + coming);
      const fill = max ? (spent / max) * 100 : 0;
      const more = max ? (coming / max) * 100 : 0;
      const mark = b.prev && max ? (b.prev / max) * 100 : null;
      const overBy = catOver(b, ahead);
      const over = b.prev > 0 && overBy > 0;
      const still = ahead ? [left >= 100 ? `resta ${m0(left)}` : '', b.open ? `falta pagar ${m0(b.open)}` : '', b.card ? `no cartão ${m0(b.card)}` : ''].filter(Boolean).join(' · ') : '';
      const note = over
        ? `<p class="bl-flag"><span class="flag-ic crit">!</span>${m0(overBy)} acima do previsto</p>${still ? `<p class="bl-note">${U.cap(still)}</p>` : ''}`
        : b.prev && ahead
          ? `<p class="bl-note">${still ? U.cap(still) : b.real ? 'Previsto já usado' : 'Nada lançado ainda'}</p>`
          : !b.prev
            ? `<p class="bl-note">Fora do plano${still ? ` · ${still}` : ''}</p>`
            : '';
      const subs = Object.values(c.bySub)
        .filter((x) => M.groupId(st, x.id) === b.id && (x.prev || x.real || x.n))
        .sort((x, y) => Math.max(y.prev, y.real) - Math.max(x.prev, x.real));
      const canOpen = subs.length > 1 || (subs.length === 1 && subs[0].id !== b.id);
      const open = canOpen && ctx.ui.openCats.has(b.id);
      // tocar num item mostra, nos lançamentos, só os daquele item
      const drill = open
        ? `<ul class="drill">${subs
            .map((x) => {
              const sc = M.catById(st, x.id);
              const name = x.id === b.id ? 'Geral' : esc(sc.name);
              const on = !!f && f.sub && f.id === x.id;
              return `<li><button class="d-row${on ? ' on' : ''}" data-act="tx-filter" data-id="${x.id}" data-sub="1" aria-pressed="${on}" aria-label="Ver só os lançamentos de ${name}"><span>${x.id === b.id ? '•' : sc.emoji}</span><span class="d-name">${name}</span><span class="d-val"><b>${m0(x.real)}</b>${x.prev ? ` <small>/ ${m0(x.prev)}</small>` : ''}</span></button></li>`;
            })
            .join('')}</ul>`
        : '';
      const sel = !!f && !f.sub && f.id === b.id;
      return `<li class="bl ${over ? 'over' : ''}">
        <button class="emo emo-btn${sel ? ' on' : ''}" data-act="tx-filter" data-id="${b.id}" aria-pressed="${sel}" aria-label="Ver só os lançamentos de ${esc(cat.name)}">${cat.emoji}</button>
        <div class="bl-main">
          <div class="bl-top">${canOpen ? `<button class="bl-btn" data-act="cat-toggle" data-id="${b.id}" aria-expanded="${open}"><b>${esc(cat.name)}</b><span class="chev ${open ? 'up' : ''}">${IC.right}</span></button>` : `<b>${esc(cat.name)}</b>`}<span><b>${m0(b.real)}</b> <small>/ ${b.prev ? m0(b.prev) : '—'}</small></span></div>
          <div class="bullet" role="img" aria-label="${esc(cat.name)}: ${m0(b.real)} de ${b.prev ? m0(b.prev) : 'sem previsão'}${coming ? `, ainda vêm ${m0(coming)}` : ''}"><i style="width:${fill.toFixed(1)}%"></i>${coming ? `<b style="left:${fill.toFixed(1)}%;width:${more.toFixed(1)}%"></b>` : ''}${mark != null ? `<em style="left:${mark.toFixed(1)}%"></em>` : ''}</div>
          ${note}${drill}
        </div>
      </li>`;
    })
    .join('');

  const txs = f ? c.txs.filter((t) => (f.sub ? t.c === f.id : M.groupId(st, t.c) === f.id)) : c.txs;

  return `<section class="month-nav ${reveal()}">
      <button class="icon-btn" data-act="mk-prev" aria-label="Mês anterior">${IC.left}</button>
      <div><p class="eyebrow">${isCur ? 'Este mês' : mk > cm ? 'Mês futuro · só previsto' : 'Mês passado'}</p><h1>${U.monthLabel(mk)}</h1></div>
      <button class="icon-btn" data-act="mk-next" aria-label="Próximo mês">${IC.right}</button>
    </section>
    ${doubleHTML(st, mk, cm)}
    <section class="card ${reveal()}">
      <table class="pr-table ledger">
        <thead><tr><th></th><th>Previsto</th><th>Realizado</th></tr></thead>
        <tbody>
          <tr class="carry"><th>${opHTML('')}<button class="pr-go" data-act="mk-prev" aria-label="Saldo anterior: ver ${U.monthName(U.addMonths(mk, -1))}">Saldo anterior${IC.right}</button>${future ? '' : ` <button class="link small" data-act="carry-edit" data-mk="${mk}">ajustar</button>`}</th><td class="${neg(carry)}">${mc(carry)}</td><td class="${future ? '' : neg(carry)}">${future ? '—' : mc(carry)}</td></tr>${carryWhyHTML(st, mk, carry)}
          ${GAP_ROW(3)}
        </tbody>
        <tbody class="pr-month">
          ${tr('+', 'in', 'Entradas', c.prev.receita, c.real.receita)}${tr('−', 'out', 'Despesas', c.prev.despesa, c.real.despesa)}${tr('−', 'inv', 'Investimento', c.prev.invest, c.real.invest)}
          <tr class="month-res"><th>${opHTML('')}Saldo do mês</th><td class="${neg(c.saldoPrev)}">${mc(c.saldoPrev)}</td><td class="${future ? '' : neg(c.saldoReal)}">${future ? '—' : mc(c.saldoReal)}</td></tr>
        </tbody>
        <tbody>${GAP_ROW(3)}</tbody>
        <tfoot><tr><th>${opHTML('=')}Saldo final</th><td class="${neg(carry + c.saldoPrev)}">${mc(carry + c.saldoPrev)}</td><td class="${future ? '' : neg(carry + c.saldoReal)}"><b>${future ? '—' : mc(carry + c.saldoReal)}</b></td></tr></tfoot>
      </table>
      ${late ? late.html(carry + c.saldoExp, !over && st.core.plan.length > 0) : ''}
      ${over}
      ${mk < cm ? closeLineHTML(st, mk) : ''}
    </section>
    <section class="card ${reveal()}">
      <div class="card-head"><h2>Gastos por categoria</h2></div>
      <p class="card-sub">Barra: quanto já foi${mk >= cm ? '; listrado: o que ainda vem pelo plano' : ''}. Traço: o previsto. Toque no ícone (ou num item aberto) para ver só os lançamentos dele.</p>
      ${bullets ? `<ul class="bullets">${bullets}</ul>` : `<div class="empty"><p>Sem gastos previstos ou lançados neste mês.</p></div>`}
    </section>
    <section class="card ${reveal()}" id="lancamentos">
      <div class="card-head"><h2>Lançamentos</h2><span class="pill">${f ? `${txs.length} de ${c.txs.length}` : c.txs.length}</span></div>
      ${f ? txFilterHTML(st, f) : ''}
      ${txs.length ? txsByFlowHTML(txs, mk, !f) :`<div class="empty"><p>${f ? 'Nenhum lançamento desta categoria neste mês.' : 'Nenhum lançamento neste mês.'}</p></div>`}
    </section>`;
}

// ---------- plano (projeção) ----------
/**
 * Item dentro de um grupo do plano: mais leve que o grupo e com o nome inteiro à esquerda. O dia do vencimento
 * fica embaixo do valor (como o % embaixo do total do grupo); embaixo do nome, só o que o grupo ainda não diz
 * (mês do gasto anual, em que parcela está, quando acaba).
 */
function planItemHTML(l, mk, { v = l.amount, sel = null } = {}) {
  const cat = M.catById(S(), l.cat);
  const meta = M.planMeta(l, mk);
  const day = M.planDay(l, mk);
  // item de uma meta abre a meta (valor, prazo e o que já foi guardado ficam juntos lá)
  const act = l.goal && M.goalById(S(), l.goal) ? `data-act="goal-open" data-id="${l.goal}"` : `data-act="line-open" data-line="${l.id}"${sel ? ` data-mk="${sel}"` : ''}`;
  return `<li${M.ended(l, mk) ? ' class="ended"' : ''}><button class="pl-item" ${act}>
    <span class="pl-emo">${cat.emoji}</span>
    <span class="pl-txt"><b>${esc(l.name)}</b>${meta ? `<small>${meta}</small>` : ''}</span>
    <span class="pl-amt">${m0(v)}${day ? `<small>dia ${day}</small>` : ''}</span>
  </button></li>`;
}

/** Conferir o plano: por área, o que já está no plano e o que quase toda casa tem e ainda não entrou. */
function planCheckHTML(st, cm) {
  const ck = M.planCheck(st, cm);
  const done = ck.pending === 0;
  const status = done ? `<span class="ck-done"><span class="ok-ic">${IC.check}</span>Conferido</span>` : `<span class="pill">${ck.pending} para conferir</span>`;
  const sug = (c) => `<li class="ck-sug">
      <button class="ck-add" data-act="check-add" data-id="${c.id}" aria-label="Pôr ${esc(c.name)} no plano">${IC.plus}<span>${esc(c.name)}${c.yearly ? ' <small>todo ano</small>' : ''}</span></button>
      <button class="link small" data-act="check-skip" data-id="${c.id}" aria-label="Não tenho ${esc(c.name)}">Não tenho</button>
    </li>`;
  const area = (a) => `<li class="ck-area">
      <div class="ck-head"><span class="ck-emo">${a.emoji}</span><b>${esc(a.name)}</b>${a.pending.length ? '' : `<span class="ok-ic" role="img" aria-label="Conferido">${IC.check}</span>`}</div>
      ${a.items.length ? `<p class="ck-items">${a.items.map((l) => esc(l.name)).join(' · ')}</p>` : ''}
      ${a.pending.length ? `<ul class="ck-sugs">${a.pending.map(sug).join('')}</ul>` : ''}
    </li>`;
  const skipped = ck.skipped.length
    ? `<p class="ck-skipped">Você disse que não tem: ${ck.skipped.map((c) => `<button class="link small" data-act="check-undo" data-id="${c.id}" aria-label="Voltar ${esc(c.name)} para a lista">${esc(c.name)}</button>`).join(', ')}. Toque num deles para voltar à lista.</p>`
    : '';
  return `<details class="card table-card check-card ${reveal()}" data-keep="planCheck" ${ctx.ui.planCheck ? 'open' : ''}>
      <summary><span class="pg-txt"><b>Conferir o plano</b><small>Por área: o que já está e o que costuma ficar de fora</small></span>${status}<span class="chev">${IC.right}</span></summary>
      <p class="card-sub">${done ? 'Nada ficou de fora. Quando a vida mudar, confira de novo.' : 'Toque no item para pôr no plano, ou em “Não tenho” para tirar da lista.'}</p>
      <ul class="ck-list">${ck.areas.map(area).join('')}</ul>
      ${skipped}
    </details>`;
}

/** Barra fina dividida em partes, sem texto: as linhas logo abaixo trazem nome e valor de cada parte. */
function splitBarHTML(parts, label) {
  const shown = parts.filter((p) => p.v > 0);
  if (!shown.length) return '';
  const total = U.sum(shown, (p) => p.v);
  const desc = shown.map((p) => `${p.name}: ${m0(p.v)} (${Math.round((p.v / total) * 100)}%)`).join('; ');
  return `<div class="split-bar" role="img" aria-label="${esc(`${label}. ${desc}`)}">${shown.map((p) => `<i class="${p.cls}" style="flex-grow:${p.v}"></i>`).join('')}</div>`;
}

/** Mês escolhido no gráfico da aba Plano (posição na projeção): o que a pessoa tocou, ou o primeiro mês no vermelho. */
function planSelIndex(rows) {
  const firstNeg = rows.findIndex((r) => r.saldo < 0);
  return Math.min(rows.length - 1, Math.max(0, ctx.ui.planSel ?? firstNeg));
}

/**
 * Itens do plano. Seguem o mês escolhido no gráfico (só o que acontece nele, com os valores dele, como o quadro
 * acima); em “Todos”, a lista inteira com a média por mês. Tocar noutro mês do gráfico refaz só este cartão.
 */
function planItemsHTML(st, cm, rows, anim = '') {
  const plan = st.core.plan;
  const sel = rows[planSelIndex(rows)].mk;
  const all = !!ctx.ui.planAll;
  const mk = all ? cm : sel;
  const s = M.planSplit(st, mk, all ? 12 : 1);
  const out = M.restsOut(st);
  const pct = (v) => (s.renda > 0 ? `${Math.round((v / s.renda) * 100)}%` : '');
  const part = (id) => plan.filter((l) => M.splitPart(l) === id && (all || M.occurs(l, mk)));
  // os grupos do plano são as partes da renda: a mesma cor na barra e na linha do grupo
  const groups = [
    { id: 'receita', cls: 'in', name: 'Renda', v: s.renda, items: part('renda') },
    { id: 'fixas', cls: 'p-fixas', name: 'Contas fixas', v: s.fixas, items: part('fixas') },
    { id: 'verbas', cls: 'p-verbas', name: 'Dia a dia', v: s.verbas, items: part('verbas') },
    { id: 'anuais', cls: 'p-anuais', name: 'Anuais e parcelas', v: s.anuais, sub: all ? 'separe esse valor todo mês' : '', items: part('anuais') },
    { id: 'guardar', cls: 'p-guardar', name: 'Guardar', v: s.guardar, items: part('guardar') },
  ].filter((g) => g.items.length);
  const itemHTML = (l) => (all ? planItemHTML(l, mk) : planItemHTML(l, mk, { v: M.amountIn(l, mk, out), sel: mk }));
  const groupHTML = (gr) => {
    const open = ctx.ui.planOpen.has(gr.id);
    return `<div class="pg${open ? ' open' : ''}">
      <button class="pg-head" data-act="plan-group" data-id="${gr.id}" aria-expanded="${open}">
        <i class="sw ${gr.cls}"></i><span class="pg-txt"><b>${gr.name}</b><small>${gr.sub || U.plural(gr.items.length, 'item', 'itens')}</small></span>
        <span class="pg-amt">${m0(gr.v)}${gr.id === 'receita' ? '' : `<small>${pct(gr.v)}</small>`}</span><span class="chev ${open ? 'up' : ''}">${IC.right}</span>
      </button>
      ${open ? `<ul class="pl-list">${M.planOrder(gr.items, mk).map(itemHTML).join('')}</ul>` : ''}
    </div>`;
  };
  const parts = [...groups.filter((g) => g.id !== 'receita').map((g) => ({ cls: g.cls, name: g.name, v: g.v })), { cls: 'p-sobra', name: 'Sobra livre', v: Math.max(0, s.sobra) }];
  const sobraRow = `<div class="pg pg-static"><div class="pg-head"><i class="sw p-sobra"></i><span class="pg-txt"><b>${s.sobra < 0 ? 'Falta' : 'Sobra livre'}</b></span><span class="pg-amt ${s.sobra < 0 ? 'neg' : ''}">${m0(Math.abs(s.sobra))}<small>${s.sobra < 0 ? '' : pct(s.sobra)}</small></span><span class="chev-space"></span></div></div>`;
  const scope = `<div class="seg full pl-scope" role="group" aria-label="Quais itens mostrar">
      <button type="button" class="${all ? '' : 'on'}" data-act="plan-scope" data-v="mes" aria-pressed="${!all}">${U.monthLabel(sel)}</button>
      <button type="button" class="${all ? 'on' : ''}" data-act="plan-scope" data-v="todos" aria-pressed="${all}">Todos</button>
    </div>`;
  return `<section class="card ${anim}" data-plan-items>
      <div class="card-head"><h2>Itens do plano</h2><button class="btn small lime" data-act="line-new"${all ? '' : ` data-start="${sel}"`}>${IC.plus}Adicionar</button></div>
      ${scope}
      ${
        groups.length
          ? `<p class="eyebrow pg-eyebrow">${all ? 'Média por mês' : `Só o que acontece em ${U.monthName(sel)}${sel === cm ? ', pelo plano' : ''}`}</p>
      ${splitBarHTML(parts, all ? 'Para onde vai a renda, média por mês' : `Para onde vai a renda em ${U.monthLabel(sel)}`)}
      <div class="pg-list">${groups.map(groupHTML).join('')}${sobraRow}</div>`
          : `<p class="card-sub pl-none">Nada no plano em ${U.monthLabel(sel).toLowerCase()}. Toque em “Todos” para ver a lista inteira.</p>`
      }
    </section>`;
}

/** Tocou noutro mês no gráfico: refaz só o cartão dos itens (o gráfico e o resto da página ficam como estão). */
export function refreshPlanItems() {
  const box = document.querySelector('[data-plan-items]');
  if (!box) return;
  const st = S();
  const cm = curMk();
  box.outerHTML = planItemsHTML(st, cm, M.projection(st, cm, 12, { real: true }));
}

export function planHTML() {
  rv = 0;
  const st = S();
  const plan = st.core.plan;
  if (!plan.length) return planCTAHTML();
  const cm = curMk();
  const rows = M.projection(st, cm, 12, { real: true });
  const last = rows[rows.length - 1];
  const neg = rows.filter((r) => r.saldo < 0);
  const redMonths = neg.length > 4 ? `${neg.slice(0, 3).map((r) => U.monthShortYear(r.mk)).join(', ')} e mais ${neg.length - 3}` : U.listPT(neg.map((r) => U.monthShortYear(r.mk)));
  const redText = neg.length
    ? `<span class="flag-ic crit">!</span><span>${esc(redMonths)} ${neg.length === 1 ? 'fecha' : 'fecham'} no vermelho. Toque no mês para ver o porquê.</span>`
    : `<span class="ok-ic">${IC.check}</span><span>Nenhum mês no vermelho.</span>`;

  return `<section class="card ${reveal()}">
      <p class="hero-label">Sobra acumulada em 12 meses</p>
      <p class="hero ${last.acc < 0 ? 'neg' : ''}">${heroMoney(last.acc, { cents: false })}</p>
      <p class="hero-sub">${redText}</p>
      ${legendHTML()}
      <div class="chart-box" data-chart="plan"></div>
      <div class="m-detail" data-month-detail aria-live="polite"></div>
    </section>
    ${planItemsHTML(st, cm, rows, reveal())}
    ${planCheckHTML(st, cm)}
    <details class="card table-card ${reveal()}" data-keep="planTable" ${ctx.ui.planTable ? 'open' : ''}>
      <summary><span class="pg-txt"><b>Tabela mês a mês</b><small>Como na planilha: entra, sai, sobra e acumulado</small></span><span class="chev">${IC.right}</span></summary>
      <table class="proj-table">
        <thead><tr><th>Mês</th><th>Entra</th><th>Sai</th><th>Sobra</th><th>Acumulado</th></tr></thead>
        <tbody>${rows
          .map(
            (r) =>
              `<tr class="${r.saldo < 0 ? 'row-neg' : ''}"><th>${U.monthShortYear(r.mk)}</th><td>${U.num(r.receita)}</td><td>${U.num(r.despesa + r.invest)}</td><td>${r.saldo < 0 ? '<span class="flag-ic crit">!</span>' : ''}${U.num(r.saldo)}</td><td class="${r.acc < 0 ? 'neg' : 'muted'}">${U.num(r.acc)}</td></tr>${r.extras.length ? `<tr class="extras"><td colspan="5">${esc(r.extras.map((l) => l.name).join(' · '))}</td></tr>` : ''}`
          )
          .join('')}</tbody>
      </table>
      <p class="card-sub">“Sai” inclui o que você guarda. “Acumulado” parte do saldo que veio do mês passado e soma a sobra de cada mês, se o resto sair como planejado.</p>
    </details>`;
}

// ---------- metas e investimentos ----------
/** Uma linha de progresso: reserva, metas e investimentos usam o mesmo formato. */
function progressRow({ act, id = '', emoji, name, pct = null, line }) {
  return `<li><button class="goal" data-act="${act}"${id ? ` data-id="${id}"` : ''}>
    <span class="emo">${emoji}</span>
    <span class="g-main">
      <span class="g-top"><b>${name}</b>${pct != null ? `<span class="g-pct">${pct}%</span>` : ''}</span>
      ${pct != null ? `<span class="meter inv" role="img" aria-label="${pct}%"><i style="width:${pct}%"></i></span>` : ''}
      <small>${line}</small>
    </span>
  </button></li>`;
}

function reserveRow(st, cm) {
  const cv = M.custoDeVida(st, cm);
  const res = M.reserveBalance(st);
  const goal = st.core.settings.reserveGoalMonths || 6;
  const months = cv ? res / cv : 0;
  return progressRow({
    act: 'reserve-edit',
    emoji: '🛟',
    name: 'Reserva de emergência',
    pct: cv ? Math.round(Math.min(1, Math.max(0, months / goal)) * 100) : null,
    line: cv ? `${m0(res)} de ${m0(cv * goal)} · ${months.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} de ${goal} meses` : `${m0(res)} guardados`,
  });
}

function goalRow(g, i) {
  const status = i.reached
    ? ' · 🎉 alcançada'
    : i.overdue || i.late
      ? ' · <span class="late"><span class="flag-ic crit">!</span> atrasada</span>'
      : '';
  return progressRow({
    act: 'goal-open',
    id: g.id,
    emoji: esc(g.emoji || '🎯'),
    name: esc(g.name),
    pct: Math.round(i.pct * 100),
    line: `${m0(i.saved)} de ${m0(i.target)}${i.planned ? ` · ${m0(i.planned)}/mês` : ''}${g.due ? ` · até ${U.monthShortYear(g.due)}` : ''}${status}`,
  });
}

export function goalsHTML() {
  rv = 0;
  const st = S();
  const cm = curMk();
  const sv = M.savings(st, cm);
  const by = M.investByCat(st);
  const active = M.activeGoals(st)
    .map((g) => ({ g, i: M.goalInfo(st, g, cm, by) }))
    .sort((a, b) => (a.g.due || '9999').localeCompare(b.g.due || '9999'));
  const done = (st.core.goals || []).filter((g) => g.done);
  const doneList = ctx.ui.showDoneGoals
    ? `<ul class="goals done">${done
        .map((g) => {
          const i = M.goalInfo(st, g, cm, by);
          return progressRow({ act: 'goal-open', id: g.id, emoji: esc(g.emoji || '🎯'), name: esc(g.name), line: `Concluída · juntou ${m0(i.saved)}` });
        })
        .join('')}</ul>`
    : '';

  return `<section class="card ${reveal()}">
      <p class="hero-label">Guardado até agora</p>
      <p class="hero">${heroMoney(sv.total)}</p>
      <p class="hero-sub">Em 12 meses, no ritmo do plano: <b>${m0(sv.in12)}</b></p>
    </section>
    <section class="card ${reveal()}">
      <div class="card-head"><h2>Minhas metas</h2><button class="btn small lime" data-act="goal-new">${IC.plus}Nova meta</button></div>
      <ul class="goals">
        ${reserveRow(st, cm)}
        ${active.map(({ g, i }) => goalRow(g, i)).join('')}
        ${progressRow({ act: 'invest-edit', emoji: '💼', name: 'Outros investimentos', line: sv.other ? m0(sv.other) : 'Toque para informar' })}
      </ul>
      ${active.length ? '' : `<div class="cat-chips goal-ideas">${M.GOAL_IDEAS.map((x, k) => `<button type="button" class="cchip sm" data-act="goal-new" data-idea="${k}"><span>${x.emoji}</span>${esc(x.name)}</button>`).join('')}</div>`}
      ${done.length ? `<button class="link more" data-act="goals-done">${ctx.ui.showDoneGoals ? 'Esconder concluídas' : `Ver concluídas (${done.length})`}</button>${doneList}` : ''}
    </section>`;
}

// ---------- conquistas ----------
export function gameHTML() {
  rv = 0;
  const st = S();
  const g = st.core.game;
  const lv = G.levelOf(g.xp);
  const sk = G.streakOf(st.core, today());
  const earned = G.BADGES.filter((b) => g.badges[b.id]).length;
  return `<section class="page-head ${reveal()}"><h1>Conquistas</h1></section>
    <section class="card level-card ${reveal()}">
      <div class="lv-badge"><span>${lv.level}</span></div>
      <div class="lv-txt"><p class="eyebrow">Nível ${lv.level}</p><h2>${lv.name}</h2>
        <div class="xpbar" role="img" aria-label="${Math.round(lv.pct * 100)}% para o próximo nível"><i style="width:${(lv.pct * 100).toFixed(1)}%"></i></div>
        <p class="muted">${g.xp} XP${lv.to ? ` · faltam ${lv.to - g.xp} para “${lv.nextName}”` : ' · nível máximo!'}</p></div>
    </section>
    <section class="card ${reveal()}">
      <div class="card-head"><h2>🔥 ${sk.current} ${sk.current === 1 ? 'semana' : 'semanas'} em dia</h2><span class="pill">recorde ${sk.best}</span></div>
      <div class="weeks" role="img" aria-label="Últimas 12 semanas">${sk.weeks.map((w) => `<span class="wk ${w.active ? 'on' : ''} ${w.checkin ? 'ck' : ''} ${w.current ? 'cur' : ''}"></span>`).join('')}</div>
    </section>
    <section class="card ${reveal()}">
      <div class="card-head"><h2>Medalhas</h2><span class="pill">${earned}/${G.BADGES.length}</span></div>
      <div class="badges compact">${G.BADGES.map((b) => `<button type="button" class="badge ${g.badges[b.id] ? 'on' : ''}" data-act="badge-info" data-id="${b.id}"><span class="b-emo">${b.emoji}</span><b>${b.name}</b></button>`).join('')}</div>
    </section>`;
}

// ---------- gráficos ----------
/** Sinal da conta na primeira coluna (+, −, =); vazio só guarda o lugar, para os nomes ficarem alinhados. */
const opHTML = (op) => `<span class="op" aria-hidden="true">${op}</span>`;
/** Espaço entre o saldo anterior, o bloco do mês e o saldo final. */
const GAP_ROW = (n) => `<tr class="pr-gap" aria-hidden="true"><td colspan="${n}"></td></tr>`;

/**
 * Valores de um mês da projeção (painel fixo abaixo do gráfico, na aba Plano), com a mesma conta da aba Mês:
 * o acumulado do mês anterior (tocar mostra aquele mês), + entra, − despesas, − investimento (o bloco do mês,
 * com a sobra dele), = acumulado.
 */
function monthDetailHTML(r, i = 0) {
  const neg = r.saldo < 0;
  const cls = (v) => (v < 0 ? ' class="neg"' : '');
  const row = (op, sw, label, v) => `<tr><th>${opHTML(op)}${sw}${label}</th><td${cls(v)}>${mc(v)}</td></tr>`;
  return `<div class="md-head"><b>${U.monthLabel(r.mk)}</b>${neg ? '<span class="md-flag"><span class="flag-ic crit">!</span>no vermelho</span>' : ''}</div>
    <table class="md-table ledger">
      <tbody>
        <tr class="carry"><th>${opHTML('')}<button class="pr-go" data-act="plan-prev" data-i="${i}" aria-label="Saldo anterior: ver ${U.monthName(U.addMonths(r.mk, -1))}">Saldo anterior${IC.right}</button></th><td${cls(r.start)}>${mc(r.start)}</td></tr>
        ${GAP_ROW(2)}
      </tbody>
      <tbody class="pr-month">
        ${row('+', '<i class="sw in"></i>', 'Entra', r.receita)}${row('−', '<i class="sw out"></i>', 'Despesas', r.despesa)}${row('−', '<i class="sw inv"></i>', 'Investimento', r.invest)}
        <tr class="month-res"><th>${opHTML('')}Sobra do mês</th><td${cls(r.saldo)}>${mc(r.saldo)}</td></tr>
      </tbody>
      <tbody>${GAP_ROW(2)}</tbody>
      <tfoot><tr><th>${opHTML('=')}<i class="sw-line"></i>Acumulado</th><td${cls(r.acc)}>${mc(r.acc)}</td></tr></tfoot>
    </table>
    ${r.extras.length ? `<p class="md-extras">Extras do mês: ${esc(U.listPT(r.extras.map((l) => l.name)))}</p>` : ''}`;
}

/**
 * Monta o gráfico de projeção. Com panel, tocar num mês mostra os valores no painel (aba Plano);
 * sem panel, num balão ao lado da coluna.
 */
export function mountChart(box, rows, { panel = null, initial = 0, onSelect = null } = {}) {
  if (!box) return;
  const w = box.clientWidth || 320;
  box.innerHTML = projectionSVG(rows, w) + (panel ? '' : '<div class="c-tip" hidden></div>');
  const svgEl = box.querySelector('svg');
  const tip = box.querySelector('.c-tip');
  const mark = (i) => {
    $$('.c-hit', svgEl).forEach((h) => h.classList.toggle('on', +h.dataset.tip === i));
    $$('.c-accdot', svgEl).forEach((d) => d.classList.toggle('on', +d.dataset.i === i));
  };
  const show = (i) => {
    const r = rows[i];
    if (!r) return;
    mark(i);
    if (panel) {
      panel.innerHTML = monthDetailHTML(r, i);
      if (onSelect) onSelect(i);
      return;
    }
    tip.innerHTML = `<b>${U.monthLabel(r.mk)}</b>
      <span><i class="sw in"></i>Entradas<em>${m0(r.receita)}</em></span>
      <span><i class="sw out"></i>Despesas<em>${m0(r.despesa)}</em></span>
      <span><i class="sw inv"></i>Investimento<em>${m0(r.invest)}</em></span>
      <span class="tip-total">Sobra<em class="${r.saldo < 0 ? 'neg' : ''}">${m0(r.saldo)}</em></span>
      <span><i class="sw-line"></i>Acumulado<em class="${r.acc < 0 ? 'neg' : ''}">${m0(r.acc)}</em></span>
      ${r.extras.length ? `<small>${esc(r.extras.map((l) => l.name).join(' · '))}</small>` : ''}`;
    tip.hidden = false;
    const hit = svgEl.querySelector(`.c-hit[data-tip="${i}"]`);
    const x = +hit.getAttribute('x');
    const sw = +hit.getAttribute('width');
    const tw = tip.offsetWidth;
    // ao lado da coluna, para não cobrir as barras que estão sendo lidas
    const left = x + sw / 2 < w / 2 ? x + sw + 4 : x - tw - 4;
    tip.style.left = `${U.clamp(left, 0, w - tw)}px`;
  };
  const hide = () => {
    if (panel) return;
    tip.hidden = true;
    mark(-1);
  };
  svgEl.addEventListener('pointerover', (e) => {
    const h = e.target.closest('.c-hit');
    if (h && !panel) show(+h.dataset.tip);
  });
  svgEl.addEventListener('click', (e) => {
    const h = e.target.closest('.c-hit');
    if (h) show(+h.dataset.tip);
  });
  svgEl.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') hide();
  });
  if (panel) show(Math.min(rows.length - 1, Math.max(0, initial)));
}

export function mountCharts(root) {
  for (const box of $$('[data-chart]', root)) {
    const kind = box.dataset.chart;
    if (kind === 'home') mountChart(box, M.projection(S(), curMk(), 6, { real: true }));
    else if (kind === 'plan') {
      const rows = M.projection(S(), curMk(), 12, { real: true });
      mountChart(box, rows, {
        panel: root.querySelector('[data-month-detail]'),
        initial: planSelIndex(rows),
        // a lista dos itens segue o mês escolhido
        onSelect: (i) => {
          const same = planSelIndex(rows) === i;
          ctx.ui.planSel = i;
          if (!same) refreshPlanItems();
        },
      });
    } else if (box._rows) mountChart(box, box._rows);
  }
}
