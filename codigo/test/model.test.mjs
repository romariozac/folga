// Cálculos do app em regime de caixa: contas vencidas, pagamento parecido, cartão de crédito, projeção e metas.
import { setToday } from './clock.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/js/model.js';

const line = (id, name, kind, cat, amount, extra = {}) => ({ id, name, kind, cat, amount, type: 'conta', rec: 'mensal', start: '2026-11', ...extra });
const tx = (id, d, v, k, c, extra = {}) => ({ id, d, v, k, c, ...extra });
/** Sobra prevista do Início no mês cm: o que veio do mês anterior mais o esperado deste mês. */
const hero = (S, cm) => M.carryIn(S, cm) + M.monthCalc(S, cm).saldoExp;
/** O acumulado do Plano (mês a mês) é sempre o saldo anterior do mês seguinte. */
function assertPlanChain(S, cm, n = 4) {
  const rows = M.projection(S, cm, n, { real: true });
  for (let i = 0; i < n; i++) {
    const next = rows[i + 1] ? rows[i + 1].mk : null;
    if (next) assert.equal(rows[i].acc, M.carryIn(S, next), `acumulado de ${rows[i].mk}`);
  }
}

test('cartão: vencimento da fatura pelo fechamento (a partir do fechamento, vai para a seguinte)', () => {
  const itau = { close: 2, due: 9 };
  assert.equal(M.dueFor(itau, '2026-11-25'), '2026-12-09');
  assert.equal(M.dueFor(itau, '2026-12-01'), '2026-12-09');
  assert.equal(M.dueFor(itau, '2026-12-02'), '2027-01-09');
  assert.equal(M.dueFor(itau, '2027-01-02'), '2027-02-09');
  // vencimento antes do fechamento no calendário: vence no mês seguinte ao fechamento
  assert.equal(M.dueFor({ close: 25, due: 5 }, '2026-11-20'), '2026-12-05');
  assert.equal(M.dueFor({ close: 25, due: 5 }, '2026-11-26'), '2027-01-05');
  // dia 31 num mês menor
  assert.equal(M.nextDue({ due: 31 }, '2027-01-31'), '2027-02-28');
});

test('conta de novembro paga com atraso em dezembro: entra em dezembro e não muda novembro nem a sobra', () => {
  setToday('2026-12-01');
  const S = M.emptyState();
  S.core.settings.createdAt = '2026-11-01';
  S.core.plan = [line('sal', 'Salário', 'receita', 'salario', 500000, { day: 28 }), line('casa', 'Prestação casa', 'despesa', 'aluguel', 73000, { day: 24 })];
  S.months['2026-11'] = { tx: [tx('s', '2026-11-28', 500000, 'receita', 'salario', { p: 'sal' })] };
  assert.deepEqual(M.lateBills(S, '2026-12').map((x) => x.line.id), ['casa']);
  const fimNov = M.carryIn(S, '2026-12');
  const h0 = hero(S, '2026-12');
  S.months['2026-12'] = { tx: [tx('p', '2026-12-01', 73000, 'despesa', 'aluguel', { p: 'casa', pm: '2026-11' })] };
  assert.equal(M.lateBills(S, '2026-12').length, 0);
  assert.equal(M.carryIn(S, '2026-12'), fimNov, 'novembro já fechado não muda');
  assert.equal(hero(S, '2026-12'), h0, 'a sobra prevista não muda: a conta já estava contada');
  assertPlanChain(S, '2026-12');
});

test('conta vencida não tem limite de meses (desde que o app começou a ser usado)', () => {
  setToday('2026-12-04');
  const S = M.emptyState();
  S.core.settings.createdAt = '2026-08-01';
  S.core.plan = [line('ipva', 'IPVA', 'despesa', 'ipva', 40000, { rec: 'unico', start: '2026-08', day: 10 })];
  assert.deepEqual(M.lateBills(S, '2026-12').map((x) => `${x.line.id}@${x.mk}`), ['ipva@2026-08']);
  S.core.lateSkip = { 'ipva@2026-08': 1 };
  assert.equal(M.lateBills(S, '2026-12').length, 0, '“Não vou pagar” tira a conta');
});

test('pagamento parecido: precisa de valor parecido (só a data perto do vencimento não basta)', () => {
  setToday('2026-12-04');
  const S = M.emptyState();
  S.core.settings.createdAt = '2026-11-01';
  S.core.plan = [line('cel', 'Celular', 'despesa', 'celular', 8000, { day: 24 }), line('luz', 'Luz', 'despesa', 'luz', 15000, { day: 15 })];
  S.months['2026-11'] = { tx: [tx('r', '2026-11-20', 1500, 'despesa', 'celular', { n: 'Recarga' }), tx('e', '2026-11-14', 14000, 'despesa', 'luz', { n: 'Energisa' })] };
  const late = M.lateBills(S, '2026-12');
  const cel = late.find((x) => x.line.id === 'cel');
  const luz = late.find((x) => x.line.id === 'luz');
  assert.ok(cel && !cel.guess, 'a recarga de R$ 15 não paga a conta de R$ 80');
  assert.ok(luz && luz.guess && luz.guess[0].id === 'e', 'a Energisa de R$ 140 parece pagar a luz de R$ 150 (pede confirmação)');
  // a que parece paga não entra de novo na sobra (o dinheiro já saiu em novembro); a vencida entra
  const c = M.monthCalc(S, '2026-12');
  assert.equal(c.exp.despesa, 8000 + 15000 + 8000, 'dezembro: celular e luz do plano + o celular vencido');
  S.core.settings.presumeSkip = ['luz@2026-11|e'];
  assert.ok(!M.lateBills(S, '2026-12').find((x) => x.line.id === 'luz').guess, '“Não é” tira o palpite');
});

test('cartão: a compra conta quando a fatura é paga (o saldo do app é o do banco)', () => {
  setToday('2026-12-04');
  const S = M.emptyState();
  S.core.cards = [{ id: 'k', name: 'Itaú', close: 2, due: 9 }];
  S.core.settings.createdAt = '2026-12-01';
  S.months['2026-12'] = {
    tx: [
      tx('s', '2026-12-01', 300000, 'receita', 'salario'),
      tx('d', '2026-12-02', 2000, 'despesa', 'padaria'),
      tx('a', '2026-12-09', 10000, 'despesa', 'combustivel', { card: 'k', buy: '2026-11-25', fat: '2026-12-09' }),
    ],
  };
  let c = M.monthCalc(S, '2026-12');
  assert.equal(c.real.despesa, 2000, 'a fatura não paga fica fora do realizado');
  assert.equal(M.carryIn(S, '2026-12') + c.saldoReal, 298000, 'saldo do app = saldo do banco');
  assert.equal(hero(S, '2026-12'), 288000, 'a sobra prevista já conta a fatura');
  assert.equal(c.faturas.length, 1);
  S.core.fatPaid = { 'k@2026-12-09': { d: '2026-12-09', v: 10000 } };
  c = M.monthCalc(S, '2026-12');
  assert.equal(c.real.despesa, 12000, 'paga, entra no realizado');
  assert.equal(hero(S, '2026-12'), 288000, 'e a sobra não muda');
});

test('cartão: fatura vencida e não paga continua no mês seguinte; a de janeiro entra na projeção de janeiro', () => {
  setToday('2026-12-04');
  const S = M.emptyState();
  S.core.cards = [{ id: 'k', name: 'Itaú', close: 2, due: 9 }];
  S.core.settings.createdAt = '2026-11-01';
  S.core.plan = [line('mer', 'Mercado', 'despesa', 'mercado', 50000, { type: 'verba', start: '2026-11' })];
  S.months['2026-11'] = { tx: [tx('s', '2026-11-05', 300000, 'receita', 'salario'), tx('a', '2026-11-09', 50000, 'despesa', 'mercado', { card: 'k', buy: '2026-10-20', fat: '2026-11-09' })] };
  S.months['2027-01'] = { tx: [tx('b', '2027-01-09', 80000, 'despesa', 'mercado', { card: 'k', buy: '2026-12-03', fat: '2027-01-09' })] };
  assert.equal(M.carryIn(S, '2026-12'), 300000, 'novembro igual ao banco (a fatura não foi paga)');
  const c = M.monthCalc(S, '2026-12');
  assert.deepEqual(c.lateFat.map((f) => f.fat), ['2026-11-09']);
  assert.equal(hero(S, '2026-12'), 300000 - 50000 - 50000, 'dezembro: o mercado do plano + a fatura vencida');
  const jan = M.projection(S, '2026-12', 2, { real: true })[1];
  assert.equal(jan.despesa, 80000, 'janeiro: a compra no cartão (R$ 800) passa da verba do mercado (R$ 500)');
  assertPlanChain(S, '2026-12');
});

test('metas e reserva: o que foi usado, o que continua guardado e a caixinha dentro da reserva', () => {
  setToday('2026-12-04');
  const S = M.emptyState();
  S.core.cats.push({ id: 'u_trip', name: 'Viagem', kind: 'invest', parent: 'sonhos', custom: true, goal: 1 });
  S.core.cats.push({ id: 'u_cx', name: 'Caixinha', kind: 'invest', parent: 'reserva', custom: true });
  S.core.goals = [{ id: 'g', name: 'Viagem', target: 600000, saved0: 100000, cat: 'u_trip', line: null }];
  S.months['2026-11'] = { tx: [tx('d', '2026-11-06', 500000, 'invest', 'u_trip'), tx('c', '2026-11-07', 20000, 'invest', 'u_cx')] };
  assert.equal(M.reserveBalance(S), 20000, 'a caixinha conta na reserva');
  assert.equal(M.savings(S, '2026-12').total, 620000);
  const g = S.core.goals[0];
  g.done = '2026-12-04';
  assert.equal(M.savings(S, '2026-12').total, 20000, 'concluída antes da escolha (legado): fica fora');
  g.kept = 1;
  assert.equal(M.savings(S, '2026-12').other, 600000, 'continua guardado: vai para outros investimentos');
  delete g.kept;
  S.months['2026-12'] = { tx: [tx('r', '2026-12-04', -600000, 'invest', 'u_trip')] };
  g.out = { mk: '2026-12', id: 'r', v: 600000 };
  assert.equal(M.savings(S, '2026-12').total, 20000, 'usou: o resgate zera a meta');
  assert.equal(M.goalInfo(S, g, '2026-12').saved, 600000, 'e ela mostra quanto juntou');
});
