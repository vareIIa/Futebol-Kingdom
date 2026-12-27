# Dribles — especificação

Catálogo de dribles do futebol de verdade, com níveis de 1 a 5 estrelas. Os
dados estão em `src/sim/skills.js` (fonte única: este documento descreve, o
arquivo manda) e são conferidos por `tools/dribles.html`. Quem os executa é
`src/sim/carry.js` (corpo e bola) e `src/render/anim/gestures/skill.js` (gesto).

Nomes: os do futebol brasileiro. Comandos: nossos, montados sobre o que o jogo
já tem (analógico direito para driblar, LT para condução curta e proteção, RB e
LB como modificadores do chute).

## 1. Princípios

1. **A bola só anda por velocidade.** O drible descreve onde a bola deve estar
   em relação ao corpo a cada instante; a simulação persegue esse caminho
   mudando a velocidade da bola (como a guia de `carry.js`), nunca a posição.
2. **Perder a bola, só por desarme.** Drible errado deixa a bola longe do pé (a
   janela do bote cresce), não a entrega. A exceção são os dribles que soltam
   a bola de propósito (caneta, chapéu, chapéu de costas, lambreta, drible da
   vaca): nesses, enquanto ela está no ar ou atrás do marcador, é de quem chegar.
3. **A direção do empurrão é a direção da saída**, em relação ao corpo. O
   modificador escolhe a família (do dia a dia, pé colado, finta, ousadia).
4. **Compostos começam igual ao simples.** Pedalada dupla começa como pedalada;
   roleta e para-e-arranca começam como puxada; lambreta começa como chapéu.
   O resto do gesto chega antes de um ponto de decisão e o drible vira o
   composto sem salto nem espera. Nenhum comando precisa esperar o próximo.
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

## 3. Resumo do catálogo

25 dribles (5 de 1 estrela, 5 de 2, 7 de 3, 4 de 4, 4 de 5) e 7 movimentos de
base. Saída: ângulo em relação ao rumo de entrada, na versão canônica (o
empurrão para o outro lado espelha).

| Drible | ★ | Controle | Teclado | Saída | Duração |
|---|---|---|---|---|---|
| Corte | 1 | AD lado | U + lado | 74° para o lado do empurrão | 0,46 s |
| Finta de corpo | 1 | AD diagonal à frente | U + diagonal | 40° | 0,46 s |
| Puxada para trás | 1 | AD trás | U + trás | 180° | 0,76 s |
| Para e arranca | 1 | AD trás, segurando | U + trás, segurando | reto (ajustável ±46°) | 0,80 s |
| Meia-volta | 1 | LT + AD trás | H + U + trás | 166° | 0,54 s |
| Pedalada | 2 | AD frente | U + frente | 29° para o lado do pé bom sair | 0,55 s |
| Virada de Cruyff | 2 | AD diagonal para trás | U + diagonal para trás | 138° | 0,58 s |
| Troca de pé | 2 | LT + AD lado | H + U + lado | 32° | 0,44 s |
| Drible do Garrincha | 2 | RB + AD diagonal à frente | O + U + diagonal | 32° | 0,50 s |
| Finta de chute | 2 | chute segurado + AD lado | K segurado + U + lado | 80° | 0,58 s |
| Pedalada dupla | 3 | AD frente duas vezes | U + frente, duas vezes | 29° | 0,79 s |
| Roleta | 3 | AD meia-lua trás → lado → frente | U segurado, rolar trás → lado → frente | 34° para o lado do giro | 0,84 s |
| Caneta | 3 | LT + AD frente | H + U + frente | reto | 0,74 s |
| Rolinho | 3 | LT + AD diagonal à frente | H + U + diagonal | 34° | 0,51 s |
| Tesoura | 3 | RB + AD frente | O + U + frente | 34° | 0,62 s |
| Corte por trás da perna | 3 | RB + AD diagonal para trás | O + U + diagonal para trás | 109° | 0,60 s |
| Puxada em V | 3 | LT + AD diagonal para trás | H + U + diagonal para trás | 103° | 0,65 s |
| Elástico | 4 | RB + AD lado | O + U + lado | 52° | 0,54 s |
| Chapéu | 4 | LB + AD frente | P + U + frente | reto | 1,61 s |
| Drible da vaca | 4 | LB + AD diagonal à frente | P + U + diagonal | 17° | 0,96 s |
| Rolinho com pedalada | 4 | LT + AD diagonal à frente duas vezes | H + U + diagonal, duas vezes | 29° | 0,67 s |
| Corte de letra | 5 | LB + AD para o lado do pé ruim | P + U + lado do pé ruim | 69° | 0,52 s |
| Elástico invertido | 5 | LB + AD para o lado do pé bom | P + U + lado do pé bom | 52° | 0,54 s |
| Chapéu de costas | 5 | LB + AD trás | P + U + trás | 180° | 1,50 s |
| Lambreta | 5 | LB + AD frente duas vezes | P + U + frente, duas vezes | reto | 2,02 s |

AD = analógico direito. Movimentos de base: toque de condução, condução curta,
toque longo, mudança de ritmo, parada com a sola, proteção, arrasto na virada.

### Por que estes níveis

- **1 estrela**: o que todo jogador profissional faz sem pensar: cortar, gingar
  o corpo, pisar e puxar, parar e arrancar, virar com a parte de dentro.
- **2**: um engano simples com uma técnica: pedalada, Cruyff, troca de pé
  (croqueta), Garrincha, finta de chute.
- **3**: combinação de dois toques diferentes ou giro do corpo inteiro: roleta,
  pedalada dupla, tesoura, rolinho, corte por trás da perna, puxada em V,
  caneta (que pede leitura do marcador).
- **4**: toque duplo no mesmo pé em centésimos (elástico), bola no ar
  (chapéu), bola e corpo separados (drible da vaca), duas mentiras seguidas
  (rolinho com pedalada).
- **5**: exigem coordenação rara e dão errado fácil: letra, elástico
  invertido, chapéu de costas, lambreta.

## 4. Fichas dos dribles

Geradas dos dados (`tools/dribles.html?fichas=1`). Bola em metros (à frente;
ao lado, + = direita), versão do pé direito. "Corpo no fim" é o estado no fim
da fase: velocidade, rumo do movimento e giro do tronco em relação à entrada.

### 1 estrela

#### Corte ★☆☆☆☆ — `corte`

- **Serve para:** Mudar de direção seco quando o marcador vem de frente ou já se jogou no bote. **Contra:** Marcador de frente que avança ou dá o bote; ruim contra quem espera cercando de longe.
- **Comando:** controle: analógico direito para o lado · teclado: U + lado
- **Entrada:** 2,00–8,30 m/s (escrito para 5,50) · **saída:** 74° para a esquerda, ~6,40 m/s · **duração:** 0,46 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **freio** (0,14 s) — bola (0,35; 0,00) → (0,40; 0,02). Sem toque. Corpo no fim: 4,30 m/s, rumo 6°, tronco 7°. Passada de freio mais longa, joelhos dobram e a bacia baixa uns 6 cm; tronco recua um pouco; cabeça e olhos já viram para o lado da saída; braço de fora da curva começa a cruzar.
  2. **toque** (0,13 s) — bola (0,40; 0,02) → (0,26; -0,22). Toque: pé direito, dentro em 0,14 s. Corpo no fim: 3,40 m/s, rumo -52°, tronco -52°. Apoio no pé esquerdo, plantado à esquerda e à frente da bola; a parte de dentro do pé direito envolve a bola e a leva cruzando à frente do corpo; ombros giram antes da bacia; tronco deita para dentro da curva.
  3. **saida** (0,19 s) — bola (0,26; -0,22) → (0,11; -0,39). Sem toque. Corpo no fim: 6,40 m/s, rumo -74°, tronco -74°. O pé direito desce já empurrando o chão para o lado novo; bacia alinha com o rumo; tronco inclinado à frente na arrancada; braços em 90° alternando forte.
- **Bote:** protegido 0,11–0,30 s; vulnerável 0,00–0,09 s, 0,36–0,46 s. Ganha de quem já se jogou no bote.
- **Se errar:** Toque forte demais: a bola corre 1,4 m para o lado e fica longe do pé.
- **Emenda em:** Corte (0,34–0,60 s), Pedalada (0,34–0,60 s), Finta de corpo (0,34–0,60 s), Elástico (0,34–0,60 s), Puxada para trás (0,34–0,60 s).

#### Finta de corpo ★☆☆☆☆ — `finta_corpo`

- **Serve para:** Ganhar meio metro em velocidade sem tocar na bola: o corpo vende um lado e a bola sai pelo outro. **Contra:** Marcador de frente a 1,5–4 m, recuando ou parado; inútil contra quem já está colado.
- **Comando:** controle: analógico direito na diagonal à frente · teclado: U + diagonal à frente
- **Entrada:** 3,00–8,30 m/s (escrito para 5,50) · **saída:** 43° para a direita, ~7,00 m/s · **duração:** 0,46 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **ginga** (0,20 s) — bola (0,35; 0,00) → (0,42; 0,10). Sem toque. Corpo no fim: 4,30 m/s, rumo -17°, tronco -13°. Passo largo do pé esquerdo para a esquerda; ombro esquerdo cai, bacia desliza 8 cm para a esquerda; cabeça e olhar vão para a esquerda; braço esquerdo abre. A bola segue rolando sozinha.
  2. **toque** (0,10 s) — bola (0,42; 0,10) → (0,35; 0,22). Toque: pé direito, fora em 0,20 s. Corpo no fim: 5,40 m/s, rumo 34°, tronco 26°. O pé esquerdo empurra o chão para a direita (é a perna da finta que dá a arrancada); a parte de fora do pé direito leva a bola na diagonal; ombros voltam primeiro, cabeça já olha a saída.
  3. **arrancada** (0,16 s) — bola (0,35; 0,22) → (0,29; 0,28). Sem toque. Corpo no fim: 7,00 m/s, rumo 43°, tronco 41°. Tronco baixo e projetado, passos curtos e rápidos; braços em 90°.
- **Bote:** protegido 0,14–0,30 s; vulnerável 0,00–0,10 s, 0,38–0,46 s.
- **Engana:** lado para a esquerda, pico em 0,15 s (janela 0,05–0,25 s), força 0,60.
- **Se errar:** A finta não convence e o toque sai longo: bola a ~1 m, à frente do marcador.
- **Emenda em:** Corte (0,34–0,60 s), Pedalada (0,34–0,60 s), Drible do Garrincha (0,34–0,60 s).

#### Puxada para trás ★☆☆☆☆ — `puxada`

- **Serve para:** Fugir do bote e voltar: pisa na bola, puxa com a sola e sai para trás. **Contra:** Marcador colado ou chegando rápido de frente; perto da linha lateral.
- **Comando:** controle: analógico direito para trás · teclado: U + trás
- **Entrada:** 0,00–6,00 m/s (escrito para 4,00) · **saída:** para trás, ~4,60 m/s · **duração:** 0,76 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **pisa** (0,18 s) — bola (0,35; 0,00) → (0,30; 0,00). Toque: pé direito, sola em 0,13 s. Corpo no fim: 1,40 m/s, rumo 0°, tronco 6°. Freada forte: tronco recua, joelho de apoio (esquerdo) dobra; o pé direito sobe e a sola pousa em cima da bola, calcanhar baixo; braços abrem para equilibrar.
  2. **arrasta** (0,18 s) — bola (0,30; 0,00) → (-0,05; 0,10). Toque: pé direito, sola (contato de 0,16 s) em 0,18 s. Corpo no fim: 0,30 m/s, rumo 0°, tronco 69°. A sola rola a bola para trás passando ao lado do pé de apoio; o corpo gira para a direita sobre o pé esquerdo, ombro direito abrindo para trás; cabeça acompanha a bola.
  3. **vira** (0,24 s) — bola (-0,05; 0,10) → (-0,30; 0,04). Sem toque. Corpo no fim: 2,80 m/s, rumo 180°, tronco 180°. Termina a meia-volta; o pé direito pousa já apontando para trás; tronco à frente no novo rumo; braços trocam.
  4. **saida** (0,16 s) — bola (-0,30; 0,04) → (-0,38; 0,00). Toque: pé direito, peito em 0,60 s. Corpo no fim: 4,60 m/s, rumo 180°, tronco 180°. Primeiro toque de condução no novo rumo; passos curtos de arrancada.
- **Bote:** protegido 0,16–0,46 s; vulnerável 0,00–0,14 s, 0,60–0,76 s. Ganha de quem já se jogou no bote.
- **Engana:** freio, pico em 0,18 s (janela 0,08–0,30 s), força 0,35.
- **Se errar:** A sola escorrega na bola: ela passa por baixo do corpo e para 1 m atrás.
- **Emenda em:** Corte (0,58–0,90 s), Pedalada (0,58–0,90 s), Virada de Cruyff (0,58–0,90 s).

#### Para e arranca ★☆☆☆☆ — `para_arranca`

- **Serve para:** Frear com o pé sobre a bola, fazer o marcador frear junto e arrancar antes dele. **Contra:** Marcador correndo ao lado ou recuando de frente.
- **Comando:** controle: segure o analógico direito para trás · teclado: U + trás, segurando · começa igual a `puxada` e decide até 0,18 s
- **Entrada:** 2,00–8,00 m/s (escrito para 5,00) · **saída:** reto à frente, ~7,40 m/s · **duração:** 0,80 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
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
- **Comando:** controle: LT + analógico direito para trás · teclado: H + U + trás
- **Entrada:** 0,00–5,50 m/s (escrito para 3,50) · **saída:** 166° para a esquerda, ~4,40 m/s · **duração:** 0,54 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **freio** (0,12 s) — bola (0,35; 0,00) → (0,36; 0,06). Sem toque. Corpo no fim: 2,20 m/s, rumo 0°, tronco 6°. Passos curtos, bacia baixa, peso no pé esquerdo.
  2. **gancho** (0,18 s) — bola (0,36; 0,06) → (0,05; -0,20). Toque: pé direito, dentro em 0,12 s. Corpo no fim: 0,80 m/s, rumo -69°, tronco -97°. A parte de dentro do pé direito engancha a bola por trás e a puxa cruzando o corpo; giro sobre o pé esquerdo para a esquerda; ombro direito fecha protegendo; braço direito estica para sentir o marcador.
  3. **saida** (0,24 s) — bola (0,05; -0,20) → (-0,39; -0,10). Sem toque. Corpo no fim: 4,40 m/s, rumo -166°, tronco -166°. Completa a volta, costas para onde estava o marcador, cabeça levanta procurando o jogo; sai com passos curtos.
- **Bote:** protegido 0,11–0,36 s; vulnerável 0,00–0,10 s, 0,42–0,54 s. Ganha de quem já se jogou no bote.
- **Se errar:** O gancho sai aberto: a bola rola 1 m para o lado, fora do corpo.
- **Emenda em:** Corte (0,42–0,68 s), Troca de pé (0,42–0,68 s).

### 2 estrelas

#### Pedalada ★★☆☆☆ — `pedalada`

- **Serve para:** Fazer o marcador dar um passo para o lado errado e sair pelo outro, sem perder o embalo. **Contra:** Marcador de frente a 1,5–3,5 m, parado ou recuando.
- **Comando:** controle: analógico direito para a frente · teclado: U + frente
- **Entrada:** 0,00–7,50 m/s (escrito para 5,00) · **saída:** 32° para a esquerda, ~7,00 m/s · **duração:** 0,55 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **adianta** (0,10 s) — bola (0,35; 0,00) → (0,42; 0,01). Sem toque. Corpo no fim: 4,30 m/s, rumo -10°, tronco -7°. Último passo curto com o pé esquerdo ao lado da bola; tronco inclinado à frente (pedalada boa é baixa e rápida).
  2. **pedala** (0,26 s) — bola (0,42; 0,01) → (0,44; -0,14). Sem toque. Corpo no fim: 4,10 m/s, rumo 19°, tronco 18°. A perna direita passa por cima da bola de dentro para fora, pé baixo (poucos centímetros acima dela) e pousa à direita; bacia desliza para a direita, ombro direito cai, cabeça vai junto; braço direito abre.
  3. **saida** (0,19 s) — bola (0,44; -0,14) → (0,34; -0,21). Toque: pé esquerdo, fora em 0,36 s. Corpo no fim: 7,00 m/s, rumo -32°, tronco -30°. O pé direito que pousou empurra o chão para a esquerda; a parte de fora do pé esquerdo leva a bola na diagonal; ombros voltam primeiro, tronco baixo na arrancada.
- **Bote:** protegido 0,16–0,38 s; vulnerável 0,00–0,12 s, 0,44–0,55 s.
- **Engana:** lado para a direita, pico em 0,27 s (janela 0,12–0,38 s), força 0,70.
- **Se errar:** A perna bate na bola ao passar: ela rola 1 m à frente, para o marcador.
- **Emenda em:** Corte (0,42–0,69 s), Elástico (0,42–0,69 s), Finta de corpo (0,42–0,69 s), Pedalada (0,42–0,69 s).
- **Reserva** (quem tem 2+ estrelas a menos): Finta de corpo.

#### Virada de Cruyff ★★☆☆☆ — `cruyff`

- **Serve para:** Fingir o passe ou o cruzamento e virar por trás da perna de apoio. **Contra:** Marcador que vem fechar o passe ou o cruzamento, pelo lado ou de frente.
- **Comando:** controle: analógico direito na diagonal para trás · teclado: U + diagonal para trás
- **Entrada:** 1,00–7,00 m/s (escrito para 4,50) · **saída:** 138° para a esquerda, ~4,80 m/s · **duração:** 0,58 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **finta** (0,22 s) — bola (0,35; 0,00) → (0,18; 0,08). Sem toque. Corpo no fim: 2,40 m/s, rumo 7°, tronco 10°. Pé esquerdo plantado ao lado e à esquerda da bola, como num passe; perna direita vai para trás armando; braço esquerdo abre, tronco sobre a bola, cabeça olha para onde iria o passe.
  2. **toque** (0,12 s) — bola (0,18; 0,08) → (-0,15; -0,18). Toque: pé direito, dentro em 0,22 s. Corpo no fim: 1,00 m/s, rumo -69°, tronco -80°. Em vez de chutar, o pé direito passa por cima da bola e a parte de dentro a empurra para trás, por trás da perna de apoio; o corpo gira para a esquerda sobre o pé esquerdo, ombros puxando.
  3. **vira** (0,24 s) — bola (-0,15; -0,18) → (-0,29; -0,27). Sem toque. Corpo no fim: 4,80 m/s, rumo -138°, tronco -138°. Completa a virada, tronco à frente no rumo novo, cabeça levanta; braços trocam forte para acelerar.
- **Bote:** protegido 0,18–0,40 s; vulnerável 0,00–0,12 s, 0,46–0,58 s.
- **Engana:** chute, pico em 0,18 s (janela 0,08–0,28 s), força 0,55.
- **Se errar:** O toque por trás sai forte: a bola passa do corpo e para longe.
- **Emenda em:** Corte (0,46–0,72 s), Pedalada (0,46–0,72 s).
- **Reserva** (quem tem 2+ estrelas a menos): Puxada para trás.

#### Troca de pé ★★☆☆☆ — `troca_pe`

- **Serve para:** Tirar a bola do pé do marcador no instante do bote, passando-a de um pé para o outro. **Contra:** Marcador que se joga no bote de frente, em espaço curto (meio-campo congestionado).
- **Comando:** controle: LT + analógico direito para o lado · teclado: H + U + lado
- **Entrada:** 0,00–5,50 m/s (escrito para 3,50) · **saída:** 34° para a esquerda, ~5,20 m/s · **duração:** 0,44 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **prepara** (0,12 s) — bola (0,35; 0,00) → (0,31; 0,08). Sem toque. Corpo no fim: 3,20 m/s, rumo 11°, tronco 6°. Pés afastados na largura dos ombros, bola um pouco para o lado direito; bacia baixa, braços abertos; olhar nos pés do marcador.
  2. **passa** (0,14 s) — bola (0,31; 0,08) → (0,28; -0,18). Toque: pé direito, dentro em 0,12 s. Corpo no fim: 3,20 m/s, rumo -29°, tronco -6°. A parte de dentro do pé direito passa a bola cruzando à frente do corpo até o pé esquerdo; o corpo já dá um passo na diagonal esquerda; ombros quase não giram.
  3. **leva** (0,18 s) — bola (0,28; -0,18) → (0,33; -0,22). Toque: pé esquerdo, dentro em 0,26 s. Corpo no fim: 5,20 m/s, rumo -34°, tronco -32°. A parte de dentro do pé esquerdo empurra a bola à frente na diagonal (os dois toques formam um L); arrancada curta passando pelo lado do marcador.
- **Bote:** protegido 0,10–0,30 s; vulnerável 0,34–0,44 s. Ganha de quem já se jogou no bote.
- **Engana:** lado para a direita, pico em 0,10 s (janela 0,02–0,18 s), força 0,35.
- **Se errar:** O primeiro toque passa do pé esquerdo: a bola foge 0,9 m para o lado.
- **Emenda em:** Troca de pé (0,32–0,58 s), Corte (0,32–0,58 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte.

#### Drible do Garrincha ★★☆☆☆ — `garrincha`

- **Serve para:** Na ponta, ginga para dentro e explode por fora com a parte de fora do pé. **Contra:** Lateral parado de frente, esperando; melhor com o jogador quase parado.
- **Comando:** controle: RB + analógico direito na diagonal à frente · teclado: O + U + diagonal à frente
- **Entrada:** 0,00–7,00 m/s (escrito para 4,00) · **saída:** 33° para a direita, ~7,60 m/s · **duração:** 0,50 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **ginga** (0,22 s) — bola (0,35; 0,00) → (0,38; 0,12). Sem toque. Corpo no fim: 3,40 m/s, rumo -26°, tronco -17°. Passo para dentro (esquerda), ombro esquerdo cai, bacia vai junto; o pé direito finge tocar a bola para dentro e passa ao lado dela sem encostar; cabeça e olhar para dentro.
  2. **empurra** (0,10 s) — bola (0,38; 0,12) → (0,44; 0,27). Toque: pé direito, fora em 0,22 s. Corpo no fim: 5,40 m/s, rumo 34°, tronco 23°. O mesmo pé direito volta e empurra a bola com a parte de fora para a diagonal de fora; a perna esquerda estende com força (joelho dobra e estica); tronco baixo.
  3. **arranca** (0,18 s) — bola (0,44; 0,27) → (0,37; 0,24). Sem toque. Corpo no fim: 7,60 m/s, rumo 33°, tronco 32°. Arrancada: passos curtos, tronco projetado, braços fortes.
- **Bote:** protegido 0,16–0,32 s; vulnerável 0,00–0,11 s, 0,40–0,50 s.
- **Engana:** lado para a esquerda, pico em 0,16 s (janela 0,05–0,27 s), força 0,75.
- **Se errar:** O empurrão sai longo: bola a 1,2 m, na corrida do marcador.
- **Emenda em:** Corte (0,38–0,64 s).
- **Reserva** (quem tem 2+ estrelas a menos): Finta de corpo.

#### Finta de chute ★★☆☆☆ — `finta_chute`

- **Serve para:** Armar o chute ou o cruzamento, fazer o marcador se jogar para bloquear e cortar para dentro. **Contra:** Marcador que vem bloquear o chute de frente ou de lado, perto da área.
- **Comando:** controle: chute segurado + analógico direito para o lado · teclado: K segurado + U + lado
- **Entrada:** 2,00–8,00 m/s (escrito para 5,00) · **saída:** 80° para a esquerda, ~5,20 m/s · **duração:** 0,58 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **armada** (0,24 s) — bola (0,35; 0,00) → (0,25; 0,10). Sem toque. Corpo no fim: 2,80 m/s, rumo 3°, tronco 10°. Igual ao chute: pé esquerdo plantado ao lado da bola, perna direita vai bem para trás, braço esquerdo abre, tronco sobre a bola, cabeça baixa nela.
  2. **corte** (0,14 s) — bola (0,25; 0,10) → (0,15; -0,20). Toque: pé direito, dentro em 0,26 s. Corpo no fim: 2,00 m/s, rumo -57°, tronco -57°. A perna vem como no chute mas freia antes; a parte de dentro do pé direito puxa a bola cruzando o corpo; ombros giram para dentro.
  3. **saida** (0,20 s) — bola (0,15; -0,20) → (0,07; -0,39). Sem toque. Corpo no fim: 5,20 m/s, rumo -80°, tronco -80°. Sai para dentro com passos curtos, cabeça levantando para chutar de novo.
- **Bote:** protegido 0,20–0,42 s; vulnerável 0,00–0,14 s, 0,46–0,58 s.
- **Engana:** chute, pico em 0,21 s (janela 0,10–0,32 s), força 0,80.
- **Se errar:** O corte sai forte: bola 1,2 m para dentro, longe do pé.
- **Emenda em:** Finta de chute (0,46–0,72 s), Corte (0,46–0,72 s), Pedalada (0,46–0,72 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte.

### 3 estrelas

#### Pedalada dupla ★★★☆☆ — `pedalada_dupla`

- **Serve para:** Duas pedaladas seguidas: quando o marcador não caiu na primeira, a segunda o tira do pé. **Contra:** Marcador de frente que espera a 2–4 m.
- **Comando:** controle: dois empurrões para a frente · teclado: U + frente, duas vezes · começa igual a `pedalada` e decide até 0,34 s
- **Entrada:** 0,00–6,50 m/s (escrito para 5,00) · **saída:** 30° para a direita, ~7,00 m/s · **duração:** 0,79 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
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
- **Comando:** controle: meia-lua de trás para a frente, pelo lado da saída · teclado: U segurado, rolar trás → lado → frente · começa igual a `puxada` e decide até 0,18 s
- **Entrada:** 1,00–6,00 m/s (escrito para 4,00) · **saída:** 29° para a direita, ~5,40 m/s · **duração:** 0,84 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **pisa** (0,18 s) — bola (0,35; 0,00) → (0,30; 0,00). Toque: pé direito, sola em 0,13 s. Corpo no fim: 1,40 m/s, rumo 0°, tronco 6°. Igual à puxada: sola direita em cima da bola.
  2. **arrasta** (0,18 s) — bola (0,30; 0,00) → (0,10; 0,12). Toque: pé direito, sola (contato de 0,16 s) em 0,18 s. Corpo no fim: 1,80 m/s, rumo 52°, tronco 97°. A sola direita puxa a bola enquanto o pé direito pousa e o corpo gira para a direita; braços abertos de contrapeso, cabeça puxa o giro, centro de gravidade baixo.
  3. **troca** (0,20 s) — bola (0,10; 0,12) → (0,15; 0,12). Toque: pé esquerdo, sola (contato de 0,12 s) em 0,42 s. Corpo no fim: 2,40 m/s, rumo 52°, tronco 229°. De costas para o marcador, a sola esquerda pega a bola e a puxa junto com o giro; ombros e cabeça já viram para a saída.
  4. **saida** (0,28 s) — bola (0,15; 0,12) → (0,35; 0,20). Toque: pé direito, peito em 0,77 s, já de frente (antes disso a bola ainda está atrás dele). Corpo no fim: 5,40 m/s, rumo 29°, tronco 388°. Fecha a volta de frente para o jogo, deslocado para o lado do giro; tronco à frente, arrancada.
- **Bote:** protegido 0,16–0,56 s; vulnerável 0,00–0,14 s, 0,68–0,84 s. Ganha de quem já se jogou no bote.
- **Se errar:** A segunda sola não pega: a bola escapa 1 m para o lado no meio do giro.
- **Emenda em:** Corte (0,66–0,98 s), Pedalada (0,66–0,98 s).
- **Reserva** (quem tem 2+ estrelas a menos): Puxada para trás.

#### Caneta ★★★☆☆ — `caneta`

- **Serve para:** Passar a bola entre as pernas do marcador que abriu o passo e buscá-la do outro lado. **Contra:** Marcador colado de frente que abre as pernas (bote, passo lateral largo).
- **Comando:** controle: LT + analógico direito para a frente · teclado: H + U + frente
- **Entrada:** 0,00–6,00 m/s (escrito para 3,50) · **saída:** reto à frente, ~5,60 m/s · **duração:** 0,74 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **prepara** (0,14 s) — bola (0,35; 0,00) → (0,34; 0,06). Sem toque. Corpo no fim: 2,60 m/s, rumo -9°, tronco -6°. Olhar nos pés do marcador; ombro sugere um lado; bacia baixa.
  2. **toque** (0,10 s) — bola (0,34; 0,06) → (0,75; 0,03). Toque: pé direito, dentro em 0,14 s. Corpo no fim: 3,60 m/s, rumo 29°, tronco 20°. Toque curto e firme com a parte de dentro (ou o bico) por baixo do marcador; o corpo já sai para o lado dele.
  3. **contorna** (0,50 s, bola fora do pé) — bola (0,75; 0,03) → (1,25; -0,45) → (0,40; 0,00). Sem toque. Corpo no fim: 5,60 m/s, rumo 0°, tronco 0°. Contorna o marcador pelo lado, ombro à frente para ganhar a posição; reencontra a bola atrás dele.
- **Bote:** protegido 0,12–0,26 s; vulnerável 0,00–0,11 s. Ganha de quem já se jogou no bote. A bola fica solta por um tempo (qualquer um pode chegar nela).
- **Se errar:** A bola bate na perna do marcador (a simulação resolve pelo choque com o corpo).
- **Emenda em:** Corte (0,66–0,88 s).
- **Reserva** (quem tem 2+ estrelas a menos): Finta de corpo.

#### Rolinho ★★★☆☆ — `rolinho`

- **Serve para:** Rolar a bola com a sola cruzando à frente do corpo e sair pelo lado com a parte de fora do outro pé. **Contra:** Marcador de frente, perto, em espaço curto.
- **Comando:** controle: LT + analógico direito na diagonal à frente · teclado: H + U + diagonal à frente
- **Entrada:** 0,00–5,00 m/s (escrito para 3,00) · **saída:** 37° para a esquerda, ~5,60 m/s · **duração:** 0,51 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **rola** (0,22 s) — bola (0,35; 0,00) → (0,32; 0,02) → (0,30; -0,20). Toque: pé direito, sola (contato de 0,11 s) em 0,10 s. Corpo no fim: 2,40 m/s, rumo -20°, tronco -6°. A sola direita pousa na bola e a rola da direita para a esquerda à frente do corpo; peso no pé esquerdo, que dá um pulinho para sair do caminho; braços abertos, tronco ereto sobre a bola.
  2. **leva** (0,13 s) — bola (0,30; -0,20) → (0,40; -0,30). Toque: pé esquerdo, fora em 0,22 s. Corpo no fim: 3,60 m/s, rumo -40°, tronco -29°. A parte de fora do pé esquerdo leva a bola na diagonal; o pé direito pousa e empurra o chão.
  3. **saida** (0,16 s) — bola (0,40; -0,30) → (0,33; -0,24). Sem toque. Corpo no fim: 5,60 m/s, rumo -37°, tronco -37°. Arrancada curta, tronco à frente.
- **Bote:** protegido 0,08–0,28 s; vulnerável 0,34–0,51 s. Ganha de quem já se jogou no bote.
- **Se errar:** A sola rola demais: a bola passa do pé esquerdo e para 1 m ao lado.
- **Emenda em:** Corte (0,36–0,64 s), Pedalada (0,36–0,64 s).
- **Reserva** (quem tem 2+ estrelas a menos): Troca de pé.

#### Tesoura ★★★☆☆ — `tesoura`

- **Serve para:** Como a pedalada, mas a perna passa por fora e pela frente da bola: vende a saída com a parte de fora. **Contra:** Marcador de frente que já conhece a pedalada; a 1,5–3,5 m.
- **Comando:** controle: RB + analógico direito para a frente · teclado: O + U + frente
- **Entrada:** 1,00–7,50 m/s (escrito para 5,00) · **saída:** 36° para a esquerda, ~7,00 m/s · **duração:** 0,62 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **adianta** (0,13 s) — bola (0,35; 0,00) → (0,36; 0,01). Sem toque. Corpo no fim: 5,80 m/s, rumo -9°, tronco -6°. O pé esquerdo pisa atrás e ao lado da bola e a perna direita se recolhe, como quem vai tocar com a parte de fora do direito.
  2. **tesoura** (0,30 s) — bola (0,36; 0,01) → (0,34; -0,12). Sem toque. Corpo no fim: 5,50 m/s, rumo 17°, tronco 19°. A perna direita sai pela direita da bola e passa pela frente dela, de fora para dentro, pousando à esquerda; quadril e ombros abrem para a direita na primeira metade; cabeça vende a direita.
  3. **saida** (0,19 s) — bola (0,34; -0,12) → (0,34; -0,23). Toque: pé esquerdo, fora em 0,43 s. Corpo no fim: 7,00 m/s, rumo -36°, tronco -34°. Parte de fora do pé esquerdo leva a bola; arrancada com a perna direita.
- **Bote:** protegido 0,20–0,45 s; vulnerável 0,00–0,15 s, 0,51–0,62 s.
- **Engana:** lado para a direita, pico em 0,30 s (janela 0,16–0,42 s), força 0,65.
- **Se errar:** A perna esbarra na bola: rola 1 m à frente.
- **Emenda em:** Corte (0,49–0,76 s), Elástico (0,49–0,76 s).
- **Reserva** (quem tem 2+ estrelas a menos): Pedalada.

#### Corte por trás da perna ★★★☆☆ — `corte_atras`

- **Serve para:** Em velocidade, passar o pé de apoio da bola e cortá-la por trás dele, deixando o marcador embalado. **Contra:** Marcador correndo junto, ao lado ou recuando rápido.
- **Comando:** controle: RB + analógico direito na diagonal para trás · teclado: O + U + diagonal para trás
- **Entrada:** 4,00–8,30 m/s (escrito para 6,50) · **saída:** 109° para a esquerda, ~6,40 m/s · **duração:** 0,60 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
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
- **Comando:** controle: LT + analógico direito na diagonal para trás · teclado: H + U + diagonal para trás
- **Entrada:** 0,00–5,00 m/s (escrito para 3,00) · **saída:** 103° para a esquerda, ~4,60 m/s · **duração:** 0,65 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **finta** (0,18 s) — bola (0,35; 0,00) → (0,33; 0,02). Sem toque. Corpo no fim: 1,60 m/s, rumo 0°, tronco 9°. O pé direito vem como num passe e para em cima da bola; ombros abrem para o passe, cabeça olha o alvo falso.
  2. **puxa** (0,15 s) — bola (0,33; 0,02) → (0,12; 0,06). Toque: pé direito, sola (contato de 0,13 s) em 0,18 s. Corpo no fim: 0,60 m/s, rumo 0°, tronco -17°. A sola puxa a bola para perto; joelho de apoio dobrado, tronco ereto.
  3. **leva** (0,13 s) — bola (0,12; 0,06) → (0,02; -0,25). Toque: pé direito, dentro em 0,33 s. Corpo no fim: 2,20 m/s, rumo -74°, tronco -69°. A parte de dentro do mesmo pé leva a bola cruzando à frente da perna esquerda; o corpo vira para a esquerda.
  4. **saida** (0,19 s) — bola (0,02; -0,25) → (-0,09; -0,39). Sem toque. Corpo no fim: 4,60 m/s, rumo -103°, tronco -103°. Sai pelo lado, tronco à frente.
- **Bote:** protegido 0,16–0,42 s; vulnerável 0,00–0,14 s, 0,50–0,65 s.
- **Engana:** chute, pico em 0,15 s (janela 0,05–0,24 s), força 0,50.
- **Se errar:** O último toque sai forte: a bola foge para o lado.
- **Emenda em:** Corte (0,50–0,79 s), Pedalada (0,50–0,79 s).
- **Reserva** (quem tem 2+ estrelas a menos): Virada de Cruyff.

### 4 estrelas

#### Elástico ★★★★☆ — `elastico`

- **Serve para:** Dois toques do mesmo pé num instante: a parte de fora mostra um lado, a de dentro leva para o outro. **Contra:** Marcador de frente a 1–2,5 m, parado; melhor saindo de pouca velocidade.
- **Comando:** controle: RB + analógico direito para o lado · teclado: O + U + lado
- **Entrada:** 0,00–6,00 m/s (escrito para 3,00) · **saída:** 54° para a esquerda, ~6,20 m/s · **duração:** 0,54 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **prepara** (0,12 s) — bola (0,35; 0,00) → (0,34; 0,06). Sem toque. Corpo no fim: 2,40 m/s, rumo 0°, tronco 3°. Bola um pouco à direita do pé direito, joelhos dobrados, peso no esquerdo.
  2. **fora** (0,14 s) — bola (0,34; 0,06) → (0,37; 0,22). Toque: pé direito, fora em 0,12 s. Corpo no fim: 2,40 m/s, rumo 29°, tronco 17°. A parte de fora do pé direito empurra a bola para a direita; tornozelo solto; bacia e ombros inclinam para a direita, cabeça junto.
  3. **dentro** (0,10 s) — bola (0,37; 0,22) → (0,36; -0,12). Toque: pé direito, dentro em 0,26 s. Corpo no fim: 2,60 m/s, rumo -40°, tronco -32°. Sem pousar, o pé contorna a bola e a parte de dentro a traz para a esquerda; a perna esquerda dá o passo para a esquerda; ombros viram de uma vez.
  4. **saida** (0,18 s) — bola (0,36; -0,12) → (0,23; -0,32). Sem toque. Corpo no fim: 6,20 m/s, rumo -54°, tronco -54°. Arrancada explosiva para a esquerda, tronco baixo.
- **Bote:** protegido 0,16–0,36 s; vulnerável 0,00–0,11 s, 0,42–0,54 s.
- **Engana:** lado para a direita, pico em 0,22 s (janela 0,12–0,32 s), força 0,85.
- **Se errar:** O segundo toque não pega: a bola fica do lado do primeiro, 0,8 m fora.
- **Emenda em:** Corte (0,42–0,68 s), Pedalada (0,42–0,68 s), Finta de corpo (0,42–0,68 s).
- **Reserva** (quem tem 2+ estrelas a menos): Corte.

#### Chapéu ★★★★☆ — `chapeu`

- **Serve para:** Levantar a bola por cima do marcador que vem para cima e buscá-la atrás dele. **Contra:** Marcador chegando rápido de frente, a 1–2 m. Ruim com ele longe: a bola cai no pé dele.
- **Comando:** controle: LB + analógico direito para a frente · teclado: P + U + frente
- **Entrada:** 0,00–5,50 m/s (escrito para 3,00) · **saída:** reto à frente, ~5,00 m/s · **duração:** 1,61 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **puxa** (0,24 s) — bola (0,35; 0,00) → (0,22; 0,06). Toque: pé direito, sola (contato de 0,15 s) em 0,07 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. A sola direita puxa a bola um palmo para trás; peso no pé esquerdo, bacia baixa, olhar no marcador.
  2. **cava** (0,10 s) — bola (0,22; 0,06) → (0,40; 0,06; 0,42 m de altura). Toque: pé direito, bico em 0,24 s. Corpo no fim: 2,60 m/s, rumo 0°, tronco 0°. Enquanto a bola rola de volta, o bico do pé direito entra por baixo dela e sobe (cavadinha); pulinho no pé esquerdo, braços sobem para equilibrar.
  3. **voo** (1,15 s, bola fora do pé, no ar) — bola (0,40; 0,06; 0,42 m de altura) → (0,55; 0,00). Sem toque. Corpo no fim: 5,00 m/s, rumo 0°, tronco 0°. Corre por um lado do marcador olhando a bola no ar; ombro à frente para passar.
  4. **domina** (0,12 s) — bola (0,55; 0,00) → (0,40; 0,00). Toque: pé direito, peito em 1,49 s. Corpo no fim: 5,00 m/s, rumo 0°, tronco 0°. Amortece a bola que quica e segue conduzindo.
- **Bote:** protegido 0,32–1,06 s; vulnerável 0,00–0,22 s, 1,35–1,61 s. Ganha de quem já se jogou no bote. A bola fica solta por um tempo (qualquer um pode chegar nela).
- **Engana:** altura, pico em 0,34 s (janela 0,24–0,48 s), força 0,70.
- **Se errar:** A bola sobe pouco e bate no marcador (resolvido pelo choque com o corpo).
- **Emenda em:** Corte (1,50–1,72 s).
- **Reserva** (quem tem 2+ estrelas a menos): Caneta.

#### Drible da vaca ★★★★☆ — `drible_vaca`

- **Serve para:** Em velocidade, tocar a bola por um lado do marcador e passar correndo pelo outro. **Contra:** Marcador de frente a 2–4,5 m, com espaço atrás dele; atacante embalado.
- **Comando:** controle: LB + analógico direito na diagonal à frente · teclado: P + U + diagonal à frente
- **Entrada:** 5,00–8,30 m/s (escrito para 6,50) · **saída:** 40° para a direita, ~7,80 m/s · **duração:** 0,96 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **toque** (0,16 s) — bola (0,35; 0,00) → (0,36; 0,05) → (0,60; 0,18). Toque: pé direito, fora em 0,10 s. Corpo no fim: 6,80 m/s, rumo -23°, tronco -17°. Toque com a parte de fora do pé direito na diagonal; o corpo já abre para o lado oposto; cabeça levanta para ver o espaço.
  2. **contorna** (0,80 s, bola fora do pé) — bola (0,60; 0,18) → (1,40; 1,20) → (0,32; 0,23). Sem toque. Corpo no fim: 7,80 m/s, rumo 40°, tronco 37°. Pique pelo outro lado do marcador, ombro à frente para não ser travado, e curva de volta para a bola.
- **Bote:** protegido nenhuma; vulnerável 0,00–0,14 s. A bola fica solta por um tempo (qualquer um pode chegar nela).
- **Engana:** velocidade, pico em 0,16 s (janela 0,08–0,28 s), força 0,60.
- **Se errar:** O toque sai na direção do marcador ou forte demais: bola a 2 m, de ninguém.
- **Emenda em:** Corte (0,86–1,08 s).
- **Reserva** (quem tem 2+ estrelas a menos): Finta de corpo.

#### Rolinho com pedalada ★★★★☆ — `rolinho_pedalada`

- **Serve para:** Rola a bola para um lado, pedala para o mesmo lado e sai para o outro: duas mentiras seguidas. **Contra:** Marcador de frente que acompanha bem o primeiro movimento.
- **Comando:** controle: LT + dois empurrões na diagonal à frente · teclado: H + U + diagonal à frente, duas vezes · começa igual a `rolinho` e decide até 0,20 s
- **Entrada:** 0,00–5,00 m/s (escrito para 3,00) · **saída:** 30° para a direita, ~6,00 m/s · **duração:** 0,67 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **rola** (0,22 s) — bola (0,35; 0,00) → (0,32; 0,02) → (0,30; -0,20). Toque: pé direito, sola (contato de 0,11 s) em 0,10 s. Corpo no fim: 2,40 m/s, rumo -20°, tronco -6°. Igual ao rolinho: sola direita rola a bola para a esquerda.
  2. **pedala** (0,26 s) — bola (0,30; -0,20) → (0,34; -0,12). Sem toque. Corpo no fim: 2,60 m/s, rumo -20°, tronco -17°. A perna esquerda passa por cima da bola de dentro para fora; ombro esquerdo cai, bacia vai para a esquerda: parece que vai sair por ali.
  3. **saida** (0,19 s) — bola (0,34; -0,12) → (0,35; 0,20). Toque: pé direito, dentro em 0,48 s. Corpo no fim: 6,00 m/s, rumo 30°, tronco 29°. O pé esquerdo empurra o chão para a direita e a parte de dentro do pé direito leva a bola na diagonal direita.
- **Bote:** protegido 0,08–0,20 s, 0,28–0,48 s; vulnerável 0,54–0,67 s.
- **Engana:** lado para a esquerda, pico em 0,14 s (janela 0,04–0,22 s), força 0,50; lado para a esquerda, pico em 0,39 s (janela 0,26–0,50 s), força 0,75.
- **Se errar:** O toque de saída cruza demais: a bola foge 0,9 m para a direita.
- **Emenda em:** Corte (0,54–0,80 s), Elástico (0,54–0,80 s).
- **Reserva** (quem tem 2+ estrelas a menos): Rolinho.

### 5 estrelas

#### Corte de letra ★★★★★ — `letra`

- **Serve para:** Com a bola do lado do pé ruim, cortar com o pé bom passando a perna por trás da perna de apoio. **Contra:** Marcador que fecha o lado do pé bom ou espera o cruzamento.
- **Comando:** controle: LB + analógico direito para o lado do pé ruim · teclado: P + U + lado do pé ruim
- **Entrada:** 1,00–7,00 m/s (escrito para 4,00) · **saída:** 69° para a esquerda, ~5,20 m/s · **duração:** 0,52 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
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
- **Comando:** controle: LB + analógico direito para o lado do pé bom · teclado: P + U + lado do pé bom
- **Entrada:** 0,00–6,00 m/s (escrito para 3,00) · **saída:** 54° para a direita, ~6,20 m/s · **duração:** 0,54 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **prepara** (0,12 s) — bola (0,35; 0,00) → (0,34; -0,02). Sem toque. Corpo no fim: 2,40 m/s, rumo 0°, tronco -3°. Bola à frente do pé direito, joelhos dobrados.
  2. **dentro** (0,14 s) — bola (0,34; -0,02) → (0,36; -0,22). Toque: pé direito, dentro em 0,12 s. Corpo no fim: 2,40 m/s, rumo -29°, tronco -17°. A parte de dentro do pé direito leva a bola para a esquerda; ombros e bacia vendem a esquerda.
  3. **fora** (0,10 s) — bola (0,36; -0,22) → (0,36; 0,16). Toque: pé direito, fora em 0,26 s. Corpo no fim: 2,60 m/s, rumo 40°, tronco 32°. O pé contorna a bola por cima e a parte de fora a traz para a direita; o pé esquerdo empurra o chão.
  4. **saida** (0,18 s) — bola (0,36; 0,16) → (0,23; 0,32). Sem toque. Corpo no fim: 6,20 m/s, rumo 54°, tronco 54°. Arrancada para a direita, tronco baixo.
- **Bote:** protegido 0,16–0,36 s; vulnerável 0,00–0,11 s, 0,42–0,54 s.
- **Engana:** lado para a esquerda, pico em 0,22 s (janela 0,12–0,32 s), força 0,85.
- **Se errar:** O toque de fora não pega: a bola fica do lado do primeiro toque.
- **Emenda em:** Corte (0,42–0,68 s), Pedalada (0,42–0,68 s).
- **Reserva** (quem tem 2+ estrelas a menos): Elástico.

#### Chapéu de costas ★★★★★ — `chapeu_costas`

- **Serve para:** De costas para o marcador colado, levantar a bola e jogá-la por cima da própria cabeça e da dele, e girar. **Contra:** Marcador colado nas costas (pivô recebendo de costas).
- **Comando:** controle: LB + analógico direito para trás · teclado: P + U + trás
- **Entrada:** 0,00–3,50 m/s (escrito para 1,50) · **saída:** para trás, ~4,50 m/s · **duração:** 1,50 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **levanta** (0,18 s) — bola (0,35; 0,00) → (0,34; 0,06) → (0,30; 0,20; 0,40 m de altura). Toque: pé direito, bico em 0,09 s. Corpo no fim: 1,00 m/s, rumo 0°, tronco 0°. O bico do pé direito entra por baixo da bola e a levanta enquanto o pé esquerdo dá um pulinho; braços abrem, costas contra o marcador.
  2. **toca** (0,10 s) — bola (0,30; 0,20; 0,40 m de altura) → (0,20; 0,28; 0,85 m de altura). Toque: pé direito, peito em 0,18 s. Corpo no fim: 1,00 m/s, rumo 0°, tronco 17°. Sem deixar cair, o peito do pé direito sobe e joga a bola para trás por cima da cabeça; tronco inclina à frente para abrir o arco.
  3. **voo** (1,10 s, bola fora do pé, no ar) — bola (0,20; 0,28; 0,85 m de altura) → (-0,45; 0,00). Sem toque. Corpo no fim: 4,50 m/s, rumo 180°, tronco 180°. Gira para a direita por fora do marcador e corre para onde a bola vai cair.
  4. **domina** (0,12 s) — bola (-0,45; 0,00) → (-0,40; 0,00). Toque: pé direito, peito em 1,38 s. Corpo no fim: 4,50 m/s, rumo 180°, tronco 180°. Amortece e segue.
- **Bote:** protegido 0,28–0,94 s; vulnerável 0,00–0,18 s, 1,24–1,50 s. Ganha de quem já se jogou no bote. A bola fica solta por um tempo (qualquer um pode chegar nela).
- **Engana:** altura, pico em 0,26 s (janela 0,16–0,38 s), força 0,80.
- **Se errar:** A bola não passa por cima: bate na cabeça ou no ombro do marcador (choque com o corpo).
- **Emenda em:** Corte (1,40–1,60 s).
- **Reserva** (quem tem 2+ estrelas a menos): Roleta.

#### Lambreta ★★★★★ — `lambreta`

- **Serve para:** Prender a bola entre os pés, rolá-la pela panturrilha e jogá-la com o calcanhar por cima da própria cabeça e do marcador. **Contra:** Marcador de frente a 1,5–3,5 m, vindo ou esperando; atacante em corrida moderada.
- **Comando:** controle: LB + dois empurrões para a frente · teclado: P + U + frente, duas vezes · começa igual a `chapeu` e decide até 0,22 s
- **Entrada:** 3,00–8,00 m/s (escrito para 5,00) · **saída:** reto à frente, ~4,00 m/s · **duração:** 2,02 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **puxa** (0,24 s) — bola (0,35; 0,00) → (0,22; 0,06). Toque: pé direito, sola (contato de 0,15 s) em 0,07 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. Igual ao chapéu: a sola direita puxa a bola para trás.
  2. **prende** (0,18 s) — bola (0,22; 0,06) → (-0,14; -0,06). Toque: pé direito, sola (contato de 0,16 s) em 0,24 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. A sola continua e deixa a bola entre os pés, encostada no calcanhar do pé esquerdo, que está à frente; joelhos dobrados.
  3. **sobe** (0,14 s) — bola (-0,14; -0,06) → (-0,36; -0,08; 0,36 m de altura). Toque: pé direito, peito em 0,42 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. O peito do pé direito rola a bola subindo pela parte de trás da perna esquerda; braços abertos.
  4. **calcanhar** (0,07 s) — bola (-0,36; -0,08; 0,36 m de altura) → (-0,29; -0,07; 0,72 m de altura). Toque: pé esquerdo, calcanhar em 0,56 s. Corpo no fim: 2,00 m/s, rumo 0°, tronco 0°. O calcanhar esquerdo chuta para cima e para trás num pulinho, a bola sobe pelas costas; tronco inclina à frente.
  5. **voo** (1,27 s, bola fora do pé, no ar) — bola (-0,29; -0,07; 0,72 m de altura) → (0,50; 0,00). Sem toque. Corpo no fim: 4,00 m/s, rumo 0°, tronco 0°. Corre por um lado do marcador olhando a bola que passa por cima.
  6. **domina** (0,12 s) — bola (0,50; 0,00) → (0,40; 0,00). Toque: pé direito, peito em 1,90 s. Corpo no fim: 4,00 m/s, rumo 0°, tronco 0°. Amortece e segue.
- **Bote:** protegido 0,62–1,50 s; vulnerável 0,00–0,42 s, 1,76–2,02 s. Ganha de quem já se jogou no bote. A bola fica solta por um tempo (qualquer um pode chegar nela).
- **Engana:** altura, pico em 0,63 s (janela 0,50–0,76 s), força 0,80.
- **Se errar:** O calcanhar pega mal: a bola cai nas costas do próprio jogador.
- **Emenda em:** Corte (1,90–2,14 s).
- **Reserva** (quem tem 2+ estrelas a menos): Chapéu.

### Movimentos de base

#### Toque de condução (base) — `conducao`

- **Serve para:** Levar a bola correndo: um toque por passada no trote, a cada duas no pique.
- **Comando:** controle: analogicoEsquerdo · teclado: analogicoEsquerdo
- **Entrada:** 0,00–8,30 m/s (escrito para 5,60) · **saída:** reto à frente, ~5,60 m/s · **duração:** 0,30 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **ciclo** (0,30 s) — bola (0,35; 0,00) → (0,47; 0,00) → (0,35; 0,00). Toque: pé direito, peito em 0,00 s. Corpo no fim: 5,60 m/s, rumo 0°, tronco 0°. Toque com o peito ou a parte de fora do pé no meio da passada; braços um pouco abertos; cabeça levanta a cada dois ou três toques.
- **Bote:** protegido nenhuma; vulnerável 0,10–0,24 s.

#### Condução curta (base) — `conducao_curta`

- **Serve para:** Bola colada, passos curtos, para marcação em cima (LT segurado).
- **Comando:** controle: LT · teclado: LT
- **Entrada:** 0,00–4,00 m/s (escrito para 3,90) · **saída:** reto à frente, ~3,90 m/s · **duração:** 0,22 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **ciclo** (0,22 s) — bola (0,33; 0,00) → (0,30; 0,00) → (0,37; 0,00) → (0,33; 0,00). Toque: pé direito, dentro em 0,10 s. Corpo no fim: 3,90 m/s, rumo 0°, tronco 0°. Centro de gravidade baixo, braços abertos, toques com a parte de dentro e de fora alternando.
- **Bote:** protegido nenhuma; vulnerável 0,12–0,20 s.

#### Toque longo (espetar a bola) (base) — `toque_longo`

- **Serve para:** Espaço livre à frente: empurra a bola 3–5 m e corre atrás no pique.
- **Comando:** controle: RT-duas-vezes · teclado: RT-duas-vezes
- **Entrada:** 3,00–8,30 m/s (escrito para 7,00) · **saída:** reto à frente, ~8,30 m/s · **duração:** 0,98 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **toque** (0,14 s) — bola (0,35; 0,00) → (0,31; 0,00) → (0,60; 0,00). Toque: pé direito, peito em 0,08 s. Corpo no fim: 7,50 m/s, rumo 0°, tronco 0°. Toque firme com o peito do pé no meio da passada, sem quebrar o ritmo.
  2. **corre** (0,84 s, bola fora do pé) — bola (0,60; 0,00) → (1,90; 0,00) → (0,40; 0,00). Sem toque. Corpo no fim: 8,30 m/s, rumo 0°, tronco 0°. Pique: joelho alto, tronco projetado, braços a 90°.
- **Bote:** protegido nenhuma; vulnerável 0,10–0,90 s.

#### Mudança de ritmo (base) — `mudanca_ritmo`

- **Serve para:** Frear até o trote e explodir: o marcador acompanha a freada e perde a arrancada.
- **Comando:** controle: RT-solta-aperta · teclado: RT-solta-aperta
- **Entrada:** 4,00–8,30 m/s (escrito para 7,00) · **saída:** reto à frente, ~8,00 m/s · **duração:** 0,50 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **freia** (0,25 s) — bola (0,35; 0,00) → (0,30; 0,00). Sem toque. Corpo no fim: 4,00 m/s, rumo 0°, tronco 0°. Passos curtos, tronco recua um pouco, cabeça levanta.
  2. **acelera** (0,25 s) — bola (0,30; 0,00) → (0,42; 0,00). Toque: pé direito, peito em 0,25 s. Corpo no fim: 8,00 m/s, rumo 0°, tronco 0°. Joelho de apoio dobra e estende com força; tronco cai para a frente.
- **Bote:** protegido nenhuma; vulnerável 0,30–0,45 s.
- **Engana:** freio, pico em 0,22 s (janela 0,10–0,30 s), força 0,35.

#### Parada com a sola (base) — `parada`

- **Serve para:** Soltou o direcional: pisa na bola e para.
- **Comando:** controle: soltaAnalogicoEsquerdo · teclado: soltaAnalogicoEsquerdo
- **Entrada:** 0,00–8,30 m/s (escrito para 5,00) · **saída:** reto à frente, ~0,00 m/s · **duração:** 0,18 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **pisa** (0,18 s) — bola (0,35; 0,00) → (0,30; 0,05). Toque: pé direito, sola em 0,11 s. Corpo no fim: 0,00 m/s, rumo 0°, tronco 0°. Freada em dois passos, tronco recua, sola pousa na bola.
- **Bote:** protegido nenhuma; vulnerável 0,00–0,10 s.

#### Proteção de bola (base) — `protecao`

- **Serve para:** Marcador perto (LT): o corpo entre ele e a bola, bola no pé de longe.
- **Comando:** controle: LT-marcador-perto · teclado: LT-marcador-perto
- **Entrada:** 0,00–3,00 m/s (escrito para 2,00) · **saída:** 52° para a direita, ~2,80 m/s · **duração:** 0,60 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **vira** (0,20 s) — bola (0,35; 0,00) → (0,20; 0,25). Toque: pé direito, sola em 0,06 s. Corpo no fim: 1,50 m/s, rumo 29°, tronco 52°. Vira de lado ou de costas para o marcador; base larga, joelhos dobrados.
  2. **segura** (0,40 s, enquanto segura: 0,20–3,00 s) — bola (0,20; 0,25) → (0,20; 0,25). Toque: pé direito, sola (contato de 0,40 s) em 0,20 s. Corpo no fim: 2,80 m/s, rumo 52°, tronco 52°. Braço do lado do marcador estendido e baixo (sente sem empurrar), ombro contra ele, bola na sola do pé de longe, cabeça olhando por cima do ombro.
- **Bote:** protegido 0,20–0,50 s; vulnerável 0,00–0,12 s.

#### Arrasto na virada (base) — `arrasto`

- **Serve para:** Virada fechada: a bola vai presa ao pé e acompanha a curva.
- **Comando:** controle: viradaFechada · teclado: viradaFechada
- **Entrada:** 0,00–7,00 m/s (escrito para 4,00) · **saída:** 80° para a direita, ~4,00 m/s · **duração:** 0,30 s
- **Fases** (bola em metros, à frente; ao lado, + = direita; versão do pé direito):
  1. **virada** (0,30 s) — bola (0,35; 0,00) → (0,34; 0,04) → (0,29; 0,22) → (0,07; 0,41). Toque: pé direito, dentro (contato de 0,22 s) em 0,06 s. Corpo no fim: 4,00 m/s, rumo 80°, tronco 80°. Corpo baixo e inclinado para dentro da curva, braço de dentro baixo, de fora alto.
- **Bote:** protegido nenhuma; vulnerável 0,10–0,25 s.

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

### Tabela (direção em relação ao corpo; lado = para onde a bola sai)

| | Frente | Diagonal à frente | Lado | Diagonal para trás | Trás |
|---|---|---|---|---|---|
| **Sem modificador** | Pedalada ② | Finta de corpo ① | Corte ① | Virada de Cruyff ② | Puxada ① |
| **LT** (pé colado) | Caneta ③ | Rolinho ③ | Troca de pé ② | Puxada em V ③ | Meia-volta ① |
| **RB** (finta em velocidade) | Tesoura ③ | Garrincha ② | Elástico ④ | Corte por trás da perna ③ | (livre) |
| **LB** (ousadia, bola no ar) | Chapéu ④ | Drible da vaca ④ | Letra ⑤ (lado do pé ruim) · Elástico invertido ⑤ (lado do pé bom) | (livre) | Chapéu de costas ⑤ |
| **Chute segurado** | | | Finta de chute ② | | |

Compostos (o gesto continua o de um drible simples):

| Composto | Gesto | Começa como | Decide até |
|---|---|---|---|
| Pedalada dupla ③ | frente, duas vezes | Pedalada | 0,28 s |
| Para e arranca ① | trás, segurando | Puxada | 0,14 s |
| Roleta ③ | trás, varrendo pelo lado até a frente (meia-lua) | Puxada | 0,14 s |
| Rolinho com pedalada ④ | LT + diagonal à frente, duas vezes | Rolinho | 0,16 s |
| Lambreta ⑤ | LB + frente, duas vezes | Chapéu | 0,20 s |

Lógica para lembrar: **sem nada** são os dribles de todo dia, um em cada
direção; **LT** (que já é a condução curta) são os de pé colado e sola; **RB**
são as fintas que enganam sem frear; **LB** é a ousadia, com a bola no ar.
Repetir o empurrão repete a finta; segurar segura a bola; girar o analógico
gira o corpo. Casas livres (RB + trás, LB + diagonal para trás) fazem o mesmo
que sem modificador: nada fica mudo, e sobra espaço para dribles futuros.

Sem conflito com o que existe:
- Sem a bola, o empurrão do analógico direito continua trocando de jogador.
- Com a bola, RB e LB segurados não fazem nada sozinhos: RB só muda o chute
  quando se chuta; LB com a bola não lança (o lançamento é X/L) e só troca de
  jogador sem a bola. O empurrão do analógico nunca chuta, então segurar RB ou
  LB para um drible não dispara chute colocado nem cavadinha.
- LT com a bola já é condução curta: os dribles de LT são justamente os de quem
  está conduzindo colado.
- **Finta de chute**: o empurrão durante a carga do chute cancela a carga. A
  simulação tem de engolir o próximo `shootReleased` (hoje ele dispararia um
  chute fraco com `max(0,15, charge)`).

### Detecção do analógico direito (em `src/core/input.js`)

Hoje: o empurrão arma abaixo de 0,3 e dispara acima de 0,6, entregando a
direção uma vez (`flickX/flickZ`). Fica igual, e a entrada passa a expor também o
vetor do analógico a cada leitura (campos novos `aimX/aimZ`, sem mexer nos
antigos). Cada gesto:

| Gesto | Detecção | Quem decide |
|---|---|---|
| **toque** | o empurrão de hoje: um disparo, com a direção | entrada; o drible começa no mesmo passo |
| **duplo** | segundo disparo no mesmo setor (±30° da direção do primeiro, no referencial de entrada do drible) antes do ponto de decisão | simulação (`promover(id, t, 'duplo')`) |
| **segurar** | no ponto de decisão o analógico ainda está acima de 0,5 e a menos de 35° da direção do empurrão | simulação; soltar abaixo de 0,3 termina a espera |
| **meiaLua** | no ponto de decisão o analógico, ainda acima de 0,5, varreu 60° ou mais para um lado; esse lado é o do giro | simulação |

A direção é sempre convertida para o corpo com `anguloRelativo(x, z, facing)` e
classificada em cinco setores de 45° (`setorDe`). Empurrão para a frente ou
para trás quase reto (menos de 7° de lado) deixa a resolução escolher o lado
que põe o toque decisivo no pé bom.

### Teclado

Não há segundo analógico, então **U segurado transforma WASD no analógico
direito** (o jogador mantém o último rumo enquanto U está apertado, no máximo
0,5 s). U + direção = toque; U duas vezes com a direção = duplo; U + direção
mantidos = segurar; com U segurado, rolar as teclas trás → lado → frente =
meia-lua. U sozinho = toque para a frente (pedalada), como hoje. Modificadores:
H (= LT), O (= RB), P (= LB), K segurado (= chute carregando).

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

Em 12 partidas IA contra IA: 104 dribles de 19 tipos (corte, 6% deles), 82% com o
time ainda com a bola no fim, 3 defensores enganados.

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

Emendas mais naturais (estão nos dados): corte → corte (corte duplo); pedalada
→ corte ou elástico; elástico → corte; para e arranca → pedalada; roleta →
pedalada; finta de chute → finta de chute (a segunda finta é clássica);
troca de pé → troca de pé.

## 10. O gesto (`skill.js`, `skillplans.js`)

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

## 12. Fontes

Pesquisa em texto, material de treino e de biomecânica (nenhuma imagem, nenhum
material de jogo eletrônico usado):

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
