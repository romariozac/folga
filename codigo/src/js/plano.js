// Aba Planejamento: o que você tem a receber e a gastar no mês e quanto vai sobrar. Fica à parte do caixa: não se liga
// aos lançamentos. Um item “todo mês” aparece sozinho nos meses seguintes; mudar o valor pergunta se é só neste mês ou
// deste mês em diante.
import { ctx, curMk } from './ctx.js';
import * as U from './util.js';
import * as M from './model.js';
import * as A from './actions.js';
import { $, $$, IC, openSheet, sheetHead, choiceDialog, confirmDialog, toast } from './ui.js';
import { nf } from './caixa.js';

const S = () => ctx.S;
const { esc, money } = U;
const rerender = () => ctx.render();
const mes = (mk) => U.monthName(mk);

/** Texto curto do item no mês (só quando não é o de sempre). */
function metaOf(l, mk) {
  if (l.over && l.over[mk] != null) return 'só neste mês';
  if (l.rec === 'parcelas' && (l.count || 1) > 1) {
    const p = M.parcelaOf(l, mk);
    return `parcela ${p.n} de ${p.total}`;
  }
  if (l.rec === 'anual') return 'todo ano';
  return '';
}

function lineRowHTML({ l, v }, mk) {
  const meta = metaOf(l, mk);
  return `<li><button class="row" data-act="line-open" data-id="${l.id}"><span class="row-txt"><b>${esc(l.name)}</b>${meta ? `<small>${meta}</small>` : ''}</span><span class="row-amt">${nf(v)}</span></button></li>`;
}

export function planoHTML() {
  const st = S();
  const mk = ctx.ui.mk;
  const cm = curMk();
  const p = M.planMonth(st, mk);
  const head = U.monthLabel(mk, mk.slice(0, 4) !== cm.slice(0, 4));
  const group = (title, kind, list) => `<section class="sec">
      <h3 class="sec-h"><span>${title}</span></h3>
      ${list.length ? `<ul class="rows">${list.map((x) => lineRowHTML(x, mk)).join('')}</ul>` : ''}
      <button class="add-line" data-act="line-new" data-k="${kind}">${IC.plus}Adicionar</button>
    </section>`;
  const none = !st.core.plan.length;
  return `<div class="pl">
    <div class="bal static">
      <span class="bal-lbl">Sobra</span>
      <span class="bal-val${p.sobra < 0 ? ' neg' : ''}">${money(p.sobra)}</span>
    </div>
    <nav class="mnav" aria-label="Mês">
      <button class="icon-btn" data-act="mk-prev" aria-label="Mês anterior">${IC.left}</button>
      <h2>${esc(head)}</h2>
      <button class="icon-btn" data-act="mk-next" aria-label="Próximo mês">${IC.right}</button>
    </nav>
    <div class="io">
      <div><span>A receber</span><b>${nf(p.totR)}</b></div>
      <div><span>A gastar</span><b>${nf(p.totG)}</b></div>
    </div>
    ${none ? '<p class="welcome-line">Anote o que você tem a receber e a gastar no mês. A sobra aparece em cima, e o que for “todo mês” já entra nos meses seguintes.</p>' : ''}
    ${group('A receber', 'receita', p.receber)}
    ${group('A gastar', 'despesa', p.gastar)}
  </div>`;
}

// =============== ITEM ===============
const REC_OPTS = (mk) => [
  ['mensal', 'Todo mês'],
  ['unico', `Só em ${mes(mk)}`],
  ['parcelas', 'Em parcelas'],
  ['anual', `Todo ano em ${mes(mk)}`],
];

/** Novo item (kind: 'receita' ou 'despesa') ou editar um item, olhando o mês mk. */
export function openLine(id = null, { kind = 'despesa' } = {}) {
  const st = S();
  const mk = ctx.ui.mk;
  const l = id ? A.lineById(id) : null;
  if (id && !l) return;
  const isIn = l ? l.kind === 'receita' : kind === 'receita';
  const vNow = l ? (l.over && l.over[mk] != null ? l.over[mk] : l.amount) : 0;
  // anual em outro mês: mostra o mês dele no texto
  const recOpts = REC_OPTS(mk).map(([v, label]) => [v, v === 'anual' && l && l.rec === 'anual' ? `Todo ano (${(l.months || []).map((m) => U.MES_CURTO[m - 1]).join(', ')})` : label]);
  const rec = l ? l.rec || 'mensal' : 'mensal';
  // parcelas: o total (um item que continua outro guarda as de antes em pfrom)
  const before = l && l.rec === 'parcelas' ? l.pfrom || 0 : 0;
  const count = l && l.rec === 'parcelas' ? (l.count || 1) + before : 10;
  openSheet(
    `${sheetHead(l ? esc(l.name) : isIn ? 'A receber' : 'A gastar', l ? `${isIn ? 'A receber' : 'A gastar'} · ${U.monthLabel(mk)}` : U.monthLabel(mk))}
    <form class="form">
      ${l ? '' : `<div class="seg full" data-kind><button type="button" data-v="receita" class="${isIn ? 'on' : ''}">A receber</button><button type="button" data-v="despesa" class="${isIn ? '' : 'on'}">A gastar</button></div>`}
      <label class="field"><span>Nome</span><input name="name" maxlength="40" value="${esc(l ? l.name : '')}" placeholder="${isIn ? 'Ex.: Salário' : 'Ex.: Aluguel, Mercado'}" required></label>
      <label class="field"><span>Valor${l && M.repeats(l) ? ` em ${mes(mk)}` : ''}</span><div class="money-in"><span>R$</span><input name="v" inputmode="decimal" value="${vNow ? U.moneyInput(vNow) : ''}" placeholder="0,00" required></div></label>
      <div class="two${rec === 'parcelas' ? '' : ' one'}" data-recwrap>
        <label class="field"><span>Repete</span><select name="rec">${recOpts.map(([v, label]) => `<option value="${v}" ${v === rec ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
        <label class="field" data-count ${rec === 'parcelas' ? '' : 'hidden'}><span>Parcelas</span><input name="count" type="number" inputmode="numeric" min="2" max="120" value="${count}"></label>
      </div>
      <div class="row-btns">${l ? '<button type="button" class="btn ghost danger-text" data-del>Excluir</button>' : ''}<button class="btn primary" type="submit">Salvar</button></div>
    </form>`,
    {
      label: l ? `Item ${l.name}` : 'Novo item do planejamento',
      onMount: (el, close) => {
        const form = $('form', el);
        let k = l ? l.kind : kind === 'receita' ? 'receita' : 'despesa';
        if (!l) setTimeout(() => form.elements.name.focus(), 250);
        form.elements.rec.addEventListener('change', () => {
          const p = form.elements.rec.value === 'parcelas';
          $('[data-count]', el).hidden = !p;
          $('[data-recwrap]', el).classList.toggle('one', !p);
        });
        el.addEventListener('click', async (e) => {
          const kb = e.target.closest('[data-kind] [data-v]');
          if (kb) {
            k = kb.dataset.v;
            $$('[data-kind] [data-v]', el).forEach((b) => b.classList.toggle('on', b === kb));
            form.elements.name.placeholder = k === 'receita' ? 'Ex.: Salário' : 'Ex.: Aluguel, Mercado';
            return;
          }
          if (e.target.closest('[data-del]')) {
            const snap = A.planSnapshot();
            let done = null;
            if (M.repeats(l)) {
              const first = mk <= l.start;
              const v = await choiceDialog({
                title: `Excluir ${esc(l.name)}?`,
                options: [
                  { v: 'month', label: `Só de ${mes(mk)}` },
                  { v: 'on', label: first ? 'De todos os meses' : `De ${mes(mk)} em diante`, cls: 'danger' },
                ],
              });
              if (!v) return;
              if (v === 'month') A.setLineMonth(l.id, mk, 0);
              else if (first) A.deleteLine(l.id);
              else A.splitLine(l.id, null, mk);
              done = v === 'month' ? `Tirado de ${mes(mk)}.` : first ? 'Item excluído.' : `Tirado de ${mes(mk)} em diante.`;
            } else {
              const ok = await confirmDialog({ title: `Excluir ${esc(l.name)}?`, text: money(vNow), ok: 'Excluir', danger: true });
              if (!ok) return;
              A.deleteLine(l.id);
              done = 'Item excluído.';
            }
            close();
            rerender();
            toast(done, { action: { label: 'Desfazer', fn: () => (A.restorePlan(snap), rerender()) } });
          }
        });
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = U.cap(form.elements.name.value.trim().replace(/\s+/g, ' '));
          const v = Math.abs(U.parseMoney(form.elements.v.value));
          if (!name) return form.elements.name.focus();
          if (!v) return form.elements.v.focus();
          const recV = form.elements.rec.value;
          const cnt = U.clamp(Math.round(+form.elements.count.value || 1), 1, 120);
          const shape = (base) => {
            const o = { ...base, name, kind: k, rec: recV };
            delete o.count;
            delete o.months;
            if (recV === 'parcelas') o.count = Math.max(1, cnt - before);
            else delete o.pfrom;
            if (recV === 'anual') o.months = l && l.rec === 'anual' && l.months && l.months.length ? l.months : [+mk.slice(5, 7)];
            return o;
          };
          const snap = A.planSnapshot();
          let msg = '';
          if (!l) {
            const cat = M.suggestCat(st, k, name) || (k === 'receita' ? 'outras_rec' : 'outros');
            A.saveLine(shape({ id: U.uid(), cat, amount: v, start: mk }));
            msg = `${esc(name)}: ${money(v)}${recV === 'mensal' ? ' por mês' : ''}.`;
          } else {
            const same = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
            const edited = shape({ ...l, amount: v });
            const structural = !same(edited.rec, l.rec) || !same(edited.count, l.count) || !same(edited.months, l.months) || edited.kind !== l.kind;
            const valueChanged = v !== vNow;
            const first = mk <= (l.start || mk);
            if (!M.repeats(l) || (!structural && !valueChanged)) {
              // só uma vez, ou só o nome: muda o item inteiro
              A.saveLine({ ...edited, amount: M.repeats(l) ? l.amount : v });
              msg = 'Item atualizado.';
            } else if (!structural) {
              const when = await choiceDialog({
                title: `Mudar ${esc(l.name)} para ${money(v)}`,
                options: [
                  { v: 'month', label: `Só em ${mes(mk)}` },
                  { v: 'on', label: first ? 'Em todos os meses' : `De ${mes(mk)} em diante`, cls: 'primary' },
                ],
              });
              if (!when) return;
              if (when === 'month') {
                A.saveLine({ ...edited, amount: l.amount, over: l.over });
                A.setLineMonth(l.id, mk, v);
                msg = `${esc(name)}: ${money(v)} só em ${mes(mk)}.`;
              } else if (first) {
                const over = { ...(l.over || {}) };
                delete over[mk];
                const o = { ...edited };
                if (Object.keys(over).length) o.over = over;
                else delete o.over;
                A.saveLine(o);
                msg = `${esc(name)}: ${money(v)} em todos os meses.`;
              } else {
                A.splitLine(l.id, edited, mk);
                msg = `${esc(name)}: ${money(v)} de ${mes(mk)} em diante.`;
              }
            } else if (first) {
              A.saveLine(edited);
              msg = 'Item atualizado.';
            } else {
              // mudou como repete: vale deste mês em diante (os meses de antes continuam como estavam)
              A.splitLine(l.id, edited, mk);
              msg = `Atualizado de ${mes(mk)} em diante.`;
            }
          }
          close();
          rerender();
          toast(msg, { action: { label: 'Desfazer', fn: () => (A.restorePlan(snap), rerender()) } });
        });
      },
    }
  );
}
