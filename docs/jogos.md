# Jogos da cidade: guia

Os programas da cidade que se jogam, dentro da carreira de jogador: **kart com o elenco**, **recorde da pista**, **prova da baliza** e **altinha na laje**. O resto da vida fora de campo está em [vida.md](vida.md).

Quatro ideias seguram tudo:

1. **Sempre dá para pular.** Todo cartaz tem um botão para resolver sem jogar, e a pausa tem "Desistir". Pular tem sorteio próprio, sem castigo, mas não bate marca.
2. **A conta não sabe de tela.** Física, regras e corrida são módulos puros, em passo fixo, e rodam sozinhos nas bancadas.
3. **Nada aparece do nada.** O kart, o carro e a bola andam por conta física do começo ao fim, e quem está em cena se move com o movimento da partida.
4. **É tudo daqui.** Pista, carro, laje e som são feitos por código. Nada imita jogo, marca ou lugar que existe.

## 1. Onde mora cada coisa

| Arquivo | O que tem |
|---|---|
| `src/career/jogos.js` | o que está em jogo: a parada `jogo`, o que a tela recebe, o que o desempenho rende e o sorteio de quem pula |
| `src/ui/screens/carreira/vida/jogo.js` | a tela, igual para todos: cartaz, jogo, pausa e resultado |
| `.../vida/jogo-kart.js`, `jogo-baliza.js`, `jogo-altinha.js` | a **ficha** de cada um: placar, comandos, textos e avisos |
| `src/ui/css/jogos.css` | cartaz e placar |
| `src/jogos/mundo.js` | a cena: céu, luz com sombra, reflexos, efeitos e qualidade (usa o renderizador da partida) |
| `src/jogos/monta.js`, `coisas.js`, `efeitos.js` | peças 3D por código, juntas por material; árvores, asfalto, capacete e cadeira; marca de pneu, fumaça e poeira |
| `src/jogos/boneco.js` | um boneco da partida fora dela: pose de menu parado, e o andar do jogo quando muda de lugar |
| `src/jogos/som.js` | base do som, no canal `fora` do jogo |
| `src/jogos/veiculo.js` | a física de quatro rodas, a mesma do kart e do carro da autoescola |
| `src/jogos/kart/` | `pista.js` (traçado e linha ideal), `corrida.js`, `piloto.js` (quem dirige os outros), `cenario.js`, `modelo.js`, `cena.js`, `som.js` |
| `src/jogos/baliza/` | `prova.js` (regras), `rua.js`, `carro.js`, `cena.js`, `som.js` |
| `src/jogos/altinha/` | `roda.js` (a conta), `laje.js`, `cena.js`, `som.js` |

## 2. O caminho

```
doAct (ou a resposta da cena, em `carteira`) → parada `jogo` → cartaz → jogo → resultado → playGame(c, placar) → próxima parada
```

- O 3D só é baixado e montado com o cartaz já na tela, aos poucos. Se falhar, sobra o botão de resolver sem jogar.
- `playGame(c, placar)` devolve `{ ok, text, changes }`, como os outros programas. Sem `placar`, sorteia.

| Jogo | `placar` | O que fica em `me.life` |
|---|---|---|
| `kart` | `{ pos, melhor, rival }` | `lap` (melhor volta), `laps`, `grade` (a volta do rival mais rápido) |
| `recorde` | `{ melhor, volta }` | `lap`, `placas` (0 a 3), `volta` (o rastro do fantasma); bater 38s90 marca `flags.recorde` |
| `baliza` | `{ ok, toques, manobras }` | carteira (`licence`); reprovado, `flags.aulas` abre "Refazer a prova" |
| `altinha` | `{ toques }` | `alta` (a maior sequência, escrita a giz na mureta) |

Tempos em centésimos de segundo. `{ desistiu: true }` vale em qualquer um: o cansaço fica, a parte boa não.

## 3. As regras e os números

**Kart.** Pista de 552 m, com 8 a 10 m de largura, três voltas, seis karts, largada em último. O pneu agarra até um ponto e depois escorrega; na zebra perde um pouco e na grama quase para. Os rivais usam a mesma física e os mesmos pedais, seguem a linha ideal, ultrapassam e erram. Quem ganha encontra a turma mais rápida na próxima vez (`grade`); quem fica para trás, mais calma. O elástico muda no máximo 5% do ritmo deles.

| Ritmo do piloto automático | 1,05 | 0,95 | 0,8 | 0,65 | 0,5 |
|---|---|---|---|---|---|
| Volta | 37s9 | 38s9 | 42s0 | 46s2 | 52s3 |

Placas do recorde: madeira 46s00, lata 43s50, ferro 41s20, e o "impossível", 38s90. Mexeu em `veiculo.js` ou em `pista.js`? Meça de novo em `tools/jogos.html` e atualize `VOLTAS`, em `piloto.js`.

**Baliza.** Vaga de 6,4 m para um carro de 3,72 m. Reprova com mais de 3 manobras, 2 toques em cone ou 2 minutos; são duas tentativas. As linhas no chão mostram por onde o carro vai passar, e o instrutor fala na hora de virar (com 0,35 s de folga para reagir).

**Altinha.** Três bolas; vale a maior sequência. Todo toque cai numa batida da música, e o anel fecha em volta da bola: dentro de 65 ms da hora certa o toque vale dois; de 180 ms antes a 130 ms depois ainda vale um. A janela fecha um pouco a cada nível. A roda conta os toques dos três.

| Nível | Abre em | Batidas/min | O que entra |
|---|---|---|---|
| 0 | 0 | 92 | pé e coxa |
| 1 | 10 | 98 | peito, dois toques seguidos |
| 2 | 24 | 106 | cabeça |
| 3 | 45 | 114 | três seguidos |
| 4 | 80 | 122 | toque no meio da batida |
| 5 | 130 | 130, e sobe até 160 | cinco seguidos |

Melhor sequência numa rodada, em 120 rodadas simuladas de cada tipo de jogador (mediana): quem nunca jogou, 17; iniciante, 39; comum, 85; bom, 167; especialista, 362; em televisão com atraso, 72.

## 4. A ficha e o mundo

A ficha é criada com `(run, s, flow)` e listada em `FICHAS`, em `jogo.js`; os campos estão no topo desse arquivo. O mundo que `cria()` devolve é a **vista** da tela, e segue esta interface:

```js
await J.prepara()            // monta aos poucos; false se não deu
J.fase                       // 'vitrine' (atrás do cartaz) → o jogo → 'fim'
J.comeca() · J.recomeca() · J.pausa(sim)
J.comando                    // o que a ficha escreve a cada quadro, a partir da entrada
J.avisos                     // o que aconteceu, para o placar (quem lê esvazia)
J.desloca                    // 0..1: quanto o papel cobre, para o assunto ir ao meio do que sobra
J.update(dt) · J.render() · J.dispose()
```

- **Comandos**: `inp.steer`, `gas`, `brake` e `lookBack` (`core/input.js`) para o que se dirige; A, B, X, Y e o analógico na altinha. Teclado e controle, sempre com o nome do botão certo na tela (`glyph`).
- **Boneco**: ids únicos na página: karts de 940 em diante, carro de 950, laje de 960.
- **Memória**: `dispose()` solta tudo. As malhas divididas têm a sua função (`soltaKarts`, `soltaCarros`).
- **Som**: cada um estende `SomJogo`. O da laje usa a percussão da trilha dos menus. Volume percebido entre −28 e −22 LUFS (a torcida da partida fica em −28).

## 5. Conferir

| Bancada | Para quê |
|---|---|
| `tools/jogos.html` | kart em conta: `J.volta({ ritmo })`, `J.corrida(seed)` |
| `tools/baliza.html` | baliza em conta: `B.uma()`, `B.varre()`, `B.obedece({ atraso, pe })` |
| `tools/altinha.html` | altinha em conta e em som: `A.turma(n)`, `A.fisica(s)`, `A.som(nivel, dur)`, `A.ritmo()` |
| `tools/jogo3d.html?peca=...` | as peças 3D sozinhas: `kart`, `carro`, `rua`, `laje`, `pista`, `corrida` |
| `tools/dirige.js` | dentro do jogo, no console: abre uma carreira, vai a um programa, anda quadro a quadro, joga sozinho, segura um controle de mentira e fotografa |
| `tools/ouve.js` | mede pico, volume e faixas de um som sem tocá-lo |
| `tools/carreira-telas.html?teste` | `T.programas()`: cartaz e resultado de cada um, sem 3D; acusa texto cortado e item sem alcance |
| `tools/carreira.html?teste&so=vida` | o motor: consequências, sorteios e carreira salva |

A aba escondida anda devagar: para julgar tempo e ritmo, avance com `D.anda(s)`, nunca com o relógio.

## 6. Acrescentar um jogo

1. **O que vale**: uma entrada em `JOGOS` (`career/jogos.js`), com `ver`, `placar` e `sorteia`. O sorteio nunca bate marca.
2. **De onde se chega**: `jogo: 'id'` num programa de `ATOS` (`passeios.js`) ou numa cena.
3. **A conta**: um módulo puro em `src/jogos/<id>/`, com uma bancada que joga sozinha.
4. **O mundo**: a cena com a interface da seção 4.
5. **A ficha**: `jogo-<id>.js`, listada em `FICHAS`.
6. **Carreira salva**: campo novo em `me.life` entra em `createLife` e num passo de `STEPS` (`save.js`).
