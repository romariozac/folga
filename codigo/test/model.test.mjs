// Cálculos do caixa (saldo, mês dia a dia, faturas do cartão) e do planejamento.
import { setToday } from './clock.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/js/model.js';

const tx = (id, d, v, k, c, extra = {}) => ({ id, d, v, k, c, t: 1, ...extra });
const cardTx = (id, buy, fat, v, c, extra = {}) => tx(id, fat, v, 'despesa', c, { card: 'k', buy, fat, ...extra });
const line = (id, name, kind, amount, extra = {}) => ({ id, name, kind, cat: 'outros', amount, rec: 'mensal', start: '2026-11', ...extra });
const itau = () => [{ id: 'k', name: 'Itaú', close: 2, due: 9 }];
const put = (S, mk, list) => (S.months[mk] = { tx: list });

test('cartão: vencimento da fatura pelo fechamento (a partir do fechamento, vai para a seguinte)', () => {
  const c = { close: 2, due: 9 };
  assert.equal(M.dueFor(c, '2026-11-25'), '2026-12-09');
  assert.equal(M.dueFor(c, '2026-12-01'), '2026-12-09');
  assert.equal(M.dueFor(c, '2026-12-02'), '2027-01-09');
  assert.equal(M.dueFor(c, '2027-01-02'), '2027-02-09');
  assert.equal(M.dueFor({ close: 25, due: 5 }, '2026-11-20'), '2026-12-05');
  assert.equal(M.dueFor({ close: 25, due: 5 }, '2026-11-26'), '2027-01-05');
  assert.equal(M.nextDue({ due: 31 }, '2027-01-31'), '2027-02-28');
});

test('saldo = o do banco: saldo inicial + entradas − saídas; a compra no cartão só sai quando a fatura é paga', () => {
  setToday('2026-12-04');
  const S = M.emptyState();
  S.core.cards = itau();
  S.core.settings.balanceStart = 100000;
  put(S, '2026-12', [
    tx('s', '2026-12-01', 300000, 'receita', 'salario'),
    tx('p', '2026-12-02', 2000, 'despesa', 'padaria'),
    tx('a', '2026-12-03', 50000, 'invest', 'reserva'),
    tx('r', '2026-12-04', -10000, 'invest', 'reserva', { n: 'Resgate' }),
    cardTx('c', '2026-11-25', '2026-12-09', 10000, 'combustivel'),
  ]);
  assert.equal(M.saldo(S), 100000 + 300000 - 2000 - 50000 + 10000, 'a fatura de 9/12 ainda não saiu');
  S.core.fatPaid = { 'k@2026-12-09': { d: '2026-12-04', v: 10000 } };
  S.months['2026-12'].tx.find((t) => t.id === 'c').d = '2026-12-04';
  assert.equal(M.saldo(S), 358000 - 10000, 'paga: sai do saldo');
});

test('mês no caixa: entradas, saídas, saldo no fim de cada dia e a fatura paga numa linha só', () => {
  setToday('2026-12-20');
  const S = M.emptyState();
  S.core.cards = itau();
  S.core.settings.balanceStart = 50000;
  S.core.fatPaid = { 'k@2026-12-09': { d: '2026-12-08', v: 29000 } };
  put(S, '2026-11', [tx('n1', '2026-11-28', 400000, 'receita', 'salario')]);
  put(S, '2026-12', [
    tx('d1', '2026-12-05', 150000, 'despesa', 'aluguel'),
    cardTx('c1', '2026-11-20', '2026-12-08', 20000, 'mercado', { fat: '2026-12-09' }),
    cardTx('c2', '2026-11-21', '2026-12-08', 12000, 'farmacia', { fat: '2026-12-09' }),
    cardTx('c3', '2026-11-22', '2026-12-08', -3000, 'mercado', { fat: '2026-12-09', n: 'Estorno' }),
    tx('r1', '2026-12-10', -20000, 'invest', 'reserva'),
  ]);
  const f = M.monthFlow(S, '2026-12');
  assert.equal(f.start, 450000, 'novembro inteiro antes de dezembro');
  assert.equal(f.entradas, 20000, 'o resgate é entrada na conta');
  assert.equal(f.saidas, 150000 + 29000, 'a fatura conta pelo total (o estorno abate)');
  assert.deepEqual(f.days.map((d) => d.d), ['2026-12-10', '2026-12-08', '2026-12-05'], 'do mais recente para o mais antigo');
  const fat = f.days[1].rows;
  assert.equal(fat.length, 1, 'as compras da fatura viram uma linha');
  assert.equal(fat[0].fat.v, 29000);
  assert.equal(fat[0].fat.n, 3);
  assert.equal(f.days[2].end, 450000 - 150000);
  assert.equal(f.days[0].end, f.end);
  assert.equal(f.end, M.saldo(S), 'o fim do mês atual é o saldo');
  assert.equal(M.monthFlow(S, '2027-01').start, f.end, 'o mês seguinte começa onde este termina');
});

test('a pagar: no mês atual, as vencidas, as do mês e a aberta; num mês seguinte, as que vencem nele', () => {
  setToday('2026-12-04');
  const S = M.emptyState();
  S.core.cards = itau();
  put(S, '2026-11', [cardTx('o', '2026-10-20', '2026-11-09', 7000, 'mercado')]);
  put(S, '2026-12', [cardTx('a', '2026-11-25', '2026-12-09', 10000, 'mercado')]);
  put(S, '2027-01', [cardTx('b', '2026-12-03', '2027-01-09', 5000, 'mercado')]);
  put(S, '2027-02', [cardTx('p', '2026-12-03', '2027-02-09', 3000, 'mercado', { n: 'Loja 2/2' })]);
  assert.deepEqual(M.faturasAPagar(S, '2026-12').map((f) => f.fat), ['2026-11-09', '2026-12-09', '2027-01-09']);
  assert.deepEqual(M.faturasAPagar(S, '2027-02').map((f) => f.fat), ['2027-02-09']);
  assert.deepEqual(M.faturasAPagar(S, '2026-11'), [], 'mês passado: a vencida aparece no mês atual');
  S.core.fatPaid = { 'k@2026-11-09': { d: '2026-11-09', v: 7000 } };
  assert.deepEqual(M.faturasAPagar(S, '2026-12').map((f) => f.fat), ['2026-12-09', '2027-01-09']);
});

test('planejamento: a receber, a gastar e a sobra; todo mês, só um mês, parcelas e todo ano', () => {
  const S = M.emptyState();
  S.core.plan = [
    line('sal', 'Salário', 'receita', 600000),
    line('alu', 'Aluguel', 'despesa', 150000),
    line('res', 'Reserva', 'invest', 50000),
    line('dec', '13º', 'receita', 300000, { rec: 'unico', start: '2026-12' }),
    line('ipva', 'IPVA', 'despesa', 60000, { rec: 'parcelas', count: 3, start: '2027-01' }),
    line('mat', 'Matrícula', 'despesa', 80000, { rec: 'anual', months: [2] }),
  ];
  const dez = M.planMonth(S, '2026-12');
  assert.deepEqual(dez.receber.map((x) => x.l.id), ['sal', 'dec'], 'do maior para o menor');
  assert.deepEqual(dez.gastar.map((x) => x.l.id), ['alu', 'res'], 'guardar entra no que sai');
  assert.equal(dez.sobra, 900000 - 200000);
  const fev = M.planMonth(S, '2027-02');
  assert.deepEqual(fev.gastar.map((x) => x.l.id), ['alu', 'mat', 'ipva', 'res']);
  assert.deepEqual(M.parcelaOf(S.core.plan[4], '2027-02'), { n: 2, total: 3 });
  assert.equal(M.planMonth(S, '2027-04').gastar.some((x) => x.l.id === 'ipva'), false, 'acabaram as parcelas');
  assert.equal(M.planMonth(S, '2026-10').receber.length, 0, 'antes de começar, nada');
});

test('planejamento: valor só de um mês (0 = não tem naquele mês) e o resto de conta paga em parte (versões antigas)', () => {
  const S = M.emptyState();
  S.core.plan = [line('sal', 'Salário', 'receita', 600000, { over: { '2026-12': 650000, '2027-01': 0 } }), line('r', 'Salário · resto de nov', 'receita', 150000, { rec: 'unico', start: '2026-12', rest: { line: 'sal', mk: '2026-11' } })];
  assert.equal(M.planMonth(S, '2026-11').totR, 450000, 'o resto saiu de novembro');
  assert.equal(M.planMonth(S, '2026-12').totR, 650000 + 150000);
  assert.equal(M.planMonth(S, '2027-01').totR, 0, 'janeiro tirado');
  assert.equal(M.planMonth(S, '2027-02').totR, 600000, 'e volta ao de sempre');
});

test('versões antigas: lançamento guardado no mês de uma conta vai para o mês da data dele', () => {
  const S = M.emptyState();
  put(S, '2026-11', [tx('x', '2026-12-02', 1000, 'despesa', 'outros', { p: 'l', pm: '2026-11' })]);
  assert.deepEqual(M.cashMigrate(S).sort(), ['2026-11', '2026-12']);
  assert.equal(S.months['2026-11'].tx.length, 0);
  assert.equal(S.months['2026-12'].tx[0].id, 'x');
});
