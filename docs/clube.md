# O time do coração

Quem joga escolhe um dos vinte clubes para torcer ou cria o seu. O clube criado entra no lugar de um da primeira divisão e fica com o elenco, as notas, a caixa, o técnico, o rival e o `id` dele. Por isso a carreira, a tabela, a narração e a partida rápida não precisam saber de nada.

Tudo fica só no navegador de quem joga. **Nenhum nome, sigla, escudo ou uniforme real entra no código, nos textos, nos testes ou nos arquivos do projeto.** Quem escreve o nome é quem joga.

## O que se salva

Chave `futebol.clubes.v1` do `store`:

```js
{ coracao: 'id' | null,
  edicoes: { [id]: {                       // só ids da primeira divisão; todo campo é opcional
    name, short, art: 'o'|'a'|'os'|'as',   // até 22 letras; a sigla tem 3
    city, stadium: { name },               // até 24 e 28 letras; os lugares do estádio não mudam
    paisagem: 'mar'|'serra'|'sertao'|'rio'|'campo'|'minas'|'cidade', founded: 1880..2026,
    kit: { shirt, shorts, socks, gk, pattern, p2, trim, num? },
    alt,                                   // igual a kit; sem ele, sai das cores do primeiro
    crest: { shape, icon } | { shape, icon, letras: 'ABC' } | { shape, icon, img: 'data:image/png;base64,…' } } } }
```

Campo estranho é ignorado e vale o do clube original. `id`, `division`, `ratings`, `rival`, `reputation`, `money`, `style`, `formation`, `names` e `captain` nunca mudam. Se o nome mudou, `intro` vira uma frase neutra e `derby` vira "Clássico dos Vizinhos" nos dois rivais, até restaurar.

## Funções de `src/data/clubes.js`

| Função | O que faz |
|---|---|
| `coracao()` | id do clube do coração, ou `null` |
| `escolheCoracao(id \| null)` | guarda a escolha; `false` se o clube não existe ou não coube |
| `edicaoDe(id)` | cópia do que foi mudado, ou `null` |
| `editaClube(id, dados)` | confere, salva e aplica; `{ ok, message }`, e a mensagem já é a frase para a tela |
| `restauraClube(id)` | devolve o original; `false` se não havia mudança |
| `clubeOriginal(id)` | o clube como o jogo o fez, mesmo mudado |
| `problemaDe(campo, valor, fora)` | o que há de errado num texto, em uma frase, ou `''` |
| `reservas(kit)` | segundos uniformes possíveis; o primeiro é o automático |

A mudança acontece **dentro do objeto** de `TEAM_DB`, porque muita coisa guarda a referência. `teams.js` chama `ligaClubes(TEAM_DB)` logo depois da lista, então ninguém vê um clube antes da mudança. `clubes.js` não importa `teams.js`: é o que evita a volta.

## Escudo com imagem

`imagem.js` abre o arquivo, tira as sobras (e o fundo liso, se houver) e reduz a um PNG de 256 px. A imagem salva é uma data URL. Em memória, `kit.crest.img` é uma chave curta: `guardaFigura(url)` registra a figura em `crests.js` e devolve a chave, e `figuraURL(chave)` faz o caminho contrário. Assim o clube pode ser copiado e comparado sem levar a imagem junto.

`clubes.js` espera as imagens salvas abrirem antes de o jogo montar. `drawCrest` desenha a forma com as cores enquanto uma figura não abriu.

## Telas

`src/ui/screens/clube/`: `escolha.js` (`clube-coracao`), `editor.js` (`clube-editor`), `partes.js` (abas, cores, sorteios e o rascunho) e `imagem.js`. O editor trabalha num rascunho e só mexe na liga ao salvar.

`openCoracao(flow, { onDone(id) })` abre a escolha por cima da tela atual e volta a ela com `flow.back()`. `onDone` corre logo antes da volta, só para guardar o valor. Voltar sem escolher, ou deixar de torcer, não chama nada.

A escolha também troca o time de quem joga na partida rápida. A entrada fora da carreira fica em Opções, aba Jogo.
