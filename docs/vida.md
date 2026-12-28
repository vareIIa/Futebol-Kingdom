# Vida fora de campo: guia

O que o craque faz quando não tem jogo: a cidade, a casa, o carro, o celular, a roupa, as pessoas e a história contada em cenas. Só existe na carreira de **jogador**. O tom, as pessoas e os capítulos estão em `docs/historia.md`; as paradas da carreira, em `docs/carreira.md`; os programas que se jogam (kart, baliza e altinha), em `docs/jogos.md`.

Três ideias seguram tudo:

1. **Folga é a moeda.** Cada semana dá de 1 a 4 folgas, e quase tudo que se faz na cidade gasta uma. Entrar em loja, casa e celular é de graça.
2. **Nada expira.** Quem chama espera. Quem não quer cidade nem cena segue de jogo em jogo e não perde a carreira por isso.
3. **O motor decide, a tela mostra.** Regra em `src/career/`, desenho em `src/ui/arte/`, tela em `src/ui/screens/carreira/vida/`.

## 1. Onde mora cada coisa

| Arquivo | O que tem |
|---|---|
| `src/career/vida.js` | as regras: folgas, lugares, compras, guarda-roupa, barbearia, celular, laços, contas |
| `src/career/cenas.js` | qual cena entra, o que a tela recebe e o que a resposta muda |
| `src/career/conta.js` | `lanca(c, rótulo, valor)`: todo dinheiro do personagem passa por aqui e deixa linha no extrato |
| `src/career/historia.js`, `fios.js` | as cenas, em dados: a linha principal (18) e as visitas (15) |
| `src/career/passeios.js` | os 11 lugares e o que se faz em cada um |
| `src/career/jogos.js` | os programas que se jogam: o que rende cada resultado (`docs/jogos.md`) |
| `src/career/recados.js`, `resenha.js` | mensagens que chegam; posts, comentários e o que os outros postam |
| `src/data/bens.js`, `roupas.js` | casas, carros, celulares e peças de roupa |
| `src/ui/arte/` | os desenhos: `cidade.js` (mapa), `lugares/` (fundos), `casas.js`, `carros.js`, `roupas.js`, `retratos.js`, `objetos.js` (vitrine e miniaturas) sobre `traco.js` |
| `src/ui/screens/carreira/vida/` | as telas (seção 7) |

O estado é `c.me.life`: folgas (`free`), casa (`home`, `homes`), carro (`car`, `cars: { id: cor }`), celular (`phone`, `phones`), carteira (`licence`), roupa (`wear: { parte: [id, cor] }`, `closet`), seguidores (`fol`), laços (`bonds`), história (`chapter`, `seen`, `story`, `thread`), recados (`msgs`), extrato (`bank`) e marcas dos jogos (`lap`, `laps`, `volta`, `placas`, `grade`, `alta`).

## 2. A semana

| Quando | O que acontece |
|---|---|
| Segunda (`openLife`) | folgas novas, um chamado da história e até dois recados |
| Parada `week` | o jogador gasta as folgas na aba Cidade |
| Treino (`restLife`) | folga que sobrou vira fôlego (+4) e moral |
| Depois do acontecimento, do jogo, da convocação ou do ano | a linha principal pode abrir uma cena, no máximo uma por semana; ela toma o lugar do acontecimento sorteado |
| Domingo (`closeLife`) | um quarto das contas do mês, laços esfriam 1,2% rumo ao normal, público cresce ou encolhe sozinho |

Folgas: 3 em semana sem tabela, 2 em semana de jogo, −1 com jogo no meio, +1 machucado, +1 com carro (bicicleta: semana sim, semana não). Nunca menos de 1. `cityView(c).why` traz a conta pronta para a tela.

## 3. Dinheiro e estilo

- **Casas** (`CASAS`): `familia` e `clube` não custam; `aluguel` só tem mês; `compra` tem preço e contas. Rendem fôlego (`rest`), calma (`calm`) e vagas. Casa própria vende por 85% do preço, e quem não pode com o aluguel volta para a pensão.
- **Carros** (`CARROS`): pedem carteira (18 anos e a prova prática em `autoescola`), menos a bicicleta, que não ocupa vaga. Dão folga, levam ao Bairro Novo sem cansar e vendem por 60%. Pintar custa 3% do preço.
- **Celulares** (`CELULARES`): o primeiro só tem mensagem, jornal e história; os outros abrem a Resenha e o banco, e `alcance` multiplica os seguidores de cada post.
- **Roupa** (`ROUPAS`): sete partes do corpo. Comprou a peça, tem todas as cores.
- **Estilo** é a soma de roupa, casa, carro e celular. Aumenta seguidores e cachê (`fee(c)`), e abre alguns programas.
- **Laços** vão de 0 a 100 e, a partir de 75 (`FORTE`), rendem uma vantagem: mãe acalma, Duda segura a torcida, Nonato ajuda no treino, Binho espalha os vídeos.

## 4. O que as condições enxergam: `x`

`quando(x)`, `trava(x)`, `se(x)`, `custo(x)` e `falas(x)` recebem `lifeContext(c)`:

`c`, `me`, `L` (= `c.me.life`), `p` (o personagem), `club`, `age`, `ovr`, `last` (o último jogo), `next`, `win` (janela), `casa`, `carro`, `cel`, `estilo`, `semanas` (desde a chegada), `mudou` (clube novo nesta semana), `bond('mae')`, `passo('raiz')`, `viu('taca')`, `desde('taca')` (semanas), `oficial` (o último jogo valia), `caiu` (rebaixado), `joia` (o Menino de Ouro), `quarto` (ele está na seleção), `perto` (quem ele mais procura), `garoto` (o mais novo do elenco), `finais` (os dois caminhos mais fortes).

## 5. Textos e efeitos

**Marcadores** (`voices(c)`, sorteados uma vez por cena): `{eu}` `{EU}` `{errado}` `{ERRADO}` (o nome que a rádio erra) `{cidade}` `{agent}` `{coach}` `{capitao}` `{idade}` `{mate}` `{press}` `{sponsor}` `{joia}` `{clubeJoia}` `{golsJoia}` `{golsEu}` `{lesao}` `{semanas}` `{mais}` `{perto}` `{colega}` `{garoto}` `{fol}` `{passeio}`; clube com artigo: `{t}` `{o t}` `{do t}` `{no t}`, e `{t:ganha|ganham}` para o verbo.

**`fx`**: as chaves dos acontecimentos (`trust morale fans energy squad cash wage attr persona hurt agent`), e as da vida:

| Chave | Efeito |
|---|---|
| `bond: { mae: 5 }` | laço com alguém |
| `fol: 3` | seguidores, na medida do clube, da nota, do celular e do estilo; negativo perde |
| `foco: 1` | pontos no foco do treino escolhido |
| `cache: 1` | paga uma campanha, pelo tamanho do público |
| `cura: 1` | semanas a menos de lesão |
| `viagem: 1` | vai ao Bairro Novo: passagem e cansaço, ou só cansaço para quem dirige |
| `licence: 1` | carteira de motorista |
| `casa: 'pensao'` | muda de casa |
| `ganha: ['roupa', 'chave']` | recebe uma coisa sem pagar |
| `flag: 'binhoClube'` | marca que outros textos leem em `x.me.flags` |

`sumFx(a, b)` junta efeitos; `hints(c, fx, v)` escreve as setinhas que a tela mostra antes da escolha.

## 6. Escrever uma cena

```js
{ id: 'rede', fio: 'raiz', passo: 1, lugar: 'bairro', espera: 4, chama: ['nonato', 'Aqui é o Nonato. A rede furou.'],   // visita (fios.js)
  // na linha principal (historia.js), no lugar disso: cap: 2, abre: true, em: 'semana' | 'jogo' | 'ano' | 'convoca' | 'rua' (na fase do bairro), quando: (x) => ...
  titulo: 'Rede furada', sub: 'Campinho do Bairro Novo', resumo: 'O que se perde ao pular, em uma ou duas frases.',
  falas: [
    { lugar: 'campinho', hora: 'tarde', gente: ['nonato', 'eu'], p: {} },     // enquadramento: até três pessoas
    ['nonato', 'A rede furou.'], ['duda', 'PEDE UM CARRO', 'no telefone'], [null, 'Narração.'],
    { pergunta: [{ t: 'Resposta', fx: {}, se: (x) => true, entao: [['eu', 'O que destrava.']] }, ...] },     // uma por cena, duas saídas ou mais
    ['nonato', 'O que vem depois, para todas as respostas.'] ] }
```

- Fala de até 120 caracteres; `hora`: `madrugada manha tarde noite`; `lugar`: um id de `src/ui/arte/lugares/`; `p` vai para o desenho (placa, número, nome).
- Sempre sobram **duas respostas que dá para dar**: se uma tem `se` ou custa dinheiro, escreva outra que caiba. `tools/carreira.html?so=vida` acusa quem esquece.
- `jogo: 'baliza'` na cena abre um programa jogável depois da resposta (o índice dela chega como `modo`).
- `gente` aceita `eu mae duda binho nonato marlene instrutor medica olheiro agente coach capitao joia colega garoto`. Quem tem ficha no mundo aparece com o rosto dele; quem saiu do mundo vira figurante com o mesmo nome.
- A cena fica igual toda vez que abre: os nomes sorteados moram na parada (`stop.v`).

**Pular.** Enter completa a fala e segue; Esc pula para a pergunta com o `resumo`; depois da resposta, encerra. A opção **Só o resumo** (`setOptions(c, { scenes: 'resumo' })`, na cena ou em Celular › História) já começa na pergunta, e "Ver a cena" mostra a inteira.

## 7. Funções e telas

Tudo sai de `src/career/index.js`.

| Função | Devolve |
|---|---|
| `lifeView(c)` | o resumo que as telas mostram o tempo todo: folgas, casa, carro, celular, estilo, seguidores, recados por ler, quem espera |
| `cityView(c)`, `placeView(c, id)` | o mapa (`lugares[].chama`: quem espera ali) e um lugar com `atos`, `chamados` e `portas` |
| `doAct(c, id, modo)`, `visit(c, cenaId)` | faz um programa (`{ ok, text, changes }`, `{ ok, scene: true }` ou `{ ok, jogo: true }`); vai até quem chamou |
| `shopView(c, kind, parte)`, `buy`, `use`, `sell`, `paintCost(id)` | lojas de `casa`, `carro`, `celular` e `roupa` |
| `closetView(c, prova)`, `wear(c, parte, id, cor)`, `outfit(c, prova)` | guarda-roupa; `prova: { parte, id, color }` experimenta sem comprar |
| `barberBill(c, { hair, beard })`, `barber(c, { hair, beard })` | `{ itens, total, why }`: só cobra o que mudou |
| `phoneView`, `chatView(c, quem)`, `markRead`, `reply(c, n, i)`, `bankView`, `feedView`, `post(c, id)`, `storyView` | os aplicativos do celular |
| `playScene(c, index)` | responde à parada `scene`: `{ ok, falas, changes, jogo }` |
| `playGame(c, placar)` | resolve a parada `jogo`: `{ ok, text, changes }`; sem `placar`, no sorteio |

Consultar não muda nada; as ações gravam em `c` na hora, como no resto da carreira.

| Tela | Arquivo | O que é |
|---|---|---|
| aba Cidade | `cidade.js` | o mapa e a folha do lugar em foco |
| `car-lugar` | `lugar.js` | dentro de um lugar: programas, chamados e portas |
| aba Celular | `celular.js` | o aparelho inteiro, com a cara do modelo que ele tem |
| `car-loja` | `loja.js` | casa, carro, celular e projetos: `{ kind, meus }` |
| `car-armario` | `armario.js` | loja de roupa e guarda-roupa, com provador: `{ loja, parte }` |
| `car-barbearia` | `barbearia.js` | corte, cor e barba no espelho |
| `car-cena` | `cena.js` | a cena: cartaz do capítulo, falas, pergunta e consequência |
| `car-programa` | `jogo.js` e `jogo-*.js` | um programa que se joga: cartaz, jogo, pausa e resultado |

`elenco.js` monta quem aparece (rosto, roupa e pose) e a foto de cada contato.

**Regras de imagem.** Nas cenas os bonecos ficam no meio (x de 450 a 1150 num quadro de 1600×900), a fala cobre de y 690 para baixo, e o céu do lugar é o degradê da tela (`temaDaHora`). Em 4:3 a folha da loja e a do mapa descem para o pé da tela.

## 8. Conferir

- `tools/carreira.html?teste&so=vida&n=4`: carreiras inteiras com escolhas malucas. Acusa texto quebrado, cena sem saída e lista cenas, recados e programas que nunca apareceram.
- `tools/carreira-telas.html?teste`, no console: `T.novo(7); T.vida(2)` vive semanas abrindo tudo e devolve, por tela, `[vezes, textos cortados, itens sem alcance]`; `T.cenas()` passa as 40 cenas com cada resposta, e `T.programas()`, o cartaz e o resultado de cada jogo. Rode em 1600×900 e em 1200×900.
- `tools/arte.html`: os desenhos, um a um.
- `index.html?teste`: as cenas e o provador com os bonecos. O que é de composição se julga na imagem.

## 9. Acrescentar

- **Programa**: uma linha em `ATOS` (`passeios.js`); para jogar, veja `docs/jogos.md`, seção 6. **Recado**: uma em `RECADOS`. **Post**: uma em `POSTS`.
- **Roupa**: uma linha em `ROUPAS`, se a forma (`tipo`) já existe. Forma nova pede o corpo (`src/render/anim/body/`) e o desenho (`arte/roupas.js`).
- **Carro, casa, celular**: a linha em `bens.js` e o desenho em `arte/carros.js` ou `arte/casas.js`, com o mesmo id.
- **Lugar**: a linha em `LUGARES`, o marco em `arte/cidade.js` (`PONTOS`) e o fundo em `arte/lugares/`.
- **Carreira salva**: mudou o formato de `me.life`? Um passo novo em `STEPS`, em `save.js`. O conteúdo novo não precisa.
