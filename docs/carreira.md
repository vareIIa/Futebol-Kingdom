# Carreira: guia para quem monta as telas

O motor fica em `src/career/` e não conhece tela, DOM nem three.js. Tudo que a tela usa sai de **`src/career/index.js`**; não importe dos outros arquivos.

```js
import * as K from '../career/index.js';
const c = K.newCareer({ mode: 'player', player });   // c = a carreira: um objeto JSON
K.now(c);                                            // o que mostrar agora
```

Três regras:

1. **`c` é a carreira inteira**, e só muda pelas funções daqui. Leia pelas consultas (`now`, `hub`, `squad`...), que devolvem cópias prontas para desenhar. Consultar não muda nada nem gasta sorteio: chame à vontade.
2. **As funções de ação mudam `c` na hora** e devolvem `{ ok, message }` ou `{ status, message }`. A `message` já vem escrita para mostrar ao jogador.
3. **Não há sorteio fora de `c`.** A mesma carreira com as mesmas escolhas dá o mesmo resultado.

Em `tools/carreira.html?teste&texto` dá para jogar uma carreira em texto e ver tudo isto funcionando (`&modo=tecnico`, `&semente=7`).

---

## 1. O ciclo: paradas

A carreira anda de **parada** em parada. `now(c)` diz qual é a atual; a tela mostra e chama a função que a resolve; aí `now(c)` já é a próxima. Treino, jogos dos outros, contas, propostas e virada do ano acontecem sozinhos entre uma parada e outra.

```
na rua:   scene → [ scene? → mural → rua-jogo × (0 a 3) → placar → offers? ] × (até 16) → scene → tryout → offers → a linha de baixo
jogador:  scene → tryout → offers → [ callup? → week → scene ou event? → match (qua)? → match (dom)? → offer? ] × 28 → season → retire? → offers? → próximo ano
técnico:                    [ week → event? → match (qua)? → match (dom)? → bids? jobs? ] × 28 → season → fired? jobs? → próximo ano
```

| `type` | O que é | Como resolver |
|---|---|---|
| `tryout` | Peneira: primeira partida, do personagem num time de coletes | `matchSpec` + `applyMatch`, ou `simulateMatch` (pular) |
| `mural` | Fase do bairro: a semana a preencher com até três cartazes (`docs/terra-batida.md`) | `marcaNoMural`, `sugereNoMural` à vontade, depois `tocaSemana` (joga), `resolveSemana` (só o resultado) ou `largaMural` (peneira aberta) |
| `rua-jogo` | Fase do bairro: o jogo de um cartaz | igual a `tryout` |
| `placar` | Fase do bairro: o resumo da semana. `pontos`: os que há para gastar · `adiante`: o que vem depois (`'mural'`, `'cedo'`, `'teste'`, `'peneira'`) | `gastaPonto` à vontade, depois `viraSemana` |
| `offers` | Precisa assinar com alguém (`must: true`). `reason`: `'primeiro'`, `'cedo'` (um clube ligou para o bairro), `'teste'` (depois do teste no clube do olheiro) ou `'livre'` (contrato acabou) | `negotiate` à vontade, depois `signOffer`. Com `espera: true`, também `esperaProposta`: volta ao mural |
| `week` | A central: treino, escalação, mercado, consultas | `advance` |
| `callup` | Convocado para a seleção (`first: true` na primeira vez) | `advance` |
| `event` | Acontecimento com escolha | `choose(c, index)` |
| `scene` | Cena da história, no lugar do acontecimento, depois de um jogo ou numa visita (`docs/vida.md`) | `playScene(c, index)` |
| `jogo` | Programa da cidade que se joga: kart, recorde, baliza ou altinha (`docs/jogos.md`) | `playGame(c, placar)`; sem `placar`, no sorteio |
| `match` | Dia de jogo | igual a `tryout`, ou a simulação ao vivo |
| `offer` | Chegaram propostas de clubes na janela | `negotiate`, `signOffer`, `declineOffer`; `advance` segue sem assinar |
| `bids` | Técnico: propostas pelos seus jogadores | `answerBid`; `advance` segue |
| `season` | Resumo do ano | `advance` |
| `retire` | Dos 33 anos em diante: parar ou seguir (`forced: true` = é o fim). Quem para vive o epílogo (`scene`) antes de `over` | `answerRetire(c, true / false)` |
| `fired` | Técnico demitido | `advance` |
| `jobs` | Convites de clubes. `must: true` = está sem clube e tem de escolher | `takeJob(c, id)`; `advance` se `must` for falso |
| `over` | Carreira de jogador encerrada: retrospectiva | `becomeManager(c)` ou voltar ao menu |

Toda parada traz `{ year, week, weekLabel, window, date }`. `window` é 0 (fechada), 1 ou 2. Datas sempre assim: `{ y: 2027, m: 4, d: 11, weekday: 'domingo', label: 'domingo, 11 de abril', short: '11/04' }`.

O laço da tela:

```js
function step() {
  save();                      // depois de cada parada resolvida
  const s = K.now(c);
  flow.replace(TELA[s.type], { c, s, done: step });
}
```

**Pular:** `skipTo(c, 'jogo' | 'semana' | 'temporada')` anda sozinho com escolhas sensatas e para no ponto pedido, ou antes, se aparecer algo que só o usuário decide (`offers`, `fired`, `jobs`, `retire`, `season`, `over`; em `'jogo'` e `'semana'`, também `scene`). Devolve `{ stop, log }`, com `stop` = `now(c)`.

---

## 2. Começar

| Função | Devolve |
|---|---|
| `newSeed()` | uma semente nova |
| `clubSquad(clubId, { formation })` | `{ squad, bench, tactics, captain }` do clube no formato da partida, para a partida rápida. São os mesmos 22 com que toda carreira começa (a garotada, os livres e os contratos mudam com a semente). Montado uma vez e guardado: copie antes de mudar alguém |
| `creationOptions()` | `{ positions, feet, numbers: [2, 99], nameMax: 16 }`. Cada posição: `{ id: 'ZAG', label: 'Zagueiro', height: [1.8, 1.96], foot: 'R', styles: [{ id, label, desc }] }` |
| `previewPlayer({ pos, style, height })` | `{ pos, posLabel, ovr, stars, attrs: [{ id, label, value, main }] }`: os atributos que ele terá, sem sorteio. Barata: chame a cada passo do foco |
| `nameAllowed(first, last, nick)` | `false` se for nome de craque famoso |
| `worldPreview(seed)` | `{ seed, clubs: [...] }`: os vinte clubes para o técnico escolher (abaixo) |
| `newCareer({ mode, seed, player \| manager, clubId, options })` | `c` |
| `setOptions(c, { difficulty, duration, control, scenes })` | as opções em vigor. `control`: `'jogador'` (só o personagem) ou `'time'`. `scenes`: `'completas'` ou `'resumo'` |

`player`: `{ first, last, nick, number, pos, style, foot: 'L'|'R', height, celebration, look }`. `manager`: `{ first, last, nick, look }`. Aceitam o personagem salvo inteiro; o que sobra é ignorado. `comeco: 'rua'` começa no mural do bairro, sem clube (`docs/terra-batida.md`); sem ele, na peneira. `coracao`: o id do time do coração, ou `null`. `celebration` vai para o `squad` da partida. O nome na camisa é o apelido; sem ele, nome e sobrenome.

Para o técnico, use em `newCareer` a **mesma semente** da prévia: o mundo é o mesmo que a tela mostrou.

```js
{ id: 'araras', name: 'Revoada das Araras', div: 1, city: 'Buritizal Grande', stadium: { name: 'Ninho das Araras', capacity: 46800 },
  founded: 1922, intro: 'O clube mais rico do país. Vice-campeonato, por lá, é motivo de reunião.', style: 'Posse de bola',
  rep: 88, money: 42000000, budget: 26040000, level: 82, age: 24.3, expected: 1, patience: 'Curta',   // Curta | Média | Longa
  goal: 'Seja campeão da liga', star: { id, name: 'Vermelhão', ovr: 86, pos: 'PD' }, gem: { id, name: 'Teixeira', age: 18, pos: 'PD' } }
```

Posições: `GOL ZAG LD LE VOL MC MEI PD PE ATA`; nomes em `POS[id].label`. Notas de 1 a 99. Dinheiro em reais; `money(v)` escreve (`'R$ 1,2 mi'`). O personagem não pode ser goleiro.

---

## 3. A central da semana

`hub(c)` traz tudo de uma vez:

```js
{ summary, date, week: 9, weekLabel: 'Rodada', window: 0, pos: 5, next: jogo | null, last: jogo | null,
  table: [{ pos, id, name, p, pts, gd, zone, mine }], me: meView | null, boss: bossView | null, news: [8 mais novas] }
```

**Jogo** (`fixture` em todo lugar): 

```js
{ id: 105, comp: { id: 'D2', name: 'Liga do Acesso', short: 'Acesso' }, round: 3, stage: '3ª rodada', week: 6, date, time: 'night', kick: '20h',
  home: { id: 'lua', name: 'Lua Nova', short: 'LUA' }, away: { ... }, mine: 1,        // 0 casa, 1 fora, null se não é do usuário
  neutral: false, venue: 'Estádio Meia-Noite', derby: null | 'Clássico do Litoral',
  played: false, score: null | [casa, fora], pens: null | [4, 3], people: 0,
  goals: [{ min: 22, team: 0, id, name: 'Correnteza', assist: null | 'nome', own: false, vale: 1 | 2 }] }
```

`comp.id`: `D1` Liga Pindorama, `D2` Liga do Acesso, `CUP` Copa Bola de Meia, `FRI` amistoso, `NAT` seleção, `TRY` peneira. `home.id` e `away.id` servem em `teamById` para escudo e cores, menos em `NAT` e `TRY`, cujos times vêm prontos dentro de `matchSpec`.

### Jogador: `meView(c)`

```js
{ player: ficha, trust: 52, trustLabel: 'Em observação', fans: 51, fansLabel: 'Aceito', cash: 55908,
  plan: { focus: 'drible', intensity: 'normal' },
  report: { focusLabel: 'Drible e domínio', intensity, energy: [73, 64], ovr: 61, ovrDelta: 0.28, hurt: null | { name, level, weeks }, note: 'Drible subiu para 65.',
            changes: [{ id: 'dribbling', label: 'Drible', from: 64.49, to: 65.24, delta: 0.75, up: 1 }] },   // o último treino; null na primeira semana
  last: { rating, goals, assists, minutes, status, result: 'V'|'E'|'D', derby, k },
  seasonGoals: [{ id, label: 'Comece 12 jogos como titular', have: 9, need: 12, done: false, progress: 0.75 }],
  agent: { name, level: 1..5, goals: [{ id, label, have, need, done, reward }] },
  persona: { id: null | 'humilde' | 'provocador' | 'trabalhador' | 'boleiro', label, desc, points }, wantOut: null | 'transferencia' | 'emprestimo', offers: 0,
  contract: { wage, until, release, bonus, role }, tryout, caps: { apps, goals },
  season: { apps, starts, minutes, goals, assists, yellow, red, clean, mvp, avg },
  past: [{ year, club, clubName, div, age, ovr, apps, goals, assists, avg, clean, titles, awards }], titles: [{ year, id, label, club }], awards: [{ year, id, label, div }],
  curve: [[ano, semana, nota], ...] }                                                                          // gráfico da evolução
```

A vida fora de campo (cidade, casa, carro, celular, roupa, história) tem consultas próprias, a começar por `lifeView(c)`: `docs/vida.md`.

Mostre a evolução com `report.changes`: `from` e `to` têm casas decimais; a parte inteira é a nota e a fração é a barra. `up` diz quantos pontos inteiros subiu.

| Função | Para quê |
|---|---|
| `trainingOptions(c)` | `{ plan, energy, recovery, focus: [{ id, label, desc, rest, attrs: [{ id, label, value, bar: 0..1, main }] }], intensity: [{ id, label, energy, gain, risk, riskLabel }] }`. `recovery` é o fôlego que volta na semana; `energy` da intensidade é o que ela gasta |
| `setTraining(c, { focus, intensity })` | vale até trocar; aplicado quando a semana segue |
| `chanceView(c)` / `askChance(c)` | bater na porta do técnico: `{ can, why, odds, desc }`. Se ele topa, o personagem começa o próximo jogo, e a nota dele vira cobrança |
| `marksView(c)` | características a conquistar: `{ id, kind: 'drible' \| 'pe' \| 'especialidade', label, desc, req: [{ label, have, need }], progress, ready, blocked: null \| 'motivo' }` |
| `claimMark(c, id)` | libera a que estiver `ready`. Muda o jogador em campo (estrelas, pé ruim, especialidade) |
| `hiresView(c)` / `setHire(c, id, on)` | equipe pessoal, paga por mês: `{ id, label, desc, cost, on, afford }` |
| `assetsView(c)` / `buyAsset(c, id)` | projetos (quadra, academia, escolinha...), uma vez só cada um: `{ id, label, desc, effect, cost, owned, afford }` |
| `askRenewal(c)` | pede renovação; se topam, a proposta entra em `myOffers` |
| `askOut(c, 'transferencia' \| 'emprestimo' \| null)` | pede para sair, ou retira o pedido (`null`) |
| `myOffers(c)` | propostas abertas (formato abaixo), inclusive renovação |

### Técnico: `bossView(c)`

```js
{ name, look, rep: 48, club: { id, name, div, rep, president, fans, money }, board: 69, boardLabel: 'Satisfeita', warned: false,
  goals: [{ id: 'liga', label: 'Termine entre os 6 primeiros da liga', haveLabel: '5º lugar', done, progress, weight }],   // metas da diretoria
  budget: { money, transfer, payroll, payrollCap, wageRoom }, report: { changes: [{ id, name, pos, from, to, delta, top }], hurt },
  last, record: { w, d, l }, squad: 24, academy: 4, bids: 0, jobs: [], expiring: [{ id, name, ovr, age }], signed, past, titles }
```

`warned: true` quer dizer que a demissão está perto: abaixo de 10 em `board`, duas semanas depois do aviso, ele cai.

**Escalação.** `lineupView(c)`:

```js
{ auto: true, formation: '4-3-3', tactics: { mentality, press, line, width }, style: 'pontas' | null, captain: 'j5',
  slots: [{ slot: 0, pos: 'GOL', label: 'Goleiro', x: -0.96, z: 0, player: 'j1' }, ...11], bench: ['j12', ...até 7], out: ['j4', ...],
  issues: [{ slot, id, level: 'alerta' | 'troca', text: 'Coral está com 44% de fôlego. Risco de lesão.' }] }
```

`x` vai de −1 (nosso gol) a 1 e `z` de −1 a 1, como em `config.js`. Para mexer: `setLineup(c, { formation, slots: [11 ids], bench: [ids], captain, auto })`, só com o que mudou. Mandar `slots` liga o modo manual; `auto: true` devolve ao automático. No manual, quem se machuca é trocado sozinho no dia do jogo. `setTactics(c, 'pressao')` usa um estilo de `STYLES`; `setTactics(c, { press: 0.8 })` ajusta um número. `ovrFor(c, id, pos)` dá a nota dele naquela posição.

**Elenco.** `squad(c, clubId?)`: linhas `{ id, name, number, pos, posLabel, alt, age, ovr, ovrRange, role, roleLabel, morale, form, energy, injury, suspended, wage, until, value, loan, listed, captain, me, season, look, height, foot }`. De outro clube, `ovr` pode vir `null`: use `ovrRange`.

**Treino.** `squadTraining(c)` → `{ intensity, options, players: [{ id, name, pos, ovr, energy, focus, focusLabel, custom, choices, rests, risk }] }`. `setSquadTraining(c, { intensity })` vale para todos; `{ player, focus }` para um (`focus: null` volta ao da posição). `rests: true`: está cansado e descansa sozinho. Rótulos em `FOCUS[id].label`.

**Base.** `academyView(c)`: fichas com `potRange: [76, 86]` e `report` (frase do treinador). `promote(c, id)`, `dropYouth(c, id)`. Chegam garotos todo ano; quem faz 20 sem subir vai embora.

**Dinheiro.** `finances(c)` → `{ rows: [{ id, label, value }], total, money, transfer, payroll, payrollCap, wageRoom, prizes }`, do ano corrente. O teto da folha é fixado no primeiro dia e a cada virada de ano, sempre acima da folha que o clube já tem. Na mesa use **`wageRoom(c, id?)`**: o maior salário que dá para oferecer hoje, a mesma conta das recusas. Com o `id` de alguém do elenco (renovação), já soma o salário atual e a folga de 4% do teto que a diretoria dá para segurar quem é da casa.

### Mercado (técnico)

1. `searchMarket(c, { text, pos, line: 'DF'|'MF'|'FW', ageMin, ageMax, ovrMin, priceMax, div, status, sort, limit })` → `{ total, list: [ficha] }`. `status`: `'livre'`, `'lista'` (à venda), `'emprestimo'`, `'interesse'`. `sort`: `'nota'`, `'potencial'`, `'preco'`, `'idade'`.
2. Só se conhece bem quem foi observado. A ficha traz `known` (0 a 3), `knownLabel`, `ovrRange`, `potRange` e `price`; com `known < 3`, `ovr` e `pot` são `null` e cada atributo tem `range` (ou `null`). `scout(c, id)` manda um dos três observadores: um relatório por semana. `scoutView(c)` → `{ free: 0..3, jobs: [{ id, name, clubId, left, known }], wish: [ids] }`.
3. `wish(c, id, true / false)`: lista de interesse.
4. `offerClub(c, id, { kind: 'compra' | 'emprestimo', fee })` → `status`: `'aceito'` (vem `demand`), `'contraproposta'` (vem `ask` e `patience`), `'recusado'` ou `'bloqueado'`. Jogador sem clube: qualquer `fee` já é aceito.
5. `offerPlayer(c, id, { wage, years, role, luvas })` → `'assinado'`, `'contraproposta'` (vem `wage`), `'recusado'` ou `'bloqueado'`. `demandOf(c, id)` = `{ years, fair, willing, roles: [{ role, label, wage | null }] }`: ponto de partida para a tela (`wage: null` = não aceita esse papel). `dealView(c, id)` → `{ blocked, blockedLoan, warn, warnLoan, stage: 'clube' | 'jogador', kind, fee, ask, patience, talk }`: o que impede a compra e o empréstimo (`null` = pode) e onde a conversa parou, sem abrir conversa. `warn` e `warnLoan` são avisos para a etapa do clube (o salário que ele pede não cabe na folha, ou ele não quer vir); a compra continua possível, o empréstimo que não cabe é recusado.
6. Do próprio elenco: `renewDemand(c, id)`, `renew(c, id, { wage, years, role, luvas })`, `setListed(c, id, { price, loan } | null)`, `releaseCost(c, id)`, `release(c, id)`.
7. Parada `bids`: `[{ id, kind, club, player: ficha, fee, value, patience }]`. `answerBid(c, id, 'aceitar' | 'recusar' | número)` → `'vendido'`, `'contraproposta'` (vem `fee`), `'retirada'`, `'recusado'`, `'bloqueado'`. `bidsView(c)` dá a mesma lista a qualquer momento: a proposta vale duas semanas.

Papéis (`ROLES[id]` tem `label` e `desc`): `estrela`, `titular`, `rodizio`, `promessa`, `reserva`.

---

## 4. Paradas em detalhe

### `event`

```js
{ type: 'event', id: 'gelo', cat: 'corpo', who: 'doctor', speaker: 'Departamento médico', playerId: 'j478' | null,
  title: 'Banheira de gelo', text: 'Chegou a banheira nova. Dez minutos a cinco graus...',
  choices: [{ index: 0, label: 'Ficar os dez minutos', gamble: false, odds: null, hints: [{ key: 'energy', label: 'Fôlego', dir: 1, size: 2 }], badHints: [] }] }
```

`hints`: o que muda (`dir` 1 ou −1, `size` 1 ou 2). Com `gamble: true` é aposta: `odds` vem em palavras (`'Meio a meio'`), `hints` é se der certo e `badHints` se der errado. `who`: `coach, mate, press, fans, agent, family, sponsor, doctor, board, scout`; `playerId` é o companheiro citado no texto, mesmo quando quem fala é outro: o rosto dele só serve de retrato de quem fala com `who: 'mate'`. Na carreira de técnico, `key: 'star'` é o efeito no jogador do texto, e `label` é o nome dele.

`choose(c, index)` → `{ ok, text: 'Saiu azul e respeitado.', good: null | true | false, changes: [{ key, label, delta, text }] }`. Mostre `text` e as mudanças antes de seguir. Se `text` da mudança vier, use no lugar do número.

### `match` e `tryout`

```js
{ type: 'match', fixture, playable: true, sides: [casa, fora],     // { id, formation, tactics, slots: [{ id, name, number, pos, ovr }], bench, captain }
  role: { status: 'titular' | 'banco' | 'lesionado' | 'suspenso' | 'fora', slot, minute, why: 'Fulano está na frente na posição (71 contra 66).' },   // null para o técnico
  objectives: [{ id: 'dribles', need: 2, label: 'Acerte dois dribles', reward: { trust: 1.8, morale: 3 } }, ...3] }
```

`minute` com `status: 'banco'`: em que minuto ele entra; `null` = não entra. `playable: false` = não há o que jogar (fora do jogo no modo "só o meu jogador"): ofereça só simular.

**Jogar:**

```js
const spec = K.matchSpec(c);                       // formato do contrato; null se playable for falso
app.startMatch({ ...spec, poster, quit, endScreen });
// quando a sessão acaba ou é abandonada:
const out = K.applyMatch(c, session.report());     // report com context; minute < 90: o resto é simulado
```

Fora do estádio, o pedido traz `campo` (`'onze@terrao'`: modo e lugar de `data/campos.js`) e `hora`. Nos jogos curtos vêm também `regra` e um elenco de cinco ou de três, sem banco; largado no meio, o jogo termina na conta a partir de `segundos`. Entrando do banco, `startMinute` e `startScore` já trazem a parte simulada. `applyMatch` recusa (`ok: false`) o resultado de outro jogo.

**Simular de uma vez:** `K.simulateMatch(c)`, mesmo retorno.

**Simular ao vivo:**

```js
const L = K.openLive(c);                 // fica só na memória; nada é gravado até fechar
const v = K.playLive(L, minuto);         // avança; v.fresh = lances novos
K.subLive(L, saiId, entraId);            // { ok, message } ou o estado novo. Técnico: cinco trocas
K.tacticsLive(L, { mentality: 0.6 });
const out = K.closeLive(c, L);           // completa até os 90 e aplica
```

`liveView(L)` = `{ minute, score, pens, mine, subs, tactics, over, on: [[{ id, name, number, pos, slot, x, z, ovr, energy, goals, yellow, off }], [...]], bench }`. Na carreira de técnico ninguém troca por ele durante a simulação ao vivo, a não ser em lesão.

**Lance:** `{ min: 23, type, team: 0|1, id, assist, score: [1, 0], text: 'GOL da Maré Alta! ...' }`. `type`: `inicio, clima, gol, penalti, penPerde, defesa, trave, fora, amarelo, vermelho, lesao, troca, intervalo, fim, penaltis`. Dá uns 40 por jogo; para uma simulação rápida, destaque `gol`, `vermelho` e `penaltis`.

**O pós-jogo** (retorno de `applyMatch`, `simulateMatch` e `closeLive`):

```js
{ ok: true, kind: 'D2', fixture, report, lances,             // report: formato do contrato, na ordem [casa, fora], com name em cada linha
  best: { id, name, rating }, table: { from: 6, to: 4 } | null, round: [outros jogos do dia], news: [notícias novas],
  hurt: [{ id, name, injury }], suspended: [{ id, name, games }],
  me: { status, played, line: linha dele | null, headline: 'Gol seu, vitória do time.', result: 'V', best: false,
        objectives: [{ id, need, label, reward, done }], trust: [45, 49], fans: [40, 43], cash: 414, morale: 72, energy: 70,
        learned: [{ id: 'dribbling', label: 'Drible', amount: 'um pouco' | 'bem' | 'muito' }] },     // o que vai entrar no treino da semana
  board: { result: 'V', board: [69, 72] },                   // técnico, no lugar de me
  tryout: { points: 35, label: 'Passou raspando', text, rating, goals, assists } }                   // só na peneira; no clube do olheiro, também club e caderno (os pontos que as anotações já valiam)
```

Num `rua-jogo` a parada traz ainda `{ k, nome, desc, quando: 'Terça, 20h', fase, curto, campo: { modo, lugar, hora }, regra, pede: null | { id, diz, meta }, notas, xp, paga, fama, cansa, folego, semPar }`. Depois dele, no lugar de `me`, vem `rua`: `{ k, nome, rival, placar, pens, res: 'V' | 'E' | 'D', nota, gols, passes, dribles, minutos, fase, frase, sobe, xp, paga, fama: [antes, depois], pancada, pede: null | { id, diz, meta, cumpriu }, anotou, campeao, xpAgora, custo, notas, folego, cash }`.

**Jogado e simulado valem o mesmo, em qualquer duração.** Uma partida em campo tem de 3 a 15 minutos de verdade, e a simulada conta noventa. Quem acerta as contas é `src/career/volume.js`:

- cada linha do `report` traz `full`: as contas dele em noventa minutos (`passes, passesOk, tackles, interceptions, dribbles, shots, onTarget, keyPasses, distance` em km, `goals, assists`). Treino, prática (dribles e marcação dos marcos) e torcida usam `full`; a tela mostra os números de fora, que são os da partida;
- as metas dos objetivos saem da duração escolhida (`need`): "Acerte um drible" em 3 minutos, "Acerte cinco dribles" em 15. Se o jogo do personagem é simulado, no todo ou em parte, as linhas e as estatísticas saem com os números que uma partida daquela duração costuma ter, para a meta valer igual (o jogo do técnico todo simulado sai em noventa minutos);
- a nota já vem na mesma escala de `sim/ledger.js` (`RATING.ref`).

Mexeu na simulação do campo? Rode `medir(360)` e `medir(360, { bot: true })` no console de `tools/carreira.html?teste&so=igual`, confira as tabelas de `volume.js` e compare os dois lados com `justo(180)`, `justo(360)`, `justo(900)`.

A evolução por atributo aparece no treino seguinte (`meView().report`), que junta o foco escolhido com o que ele fez em campo; `learned` adianta isso no pós-jogo.

### `offers` e `offer`

```js
{ id: 'o517', kind: 'primeiro' | 'compra' | 'emprestimo' | 'renovacao' | 'livre', kindLabel: 'Primeiro contrato',
  club: { id, name, short, div, rep, coach }, role: 'titular', roleLabel, roleDesc, wage: 7150, years: 2, until: 2029, luvas: 31000,
  bonus: 460, bonusLabel: 'por gol ou assistência', release: 4800000, fee: 0,
  rivals: [{ id, name, ovr, age }], now: null | { club, wage, until, role }, canTalk: true, final: false, patience: 3, pitch: 'A vaga de Repente é sua, se você quiser.' }
```

`negotiate(c, id, { wage, years, luvas, bonus, role, release })` (só o que muda) → `{ status, message, offer }`:

- `'aceito'`: as condições valem; falta `signOffer`.
- `'contraproposta'`: `offer` já traz a nova proposta do clube.
- `'final'`: última palavra; só assinar ou recusar.
- `'retirada'`: o clube desistiu; a proposta sumiu.

Tudo é uma conta só: dá para trocar luvas por salário, multa menor por salário menor, papel por dinheiro. A paciência (`patience`, começa em 3) acaba em três pedidos ruins. `askWeight(c, id, termos)` diz o peso do pedido perto da proposta na mesa (1 = igual), para o diretor reagir enquanto a pessoa mexe nas cláusulas. `signOffer(c, id)` e `declineOffer(c, id)` devolvem `{ ok, message }`. Em `offers`, assinar já segue para a próxima parada.

### `mural`

```js
{ type: 'mural', semana: 3, semanas: 16, nivel, xp, custo, pontos, fama, degrau, proximo: { em, nome }, cash, folego, ovr, coracao, copa, chave,
  grupos: [{ id: 'drible', nome: 'Drible', value, was }, ...6], notas: [{ t: 'Partiu para cima', nota, rival, s, k }], fichas, gear, grupoSugerido, livre: 36,
  cartazes: [{ id: 'futsal', nome, linhas, onde, quando, desc, xp, paga: [40, 40], fama, cansa, ganha: [{ id, nome, v }], aberto, why, vaga, marcados: [0], olho: null | turno,
               pede: null | { id, diz, meta }, banco, rivais, semPar: null | { nome, preco, efeito }, ficha }, ...6],
  turnos: [{ t: 0, nome: 'Terça', hora: null | '20h', k: null | 'futsal', titulo, onde, foco, olho, chega: 86 }, ...3] }     // chega: o fôlego com que o plano o deixa no turno
```

`marcaNoMural(c, id, { t, foco })` marca (sem `t`, no primeiro turno livre; `foco` só no treino); com `id` `null`, solta o turno `t`. `feiraView(c)` e `compraNaFeira(c, id)` são a feira de sábado, aberta enquanto o mural está na tela. O `placar` traz os mesmos números e `linhas`, uma por turno, no formato de `rua` do pós-jogo.

### `scene`

```js
{ type: 'scene', id: 'cafe', titulo: '5h40', sub: 'Dia da peneira', resumo, breve: false, paisagem, capitulo: null | { n, rotulo, titulo, linha }, fio: null | { id, nome, titulo, passo },
  gente: { mate: id, joia: id, ... }, nomes: { agente, coach },                        // quem é do mundo da carreira, para o rosto
  falas: [{ lugar, hora, gente, p } | { quem, nome, t, de } | { t }], depois: [...],     // enquadramento, fala, narração
  opcoes: [{ index, label, can, why, hints }] }
```

`breve: true`: comece na pergunta, com `resumo`. `playScene(c, index)` → `{ ok, falas, changes, jogo }`: as falas que a resposta destrava (depois delas vêm as de `depois`) e o que mudou, no formato dos acontecimentos. `jogo`: o programa que se joga em seguida (a próxima parada), ou `null`.

### `jogo`

`{ jogo: 'kart' | 'recorde' | 'baliza' | 'altinha', semente, titulo, sub, hints, ... }`, mais o que cada um precisa (a melhor marca, os rivais, as placas). O formato do `placar` está em `docs/jogos.md`, seção 2.

### `callup`

`{ first, fixture, list: [{ id, name, pos, ovr, clubName, me }] }`, 23 nomes. O jogo da seleção vem depois, no domingo, como `match` com `comp.id: 'NAT'`.

### `season`

```js
summary = { year, champs: { D1, D2, CUP, CUP2 }, up: [{ id, name }], down: [...], tables: { D1: [...], D2: [...] },
  awards: { D1: { scorer, best, rookie, keeper, team: [...11 com slot e pos do 4-3-3] }, D2: { ... } },
  me: { text: 'Temporada forte. Tem gente grande olhando.', line, goals: [...], goalsPay, awards: [{ id, label }], awardsPay, titles: [{ label, club }], evolution: [58, 64] },
  boss: { pos, goals, board, fired, titles, ledger, moved: null | 'acesso' | 'queda', expiring } }
```

Premiado: `{ id, name, club, clubName, pos, age, ovr, me, value }`. Rótulos em `AWARD_LABEL`.

### `retire`, `over`, `fired`, `jobs`

- `retire`: `{ age, forced, text, player: ficha }`.
- `over`: `{ name, age, pos, text, totals: { apps, goals, assists }, clubs: [{ id, name, from, to, apps, goals, assists }], titles, awards, assets, caps, best: melhor ano, peak, cash, past, life }`. `life`: `{ home: { id, nome }, car: { id, nome, cor } | null, cars, fol, scenes: [vividas, todas] }`. `becomeManager(c)` leva o mesmo mundo para a carreira de técnico e a próxima parada é `jobs`.
- `fired`: `{ club: { id, name }, text }`.
- `jobs`: `{ must, jobs: [clube da prévia + { pos, pitch }] }`.

---

## 5. Consultas

| Função | Devolve |
|---|---|
| `table(c, div)` | `{ div, name, rows: [{ pos, id, name, short, p, w, d, l, gf, ga, gd, pts, last: ['V','E','D'...], zone, mine }], promoted, relegated }`. `zone`: `'titulo'`, `'acesso'`, `'queda'` ou vazio |
| `cup(c)` | `{ name, stages: [{ stage, label, date, games: [jogo + { winner }] }], alive, champion, mine }`. Fase não sorteada vem com `games: []` |
| `calendar(c, clubId?)` | 28 semanas: `{ week, label, window, national, start, current, past, games }` |
| `weekGames(c, week?, comp?)`, `roundGames(c, div, round)` | lista de jogos |
| `clubCard(c, id)` | ficha do clube, com `rival`, `coach`, `president`, `level`, `titles`, `results` (cinco últimos) |
| `playerCard(c, id)` | ficha do jogador. Do personagem, `pot` não aparece: vem `promise` (`'Teto altíssimo'`) e `national: { place, spots }` (fila da seleção) |
| `goalScorers(c, div, n)` | `{ goals, assists, rating, clean }`: listas de `{ id, name, club, clubName, pos, age, ovr, me, value, apps }` |
| `news(c, n)` | `{ y, w, date: '25/04', kind, title, text, player?, clubs? }`. `kind`: `jogo, mercado, clube, voce, premio, selecao, geral` |
| `history(c)` | anos anteriores: campeões, tabelas e prêmios |
| `teamOf(id)` | time com `kit` e escudo: de clube, da seleção, das adversárias dela (`fixture.home.id`), dos dois times da peneira, dos times do bairro e do time de baixo de um clube (`'base:mare'`) |

**Ficha do jogador:** `{ id, name, first, last, nick, fullName, age, pos, posLabel, alt, number, foot, footLabel, weakFoot: 1..5, height, stars: 1..5, look, ovr, pot, personality: { id, label, desc }, traits: [{ id, label, desc }], attrs: [{ id, label, value, bar, main }], clubId, clubName, loanFrom, wage, until, release, value, role, morale, moraleLabel, form, energy, injury: null | { name, level: 'leve'|'média'|'grave'|'gravíssima', weeks }, suspended, yellows, listed, league, cup, career: { apps, goals, assists }, isMe }`. `main: true` marca os atributos que contam na nota da posição.

---

## 6. Salvar

Seis vagas. A lista é leve; a foto 3×4 é da tela (use `look`, `clubId` e `number` do resumo).

| Função | Devolve |
|---|---|
| `listSaves()` | sempre seis: `{ slot, empty: true }` ou `{ slot, savedAt, mode, name, look, clubId, clubName, div, year, week, weekLabel, pos, number, ovr, age, height, foot, tablePos, seasons, titles, over }` |
| `freeSlot()` | primeira vaga livre, ou `null` |
| `saveCareer(c, slot)` | `{ ok, message }` (sem espaço no navegador, `ok: false`) |
| `loadCareer(slot)` | `{ ok, career, migrated }` ou `{ ok: false, message }` |
| `deleteSave(slot)` | `{ ok }` |
| `exportCareer(c)`, `importCareer(texto)` | texto; mesmo retorno de `loadCareer` |

Salve depois de cada parada resolvida e ao sair da central: leva poucos milissegundos. Guarde a vaga na tela, não na carreira. Partida em andamento não é salva: quem fecha no meio volta ao dia do jogo.

---

## 7. Textos

**Vêm prontos:** acontecimentos, notícias, lances, objetivos, metas, `why`, `pitch`, `headline`, `note`, `text` e toda `message`; rótulos de confiança, torcida, moral, diretoria, papel, posição, atributo, treino e conhecimento; nome de competição, fase, estádio, semana e clássico.

**A tela escreve:** títulos e botões, nomes de aba, unidade ao lado do número (`fôlego`, `por mês`), estado vazio ("Nenhuma proposta esta semana") e as explicações da primeira vez.

Clube em frase precisa de artigo, e oito dos vinte estão no plural: `teamById(id).art` é `'a'`, `'o'` ou `'os'`.

---

## 8. Em dupla

Dois jogadores no mesmo mundo e no mesmo clube, cada um na sua máquina. As regras e a rede estão em `docs/multiplayer.md`, seção 8; para as telas, `c` é `P.c` e as chamadas são as de sempre.

```js
const M = K.newCareer({ mode: 'dupla', jogadores: [fichaA, fichaB], options });   // ou K.chama(c, fichaB); ou loadCareer(vaga): { dupla: true, eu, M, pend }
const P = new K.Parceria({ elo, eu, M });                                         // no convidado, M: null
P.onestado = (e) => { if (e === 'junto' && !run.c) { run.c = P.c; step(); } };
P.onmuda = (ordem, saida) => redesenha(ordem, saida);                             // o outro fez alguma coisa
K.buy(run.c, 'carro', id);                                                        // igual: a resposta vem na hora
```

| Parada | De quem | O que muda |
|---|---|---|
| `scene`, `event`, `jogo`, `week`, `callup`, `season`, `retire` | de cada um | Um não espera o outro. `advance` na `week` é o "terminei" |
| `match`, `tryout`, `rua-jogo` | dos dois | `role` é o papel de quem pergunta; `roles`, o dos dois. Um só chama `simulateMatch` ou cada um entrega o seu `applyMatch` |
| `offers`, `offer` | dos dois | Os mesmos clubes para os dois, com o salário de cada um. `sim`: eu já assinei; `dele`: o outro já assinou. Vale com as duas assinaturas |
| `mural`, `placar` | dos dois | O plano é um só. `tocaSemana`, `resolveSemana`, `viraSemana` e `largaMural` valem quando os dois pedem a mesma |
| `espera` | minha | `{ por, falta, volta, quer }`: quem falta, em que parada ele está, se `naoTerminei` ainda desfaz, e o que eu escolhi (`'toca'`, `'resolve'`, `'vira'`, `'larga'`, `'espera'`, `'segue'`, `'assina'`) |
| `sozinho` | minha | `{ por }`: o outro parou de jogar. `K.separa(run.c)` dá a carreira de um, do mesmo ponto |

Numa parada dos dois, `dele` traz o que o outro já escolheu. O retorno de `applyMatch` e de `simulateMatch` ganha `dupla: { entrosa: [antes, depois], passes, manchete }`, ou `null` se não jogaram juntos.

| Função | Para quê |
|---|---|
| `duplaView(c)` | `{ entrosa, label, jogos, passes: { meus, dele }, ele: { id, name, look, pos, ovr, num, folgas, parou } }`; `null` na carreira de um |
| `naoTerminei(c)` | Volta atrás no "terminei" e nas escolhas a dois, enquanto o outro não respondeu |
| `junto(c, id, modo)` | Programa da cidade com os dois: cada um paga a sua folga e o seu custo. Sobe o entrosamento uma vez por semana |
| `separa(c)` | Cópia só de quem pede, como carreira de um jogador. A da dupla não muda |
| `podeChamar(c)`, `chama(c, ficha)` | `{ ok, motivo }`; e o mundo da dupla, de uma carreira de um que já existe (`null` se não dá agora) |

Fica de fora: empréstimo, o modo de controlar o time inteiro e virar técnico (só depois de separar). Na lista de vagas a dupla vem com `{ dupla: true, id, n, eu, parou, ele: { name, look, pos, number, ovr, height, foot } }`.
