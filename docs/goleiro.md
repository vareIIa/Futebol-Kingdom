# Goleiro

A simulação decide (`src/sim/keeper.js`, `src/sim/goleiro-controle.js`), o desenho mostra (`src/render/anim/gestures/keeper.js`). Para ver um lance em tiras e medir: `tools/goleiro.html`.

## Na mão do jogador

Quando o goleiro agarra a bola, ou vai bater o tiro de meta, o controle passa a ele (`humanos.js`, `takeControl`) e a bola só sai quando o jogador quer.

| Botão (Xbox) | O que faz |
|---|---|
| direcional | anda com ela na mão, sem sair da área; `RT` corre |
| A | sai com a mão: rola curto ou lança; segurando, mais longe |
| X | solta e chuta mirando um companheiro; segurando, mais longe |
| B | chutão: mais longe (`gkChutao`), com o rumo sorteado, para quem chegar primeiro |
| Y | põe a bola no chão e joga com os pés |

- **Quem é goleiro com a mão**: pergunte `naMao(p)` (`util.js`), não `p.role === 'GK'`. Com a bola no chão (`p.gkPes`) ele é um jogador de linha: conduz, passa, chuta e pode ser desarmado. As mãos voltam quando outro jogador toca nela ou o jogo para.
- **Parado com ela 8 s** (`gkSegura`), ele a põe no chão. No tiro de meta com um jogador só, espera o tempo que for. Na quadra vale a regra dela (`RUA.espera`).
- Botão apertado com ele ainda caído fica guardado (`gkGuarda`). Nos primeiros 0,2 s (`gkSurdo`) nada vale: era o bote do zagueiro.
- Time sem humano no comando repõe sozinho (`distribute`), como antes.

## A defesa

- **Pegar ou não é conta feita ao sair do chão** (`voa`, `caiAoLado`): até onde ele chega de lado no tempo que tem, mais o braço, que encolhe com a força da bola. É a dificuldade do jogo. O corpo sai dessa conta (`startDive`, `defense.js`): ele se atira de modo que **a mão** esteja na bola quando ela passa. Fora do alcance, a mão fica um palmo antes.
- **`voa`** é o mergulho; **`caiAoLado`**, a queda curta: a bola passa perto e não dá tempo de andar (`gkCurtaT`, `gkCurta`).
- `diveBody` é a conta única do corpo no ar e no chão, para a simulação e para o desenho. `bolaNasMaos` e `recolhe` dizem onde a bola fica nas mãos e em quanto tempo ele a traz de onde a pegou.
- Mudou o alcance, a reação ou o mergulho? Compare o gol por canto e o gol por partida antes e depois. Referência de hoje: 19,6% de gol em 1.120 chutes contra o goleiro sozinho; perto de 2,5 gols por partida de IA contra IA.

## O corpo

- **As mãos vão aonde a bola vai passar**, não atrás dela (`passaEm`). O ponto, no mundo, vai em `v.hl`, e `gripBall` o aplica na pose final. `l` e `r` dizem quanto de cada mão vai: no limite do braço ele busca com uma só.
- **Mergulho**: cede na perna de perto, empurra até ela esticar, sobe o joelho de longe, estica o corpo do quadril até a bola, cai de lado e desliza. Parte sempre da pose em que o corpo estava (`G.c0`): já abaixado, não se ergue antes de cair.
- **Saída com a mão** (`passosDaMao`): o pé de trás recua e pisa, o da frente avança só quando a bola vai sair. Com o botão seguro ele espera com os dois pés no chão.
- **Bola baixa nas mãos** (rasteira colhida, ou indo para o chão com Y): o corpo desce com a altura dela (`G.ag`).
- **Espera**: base aberta, joelhos dobrados e mãos à frente conforme o perigo (`G.al`). A base larga e o quadril baixo no passo lateral estão em `locomotion.js` (`gkA`, `gkL`).
