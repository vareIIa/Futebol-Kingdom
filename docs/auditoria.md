# Auditoria do jogo (05/12/2026)

Auditoria independente feita jogando por código (`window.__game`) na aba própria
do navegador, com tiras de capturas a cada 2 a 20 passos de simulação e medidas
escritas embaixo de cada quadro. Nenhum arquivo do jogo foi alterado.

- **Código medido:** a página foi recarregada às 21:38:24; as medidas finais são
  das 21:41, com `kicks.js` (21:22), `carry.js` (21:24), `keeper.js` (21:37) e o
  resto como estava às 21:38. Capturas com hora anterior a 21:38 são do código
  das 21:21 e estão marcadas como tal.
- **Ferramentas:** `docs/captura.js` (tira, câmera, medida da bola ao pé) e
  `docs/bateria.js` (as situações desta auditoria, uma função por área).
- **Capturas:** 30 tiras em `docs/capturas/` (cada tira tem 8 a 12 quadros).
- Abreviações: m = metros, m/s = metros por segundo, passo = 1/60 s (16,7 ms).

---

## 1. Resumo: os 10 piores problemas

| # | Problema (o que quem joga sente) | Medida | Onde | Gravidade |
|---|---|---|---|---|
| 1 | **Recebendo um passe, o jogador foge da bola** se o direcional continua apontado para onde o passe foi (o gesto natural de quem acabou de mirar). | Passe curto de 14 m: o alvo andou 10,6 m e **não recebeu em 2,2 s**; lançamento de 23 m, idem. Soltando o direcional, recebe em 0,75 s. | `match.js` `updateUser`, l. 477-481 | Crítica |
| 2 | **Bote com A quase nunca encosta na bola.** | 75 apertos correndo atrás da IA: **9 contatos (12 %), 3 roubadas (4 %)**, 0 faltas. A 1,0 m: 1 contato em 25. | `defense.js` `startTackle` (direção travada no aperto), `updateTackle` | Crítica |
| 3 | **Troca no LB fica presa em dois jogadores**, mesmo com outro mais perto da bola. | 6 apertos seguidos: 6 ↔ 7 alternando (o 7 a 13-14 m da bola); o 10, a 3,2 m e primeiro do ranking, nunca é escolhido. | `defense.js` `switchControl` (par congelado em apertos < 0,8 s) | Alta |
| 4 | **Bola parada sai da marca antes da cobrança**: o direcional leva a bola. Falta cobrada por zagueiro. | Falta: bola andou **3,05 m** antes do chute; pênalti: **1,46 m**. Batedor da falta frontal: id 3 (zagueiro). | `carry.js` `carryBall` l. 57 (primeiro toque direcionado vale em bola parada); `restarts.js` `restart` (escolha do batedor) | Alta |
| 5 | **Goleiro não mergulha.** | 4 chutes de 25 m: nenhum `dive`. Chute de 32,7 m/s entrou sem reação; colocado (18,7 m/s) ele segura em pé. | `keeper.js` `goalkeeper` | Alta |
| 6 | **Chute normal e colocado saem altos e lentos** ("bola flutuando"). | Normal: 23,5 m/s, sobe a **3,25 m**; colocado: 18,7 m/s, 3,07 m. Atraso de **100 ms** entre soltar o botão e a bola sair. | `kicks.js` (chute: ângulo vertical e força), `match.js` (buffer do chute) | Alta |
| 7 | **Gesto do chute duro**: depois do contato a perna fica aberta e parada ~0,3 s, sem passo de apoio nem continuação. | Captura 24, quadros 8-11 (t17-t23): pernas em tesoura imóveis enquanto a bola já está a 1,4-2,6 m. | `render/anim/gestures/kick.js` | Média-alta |
| 8 | **Passe sem força nem intenção**: velocidade quase fixa, passe em profundidade às cegas. | Passe de 6 m e de 14 m saem a 12,5-13,3 m/s; lançamento de 23 m a 17,9 m/s não chega (alvo fugindo, ver 1). Passe em profundidade sem companheiro à frente vai para o adversário (captura 13, código das 21:21). | `kicks.js` `passTo` (v = √(72 + 8d)), passe sem alvo a 15 m/s fixo | Média-alta |
| 9 | **Drible dá velocidade de graça e afunda o corpo.** | Pedalada sem pique: 5,2 → **8,6 m/s** em 0,15 s; quadril 0,83 → 0,74 m; no corte, bola a até 0,56 m do pé. | `carry.js` l. 277 e 306 (`boostT`), `match.js` l. 456; animação em `gestures/dribble.js` | Média (agente de dribles já está nisso) |
| 10 | **Regras de bola parada estranhas**: lateral cobrada com o pé; escanteio a 30 m/s; na saída de bola a IA conduz sozinha 6-7 s. | Lateral: bola sai a 17 m/s, chão; escanteio: 30,6 m/s (33,6 no código das 21:21); saída: 6,6 s com a bola sem passar. | `restarts.js`, `kicks.js` l. 101, `ai.js` | Média |

Fora dos 10, com peso: os companheiros do humano nunca dão bote (só cercam), a
repetição de gol começa antes de um teletransporte de bola parada, a câmera é
única e esconde a bola atrás do corpo quando o jogador corre para cima, e tirar
o controle no meio da carga dispara o chute.

**O que está bom (medido):** bola ao pé na condução (média 0,10-0,15 m do pé
desenhado, nunca perdeu a posse girando o analógico); curva do chute colocado
(2,6 m) e do normal (1,05 m) depois da mudança das 21:22; nenhum NaN, nenhum erro
de console do jogo; 0,05 ms por passo de simulação.

---

## 2. Achados por área

Cada achado: **evidência** (captura e medida), **causa provável** (arquivo e
função), **gravidade** (Crítica, Alta, Média, Baixa).

### 2.1 Condução

| Situação | Medida (21:41) | Captura |
|---|---|---|
| Trote | bola ao pé: média 0,13, p90 0,31, máx 0,37 m; ao corpo 0,34 m | `01_conducao_trote_perto.jpg` |
| Pique | ao pé: média 0,12, máx 0,35 m | `02_conducao_pique_perto.jpg` |
| Virada de 90° | ao pé: média 0,12, máx 0,38 m; posse mantida | `03_virada_90_jogo.jpg` |
| Meia-volta 180° | ao pé: média 0,10, máx 0,26 m | `04_meia_volta_180_perto.jpg` |
| Analógico girando | ao corpo até 0,64 m; nunca perdeu a posse | `05_analogico_girando_perto.jpg` |
| Parar e arrancar | ao pé: máx 0,39 m; salto máx da bola 0,16 m por passo | `06_parar_e_arrancar_perto.jpg` |

- **C1. Bola some atrás do corpo correndo para cima da tela** (câmera de
  transmissão, 27 m de altura, 50 m atrás). Captura `03_virada_90_jogo.jpg`.
  Causa: `render/env/camera.js` sem ajuste de ângulo; anel amarelo e seta são
  desenhados por cima da bola (`ui/indicators.js`). Gravidade: Média.
- **C2. Uniforme escuro à noite com pouco contraste** com o gramado (todas as
  capturas de jogo). Causa: kit `carvao` + iluminação `night`. Gravidade: Baixa.
- As queixas antigas "bola longe do pé" e "perde a bola ao girar" **não se
  reproduzem** no código atual.

### 2.2 Passe

| Situação | Atraso | Saída | Chegada | Alvo andou | Captura |
|---|---|---|---|---|---|
| Curto para trás (14 m), direcional segurado | 50 ms | 13,3 m/s | **não chegou em 2,2 s** | 10,6 m | `10_passe_curto_direcional_segurado.jpg` |
| O mesmo, direcional solto | 50 ms | 13,3 m/s | 750 ms (10,3 m/s) | 4,9 m | `10b_passe_curto_direcional_solto.jpg` |
| De lado (6 m), segurado | 50 ms | 12,5 m/s | 1067 ms | 5,9 m | `11_passe_lado_direcional_segurado.jpg` |
| Lançamento (23 m), segurado | 67 ms | 17,9 m/s, 4,15 m de altura | **não chegou em 2,2 s** | 10,7 m | `12_lancamento_direcional_segurado.jpg` |
| Profundidade sem ninguém à frente | — | — | vai para o adversário | — | `13_profundidade_frente.jpg` (21:26) |
| Gesto do passe de perto | — | — | — | — | `14_gesto_passe_perto.jpg` |

- **P1 (Crítica). Receptor foge da bola.** Em `match.js` `updateUser`
  (l. 477-481), com passe vindo e o direcional "a favor" (`along > -0,35`), o
  ponto de encontro vira `intercept + direcional × 1,1 m`, recalculado a cada
  passo: o ponto anda junto com a bola e o jogador corre na frente dela. Quem
  acabou de passar costuma continuar com o direcional na direção do passe, e o
  controle já foi para o receptor. Em 10 e 12 a bola passa ao lado dele e morre.
  Vale conferir também o limite de velocidade de domínio em `carry.js`
  (`maxControlSpeed`, l. 394). É a mesma raiz da queixa "receptor tem de ir
  sozinho até a bola".
- **P2 (Média-alta). Força do passe quase fixa.** `kicks.js` `passTo`:
  v = clamp(√(72 + 8d), 10, 28). Para 6 m dá 11 m/s e para 14 m, 13 m/s: o passe
  curto chega forte e o médio chega devagar (14 m em 0,75-1,6 s). O passe sem
  alvo sai sempre a 15 m/s. Não existe carga de força no passe.
- **P3 (Média). Passe em profundidade às cegas.** Sem companheiro à frente, o
  passe vai para o espaço diante do adversário (captura 13). Causa: escolha do
  alvo em `kicks.js` sem filtrar ângulo e linha de passe.
- **P4 (Baixa).** Atraso de 50-67 ms entre o botão e a saída: aceitável, mas
  somado à animação de preparação cria a "travada" da queixa.

### 2.3 Chute

| Tipo | Atraso ao soltar | Saída | Curva | Altura máx | Goleiro | Desfecho | Captura |
|---|---|---|---|---|---|---|---|
| Normal (carga média) | 100 ms | 23,5 m/s | 1,05 m | 3,25 m | não mergulhou | sem desfecho em 1,8 s | `20_chute_normal_medio.jpg` |
| Colocado (RB) | 100 ms | 18,7 m/s | 2,61 m | 3,07 m | segurou em pé | goleiro | `21_chute_colocado_rb.jpg` |
| Cavadinha (LB) | 83 ms | 17,0 m/s | 0 | 5,46 m | não mergulhou | sem desfecho em 1,8 s | `22_cavadinha_lb.jpg` |
| Forte (carga máxima) | 100 ms | 32,7 m/s | 0,22 m | 1,94 m | não mergulhou | GOL | `23_chute_forte_maximo.jpg` |
| Gesto de perto | — | — | — | — | — | — | `24_gesto_chute_perto.jpg` |

- **S1 (Alta). Chute normal e colocado altos e lentos.** Sobem acima de 3 m (a
  trave tem 2,44 m) a 25 m do gol; o normal médio leva ~1,1 s para chegar ao gol.
  Causa: ângulo vertical e força base do chute em `kicks.js`.
- **S2 (Média). 100 ms entre soltar e a bola sair**, enquanto o passe leva
  50 ms. Causa: espera da animação no buffer do chute (`match.js`/`kicks.js`).
- **S3 (Média-alta). Gesto.** Captura 24: preparação (t7-t11) e contato (t13)
  legíveis; depois a perna de chute e a de apoio ficam abertas e imóveis por
  ~0,3 s (t17-t23), sem passo de apoio, sem braço de equilíbrio e sem a perna
  seguindo a bola. No quadro 0 o rótulo `kickKind` ainda diz `pass` (resto do
  lance anterior). Causa: `render/anim/gestures/kick.js` (fase de continuação).
- **S4 (Baixa).** Chute de primeira de costas para o gol (cavadinha) tinha
  alcance de ~1 m no código das 21:21; não refeito.

### 2.4 Drible

| Drible | Quadril mín–máx | Bola ao pé (média / máx) | Captura |
|---|---|---|---|
| Corte | 0,77–0,84 m | 0,19 / 0,56 m | `30_drible_corte.jpg` |
| Pedalada | 0,76–0,83 m | 0,18 / 0,32 m | `31_drible_pedalada.jpg` |
| Giro | 0,74–0,83 m | 0,11 / 0,22 m | `32_drible_giro.jpg` |
| Corte pelo analógico direito | 0,76–0,85 m | 0,12 / 0,27 m | `33_drible_analogico_direito_corte.jpg` |

- **D1 (Média). Velocidade grátis.** Pedalada sem pique: 5,2 → 8,6 m/s
  (captura 31, quadros 0-4). Causa: `boostT` em `carry.js` l. 277/306 e teto
  `sprintSpeed × 1,05` em `match.js` l. 456; também `defense.js` l. 63 e 109.
- **D2 (Média). Quadril baixa até 9 cm** durante o drible (corpo "afunda").
  Causa: `render/anim/gestures/dribble.js` / `layers.js`.
- **D3 (Média). A pedalada não se lê**: o pé passa por cima, mas a câmera de
  jogo não mostra; no corte a bola se afasta 0,56 m e some atrás da perna.
- O agente de dribles (`docs/dribles.md`, `src/sim/skills.js`) está nessa área:
  usar estas medidas como linha de base.

### 2.5 Defesa (bote, cercar, troca)

| Bote com A a | Apertos | Contato | Roubou | dO no contato | W |
|---|---|---|---|---|---|
| 1,0 m | 25 | 1 | 0 | 0,26 | 0,46 |
| 1,4 m | 25 | 6 | 3 | 0,39 (0,40-0,43) | 0,46 |
| 2,0 m | 25 | 2 | 0 | 0,45 | 0,46 |

Captura `40_bote_correndo.jpg` (21:32, código anterior: 6 de 20 ganhos).

- **F1 (Crítica). O bote erra a bola.** `startTackle` fixa a direção
  (`adx/adz`) na posição da bola no instante do aperto; `updateTackle` anda em
  linha reta nessa direção. Quem conduz a 4 m/s sai da linha em 0,1-0,2 s: 66 de
  75 botes não encostam. Quando encosta, a chance é
  `0,5 + (dO − W) × 2,2`, e dO fica abaixo de W (bola colada ao pé), então perde.
  Com `protectT > 0` e drible em curso, o bote falha sem aviso (l. 59).
- **F2 (Alta). Troca no LB.** `switchControl` (l. 282-295) congela o par
  (melhor, segundo) do primeiro aperto enquanto os apertos vêm a menos de 0,8 s;
  "nunca passa do segundo". Medido: 6 ↔ 7 seis vezes; no fim o ranking era
  10 (3,2 m), 7, 6, 4. A troca pelo analógico direito (`switchToward`) funciona.
- **F3 (Média). Companheiros do humano não dão bote**, só cercam
  (`ai.js`, plano de defesa do time 0). O humano tem de fazer toda a pressão.
- **F4 (Baixa). Cercar (segurar o gatilho)** quase não gera contato; não há
  retorno visual de que o cerco está "ganhando".

### 2.6 Goleiro

- **G1 (Alta). Não mergulha** em nenhum dos 4 chutes (`action === 'dive'` nunca
  apareceu); o chute forte entra sem reação (captura 23), o colocado é agarrado
  em pé (captura 21). Causa: decisão de mergulho em `keeper.js` `goalkeeper`
  (arquivo novo das 21:37, ainda sem ajuste). Animação em
  `render/anim/gestures/keeper.js`.
- **G2 (Baixa).** Na repetição o goleiro fica parado no gol
  (`60_gol_e_repeticao.jpg`, 21:35).

### 2.7 IA

- **I1 (Média). Saída de bola**: o adversário conduz sozinho 6,6 s sem passar
  (`00_saida_jogo_cheio.jpg`, 21:23). Causa: `ai.js` (plano com a bola) não
  pesa o passe nos primeiros segundos.
- **I2 (Média). Recebeu, parou**: a IA fica ~0,5 s parada depois de dominar
  (`80_jogo_ia_ataca_humano_parado.jpg`, 21:36).
- **I3 (Baixa). Dois jogadores sobrepostos** na saída (20 e 21 ambos em
  (10, 0)). Causa: posições de `restarts.js` `kickoff` sem separação.
- `tactics.js` (bloco, linha, gatilhos de pressão) é usado desde 21:38; não
  avaliei o efeito numa partida inteira.

### 2.8 Regras e bola parada

| Situação | Medida | Captura |
|---|---|---|
| Escanteio (humano cruza com LB) | saída 30,6 m/s; câmera leva ~1 s até o canto | `50_escanteio_humano_cruza.jpg` |
| Falta frontal (30 m) | bola andou 3,05 m antes do chute; batedor id 3 (zagueiro) | `51_falta_frontal_humano_chuta.jpg` |
| Pênalti | bola andou 1,46 m antes do chute | `52_penalti_humano_chuta.jpg` |
| Lateral | cobrada com o pé, 17 m/s rasteira | `53_lateral_humano.jpg` |

- **R1 (Alta). Toque direcionado em bola parada.** `restart` chama `setOwner`,
  que liga `firstTouch = true` (`match.js` l. 225); `carryBall` (l. 57) aplica o
  primeiro toque direcionado e a bola anda com o direcional (evento `firstTouch`
  registrado na falta e no pênalti).
- **R2 (Média). Batedor = mais perto**, mesmo zagueiro. `restarts.js` `restart`.
- **R3 (Média). Lateral com o pé.** `kicks.js` l. 101 trata a lateral como passe;
  não há gesto de arremesso com as mãos (só o goleiro tem `throwing` em
  `view.js` l. 118).
- **R4 (Média). Escanteio forte demais** (30-34 m/s): `crossTo` em `kicks.js`.
- **R5 (Baixa).** Expulso some para o banco na hora; goleiro sem atributo
  próprio de goleiro; fase de reinício de 0,9 s e pênalti de 1,4 s (curtas para
  se posicionar). Cartões: segundo amarelo vira vermelho (ok); reset limpa (ok).

### 2.9 Câmera e repetição

- **K1 (Média).** Câmera única de transmissão sem opções de altura/distância
  (`render/env/camera.js`).
- **K2 (Média). Repetição começa cedo demais**: `REPLAY_BEFORE = 3,6 s`
  (`main.js` l. 34, 251) pega lances anteriores a um teletransporte de bola
  parada; a câmera rasante fica tapada por cabeças (captura 60).
- **K3 (Baixa).** Na saída de bola os jogadores aparecem de uma vez na posição
  (sem transição).
- **K4 (Baixa).** `halfShown` só é avaliado com a fase em `play` (`main.js`
  l. 325): o aviso de intervalo depende do reinício.

### 2.10 Som

Não verificado (sem áudio na aba de teste). Existem `audio/sound.js` e
`audio/director.js`; não conferi quais eventos tocam.

### 2.11 Menus e pausa

- Menu, pausa, intervalo e fim funcionam por `menuInput`/`pause`/`resume`
  (verificado pelos estados, sem arquivo de captura de menu: o screenshot do
  navegador não fica em disco).
- Trocar de time 4 vezes não vaza objetos (41 filhos na cena); mesmo time dos dois
  lados usa o segundo uniforme (`81_mesmo_time_dos_dois_lados.jpg`).
- **M1 (Média). Aba oculta pausa** (`visibilitychange`) — certo; mas **tirar o
  controle não pausa**, e se for tirado com o chute carregando, **o chute sai**
  (`core/input.js`). Reconectar com o botão apertado fica mascarado até soltar (ok).

### 2.12 Desempenho

- Simulação: 0,052 ms por passo. CPU de desenho: ~1,7 ms por quadro em qualquer
  qualidade; 353 chamadas de desenho, 541 mil triângulos.
- Não medido: tempo de GPU e FPS reais (aba em segundo plano roda ~1 quadro/s).

### 2.13 Código

- **X1 (Média). Estado global mutável**: `main.js` l. 127-130 escreve em
  `config.TEAMS` ao montar a reserva.
- **X2 (Média). Regras espalhadas**: a mesma decisão (quem pega a bola, ponto
  de encontro) existe em `match.js` `updateUser`, `carry.js` e `ai.js`; a
  correção de P1 tem de olhar os três.
- **X3 (Baixa).** `setOwner` de um jogador do time 1 pode ligar
  `autoSwitchPending` sem dono humano no lance (efeito colateral em testes).
- **X4 (Baixa).** Campos de lances anteriores ficam no jogador (`kickKind`
  `pass` no início do chute, captura 24).
- Nenhum NaN em 600 passos de casos de borda; nenhum erro de console do jogo.
- Arquivos mudaram durante a auditoria (21:13-21:38): `config.js`, `anim/*`,
  `gestures/kick.js`, `volley.js` (novo), `sim/ai.js`, `carry.js`, `keeper.js`
  (novo), `kicks.js`, `tactics.js`. Medidas anteriores a 21:38 podem ter mudado.

### 2.14 Comparação com um jogo completo (sem copiar nenhum)

O que um jogo de futebol completo costuma garantir e aqui falta:

1. O receptor **sempre ataca a bola** e o direcional só ajusta o domínio
   (aqui o direcional o leva para longe).
2. O bote **persegue a bola** por alguns quadros e o resultado depende de tempo
   e ângulo, com retorno claro (aqui a direção trava no aperto).
3. A troca de jogador escolhe pelo lance **atual** e prevê a trajetória (aqui o
   par fica congelado).
4. Bola parada tem **mira** e o batedor é o especialista; a bola não sai do lugar.
5. O goleiro **mergulha** dentro do alcance e espalma o que não segura.
6. O chute tem **passo de apoio, contato e continuação** encadeados.
7. Força do passe por **carga** ou por distância com toque curto rápido.
8. Lateral com as mãos; repetição com várias câmeras, começando no início do lance.

---

## 3. Fila priorizada

Tamanho: P (até meio dia), M (1-2 dias), G (3+ dias).

| Ord. | Tarefa | Resultado para quem joga | Critério de pronto | Como validar | Arquivos | Tam. | Depende |
|---|---|---|---|---|---|---|---|
| 1 | Receptor sempre vai na bola | Passe chega no pé mesmo com o direcional apontado para onde passou | Com direcional segurado, passe de 14 m recebido em ≤ 1,2 s e lançamento de 23 m recebido em ≥ 4 de 5 | `B.passe()`: `chegadaMs` numérico nos 4 casos, `alvoAndou_m` ≤ 6 | `match.js` (`updateUser`), conferir `carry.js` (`maxControlSpeed`) | P | — |
| 2 | Bote que acompanha a bola | A rouba quando chega certo | Correndo a 1,0-1,4 m: contato ≥ 60 %, roubo ≥ 35 %; a 2,0 m: contato ≤ 30 % | `B.bote(25)` | `defense.js` (`startTackle`, `updateTackle`, `tackleWindowFor`), `config.js` (PLAYER.tackle*) | M | — |
| 3 | Bola parada parada | Falta e pênalti saem da marca | `bolaSaiuDoLugarAntesDaCobranca_m` ≤ 0,2 em falta, pênalti, escanteio e lateral | `B.bolaParada()` | `restarts.js` (zerar `firstTouch` depois de `setOwner`), `carry.js` só se preciso | P | — |
| 4 | Troca no LB pelo lance atual | LB vai para quem está perto da bola | Em 6 apertos a 0,3 s, nenhum escolhido a > 8 m da bola se há um a < 4 m | `B.troca()` | `defense.js` (`switchControl`, `switchRanking`) | P | depois de 2 (mesmo arquivo) |
| 5 | Goleiro mergulha | Defesas visíveis, chutes no canto exigem mergulho | Nos 4 chutes de `B.chute()` com bola no alvo, `goleiroMergulhouMs` numérico quando a bola passa a > 1 m dele | `B.chute()` + captura 21/23 | `keeper.js`, `render/anim/gestures/keeper.js` | M | — |
| 6 | Chute mais baixo e rápido | Chute normal é ameaça, não balão | Normal médio: altura máx ≤ 2,3 m, saída ≥ 25 m/s; atraso ao soltar ≤ 67 ms; curva do colocado ≥ 2 m mantida | `B.chute()` | `kicks.js`, `config.js` (KICK) | P | coordenar `config.js` com 2 |
| 7 | Continuação do chute | Chute com corpo inteiro | Na captura 24, perna de chute sobe e acompanha a bola, perna de apoio dá passo; nenhum quadro igual a outro de t15 a t23 | `B.gestos()` e olhar a tira | `render/anim/gestures/kick.js`, `timeline.js` | M | — |
| 8 | Força e alvo do passe | Toque curto rápido, passe médio firme, sem passe às cegas | 6 m ≤ 10 m/s chegando em ≤ 0,8 s; 14 m chegando em ≤ 1,0 s; passe em profundidade sem companheiro à frente vira passe ao pé | `B.passe()` + repetir a situação da captura 13 | `kicks.js` (`passTo`, escolha do alvo) | M | 1 |
| 9 | Drible sem velocidade grátis | Drible não vira turbo | Pedalada sem pique: v máx ≤ velocidade de trote + 1 m/s; quadril ≥ 0,80 m | `B.dribles()` | `carry.js`, `skills.js`, `gestures/dribble.js` | P | agente de dribles |
| 10 | Lateral com as mãos e escanteio dosado | Bola parada parece futebol | Lateral: gesto de arremesso, bola sai do alto da cabeça; escanteio ≤ 24 m/s | `B.bolaParada()` + tira 53 | `restarts.js`, `kicks.js` (l. 101, `crossTo`), gesto novo em `render/anim/gestures/` | M | 3; `kicks.js` depois de 6 e 8 |
| 11 | Companheiros dão bote | Time pressiona junto | Em 60 s de defesa, ≥ 2 botes de companheiros do humano | `m.tackleLog` com `team: 0` e jogador ≠ controlado | `ai.js` | P | 2 |
| 12 | IA passa na saída de bola | Saída menos previsível | Primeiro passe da IA em ≤ 3 s após a saída | `EV` com `type: 'pass'` após `kickoff` | `ai.js`, `tactics.js` | P | — |
| 13 | Repetição desde o início do lance | Replay mostra só o lance | A janela não inclui passos antes do último reinício | olhar captura 60 refeita | `main.js` (janela), `ui/replay.js` | P | — |
| 14 | Controle desconectado pausa e cancela a carga | Sem chute fantasma | Desconectar com chute carregando: nada sai, jogo pausa | simular `gamepaddisconnected` | `core/input.js`, `main.js` | P | — |
| 15 | Câmera com opção e bola visível | Bola sempre à vista | Correndo para cima, bola visível em todos os quadros da tira 03 | `B.conducao()` | `render/env/camera.js`, `ui/indicators.js` | M | — |
| 16 | Separar estado de `config.TEAMS` | Menos bugs ao trocar time | `config.TEAMS` igual antes e depois de 4 trocas | comparar `JSON.stringify` | `main.js`, `data/teams.js` | P | — |

---

## 4. Divisão entre agentes (sem colisão de arquivos)

| Agente | Tarefas | Arquivos que só ele edita |
|---|---|---|
| A. Controle do humano | 1, 2, 4 | `src/sim/match.js`, `src/sim/defense.js` |
| B. Bola (chute e passe) | 6, 8, depois a parte de `kicks.js` da 10 | `src/sim/kicks.js`, `src/config.js` (chaves KICK/PASS; outras chaves pedidas a ele) |
| C. Goleiro e IA | 5, 11, 12 | `src/sim/keeper.js`, `src/sim/ai.js`, `src/sim/tactics.js`, `src/render/anim/gestures/keeper.js` |
| D. Bola parada e partida | 3, 10 (sim), 13, 14, 16 | `src/sim/restarts.js`, `src/main.js`, `src/ui/replay.js`, `src/core/input.js` |
| E. Animação e câmera | 7, 10 (gesto de lateral), 15 | `src/render/anim/gestures/kick.js`, `timeline.js`, gesto novo de lateral, `src/render/env/camera.js`, `src/ui/indicators.js` |
| Dribles (já existe) | 9 | `src/sim/skills.js`, `src/sim/carry.js`, `src/render/anim/gestures/dribble.js`, `docs/dribles.md` |

Regras: `config.js` só pelo agente B (os outros pedem a chave ou usam constante
local até lá); `carry.js` só pelo agente de dribles (se a tarefa 1 precisar de
`maxControlSpeed`, pedir a ele); ninguém toca em `estavel/`.

---

## 5. Roteiro de validação por capturas

Qualquer agente consegue repetir, sem alterar o jogo.

1. **Servidor de gravação** (fora do projeto, grava em `docs/capturas/`). Salvar
   como `shotsrv.py` numa pasta temporária e rodar
   `python shotsrv.py <projeto>/docs/capturas`:

   ```python
   import http.server, os, re, sys, urllib.parse
   OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
   class H(http.server.BaseHTTPRequestHandler):
       protocol_version = 'HTTP/1.1'
       def reply(self, code, body=b''):
           self.send_response(code)
           for k, v in (('Access-Control-Allow-Origin', '*'), ('Access-Control-Allow-Methods', 'POST, OPTIONS'),
                        ('Access-Control-Allow-Headers', '*'), ('Access-Control-Allow-Private-Network', 'true')):
               self.send_header(k, v)
           self.send_header('Content-Length', str(len(body))); self.end_headers()
           if body: self.wfile.write(body)
       def do_OPTIONS(self): self.reply(204)
       def do_POST(self):
           name = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get('name', [''])[0]
           data = self.rfile.read(int(self.headers.get('Content-Length', 0)))
           if not re.fullmatch(r'[a-z0-9_\-]+\.(jpg|png|txt|json)', name): return self.reply(400)
           open(os.path.join(OUT, name), 'wb').write(data); self.reply(200, b'ok')
       def log_message(self, *a): pass
   http.server.ThreadingHTTPServer(('127.0.0.1', 5199), H).serve_forever()
   ```

   Nomes de arquivo: só minúsculas, dígitos, `_` e `-`.
2. **Abrir uma aba própria** em `http://localhost:5173/` (em segundo plano; não
   usar a aba do dono). Recarregar a aba depois de mudar código: os módulos
   ficam em cache.
3. **No console da aba** (ou pela ferramenta de JavaScript):

   ```js
   const B = await import('/docs/bateria.js?v=' + Date.now());
   await B.inicia();            // sai do menu, primeiro tempo, relógio parado
   await B.conducao();          // 01-06
   await B.passe();             // 10, 10b, 11, 12
   await B.chute();             // 20-23
   await B.gestos();            // 14, 24
   await B.dribles();           // 30-33
   await B.bote(25);            // estatística, sem captura
   await B.troca();             // sequência de trocas no LB
   await B.bolaParada();        // 50-53
   // ou tudo: JSON.stringify(await B.tudo())
   ```

   Cada função devolve as medidas (as mesmas das tabelas acima) e grava as tiras.
   Comparar com o critério de pronto da fila (seção 3).
4. **Cuidados:**
   - `startMatch` grava a escolha em `localStorage` (`futebol.setup.v1`),
     compartilhada com a aba do dono: não chamar com outro time; se chamar,
     restaurar o valor anterior.
   - A aba oculta pausa o jogo: `garante()` de `captura.js` retoma antes de cada
     tira; a bateria já chama.
   - Gol vira repetição: `garante()` encerra.
   - Para medir eventos, a bateria embrulha `m.events.push` (os eventos são
     apagados a cada passo); o bote usa `m.tackleLog = []` (gancho já existente em
     `defense.js` l. 81).
5. **Tira nova:** `C.tira(nome, { quadros, cada, antes, entrada, cam, alvo,
   medida, porPasso })` em `docs/captura.js` (comentários no arquivo); câmera
   `'perto'` para gestos, `'jogo'` para o que o dono vê, `'cheio'` para o campo.

---

## 6. O que não foi verificado

- **Som** (nenhum áudio ouvido; código não revisado).
- **FPS e tempo de GPU reais** (aba em segundo plano a ~1 quadro/s); só CPU.
- **Controle físico**: tudo foi por entrada simulada; zona morta, vibração e
  tempo real do botão não testados.
- **Partida inteira** com o código das 21:38 (`tactics.js`, `keeper.js` novos):
  só lances isolados; placar médio, cansaço e postura pelo relógio não medidos.
- **Menus por captura**: navegados por código, sem imagem salva.
- **Cabeceio, voleio (`volley.js` novo), carrinho do humano, impedimento,
  vantagem, tiro de meta e prorrogação** não foram medidos com a bateria.
- **Dificuldades** além de `easy`; outros horários além de `night`.
- Capturas `00`, `13`, `40`, `60`, `80`, `81` são do código das 21:21-21:37 e
  não foram refeitas.
- A causa de P1 (receptor) está provada pelo comportamento e pelo trecho de
  `updateUser`; não isolei se `checkPickup`/`maxControlSpeed` também recusa o
  domínio.
