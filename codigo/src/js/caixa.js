// Aba Caixa: o saldo, as entradas e saídas do mês e a lista dia a dia, como no extrato do banco. E as folhas dela:
// lançar, editar, fatura do cartão e ajustar o saldo.
import { ctx, today, curMk } from './ctx.js';
import * as U from './util.js';
import * as M from './model.js';
import * as A from './actions.js';
import { IC, $, $$, openSheet, sheetHead, confirmDialog, toast, vibrate } from './ui.js';
import { openCardEditor } from './cardsui.js';
import { catBrowserHTML, catPickerHTML, catPickerClick, createFromSearch } from './catui.js';
import { openImport } from './importui.js';

const S = () => ctx.S;
const { esc, money } = U;
const rerender = () => ctx.render();
/** Valor sem o “R$” (nas listas): “−123,40”, “+4.590,21”. */
export const nf = (c, sign = false) => money(c, { sign }).replace(/R\$ /, '');
const dm = (d) => `${+d.slice(8, 10)} ${U.monthShort(d)}`;
const cardName = (id) => {
  const c = M.cardById(S(), id);
  return c ? c.name : 'do cartão';
};

/** “2 compras”; a fatura que só tem o resto da anterior (rotativo) diz isso. */
const compras = (n) => (n ? U.plural(n, 'compra', 'compras') : 'resto da anterior');

// =============== TELA ===============
function rowHTML(r) {
  if (r.fat) {
    const f = r.fat;
    return `<li><button class="row" data-act="fat-open" data-key="${f.key}"><span class="emo">💳</span><span class="row-txt"><b>Fatura ${esc(cardName(f.card))}</b><small>${compras(f.n)}</small></span><span class="row-amt">${nf(r.v)}</span></button></li>`;
  }
  const t = r.tx.t;
  const cat = M.catById(S(), t.c);
  const sub = t.n && t.n !== cat.name ? cat.name : '';
  return `<li><button class="row" data-act="tx-open" data-id="${t.id}" data-mk="${r.tx.mk}"><span class="emo">${cat.emoji}</span><span class="row-txt"><b>${esc(t.n || cat.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="row-amt${r.v > 0 ? ' pos' : ''}">${nf(r.v, true)}</span></button></li>`;
}

function payRowHTML(f) {
  const late = f.fat < today();
  return `<li><button class="row" data-act="fat-open" data-key="${f.key}"><span class="emo">💳</span><span class="row-txt"><b>Fatura ${esc(cardName(f.card))}</b><small class="${late ? 'late' : ''}">${late ? 'venceu' : 'vence'} ${dm(f.fat)} · ${compras(f.n)}</small></span><span class="row-amt">${nf(-f.total)}</span></button></li>`;
}

export function caixaHTML() {
  const st = S();
  const mk = ctx.ui.mk;
  const cm = curMk();
  const flow = M.monthFlow(st, mk);
  const pay = M.faturasAPagar(st, mk);
  const bal = M.saldo(st);
  const nothing = !Object.values(st.months).some((b) => b.tx.length) && !st.core.settings.balanceStart;
  const head = U.monthLabel(mk, mk.slice(0, 4) !== cm.slice(0, 4));
  const days = flow.days
    .map(
      (d) => `<section class="sec"><h3 class="sec-h"><span>${U.dayLabel(d.d)}</span><span class="sec-bal" title="Saldo no fim do dia">${nf(d.end)}</span></h3><ul class="rows">${d.rows.map(rowHTML).join('')}</ul></section>`
    )
    .join('');
  const empty = nothing
    ? `<div class="welcome"><p>Comece pelo saldo da sua conta hoje. Depois, lance o que entra e sai pelo <b>+</b>, ou importe o extrato do banco.</p><div class="row-btns col"><button class="btn primary" data-act="saldo">Informar o saldo</button><button class="btn ghost" data-act="import">Importar extrato</button></div></div>`
    : `<p class="none">${mk > cm ? 'Nada lançado neste mês ainda.' : 'Nenhuma entrada ou saída neste mês.'}</p>`;
  return `<div class="cx">
    <button class="bal" data-act="saldo" aria-label="Saldo: ${esc(money(bal))}. Tocar para ajustar">
      <span class="bal-lbl">Saldo</span>
      <span class="bal-val${bal < 0 ? ' neg' : ''}">${money(bal)}</span>
    </button>
    <nav class="mnav" aria-label="Mês">
      <button class="icon-btn" data-act="mk-prev" aria-label="Mês anterior">${IC.left}</button>
      <h2>${esc(head)}</h2>
      <button class="icon-btn" data-act="mk-next" aria-label="Próximo mês">${IC.right}</button>
    </nav>
    <div class="io">
      <div><span>Entradas</span><b class="${flow.entradas ? 'pos' : ''}">${nf(flow.entradas)}</b></div>
      <div><span>Saídas</span><b>${nf(flow.saidas)}</b></div>
    </div>
    ${pay.length ? `<section class="sec"><h3 class="sec-h"><span>A pagar</span></h3><ul class="rows">${pay.map(payRowHTML).join('')}</ul></section>` : ''}
    ${days || empty}
  </div>`;
}

// =============== LANÇAR ===============
/** Novo lançamento: valor no teclado, toque na categoria e pronto. side: 'out' (saída) ou 'in' (entrada). */
export function openAdd(side = 'out') {
  const q = { side, kind: side === 'in' ? 'receita' : 'despesa', cents: 0, cat: null, date: today(), note: '', card: null, sug: null };
  const cardsNow = () => S().core.cards || [];
  const cardHint = () => {
    const c = M.cardById(S(), q.card);
    const f = c ? M.dueFor(c, q.date) : null;
    return c ? `💳 ${esc(c.name)}: sai da conta quando a fatura de ${dm(f)} for paga.` : '';
  };
  const maxCents = 9999999999;
  const baseKind = () => (q.side === 'in' ? 'receita' : 'despesa');
  const dateOptions = () => {
    let o = '';
    for (let i = 0; i < 7; i++) {
      const d = U.addDays(today(), -i);
      o += `<option value="${d}" ${d === q.date ? 'selected' : ''}>${i === 0 ? 'Hoje' : i === 1 ? 'Ontem' : U.dayLabel(d)}</option>`;
    }
    if (U.daysBetween(q.date, today()) > 6 || q.date > today()) o += `<option value="${q.date}" selected>${U.dayLabel(q.date)}</option>`;
    return o + '<option value="outra">Outra data…</option>';
  };
  /** “Mais” na saída: os gastos e, no fim, guardar e investir (aplicação também é saída da conta). */
  const moreHTML = (txt) => {
    if (q.side === 'in') return catBrowserHTML('receita', txt, 'data-cat');
    const inv = !txt.trim() || M.searchCats(S(), 'invest', txt).length ? `<h4 class="more-kind">Guardar e investir</h4>${catBrowserHTML('invest', txt, 'data-cat')}` : '';
    return catBrowserHTML('despesa', txt, 'data-cat') + inv;
  };

  const html = `<div class="qa">
    <header class="qa-head">
      <div class="seg" role="tablist" aria-label="Tipo">
        <button type="button" data-side="out">Saída</button><button type="button" data-side="in">Entrada</button>
      </div>
      <div class="qa-head-actions"><button type="button" class="icon-btn" data-qa-import aria-label="Importar extrato ou fatura" title="Importar extrato">${IC.download}</button><button class="icon-btn" data-sheet-close aria-label="Fechar">${IC.close}</button></div>
    </header>
    <div class="qa-amount zero" aria-live="polite"><span class="cur">R$</span><span class="val">0,00</span></div>
    <div class="qa-meta">
      <label class="date-chip">${IC.month}<select data-f="date" aria-label="Data"></select><input type="date" data-f="date2" hidden></label>
      <button type="button" class="date-chip cc-chip" data-cc aria-pressed="false" aria-label="Compra no cartão de crédito" title="Compra no cartão de crédito">💳</button>
      <input class="qa-note" data-f="note" placeholder="Descrição" maxlength="80" aria-label="Descrição">
    </div>
    <p class="qa-hint"></p>
    <div class="qa-pick" hidden></div>
    <div class="qa-cats" role="group" aria-label="Categoria"></div>
    <div class="qa-more" hidden><div class="search"><input type="search" placeholder="Buscar ou criar: pilates, farmácia, uber…" data-more-q aria-label="Buscar categoria"></div><div class="cat-browser" data-more-list></div><button type="button" class="link center" data-more-close>Voltar ao teclado</button></div>
    <div class="keypad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'del'].map((k) => `<button type="button" data-key="${k}" aria-label="${k === 'del' ? 'Apagar' : k}">${k === 'del' ? IC.backspace : k}</button>`).join('')}</div>
    <button type="button" class="btn primary wide qa-save" disabled>Salvar</button>
  </div>`;

  openSheet(html, {
    cls: 'sheet-tall',
    label: 'Novo lançamento',
    onMount: (el, close) => {
      const amountEl = $('.qa-amount', el);
      const valEl = $('.val', el);
      const saveBtn = $('.qa-save', el);
      const dateSel = $('[data-f="date"]', el);
      const date2 = $('[data-f="date2"]', el);
      const noteEl = $('[data-f="note"]', el);
      const hintEl = $('.qa-hint', el);
      const setHint = (txt = '') => {
        hintEl.innerHTML = txt;
        hintEl.hidden = !txt;
      };
      const matcher = M.buildMatcher(S());
      const drawPick = () => {
        const pick = $('.qa-pick', el);
        const visible = !!(q.cat && $(`.qa-cats [data-cat="${q.cat}"]`, el));
        let h = '';
        if (q.cat && !visible) {
          const c = M.catById(S(), q.cat);
          h = `<span class="pill-sel">${c.emoji} ${esc(M.catPath(S(), q.cat))}</span>`;
        } else if (q.sug && q.sug !== q.cat) {
          const c = M.catById(S(), q.sug);
          h = `<button type="button" class="pill-sug" data-cat="${c.id}">Sugestão: ${c.emoji} ${esc(c.name)}</button>`;
        }
        pick.innerHTML = h;
        pick.hidden = !h;
      };
      const closeMore = () => {
        $('.qa-more', el).hidden = true;
        $('.qa-cats', el).hidden = false;
        $('.keypad', el).hidden = false;
      };
      const drawCard = () => {
        const ccb = $('[data-cc]', el);
        ccb.hidden = q.kind !== 'despesa';
        ccb.classList.toggle('on', !!q.card && q.kind === 'despesa');
        ccb.setAttribute('aria-pressed', String(!!q.card && q.kind === 'despesa'));
        setHint(q.card && q.kind === 'despesa' ? cardHint() : '');
      };
      const drawSide = () => {
        $$('.seg [data-side]', el).forEach((b) => b.classList.toggle('on', b.dataset.side === q.side));
        const { list, more } = M.quickCats(S(), baseKind());
        $('.qa-cats', el).innerHTML =
          list.map((c) => `<button type="button" class="cat ${c.id === q.cat ? 'on' : ''}" data-cat="${c.id}"><span class="emo">${c.emoji}</span><span class="cat-name">${esc(c.name)}</span></button>`).join('') +
          (more || q.side === 'out' ? `<button type="button" class="cat" data-more-open><span class="emo more-emo">${IC.dots}</span><span class="cat-name">Mais</span></button>` : '');
        el.querySelector('.qa').dataset.kind = q.side === 'in' ? 'receita' : 'despesa';
        drawCard();
        drawPick();
      };
      const drawAmount = () => {
        valEl.textContent = nf(q.cents);
        amountEl.classList.toggle('zero', !q.cents);
        saveBtn.disabled = !(q.cents && q.cat);
      };
      const drawDate = () => (dateSel.innerHTML = dateOptions());

      const save = () => {
        if (!q.cents || !q.cat) return;
        const card = q.kind === 'despesa' ? q.card : null;
        const res = A.addTx({ v: q.cents, k: q.kind, c: q.cat, d: q.date, n: q.note, card });
        const cat = M.catById(S(), q.cat);
        close();
        vibrate(14);
        if (!card && res.m !== ctx.ui.mk) ctx.ui.mk = res.m;
        rerender();
        const cardTxt = card ? `<br><small>💳 Na fatura de ${dm(res.t.fat)}: sai da conta quando ela for paga.</small>` : '';
        toast(`${cat.emoji} ${esc(q.note || cat.name)} · <b>${money(q.cents)}</b>${cardTxt}`, {
          action: {
            label: 'Desfazer',
            fn: () => {
              A.removeTx(res.m, res.t.id);
              rerender();
              toast('Lançamento desfeito.');
            },
          },
        });
      };

      const choose = (id) => {
        q.cat = id;
        const c = M.catById(S(), id);
        q.kind = q.side === 'in' ? 'receita' : c.kind === 'invest' ? 'invest' : 'despesa';
        $$('.qa-cats [data-cat]', el).forEach((b) => b.classList.toggle('on', b.dataset.cat === q.cat));
        drawCard();
        if (q.cents) return save();
        closeMore();
        drawPick();
        amountEl.classList.remove('shake');
        void amountEl.offsetWidth;
        amountEl.classList.add('shake');
        setHint('Agora digite o valor.');
        drawAmount();
      };

      el.addEventListener('input', (e) => {
        if (e.target.matches('[data-more-q]')) $('[data-more-list]', el).innerHTML = moreHTML(e.target.value);
      });
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-qa-import]')) {
          close();
          setTimeout(() => openImport(), 150);
          return;
        }
        if (e.target.closest('[data-more-open]')) {
          $('.qa-more', el).hidden = false;
          $('.qa-cats', el).hidden = true;
          $('.keypad', el).hidden = true;
          $('[data-more-q]', el).value = '';
          $('[data-more-list]', el).innerHTML = moreHTML('');
          return;
        }
        if (e.target.closest('[data-more-close]')) return closeMore();
        const ccb = e.target.closest('[data-cc]');
        if (ccb) {
          const cards = cardsNow();
          // sem cartão cadastrado: cadastra agora e já liga
          if (!cards.length) {
            openCardEditor(null, (c) => {
              q.card = c.id;
              drawCard();
            });
            return;
          }
          // nenhum → primeiro cartão → segundo… → nenhum
          const i = cards.findIndex((c) => c.id === q.card);
          q.card = i + 1 < cards.length ? cards[i + 1].id : null;
          drawCard();
          return;
        }
        const sd = e.target.closest('[data-side]');
        if (sd) {
          q.side = sd.dataset.side;
          q.kind = baseKind();
          q.cat = null;
          q.sug = M.suggestCat(S(), q.kind, q.note, matcher);
          closeMore();
          drawSide();
          drawAmount();
          return;
        }
        const key = e.target.closest('[data-key]');
        if (key) {
          const v = key.dataset.key;
          if (v === 'del') q.cents = Math.floor(q.cents / 10);
          else if (v === '00') q.cents = Math.min(maxCents, q.cents * 100);
          else q.cents = Math.min(maxCents, q.cents * 10 + +v);
          vibrate(6);
          drawAmount();
          return;
        }
        const nc = createFromSearch(e, q.kind === 'invest' ? 'despesa' : q.kind);
        if (nc) {
          nc.then((c) => c && choose(c.id));
          return;
        }
        const c = e.target.closest('[data-cat]');
        if (c) return choose(c.dataset.cat);
        if (e.target.closest('.qa-save')) save();
      });
      dateSel.addEventListener('change', () => {
        if (dateSel.value === 'outra') {
          dateSel.hidden = true;
          date2.hidden = false;
          date2.value = q.date;
          date2.max = today();
          try {
            date2.showPicker ? date2.showPicker() : date2.focus();
          } catch {
            date2.focus();
          }
        } else q.date = dateSel.value;
        drawCard();
      });
      const endDate2 = () => {
        if (date2.hidden) return;
        if (date2.value && date2.value <= today()) q.date = date2.value;
        date2.hidden = true;
        dateSel.hidden = false;
        drawDate();
        drawCard();
      };
      date2.addEventListener('change', endDate2);
      date2.addEventListener('blur', endDate2);
      noteEl.addEventListener('input', () => {
        q.note = noteEl.value;
        q.sug = M.suggestCat(S(), baseKind(), q.note, matcher);
        drawPick();
      });
      noteEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          noteEl.blur();
        }
      });
      el.addEventListener('keydown', (e) => {
        if (e.target === noteEl || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
        if (/^\d$/.test(e.key)) q.cents = Math.min(maxCents, q.cents * 10 + +e.key);
        else if (e.key === 'Backspace') q.cents = Math.floor(q.cents / 10);
        else if (e.key === 'Enter') return save();
        else return;
        e.preventDefault();
        drawAmount();
      });
      drawSide();
      drawAmount();
      drawDate();
      setTimeout(() => saveBtn.closest('.sheet').focus?.(), 50);
    },
  });
}

// =============== EDITAR ===============
export function openTxEdit(mk, id) {
  const t = A.findTx(mk, id);
  if (!t) return;
  // o resto de uma fatura paga em parte é mexido pela fatura
  if (t.rot) return openFatura(t.card, t.fat);
  const cards = S().core.cards || [];
  const canCard = t.k === 'despesa' && (cards.length || t.card);
  const isIn = M.signed(t) > 0;
  const neg = t.v < 0; // estorno ou resgate: o valor continua negativo
  const dv = t.buy || t.d;
  let cat = t.c;
  openSheet(
    `${sheetHead(isIn ? 'Entrada' : 'Saída')}
    <form class="form">
      <label class="field"><span>Valor</span><div class="money-in"><span>R$</span><input name="v" inputmode="decimal" value="${U.moneyInput(t.v)}" required></div></label>
      <label class="field"><span>Descrição</span><input name="n" value="${esc(t.n || '')}" maxlength="80" placeholder="Opcional"></label>
      <label class="field"><span>${t.card ? 'Data da compra' : 'Data'}</span><input type="date" name="d" value="${dv}" ${dv > today() ? '' : `max="${today()}"`} required></label>
      ${
        canCard
          ? `<label class="field"><span>Pagamento</span><select name="card"><option value="">Débito, Pix ou dinheiro</option>${cards.map((c) => `<option value="${c.id}" ${c.id === t.card ? 'selected' : ''}>💳 Cartão ${esc(c.name)}</option>`).join('')}${t.card && !cards.some((c) => c.id === t.card) ? `<option value="${t.card}" selected>💳 Cartão (tirado da lista)</option>` : ''}</select>
        ${t.card ? `<small class="help">Na fatura de ${dm(t.fat)}${M.cashed(S(), t) ? ', já paga' : ''}.</small>` : ''}</label>`
          : ''
      }
      <div class="field"><span>Categoria</span><div class="cat-picker">${catPickerHTML(t.k, t.c)}</div></div>
      <div class="row-btns"><button type="button" class="btn ghost danger-text" data-del>Excluir</button><button class="btn primary" type="submit">Salvar</button></div>
    </form>`,
    {
      onMount: (el, close) => {
        const form = $('form', el);
        el.addEventListener('click', async (e) => {
          if (
            catPickerClick(e, (cid) => {
              cat = cid;
              $('.cat-picker', el).innerHTML = catPickerHTML(t.k, cat);
            })
          )
            return;
          if (e.target.closest('[data-del]')) {
            const ok = await confirmDialog({ title: 'Excluir lançamento?', text: `${esc(t.n || M.catById(S(), t.c).name)} · ${money(t.v)}`, ok: 'Excluir', danger: true });
            if (!ok) return;
            const removed = A.removeTx(mk, id);
            close();
            rerender();
            toast('Lançamento excluído.', { action: { label: 'Desfazer', fn: () => (A.restoreTx(removed), rerender()) } });
          }
        });
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const v = U.parseMoney(form.elements.v.value);
          if (v <= 0) return form.elements.v.focus();
          const patch = { v: neg ? -v : v, n: form.elements.n.value.trim(), d: form.elements.d.value || dv, c: cat };
          if (form.elements.card) patch.card = form.elements.card.value || null;
          A.updateTx(mk, id, patch);
          close();
          rerender();
          toast('Lançamento atualizado.');
        });
      },
    }
  );
}

// =============== FATURA ===============
/** A fatura: as compras dela e “Paguei” (com o valor; pagou menos, o resto vai para a próxima fatura, no rotativo). */
export function openFatura(cardId, fat) {
  const st = S();
  const f = M.faturaIndex(st).find((x) => x.card === cardId && x.fat === fat);
  if (!f) return;
  const name = cardName(cardId);
  const nf2 = M.nextDue(M.cardById(st, cardId), fat);
  const rows = f.txs
    .map(({ t, mk }) => ({ t, mk }))
    .sort((a, b) => (b.t.buy || b.t.d).localeCompare(a.t.buy || a.t.d))
    .map(({ t, mk }) => {
      const cat = M.catById(st, t.c);
      return `<li><button class="row" data-tx="${t.id}" data-mk="${mk}"><span class="emo">${cat.emoji}</span><span class="row-txt"><b>${esc(t.n || cat.name)}</b><small>${t.rot ? 'rotativo' : `${dm(t.buy || t.d)}${t.n && t.n !== cat.name ? ` · ${esc(cat.name)}` : ''}`}</small></span><span class="row-amt${t.v < 0 ? ' pos' : ''}">${nf(-t.v, true)}</span></button></li>`;
    })
    .join('');
  const late = !f.paid && fat < today();
  // paga em parte: o resto saiu desta fatura (rot 'out') e entrou na seguinte; o total é o das compras
  const out = f.txs.find(({ t }) => t.rot === 'out');
  const total = f.total - (out ? out.t.v : 0);
  const paidNote = !f.paid
    ? ''
    : out
      ? `O resto (${money(-out.t.v)}) foi para a fatura de ${dm(nf2)}.`
      : f.paid.v < total
        ? `Pago ${money(total - f.paid.v)} a menos que o total.`
        : '';
  openSheet(
    `${sheetHead(`Fatura ${esc(name)}`, `${late ? 'Venceu' : 'Vence'} em ${U.longDate(fat).toLowerCase()}`)}
    <div class="io">
      <div><span>Total</span><b>${money(total)}</b></div>
      <div><span>${f.paid ? `Paga em ${dm(f.paid.d)}` : 'Compras'}</span><b>${f.paid ? money(f.paid.v) : f.n}</b></div>
    </div>
    ${
      f.paid
        ? `${paidNote ? `<p class="help">${paidNote}</p>` : ''}
      <div class="row-btns"><button type="button" class="btn ghost" data-unpay>Desmarcar o pagamento</button></div>`
        : `<form class="form" data-pay>
        <div class="two">
          <label class="field"><span>Quanto pagou</span><div class="money-in"><span>R$</span><input name="v" inputmode="decimal" value="${U.moneyInput(f.total)}" required></div></label>
          <label class="field"><span>Quando</span><input type="date" name="d" value="${today()}" max="${today()}"></label>
        </div>
        <label class="tog rest-tog" data-rest-wrap hidden><input type="checkbox" name="rest" checked><span data-rest-txt></span></label>
        <button class="btn primary wide" type="submit">Paguei</button>
      </form>`
    }
    <h3 class="sec-h"><span>Compras</span></h3>
    <ul class="rows">${rows}</ul>`,
    {
      cls: 'sheet-tall',
      label: `Fatura ${name}`,
      onMount: (el, close) => {
        const form = $('[data-pay]', el);
        if (form) {
          const drawRest = () => {
            const v = U.parseMoney(form.elements.v.value);
            const wrap = $('[data-rest-wrap]', el);
            wrap.hidden = !(v > 0 && f.total - v >= 100);
            if (!wrap.hidden) $('[data-rest-txt]', el).textContent = `Passar o resto (${money(f.total - v)}) para a fatura de ${dm(nf2)}`;
          };
          form.elements.v.addEventListener('input', drawRest);
          form.addEventListener('submit', (e) => {
            e.preventDefault();
            const v = U.parseMoney(form.elements.v.value);
            if (v <= 0) return form.elements.v.focus();
            const d = form.elements.d.value || today();
            A.payFatura(cardId, fat, v, d, form.elements.rest.checked);
            close();
            ctx.ui.mk = U.mkOf(d);
            rerender();
            toast(`Fatura ${esc(name)} paga: ${money(v)}.`, { action: { label: 'Desfazer', fn: () => (A.unpayFatura(cardId, fat), rerender()) } });
          });
        }
        const un = $('[data-unpay]', el);
        if (un)
          un.addEventListener('click', () => {
            const u = A.unpayFatura(cardId, fat);
            close();
            rerender();
            toast(`Pagamento da fatura ${esc(name)} desmarcado.`, { action: { label: 'Desfazer', fn: () => (u && A.payFatura(cardId, fat, u.v, u.d, u.rest), rerender()) } });
          });
        el.addEventListener('click', (e) => {
          const tx = e.target.closest('[data-tx]');
          if (!tx) return;
          close();
          setTimeout(() => openTxEdit(tx.dataset.mk, tx.dataset.tx), 150);
        });
      },
    }
  );
}

// =============== SALDO ===============
/** Ajustar o saldo para ficar igual ao do banco (primeira vez: o saldo de hoje). */
export function openSaldo({ first = false } = {}) {
  const cur = M.saldo(S());
  openSheet(
    `${sheetHead(first ? 'Bem-vindo ao Folga' : 'Saldo da conta', first ? 'Quanto você tem na conta hoje?' : 'Igual ao do banco, hoje.')}
    <form class="form">
      <label class="field"><span>Saldo</span><div class="money-in"><span>R$</span><input name="v" inputmode="decimal" value="${cur ? U.moneyInput(cur) : ''}" placeholder="0,00"></div></label>
      <label class="tog inline"><input type="checkbox" name="neg" ${cur < 0 ? 'checked' : ''}><span>Está negativo (no cheque especial)</span></label>
      <div class="row-btns">${first ? '<button type="button" class="btn ghost" data-sheet-close>Depois</button>' : ''}<button class="btn primary" type="submit">${first ? 'Começar' : 'Salvar'}</button></div>
    </form>`,
    {
      label: 'Saldo da conta',
      onMount: (el, close) => {
        const form = $('form', el);
        setTimeout(() => form.elements.v.focus(), 250);
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const v = Math.abs(U.parseMoney(form.elements.v.value)) * (form.elements.neg.checked ? -1 : 1);
          const before = S().core.settings.balanceStart || 0;
          A.setSaldo(v);
          close();
          rerender();
          toast(`Saldo: <b>${money(v)}</b>.`, {
            action: { label: 'Desfazer', fn: () => (A.setBalanceStart(before), rerender()) },
          });
        });
      },
      onClose: () => first && A.markOnboarded(),
    }
  );
}
