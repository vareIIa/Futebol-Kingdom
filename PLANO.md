# Plano de melhoria — do protótipo a um jogo polido de ponta a ponta

## Onde estamos

Jogo de futebol original em three.js, 11 contra 11, sem etapa de build.

- **Simulação** (`src/sim/`): 60 passos por segundo, independente do desenho. Condução por toques do pé, arrasto da bola nas viradas, três dribles, passe/lançamento/profundidade/chute com preparação, faltas, pênalti, impedimento, fôlego, goleiro com mergulho.
- **Desenho** (`src/render/`): bonecos articulados animados por código, com pernas levadas até a bola.
- **Entrada** (`src/core/input.js`): teclado e controles (Xbox, PlayStation, Switch, genéricos), dribles no analógico direito.
- **Ferramentas** (`tools/`): `filmstrip.html` desenha qualquer lance quadro a quadro; `validate.html` roda partidas inteiras e acusa saltos da bola, excesso de gols, passe impreciso e perda de bola.

Números de referência na última validação (12 partidas de IA contra IA): 3,75 gols por partida, 92% dos passes recebidos pelo alvo, nenhum salto de bola acima de 0,36 m, nenhuma perda de bola por movimento próprio.

## O teto do que temos

A meta de "nível AAA" tem duas partes muito diferentes:

1. **Resposta, regras, IA, câmera, som, apresentação.** Isso é código, e dá para chegar longe.
2. **Aparência dos jogadores e do movimento.** Jogos AAA usam modelos 3D esculpidos e milhares de animações capturadas de jogadores reais. Animação por código, como a nossa, chega a "limpo e legível", não a "parece gente". Para passar disso é preciso decidir sobre arte (ver "Decisão que depende de você").

O plano abaixo leva a parte 1 até o fim e a parte 2 até o teto da animação por código.

## Frente A — Animação dos jogadores

Dono: `src/render/actors.js` e `tools/filmstrip.html`. Toda mudança é conferida em tira de quadros, de lado e de frente.

| # | Problema hoje | O que fazer |
|---|---|---|
| A1 | Andar, trotar e correr são o mesmo ciclo com amplitudes diferentes | Três marchas com forma própria: caminhada (calcanhar primeiro, sem fase aérea, braços soltos), trote, pique (joelho alto, tronco projetado, braços a 90°) e transição suave entre elas |
| A2 | Parar e arrancar não têm gesto | Freada (corpo para trás, passos curtos) e arrancada (corpo baixo, passos curtos e rápidos) |
| A3 | Sem a bola, o jogador sempre corre de frente | Passo lateral e corrida de costas quando o corpo olha para a bola e ele se move em outra direção (marcação, recomposição, goleiro) |
| A4 | Parado, todos ficam iguais e rígidos | Variações de espera: peso numa perna, mãos na cintura, ajuste de posição, olhar seguindo a bola; defasadas entre jogadores |
| A5 | Dribles funcionam, mas o tronco e os braços ainda são tímidos | Revisar corte, pedalada e giro pose a pose; acrescentar gingado de ombros na condução e o "freio" antes do corte |
| A6 | Passe, lançamento e chute têm gesto, mas só um por tipo | Variação por situação: passe de primeira, passe de lado com o corpo aberto, chute de primeira, chute colocado (força baixa) e de peito de pé (força alta), com o corpo terminando o movimento |
| A7 | Bote e carrinho são poses fixas | Entrada, contato e saída de cada um; levantar do carrinho; tropeço de quem leva o desarme |
| A8 | Goleiro: mergulho bom, o resto pobre | Posição de expectativa com passinhos laterais, defesa em pé (bola no corpo), mergulho baixo e alto diferentes, levantar, reposição com a mão e com o pé |
| A9 | Não há reação ao gol | Comemoração de quem marcou e dos companheiros próximos; cabeça baixa de quem sofreu |
| A10 | Bola dominada no ar não tem gesto | Domínio de peito e de coxa quando a bola chega alta |

## Frente B — Apresentação: som, câmera, estádio, telas

Dono: `src/render/stage.js`, `src/main.js`, `src/ui/hud.js`, `index.html`, e arquivos novos em `src/audio/` e `src/ui/`.

| # | Problema hoje | O que fazer |
|---|---|---|
| B1 | O jogo é mudo | Som sintetizado (sem arquivos): chute e passe com força proporcional, toque de condução, quique, trave, rede, apito, torcida de fundo que cresce no ataque e explode no gol |
| B2 | Câmera fixa de transmissão | Aproximação suave em chutes e dribles perto do gol, antecipação na direção do ataque, leve tremor no chute forte e na trave |
| B3 | O gol passa em branco | Repetição do gol em câmera lenta de outro ângulo, e placar animado |
| B4 | A rede é uma caixa parada | Rede que cede e balança quando a bola entra |
| B5 | Estádio vazio | Arquibancadas simples com torcida (instanciada), placas e iluminação melhor; gramado com desgaste e brilho leve |
| B6 | Não há telas | Tela inicial, pausa, intervalo e fim de jogo com estatísticas (posse, finalizações, passes certos) |
| B7 | Difícil saber quem recebe o passe e para onde vai o chute | Indicador discreto no companheiro alvo, seta de direção do jogador controlado, e nome/número acima dele |
| B8 | Sombras e pós-processamento básicos | Sombra de contato da bola, luz de fim de tarde, e ajuste de cor para tirar o aspecto de brinquedo |

## Frente C — Jogabilidade e IA

Dono: `src/sim/` e `src/config.js`. Toda mudança passa por `tools/validate.html`.

| # | Problema hoje | O que fazer |
|---|---|---|
| C1 | Bola alta só é disputada no chão | Cabeceio e voleio: disputa aérea, cabeçada para o gol e para afastar |
| C2 | Companheiros só seguram a formação | Movimentação de ataque: desmarque em profundidade, aproximação para tabela, ponta abrindo; pedir passe |
| C3 | Defesa da IA só tem um jogador pressionando | Marcação individual do homem mais perigoso, cobertura do segundo homem, linha de impedimento que sobe junta |
| C4 | A IA com a bola decide pouco | Tabela, inversão de jogo, cruzamento da linha de fundo, chute de fora quando há espaço; níveis de dificuldade |
| C5 | Bola parada é só reposição | Escanteio cruzado na área, falta com barreira e chute direto, pênalti com escolha de canto, lateral com as mãos |
| C6 | Não há intervalo nem troca de lado | Dois tempos, troca de campo, acréscimos curtos |
| C7 | Faltas sem consequência | Vantagem, cartão amarelo e vermelho |
| C8 | Todos os jogadores são iguais | Atributos por jogador (velocidade, passe, finalização, drible, fôlego) que mudam os números da simulação |
| C9 | O primeiro toque é sempre perfeito | Domínio que depende da força da bola e do atributo: bola forte demais espirra um pouco |
| C10 | Troca de jogador é só manual | Troca automática opcional para o defensor mais bem colocado quando o time perde a bola |

## Prioridade acrescentada — Finalização

O chute é o momento crucial do jogo, então passou à frente do resto nas três frentes.

| Tipo | Comando | O que faz |
|---|---|---|
| Normal | Chute | Como hoje: força pela carga |
| Colocado | RB + chute (teclado: O + K) | Menos força, bem mais preciso, com curva para o canto |
| Cavadinha | LB + chute (teclado: P + K) | Arco alto por cima do goleiro; boa quando ele está adiantado, ruim com ele na linha |

- **Força do chute (frente C):** a barra enche em cerca de 0,4 s em vez de 0,75 s, e o chute médio bem colocado passa a ser uma boa finalização; a força máxima paga em precisão. Medido na validação por faixa de força, distância e mira.
- **Primeiro toque direcionado (frente C, item C11):** dominar a bola já levando para o lado apertado no direcional, em vez de parar e depois virar.
- **Simulação (frente C):** os três tipos, reação do goleiro à cavadinha, uso pela IA, e medida na validação da taxa de gol de cada um (nenhum pode ser o melhor em toda situação).
- **Animação (frente A):** gesto próprio para cada tipo, com preparação, contato e continuação; quadril, tronco, ombros e cabeça fora de sincronia; curva de aceleração da perna; variação com força, ângulo e velocidade.
- **Entrada e legenda (frente B):** LB e RB como modificadores. RB deixa de fazer drible sozinho (os dribles ficam no analógico direito e na tecla U), para não sair uma pedalada antes do chute colocado.

## Fase 2 — arquitetura para subir o nível

A fase 1 (frentes A, B e C acima) entregou as mecânicas de base. A fase 2 reorganiza o código, que cresceu rápido, e aprofunda quatro áreas. As mecânicas são as do gênero, implementadas do zero; times, nomes e visual continuam próprios.

### Refatoração (antes das novidades, sem mudar comportamento)

| Hoje | Passa a ser |
|---|---|
| `src/sim/match.js` (1.566 linhas) | `match.js` (estado, passo, fases) + `carry.js` (condução) + `kicks.js` (passe e chute) + `defense.js` (bote, cercar, troca) + `aerial.js` + `restarts.js` (bola parada, regras) |
| `src/render/actors.js` (1.089 linhas) | fachada `actors.js` + `src/render/anim/`: `rig.js` (esqueleto, uniforme, pés), `locomotion.js`, `layers.js` (mistura e inércia), `gestures/` (chute, drible, defesa, goleiro, comemoração) |
| `src/render/stage.js` (651 linhas) | fachada `stage.js` + `src/render/env/`: gramado, estádio, torcida, redes, luz, pós-processamento |

Prova de que nada mudou: a mesma semente dá o mesmo placar e os mesmos eventos antes e depois (simulação), e as mesmas tiras de quadros (animação).

### Frente A2 — Animação em camadas

1. **Locomoção** (já existe): pés plantados, três marchas.
2. **Gestos descritos por dados:** cada gesto é uma linha do tempo em segundos em relação ao contato, com atraso próprio por parte do corpo. Dois ou três variantes por gesto, escolhidos pela situação (força, ângulo, pé, velocidade).
3. **Pés e mãos na bola** (já existe).
4. **Inércia (peso):** tronco, braços e cabeça presos por molas ao movimento do quadril, reagindo à aceleração, à freada e às curvas. É o que dá a sensação de gravidade e tira a rigidez.
5. **Estilo por jogador:** passada, postura e braços variam com uma semente por jogador.

Gestos a fazer ou polir: dribles (corte, pedalada, giro, finta de corpo), cercar, bote em duas formas, disputa de ombro, proteção de bola, voleio, cabeceio, goleiro recuando, pedir a bola, espera com variações, levantar do chão.

### Frente B2 — Iluminação e imagem

- **Horários:** dia, entardecer e noite com refletores, escolhidos no menu.
- **Sombras nítidas:** a sombra acompanha a área em jogo em vez de cobrir o campo todo.
- **Pós-processamento:** brilho dos refletores, correção de cor, suavização de serrilhado, com três níveis de qualidade e queda automática se o computador não aguentar.
- **Materiais:** luz de contorno nos jogadores para destacá-los do gramado, gramado com brilho direcional, céu, cantos do estádio fechados.

### Frente C2 — Defesa e regras

- **Cercar (LT sem a bola):** corpo de frente para o adversário, passos laterais rápidos, ajuda a manter a distância certa e a fechar o caminho do gol; corta linha de passe com mais alcance.
- **Bote por tempo, não por sorte:** como a bola só anda quando o pé encosta, o bote ganha se chegar nela enquanto está longe do pé do adversário. Cercando, a janela é maior.
- **Disputa de ombro** correndo lado a lado, **proteção de bola** (LT com a bola e marcador perto), **pressão do companheiro** (RB sem a bola).
- **Faltas com vantagem e cartões**, **dois tempos com troca de lado**, **atributos por time**, **níveis de dificuldade**, bola parada básica.
- Investigar por que um time finaliza mais que o outro.

### Frente D — Menu e configuração da partida

Início → menu principal (partida rápida; espaço para modos futuros) → escolha dos dois times e do lado → opções (duração, dificuldade, horário, qualidade) → partida → pausa → resultado (revanche, trocar times, menu). Tudo navegável por teclado e controle. Oito times inventados, com uniforme, formação e notas.

### Contratos entre as frentes

| Contrato | Quem cria | Quem usa |
|---|---|---|
| `src/data/teams.js`: `TEAM_DB` com `{ id, name, short, kit: { shirt, shorts, socks, gk }, formation, ratings: { attack, midfield, defense, pace } }` | D | C, A, B |
| `new Match({ seed, demo, teams: [casa, fora], difficulty, duration })` e `match.teams` | C | D |
| `PlayerView.setKit(kit, goleiro)` | A | D |
| `createStage()` devolve também `render()`, `setTimeOfDay('day'\|'dusk'\|'night')`, `setQuality('low'\|'medium'\|'high')`, `crowd.setTeams(kitA, kitB)` | B | D |
| Estado do jogador: `jockey`, `shield`, `tackleKind` (`'poke'`\|`'block'`), `tackleWon`, `duel`, `duelSide`, `backpedal`, `actionDur`, `kickPower`; `match.charge` | C | A |
| Entrada sem campos novos: `closeHeld` é cercar ou proteger; `finesseHeld` sem a bola é pressão do companheiro | — | C, D (legenda) |

Quem usa um contrato trata a ausência dele (o outro agente pode não ter entregue ainda), e ninguém deixa o jogo sem abrir entre uma edição e outra.

## Fase 3 — o imprevisto do futebol

Sete pontos, na ordem em que entram. Captura de movimento está fora do plano.

| # | Ponto | Situação |
|---|---|---|
| 1 | Bola que bate nas coisas (corpo, trave, quique com efeito, dividida) | No jogo (`src/sim/collide.js`). A dividida quase nunca acontece: as condições estão apertadas demais |
| 2 | Erro e pressão (passe, chute e domínio pioram apertado, torto, com pé ruim, cansado) | No jogo (`src/sim/execution.js`). No chute entra com peso reduzido, para não derrubar os gols |
| 3 | Jogadores diferentes (atributos, altura, força, pé bom e ruim) | No jogo (`src/sim/attributes.js`). O elenco de cada time é sempre o mesmo |
| 4 | Controle fino (força do passe pela duração do botão, passe forte rasteiro, tipos de cruzamento, mira livre) | Parte feita: passe mais firme, curva em lançamento, cruzamento e chute, cavadinha com efeito para trás. Falta: força pela duração do botão, mira livre, passe forte rasteiro |
| 5 | Goleiro com leitura (um contra um, soco, fechar ângulo, reposição rápida) | No jogo (`src/sim/keeper.js`). Falta: socar em cruzamento disputado e abafar limpo no um contra um |
| 6 | Time que pensa junto (compactar, subir a linha, gatilhos de pressão, postura pelo placar) | No jogo (`src/sim/tactics.js`) |
| 7 | Regras de ponta a ponta (bola parada completa, lateral com a mão, substituições, acréscimos) | Parte na fase 2; o resto a fazer |

Os três primeiros estão ligados ao jogo. `tools/fase3.html` testa os três módulos sem a partida, e `tools/validate.html` roda partidas inteiras.

### Ajustes pedidos depois de testar

- **Bola no pé**: na condução a bola fica de 0,26 a 0,49 m do corpo (antes, de 0,46 a 0,75 m).
- **Receber o passe**: quem recebe corre sozinho até a bola; o direcional desloca um pouco o ponto e só cancela se for para o lado oposto.
- **Passe**: sai mais forte e a bola perde menos velocidade na grama.
- **Curva**: lançamento, cruzamento e chute saem com efeito para o lado do pé; a mira já compensa a curva.
- **Bote**: deixou de ser tudo ou nada; a chance cresce com a distância da bola ao dono, e o jogador humano tem um bônus.

Com esses ajustes e a IA anterior (cópia em `estavel/`): 3,2 gols por partida em 24 partidas, sem erro no console.

### Em andamento por agentes

| Trabalho | Entrega |
|---|---|
| Chute e passe com mecânica de corpo inteiro, bola girando | Entregue e na cópia estável (`src/render/anim/gestures/kick.js`, `ball.js`). Pendências: passe no pique e voleio ainda atravessam a bola (12 cm); o balanço é 3 a 5 vezes mais rápido que o real porque a armação na simulação é curta |
| Dribles novos: simulação e comandos | Entregue: 25 dribles por estrelas ligados (`src/sim/carry.js`, `match.js`, `src/core/input.js`). Falta a IA escolher os dribles novos (hoje só usa corte e pedalada) |
| Dribles novos: animação de corpo inteiro | Entregue (`src/render/anim/gestures/skill.js`, `skillplans.js`). Pendências: pedalada e elástico se leem pouco, rolinho com o pé a 8 cm da bola, apoio patina 4 a 7 cm na saída de quatro dribles, defensor enganado sem gesto de desequilíbrio |
| Goleiro com leitura e tática de time | `src/sim/keeper.js`, `src/sim/tactics.js` |
| Rede do gol que se deforma | Entregue e na cópia estável (`src/render/env/cloth.js`, `nets.js`). Pendências: a rede não faz sombra na grama e, no pico de um chute forte, a bola aparece até 70 cm à frente do bojo |
| Plano do sistema de dribles de 1 a 5 estrelas | Entregue: `docs/dribles.md` (25 dribles em 5 níveis e 7 movimentos de base), catálogo em `src/sim/skills.js`, teste em `tools/dribles.html`. Falta ligar ao jogo e animar |
| Auditoria com capturas e fila de trabalho | Entregue: `docs/auditoria.md` (16 tarefas com critério de pronto), 30 tiras em `docs/capturas/`, medidas refazíveis com `docs/bateria.js` |

### Corrigido a partir da auditoria

- **Receptor fugia da bola** com o direcional do passe ainda apertado: agora esse direcional é ignorado até ser solto ou mudar. Passe de 14 m recebido em 0,78 s com o direcional segurado.
- **Bote do jogador**: mira à frente, acompanha a bola e tem chance maior. Em 135 minutos de jogo com um jogador automático: 94% dos botes encostam e 40% dos que encostam roubam.
- **Troca no LB**: a classificação é refeita a cada aperto, sem ficar presa em dois jogadores.
- **Chute normal**: mais rápido e sem balão (subida limitada). Cópia estável: 2,9 gols por partida em 33 partidas.

Próximo da fila da auditoria: bola parada sai da marca antes da cobrança, passe com força quase fixa, lateral com o pé, ligar os dribles novos.

### Estado em 6 de dezembro

Tudo acima está no jogo e na cópia `estavel/`. Validação com tudo junto (12 partidas de IA contra IA): 2,3 gols por partida, 12 finalizações, 88% dos passes recebidos pelo alvo, nenhuma perda de bola sozinho, sem erro numérico. Indo de frente para um marcador, o jogador passa em 27% das vezes sem drible, 65% com pedalada e 72% com corte. A diferença entre níveis é grande: um jogador automático que pressiona sem parar fez 9 a 0 em 11 minutos no fácil e 1 a 2 no difícil.

## Decisão que depende de você

Para os jogadores deixarem de ser bonecos é preciso trocar a arte: modelos 3D com esqueleto e animações capturadas. Há três caminhos, todos fora do que os agentes fazem sozinhos porque envolvem baixar ou comprar arquivos:

- **Pacotes gratuitos de uso livre** (personagem e animações genéricas de corrida): rápido, mas sem animações de futebol.
- **Pacote pago de animações de futebol capturadas**: o melhor resultado por custo.
- **Animador ou estúdio**: o único caminho para um visual próprio.

A simulação já está separada do desenho para essa troca: só `src/render/actors.js` muda.

## Ordem

As três frentes não mexem nos mesmos arquivos e rodam em paralelo. Dentro de cada uma, os itens estão em ordem de impacto: os primeiros de cada tabela mudam mais a sensação do jogo.
