// Importação: o que entra e o que sai, extrato x fatura, vencimento da fatura e o que já foi lançado antes.
import './clock.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as IM from '../src/js/importer.js';
import * as M from '../src/js/model.js';

const batch = (S, text, type) => {
  const p = IM.parseText(text);
  return IM.buildBatch(S, p, type || p.type);
};
const byDesc = (items, re) => items.find((it) => re.test(it.desc));

test('extrato com mais entradas que saídas: as entradas entram e o Pix enviado sai', () => {
  const items = batch(M.emptyState(), '01/11 PIX RECEBIDO JOAO 100,00\n02/11 PIX RECEBIDO MARIA 50,00\n03/11 SALARIO EMPRESA X 3.000,00\n05/11 PIX ENVIADO IMOBILIARIA -1.200,00');
  assert.equal(byDesc(items, /SALARIO/).kind, 'receita');
  assert.equal(byDesc(items, /PIX RECEBIDO JOAO/).kind, 'receita');
  assert.equal(byDesc(items, /PIX ENVIADO/).kind, 'despesa');
});

test('extrato com o sinal no fim do valor (800,00-)', () => {
  const items = batch(M.emptyState(), '03/11 SALARIO EMPRESA 3.000,00\n04/11 PIX RECEBIDO ANA 50,00\n05/11 PIX RECEBIDO BIA 60,00\n06/11 PIX RECEBIDO CAIO 70,00\n07/11 PAGAMENTO BOLETO CONDOMINIO 800,00-');
  assert.equal(byDesc(items, /SALARIO/).kind, 'receita');
  assert.equal(byDesc(items, /CONDOMINIO/).kind, 'despesa');
});

test('fatura com mais créditos que compras: a compra sai e os estornos abatem', () => {
  const items = batch(M.emptyState(), 'Fatura do cartão de crédito - vencimento 10/12\n05/11 NETFLIX 55,90\n06/11 ESTORNO AMAZON -100,00\n07/11 ESTORNO SHOPEE -40,00\n09/11 PAGAMENTO RECEBIDO -900,00');
  const nf = byDesc(items, /NETFLIX/);
  assert.equal(nf.kind, 'despesa');
  assert.ok(!nf.refund);
  assert.ok(byDesc(items, /ESTORNO AMAZON/).refund);
  assert.equal(byDesc(items, /PAGAMENTO RECEBIDO/).status, 'ignore');
});

test('extrato com D/C: D sai, C entra e a linha sem D nem C é gasto', () => {
  const items = batch(M.emptyState(), '03/11 SALARIO 3.000,00 C\n05/11 PIX ENVIADO MARIA 150,00 D\n06/11 IFOOD 45,90');
  assert.equal(byDesc(items, /SALARIO/).kind, 'receita');
  assert.equal(byDesc(items, /MARIA/).kind, 'despesa');
  assert.equal(byDesc(items, /IFOOD/).kind, 'despesa');
});

test('CSV da conta do Nubank: o “−” é saída, mesmo com mais entradas', () => {
  const p = IM.parseCSV('Data,Valor,Identificador,Descrição\n01/11/2026,100.00,a1,Transferência recebida pelo Pix - JOAO - •••.1-•• - BANCO\n02/11/2026,80.00,a2,Transferência recebida pelo Pix - ANA - •••.1-•• - BANCO\n05/11/2026,3000.00,a3,Transferência recebida - EMPRESA X\n06/11/2026,-1200.00,a4,Transferência enviada pelo Pix - IMOBILIARIA - •••.1-•• - BANCO');
  assert.equal(p.type, 'conta');
  const items = IM.buildBatch(M.emptyState(), p, p.type);
  assert.equal(byDesc(items, /EMPRESA X/).kind, 'receita');
  assert.equal(byDesc(items, /enviada/).kind, 'despesa');
});

test('CSV do cartão do Nubank: a compra sai e o pagamento recebido é ignorado', () => {
  const p = IM.parseCSV('date,title,amount\n2026-11-01,Ifood,45.90\n2026-11-03,Pagamento recebido,-500.00');
  assert.equal(p.type, 'cartao');
  const items = IM.buildBatch(M.emptyState(), p, p.type);
  assert.equal(byDesc(items, /Ifood/).kind, 'despesa');
  assert.equal(byDesc(items, /Pagamento/).status, 'ignore');
});

test('extrato do Itaú com “Lançamentos futuros”: os agendados ficam de fora e a seção “Lançamentos” é lida', () => {
  const text = [
    'Extrato conta corrente',
    'Lançamentos futuros',
    'Saídas futuras',
    'Data Lançamentos Descrição Valor (R$) Saldo (R$)',
    '02/12/2026 PAGAMENTO DE BOLETO EMPRESA A -167,86',
    '10/12/2026 PAGAMENTO DE BOLETO EMPRESA B -99,90',
    'Lançamentos',
    'Data Lançamentos Descrição Valor (R$) Saldo (R$)',
    '30/11/2026 5.056,80',
    '30/11/2026 PIX ENVIADO FULANO DE TAL -14,00',
    '28/11/2026 SALÁRIO EMPRESA X 4.590,21',
    '28/11/2026 COMPRA DÉBITO AUTO POSTO -4,90',
  ].join('\n');
  const p = IM.parseText(text);
  assert.equal(p.rows.length, 3);
  assert.ok(!p.rows.some((r) => /EMPRESA [AB]/.test(r.desc)));
  const items = IM.buildBatch(M.emptyState(), p, p.type);
  assert.equal(byDesc(items, /SALÁRIO/).kind, 'receita');
});

test('fatura: a seção “próximas faturas” continua de fora', () => {
  const p = IM.parseText('FATURA - Vencimento 10/12/2026 - Limite total 5.000,00\nLançamentos: compras e saques\n05/11 IFOOD 45,90\nCompras parceladas - próximas faturas\n06/12 LOJA X 04/10 100,00\nTotal para próximas faturas 700,00\nLançamentos internacionais\n07/11 NETFLIX 55,90');
  assert.deepEqual(p.rows.map((r) => r.desc), ['IFOOD', 'NETFLIX']);
});

test('vencimento da fatura: com ano, por extenso e sem ano (vai para o próximo)', () => {
  assert.equal(IM.parseText('Vencimento: 09/12/2026\n25/11 POSTO 100,00').due, '2026-12-09');
  assert.equal(IM.parseText('Data de vencimento 9 de dezembro de 2026\n25/11 POSTO 100,00').due, '2026-12-09');
  assert.equal(IM.parseText('Vencimento 09/01\n25/12 POSTO 100,00').due, '2027-01-09');
  assert.equal(IM.parseText('25/11 POSTO 100,00').due, null);
});

test('compra no cartão já lançada à mão é reconhecida pela data da compra (não entra de novo)', () => {
  const S = M.emptyState();
  S.core.cards = [{ id: 'k', name: 'Itaú', close: 2, due: 9 }];
  S.months['2026-12'] = { tx: [{ id: 'm', d: '2026-12-09', buy: '2026-11-25', fat: '2026-12-09', card: 'k', v: 10000, k: 'despesa', c: 'combustivel', n: 'Posto' }] };
  const items = batch(S, 'Vencimento 09/12/2026 Limite total 1.000,00\n25/11 POSTO SHELL 100,00', 'cartao');
  assert.equal(byDesc(items, /POSTO/).status, 'dup');
  assert.ok(!IM.goesToCard(byDesc(items, /POSTO/)), 'já é compra no cartão: fica como está');
});

test('fatura: compra lançada à mão sem o 💳 (débito) é reconhecida e vai para o cartão; “Não é” desfaz', () => {
  const S = M.emptyState();
  S.core.cards = [{ id: 'k', name: 'Itaú', close: 2, due: 9 }];
  S.months['2026-11'] = { tx: [{ id: 'm', d: '2026-11-26', v: 10000, k: 'despesa', c: 'combustivel', n: 'Posto' }] };
  const items = batch(S, 'Vencimento 09/12/2026 Limite total 1.000,00\n25/11 POSTO SHELL 100,00\n28/11 IFOOD 45,90', 'cartao');
  const posto = byDesc(items, /POSTO/);
  assert.equal(posto.status, 'dup');
  assert.ok(IM.goesToCard(posto));
  assert.match(posto.reason, /sem o 💳: passa para o cartão/);
  assert.ok(!IM.goesToCard(byDesc(items, /IFOOD/)), 'a compra nova entra normalmente');
  IM.setLink(posto, false);
  assert.ok(!IM.goesToCard(posto), '“Não é o mesmo”: não mexe no que foi lançado');
  assert.equal(posto.status, 'add');
  // extrato da conta: o débito lançado à mão continua débito
  const ext = batch(S, '26/11 COMPRA DEBITO POSTO SHELL -100,00\n27/11 PIX RECEBIDO ANA 10,00', 'conta');
  assert.equal(byDesc(ext, /POSTO/).status, 'dup');
  assert.ok(!IM.goesToCard(byDesc(ext, /POSTO/)));
});

test('resgate lançado ao concluir uma meta não entra de novo pelo extrato', () => {
  const S = M.emptyState();
  S.months['2026-12'] = { tx: [{ id: 'r', d: '2026-12-04', v: -600000, k: 'invest', c: 'sonhos', n: 'Resgate: Viagem' }] };
  const items = batch(S, '03/12 RESGATE CDB 6.000,00\n05/12 PIX ENVIADO AGENCIA DE VIAGEM -6.000,00', 'conta');
  assert.equal(byDesc(items, /RESGATE/).status, 'dup');
});
