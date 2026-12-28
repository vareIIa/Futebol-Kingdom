# Plano de melhoria — do protótipo a um jogo polido de ponta a ponta

## Onde estamos

Jogo de futebol original em three.js, 11 contra 11, sem etapa de build: menus próprios, criação de personagem, carreira de jogador (com vida fora de campo e história) e de técnico, partida rápida.

- **Simulação** (`src/sim/`): 60 passos por segundo, independente do desenho. Condução por toques do pé, 25 dribles por estrelas, passe, lançamento, profundidade e chute com preparação, faltas, cartões, pênalti, impedimento, fôlego, lesão, banco e trocas, goleiro com mergulho, soco e abafa, IA por função.
- **Desenho** (`src/render/`): corpo em malha contínua animado por código, com pés e mãos levados até a bola; rosto, cabelo e uniforme por jogador; vitrine 3D para os menus.
- **Carreira** (`src/career/`, guias em `docs/carreira.md`, `docs/vida.md` e `docs/historia.md`): motor puro, sem tela, que anda de parada em parada e se salva sozinho.
- **Multiplayer** (guia em `docs/multiplayer.md`): futebol de rua em cinco lugares (futsal, gaiola 4x4, golzinho 3x3, 2x2 e mano a mano), contra a máquina ou online, como adversários ou no mesmo time; sala com código, senha ou aberta na lista; carreira inteira em dupla. As duas máquinas fazem a mesma conta, e só os comandos viajam. Falta publicar: depende da conta no Netlify ou na Vercel (seção 9 do guia).
- **Telas** (`src/ui/`, formatos em `docs/contrato.md`): tudo com teclado, controle e mouse.
- **Entrada e som** (`src/core/input.js`, `src/audio/`): teclado e controles (Xbox, PlayStation, Switch, genéricos); som e trilha sintetizados, sem arquivos.
- **Ferramentas** (`tools/`): `filmstrip.html` e `conducao.html` desenham e medem lances quadro a quadro; `validate.html` roda partidas inteiras; `carreira.html` confere o motor da carreira; `carreira-telas.html` percorre as telas dela.

Os números das últimas conferências estão nos resultados das Fases 6 e 7.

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

## Fase 4 — corpo, uniforme e jogo completo

### Entregue em 9 de dezembro

- **Corpo e uniforme** (`src/render/anim/body/`): cada jogador é uma malha contínua presa ao esqueleto que já existia, com rosto, cabelo e tons de pele variados e tipo físico pela altura e força. Camisa com mangas, gola, número, escudo inventado e padrão por time (`pattern`, `p2`, `trim`, `num`, `crest` em `src/data/teams.js`), calção, meião, chuteira com travas, luvas no goleiro, tecido com balanço. Mais leve que antes: 358 para 72 chamadas de desenho.
- **Passe e mira** (`kicks.js`, `match.js`, `input.js`): força pela duração do botão, mira livre (LT ou sem ninguém na direção), passe forte rasteiro (RB), cruzamento alto, rasteiro e no primeiro pau, cruzamento caindo a 0,3–0,4 m do alvo.
- **Bola parada** (`restarts.js`): a bola não sai da marca, cobrador especialista, falta, pênalti e escanteio com mira e força, lateral com as mãos (tipo `throw`), acréscimos no relógio.
- **IA** (`ai.js`): escolhe entre os 25 dribles pelas estrelas, situação e nível; defensor que lê bem espera a finta; companheiros do jogador dão bote na hora boa; não ataca mais goleiro com a bola na mão.
- **Goleiro** (`keeper.js`): soca cruzamento disputado, abafa no um contra um, defende com o corpo (nos cenários de teste; em partida ainda são raros).
- **Níveis** (`DIFFICULTY` em `config.js`, chaves `hu*`): a ajuda no bote do jogador cai com o nível, errar o bote custa mais e o goleiro adversário reage melhor. Jogador automático que pressiona sem parar, 16 partidas por nível: fácil 6,2 a 0,1; normal 2,3 a 0,6; difícil 1,8 a 0,9 (8 vitórias, 7 empates, 1 derrota).

### Passada de animação sobre o corpo novo (9 de dezembro)

- **Chute, passe, voleio, lateral** (`gestures/kick.js`, `volley.js`, `throwin.js`): contato pé–bola entre −0,2 e 0,9 cm, pé de apoio patinando 1 a 3 cm (era até 21), variantes de passe e cruzamento, perna armando com o botão segurado, gesto do arremesso lateral, espera das bolas paradas. Corrigido o erro numérico do chute que virava voleio.
- **Dribles e defesa** (`gestures/skill.js`, `skillplans.js`, `defense.js`): entrada sem tranco, tronco e braços suaves, pedalada legível de frente, sola no rolinho, saída do cruyff e do drible da vaca sem salto grande, carrinho sem pernas cruzadas, gestos novos de defensor enganado e de queda com levantada.
- **Goleiro, aéreo, corrida, comemoração** (`gestures/keeper.js`, `aerial.js`, `celebrate.js`, `offball.js`, `locomotion.js`, `reach.js`): espera viva, mãos indo à bola, soco, abafa, tiro de meta com a bola no chão; pé travado no apoio (deslize mediano 17 → 2 cm); cinco comemorações; jogador sem a bola pedindo, apontando e reagindo.
- **Malha, tecido, rosto** (`body/`): colisão da camisa e do calção com a coxa, ombro em degraus, mãos com dedos, luvas cheias, rosto com olhos que seguem a bola, expressões, 13 penteados, barba, braçadeira, nome nas costas, sujeira de grama.
- Partida inteira desenhada quadro a quadro (24 mil passos): sem erro e sem erro numérico, 1,1 ms por quadro.

### Tempos da simulação, dribles e corrida (9 de dezembro, segunda rodada)

- **Simulação** (`src/sim/celebration.js` novo, `kicks.js`, `keeper.js`, `skills.js`, `config.js`): lateral com preparo de 0,45 s; corrida de comemoração (quem marca corre para a lateral, companheiros vão até ele, quem sofreu anda cabisbaixo; fase do gol de 3,6 s); bola voando até as mãos do goleiro, levantada de 0,85 s, salto na bola alta; passe e chute com botão segurado com o pé a 0–2 cm da bola; voleio de lado; toques de base que caíam no instante 0 atrasados; bote em goleiro com a bola impossível. Validação: 3,25 e 2,58 gols por partida, 89–91% dos passes, determinismo igual à referência nova. Níveis (16 partidas): fácil 6,1 a 0; normal 1,8 a 0,7; difícil 1,6 a 0,7.
- **Dribles** (`skill.js`, `skillplans.js`): 17 dos 25 leem bem por imagem; chuteira fora da bola e pernas sem cruzar em roleta, meia-volta, tesoura, corte para trás, cruyff, garrincha e rolinho com pedalada.
- **Corrida** (`locomotion.js`): passada de costas própria, pé pivotando no giro, passo de reposicionamento; deslize por apoio de 6–20 cm para 1–2 cm em costas, giro, cerco e finta; salto do pé depois do corte corrigido.
- **Rosto e cabelo** (`body/`): olho sem faixa branca, linha do cabelo irregular, polegar na malha leve, sombra de contato por pé.
- Duas partidas inteiras com a animação atualizada a cada dois passos: sem erro e sem erro numérico.

### Dribles que sobraram e pernas na corrida com a bola (9 de dezembro, terceira rodada)

- **Corrida com a bola** (`contact.js` com `ballGuard` e `legsApart`, `locomotion.js`, `view.js`): nos sete movimentos de base a chuteira não entra mais na bola (de −9 a −13 cm para +0,3 a +0,8), toque a menos de 1 cm, pé deslizando no máximo 2 cm, pernas sem se encostar, joelho sem salto. A bola não é mexida.
- **Dribles** (`skill.js`, `skillplans.js`): lambreta (pé escorregando 21,6 → 1,2 cm; calcanhar 4,8 → 0,4), chapéu de costas (7,7 → 0,9), chapéu (3 → 1), elástico invertido (6,3 → 0,7), rolinho com pedalada (2,9 → 0,8); elástico e cruyff com gesto maior.
- Conferido: lote dos 32 movimentos sem erro numérico, partida de 42 mil passos sem erro, determinismo igual à referência, atualização dos 22 jogadores em 0,6 ms.

### Saída dos dribles e toques (9 de dezembro, quarta rodada)

- **Proteção da bola na saída e recepção dos 25 dribles** (`contact.js`, `ballGuard` com peso por perna): chuteira fora da bola em todos (o pior era drible da vaca −10,9; agora o pior é roleta e troca de pé −0,8).
- **Toques** (`skill.js` `solveFace`, `skillplans.js`): todos a menos de 1 cm (letra −2,9 → 0,1; pedalada dupla −1,9 → 0,2; sola do chapéu 1,7 → 0; caneta −1,2 → 0).
- **Corpo**: chapéu, chapéu de costas, drible da vaca e elástico invertido com tronco acompanhando o gesto.
- Conferido: lote dos 32 movimentos (pé desliza no máximo 2 cm, exceto troca de pé 2,9), partida de 37 mil passos sem erro, determinismo igual à referência, 0,63 ms para os 22 jogadores.

### Bola sem teletransporte, IA por função e condução (10 de dezembro)

Pedido do usuário: condução dura, bola teletransportando em passes e interceptações, IA sem bola fraca, comandos LB (corrida) e RB (vem buscar).

- **Bola** (`carry.js`, `kicks.js`, `defense.js`, `keeper.js`, `anim/ball.js`, `main.js`): posse, domínio, toque e bote só com a bola a até 0,7 m (`PLAYER.footReach`); fora disso a bola segue pela física, o bote vira desvio e a posse cai se o dono fica a mais de 2 m. A bola desenhada fica a no máximo 2 cm da simulada (antes era puxada até 2,4 m). Goleiro: bola na altura real das mãos no mergulho; chutão com a bola caindo. Contador `posse.donoLonge` no validate.
- **Pé e mãos vão à bola** (`kick.js`, `contact.js`, `keeper.js`, `throwin.js`, `reach.js`): contato do chute no instante da simulação (o pé chutava o ar 45–100 cm atrás; agora ~1 cm); mãos do goleiro e do lateral travadas na bola.
- **IA por função** (`squad.js` `functionsOf`, `tactics.js` reescrito, `ai.js`): GK, CB, FB, WB, DM, CM, AM, WM, W, ST com papel próprio com e sem a posse; busca de espaço livre; largura do ataque 40 → 49 m; viradas em conjunto 7 → 4 por minuto; a IA gira para o gol antes de chutar (chutava de costas).
- **Comandos** (`input.js`, `ai.js`, `indicators.js`, `hud.js`): toque em LB/P = companheiro dispara em profundidade (seta laranja); toque em RB/O = companheiro vem buscar (anel verde). Segurados com o chute continuam cavadinha e colocado. Ferramenta `tools/posicao.html`.
- **Condução e sem bola** (`locomotion.js`, `contact.js`, `view.js`, `dribble.js`, `offball.js`, `rig.js`): picos de um quadro em joelho, ombro e quadril pela metade; toque novo sem estalo; cabeça olha a bola no toque e levanta entre toques; sem bola: ombros virados para a bola, esperas novas, braço pedindo/apontando com `callShort`/`runCue`.
- **Números**: IA×IA 2,58 e 3,50 gols por partida, passes 91%; níveis (12 partidas): fácil 5,25–0,33, normal 2,42–0,83, difícil 1,75–1,17; determinismo igual à referência nova; 75 mil passos de demo com 1 marcação de 6 cm num chute; 0,64 ms para os 22.

## Fase 5 — menus, carreira e personagem

### Menus, carreira, criação de personagem e animação (22 de dezembro)

Pedido do usuário: acabamento de jogo grande, menus bem feitos, modo carreira, criação de personagem e as animações que sobraram.

- **Menus** (`src/ui/**`, `index.html`, `src/main.js`): cara própria, tirada do futebol de bairro (cartaz de rua, carteirinha, súmula), com as cores do clube em foco. Partida rápida, os 20 clubes, prancheta de escalação, pausa, intervalo, fim de jogo, opções e controles. Som de interface e trilha sintetizados (`src/audio/ui.js`, `music.js`).
- **Rosto, vitrine e escudos** (`anim/body/{face,hair,head}.js`, `showcase.js`, `data/looks.js`, `data/crests.js`): 12 tons de pele, 29 cabelos, 12 barbas, 8 formatos de rosto com 12 controles; estúdio 3D atrás dos menus e foto 3×4 do personagem.
- **Criação de personagem** (`src/ui/screens/craque/`, `data/craques.js`): 12 rostos prontos ou do zero, corpo, uniforme, posição, estilo, comemoração, nome com assinatura; até oito guardados, usáveis na partida rápida e na carreira.
- **Carreira** (`src/career/`, `src/ui/screens/carreira/`): **jogador** (peneira, contrato, treino, confiança do técnico, propostas, seleção, aposentadoria) e **técnico** (elenco, tática, mercado, base, finanças, demissão e convites). Duas divisões, copa, jornal, prêmios, acontecimentos com escolha; seis vagas para salvar.
- **Partida na carreira** (`src/app/session.js`, `sim/{bench,ledger,moods,offball,solo}.js`): elenco real, entrada em campo, banco, trocas, lesão, nota ao vivo, objetivos; jogar só com o personagem ou com o time, acompanhar em texto ou simular o resto.
- **Força do time** (`sim/attributes.js`, `defense.js`): as notas de quem a IA controla pesam mais no resultado. O jogador que o usuário controla ficou de fora, e a dificuldade foi recalibrada para ficar perto do que era.
- **Condução, passe, chute e dribles** (`sim/touch.js` novo, `carry.js`, `contact.js`, `locomotion.js`, `skill.js`): simulação e desenho usam o mesmo plano do próximo toque (pé, parte do pé e passo), então o pé chega na hora; passada ajustada, sola para frear e virar, gesto legível no passe.
- **Sem bola, goleiro e reações** (`gestures/{react,feet,hands,menu}.js`, `aerial.js`, `keeper.js`, `celebrate.js`): reações a lance perdido, falta e gol, doze comemorações, poses de menu, pé que fica onde pisou no cabeceio, na reposição e ao levantar.
- **Números**: 2,75 e 3,00 gols por partida de IA contra IA (sementes 2100 e 4200), 90 a 91% dos passes no alvo, nenhuma perda de bola sozinho, determinismo igual à referência nova; saída de bola certa nos 380 confrontos dos 20 clubes; motor da carreira com 301 mil conferências sem falha. Pé longe da bola no toque: de 25% para até 2% dos toques em partida; chute sai 50 a 58 ms depois de soltar o botão, passe curto 100 ms depois do aperto. Os 22 bonecos custam 0,55 a 0,64 ms por quadro; o quadro inteiro, 3,5 ms em 1080p (pior 7,2) e 5,6 ms em 4K (pior 8,8), na placa deste PC. Medido pelo agente da partida: com 12 pontos ou mais de vantagem o melhor time vence 58% e perde 8% (60 partidas); jogador simulado, fácil 5,6 a 0,25, normal 2,5 a 1,0, difícil 1,9 a 1,4.

### Movimento com peso, dribles e IA de defesa e ataque (22 de dezembro)

Pedido do usuário: dribles melhores, fim da dureza e da pressa para virar com e sem a bola, e IA de defesa e de ataque com o mesmo polimento. A linguagem do movimento e a divisão dos arquivos estão em `docs/movimento.md`.

- **Peso** (`sim/motion.js`, usado por quem corre e pela previsão da condução): arrancada que some conforme embala, freada em alguns passos, curva com raio, corpo que acelera e freia o próprio giro. Meia-volta trotando em 0,77 s (era 0,37), em pique 1,3 s; giros de estalo (acima de 650°/s), de 435 por minuto para nenhum.
- **Pernas e tronco** (`anim/passos.js`, `upper.js`, `contact.js`, `locomotion.js`, `layers.js`): cada pisada é planejada do lado contrário ao da aceleração; olhar, ombros, quadril e pés respondem em sequência; braços e cabeça têm massa. Nenhuma perna salta mais de um lugar para outro (o pior salto num passo caiu de 115 para menos de 50 cm).
- **Bola no pé**: a simulação combina o toque, o domínio e o pé antes de a bola chegar, e o desenho só leva o pé até lá. Contato a até 1 cm; chute sai 50 a 67 ms depois de soltar o botão, passe a 100 ms do aperto. Bola que vem de trás corre até o lado do corpo antes do domínio.
- **Dribles** (`skills.js`, `skill.js`, `skillplans.js`, `dribble.js`): preparação, gesto e saída com o corpo embalado; a finta engana o marcador que se joga. A IA dribla 14 vezes por partida (eram 8), com mais finta e pedalada, e engana ou passa o marcador 1,5 vez (era 0,5).
- **Corpo com corpo** (`sim/bodies.js`, `lunge.js`): trombada troca embalo; o bote é um impulso de verdade (a aceleração chegava a 512 m/s²). Câmera sem trancos e impactos sentidos no lance (`camera.js`, `watch.js`).
- **Defesa** (`ai-defense.js`, `ai-duel.js`, `tactics-defense.js`): bloco 6 m mais curto entre as linhas, cerco que espera a hora do bote, cobertura e segundo homem por gatilho.
- **Ataque** (`ai-attack.js`, `ai-ball.js`, `ai-pass.js`, `ai-runs.js`, `tactics-attack.js`): dez lugares pelos cinco corredores, repartidos de uma vez. Alguém prende a última linha em 73% do tempo (era 30%), corridas nas costas de 5 para 12,5 por time, inversões de 0,8 para 5,6, guinadas secas de quem conduz de 21,5 para 1,9 por minuto. Passe forte, cruzamento no primeiro pau e rasteiro agora também são da IA.
- **Goleiro** (`keeper.js`, `gestures/keeper.js`): o mergulho cai com a gravidade, deita, apoia a mão, ajoelha e sobe (antes ele ficava pendurado de lado, com o quadril a 57 cm do chão, e o defeito já vinha da versão anterior). Abraça a bola no peito, tira com a ponta dos dedos para escanteio e se atira nos pés do atacante com a mesma queda. No cruzamento, ataca a bola em velocidade e salta na hora em que ela passa por ele.
- **Faltas** (`defense.js`, `restarts.js`): voltaram ao jogo. Bote atrasado ou por trás derruba, cerca de 1 por partida, com vantagem quando há campo à frente e cartão na parada seguinte.
- **Parada de bola** (`sim/parada.js`, `ui/passagem.js`): lateral, escanteio, tiro de meta, falta e fim de tempo terminam no embalo do lance, e a troca de lugar acontece dentro de uma passagem de imagem de 0,32 s. Antes a bola e os jogadores pulavam de lugar em toda reposição. Apito no fim de cada tempo.
- **Escanteios** (`aerial.js`): zagueiro de frente para o próprio gol põe a bola pela linha de fundo, em vez de afastar sempre para a frente: de 0,25 para 2,5 por partida.
- **Carreira, só com o personagem**: o lugar indicado no chão alterna entre a função e vir buscar numa linha livre, e os companheiros procuram antes quem não toca na bola.
- **Números**: 2,75 gols e 11 finalizações por partida entre os clubes (2,3 gols entre times iguais); contra um jogador simulado, por partida: fácil 3,0 a 0,9, normal 2,2 a 1,2, difícil 1,1 a 1,9. Nenhum salto de bola ou de jogador, nem nas paradas. Cerca de 4 ms por quadro, simulação e desenho juntos, com o PC ocupado.

## Fase 6 — toque, passe, cruzamento e finalização com vida

Pedido do usuário (23 de dezembro): depois de tocar, passar ou chutar o corpo "desliga"; quer o jogador vivo depois da bola, passes de famílias diferentes, tabela no LB + A, passe forte fatiado no RB + A, cruzamento que chega, voleio e bicicleta com LT. A versão estável só muda no fim, com tudo conferido.

### Mapa de hoje (medido antes de mexer)

| Assunto | Hoje |
|---|---|
| Depois do toque | O gesto dura 0,32 a 0,53 s e acaba junto com o contato resolvido. Quem passou volta no mesmo instante à corrida comum e a IA o leva para outro lado; não olha a bola nem reage a passe bom |
| Famílias de passe | Duas (chapa e fora) mais o forte; bola rasteira sem efeito nenhum |
| LB + A | Igual ao A. Tabela só existe entre jogadores da IA, sem apontar |
| RB + A | Sai em 0,06 s: não dá para ver que vai ser forte |
| Cruzamento da IA (33 em 3 partidas) | O ataque toca primeiro em 36%, a defesa em 30%, o goleiro em 12%, ninguém em 21%; passa a 3,5 m do atacante mais perto |
| Cruzamento de quem joga | Alto: ataque 69%, mas a 11,6 m do gol e a 2,2 m de altura, só serve de cabeça. Primeiro pau: goleiro 41%, ataque 35%. Rasteiro: defesa 51%, ataque 46% |
| No ar | Voleio só abaixo de 1,15 m e de frente para o gol; sem bicicleta, sem peixinho, e LT não muda nada |
| Queda e comemoração | Ninguém cai depois de chutar; a comemoração começa no mesmo passo do gol |

### Passos, na ordem

1. **Corpo que continua** (`sim/after.js`, `gestures/after.js`): depois do contato o jogador segue no embalo alguns passos, abre o corpo para a bola, acompanha com os olhos e assenta os braços. O jeito sai da situação (força, corrida, equilíbrio, marcação): segue, freia, salta e pousa no pé do chute, tropeça ou cai e levanta. Passe que dá certo tem resposta (aceno, palma, polegar) sem parar de correr. Gol com queda: levanta primeiro, comemora depois.
   *Pronto quando*: corpo com gesto próprio por 0,8 s ou mais depois do contato; nenhuma junta mais rápida que os limites de hoje; queda em 3 a 6% dos chutes.
2. **Famílias de passe** (`sim/passes.js`, `gestures/kick.js`): chapa, chapa com curva, três dedos, tapa de primeira, calcanhar, forte fatiado (RB + A, com preparo que se lê antes) e lançamento fatiado. A bola rasteira ganha efeito de verdade, e a mira já conta a curva.
   *Pronto quando*: cinco famílias ou mais por partida; 88% ou mais dos passes no alvo; nenhum salto de bola.
3. **Tabela** (LB + A): toca, aponta (de vários jeitos) e corre para o espaço mais livre, em pique, em diagonal ou trotando de lado de frente para a bola, sem sair da linha do impedimento.
   *Pronto quando*: termina livre (3 m ou mais) ou atrás da linha em 80% das vezes, sempre em posição legal.
4. **Cruzamento** (`sim/crosses.js`): bola para uma zona (primeiro pau, marca do pênalti, segundo pau) na hora em que alguém chega nela, fora do alcance do goleiro, com o efeito do pé que bate. A área se enche assim que o cruzamento se arma, também para quem joga.
   *Pronto quando*: o ataque toca primeiro em 55% ou mais na partida, ninguém em 8% ou menos, bola a até 1,5 m do atacante, de 6 a 10 m do gol, com 2,1 a 3,4 gols por partida.
5. **LT no ar** (`sim/acrobatics.js`, `gestures/acro.js`): segurando LT com A, X ou B, o atacante escolhe pelo lugar da bola entre cabeceio, peixinho, voleio de frente, voleio de lado, tesoura, bicicleta e ajeitada, com corrida até o ponto, pé na bola, queda e levantada.
   *Pronto quando*: pé a até 3 cm da bola no contato; corpo cai pela gravidade e nada atravessa o gramado; a bola nunca é puxada.
6. **Conferência**: partidas inteiras, tiras de imagem de cada gesto, tela de controles, documentos, e só então a versão estável.

### Resultado (24 de dezembro)

Como cada parte funciona está em `docs/movimento.md`, seção 4.

| Passo | Antes | Agora |
|---|---|---|
| Corpo depois da bola | parava com o contato | nenhum instante parado depois de tocar; oito jeitos; 15 respostas a passe bom por partida; de cada 100 chutes, 3 acabam em queda (ele levanta e só então comemora) e 8 em tropeço |
| Famílias de passe | 2 | 14 por partida, 93% dos passes certos, nenhum salto de bola |
| Tabela | só da IA, sem apontar | LB + A: quem toca fica livre em 87% (IA, nunca impedido) e 81% (quem joga) |
| Cruzamento da IA | ataque toca primeiro em 36%, ninguém em 21%, a 3,5 m do atacante | 69%, 1% e 1,1 m, a 9 m do gol; 63% terminam em finalização e 16% em gol |
| Cruzamento de quem joga | ataque de 35 a 69% | altos: 77 a 85%, e quase todos terminam em finalização; rasteiro (RB + A na ponta): 49% e 40% |
| No ar | só voleio de frente | LT com A, X ou B: bicicleta, tesoura, peixinho, voleio de frente e de lado, cabeceio saltando ou em pé; pé ou testa a até 3 cm da bola, menos em um cabeceio em pé no limite do alcance (5,7 cm) |

- **Gols**: 2,9 por partida entre times da IA (59 partidas); 4 de cada 10 vêm de cruzamento.
- **Domínio com o pé de trás**: quem recebe livre deixa a bola cruzar à frente do corpo e a leva de dentro, sem quebrar a corrida. São 7 de cada 10 passes rasteiros; antes eram 3, e o resto saía com o lado de fora do pé.
- **Toque e domínio**: o pé é combinado antes e não troca no fim; a perna pulava até a bola em 11% dos toques, agora em 1%. Domínio ruim sai comprido e ele vai buscar, sem a bola grudar.
- **Pé certo na hora certa**: o pé sai do lado em que a bola vai estar no contato (a perna cruzava o corpo em 11% dos passes e chutes, agora em 0,1%). Bola fora de jeito leva mais um toque; se ela escapa, o gesto é cancelado, ou ele fura, quando a perna já ia descer.
- **Pernas que saltam**: de 9,4 para 2 quadros por minuto de jogador, medido em partida. Freando com a bola, o quadril não despenca mais até o chão.
- **Roleta**: o último toque sai de frente, no fim da volta; antes a perna se contorcia atrás da bola e o pé tremia.
- **Correr olhando para outro lado**: o quadril abre para o rumo da corrida e os pés se desviam um do outro. Pernas que se atravessam, correndo rápido de lado, caíram de 13 para 9% dos quadros; trotando, de 7 para 3%.
- **Fora do que foi planejado**: LT no ar sempre finaliza; ajeitar para um companheiro não entrou.

## Fase 7 — a vida fora de campo

Pedido do usuário (26 de dezembro): carreira divertida, com vários caminhos e coisas para fazer, em que o personagem compra carro, celular, casa e roupa; clima de vida na cidade. Primeiro os menus e a base, com textos e cenas que se pulam rápido, seguindo um guia de história escrito por nós.

### Resultado (26 de dezembro)

Como funciona está em `docs/vida.md`; quem é quem, o tom e o prompt para escrever cenas novas, em `docs/historia.md`.

- **Semana com folgas**: de 1 a 4 por semana, para gastar num mapa com 11 lugares e 31 programas. Quem não quer saber disso segue de jogo em jogo.
- **Compras que aparecem**: 9 casas, 8 carros, 5 celulares, 37 peças de roupa em 82 cores e barbearia, com vitrine e provador no boneco. Aluguel, contas, revenda e extrato.
- **Celular**: mensagens com resposta, Resenha (rede social), jornal, banco e história, na cara do aparelho que ele tem.
- **História**: 33 cenas, do prólogo ao epílogo, com cinco fios de visitas e seis finais; bonecos 3D, câmera de conversa e 25 lugares desenhados. Enter completa a fala, Esc pula para a pergunta, e "Só o resumo" deixa as cenas em uma linha.
- **Carreira salva** na versão anterior abre com a vida montada a partir do que já tinha.
- **Números**: nenhuma tela ou cena com texto cortado em 16:9 e 4:3; motor com mais de 440 mil conferências sem falha; oito carreiras antigas levadas até a aposentadoria; partida inteira sem erro nem salto de bola, no mesmo custo por quadro de antes (metade dos quadros em até 2,7 ms, 95% em até 8,6 ms).

### Programas para jogar (27 de dezembro)

Quatro programas da cidade saíram do texto e viraram jogo, com 3D, som e física próprios. O guia é `docs/jogos.md`.

- **Kart com o elenco**: três voltas contra cinco colegas numa pista de 552 m, largando em último. A turma fica mais rápida quando ele ganha.
- **Recorde da pista**: três voltas contra o fantasma da melhor dele, três placas e o “impossível” de 38s90.
- **Prova da baliza**: entra no fim da cena da carteira; reprovado, refaz quando quiser. O instrutor fala na hora de virar o volante.
- **Altinha na laje**: um botão para cada parte do corpo, no tempo do samba. Acendem os telhados, junta gente e entra um instrumento a cada nível.
- Todos com cartaz, pausa, resultado e um botão para resolver sem jogar. Funcionam no teclado e no controle.
- **Números**: bola da altinha sem salto (maior passo entre dois quadros: 12 cm em 3.600 quadros); 1,5 a 2,2 ms de placa de vídeo por quadro, da qualidade baixa à alta; a memória volta ao que era ao sair; motor da carreira com 13.532 conferências sem falha; 33 cenas e os quatro programas sem texto cortado; partida inteira sem erro.

### Terra batida: a fase antes do contrato (27 de dezembro de 2026)

A carreira de jogador agora pode começar no bairro, sem clube. O guia é `docs/terra-batida.md`; o do time do coração, `docs/clube.md`.

- **O mural**: 16 semanas de três turnos, com futsal, várzea, Copa do Bairro, pelada, treino e bico. Cada cartaz mostra antes o que rende, paga e cansa.
- **Crescer**: experiência, nível e ponto para gastar; dinheiro e a feira de sábado (tênis, chuteira, caneleira, celular, bicicleta); fama, que abre a camisa de titular, a Copa e o olheiro.
- **O campo no mural**: o futsal se joga no ginásio, a pelada na rua (três contra três, até cinco gols) e a várzea no terrão. Gols, nota e pedido do olheiro voltam para a carreira, sair no meio termina na conta, e **Só o resultado** rende o mesmo que jogar.
- **O homem do boné**: vem em dia marcado, pede uma coisa e anota. Três anotações levam ao teste no clube do time do coração, e o teste, à mesa de propostas.
- **O time do coração**: um dos vinte ou um criado por quem joga (nome, camisa, escudo, estádio), que entra na liga e vale também na partida rápida. Fica só no computador de quem joga.
- **Sete cenas novas** e três lugares desenhados (padaria, ginásio, terrão), com o homem do boné de corpo inteiro.
- **Quem quer a peneira direto** continua com ela, e as duas portas chegam à mesma nota: 58 no contrato, 64 em um ano, 72 em três.
- **Números**: 190 mil conferências do motor sem falha; a fase inteira só com botões em 1280×720, 1024×768 e 2560×1080, sem texto cortado nem botão fora de alcance.

### Fila da próxima etapa

- **Terra batida na cópia estável**: futsal e pelada jogados estão em `src/`. Em `estavel/` os dois ainda saem na conta, até o motor de quadra ir para lá com a entrega do multiplayer.
- **Cidade**: hoje é um mapa com lugares para entrar. Andar e dirigir por ela em 3D seria outra etapa, e das grandes.
- **Mais programas para jogar**: a pelada do campinho e os cem chutes de fora da área ainda são texto e sorteio; os dois podem usar o campo e os bonecos da partida.
- **História**: os passos 4 e 5 de cada fio (dez cenas) estão no guia e ainda não no jogo.
- **Modelos 3D**: faltam 23 dos 33; a ordem do que mais rende está em `docs/modelos-ia.md`.
- **Dribles**: em quadros isolados a chuteira ainda entra na bola (até 7 cm, no chapéu de costas), e a cada quatro dribles um pé vai e volta rápido demais por um ou dois quadros.
- **Pisada**: em partida, perto de 1% dos apoios sem a bola desliza mais de 3 cm; o goleiro, em passos curtos longe do lance, até 16 cm.
- **Goleiro**: no cruzamento disputado ele quase sempre soca; agarrar no alto ainda é raro. E, como a bola agora vai longe dele, quase nunca é o primeiro a tocar nela.
- **IA**: contra o jogador ela ainda lança bolas altas demais e perde metade delas. Nunca dá carrinho, e a disputa de ombro entre dois da IA quase não aparece.

### Pendências conhecidas

- **Só o usuário julga**: som, trilha e a sensação do controle físico (testado só por comandos simulados), agora também a do volante no kart e na baliza e a do ritmo na altinha.
- **Fluidez em sessão longa**: medido o custo por quadro com a janela escondida, não uma hora de jogo na tela.
- **Fácil**: a IA quase não finaliza contra quem pressiona.
- **Goleiro personagem**: a criação não oferece goleiro na carreira de jogador.

## Decisão que depende de você

(Atualizado em 9 de dezembro: o corpo novo foi feito em código, sem baixar arquivos; o texto abaixo vale se um dia quisermos ir além disso.) Para os jogadores deixarem de ser bonecos é preciso trocar a arte: modelos 3D com esqueleto e animações capturadas. Há três caminhos, todos fora do que os agentes fazem sozinhos porque envolvem baixar ou comprar arquivos:

- **Pacotes gratuitos de uso livre** (personagem e animações genéricas de corrida): rápido, mas sem animações de futebol.
- **Pacote pago de animações de futebol capturadas**: o melhor resultado por custo.
- **Animador ou estúdio**: o único caminho para um visual próprio.

A simulação já está separada do desenho para essa troca: só `src/render/actors.js` muda.

## Ordem

As três frentes não mexem nos mesmos arquivos e rodam em paralelo. Dentro de cada uma, os itens estão em ordem de impacto: os primeiros de cada tabela mudam mais a sensação do jogo.
