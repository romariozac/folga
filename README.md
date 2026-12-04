# Folga: finanças sem culpa

Um fluxo de caixa simples: **o que entrou, o que saiu e quanto tem na conta**. E, numa aba à parte, o
**planejamento do mês**: quanto você tem a receber, quanto tem a gastar e quanto vai sobrar.

Ele segue a ordem do método do Gustavo Cerbasi: primeiro **planejar** (o que vai entrar, as despesas fixas e as
variáveis), depois **anotar o que acontece** e comparar com o plano, mês a mês.

> O Folga não é um produto oficial do Gustavo Cerbasi. Ele aplica ideias públicas dele (livros, entrevistas e a
> planilha de orçamento doméstico). As fontes estão no fim deste arquivo.

## Duas abas, nada mais

### Caixa

Funciona como o extrato do banco:

- **Saldo** no topo, em destaque. É o saldo da conta hoje; tocar nele ajusta para ficar igual ao do banco (inclusive
  negativo, no cheque especial). Ajustar não lança nada: muda o saldo de partida.
- **O mês** (as setas trocam o mês) com dois números: **Entradas** e **Saídas**.
- **A pagar:** as faturas do cartão que ainda não foram pagas (*Fatura Itaú · vence 9 dez · 3 compras*).
- **Dia a dia:** os lançamentos agrupados por dia, do mais recente para o mais antigo, com o saldo no fim de cada dia
  (como no extrato). Tocar num lançamento edita ou exclui (com **Desfazer**).
- **+** lança: digite o valor e toque na categoria. Saída ou entrada no topo; a data, o **💳** (cartão) e uma
  descrição opcional logo abaixo. Em **Mais** estão todas as categorias, com busca, e *Guardar e investir* (a aplicação
  também é saída da conta; o resgate volta como entrada).
- O ícone ⬇︎ no topo importa o extrato ou a fatura.

### Planejamento

À parte do caixa: **não se liga aos lançamentos**. É o seu rascunho do mês, para guiar o que você faz no Caixa.

- **Sobra** no topo: *a receber − a gastar*.
- Duas listas, **A receber** e **A gastar**, só com nome e valor, do maior para o menor.
- Cada item tem um **Repete**: *Todo mês*, *Só em dezembro*, *Em parcelas* ou *Todo ano em dezembro*. O que é “todo
  mês” já aparece nos meses seguintes.
- Mudou o valor olhando um mês (o salário aumentou em abril)? O app pergunta: **Só em abril** ou **De abril em diante**
  (até março continua o valor de antes). Excluir pergunta o mesmo: **Só de abril** ou **De abril em diante**.
  Tudo com **Desfazer**.
- Parcelas mostram em qual está (*parcela 3 de 10*), e mudar o valor no meio continua a contagem.

## Cartão de crédito (regime de caixa)

A compra no cartão conta **quando a fatura é paga**, como no extrato do banco. Assim o saldo do app é sempre o do banco.

- Cadastre o cartão em *Ajustes › Cartões de crédito* (ou toque no **💳** ao lançar): nome, dia do fechamento e dia do
  vencimento. Com fechamento no dia 2 e vencimento no dia 9, uma compra de 25/11 vai para a fatura de 09/12.
- A compra fica em **A pagar**, dentro da fatura, e não sai do saldo. Tocar na fatura mostra as compras e **Paguei**
  (com o valor e o dia). Paga, ela vira **uma linha** no dia do pagamento (*Fatura Itaú · 3 compras*), e cada compra
  continua na categoria dela.
- **Pagou só parte:** o resto vai para a fatura seguinte (no banco, isso é o rotativo, com juros). A fatura paga mostra
  o total, quanto foi pago e para onde foi o resto. **Desmarcar o pagamento** volta tudo.
- **Esqueceu o 💳?** Ao importar a fatura, a compra lançada à mão como débito (mesmo valor, até 3 dias de diferença) não
  entra de novo: passa para o cartão, com a categoria e a descrição que você deu. **Desfazer** devolve como estava.
- **O extrato confirma sozinho:** o *PAGAMENTO FATURA* do extrato deixa a fatura paga. Se o extrato chegar antes da
  fatura, o pagamento fica guardado e a fatura importada depois já entra paga.

## Importar extrato e fatura

Ícone ⬇︎ no topo do Caixa, ou *Ajustes › Importar extrato ou fatura*.

- **Formatos:** OFX, CSV, **PDF da fatura**, **prints** (lidos no próprio celular, no app instalado) ou **texto colado**.
- **Categoriza sozinho** (regras que aprendeu com você, seu histórico e mais de mil lojas e serviços conhecidos) e
  **pergunta só o que ficar em dúvida**. A resposta fica guardada para a próxima vez.
- **Não conta duas vezes:** ignora o pagamento da fatura no extrato, aplicações e resgates automáticos e transferências
  entre suas contas; reconhece o que já foi importado e o que você já tinha lançado à mão.
- **Compras negadas ficam de fora**; estornos abatem o gasto da categoria.
- **Desfazer** logo depois de importar apaga a importação inteira.

| Banco | Extrato da conta | Fatura do cartão |
|---|---|---|
| **Nubank** | App: Conta → Pedir extrato → período → Exportar extrato → **OFX** ou **CSV** | “Exportar”/“Enviar por e-mail” (CSV) ou o **PDF** |
| **Itaú** | Site: Conta corrente → Extrato → Salvar em → **OFX** (o PDF do app também funciona) | App: Cartões → Fatura → **PDF** |
| **Santander** | Site: Conta Corrente → **Extrato (Money)** → **OFX** | **PDF** da fatura |
| **Caixa** | Site: Minha Conta → Extrato em arquivo → **OFX** | **PDF** da fatura |

## Categorias

Os grupos seguem a planilha do Cerbasi (Moradia, Mercado, Comer fora, Transporte, Saúde, Educação, Pessoal, Lazer,
Dívidas e tarifas, Filhos, Pets, Outros), cada um com itens. A tela de lançar mostra os atalhos e **Mais**; dá para
criar subcategorias e escolher os atalhos em *Ajustes › Categorias*.

## Ajustes

Saldo da conta, cartões, categorias, importar, tema (automático, claro ou escuro), **backup** e **restaurar**,
**exportar lançamentos** (planilha .csv, com a coluna *No saldo*: a soma dela é o saldo do app) e **exportar
planejamento** (12 meses, .csv).

## O que saiu nesta versão (e o que aconteceu com os seus dados)

Para o app ficar simples, saíram: as abas Início, Mês, Plano, Metas e Conquistas; os gráficos; XP, níveis e medalhas;
o check-in semanal; o fechamento do mês; a conciliação do plano com o extrato; o débito automático; e o assistente
inicial. **Nenhum dado foi apagado**: lançamentos, cartões, categorias e o plano continuam, e o que o app não usa mais
(metas, conquistas, respostas de fechamento) fica guardado no aparelho e no backup. Os itens do plano antigo aparecem na
aba Planejamento. Endereços antigos (`#inicio`, `#mes`, `#plano`) abrem a aba certa.
As contas que a versão antiga marcava sozinhas (débito automático, pelo valor do plano) continuam lançadas; ao importar
o extrato, o valor real entra no lugar da marcação (mesma categoria, até 7 dias de diferença), sem contar duas vezes.

## Instalar no celular

- **Pelo link do Claude:** abra no Chrome e use *⋮ → Adicionar à tela inicial*. Os dados ficam na sua conta Claude,
  privados, em qualquer aparelho. Tudo funciona, menos a leitura de prints.
- **Como app instalável** (ícone do Folga, offline e atalhos): <https://romariozac.github.io/folga/>, no Chrome,
  *⋮ → Instalar app*. Segurando o ícone aparecem **Nova saída**, **Nova entrada** e **Importar extrato**. Aqui os dados
  ficam só no celular; para levar os do link do Claude, use *Fazer backup* lá e *Restaurar backup* aqui.

## Dados e privacidade

- Nada é conectado ao seu banco.
- No link do Claude, os dados ficam na área privada da sua conta; no app instalado, no navegador do celular.
- Prints, PDFs e extratos são lidos no próprio aparelho. O app não usa o Claude para ler nem para categorizar.

## Para desenvolver

O site publicado fica na raiz do repositório (é o que o GitHub Pages serve) e o código-fonte em `codigo/`.

```bash
cd codigo && npm install && node build.mjs
npm test        # cálculos, operações e importação (node --test)
npm run e2e     # o app gerado no navegador, num celular estreito (Playwright)
```

Testes em `codigo/test/`: `model.test.mjs` (saldo, mês dia a dia, faturas, planejamento), `actions.test.mjs` (ajustar
o saldo, pagar a fatura inteira ou em parte, editar, mudar o planejamento só num mês ou dali em diante),
`importer.test.mjs` (leitura e importação) e `e2e.mjs` (cenários no app gerado). Os dados de teste são fictícios.

```
codigo/src/
  index.html, styles.css, sw.js, manifest.webmanifest, icons/, fonts/, vendor/ (pdf.js e Tesseract.js)
  js/
    app.js      inicialização, as duas abas, navegação por #hash (#caixa, #planejamento, #nova-saida, #importar)
    caixa.js    aba Caixa: saldo, mês, dia a dia, lançar, editar, fatura e ajustar o saldo
    plano.js    aba Planejamento: a receber, a gastar, sobra e o editor de itens
    ajustes.js  ajustes, backup e exportações
    actions.js  operações (lançar, cartão e fatura, planejamento, importar) e exportações
    model.js    categorias, saldo, mês no caixa, faturas e o mês do planejamento
    importer.js leitura de OFX/CSV/PDF/texto, categorização, palpites e repetidos
    importui.js telas da importação (perguntas, palpites e revisão)
    ocr.js, screen.js  leitura de prints no aparelho
    merchants.js lojas e serviços conhecidos → categoria
    catui.js, cardsui.js  categorias e cartões
    store.js    localStorage + sincronização com a conta (quando aberto no Claude)
```

## Referências

**Método Cerbasi**

- Diagnóstico, orçamento (receitas, despesas fixas e variáveis) e anotar os gastos para comparar com o plano:
  [Eu Quero Investir](https://euqueroinvestir.com/educacao-financeira/como-organizar-sua-vida-financeira-dicas-de-gustavo-cerbasi),
  [Voitto, resumo de *Como Organizar Sua Vida Financeira*](https://blog.voitto.com.br/resumo/como-organizar-sua-vida-financeira),
  [resumo no Medium](https://medium.com/@henriquejensen/resumo-como-organizar-sua-vida-financeira-gustavo-cerbasi-d9448e449718),
  [o livro, no site do autor](https://www.gustavocerbasi.com.br/livros/4/como-organizar-sua-vida-financeira)
- Planilha de orçamento: [Exame, “Planilha eficiente”](https://exame.com/carreira/planilha-eficiente/)
- Despesas anuais e reserva: [Minha Bufunfa](https://minhabufunfa.com/financas/como-montar-uma-reserva-para-despesas-anuais-confira-dicas.html),
  [Eu Quero Investir, Money Week](https://euqueroinvestir.com/money-week-gustavo-cerbasi-debate-planejamento-e-protecao-patrimonial/)

**Apps simples (Brasil e exterior)**

- [Engadget, melhores apps de orçamento](https://www.engadget.com/best-budgeting-apps-120036303.html) e
  [Finny, apps de orçamento simples em 2026](https://getfinny.app/blog/best-simple-budget-apps-2026)
- [Fudget](https://apps.apple.com/us/app/-/id1664719450): uma lista de entradas e saídas com o saldo
- [Cashew](https://alternativeto.net/software/cashew--expense-budget-tracker/about)
- [Canaltech, Organizze ou Mobills](https://canaltech.com.br/apps/organizze-ou-mobills-qual-aplicativo-melhor-para-controlar-gastos/),
  [Serasa, apps de controle financeiro](https://www.serasa.com.br/blog/aplicativo-controle-financeiro/),
  [Lilach Bullock, apps de gastos](https://www.lilachbullock.com/best-expense-tracker-apps/)

**Interface sem excesso**

- [Mark’s Webb, excesso de informação](https://markswebb.com/insights/information-overload-in-ux/)
- [BillCut, carga cognitiva em apps de finanças](https://www.billcut.com/blogs/cognitive-load-in-finance-apps-how-much-is-too-much)
- [UX Planet, dicas de UX financeira](https://uxplanet.org/10-tips-for-better-financial-ux-design-564fd360f8b4)

Parte dessas páginas não pôde ser aberta na íntegra durante a pesquisa (o ambiente bloqueia alguns sites); as
informações vieram dos trechos retornados pela busca.
