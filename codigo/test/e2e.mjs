// Testes de ponta a ponta no app gerado (dist/index.html), num celular estreito, com o Playwright.
// Rodar: npm run build && npm run e2e. Cada cenário começa de dados novos e confere telas e números.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// o Playwright pode estar instalado no projeto ou globalmente (o require acha os dois)
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.log('Playwright não está instalado: testes de ponta a ponta pulados.');
  process.exit(0);
}

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'dist');
if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error('Gere o app antes: npm run build');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/$/, '/index.html'));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const URL0 = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const results = [];

/** Um cenário: app limpo, hoje = today, dados iniciais = core/months. */
async function scenario(name, { today = '2026-12-04', core = {}, months = {} }, fn) {
  const page = await browser.newPage({ viewport: { width: 360, height: 760 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((t) => {
    const fixed = new Date(`${t}T10:00:00`).getTime();
    const D = Date;
    class FD extends D {
      constructor(...a) {
        super(...(a.length ? a : [fixed]));
      }
      static now() {
        return fixed;
      }
    }
    window.Date = FD;
  }, today);
  await page.goto(URL0);
  const base = { v: 3, settings: { onboarded: true, lastImport: today, createdAt: '2026-11-01', theme: 'light' }, plan: [], goals: [], cards: [], game: { xp: 0, badges: {}, weeks: {}, lastActive: today, monthsClosed: {}, paidMonths: {}, billsDone: {} } };
  await page.evaluate((s) => localStorage.setItem('folga:v1', JSON.stringify(s)), { core: { ...base, ...core, settings: { ...base.settings, ...(core.settings || {}) } }, months });
  await page.reload();
  await page.waitForTimeout(400);
  const h = {
    page,
    state: () => page.evaluate(() => JSON.parse(localStorage.getItem('folga:v1'))),
    text: async (sel) => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim(),
    go: async (hash) => {
      await page.evaluate((x) => (location.hash = x), hash);
      await page.waitForTimeout(350);
    },
    importText: async (text, type) => {
      await h.go('importar');
      await page.click('[data-paste-open]');
      await page.fill('[data-paste-text]', text);
      await page.click('[data-paste-go]');
      await page.waitForTimeout(500);
      if (type) {
        await page.click(`[data-type] [data-v="${type}"]`);
        await page.waitForTimeout(200);
      }
      for (let i = 0; i < 8 && !(await page.locator('[data-commit]').count()); i++) {
        const q = page.locator('.imp [data-qcat]').first();
        if (await q.count()) {
          await q.click();
          await page.waitForTimeout(150);
          continue;
        }
        const go = page.locator('[data-go="review"], .imp .btn.lime, .imp .btn.primary').last();
        if (await go.count()) {
          await go.click();
          await page.waitForTimeout(200);
        }
      }
      await page.click('[data-commit]');
      await page.waitForTimeout(500);
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(200);
    },
  };
  try {
    await fn(h);
    assert.deepEqual(errors, [], 'erros de JavaScript');
    results.push(['ok', name]);
  } catch (e) {
    results.push(['FALHOU', name, e.message]);
  }
  await page.close();
}

const itau = { id: 'k', name: 'Itaú', close: 2, due: 9 };
const cardTx = (id, buy, fat, v, c, extra = {}) => ({ id, d: fat, buy, fat, card: 'k', v, k: 'despesa', c, t: 1, ...extra });

await scenario('lançar: o 💳 aparece sem cartão, abre o cadastro e já liga; a compra vai para a fatura certa', {}, async ({ page, state, go }) => {
  await go('novo-gasto');
  assert.ok(await page.locator('[data-cc]').isVisible(), '💳 visível em Gasto');
  await page.click('[data-cc]');
  await page.waitForTimeout(400);
  await page.fill('input[name="name"]', 'Itaú');
  await page.selectOption('select[name="close"]', '2');
  await page.selectOption('select[name="due"]', '9');
  await page.click('.sheet-wrap:last-child button[type="submit"]');
  await page.waitForTimeout(500);
  assert.equal(await page.locator('[data-cc]').getAttribute('aria-pressed'), 'true');
  const bg = await page.locator('[data-cc]').evaluate((b) => getComputedStyle(b).backgroundColor);
  const off = await page.locator('.date-chip').first().evaluate((b) => getComputedStyle(b).backgroundColor);
  assert.notEqual(bg, off, '💳 ligado tem outra cor');
  for (const k of ['2', '5', '0', '0']) await page.click(`.keypad [data-key="${k}"]`);
  await page.click('.qa-cats [data-cat="transporte"]');
  await page.waitForTimeout(400);
  const t = Object.values((await state()).months).flatMap((b) => b.tx)[0];
  assert.equal(t.buy, '2026-12-04');
  assert.equal(t.fat, '2027-01-09');
  await page.click('[data-k="receita"]').catch(() => {});
});

await scenario('cartão: fatura em A pagar, pagar parte manda o resto para a próxima e o saldo é o do banco', {
  core: { cards: [itau] },
  months: { '2026-12': { tx: [{ id: 's', d: '2026-12-01', v: 300000, k: 'receita', c: 'salario', t: 1 }, cardTx('a', '2026-11-25', '2026-12-09', 10000, 'combustivel'), cardTx('b', '2026-11-28', '2026-12-09', 6590, 'delivery')] } },
}, async ({ page, state, text, go }) => {
  await go('inicio');
  await page.click('[data-act="bills-toggle"][data-k="despesa"]');
  await page.waitForTimeout(200);
  assert.match(await text('.bill:has([data-line^="fat:"])'), /Fatura Itaú.*2 compras.*R\$ 166/);
  await page.click('.bill-main[data-line^="fat:"]');
  await page.waitForTimeout(300);
  await page.fill('[data-pay] input[name="v"]', '100,00');
  await page.click('[data-pay] button[type="submit"]');
  await page.waitForTimeout(400);
  const s = await state();
  const rot = Object.values(s.months).flatMap((b) => b.tx).filter((t) => t.rot);
  assert.deepEqual(rot.map((t) => [t.rot, t.v, t.fat]).sort(), [['in', 6590, '2027-01-09'], ['out', -6590, '2026-12-09']]);
  assert.match(await text('.month-card'), /R\$ 2\.900,00/);
});

await scenario('cartão: o extrato importado antes da fatura guarda o pagamento; a fatura importada depois fica paga', { core: { cards: [itau] } }, async ({ state, importText }) => {
  await importText('09/12 PAGAMENTO FATURA CARTAO -145,90\n02/12 PIX ENVIADO JOAO SILVA -10,00', 'conta');
  let s = await state();
  assert.equal((s.core.fatPend || []).length, 1, 'pagamento guardado');
  await importText('FATURA ITAÚ Vencimento: 09/12/2026 Limite total 5.000,00\n25/11 POSTO SHELL 100,00\n28/11 IFOOD *IFOOD 45,90', 'cartao');
  s = await state();
  assert.deepEqual(s.core.fatPaid, { 'k@2026-12-09': { d: '2026-12-09', v: 14590 } });
  assert.equal((s.core.fatPend || []).length, 0);
});

await scenario('aba Mês: categoria só com compra no cartão aparece nas barras; o grupo “No cartão” tem as compras', {
  core: { cards: [itau], plan: [{ id: 'mer', name: 'Mercado', kind: 'despesa', cat: 'mercado', amount: 50000, type: 'verba', rec: 'mensal', start: '2026-11' }] },
  months: { '2026-12': { tx: [cardTx('a', '2026-11-25', '2026-12-09', 10000, 'combustivel')] } },
}, async ({ page, text, go }) => {
  await go('mes');
  assert.match(await text('.bullets'), /Transporte.*no cartão R\$ 100/);
  await page.click('[data-act="flow-toggle"][data-k="cartao"]');
  await page.waitForTimeout(200);
  assert.match(await text('.flow:has([data-k="cartao"])'), /No cartão \(fatura a pagar\).*25 nov.*fatura de 09\/12, a pagar/);
});

await scenario('exportar lançamentos: compra no cartão não paga vale 0 no saldo e mostra a fatura', {
  core: { cards: [itau] },
  months: { '2026-12': { tx: [{ id: 's', d: '2026-12-01', v: 300000, k: 'receita', c: 'salario', t: 1 }, cardTx('a', '2026-11-25', '2026-12-09', 10000, 'combustivel')] } },
}, async ({ page, go }) => {
  await go('ajustes');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-s="lanc"]')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8').replace(/^﻿/, '').split('\r\n').map((r) => r.split(';'));
  const head = csv[0];
  const col = (n) => head.indexOf(n);
  const row = csv.find((r) => r[col('Categoria')] && /Combustível/.test(r[col('Categoria')]));
  assert.equal(row[col('No saldo')], '0,00');
  assert.match(row[col('Cartão')], /Itaú · compra em 25\/11\/2026 · fatura de 09\/12\/2026 \(a pagar\)/);
  const sum = csv.slice(1).reduce((a, r) => a + parseFloat((r[col('No saldo')] || '0').replace(',', '.')), 0);
  assert.equal(sum, 3000, 'a soma da coluna é o saldo do app (o do banco)');
});

await scenario('fechamento do mês: sem “Gastei no cartão”', {
  today: '2026-12-04',
  months: { '2026-11': { tx: [{ id: 's', d: '2026-11-05', v: 100000, k: 'receita', c: 'salario', t: 1 }, { id: 'x', d: '2026-11-20', v: 150000, k: 'despesa', c: 'mercado', t: 2 }] } },
}, async ({ page, text, go }) => {
  await go('mes');
  await page.click('[data-act="mk-prev"]');
  await page.waitForTimeout(300);
  await page.click('[data-act="close-open"]');
  await page.waitForTimeout(300);
  const opts = await text('.cl-opts');
  assert.ok(!/Gastei no cartão/.test(opts));
  assert.match(opts, /Usei a reserva/);
});

await browser.close();
server.close();
for (const r of results) console.log(r[0] === 'ok' ? `ok - ${r[1]}` : `FALHOU - ${r[1]}\n    ${r[2]}`);
const fails = results.filter((r) => r[0] !== 'ok').length;
console.log(`\n${results.length - fails} de ${results.length} cenários passaram.`);
process.exit(fails ? 1 : 0);
