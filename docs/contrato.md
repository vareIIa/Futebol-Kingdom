# Contrato — menus, carreira, personagem e animação (22 de dezembro)

O que cada frente entrega para as outras. Quem precisa mudar um formato daqui muda o texto junto e avisa no relatório.

O jogo é **original**: clubes, pessoas, competições, textos e visual inventados aqui. O gênero (modo carreira de futebol: calendário, tabela, treino, evolução, contrato, transferência) serve de referência de mecânica; nome, tela, layout, termo próprio ou marca de jogo existente, não. Nenhum nome de jogador, clube, liga ou patrocinador real.

## 1. Direção visual: papel de futebol

A cara dos menus vem das peças gráficas do futebol de bairro brasileiro, redesenhadas com acabamento de estúdio. São três peças, e cada uma tem um lugar fixo:

| Peça | Onde aparece | Como é |
|---|---|---|
| **Cartaz** (lambe-lambe) | início, modos, próxima partida, abertura de partida, gol | Fundo em degradê de três cores, como tinta de rolo dividido; letra condensada preta enorme, que ocupa a tela |
| **Carteirinha** | jogador, técnico, carreira salva, criação de personagem | Documento de federação: foto 3×4 renderizada do personagem, nome, posição, número, pé, altura, assinatura. Na criação, vai sendo preenchida ao lado do boneco |
| **Súmula** | intervalo, fim de jogo, tabela, estatística, relatório | Papel claro, linhas finas, números alinhados. Dado é dado: sem cartão por cartão |

- **Palco**: estúdio 3D de fundo infinito nas mesmas três cores (a vitrine), com jogador em pose. O campo de jogo só aparece atrás das telas na pausa, no intervalo e no fim.
- **Cor**: vem do clube em foco. Três tintas do uniforme viram o degradê e a cor do texto é preta ou clara pelo contraste (mínimo 4,5). Sem clube: `#17A05A` → `#F4D21F` → `#F2662B`. Dado em papel `#F3F5F4` com tinta `#15181C`. Foco é inversão (fundo tinta, letra papel) com um deslocamento curto; cor nunca é o único sinal.
- **Letra**: Archivo variável, a mesma família do cartaz à tabela, só mudando largura e peso: título largura 62–70 e peso 850–900; texto largura 100, peso 450–600; número de tabela com `tabular-nums`. Fonte pelo mesmo CDN do three.js: `https://cdn.jsdelivr.net/npm/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2` (pesos 100–900, larguras 62%–125%), com reserva de sistema. Texto corrido nunca menor que 16 px em 1080p: joga-se de longe, no controle.
- **Movimento**: a troca de tela é tinta passando (faixa do degradê varre em 220–320 ms) e o conteúdo entra de uma vez. O foco responde em até 80 ms. Entrada durante a transição não se perde. `prefers-reduced-motion` respeitado.
- **Som** de interface sintetizado e seco: foco = toque de caixa de madeira; confirmar = carimbo; voltar = papel.
- **Fora**: vidro fosco com canto redondo em tudo, letra em degradê, rótulo minúsculo em maiúscula espaçada por toda parte, emoji, numeração 01/02/03 sem ser sequência, sombra colorida.
- **Texto**: português direto, verbo no botão ("Assinar contrato", "Pular treino"), mesmo nome para a mesma coisa em todas as telas, erro diz o que fazer.

Vale de 1280×720 a ultralargo, e continua usável em 1024×768. Tudo funciona com teclado, controle e mouse.

## 2. Quem mexe em quê

| Frente | Arquivos |
|---|---|
| **Menus** | `index.html`, `src/main.js`, `src/ui/**` (menos os de Jogo e as telas da carreira), `src/audio/**`, `src/core/input.js`, `tools/interface.html` |
| **Rosto** (aparência e vitrine) | `src/render/showcase.js`, `src/data/looks.js`, `src/data/crests.js`, `tools/rosto.html` |
| **Gráfico** (corpo, roupa, chuteira, gramado, rede, estádio, modelos e luz; `docs/grafico.md`) | `src/render/anim/body/**`, `src/render/env/**` (menos `camera.js`), `src/render/stage.js`, `src/render/modelos/**`, `assets/modelos/`, `tools/grafico.html`, `tools/grafico/`, `tools/modelos/` |
| **Clube** (time do coração e clube criado; `docs/clube.md`) | `src/data/clubes.js`, `src/ui/screens/clube/**`, `src/ui/css/clube.css` |
| **Carreira** (motor, sem tela) | `src/career/**`, `src/data/teams.js`, `docs/carreira.md`, `tools/carreira.html` |
| **Vida** (cidade, casa, celular, roupa e cenas; `docs/vida.md`, `docs/historia.md`) | `src/career/{vida,cenas,conta,historia,fios,passeios,recados,resenha}.js`, `src/data/{bens,roupas}.js`, `src/ui/arte/**`, `src/ui/screens/carreira/vida/**`, `src/ui/css/vida.css`, `tools/{arte,roupas,carreira-telas}.html` |
| **Jogos da cidade** (kart, baliza, altinha; `docs/jogos.md`) | `src/jogos/**`, `src/career/jogos.js`, `src/ui/screens/carreira/vida/jogo*.js`, `src/ui/css/jogos.css`, `tools/{jogos,baliza,altinha,jogo3d}.html`, `tools/{dirige,ouve}.js` |
| **Jogo** (partida, movimento e IA; `docs/movimento.md`) | `src/app/{session,festa-cam}.js`, `src/sim/**` (menos os de Bola e Corpo; inclui `tabela.js`, `crosses.js`, `receive.js`, `attributes.js` e `squad.js`), `src/ui/{indicators,stats,watch,replay,festa}.js`, `src/render/env/camera.js`, `src/config.js`, `tools/{validate,posicao,giro,tatico}.html`, `tools/{inteira,humano,notas}.js` |
| **Bola** (animação com bola e pernas) | `src/render/anim/{locomotion,passos,pernas,contact,layers,ball,rig,timeline,style}.js`, `gestures/{dribble,kick,after,feet,skill,skillplans,skillplans-novos,dominio}.js`, `src/sim/{carry,touch,direcional,adianta,dominio,kicks,passes,after,skills,skills-novos,comandos,modos,embaixada,tempo,execution}.js`, `tools/{conducao,filmstrip,dribles,varias,lance}.html`, `tools/{passes,depois,pernas,toque,estalos,costas,dribles-regras,dribles-fichas}.js`, `tools/dribles.mjs`, `docs/bateria.js` |
| **Corpo** (animação sem bola, goleiro, reações, poses) | `src/render/anim/{view,upper}.js`, `tools/corpo.html`, `gestures/{offball,defense,keeper,aerial,acro,queda,throwin,reach,hands,celebrate,festejos,juntos,outros,react,menu}.js`, `src/sim/{keeper,celebration,celebration-mates,festa,aerial,heading,acrobatics,queda}.js`, `tools/pebola.js` |

Fora da sua lista: só edição de poucas linhas, relendo o trecho na hora, e contada no relatório. `estavel/`, `PLANO.md` e o git são do coordenador.

## 3. Formatos

### Aparência (`look`) — Rosto

Objeto JSON simples; todo campo é opcional e o que falta sai da semente. É o que a carreira salva.

```js
look = {
  seed: 123456,
  skin: 0..n,                       // índice da paleta (gradação ampla)
  face: { mold: 0..n, jaw, cheek, chin, brow, noseW, noseL, mouthW, lips, eyeS, eyeGap, eyeTilt, ears }, // 0..1, 0,5 = médio
  eyes: 0..n,
  hair: { style: 'id', color: 0..n },
  brows: { style: 'id', w: 0..1 },
  beard: { style: 'id', color: 0..n },
  body: { build: 0..1 },            // magro a forte; a altura vem do jogador
  boots: { model: 0..n, color: 0..n },
  extras: { sleeves: 'curta'|'longa', socks: 'alta'|'baixa', band, wrist, tape, gloves },
  outfit: 'uniforme' | 'agasalho' | 'rua',  // agasalho: técnico; rua: a roupa de look.roupa
  roupa: { cima, baixo, pe, cabeca, rosto, pescoco, pulso },  // só com 'rua': cada parte { tipo, cor, cor2, arte } ou null (roupaDe, em data/roupas.js)
}
```

`src/data/looks.js` exporta `lookFromSeed(seed)` (a mesma semente dá a mesma cara), `randomLook()`, `PRESETS` (rostos prontos e bons) e `LOOK_OPTIONS`: grupos na ordem da tela de criação, cada um com `id`, `section`, `group` (parte da aba), `label`, `type` (`'choice' | 'color' | 'slider'`), `path` (ex.: `'hair.style'`), valores com rótulo e a vista da vitrine que mostra aquilo. A tela de criação é montada a partir dessa lista. `player.look` manda na aparência; sem ele vale a semente de sempre.

### Time e elenco na partida — Jogo

Um clube da primeira divisão pode estar mudado por quem joga (`src/data/clubes.js`, `docs/clube.md`): leia nome, artigo, cores e escudo sempre do objeto do time, nunca escreva o nome de um clube num texto.

O time de `src/data/teams.js` mais, se houver, `squad` (índice = vaga da formação) e `bench` (até 7):

```js
{ ...time,
  squad: [ { id, name, number, pos, attrs, height, foot: 'L'|'R', weakFoot, stars, stamina, look, ovr?, celebration? }, ... 11 ],   // ovr: nota 1..99, só para as telas
  bench: [ ... ],
  tactics: { mentality: -1..1, press: 0..1, line: 0..1, width: 0..1 } }   // 0 / 0,5 = o jogo de hoje
```

`attrs` na escala da simulação (0..1, 0,5 = nota 70; `fromRating` em `sim/attributes.js`). Na partida rápida ele vem de `clubSquad` (`src/career/index.js`), com os mesmos craques da carreira. Sem `squad`, o elenco sai do clube (`elencoDe`, `sim/squad.js`) e é o mesmo em todo jogo, com o jeito de cada um. Em campo cada jogador guarda `p.pid` (o `id` de cima).

- `pos` é o código da **vaga**: `GOL ZAG LD LE VOL MC MEI PD PE ATA`. `stamina` é o fôlego com que ele chega (0,55 a 1).
- `squad` vem completo (11). Banco, desgaste, lesão e trocas só existem no time que tem elenco (`match.real[team]`).
- `lock: { slot, stay: true }`: o técnico só tira o jogador por lesão (partida rápida com o craque).
- `p.slot` (vaga na escalação) nunca muda; `p.seat` é o lugar na formação atual, e `p.homeX/homeZ`, `p.role` e `match.posOf(p)` o acompanham.
- Comando do técnico, com a partida correndo (devolvem false se não dá): `match.setFormation(team, nome)`, `match.swapSlots(team, a, b)`, `match.setTactics(team, parcial)`. Valem para aquela partida; `match.teams[team]` diz o que está valendo.
- Trocas: `match.substitute(team, vaga, reserva)` entra na fila (`match.subQueue`) e acontece quando a bola para (depois de 12 s de espera, também com a bola na mão de um goleiro; depois de 30 s, com o lance longe de quem sai); `match.cancelSub(team, vaga)`, `match.subsLeft(team)` e `match.bench[team]` (`[{ who, used }]`). Cinco por time; a IA faz as dela.

### Partida: o que entra e o que sai — Jogo

Entra (`app.startMatch(spec)`, comentado em `src/app/session.js`): `teams, order, difficulty, duration, time, lock: null | { slot }, startMinute, startScore, endScreen, context`.

Sai (`session.report()`), sempre com o time do jogador no índice 0:

```js
{ score: [a, b], minute: 90, duration, stats, context,
  players: [ [ { id, slot, minutes, rating, goals, assists, shots, onTarget, passes, passesOk, keyPasses,
                 tackles, interceptions, dribbles, fouls, yellow, red, saves, conceded, distance } ], [ ... ] ],
  events: [ { min, type: 'goal'|'own'|'yellow'|'red'|'sub'|'injury', team, id, assist, inId } ] }
```

`session.live()` dá à tela o que muda durante o jogo: `{ minute, lock: null | { id, name, number, pos, rating, stamina, goals, assists, last } }`; `last` é o último lance que mexeu na nota, `{ kind, delta, t }`.

- `startMinute`: minutos, estatística e gols dos jogadores contam dali em diante; o placar já inclui `startScore`. `minute < 90` no relatório quer dizer que o jogador saiu antes e a carreira completa o resto. No relatório, `sub` traz `id` (saiu) e `inId` (entrou); em `own`, `team` é quem ganhou o gol e `id`, quem fez contra.
- `spec.intro: false` pula a entrada em campo (só existe no estádio, na carreira e na primeira partida rápida da sessão; nunca com `startMinute`). Ela acaba com a câmera no alto: dali a partida já anda, e a câmera desce até a do jogo com todos se aquecendo (`Entrance.desce`). `session.introFace()` diz de quem é o rosto na tela.
- Com `lock` e o controle largado (4 a 9 s de bola rolando sem comando), o time joga sem contar com ele; pedir a bola vale sempre.
- Saiu de campo com `lock`: `session.onLockOut({ how: 'sub' | 'red' })`. `session.finishEarly()` simula o resto na hora e termina; sem ele a partida segue sozinha.
- Eventos novos da simulação (`session.onEvent`): `sub { team, id: vaga, out, in: { id, name, number } }`, `injury { team, id }`, `lockOut { how }`, `ask { ok, kind: 'feet'|'through'|'lob'|'shoot', why }` (pedido de bola respondido; `why`: `longe`, `perto`, `marcado`, `impedido`, `girando`).
- **Parada de bola** (`src/sim/parada.js`): falta, lateral, escanteio, tiro de meta, impedimento, pênalti e fim de tempo passam por `match.stopPlay(S)`. Por `MATCH.beat[tipo]` segundos a bola e os jogadores seguem no embalo (`match.parada`, com o relógio parado; o humano pula com um botão depois de `beatSkip`), e só então todos trocam de lugar, de uma vez. Três passos antes da troca sai o evento `cut`: a tela guarda o último quadro e o dissolve no novo em 0,32 s (`src/ui/passagem.js`). Fora disso ninguém muda de lugar com a partida correndo. Gol e pontapé inicial usam o mesmo `cut`.
- `whistle { half }`: apito do fim de cada tempo; o intervalo (`halftime`) e o fim (`fulltime`) vêm depois da parada. Cartão de falta com vantagem espera em `match.cardsDue` e sai na próxima parada.
- **Saída de bola** (`src/sim/saida.js`; tempos em `SAIDA`, `config.js`). A fase `'kickoff'` dura até o apito: 5,6 s no começo de cada tempo e 2,9 s depois de um gol; na quadra, 3,4 e 1,4. Cada um chega ao seu lugar e se aquece do seu jeito, e nenhum comando vale; passe ou chute só faz o apito sair antes. No fim todos param (`p.mood 'pronto'`). O evento `apito { team }` libera a bola: a fase vira `'play'` com `match.saida` ainda de pé e, até ela sair do lugar, só quem a tem joga, cada time fica no seu campo, o adversário fora do círculo e o relógio parado. `match.saida` é `null` com a bola em jogo. Quem não bate em `SOLO.takeWait` segundos sai sozinho.
- **Jogando, a tela é limpa**: nenhum comando aparece (nem dica de botão, nem na primeira partida), nem na comemoração do gol. Ela é uma opção, ligada de fábrica (`spec.comemora`); sem ela, e sempre em rede, o jogo segue direto.
- Câmera: `cam.mode = 'tv' | 'perto' | 'jogador'` (`CAMERA_MODES`). Com `lock`, use `'perto'` como padrão: na de transmissão um zagueiro passa boa parte do jogo fora da tela.
- Medidores: `tools/validate.html?teste&only=carreira` (objeto `car`, em `tools/partida.js`).

### Vitrine — Rosto

Usa o mesmo `renderer` da partida, com cena e câmera próprias. Enquanto `active`, `main.js` desenha a vitrine em vez do campo.

```js
showcase.show([{ look, kit, gk, height, number, name, foot, celebration, pose, x, z, yaw }, ...])  // 1 a 3 bonecos; refazer com o mesmo look é barato
showcase.show([{ pessoa: 'tecnico-01', pose, cores, rosto, x, z, yaw }, ...])  // gente dos modelos no lugar de um boneco (assets/modelos)
showcase.props([{ id: 'taca-liga', x, y, z, yaw, escala, cores, placa: [linhas], mao }, ...])  // objetos no estúdio; mao: vai nas mãos do primeiro boneco (pose 'taca')
showcase.prepara([id, ...])        // lê e compila os modelos antes da hora; devolve uma promessa
showcase.setBackdrop([cor1, cor2, cor3], { print, luz })   // cor1 no topo, cor3 na base; print: ver abaixo; luz: a da hora do lugar (palco.js)
showcase.quadro({ zoom, x, y } | null)   // o impresso vira um lugar: aproxima, desloca e acompanha o balanço da câmera. null: cartaz parado
showcase.view('corpo' | 'busto' | 'rosto' | 'pes' | 'costas' | 'duelo' | 'taca' | 'mesa' | 'dois' | 'fala', { side: 'left'|'center'|'right'|fração da largura, up: fração da altura (0), zoom: (1), cut })  // side: onde o boneco fica, para a tela ocupar o resto
                                   // dois: o plano de quem está em cena; fala: o fechado em um (alvo: qual). avanca: quanto a câmera chega por segundo
showcase.fala(i)                   // quem está falando mexe a boca e as mãos; -1: ninguém. Item com olha: { x, z } olha para lá
showcase.turn(rad)                 // gira o boneco (analógico direito, arrastar do mouse)
showcase.gesto(nome, i)             // reação do primeiro boneco (gestures/reacoes.js): 'chuteira', 'camisa', 'escudo', 'manga', 'pulso', 'perfil', 'barba', 'cabelo', 'estica', 'porte', 'nome', 'oi'... i: mão ou pé (0 esquerda, 1 direita)
showcase.pose(nome)                // troca com mistura
showcase.photo({ look, kit, number }, { w, h, shot }) → Promise<dataURL>   // com fila e cache; shot: 'documento' (3×4, padrão) | 'rosto' | 'pes'
showcase.warm([item, ...])         // prepara em até 3 ms por quadro o corpo de trocas prováveis (altura e porte vizinhos); mesmos itens de show()
showcase.clear(); showcase.active
```

- As três cores do fundo chegam à tela iguais às passadas (sRGB, sem mapeamento de tons, vinheta de no máximo 5%): o contraste do texto é calculado em cima delas.
- Na carreira, as cenas prontas com gente e objetos (terno, torcedor, taça erguida, vestiário, quadro tático, entrevista) saem de `src/ui/screens/carreira/cenario.js`. O mesmo nome de personagem dá sempre a mesma cara.
- `print` é um `<canvas>` transparente do tamanho da tela em pixels (ou `null` para tirar), desenhado em tela cheia na frente do degradê e atrás do boneco: é a letra gigante do cartaz, ou o lugar onde a cena acontece (`palco.js`: `letras`, `duelo`, `lugar`, `cidade`, `vitrine`; nos três últimos o tema da tela é `temaDaHora(hora)`). Mudou o desenho, chama `setBackdrop` de novo.

### Campo, corpo e modelos — Gráfico

O desenho só lê a partida; nada daqui muda a simulação. `session.js` chama, por quadro e nesta ordem:

```js
stage.nets.update(dt, bola, malhaDaBola, vistas)   // da linha do gol em diante, é a rede que leva a bola desenhada
stage.turf.update(dt, vistas, bola, atras)         // marcas no gramado; atras: segundos entre agora e o quadro da repetição
stage.crowd.update(dt, empolgacao)                 // 0..1; stage.crowd.event(e) recebe os mesmos eventos do som
stage.render()
```

- **Evento novo da partida** chega à torcida e aos técnicos por `crowd.event(e)`. Quem reage a quê está em `env/beira.js` (`shot`, `save`, `post`, `tackle`, `foul`).
- **Marca no gramado** nasce do que se vê: posição dos pés, ação do boneco e velocidade da bola (`env/turf.js`). Ação nova que raspe o chão precisa entrar ali. `dano.marca(tipo, x, z, ...)` grava uma.
- **Corpo** (`anim/body/index.js`): `benchBodies([{ who, kit }])` prepara os reservas na folga dos quadros; `nearNow(vistas)` termina já quem abre a cena de perto; `retireBody(vista)` devolve a memória de quem saiu de campo; `disposeBody(vista)`, a de quem não volta mais.
- **Torcida fora do estádio**: `new Crowd(cena, renderer, faixas, lugares)` aceita outra arquibancada (formato em `torcida/lugares.js`), e `crowd.tinge(i => cor)` dá uma camisa a cada um.
- **Vento na roupa**: `vista.abrigo` (0 a 1) é quanto o corpo está protegido, para quem vai sentado num kart ou num carro.
- **Compilar antes da hora**: `await compila(renderer, coisa, camera, cena)` (`render/compila.js`), no lugar do `compileAsync` do three, que quebra se um material é descartado no meio da espera.
- **Modelo**: `const M = await modelo('taca-liga')` (`modelos/index.js`); `M.niveis[0]` é a malha mais detalhada e `M.material()`, o material. Sem o arquivo devolve `null`, e quem chamou segue sem ele.
- **Medidas de que os gestos dependem** (altura da sola, ponta do pé, largura do ombro, cabeça) não mudam sem aviso às frentes de Bola e Corpo.
- **Nomes lidos de fora**: `tools/filmstrip.html` mede a sola com `baixo()` (`body/calcado/pisada.js`) e lê a dobra da ponta em `vista.bodyState.calcado.d[27 + 4 * i]` (i: 0 esquerda, 1 direita). Mudou um, mude lá também.

### Poses de menu — Corpo

`player.menuPose` (nome) e `player.menuT` (s desde o começo) ligam as poses de `gestures/menu.js`: `espera`, `bracos_cruzados`, `maos_cintura`, `bola_no_braco`, `pe_na_bola`, `embaixadinha`, `apresenta`, `comemora`, `luvas` (goleiro), `perfilado` (hino e entrada em campo), `taca` (ergue a taça com as duas mãos), `mesa` (sentado à mesa da entrevista), `conversa` (em cena com alguém: gesticula quando `player.menuFala`, e desvia o olhar para o lado de `player.menuLado`), `altinha` (na roda, comandada por `player.menuAlta`) e `kart` (sentado ao volante ou de carona, comandada por `player.menuKart`); os campos das duas estão no comentário delas. Nas poses com bola, `menuBall(view, out)` diz onde ela está. `entraNaPose(view)` começa a pose com os pés onde estão, para quem chega andando.

### Escudos — Rosto

`src/data/crests.js`: `drawCrest`, `crestURL(team, px)`, `CREST_SHAPES`, `CREST_ICONS`; `kitColors(kit, gk)` e `numberInk(cores, 'peito'|'costas'|'nome'|'calcao')` → `{ fill, line, wide }`, a tinta do número com 3:1 ou mais contra o que fica embaixo dele: quem desenhar número de camisa usa esta. Ícones a desenhar além dos nove atuais, para os clubes novos: `coqueiro, canoa, trem, engrenagem, cana, cafe, boi, arara, montanha, ponte, lua, violao, peixe, sino`. Formas novas: `flamula`, `hexagono`, `redondo_faixa`.

O escudo de um clube criado pode ter `letras: 'ABC'` no lugar do ícone ou `img`, a chave de uma imagem já aberta (`guardaFigura(url)` → chave). `drawCrest` e `crestURL` tratam os três; desenhe sempre por elas.

### Telas e peças — Menus

Galeria com tudo: `tools/interface.html` (Q/E abas, R clube, F uniforme). Tela nova: `src/ui/screens/<nome>.js` com `registerX(flow, app)`, chamado em `screens/index.js`. O menu principal mostra Carreira e Meu craque se `flow.has('carreira')` e `flow.has('criar')`; `entry()` na tela devolve `{ label, desc, theme, models }` para o item do menu.

```js
flow.add(nome, { render(p) → HTML, enter, leave, act: { nome(el, p) }, adjust(chave, dir, p), set(chave, 0..1, p), focus(id, p, el, by),
  back(p) | false, start(p), any(p), tabs(p) → { items, current }, extra(p, el) → { west, north, zoom }, shoulder(dir, p, el), hints, turn,
  zoom(v, p) analógico direito na vertical, page(dir, p) gatilhos, mount(p, el) depois de cada desenho, tick(dt, p) a cada quadro,
  theme(p) → time | null (cores do jogo) | undefined (mantém), scene(p) → { print, quadro, models, props, view, side, up, zoom, alvo, avanca } | 'field' | null,
  music: 'cheio' | 'meio' | 'leitura' | 'abertura' | 'fora' (ou função de p),
  sons: { nome da ação: som de audio/ui.js },   // no lugar do carimbo de confirmar
  joga(inp, p) → true se a tela é um jogo e os comandos crus do quadro são dela (o menu não anda),
  vista(p) → { update(dt), render(), dispose() } | null })   // outro mundo no lugar da cena; quem descarta é o fluxo, com a tinta cobrindo
flow.go / replace / reset(nome, p, [telas do voltar]) · back · refresh · has
await flow.confirm({ title, text, ok, cancel, danger }) · await flow.prompt({ title, label, value, max, note, check }) · flow.modal(tela, p) / flow.done(v)
flow.toast(texto, { type: 'ok' | 'erro' | 'info', title })
```

- Time do coração: `openCoracao(flow, { onDone(id) })` (`screens/clube/index.js`) abre a escolha por cima da tela atual e volta a ela.
- Time: `flow.go('time', { source })` abre a prancheta (`screens/team.js`). Sem `source`, é a partida em andamento; antes do jogo, `careerSource(E, c, { team, saved })`. `boardArt(source.read())` devolve só o desenho. A interface de `source` está no topo do arquivo.
- Trilha (`src/audio/music.js`): sem `music`, a tela toca 'leitura' nos menus e nada com partida atrás. 'cheio' é do início e do menu; 'meio', de tela de escolha. As amostras de percussão (`kitPronto()`, `amostra()`, `cavaquinho()`) servem também aos jogos da cidade.
- Entrada (`src/core/input.js`): para o que se dirige, `inp.steer` (−1 a 1), `inp.gas`, `inp.brake` (0 a 1) e `inp.lookBack`. O nome de cada botão na tela sai de `glyph(botão, família)`; botão novo entra em `ui/controls.js`.
- Som de jogo da cidade sai pelo canal `sound.fora`: segue o volume dos efeitos e soa com o campo calado.
- `back(p)` que devolve `true` segue para a tela anterior; `false` prende.
- `p` é o estado da tela: sobrevive ao "voltar". `<!--abas-->` no HTML marca onde entram as abas.
- Peças em `kit.js` (assinatura no comentário de cada uma); todo item focável aceita `{ id, act, off: 'motivo', ok: 'verbo', adj, muda: 'verbo de ← →', first, data }`. Marcação de foco (`data-group`, `data-geo`, `data-scroll`, `data-reader`) em `panel.js`.
- Desenho: `.tela.tela-folha` > `.lambe` (letra e ações) + `.folha.papel` (dados). CSS só com as variáveis de `tokens.css`, em rem (1rem = 16 px em 1080p).
- Partida pedida por outra tela aceita também `poster: { title, info }` (cartaz de abertura) e `quit: { label, title, text, ok, run() }` (sair pela pausa). Com `context`, a pausa não oferece recomeçar. Se o jogador da carreira sai de campo, a tela `lockout` já pergunta se ele quer ver o resto.

### Criação de personagem — Criação

`src/ui/screens/craque/` (telas) e `src/data/craques.js` (até oito guardados e a entrada na partida rápida). O personagem é um objeto só, o mesmo que `newCareer({ player })` recebe:

```js
{ id, kind: 'jogador'|'tecnico', first, last, nick, number, pos, style, foot: 'R'|'L', height, celebration, club, look, createdAt }
// club: de quem é a camisa na foto e nos menus (não prende nada); técnico: pos null, look.outfit 'agasalho'
openCreator(flow, { kind, base, club, onDone(craque), onCancel, replace })   // com base, edita; sem, vai do rosto ao registro
```

- Partida: `withCraque(spec, 'nao'|'time'|'solo')` põe o craque na vaga da posição dele em `squad`; o titular vai para o banco. Em `solo`, põe também `lock`. Ele entra com os atributos no nível da linha dele no time, quatro pontos acima.
- `src/ui/assinar.js` (`Signing`): assinatura escrita à caneta e carimbo com tranco, para qualquer HTML com `signature()` e `stamp()` do kit.

### Carreira — Carreira

Motor puro em `src/career/`, sem DOM e sem three.js: o estado é um objeto JSON, toda decisão sai de uma semente guardada nele, e a mesma carreira com as mesmas escolhas dá o mesmo resultado. A interface pública fica em `src/career/index.js` e é descrita em `docs/carreira.md`, que é o que a frente das telas vai ler. Notas de 1 a 99 na carreira; `toSim` converte para a partida.

### Armazenamento

`src/core/store.js` (pronto): `store.get/set/remove`. Com `?teste` no endereço, tudo fica na memória da aba e o som nasce mudo.

## 4. Regras de trabalho

- **O usuário usa este PC para outras coisas, inclusive jogar.** Nada em primeiro plano: não selecionar nem criar aba, não abrir programa. Use só a aba que você recebeu, passando o `tabId` em toda chamada, sempre com `?teste` no endereço.
- **Uso pesado do navegador é por vez**: antes de cada série (página com WebGL, partidas em lote), `bash <vez.sh> pega <frente>`; ao acabar, leve a aba para `http://localhost:5184/tools/vazio.html` e `solta`. `OCUPADO`: adiante código e tente de novo. `PARADO`: não use o navegador até liberar. Chamada de JavaScript de até 30 s.
- Módulos ES puros, sem build e sem Node: depois de cada edição, abra a página e leia o console. Entre uma edição e outra o jogo não pode deixar de abrir: há outros agentes usando.
- Comentários em português, curtos, dizendo o porquê. Sem código morto, sem caminho alternativo para versão antiga.
- Julgue por imagem **e** por número. "Pronto" é o que foi visto funcionando.
- Relatório final de até 40 linhas: o que mudou, números antes e depois, o que não deu e o que outra frente precisa saber.
