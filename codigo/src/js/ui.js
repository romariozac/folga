// Infra de interface: ícones, folhas (bottom sheets), diálogos e avisos (toasts).
import { esc } from './util.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="ic">${d}</svg>`;
export const IC = {
  wallet: svg('<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18a1.5 1.5 0 0 1 1.5 1.5V8"/><rect x="4" y="8" width="16.5" height="11.5" rx="2.5"/><path d="M16 13.75h1.5"/>'),
  month: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8.5 3v4M15.5 3v4"/>'),
  plan: svg('<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4v-.5A1.5 1.5 0 0 1 10.5 2h3A1.5 1.5 0 0 1 15 3.5V4M8.5 10h7M8.5 13.5h7M8.5 17h4"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  check: svg('<path d="M5 12.5 9.5 17 19 7.5"/>'),
  left: svg('<path d="M14.5 6 8.5 12l6 6"/>'),
  right: svg('<path d="M9.5 6l6 6-6 6"/>'),
  close: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  settings: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  backspace: svg('<path d="M9 5.5h10a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H9L3.5 12z"/><path d="M12 9.5l5 5M17 9.5l-5 5"/>'),
  cloud: svg('<path d="M7 18.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 11a3.75 3.75 0 0 0 0 7.5z"/>'),
  device: svg('<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 17.5h2"/>'),
  download: svg('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>'),
  dots: svg('<circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/>'),
};

export function vibrate(p = 12) {
  try {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    navigator.vibrate && navigator.vibrate(p);
  } catch {
    /* ignorado */
  }
}

// ---------- folhas ----------
const stack = [];
let useHistory = false;
try {
  useHistory = matchMedia('(display-mode: standalone)').matches;
} catch {
  useHistory = false;
}
let backDepth = 0;
let ignorePop = 0;

function pushBack() {
  if (!useHistory) return;
  try {
    history.pushState({ folgaSheet: ++backDepth }, '');
  } catch {
    /* ignorado */
  }
}
function popBack() {
  if (!useHistory || backDepth <= 0) return;
  backDepth--;
  ignorePop++;
  try {
    history.back();
  } catch {
    ignorePop--;
  }
}
window.addEventListener('popstate', () => {
  if (ignorePop) {
    ignorePop--;
    return;
  }
  if (stack.length) {
    backDepth = Math.max(0, backDepth - 1);
    closeSheet(stack[stack.length - 1], true);
  }
});

export const sheetOpen = () => stack.length > 0;

/** Abre uma folha. onMount(el, close) recebe o elemento e a função de fechar. */
export function openSheet(html, { onMount, onClose, cls = '', label = '' } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-backdrop" data-sheet-close></div><section class="sheet ${cls}" role="dialog" aria-modal="true"${label ? ` aria-label="${esc(label)}"` : ''}><div class="sheet-grip" aria-hidden="true"></div><div class="sheet-body">${html}</div></section>`;
  document.getElementById('sheet-root').appendChild(wrap);
  const entry = { wrap, onClose, el: wrap.querySelector('.sheet-body') };
  stack.push(entry);
  document.body.classList.add('has-sheet');
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')));
  const close = () => closeSheet(entry);
  entry.close = close;
  pushBack();
  if (onMount) onMount(entry.el, close);
  return entry;
}

export function closeSheet(entry = stack[stack.length - 1], fromPop = false) {
  if (!entry) return;
  const i = stack.indexOf(entry);
  if (i < 0) return;
  stack.splice(i, 1);
  entry.wrap.classList.remove('open');
  entry.wrap.classList.add('closing');
  setTimeout(() => entry.wrap.remove(), 260);
  if (!stack.length) document.body.classList.remove('has-sheet');
  if (!fromPop) popBack();
  if (entry.onClose) entry.onClose();
}

document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-sheet-close]');
  if (c && stack.length) {
    e.preventDefault();
    const wrap = c.closest('.sheet-wrap');
    const entry = stack.find((s) => s.wrap === wrap) || stack[stack.length - 1];
    closeSheet(entry);
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) closeSheet(stack[stack.length - 1]);
});

export function sheetHead(title, sub = '') {
  return `<header class="sheet-head"><div><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div><button class="icon-btn" data-sheet-close aria-label="Fechar">${IC.close}</button></header>`;
}

/** Diálogo de confirmação dentro da página (alert/confirm não funcionam em todo lugar). */
export function confirmDialog({ title, text = '', ok = 'Confirmar', cancel = 'Cancelar', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    openSheet(
      `<div class="dialog"><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}<div class="row-btns"><button class="btn ghost" data-x="0">${cancel}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-x="1">${ok}</button></div></div>`,
      {
        cls: 'sheet-dialog',
        onMount: (el, close) =>
          el.addEventListener('click', (e) => {
            const b = e.target.closest('[data-x]');
            if (!b) return;
            done = true;
            resolve(b.dataset.x === '1');
            close();
          }),
        onClose: () => {
          if (!done) resolve(false);
        },
      }
    );
  });
}

/** Diálogo com várias saídas: options = [{ v, label, cls? }]. Resolve com o v escolhido (ou null). */
export function choiceDialog({ title, text = '', options }) {
  return new Promise((resolve) => {
    let done = false;
    openSheet(
      `<div class="dialog"><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}<div class="row-btns col">${options.map((o, i) => `<button class="btn ${o.cls || 'ghost'} wide" data-x="${i}">${o.label}</button>`).join('')}<button class="btn ghost wide" data-x="-1">Cancelar</button></div></div>`,
      {
        cls: 'sheet-dialog',
        onMount: (el, close) =>
          el.addEventListener('click', (e) => {
            const b = e.target.closest('[data-x]');
            if (!b) return;
            done = true;
            const i = +b.dataset.x;
            resolve(i < 0 ? null : options[i].v);
            close();
          }),
        onClose: () => {
          if (!done) resolve(null);
        },
      }
    );
  });
}

// ---------- toast ----------
let toastTimer = null;
export function toast(msgHtml, { action = null, ms = 4200 } = {}) {
  const root = document.getElementById('toast-root');
  root.innerHTML = '';
  clearTimeout(toastTimer);
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="t-msg">${msgHtml}</span>${action ? `<button class="t-act">${esc(action.label)}</button>` : ''}`;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  const kill = () => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 260);
  };
  toastTimer = setTimeout(kill, ms);
  if (action) {
    el.querySelector('.t-act').addEventListener('click', () => {
      clearTimeout(toastTimer);
      kill();
      action.fn();
    });
  }
}
