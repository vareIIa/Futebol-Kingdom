# Multiplayer: arquitetura e contratos

**Situação em 28 de dezembro:** motor, quadras, rede, lobby, partida e carreira a dois prontos e conferidos neste PC, com duas pessoas em navegadores separados. Falta publicar (seção 9), que depende da conta do dono do jogo. Quem muda um formato daqui muda o texto junto.

> Você abre uma sala, manda um código de cinco letras, e os dois escolhem juntos a quadra e o jogo. Ganhou, perdeu, muda o lugar e joga outra. Ou os dois levam a carreira no mesmo clube.

Cinco ideias seguram tudo:

1. **As duas máquinas jogam a mesma partida.** Só os comandos viajam; cada uma faz a conta inteira e chega ao mesmo resultado, bit a bit.
2. **O servidor só apresenta um ao outro.** Ele guarda salas e recados de ligação. A partida vai direto de um navegador para o outro.
3. **O que a tela mostra nunca decide.** Câmera, som, repetição e `m.local` são de cada máquina e não entram na conta.
4. **Escolher também é jogo.** No lobby os dois têm cursor, os dois veem o do outro, e o empate se resolve no par ou ímpar.
5. **Cair não estraga.** Queda de conexão espera, religa e continua; quem não volta deixa a vaga para a IA.

## 1. A partida

A mesma descrição de sempre (`app.startMatch(spec)`), com três campos a mais. Tudo é JSON, porque viaja na sala:

```js
{ ...spec, seed,
  campo: 'golzinho@rua',                    // 'modo@lugar' (data/campos.js); sem ele, o estádio
  regra: { gols: 5, tempo: 180, moral: true }, // só na quadra; 0 desliga. Empate no tempo: gol de ouro
  users: [{ team: 0, lock: null }, { team: 1, lock: null }], // sem ele, um humano no time 0
  local: 0,                                  // qual deles é o desta máquina: o único campo que difere entre as duas
  gente: [{ nome, cor }, { nome, cor }],     // só para a tela: a cor de cada um no anel, na seta e no nome
  hora: 'tarde',                             // da quadra (LUGARES.horas); sem ela, a primeira do lugar
  startRua: { time, moral: [0, 0], ouro },   // recomeça do meio (com startScore), como startMinute no estádio
  comemora: false }                          // o gol segue direto. Online é sempre false, porque muda a conta (sozinho vem ligada: ui/setup.js)
```

- **Um contra o outro**: `users` em times diferentes. **Em dupla**: os dois no time 0. **Carreira em dupla**: os dois no time 0, cada um com `lock: { slot }`.
- `m.step(SIM_DT, inp0, inp1)`: um comando por humano, na ordem de `users`.
- `m.vaiEmbora(n)`: o humano `n` largou; a vaga fica com a IA. As duas máquinas chamam no mesmo passo.

| Modo | | Campo | Gol | Beira | Goleiro |
|---|---|---|---|---|---|
| Futsal | 5x5 | 40 × 20 | 3 × 2 | linha | sim |
| Gaiola | 4x4 | 30 × 17 | 2,8 × 1,9 | grade | sim |
| Golzinho | 3x3 | 24 × 14 | 1,6 × 1 | muro | não |
| Dupla | 2x2 | 22 × 13 | 1,2 × 0,9 | muro | não |
| Mano a mano | 1x1 | 22 × 13 | 1,1 × 0,85 | muro | não |

Sem goleiro, o gol só vale chutado de dentro da **zona** (`campo.zona`, um risco pintado no chão). A **bola quente** enche com drible, caneta, roubada e tabela no muro; ligada (R3 ou F), dura 12 s, o chute sai mais forte e o próximo gol, de quem for, vale 2.

A **área** do goleiro é o "D" pintado: `area[0]` metros em volta da boca do gol (`naArea`, em `sim/campo.js`). Sem goleiro, quem levou o gol recomeça na frente do seu.

**Tela limpa**: jogando, nenhum botão aparece na tela, nunca; a lista mora em Opções, Controles. O gol não tem cartaz nem comemoração, a não ser que a opção "Comemoração do gol" esteja ligada (fora do online): sai o nome de quem marcou ao lado do placar, a repetição curta e a bola volta ao jogo.

Eventos da quadra: `wall { speed, x, y, z }`, `out` com `kind: 'longe'`, `ouro`, `lance { team, nome }` (o que encheu a Moral), `moral { team }`, `quente { team }`, `esfriou`, `wallpass`; o `goal` traz `vale`; a cobrança com o pé é `kind: 'kickin'`. `switch`, `ask` e `lockOut` trazem `user`: a tela só mostra os do humano local. Quem reage: `ui/hud-quadra.js`, `audio/quadra.js`, `render/brasa.js` (rastro e fogo da bola).

**Relatório** (`session.report()`): na quadra traz também `segundos` (bola rolando), cada lance traz `s` (o segundo dele) e o gol de bola quente, `vale: 2`. A nota tem a mesma escala do campo: os pesos saem de quanto o jogo deve durar e de quantos gols cada time deve fazer (`ritmo` do modo e `RATING.quadra`). Medido: média 6,7, vencedor 7,2, perdedor 6,2, melhor em campo 7,9.

O comando de cada humano leva também `semTroca`: a escolha dele de não trocar de jogador sozinho, que a conta das duas máquinas precisa saber.

## 2. O motor: o que já vale

- **Conta igual em qualquer máquina**: `src/core/mat.js` substitui `Math` em toda a simulação (seno, potência e raiz de navegador para navegador podem diferir no último bit). Em `src/sim` é proibido `Math.random`, `Date`, `**` e o `Math` global.
- **A ordem das contas importa**: `x * (GH / 2.44)` e `x * GH / 2.44` dão bits diferentes. Mudou código que o estádio também usa, compare com a versão de antes.
- **Nada do passo lê `m.local`**: seria a primeira diferença entre as duas.
- Medido: 11 contra 11 idêntico ao de antes das quadras em 9 de 9 partidas; duas máquinas simuladas, com o estado comparado a cada passo, sem diferença em todos os modos, como adversários, em dupla e com vaga fixa.
- Gols por partida de 4 minutos, IA contra IA: futsal 4 a 6, gaiola 7, golzinho 6. Em dupla e mano a mano saem muitos mais (roubou, o gol está vazio): o padrão deles é **primeiro a 7**.
- **Na quadra a finta é o jogo** (`config.js`, `RUA.finta`): erra menos, engana e protege mais, e só parte dos marcadores lê o drible inteiro; os outros não acertam a hora fraca dele. Quem passou sai embalado. No nível normal, com a finta pedida sem escolher a hora, passa em 42 a 54% das vezes e perde a bola em 20 a 28% (antes: 10 a 30% e 35 a 50%). O campo grande não mudou.
- **Sem goleiro, quem defende por último fica entre a bola e o gol** (`fechaOGol`), fecha a perna no caminho do chute (`fechaChute`, `tapaChute`: a bola espirra, não cola) e o marcador morde menos no mano a mano (`QUADRA_IA`). Quem leva a bola corre um pouco menos que quem persegue (`RUA.pique`). Entre iguais: um gol a cada 9 s no mano a mano, 12 na dupla, 17 no golzinho, 35 na gaiola e 45 no futsal.

## 3. Rede (`src/rede/`)

**Ligação** (`elo.js`): WebRTC com dois canais. O **certo** (confiável, em ordem, JSON) leva lobby, pausa e a descrição da partida; o **rápido** (sem ordem nem repetição) leva os comandos.

```js
E.estado      // 'ligando' | 'aberto' | 'caiu' | 'fechado'
E.onestado = (estado, { volta, novo }) => {}     // volta: já esteve aberto. novo: do outro lado a página recomeçou e não lembra de nada
E.ping        // { ida: ms de ida e volta, treme: ms }, medido o tempo todo     E.falhas: tentativas seguidas que não abriram
E.manda(obj)  · E.onmsg = (obj) => {}            // canal certo, JSON. manda devolve a cópia limpa, igual à que chega lá
E.comanda(bytes) · E.oncomando = (bytes) => {}   // canal rápido, Uint8Array de até 1 KB
E.fecha()
```

- **O elo é um só** do começo ao fim da sala: a conexão por baixo é refeita sem trocar o objeto. O que se manda no canal certo durante a queda espera e chega depois, uma vez só e em ordem. A exceção é `novo`: o que esperava era para a página que se foi, então quem ficou manda o estado inteiro de novo.
- **Queda**: 3 s de silêncio, ou na hora se o outro fechou a página. A conexão velha só é trocada quando a nova abre: um travamento longo do outro lado (montar a partida) volta sozinho.
- `fechado` quer dizer que o outro saiu de propósito. Na sala do dono, o mesmo elo volta a `ligando` quando outra pessoa entra.

`par({ ida, treme, perde })` (`tools/rede/par.js`) devolve dois elos ligados um no outro na mesma página, com a demora e a perda pedidas (e `derruba(ms)`, `religa({ novo })`, tempo simulado): é o que as bancadas usam. `tools/rede.html?teste` são duas salas de verdade na mesma página.

**Quem chama** (`salas.js`): o cliente das salas da seção 4. A ligação se monta sozinha quando o segundo entra.

```js
const R = new Salas()
await R.cria({ nome, jogador, senha, lista }) → Sala     await R.entra(codigo, { jogador, senha }) → Sala
await R.lista() → [{ codigo, nome, dono, resumo, trancada, gente }]
await R.volta() → Sala | null     // recarregou a página: a sala de antes (código e ficha em sessionStorage)
R.guardada() → codigo | null      // o dessa sala, sem perguntar ao servidor
R.segura()                        // recarreguei e ainda estou no título: dá sinal de vida pela vaga até alguém chamar volta()
R.convidado() → codigo | null     // do #sala=CODIGO no endereço
// erro: Error com .motivo (os da seção 4, e 'rede') e .message pronta para a tela
Sala = { codigo, nome, eu: 0 | 1, jogador, outro: { nome } | null, elo,      // eu: 0 é quem criou. jogador: o meu nome, já limpo
  estado: 'esperando' | 'ligando' | 'aberta' | 'caiu' | 'fechada', motivo,   // da fechada: 'sai' (fui eu), 'dono' (ele encerrou), 'sumiu'
  onestado,                                                                  // também quando muda quem está
  convite(), resumo(texto), sai() }                                          // resumo: o que aparece na lista; só o do dono vale
```

**Limpeza** (`limpa.js`): tudo que chega do outro lado passa por `limpa(obj)`; o elo já faz isso nos dois sentidos. Só tipos de JSON, sem `__proto__` e parentes, número finito, texto sem marcação (`< > & " '` e crase viram parecidos inofensivos) e tetos de tamanho e profundidade. O outro pode ser um desconhecido com um navegador mexido: a limpeza garante que é texto, não que faz sentido. **Quem usa confere** se o modo existe, se o placar é número, se a cor é cor.

A limpeza muda texto (o apóstrofo de um nome vira ’) e o texto entra na conta (o nome do time sorteia o elenco). Por isso quem manda a descrição da partida joga com a cópia que `E.manda` devolve, nunca com a original.

**Passo em comum** (`passo.js`): o passo `t` só roda com os dois comandos de `t` em mãos. O laço inteiro está no começo do arquivo.

```js
const P = new Passo({ elo, eu, partida })   // eu: 0 ou 1, a posição em m.users. partida: igual nos dois e outra a cada jogo (a semente serve)
P.quadro(agora)  // todo quadro (ms), mesmo com o jogo parado: reenvia o que falta confirmar
P.pronto()       // o comando do outro para o próximo passo chegou?   P.esperando: há quantos ms falta
P.grava(inp)     // uma vez por passo rodado, depois de pronto(): o comando de agora vale para daqui a P.atraso passos
P.tira()         // [inp0, inp1] do próximo passo, já arredondados    P.t: quantos já saíram
P.ritmo          // multiplica o tempo do quadro: 0,97 a 1,03; quem está adiantado anda mais devagar
P.confere(t, resumoDe(m))   // a cada 60 passos; diferente do outro: P.ondiverge(t)
P.fita()         // todos os comandos desde o começo, em JSON (vai por E.manda)
Passo.deFita(fita, { elo, eu })   // em quem voltou: while (P.refazendo) m.step(SIM_DT, ...P.tira()), e segue normal
P.segueSozinho() // o outro não volta: junto com m.vaiEmbora(n). Sem espera e sem atraso
P.fecha()
```

- **Atraso**: começa em `teto((ida e volta / 2 + treme) / 16,67) + 1` e vai de 2 a 12 passos. Cada lado ajusta o seu pelo que o outro conta: duas esperas em 3 s, sobe um; comando sobrando por 6 s, desce um. Tranco da própria máquina não conta. Subiu um, o último comando vale por dois (sem repetir o aperto do botão); desceu um, pula uma leitura sem aperto.
- **Pacote**: 28 bytes de cabeçalho e 9 por passo (os botões em 3 bytes; os 6 eixos em −127 a 127), sempre com todos os que o outro não confirmou, até 30: perder um pacote não para o jogo. Campo novo no comando (`IDLE_INPUT`) tem de entrar em `BOTOES`, no fim: o que não está lá não viaja.
- **O comando enviado é o que vale**: arredondado antes de usar, também em quem apertou. Comando que depende da câmera (`session.turnInput`) é virado antes de gravar.
- **Só leia o controle com `pronto()`**: ler e não gravar perde o aperto.
- **Pausa** é um dos botões (`inp.pausa`): os dois param depois do mesmo passo. A volta é combinada no canal certo, com contagem de 3. Se os dois apertaram quase juntos, a segunda pausa ainda está a caminho: ignore `pausa` nos primeiros 15 passos depois da volta (contando por `P.t`, igual nos dois).
- **Queda**: jogo parado, "Esperando fulano" e religação pela sala por até 60 s. Quem recarregou a página recebe a descrição da partida e a fita, e refaz a conta. Passou do tempo: seguir contra a IA ou encerrar.
- **Aba escondida** avisa o outro e pausa: o navegador deixa de rodar o jogo nela.
- **Se as contas divergirem** (não aconteceu em nenhuma medição), vale o placar e o relógio do dono da sala, com bola ao centro.
- Repetição do gol, entrada em campo e intervalo são de cada tela, com a partida parada: quem acaba primeiro espera, e só os dois juntos pulam.

Medido com duas partidas de verdade ligadas em tempo simulado, 60 s cada (mano a mano na rua, a 60 quadros por segundo e com 30 de um lado e 144 do outro; no futsal do ginásio, 80 e 150 ms deram o mesmo), com o estado comparado a cada 60 passos e nenhuma diferença:

| Ida e volta / tremor / perda | Atraso (passos) | Esperas por minuto | Tempo parado | Comandos de cada lado, sem o invólucro da rede |
|---|---|---|---|---|
| 20 ms / 5 / 0% | 3 | 4 a 6 | 0,1 a 0,2% | 3 KB/s |
| 80 / 20 / 2% | 5 a 6 | 0 a 5 | até 0,1% | 5 KB/s |
| 150 / 40 / 5% | 8 | 0 a 2 | até 0,1% | 7 KB/s |
| 250 / 80 / 10% | 12 | 0 a 4 | até 0,1% | 9 KB/s |

Cada espera dessas dura de 7 a 36 ms (um ou dois quadros).

## 4. Salas (`servidor/`)

`servidor/salas.js` é a regra inteira, em JavaScript puro: recebe um `Request` e devolve um `Response`. Três jeitos de rodar, com o mesmo arquivo: `tools/servidor.mjs` (neste PC, na memória), `netlify/functions/salas.mjs` e `api/index.js` (Vercel). O que muda é a **guarda** (`servidor/guardas/`: `memoria`, `blobs`, `redis`):

```js
criaSalas({ guarda, agora, sorteia, ice })   // → async (Request) => Response
guarda = { le(chave) → { valor, versao } | null, poe(chave, valor, { versao, vence }) → bool, apaga(chave) }
// poe só grava se ninguém mexeu desde a leitura (versao null: se não existe). Dois entrando juntos, um fica de fora
```

São duas espécies de chave: `sala/CODIGO`, com tudo da sala, e `indice`, com uma linha por sala. A lista é uma leitura só, e a sala morta é varrida quando o índice muda.

| Pedido | Corpo | Devolve |
|---|---|---|
| `POST /api/salas` | `{ nome, jogador, senha?, lista }` | `{ codigo, ficha, nome, jogador }` |
| `GET /api/salas` | | as que estão na lista: `[{ codigo, nome, dono, resumo, trancada, gente }]` |
| `POST /api/salas/:codigo/entra` | `{ jogador, senha? }` | `{ ficha, dono, nome, jogador, n }` |
| `POST /api/salas/:codigo/recado` | `{ tipo, dado }` | `{ n }` · tipos: `chama`, `oferta`, `resposta`, `gelo` |
| `GET /api/salas/:codigo/recados?desde=n` | | `{ recados: [{ n, tipo, dado }], gente: [nome, nome ou null], n }`, só os do outro |
| `POST /api/salas/:codigo/vivo` | `{ resumo?, juntos? }` | `{ gente, nome, eu, n }` |
| `POST /api/salas/:codigo/sai` | `{ talvez? }` | `{}` |
| `GET /api/ice` | | `{ iceServers }` |

Erro é `{ erro: motivo }`: `sumiu`, `cheia`, `senha`, `espere` (com `segundos`), `ficha`, `lotado`, `ocupado`, `grande`, `pedido`, `metodo`, `caminho`, `origem`, `falhou`.

- **Código**: cinco letras ou números, sem os que se confundem (0 e O, 1, I e L) e sem vogal, para não formar palavra. O convite é o endereço do jogo com `#sala=CODIGO`: depois do `#`, nada vai para o servidor.
- **Ficha**: segredo de quem entrou, sorteado pelo servidor, no cabeçalho `Authorization: Bearer`. Só ela lê e escreve os recados daquela sala. Guardada só como resumo SHA-256.
- **Senha** nunca é guardada: sal e PBKDF2. A tentativa conta antes da resposta; cinco erros por minuto e a sala pede para esperar, mesmo com a certa.
- **Nome** de sala e de jogador: até 16 letras, limpo no servidor e escrito na tela sempre como texto, nunca como HTML. Nada de e-mail ou conta. O endereço de internet de quem pede fica só na memória do processo, para o freio.
- **Tetos**: 200 salas, 60 na lista, 32 recados por sala, corpo de 24 KB, resumo de 48 letras; por endereço e por minuto, 12 salas criadas, 30 entradas e 60 listas.
- **Sinal de vida**: sala sem ele por 90 s some; o convidado que some perde só a vaga. Sai a cada 25 s; com a ligação aberta, a cada 40 s e só do dono, que responde pelos dois (`juntos`). Fechar a aba manda `sai` com `talvez`: 20 s para voltar, porque pode ser só a página recarregando.
- **Recados** só são lidos enquanto a ligação não está aberta: a cada 1,5 s esperando alguém (3 s depois do primeiro minuto) e a cada 0,6 s nos primeiros segundos com os dois na sala.
- **Dois limites a dizer na tela, sem rodeio**: em redes muito fechadas a ligação direta não abre sem um servidor de passagem (TURN, por variável de ambiente; `E.falhas` passando de 2 é o sinal); e, na ligação direta, cada navegador fica sabendo o endereço de internet do outro. Por isso sala aberta é para quem topa jogar com desconhecido; com amigo, código ou senha.
- **Neste PC**: `node tools/servidor.mjs [porta]` (5180) serve o jogo e as salas em `127.0.0.1`. Um servidor só de arquivos não tem as salas.

## 5. Lobby (`src/ui/screens/online/`, `src/ui/css/online.css`)

Papel de futebol (`contrato.md`, seção 1), com a quadra atrás e os dois personagens de pé nela. Telas (nomes no `flow`):

- `online` (criar, código, lista) → `online-cria`, `online-codigo`, `online-salas` → **`sala`** → partida → **`sala-placar`**, que volta à sala. `sala-volta` é a página recarregada procurando a ligação.
- `quadra` (jogo) → `quadra-lugar` → `quadra-jogo` (confronto) → `app.quadra.comeca` → `quadra-fim`: a mesma parede contra a IA, com a última escolha guardada em `futebol.quadra.v1`.
- **`sala-mesa`**: a mesa da carreira em dupla (seção 8). `telaDe(S)`, em `sala.js`, diz a tela de cada fase.
- `quadra-abre`, params `{ spec }`: o cartaz do confronto enquanto a quadra monta. Quem abre e fecha é o `main.js`.

Quem a pessoa é (nome, time, uniforme, personagem) fica em `futebol.online.v1` (`quem.js`); o time do coração vem de `data/clubes.js`. Os clientes das salas estão em `app.rede` (`Salas`), criado com as telas: quem recarregou a página tem a vaga guardada (`segura()`) enquanto está no título, menos quando chegou por um convite. Se mesmo assim a vaga se foi, `app.chegando()` entra de novo pelo código. No título, `app.convite()` diz o código do endereço `app.guardada()` o da sala de antes de recarregar, e `app.chegando()` leva à que houver.

### O estado e quem manda (`sessao.js`, `regras.js`)

O dono da sala guarda o estado e decide; o outro manda pedidos e recebe o estado inteiro a cada mudança. O pedido de quem entrou vale na hora na cópia dele e é refeito por cima do que chegar, até o dono dizer que ouviu.

```js
S = { fase: 'jogo' | 'quadra' | 'times' | 'pronto' | 'partida' | 'placar' | 'carreira' | 'mundo', juntos, modo, lugar, hora, regra: { gols, tempo, moral }, nivel,
      rival, rivalClube,                        // o time da IA, quando juntos: id, e o nome e as cores dele na máquina do dono
      gente: [{ nome, craque, time, uniforme: 'auto' | 'kit' | 'alt', clube, coracao, voto, pronto, gesto: { id, n },
                longe: null | 'personagem' | 'coracao' | 'carreira' }, null], // fora da mesa: criando, escolhendo o time do coração, ainda na carreira
      carreira,                                 // seção 8; null até alguém abrir a mesa
      conversa: [{ de, texto, n }],             // de: 0, 1, ou -1 (aviso da sala); as 20 últimas
      mexeu,                                    // alguém mudou a regra: trocar de jogo não a refaz
      semente, rodada, decisao: { n, tipo: 'igual' | 'livre' | 'sorte' | 'par', id, par, dedos: [a, b], vence },
      conta, noite: [vitórias, vitórias], ultimo: { placar, motivo, gols: [{ min, side, name, note }] }, n, ouvi }
```

| Recado | Quem manda | O que é |
|---|---|---|
| `{ l: 'v', v }` | os dois, antes de tudo, cada vez que a ligação abre | a versão do jogo. É o único que não pode mudar de formato |
| `{ l: 'S', S }` | dono | o estado inteiro |
| `{ l: 'q', k, q, v, S? }` | convidado | pedido número `k`: `voto`, `juntos`, `regra`, `hora`, `time`, `rival`, `pronto`, `volta`, `trocar`, `fala`, `gesto`; na mesa da carreira `mesa`, `carreira`, `longe`, `guardadas`; e `entra` (este leva a cópia de `S`, para o dono que recarregou) |
| `{ l: 'c', x, y, id }` | os dois | o pino, em fração da parede, até 20 vezes por segundo |
| `{ l: 'oi' }` | dono que recarregou | "como a sala estava?" |

- **Versão** (`src/rede/versao.js`): duas versões não fazem a mesma conta. Diferentes, a sala para (`s.velha`) e as duas telas dizem "Atualizem a página", com o botão que recarrega; a sala fica guardada e anda quando as duas forem iguais. A `volta` da partida leva a versão pelo mesmo motivo. Neste PC ela é sempre `'local'`; quem publica troca pelo commit (seção 9).
- `craque`: o personagem de cada um, ou `null`: joga com o capitão do time. `clube`: os dados do time de quem mudou o próprio clube. Tudo o que chega passa por `salaBoa`, `pessoaBoa` e `clubeBom` antes de valer.
- `juntos`: os dois vestem `gente[0].time`, e quem entrou escolhe o `rival`. No mano a mano não há `juntos`.
- Votos iguais: carimbo. Diferentes: par ou ímpar, com os dedos e o vencedor já em `decisao` (os dois veem o mesmo). `tanto` segue o voto do outro; dois `tanto`, sorteio. Com um só na sala, o voto dele vale. O tempo de cada decisão está em `DURA`.
- `placar`: `voto: 'revanche'` dos dois começa de novo; `trocar` volta para `jogo`.
- As abas da parede: *Um contra o outro*, *Contra a máquina* (`juntos`) e, com `app.dupla` presente, *Carreira* (fase `carreira`).
- Caiu: o lugar fica reservado e a contagem aparece na placa dele. Saiu: o lugar fica vago e o que já foi escolhido fica.
- Na hora de jogar, `app.online.comeca(sala, S)` (seção 7) nos dois lados; a sessão solta o canal antes e o retoma depois. Recado `{ j: 'volta' }` na `sala-volta` chama `app.online.volta`. Quem fechou a sala pela pausa volta para "Jogar online" sem aviso; se foi o outro, ou o sinal, a tela diz.

### Peças para as outras telas

- **`painel.js`**: `painelDaSala(sala, { S, sair })` → HTML (quem está, sinal, código, convite; `sair` é o rótulo do botão, sem ele não há), `atosDaSala(sala, flow, aoSair)` → atos para juntar ao `act`, `poePainel(raiz, sala)` a cada meio segundo para o sinal ao vivo, `abrePainel(flow, sala, { S: () => S, aoSair })` como diálogo, `abreConversa(flow, ses, { gestos })` a conversa da sala em qualquer fase (`gestos: false` onde não há boneco para fazê-los).
- **`fundo.js`**: `dupla(lugar, hora, [boneco, boneco], fora)` → `scene` (`fora`: a que distância do meio, em fração da tela), e `temaDoLugar(lugar, hora)` → `theme`. É o único lugar que sabe o que há atrás: para trocar a pintura pelo cenário 3D, mexa nele.
- **`arte/`**: `pintaModo(g, W, H, id)` e `pintaQuadra(g, W, H, { id, hora, bola, duelo, sobe })`; no `flow`, `print: { kind: 'quadra', id, hora, sobe }`. Há pintura do `estadio`, mas o voto só oferece as cinco quadras (`JOGOS`, em `regras.js`).

Teclado, controle e mouse em tudo; o código também se digita com o direcional. Bancada: `tools/lobby.html` (o cabeçalho diz como).

## 6. Cenário das quadras (`src/render/quadras/`)

A quadra entra na mesma cena da partida, no lugar do estádio: mesmos bonecos, bola, sombras de contato, luzes e efeitos.

```js
const Q = await stage.usaCampo(campo, hora)  // monta aos poucos (de 15 a 45 fatias) e troca quando está pronta; ESTADIO volta tudo e devolve null
stage.campo()                                // o campo em uso · stage.quadra() a quadra em uso, ou null no estádio
stage.setTimeOfDay('noite')                  // com quadra em uso troca a hora dela, sem montar de novo; a do estádio fica guardada
stage.quadra()?.placar(a, b, texto)          // o placar do lugar: painel do ginásio, giz no portão da rua e no quadro do terrão, plaquinhas da laje, letreiro do viaduto (texto curto e opcional no meio)
stage.quadra().ouve = (nome, dado) => {}     // opcional: o que passa em volta. Hoje só 'onibus' { x, forca }, no viaduto, quando ele chega perto (para um som)
Q = { campo, hora, horas, group,             // horas: as do lugar · group: tudo marcado com tagEnv, senão vira "boneco" para a luz
  luz,                                       // no formato de TIMES (env/times.js), mais lampadas e focos
  area,                                      // o que a sombra cobre: { x0, x1, z0, z1, alto, dist, folga } (env/light.js, usaArea)
  nets, turf, crowd,                         // no lugar dos do estádio, mesma interface; stage troca e leva junto turf.heard e as camisas
  placar(a, b, texto), poeHora(hora), setQuality(q), view(renderer, camera), dispose(),
  medidas }                                  // { fatias, pior (ms) } da montagem
```

Quem chama pede de novo quando quiser: vale o último pedido, o anterior para no meio e solta o que fez. A quadra que sai devolve a memória; ficam guardadas só as matérias do chão e das paredes e as poses da torcida, feitas uma vez.

- **Medidas**: linhas, gol, muro e zona saem de `campo` (`campos.js`), nunca escritas à mão. O mesmo lugar recebe todos os seus modos; o Terrão, também o campo de 105 × 68 (áreas retas, meia-lua e a sombra do estádio).
- **Onde a bola bate** (modos de parede): a face do muro lateral fica em |z| = `halfWidth` e a do fundo em |x| = `halfLength`, menos na boca do gol (|z| < `goalHalfWidth`, y < `goalHeight`); o gol fica atrás dessa face, com `goalDepth`. Em cima há uma rede a 6 m. Nos de linha, a tela que segura a bola fica 2,4 m depois da lateral e 2,8 m depois do fundo.
- **`crowd.event(e)`** com `wall { speed, x, y, z }`: a parede treme, solta pó e fica com a marca da bola; acima dela a tela ondula. `post`, `save`, `moral` e `quente` mexem com quem assiste; o gol é `crowd.celebrate(time)`.
- **`turf`** é o `Solo` (`solo.js`): lê os pés pela mesma classe do gramado (`Pisada`, em `env/turf.js`), chama `heard(tipo, p, x, z, força)` e risca o taco, levanta pó no asfalto e na terra. `clear()` limpa.
- **Luzes** da cena são sempre as mesmas (céu, uma com sombra, duas sem): luz a mais recompila o material dos bonecos. Lâmpada de lugar é número (`lampadas`, até quatro): clareia chão, parede e gente por perto na conta de `luz.js`, sem criar luz.
- **Nada entre a câmera e a quadra**: ela olha de +z, de cima (uns 33 graus), e a da repetição fica em z = meia largura + 1,6, a 2,7 m do chão. Entre a linha de cá e 3 m para fora, nada mais alto que um banco. O muro da frente é um degrau; a face de dentro existe só para quem olha da quadra, e a tela dali só aparece onde a bola bate.
- A câmera da partida não vê o céu: quem conta a história é o muro do fundo (até uns 5,5 m) e o chão de cá (até 4 m).

### Um lugar novo

Um arquivo em `lugares/<id>.js`, com o id de `campos.js`. É baixado só quando alguém vai jogar nele; crie o arquivo antes de pôr o id em algum modo. Os cinco estão prontos: `rua.js`, `ginasio.js`, `laje.js`, `terrao.js` (nos modos pequenos e no campo de 105 × 68) e `viaduto.js`; as pinturas de cada um ficam em `pinturas/<id>.js`.

```js
export default {
  horas: { tarde: luz, noite: luz },      // ou (campo) => isso; parta de FORA (lugares/comum.js) ou de luz('night', {...})
  piso: { a, b, linha, zona, gastoL },    // a receita do chão (piso.js), ou (K) => isso; remendos: piche no asfalto, poça seca na terra, umidade no cimento; pintura, casca (quanto dela soltou) e junta no cimento; velhas e reflexo no taco
  muro: { fundo, frente, lado },          // altura do que é sólido em cada lado
  tela: { cor, malha, fio, alfa, ate, amassa }, // a rede de cima, ou (C) => isso; amassa: barriga fixa no alambrado velho · marcaBola: cor da marca no muro
  area: (C) => [x0, z0, x1, z1],          // até onde vai o chão
  async monta(K) { ... },                 // põe tudo no lugar; entre uma parte e outra, await K.pausa()
  // se quiser: sala(C) o salão que o taco reflete · cerca(C) telas nos modos de linha · ferro(K) material das traves
  //            hora(h, K), placar(a, b, texto, K), evento(e, K), anda(dt, K)
};
```

`K` traz as medidas (`C, HL, HW, GHW, GH, GD, parede`) e as ferramentas, cada uma num desenho só: `K.o` (`obra.js`: caixa, tubo, torno, muro, com catorze matérias), `K.cartaz(nome, w, h, desenha)` (mural, placa e faixa em canvas), `K.folhas` (árvore, vaso, varal, roupa), `K.brilhos` (halo e facho), `K.gente.poe(...)` (torcida em 3D) e `K.R` (sorteio fixo). Para o que se mexe: `K.movel((o, brilhos) => { ... })` devolve um grupo que `anda(dt, K)` leva de um lado para o outro (carro, ônibus; não faz sombra), `K.solo.sopra(...)` levanta poeira, `K.piso` são os números do chão, `K.U.uRonco` faz a grade tremer por igual e `K.avisa(nome, dado)` chama `Q.ouve`. `K.o.parte`: `firme` faz sombra, `raso` não faz, `dentro` só aparece com a câmera entre as paredes (forro, casas de cá), `casca` só serve para barrar o sol. Quanto do céu cada ponto vê é medido sozinho no fim da montagem. `comum.js` tem casa com vãos, casa ao longe, prédio de janela acesa, telhado, caixa-d'água, antena, cadeira, vaso, mangueira, barranco, bicicleta, banco de tábua, carro, trave de tinta gasta e horizonte pintado. Exemplos completos: `rua.js` (ao ar livre), `ginasio.js` (fechado) e `viaduto.js` (com trânsito).

### Conferir

`tools/quadras.html?teste&campo=golzinho@rua&hora=tarde` abre a partida sozinha; no console, `B.troca('mano@ginasio', 'noite')`, `B.hora('tarde')`, `B.anda(5)`, `B.vista('tv' | 'perto' | 'gol' | 'apresenta')`, `B.custo()`, `B.memoria()`.

### Custo medido (28/12, 1520 × 930, RX 9070 XT, partida inteira com bonecos, ms de placa por quadro)

| | baixa | média | alta | desenhos |
|---|---|---|---|---|
| Estádio, 11 contra 11 | 0,40 | 0,58 | 0,69 | 106 |
| Rua de Cima, golzinho | 0,47 | 0,61 | 0,72 | 74 |
| Ginásio, futsal | 0,42 | 0,56 | 0,58 | 72 |
| Laje, golzinho (noite) | 0,53 | 0,66 | 0,74 | 83 |
| Terrão, golzinho | 0,47 | 0,63 | 0,74 | 69 |
| Viaduto, golzinho (noite) | 0,46 | 0,60 | 0,67 | 79 |
| Viaduto, futsal (noite) | 0,37 | 0,51 | 0,60 | 74 |
| Terrão, 11 contra 11 | 0,52 | 0,67 | 0,80 | 82 |

Medido em duas levas seguidas, com outros testes no computador: o número muda com o relógio da placa (a mesma Rua já deu de 0,40 a 0,74), então só vale comparar dentro da mesma leva.

Montar leva de 1,4 a 1,9 s na primeira vez (faz as matérias e as poses da torcida) e de 0,2 a 0,6 s nas seguintes. A fatia mais longa passa dos 8 ms: 13 a 21 ms depois da primeira, até uns 75 ms na primeira; por isso a troca é feita com o cartaz na tela. Dez trocas seguidas devolvem a memória ao mesmo número. O mapa de sombra da quadra tem metade do lado do mapa do estádio, e a torcida tem três malhas: a fina só perto da câmera (menos ainda na média e na baixa) e a mínima a mais de 36 m.

## 7. Ligar tudo na partida

Quadra contra a IA: `await app.quadra.comeca(E)` → `{ placar, report, motivo: 'fim' | 'saiu' }`. Online: `await app.online.comeca(sala, S)` → `{ placar: [time 0, time 1], report, motivo: 'fim' | 'saiu' | 'caiu' }`, e `app.online.volta(sala, recado)` para quem recarregou a página no meio. As duas descrevem a partida por `descreve(S, semente)` (`src/app/quadra.js`).

`src/app/online.js` conduz a partida a dois, do cartaz ao placar:

- **Pela rede vai só a escolha** (`S`), a semente e, se recomeça do meio, de onde. Cada máquina confere o que chegou (`regras.js`, `salaBoa`) e descreve a partida por conta própria: nada do que o outro manda vira time, camisa ou texto direto. Uma `receita { confere, descreve }` serve a outros jogos (a carreira).
- **Começo**: a bola só rola com o campo de pé nas duas. Quem fica pronto antes vê "Esperando".
- **Cada passo** pede `P.pronto()`. Parou: aviso em 0,35 s, tela "Esperando" em 1,8 s, e em 20 s dá para seguir contra a máquina.
- **Pausa** é um botão do comando: as duas param no mesmo passo e voltam quando os dois quiserem, com contagem de 3. A pausa mostra a sala (quem quer voltar, ligação, código e convite). Um que quer voltar e o outro sumido por 30 s: volta.
- **Entrada em campo e repetição do gol**: só pulam se os dois pularem; a faixa diz quem já quer.
- **Aba escondida**: o comando de pausa sai na hora, e os últimos comandos continuam chegando.
- **Contas diferentes** (não deve acontecer): recomeça do placar e do relógio do dono, com saída de bola.
- **Saiu**: quem ficou escolhe entre seguir contra a máquina e encerrar.
- **Quem recarregou a página** pergunta pela sala, e quem ficou responde com `volta`: a escolha (`S`), a semente, de onde a partida partiu, a fita dos comandos e `sala`, o estado do lobby, quando `S` não é ele (na carreira, `S` é a partida). Refeita a conta, `conta` põe os dois na contagem de 3. Se quem ficou já seguiu sozinho, a resposta é `sem`: a sala fica guardada e volta quando a partida acabar, e ela conta para os dois.

`main.js` pergunta a ele a cada quadro; `session.js` recebe um comando por humano. Bancada: `tools/dupla.html` abre dois jogos na mesma página, com rede e tempo de mentira (`D.abre({ ida, treme, perde })`, `D.comeca()`, `D.passa(ms)`, `D.recarrega(1)`). Medido nela com 80 ms, 2% de perda: começo, pausa, queda de 5 s, página recarregada, saída e fim, com o mesmo estado nas duas em todas as conferências.

## 8. Carreira em dupla

Os dois no mesmo clube, cada um com o seu personagem, casa, dinheiro, celular e história. O mundo é um só: mesma tabela, mesmo elenco, mesma semana.

### Regras

| Situação | O que acontece |
|---|---|
| Vida de cada um (cidade, loja, casa, celular, treino, cena, acontecimento) | Cada um faz a sua, ao mesmo tempo, sem esperar o outro |
| Seguir a semana | Cada um diz que terminou, e pode voltar atrás enquanto o outro não disse. Com os dois prontos, a semana anda |
| Jogo do clube, da seleção e do bairro | Uma parada só, dos dois. Só começa com os dois de acordo no jeito (jogar, acompanhar, só o resultado): a tela combina por voto, e o motor só recusa resolver com o outro fora |
| Escalação | **Quem é da dupla entra junto.** Vale o melhor dos dois casos: um titular põe os dois de titular; os dois no banco entram no mesmo minuto. Machucado, suspenso ou fora da lista assiste. Se os dois sobrarem no banco sem entrar, o jogo só se simula |
| Proposta de clube | **Em pacote.** O clube quer os dois; cada um negocia o seu salário; assinam juntos. Empréstimo não existe em dupla |
| Contrato no fim | O clube atual sempre renova com quem é da dupla |
| Entrosamento | De 0 a 100, só da dupla. Sobe com jogo junto, passe de um para gol do outro e programa feito junto. Rende confiança, seguidor e manchete |
| Rua | Um mural para os dois: o que um marca aparece para o outro, e os dois jogam os mesmos jogos. O foco do treino é de cada um. As anotações do olheiro somam. Jogar a semana e pedir só o resultado são dois acordos diferentes |
| Um ausente | A dupla anda com os dois. Quem quiser adiantar leva uma **cópia só sua**, que vira carreira de um jogador; a da dupla fica como estava |
| Um parou de jogar bola | O mundo da dupla para; o outro segue na cópia dele (`separa`), do mesmo ponto |
| Chamar alguém para uma carreira que já existe | Da página da semana ou do mural. Quem chama fica exatamente como estava; quem chega começa a vida do zero, com contrato no mesmo clube (no nível do banco de lá) ou no mesmo mural |

### Mundo e vistas (`src/career/duo.js`)

```js
M = { ...tudo que é comum em c, queue, gente: [{ me, rng, scenes, over }, { … }], duo: { id, n, i, entrosa, jogos, passes: [,], clubes, … } }
vista(D, i)      // D = { M }. Tem a forma de c: me, rng, over e options.scenes são da pessoa i; o resto é de M, para ler e gravar
```

- As funções da carreira continuam recebendo `c`. Na carreira de um, `c` é o objeto de sempre, e **o resultado é idêntico ao de antes, bit a bit**. Na de dois, o que é do mundo roda uma vez com `M`, e o que é da pessoa roda uma vez para cada vista: `cada(c, f)`. Comparar com o personagem é `ehGente(c, id)`.
- **Fila**: a de `M` é a comum. O trecho pessoal é um item dela com duas filas, `{ cada: [fila0, fila1] }`; a vista enxerga a sua como se fosse a da carreira. Quem termina primeiro fica na parada `espera`. Com os dois nela, o trecho sai e a fila comum anda.
- **Parada dos dois que se escolhe** (proposta, mural, placar): a primeira escolha fica guardada na parada (`quer`), e quem escolheu passa a `espera`. O outro vê a parada com `dele`, o que já foi escolhido. Escolheu diferente: a vez volta a quem tinha escolhido.
- Sorteio: cada pessoa tem o seu, e o mundo o dele. A escolha de um não muda a sorte do outro.
- A vista não vira JSON (`JSON.stringify` nela lança erro): quem salva é `saveCareer(P.c, vaga)`, que grava `M` e, no índice da vaga, qual dos dois joga aqui (`eu`) e os pedidos ainda sem número (`pend`).
- `K.separa(P.c)` devolve a carreira de um jogador de quem pede, numa cópia. `K.chama(c, jogador)` faz o caminho contrário: devolve o `M` da dupla, e a carreira de um fica como estava; `K.podeChamar(c)` diz se dá agora, `{ ok, motivo }`.
- `M.duo.clubes` leva os clubes que a pessoa 0 editou, sem imagem: valem nas duas máquinas enquanto a `Parceria` está aberta, e `fecha()` devolve os de cada um.

### Ordens (`src/career/parceria.js`)

As duas máquinas têm o mundo inteiro e fazem a mesma conta. Só a escolha viaja:

```js
P = new Parceria({ elo, eu, M, pend }) // eu: qual pessoa da carreira se joga aqui; a 0 numera as ordens. M: null recebe o do outro
P.c · P.dele                           // a minha vista e a do outro (só para ler). null até o mundo chegar; depois são sempre as mesmas
P.estado · P.onestado(estado)          // 'ligando' | 'junto' | 'caiu' | 'outra' (o outro tem outra carreira, ou outra versão) | 'fechada'
P.onmuda = (ordem, saida) => {}        // o mundo mudou pelo outro. ordem: { n, quem, f, a }, ou null: o estado inteiro foi trocado.
                                       // saida: o que a ordem devolveu para mim, se a parada era dos dois. A minha não passa aqui
P.diz({ onde, … }) · P.presenca · P.onpresenca()   // onde o outro está; não entra no estado
P.vota(assunto, valor) · P.votos[assunto] = [meu, dele] · P.onvoto(assunto)   // valor null tira o voto
P.onacordo = (assunto, valor) => {}    // os dois votaram igual: chega uma vez em cada máquina
P.solta() · P.prende()                 // larga e pega o elo: a partida usa o mesmo canal
P.fecha()                              // larga tudo e avisa o outro, que passa a 'caiu' na hora
```

- **As telas não mudam a chamada**: `K.buy(run.c, id)` com `run.c = P.c` passa pela parceria e devolve o resultado na hora.
- A pessoa 0 numera, tenha ou não aberto a sala. O convidado (a pessoa 1) faz na hora e pede; se a ordem do dono trouxe outra coisa no meio, volta ao último estado certo e refaz as suas por cima.
- Só entra ordem da lista `ACOES`, com os argumentos conferidos. Cada ordem leva um resumo do estado (da pessoa, ou do mundo inteiro quando ele andou): diferente, o convidado recebe o estado inteiro do dono.
- **Sem o outro** (`estado` diferente de `'junto'`) cada um continua a sua semana, e o que fez entra na volta. Só `simulateMatch`, `resolveSemana` e `autoStep` são recusadas. `applyMatch` vale: a partida que os dois jogaram conta mesmo que um tenha caído no apito, e o relatório repetido devolve o mesmo resultado.
- O elo tem um ouvinte por vez. Antes da partida, `P.solta()`; depois dela, `P.prende()`: o que o outro fez nesse meio tempo é pedido e entra na ordem.
- **Voltar depois de cair**: o convidado diz a última ordem que tem; recebe as que faltam ou o estado inteiro, comprimido. Quem recarregou a página não sabe de quem foi essa ordem: manda os resumos do mundo que abriu, um por pessoa (`s`), e recebe as ordens do mesmo jeito. Só pelas ordens a súmula do jogo aparece para quem saiu dele.
- As duas máquinas salvam `M`. Na volta vale a mais adiantada; empate, a do dono.

### Da sala para a carreira

A carreira em dupla começa e continua por uma sala, como a partida (`src/ui/screens/online/carreira.js`). Duas fases a mais em `S` (seção 5):

- **`carreira`**: a mesa com as duas fichas. Chega-se por ela pela terceira aba da parede (*Um contra o outro*, *Contra a máquina*, *Carreira*), ou já nela quando a sala nasce de uma vaga da carreira: `abreCarreira(flow, app, vaga)` (de `online/index.js`), com a linha de `K.listSaves()` ou `null` para uma nova. Quem sai dessa sala volta para as vagas.
- **`mundo`**: os dois estão na carreira. A sala continua viva por baixo (código, convite, conversa) e volta para `carreira` quando os dois saem dela.

```js
S.carreira = null | {
  qual: 'nova' | id,                         // id: M.duo.id de uma guardada, um inteiro de 32 bits
  comeco: 'rua' | 'peneira', difficulty, duration, // só da nova
  guardadas: [{ id, n, tem: [bool, bool], pessoa: [0, 1], nomes, looks, pos, numeros, pes, alturas, clubId, clubName, ano, semana, onde, parou }],
}                                            // tem e pessoa: por lugar da sala. pessoa: qual das duas da carreira cada um é.
                                             // nomes, looks, pos, numeros, pes, alturas: um par, por pessoa da carreira
```

- Cada máquina conta as carreiras em dupla que tem (`minhasGuardadas()`, pedido `guardadas`), e o dono junta as duas listas pelo `id`. De cada linha de `K.listSaves()` ela lê `dupla`, `id`, `n`, `eu` (0 ou 1: qual pessoa é a desta máquina) e, além do resumo de sempre (que é o da pessoa daqui), `ele`: `{ name, look, pos, number, foot, height }` da outra. `over` vira `parou`; `weekLabel`, `onde`. Basta um ter: o outro recebe o mundo inteiro ao entrar. Se os dois se dizem a mesma pessoa, vale quem tem a mais adiantada, e o outro fica com a que sobrou.
- **Quem é quem não depende de quem abriu a sala**: `pessoa` diz qual personagem é de cada lugar, e é esse o `eu` da `Parceria`.
- **Na mesa** qualquer um muda a folha do meio, e as assinaturas caem. Cada um assina a sua ficha (`pronto`); na nova, só quem tem personagem. Com as duas assinadas corre `S.conta` (`FECHO`, em `sessao.js`), que qualquer um segura.
- Numa nova, a pessoa 0 é o dono da sala, e o `id` dela é `S.semente`. Na volta para a mesa é ela que fica escolhida, e a sala ganha outra semente.
- Com os dois prontos, `S.fase = 'mundo'` e cada máquina chama `app.dupla.entra(ses)`. Ela devolve quando a pessoa sai da carreira: `'sala'` (volta para a mesa) ou `'saiu'`. Quem volta primeiro espera na mesa, com o outro marcado como "Ainda na carreira" (`longe`).
- **Dentro de `entra`** o elo, `sala.onestado`, `ses.onmuda` e `ses.onligacao` são de `app.dupla`: ela entrega os recados `l` a `ses.chega(m)` e as mudanças da sala a `ses.ligacao(estado)`, e a conversa e os gestos seguem (`ses.pede('fala', texto)`, `ses.S.conversa`). Na volta a sala retoma tudo sozinha.
- **Chamar alguém** (`run.chama()`, na página da semana e no mural de uma carreira de um): salva, abre a sala já na mesa, e a carreira entra na lista como mais uma guardada, com `chama: true`. A pessoa 0 é quem chamou; a 1 traz o personagem dela (`trazPersonagem`), e ao assinar `K.chama` monta a dupla numa vaga nova.
- **O que vem escolhido na mesa**: a carreira que os dois já têm juntos. Assim que alguém mexe (`escolheu`), vale o que se escolheu.
- Recarregou a página no meio: a sala volta por `app.guardada()`, `S.fase` diz `mundo`, e `entra` abre a carreira da vaga que tem o mesmo `id`; a `Parceria` pede o que faltou. O outro foi embora: quem ficou segue em `mundo`, e quem entrar com o código cai direto nela.

### Partida

`K.matchSpec(P.c)` devolve a mesma partida nas duas, no estádio, na quadra e na rua, com `users: [{ team: 0, lock }, { team: 0, lock }]` (na ordem das pessoas) e `gente: [{ nome }, { nome }]` no lugar de `lock`. Quem não joga vai com `lock: null` e `fora: 'lesionado' | 'suspenso' | 'convocado' | 'reserva'`, e assiste (`convocado`: a seleção chamou só o outro). `null`: ninguém da dupla entra, só dá para simular. Ela roda por `app.online.comeca(sala, S, receita)`; o relatório do fim vira a ordem `applyMatch`. Quem recarrega no meio volta para dentro da partida, e não para a página da semana.

### Mapa e programas juntos

- Presença: `{ onde: 'lugar:kart' | 'loja:carro' | 'celular' | 'cena' | 'jogo:kart' | 'espera', folgas, pronto }`. O mapa da cidade mostra o rosto do outro no lugar onde ele está, com **Ir junto** e **Chamar**.
- Programa junto (`K.junto(P.c, id, modo)`) é uma ordem só, que vale para os dois. A tela pede o acordo antes (`P.vota`), e só um lado chama, o da pessoa 0: cada um paga a sua folga e o seu custo. Nos jogos (kart, altinha, baliza) os dois jogam na mesma cena, com `Passo` (seção 3) no lugar do relógio.

### Jogos da cidade a dois (`src/jogos/dupla.js`)

Kart, volta de recorde, altinha e baliza, com os dois na mesma cena. Um condutor só (`Dupla`) cuida do começo combinado, da contagem, da espera, da pausa, da queda, da página recarregada e da saída de um; os prazos e o "quando os dois quiserem" estão em `src/rede/trato.js`.

```js
run.jogoADois = (s) => dupla | null      // s: a parada do jogo ({ jogo, ato, … }). Sem isto, ou com null, o jogo é de uma pessoa, como sempre
dupla = { elo, eu, gente: [{ nome, cor, look, height, numero }, { … }], semente }   // igual nas duas, menos elo e eu

placar.junto                             // vai no resultado de sempre (K.playGame), que ignora o que não conhece
  corrida  { nome, sozinho, pos, melhor, frente }        // do outro; frente: cheguei na frente dele
  recorde  { nome, sozinho, melhor, frente }             // melhor em centésimos
  altinha  { nome, sozinho, sequencia, meus, dele }      // a sequência é dos dois; meus e dele: toques de cada um na última rodada
  baliza   { nome, sozinho, minha, dele }                // cada uma { ok, toques, manobras } ou null; o placar traz a melhor
```

- `semente` muda a cada jogo: ela numera os recados e decide todo sorteio. `sozinho`: o outro saiu no meio. O kart dele passa para a máquina; na altinha e na baliza, quem ficou segue sem ele.
- O `elo` fica com o condutor durante o jogo. O que não é recado do jogo passa para quem o ouvia antes, que o recebe de volta no fim.
- **Toque da altinha**: o comando leva a hora em que a pessoa apertou na tela dela, e a conta julga por essa hora, igual nas duas máquinas; a bola só cai quando já se sabe que não houve aperto.
  Cada tela mostra uma cópia da roda adiantada pelos próprios apertos, então o acerto aparece na hora, com qualquer demora da rede.
- **Baliza**: um dirige vendo de perto, sem mapa e sem instrutor; o outro vê de cima, ouve o instrutor e manda cinco sinais (*vem, para, esquerda, direita, agora*), que o boneco faz na calçada. Depois trocam, e vale a melhor.
- Durante o jogo não aparece tecla nenhuma: elas só estão no cartaz, antes de começar. Na altinha, cada parte do corpo é um desenho com a sua cor. O fim é um aviso curto e o papel, sem comemoração.

Conferir: `node tools/jogos-dupla.mjs` (só a conta, todas as redes, uns 6 s) e `tools/jogos-dupla.html` (as duas telas na mesma página). `dif` é sempre zero.

## 9. Publicar

Sem etapa de montagem: `npm run publica` só copia `index.html`, `src/` e `assets/` para `publicar/` e escreve o commit em `publicar/src/rede/versao.js` (a versão que a sala compara, seção 5); é essa pasta que vai ao ar. `docs/`, `tools/`, `estavel/`, `modelos/` e `.claude/` ficam de fora. No Netlify as salas ficam no Netlify Blobs; na Vercel, num Redis por HTTP. Conta e entrada no site de hospedagem são do dono do projeto. Nenhuma chave no repositório: só variável de ambiente.

**Ainda não foi publicado em nenhum dos dois.** O formato das funções e das configurações foi conferido na documentação de cada um em 27 de dezembro, e as duas funções rodaram neste PC contra guardas de mentira. A primeira publicação é o teste que falta.

**Antes, nos dois**: o projeto precisa estar num repositório do GitHub (pode ser privado) com tudo que o jogo usa já gravado (commit) e enviado (push).

**No Netlify** (o mais curto: não precisa de banco)

1. Entre em `app.netlify.com` com a conta do GitHub.
2. Adicione um projeto novo importando um repositório que já existe, e escolha este.
3. Não mude nada na tela de montagem: o `netlify.toml` já diz tudo. Mande publicar (*Deploy*).
4. No fim aparece o endereço `https://….netlify.app`. O nome se troca nas configurações do projeto.
5. Confira: abra `…/api/ice` (tem de aparecer `iceServers`); depois crie uma sala e entre nela de outro aparelho, de preferência o celular fora do Wi-Fi.

**Na Vercel**

1. Entre em `vercel.com` com a conta do GitHub, crie um projeto novo e importe o repositório. Deixe tudo como está e mande publicar (*Deploy*). O jogo abre, mas as salas ainda não.
2. No projeto, em *Storage*, crie um banco *Upstash* (Redis) no plano gratuito e ligue ao projeto. O jogo procura as variáveis `KV_REST_API_URL` e `KV_REST_API_TOKEN`, ou `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN`: veja em *Settings*, *Environment Variables*, se um dos pares apareceu.
3. Publique de novo (*Redeploy*): a variável só vale na publicação seguinte.
4. Confira como no Netlify.

Daí em diante, cada push na `main` publica sozinho.

**O que já foi jogado neste PC** não aparece no endereço novo, porque o navegador guarda por endereço. No jogo daqui, *Opções*, *Arquivo*, *Guardar tudo num arquivo*; no site, a mesma aba, *Trazer de um arquivo*.

**TURN (opcional)**: para quem está em rede fechada, contrate um servidor de passagem e crie as variáveis `TURN_URLS` (`turn:endereço:3478,turns:endereço:5349`) e `TURN_SEGREDO` (credencial por tempo, no jeito do coturn) ou `TURN_USUARIO` e `TURN_SENHA`. Depois, publique de novo.

**Quanto cabe de graça** (planos lidos em 27 de dezembro; as contas são estimativa, confira antes de divulgar). Uma sala de 40 minutos, com 3 de espera, faz perto de 170 pedidos. Quem abre o jogo pela primeira vez baixa uns 8 MB em 360 arquivos.

| | Por mês | O que acaba primeiro |
|---|---|---|
| Netlify | 300 créditos: 20 por GB, 2 por 10 mil pedidos, 10 por GB-hora, **15 por publicação** | Uns 1.200 visitantes novos com uma publicação; cada publicação a mais tira uns 60. Acabou, o site sai do ar até o mês seguinte |
| Vercel (Hobby, só para uso não comercial) | 1 milhão de pedidos, 100 GB | Uns 2.700 acessos ao jogo |
| Upstash | 500 mil comandos | Umas 1.300 salas |

A documentação do Netlify que lemos não diz se o Blobs gasta crédito à parte: veja no painel depois dos primeiros dias.

## 10. Onde está cada parte

| Parte | Arquivos | Como conferir |
|---|---|---|
| Motor e quadras | `src/sim/**`, `src/data/campos.js`, `src/core/mat.js` | `tools/validate.html`; a mesma partida duas vezes, com o estado comparado a cada passo |
| Cenário | `src/render/quadras/**`, `src/render/stage.js`, `src/render/env/**` | `tools/quadras.html` |
| Rede | `src/rede/**` | `tools/rede.html`, `tools/rede/par.js` |
| Salas | `servidor/**`, `api/`, `netlify/`, `netlify.toml`, `vercel.json` | `tools/servidor.mjs` e dois navegadores |
| Lobby e mesa da carreira | `src/ui/screens/online/**`, `src/ui/css/online.css` | `tools/lobby.html` |
| Partida a dois | `src/app/{online,quadra,session,entrance}.js`, `src/main.js`, `src/ui/junto.js`, `src/ui/screens/match.js` | `tools/dupla.html` |
| Carreira em dupla | `src/career/{duo,parceria}.js`, `src/ui/screens/carreira/dupla/**`, `src/ui/css/dupla.css` | duas carreiras ligadas por `tools/rede/par.js` |
| Jogos da cidade a dois | `src/jogos/dupla.js`, `src/rede/trato.js` | `tools/jogos-dupla.html` |

Teste pesado no navegador, um por vez e sempre em segundo plano. Regras de trabalho: seção 4 do `contrato.md`.
