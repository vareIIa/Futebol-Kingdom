# Movimento e inteligência em campo

Como um jogador se move, o que a animação lê disso, a linguagem do movimento e como a IA está dividida. Quem muda uma dessas partes muda o texto junto.

## 1. O corpo tem peso

Ninguém muda de velocidade nem de rumo de uma vez. Uma conta só, em `src/sim/motion.js`, serve o jogo (`match.js`, `steer`) e a previsão da condução (`touch.js`, `prever`):

- **Arrancada** forte no começo, que some conforme ele embala; de lado ou de costas rende menos.
- **Freada** que custa alguns passos; **curva** com o raio que a velocidade deixa. Frear e virar dividem o mesmo pé no chão.
- A aceleração leva uns centésimos para mudar (o pé tem de pisar).
- O **corpo** gira em curva suave e se adianta ao embalo: freando para a meia-volta ele já vem de lado. O giro acelera e freia (`MOVE.yawStep`, o quanto ele muda num passo) e chega ao rumo sem passar do ponto.
- **Ninguém escreve em `p.facing` no meio do jogo**, só nas reposições: quem quer virar alguém usa `faceAng`. Vale para o chute parado (vira só o que falta para o alvo ficar ao alcance da perna), a cobrança (a IA espera virada para quem vai servir), o goleiro que vai repor e a comemoração.

Os números estão em `MOVE` (`src/config.js`), com um ajuste por situação (com a bola, condução curta, cercando, goleiro) e outro por jogador (`pesoDe`, `match.js`: seção 7). Quem precisa mover alguém usa `steer`, `steerTo` (chega freando; `vf` = velocidade de chegada), `coast` (segue no embalo), `meet` (vai ao encontro da bola sem frear), `face`/`faceAng` (vira o corpo), `faltaAte` (quanto falta para ele chegar lá em t segundos) e `tempoAte`, de `motion.js` (em quanto tempo chega, do embalo em que está; no lugar de distância dividida por velocidade). Ninguém escreve `vx`, `vz` ou `facing` direto fora de um gesto, e gesto também respeita limite de corpo:

| | corrida | drible e bote |
|---|---|---|
| aceleração (m/s²) | até 12 (curta: 16) | até 20 |
| mudança dela num passo de 1/60 s | p99 abaixo de 3 | até 9 |
| giro do corpo (°/s) | até 430 | até 540; giro completo (roleta), 620 |
| mudança dele num passo | p99 abaixo de 60 | até 110 |

**Ritmo.** Ninguém corre sem motivo. A velocidade pedida sai da distância que falta: anda, trota (`passeio`, `offball.js`), corre para voltar ou subir de longe (`runSpeed`) e só dá pique para disputar a bola, no desmarque, no contra-ataque e para atacar a área. `p.pressa` (0 a 1, `apressa`) é com quanta força ele muda de velocidade: quem está no lance usa o corpo todo; quem só se ajeita usa metade e freia de longe (`MOVE.calmo`). E quem corre mais do que a bola que conduz espera por ela em vez de deixá-la às costas (`esperaBola`, `passouDaBola`).

**Corpo com corpo** (`src/sim/bodies.js`): dois que se encontram trocam embalo (o mais forte cede menos), encostam e se soltam andando; ninguém pula de posição. Quem vê a trombada desvia antes, a não ser que os dois disputem o lance. Quem perde a bola em pé segue no embalo por alguns passos; no chão, para.

Tempos de hoje (`tools/giro.html`), do comando até 90% da velocidade no rumo novo: sem a bola, 90° trotando 0,55 s, em pique 0,92 s; 180° trotando 0,97 s, em pique 1,85 s; do zero a 90% do pique 1,2 s; parar do pique 0,72 s em 2,8 m. Conduzindo, 90° trotando 0,72 s, em pique 1,30 s; 180° 1,18 s e 1,95 s; com LT, 90° em 0,55 s e 180° em 0,82 s.

### O analógico de quem joga (`src/sim/direcional.js`, `GUIA`)

O analógico muda de rumo num instante; uma pessoa correndo, não. Entre os dois fica o **rumo pedido** (`p.gA`), que vai atrás do analógico com o que se consegue virar naquela velocidade: curva aberta no pique, fechada devagar, freando antes de uma virada grande.

- **Conduzindo, quem vira é o toque.** O corpo vai ao encontro da bola, só abre o ombro para o lado novo, e no contato ela sai para lá; aí ele dá a volta atrás dela. Um toque só vira a bola até certo ponto (`GUIA.corte`): de costas em pique são dois.
- **Sem a bola ele responde na hora.** Quem marca não pode chegar atrasado: a curva é só a do peso do corpo, igual à da IA. O rumo pedido entra apenas depois de mais de meia volta seguida do analógico (`rodando`, `GUIA.meia`), para ele correr em círculo em vez de girar no lugar.
- **Rodando o analógico** ele corre em círculo, sempre para o mesmo lado, e cansa de girar (`volta`, `cansa`). Antes o analógico ia direto ao corpo: rodando, a velocidade pedida somava quase zero, ele parava e girava no lugar a 420°/s, com 6 a 8 toques por segundo. Hoje dá uma volta em uns 2 a 3 s, trotando, com 2 a 3 toques por segundo.
- **O tapa é comprido com espaço, curto com gente perto** (`PLAYER.touchEspaco`, `touchLongo`, `touchVira`, `touchPausa`; `carry.js`, `espaco`): reto e livre, um a cada 0,8 a 0,9 s, com a bola a 1 m trotando e a 1,2 m em pique; quem dribla bem a leva mais perto. A IA tem o dela (`touchEspacoIA`), mais curto: ela não vê o bote chegar como quem joga.
- **Com a bola adiantada, primeiro ele chega nela.** Soltar o analógico, apertar LT ou mudar de direção no meio de um tapa comprido não estica a perna: ele segue até a bola e, no toque, para, reduz ou vira (`p.gPara`). Se a direção mudou, o toque é adiantado só até onde o corpo dá conta (`maisCedo`, `cabe`, `carry.js`). A IA faz o mesmo: não refaz o caminho com um tapa comprido no ar (`AI_PLAY.adiante`), e só dá o primeiro deles um instante depois de receber (`PLAYER.touchCalma`). Até lá ele mantém o embalo com que deu o tapa (`T.vel`, `p.gT`). E se a mudança, logo depois do tapa, faz a bola não caber mais na hora marcada, o toque é remarcado para um pouco mais tarde; só com adversário perto (`PLAYER.touchEspaco`) ele toca já, na ponta do pé.

A mesma conta anda o jogador (`updateUser`) e prevê o caminho dele (`prever`, `touch.js`), que é de onde sai o lugar do próximo toque.

As velocidades de `GUIA` e as que `guia` devolve são as de todo mundo; o ritmo de cada um entra depois, em `steer`, e fica em `p.gF`. Para comparar uma delas com `p.speed`, multiplique por ele: sem isso o rápido, já no máximo dele, parecia estar freando, e corria com a bola mais do que sem ela. Ao mexer aqui, meça com um rápido e um lento, não só com o médio.

## 2. O que a animação lê

`p.x, z, vx, vz, facing` (e os do passo anterior, `px, pz, pFacing`), `p.ax, p.az` (aceleração do último passo, no mundo), `p.w` (giro, rad/s), `p.tvx, p.tvz` (velocidade que ele quer: aponta para onde ele **vai** virar antes de o corpo virar), `p.stride` (fase da passada; com a bola é ela que casa o pé com o toque), `p.mira, miraV, miraK` (para onde `faceAng` está virando o corpo, e com que ganho: a passada prevê o giro com isto), `p.jockey, close, shield, back, openS, duel`. A animação nunca escreve na simulação.

### O pé e a bola

A simulação e o desenho combinam o toque antes de ele acontecer, e o desenho só leva o pé até lá:

| Situação | Quem combina | O que fica no jogador |
|---|---|---|
| Conduzindo | `touch.js`, `carry.js` (`planTouch`) | `p.tp`: pé, parte do pé, lugar e em quantos passos |
| Adiantando a bola | `adianta.js` (`planoAdianta`) | `p.tp`, com `p.adiCmd` (1 normal, 2 comprido, 3 só ajeita) e `p.adiN` (passos até alcançá-la) |
| Bola solta chegando | `touch.js` (`encontro`), `carry.js` (`preparaPe`) | `p.rcvN` (em quantos passos; -1 não vem), `rcvF, rcvS, rcvY` (onde), `rcvB` (rumo do pé), `rcvFoot`, `rcvK` (a parte dele) |
| Bola alta chegando ao corpo | `dominio.js` (`encosta`, `cede`) | `p.cede…`: parte do corpo, onde, e com que força ela o empurra (`gestures/dominio.js`) |
| Drible | `skills.js` | `p.sk` |
| Bola no ar | `acrobatics.js`, `heading.js`; voleio em pé, `aerial.js` | `p.acro…` com `p.action` `'acro'` ou `'header'`; `p.volleyQ` (seção 4) |

- **Ninguém toca na bola de costas.** Mais atrás do corpo do que `COSTAS` (`touch.js`) o pé não domina, não conduz nem rouba (`bolaNaFrente`, `carry.js`). A que vem de trás corre até passar à frente do corpo (`PASSA`, `deixaCorrer`); no resto, ele se vira. E quem vai passar ou chutar para onde a perna não alcança gira antes, com a bola (`COSTAS` e `preveArmando`, `kicks.js`).
- **O pé combinado não troca no fim.** No domínio ele sai do lado em que a bola vai chegar, já contando com o que o corpo ainda vira. A que vem de lado e passa à frente do corpo é deixada cruzar para o pé de trás, que a domina de dentro (`cruza` e `FRENTE`, `touch.js`), a não ser que um adversário chegue antes. Com a perna a caminho, só muda se tiver de cruzar o corpo mais do que `CRUZA` (`carry.js`). O que ficou combinado no passo de antes continua, com folga (`ja`, em `encontro`). Trocar na hora era uma perna saltar para o lugar da outra. E a parte de fora do pé não empurra para dentro, nem a de dentro para fora (`semVirar`, `touch.js`).
- **Um toque de cada vez.** Quem vai passar não arma a perna com outro toque já a caminho: primeiro ele sai (`TOCA`, `kicks.js`). E a bola que ele alcança de longe é esperada, não cutucada a cada passo na ponta do pé (`CHEGA`, `carry.js`).
- **Domínio ruim** sai comprido, no caminho dele, e fora do alcance do pé por um instante (`p.touchCd`): ele vai buscar.
- **Quem vai à bola lê o caminho dela** com efeito, quique e atrito (`ballPath`, `match.js`) e vai ao primeiro ponto em que chega a tempo, do embalo em que está (`intercept`, `faltaAte`). Quem recebe um passe escolhe melhor: seção 4.
- **Reação**: quem não era o destino do passe não domina uma bola que acabou de sair de um pé (`PLAYER.reage`, 0,12 s); nesse tempo ela só bate no corpo dele.
- **Parou com as pernas cruzadas**, ou com o calcanhar no alto: o passinho de ajuste abre o pé no caminho (`baseMin`, `legsFix`, em `locomotion.js`), e a perna sem peso só solta o calcanhar um instante depois de pisar.
- **Nenhuma perna salta.** O pé sai quando ainda dá para chegar andando (`VPE`, em `contact.js`) e, em qualquer gesto, não passa de `VMAX` em relação ao corpo (`VCHUTE` no chute e no drible): `limitaPes`, a última conta do quadro. Atrasado, ele chega um ou dois quadros depois. O tornozelo tem o mesmo cuidado (`GIRO`, aplicado em `poseRig`): trocado o plano do toque, o pé que acabara de pisar virava 90° num quadro. No ar a perna amacia bem antes de esticar toda (`alcanca`, em `rig.js`), e a sola começa a nivelar a 18 cm do chão (`groundBoots`): travada no fim do alcance, ela dobrava 60 graus num quadro.
- **O pé acompanha a bola.** No toque a chuteira fica encostada nela (`ballGuard`), mesmo quando a perna girou para não atravessar a outra: são até 11 cm. O pé que está em cima dela sai por cima (`rente`, em `contact.js`): saindo de lado ele ficava na frente da bola, que o levava junto e abria a perna. E ninguém pisa na bola sem querer: o pé que volta espera ela passar (`emCima`, em `passos.js`).

**Goleiro no chão**: `diveBody` (`src/sim/keeper.js`) é a conta única do corpo no mergulho e no abafa: subida, queda com a gravidade e hora de levantar. Dela a simulação tira a altura das mãos e o lugar da bola agarrada (`heldAt`: junto ao peito, sobre a coxa, em pé), e o desenho tira a pose (`gestures/keeper.js`: `dive`, `smother`, `getUp`). Quem mudar um tempo muda ali. O resto do goleiro (controle do jogador, defesa, corpo) está em `docs/goleiro.md`.

**Antes do apito** (`gestures/aquece.js`). A simulação diz o gesto (`p.mood 'aquece'`, com o nome em `p.aquece` e o lado em `p.aqLado`; duração em `GESTOS`, `src/sim/saida.js`) e o desenho manda no corpo inteiro enquanto ele dura. Os pés partem de onde estão, mesmo no meio de um passinho, e cada um vai a um ponto do gramado (`v.footAt`); a perna que dobra no ar vai pelos ângulos (`dobra`), porque com o pé na altura do quadril o ponto dele não diz para onde o joelho aponta. O quadril fica na altura que o gesto pede (`t.fly`), sem passar do que as pernas alcançam. Apito adiantado: o gesto se desfaz de onde estiver, um pé por vez. Gesto novo: uma função em `G` e uma linha em `GESTOS`. Quem vai sair tem os dele (a sola na bola) e, perto do apito, os passinhos no lugar (`throwin.js`).

**A repetição do gol** grava só campos simples do jogador e da bola, declarados no construtor, e os planos listados em `PLANOS` (`src/ui/replay.js`). Campo novo que o desenho lê precisa estar num dos dois, senão a repetição usa o valor de agora.

## 3. A linguagem do movimento

- **Toda mudança tem três tempos**: *prepara* (passos encurtam, o quadril desce, olha para onde vai), *planta* (o pé de fora pisa longe do quadril, do lado contrário ao da mudança, joelho dobrado, corpo deitado para o rumo novo) e *empurra* (a perna estica, o tronco vai à frente, os braços bombeiam).
- **O apoio explica a aceleração.** O pé pisa do lado oposto ao da aceleração e o corpo inteiro, do pé à cabeça, deita para o lado dela: freando, pé à frente e corpo para trás; arrancando, pé atrás e corpo à frente; cortando para a esquerda, pé à direita e corpo à esquerda. Um vetor só (`ax, az`) manda na frente, na trás e nos lados.
- **De cima para baixo**: olhar, ombros, quadril, pés. A cabeça e os ombros reagem uns 20 ms depois do comando e o quadril aos 60 a 110; o pico do giro da cabeça vem aos 70 ms, o dos ombros logo depois e o do quadril por último, mesmo que a corrida leve meio segundo para virar (`tools/corpo.html` mede).
- **Solto**: braços e cabeça têm massa. Atrasam, passam um pouco do ponto e voltam. Nada começa nem para com velocidade constante, e os dois braços nunca são espelho um do outro. O olhar também: quem conduz acompanha a bola com inércia (`lookPose`, em `upper.js`); preso a ela, a cabeça dava um tranco a cada toque.
- **Um gesto termina no próximo**: nada volta à pose neutra no meio do caminho.
- **Empurrado, ele vai junto**: aceleração que cresce contra o que ele quer (`tvx, tvz`) é um tranco. O tronco vai na direção do empurrão, os ombros na frente do quadril, os braços se abrem, e em um ou dois passos ele se recompõe. Quem perde a bola em pé tropeça por cima da corrida, sem parar as pernas.

Da cintura para baixo, em `src/render/anim/`: `passos.js` planeja cada pisada. Quando o pé sai do chão ele prevê o corpo (a mesma conta de `motion.js`) e escolhe onde pisar: do lado contrário ao da aceleração no meio do próximo apoio. O alvo se corrige no ar até o pé começar a descer; dali ele pisa onde ia pisar e o passo seguinte é que corrige. Nunca além do alcance da perna (`q.alcance`): para chegar lá o quadril descia até o chão. No chão o pé não anda: o calcanhar sobe quando a perna precisa e a planta gira se o corpo virou demais (virando, ele dá um passo a cada `MOVE.giroPasso`). O tamanho do passo é de cada um (`passoDe`): perna longa, passada longa. Com a bola, ele também não pisa onde ela vai passar, e a fase continua a da simulação (`p.stride`); sem ela, o passo dura o quanto ajuda. `locomotion.js` cuida do ritmo, da altura do quadril e dos ângulos; `rig.js` (`LegKin.exact`) resolve a perna girada. Parado, um gesto (chute, drible) prende os pés, e só sustenta o corpo o que está no chão; quando ele acaba, `pesDaqui(v)` faz a passada seguir de onde as pernas estão; de volta de um salto, `pousaSalto` faz a corrida recomeçar no pé que pisou primeiro, que fica no chão o bastante para receber o corpo. No chute correndo a passada conta com os tempos do gesto (`kk.tLand`, `tOff`, `tLandK`): o pé do chute só pisa no pouso dele, a corrida recomeça ali e o outro pisa meia volta depois.

**Correr olhando para outro lado.** Um terço da corrida sem a bola é assim: o corpo da simulação fica de frente para o lance (`offball.js`) e o quadril abre para o rumo da corrida (`abertura`, em `locomotion.js`), com o tronco torcendo de volta. Sem isso as pernas corriam atravessadas, uma por dentro da outra. Cruzando os pés, o que está no ar passa a 10 cm do outro para o lado dele ou, já do outro lado, 35 cm à frente ou atrás; o apoio que ficou 14 cm além do meio do corpo sai mais cedo; e quem arranca parado de lado começa pelo pé daquele lado (`saiCom`).

**Uma perna não atravessa a outra.** `separaPernas` (`pernas.js`) corrige a pose já montada e vale para tudo: corrida, giro, chute, drible e comemoração. Cada perna são três cápsulas (coxa, canela e pé); quando uma vai entrar na outra, as duas se afastam pela menor mudança de juntas que resolve. A que está no ar contorna; a que tem o pé no chão só vira o joelho. De que lado cada parte passa fica guardado: se a passada pedisse para atravessar, ela dá a volta em vez de saltar.

**A postura.** O corpo se equilibra sobre o pé que está no chão, e a cintura é que faz a ligação entre as pernas e os ombros.

- **Em pé, o peso fica numa perna só** (`PESO_P`): quase reta, com o quadril por cima dela e caído do lado da que descansa. A cada 3 a 9 s ele troca, cada um com a perna preferida. Com o jogo perto (`v.pronto`, `offball.js`) fica nas duas, baixo, passando o peso de uma para a outra. O goleiro espera em pé enquanto a bola está do outro lado do campo e agacha quando ela vem.
- **Andando, o corpo passa por cima da perna esticada; correndo, cede sobre ela** (`alturaEm`): o quadril é alto no meio do apoio andando, e baixo correndo. A cada passo ele vai para cima do pé de apoio e cai do lado da perna que está no ar; a coluna devolve, e o peito gira ao contrário do quadril.
- **A coluna dobra em dois lugares** (`coluna`, em `rig.js`): na lombar (`v.lomb`), para a frente e de lado, e na base do peito (`v.torax`), que é quem torce. `arco` é a curva da lombar. O peito inteiro é `v.spine` (o referencial, sem giro próprio) ou `colunaM(pose)`; para medir o giro dele, `costas(v)` (`tools/coluna.js`).
- **Junta tem velocidade máxima.** Num passo curto o balanço inteiro dura uns dez quadros, e sem limite o joelho e o tornozelo viravam tudo em dois. O joelho dobra no ritmo de `JOELHO`, o calcanhar sobe no de `SOBE` (`passos.js`), e a perna do bote vai e volta da bola aos poucos (`v.bote`, `contact.js`).
- **No lateral os dois pés ficam no chão** (`v.fica`): quem arremessa não começa passinho de ajuste.
- **No carrinho ele senta, não deita** (`carrinho.js`). A perna de trás dobra por baixo e o corpo escorrega sentado nela, com a da frente esticada para a bola e a mão desse lado na grama. Para levantar, finca o pé da frente, depois o de trás, e o quadril sobe por cima dos dois. O gesto tem relógio próprio: cortado no meio (falta), levanta mais depressa, e se a simulação já o soltou ele termina antes de devolver os pés à corrida. No chão a pose é exata (`v.chao`), e o pé deitado de lado não é nivelado (`v.deitado`).
- **Quem a simulação recoloca em campo recomeça a pose** (`renasce`, em `view.js`): em pé, no lugar novo, sem a passada, as molas e o gesto que tinha no antigo. Só fica o que está em `PlayerView.fixos`: o que ele é, e o que a cena guarda dele. Um registro novo desse tipo num jogador (como a sombra dos pés, `fsSlot`) entra nessa lista, senão o antigo fica esquecido no gramado.
- **Virando ou freando com a bola ele baixa, não senta.** O quadril fica em 0,75 m ou mais: a passada tira até 4,5 cm e o toque até 4 (`contact.js`), e o tronco continua um pouco à frente. Quem vai para trás na freada são os pés, que pisam na frente do corpo.
- **O braço anda junto das costelas** (`upperPose`, em `upper.js`). Quem abre o braço é o desequilíbrio (tranco, curva, freada), não a corrida nem o porte. Gesto novo soma pouco em `abd`: acima de 0,35 rad só em salto, chute forte ou queda. Freando, ele desce e o cotovelo abre junto com a velocidade: dobrado a 90° com o corpo já parando, um deles parecia apontar.
- **Nenhum braço entra no corpo** (`foraDoCorpo`, em `bracos.js`). Na pose final, a mão que cairia dentro do tronco escorrega por fora dele: pela frente, de lado ou por trás. Vale para corrida, gesto e comemoração, menos para o goleiro. Quem passa a mão de um lado para o outro do corpo não precisa cuidar disso, mas troca de braço aos poucos (`v.duelS`, `v.markA`).
- **Correndo ninguém estica o braço.** Quem pede a bola ou aponta usa o cotovelo dobrado (`R` em `pointTo`, `hands.js`), por menos de 0,8 s, e a reação (`react.js`) some dos braços acima de 5 m/s. `pointTo` também não deixa o braço cruzar o peito.
- **Mola de pose se faz com `mola` (`upper.js`)**, que é exata. A conta passo a passo (`v += ... * dt`) estoura num quadro de 0,1 s: foi assim que a cabeça girava solta quando o jogo engasgava.

As medidas de gente que serviram de alvo, para quem mexer na passada (graus; o quadril em metros):

| | andando (1,4 m/s) | correndo (4,7 m/s) |
|---|---|---|
| joelho: ao pisar · no apoio · ao sair · no ar | 5 a 10 · 20, depois 10 · 35 a 40 · 60 | 15 a 20 · 45 · 17 · 100 (pique: 125) |
| altura do quadril | 0,885 a 0,928 | 0,857 a 0,905 |
| quadril: gira · cai de lado | 5 · 4 | 7 · 5 |
| peito, ao contrário do quadril | (acompanha o passo) | 12 a 18 |
| ombro: atrás · à frente | -18 · 10 | -49 · 8 (pique: -63 · 29) |
| cotovelo: atrás · à frente | 17 · 30 | 80 · 115 |
| abertura do braço para o lado | 5 a 10 | 7 a 15 (freando, até 20) |

Sinais das pernas para o tronco, em `v.gaitS`: `forca` (quanto elas empurram, 0 a 1), `muda` (passos curtos de mudança, 0 a 1), `pe` (o pé que segura o corpo: 0 esquerdo, 1 direito, -1 nenhum ou os dois) e `peA` (quanto ele já andou do apoio, 0 a 1).

Da cintura para cima, em `src/render/anim/`: `upper.js` faz a inclinação (um vetor no mundo, filtrado por mola e só depois projetado no quadril; por isso não troca de lado na meia-volta), ombros, braços e olhar; `layers.js` mistura os gestos guardando a velocidade e dá massa à coluna, à cabeça e aos braços; `style.js` é o jeito de cada um. A inclinação pela aceleração já está em `t.lean` e `t.roll` antes de qualquer gesto, e cai a um terço enquanto há ação em curso (menos no drible, em que fica inteira): gesto novo soma só o que é dele.

## 4. A bola que sai do pé, e a que vem pelo alto

**A bola nunca é puxada.** A simulação lê o caminho dela, escolhe o ponto e o passo, e leva o corpo até lá; o desenho resolve a perna (ou a testa) para encostar nela naquele passo. Se alguém mexe nela antes, ele erra e o gesto termina do mesmo jeito. O que só muda o jeito do corpo vem de `acaso` (`after.js`), tirado do próprio lance: não gasta o gerador da partida.

| `src/sim/` | Decide | O desenho lê |
|---|---|---|
| `passes.js` | que passe é: chapa, tapa, curva, três dedos (`trivela`), calcanhar, `fatiado`, `tenso`, `longa`, `cavada` e cinco cruzamentos. Preparo, continuação, efeito e erro de cada um estão em `FAMILIAS` | `p.kickFam` (`gestures/kick.js`) |
| `receive.js` | em que ponto do caminho da bola quem recebe a encontra, e a que passo vai | `p.rcv…` |
| `dominio.js` | onde ela encosta em quem a domina, e o peso dela | `p.cede…` (`gestures/dominio.js`) |
| `after.js` | o que o corpo faz depois do contato: `passo`, `segue`, `abre`, `freia`, `olha`, `rebote`, `tropeca`, `cai` | `p.dep…` (`gestures/after.js`) |
| `queda.js` | cair, escorregar, esperar e levantar | `p.queda…` (`gestures/queda.js`) |
| `tabela.js` | LB + passe, e a da IA: o lugar mais livre ao alcance, no pique ou trotando de lado | `p.depR` (para onde aponta), `p.tabJ` |
| `crosses.js` | para quem, onde e com que voo vai o cruzamento, e a corrida de quem ataca a bola | `p.kickFam` |
| `heading.js` | o cabeceio: em que ponto, saltando ou em pé, para onde a testa aponta, e de quem é a disputa | `p.acro…` (`gestures/acro.js`; em pé, `aerial.js`) |
| `acrobatics.js` | LT no ar: bicicleta, tesoura, peixinho, voleio de frente ou de lado | `p.acro…` (`gestures/acro.js`; voleio, `kick.js`) |

- **Passe.** A família sai da situação: para que lado do corpo e a que distância vai a bola, com que pé, quem está na linha. No forte (RB) a perna vem de trás (`arma`), para se ver antes que ele vai bater. Bola rasteira tem efeito, e a mira já conta a curva (`rollFor`, `kicks.js`).
- **Para quem, e com que força.** Quem joga aponta: o ângulo até o companheiro pesa mais que tudo (`pasAimWeight`), e a duração do botão só escolhe entre os que estão na mesma direção. A bola chega à velocidade que se domina bem (`pasArrive`, pela distância). Quem recebe parado recebe no pé; só vai à frente dele se ele já corre (`pasRun`).
- **Receber** (`recebe`). Cada ponto do caminho da bola tem um preço: o tempo até lá, quanto ele teria de mudar do embalo em que está, com que velocidade chegaria e quem do outro time chega antes. Livre, ele fica com o mais cômodo e chega já virado para o jogo; marcado, vai buscá-la. O direcional (na IA, o gol) é um gosto: nunca o tira da bola. A escolha é um instante (`rec.T`), e a nova só entra se for bem melhor (`RECEBE.fica`): a corrida é uma só. Ele mira um passo antes da linha dela (`antesDaLinha`), para ela cruzar à frente do corpo, e nunca marca encontro fora do campo (`linha`). Da que vem de trás ele não corre: segue no passo dele e a deixa passar para a frente do pé (`atras`). Companheiro no caminho não toma um passe que é de outro (`deixaPassar`).
- **A bola pesa.** Ela só muda de rumo quando encosta no corpo: rasteira, no pé; alta, na parte que está na altura dela (`parteNaAltura`): pé levantado, coxa ou peito; mais alta, só de cabeça. A parte cede com ela por uns passos, tirando a velocidade (`cede`), e a solta (`solta`): a do pé já vai para o toque seguinte, a do corpo cai na frente dele. Quanto sobra da pancada sai da velocidade com que ela chegou e da técnica de quem recebe (`firstTouch`): passe firme foge de quem tem o pé duro e não de quem domina bem (`firme`, e `touchError` em `execution.js`). Bola forte empurra o pé e o corpo no desenho. Com o chute apertado, quem matou no peito bate antes de ela cair (`bateCaindo`). Números em `DOMINIO`.
- **Com que pé, e quando.** O pé sai do lado em que a bola vai estar no contato, não do lado em que está agora (`noContato`, `kicks.js`; `bateBem`, `touch.js`). Se de lá nenhum pé bate bem, ou se ela vai estar longe demais, ele dá antes mais um toque para ajeitá-la (`AJEITA`).
- **O que não sai.** Se a bola some antes do contato, `desarma` cancela o gesto. Com a perna já descendo (`FURA`), ela vai até o fim e passa em branco (`p.kickErra`): ele fura e segue correndo. Cancelado antes disso, a perna armada volta de onde está (`pesDaqui` com `v.soltou`): correndo, entra no passo; parado, o pé cai e pousa.
- **Depois do contato** ninguém volta direto à corrida comum. Quem bateu parado passa por cima do pé de apoio; quem corria segue, abre o corpo, freia para ver, vai ao rebote ou tropeça. `depD` é até quando ele ainda olha o lance; `depM`, até quando o jeito manda no passo. Com quem joga, só segura a corrida um pouco (`tetoDepois`). Passe que dá certo tem resposta sem parar de correr (`'boa'`, `moods.js`).
- **Cruzamento.** `alvosDoCruzamento` compara, para cada companheiro e cada lugar bom de finalizar, o tempo da bola com o dele, o do marcador e o do goleiro, e descarta aquele em que a cabeça teria de virar demais. Com a bola na ponta, perto da área, quem finaliza já entra correndo (`passo`, `ai-attack.js`). Quem ataca a bola espera de lado e só sai na hora de chegar embalado (`EMBALO`, `GESTO`): correndo logo, passava por baixo dela. O tenso que o goleiro alcançaria sobe e vai para quem estiver melhor. O rasteiro (RB + passe na ponta, `alvoRasteiro`) vai à frente de quem chega, contando com o embalo dele.
- **No ar.** Até sair do chão ele corrige a velocidade a cada passo para o corpo estar em `acroPX, acroPZ` na hora `acroC` (`updateAcro`); dali só a gravidade manda. `voando(p)` diz se está no ar: não pisa e ninguém o empurra. O contato é no **fim** do passo, porque a bola ainda anda esse passo inteiro; no chute comum é no começo.
- **Cabeceio.** O empurrão que a bola leva vai na direção da testa: ela aponta para entre o lado de onde a bola vem e o lado para onde vai (`encaixe`). De costas para lá, só dá para raspar. Quem chega até 5 passos depois do primeiro sobe junto; quem perde salta ao lado e mais baixo, e a bola passa por cima dele.
- **Os tornozelos têm um dono.** Só `limitaPes` (`contact.js`) escreve `v.ankW` e `v.ankV`, onde cada pé ficou desenhado e com que velocidade: é daí que todo gesto parte.

Números de hoje (`tools/`, seção 6). Com quem joga, o passe curto vai para quem ele apontou em 84% das vezes e o forte em 88%, e chegam 87% e 93%; companheiro livre recebe 96% dos curtos. Entre as máquinas, 90% dos passes chegam e 13% das recepções são com ele parado. Pé ou testa a até 3 cm da bola nos contatos no ar, menos no cabeceio em pé quando ela passa no limite do alcance (até 6 cm). O ataque toca primeiro em dois de cada três cruzamentos da IA e em 7 de cada 10 de quem joga; a cabeçada da IA entra em 1 de cada 5. Quem toca e corre fica livre em 94% (IA) e 82% (quem joga). 9 de cada 10 domínios no chão são de dentro do pé, a bola é tocada atrás do corpo em 0,5% das vezes, o pé chega a ela sem pular em 98% dos toques e uma perna salta uma vez por minuto de jogador, sempre pouco. Ninguém fica mais de 0,3 s com a bola do lado sem a dominar. Por partida, 2,5 gols, 9 finalizações e 118 passes.
- **Na quadra** o chão é duro e o gol é pequeno: o passe chega mais firme (`PLAYER.pasArriveQuadra`) e o goleiro é menos ágil (`MOVE.keeperQuadra`, por `doGoleiro` em `motion.js`). Com os números do campo saía metade dos gols. Medido, IA contra IA, em segundos por gol: futsal 45, gaiola 37, golzinho 18, dupla 10, mano a mano 7.

## 5. Como a IA se divide

| Arquivo | Decide |
|---|---|
| `ai.js` | o papel de cada um no passo (goleiro, dono da bola, receptor, bola solta, ataque ou defesa) |
| `ai-ball.js` | quem tem a bola: escolhe entre chutar, cruzar, passar, driblar, adiantar a bola (`adiantaIA`, `adianta.js`), conduzir e proteger |
| `ai-pass.js` | as opções de passe: linha, passe forte, inversão, enfiada, cruzamento |
| `ai-runs.js` | as corridas sem a bola: quem vai, quando e por onde |
| `ai-attack.js`, `tactics-attack.js` | sem a bola e com a posse: apoio, vem buscar, desmarque; o lugar de cada função |
| `ai-duel.js`, `lunge.js` | o um contra um de quem cerca (hora do bote, quanto ele enxerga) e o movimento do bote, da IA e do humano |
| `ai-defense.js`, `tactics-defense.js` | sem a posse: quem vai na bola, cerco, bote, marcação, cobertura; linha, bloco, gatilhos de pressão |
| `tactics.js` | estado do time, postura pelo placar, funções, bola parada, `anchorOf` |
| `crosses.js`, `heading.js`, `tabela.js` | quem ataca o cruzamento, quem vai de cabeça e quem corre depois de tocar (seção 4) |
| `solo.js` | a carreira com um jogador só: pedidos, e o lugar indicado no chão (`offerSpot`, em `ai-attack.js`: a função dele, ou vir buscar quando dali o passe não chega) |
| `offball.js` | para onde fica virado quem está sem a bola, e como ele anda até o lugar (`settle`, `goTo`, `paceFor`, `easyPace`) |

Só para quem joga: `comandos.js` (o analógico direito lido como drible), `modos.js` (de frente para o marcador, andar de lado, fintas de chute e passe, deixar correr, corta-luz, drible simples da quadra), `tempo.js` (chute no tempo certo) e `embaixada.js` (a bola no alto). `docs/dribles.md`, seção 6.

## 6. Ferramentas

- `tools/giro.html`: peso das viradas e da partida; `?dribles=1`, o corpo em cada drible. Só simulação.
- `tools/conducao.html`: animação medida a 120 quadros por segundo em roteiros com a bola, sem ela (`s_…`) e nos dribles (`d_…`); com `?tira=cena`, desenha a tira de quadros. A coluna *força* diz se o pé de apoio está do lado contrário ao da aceleração (cosseno), a que distância do quadril e quanto da freada passa sem apoio.
- `tools/corpo.html`: da cintura para cima nas viradas: quando olhar, ombros e quadril reagem e chegam ao pico, quanto a inclinação acompanha a aceleração, por onde passam os braços. Sem WebGL.
- `tools/tatico.html`: o campo visto de cima, com rastros, papéis e marcações. Só simulação.
- `tools/contato.js` (no console: `(await import('/tools/contato.js')).contato('/src')`): trombadas por minuto e quanto a posição pula sem velocidade que explique.
- `tools/recepcao.js`, `tools/ataque.js`, `tools/camera.js` (no console, do mesmo jeito): como os passes chegam em quem recebe, desenho do ataque e suavidade da câmera.
- No console, só simulação, com a conta de cada número no começo do arquivo: `humano.js` (o passe na mão de quem joga, com o analógico de vários jeitos, e partidas em lote, com `muda` para experimentar um número de `config.js`), `costas.js` (onde a bola está em relação ao corpo em cada toque, passe e chute), `notas.js` (o que cada atributo muda, e um time forte contra um fraco), `passes.js` (famílias e acerto; `botao` testa RB e LB), `depois.js` (o corpo depois da bola), `tabela.js`, `cruzamento.js` (`emJogo`, `humano`; `lt`, `loft`), `gols.js` (de onde saem os gols).
- No console, com o corpo desenhado (abrir em `filmstrip.html`, que tem o three.js): `pebola.js` (a que distância da bola estão o pé ou a testa no contato, e a junta mais rápida), `toque.js` (o pé chega à bola ou pula até ela, em cada domínio e toque), `estalos.js` (pernas que saltam em partida, por situação; hoje, por jogador e por minuto, 1,3 no campo, 3,7 no futsal e 8,9 no golzinho, quase todos no toque, no chute e no bote) e `pernas.js` (`atravessa`: pernas uma dentro da outra em partida, por situação; `lance` mostra um jogador quadro a quadro).
- `tools/lance.html`: a tira de quadros de um lance de partida. As quatro acima devolvem semente, jogador e passo; é só passar para ela (`seed`, `id`, `de`, `ate`).
- `tools/inteira.js`: uma partida inteira na página do jogo, com um jogador automático que usa os botões todos (`robo: true`) ou IA contra IA. Acha o erro que só aparece no meio do jogo.
- `node tools/dribles.mjs` (ou `tools/dribles.html`): as regras do catálogo de dribles e da tabela de comandos.
- `tools/filmstrip.html` desenha a tira de um gesto (`?move=skl_<drible>`), e `tools/varias.html`, várias numa página só. Os nomes das cenas e os parâmetros estão no começo do arquivo.
- `tools/posicao.html`: números de posicionamento. `tools/validate.html`: partidas inteiras e cenários.
- As quatro primeiras medem o `src` ao lado delas; `?raiz=/estavel/src` mede a versão estável.

## 7. Cada um joga de um jeito

Atributo vai de 0 a 1, com 0,5 = média (na tela, 64 + 100 × o que passa disso). O que cada nota multiplica está numa tabela só, `NOTAS` (`src/config.js`): a nota, quanto vale na pior e quanto vale na melhor. A simulação pergunta `this.nota(p, 'pique')` e recebe 1 na média; nota nova entra ali, sem conta solta no meio do código.

| Nota | Pior (0,25) | Média | Melhor (0,85) |
|---|---|---|---|
| velocidade: pique (m/s) e 30 m (s) | 6,9 · 5,1 | 7,6 · 4,7 | 8,6 · 4,3 |
| arrancada: 10 m (s) | 2,1 | 1,9 | 1,8 |
| drible: distância da bola no pique (m) | 0,77 | 0,60 | 0,53 |
| domínio: a que distância fica uma bola forte, 0,4 s depois (m) | 0,50 | 0,41 | 0,27 |
| passe: erro de lado a 15 e a 30 m (m) | 0,62 · 0,97 | 0,18 · 0,27 | 0,03 · 0,02 |
| fôlego: pique até cansar (s) | 9 | 13 | 23 |

- **Com a bola**: quem dribla bem a leva mais perto do pé, vira e freia melhor; no pique, quem não dribla a empurra longe (`T.longo`, `carry.js`), e ali dá para roubar. O passe de quem não sabe passar sai torto (`PE_TORTO`) mesmo sem ninguém em cima.
- **O jeito** (`JEITOS`, `attributes.js`): cada jogador é bem acima da média em duas ou três coisas e abaixo noutras, com soma zero: velocista, pivô, maestro, ladrão de bola, motorzinho. `perfilDe` e `notasDe` dizem o nome e as notas para a tela.
- **O corpo mostra** (`estiloDe`, `render/anim/style.js`): cada um tem um dos oito portes (`PORTES`): elegante, touro, raio, gingado, leve, curvado, econômico e peito estufado. O porte sai das notas e da altura, com um pouco de acaso que é sempre o mesmo para a mesma pessoa, e muda a silhueta: o arco das costas, onde ficam os braços, o quanto o quadril cai, a altura do joelho, o andar e as manias de espera. Por cima vai a variação de cada um (`SOBRA`): dois do mesmo porte ainda são diferentes.
- **O elenco é sempre o mesmo** (`squad.js`): sem `squad`, ele sai do clube (`sementeDe`), e não da partida. `destaquesDe` dá os três que a escolha de time anuncia.

## 8. A comemoração

Só com a opção ligada (`comemora`, em Opções › Comemoração do gol), que vem **ligada** e vale para tudo: jogo rápido, carreira e quadras. Sem ela o gol segue direto (`MATCH.golSeco`, `RUA.golSeco`). Online é sempre desligada, porque muda a conta. Com ou sem ela, **nenhum comando aparece na tela da partida**: a lista fica em Opções › Controles (`src/ui/controls.js`).

Quem fez o gol continua no controle. Um **ator** obedece a comandos `{ mx, mz, corre, pede }`, que vêm do controle (`celebControle`) ou de um roteiro (`celebRoteiro`: a IA, e quem ainda não mexeu em nada). É uma máquina só: o que a IA faz, quem joga também faz.

- **O catálogo** é `src/sim/festa.js`: `GESTOS` (nome, modo e duração), `BOTOES` (o que cada botão faz, sozinho ou com um dos de cima segurado) e `marcaDe` (a comemoração de cada um). Gesto novo entra no catálogo e ganha o desenho em `gestures/festejos.js` (`KIND`).
- **Com o time** (`celebration-mates.js`): seis companheiros chegam primeiro, mais dois na segunda fila, e se arrumam conforme o que ele faz: atrás dele na corrida, em roda, em linha na dança, em fila na remada, em volta para abraçar. Abraço em grupo, peitada, toca aqui e pular nas costas têm hora marcada para os dois lados (`celebS` negativo é quanto falta). Longe demais, ele chama e o abraço acontece quando eles chegam.
- **Mãos no corpo do outro** (`gestures/reach.js`, `outros.js`): cada alvo de mão é uma camada (`CAMADAS`), e a de cima cobre a de baixo pelo peso dela. Correr, chegar e encostar são camadas diferentes: numa só, a mão pulava para o alvo novo.
- **A câmera** (`src/app/festa-cam.js`) corta para quem marcou 0,75 s depois do gol e anda com ele; o direcional vale na direção dela.
- **Quanto dura**: cada comando estica a festa até o teto (`FESTA`), e o botão de pausa pula para a repetição. Nada aqui usa o sorteio da partida: quem comemora não muda o resto do jogo.
