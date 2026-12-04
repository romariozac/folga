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
async function scenario(name, { today = '2026-12-04', core = {}, months = {}, empty = false }, fn) {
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
  const base = { v: 3, settings: { onboarded: true, lastImport: today, createdAt: '2026-11-01', theme: 'light' }, plan: [], cards: [] };
  if (!empty) await page.evaluate((s) => localStorage.setItem('folga:v1', JSON.stringify(s)), { core: { ...base, ...core, settings: { ...base.settings, ...(core.settings || {}) } }, months });
  await page.reload();
  await page.waitForTimeout(400);
  const h = {
    page,
    state: () => page.evaluate(() => JSON.parse(localStorage.getItem('folga:v1'))),
    text: async (sel) => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim(),
    /** Digita um valor no teclado do lançar (centavos). */
    keys: async (digits) => {
      for (const k of digits) await page.click(`.keypad [data-key="${k}"]`);
    },
    tap: async (sel, ms = 350) => {
      await page.click(sel);
      await page.waitForTimeout(ms);
    },
    go: async (hash) => {
      await page.evaluate((x) => (location.hash = x), hash);
      await page.waitForTimeout(350);
    },
    /** Importa um texto colado. found/review: conferem a primeira tela e a revisão; keep: não fecha o aviso depois. */
    importText: async (text, type, { found = null, review = null, keep = false } = {}) => {
      await h.go('importar');
      await page.click('[data-paste-open]');
      await page.fill('[data-paste-text]', text);
      await page.click('[data-paste-go]');
      await page.waitForTimeout(500);
      if (type) {
        await page.click(`[data-type] [data-v="${type}"]`);
        await page.waitForTimeout(200);
      }
      if (found) await found();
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
      if (review) await review();
      await page.click('[data-commit]');
      await page.waitForTimeout(500);
      if (keep) return;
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
const allTx = (s) => Object.entries(s.months).flatMap(([mk, b]) => b.tx.map((t) => ({ ...t, mk })));
const saldo = (h) => h.text('.bal-val');
/** Sem rolagem para o lado: nada passa da largura do celular. */
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

await scenario('primeiro uso: pede o saldo de hoje e o Caixa começa com ele', { empty: true }, async ({ page, state, text, tap }) => {
  assert.match(await text('.sheet'), /Bem-vindo ao Folga.*Quanto você tem na conta hoje/);
  await page.fill('.sheet input[name="v"]', '1.500,00');
  await tap('.sheet button[type="submit"]');
  assert.equal(await text('.bal-val'), 'R$ 1.500,00');
  const s = await state();
  assert.equal(s.core.settings.onboarded, true);
  assert.equal(s.core.settings.balanceStart, 150000);
  assert.equal(await page.locator('.tab').count(), 2, 'duas abas: Caixa e Planejamento');
});

await scenario('lançar saída, entrada e aplicação: o saldo, as entradas e saídas do mês e o saldo do dia batem', { core: { settings: { balanceStart: 100000 } } }, async (h) => {
  const { page, state, text, go, keys, tap } = h;
  await go('nova-saida');
  await keys('2500');
  await tap('.qa-cats [data-cat="mercado"]');
  assert.equal(await saldo(h), 'R$ 975,00');
  assert.match(await text('.sec'), /Hoje 975,00 .*Mercado −25,00/);
  await tap('[data-act="add"]');
  await tap('.seg [data-side="in"]', 150);
  await keys('100000');
  await tap('.qa-cats [data-cat="salario"]');
  await tap('[data-act="add"]');
  await keys('20000');
  await tap('[data-more-open]', 200);
  assert.match(await text('[data-more-list]'), /guardar e investir/i);
  await tap('[data-more-list] [data-cat="reserva"]');
  assert.equal(await saldo(h), 'R$ 1.775,00');
  assert.equal(await text('.io'), 'Entradas 1.000,00 Saídas 225,00');
  const kinds = allTx(await state()).map((t) => t.k).sort();
  assert.deepEqual(kinds, ['despesa', 'invest', 'receita']);
  assert.ok(await fits(page));
});

await scenario('lançar no cartão: sem cartão, o 💳 abre o cadastro; a compra fica em “A pagar” e não sai do saldo', { core: { settings: { balanceStart: 50000 } } }, async (h) => {
  const { page, state, text, go, keys, tap } = h;
  await go('nova-saida');
  await tap('[data-cc]', 400);
  await page.fill('input[name="name"]', 'Itaú');
  await page.selectOption('select[name="close"]', '2');
  await page.selectOption('select[name="due"]', '9');
  await tap('.sheet-wrap:last-child button[type="submit"]', 500);
  assert.equal(await page.locator('[data-cc]').getAttribute('aria-pressed'), 'true');
  assert.match(await text('.qa-hint'), /Itaú: sai da conta quando a fatura de 9 jan for paga/);
  await keys('8990');
  await tap('.qa-cats [data-cat="transporte"]');
  const t = allTx(await state())[0];
  assert.deepEqual([t.buy, t.fat, t.d], ['2026-12-04', '2027-01-09', '2027-01-09']);
  assert.equal(await saldo(h), 'R$ 500,00', 'só sai quando a fatura for paga');
  assert.match(await text('.sec'), /A pagar 💳 Fatura Itaú vence 9 jan · 1 compra −89,90/);
});

await scenario('fatura: pagar em parte manda o resto para a próxima; paga, vira uma linha no dia do pagamento', {
  core: { cards: [itau] },
  months: { '2026-12': { tx: [{ id: 's', d: '2026-12-01', v: 300000, k: 'receita', c: 'salario', t: 1 }, cardTx('a', '2026-11-25', '2026-12-09', 10000, 'combustivel'), cardTx('b', '2026-11-28', '2026-12-09', 6590, 'delivery')] } },
}, async (h) => {
  const { page, state, text, tap } = h;
  assert.equal(await saldo(h), 'R$ 3.000,00');
  await tap('[data-act="fat-open"]');
  assert.match(await text('.sheet'), /Fatura Itaú.*Total R\$ 165,90 Compras 2/);
  await page.fill('[data-pay] input[name="v"]', '100,00');
  assert.match(await text('[data-rest-wrap]'), /Passar o resto \(R\$ 65,90\) para a fatura de 9 jan/);
  await tap('[data-pay] button[type="submit"]', 450);
  const rot = allTx(await state()).filter((t) => t.rot);
  assert.deepEqual(rot.map((t) => [t.rot, t.v, t.fat]).sort(), [['in', 6590, '2027-01-09'], ['out', -6590, '2026-12-09']]);
  assert.equal(await saldo(h), 'R$ 2.900,00', 'saiu o que foi pago');
  assert.match(await text('.cx'), /Hoje 2\.900,00 💳 Fatura Itaú 2 compras −100,00/);
  assert.match(await text('.cx'), /A pagar 💳 Fatura Itaú vence 9 jan · resto da anterior −65,90/);
  await tap('.sec:not(:first-of-type) [data-act="fat-open"]', 400);
  assert.match(await text('.sheet'), /Total R\$ 165,90 Paga em 4 dez R\$ 100,00 O resto \(R\$ 65,90\) foi para a fatura de 9 jan\./);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.click('text=Desfazer');
  await page.waitForTimeout(300);
  assert.equal(await saldo(h), 'R$ 3.000,00');
  assert.equal(allTx(await state()).filter((t) => t.rot).length, 0);
});

await scenario('extrato importado antes da fatura guarda o pagamento; a fatura importada depois fica paga', { core: { cards: [itau] } }, async ({ state, importText }) => {
  await importText('09/12 PAGAMENTO FATURA CARTAO -145,90\n02/12 PIX ENVIADO JOAO SILVA -10,00', 'conta');
  let s = await state();
  assert.equal((s.core.fatPend || []).length, 1, 'pagamento guardado');
  await importText('FATURA ITAÚ Vencimento: 09/12/2026 Limite total 5.000,00\n25/11 POSTO SHELL 100,00\n28/11 IFOOD *IFOOD 45,90', 'cartao');
  s = await state();
  assert.deepEqual(s.core.fatPaid, { 'k@2026-12-09': { d: '2026-12-09', v: 14590 } });
  assert.equal((s.core.fatPend || []).length, 0);
});

await scenario('fatura: a compra lançada à mão sem o 💳 passa para o cartão (sem lançar de novo); desfazer devolve como estava', {
  core: { cards: [itau] },
  months: { '2026-11': { tx: [{ id: 's', d: '2026-11-05', v: 300000, k: 'receita', c: 'salario', t: 1 }, { id: 'm', d: '2026-11-26', v: 10000, k: 'despesa', c: 'combustivel', n: 'Posto', t: 2 }] } },
}, async ({ page, state, text, importText }) => {
  await importText('FATURA ITAÚ Vencimento: 09/12/2026 Limite total 5.000,00\n25/11 POSTO SHELL 100,00\n28/11 IFOOD *IFOOD 45,90', 'cartao', {
    keep: true,
    found: async () => assert.match(await text('.imp'), /1 você já tinha lançado: não entra de novo e passa para o cartão/),
    review: async () => assert.match(await text('.imp-tocard'), /Uma compra lançada à mão sem o 💳 passa para o cartão Itaú: POSTO SHELL \(R\$ 100,00\)/),
  });
  let s = await state();
  const m = allTx(s).find((t) => t.id === 'm');
  assert.deepEqual([m.mk, m.d, m.buy, m.fat, m.card, m.c, m.n, m.v], ['2026-12', '2026-12-09', '2026-11-25', '2026-12-09', 'k', 'combustivel', 'Posto', 10000]);
  assert.equal(allTx(s).filter((t) => /POSTO|Posto/.test(t.n || '')).length, 1, 'não lançou de novo');
  assert.match(await text('.toast'), /1 compra lançada à mão passou para o cartão/);
  await page.click('text=Desfazer');
  await page.waitForTimeout(400);
  s = await state();
  assert.deepEqual(allTx(s).map((t) => [t.id, t.mk, t.d, t.card || null]).sort(), [['m', '2026-11', '2026-11-26', null], ['s', '2026-11', '2026-11-05', null]]);
});

await scenario('fatura só com compras já lançadas à mão: o botão passa para o cartão e o pagamento guardado paga a fatura', {
  core: { cards: [itau], fatPend: [{ id: 'p1', d: '2026-12-09', v: 10000, fp: 'x' }] },
  months: { '2026-11': { tx: [{ id: 'm', d: '2026-11-25', v: 10000, k: 'despesa', c: 'combustivel', n: 'Posto', t: 1 }] } },
}, async ({ state, text, importText }) => {
  await importText('FATURA ITAÚ Vencimento: 09/12/2026 Limite total 5.000,00\n25/11 POSTO SHELL 100,00', 'cartao', {
    review: async () => assert.equal(await text('[data-commit]'), 'Passar a compra para o cartão'),
  });
  const s = await state();
  assert.deepEqual(s.core.fatPaid, { 'k@2026-12-09': { d: '2026-12-09', v: 10000 } });
  const m = allTx(s).find((t) => t.id === 'm');
  assert.deepEqual([m.mk, m.d, m.card], ['2026-12', '2026-12-09', 'k']);
});

await scenario('versão antiga: a conta marcada sozinha (débito automático) fica com o valor do extrato, sem contar duas vezes', {
  core: { settings: { balanceStart: 100000 }, plan: [{ id: 'l1', name: 'Luz', kind: 'despesa', cat: 'luz', amount: 15000, rec: 'mensal', start: '2026-11', type: 'conta', day: 3, auto: true }] },
  months: { '2026-12': { tx: [{ id: 'auto-l1-2026-12', d: '2026-12-03', v: 15000, k: 'despesa', c: 'luz', n: 'Luz', p: 'l1', auto: 1, t: 1 }] } },
}, async (h) => {
  const { page, state, text, importText } = h;
  assert.equal(await saldo(h), 'R$ 850,00');
  await importText('04/12 DEB AUT ENERGISA 187,32 D', 'conta', {
    keep: true,
    review: async () => assert.match(await text('.imp-auto'), /Uma conta marcada sozinha pela versão antiga \(débito automático\) fica com o valor do extrato, sem contar duas vezes: Luz \(R\$ 150,00 → R\$ 187,32\)/),
  });
  let s = await state();
  assert.deepEqual(allTx(s).map((t) => [t.d, t.v, t.c, !!t.auto]), [['2026-12-04', 18732, 'luz', false]]);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  assert.equal(await saldo(h), 'R$ 812,68');
  await page.click('text=Desfazer');
  await page.waitForTimeout(400);
  s = await state();
  assert.deepEqual(allTx(s).map((t) => t.id), ['auto-l1-2026-12']);
});

await scenario('editar e excluir um lançamento (com desfazer); o estorno continua estorno', {
  months: { '2026-12': { tx: [{ id: 'a', d: '2026-12-02', v: 5000, k: 'despesa', c: 'padaria', n: 'Padaria', t: 1 }, { id: 'r', d: '2026-12-03', v: -2000, k: 'despesa', c: 'mercado', n: 'Estorno', t: 2 }] } },
}, async (h) => {
  const { page, state, tap } = h;
  assert.equal(await saldo(h), '−R$ 30,00');
  await tap('[data-act="tx-open"][data-id="r"]');
  await page.fill('.sheet input[name="v"]', '25,00');
  await tap('.sheet button[type="submit"]');
  assert.equal(allTx(await state()).find((t) => t.id === 'r').v, -2500);
  await tap('[data-act="tx-open"][data-id="a"]');
  await tap('.sheet [data-del]');
  await tap('.sheet-wrap:last-child [data-x="1"]', 450);
  assert.equal(await saldo(h), 'R$ 25,00');
  await page.click('text=Desfazer');
  await page.waitForTimeout(300);
  assert.equal(await saldo(h), '−R$ 25,00');
});

await scenario('meses: as setas trocam o mês; o mês passado tem o saldo no fim de cada dia', {
  core: { settings: { balanceStart: 10000 } },
  months: {
    '2026-11': { tx: [{ id: 'a', d: '2026-11-05', v: 20000, k: 'receita', c: 'salario', t: 1 }, { id: 'b', d: '2026-11-06', v: 5000, k: 'despesa', c: 'padaria', t: 2 }] },
    '2026-12': { tx: [{ id: 'c', d: '2026-12-01', v: 1000, k: 'despesa', c: 'padaria', t: 3 }] },
  },
}, async (h) => {
  const { text, tap } = h;
  assert.equal(await text('.mnav h2'), 'Dezembro');
  await tap('[data-act="mk-prev"]');
  assert.equal(await text('.mnav h2'), 'Novembro');
  assert.equal(await text('.io'), 'Entradas 200,00 Saídas 50,00');
  assert.match(await text('.cx'), /sex, 6 nov 250,00 🥖 Padaria −50,00 qui, 5 nov 300,00 💼 Salário \+200,00/);
  assert.equal(await saldo(h), 'R$ 240,00', 'o saldo no topo é sempre o de hoje');
  await tap('[data-act="mk-next"]');
  await tap('[data-act="mk-next"]');
  assert.equal(await text('.mnav h2'), 'Janeiro de 2027');
});

await scenario('ajustar o saldo pelo topo: o saldo passa a ser o do banco (inclusive negativo)', {
  months: { '2026-12': { tx: [{ id: 'a', d: '2026-12-02', v: 5000, k: 'despesa', c: 'padaria', t: 1 }] } },
}, async (h) => {
  const { page, state, tap } = h;
  await tap('.bal');
  await page.fill('.sheet input[name="v"]', '120,50');
  await page.check('.sheet input[name="neg"]');
  await tap('.sheet button[type="submit"]');
  assert.equal(await saldo(h), '−R$ 120,50');
  assert.equal(allTx(await state()).length, 1, 'não lança nada: muda o saldo inicial');
});

await scenario('planejamento: a receber, a gastar e a sobra; todo mês segue nos meses seguintes', {}, async (h) => {
  const { page, text, tap, go } = h;
  await go('planejamento');
  assert.match(await text('.pl'), /Sobra R\$ 0,00/);
  await tap('.sec:nth-of-type(1) [data-act="line-new"]', 400);
  await page.fill('.sheet input[name="name"]', 'salário');
  await page.fill('.sheet input[name="v"]', '6.014,00');
  await tap('.sheet button[type="submit"]');
  await tap('[data-act="add"]', 400);
  await page.fill('.sheet input[name="name"]', 'Aluguel');
  await page.fill('.sheet input[name="v"]', '1.500');
  await tap('.sheet button[type="submit"]');
  await tap('[data-act="add"]', 400);
  await page.fill('.sheet input[name="name"]', 'Presentes');
  await page.fill('.sheet input[name="v"]', '800');
  await page.selectOption('.sheet select[name="rec"]', 'unico');
  await tap('.sheet button[type="submit"]');
  assert.equal(await text('.bal-val'), 'R$ 3.714,00');
  assert.equal(await text('.io'), 'A receber 6.014,00 A gastar 2.300,00');
  assert.match(await text('.pl'), /A receber Salário 6\.014,00/);
  await tap('[data-act="mk-next"]');
  assert.equal(await text('.bal-val'), 'R$ 4.514,00', 'janeiro: sem os presentes');
  assert.ok(await fits(page));
});

await scenario('planejamento: mudar o valor só neste mês ou deste mês em diante; excluir só de um mês', {
  core: { plan: [{ id: 'sal', name: 'Salário', kind: 'receita', cat: 'salario', amount: 600000, rec: 'mensal', start: '2026-11', type: 'conta', day: 30 }] },
}, async (h) => {
  const { page, text, tap, go } = h;
  await go('planejamento');
  await tap('[data-act="mk-next"]');
  await tap('[data-act="line-open"][data-id="sal"]', 400);
  await page.fill('.sheet input[name="v"]', '7.000');
  await tap('.sheet button[type="submit"]', 400);
  assert.match(await text('.sheet-wrap:last-child'), /Só em janeiro.*De janeiro em diante/);
  await tap('.sheet-wrap:last-child [data-x="0"]', 450);
  assert.equal(await text('.bal-val'), 'R$ 7.000,00');
  assert.match(await text('.pl'), /Salário só neste mês 7\.000,00/);
  await tap('[data-act="mk-next"]');
  assert.equal(await text('.bal-val'), 'R$ 6.000,00', 'fevereiro continua igual');
  await tap('[data-act="line-open"]', 400);
  await page.fill('.sheet input[name="v"]', '6.500');
  await tap('.sheet button[type="submit"]', 400);
  await tap('.sheet-wrap:last-child [data-x="1"]', 450);
  assert.equal(await text('.bal-val'), 'R$ 6.500,00');
  await tap('[data-act="mk-prev"]');
  await tap('[data-act="mk-prev"]');
  assert.equal(await text('.bal-val'), 'R$ 6.000,00', 'dezembro continua com o de antes');
  await tap('[data-act="mk-next"]');
  await tap('[data-act="mk-next"]');
  await tap('[data-act="mk-next"]');
  await tap('[data-act="line-open"]', 400);
  await tap('.sheet [data-del]', 400);
  await tap('.sheet-wrap:last-child [data-x="0"]', 450);
  assert.equal(await text('.bal-val'), 'R$ 0,00', 'março tirado');
  await tap('[data-act="mk-next"]');
  assert.equal(await text('.bal-val'), 'R$ 6.500,00');
});

await scenario('planejamento à parte: lançar no caixa não muda a sobra, e o caixa não usa o plano', {
  core: { plan: [{ id: 'alu', name: 'Aluguel', kind: 'despesa', cat: 'aluguel', amount: 150000, rec: 'mensal', start: '2026-11', type: 'conta', day: 5, auto: true }] },
}, async (h) => {
  const { state, text, go, keys, tap } = h;
  await go('nova-saida');
  await keys('150000');
  await tap('.qa-cats [data-cat="moradia"]');
  assert.equal(await saldo(h), '−R$ 1.500,00');
  await go('planejamento');
  assert.equal(await text('.bal-val'), '−R$ 1.500,00');
  assert.equal(await text('.io'), 'A receber 0,00 A gastar 1.500,00');
  const s = await state();
  assert.equal(allTx(s).length, 1, 'nada foi marcado sozinho pelo plano');
});

await scenario('dados e endereços de versões antigas abrem sem erro (#inicio, #mes, #plano, metas e conquistas)', {
  core: { goals: [{ id: 'g', name: 'Viagem', target: 100000 }], game: { xp: 500, badges: { primeiro: 1 } }, closes: {}, lateSkip: {} },
  months: { '2026-11': { tx: [{ id: 'x', d: '2026-11-05', v: 1000, k: 'despesa', c: 'outros', p: 'l1', t: 1 }] } },
}, async ({ page, state, go }) => {
  await go('inicio');
  assert.equal(await page.locator('.cx').count(), 1);
  await go('plano');
  assert.equal(await page.locator('.pl').count(), 1);
  await go('mes');
  assert.equal(await page.locator('.cx').count(), 1);
  const s = await state();
  assert.equal(s.core.game.xp, 500, 'o que o app não usa mais continua guardado');
});

await scenario('celular estreito: nomes longos e valores grandes não passam da tela', {
  core: { cards: [itau], plan: [{ id: 'x', name: 'Financiamento imobiliário da casa da praia com seguro', kind: 'despesa', cat: 'aluguel', amount: 123456789, rec: 'mensal', start: '2026-11' }] },
  months: { '2026-12': { tx: [{ id: 'a', d: '2026-12-02', v: 987654321, k: 'receita', c: 'salario', n: 'Transferência recebida de uma empresa com nome enorme Ltda', t: 1 }, cardTx('c', '2026-11-25', '2026-12-09', 12345678, 'mercado', { n: 'Compra parcelada muito longa no supermercado' })] } },
}, async ({ page, go }) => {
  assert.ok(await fits(page), 'caixa');
  await go('planejamento');
  assert.ok(await fits(page), 'planejamento');
});

await browser.close();
server.close();
for (const r of results) console.log(r[0] === 'ok' ? `ok - ${r[1]}` : `FALHOU - ${r[1]}\n    ${r[2]}`);
const fails = results.filter((r) => r[0] !== 'ok').length;
console.log(`\n${results.length - fails} de ${results.length} cenários passaram.`);
process.exit(fails ? 1 : 0);
