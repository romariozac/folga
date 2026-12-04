// Operações: ajustar o saldo, pagar a fatura (inteira ou em parte), lançar no cartão e mudar o planejamento.
import { setToday } from './clock.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/js/model.js';
import * as A from '../src/js/actions.js';
import { ctx } from '../src/js/ctx.js';
import { store } from '../src/js/store.js';

/** Estado novo (o store salva no localStorage, que não existe aqui: só fica em memória). */
function fresh() {
  const S = M.emptyState();
  S.core.cards = [{ id: 'k', name: 'Itaú', close: 2, due: 9 }];
  ctx.S = S;
  store.S = S;
  return S;
}
const allTx = (S) => Object.values(S.months).flatMap((b) => b.tx);

test('ajustar o saldo: o app passa a mostrar o saldo do banco, sem mexer nos lançamentos', () => {
  setToday('2026-12-04');
  const S = fresh();
  A.addTx({ v: 300000, k: 'receita', c: 'salario', d: '2026-12-01' });
  A.addTx({ v: 5000, k: 'despesa', c: 'padaria', d: '2026-12-02' });
  A.setSaldo(123456);
  assert.equal(M.saldo(S), 123456);
  assert.equal(S.core.settings.balanceStart, 123456 - 295000);
  assert.equal(allTx(S).length, 2);
});

test('compra no cartão: fica na fatura e sai do saldo só quando ela é paga; pagar em parte manda o resto para a próxima', () => {
  setToday('2026-12-04');
  const S = fresh();
  const { t } = A.addTx({ v: 100000, k: 'despesa', c: 'mercado', d: '2026-11-25', card: 'k' });
  assert.equal(t.fat, '2026-12-09');
  assert.equal(t.d, '2026-12-09');
  assert.equal(M.saldo(S), 0);
  A.payFatura('k', '2026-12-09', 60000, '2026-12-08', true);
  assert.equal(M.saldo(S), -60000, 'saiu o que foi pago');
  const jan = M.faturaIndex(S).find((f) => f.fat === '2027-01-09');
  assert.equal(jan.total, 40000, 'o resto está na fatura de janeiro');
  const flow = M.monthFlow(S, '2026-12');
  assert.equal(flow.saidas, 60000);
  assert.equal(flow.days[0].rows[0].fat.n, 1, 'o rotativo não conta como compra');
  // desmarcar: tudo volta
  A.unpayFatura('k', '2026-12-09');
  assert.equal(M.saldo(S), 0);
  assert.equal(M.faturaIndex(S).length, 1);
  assert.equal(allTx(S).length, 1);
});

test('editar: estorno continua negativo; tirar do cartão volta para a data da compra', () => {
  setToday('2026-12-04');
  const S = fresh();
  const { t, m } = A.addTx({ v: 100000, k: 'despesa', c: 'mercado', d: '2026-11-25', card: 'k' });
  const nm = A.updateTx(m, t.id, { v: 90000, d: '2026-11-25', card: null });
  assert.equal(nm, '2026-11');
  assert.equal(A.findTx(nm, t.id).card, undefined);
  assert.equal(M.saldo(S), -90000);
});

test('planejamento: deste mês em diante (os meses de antes continuam), só neste mês e excluir só um mês', () => {
  const S = fresh();
  A.saveLine({ id: 'sal', name: 'Salário', kind: 'receita', amount: 600000, rec: 'mensal', start: '2026-11' });
  A.setLineMonth('sal', '2027-03', 0);
  const neu = A.splitLine('sal', { ...A.lineById('sal'), amount: 650000 }, '2027-01');
  assert.equal(M.planMonth(S, '2026-12').totR, 600000);
  assert.equal(M.planMonth(S, '2027-01').totR, 650000);
  assert.equal(M.planMonth(S, '2027-03').totR, 0, 'o mês tirado continua tirado');
  assert.equal(A.lineById('sal').end, '2026-12');
  assert.deepEqual(neu.over, { '2027-03': 0 });
  A.setLineMonth(neu.id, '2027-02', 700000);
  assert.equal(M.planMonth(S, '2027-02').totR, 700000);
  A.setLineMonth(neu.id, '2027-02', 650000);
  assert.deepEqual(A.lineById(neu.id).over, { '2027-03': 0 }, 'voltar ao valor de sempre tira o valor do mês');
  // excluir de um mês em diante = termina antes dele
  A.splitLine(neu.id, null, '2027-06');
  assert.equal(M.planMonth(S, '2027-05').totR, 650000);
  assert.equal(M.planMonth(S, '2027-06').totR, 0);
});

test('planejamento: parcelas mudadas no meio continuam a contagem (3 de 10 segue 3 de 10)', () => {
  const S = fresh();
  A.saveLine({ id: 'tv', name: 'TV', kind: 'despesa', amount: 30000, rec: 'parcelas', count: 10, start: '2026-11' });
  const neu = A.splitLine('tv', { ...A.lineById('tv'), amount: 35000 }, '2027-01');
  assert.deepEqual(M.parcelaOf(A.lineById('tv'), '2026-12'), { n: 2, total: 2 + 0 }, 'o de antes fica com as 2 primeiras');
  assert.deepEqual(M.parcelaOf(neu, '2027-01'), { n: 3, total: 10 });
  assert.deepEqual(M.parcelaOf(neu, '2027-08'), { n: 10, total: 10 });
  assert.equal(M.planMonth(S, '2027-09').totG, 0, 'acabou na 10ª');
  const months = [];
  for (let i = 0, mk = '2026-11'; i < 12; i++, mk = `${+mk.slice(0, 4) + (mk.slice(5) === '12' ? 1 : 0)}-${String((+mk.slice(5) % 12) + 1).padStart(2, '0')}`) if (M.planMonth(S, mk).totG) months.push(mk);
  assert.equal(months.length, 10, 'continuam 10 parcelas no total');
});
