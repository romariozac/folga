// Folga: inicialização, as duas abas (Caixa e Planejamento) e as ações globais.
import { ctx, curMk } from './ctx.js';
import * as U from './util.js';
import * as M from './model.js';
import { store } from './store.js';
import { IC, $, $$, sheetOpen } from './ui.js';
import { caixaHTML, openAdd, openTxEdit, openFatura, openSaldo } from './caixa.js';
import { planoHTML, openLine } from './plano.js';
import { openSettings } from './ajustes.js';
import { openImport } from './importui.js';

const TABS = ['caixa', 'planejamento'];
// endereços de versões antigas
const OLD_TABS = { inicio: 'caixa', mes: 'caixa', plano: 'planejamento', metas: 'caixa', conquistas: 'caixa' };
let inArtifact = false;

/** Dentro do Claude (artefato) a conexão com a nuvem pode chegar um instante depois do carregamento. */
async function detectClaude() {
  const has = () => !!(window.claude && typeof window.claude.use === 'function');
  if (has()) return true;
  let framed = false;
  try {
    framed = window.self !== window.top;
  } catch {
    framed = true;
  }
  if (!framed) return false;
  for (let i = 0; i < 12; i++) {
    await U.sleep(100);
    if (has()) return true;
  }
  return false;
}

function applyTheme() {
  const t = ctx.S.core.settings.theme;
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.dataset.theme = t;
  else delete root.dataset.theme;
  const dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  const meta = document.querySelector('meta[name="theme-color"]:not([media])') || document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'theme-color' }));
  meta.content = dark ? '#0f0f0d' : '#f3f0e8';
}

function topbarHTML() {
  const imp = ctx.ui.tab === 'caixa' ? `<button class="icon-btn" data-act="import" aria-label="Importar extrato ou fatura" title="Importar extrato ou fatura">${IC.download}</button>` : '';
  return `<div class="brand"><span class="brand-mark">f</span><span class="brand-word">Folga</span></div>
    <div class="top-actions">${imp}<button class="icon-btn" data-act="settings" aria-label="Ajustes" title="Ajustes">${IC.settings}</button></div>`;
}

function tabbarHTML() {
  const item = (tab, icon, label) => `<button class="tab" data-act="tab" data-tab="${tab}">${icon}<span>${label}</span></button>`;
  return `${item('caixa', IC.wallet, 'Caixa')}<button class="fab" data-act="add" aria-label="Novo lançamento">${IC.plus}</button>${item('planejamento', IC.plan, 'Planejamento')}`;
}

function render() {
  const t = ctx.ui.tab;
  $('#topbar').innerHTML = topbarHTML();
  const view = $('#view');
  view.innerHTML = t === 'planejamento' ? planoHTML() : caixaHTML();
  view.classList.toggle('animate', ctx.ui.animate);
  ctx.ui.animate = false;
  $$('#tabbar [data-tab]').forEach((b) => {
    const on = b.dataset.tab === t;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  const fab = $('#tabbar .fab');
  if (fab) fab.setAttribute('aria-label', t === 'planejamento' ? 'Novo item do planejamento' : 'Novo lançamento');
  applyTheme();
}
ctx.render = render;

function setTab(tab) {
  tab = OLD_TABS[tab] || tab;
  if (!TABS.includes(tab)) tab = 'caixa';
  if (ctx.ui.tab !== tab) {
    ctx.ui.tab = tab;
    ctx.ui.animate = true;
    window.scrollTo({ top: 0 });
  }
  try {
    history.replaceState(history.state, '', '#' + tab);
  } catch {
    /* ignorado */
  }
  render();
}

function moveMonth(n) {
  ctx.ui.mk = U.addMonths(ctx.ui.mk, n);
  ctx.ui.animate = true;
  render();
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const d = el.dataset;
  switch (d.act) {
    case 'tab':
      setTab(d.tab);
      break;
    case 'add':
      if (ctx.ui.tab === 'planejamento') openLine(null, { kind: 'despesa' });
      else openAdd('out');
      break;
    case 'settings':
      openSettings();
      break;
    case 'import':
      openImport();
      break;
    case 'saldo':
      openSaldo();
      break;
    case 'mk-prev':
      moveMonth(-1);
      break;
    case 'mk-next':
      moveMonth(1);
      break;
    case 'tx-open':
      openTxEdit(d.mk, d.id);
      break;
    case 'fat-open': {
      const [card, fat] = d.key.split('@');
      openFatura(card, fat);
      break;
    }
    case 'line-new':
      openLine(null, { kind: d.k });
      break;
    case 'line-open':
      openLine(d.id);
      break;
    default:
      break;
  }
});

/** Cada lançamento no mês da data dele (versões antigas deixavam alguns no mês de uma conta do plano). */
function cashMove() {
  const moved = M.cashMigrate(ctx.S);
  if (moved.length) store.save(moved.map((m) => 'm-' + m));
}

function routeHash() {
  const h = decodeURIComponent((location.hash || '').slice(1));
  if (TABS.includes(h) || OLD_TABS[h]) return setTab(h);
  const actions = {
    'novo-gasto': () => openAdd('out'),
    'nova-saida': () => openAdd('out'),
    'novo-receita': () => openAdd('in'),
    'nova-entrada': () => openAdd('in'),
    importar: () => openImport(),
    ajustes: () => openSettings(),
  };
  if (actions[h]) {
    setTab(ctx.ui.tab || 'caixa');
    if (!sheetOpen()) actions[h]();
    return;
  }
  setTab(ctx.ui.tab);
}

function registerSW() {
  if (inArtifact || !('serviceWorker' in navigator)) return;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (location.protocol !== 'https:' && !local) return;
  navigator.serviceWorker.register('./sw.js').catch(() => {});
  try {
    navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {});
  } catch {
    /* ignorado */
  }
}

try {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
} catch {
  /* ignorado */
}

async function boot() {
  const { S, hadLocal } = store.loadLocal();
  ctx.S = S;
  $('#tabbar').innerHTML = tabbarHTML();
  applyTheme();

  inArtifact = await detectClaude();
  let first = null;
  if (inArtifact) {
    first = store.initRemote({
      onRemote: () => {
        cashMove();
        render();
      },
      onStatus: () => {},
    });
  }
  if (inArtifact && !hadLocal) {
    $('#view').innerHTML = `<div class="splash"><span class="brand-mark big">f</span><p>Carregando seus dados…</p></div>`;
    await Promise.race([first, U.sleep(10000)]);
  }

  const startHash = (location.hash || '').slice(1);
  if (store.migrated) store.save(['core']);
  cashMove();
  ctx.ui.mk = curMk();
  routeHash();
  window.addEventListener('hashchange', routeHash);
  const st = ctx.S;
  const used = st.core.plan.length || Object.values(st.months).some((b) => b.tx.length);
  if (!st.core.settings.onboarded && !used && !/^nov|^importar/.test(startHash)) openSaldo({ first: true });
  registerSW();
}

boot();
