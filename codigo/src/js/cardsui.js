// Cartões de crédito: cadastrar (nome, dia do fechamento e do vencimento), editar e tirar. Com o regime de caixa, a
// compra no cartão conta no vencimento da fatura em que ela cai.
import { ctx } from './ctx.js';
import * as U from './util.js';
import * as M from './model.js';
import * as A from './actions.js';
import { IC, $, openSheet, sheetHead, confirmDialog, toast } from './ui.js';

const S = () => ctx.S;
const { esc } = U;
const rerender = () => ctx.render();
const dayOpts = (sel) => Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${sel === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('');

/** Exemplo do que o fechamento e o vencimento querem dizer, com uma compra de hoje. */
function exampleTxt(close, due) {
  const today = U.isoDate();
  const f = M.dueFor({ close, due }, today);
  return `Compra de hoje (${U.dayLabel(today).toLowerCase()}) entra na fatura que vence em ${f.slice(8, 10)}/${f.slice(5, 7)}: é quando o dinheiro sai da conta.`;
}

/** Criar ou editar um cartão. onSave(card) é chamado depois de salvar. */
export function openCardEditor(card = null, onSave = null) {
  const c = card || { name: '', close: 2, due: 9 };
  openSheet(
    `${sheetHead(card ? 'Editar cartão' : 'Novo cartão', 'As compras no cartão contam no vencimento da fatura em que caem.')}
    <form class="form">
      <label class="field"><span>Nome</span><input name="name" maxlength="30" value="${esc(c.name)}" placeholder="Ex.: Itaú, Nubank" required></label>
      <div class="two">
        <label class="field"><span>Dia do fechamento</span><select name="close">${dayOpts(c.close)}</select></label>
        <label class="field"><span>Dia do vencimento</span><select name="due">${dayOpts(c.due)}</select></label>
      </div>
      <p class="help" data-ex>${exampleTxt(c.close, c.due)}</p>
      <p class="help">Compras a partir do dia do fechamento vão para a fatura seguinte.</p>
      <div class="row-btns">${card ? '<button type="button" class="btn ghost danger-text" data-del>Tirar cartão</button>' : ''}<button class="btn primary" type="submit">Salvar</button></div>
    </form>`,
    {
      label: card ? 'Editar cartão' : 'Novo cartão',
      onMount: (el, close) => {
        const form = $('form', el);
        form.addEventListener('change', () => ($('[data-ex]', el).textContent = exampleTxt(+form.elements.close.value, +form.elements.due.value)));
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = form.elements.name.value.trim();
          if (!name) return form.elements.name.focus();
          const saved = A.saveCard({ id: card ? card.id : null, name, close: +form.elements.close.value, due: +form.elements.due.value });
          close();
          rerender();
          toast(card ? 'Cartão atualizado.' : `Cartão ${esc(saved.name)} cadastrado.`);
          if (onSave) onSave(saved);
        });
        const del = $('[data-del]', el);
        if (del)
          del.addEventListener('click', async () => {
            const ok = await confirmDialog({ title: `Tirar o cartão ${esc(card.name)}?`, text: 'As compras já lançadas nele continuam, nas faturas delas. Ele só deixa de aparecer para compras novas.', ok: 'Tirar', danger: true });
            if (!ok) return;
            A.removeCard(card.id);
            close();
            rerender();
            toast('Cartão tirado.');
          });
      },
    }
  );
}

/** Ajustes › Cartões de crédito: a lista, com “Adicionar cartão”. */
export function openCards() {
  const cards = S().core.cards || [];
  openSheet(
    `${sheetHead('Cartões de crédito', 'A compra no cartão conta quando a fatura é paga, no vencimento: como no extrato do banco.')}
    <div class="set-list">${cards
      .map((c) => `<button type="button" class="set-row" data-card="${c.id}"><span>💳</span><span>${esc(c.name)}<small>fecha dia ${c.close} · vence dia ${c.due}</small></span></button>`)
      .join('')}</div>
    ${cards.length ? '' : '<p class="card-sub">Nenhum cartão ainda.</p>'}
    <button type="button" class="btn primary wide" data-new>${IC.plus}Adicionar cartão</button>`,
    {
      label: 'Cartões de crédito',
      onMount: (el, close) => {
        el.addEventListener('click', (e) => {
          const b = e.target.closest('[data-card]');
          if (b) {
            close();
            setTimeout(() => openCardEditor(M.cardById(S(), b.dataset.card), () => setTimeout(openCards, 300)), 150);
            return;
          }
          if (e.target.closest('[data-new]')) {
            close();
            setTimeout(() => openCardEditor(null, () => setTimeout(openCards, 300)), 150);
          }
        });
      },
    }
  );
}
