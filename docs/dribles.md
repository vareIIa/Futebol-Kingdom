# Dribles — especificação

Catálogo de dribles do futebol de verdade, com níveis de 1 a 5 estrelas. Os
dados estão em `src/sim/skills.js` e `skills-novos.js` (fonte única: este documento
descreve, os arquivos mandam), os comandos em `src/sim/comandos.js`, e tudo é conferido por
`tools/dribles.html` (ou `node tools/dribles.mjs`). Quem os executa é `src/sim/carry.js`
(corpo e bola) e `src/render/anim/gestures/skill.js` (gesto).

Nomes: os do futebol brasileiro. Comandos: a disposição que quem joga futebol no controle já
conhece: o analógico direito desenha o drible, os botões de ombro escolhem a família.

As partes entre `<!-- gerado -->` e `<!-- fim -->` saem dos dados: `node tools/dribles.mjs --doc`.

## 1. Princípios

1. **A bola só anda por velocidade.** O drible descreve onde a bola deve estar
   em relação ao corpo a cada instante; a simulação persegue esse caminho
   mudando a velocidade da bola (como a guia de `carry.js`), nunca a posição.
2. **Perder a bola, só por desarme.** Drible errado deixa a bola longe do pé (a
   janela do bote cresce), não a entrega. A exceção são os dribles que soltam
   a bola de propósito (caneta, chapéu, chapéu de costas, lambreta, drible da
   vaca): nesses, enquanto ela está no ar ou atrás do marcador, é de quem chegar.
3. **O desenho do analógico direito é o drible**, sempre em relação ao corpo: ↑ é para a
   frente dele, → para a direita dele, olhe a câmera de onde olhar. Nas fintas, o desenho é
   a mentira e o analógico esquerdo escolhe a saída.
4. **O drible sai assim que não há mais dúvida.** Se o que já foi desenhado pode virar um
   gesto mais comprido, ele espera um instante (0,2 s); senão, sai na hora. Os que começam
   com um gesto demorado (rolar a bola, puxar segurando) saem já e viram o outro no caminho,
   porque os dois começam iguais (`prefixo`, `decisao`).
5. **Acertar o tempo do bote sempre dá chance.** Nenhum drible fica protegido
   mais que metade do tempo, e todos têm uma janela vulnerável de pelo menos
   0,08 s.
6. **A estrela decide o que sai; o atributo decide quão bem.**
7. **Três tempos.** *Prepara* (o passo encurta, o quadril desce, perde 10 a 25%
   da velocidade; mais, nos que param ou voltam), *engana* (o gesto grande, com um
   instante de pausa no ponto mais aberto, para o olho ler) e *explode* (empurra o
   chão e sai mais rápido do que entrou). O contraste é o que dá gosto.
8. **O corpo tem massa também no drible.** A ficha pede velocidade, rumo e giro;
   quem chega lá é a mesma conta da corrida, com limites próprios (seção 2).

## 2. Convenções dos dados

- Metros, segundos, radianos. 60 passos por segundo na simulação.
- **Referencial de entrada**: origem no corpo (ponto do chão sob a bacia), que
  anda com o jogador; eixos fixos no rumo que ele tinha quando o drible
  começou. `f` à frente, `s` ao lado (+ = direita, como `side` em
  `carry.js`), `h` altura do centro da bola (0,11 = no chão). Eixos fixos e não
  girando com o corpo porque, nos giros, a bola quase não sai do lugar
  enquanto o corpo dá a volta.
- Todo drible está escrito na **versão do pé direito** (pé principal direito).
  O outro lado é o espelho: `s`, rumo, giro e lado da finta trocam de sinal, e
  os pés se trocam.
- Cada fase tem pontos `[u, f, s, h]` com `u` de 0 a 1. Entre pontos a bola anda
  em linha reta, com velocidade constante por trecho: é o que a bola faz entre
  dois toques, e a velocidade muda de uma vez no toque. Nas fases `arco` a
  altura segue a gravidade.
- Todo drible começa com a bola no ponto de condução (0,35 m à frente) e
  termina com ela a 0,3–0,5 m do corpo, no rumo de saída, no chão: emenda na
  condução sem salto. A bola real raramente estará exatamente em 0,35 m: na
  primeira fase a diferença é absorvida (ver "Correção de entrada", seção 9).
- `corpo` em cada fase é o estado no fim dela: velocidade (m/s, para a
  velocidade de entrada `vRef`), rumo do movimento e giro do tronco, em
  relação ao rumo de entrada. É o **pedido**: o corpo vai até lá com o peso que
  tem (`corpoDoDrible`, `avanca` e `gira` de `motion.js`), com aceleração de até
  28 m/s² que muda no máximo 12 por passo e giro de até 550°/s (750 nos de volta
  inteira) que muda no máximo 110 por passo (`PLAYER.skl*`). Duração curta demais
  para o rumo pedido aparece como saída torta na regra `corpoSimulado`.
- **Um caminho só** (`caminhoDoDrible`, guardado em `p.sk.cam`): simulação,
  toques e desenho leem o mesmo. Quando algo o muda (espera segurada, saída
  inclinada, esbarrão) ele é refeito dali, e `p.sk.ver` avisa o desenho.
- **O último toque** manda a bola para onde ela encontra o pé da corrida logo
  depois do fim (`sklRola`, até 0,2 s), nunca além do alcance da perna; a saída se
  inclina até 29° para onde o analógico aponta (`sklGuina`).
- `protegido` e `vulneravel` são janelas em segundos desde o começo do drible.
- Campos dos que fogem da regra: `noAr` (começa ou termina com a bola no alto, a 0,35 m:
  embaixadinha), `comeca` (parte da pose em que outro terminou), `segue` (no fim, emenda
  sozinho em outro enquanto o botão está apertado), `larga` (termina sem dono: voleio),
  `contorna` (o corpo passa por um lado e a bola pelo outro), `viraLado` (o lado é o do
  desenho, não o do pé bom), `tarde` (ainda aceita trocar a saída no meio), `parteDe` (pedaço de
  outro, sem comando), `livre` (só a IA e as combinações), `seguro` (nunca sai errado: parar a
  bola com RT é comando, não truque), `seguraRT` (a fase que se segura dura com RT apertado sem
  direção, e não com o analógico direito).

## 3. Resumo do catálogo

70 dribles (15 de 1 estrela, 9 de 2, 7 de 3, 17 de 4, 22 de 5), 3 que são continuação de outro e
7 movimentos de base. Saída: ângulo em relação ao rumo de entrada, na versão do pé direito (o
outro lado é o espelho). Os comandos estão na seção 6.

<!-- gerado: resumo -->

| Drible | ★ | Saída | Duração |
|---|---|---|---|
| Corte | 1 | 74° para a esquerda | 0,46 s |
| Para e arranca | 1 | reto à frente | 0,80 s |
| Meia-volta | 1 | 166° para a esquerda | 0,54 s |
| Finta de chute | 1 | 80° para a esquerda | 0,58 s |
| Caneta | 1 | reto à frente | 0,74 s |
| Drible da vaca | 1 | 40° para a direita | 0,96 s |
| Finta com o pé | 1 | reto à frente | 0,52 s |
| Finta de colocado | 1 | 46° para a esquerda | 0,53 s |
| Levantada | 1 | reto à frente | 0,46 s |
| Toquinho por cima | 1 | reto à frente | 0,68 s |
| Toquinho para o lado | 1 | 69° para a esquerda | 0,70 s |
| Provocação | 1 | reto à frente | 1,10 s |
| Pisa na bola | 1 | parado | 0,50 s |
| Embaixadinha | 1 | parado | 0,84 s |
| Embaixadinha (seguindo) | 1 | parado | 0,52 s |
| Embaixadinha (domina) | 1 | reto à frente | 0,50 s |
| Levanta para o voleio | 1 | reto à frente | 0,14 s |
| Finta de corpo | 2 | 43° para a direita | 0,46 s |
| Puxada para trás | 2 | para trás | 0,76 s |
| Pedalada | 2 | 32° para a esquerda | 0,55 s |
| Virada de Cruyff | 2 | 138° para a esquerda | 0,58 s |
| Troca de pé | 2 | 34° para a esquerda | 0,44 s |
| Rolinho | 2 | 37° para a esquerda | 0,51 s |
| Tesoura | 2 | 36° para a esquerda | 0,62 s |
| Finge que vai e volta | 2 | para trás | 0,81 s |
| Bola para o alto | 2 | parado | 1,20 s |
| Drible do Garrincha | 3 | 33° para a direita | 0,50 s |
| Pedalada dupla | 3 | 30° para a direita | 0,79 s |
| Roleta | 3 | 29° para a direita | 0,84 s |
| Corte por trás da perna | 3 | 109° para a esquerda | 0,60 s |
| Puxada em V | 3 | 103° para a esquerda | 0,65 s |
| Calcanhar à frente | 3 | reto à frente | 0,59 s |
| No peito | 3 | parado | 1,38 s |
| Rolinho com pedalada | 4 | 30° para a direita | 0,67 s |
| Lambreta | 4 | reto à frente | 2,02 s |
| Calcanhar com calcanhar | 4 | reto à frente | 0,74 s |
| Giro | 4 | 86° para a esquerda | 0,83 s |
| Para e vira | 4 | 77° para a direita | 0,65 s |
| Rolinho com corte | 4 | 63° para a direita | 0,61 s |
| Finta de passe | 4 | reto à frente | 0,52 s |
| Finta de passe e sai | 4 | 43° para a esquerda | 0,67 s |
| Rolinhos rápidos | 4 | reto à frente | 0,57 s |
| Rolinhos (seguindo) | 4 | reto à frente | 0,52 s |
| Puxada com calcanhar | 4 | 83° para a esquerda | 0,74 s |
| Troca de faixa | 4 | 17° para a esquerda | 0,58 s |
| Roleta de três toques | 4 | 72° para a direita | 1,00 s |
| Puxada com giro | 4 | 115° para a esquerda | 0,77 s |
| Pulinho com a bola | 4 | reto à frente | 0,88 s |
| Quatro toques | 4 | para trás | 0,90 s |
| Drible da vaca de letra | 4 | 37° para a direita | 1,02 s |
| Giro de primeira | 4 | para trás | 0,54 s |
| Elástico | 5 | 54° para a esquerda | 0,54 s |
| Chapéu | 5 | reto à frente | 1,61 s |
| Corte de letra | 5 | 69° para a esquerda | 0,52 s |
| Elástico invertido | 5 | 54° para a direita | 0,54 s |
| Chapéu de costas | 5 | para trás | 1,50 s |
| Abracadabra | 5 | 52° para a direita | 0,60 s |
| Elástico triplo | 5 | 54° para a esquerda | 0,65 s |
| Rolinho com toquinho | 5 | 14° para a esquerda | 0,80 s |
| Rolinho com finta | 5 | 66° para a direita | 0,81 s |
| Rolinho com finta e volta | 5 | 158° para a direita | 0,96 s |
| Calcanhar e volta | 5 | para trás | 0,78 s |
| Toca e gira | 5 | 29° para a direita | 0,92 s |
| Elástico com corte | 5 | 120° para a esquerda | 0,69 s |
| Giro de calcanhar | 5 | 52° para a esquerda | 0,86 s |
| Tornado | 5 | 34° para a direita | 1,11 s |
| Lambreta de letra | 5 | reto à frente | 2,10 s |
| Volta ao mundo | 5 | parado | 0,46 s |
| Volta ao mundo com salto | 5 | parado | 0,58 s |
| Elástico no ar | 5 | 52° para a esquerda | 0,78 s |
| Elástico invertido no ar | 5 | 52° para a direita | 0,78 s |
| Chapéu para o lado | 5 | 74° para a esquerda | 1,24 s |
| Chapéu para trás | 5 | para trás | 1,38 s |

<!-- fim -->

Movimentos de base: toque de condução, condução curta, toque longo, mudança de ritmo, parada
com a sola, proteção, arrasto na virada.

### Por que estes níveis

- **1 estrela**: o que qualquer jogador profissional faz sem pensar: cortar, pisar e puxar,
  parar e arrancar, fingir o chute, tocar por baixo das pernas, levantar a bola.
- **2**: um engano simples com uma técnica: gingar o corpo, pedalada, rolinho, Cruyff, troca
  de pé.
- **3**: dois toques diferentes ou o giro do corpo inteiro: roleta, pedalada dupla, puxada em
  V, corte por trás da perna, calcanhar.
- **4**: três toques encadeados, giro com a bola, bola passando pelas pernas: lambreta,
  rolinhos seguidos, roleta de três toques, puxada com giro, pulinho.
- **5**: coordenação rara e que dá errado fácil: elástico, letra, chapéu, tornado, lambreta de
  letra e quase tudo o que se faz com a bola no alto.

## 4. Fichas dos dribles

Bola em metros (à frente; ao lado, + = direita), versão do pé direito, comando no controle.
"Corpo no fim" é o estado no fim da fase: velocidade, rumo do movimento e giro do tronco em
relação à entrada.

<!-- gerado: fichas -->

### 1 estrela

#### Corte ★☆☆☆☆ — `corte`

- **Serve para:** Mudar de direção seco quando o marcador vem de frente ou já se jogou no bote. **Contra:** Marcador de frente que avança ou dá o bote; ruim contra quem espera cercando de longe.
- **Comando:** LT + →
- **Entrada:** 2,00–8,30 m/s (escrito para 5,50) · **saída:** 74° para a esquerda, ~6,40 m/s · **duração:** 0,46 s
- **Fases:**
  1. **freio** (0,14 s) — bola (0,35; 0,00) → (0,40; 0,02). Sem toque. Corpo no fim: 4,30 m/s, rumo 6°, tronco 7°. Passada de freio mais longa, joelhos dobram e a bacia baixa uns 6 cm; tronco recua um pouco; cabeça e olhos já viram para o lado da saída; braço de fora da curva começa a cruzar.
  2. **toque** (0,13 s) — bola (0,40; 0,02) → (0,26; -0,22). Toque: pé direito, dentro em 0,14 s. Corpo no fim: 3,40 m/s, rumo -52°, tronco -52°. Apoio no pé esquerdo, plantado à esquerda e à frente da bola; a parte de dentro do pé direito envolve a bola e a leva cruzando à frente do corpo; ombros giram antes da bacia; tronco deita para dentro da curva.
  3. **saida** (0,19 s) — bola (0,26; -0,22) → (0,11; -0,39). Sem toque. Corpo no fim: 6,40 m/s, rumo -74°, tronco -74°. O pé direito desce já empurrando o chão para o lado novo; bacia alinha com o rumo; tronco inclinado à frente na arrancada; braços em 90° alternando forte.
- **Bote:** protegido 0,11–0,30 s; vulnerável 0,00–0,09 s, 0,36–0,46 s. Ganha de quem já se jogou no bote.
- **Se errar:** Toque forte demais: a bola corre 1,4 m para o lado e fica longe do pé.
- **Emenda em:** Corte (0,34–0,60 s), Pedalada (0,34–0,60 s), Finta de corpo (0,34–0,60 s), Elástico (0,34–0,60 s), Puxada para trás (0,34–0,60 s).

#### Para e arranca ★☆☆☆☆ — `para_arranca`

- **Serve para:** Frear com o pé sobre a bola, fazer o marcador frear junto e arrancar antes dele. **Contra:** Marcador correndo ao lado ou recuando de frente.
- **Comando:** ↓ segurado · começa igual a `puxada` e decide até 0,18 s
- **Entrada:** 2,00–8,00 m/s (escrito para 5,00) · **saída:** reto à frente, ~7,40 m/s · **duração:** 0,80 s
- **Fases:**
  1. **pisa** (0,18 s) — bola (0,35; 0,00) → (0,30; 0,00). Toque: pé direito, sola em 0,13 s. Corpo no fim: 1,40 m/s, rumo 0°, tronco 6°. Igual à puxada: freada, sola direita em cima da bola, braços abertos.
  2. **espera** (0,24 s, enquanto segura: 0,15–1,00 s) — bola (0,30; 0,00) → (0,30; 0,00). Toque: pé direito, sola (contato de 0,24 s) em 0,18 s. Corpo no fim: 0,00 m/s, rumo 0°, tronco 6°. Parado com a sola na bola; peso na perna de apoio, joelho dobrado (mola armada); tronco ereto, cabeça levantada olhando o marcador.
  3. **arranca** (0,20 s) — bola (0,30; 0,00) → (0,40; -0,05). Toque: pé direito, sola em 0,42 s. Corpo no fim: 7,60 m/s, rumo 0°, tronco 0°. A sola empurra a bola à frente e a perna de apoio estende com força; tronco cai para a frente.
  4. **pique** (0,18 s) — bola (0,40; -0,05) → (0,42; 0,00). Toque: pé esquerdo, peito em 0,62 s. Corpo no fim: 7,60 m/s, rumo 0°, tronco 0°. O peito do pé esquerdo leva a bola na primeira passada; passos curtos e rápidos, tronco ainda baixo.
- **Bote:** protegido 0,16–0,32 s; vulnerável 0,34–0,56 s.
- **Engana:** freio, pico em 0,28 s (janela 0,16–0,44 s), força 0,55.
- **Se errar:** Empurra a bola longe na arrancada: fica 0,9 m à frente.
- **Emenda em:** Pedalada (0,64–0,92 s), Corte (0,64–0,92 s), Elástico (0,64–0,92 s).

#### Meia-volta ★☆☆☆☆ — `meia_volta`

- **Serve para:** Voltar com a bola colada, girando o corpo entre o marcador e a bola. **Contra:** Marcador colado de frente ou chegando pelo lado.
- **Comando:** LT + ↓
- **Entrada:** 0,00–5,50 m/s (escrito para 3,50) · **saída:** 166° para a esquerda, ~4,40 m/s · **duração:** 0,54 s
- **Fases:**
  1. **freio** (0,12 s) — bola (0,35; 0,00) → (0,36; 0,06). Sem toque. Corpo no fim: 2,20 m/s, rumo 0°, tronco 6°. Passos curtos, bacia baixa, peso no pé esquerdo.
  2. **gancho** (0,18 s) — bola (0,36; 0,06) → (0,05; -0,20). Toque: pé direito, dentro em 0,12 s. Corpo no fim: 0,80 m/s, rumo -69°, tronco -97°. A parte de dentro do pé direito engancha a bola por trás e a puxa cruzando o corpo; giro sobre o pé esquerdo para a esquerda; ombro direito fecha protegendo; braço direito estica para sentir o marcador.
  3. **saida** (0,24 s) — bola (0,05; -0,20) → (-0,39; -0,10). Sem toque. Corpo no fim: 4,40 m/s, rumo -166°, tronco -166°. Completa a volta, costas para onde estava o marcador, cabeça levanta procurando o jogo; sai com passos curtos.
- **Bote:** protegido 0,11–0,36 s; vulnerável 0,00–0,10 s, 0,42–0,54 s. Ganha de quem já se jogou no bote.
- **Se errar:** O gancho sai aberto: a bola rola 1 m para o lado, fora do corpo.
- **Emenda em:** Corte (0,42–0,68 s), Troca de pé (0,42–0,68 s).

#### Finta de chute ★☆☆☆☆ — `finta_chute`

- **Serve para:** Armar o chute ou o cruzamento, fazer o marcador se jogar para bloquear e cortar para dentro. **Contra:** Marcador que vem bloquear o chute de frente ou de lado, perto da área.
- **Comando:** B, A + direção
- **Entrada:** 2,00–8,00 m/s (escrito para 5,00) · **saída:** 80° para a esquerda, ~5,20 m/s · **duração:** 0,58 s
- **Fases:**
  1. **armada** (0,24 s) — bola (0,35; 0,00) → (0,25; 0,10). Sem toque. Corpo no fim: 2,80 m/s, rumo 3°, tronco 10°. Igual ao chute: pé esquerdo plantado ao lado da bola, perna direita vai bem para trás, braço esquerdo abre, tronco sobre a bola, cabeça baixa nela.
  2. **corte** (0,14 s) — bola (0,25; 0,10) → (0,15; -0,20). Toque: pé direito, dentro em 0,26 s. Corpo no fim: 2,00 m/s, rumo -57°, tronco -57°. A perna vem como no chute mas freia antes; a parte de dentro do pé direito puxa a bola cruzando o corpo; ombros giram para dentro.
  3. **saida** (0,20 s) — bola (0,15; -0,20) → (0,07; -0,39). Sem toque. Corpo no fim: 5,20 m/s, rumo -80°, tronco -80°. Sai para dentro com passos curtos, cabeça levantando para chutar de novo.
- **Bote:** protegido 0,20–0,42 s; vulnerável 0,00–0,14 s, 0,46–0,58 s.
- **Engana:** chute, pico em 0,21 s (janela 0,10–0,32 s), força 0,80.
- **Se errar:** O corte sai forte: bola 1,2 m para dentro, longe do pé.
- **Emenda em:** Finta de chute (0,46–0,72 s), Corte (0,46–0,72 s), Pedalada (0,46–0,72 s).

#### Caneta ★☆☆☆☆ — `caneta`

- **Serve para:** Passar a bola entre as pernas do marcador que abriu o passo e buscá-la do outro lado. **Contra:** Marcador colado de frente que abre as pernas (bote, passo lateral largo).
- **Comando:** LT + ↑ · ou LB + RB + ↑
- **Entrada:** 0,00–6,00 m/s (escrito para 3,50) · **saída:** reto à frente, ~5,60 m/s · **duração:** 0,74 s
- **Fases:**
  1. **prepara** (0,14 s) — bola (0,35; 0,00) → (0,34; 0,06). Sem toque. Corpo no fim: 2,60 m/s, rumo -9°, tronco -6°. Olhar nos pés do marcador; ombro sugere um lado; bacia baixa.
  2. **toque** (0,10 s) — bola (0,34; 0,06) → (0,75; 0,03). Toque: pé direito, dentro em 0,14 s. Corpo no fim: 3,60 m/s, rumo 29°, tronco 20°. Toque curto e firme com a parte de dentro (ou o bico) por baixo do marcador; o corpo já sai para o lado dele.
  3. **contorna** (0,50 s, bola fora do pé) — bola (0,75; 0,03) → (1,25; -0,45) → (0,40; 0,00). Sem toque. Corpo no fim: 5,60 m/s, rumo 0°, tronco 0°. Contorna o marcador pelo lado, ombro à frente para ganhar a posição; reencontra a bola atrás dele.
- **Bote:** protegido 0,12–0,26 s; vulnerável 0,00–0,11 s. Ganha de quem já se jogou no bote. A bola fica solta por um tempo (é de quem chegar).
- **Se errar:** A bola bate na perna do marcador (a simulação resolve pelo choque com o corpo).
- **Emenda em:** Corte (0,66–0,88 s).

#### Drible da vaca ★☆☆☆☆ — `drible_vaca`

- **Serve para:** Em velocidade, tocar a bola por um lado do marcador e passar correndo pelo outro. **Contra:** Marcador de frente a 2–4,5 m, com espaço atrás dele; atacante embalado.
- **Comando:** RB, RB
- **Entrada:** 5,00–8,30 m/s (escrito para 6,50) · **saída:** 40° para a direita, ~7,80 m/s · **duração:** 0,96 s
- **Fases:**
  1. **toque** (0,16 s) — bola (0,35; 0,00) → (0,36; 0,05) → (0,60; 0,18). Toque: pé direito, fora em 0,10 s. Corpo no fim: 6,80 m/s, rumo -23°, tronco -17°. Toque com a parte de fora do pé direito na diagonal; o corpo já abre para o lado oposto; cabeça levanta para ver o espaço.
  2. **contorna** (0,80 s, bola fora do pé) — bola (0,60; 0,18) → (1,40; 1,20) → (0,32; 0,23). Sem toque. Corpo no fim: 7,80 m/s, rumo 40°, tronco 37°. Pique pelo outro lado do marcador, ombro à frente para não ser travado, e curva de volta para a bola.
- **Bote:** protegido nenhuma; vulnerável 0,00–0,14 s. A bola fica solta por um tempo (é de quem chegar).
- **Engana:** velocidade, pico em 0,16 s (janela 0,08–0,28 s), força 0,60.
- **Se errar:** O toque sai na direção do marcador ou forte demais: bola a 2 m, de ninguém.
- **Emenda em:** Corte (0,86–1,08 s).

#### Finta com o pé ★☆☆☆☆ — `finta_pe`

- **Serve para:** Andando com a bola, o pé faz que vai tocar para um lado e não toca: o marcador se mexe e abre o outro. **Contra:** Marcador cercando de perto, sem pressa de dar o bote.
- **Comando:** RB segurado, devagar
- **Entrada:** 0,00–4,60 m/s (escrito para 2,50) · **saída:** reto à frente, ~3,40 m/s · **duração:** 0,52 s
- **Fases:**
  1. **finge** (0,22 s) — bola (0,35; 0,00) → (0,39; -0,03). Sem toque. Corpo no fim: 2,10 m/s, rumo 16°, tronco 14°. O pé direito vai à bola como quem toca com a parte de fora e passa rente à frente dela sem encostar; ombro direito cai, cabeça vai junto.
  2. **volta** (0,13 s) — bola (0,39; -0,03) → (0,36; -0,06). Sem toque. Corpo no fim: 2,30 m/s, rumo -10°, tronco -3°. O pé direito pisa e o peso volta para o meio.
  3. **segue** (0,17 s) — bola (0,36; -0,06) → (0,41; 0,00). Toque: pé esquerdo, dentro em 0,35 s. Corpo no fim: 3,40 m/s, rumo 0°, tronco 0°. A parte de dentro do pé esquerdo leva a bola à frente.
- **Bote:** protegido 0,14–0,30 s; vulnerável 0,00–0,11 s, 0,40–0,52 s.
- **Engana:** lado para a direita, pico em 0,18 s (janela 0,06–0,30 s), força 0,45.
- **Se errar:** O pé esbarra nela: a bola rola 0,9 m à frente.
- **Emenda em:** qualquer outro (0,38–0,64 s).

#### Finta de colocado ★☆☆☆☆ — `abre_finta`

- **Serve para:** Abrir o corpo como quem vai colocar a bola no canto e, em vez de bater, levá-la na diagonal. **Contra:** Marcador que fecha o ângulo do chute ou do passe, a 1–2,5 m.
- **Comando:** LB + B, A + diagonal
- **Entrada:** 0,00–7,60 m/s (escrito para 4,50) · **saída:** 46° para a esquerda, ~6,00 m/s · **duração:** 0,53 s
- **Fases:**
  1. **abre** (0,21 s) — bola (0,35; 0,00) → (0,30; 0,09). Sem toque. Corpo no fim: 3,30 m/s, rumo 9°, tronco 24°. Pé esquerdo plantado ao lado da bola; a bacia abre para a direita e a perna direita vai para trás com o pé aberto, parte de dentro para a frente; braço esquerdo aberto.
  2. **toque** (0,12 s) — bola (0,30; 0,09) → (0,32; -0,17). Toque: pé direito, dentro em 0,21 s. Corpo no fim: 3,60 m/s, rumo -41°, tronco -29°. O pé freia e a parte de dentro carrega a bola para a diagonal esquerda; os ombros fecham.
  3. **saida** (0,20 s) — bola (0,32; -0,17) → (0,28; -0,29). Sem toque. Corpo no fim: 6,00 m/s, rumo -46°, tronco -46°. Arranca atrás dela, tronco baixo.
- **Bote:** protegido 0,16–0,37 s; vulnerável 0,00–0,13 s, 0,42–0,53 s.
- **Engana:** chute, pico em 0,18 s (janela 0,08–0,28 s), força 0,65.
- **Se errar:** O toque sai longo na diagonal: bola a 1,1 m.
- **Emenda em:** qualquer outro (0,41–0,67 s).

#### Levantada ★☆☆☆☆ — `levantada`

- **Serve para:** Levantar a bola à frente do corpo para bater de voleio ou por cima de quem vem. **Contra:** Ninguém em cima: leva meio segundo e a bola fica solta no ar.
- **Comando:** LB + R3
- **Entrada:** 0,00–6,50 m/s (escrito para 3,00) · **saída:** reto à frente, ~3,00 m/s · **duração:** 0,46 s
- **Fases:**
  1. **puxa** (0,24 s) — bola (0,35; 0,00) → (0,22; 0,06). Toque: pé direito, sola (contato de 0,15 s) em 0,07 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. Igual ao chapéu: a sola direita puxa a bola um palmo para trás, peso no pé esquerdo, bacia baixa.
  2. **cava** (0,10 s) — bola (0,22; 0,06) → (0,40; 0,06; 0,42 de altura). Toque: pé direito, bico em 0,24 s. Corpo no fim: 2,40 m/s, rumo 0°, tronco 0°. O bico do pé direito entra por baixo dela e sobe; braços abrem.
  3. **solta** (0,12 s, bola no ar) — bola (0,40; 0,06; 0,42 de altura) → (0,45; 0,06; 0,77 de altura). Toque: pé direito, peito em 0,34 s. Corpo no fim: 3,00 m/s, rumo 0°, tronco 0°. O peito do pé a manda para cima, até a altura do peito; o olhar vai com ela e o pé esquerdo já firma para o voleio.
- **Bote:** protegido 0,26–0,40 s; vulnerável 0,00–0,22 s.
- **Engana:** altura, pico em 0,32 s (janela 0,24–0,44 s), força 0,40.
- **Se errar:** Pega embaixo demais: ela sobe pouco e foge para a frente.

#### Toquinho por cima ★☆☆☆☆ — `toquinho`

- **Serve para:** Levantar a bola um palmo, por cima do pé de quem se joga, e seguir. **Contra:** Bote no chão, carrinho ou perna esticada.
- **Comando:** R3 + frente
- **Entrada:** 0,00–7,50 m/s (escrito para 3,50) · **saída:** reto à frente, ~5,00 m/s · **duração:** 0,68 s
- **Fases:**
  1. **prepara** (0,10 s) — bola (0,35; 0,00) → (0,36; 0,05). Sem toque. Corpo no fim: 3,20 m/s, rumo 0°, tronco 0°. Encurta o passo; o pé direito vai por baixo da bola.
  2. **cava** (0,46 s, bola fora do pé, bola no ar) — bola (0,36; 0,05) → (0,50; 0,03). Toque: pé direito, bico em 0,10 s. Corpo no fim: 4,60 m/s, rumo 0°, tronco 0°. O bico a cava para a frente; os joelhos sobem por cima da perna do marcador.
  3. **segue** (0,12 s) — bola (0,50; 0,03) → (0,40; 0,00). Toque: pé direito, peito em 0,56 s. Corpo no fim: 5,00 m/s, rumo 0°, tronco 0°. Amortece e segue.
- **Bote:** protegido 0,11–0,42 s; vulnerável 0,00–0,09 s, 0,56–0,68 s. Ganha de quem já se jogou no bote.
- **Se errar:** Cava demais: ela cai 1,2 m à frente.
- **Emenda em:** qualquer outro (0,55–0,82 s).

#### Toquinho para o lado ★☆☆☆☆ — `toquinho_lado`

- **Serve para:** O toquinho por cima do pé do marcador, para o lado. **Contra:** Bote no chão vindo de frente.
- **Comando:** R3 + lado
- **Entrada:** 0,00–6,50 m/s (escrito para 3,00) · **saída:** 69° para a esquerda, ~5,00 m/s · **duração:** 0,70 s
- **Fases:**
  1. **prepara** (0,12 s) — bola (0,35; 0,00) → (0,32; 0,06). Sem toque. Corpo no fim: 2,40 m/s, rumo 6°, tronco 6°. Freia no pé esquerdo; o direito vai por baixo da bola.
  2. **cava** (0,44 s, bola fora do pé, bola no ar) — bola (0,32; 0,06) → (0,20; -0,40). Toque: pé direito, dentro em 0,12 s. Corpo no fim: 3,40 m/s, rumo -69°, tronco -63°. A parte de dentro do pé direito a levanta cruzando o corpo; ele salta por cima da perna do marcador.
  3. **segue** (0,14 s) — bola (0,20; -0,40) → (0,14; -0,37). Toque: pé direito, peito em 0,56 s. Corpo no fim: 5,00 m/s, rumo -69°, tronco -69°. Amortece com o direito e arranca.
- **Bote:** protegido 0,13–0,46 s; vulnerável 0,00–0,11 s, 0,58–0,70 s. Ganha de quem já se jogou no bote.
- **Se errar:** Cava demais: ela cai 1,2 m para o lado.
- **Emenda em:** qualquer outro (0,57–0,84 s).

#### Provocação ★☆☆☆☆ — `provoca`

- **Serve para:** Pisar na bola e chamar o marcador, enquanto quiser: quem vem abre espaço. **Contra:** Marcador que espera longe.
- **Comando:** parado, RT
- **Entrada:** 0,00–4,00 m/s (escrito para 1,00) · **saída:** reto à frente, ~3,00 m/s · **duração:** 1,10 s
- **Fases:**
  1. **pisa** (0,20 s) — bola (0,35; 0,00) → (0,30; 0,04). Toque: pé direito, sola em 0,14 s. Corpo no fim: 0,60 m/s, rumo 0°, tronco 0°. A sola direita pousa na bola e o corpo levanta.
  2. **chama** (0,70 s, enquanto segura: 0,35–6,00 s) — bola (0,30; 0,04) → (0,30; 0,04). Toque: pé direito, sola (contato de 0,70 s) em 0,20 s. Corpo no fim: 0,00 m/s, rumo 0°, tronco 0°. Parado com o pé na bola, peito aberto, a mão chama o marcador.
  3. **segue** (0,20 s) — bola (0,30; 0,04) → (0,38; 0,00). Toque: pé direito, sola em 0,90 s. Corpo no fim: 3,00 m/s, rumo 0°, tronco 0°. Rola a bola para a frente e sai.
- **Bote:** protegido nenhuma; vulnerável 0,30–0,80 s.
- **Engana:** freio, pico em 0,45 s (janela 0,25–0,70 s), força 0,35.
- **Se errar:** Pisa mal e a bola escapa 0,7 m.
- **Emenda em:** qualquer outro (0,30–1,10 s).

#### Pisa na bola ★☆☆☆☆ — `pisada`

- **Serve para:** Correndo, parar a bola de uma vez com a sola: quem vinha junto passa. **Contra:** Marcador correndo ao lado ou logo atrás.
- **Comando:** RT, e solta a direção
- **Entrada:** 1,50–8,60 m/s (escrito para 5,50) · **saída:** parado · **duração:** 0,50 s
- **Fases:**
  1. **freia** (0,14 s) — bola (0,35; 0,00) → (0,36; 0,03). Sem toque. Corpo no fim: 2,60 m/s, rumo 0°, tronco 3°. O tronco recua, o pé esquerdo crava à frente e o quadril baixa.
  2. **pisa** (0,24 s, enquanto segura: 0,16–4,00 s) — bola (0,36; 0,03) → (0,31; 0,04) → (0,30; 0,04). Toque: pé direito, sola (contato de 0,24 s) em 0,14 s. Corpo no fim: 0,00 m/s, rumo 0°, tronco 0°. A sola direita pousa em cima da bola e a segura; joelho de apoio dobrado, braços abertos.
  3. **solta** (0,12 s) — bola (0,30; 0,04) → (0,36; 0,00). Toque: pé direito, sola em 0,38 s. Corpo no fim: 0,40 m/s, rumo 0°, tronco 0°. A sola a rola um palmo e o pé volta ao chão.
- **Bote:** protegido 0,12–0,26 s; vulnerável 0,00–0,10 s, 0,30–0,50 s.
- **Engana:** freio, pico em 0,18 s (janela 0,10–0,32 s), força 0,60.
- **Se errar:** Pisa atrasado: a bola escapa 1 m à frente.
- **Emenda em:** qualquer outro (0,26–0,64 s).

#### Embaixadinha ★☆☆☆☆ — `embaixadinha`

- **Serve para:** Parado, levantar a bola e mantê-la no alto; dali saem os truques com ela no ar. **Contra:** Ninguém por perto.
- **Comando:** parado, LT + RB
- **Entrada:** 0,00–2,40 m/s (escrito para 0,50) · **saída:** parado · **duração:** 0,84 s
- **Fases:**
  1. **puxa** (0,24 s) — bola (0,35; 0,00) → (0,22; 0,06). Toque: pé direito, sola (contato de 0,15 s) em 0,07 s. Corpo no fim: 0,40 m/s, rumo 0°, tronco 0°. Igual ao chapéu: a sola direita puxa a bola um palmo para trás, peso no pé esquerdo, bacia baixa.
  2. **cava** (0,10 s) — bola (0,22; 0,06) → (0,34; 0,08; 0,42 de altura). Toque: pé direito, bico em 0,24 s. Corpo no fim: 0,40 m/s, rumo 0°, tronco 0°. O bico a levanta.
  3. **sobe** (0,50 s, bola fora do pé, bola no ar) — bola (0,34; 0,08; 0,42 de altura) → (0,36; -0,08; 0,35 de altura). Toque: pé direito, peito em 0,34 s; pé esquerdo, peito em 0,84 s. Corpo no fim: 0,40 m/s, rumo 0°, tronco 0°. O peito do pé direito a manda para cima; o esquerdo espera a queda com o joelho dobrado.
- **Bote:** protegido nenhuma; vulnerável 0,00–0,80 s.
- **Se errar:** A bola sobe torta e cai a 0,9 m.
- **Emenda em:** qualquer outro (0,34–0,90 s).

#### Embaixadinha (seguindo) ★☆☆☆☆ — `embaixada`

- **Serve para:** Um toque para cima: a bola vai de um pé para o outro.
- **Comando:** faz parte de embaixadinha
- **Entrada:** 0,00–2,40 m/s (escrito para 0,40) · **saída:** parado · **duração:** 0,52 s
- **Fases:**
  1. **sobe** (0,52 s, bola fora do pé, bola no ar) — bola (0,36; -0,08; 0,35 de altura) → (0,36; 0,08; 0,35 de altura). Toque: pé direito, peito em 0,52 s. Corpo no fim: 0,40 m/s, rumo 0°, tronco 0°. Peso no esquerdo; o joelho direito sobe e o peito do pé, esticado, espera a bola.
- **Bote:** protegido nenhuma; vulnerável 0,00–0,50 s.
- **Se errar:** A bola escapa do pé.
- **Emenda em:** qualquer outro (0,05–0,60 s).

#### Embaixadinha (domina) ★☆☆☆☆ — `embaixada_fim`

- **Serve para:** Deixar a bola cair e sair com ela.
- **Comando:** faz parte de embaixadinha
- **Entrada:** 0,00–3,00 m/s (escrito para 0,50) · **saída:** reto à frente, ~3,00 m/s · **duração:** 0,50 s
- **Fases:**
  1. **cai** (0,34 s, bola fora do pé, bola no ar) — bola (0,36; -0,08; 0,35 de altura) → (0,42; 0,00). Sem toque. Corpo no fim: 1,00 m/s, rumo 0°, tronco 0°. O pé acompanha a bola na descida.
  2. **pisa** (0,16 s) — bola (0,42; 0,00) → (0,40; 0,00). Toque: pé direito, peito em 0,34 s. Corpo no fim: 3,00 m/s, rumo 0°, tronco 0°. Amacia no chão e sai com ela.
- **Bote:** protegido nenhuma; vulnerável 0,00–0,50 s.
- **Se errar:** Ela quica longe do pé.
- **Emenda em:** qualquer outro (0,34–0,60 s).

#### Levanta para o voleio ★☆☆☆☆ — `levanta_voleio`

- **Serve para:** Da embaixadinha, ajeitar a bola à frente para bater sem deixá-la cair. **Contra:** Ninguém em cima.
- **Comando:** esquerdo para a frente
- **Entrada:** 0,00–3,00 m/s (escrito para 0,80) · **saída:** reto à frente, ~2,00 m/s · **duração:** 0,14 s
- **Fases:**
  1. **solta** (0,14 s, bola no ar) — bola (0,36; 0,08; 0,35 de altura) → (0,46; 0,08; 0,85 de altura). Sem toque. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. O peito do pé a manda para a frente, à altura do peito; o esquerdo firma para o voleio.
- **Bote:** protegido nenhuma; vulnerável 0,00–0,12 s.
- **Se errar:** Sobe pouco e foge para a frente.

### 2 estrelas

#### Finta de corpo ★★☆☆☆ — `finta_corpo`

- **Serve para:** Ganhar meio metro em velocidade sem tocar na bola: o corpo vende um lado e a bola sai pelo outro. **Contra:** Marcador de frente a 1,5–4 m, recuando ou parado; inútil contra quem já está colado.
- **Comando:** →
- **Entrada:** 3,00–8,30 m/s (escrito para 5,50) · **saída:** 43° para a direita, ~7,00 m/s · **duração:** 0,46 s
- **Fases:**
  1. **ginga** (0,20 s) — bola (0,35; 0,00) → (0,42; 0,10). Sem toque. Corpo no fim: 4,30 m/s, rumo -17°, tronco -13°. Passo largo do pé esquerdo para a esquerda; ombro esquerdo cai, bacia desliza 8 cm para a esquerda; cabeça e olhar vão para a esquerda; braço esquerdo abre. A bola segue rolando sozinha.
  2. **toque** (0,10 s) — bola (0,42; 0,10) → (0,35; 0,22). Toque: pé direito, fora em 0,20 s. Corpo no fim: 5,40 m/s, rumo 34°, tronco 26°. O pé esquerdo empurra o chão para a direita (é a perna da finta que dá a arrancada); a parte de fora do pé direito leva a bola na diagonal; ombros voltam primeiro, cabeça já olha a saída.
  3. **arrancada** (0,16 s) — bola (0,35; 0,22) → (0,29; 0,28). Sem toque. Corpo no fim: 7,00 m/s, rumo 43°, tronco 41°. Tronco baixo e projetado, passos curtos e rápidos; braços em 90°.
- **Bote:** protegido 0,14–0,30 s; vulnerável 0,00–0,10 s, 0,38–0,46 s.
- **Engana:** lado para a esquerda, pico em 0,15 s (janela 0,05–0,25 s), força 0,60.
- **Se errar:** A finta não convence e o toque sai longo: bola a ~1 m, à frente do marcador.
- **Emenda em:** Corte (0,34–0,60 s), Pedalada (0,34–0,60 s), Drible do Garrincha (0,34–0,60 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte.

#### Puxada para trás ★★☆☆☆ — `puxada`

- **Serve para:** Fugir do bote e voltar: pisa na bola, puxa com a sola e sai para trás. **Contra:** Marcador colado ou chegando rápido de frente; perto da linha lateral.
- **Comando:** ↓ · ou RB + esquerdo para trás
- **Entrada:** 0,00–6,00 m/s (escrito para 4,00) · **saída:** para trás, ~4,60 m/s · **duração:** 0,76 s
- **Fases:**
  1. **pisa** (0,18 s) — bola (0,35; 0,00) → (0,30; 0,00). Toque: pé direito, sola em 0,13 s. Corpo no fim: 1,40 m/s, rumo 0°, tronco 6°. Freada forte: tronco recua, joelho de apoio (esquerdo) dobra; o pé direito sobe e a sola pousa em cima da bola, calcanhar baixo; braços abrem para equilibrar.
  2. **arrasta** (0,18 s) — bola (0,30; 0,00) → (-0,05; 0,10). Toque: pé direito, sola (contato de 0,16 s) em 0,18 s. Corpo no fim: 0,30 m/s, rumo 0°, tronco 69°. A sola rola a bola para trás passando ao lado do pé de apoio; o corpo gira para a direita sobre o pé esquerdo, ombro direito abrindo para trás; cabeça acompanha a bola.
  3. **vira** (0,24 s) — bola (-0,05; 0,10) → (-0,30; 0,04). Sem toque. Corpo no fim: 2,80 m/s, rumo 180°, tronco 180°. Termina a meia-volta; o pé direito pousa já apontando para trás; tronco à frente no novo rumo; braços trocam.
  4. **saida** (0,16 s) — bola (-0,30; 0,04) → (-0,38; 0,00). Toque: pé direito, peito em 0,60 s. Corpo no fim: 4,60 m/s, rumo 180°, tronco 180°. Primeiro toque de condução no novo rumo; passos curtos de arrancada.
- **Bote:** protegido 0,16–0,46 s; vulnerável 0,00–0,14 s, 0,60–0,76 s. Ganha de quem já se jogou no bote.
- **Engana:** freio, pico em 0,18 s (janela 0,08–0,30 s), força 0,35.
- **Se errar:** A sola escorrega na bola: ela passa por baixo do corpo e para 1 m atrás.
- **Emenda em:** Corte (0,58–0,90 s), Pedalada (0,58–0,90 s), Virada de Cruyff (0,58–0,90 s).
- **Reserva** (quem tem 2+ estrelas a menos): Meia-volta.

#### Pedalada ★★☆☆☆ — `pedalada`

- **Serve para:** Fazer o marcador dar um passo para o lado errado e sair pelo outro, sem perder o embalo. **Contra:** Marcador de frente a 1,5–3,5 m, parado ou recuando.
- **Comando:** ↑
- **Entrada:** 0,00–7,50 m/s (escrito para 5,00) · **saída:** 32° para a esquerda, ~7,00 m/s · **duração:** 0,55 s
- **Fases:**
  1. **adianta** (0,10 s) — bola (0,35; 0,00) → (0,42; 0,01). Sem toque. Corpo no fim: 4,30 m/s, rumo -10°, tronco -7°. Último passo curto com o pé esquerdo ao lado da bola; tronco inclinado à frente (pedalada boa é baixa e rápida).
  2. **pedala** (0,26 s) — bola (0,42; 0,01) → (0,44; -0,14). Sem toque. Corpo no fim: 4,10 m/s, rumo 19°, tronco 18°. A perna direita passa por cima da bola de dentro para fora, pé baixo (poucos centímetros acima dela) e pousa à direita; bacia desliza para a direita, ombro direito cai, cabeça vai junto; braço direito abre.
  3. **saida** (0,19 s) — bola (0,44; -0,14) → (0,34; -0,21). Toque: pé esquerdo, fora em 0,36 s. Corpo no fim: 7,00 m/s, rumo -32°, tronco -30°. O pé direito que pousou empurra o chão para a esquerda; a parte de fora do pé esquerdo leva a bola na diagonal; ombros voltam primeiro, tronco baixo na arrancada.
- **Bote:** protegido 0,16–0,38 s; vulnerável 0,00–0,12 s, 0,44–0,55 s.
- **Engana:** lado para a direita, pico em 0,27 s (janela 0,12–0,38 s), força 0,70.
- **Se errar:** A perna bate na bola ao passar: ela rola 1 m à frente, para o marcador.
- **Emenda em:** Corte (0,42–0,69 s), Elástico (0,42–0,69 s), Finta de corpo (0,42–0,69 s), Pedalada (0,42–0,69 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte.

#### Virada de Cruyff ★★☆☆☆ — `cruyff`

- **Serve para:** Fingir o passe ou o cruzamento e virar por trás da perna de apoio. **Contra:** Marcador que vem fechar o passe ou o cruzamento, pelo lado ou de frente.
- **Comando:** B, A + trás
- **Entrada:** 1,00–7,00 m/s (escrito para 4,50) · **saída:** 138° para a esquerda, ~4,80 m/s · **duração:** 0,58 s
- **Fases:**
  1. **finta** (0,22 s) — bola (0,35; 0,00) → (0,18; 0,08). Sem toque. Corpo no fim: 2,40 m/s, rumo 7°, tronco 10°. Pé esquerdo plantado ao lado e à esquerda da bola, como num passe; perna direita vai para trás armando; braço esquerdo abre, tronco sobre a bola, cabeça olha para onde iria o passe.
  2. **toque** (0,12 s) — bola (0,18; 0,08) → (-0,15; -0,18). Toque: pé direito, dentro em 0,22 s. Corpo no fim: 1,00 m/s, rumo -69°, tronco -80°. Em vez de chutar, o pé direito passa por cima da bola e a parte de dentro a empurra para trás, por trás da perna de apoio; o corpo gira para a esquerda sobre o pé esquerdo, ombros puxando.
  3. **vira** (0,24 s) — bola (-0,15; -0,18) → (-0,29; -0,27). Sem toque. Corpo no fim: 4,80 m/s, rumo -138°, tronco -138°. Completa a virada, tronco à frente no rumo novo, cabeça levanta; braços trocam forte para acelerar.
- **Bote:** protegido 0,18–0,40 s; vulnerável 0,00–0,12 s, 0,46–0,58 s.
- **Engana:** chute, pico em 0,18 s (janela 0,08–0,28 s), força 0,55.
- **Se errar:** O toque por trás sai forte: a bola passa do corpo e para longe.
- **Emenda em:** Corte (0,46–0,72 s), Pedalada (0,46–0,72 s).
- **Reserva** (quem tem 2+ estrelas a menos): Meia-volta.

#### Troca de pé ★★☆☆☆ — `troca_pe`

- **Serve para:** Tirar a bola do pé do marcador no instante do bote, passando-a de um pé para o outro. **Contra:** Marcador que se joga no bote de frente, em espaço curto (meio-campo congestionado).
- **Comando:** LB + →
- **Entrada:** 0,00–5,50 m/s (escrito para 3,50) · **saída:** 34° para a esquerda, ~5,20 m/s · **duração:** 0,44 s
- **Fases:**
  1. **prepara** (0,12 s) — bola (0,35; 0,00) → (0,31; 0,08). Sem toque. Corpo no fim: 3,20 m/s, rumo 11°, tronco 6°. Pés afastados na largura dos ombros, bola um pouco para o lado direito; bacia baixa, braços abertos; olhar nos pés do marcador.
  2. **passa** (0,14 s) — bola (0,31; 0,08) → (0,28; -0,18). Toque: pé direito, dentro em 0,12 s. Corpo no fim: 3,20 m/s, rumo -29°, tronco -6°. A parte de dentro do pé direito passa a bola cruzando à frente do corpo até o pé esquerdo; o corpo já dá um passo na diagonal esquerda; ombros quase não giram.
  3. **leva** (0,18 s) — bola (0,28; -0,18) → (0,33; -0,22). Toque: pé esquerdo, dentro em 0,26 s. Corpo no fim: 5,20 m/s, rumo -34°, tronco -32°. A parte de dentro do pé esquerdo empurra a bola à frente na diagonal (os dois toques formam um L); arrancada curta passando pelo lado do marcador.
- **Bote:** protegido 0,10–0,30 s; vulnerável 0,34–0,44 s. Ganha de quem já se jogou no bote.
- **Engana:** lado para a direita, pico em 0,10 s (janela 0,02–0,18 s), força 0,35.
- **Se errar:** O primeiro toque passa do pé esquerdo: a bola foge 0,9 m para o lado.
- **Emenda em:** Troca de pé (0,32–0,58 s), Corte (0,32–0,58 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte.

#### Rolinho ★★☆☆☆ — `rolinho`

- **Serve para:** Rolar a bola com a sola cruzando à frente do corpo e sair pelo lado com a parte de fora do outro pé. **Contra:** Marcador de frente, perto, em espaço curto.
- **Comando:** → segurado
- **Entrada:** 0,00–5,00 m/s (escrito para 3,00) · **saída:** 37° para a esquerda, ~5,60 m/s · **duração:** 0,51 s
- **Fases:**
  1. **rola** (0,22 s) — bola (0,35; 0,00) → (0,32; 0,02) → (0,30; -0,20). Toque: pé direito, sola (contato de 0,11 s) em 0,10 s. Corpo no fim: 2,40 m/s, rumo -20°, tronco -6°. A sola direita pousa na bola e a rola da direita para a esquerda à frente do corpo; peso no pé esquerdo, que dá um pulinho para sair do caminho; braços abertos, tronco ereto sobre a bola.
  2. **leva** (0,13 s) — bola (0,30; -0,20) → (0,40; -0,30). Toque: pé esquerdo, fora em 0,22 s. Corpo no fim: 3,60 m/s, rumo -40°, tronco -29°. A parte de fora do pé esquerdo leva a bola na diagonal; o pé direito pousa e empurra o chão.
  3. **saida** (0,16 s) — bola (0,40; -0,30) → (0,33; -0,24). Sem toque. Corpo no fim: 5,60 m/s, rumo -37°, tronco -37°. Arrancada curta, tronco à frente.
- **Bote:** protegido 0,08–0,28 s; vulnerável 0,34–0,51 s. Ganha de quem já se jogou no bote.
- **Se errar:** A sola rola demais: a bola passa do pé esquerdo e para 1 m ao lado.
- **Emenda em:** Corte (0,36–0,64 s), Pedalada (0,36–0,64 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte.

#### Tesoura ★★☆☆☆ — `tesoura`

- **Serve para:** Como a pedalada, mas a perna passa por fora e pela frente da bola: vende a saída com a parte de fora. **Contra:** Marcador de frente que já conhece a pedalada; a 1,5–3,5 m.
- **Comando:** →↗↑
- **Entrada:** 1,00–7,50 m/s (escrito para 5,00) · **saída:** 36° para a esquerda, ~7,00 m/s · **duração:** 0,62 s
- **Fases:**
  1. **adianta** (0,13 s) — bola (0,35; 0,00) → (0,36; 0,01). Sem toque. Corpo no fim: 5,80 m/s, rumo -9°, tronco -6°. O pé esquerdo pisa atrás e ao lado da bola e a perna direita se recolhe, como quem vai tocar com a parte de fora do direito.
  2. **tesoura** (0,30 s) — bola (0,36; 0,01) → (0,34; -0,12). Sem toque. Corpo no fim: 5,50 m/s, rumo 17°, tronco 19°. A perna direita sai pela direita da bola e passa pela frente dela, de fora para dentro, pousando à esquerda; quadril e ombros abrem para a direita na primeira metade; cabeça vende a direita.
  3. **saida** (0,19 s) — bola (0,34; -0,12) → (0,34; -0,23). Toque: pé esquerdo, fora em 0,43 s. Corpo no fim: 7,00 m/s, rumo -36°, tronco -34°. Parte de fora do pé esquerdo leva a bola; arrancada com a perna direita.
- **Bote:** protegido 0,20–0,45 s; vulnerável 0,00–0,15 s, 0,51–0,62 s.
- **Engana:** lado para a direita, pico em 0,30 s (janela 0,16–0,42 s), força 0,65.
- **Se errar:** A perna esbarra na bola: rola 1 m à frente.
- **Emenda em:** Corte (0,49–0,76 s), Elástico (0,49–0,76 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte.

#### Finge que vai e volta ★★☆☆☆ — `finta_frente_vira`

- **Serve para:** Fazer que segue em frente, com o corpo inteiro, e voltar com a bola na sola. **Contra:** Marcador recuando de frente ou correndo ao lado.
- **Comando:** ↓, ↓
- **Entrada:** 0,00–7,00 m/s (escrito para 4,00) · **saída:** para trás, ~4,80 m/s · **duração:** 0,81 s
- **Fases:**
  1. **finge** (0,24 s) — bola (0,35; 0,00) → (0,24; 0,02). Sem toque. Corpo no fim: 3,20 m/s, rumo 0°, tronco -5°. O pé direito passa por cima da bola e estica à frente, como quem arranca; tronco e cabeça vão para a frente.
  2. **puxa** (0,17 s) — bola (0,24; 0,02) → (-0,05; 0,10). Toque: pé direito, sola (contato de 0,14 s) em 0,24 s. Corpo no fim: 0,60 m/s, rumo 0°, tronco 69°. Na volta, a sola do mesmo pé pega a bola e a traz para trás; o corpo gira para a direita sobre o pé esquerdo.
  3. **vira** (0,24 s) — bola (-0,05; 0,10) → (-0,30; 0,04). Sem toque. Corpo no fim: 2,80 m/s, rumo 180°, tronco 180°. Completa a meia-volta, o pé direito já pousa apontado para trás.
  4. **saida** (0,16 s) — bola (-0,30; 0,04) → (-0,38; 0,00). Toque: pé direito, peito em 0,65 s. Corpo no fim: 4,80 m/s, rumo 180°, tronco 180°. Primeiro toque no rumo novo; arranca.
- **Bote:** protegido 0,22–0,54 s; vulnerável 0,00–0,18 s, 0,66–0,81 s. Ganha de quem já se jogou no bote.
- **Engana:** velocidade, pico em 0,18 s (janela 0,06–0,30 s), força 0,65.
- **Se errar:** A sola escorrega: a bola passa por baixo dele e para 1 m atrás.
- **Emenda em:** qualquer outro (0,64–0,95 s).
- **Reserva** (quem tem 2+ estrelas a menos): Meia-volta.

#### Bola para o alto ★★☆☆☆ — `chute_alto`

- **Serve para:** Na embaixadinha, mandar a bola bem alto para ganhar tempo. **Contra:** Só para enfeitar.
- **Comando:** LT + RB segurado
- **Entrada:** 0,00–2,40 m/s (escrito para 0,40) · **saída:** parado · **duração:** 1,20 s
- **Fases:**
  1. **sobe** (1,20 s, bola fora do pé, bola no ar) — bola (0,36; 0,08; 0,35 de altura) → (0,36; 0,08; 0,35 de altura). Toque: pé direito, peito em 1,20 s. Corpo no fim: 0,30 m/s, rumo 0°, tronco 0°. O peito do pé a manda acima da cabeça; ele olha para cima e se ajeita embaixo dela.
- **Bote:** protegido nenhuma; vulnerável 0,00–1,18 s.
- **Engana:** altura, pico em 0,40 s (janela 0,15–0,80 s), força 0,40.
- **Se errar:** Sobe torta e cai a 1,2 m.
- **Emenda em:** qualquer outro (0,05–1,30 s).
- **Reserva** (quem tem 2+ estrelas a menos): Embaixadinha.

### 3 estrelas

#### Drible do Garrincha ★★★☆☆ — `garrincha`

- **Serve para:** Na ponta, ginga para dentro e explode por fora com a parte de fora do pé. **Contra:** Lateral parado de frente, esperando; melhor com o jogador quase parado.
- **Comando:** ←↙↓↘→
- **Entrada:** 0,00–7,00 m/s (escrito para 4,00) · **saída:** 33° para a direita, ~7,60 m/s · **duração:** 0,50 s
- **Fases:**
  1. **ginga** (0,22 s) — bola (0,35; 0,00) → (0,38; 0,12). Sem toque. Corpo no fim: 3,40 m/s, rumo -26°, tronco -17°. Passo para dentro (esquerda), ombro esquerdo cai, bacia vai junto; o pé direito finge tocar a bola para dentro e passa ao lado dela sem encostar; cabeça e olhar para dentro.
  2. **empurra** (0,10 s) — bola (0,38; 0,12) → (0,44; 0,27). Toque: pé direito, fora em 0,22 s. Corpo no fim: 5,40 m/s, rumo 34°, tronco 23°. O mesmo pé direito volta e empurra a bola com a parte de fora para a diagonal de fora; a perna esquerda estende com força (joelho dobra e estica); tronco baixo.
  3. **arranca** (0,18 s) — bola (0,44; 0,27) → (0,37; 0,24). Sem toque. Corpo no fim: 7,60 m/s, rumo 33°, tronco 32°. Arrancada: passos curtos, tronco projetado, braços fortes.
- **Bote:** protegido 0,16–0,32 s; vulnerável 0,00–0,11 s, 0,40–0,50 s.
- **Engana:** lado para a esquerda, pico em 0,16 s (janela 0,05–0,27 s), força 0,75.
- **Se errar:** O empurrão sai longo: bola a 1,2 m, na corrida do marcador.
- **Emenda em:** Corte (0,38–0,64 s).
- **Reserva** (quem tem 2+ estrelas a menos): Finta de corpo.

#### Pedalada dupla ★★★☆☆ — `pedalada_dupla`

- **Serve para:** Duas pedaladas seguidas: quando o marcador não caiu na primeira, a segunda o tira do pé. **Contra:** Marcador de frente que espera a 2–4 m.
- **Comando:** ↑, ↑ · começa igual a `pedalada` e decide até 0,34 s
- **Entrada:** 0,00–6,50 m/s (escrito para 5,00) · **saída:** 30° para a direita, ~7,00 m/s · **duração:** 0,79 s
- **Fases:**
  1. **adianta** (0,10 s) — bola (0,35; 0,00) → (0,42; 0,01). Sem toque. Corpo no fim: 4,30 m/s, rumo -10°, tronco -7°. Igual à pedalada.
  2. **pedala** (0,26 s) — bola (0,42; 0,01) → (0,44; -0,14). Sem toque. Corpo no fim: 4,10 m/s, rumo 19°, tronco 18°. Igual à pedalada: perna direita por cima, de dentro para fora; ombro e bacia para a direita.
  3. **pedala2** (0,24 s) — bola (0,44; -0,14) → (0,48; 0,02). Sem toque. Corpo no fim: 3,80 m/s, rumo -19°, tronco -18°. A perna esquerda passa por cima da bola de dentro para fora; o peso vai para a esquerda; ombro esquerdo cai, cabeça acompanha.
  4. **saida** (0,19 s) — bola (0,48; 0,02) → (0,35; 0,20). Toque: pé direito, fora em 0,60 s. Corpo no fim: 7,00 m/s, rumo 30°, tronco 29°. O pé esquerdo, que acabou de pedalar, pisa aberto e empurra o chão para a direita; a parte de fora do pé direito leva a bola na diagonal; arrancada baixa.
- **Bote:** protegido 0,16–0,34 s, 0,44–0,62 s; vulnerável 0,00–0,12 s, 0,35–0,43 s, 0,68–0,79 s.
- **Engana:** lado para a direita, pico em 0,27 s (janela 0,12–0,38 s), força 0,65; lado para a esquerda, pico em 0,50 s (janela 0,38–0,62 s), força 0,75.
- **Se errar:** A bola rola demais durante as pedaladas: fica 1,1 m à frente.
- **Emenda em:** Corte (0,66–0,93 s), Elástico (0,66–0,93 s).
- **Reserva** (quem tem 2+ estrelas a menos): Pedalada.

#### Roleta ★★★☆☆ — `roleta`

- **Serve para:** Passar pelo marcador que chega de frente girando o corpo inteiro entre ele e a bola. **Contra:** Marcador que vem rápido no bote de frente ou na diagonal.
- **Comando:** ↓↙←↖↑ · começa igual a `puxada` e decide até 0,18 s
- **Entrada:** 1,00–6,00 m/s (escrito para 4,00) · **saída:** 29° para a direita, ~5,40 m/s · **duração:** 0,84 s
- **Fases:**
  1. **pisa** (0,18 s) — bola (0,35; 0,00) → (0,30; 0,00). Toque: pé direito, sola em 0,13 s. Corpo no fim: 1,40 m/s, rumo 0°, tronco 6°. Igual à puxada: sola direita em cima da bola.
  2. **arrasta** (0,18 s) — bola (0,30; 0,00) → (0,10; 0,12). Toque: pé direito, sola (contato de 0,16 s) em 0,18 s. Corpo no fim: 1,80 m/s, rumo 52°, tronco 97°. A sola direita puxa a bola enquanto o pé direito pousa e o corpo gira para a direita; braços abertos de contrapeso, cabeça puxa o giro, centro de gravidade baixo.
  3. **troca** (0,20 s) — bola (0,10; 0,12) → (0,15; 0,12). Toque: pé esquerdo, sola (contato de 0,12 s) em 0,42 s. Corpo no fim: 2,40 m/s, rumo 52°, tronco 229°. De costas para o marcador, a sola esquerda pega a bola e a puxa junto com o giro; ombros e cabeça já viram para a saída.
  4. **saida** (0,28 s) — bola (0,15; 0,12) → (0,35; 0,20). Toque: pé direito, peito em 0,77 s. Corpo no fim: 5,40 m/s, rumo 29°, tronco 388°. Fecha a volta de frente para o jogo, deslocado para o lado do giro; tronco à frente, arrancada.
- **Bote:** protegido 0,16–0,56 s; vulnerável 0,00–0,14 s, 0,68–0,84 s. Ganha de quem já se jogou no bote.
- **Se errar:** A segunda sola não pega: a bola escapa 1 m para o lado no meio do giro.
- **Emenda em:** Corte (0,66–0,98 s), Pedalada (0,66–0,98 s).
- **Reserva** (quem tem 2+ estrelas a menos): Puxada para trás.

#### Corte por trás da perna ★★★☆☆ — `corte_atras`

- **Serve para:** Em velocidade, passar o pé de apoio da bola e cortá-la por trás dele, deixando o marcador embalado. **Contra:** Marcador correndo junto, ao lado ou recuando rápido.
- **Comando:** LT + B, A + lado
- **Entrada:** 4,00–8,30 m/s (escrito para 6,50) · **saída:** 109° para a esquerda, ~6,40 m/s · **duração:** 0,60 s
- **Fases:**
  1. **passada** (0,16 s) — bola (0,35; 0,00) → (0,10; 0,02). Sem toque. Corpo no fim: 4,80 m/s, rumo 3°, tronco 6°. O pé esquerdo pousa à frente e à esquerda da bola (o corpo passa da bola); tronco baixa e começa a recuar para frear.
  2. **corte** (0,12 s) — bola (0,10; 0,02) → (-0,05; -0,30). Toque: pé direito, dentro em 0,16 s. Corpo no fim: 2,60 m/s, rumo -74°, tronco -69°. A parte de dentro do pé direito bate na bola por trás da perna esquerda, mandando-a para a esquerda e um pouco para trás; ombros giram para a esquerda, braço direito cruza.
  3. **saida** (0,32 s) — bola (-0,05; -0,30) → (-0,13; -0,38). Sem toque. Corpo no fim: 6,40 m/s, rumo -109°, tronco -109°. Gira sobre o pé esquerdo e sai atrás da bola, tronco baixo.
- **Bote:** protegido 0,14–0,34 s; vulnerável 0,00–0,12 s, 0,44–0,58 s. Ganha de quem já se jogou no bote.
- **Engana:** velocidade, pico em 0,15 s (janela 0,04–0,24 s), força 0,65.
- **Se errar:** O corte sai forte e para trás: bola a 1,2 m.
- **Emenda em:** Corte (0,46–0,74 s), Pedalada (0,46–0,74 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte.

#### Puxada em V ★★★☆☆ — `puxada_v`

- **Serve para:** Fingir o passe à frente, puxar com a sola e levar a bola para o outro lado com a parte de dentro. **Contra:** Marcador que vem fechar o passe; espaço curto.
- **Comando:** ↓, →
- **Entrada:** 0,00–5,00 m/s (escrito para 3,00) · **saída:** 103° para a esquerda, ~4,60 m/s · **duração:** 0,65 s
- **Fases:**
  1. **finta** (0,18 s) — bola (0,35; 0,00) → (0,33; 0,02). Sem toque. Corpo no fim: 1,60 m/s, rumo 0°, tronco 9°. O pé direito vem como num passe e para em cima da bola; ombros abrem para o passe, cabeça olha o alvo falso.
  2. **puxa** (0,15 s) — bola (0,33; 0,02) → (0,12; 0,06). Toque: pé direito, sola (contato de 0,13 s) em 0,18 s. Corpo no fim: 0,60 m/s, rumo 0°, tronco -17°. A sola puxa a bola para perto; joelho de apoio dobrado, tronco ereto.
  3. **leva** (0,13 s) — bola (0,12; 0,06) → (0,02; -0,25). Toque: pé direito, dentro em 0,33 s. Corpo no fim: 2,20 m/s, rumo -74°, tronco -69°. A parte de dentro do mesmo pé leva a bola cruzando à frente da perna esquerda; o corpo vira para a esquerda.
  4. **saida** (0,19 s) — bola (0,02; -0,25) → (-0,09; -0,39). Sem toque. Corpo no fim: 4,60 m/s, rumo -103°, tronco -103°. Sai pelo lado, tronco à frente.
- **Bote:** protegido 0,16–0,42 s; vulnerável 0,00–0,14 s, 0,50–0,65 s.
- **Engana:** chute, pico em 0,15 s (janela 0,05–0,24 s), força 0,50.
- **Se errar:** O último toque sai forte: a bola foge para o lado.
- **Emenda em:** Corte (0,50–0,79 s), Pedalada (0,50–0,79 s).
- **Reserva** (quem tem 2+ estrelas a menos): Virada de Cruyff.

#### Calcanhar à frente ★★★☆☆ — `calcanhar_frente`

- **Serve para:** Passar o pé da bola, trazê-la com o calcanhar para o outro pé e sair de novo em frente: o marcador freia à toa. **Contra:** Marcador correndo ao lado ou recuando.
- **Comando:** ↑, ↓
- **Entrada:** 1,50–8,00 m/s (escrito para 5,00) · **saída:** reto à frente, ~7,00 m/s · **duração:** 0,59 s
- **Fases:**
  1. **passa** (0,17 s) — bola (0,35; 0,00) → (0,17; 0,00). Sem toque. Corpo no fim: 4,70 m/s, rumo 0°, tronco 3°. O pé direito passa por cima da bola e pisa à frente dela; o tronco segue ereto, sem avisar.
  2. **calcanhar** (0,11 s) — bola (0,17; 0,00) → (0,03; -0,10). Toque: pé direito, calcanhar em 0,17 s. Corpo no fim: 4,60 m/s, rumo 0°, tronco -2°. O calcanhar direito a devolve curta para o pé esquerdo, que vem de trás.
  3. **empurra** (0,15 s) — bola (0,03; -0,10) → (0,40; -0,08). Toque: pé esquerdo, dentro em 0,28 s. Corpo no fim: 5,80 m/s, rumo 0°, tronco 0°. Sem quebrar a passada, a parte de dentro do esquerdo a empurra para a frente.
  4. **arranca** (0,16 s) — bola (0,40; -0,08) → (0,42; 0,00). Sem toque. Corpo no fim: 7,00 m/s, rumo 0°, tronco 0°. Tronco baixa e ele arranca.
- **Bote:** protegido 0,14–0,38 s; vulnerável 0,00–0,11 s, 0,45–0,59 s. Ganha de quem já se jogou no bote.
- **Engana:** freio, pico em 0,22 s (janela 0,10–0,34 s), força 0,60.
- **Se errar:** O calcanhar pega forte: a bola passa do pé esquerdo e fica para trás.
- **Emenda em:** qualquer outro (0,44–0,72 s).
- **Reserva** (quem tem 2+ estrelas a menos): Finta de corpo.

#### No peito ★★★☆☆ — `peito_ar`

- **Serve para:** Na embaixadinha, levar a bola ao peito e devolvê-la ao pé. **Contra:** Só para enfeitar.
- **Comando:** LT + R3, R3
- **Entrada:** 0,00–2,40 m/s (escrito para 0,40) · **saída:** parado · **duração:** 1,38 s
- **Fases:**
  1. **sobe** (0,72 s, bola fora do pé, bola no ar) — bola (0,36; 0,08; 0,35 de altura) → (0,27; 0,00; 1,28 de altura). Sem toque. Corpo no fim: 0,30 m/s, rumo 0°, tronco 0°. O pé a manda para o peito, que recua e abre para esperar.
  2. **cai** (0,66 s, bola fora do pé, bola no ar) — bola (0,27; 0,00; 1,28 de altura) → (0,36; 0,08; 0,35 de altura). Toque: peito em 0,72 s; pé direito, peito em 1,38 s. Corpo no fim: 0,30 m/s, rumo 0°, tronco 0°. O peito a empurra um palmo para cima e ela desce até o pé.
- **Bote:** protegido nenhuma; vulnerável 0,00–1,30 s.
- **Engana:** altura, pico em 0,50 s (janela 0,20–0,90 s), força 0,40.
- **Se errar:** Bate no ombro e cai a 1 m.
- **Emenda em:** qualquer outro (0,05–1,45 s).
- **Reserva** (quem tem 2+ estrelas a menos): Embaixadinha.

### 4 estrelas

#### Rolinho com pedalada ★★★★☆ — `rolinho_pedalada`

- **Serve para:** Rola a bola para um lado, pedala para o mesmo lado e sai para o outro: duas mentiras seguidas. **Contra:** Marcador de frente que acompanha bem o primeiro movimento.
- **Comando:** ← segurado, ↑ · começa igual a `rolinho` e decide até 0,20 s
- **Entrada:** 0,00–5,00 m/s (escrito para 3,00) · **saída:** 30° para a direita, ~6,00 m/s · **duração:** 0,67 s
- **Fases:**
  1. **rola** (0,22 s) — bola (0,35; 0,00) → (0,32; 0,02) → (0,30; -0,20). Toque: pé direito, sola (contato de 0,11 s) em 0,10 s. Corpo no fim: 2,40 m/s, rumo -20°, tronco -6°. Igual ao rolinho: sola direita rola a bola para a esquerda.
  2. **pedala** (0,26 s) — bola (0,30; -0,20) → (0,34; -0,12). Sem toque. Corpo no fim: 2,60 m/s, rumo -20°, tronco -17°. A perna esquerda passa por cima da bola de dentro para fora; ombro esquerdo cai, bacia vai para a esquerda: parece que vai sair por ali.
  3. **saida** (0,19 s) — bola (0,34; -0,12) → (0,35; 0,20). Toque: pé direito, dentro em 0,48 s. Corpo no fim: 6,00 m/s, rumo 30°, tronco 29°. O pé esquerdo empurra o chão para a direita e a parte de dentro do pé direito leva a bola na diagonal direita.
- **Bote:** protegido 0,08–0,20 s, 0,28–0,48 s; vulnerável 0,54–0,67 s.
- **Engana:** lado para a esquerda, pico em 0,14 s (janela 0,04–0,22 s), força 0,50; lado para a esquerda, pico em 0,39 s (janela 0,26–0,50 s), força 0,75.
- **Se errar:** O toque de saída cruza demais: a bola foge 0,9 m para a direita.
- **Emenda em:** Corte (0,54–0,80 s), Elástico (0,54–0,80 s).
- **Reserva** (quem tem 2+ estrelas a menos): Rolinho.

#### Lambreta ★★★★☆ — `lambreta`

- **Serve para:** Prender a bola entre os pés, rolá-la pela panturrilha e jogá-la com o calcanhar por cima da própria cabeça e do marcador. **Contra:** Marcador de frente a 1,5–3,5 m, vindo ou esperando; atacante em corrida moderada.
- **Comando:** ↓, ↑, ↑ · começa igual a `chapeu` e decide até 0,22 s
- **Entrada:** 3,00–8,00 m/s (escrito para 5,00) · **saída:** reto à frente, ~4,00 m/s · **duração:** 2,02 s
- **Fases:**
  1. **puxa** (0,24 s) — bola (0,35; 0,00) → (0,22; 0,06). Toque: pé direito, sola (contato de 0,15 s) em 0,07 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. Igual ao chapéu: a sola direita puxa a bola para trás.
  2. **prende** (0,18 s) — bola (0,22; 0,06) → (-0,14; -0,06). Toque: pé direito, sola (contato de 0,16 s) em 0,24 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. A sola continua e deixa a bola entre os pés, encostada no calcanhar do pé esquerdo, que está à frente; joelhos dobrados.
  3. **sobe** (0,14 s) — bola (-0,14; -0,06) → (-0,36; -0,08; 0,36 de altura). Toque: pé direito, peito em 0,42 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. O peito do pé direito rola a bola subindo pela parte de trás da perna esquerda; braços abertos.
  4. **calcanhar** (0,07 s) — bola (-0,36; -0,08; 0,36 de altura) → (-0,29; -0,07; 0,72 de altura). Toque: pé esquerdo, calcanhar em 0,56 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. O calcanhar esquerdo chuta para cima e para trás num pulinho, a bola sobe pelas costas; tronco inclina à frente.
  5. **voo** (1,27 s, bola fora do pé, bola no ar) — bola (-0,29; -0,07; 0,72 de altura) → (0,50; 0,00). Sem toque. Corpo no fim: 4,00 m/s, rumo 0°, tronco 0°. Corre por um lado do marcador olhando a bola que passa por cima.
  6. **domina** (0,12 s) — bola (0,50; 0,00) → (0,40; 0,00). Toque: pé direito, peito em 1,90 s. Corpo no fim: 4,00 m/s, rumo 0°, tronco 0°. Amortece e segue.
- **Bote:** protegido 0,62–1,50 s; vulnerável 0,00–0,42 s, 1,76–2,02 s. Ganha de quem já se jogou no bote. A bola fica solta por um tempo (é de quem chegar).
- **Engana:** altura, pico em 0,63 s (janela 0,50–0,76 s), força 0,80.
- **Se errar:** O calcanhar pega mal: a bola cai nas costas do próprio jogador.
- **Emenda em:** Corte (1,90–2,14 s).
- **Reserva** (quem tem 2+ estrelas a menos): Calcanhar à frente.

#### Calcanhar com calcanhar ★★★★☆ — `calcanhar_duplo`

- **Serve para:** Em velocidade, um calcanhar joga no outro e a bola salta à frente, por cima do pé do marcador. **Contra:** Marcador de frente que estica a perna, ou correndo ao lado, com espaço atrás dele.
- **Comando:** ↑, ↓
- **Entrada:** 2,50–8,30 m/s (escrito para 5,50) · **saída:** reto à frente, ~7,60 m/s · **duração:** 0,74 s
- **Fases:**
  1. **passa** (0,14 s) — bola (0,35; 0,00) → (0,17; 0,00). Sem toque. Corpo no fim: 5,20 m/s, rumo 0°, tronco 3°. O pé direito pisa à frente da bola no meio da corrida.
  2. **calcanhar** (0,10 s) — bola (0,17; 0,00) → (0,02; -0,08). Toque: pé direito, calcanhar em 0,14 s. Corpo no fim: 5,20 m/s, rumo 0°, tronco -3°. O calcanhar direito bate nela contra o pé esquerdo.
  3. **salta** (0,38 s, bola fora do pé, bola no ar) — bola (0,02; -0,08) → (0,55; -0,02). Toque: pé esquerdo, dentro em 0,24 s. Corpo no fim: 7,20 m/s, rumo 0°, tronco 0°. O esquerdo, de lado, a espirra para a frente: ela salta um palmo e ele já está no pique.
  4. **segue** (0,12 s) — bola (0,55; -0,02) → (0,42; 0,00). Toque: pé direito, peito em 0,62 s. Corpo no fim: 7,60 m/s, rumo 0°, tronco 0°. Toque de corrida e segue.
- **Bote:** protegido 0,14–0,48 s; vulnerável 0,00–0,11 s, 0,62–0,74 s. Ganha de quem já se jogou no bote.
- **Engana:** velocidade, pico em 0,24 s (janela 0,10–0,38 s), força 0,60.
- **Se errar:** Espirra forte: a bola cai 1,6 m à frente, de quem chegar.
- **Emenda em:** qualquer outro (0,60–0,88 s).
- **Reserva** (quem tem 2+ estrelas a menos): Calcanhar à frente.

#### Giro ★★★★☆ — `giro`

- **Serve para:** Três quartos de volta sobre a bola, de sola em sola, e saída para o lado contrário ao do giro. **Contra:** Marcador colado de frente ou chegando no bote.
- **Comando:** ↘, ↘ · ou RB + ↓↙←↖↑ · começa igual a `puxada` e decide até 0,18 s
- **Entrada:** 0,00–6,00 m/s (escrito para 3,50) · **saída:** 86° para a esquerda, ~5,20 m/s · **duração:** 0,83 s
- **Fases:**
  1. **pisa** (0,18 s) — bola (0,35; 0,00) → (0,30; 0,00). Toque: pé direito, sola em 0,13 s. Corpo no fim: 1,40 m/s, rumo 0°, tronco 6°. Igual à puxada: freia, dobra o joelho de apoio e põe a sola direita em cima da bola; braços abrem.
  2. **arrasta** (0,17 s) — bola (0,30; 0,00) → (0,06; 0,08). Toque: pé direito, sola (contato de 0,15 s) em 0,18 s. Corpo no fim: 0,90 m/s, rumo 0°, tronco 97°. A sola traz a bola e o corpo já gira para a direita, de costas para o marcador; braços abertos.
  3. **troca** (0,20 s) — bola (0,06; 0,08) → (-0,02; -0,10). Toque: pé esquerdo, sola (contato de 0,12 s) em 0,41 s. Corpo no fim: 1,60 m/s, rumo -74°, tronco 212°. A sola esquerda recebe e a leva no giro.
  4. **saida** (0,28 s) — bola (-0,02; -0,10) → (0,03; -0,39). Toque: pé direito, peito em 0,75 s. Corpo no fim: 5,20 m/s, rumo -86°, tronco 274°. Fecha a volta já de frente para o lado e arranca.
- **Bote:** protegido 0,16–0,56 s; vulnerável 0,00–0,14 s, 0,69–0,83 s. Ganha de quem já se jogou no bote.
- **Se errar:** A segunda sola não pega: a bola escapa 1 m para o outro lado.
- **Emenda em:** qualquer outro (0,67–0,97 s).
- **Reserva** (quem tem 2+ estrelas a menos): Roleta.

#### Para e vira ★★★★☆ — `para_e_vira`

- **Serve para:** Correndo, matar a bola com a sola e sair de lado com o outro pé, sem dar tempo de o marcador frear. **Contra:** Marcador correndo ao lado ou recuando no pique.
- **Comando:** ↑, →
- **Entrada:** 2,50–8,30 m/s (escrito para 5,50) · **saída:** 77° para a direita, ~6,20 m/s · **duração:** 0,65 s
- **Fases:**
  1. **mata** (0,20 s) — bola (0,35; 0,00) → (0,26; 0,02). Toque: pé direito, sola (contato de 0,06 s) em 0,13 s. Corpo no fim: 2,20 m/s, rumo 0°, tronco 6°. Freada seca no pé esquerdo; a sola direita trava a bola no lugar; o tronco recua.
  2. **passa** (0,09 s) — bola (0,26; 0,02) → (0,16; 0,02). Sem toque. Corpo no fim: 1,20 m/s, rumo 0°, tronco 23°. O corpo chega em cima dela; o direito pisa aberto.
  3. **corta** (0,14 s) — bola (0,16; 0,02) → (0,14; 0,27). Toque: pé esquerdo, dentro em 0,29 s. Corpo no fim: 2,80 m/s, rumo 72°, tronco 63°. A parte de dentro do pé esquerdo a empurra para a direita, cruzando à frente.
  4. **saida** (0,22 s) — bola (0,14; 0,27) → (0,09; 0,39). Sem toque. Corpo no fim: 6,20 m/s, rumo 77°, tronco 77°. Explode para o lado.
- **Bote:** protegido 0,18–0,44 s; vulnerável 0,00–0,14 s, 0,52–0,65 s. Ganha de quem já se jogou no bote.
- **Engana:** velocidade, pico em 0,18 s (janela 0,06–0,30 s), força 0,70.
- **Se errar:** A sola não trava: a bola segue em frente sem ele.
- **Emenda em:** qualquer outro (0,50–0,79 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte por trás da perna.

#### Rolinho com corte ★★★★☆ — `rolinho_corte`

- **Serve para:** Rolar a bola para um lado e cortá-la de volta com o outro pé, antes de o marcador trocar o peso. **Contra:** Marcador de frente que acompanha o rolinho.
- **Comando:** ← segurado + esquerdo ao contrário
- **Entrada:** 0,00–5,50 m/s (escrito para 3,00) · **saída:** 63° para a direita, ~5,80 m/s · **duração:** 0,61 s
- **Fases:**
  1. **rola** (0,22 s) — bola (0,35; 0,00) → (0,32; 0,02) → (0,30; -0,20). Toque: pé direito, sola (contato de 0,11 s) em 0,10 s. Corpo no fim: 2,40 m/s, rumo -20°, tronco -6°. Igual ao rolinho: a sola direita rola a bola da direita para a esquerda à frente do corpo.
  2. **corta** (0,12 s) — bola (0,30; -0,20) → (0,31; 0,08). Toque: pé esquerdo, dentro em 0,22 s. Corpo no fim: 2,60 m/s, rumo 34°, tronco 17°. A parte de dentro do pé esquerdo corta a bola para a direita; os ombros voltam de uma vez.
  3. **leva** (0,11 s) — bola (0,31; 0,08) → (0,27; 0,26). Toque: pé direito, fora em 0,34 s. Corpo no fim: 3,80 m/s, rumo 60°, tronco 49°. A parte de fora do direito a leva.
  4. **saida** (0,16 s) — bola (0,27; 0,26) → (0,18; 0,35). Sem toque. Corpo no fim: 5,80 m/s, rumo 63°, tronco 63°. Arrancada curta.
- **Bote:** protegido 0,10–0,38 s; vulnerável 0,00–0,08 s, 0,46–0,61 s. Ganha de quem já se jogou no bote.
- **Engana:** lado para a esquerda, pico em 0,18 s (janela 0,06–0,30 s), força 0,75.
- **Se errar:** O corte sai forte: a bola passa do pé direito.
- **Emenda em:** qualquer outro (0,46–0,75 s).
- **Reserva** (quem tem 2+ estrelas a menos): Rolinho.

#### Finta de passe ★★★★☆ — `finta_passe`

- **Serve para:** Parado, fazer que passa: o pé vai até a bola e passa por cima dela. **Contra:** Marcador que fecha a linha do passe.
- **Comando:** devagar, X, A
- **Entrada:** 0,00–3,60 m/s (escrito para 1,00) · **saída:** reto à frente, ~1,60 m/s · **duração:** 0,52 s
- **Fases:**
  1. **arma** (0,18 s) — bola (0,35; 0,00) → (0,33; 0,04). Sem toque. Corpo no fim: 0,60 m/s, rumo 0°, tronco 10°. Pé esquerdo ao lado da bola, perna direita para trás com o pé aberto; a cabeça olha o companheiro.
  2. **passa** (0,18 s) — bola (0,33; 0,04) → (0,32; 0,02). Sem toque. Corpo no fim: 0,40 m/s, rumo 0°, tronco -13°. A perna vem como no passe e o pé passa por cima da bola sem tocar; o ombro fecha.
  3. **pisa** (0,16 s) — bola (0,32; 0,02) → (0,35; 0,00). Toque: pé direito, sola em 0,42 s. Corpo no fim: 1,60 m/s, rumo 0°, tronco 0°. A sola volta e assenta na bola: segue com ela.
- **Bote:** protegido 0,18–0,36 s; vulnerável 0,00–0,15 s, 0,42–0,52 s.
- **Engana:** chute, pico em 0,24 s (janela 0,12–0,36 s), força 0,80.
- **Se errar:** O pé pega de raspão: a bola escapa 0,9 m à frente.
- **Emenda em:** qualquer outro (0,40–0,66 s).
- **Reserva** (quem tem 2+ estrelas a menos): Finta de chute.

#### Finta de passe e sai ★★★★☆ — `finta_passe_sai`

- **Serve para:** A finta de passe com saída na diagonal, no mesmo gesto. **Contra:** Marcador que se joga na linha do passe.
- **Comando:** devagar, X, A + direção
- **Entrada:** 0,00–4,50 m/s (escrito para 1,50) · **saída:** 43° para a esquerda, ~5,40 m/s · **duração:** 0,67 s
- **Fases:**
  1. **arma** (0,18 s) — bola (0,35; 0,00) → (0,33; 0,04). Sem toque. Corpo no fim: 0,90 m/s, rumo 0°, tronco 10°. Igual à finta de passe.
  2. **passa** (0,17 s) — bola (0,33; 0,04) → (0,31; 0,05). Sem toque. Corpo no fim: 0,80 m/s, rumo 0°, tronco -11°. O pé passa por cima da bola sem tocar e volta por trás dela.
  3. **leva** (0,12 s) — bola (0,31; 0,05) → (0,33; -0,17). Toque: pé direito, dentro em 0,35 s. Corpo no fim: 2,60 m/s, rumo -40°, tronco -29°. A parte de dentro do mesmo pé a leva para a esquerda.
  4. **saida** (0,20 s) — bola (0,33; -0,17) → (0,29; -0,27). Sem toque. Corpo no fim: 5,40 m/s, rumo -43°, tronco -43°. Arranca.
- **Bote:** protegido 0,18–0,46 s; vulnerável 0,00–0,15 s, 0,54–0,67 s.
- **Engana:** chute, pico em 0,24 s (janela 0,12–0,36 s), força 0,80.
- **Se errar:** O toque sai longo: bola a 1,1 m.
- **Emenda em:** qualquer outro (0,52–0,80 s).
- **Reserva** (quem tem 2+ estrelas a menos): Finta de chute.

#### Rolinhos rápidos ★★★★☆ — `rolinhos_rapidos`

- **Serve para:** Passar a bola de sola em sola, enquanto quiser, até o marcador se mexer. **Contra:** Marcador que espera de frente.
- **Comando:** ↓ segurado
- **Entrada:** 0,00–4,60 m/s (escrito para 2,00) · **saída:** reto à frente, ~3,00 m/s · **duração:** 0,57 s
- **Fases:**
  1. **rola** (0,22 s) — bola (0,35; 0,00) → (0,32; 0,02) → (0,30; -0,20). Toque: pé direito, sola (contato de 0,11 s) em 0,10 s. Corpo no fim: 1,70 m/s, rumo -6°, tronco -3°. Igual ao rolinho: a sola direita rola a bola da direita para a esquerda à frente do corpo.
  2. **volta** (0,19 s) — bola (0,30; -0,20) → (0,30; -0,20) → (0,31; 0,16). Toque: pé esquerdo, sola (contato de 0,12 s) em 0,26 s. Corpo no fim: 1,60 m/s, rumo 6°, tronco 3°. A sola esquerda a rola de volta, num pulinho de um pé para o outro.
  3. **solta** (0,16 s) — bola (0,31; 0,16) → (0,41; 0,02). Toque: pé direito, dentro em 0,41 s. Corpo no fim: 3,00 m/s, rumo 0°, tronco 0°. Solta com a parte de dentro do direito e segue.
- **Bote:** protegido 0,12–0,38 s; vulnerável 0,00–0,08 s, 0,44–0,57 s. Ganha de quem já se jogou no bote.
- **Engana:** lado para a esquerda, pico em 0,16 s (janela 0,06–0,26 s), força 0,40.
- **Se errar:** A sola escapa: a bola rola 0,9 m à frente.
- **Emenda em:** qualquer outro (0,42–0,70 s).
- **Reserva** (quem tem 2+ estrelas a menos): Rolinho.

#### Rolinhos (seguindo) ★★★★☆ — `rolo`

- **Serve para:** A volta que se repete nos rolinhos rápidos.
- **Comando:** faz parte de rolinhos rápidos
- **Entrada:** 0,00–4,60 m/s (escrito para 1,80) · **saída:** reto à frente, ~3,00 m/s · **duração:** 0,52 s
- **Fases:**
  1. **esquerda** (0,18 s) — bola (0,31; 0,16) → (0,31; 0,16) → (0,30; -0,18). Toque: pé direito, sola (contato de 0,12 s) em 0,02 s. Corpo no fim: 1,70 m/s, rumo -6°, tronco -3°. Sola direita, para a esquerda.
  2. **direita** (0,18 s) — bola (0,30; -0,18) → (0,30; -0,18) → (0,31; 0,16). Toque: pé esquerdo, sola (contato de 0,12 s) em 0,21 s. Corpo no fim: 1,70 m/s, rumo 6°, tronco 3°. Sola esquerda, para a direita.
  3. **solta** (0,16 s) — bola (0,31; 0,16) → (0,41; 0,02). Toque: pé direito, dentro em 0,36 s. Corpo no fim: 3,00 m/s, rumo 0°, tronco 0°. Solta com a parte de dentro do direito e segue.
- **Bote:** protegido 0,08–0,32 s; vulnerável 0,39–0,52 s. Ganha de quem já se jogou no bote.
- **Engana:** lado para a esquerda, pico em 0,12 s (janela 0,03–0,22 s), força 0,30.
- **Se errar:** A sola escapa: a bola rola 0,9 m à frente.
- **Emenda em:** qualquer outro (0,37–0,65 s).
- **Reserva** (quem tem 2+ estrelas a menos): Rolinho.

#### Puxada com calcanhar ★★★★☆ — `puxada_calcanhar`

- **Serve para:** Puxar com a sola e, no mesmo pé, sair de lado com o calcanhar, por trás da perna de apoio. **Contra:** Marcador colado de frente que avança na puxada.
- **Comando:** LB + ↓, → · começa igual a `puxada` e decide até 0,18 s
- **Entrada:** 0,00–6,00 m/s (escrito para 3,50) · **saída:** 83° para a esquerda, ~5,00 m/s · **duração:** 0,74 s
- **Fases:**
  1. **pisa** (0,18 s) — bola (0,35; 0,00) → (0,30; 0,00). Toque: pé direito, sola em 0,13 s. Corpo no fim: 1,40 m/s, rumo 0°, tronco 6°. Igual à puxada: freia, dobra o joelho de apoio e põe a sola direita em cima da bola; braços abrem.
  2. **puxa** (0,16 s) — bola (0,30; 0,00) → (0,03; 0,05). Toque: pé direito, sola (contato de 0,08 s) em 0,18 s. Corpo no fim: 0,60 m/s, rumo 0°, tronco -9°. A sola traz a bola até ao lado do pé de apoio.
  3. **calcanhar** (0,15 s) — bola (0,03; 0,05) → (-0,05; -0,27). Toque: pé direito, calcanhar em 0,34 s. Corpo no fim: 1,80 m/s, rumo -74°, tronco -57°. O pé vira para fora e o calcanhar a manda por trás da perna de apoio; o tronco já cai para a esquerda.
  4. **saida** (0,25 s) — bola (-0,05; -0,27) → (0,05; -0,39). Sem toque. Corpo no fim: 5,00 m/s, rumo -83°, tronco -83°. Gira sobre o esquerdo e arranca.
- **Bote:** protegido 0,16–0,47 s; vulnerável 0,00–0,14 s, 0,59–0,74 s. Ganha de quem já se jogou no bote.
- **Engana:** freio, pico em 0,20 s (janela 0,08–0,32 s), força 0,45.
- **Se errar:** O calcanhar pega torto: a bola foge para trás.
- **Emenda em:** qualquer outro (0,58–0,88 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte por trás da perna.

#### Troca de faixa ★★★★☆ — `troca_faixa`

- **Serve para:** Correndo, passar a bola e o corpo inteiro para a faixa do lado, e seguir em frente. **Contra:** Marcador de frente que fecha o corredor em que ele vem.
- **Comando:** LB + → segurado
- **Entrada:** 1,50–8,00 m/s (escrito para 5,00) · **saída:** 17° para a esquerda, ~6,60 m/s · **duração:** 0,58 s
- **Fases:**
  1. **rola** (0,26 s) — bola (0,35; 0,00) → (0,33; 0,03) → (0,33; -0,27). Toque: pé direito, sola (contato de 0,14 s) em 0,10 s. Corpo no fim: 4,40 m/s, rumo -41°, tronco -7°. A sola direita rola a bola para a esquerda e o corpo salta junto, de lado, sem virar o peito.
  2. **segura** (0,14 s) — bola (0,33; -0,27) → (0,38; -0,13). Toque: pé esquerdo, dentro em 0,26 s. Corpo no fim: 4,80 m/s, rumo -34°, tronco -7°. A parte de dentro do esquerdo corta o deslize e a endireita.
  3. **saida** (0,18 s) — bola (0,38; -0,13) → (0,40; -0,12). Sem toque. Corpo no fim: 6,60 m/s, rumo -17°, tronco -16°. Segue em frente, na faixa nova.
- **Bote:** protegido 0,10–0,36 s; vulnerável 0,00–0,09 s, 0,44–0,58 s. Ganha de quem já se jogou no bote.
- **Engana:** velocidade, pico em 0,18 s (janela 0,06–0,30 s), força 0,50.
- **Se errar:** A sola rola demais: a bola passa do pé esquerdo.
- **Emenda em:** qualquer outro (0,42–0,72 s).
- **Reserva** (quem tem 2+ estrelas a menos): Rolinho.

#### Roleta de três toques ★★★★☆ — `roleta_tres`

- **Serve para:** A volta inteira sobre a bola com um toque a mais, para sair de lado. **Contra:** Marcador que chega rápido de frente e outro que fecha a saída da roleta.
- **Comando:** LT + ↓, → · começa igual a `puxada` e decide até 0,18 s
- **Entrada:** 0,00–6,00 m/s (escrito para 3,50) · **saída:** 72° para a direita, ~5,40 m/s · **duração:** 1,00 s
- **Fases:**
  1. **pisa** (0,18 s) — bola (0,35; 0,00) → (0,30; 0,00). Toque: pé direito, sola em 0,13 s. Corpo no fim: 1,40 m/s, rumo 0°, tronco 6°. Igual à puxada: freia, dobra o joelho de apoio e põe a sola direita em cima da bola; braços abrem.
  2. **arrasta** (0,18 s) — bola (0,30; 0,00) → (0,10; 0,12). Toque: pé direito, sola (contato de 0,16 s) em 0,18 s. Corpo no fim: 1,50 m/s, rumo 34°, tronco 103°. Primeiro toque: a sola direita puxa e ele vira de costas.
  3. **troca** (0,20 s) — bola (0,10; 0,12) → (0,12; 0,16). Toque: pé esquerdo, sola (contato de 0,12 s) em 0,42 s. Corpo no fim: 1,90 m/s, rumo 57°, tronco 241°. Segundo: a sola esquerda a leva no giro.
  4. **fecha** (0,20 s) — bola (0,12; 0,16) → (0,12; 0,22). Sem toque. Corpo no fim: 2,60 m/s, rumo 69°, tronco 378°. O corpo fecha a volta por cima dela.
  5. **saida** (0,24 s) — bola (0,12; 0,22) → (0,13; 0,38). Toque: pé direito, fora em 0,83 s. Corpo no fim: 5,40 m/s, rumo 72°, tronco 432°. Terceiro: a parte de fora do direito a leva para o lado.
- **Bote:** protegido 0,16–0,62 s; vulnerável 0,00–0,14 s, 0,84–1,00 s. Ganha de quem já se jogou no bote.
- **Se errar:** O segundo toque não pega: a bola escapa 1 m para o lado.
- **Emenda em:** qualquer outro (0,82–1,12 s).
- **Reserva** (quem tem 2+ estrelas a menos): Roleta.

#### Puxada com giro ★★★★☆ — `puxada_giro`

- **Serve para:** Puxar com a sola e, girando pelo lado do pé de apoio, sair para trás na diagonal. **Contra:** Marcador de frente que se adianta na puxada.
- **Comando:** ↓, → · começa igual a `puxada` e decide até 0,18 s
- **Entrada:** 0,00–6,00 m/s (escrito para 3,50) · **saída:** 115° para a esquerda, ~5,00 m/s · **duração:** 0,77 s
- **Fases:**
  1. **pisa** (0,18 s) — bola (0,35; 0,00) → (0,30; 0,00). Toque: pé direito, sola em 0,13 s. Corpo no fim: 1,40 m/s, rumo 0°, tronco 6°. Igual à puxada: freia, dobra o joelho de apoio e põe a sola direita em cima da bola; braços abrem.
  2. **arrasta** (0,17 s) — bola (0,30; 0,00) → (-0,02; 0,06). Toque: pé direito, sola (contato de 0,15 s) em 0,18 s. Corpo no fim: 0,50 m/s, rumo 0°, tronco -52°. A sola a traz para baixo do corpo, que já vira para a esquerda.
  3. **leva** (0,16 s) — bola (-0,02; 0,06) → (-0,12; -0,20). Toque: pé direito, dentro em 0,35 s. Corpo no fim: 1,90 m/s, rumo -103°, tronco -109°. Sem pisar, a parte de dentro do mesmo pé a leva por trás; giro sobre o esquerdo.
  4. **saida** (0,26 s) — bola (-0,12; -0,20) → (-0,17; -0,36). Sem toque. Corpo no fim: 5,00 m/s, rumo -115°, tronco -115°. Sai na diagonal de trás, tronco baixo.
- **Bote:** protegido 0,16–0,48 s; vulnerável 0,00–0,14 s, 0,62–0,77 s. Ganha de quem já se jogou no bote.
- **Engana:** freio, pico em 0,20 s (janela 0,08–0,32 s), força 0,45.
- **Se errar:** O segundo toque sai forte: a bola foge para trás.
- **Emenda em:** qualquer outro (0,60–0,90 s).
- **Reserva** (quem tem 2+ estrelas a menos): Puxada em V.

#### Pulinho com a bola ★★★★☆ — `pulinho`

- **Serve para:** Parado, prender a bola entre os pés e saltar com ela por cima do bote. **Contra:** Bote no chão com ele parado.
- **Comando:** parado, LB + R3
- **Entrada:** 0,00–2,40 m/s (escrito para 0,50) · **saída:** reto à frente, ~1,80 m/s · **duração:** 0,88 s
- **Fases:**
  1. **prende** (0,24 s) — bola (0,35; 0,00) → (0,33; 0,00) → (0,16; 0,00). Toque: pé direito, sola (contato de 0,05 s) em 0,12 s. Corpo no fim: 0,40 m/s, rumo 0°, tronco 0°. A sola traz a bola para o meio e os dois pés a apertam; joelhos dobram.
  2. **pula** (0,48 s, bola fora do pé, bola no ar) — bola (0,16; 0,00) → (0,30; 0,00). Toque: pé direito, dentro em 0,24 s. Corpo no fim: 1,20 m/s, rumo 0°, tronco 0°. Salta com a bola presa entre os pés; joelhos sobem, braços abrem.
  3. **assenta** (0,16 s) — bola (0,30; 0,00) → (0,35; 0,00). Toque: pé direito, sola em 0,77 s. Corpo no fim: 1,80 m/s, rumo 0°, tronco 0°. Pousa e segue com a sola nela.
- **Bote:** protegido 0,24–0,66 s; vulnerável 0,00–0,20 s, 0,74–0,88 s. Ganha de quem já se jogou no bote.
- **Engana:** altura, pico em 0,32 s (janela 0,22–0,46 s), força 0,50.
- **Se errar:** A bola escapa dos pés no salto.
- **Emenda em:** qualquer outro (0,74–1,00 s).
- **Reserva** (quem tem 2+ estrelas a menos): Levantada.

#### Quatro toques ★★★★☆ — `quatro_toques`

- **Serve para:** Três toques rápidos de um pé para o outro e a sola que volta: ninguém sabe em qual deles entrar. **Contra:** Marcador perto, de frente, esperando a hora do bote.
- **Comando:** LT + ↓, ↓
- **Entrada:** 0,00–5,00 m/s (escrito para 2,50) · **saída:** para trás, ~4,60 m/s · **duração:** 0,90 s
- **Fases:**
  1. **prepara** (0,10 s) — bola (0,35; 0,00) → (0,33; 0,09). Sem toque. Corpo no fim: 2,00 m/s, rumo 6°, tronco 5°. Base larga, pés vivos.
  2. **um** (0,12 s) — bola (0,33; 0,09) → (0,32; -0,13). Toque: pé direito, dentro em 0,10 s. Corpo no fim: 1,60 m/s, rumo -11°, tronco -6°. Dentro do direito para o esquerdo.
  3. **dois** (0,12 s) — bola (0,32; -0,13) → (0,30; 0,11). Toque: pé esquerdo, dentro em 0,22 s. Corpo no fim: 1,20 m/s, rumo 11°, tronco 7°. Dentro do esquerdo para o direito.
  4. **tres** (0,17 s) — bola (0,30; 0,11) → (-0,05; 0,12). Toque: pé direito, sola (contato de 0,14 s) em 0,34 s. Corpo no fim: 0,40 m/s, rumo 0°, tronco 74°. A sola direita a puxa e o corpo gira.
  5. **vira** (0,23 s) — bola (-0,05; 0,12) → (-0,30; 0,05). Sem toque. Corpo no fim: 2,70 m/s, rumo 180°, tronco 180°. Meia-volta.
  6. **quatro** (0,16 s) — bola (-0,30; 0,05) → (-0,38; 0,00). Toque: pé direito, peito em 0,74 s. Corpo no fim: 4,60 m/s, rumo 180°, tronco 180°. Último toque, já indo embora.
- **Bote:** protegido 0,12–0,30 s, 0,38–0,62 s; vulnerável 0,00–0,09 s, 0,75–0,90 s. Ganha de quem já se jogou no bote.
- **Engana:** lado para a esquerda, pico em 0,16 s (janela 0,06–0,24 s), força 0,40.
- **Se errar:** O segundo toque foge: a bola rola 0,9 m à frente.
- **Emenda em:** qualquer outro (0,73–1,04 s).
- **Reserva** (quem tem 2+ estrelas a menos): Puxada para trás.

#### Drible da vaca de letra ★★★★☆ — `ponte`

- **Serve para:** O drible da vaca com o pé passando por trás da perna de apoio: a bola sai pelo lado que ninguém espera. **Contra:** Marcador de frente a 2–4,5 m, com espaço atrás dele.
- **Comando:** LT + RB, RB
- **Entrada:** 2,50–8,30 m/s (escrito para 5,50) · **saída:** 37° para a direita, ~7,60 m/s · **duração:** 1,02 s
- **Fases:**
  1. **letra** (0,22 s) — bola (0,35; 0,00) → (0,26; -0,13) → (0,50; -0,30). Toque: pé direito, dentro em 0,15 s. Corpo no fim: 5,40 m/s, rumo 20°, tronco 14°. O esquerdo pisa à direita da bola; a perna direita cruza por trás dele e a parte de dentro a manda pela esquerda do marcador; o corpo já sai para a direita.
  2. **contorna** (0,80 s, bola fora do pé) — bola (0,50; -0,30) → (1,30; -1,15) → (0,32; 0,23). Sem toque. Corpo no fim: 7,60 m/s, rumo 37°, tronco 36°. Descruza as pernas e passa no pique pelo outro lado, com o ombro à frente.
- **Bote:** protegido nenhuma; vulnerável 0,00–0,14 s. A bola fica solta por um tempo (é de quem chegar).
- **Engana:** velocidade, pico em 0,18 s (janela 0,08–0,32 s), força 0,70.
- **Se errar:** Sai na direção do marcador: bola a 2 m, de ninguém.
- **Emenda em:** qualquer outro (0,92–1,14 s).
- **Reserva** (quem tem 2+ estrelas a menos): Drible da vaca.

#### Giro de primeira ★★★★☆ — `giro_primeira`

- **Serve para:** Receber já girando: o primeiro toque leva a bola para o rumo em que ela vinha. **Contra:** Marcador nas costas de quem recebe.
- **Comando:** LB + RB ao receber
- **Entrada:** 0,00–5,00 m/s (escrito para 1,50) · **saída:** para trás, ~5,00 m/s · **duração:** 0,54 s
- **Fases:**
  1. **abre** (0,10 s) — bola (0,35; 0,00) → (0,26; 0,12). Sem toque. Corpo no fim: 0,80 m/s, rumo 0°, tronco 29°. Abre a bacia para a direita, já olhando por cima do ombro.
  2. **leva** (0,20 s) — bola (0,26; 0,12) → (-0,12; 0,24). Toque: pé direito, fora em 0,10 s. Corpo no fim: 1,60 m/s, rumo 149°, tronco 126°. A parte de fora do direito amacia e a deixa correr ao lado do corpo, que gira com ela.
  3. **saida** (0,24 s) — bola (-0,12; 0,24) → (-0,39; 0,03). Toque: pé esquerdo, dentro em 0,38 s. Corpo no fim: 5,00 m/s, rumo 180°, tronco 180°. O esquerdo a ajeita e ele arranca de frente para o jogo.
- **Bote:** protegido 0,08–0,34 s; vulnerável 0,42–0,54 s. Ganha de quem já se jogou no bote.
- **Engana:** velocidade, pico em 0,16 s (janela 0,04–0,28 s), força 0,70.
- **Se errar:** O toque sai forte: ela corre 1,1 m sem ele.
- **Emenda em:** qualquer outro (0,42–0,68 s).
- **Reserva** (quem tem 2+ estrelas a menos): Meia-volta.

### 5 estrelas

#### Elástico ★★★★★ — `elastico`

- **Serve para:** Dois toques do mesmo pé num instante: a parte de fora mostra um lado, a de dentro leva para o outro. **Contra:** Marcador de frente a 1–2,5 m, parado; melhor saindo de pouca velocidade.
- **Comando:** →↘↓↙←
- **Entrada:** 0,00–6,00 m/s (escrito para 3,00) · **saída:** 54° para a esquerda, ~6,20 m/s · **duração:** 0,54 s
- **Fases:**
  1. **prepara** (0,12 s) — bola (0,35; 0,00) → (0,34; 0,06). Sem toque. Corpo no fim: 2,40 m/s, rumo 0°, tronco 3°. Bola um pouco à direita do pé direito, joelhos dobrados, peso no esquerdo.
  2. **fora** (0,14 s) — bola (0,34; 0,06) → (0,37; 0,22). Toque: pé direito, fora em 0,12 s. Corpo no fim: 2,40 m/s, rumo 29°, tronco 17°. A parte de fora do pé direito empurra a bola para a direita; tornozelo solto; bacia e ombros inclinam para a direita, cabeça junto.
  3. **dentro** (0,10 s) — bola (0,37; 0,22) → (0,36; -0,12). Toque: pé direito, dentro em 0,26 s. Corpo no fim: 2,60 m/s, rumo -40°, tronco -32°. Sem pousar, o pé contorna a bola e a parte de dentro a traz para a esquerda; a perna esquerda dá o passo para a esquerda; ombros viram de uma vez.
  4. **saida** (0,18 s) — bola (0,36; -0,12) → (0,23; -0,32). Sem toque. Corpo no fim: 6,20 m/s, rumo -54°, tronco -54°. Arrancada explosiva para a esquerda, tronco baixo.
- **Bote:** protegido 0,16–0,36 s; vulnerável 0,00–0,11 s, 0,42–0,54 s.
- **Engana:** lado para a direita, pico em 0,22 s (janela 0,12–0,32 s), força 0,85.
- **Se errar:** O segundo toque não pega: a bola fica do lado do primeiro, 0,8 m fora.
- **Emenda em:** Corte (0,42–0,68 s), Pedalada (0,42–0,68 s), Finta de corpo (0,42–0,68 s).
- **Reserva** (quem tem 2+ estrelas a menos): Drible do Garrincha.

#### Chapéu ★★★★★ — `chapeu`

- **Serve para:** Levantar a bola por cima do marcador que vem para cima e buscá-la atrás dele. **Contra:** Marcador chegando rápido de frente, a 1–2 m. Ruim com ele longe: a bola cai no pé dele.
- **Comando:** LB + ↑ segurado
- **Entrada:** 0,00–5,50 m/s (escrito para 3,00) · **saída:** reto à frente, ~5,00 m/s · **duração:** 1,61 s
- **Fases:**
  1. **puxa** (0,24 s) — bola (0,35; 0,00) → (0,22; 0,06). Toque: pé direito, sola (contato de 0,15 s) em 0,07 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. A sola direita puxa a bola um palmo para trás; peso no pé esquerdo, bacia baixa, olhar no marcador.
  2. **cava** (0,10 s) — bola (0,22; 0,06) → (0,40; 0,06; 0,42 de altura). Toque: pé direito, bico em 0,24 s. Corpo no fim: 2,60 m/s, rumo 0°, tronco 0°. Enquanto a bola rola de volta, o bico do pé direito entra por baixo dela e sobe (cavadinha); pulinho no pé esquerdo, braços sobem para equilibrar.
  3. **voo** (1,15 s, bola fora do pé, bola no ar) — bola (0,40; 0,06; 0,42 de altura) → (0,55; 0,00). Sem toque. Corpo no fim: 5,00 m/s, rumo 0°, tronco 0°. Corre por um lado do marcador olhando a bola no ar; ombro à frente para passar.
  4. **domina** (0,12 s) — bola (0,55; 0,00) → (0,40; 0,00). Toque: pé direito, peito em 1,49 s. Corpo no fim: 5,00 m/s, rumo 0°, tronco 0°. Amortece a bola que quica e segue conduzindo.
- **Bote:** protegido 0,32–1,06 s; vulnerável 0,00–0,22 s, 1,35–1,61 s. Ganha de quem já se jogou no bote. A bola fica solta por um tempo (é de quem chegar).
- **Engana:** altura, pico em 0,34 s (janela 0,24–0,48 s), força 0,70.
- **Se errar:** A bola sobe pouco e bate no marcador (resolvido pelo choque com o corpo).
- **Emenda em:** Corte (1,50–1,72 s).
- **Reserva** (quem tem 2+ estrelas a menos): Lambreta.

#### Corte de letra ★★★★★ — `letra`

- **Serve para:** Com a bola do lado do pé ruim, cortar com o pé bom passando a perna por trás da perna de apoio. **Contra:** Marcador que fecha o lado do pé bom ou espera o cruzamento.
- **Comando:** LT + B, A + trás
- **Entrada:** 1,00–7,00 m/s (escrito para 4,00) · **saída:** 69° para a esquerda, ~5,20 m/s · **duração:** 0,52 s
- **Fases:**
  1. **ajeita** (0,20 s) — bola (0,35; 0,00) → (0,30; -0,25). Sem toque. Corpo no fim: 3,00 m/s, rumo 9°, tronco 14°. A bola vai para a esquerda do corpo; o pé esquerdo pousa à direita dela; o corpo abre como para cruzar com o direito; braço esquerdo abre alto.
  2. **cruza** (0,12 s) — bola (0,30; -0,25) → (0,32; -0,42). Toque: pé direito, dentro em 0,26 s. Corpo no fim: 2,60 m/s, rumo -40°, tronco -20°. A perna direita passa por trás da esquerda, joelhos levemente dobrados, e a parte de dentro do pé direito empurra a bola mais para a esquerda; tronco inclina sobre a perna de apoio.
  3. **saida** (0,20 s) — bola (0,32; -0,42) → (0,15; -0,39). Sem toque. Corpo no fim: 5,20 m/s, rumo -69°, tronco -69°. Desenrosca as pernas pousando o pé direito à frente e sai pela esquerda.
- **Bote:** protegido 0,18–0,36 s; vulnerável 0,00–0,14 s, 0,40–0,52 s.
- **Engana:** chute, pico em 0,20 s (janela 0,09–0,30 s), força 0,55.
- **Se errar:** O pé pega mal por trás da perna: a bola sai fraca para o lado e o jogador se enrosca.
- **Emenda em:** Corte (0,40–0,66 s), Pedalada (0,40–0,66 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte por trás da perna.

#### Elástico invertido ★★★★★ — `elastico_invertido`

- **Serve para:** O elástico ao contrário: a parte de dentro mostra o lado do pé ruim, a de fora leva para o lado do pé bom. **Contra:** Marcador que já espera o elástico normal.
- **Comando:** ←↙↓↘→
- **Entrada:** 0,00–6,00 m/s (escrito para 3,00) · **saída:** 54° para a direita, ~6,20 m/s · **duração:** 0,54 s
- **Fases:**
  1. **prepara** (0,12 s) — bola (0,35; 0,00) → (0,34; -0,02). Sem toque. Corpo no fim: 2,40 m/s, rumo 0°, tronco -3°. Bola à frente do pé direito, joelhos dobrados.
  2. **dentro** (0,14 s) — bola (0,34; -0,02) → (0,36; -0,22). Toque: pé direito, dentro em 0,12 s. Corpo no fim: 2,40 m/s, rumo -29°, tronco -17°. A parte de dentro do pé direito leva a bola para a esquerda; ombros e bacia vendem a esquerda.
  3. **fora** (0,10 s) — bola (0,36; -0,22) → (0,36; 0,16). Toque: pé direito, fora em 0,26 s. Corpo no fim: 2,60 m/s, rumo 40°, tronco 32°. O pé contorna a bola por cima e a parte de fora a traz para a direita; o pé esquerdo empurra o chão.
  4. **saida** (0,18 s) — bola (0,36; 0,16) → (0,23; 0,32). Sem toque. Corpo no fim: 6,20 m/s, rumo 54°, tronco 54°. Arrancada para a direita, tronco baixo.
- **Bote:** protegido 0,16–0,36 s; vulnerável 0,00–0,11 s, 0,42–0,54 s.
- **Engana:** lado para a esquerda, pico em 0,22 s (janela 0,12–0,32 s), força 0,85.
- **Se errar:** O toque de fora não pega: a bola fica do lado do primeiro toque.
- **Emenda em:** Corte (0,42–0,68 s), Pedalada (0,42–0,68 s).
- **Reserva** (quem tem 2+ estrelas a menos): Drible do Garrincha.

#### Chapéu de costas ★★★★★ — `chapeu_costas`

- **Serve para:** De costas para o marcador colado, levantar a bola e jogá-la por cima da própria cabeça e da dele, e girar. **Contra:** Marcador colado nas costas (pivô recebendo de costas).
- **Comando:** ↑, ↑, ↓
- **Entrada:** 0,00–3,50 m/s (escrito para 1,50) · **saída:** para trás, ~4,50 m/s · **duração:** 1,50 s
- **Fases:**
  1. **levanta** (0,18 s) — bola (0,35; 0,00) → (0,34; 0,06) → (0,30; 0,20; 0,40 de altura). Toque: pé direito, bico em 0,09 s. Corpo no fim: 1,00 m/s, rumo 0°, tronco 0°. O bico do pé direito entra por baixo da bola e a levanta enquanto o pé esquerdo dá um pulinho; braços abrem, costas contra o marcador.
  2. **toca** (0,10 s) — bola (0,30; 0,20; 0,40 de altura) → (0,20; 0,28; 0,85 de altura). Toque: pé direito, peito em 0,18 s. Corpo no fim: 1,00 m/s, rumo 0°, tronco 17°. Sem deixar cair, o peito do pé direito sobe e joga a bola para trás por cima da cabeça; tronco inclina à frente para abrir o arco.
  3. **voo** (1,10 s, bola fora do pé, bola no ar) — bola (0,20; 0,28; 0,85 de altura) → (-0,45; 0,00). Sem toque. Corpo no fim: 4,50 m/s, rumo 180°, tronco 180°. Gira para a direita por fora do marcador e corre para onde a bola vai cair.
  4. **domina** (0,12 s) — bola (-0,45; 0,00) → (-0,40; 0,00). Toque: pé direito, peito em 1,38 s. Corpo no fim: 4,50 m/s, rumo 180°, tronco 180°. Amortece e segue.
- **Bote:** protegido 0,28–0,94 s; vulnerável 0,00–0,18 s, 1,24–1,50 s. Ganha de quem já se jogou no bote. A bola fica solta por um tempo (é de quem chegar).
- **Engana:** altura, pico em 0,26 s (janela 0,16–0,38 s), força 0,80.
- **Se errar:** A bola não passa por cima: bate na cabeça ou no ombro do marcador (choque com o corpo).
- **Emenda em:** Corte (1,40–1,60 s).
- **Reserva** (quem tem 2+ estrelas a menos): Roleta.

#### Abracadabra ★★★★★ — `abracadabra`

- **Serve para:** Levar a bola por trás da perna de apoio com a parte de dentro e trazê-la de volta com a de fora, num pé só. **Contra:** Marcador de frente, perto, com o peso nos dois pés.
- **Comando:** ↓↙←↙↓↘→
- **Entrada:** 0,00–6,00 m/s (escrito para 3,00) · **saída:** 52° para a direita, ~6,20 m/s · **duração:** 0,60 s
- **Fases:**
  1. **prepara** (0,12 s) — bola (0,35; 0,00) → (0,28; 0,07). Sem toque. Corpo no fim: 2,40 m/s, rumo 0°, tronco 5°. O esquerdo pisa um pouco à frente da bola.
  2. **atras** (0,15 s) — bola (0,28; 0,07) → (0,06; -0,17). Toque: pé direito, dentro em 0,12 s. Corpo no fim: 2,00 m/s, rumo -26°, tronco -24°. A parte de dentro do direito a puxa por trás do pé de apoio; ombros e cabeça vendem a esquerda.
  3. **volta** (0,14 s) — bola (0,06; -0,17) → (0,24; 0,15). Toque: pé direito, fora em 0,27 s. Corpo no fim: 2,80 m/s, rumo 40°, tronco 26°. O mesmo pé contorna a bola e a parte de fora a traz para a direita, com o corpo voltando inteiro.
  4. **saida** (0,19 s) — bola (0,24; 0,15) → (0,25; 0,31). Sem toque. Corpo no fim: 6,20 m/s, rumo 52°, tronco 52°. Explode para a direita.
- **Bote:** protegido 0,14–0,40 s; vulnerável 0,00–0,11 s, 0,48–0,60 s. Ganha de quem já se jogou no bote.
- **Engana:** lado para a esquerda, pico em 0,25 s (janela 0,12–0,36 s), força 0,95.
- **Se errar:** O segundo toque não acha a bola: ela fica atrás, do outro lado.
- **Emenda em:** qualquer outro (0,46–0,74 s).
- **Reserva** (quem tem 2+ estrelas a menos): Drible do Garrincha.

#### Elástico triplo ★★★★★ — `elastico_triplo`

- **Serve para:** Dentro, fora, dentro: três toques do mesmo pé antes de o marcador escolher um lado. **Contra:** Marcador de frente que já esperou o elástico.
- **Comando:** ↓↘→↘↓↙←
- **Entrada:** 0,00–6,00 m/s (escrito para 2,80) · **saída:** 54° para a esquerda, ~6,20 m/s · **duração:** 0,65 s
- **Fases:**
  1. **prepara** (0,12 s) — bola (0,35; 0,00) → (0,34; 0,03). Sem toque. Corpo no fim: 2,30 m/s, rumo 0°, tronco 0°. Base baixa, peso no esquerdo.
  2. **dentro** (0,12 s) — bola (0,34; 0,03) → (0,35; -0,13). Toque: pé direito, dentro em 0,12 s. Corpo no fim: 2,20 m/s, rumo -23°, tronco -13°. Dentro: mostra a esquerda.
  3. **fora** (0,12 s) — bola (0,35; -0,13) → (0,37; 0,19). Toque: pé direito, fora em 0,24 s. Corpo no fim: 2,30 m/s, rumo 29°, tronco 17°. Fora: mostra a direita, com a bacia.
  4. **dentro2** (0,10 s) — bola (0,37; 0,19) → (0,36; -0,13). Toque: pé direito, dentro em 0,36 s. Corpo no fim: 2,60 m/s, rumo -40°, tronco -29°. Dentro de novo, e agora é de verdade.
  5. **saida** (0,19 s) — bola (0,36; -0,13) → (0,23; -0,32). Sem toque. Corpo no fim: 6,20 m/s, rumo -54°, tronco -54°. Arranca.
- **Bote:** protegido 0,14–0,44 s; vulnerável 0,00–0,11 s, 0,52–0,65 s.
- **Engana:** lado para a esquerda, pico em 0,20 s (janela 0,10–0,27 s), força 0,60; lado para a direita, pico em 0,34 s (janela 0,27–0,44 s), força 0,90.
- **Se errar:** O terceiro toque não pega: a bola fica do lado do segundo.
- **Emenda em:** qualquer outro (0,50–0,79 s).
- **Reserva** (quem tem 2+ estrelas a menos): Drible do Garrincha.

#### Rolinho com toquinho ★★★★★ — `rolinho_toque`

- **Serve para:** Rolar a bola de lado e, sem ela parar, levantá-la com o outro pé por cima da perna do marcador. **Contra:** Marcador que estica a perna no rolinho.
- **Comando:** → segurado, ↑ · começa igual a `rolinho` e decide até 0,22 s
- **Entrada:** 0,00–6,50 m/s (escrito para 3,50) · **saída:** 14° para a esquerda, ~6,00 m/s · **duração:** 0,80 s
- **Fases:**
  1. **rola** (0,22 s) — bola (0,35; 0,00) → (0,32; 0,02) → (0,30; -0,20). Toque: pé direito, sola (contato de 0,11 s) em 0,10 s. Corpo no fim: 2,40 m/s, rumo -20°, tronco -6°. Igual ao rolinho: a sola direita rola a bola da direita para a esquerda à frente do corpo.
  2. **cava** (0,44 s, bola fora do pé, bola no ar) — bola (0,30; -0,20) → (0,48; -0,13). Toque: pé esquerdo, bico em 0,22 s. Corpo no fim: 5,00 m/s, rumo -14°, tronco -13°. O bico do esquerdo a cava para a frente e ele salta por cima da perna.
  3. **segue** (0,14 s) — bola (0,48; -0,13) → (0,39; -0,10). Toque: pé direito, peito em 0,66 s. Corpo no fim: 6,00 m/s, rumo -14°, tronco -14°. Amortece correndo, com o direito.
- **Bote:** protegido 0,12–0,50 s; vulnerável 0,00–0,09 s, 0,66–0,80 s. Ganha de quem já se jogou no bote.
- **Engana:** lado para a esquerda, pico em 0,14 s (janela 0,04–0,22 s), força 0,50.
- **Se errar:** Cava demais: ela cai 1,3 m à frente.
- **Emenda em:** qualquer outro (0,66–0,94 s).
- **Reserva** (quem tem 2+ estrelas a menos): Rolinho com corte.

#### Rolinho com finta ★★★★★ — `rolinho_finta`

- **Serve para:** Rolar para um lado, fazer que segue com o outro pé sem tocar, e voltar. **Contra:** Marcador perto que acompanha o rolinho.
- **Comando:** ← segurado, → · começa igual a `rolinho` e decide até 0,22 s
- **Entrada:** 0,00–5,00 m/s (escrito para 2,50) · **saída:** 66° para a direita, ~5,80 m/s · **duração:** 0,81 s
- **Fases:**
  1. **rola** (0,22 s) — bola (0,35; 0,00) → (0,32; 0,02) → (0,30; -0,20). Toque: pé direito, sola (contato de 0,11 s) em 0,10 s. Corpo no fim: 2,40 m/s, rumo -20°, tronco -6°. Igual ao rolinho: a sola direita rola a bola da direita para a esquerda à frente do corpo.
  2. **finge** (0,20 s) — bola (0,30; -0,20) → (0,31; -0,14). Sem toque. Corpo no fim: 1,90 m/s, rumo -20°, tronco -16°. O pé esquerdo passa rente à bola, como quem a leva com a parte de fora; ombro esquerdo cai.
  3. **volta** (0,12 s) — bola (0,31; -0,14) → (0,31; 0,12). Toque: pé esquerdo, dentro em 0,42 s. Corpo no fim: 2,60 m/s, rumo 46°, tronco 23°. O mesmo pé volta por fora dela e a parte de dentro a corta para a direita.
  4. **leva** (0,11 s) — bola (0,31; 0,12) → (0,25; 0,28). Toque: pé direito, fora em 0,54 s. Corpo no fim: 3,80 m/s, rumo 63°, tronco 52°. A parte de fora do direito a leva.
  5. **saida** (0,16 s) — bola (0,25; 0,28) → (0,16; 0,36). Sem toque. Corpo no fim: 5,80 m/s, rumo 66°, tronco 66°. Arrancada curta.
- **Bote:** protegido 0,10–0,20 s, 0,32–0,56 s; vulnerável 0,00–0,08 s, 0,66–0,81 s.
- **Engana:** lado para a esquerda, pico em 0,14 s (janela 0,04–0,22 s), força 0,50; lado para a esquerda, pico em 0,36 s (janela 0,24–0,48 s), força 0,90.
- **Se errar:** O corte de volta sai forte: a bola passa do pé direito.
- **Emenda em:** qualquer outro (0,65–0,94 s).
- **Reserva** (quem tem 2+ estrelas a menos): Rolinho com corte.

#### Rolinho com finta e volta ★★★★★ — `rolinho_finta_vira`

- **Serve para:** O rolinho com finta que termina para trás: a sola traz a bola e ele sai de costas para o marcador. **Contra:** Marcador de frente que se joga na segunda finta.
- **Comando:** LT + ↑, → · começa igual a `rolinho` e decide até 0,22 s
- **Entrada:** 0,00–5,00 m/s (escrito para 2,50) · **saída:** 158° para a direita, ~4,80 m/s · **duração:** 0,96 s
- **Fases:**
  1. **rola** (0,22 s) — bola (0,35; 0,00) → (0,32; 0,02) → (0,30; -0,20). Toque: pé direito, sola (contato de 0,11 s) em 0,10 s. Corpo no fim: 2,40 m/s, rumo -20°, tronco -6°. Igual ao rolinho: a sola direita rola a bola da direita para a esquerda à frente do corpo.
  2. **finge** (0,18 s) — bola (0,30; -0,20) → (0,27; -0,10). Sem toque. Corpo no fim: 1,60 m/s, rumo -20°, tronco -14°. O pé esquerdo passa rente à bola sem tocar.
  3. **puxa** (0,17 s) — bola (0,27; -0,10) → (-0,05; 0,09). Toque: pé direito, sola (contato de 0,14 s) em 0,40 s. Corpo no fim: 0,60 m/s, rumo 0°, tronco 69°. A sola direita a puxa por baixo do corpo, que gira para a direita.
  4. **vira** (0,23 s) — bola (-0,05; 0,09) → (-0,28; 0,15). Sem toque. Corpo no fim: 2,60 m/s, rumo 158°, tronco 158°. Completa a volta.
  5. **saida** (0,16 s) — bola (-0,28; 0,15) → (-0,36; 0,15). Toque: pé direito, peito em 0,80 s. Corpo no fim: 4,80 m/s, rumo 158°, tronco 158°. Primeiro toque no rumo novo.
- **Bote:** protegido 0,10–0,20 s, 0,40–0,68 s; vulnerável 0,00–0,08 s, 0,81–0,96 s. Ganha de quem já se jogou no bote.
- **Engana:** lado para a esquerda, pico em 0,14 s (janela 0,04–0,22 s), força 0,50; lado para a esquerda, pico em 0,35 s (janela 0,24–0,46 s), força 0,80.
- **Se errar:** A sola escorrega: a bola para 1 m atrás.
- **Emenda em:** qualquer outro (0,79–1,10 s).
- **Reserva** (quem tem 2+ estrelas a menos): Puxada com giro.

#### Calcanhar e volta ★★★★★ — `calcanhar_vira`

- **Serve para:** Correndo, passar da bola, devolvê-la com o calcanhar e voltar atrás dela. **Contra:** Marcador correndo ao lado, embalado.
- **Comando:** RB + ↑, ↓
- **Entrada:** 1,50–7,60 m/s (escrito para 5,00) · **saída:** para trás, ~5,00 m/s · **duração:** 0,78 s
- **Fases:**
  1. **passa** (0,18 s) — bola (0,35; 0,00) → (0,10; 0,02). Sem toque. Corpo no fim: 3,20 m/s, rumo 0°, tronco 9°. O esquerdo pisa ao lado e à frente da bola; o direito passa por cima dela.
  2. **calcanhar** (0,16 s) — bola (0,10; 0,02) → (-0,28; 0,05). Toque: pé direito, calcanhar em 0,18 s. Corpo no fim: 1,40 m/s, rumo 0°, tronco 80°. O calcanhar direito a devolve para trás e o corpo já gira por cima do esquerdo.
  3. **vira** (0,26 s) — bola (-0,28; 0,05) → (-0,44; 0,03). Sem toque. Corpo no fim: 2,80 m/s, rumo 180°, tronco 180°. Meia-volta com os braços puxando.
  4. **saida** (0,18 s) — bola (-0,44; 0,03) → (-0,40; 0,00). Toque: pé direito, peito em 0,60 s. Corpo no fim: 5,00 m/s, rumo 180°, tronco 180°. Encontra a bola e arranca.
- **Bote:** protegido 0,16–0,50 s; vulnerável 0,00–0,13 s, 0,64–0,78 s. Ganha de quem já se jogou no bote.
- **Engana:** velocidade, pico em 0,18 s (janela 0,06–0,32 s), força 0,75.
- **Se errar:** O calcanhar pega cheio: a bola volta 1,3 m.
- **Emenda em:** qualquer outro (0,62–0,92 s).
- **Reserva** (quem tem 2+ estrelas a menos): Finge que vai e volta.

#### Toca e gira ★★★★★ — `vira_e_gira`

- **Serve para:** Tocar a bola por um lado do marcador e girar pelo outro, de costas para ele. **Contra:** Marcador de frente, a 1–2,5 m, com espaço atrás dele.
- **Comando:** ↑, →
- **Entrada:** 0,00–6,50 m/s (escrito para 3,50) · **saída:** 29° para a direita, ~6,40 m/s · **duração:** 0,92 s
- **Fases:**
  1. **arma** (0,16 s) — bola (0,35; 0,00) → (0,33; 0,06). Sem toque. Corpo no fim: 2,80 m/s, rumo -9°, tronco -14°. O ombro esquerdo cai e o esquerdo pisa para dentro.
  2. **toca** (0,14 s) — bola (0,33; 0,06) → (0,62; 0,26). Toque: pé direito, fora em 0,16 s. Corpo no fim: 3,00 m/s, rumo -23°, tronco -86°. A parte de fora do direito a manda pela direita do marcador; o corpo começa a girar para o outro lado.
  3. **gira** (0,62 s, bola fora do pé) — bola (0,62; 0,26) → (1,00; 0,95) → (0,36; 0,20). Sem toque. Corpo no fim: 6,40 m/s, rumo 29°, tronco -331°. Volta inteira de costas para ele, com o braço sentindo o corpo dele, e corre para a bola.
- **Bote:** protegido nenhuma; vulnerável 0,00–0,14 s. A bola fica solta por um tempo (é de quem chegar).
- **Engana:** velocidade, pico em 0,20 s (janela 0,08–0,34 s), força 0,80.
- **Se errar:** O toque sai no pé do marcador.
- **Emenda em:** qualquer outro (0,82–1,05 s).
- **Reserva** (quem tem 2+ estrelas a menos): Giro.

#### Elástico com corte ★★★★★ — `elastico_corte`

- **Serve para:** O elástico em que o segundo toque passa por trás da perna de apoio: mostra um lado e volta pelo outro. **Contra:** Marcador de frente ou ao lado, correndo.
- **Comando:** RB + ←↙↓↘→
- **Entrada:** 0,00–7,00 m/s (escrito para 4,00) · **saída:** 120° para a esquerda, ~5,40 m/s · **duração:** 0,69 s
- **Fases:**
  1. **prepara** (0,12 s) — bola (0,35; 0,00) → (0,31; 0,07). Sem toque. Corpo no fim: 3,00 m/s, rumo 0°, tronco 3°. Freia curto, bola à direita.
  2. **fora** (0,14 s) — bola (0,31; 0,07) → (0,28; 0,21). Toque: pé direito, fora em 0,12 s. Corpo no fim: 2,60 m/s, rumo 26°, tronco 17°. A parte de fora do direito mostra a direita; o corpo vai junto.
  3. **atras** (0,14 s) — bola (0,28; 0,21) → (-0,02; -0,17). Toque: pé direito, dentro em 0,26 s. Corpo no fim: 1,60 m/s, rumo -80°, tronco -63°. Sem pisar, a parte de dentro a corta por trás do pé de apoio.
  4. **saida** (0,29 s) — bola (-0,02; -0,17) → (-0,20; -0,34). Sem toque. Corpo no fim: 5,40 m/s, rumo -120°, tronco -120°. Gira sobre o esquerdo e sai atrás dela.
- **Bote:** protegido 0,14–0,42 s; vulnerável 0,00–0,11 s, 0,56–0,69 s. Ganha de quem já se jogou no bote.
- **Engana:** lado para a direita, pico em 0,23 s (janela 0,12–0,34 s), força 0,90.
- **Se errar:** O segundo toque não pega: a bola segue 1 m para a direita.
- **Emenda em:** qualquer outro (0,54–0,83 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte por trás da perna.

#### Giro de calcanhar ★★★★★ — `giro_toque`

- **Serve para:** O calcanhar manda a bola para um lado e o corpo dá a volta inteira pelo outro até ela. **Contra:** Marcador chegando de frente.
- **Comando:** RB + ↑, →
- **Entrada:** 0,50–7,00 m/s (escrito para 4,00) · **saída:** 52° para a esquerda, ~6,00 m/s · **duração:** 0,86 s
- **Fases:**
  1. **passa** (0,17 s) — bola (0,35; 0,00) → (0,20; 0,03). Sem toque. Corpo no fim: 3,20 m/s, rumo 0°, tronco 26°. O esquerdo pisa ao lado da bola e a bacia abre para a direita.
  2. **calcanhar** (0,15 s) — bola (0,20; 0,03) → (0,22; -0,26). Toque: pé direito, calcanhar em 0,17 s. Corpo no fim: 2,40 m/s, rumo -17°, tronco 120°. Com o pé virado para fora, o calcanhar a manda para a esquerda; o giro segue para a direita.
  3. **gira** (0,36 s) — bola (0,22; -0,26) → (0,26; -0,33). Sem toque. Corpo no fim: 3,60 m/s, rumo -52°, tronco 308°. De costas para o marcador, dá a volta com os braços juntos; a bola corre ao lado dele.
  4. **saida** (0,18 s) — bola (0,26; -0,33) → (0,25; -0,31). Toque: pé direito, dentro em 0,68 s. Corpo no fim: 6,00 m/s, rumo -52°, tronco 308°. Encontra a bola e arranca na diagonal.
- **Bote:** protegido 0,16–0,56 s; vulnerável 0,00–0,13 s, 0,72–0,86 s. Ganha de quem já se jogou no bote.
- **Engana:** velocidade, pico em 0,18 s (janela 0,06–0,32 s), força 0,60.
- **Se errar:** O calcanhar pega forte: a bola corre 1,2 m para o lado.
- **Emenda em:** qualquer outro (0,70–1,00 s).
- **Reserva** (quem tem 2+ estrelas a menos): Giro.

#### Tornado ★★★★★ — `tornado`

- **Serve para:** Levantar a bola com o bico e girar no ar por cima dela, caindo já de frente. **Contra:** Marcador que se joga no bote no chão.
- **Comando:** LB + ↑, →
- **Entrada:** 0,00–6,00 m/s (escrito para 3,00) · **saída:** 34° para a direita, ~5,60 m/s · **duração:** 1,11 s
- **Fases:**
  1. **puxa** (0,24 s) — bola (0,35; 0,00) → (0,22; 0,06). Toque: pé direito, sola (contato de 0,15 s) em 0,07 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 20°. Igual ao chapéu: a sola direita puxa a bola um palmo para trás, peso no pé esquerdo, bacia baixa.
  2. **levanta** (0,10 s) — bola (0,22; 0,06) → (0,34; 0,10; 0,36 de altura). Toque: pé direito, bico em 0,24 s. Corpo no fim: 2,80 m/s, rumo 11°, tronco 86°. O bico a levanta para a direita e o esquerdo empurra o chão para girar.
  3. **gira** (0,60 s, bola fora do pé, bola no ar) — bola (0,34; 0,10; 0,36 de altura) → (0,40; 0,27). Sem toque. Corpo no fim: 4,40 m/s, rumo 34°, tronco 394°. Salta girando, joelhos altos e braços fechados; a bola gira com ele à altura do joelho.
  4. **pisa** (0,17 s) — bola (0,40; 0,27) → (0,33; 0,23). Toque: pé direito, peito em 0,94 s. Corpo no fim: 5,60 m/s, rumo 34°, tronco 394°. Cai no esquerdo e o direito já a leva.
- **Bote:** protegido 0,26–0,80 s; vulnerável 0,00–0,22 s, 0,98–1,11 s. Ganha de quem já se jogou no bote.
- **Engana:** altura, pico em 0,34 s (janela 0,24–0,50 s), força 0,80.
- **Se errar:** A bola escapa no giro e cai 1,2 m longe.
- **Emenda em:** qualquer outro (0,96–1,24 s).
- **Reserva** (quem tem 2+ estrelas a menos): Giro.

#### Lambreta de letra ★★★★★ — `lambreta_alta`

- **Serve para:** Levantar a bola à frente, passar por ela e jogá-la com o calcanhar por cima da cabeça. **Contra:** Marcador de frente a 1,5–3,5 m.
- **Comando:** ↓, ↑ segurado, ↑ · começa igual a `chapeu` e decide até 0,24 s
- **Entrada:** 1,50–7,50 m/s (escrito para 4,00) · **saída:** reto à frente, ~4,60 m/s · **duração:** 2,10 s
- **Fases:**
  1. **puxa** (0,24 s) — bola (0,35; 0,00) → (0,22; 0,06). Toque: pé direito, sola (contato de 0,15 s) em 0,07 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. Igual ao chapéu: a sola direita puxa a bola um palmo para trás, peso no pé esquerdo, bacia baixa.
  2. **levanta** (0,10 s) — bola (0,22; 0,06) → (0,30; 0,12; 0,40 de altura). Toque: pé direito, bico em 0,24 s. Corpo no fim: 3,00 m/s, rumo 0°, tronco 0°. O bico do direito a levanta até o joelho, um pouco para a direita.
  3. **passa** (0,32 s, bola fora do pé, bola no ar) — bola (0,30; 0,12; 0,40 de altura) → (-0,32; 0,10; 0,50 de altura). Sem toque. Corpo no fim: 4,40 m/s, rumo -3°, tronco 0°. Ele passa ao lado dela, que fica para trás à altura do joelho; o tronco dobra à frente.
  4. **calcanhar** (0,08 s) — bola (-0,32; 0,10; 0,50 de altura) → (-0,27; 0,08; 0,90 de altura). Toque: pé direito, calcanhar em 0,66 s. Corpo no fim: 3,60 m/s, rumo 0°, tronco 0°. O calcanhar direito a chuta para cima e para a frente, por trás das costas.
  5. **voo** (1,24 s, bola fora do pé, bola no ar) — bola (-0,27; 0,08; 0,90 de altura) → (0,50; 0,00). Sem toque. Corpo no fim: 4,60 m/s, rumo 0°, tronco 0°. Corre olhando a bola passar por cima.
  6. **domina** (0,12 s) — bola (0,50; 0,00) → (0,40; 0,00). Toque: pé direito, peito em 1,98 s. Corpo no fim: 4,60 m/s, rumo 0°, tronco 0°. Amortece e segue.
- **Bote:** protegido 0,68–1,56 s; vulnerável 0,00–0,34 s, 1,86–2,10 s. Ganha de quem já se jogou no bote. A bola fica solta por um tempo (é de quem chegar).
- **Engana:** altura, pico em 0,72 s (janela 0,56–0,86 s), força 0,90.
- **Se errar:** O calcanhar pega mal: a bola cai nas costas dele.
- **Emenda em:** qualquer outro (1,98–2,24 s).
- **Reserva** (quem tem 2+ estrelas a menos): Lambreta.

#### Volta ao mundo ★★★★★ — `volta_ao_mundo`

- **Serve para:** Com a bola no alto, passar o pé em volta dela antes de ela cair. **Contra:** Só para enfeitar.
- **Comando:** uma volta inteira
- **Entrada:** 0,00–2,40 m/s (escrito para 0,40) · **saída:** parado · **duração:** 0,46 s
- **Fases:**
  1. **volta** (0,46 s, bola fora do pé, bola no ar) — bola (0,36; 0,08; 0,35 de altura) → (0,36; 0,08; 0,35 de altura). Toque: pé direito, peito em 0,46 s. Corpo no fim: 0,30 m/s, rumo 0°, tronco 0°. O pé direito a joga para cima, dá a volta por fora e por cima dela e a pega de novo no peito do pé.
- **Bote:** protegido nenhuma; vulnerável 0,00–0,44 s.
- **Engana:** altura, pico em 0,20 s (janela 0,08–0,34 s), força 0,40.
- **Se errar:** O pé esbarra na bola e ela cai a 0,9 m.
- **Emenda em:** qualquer outro (0,05–0,56 s).
- **Reserva** (quem tem 2+ estrelas a menos): Embaixadinha.

#### Volta ao mundo com salto ★★★★★ — `volta_alta`

- **Serve para:** A volta ao mundo e, no mesmo salto, a outra perna passa por cima da bola. **Contra:** Só para enfeitar.
- **Comando:** uma volta inteira, ↑
- **Entrada:** 0,00–2,40 m/s (escrito para 0,40) · **saída:** parado · **duração:** 0,58 s
- **Fases:**
  1. **volta** (0,58 s, bola fora do pé, bola no ar) — bola (0,36; 0,08; 0,35 de altura) → (0,36; 0,08; 0,35 de altura). Toque: pé direito, peito em 0,58 s. Corpo no fim: 0,30 m/s, rumo 0°, tronco 0°. O pé direito dá a volta na bola, o esquerdo sai do chão e passa por cima dela; cai nele e a pega de novo com o direito.
- **Bote:** protegido nenhuma; vulnerável 0,00–0,56 s.
- **Engana:** altura, pico em 0,28 s (janela 0,12–0,44 s), força 0,50.
- **Se errar:** O pé esbarra na bola e ela cai a 0,9 m.
- **Emenda em:** qualquer outro (0,05–0,68 s).
- **Reserva** (quem tem 2+ estrelas a menos): Embaixadinha.

#### Elástico no ar ★★★★★ — `elastico_ar`

- **Serve para:** O elástico sem deixar a bola cair: fora e dentro à altura da canela, e sai com ela. **Contra:** Marcador que chega para tomar a embaixadinha.
- **Comando:** →, ←
- **Entrada:** 0,00–3,00 m/s (escrito para 0,60) · **saída:** 52° para a esquerda, ~5,40 m/s · **duração:** 0,78 s
- **Fases:**
  1. **cai** (0,36 s, bola fora do pé, bola no ar) — bola (0,36; 0,08; 0,35 de altura) → (0,38; 0,08; 0,32 de altura). Sem toque. Corpo no fim: 0,60 m/s, rumo 0°, tronco 0°. Espera a bola descer com o pé direito aberto.
  2. **fora** (0,11 s) — bola (0,38; 0,08; 0,32 de altura) → (0,40; 0,25; 0,30 de altura). Toque: pé direito, fora em 0,36 s. Corpo no fim: 1,00 m/s, rumo 29°, tronco 14°. A parte de fora a leva para a direita, sem ela tocar o chão.
  3. **dentro** (0,11 s) — bola (0,40; 0,25; 0,30 de altura) → (0,37; -0,10; 0,20 de altura). Toque: pé direito, dentro em 0,47 s. Corpo no fim: 1,80 m/s, rumo -34°, tronco -23°. O pé dá a volta e a parte de dentro a traz.
  4. **saida** (0,20 s) — bola (0,37; -0,10; 0,20 de altura) → (0,25; -0,31). Toque: pé esquerdo, fora em 0,68 s. Corpo no fim: 5,40 m/s, rumo -52°, tronco -52°. Põe no chão com o esquerdo e arranca.
- **Bote:** protegido 0,36–0,58 s; vulnerável 0,00–0,30 s, 0,66–0,78 s.
- **Engana:** lado para a direita, pico em 0,45 s (janela 0,34–0,54 s), força 0,90.
- **Se errar:** O segundo toque não pega: ela cai do lado do primeiro.
- **Emenda em:** qualquer outro (0,62–0,90 s).
- **Reserva** (quem tem 2+ estrelas a menos): Embaixadinha.

#### Elástico invertido no ar ★★★★★ — `elastico_ar_invertido`

- **Serve para:** O elástico no ar ao contrário: dentro e fora. **Contra:** Marcador que chega para tomar a embaixadinha.
- **Comando:** ←, →
- **Entrada:** 0,00–3,00 m/s (escrito para 0,60) · **saída:** 52° para a direita, ~5,40 m/s · **duração:** 0,78 s
- **Fases:**
  1. **cai** (0,36 s, bola fora do pé, bola no ar) — bola (0,36; 0,08; 0,35 de altura) → (0,37; 0,06; 0,32 de altura). Sem toque. Corpo no fim: 0,60 m/s, rumo 0°, tronco 0°. Espera a bola descer com o pé direito aberto.
  2. **dentro** (0,11 s) — bola (0,37; 0,06; 0,32 de altura) → (0,38; -0,16; 0,30 de altura). Toque: pé direito, dentro em 0,36 s. Corpo no fim: 1,00 m/s, rumo -29°, tronco -14°. A parte de dentro a leva para a esquerda, sem ela tocar o chão.
  3. **fora** (0,11 s) — bola (0,38; -0,16; 0,30 de altura) → (0,37; 0,16; 0,20 de altura). Toque: pé direito, fora em 0,47 s. Corpo no fim: 1,80 m/s, rumo 34°, tronco 23°. O pé dá a volta e a parte de fora a traz.
  4. **saida** (0,20 s) — bola (0,37; 0,16; 0,20 de altura) → (0,25; 0,31). Toque: pé direito, fora em 0,68 s. Corpo no fim: 5,40 m/s, rumo 52°, tronco 52°. Põe no chão e arranca.
- **Bote:** protegido 0,36–0,58 s; vulnerável 0,00–0,30 s, 0,66–0,78 s.
- **Engana:** lado para a esquerda, pico em 0,45 s (janela 0,34–0,54 s), força 0,90.
- **Se errar:** O segundo toque não pega: ela cai do lado do primeiro.
- **Emenda em:** qualquer outro (0,62–0,90 s).
- **Reserva** (quem tem 2+ estrelas a menos): Embaixadinha.

#### Chapéu para o lado ★★★★★ — `chapeu_lado`

- **Serve para:** Da embaixadinha, jogar a bola por cima de quem chega, para o lado. **Contra:** Marcador que chega na embaixadinha.
- **Comando:** esquerdo para o lado
- **Entrada:** 0,00–3,00 m/s (escrito para 0,80) · **saída:** 74° para a esquerda, ~5,00 m/s · **duração:** 1,24 s
- **Fases:**
  1. **voo** (1,10 s, bola fora do pé, bola no ar) — bola (0,36; 0,08; 0,35 de altura) → (0,14; -0,50). Sem toque. Corpo no fim: 5,00 m/s, rumo -74°, tronco -74°. O peito do pé a joga por cima do marcador e ele sai por baixo dela.
  2. **domina** (0,14 s) — bola (0,14; -0,50) → (0,11; -0,39). Toque: pé esquerdo, peito em 1,10 s. Corpo no fim: 5,00 m/s, rumo -74°, tronco -74°. Amortece com o esquerdo e segue.
- **Bote:** protegido 0,04–0,64 s; vulnerável 1,00–1,24 s. Ganha de quem já se jogou no bote. A bola fica solta por um tempo (é de quem chegar).
- **Engana:** altura, pico em 0,12 s (janela 0,02–0,30 s), força 0,80.
- **Se errar:** A bola sobe pouco e bate no marcador.
- **Emenda em:** qualquer outro (1,12–1,36 s).
- **Reserva** (quem tem 2+ estrelas a menos): Embaixadinha.

#### Chapéu para trás ★★★★★ — `chapeu_tras`

- **Serve para:** Da embaixadinha, jogar a bola por cima da própria cabeça e girar atrás dela. **Contra:** Marcador colado nas costas.
- **Comando:** esquerdo para trás
- **Entrada:** 0,00–3,00 m/s (escrito para 0,60) · **saída:** para trás, ~4,60 m/s · **duração:** 1,38 s
- **Fases:**
  1. **voo** (1,24 s, bola fora do pé, bola no ar) — bola (0,36; 0,08; 0,35 de altura) → (-0,48; 0,00). Sem toque. Corpo no fim: 4,60 m/s, rumo 180°, tronco 180°. O peito do pé a joga alto para trás; ele gira pela direita por fora do marcador.
  2. **domina** (0,14 s) — bola (-0,48; 0,00) → (-0,40; 0,00). Toque: pé direito, peito em 1,24 s. Corpo no fim: 4,60 m/s, rumo 180°, tronco 180°. Amortece e segue.
- **Bote:** protegido 0,06–0,74 s; vulnerável 1,14–1,38 s. Ganha de quem já se jogou no bote. A bola fica solta por um tempo (é de quem chegar).
- **Engana:** altura, pico em 0,14 s (janela 0,02–0,34 s), força 0,80.
- **Se errar:** A bola sobe pouco e bate no marcador.
- **Emenda em:** qualquer outro (1,26–1,50 s).
- **Reserva** (quem tem 2+ estrelas a menos): Embaixadinha.

### Movimentos de base

#### Toque de condução (base) — `conducao`

- **Serve para:** Levar a bola correndo: um toque por passada no trote, a cada duas no pique.
- **Entrada:** 0,00–8,30 m/s (escrito para 5,60) · **saída:** reto à frente, ~5,60 m/s · **duração:** 0,30 s
- **Fases:**
  1. **ciclo** (0,30 s) — bola (0,35; 0,00) → (0,47; 0,00) → (0,35; 0,00). Toque: pé direito, peito em 0,00 s. Corpo no fim: 5,60 m/s, rumo 0°, tronco 0°. Toque com o peito ou a parte de fora do pé no meio da passada; braços um pouco abertos; cabeça levanta a cada dois ou três toques.
- **Bote:** protegido nenhuma; vulnerável 0,10–0,24 s.

#### Condução curta (base) — `conducao_curta`

- **Serve para:** Bola colada, passos curtos, para marcação em cima (LT segurado).
- **Entrada:** 0,00–4,00 m/s (escrito para 3,90) · **saída:** reto à frente, ~3,90 m/s · **duração:** 0,22 s
- **Fases:**
  1. **ciclo** (0,22 s) — bola (0,33; 0,00) → (0,30; 0,00) → (0,37; 0,00) → (0,33; 0,00). Toque: pé direito, dentro em 0,10 s. Corpo no fim: 3,90 m/s, rumo 0°, tronco 0°. Centro de gravidade baixo, braços abertos, toques com a parte de dentro e de fora alternando.
- **Bote:** protegido nenhuma; vulnerável 0,12–0,20 s.

#### Toque longo (espetar a bola) (base) — `toque_longo`

- **Serve para:** Espaço livre à frente: empurra a bola 3–5 m e corre atrás no pique.
- **Entrada:** 3,00–8,30 m/s (escrito para 7,00) · **saída:** reto à frente, ~8,30 m/s · **duração:** 0,98 s
- **Fases:**
  1. **toque** (0,14 s) — bola (0,35; 0,00) → (0,31; 0,00) → (0,60; 0,00). Toque: pé direito, peito em 0,08 s. Corpo no fim: 7,50 m/s, rumo 0°, tronco 0°. Toque firme com o peito do pé no meio da passada, sem quebrar o ritmo.
  2. **corre** (0,84 s, bola fora do pé) — bola (0,60; 0,00) → (1,90; 0,00) → (0,40; 0,00). Sem toque. Corpo no fim: 8,30 m/s, rumo 0°, tronco 0°. Pique: joelho alto, tronco projetado, braços a 90°.
- **Bote:** protegido nenhuma; vulnerável 0,10–0,90 s.

#### Mudança de ritmo (base) — `mudanca_ritmo`

- **Serve para:** Frear até o trote e explodir: o marcador acompanha a freada e perde a arrancada.
- **Entrada:** 4,00–8,30 m/s (escrito para 7,00) · **saída:** reto à frente, ~8,00 m/s · **duração:** 0,50 s
- **Fases:**
  1. **freia** (0,25 s) — bola (0,35; 0,00) → (0,30; 0,00). Sem toque. Corpo no fim: 4,00 m/s, rumo 0°, tronco 0°. Passos curtos, tronco recua um pouco, cabeça levanta.
  2. **acelera** (0,25 s) — bola (0,30; 0,00) → (0,42; 0,00). Toque: pé direito, peito em 0,25 s. Corpo no fim: 8,00 m/s, rumo 0°, tronco 0°. Joelho de apoio dobra e estende com força; tronco cai para a frente.
- **Bote:** protegido nenhuma; vulnerável 0,30–0,45 s.
- **Engana:** freio, pico em 0,22 s (janela 0,10–0,30 s), força 0,35.

#### Parada com a sola (base) — `parada`

- **Serve para:** Soltou o direcional: pisa na bola e para.
- **Entrada:** 0,00–8,30 m/s (escrito para 5,00) · **saída:** parado · **duração:** 0,18 s
- **Fases:**
  1. **pisa** (0,18 s) — bola (0,35; 0,00) → (0,30; 0,05). Toque: pé direito, sola em 0,11 s. Corpo no fim: 0,00 m/s, rumo 0°, tronco 0°. Freada em dois passos, tronco recua, sola pousa na bola.
- **Bote:** protegido nenhuma; vulnerável 0,00–0,10 s.

#### Proteção de bola (base) — `protecao`

- **Serve para:** Marcador perto (LT): o corpo entre ele e a bola, bola no pé de longe.
- **Entrada:** 0,00–3,00 m/s (escrito para 2,00) · **saída:** 52° para a direita, ~2,80 m/s · **duração:** 0,60 s
- **Fases:**
  1. **vira** (0,20 s) — bola (0,35; 0,00) → (0,20; 0,25). Toque: pé direito, sola em 0,06 s. Corpo no fim: 1,50 m/s, rumo 29°, tronco 52°. Vira de lado ou de costas para o marcador; base larga, joelhos dobrados.
  2. **segura** (0,40 s, enquanto segura: 0,20–3,00 s) — bola (0,20; 0,25) → (0,20; 0,25). Toque: pé direito, sola (contato de 0,40 s) em 0,20 s. Corpo no fim: 2,80 m/s, rumo 52°, tronco 52°. Braço do lado do marcador estendido e baixo (sente sem empurrar), ombro contra ele, bola na sola do pé de longe, cabeça olhando por cima do ombro.
- **Bote:** protegido 0,20–0,50 s; vulnerável 0,00–0,12 s.

#### Arrasto na virada (base) — `arrasto`

- **Serve para:** Virada fechada: a bola vai presa ao pé e acompanha a curva.
- **Entrada:** 0,00–7,00 m/s (escrito para 4,00) · **saída:** 80° para a direita, ~4,00 m/s · **duração:** 0,30 s
- **Fases:**
  1. **virada** (0,30 s) — bola (0,35; 0,00) → (0,34; 0,04) → (0,29; 0,22) → (0,07; 0,41). Toque: pé direito, dentro (contato de 0,22 s) em 0,06 s. Corpo no fim: 4,00 m/s, rumo 80°, tronco 80°. Corpo baixo e inclinado para dentro da curva, braço de dentro baixo, de fora alto.
- **Bote:** protegido nenhuma; vulnerável 0,10–0,25 s.

<!-- fim -->

## 5. Estrelas e o atributo dribbling

### De onde vem a estrela

`estrelasDe(dribbling)`: 1 abaixo de 0,36; 2 até 0,48; 3 até 0,60; 4 até 0,74;
5 a partir de 0,74. Usar `p.attrs.dribbling` **sem cansaço**, para a estrela não
mudar no meio do jogo. Quando os times tiverem notas por jogador, um campo
`p.skillStars` pode sobrepor.

Distribuição medida com `attributes.js` (300 elencos sorteados, % por posição,
de 1 a 5 estrelas):

| Time | Goleiro | Zagueiro | Meia | Atacante |
|---|---|---|---|---|
| Médio (70) | 73/25/2/0/0 | 34/47/19/1/0 | 5/36/45/13/0 | 0/9/45/41/5 |
| Forte (85) | 14/48/34/4/0 | 1/21/48/28/1 | 0/2/27/55/16 | 0/0/5/44/51 |
| Fraco (58) | 98/2/0/0/0 | 81/19/1/0/0 | 41/45/13/0/0 | 9/45/39/7/0 |

Cinco estrelas é raro num time médio (1 atacante em 20) e comum só nos ataques
de time forte.

### Quem pode tentar o quê

- **Estrelas do drible ≤ estrelas do jogador**: sai bem.
- **Uma estrela acima**: ele tenta, e sai pior: 25% mais lento, +30 pontos de
  chance de erro, engana a metade, e as janelas protegidas encolhem para 60%.
- **Duas ou mais acima**: o comando vira a **reserva** do drible (o que ele sabe
  fazer para o mesmo lado). Um zagueiro de 1 estrela que pede elástico faz um
  corte; pedindo lambreta, faz finta de corpo. Assim nenhum comando "não faz
  nada", e o jogador fraco não vira craque por apertar botão.

### O que o atributo muda na execução (`execucao()`)

Com `q = (dribbling − 0,3) / 0,5` limitado a 0..1 (dribbling já com cansaço):

| Efeito | Conta | Faixa |
|---|---|---|
| Tempo (multiplica as durações) | (1,08 − 0,14·q) × (1 + 0,25·acima) × (1 + 0,2·(1 − pé ruim)) | 0,94 (craque) a 1,08; ×1,25 acima do nível |
| Chance de erro | 0,03 + 0,06·(★/5)·(1 − q) + 0,3·acima + 0,35·(1 − pé ruim) + 0,12·pressão·(★/5) | ~3% craque livre; >30% acima do nível |
| Quanto engana (multiplica a força das fintas) | (0,7 + 0,5·q) × 0,5 se acima × 0,85 com o pé ruim × 0,6 cercado | 0,35 a 1,2 |
| Proteção (multiplica as janelas protegidas) | 0,5 cercado × 0,6 acima do nível | 0,3 a 1 |

- **Pé ruim**: a resolução põe o toque que decide a saída no pé bom sempre que
  pode (empurrão reto, ou drible com variante: o corte para o lado do pé ruim
  vira corte com a parte de fora do pé bom). Quando não dá (empurrão de lado
  num drible sem variante), sai com o pé ruim e paga em tempo e erro pela
  qualidade `weakFoot` do jogador.
- **Pressão**: `pressureOn` de `execution.js` (0..1) pesa mais nos dribles
  difíceis.
- **Erro** não entrega a bola: ela termina no ponto `erro.bola` (só por
  velocidade), longe do pé, e o bote fica fácil. Nos dribles de bola solta, o
  erro é a bola bater no marcador (resolvido pelo choque com o corpo em
  `collide.js`).

## 6. Comandos

### Dribles

Setas: o analógico direito, em relação ao corpo do jogador. "↓↙←" é girar sem voltar ao centro;
"↓, →" são dois toques. Vale para um lado; o outro é o espelho. A mesma lista, desenhada, está em
Opções → Controles.

<!-- gerado: comandos -->

**1 estrela**

| Drible | Controle | Teclado |
|---|---|---|
| Para e arranca | ↓ segurado | U ↓ segurado |
| Corte | LT + → | H + U → |
| Caneta | LT + ↑ · ou LB + RB + ↑ | H + U ↑ · ou P + O + U ↑ |
| Meia-volta | LT + ↓ | H + U ↓ |
| Finta com o pé | RB segurado, devagar | O segurado, devagar |
| Drible da vaca | RB, RB | O, O |
| Embaixadinha | parado, LT + RB | parado, H + O |
| Levantada | LB + R3 | P + F |
| Finta de chute | B, A + direção | K, J + direção |
| Finta de colocado | LB + B, A + diagonal | P + K, J + diagonal |
| Pisa na bola | RT, e solta a direção | Shift, e solta a direção |

**2 estrelas**

| Drible | Controle | Teclado |
|---|---|---|
| Finta de corpo | → | U → |
| Pedalada | ↑ | U ↑ |
| Puxada para trás | ↓ · ou RB + esquerdo para trás | U ↓ · ou O + WASD para trás |
| Tesoura | →↗↑ | U →↗↑ |
| Rolinho | → segurado | U → segurado |
| Finge que vai e volta | ↓, ↓ | U ↓, ↓ |
| Troca de pé | LB + → | P + U → |
| Virada de Cruyff | B, A + trás | K, J + trás |

**3 estrelas**

| Drible | Controle | Teclado |
|---|---|---|
| Pedalada dupla | ↑, ↑ | U ↑, ↑ |
| Calcanhar à frente | ↑, ↓ | U ↑, ↓ |
| Roleta | ↓↙←↖↑ | U ↓↙←↖↑ |
| Drible do Garrincha | ←↙↓↘→ | U ←↙↓↘→ |
| Puxada em V | ↓, → | U ↓, → |
| Corte por trás da perna | LT + B, A + lado | H + K, J + lado |

**4 estrelas**

| Drible | Controle | Teclado |
|---|---|---|
| Rolinho com corte | ← segurado + esquerdo ao contrário | U ← segurado + WASD ao contrário |
| Calcanhar com calcanhar | ↑, ↓ | U ↑, ↓ |
| Lambreta | ↓, ↑, ↑ | U ↓, ↑, ↑ |
| Giro | ↘, ↘ · ou RB + ↓↙←↖↑ | U ↘, ↘ · ou O + U ↓↙←↖↑ |
| Para e vira | ↑, → | U ↑, → |
| Rolinhos rápidos | ↓ segurado | U ↓ segurado |
| Puxada com giro | ↓, → | U ↓, → |
| Rolinho com pedalada | ← segurado, ↑ | U ← segurado, ↑ |
| Roleta de três toques | LT + ↓, → | H + U ↓, → |
| Quatro toques | LT + ↓, ↓ | H + U ↓, ↓ |
| Troca de faixa | LB + → segurado | P + U → segurado |
| Puxada com calcanhar | LB + ↓, → | P + U ↓, → |
| Drible da vaca de letra | LT + RB, RB | H + O, O |
| Pulinho com a bola | parado, LB + R3 | parado, P + F |
| Giro de primeira | LB + RB ao receber | P + O ao receber |
| Finta de passe | devagar, X, A | devagar, L, J |
| Finta de passe e sai | devagar, X, A + direção | devagar, L, J + direção |

**5 estrelas**

| Drible | Controle | Teclado |
|---|---|---|
| Elástico | →↘↓↙← | U →↘↓↙← |
| Elástico invertido | ←↙↓↘→ | U ←↙↓↘→ |
| Lambreta de letra | ↓, ↑ segurado, ↑ | U ↓, ↑ segurado, ↑ |
| Toca e gira | ↑, → | U ↑, → |
| Abracadabra | ↓↙←↙↓↘→ | U ↓↙←↙↓↘→ |
| Elástico triplo | ↓↘→↘↓↙← | U ↓↘→↘↓↙← |
| Rolinho com toquinho | → segurado, ↑ | U → segurado, ↑ |
| Rolinho com finta | ← segurado, → | U ← segurado, → |
| Chapéu de costas | ↑, ↑, ↓ | U ↑, ↑, ↓ |
| Rolinho com finta e volta | LT + ↑, → | H + U ↑, → |
| Calcanhar e volta | RB + ↑, ↓ | O + U ↑, ↓ |
| Giro de calcanhar | RB + ↑, → | O + U ↑, → |
| Elástico com corte | RB + ←↙↓↘→ | O + U ←↙↓↘→ |
| Chapéu | LB + ↑ segurado | P + U ↑ segurado |
| Tornado | LB + ↑, → | P + U ↑, → |
| Corte de letra | LT + B, A + trás | H + K, J + trás |

**Só na quadra**

| Drible | Controle | Teclado |
|---|---|---|
| Toquinho por cima | R3 + frente | F + frente |
| Toquinho para o lado | R3 + lado | F + lado |
| Provocação | parado, RT | parado, Shift |

**Na embaixadinha, com a bola no alto**

| Drible | Controle | Teclado |
|---|---|---|
| Volta ao mundo | uma volta inteira | U uma volta inteira |
| Volta ao mundo com salto | uma volta inteira, ↑ | U uma volta inteira, ↑ |
| Elástico no ar | →, ← | U →, ← |
| Elástico invertido no ar | ←, → | U ←, → |
| Bola para o alto | LT + RB segurado | H + O segurado |
| No peito | LT + R3, R3 | H + F, F |
| Levanta para o voleio | esquerdo para a frente | WASD para a frente |
| Chapéu para trás | esquerdo para trás | WASD para trás |
| Chapéu para o lado | esquerdo para o lado | WASD para o lado |

<!-- fim -->

Quando dois dribles têm o mesmo desenho, sai o mais difícil que o jogador sabe: ↑, → é "toca e
gira" com 5 estrelas e "para e vira" com 4; ↓ segurado são os rolinhos rápidos com 4 e o para e
arranca com menos. O elástico sai por fora ou por dentro conforme o pé: o destro que o desenha
para a esquerda faz o elástico; para a direita, o invertido.

### Os outros comandos com a bola

| Comando | Controle | Teclado | Onde mora |
|---|---|---|---|
| Adiantar a bola | RT + direito para qualquer lado (segurado: tapa comprido) | Shift + U + direção | `adianta.js` |
| Ajeitar a bola para um lado | RB + direito segurado | O + U + direção, segurado | `adianta.js` |
| Condução curta e proteção | LT | H | `carry.js` |
| De frente para o marcador, devagar | LT + RT + esquerdo | H + Shift + WASD | `modos.js` |
| Andar de lado sem virar o corpo | LB + esquerdo (com RB, sem virar nunca) | P + WASD | `modos.js` |
| Pisar na bola | RT e solta a direção | Shift e solta a direção | `comandos.js` |
| Parar de frente para o gol | solta a direção e LB | solta a direção e P | `modos.js` |
| Finta de chute e de passe | B ou X, e A em seguida, com direção | K ou L, e J | `modos.js` |
| Desistir do chute ou do passe | LT + RT durante a carga | H + Shift | `modos.js` |
| Chute no tempo certo | B de novo na hora do contato | K de novo | `tempo.js` |
| Levantar e bater de voleio | LB + R3, e B | P + F, e K | `embaixada.js` |
| Drible simples (só na quadra) | LT + RT + esquerdo numa direção nova | H + Shift + WASD | `modos.js` |

E antes de a bola chegar: **deixar correr** (RB + esquerdo para longe dela), **domínio disfarçado**
(RB + esquerdo para o lado dela), **corta-luz** (RB sem direção), **giro de primeira** (LB + RB) e
**disputa de corpo** no alto (LT).

RT com o analógico direito é sempre adiantar a bola: nunca drible. Quem decide é o RT no começo do
empurrão: apertado depois, para sair correndo, o drible continua. E, como o gatilho demora a voltar, o RT
solto até 9 passos (0,15 s) depois do empurrão, com a bola ainda no pé, vale como drible (`ADIANTA.junto`;
`leDrible`, em `match.js`). Pelo mesmo motivo, LT + RT não apagam o drible nem o tapa pedidos há menos que
isso (`desiste`, em `modos.js`): trocando um gatilho pelo outro, os dois ficam apertados juntos por um instante.

O goleiro com a bola no pé (`p.gkPes`) faz tudo isto como os outros; com ela na mão (`naMao`, em `util.js`), não.

### Adiantar a bola (`adianta.js`, `ADIANTA`)

O próximo toque vira um tapa forte para onde o analógico direito aponta. A força sai da conta de
quando ele a alcança de novo no pique (1,5 s; 2,2 s segurando), então o rápido adianta mais e
chega: é assim que ele passa o mais lento. No meio do caminho a bola é de quem chegar: a marcação vai
nela. A IA também adianta (`adiantaIA`): só correndo, com espaço à frente e mais rápida que
quem marca, ou no contra-ataque.

### Como o gesto é lido (`comandos.js`, `GESTO`)

O leitor mora dentro da simulação e só usa o comando que as duas máquinas de uma partida
online têm. Cada saída do centro é um **golpe**, escrito com letras (f, r, b, l; maiúscula =
segurado; `f>r` = girou sem voltar ao centro; e, q = diagonais de trás; O = uma volta inteira), e a
sequência é procurada na tabela `PADROES`, com os botões de ombro.

- Sai do centro acima de 0,6 e volta a ele abaixo de 0,35. Segurado: 10 passos no mesmo lugar.
- Mudar de setor pede passar 10° do meio do caminho, para não ficar entre dois.
- Há até 17 passos entre dois golpes; com um gesto mais comprido ainda possível, espera 12.
- Gesto que não é de nenhum drible: o último golpe começa um gesto novo. Botão de ombro
  sem drible com aquele desenho: vale o gesto sem ele. Nada fica mudo.

Drible novo: um registro em `skills-novos.js`, um plano em `skillplans-novos.js` e uma linha
`def(...)` em `comandos.js`; a tela de controles e este documento se atualizam sozinhos.

### Teclado

Não há segundo analógico, então **U segurado transforma WASD no analógico direito**. As teclas que já
estavam apertadas antes dele continuam levando o jogador (depois de soltas, ele segue no mesmo rumo
por até 0,5 s). U sozinho = toque para a frente (pedalada). Botões de ombro: H (= LT), O (= RB),
P (= LB), Shift (= RT). Os dedos não chegam nem saem juntos: `KB_SOLTA` e `KB_JUNTO`
(`core/input.js`) e `JUNTO` (`comandos.js`) dão essa folga.

## 7. Como a defesa reage

### Defensor da IA (`chanceFinta`, `EFEITO_FINTA`)

Cada finta de um drible é avaliada uma vez por defensor a até 5 m, no instante
em que ele começa a reagir (o pico da finta mais o atraso `lag` do nível):

`chance = força × engana × fator de ângulo × fator de distância × fator de tempo × (1 − 0,6 × leitura) × 0,5 se cercando`

- **Ângulo**: `cos(ângulo) × 1,25`, limitado a 0..1. De frente cai quase
  sempre; a 75° do rumo do atacante, bem menos; de lado ou atrás, nada.
- **Distância**: plena de 1,2 a 3,2 m; 0,4 colado (a 0,6 m ele só estica o
  pé); some aos 5 m.
- **Tempo**: 1 no pico, cai até 0 nas pontas da janela da finta. Quem reage
  cedo demais ou tarde demais não cai.
- **Leitura**: desarme do defensor e `read` do nível.
- **Cercando**: metade (hoje quem cerca é imune à pedalada; com imunidade
  total, e a IA cercando quase sempre, as fintas não serviriam contra a IA).

Quem cai sofre o efeito do tipo da finta, sempre por velocidade (nada de
teletransporte) e sem poder dar o bote enquanto dura:

| Tipo | Efeito |
|---|---|
| lado | empurrado 0,9 m para o lado da finta, travado 0,35 s |
| freio | freia a 30% da velocidade, travado 0,30 s (e o atacante arranca) |
| chute | trava 0,45 s bloqueando (vira o corpo ou se joga) |
| altura | trava 0,50 s virando para achar a bola |
| velocidade | passa 0,6 m do lance embalado, travado 0,30 s |

Dribles com `contraBote` (corte, puxada, meia-volta, troca de pé, roleta,
corte por trás da perna, caneta, rolinho, chapéu, chapéu de costas e lambreta) não
enganam ninguém sozinhos: ganham de quem **já se jogou** no bote quando a janela
protegida passa por ele.

### Bote do humano (`janelaEm`, `efeitoNoBote`)

Mantém a regra de hoje (a chance cresce com a bola longe do pé) e troca o
`protectT` fixo por janelas por drible:

- **Janela protegida**: o bote passa direto e o defensor fica para trás (como
  hoje no meio do corte ou do giro). Cercando de frente, a janela encolhe à
  metade em volta do centro (regra que já existe); acima do nível, a 60%.
- **Janela vulnerável**: chance normal + 0,12. É onde mora a recompensa de
  ler o drible: o pé está longe da bola (antes do toque decisivo, ou logo
  depois dele).
- **Fora das duas**: a conta normal de `tackleWindowFor`.
- Nenhum drible fica mais que metade do tempo protegido, e todos têm uma janela
  vulnerável: o `tools/dribles.html` confere.

## 8. Como a IA escolhe

Em `ai-ball.js` (`dribbleSit`, `tryDribble`, `dribbleFit`), com o catálogo:

1. **Vontade de driblar** (`vontadeDeDriblar`): 15% no fácil, 30% no normal,
   38% no difícil por decisão com marcador perto, vezes 0,7 a 1,3 pelas estrelas.
2. **Situação** que a simulação monta: tipo de marcador (`colado`: de frente a
   menos de 1,2 m; `frente`: de frente a 1,2–4,5 m; `vindo`: aproximando a mais
   de 3 m/s; `lado`: correndo ao lado; `costas`: atrás, a menos de 1,5 m),
   distância, velocidade do atacante, lado livre (menos adversários e longe da
   lateral) e se está em zona de chute.
3. **Candidatos** (`escolherDribleIA`): os dribles cujo campo `ia` aceita essa
   situação, até o teto de estrelas: o do jogador, limitado a 2 no fácil e 4 no
   normal (o difícil usa tudo). A IA nunca tenta acima do nível.
   As fintas valem também contra quem vem chegando (`vindo`): só de frente e parado
   quase nunca acontece, e a IA vivia de corte.
4. **Peso**: o de cada drible; o fácil prefere o simples, o difícil o mais caro
   que domina; o último drible daquele jogador vale 30% (variedade).
5. **Lado**: o lado livre; sem preferência, sorteado.
6. A execução é a mesma do humano (`execucao`): a IA também erra.

Em 18 partidas de 5 minutos IA contra IA: uns 10 dribles por partida, de 50 tipos possíveis, e 6
bolas adiantadas (97% alcançadas por quem adiantou).

## 9. Encadeamento

- Cada drible tem `emendas`: para quais dribles pode sair e em que janela
  (perto do fim, até 0,15 s depois dele). Na janela, o empurrão começa o
  próximo direto; fora dela, fica guardado 0,5 s (o `skillQueued` de hoje) e
  sai quando abrir.
- O próximo drible usa como rumo de entrada o rumo do corpo naquele instante.
- **Correção de entrada**: a diferença entre a bola real e o primeiro ponto do
  drible some aos poucos durante a primeira fase (somada ao caminho e caindo
  até zero). É o que permite emendar sem salto e começar um drible com a bola
  a 0,26 ou 0,49 m em vez de 0,35.
- Cada drible seguido sem um toque normal no meio soma 5 pontos na chance de
  erro do próximo (três seguidos já pesam).
- Só emenda o que o jogador pode tentar (até uma estrela acima).
- `para: '*'`: emenda em qualquer outro.
- O fim do drible não puxa a bola de volta: os que `larga` a entregam a quem chegar.

Emendas mais naturais (estão nos dados): corte → corte (corte duplo); pedalada
→ corte ou elástico; elástico → corte; para e arranca → pedalada; roleta →
pedalada; finta de chute → finta de chute (a segunda finta é clássica);
troca de pé → troca de pé.

## 10. O gesto (`skill.js`, `skillplans.js`, `skillplans-novos.js`)

Um gerador só, com um plano curto por drible: onde cada pé apoia e quando, por
onde a perna passa, e os acentos do tronco.

- **Pés**: o apoio fica parado no mundo e pisa do lado contrário ao da força, longe
  do quadril. A perna no ar pousa com calma (até 5 m/s para baixo) e passa por cima
  da bola que estiver no caminho. A chuteira só pode entrar nela 4,5 cm (no toque, no pé
  de apoio e nos primeiros 80 ms); mais fundo que isso ela sempre sai (`quantoEntra`).
- **Espera**: pedido com a bola longe do pé, o drible começa em até 0,2 s, no próximo
  toque. Enquanto isso o corpo já se arma (`armaDrible`, `dribble.js`): em 80 ms a cabeça
  virou 10 a 20° para o lado da finta (sem finta, para o da saída), os ombros foram atrás
  e o quadril baixou. O drible parte dessa pose.
- **Toque**: a face do pé da ficha fica encostada na bola real. Se a perna não
  chega nela, vale o pé do plano (não se revira à procura).
- **Tronco**: a inclinação pela aceleração já vem de `upper.js`; o gesto soma só o
  que é dele (vender o lado falso, agachar 8 a 14 cm, segurar no ponto mais aberto).
- **Cabeça**: na bola; nas fintas, no lado falso; perto do fim, na saída. Na volta
  inteira ela vai na frente do giro.
- **Entrega**: no fim, as pernas passam para a corrida de uma vez, de onde estão
  (`entrega`), e tronco e braços se desfazem pela mistura de `layers.js`.

Medir: `tools/conducao.html?auto=0` e `mede('d_corte')` no console; tiras com
`?tira=d_corte&view=q34` (de perto) e `&view=jogo` (câmera do jogo);
`tools/giro.html?dribles=1` para o corpo; `tools/dribles.html` para os dados.

## 11. O que ainda não está bom

- **Roleta**: o pé do último passo pousa no quadro em que a corrida assume; o joelho
  ainda dá um tranco (~60° num passo) e o giro muda 131°/s num passo (meta 110).
- **Chuteira na bola**: até 5 cm por um ou dois quadros; na bola que volta ao pé
  (chapéu de costas, rolinho com pedalada) e na roleta ainda chega a 6 ou 7.
- **Parte de fora do pé** (elástico, Garrincha): o tornozelo não inverte; o toque
  parece de lado.
- **Bola rolando pela perna** (lambreta): a bola não colide com a panturrilha.

- **Dribles de lado trocado** (calcanhar com calcanhar, giro, abracadabra, vistos do pé esquerdo): o joelho
  dá um tranco de 61 a 68° num passo, na mesma faixa da roleta.
- **Lambreta de letra**: na descida a chuteira ainda entra 5 cm na bola por um quadro.

## 12. Fontes

A lista de dribles e a disposição dos comandos foram pedidas pelo dono do jogo. Os movimentos são
desenhados do zero, de pesquisa em texto, material de treino e de biomecânica (nenhuma imagem,
nenhuma animação de outro jogo usada):

- Universidade de Tsukuba, estudo da finta de tesoura contra defensor real
  (pé pouco levantado, tronco inclinado, aproximação mantendo velocidade e
  arrancada pela extensão da perna de apoio):
  https://www.tsukuba.ac.jp/en/research-news/20260521110000.html
- Wright e Jackson, "Deceptive Body Movements Reverse Spatial Cueing in
  Soccer" (a finta inverte a antecipação do defensor; a pista enganosa aparece
  já 160 ms antes do pé passar pela bola): https://pmc.ncbi.nlm.nih.gov/articles/PMC4123942/
- Revisão sobre ângulo e velocidade na mudança de direção (freada concentrada
  no penúltimo passo em cortes fechados; contato de apoio de ~0,16 s num corte
  de 45° a ~5,8 m/s): https://link.springer.com/article/10.1007/s40279-018-0968-3
- Elástico (fora e depois dentro do mesmo pé; explosão saindo do lugar):
  https://en.wikipedia.org/wiki/Flip_flap_(association_football) e
  https://www.wemakefootballers.com/news/how-to-master-an-elastico-flip-flap-skill/
- Roleta (sola puxa, costas para o marcador, segunda sola):
  https://en.wikipedia.org/wiki/Marseille_turn
- Virada de Cruyff (pé de apoio largo, finta de passe, bola por trás da perna
  de apoio): https://mojo.sport/coachs-corner/how-to-do-a-cruyff-turn/ e
  https://www.sportsessionplanner.com/s/dXeZ/Cruyff-Turn.html
- Movimentos de treino de 1 contra 1 (tesoura, pedalada, Matthews, V, rolinho,
  Cruyff, meia-volta com a parte de dentro):
  https://jerseyknights.com/coaches-corner/coerver-moves-to-beat-opponents
- Troca de pé (croqueta): https://www.soccercoachingpro.com/?p=3501
- Lambreta, chapéu de costas e chapéu (bola entre os pés, calcanhar; bico por
  baixo da bola com pulinho): https://soccercoachingpro.com/?p=2578 e
  https://jobsinfootball.com/blog/sombrero-flick-soccer/
- Dribles brasileiros (roleta, Cruyff, letra, elástico, puxada, lambreta,
  pedalada): https://www.goal.com/br/listas/elastico-carretilha-como-fazer-os-grandes-dribles-do-futebol/blt9a4896aea1e854d9
