# Movimento e inteligência em campo

Como um jogador se move, o que a animação lê disso, a linguagem do movimento e como a IA está dividida. Quem muda uma dessas partes muda o texto junto.

## 1. O corpo tem peso

Ninguém muda de velocidade nem de rumo de uma vez. Uma conta só, em `src/sim/motion.js`, serve o jogo (`match.js`, `steer`) e a previsão da condução (`touch.js`, `prever`):

- **Arrancada** forte no começo, que some conforme ele embala; de lado ou de costas rende menos.
- **Freada** que custa alguns passos; **curva** com o raio que a velocidade deixa. Frear e virar dividem o mesmo pé no chão.
- A aceleração leva uns centésimos para mudar (o pé tem de pisar).
- O **corpo** gira em curva suave e se adianta ao embalo: freando para a meia-volta ele já vem de lado. O giro acelera e freia (`MOVE.yawStep`, o quanto ele muda num passo) e chega ao rumo sem passar do ponto.
- **Ninguém escreve em `p.facing` no meio do jogo**, só nas reposições: quem quer virar alguém usa `faceAng`. Vale para o chute parado (vira só o que falta para o alvo ficar ao alcance da perna), a cobrança (a IA espera virada para quem vai servir), o goleiro que vai repor e a comemoração.

Os números estão em `MOVE` (`src/config.js`), com um ajuste por situação: com a bola, condução curta, cercando, goleiro. Quem precisa mover alguém usa `steer`, `steerTo` (chega freando; `vf` = velocidade de chegada), `coast` (segue no embalo), `meet` (vai ao encontro da bola sem frear), `face`/`faceAng` (vira o corpo), `faltaAte` (quanto falta para ele chegar lá em t segundos) e `tempoAte`, de `motion.js` (em quanto tempo chega, do embalo em que está; no lugar de distância dividida por velocidade). Ninguém escreve `vx`, `vz` ou `facing` direto fora de um gesto, e gesto também respeita limite de corpo:

| | corrida | drible e bote |
|---|---|---|
| aceleração (m/s²) | até 17 (curta: 20) | até 28, pico 32 |
| mudança dela num passo de 1/60 s | p99 abaixo de 7 | até 12 |
| giro do corpo (°/s) | até 480 (curta: 550) | até 550; giro completo (roleta), 750 |
| mudança dele num passo | p99 abaixo de 100 | até 110 |

**Corpo com corpo** (`src/sim/bodies.js`): dois que se encontram trocam embalo (o mais forte cede menos), encostam e se soltam andando; ninguém pula de posição. Quem vê a trombada desvia antes, a não ser que os dois disputem o lance. Quem perde a bola em pé segue no embalo por alguns passos; no chão, para.

Tempos de hoje (`tools/giro.html`), do comando até 90% da velocidade no rumo novo: 90° trotando 0,47 s, em pique 0,68 s; 180° trotando 0,77 s, em pique 1,3 s; parar do pique 0,53 s em 2,2 m. Com a bola colada, 90° em 0,30 s e 180° em 0,50 s.

## 2. O que a animação lê

`p.x, z, vx, vz, facing` (e os do passo anterior, `px, pz, pFacing`), `p.ax, p.az` (aceleração do último passo, no mundo), `p.w` (giro, rad/s), `p.tvx, p.tvz` (velocidade que ele quer: aponta para onde ele **vai** virar antes de o corpo virar), `p.stride` (fase da passada; com a bola é ela que casa o pé com o toque), `p.mira, miraV, miraK` (para onde `faceAng` está virando o corpo, e com que ganho: a passada prevê o giro com isto), `p.jockey, close, shield, back, openS, duel`. A animação nunca escreve na simulação.

### O pé e a bola

A simulação e o desenho combinam o toque antes de ele acontecer, e o desenho só leva o pé até lá:

| Situação | Quem combina | O que fica no jogador |
|---|---|---|
| Conduzindo | `touch.js`, `carry.js` (`planTouch`) | `p.tp`: pé, parte do pé, lugar e em quantos passos |
| Bola solta chegando | `touch.js` (`encontro`), `carry.js` (`preparaPe`) | `p.rcvN` (em quantos passos; -1 não vem), `rcvF, rcvS, rcvY` (onde), `rcvB` (rumo do pé), `rcvFoot`, `rcvK` (a parte dele) |
| Drible | `skills.js` | `p.sk` |
| Bola no ar | `acrobatics.js`, `heading.js`; voleio em pé, `aerial.js` | `p.acro…` com `p.action` `'acro'` ou `'header'`; `p.volleyQ` (seção 4) |

- Bola que vem de trás corre até ficar ao lado do corpo antes de ser dominada (`deixaCorrer`): buscada lá atrás, a perna dava um salto.
- **O pé combinado não troca no fim.** No domínio ele sai do lado em que a bola vai chegar, já contando com o que o corpo ainda vira. A que vem de lado e passa à frente do corpo é deixada cruzar para o pé de trás, que a domina de dentro (`cruza` e `FRENTE`, `touch.js`), a não ser que um adversário chegue antes. Com a perna a caminho, só muda se tiver de cruzar o corpo mais do que `CRUZA` (`carry.js`). Trocar na hora era uma perna saltar para o lugar da outra.
- **Domínio ruim** sai comprido, no caminho dele, e fora do alcance do pé por um instante (`p.touchCd`): ele vai buscar. A bola alta é amortecida e cai perto (`settle`).
- **Quem vai à bola lê o caminho dela** com efeito, quique e atrito (`ballPath`, `match.js`) e vai ao primeiro ponto em que chega a tempo, do embalo em que está (`intercept`, `faltaAte`). Quem recebe livre chega um pouco antes, para dominar já virado, e mira um passo antes da linha da bola (`ANTES_DA_LINHA`): no embalo, ela cruza à frente dele. Mirando na linha, ela passava atrás do corpo e só dava para tocar com o lado de fora do pé. Marcado, vai buscá-la; no cruzamento, ataca a bola (`recebeEm`).
- **Reação**: quem não era o destino do passe não domina uma bola que acabou de sair de um pé (`PLAYER.reage`, 0,12 s); nesse tempo ela só bate no corpo dele.
- **Nenhuma perna salta.** O pé sai quando ainda dá para chegar andando (`VPE`, em `contact.js`) e, em qualquer gesto, não passa de `VMAX` em relação ao corpo (`VCHUTE` no chute e no drible): `limitaPes`, a última conta do quadro. Atrasado, ele chega um ou dois quadros depois. No ar a perna amacia bem antes de esticar toda (`alcanca`, em `rig.js`), e a sola começa a nivelar a 18 cm do chão (`groundBoots`): travada no fim do alcance, ela dobrava 60 graus num quadro.

**Goleiro no chão**: `diveBody` (`src/sim/keeper.js`) é a conta única do corpo no mergulho e no abafa: subida, queda com a gravidade e hora de levantar. Dela a simulação tira a altura das mãos e o lugar da bola agarrada (`heldAt`: junto ao peito, sobre a coxa, em pé), e o desenho tira a pose (`gestures/keeper.js`: `dive`, `smother`, `getUp`). Quem mudar um tempo muda ali.

**A repetição do gol** grava só campos simples do jogador e da bola, declarados no construtor, e os planos listados em `PLANOS` (`src/ui/replay.js`). Campo novo que o desenho lê precisa estar num dos dois, senão a repetição usa o valor de agora.

## 3. A linguagem do movimento

- **Toda mudança tem três tempos**: *prepara* (passos encurtam, o quadril desce, olha para onde vai), *planta* (o pé de fora pisa longe do quadril, do lado contrário ao da mudança, joelho dobrado, corpo deitado para o rumo novo) e *empurra* (a perna estica, o tronco vai à frente, os braços bombeiam).
- **O apoio explica a aceleração.** O pé pisa do lado oposto ao da aceleração e o corpo inteiro, do pé à cabeça, deita para o lado dela: freando, pé à frente e corpo para trás; arrancando, pé atrás e corpo à frente; cortando para a esquerda, pé à direita e corpo à esquerda. Um vetor só (`ax, az`) manda na frente, na trás e nos lados.
- **De cima para baixo**: olhar, ombros, quadril, pés. A cabeça e os ombros reagem uns 20 ms depois do comando e o quadril aos 60 a 110; o pico do giro da cabeça vem aos 70 ms, o dos ombros logo depois e o do quadril por último, mesmo que a corrida leve meio segundo para virar (`tools/corpo.html` mede).
- **Solto**: braços e cabeça têm massa. Atrasam, passam um pouco do ponto e voltam. Nada começa nem para com velocidade constante, e os dois braços nunca são espelho um do outro.
- **Um gesto termina no próximo**: nada volta à pose neutra no meio do caminho.
- **Empurrado, ele vai junto**: aceleração que cresce contra o que ele quer (`tvx, tvz`) é um tranco. O tronco vai na direção do empurrão, os ombros na frente do quadril, os braços se abrem, e em um ou dois passos ele se recompõe. Quem perde a bola em pé tropeça por cima da corrida, sem parar as pernas.

Da cintura para baixo, em `src/render/anim/`: `passos.js` planeja cada pisada. Quando o pé sai do chão ele prevê o corpo (a mesma conta de `motion.js`) e escolhe onde pisar: do lado contrário ao da aceleração no meio do próximo apoio. O alvo se corrige no ar até o pé começar a descer; dali ele pisa onde ia pisar e o passo seguinte é que corrige. Nunca além do alcance da perna (`q.alcance`): para chegar lá o quadril descia até o chão. No chão o pé não anda: o calcanhar sobe quando a perna precisa e a planta gira se o corpo virou demais. Com a bola, ele também não pisa onde ela vai passar, e a fase continua a da simulação (`p.stride`); sem ela, o passo dura o quanto ajuda. `locomotion.js` cuida do ritmo, da altura do quadril e dos ângulos; `rig.js` (`LegKin.exact`) resolve a perna girada. Parado, um gesto (chute, drible) prende os pés, e só sustenta o corpo o que está no chão; quando ele acaba, `pesDaqui(v)` faz a passada seguir de onde as pernas estão; de volta de um salto, `pousaSalto` faz a corrida recomeçar no pé que pisou primeiro, que fica no chão o bastante para receber o corpo. No chute correndo a passada conta com os tempos do gesto (`kk.tLand`, `tOff`, `tLandK`): o pé do chute só pisa no pouso dele, a corrida recomeça ali e o outro pisa meia volta depois.

**Correr olhando para outro lado.** Um terço da corrida sem a bola é assim: o corpo da simulação fica de frente para o lance (`offball.js`) e o quadril abre para o rumo da corrida (`abertura`, em `locomotion.js`), com o tronco torcendo de volta. Sem isso as pernas corriam atravessadas, uma por dentro da outra. Cruzando os pés, o que está no ar passa a 10 cm do outro para o lado dele ou, já do outro lado, 35 cm à frente ou atrás; o apoio que ficou 14 cm além do meio do corpo sai mais cedo; e quem arranca parado de lado começa pelo pé daquele lado (`saiCom`).

Sinais das pernas para o tronco, em `v.gaitS`: `forca` (quanto elas empurram, 0 a 1), `muda` (passos curtos de mudança, 0 a 1), `pe` (o pé que segura o corpo: 0 esquerdo, 1 direito, -1 nenhum ou os dois) e `peA` (quanto ele já andou do apoio, 0 a 1).

Da cintura para cima, em `src/render/anim/`: `upper.js` faz a inclinação (um vetor no mundo, filtrado por mola e só depois projetado no quadril; por isso não troca de lado na meia-volta), ombros, braços e olhar; `layers.js` mistura os gestos guardando a velocidade e dá massa à coluna, à cabeça e aos braços; `style.js` é o jeito de cada um. A inclinação pela aceleração já está em `t.lean` e `t.roll` antes de qualquer gesto, e cai a um terço enquanto há ação em curso (menos no drible, em que fica inteira): gesto novo soma só o que é dele.

## 4. A bola que sai do pé, e a que vem pelo alto

**A bola nunca é puxada.** A simulação lê o caminho dela, escolhe o ponto e o passo, e leva o corpo até lá; o desenho resolve a perna (ou a testa) para encostar nela naquele passo. Se alguém mexe nela antes, ele erra e o gesto termina do mesmo jeito. O que só muda o jeito do corpo vem de `acaso` (`after.js`), tirado do próprio lance: não gasta o gerador da partida.

| `src/sim/` | Decide | O desenho lê |
|---|---|---|
| `passes.js` | que passe é: chapa, tapa, curva, três dedos (`trivela`), calcanhar, `fatiado`, `tenso`, `longa`, `cavada` e cinco cruzamentos. Preparo, continuação, efeito e erro de cada um estão em `FAMILIAS` | `p.kickFam` (`gestures/kick.js`) |
| `after.js` | o que o corpo faz depois do contato: `passo`, `segue`, `abre`, `freia`, `olha`, `rebote`, `tropeca`, `cai` | `p.dep…` (`gestures/after.js`) |
| `queda.js` | cair, escorregar, esperar e levantar | `p.queda…` (`gestures/queda.js`) |
| `tabela.js` | LB + passe, e a da IA: o lugar mais livre ao alcance, no pique ou trotando de lado | `p.depR` (para onde aponta), `p.tabJ` |
| `crosses.js` | para quem, onde e com que voo vai o cruzamento, e a corrida de quem ataca a bola | `p.kickFam` |
| `heading.js` | o cabeceio: em que ponto, saltando ou em pé, para onde a testa aponta, e de quem é a disputa | `p.acro…` (`gestures/acro.js`; em pé, `aerial.js`) |
| `acrobatics.js` | LT no ar: bicicleta, tesoura, peixinho, voleio de frente ou de lado | `p.acro…` (`gestures/acro.js`; voleio, `kick.js`) |

- **Passe.** A família sai da situação: para que lado do corpo e a que distância vai a bola, com que pé, quem está na linha. No forte (RB) a perna vem de trás (`arma`), para se ver antes que ele vai bater. Bola rasteira tem efeito, e a mira já conta a curva (`rollFor`, `kicks.js`).
- **Com que pé, e quando.** O pé sai do lado em que a bola vai estar no contato, não do lado em que está agora (`noContato`, `kicks.js`; `bateBem`, `touch.js`). Se de lá nenhum pé bate bem, ou se ela vai estar longe demais, ele dá antes mais um toque para ajeitá-la (`AJEITA`).
- **O que não sai.** Se a bola some antes do contato, `desarma` cancela o gesto. Com a perna já descendo (`FURA`), ela vai até o fim e passa em branco (`p.kickErra`): ele fura e segue correndo.
- **Depois do contato** ninguém volta direto à corrida comum. Quem bateu parado passa por cima do pé de apoio; quem corria segue, abre o corpo, freia para ver, vai ao rebote ou tropeça. `depD` é até quando ele ainda olha o lance; `depM`, até quando o jeito manda no passo. Com quem joga, só segura a corrida um pouco (`tetoDepois`). Passe que dá certo tem resposta sem parar de correr (`'boa'`, `moods.js`).
- **Cruzamento.** `alvosDoCruzamento` compara, para cada companheiro e cada lugar bom de finalizar, o tempo da bola com o dele, o do marcador e o do goleiro, e descarta aquele em que a cabeça teria de virar demais. Quem ataca a bola espera de lado e só sai na hora de chegar embalado (`EMBALO`, `GESTO`): correndo logo, passava por baixo dela. O rasteiro (RB + passe na ponta, `alvoRasteiro`) vai à frente de quem chega, contando com o embalo dele.
- **No ar.** Até sair do chão ele corrige a velocidade a cada passo para o corpo estar em `acroPX, acroPZ` na hora `acroC` (`updateAcro`); dali só a gravidade manda. `voando(p)` diz se está no ar: não pisa e ninguém o empurra. O contato é no **fim** do passo, porque a bola ainda anda esse passo inteiro; no chute comum é no começo.
- **Cabeceio.** O empurrão que a bola leva vai na direção da testa: ela aponta para entre o lado de onde a bola vem e o lado para onde vai (`encaixe`). De costas para lá, só dá para raspar. Quem chega até 5 passos depois do primeiro sobe junto; quem perde salta ao lado e mais baixo, e a bola passa por cima dele.
- **Os tornozelos têm um dono.** Só `limitaPes` (`contact.js`) escreve `v.ankW` e `v.ankV`, onde cada pé ficou desenhado e com que velocidade: é daí que todo gesto parte.

Números de hoje (`tools/`, seção 6): pé ou testa a até 3 cm da bola em todo contato no ar, menos no cabeceio em pé quando ela passa no limite do alcance (até 6 cm); o ataque toca primeiro em 7 de cada 10 cruzamentos da IA e, com quem joga, em 77 a 85% dos altos e metade dos rasteiros; quem toca e corre fica livre em 87% (IA) e 81% (quem joga); 7 de cada 10 passes rasteiros são dominados de dentro; de cada 100 chutes, 3 acabam no chão e 8 em tropeço. O pé chega à bola sem pular em 99% dos toques (eram 89%), e uma perna salta 2 vezes por minuto de jogador (eram 9,4).

## 5. Como a IA se divide

| Arquivo | Decide |
|---|---|
| `ai.js` | o papel de cada um no passo (goleiro, dono da bola, receptor, bola solta, ataque ou defesa) |
| `ai-ball.js` | quem tem a bola: escolhe entre chutar, cruzar, passar, driblar, conduzir e proteger |
| `ai-pass.js` | as opções de passe: linha, passe forte, inversão, enfiada, cruzamento |
| `ai-runs.js` | as corridas sem a bola: quem vai, quando e por onde |
| `ai-attack.js`, `tactics-attack.js` | sem a bola e com a posse: apoio, vem buscar, desmarque; o lugar de cada função |
| `ai-duel.js`, `lunge.js` | o um contra um de quem cerca (hora do bote, quanto ele enxerga) e o movimento do bote, da IA e do humano |
| `ai-defense.js`, `tactics-defense.js` | sem a posse: quem vai na bola, cerco, bote, marcação, cobertura; linha, bloco, gatilhos de pressão |
| `tactics.js` | estado do time, postura pelo placar, funções, bola parada, `anchorOf` |
| `crosses.js`, `heading.js`, `tabela.js` | quem ataca o cruzamento, quem vai de cabeça e quem corre depois de tocar (seção 4) |
| `solo.js` | a carreira com um jogador só: pedidos, e o lugar indicado no chão (`offerSpot`, em `ai-attack.js`: a função dele, ou vir buscar quando dali o passe não chega) |
| `offball.js` | para onde fica virado quem está sem a bola, e como ele anda até o lugar (`settle`, `goTo`, `paceFor`, `easyPace`) |

## 6. Ferramentas

- `tools/giro.html`: peso das viradas e da partida; `?dribles=1`, o corpo em cada drible. Só simulação.
- `tools/conducao.html`: animação medida a 120 quadros por segundo em roteiros com a bola, sem ela (`s_…`) e nos dribles (`d_…`); com `?tira=cena`, desenha a tira de quadros. A coluna *força* diz se o pé de apoio está do lado contrário ao da aceleração (cosseno), a que distância do quadril e quanto da freada passa sem apoio.
- `tools/corpo.html`: da cintura para cima nas viradas: quando olhar, ombros e quadril reagem e chegam ao pico, quanto a inclinação acompanha a aceleração, por onde passam os braços. Sem WebGL.
- `tools/tatico.html`: o campo visto de cima, com rastros, papéis e marcações. Só simulação.
- `tools/contato.js` (no console: `(await import('/tools/contato.js')).contato('/src')`): trombadas por minuto e quanto a posição pula sem velocidade que explique.
- `tools/recepcao.js`, `tools/ataque.js`, `tools/camera.js` (no console, do mesmo jeito): como os passes chegam em quem recebe, desenho do ataque e suavidade da câmera.
- No console, só simulação, com a conta de cada número no começo do arquivo: `passes.js` (famílias e acerto; `botao` testa RB e LB), `depois.js` (o corpo depois da bola), `tabela.js`, `cruzamento.js` (`emJogo`, `humano`; `lt`, `loft`), `gols.js` (de onde saem os gols).
- No console, com o corpo desenhado (abrir em `filmstrip.html`, que tem o three.js): `pebola.js` (a que distância da bola estão o pé ou a testa no contato, e a junta mais rápida), `toque.js` (o pé chega à bola ou pula até ela, em cada domínio e toque), `estalos.js` (pernas que saltam em partida, por situação) e `pernas.js` (pernas que se atravessam, por velocidade e lado da corrida; `lance` mostra um jogador quadro a quadro).
- `tools/lance.html`: a tira de quadros de um lance de partida. As quatro acima devolvem semente, jogador e passo; é só passar para ela (`seed`, `id`, `de`, `ate`).
- `tools/inteira.js`: uma partida inteira na página do jogo, com um jogador automático que usa os botões todos (`robo: true`) ou IA contra IA. Acha o erro que só aparece no meio do jogo.
- `tools/filmstrip.html` desenha a tira de um gesto, e `tools/varias.html`, várias numa página só. Os nomes das cenas e os parâmetros estão no começo do arquivo.
- `tools/posicao.html`: números de posicionamento. `tools/validate.html`: partidas inteiras e cenários.
- As quatro primeiras medem o `src` ao lado delas; `?raiz=/estavel/src` mede a versão estável.
