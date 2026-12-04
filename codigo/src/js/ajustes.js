// Ajustes: saldo, cartões, categorias, tema, backup e exportações.
import { ctx, today, curMk } from './ctx.js';
import * as U from './util.js';
import * as M from './model.js';
import * as A from './actions.js';
import { store } from './store.js';
import { IC, $$, openSheet, sheetHead, confirmDialog, toast } from './ui.js';
import { openCards } from './cardsui.js';
import { openCategories } from './catui.js';
import { openImport } from './importui.js';
import { openSaldo } from './caixa.js';

const S = () => ctx.S;
const { esc } = U;
const rerender = () => ctx.render();

async function offerFile(filename, text, mime) {
  const C = window.claude;
  if (C && typeof C.use === 'function') {
    try {
      const dl = await C.use('downloads');
      if (dl) {
        await dl.save({ filename, data: text });
        toast('Arquivo salvo.');
        return;
      }
    } catch (e) {
      if (e && e.code === 'declined') return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast('Não deu para baixar aqui, então o conteúdo foi copiado. Cole num arquivo para guardar.');
    } catch {
      openSheet(`${sheetHead(esc(filename))}<p class="help">Copie o texto abaixo e guarde num arquivo.</p><textarea class="dump" readonly>${esc(text)}</textarea>`);
    }
    return;
  }
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  toast('Arquivo baixado.');
}

const SYNC_TEXT = {
  local: [IC.device, 'Salvo neste aparelho'],
  connecting: [IC.cloud, 'Conectando à sua conta…'],
  synced: [IC.cloud, 'Sincronizado na sua conta (privado)'],
  offline: [IC.cloud, 'Sem conexão: salvo aqui e sincroniza depois'],
  quota: [IC.cloud, 'Espaço na nuvem cheio: faça um backup'],
  error: [IC.cloud, 'Erro ao sincronizar: faça um backup'],
};

export function openSettings() {
  const st = S();
  const s = st.core.settings;
  const [ic, txt] = SYNC_TEXT[store.status] || SYNC_TEXT.local;
  const warn = !store.lsOK && store.mode !== 'cloud';
  const row = (k, emo, label, sub = '') => `<button type="button" class="set-row" data-s="${k}"><span>${emo}</span><span>${label}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
  const nCards = (st.core.cards || []).length;
  openSheet(
    `${sheetHead('Ajustes')}
    <div class="settings form">
      ${warn ? '<p class="warn-box"><span class="flag-ic crit">!</span>Este navegador não está deixando salvar dados. Faça backups ou abra o app por outro navegador.</p>' : ''}
      <div class="set-list">
        ${row('saldo', '🏦', 'Saldo da conta', U.money(M.saldo(st)))}
        ${row('cards', '💳', 'Cartões de crédito', nCards ? U.listPT(st.core.cards.map((c) => esc(c.name))) : 'Nenhum')}
        ${row('cats', '🏷️', 'Categorias')}
        ${row('importar', '📥', 'Importar extrato ou fatura')}
      </div>
      <div class="field"><span>Tema</span><div class="seg full" data-seg="theme">${[
        ['auto', 'Automático'],
        ['light', 'Claro'],
        ['dark', 'Escuro'],
      ]
        .map(([v, l]) => `<button type="button" data-v="${v}" class="${(s.theme || 'auto') === v ? 'on' : ''}">${l}</button>`)
        .join('')}</div></div>
      <div class="set-list">
        ${row('backup', '💾', 'Fazer backup')}
        <label class="set-row"><span>📂</span><span>Restaurar backup<small>Substitui os dados atuais</small></span><input type="file" accept=".json,application/json" data-s="restore" hidden></label>
        ${row('lanc', '🧾', 'Exportar lançamentos', 'Planilha .csv')}
        ${row('plano', '🗓️', 'Exportar planejamento', '12 meses, planilha .csv')}
        ${row('instalar', '📲', 'Usar como app no celular')}
      </div>
      <div class="set-list">
        ${row('reset', '🗑️', 'Apagar todos os dados').replace('class="set-row"', 'class="set-row danger"')}
      </div>
      <p class="sync-line">${ic}<span>${txt}</span></p>
    </div>`,
    {
      cls: 'sheet-tall',
      label: 'Ajustes',
      onMount: (el, close) => {
        el.querySelector('[data-s="restore"]').addEventListener('change', async (e) => {
          const file = e.target.files && e.target.files[0];
          e.target.value = '';
          if (!file) return;
          let data = null;
          try {
            data = JSON.parse(await file.text());
          } catch {
            data = null;
          }
          if (!data || !data.core || !data.months) return toast('Esse arquivo não parece um backup do Folga.');
          const ok = await confirmDialog({ title: 'Restaurar este backup?', text: 'Os dados atuais serão substituídos pelos do arquivo.', ok: 'Restaurar' });
          if (!ok) return;
          store.replaceAll(data);
          close();
          rerender();
          toast('Backup restaurado.');
        });
        el.addEventListener('click', async (e) => {
          const th = e.target.closest('[data-seg="theme"] [data-v]');
          if (th) {
            s.theme = th.dataset.v;
            $$('[data-seg="theme"] [data-v]', el).forEach((b) => b.classList.toggle('on', b === th));
            store.save(['core']);
            rerender();
            return;
          }
          const b = e.target.closest('button[data-s]');
          if (!b) return;
          const k = b.dataset.s;
          const later = (fn) => {
            close();
            setTimeout(fn, 150);
          };
          if (k === 'saldo') later(() => openSaldo());
          else if (k === 'cards') later(() => openCards());
          else if (k === 'cats') openCategories();
          else if (k === 'importar') later(() => openImport());
          else if (k === 'backup') offerFile(`folga-backup-${today()}.json`, A.backupJSON(), 'application/json');
          else if (k === 'lanc') offerFile(`folga-lancamentos-${today()}.csv`, A.lancamentosCSV(), 'text/csv');
          else if (k === 'plano') offerFile(`folga-planejamento-${curMk()}.csv`, A.planejamentoCSV(curMk()), 'text/csv');
          else if (k === 'instalar') openInstall();
          else if (k === 'reset') {
            const ok = await confirmDialog({ title: 'Apagar tudo?', text: 'Lançamentos, planejamento, cartões e categorias criadas serão apagados. Faça um backup antes, se quiser guardar.', ok: 'Apagar tudo', danger: true });
            if (!ok) return;
            store.replaceAll(M.emptyState());
            close();
            ctx.ui.tab = 'caixa';
            ctx.ui.mk = curMk();
            rerender();
          }
        });
      },
    }
  );
}

function openInstall() {
  const inArtifact = !!(window.claude && typeof window.claude.use === 'function');
  openSheet(
    `${sheetHead('Usar como app no celular')}
    <div class="prose">
      ${
        inArtifact
          ? `<p>Pelo link do Claude, seus dados ficam na sua conta e aparecem em qualquer aparelho em que você abrir o link. No Android: abra o link no Chrome, toque em <b>⋮</b> e em <b>Adicionar à tela inicial</b>.</p>
      <p>A versão instalável (com o ícone do Folga, leitura de prints e uso sem internet) está em <b>romariozac.github.io/folga</b>. Para levar seus dados: aqui, <b>Fazer backup</b>; lá, <b>Restaurar backup</b>.</p>`
          : `<h3>Android (Chrome)</h3>
      <ol><li>Toque no menu <b>⋮</b>.</li><li>Escolha <b>Instalar app</b>.</li></ol>
      <p>Segurando o dedo no ícone aparecem os atalhos <b>Nova saída</b> e <b>Importar extrato</b>.</p>
      <h3>iPhone (Safari)</h3>
      <ol><li>Toque em <b>Compartilhar</b>.</li><li>Escolha <b>Adicionar à Tela de Início</b>.</li></ol>`
      }
    </div>`,
    { cls: 'sheet-tall', label: 'Usar como app no celular' }
  );
}
