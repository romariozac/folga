# Folga: combinados deste repositório

## Publicar sem perguntar

Combinado com quem usa o app: toda mudança pronta e testada é publicada direto, sem perguntar antes.

1. Gerar o app: `cd codigo && node build.mjs`. Copiar `codigo/dist/index.html` e `codigo/dist/sw.js` para a raiz
   do repositório (o GitHub Pages publica a raiz do `main`; o resto de `dist/` só muda se mudar em `codigo/src`).
2. Revisar e testar antes de publicar, com o cuidado de um desenvolvedor sênior:
   - reler o diff inteiro procurando casos de borda e efeitos em outras telas (ao desfazer algo, conferir o que saiu junto);
   - `cd codigo && npm test` (cálculos e importação) e `npm run e2e` (app gerado, num celular estreito): tudo passando;
   - mudança nova ganha teste novo em `codigo/test/`, e o teste precisa falhar sem a mudança;
   - percorrer a mudança no navegador (Playwright) e olhar as telas, inclusive no tamanho de celular.
3. Commit no branch de trabalho, pull request e merge (squash) no `main`.
4. Conferir que o workflow "pages build and deployment" do `main` terminou com sucesso.
5. Atualizar o artefato do Claude "Folga — finanças sem culpa" com o mesmo `codigo/dist/index.html` e conferir que o
   sha256 publicado é igual ao do arquivo testado.
