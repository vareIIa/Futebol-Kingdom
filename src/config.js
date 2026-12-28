// Todos os números de "sensação" do jogo ficam aqui. Unidades: metros, segundos.

export const SIM_DT = 1 / 60;

export const PITCH = {
  halfLength: 52.5,
  halfWidth: 34,
  goalHalfWidth: 3.66,
  goalHeight: 2.44,
  goalDepth: 2.2,
  boxDepth: 16.5,
  boxHalfWidth: 20.16,
  sixDepth: 5.5,
  sixHalfWidth: 9.16,
  centerRadius: 9.15,
  penaltySpot: 11,
};

export const BALL = {
  radius: 0.11,
  gravity: 9.81,
  airDrag: 0.013,      // a = -k·|v|·v  (Cd≈0.25, bola oficial)
  magnus: 0.009,       // curva por efeito lateral (chute colocado curva ~1,5 m da entrada da área)
  curl: 0.008,         // e rolando na grama: o passe enroscado abre ~0,9 m em 20 m
  restitution: 0.58,   // quique na grama
  bounceFriction: 0.82,
  graze: 0.8,          // no quique rasante a bola desliza: perde isto por m/s de queda, e não a fração de cima
  minBounce: 0.9,      // abaixo disso a bola para de quicar e rola
  rollDecel: 2.2,      // desaceleração rolando na grama (com 3,0 o passe morria cedo)
  dribbleDecel: 6.5,   // toque de condução: a bola "morde" a grama e espera o jogador
  spinDecay: 0.6,
  torto: 0,            // quanto o quique desvia (rad): só no chão ruim (data/campos.js)
};

// Peso do corpo (sim/motion.js): acelerações em m/s², giro em rad/s.
export const MOVE = {
  go: 10.5,              // arrancada de quem está parado...
  goTop: 9.4,            // ...que some conforme ele embala, até esta velocidade (m/s)
  goPow: 1,
  goMin: 0.12,
  side: 0.68,            // fração dela com o corpo de lado para o rumo...
  back: 0.42,            // ...e de costas para ele
  brake: 11.5,           // freada
  lat: 11.5,             // curva: quanto a velocidade muda de lado
  tau: 0.11,             // chega à velocidade pedida sem tranco (s)
  resp: 0.05,            // tempo de a aceleração mudar: o pé precisa pisar (s)
  cadence: 15,           // passos curtos de quem muda de velocidade sem a bola (rad/s de fase; π = um passo)
  giroPasso: 1.05,       // virando o corpo: o mais que ele gira a cada passo (rad), senão as pernas cruzavam
  arrive: 6,             // freada de quem chega a um lugar andando
  sobra: 0.8,            // perdeu o lance, de pé: quanto do embalo ele ainda leva adiante
  reach: 12,             // para prever até onde alguém chega em t segundos (alcance)
  // Sem pressa (só se ajeitando, longe do lance): usa esta parte da força, muda de velocidade
  // com esta demora (vezes tau) e freia de longe. É o que separa quem trota de quem disputa.
  calmo: { forca: 0.5, tau: 2.6, arrive: 3 },
  // Giro do corpo: teto devagar e em pique, força com que busca o rumo (1/s) e
  // tempo de o giro acelerar (s).
  yaw: 7.4, yawTop: 3.6, yawK: 8, yawT: 0.06,
  yawStep: 1.2,          // e o quanto o giro muda num passo (rad/s): começa e para sem estalo
  // Quanto o corpo se adianta ao embalo (rad), pela velocidade (m/s).
  lead: [[0, 3.2], [1.2, 3.2], [2.8, 1.5], [4.7, 0.75], [7.7, 0.38]],
  // O que muda em cada situação (multiplica o de cima).
  ball: { go: 0.95, brake: 1, lat: 0.98, yaw: 0.8 },                 // conduzindo: o corpo dá a volta na bola, não gira em cima dela
  close: { go: 1.25, brake: 1.25, lat: 1.35, yaw: 0.86 },             // condução curta, protegendo
  jockey: { go: 1.3, brake: 1.35, lat: 1.42, yaw: 1.25, livre: true }, // cercando: base baixa, passos curtos
  lado: { go: 1.2, brake: 1.3, lat: 1.35, yaw: 0.86, livre: true },    // com a bola, sem virar o corpo (modos.js)
  keeper: { go: 1.95, brake: 1.9, lat: 2, yaw: 1.25, livre: true },
  keeperQuadra: { go: 1.45, brake: 1.4, lat: 1.5, yaw: 1.1, livre: true }, // (o gol é pequeno: ágil assim ele o fechava)
};

// O direcional de quem joga (sim/direcional.js). O analógico vira num instante; quem corre, não.
export const GUIA = {
  // Quanto o rumo pedido vira por segundo (rad/s), pela velocidade (m/s): sem a bola (só rodando o
  // analógico; no resto ele responde na hora), conduzindo, em condução curta.
  livre: [[0, 6.4], [2, 5.8], [4.7, 4.4], [7.7, 2.7]],
  bola: [[0, 5.4], [2.5, 4.7], [4.3, 3.9], [7.2, 2.4]],
  curta: [[0, 5.8], [3.3, 4.9]],
  ganho: 7, passo: 0.55,        // chega ao rumo sem tranco (1/s), e o quanto o giro muda num passo (rad/s)
  abre: 0.3, folga: 0.2,        // antes do toque o corpo só abre isto (rad) para o lado novo, e passa a até tanto (m) da bola
  corte: [[1.5, 3.14], [3, 2.6], [5, 2], [7.5, 1.35]], fatia: 1.05, // quanto um toque só vira a bola (rad), pela velocidade (m/s); e rodando o analógico
  // Virando muito, freia: esta parte da velocidade some na meia-volta, pela velocidade (m/s); em condução curta, menos.
  freia: [[0, 0.85], [3, 0.55], [7, 0.7]], freiaCurta: 0.7,
  noPe: 0.55, aperta: [1.2, 7.6], // antes de virar chega na bola (a esta distância do corpo, m), apertando o passo até tantas vezes, ou até tanto (m/s)
  // Rodando o analógico mais depressa que isto (rad/s): segue para o mesmo lado, em círculo (circulo: quanto ele
  // freia, como numa virada deste tanto). filtro (s) e salto (rad/s): como se mede esse giro.
  roda: 3.6, circulo: 1.9, filtro: 0.16, salto: 25,
  meia: 3.4, sossega: 0.6, // sem a bola, só conta depois de girar isto para o mesmo lado (rad); parado, esquece em tanto (s)
  // Voltas seguidas: de tanto a tanto (rad) o giro perde esta parte; esquece em tanto (s).
  volta: [2.8, 5.4], cansa: 0.42, esquece: 1.6,
};

// O analógico direito lido como gesto (comandos.js). Tempos em passos (60 por segundo), ângulos em rad.
export const GESTO = {
  fora: 0.6, dentro: 0.35, // saiu do centro; voltou a ele
  canto: 0.96,             // passou para o setor vizinho (o meio do caminho é 0,785: tem de passar um pouco)
  diagonal: 0.4,           // tão perto da diagonal de trás que é ela, e não um dos lados
  pulo: 2.1, volta: 5,     // de um passo para o outro: cruzou pelo meio; girou uma volta (quase) inteira
  segura: 10,              // fora do centro, no mesmo lugar: segurado
  espera: 12, entre: 17,   // quanto espera por um golpe a mais, e quanto pode haver entre dois
  sozinho: 14,             // teclado: U sem direção vale quando o solta, ou depois disto
  toque: 14, duplo: 20,    // RB: aperta e solta em até isto; e dois toques seguidos
  seguraRB: 17,            // RB segurado: finta com o pé
  neutro: 8, pisa: 2.2,    // RT sem direção há tantos passos: pisa na bola, se vem a mais que isto (m/s)
  chama: 60,               // e, na quadra, tanto depois de pisar nela já chama o marcador
  parado: 1.3, lento: 3.4, correndo: 4.6, // m/s: o mesmo gesto muda de drible
};

// O que os botões de ombro segurados mudam em quem joga (sim/modos.js). Tempos em passos onde não diz s, ângulos em rad.
export const MODOS = {
  reto: 0.3,             // fintas: até este ângulo a direção conta como para a frente
  espera: 9,             // LB segurado por tanto já é andar de lado (o toque curto pede a corrida do companheiro)
  lado: [2.9, 3.7],      // com a bola sem virar o corpo: a quanto ele anda de lado e para a frente (m/s)
  vira: 2.6,             // e o quanto ele se vira para o marcador (rad/s)
  marcador: 9,           // até onde um adversário conta como marcador (m)
  lento: 0.56,           // LT + RT: fração do trote
  tarde: 0.07,           // LT + RT não desfaz mais o chute a tanto do contato (s)
  muda: 0.9,             // drible simples da quadra: a direção mudou tanto, outro
  recebe: 1.1,           // RB esperando o passe: vale com a bola a menos disto dele (s)
  cortaLuz: 0.4,         // e o corta-luz, a menos disto (s)
  solto: 5,              // sem direção no analógico há tantos passos
  corre: 0.5,            // deixa correr: domina a bola tanto depois de ela passar por ele (s)
  finge: 0.5,            // duração do gesto do corta-luz (s)
  disfarca: 1.15,        // domínio disfarçado: a bola sai a tanto do lado de onde veio
  alto: 1.2, briga: 2.2, // LT com a bola mais alta que isto e um adversário a menos disto (m)
};

// Chute no tempo certo (tempo.js): o segundo aperto, em passos depois de o pé encontrar a bola (negativo: antes).
export const TEMPO = {
  certo: [0, 4], quase: [-3, 7], vale: 11, // na hora; quase (não muda nada); e até quando ainda é para o chute
  fica: 0.3,             // na hora: quanto do erro da mira sobra
  forca: [1.05, 0.92],   // e a força, na hora e fora dela (×)
  abre: 0.14,            // fora de hora: quanto ela foge a mais (× o tamanho do gol)
  trave: 0.45, longe: 9, // a tanto da trave ele mira (m); bola que passa a mais que isto do gol não muda
  mostra: 0.9,           // por quanto tempo a cor aparece na seta dele (s)
};

// Adiantar a bola (adianta.js): o tapa comprido de quem quer passar na corrida.
export const ADIANTA = {
  tempo: [1.5, 2.2, 0.6],  // em quanto tempo ele a alcança de novo, no pique (s): tapa normal, comprido e o que só a ajeita (RB)
  vira: 0.12,            // e a mais, para trás (de lado, a metade)
  perto: [2.2, 3.6, 1.2], // ela vai no mínimo isto (m)
  quadra: 0.62,          // em campo pequeno, até esta parte do tempo e da distância
  embalo: 1.3,           // menos se ele vem correndo e tem de virar (× quanto vira)
  leva: 0.22,            // para o lado, ela leva tanto da corrida dele (s)
  teto: 17,              // o mais depressa que ela sai do pé (m/s)
  tras: 2.1,             // empurrão para trás: sai no máximo tanto para o lado (rad), rente ao corpo
  torto: 0.05, nota: 0.4, // quanto o rumo erra (rad) e quanto a nota de drible muda o tempo
  segura: 10,            // analógico segurado por tantos passos: tapa comprido
  junto: 9,              // RT solto até tantos passos depois do empurrão, com ela ainda no pé: ele queria driblar
  longe: 1.1,            // bola a mais que isto do dono (m): o marcador vai nela, e não nele
  antes: 15,             // a tantos passos de alcançá-la ele já acerta a passada para o toque
  folga: 45,             // e depois de quantos além do previsto ela deixa de ser dele, se ele não a alcançou
  solta: 9,              // o mais longe que ela fica à frente sem deixar de ser dele (m)
};

export const PLAYER = {
  radius: 0.38,
  walkSpeed: 1.9,
  jogSpeed: 4.7,
  runSpeed: 6.2,         // corrida solta de quem volta ou sobe de longe, sem dar pique
  sprintSpeed: 7.7,
  dribbleFactor: 0.92,   // velocidade com a bola
  esperaBola: 0.45,      // e quanto dela ele perde se passou da bola, até ela voltar à frente do corpo
  bolaAlta: 0.26,        // dominada no corpo, ela ainda está caindo acima disto (m): o pé espera
  turnRate: 7,           // giro em gestos parados (cobranças, comemoração), rad/s; correndo, MOVE
  controlRadius: 0.85,   // alcance para dominar a bola
  maxControlSpeed: 18,   // acima disso a bola não é dominada: só muda de rumo se bater no corpo
  legStretch: 0.15,   // quanto quem está livre estica a perna para bloquear bola rasteira (m)
  chargeTime: 0.42,      // segundos para carregar o chute todo (toque rápido = chute fraco)
  shotV: [14, 18.2],     // saída do chute normal (m/s): o de força zero e o que a força toda soma
  // Chutes: wind = preparação até o pé bater na bola; follow = continuação do movimento.
  kicks: {
    // (windIA: quem não está no controle não tem botão para esperar: prepara no tempo de um chute de verdade.)
    pass: { wind: 0.06, windIA: 0.1, follow: 0.26 },
    through: { wind: 0.06, windIA: 0.117, follow: 0.28 },
    lob: { wind: 0.08, windIA: 0.167, follow: 0.32 },
    shot: { wind: 0.1, windIA: 0.217, follow: 0.38 },
    finesse: { wind: 0.11, windIA: 0.217, follow: 0.42 }, // colocado: parte de dentro do pé, corpo abrindo
    chip: { wind: 0.09, windIA: 0.15, follow: 0.3 },     // cavadinha: pé por baixo da bola, sem continuação longa
  },
  // Resposta do botão do humano: o corpo arma desde o aperto e, solto o botão, a
  // bola sai em kickRelease (3 passos, 50 ms), no toque de passe e no chute. O passe
  // segurado além de kickTapTime ganha um balanço novo, de kickHoldSwing (s).
  kickRelease: 0.0666,
  kickTapTime: 0.15,
  kickHoldSwing: 0.1,
  // Quantos passos a mais o humano espera pelo pé certo na passada (passe: contam
  // do aperto; chute: da soltura). A resposta vale mais que o pé perfeito.
  kickFootPass: 3,
  kickFootStrong: 6,        // passe fatiado: a perna tem de voltar atrás antes de vir
  kickFootShot: 1,
  // Chute parado (ou bola parada): a continuação dura mais (multiplica follow) e
  // quem chutou fica no lugar até kickStillLock dela (fração) antes de sair.
  // O corpo não vem embalado: o preparo é de pelo menos kickStillWind, senão a
  // perna não tem tempo de armar e o passe parecia sair sozinho.
  kickStillWind: 0.1166,
  kickStillFollow: 1.45,
  kickStillLock: 0.65,
  passOverRun: 2.5,         // m/s a mais que a corrida com que o passe rasteiro sai do pé, no mínimo
  kickStillSpeed: 1.6,      // abaixo disso (m/s) o chute é "parado"
  // Bola adiantada no armar: a preparação espera o pé alcançá-la (no máximo isso a mais, s).
  kickReachWait: 0.12,
  primMin: 4, primMax: 8,   // passe de primeira: a perna arma entre tantos passos antes de a bola chegar ao pé
  kickReachGiveUp: 0.4,     // bola ainda fora do alcance do pé (touchReach) depois disso: o chute é desfeito sem tocar nela (s)
  volleyWind: 0.2, volleyWindMin: 0.1, // voleio: o balanço começa isso antes de a bola chegar ao pé (s); no rebote, no mínimo isso
  // Goleiro
  diveTime: 0.5,
  diveSpeed: 4.8,         // impulso lateral máximo do mergulho (com o alcance dos braços, ~3 m em meio segundo)
  diveUpMax: 1.3,         // quem fica caído mais tempo (vencido no gol) só levanta no fim, neste tempo
  diveTeto: 6.2,         // e o do impulso de fato, que leva a mão (e não o corpo) até a bola
  diveRampa: 0.1,        // quanto a perna leva para empurrar (s)
  diveDesliza: 11,       // depois de bater no chão ele ainda desliza, freando a isto (m/s²)
  gkBraco: [1.12, 0.72], // do quadril à bola na hora em que a mão chega nela: voando esticado, e caindo ao lado (m)
  diveRecoverCurta: 0.55, // caiu ao lado, sem voar: levanta antes
  diveRecover: 0.85,       // tempo no chão até levantar (vira de frente, ajoelha, sobe)
  gkJumpTime: 0.55,        // salto na saída do gol para a bola alta (pico na metade)
  gkJumpFrom: 1.9,         // bola acima disso no ponto da saída: ele salta
  gkDiveReach: 1.35,
  // Bote por tempo: a bola só anda quando o pé encosta, então ganha quem chega
  // nela enquanto está longe do pé do adversário. tackleWindow é a distância
  // bola–adversário acima da qual o pé do defensor chega primeiro.
  tackleTime: 0.28,         // 'poke' (esticar o pé): rápido, bola sai espirrada
  tackleSpeed: 8,         // teto do corpo no bote (m/s); o impulso é só o que falta para o pé chegar
  pokeReach: 1.15,
  pokeWind: 0.03,           // prepara: antes disso o pé não encosta (s); a perna sai de
  pokeShort: 0.88,          // pokeShort (m) e chega a pokeReach em pokeFull
  pokeFull: 0.11,
  blockWind: 0.12,          // 'block' (entrar com o corpo): demora a armar, mais forte
  blockTime: 0.38,
  blockSpeed: 6.9,
  blockReach: 0.95,
  // Corpo de quem se joga (lunge.js): aceleração (m/s²) e quanto ela muda num passo;
  // giro (rad/s) e quanto ele muda num passo.
  lungeAcc: 27.5, lungeJerk: 11,
  lungeYaw: 9.4, lungeYawStep: 1.8,
  // Janelas na escala da condução atual: a bola fica de 0,30 a 0,37 m do corpo no
  // trote e de 0,26 a 0,49 m no pique (antes ficava de 0,46 a 0,75 m, e as janelas
  // eram maiores). Sem cercar, o bote só ganha no fim do toque longo do pique;
  // cercando, ganha em boa parte do ciclo.
  tackleWindow: 0.47,       // distância bola–adversário em que o bote tem 50% de chance
  attrSway: 1.8,            // as notas de técnica pesam isto a mais longe da média (as do corpo, em NOTAS)
  duelSway: 0.35, duelSwayHu: 0.22, // no bote: chance por ponto de desarme menos drible, entre dois da IA e com quem joga no meio
  tackleSlope: 2.2,         // quanto a chance muda por metro de margem
  tackleHoming: 5,          // bote do humano: quanto o pé acompanha a bola (rad/s)
  jockeyWindow: 0.09,       // cercando, a janela aumenta (precisa da bola menos longe)
  blockWindow: 0.07,
  closeWindow: 0.05,        // condução curta: bola mais colada
  shieldWindow: 0.18,       // protegendo a bola com o corpo
  heldWindow: 0.25,         // parado com a bola há tempo demais: quanto a janela encolhe
  behindWindow: 0.2,        // por trás, com o corpo do adversário no caminho
  touchGuard: 0.07,         // logo depois de um toque o pé está na bola: perde
  missRecoverPoke: 0.55,    // bote errado: fica para trás
  missRecoverBlock: 0.8,
  foulChanceBehind: 0.35,   // bote errado por trás vira falta
  foulChanceBlockBehind: 0.5,
  foulChanceLate: 0.25,     // bote atrasado (pé chega depois do toque) pega o jogador
  foulChanceBlockMiss: 0.32, // entrada com o corpo fora de hora derruba
  foulHuman: 0.55,          // o bote do jogador humano: a chance de falta cai a isto
  // Quanto cada falta derruba: caiu, o juiz apita; ficou de pé e com campo à frente, vantagem.
  foulFall: { behind: 0.5, block: 0.7, late: 0.45, slide: 0.8, slideBehind: 0.9 },
  foulChanceSlide: 0.12,    // carrinho de frente que pega o jogador
  // Cercar (sem a bola): de frente para quem tem a bola, passos laterais rápidos
  jockeySpeed: 4.3,
  jockeyDist: 1.7,          // distância que a ajuda tenta manter, do lado do gol
  jockeyGain: 2.4,          // força da ajuda (1/s) e teto dela (m/s)
  jockeyAssist: 2.0,
  jockeyIntercept: 1.25,    // alcance a mais para cortar passe
  jockeyedRange: 3.2,       // quem tem a bola está "cercado" com o marcador a essa distância, de frente
  // Proteção de bola (cercar com a bola e marcador perto) e disputa de ombro
  shieldRange: 1.9,
  shieldFactor: 0.5,        // fração do trote protegendo
  duelTake: 0.25, duelTakeStr: 0.25, // ganhou o corpo e chegou na bola: chance de sair com ela, e quanto a força a mais soma
  duelPush: 0.9,            // empurrão lateral máximo no ombro a ombro (m/s)
  staminaDrain: 0.085,      // por segundo correndo (≈12 s de pique)
  staminaJog: 0.04,         // recuperação trotando
  staminaRest: 0.1,         // recuperação parado
  // Condução: a bola só anda quando o pé encosta
  touchReach: 0.95,         // até onde o pé alcança a bola para tocar
  kickReach: 1.05,          // até onde dá para passar ou chutar
  kickArma: 0.17,           // com a bola adiantada, quem joga arma o passe ou o chute quando o pé vai alcançá-la em menos que isto (s)
  guardaMax: 75,            // por quanto tempo o comando dado com ela longe fica guardado enquanto ele a busca (passos)
  gkPunchArm: 0.8,         // soco: distância do ombro (1,8 m, no salto) à bola na hora do contato
  gkArmReach: 0.8,         // goleiro mergulhando ou caído: quanto a mão alcança acima/abaixo da altura do corpo
  gkThrowWind: 0.42,       // goleiro repondo com a mão: a bola vai atrás e volta com ela (s) e continuação
  gkThrowFollow: 0.45,
  gkThrowOver: 0.36,       // força (0 a 1) acima da qual ele lança por cima do ombro em vez de rolar
  gkPuntFootY: 0.3,        // chutão do goleiro: a bola cai das mãos até esta altura e aí o pé bate
  reage: 0.12,              // bola que acabou de sair de um pé: ninguém além do destino do passe a domina antes disso (s; no corpo ela bate)
  footReach: 0.7,          // alcance real da perna, do quadril: todo toque da condução, o domínio e o bote limpo acontecem com a bola até aqui
  looseDist: 2.0,           // bola que escapou além disso do dono (IA ou humano) vira bola solta (carry.js)
  touchAnim: 0.16,          // duração do movimento da perna no toque
  directedTouch: true,      // primeiro toque direcionado com o direcional apertado
  touchLead: 0.3,         // a que distância do corpo (à frente) a bola vai estar na hora do próximo toque
  touchFar: 0.63,         // e a mais longe que ela vai entre um toque e outro com alguém por perto (m)
  touchLongo: [0.95, 1.2], touchVira: 0.85, // com espaço à frente ela vai mais longe: trotando, no pique (muda com a nota de drible, NOTAS.escapa) e virando (m)
  touchPausa: [14, 9],    // quem joga não dá um toque em cima do outro: tantos passos entre eles, no mínimo (e em condução curta)
  touchEspaco: [3.2, 6],  // o adversário mais perto de onde ela vai: a menos disto, toque curto; a mais, comprido (m)
  touchEspacoIA: [5, 8.5, 10], // o mesmo para a IA, que não vê o bote vindo; e o que ela quer para dar o mais comprido dela
  touchCalma: 0.3,        // e, recém-dominada, ela ainda está decidindo: por tanto (s), só toque curto
  // Dribles
  closeFactor: 0.7,         // condução curta: fração do trote
  skillCooldown: 0.12,      // curto: dá para emendar um drible no outro
  skillStamina: 0.04,
  // Dribles de skills.js (motor em carry.js). A bola segue o caminho do drible
  // só por velocidade; o erro até o caminho é corrigido por um ganho com teto.
  sklForca: 1.6,            // corpo no drible: quanto ele freia, vira e arranca a mais que correndo (MOVE)
  sklPasso: 11.5,           // e o máximo que a aceleração muda num passo (m/s²)
  sklGiro: 9.5,             // giro máximo do corpo (rad/s)...
  sklGiroVolta: 13,         // ...nos de volta inteira (roleta)...
  sklGiroPasso: 1.85,       // ...e o quanto ele muda num passo
  sklGanho: 1.5,            // o drible sai no máximo tanto acima da velocidade de entrada (m/s)
  sklKMin: 0.7,             // parado, a saída ainda é esta fração da arrancada da ficha
  sklRola: 0.2,             // o último toque do drible manda a bola para onde ela encontra o pé tanto tempo depois do fim (s)
  sklGuina: 0.5,            // no último toque a saída se inclina até tanto (rad) para o rumo do analógico
  sklGain: 18,              // sola em cima da bola: correção até o caminho do drible (1/s)
  sklCorrMax: 4,            // teto dessa correção (m/s): nunca vira salto
  sklWait: 24,              // bola longe do pé no comando: o drible espera por ela até tantos passos
  sklWaitJ: 48,             // (o de quem joga, que aperta o passo até ela)
  sklSlackF: 0.28,          // o drible sai na hora se a bola vai estar a menos disso (m) do ponto do primeiro toque, para a frente
  sklSlackS: 0.2,           // e para os lados
  sklBusca: 2.5,            // bola solta de propósito: quanto o corpo desvia para reencontrá-la (m/s)
  sklVacaLado: 0.85,        // drible da vaca: a que distância do marcador a bola passa (m)
  sklHoldExit: 0.35,        // depois do drible, segura a velocidade de saída (sem acelerar)
  sklChainErr: 0.05,        // chance de erro a mais por drible emendado sem toque normal no meio
  sklQueue: 0.5,            // empurrão fora da janela de emenda fica guardado (s)
  sklLarga: 0.3,            // levantou a bola para o voleio: por tanto tempo ele não a domina (s)
  sklLooseReach: 0.7,       // bola solta de propósito (caneta, chapéu...): adversário a essa distância fica com ela
  sklFeintDist: 5,          // fintas avaliadas para defensores da IA até essa distância (m)
  sklFeintGain: 2.6,        // multiplica a chance de a IA cair na finta (com 1 quase ninguém caía)
  slideTime: 0.6,
  slideReach: 1.25,
  slideWind: 0.12,          // carrinho: o impulso (s), quanto ele soma ao embalo (m/s) e entre que velocidades fica...
  slidePush: 2, slideMin: 6, slideTop: 9.4,
  slideDecel: 13,           // ...e quanto a grama freia (m/s²)
  gkReach: 1.0,
  // Encaixe: a bola agarrada segue voando até esse ponto do corpo (alcance dos
  // braços, m; no mergulho os braços vão esticados) e só ali para nas mãos.
  gkCatchArm: 0.5,
  gkCatchArmDive: 1.15,
  gkSpeed: 4.9,
  gkReaction: 0.2,
  // Jogo aéreo
  headTop: 1.95,            // altura da bola que um salto pequeno já alcança com a testa
  headMax: 2.45,            // e a mais alta, no maior salto
  headLow: 1.15,            // abaixo disso a bola é de peito, coxa ou pé
  headReach: 0.62,          // o goleiro conta que alguém cabeceia a bola a essa distância horizontal (m)
  // Cabeceio para o gol: força parado e no embalo (m/s); erro (m) e quanto cresce por metro até o
  // gol; com alguém disputando; quanto o humano erra menos; e de que ponto entre o meio do
  // gol e a trave a IA já mira (0 a 1; o humano, de 0,6).
  head: { still: 8.5, run: 12.8, err: 0.95, errPerM: 0.23, duel: 1.4, human: 0.55, canto: 0.15 },
  // Afastar pela linha de fundo (IA): até quantos m da linha, e a chance de frente para o
  // próprio gol (back) ou de lado com o atacante colado (side).
  cornerOut: { line: 16, back: 0.8, side: 0.4 },
  volleyChance: 0.55,       // IA: chance de bater de primeira numa bola que cai na área
  // Passe pela duração do botão (kicks.js, match.js). Toque mais curto que
  // pasTapTime é o passe automático (força certa para chegar); segurando, a
  // força cresce até pasChargeTime depois disso e o passe sai sozinho no máximo.
  pasTapTime: 0.08,
  pasChargeTime: 0.5,
  // Passe rasteiro: [distância (m), velocidade com que a bola chega no companheiro (m/s)].
  // De perto vai macia, para o pé dele; no meio, firme; de longe já chega morrendo. Passe
  // que chegava mais firme de longe tirava ~0,7 gol por partida da IA (docs/bateria.js, partidas).
  pasArrive: [[4, 6.6], [9, 8.3], [15, 8.8], [26, 7.3], [35, 6]],
  // Na quadra o chão é duro e quem marca está em cima: a bola chega firme.
  pasArriveQuadra: [[4, 9], [9, 10], [15, 9.5], [26, 7.7], [35, 6]],
  // Onde ele vai estar: quem corre (m/s, de um valor ao outro) segue a corrida, e a bola sai na
  // frente dele; quem só se ajeita para e a espera, e ela vai aonde ele freia (s do embalo de agora).
  pasRun: [3.2, 5], pasStop: 0.4,
  pasHoldExtra: 5,         // segurando tudo, chega isso a mais (passe firme)
  pasDriven: 4.5,           // passe forte rasteiro: chega isso a mais que o normal
  pasDrivenMin: 12.5,
  pasPrefNear: 6,           // distância preferida do alvo: toque curto...
  pasPrefFar: 30,           // ...e segurando tudo
  pasPrefWeight: 0.028,     // quanto essa preferência pesa (por metro)...
  pasAimWeight: 4.2,        // ...contra o ângulo entre ele e o direcional (por rad)
  pasAimSlack: [0.08, 0.2], // e até onde o ângulo não conta (rad): no analógico; no teclado, que só tem oito direções
  pasFreeMin: 8,            // mira livre (passe rasteiro): distância do ponto, toque curto...
  pasFreeMax: 34,           // ...e segurando tudo
  pasFreeArrive: 3.5,       // velocidade com que a bola passa pelo ponto mirado
  pasThroughArrive: 5,      // profundidade: chega devagar no espaço, para o companheiro alcançar
  pasThroughDriven: 9.5,
  pasThroughLeadMax: 22,    // quanto à frente do companheiro a bola pode ir (m)
  pasLobFreeMin: 16,        // mira livre no lançamento
  pasLobFreeMax: 50,
  pasLobElev: 32,           // elevação do lançamento (graus) e do lançamento tenso (LB)
  pasLobAlt: [0.2, 0.8, 1.25], // a que altura o lançamento chega a quem está livre (m): pé, coxa ou peito, ao acaso
  pasLobElevLow: 17,
  spCornerVMax: 26.5,       // teto da saída do escanteio (m/s)
  // Bola parada (restarts.js). Lateral com as mãos: alcance e altura de saída.
  spThrowMin: 6,
  spThrowMax: 24,
  spThrowHeight: 2.05,      // bola sobre a cabeça, nas mãos
  spThrowElev: 30,
  spThrowWind: 0.45,        // arremesso: bola atrás da cabeça, arco e soltura (s) e continuação
  spThrowFollow: 0.4,
  // IA cobrando: espera no máximo isso (s) antes de cobrar sozinha.
  spAiWait: { throwin: 1.1, corner: 2.6, freekick: 1.8, kickoff: 0.45, penalty: 1.2, goalkick: 3.5, kickin: 0.8 },
  spHumanWait: 30,          // humano: a barreira desfaz depois disso sem cobrar
};

// Níveis da IA. think: intervalo entre decisões com a bola (s) · read: chance
// de enxergar a hora certa do bote quando ela aparece (por passo) · rash: bote
// fora de hora (por passo, com a bola ao alcance) · margin: folga exigida na
// leitura do bote (m) · tackleCd: espera entre botes · passErr: erro de mira do
// passe (rad) · gkReact: atraso a mais do goleiro (s) · press: velocidade da
// pressão · cut: vontade de sair para cortar passe · shotRange: alcance do chute ·
// block: gosto pela entrada com o corpo · lag: atraso para reagir ao drible (s) ·
// jockeyDist: distância do cerco · assist: quanto a IA se ajeita no cerco ·
// attr: soma em todos os atributos do time (o fácil corre, passa e chuta pior).
// Chaves ai* (src/sim/ai.js): aiRecv: quanto demora a primeira decisão de quem
// recebe com marcador perto (s) · aiDribRead: leitura do drible do adversário
// (soma no desarme: espera a finta passar e entra na janela vulnerável) ·
// aiBite: chance de quem lê mal ir no primeiro movimento do drible · aiDrib:
// vontade de driblar (multiplica vontadeDeDriblar de skills.js).
// Chaves hu* (src/sim/defense.js), contra o jogador humano: huTackle: ajuda na
// chance do bote dele · huMiss: tempo a mais que ele fica para trás ao errar o
// bote (s) · huBurst: arrancada de quem escapou do bote dele (s) · huRead:
// a cada toque dele na bola, chance de a IA enxergar a hora do bote · huKeep: quanto cai a chance desse bote · huGk: ajuste
// na reação do goleiro que enfrenta o humano (s; o chute mirado dele entra mais) ·
// huOwnGk: atraso a mais (s) do goleiro do próprio humano (IA, sempre 'normal').
// Calibrado com ia.bot nas sementes 3100–3111, 3300–3309 e 3400–3411 (o 'normal' fora das chaves hu*
// também vale na demo IA×IA; 'easy' e 'hard' só valem contra o humano).
// Recepção do passe (receive.js): o preço de encontrar a bola em cada ponto do caminho dela.
export const RECEBE = {
  pressa: [0.35, 1.3],      // por segundo de espera: livre, e com o marcador em cima
  livre: [2.5, 6],          // a quantos metros está o marcador, em cada caso
  ataca: 0.9,               // quem joga segura a corrida: vai buscá-la, isto a mais
  forca: 6.5, pe: 0.35,     // mudar o embalo com esta aceleração (m/s²) custa 1; o pé alcança isto (m)
  veloz: 0.03,              // chegar correndo (acima de 4,5 m/s, ao quadrado)
  alta: [0.22, 0.9],        // pegá-la no ar: com o corpo, e de cabeça
  gosto: 0.075,             // por metro mais para o lado a que o jogo vai
  risco: 3, folga: 0.3, reage: 0.15, // por segundo em que um adversário chega antes (com esta sobra, contando o que ele demora a reagir)
  fica: 0.08,               // e quanto a escolha nova tem de ser melhor para ele mudar
  antes: 0.08,              // livre, está no lugar um instante antes dela (s)
  antesDaLinha: [0.45, 0.6], // e este tanto antes da linha dela (m; marcado, livre): ela cruza uns 0,3 m à frente dele
  linha: 0.4,               // não marca encontro a menos disto da linha do campo (m)
  passa: [0.25, 0.3],       // a que vem de trás: no encontro ela está isto à frente dele, e isto ao lado (m)
  abre: 0.6,                // de frente para ela, com o corpo aberto até isto para o lado do jogo (rad)
};

// Domínio e peso da bola (sim/dominio.js).
export const DOMINIO = {
  baixa: 0.27,              // abaixo desta altura (m) é bola de pé no chão
  // Cada parte: até que altura a bola é dela; a que distância do eixo do corpo está o centro da
  // bola no contato (r, m) e até que ângulo da frente (leque, rad); quanto da velocidade sobra na
  // batida (mata) e a cada passo cedendo (freia), por no máximo tantos passos; e com que
  // velocidade ela sobe ao sair (m/s).
  chao: { mata: 0.42, freia: 0.62, passos: 4 },
  pe: { ate: 0.62, r: 0.54, leque: 1.45, mata: 0.4, freia: 0.55, passos: 4, sobe: 0.1 },
  coxa: { ate: 1, r: 0.36, leque: 1, mata: 0.36, freia: 0.5, passos: 5, sobe: 1.1 },
  peito: { ate: 1.38, r: 0.3, leque: 0.95, mata: 0.34, freia: 0.5, passos: 5, sobe: 0.6 },
  estica: 0.16,             // a que ia passar ao lado, o corpo ainda vai buscar a isto (m)
  passos: 0.4,              // passos cedendo por m/s de pancada
  leve: 4.5,                // mais fraca que isto (m/s) não empurra o pé
  firme: [7, 8],          // até que velocidade (m/s) a bola não foge dele: o pior pé, e o que a técnica soma
  sobra: [0.01, 0.2],       // da pancada acima disso, quanto volta: a melhor técnica e a pior
  pula: 0.1,                // a rasteira forte ainda pula do pé: m/s para cima por m/s de pancada
  anda: 2.6,                // e enquanto ela cai ele anda, sem arrancar (m/s)
  cai: 0.2, frente: 0.42,   // a do corpo cai até esta altura isto à frente dele, e o pé a pega (m)
  dura: 0.6,                // por quanto tempo o desenho a acompanha (s)
};

// Quanto cada nota pesa em campo (match.js, nota): de que atributo sai, e o que ela multiplica em
// quem tem a pior (0) e a melhor (1). Na média (0,5) é sempre 1: o jogo de quando os 22 eram iguais.
// Num elenco comum as notas vão de uns 0,3 a 0,8.
export const NOTAS = {
  // O corpo: até onde ele chega acima do trote; sair do lugar; parar, virar e girar; e o fôlego que o
  // pique gasta e o que ele recupera.
  pique: ['pace', 0.8, 1.2],
  arranca: ['accel', 0.5, 1.5],
  freia: ['accel', 0.78, 1.22], vira: ['accel', 0.74, 1.26], gira: ['accel', 0.84, 1.16],
  cansa: ['stamina', 1.5, 0.5], descansa: ['stamina', 0.65, 1.35],
  // Com a bola: a velocidade, a curva e a freada com ela no pé, a que distância dele ela vai no toque
  // seguinte; e quanto tempo o pé leva para matar uma bola forte.
  conduz: ['dribbling', 0.9, 1.06], leva: ['dribbling', 0.82, 1.18], adianta: ['dribbling', 1.35, 0.75],
  amortece: ['firstTouch', 1.5, 0.6],
  escapa: ['dribbling', 1.25, 0.72], // (e, com espaço, até onde ela foge do pé entre um toque e outro)
  // Batendo nela: o erro do chute, a força dele (metade da técnica, metade das pernas), o do cruzamento,
  // o do cabeceio e a força dele.
  chuta: ['shooting', 1.6, 0.45], bate: ['shooting', 0.97, 1.03], perna: ['strength', 0.96, 1.04],
  cruza: ['passing', 1.55, 0.45], testa: ['heading', 1.55, 0.5], cabeceia: ['heading', 0.88, 1.12],
  // O passe: quanto a escolha da IA sai ao acaso.
  enxerga: ['vision', 1.9, 0.2],
};
// Erro do pé sem ninguém em cima, para quem tem a pior nota de passe (cai com o quadrado do que falta
// para a melhor): o rumo (rad) de cada passe e a força (fração).
export const PE_TORTO = { pass: 0.036, through: 0.044, lob: 0.04, forca: 0.09 };

export const DIFFICULTY = {
  easy:   { think: 0.36, read: 0.08, rash: 0.012, margin: -0.05, tackleCd: 1.5, passErr: 0.05, gkReact: 0.18, press: 0.82, cut: 0.6, shotRange: 1, block: 0.15, lag: 0.5, jockeyDist: 2.3, assist: 0.4, attr: -0.1,
    aiRecv: 0.3, aiDribRead: 0, aiBite: 0.6, aiDrib: 0.8, huTackle: 0.14, huMiss: 0.05, huBurst: 0, huRead: 0.3, huKeep: 0.25, huGk: 0, huOwnGk: 0.14 },
  normal: { think: 0.22, read: 0.22, rash: 0.004, margin: 0.03, tackleCd: 1.0, passErr: 0.01, gkReact: 0.14, press: 1, cut: 1, shotRange: 1, block: 0.3, lag: 0.36, jockeyDist: 1.8, assist: 0.7, attr: 0,
    aiRecv: 0.12, aiDribRead: 0.2, aiBite: 0.45, aiDrib: 1, huTackle: -0.04, huMiss: 0.4, huBurst: 0.3, huRead: 0.3, huKeep: 0.22, huGk: -0.13, huOwnGk: 0.3 },
  hard:   { think: 0.15, read: 0.34, rash: 0.001, margin: 0.06, tackleCd: 0.85, passErr: 0, gkReact: 0.04, press: 1.04, cut: 1.25, shotRange: 1.1, block: 0.45, lag: 0.32, jockeyDist: 1.7, assist: 1, attr: 0.1,
    aiRecv: 0.06, aiDribRead: 0.35, aiBite: 0.35, aiDrib: 1.1, huTackle: -0.15, huMiss: 0.7, huBurst: 0.45, huRead: 0.4, huKeep: 0.16, huGk: -0.22, huOwnGk: 0.38 },
};

// IA com a bola e na defesa (src/sim/ai.js), fora do que muda por nível.
export const AI_PLAY = {
  aiDribStars: [0, 0.2, 0.4, 0.8, 1.05, 1.2], // vontade de driblar por estrelas (1★ quase não arrisca)
  aiDribZone: [0.08, 0.6, 1, 1.3],  // por zona: terço de defesa, meio, terço de ataque, perto da área
  aiDribEscape: 0.5,      // pressionado e sem passe: a zona pesa no mínimo isso (o drible é a saída)
  aiDribPress: 2,         // e a vontade multiplica por isso (o bote em quem só conduz quase sempre ganha)
  aiShotPow: [0.3, 0.5, 0.65, 0.25], // força do chute normal: perto (<9 m), médio (<19 m), longe; mais até o último ao acaso
  passForward: 0.4,       // passe: quanto vale cada metro à frente (era 0,3)
  passLine: 0.35,         // e cada adversário que ele deixa para trás
  passOut: 0.6,           // lado cheio: quanto vale sair dele, por adversário a mais na volta
  passBack: 1.5,          // devolver logo a quem acabou de tocar, sem ninguém correndo
  drivenFrom: 22,         // daí em diante (m) prefere o passe rasteiro forte
  // Soltar ou seguir: o passe tem de valer mais que carryWorth (mais o campo livre à
  // frente); o que ele pede cai carryTire por segundo com a bola, e readBonus se já
  // sabia o que ia fazer antes de receber (chance readAhead × leitura do nível).
  carryWorth: 5.5, carryTire: 1.6, readAhead: 0.6, readBonus: 2.5,
  recebeGol: 0.35,        // livre, quem recebe já se vira para o gol (0 a 1, receive.js)
  carryCalm: 4, carryCalmT: 1.4, // livre, o passe vale isto a menos assim que ele domina, e volta ao normal em tanto (s)
  carryNear: 3,            // com o marcador a menos disso (m), solta no primeiro passe que servir
  passTurn: 2.2,           // passe para quem está às costas de quem tem a bola: quanto ele vale menos
  // Passe de primeira: chance por bola com alguém em cima e livre (com nota média de passe), e quanto ele tem de valer.
  primTight: 0.36, primFree: 0.18, primWorth: 4,
  carryAim: 3, carryFree: 0.28, carryBend: 0.55, // rumo da condução: objetivo, campo livre e embalo
  carryTurn: [5, 2.8],    // quanto o rumo pedido gira por segundo, no trote e no pique (rad/s)
  cutIn: 0.35,            // na ponta: chance de cortar para o meio em vez de ir ao fundo
  passWait: 0.8,          // segura a bola até tanto (s) por uma corrida que ainda vai ficar pronta
  // Inversão: com tantos adversários em volta (16 m), procura alguém sozinho do outro lado.
  switchCrowd: 4, switchRate: 0.12, switchMin: 24, switchFree: 7, switchCd: 10, // adversários, chance, largura (m), folga dele (m), espera (s)
  // Sem a bola (ai-defense.js, ai-duel.js).
  chaseHold: 0.45,        // quem vai na bola só troca se outro chega isso antes (s)
  chaseBehind: 0.35,      // quem ficou para trás do lance conta isso a mais (s)
  chaseCB: 0.3,           // zagueiro longe da área conta isso a mais: quem sai é o meio (s)
  adiante: 9,            // bola recém-adiantada (toque comprido): só decide outra coisa a tantos passos de alcançá-la
  vaiNaSolta: 0.12,       // adiantaram a bola: vai nela mesmo chegando isto depois do dono (s)
  // Adiantar a bola (adianta.js): chance por decisão, de que velocidade em diante (m/s), quanto mais rápido que o
  // marcador para querer sempre (m/s), até onde conta o marcador (m), a folga mínima sobre ele (s) e quanto ele demora a reagir (s).
  adiQuer: 0.5, adiVel: 4.2, adiVantagem: 0.7, adiPerto: 7, adiFolga: 0.1, adiReage: 0.15,
  cutLead: 0.22,          // corta o passe se chega isso antes de quem o espera (s, dividido pela vontade do nível)
  coverDist: 7,           // cobertura: atrás de quem pressiona, na diagonal (m)
  coverHold: 1.4,         // e quem assume fica nela pelo menos tanto (s), salvo se outro estiver muito mais perto
  exits: 2, exitRange: 17, // na pressão: quantas saídas fecham junto, e até onde (m)
  markRange: 21, markMax: 2, markCross: 4, // marcação individual perto do gol: até essa distância (m) e quantos; com a bola na ponta, para o cruzamento
  shade: 0.45,            // cerco: quanto fecha por dentro, para o atacante ir para fora (m)
  chaseLead: 1.4,         // passado: corre para onde o outro vai estar em até isso (s)
  sideOn: 0.42,           // corpo de lado no cerco (rad)
  helpMargin: 0.04,       // bote com a cobertura perto: folga a menos exigida (m)
  heldFrom: { easy: 3.2, normal: 2.2, hard: 1.5 }, heldRate: 0.06, // humano parado com a bola há tanto (s): entram nele, com esta chance por passo
  aiKickBite: 0.12,       // bote com o passe ou o chute do outro já armado: fração das vezes
  passShot: 2,            // e quanto vale achar alguém em posição de chute na entrada da área
  shotFrom: 1.1,          // alcance do chute de todos os níveis (× 13, 19 e 27 m, ver decide)
  shotMid: 0.75, shotFar: 0.22, // chance por decisão de chutar da entrada da área e de fora dela, com espaço
  crossFrom: 11, crossPress: 4, crossEarly: 0.03, // cruzamento: a que distância da linha de fundo sai sempre (m); antes, só com marcador a tanto (m) ou por esta chance
  crossAir: 2.3,         // pelo ar: quanto vale a chegada média
  crossMin: 4.4,         // e quanto o melhor alvo tem de valer (ai-pass.js, crossFor); senão a bola volta e a jogada recomeça
  crossWait: 0.45,       // e quanto espera os companheiros atacarem a área, se dá tempo (s)
  runRate: 0.006,        // corrida nas costas: chance por passo de alguém arrancar
  runPrep: 0.45,         // antes de ir, vem para a bola por tanto (s)
  runHold: 0.45,         // chega à linha em tanto (s): o resto da velocidade corre ao longo dela, daí a curva
  runRest: 4.5,          // descanso médio depois de uma corrida (s)
  thirdRate: 0.22,       // terceiro homem: chance de alguém arrancar quando um passe sai
  overRate: 0.02, overCd: 7, overTime: 3, // ultrapassagem: chance por passo com o ponta prendendo o marcador, espera e duração (s)
  oppRate: 0.6,          // um vem buscar: chance de outro ir, no movimento contrário
  supportDist: 10,       // apoio: distância de quem tem a bola (m)
  legsLow: 0.25, legsFull: 0.55, // abaixo desse fôlego só trota até o lugar dele, até recuperar este outro
  openBody: 0.7,         // parado sem a bola, quanto abre o corpo dela para o gol (rad)
  settleAtt: 0.2, settleDef: 0.42, // quanto o lugar pedido demora a valer, com e sem a bola (s): tira a corrida que vai e volta
  space: 7, spaceOwner: 8.5, // com a bola: folga que cada um guarda de um companheiro e de quem tem a bola (m)
  aiThrough: 0.35,        // corrida de companheiro: chance de alguém a ver e lançar nele (× leitura do nível)
  throughOver: 6,         // por cima da defesa, só com tanto campo livre em volta de onde a bola cai (m)
  throughMargin: 0.15,    // e a vantagem que ele precisa ter no ponto do passe (s)
  aiShotIn: 0.7, aiShotErr: 2, // chute da IA: até quanto do canto ela abre mão, e erro de mira a mais (×)
  acroTenta: 0.22, acroMin: -0.2, // finalização no ar: com que frequência ela tenta, e o quanto a bola tem de pedir (acrobatics.js)
  aiShotBlocked: 0.7,    // defensor fechando a linha do chute: chance de não chutar (drible ou passe antes)
  aiShotFacing: 0.2,      // só chuta virado para o gol (cosseno entre o corpo e o gol); de costas, gira antes
  aiTurnT: 0.1,           // ...e decide de novo depois disso (s)
  aiHeadOnSpeed: 4.8,     // quem conduz acima disso (m/s) vindo de frente para o marcador...
  aiHeadOn: 1,            // ...leva o bote de corpo com essa fração da leitura do nível (por passo)
  aiSideMargin: 0.2,      // ombro a ombro com quem conduz embalado: folga a menos exigida para o bote (m)
  aiCoverFront: 0.5,      // o segundo homem na pressão dá o bote se está isso (m) à frente de quem tem a bola e o primeiro ficou para trás
  aiGkGap: 7,             // goleiro adversário com a bola na mão: quem ia na bola espera a essa distância
  aiHumanReach: 1,        // passe: folga a mais (m) na linha perto do jogador humano (× leitura do nível)
  aiDribCd: 1.6,          // espera mínima entre dois dribles do mesmo jogador (s); craque espera menos
  aiDribCrowd: 0.45,      // saída do drible com mais adversários perto: a vontade cai a isso
  aiDribExit: 0.6,        // depois do drible certo, quanto tempo segue embalado na saída (s)
  aiMateCd: 3.5,          // companheiro do humano: espera entre dois botes dele no time (s)
  aiMateRead: 0.5,        // fração da leitura do nível que o companheiro usa (bote com parcimônia)
  aiMateMargin: 0.06,     // folga a mais que ele exige
  aiMateHuman: 2.2,       // com o humano a essa distância de quem tem a bola, o bote é do humano (m)
  // Comandos de companheiro (ai.js): LB no toque com a bola pede a corrida em
  // profundidade (runCue), RB no toque chama para vir buscar (callShort). A IA
  // usa os dois entre os próprios jogadores.
  cueRunTime: 3.2,        // duração da corrida pedida pelo humano (s)
  aiRunTime: 1.9,         // duração do desmarque da IA (s)
  runOnside: 0.8,         // até o passe sair, quem corre fica isso (m) atrás da linha de impedimento
  runMateRate: 0.85,       // companheiros do humano pedem a corrida sozinhos com essa fração da frequência da IA
  // Tabela (tabela.js): quem tocou corre para receber de volta.
  tabRate: 0.5, tabMin: 1.6, // a IA vai com esta chance, se o melhor lugar vale isto
  tabTime: 2.4, tabEvery: 0.25, tabStick: 0.7, // dura (s); refaz a conta a cada tanto (s) e só troca de lugar com esta folga
  tabSide: 3.7,           // de lado, de frente para a bola (m/s)
  tabLook: 0.3,           // quem o marcava fica olhando a bola por tanto (s)
  tabBack: 1.6,           // quanto a mais vale, para quem recebeu, devolver nele
  cueShortTime: 2.6,      // quanto tempo quem veio buscar fica oferecendo (s)
  cueShortDist: 8,        // a que distância de quem tem a bola ele para (m)
  cueShortLane: 1.8,      // folga mínima da linha do passe até o adversário mais perto (m)
  aiShortPress: 3.4,      // IA: adversário a essa distância de quem tem a bola faz um companheiro vir buscar
  aiShortCd: 2.5,         // espera entre dois "vem buscar" da IA no time (s)
  mateShortCd: 6,         // companheiros do humano, por conta própria: espera maior...
  mateShortChance: 0.8,   // ...e quase sempre alguém vem
  recoverDist: 5,         // sem a bola, longe isso (m) do lugar e com a bola atrás dele: volta;
  recoverRun: 34, recoverJog: 66, // ...no pique com a bola a menos disso do nosso gol, e só trotando com ela mais longe que o segundo (m)
};

// Cruzamento (src/sim/crosses.js). v0 + vd por metro: velocidade de saída, até vMax (m/s); y:
// altura em que a bola chega ao ponto (m); t0 + td por metro: tempo de voo que isso dá (s; medido);
// giro e top: efeito (rad/s). x: os lugares, a tantos metros da linha de fundo; z: de lado, + é o
// lado de quem cruza.
export const CROSS = {
  high: { v0: 13.5, vd: 0.36, vMax: 23.5, y: 2.2, t0: 0.2, td: 0.05, giro: 32, top: -4, x: [5, 6.5, 8, 9.5, 11], z: [-8, -6.5, -5, -3.5, -2, -0.5, 1, 2.5, 4, 5.5] },
  near: { v0: 16, vd: 0.36, vMax: 26, y: 1.5, t0: 0.16, td: 0.0445, giro: 20, top: -2, x: [4.5, 5.5, 6.5, 8], z: [0, 1.5, 3, 4.5, 6] },
  vTopo: 27,              // de longe, a bola pode sair a até isto para chegar na altura (m/s)
  erroRumo: 0.045, erroAlcance: 1.8, // erro para nota de passe 0,4 (± rad, ± m)
};

// Goleiro com leitura (src/sim/keeper.js). Atributos do goleiro (p.attrs:
// reflexes, reach, handling, positioning, rushing, kicking; 0,5 = média) mexem
// em cima destes números.
export const KEEPER_AI = {
  gkAngleMin: 1.1,      // fechando o ângulo: distância mínima da linha do gol (m)
  gkAngleMax: 3.3,      // máxima com o atacante de frente (mais que isso e a cavadinha da IA entra)
  gkSweepMax: 8,        // líbero: quanto sai com a bola longe, atrás da própria zaga
  gkRushDist: 24,       // um contra um: atacante sozinho a menos disso do gol
  gkSmotherReach: 1.8,  // alcance do abafa (mãos e corpo no chão)
  gkSmotherFoot: 0.2,   // bola a até isso do pé do atacante está colada (abafa mal)
  gkSmotherWait: 1.5,   // colada: espera o toque longo enquanto o atacante está mais longe que isso
  gkAbre: 0.24,         // na quadra: da reação até o braço todo aberto (s)
  gkSpread: 1.15,       // saindo no atacante, chute de perto: abre braços e pernas e alcança isso a mais
  gkSmotherDown: { win: 0.8, block: 0.75, beaten: 0.85 }, // tempo no chão (s): cai, assenta e levanta
  gkSmotherFoul: 0.15,  // chegou tarde no pé: chance de derrubar (pênalti)
  gkSmotherRun: 0.3,    // atacante em pique (bola à frente do pé): a mais na chance do abafa limpo
  gkCatch: 0.9,         // chance base de segurar a bola que chega nele (menos a dificuldade do lance)
  gkBodyLat: 0.75,      // sem segurar, bola que vem a menos disso do alcance (de lado) bate no corpo
  gkClaimDepth: 8.5,    // cruzamento: até onde sai do gol para buscar (mais com rushing)
  gkClaimPass: 6.5,     // e com que velocidade (m/s) passa pelo ponto: ataca a bola, não para para esperá-la
  gkPunchCrowd: 2,      // atacantes disputando perto do ponto: soca em vez de agarrar
  gkPunchNear: 2.2,     // perto quer dizer isto, na hora em que a bola chega (m)
  gkPunchLow: 2.1,      // com um só por perto: agarra acima dessa altura (m), abaixo disputa e soca
  gkTurnLag: 0.12,      // cabeçada e voleio de perto: a bola muda de rumo e ele demora isto a mais (s)
  gkHeadRun: 5,         // cruzamento: velocidade (m/s) com que conta que o atacante chega para cabecear antes dele
  gkHeadMargin: 0.55,   // e quanto antes (s) o atacante tem de chegar para ele desistir de sair
  gkQuickThink: 0.45,   // reposição rápida: segura pelo menos isso antes de soltar
  gkWait: 1.1,          // reposição normal
  gkHoldMax: 4.2,       // ganhando no fim: segura até isso
  gkThrowMax: 24,       // até aqui lança com a mão; mais longe, chuta
  gkClearLane: 7,       // reposição: adversário na frente até isso (m), na linha da bola, faz esperar
  gkCurtaT: 0.27,       // bola ao lado dele, perto: a menos disso (s) de chegar, cai nela em vez de andar
  gkCurta: [0.3, 0.55], // ...se ainda faltar isto (m) para o corpo chegar: rasteira, e do joelho para cima
  // Na mão do jogador (src/sim/goleiro-controle.js):
  gkAnda: [2.6, 4.4],   // com a bola na mão, andando e com o pique apertado (m/s)
  gkSurdo: 0.2,         // o botão apertado até isso depois de agarrar não vale (era o bote do zagueiro)
  gkGuarda: 1.2,        // e o apertado ainda no chão fica guardado por isso (s)
  gkSegura: 8,          // sem comando, põe a bola no chão depois disso (s)
  gkSolta: 0.62,        // gesto de pôr a bola no chão (s) e a altura em que ela sai das mãos (m)
  gkSoltaY: 0.34,
  gkChutao: [50, 66],   // chutão: distância (m), quanto abre para os lados (rad) e elevação (graus)
  gkChutaoAbre: 0.3,
  gkChutaoElev: 42,
  gkBeat: 7,        // chance de a bola forte no limite do alcance passar pelos dedos
  gkTip: 0.45,          // mergulhando: dessas, quantas a ponta dos dedos ainda tira para escanteio (reflexo muda)
  gkTipV: 13,           // e o maior desvio que ela consegue (m/s)
};

// Time que pensa junto (src/sim/tactics.js). Distâncias em metros, no sentido
// do ataque do time.
export const TACTICS = {
  tacSense: { easy: 0.4, normal: 0.75, hard: 1 }, // quanto o nível lê o jogo (gatilhos, postura)
  // Linha da zaga: [distância da bola ao nosso gol, altura da linha] (m).
  tacLine: [[0, 4], [10, 7.5], [18, 11], [26, 15], [36, 19], [52, 24.5], [70, 30], [105, 40]],
  tacGapDM: 10.5,        // sem a bola: meio a isso da linha da zaga
  tacGapMF: 10.5,        // e ataque a isso do meio
  tacShiftBack: 0.31,    // quanto a zaga e o meio deslizam para o lado da bola (fração do z dela)
  tacShiftMid: 0.42,
  zoneBack: 0.35,        // quanto o zagueiro encosta em quem está na zona dele, longe do gol
  tacLineUp: 4.5,        // velocidade da linha subindo e descendo (m/s)
  tacLineDown: 7,
  tacLineStep: 5,        // bola saindo da nossa área: a linha sobe
  tacLineDrop: 6,        // lançamento possível nas costas: a linha recua
  tacLineCross: 4,       // cruzamento saindo: quanto ela corre para o próprio gol (m)
  tacLinePress: 2,       // pressionando: a linha acompanha
  tacPressTime: 1.8,     // quanto dura a pressão depois de um gatilho (s)
  tacContraFrom: 8,      // perdeu a bola daqui para a frente: pressão imediata, por tacContraTime (s), uma vez a cada tacContraCd
  tacContraTime: 2.6,
  tacContraCd: 7,
  tacLateFrom: 0.62,     // fração da partida em que a postura pelo placar começa a pesar
  tacLateFull: 0.9,      // e em que pesa toda
  tacBlockLosing: 7,     // perdendo no fim: o bloco sobe (m)
  tacBlockWinning: 5,    // ganhando no fim: o bloco recua (m)
  // Tática escolhida pelo técnico (time.tactics, docs/contrato.md): quanto cada
  // ajuste mexe no extremo. No meio (0 e 0,5) nada muda.
  tacMental: 0.7,        // mentalidade: soma na postura (bloco, corridas, chute de longe, pressa)
  tacPressTimeK: 0.6,    // pressão: duração a mais (fração) e leitura dos gatilhos (somada)
  tacPressSense: 0.3,
  tacPressHigh: 30,      // pressão alta: também pressiona a saída de bola até isso do gol deles (m)
  tacPressOff: 5,        // pressão baixa: no campo deles, quem vai na bola só cerca, a até isso (m)
  tacLineShift: 7,       // linha alta ou recuada (m)
  tacWidth: 0.17,        // largura do time, com e sem a bola (fração)
  // Desenho com a posse (tactics-attack.js): refeito a cada shapeEvery s; quem está
  // longe segue a bola com o atraso shapeCalm (s). Repartir os lugares: quanto pesa cada
  // segundo até lá, o lado trocado, a folga de quem já estava nele e a vez de cada centroavante (m).
  shapeEvery: 0.2, shapeCalm: 1.4, shapeSlow: 0.5, // (e quem está perto, mas não dá o passe curto, metade disso)
  slotTime: 4, slotSide: 6, slotStick: 5, slotSwap: 6,
  flankIn: 0.42, flankTime: 11, // cada lado: chance de o ponta jogar por dentro (o lateral abre), e de quanto em quanto tempo muda (s)
  breakMax: 6, breakTime: 6,    // contra-ataque: com até tantos adversários atrás da bola, o time acelera por tanto (s)
  // Espaço livre com a bola (meias, pontas, centroavante que vem buscar): a
  // cada posEvery s (±20%, cada um no seu tempo) procura em volta do ponto da
  // função o lugar com linha de passe e longe de marcador e de companheiro;
  // só troca se o novo for melhor por posStick, e arranca (pique) por posBurst s.
  posEvery: 0.6,
  posStick: 0.6,
  posBurst: 0.45,
  posRadius: 5,
  seeRate: [2.6, 5],     // a bola que cada um "vê" chega com atraso (1/s): ninguém vira no mesmo passo
  stSwap: [4, 7],        // centroavante: alterna pivô (vem buscar) e profundidade a cada tanto (s)
  laneCut: 0.4,          // sem a bola, quanto o meio puxa para a linha do passe de quem está na zona dele
};

// Comemoração do gol (celebration.js, celebration-mates.js; os gestos e os botões, em festa.js).
export const FESTA = {
  // Quanto a festa ao vivo dura (s): a da IA; a de quem joga, que cada comando estica até o teto;
  // e o que sobra dela depois da repetição, até a saída de bola
  // (na quadra sai gol a toda hora: quadra encolhe as duas primeiras).
  vivo: 4.8, humano: 5.4, estica: 2.8, teto: 16, resto: 1, quadra: 0.65,
  anda: 5.2, corre: 7.2,        // com o direcional todo, sem e com a corrida apertada (m/s)
  fora: 1.9,                    // até quantos metros além das linhas se pode ir
  buffer: 0.6,                  // por quanto tempo um gesto pedido espera a vez (s)
  embalo: [5.2, 0.95],          // deslize: cai de joelhos nesta velocidade (m/s), ou depois deste tempo (s)
  desliza: 4.4, curva: 0.6,     // escorregando: quanto perde (m/s²) e quanto dá para curvar (rad/s)
  ajoelhado: 1.7,               // parado de joelhos antes de levantar (s)
  sobe: { joelho: 0.85, remada: 1 }, // levantando do gramado (s)
  // Salto com giro: até que velocidade encurta a corrida antes de juntar os pés (m/s) e por quanto tempo no
  // máximo (s); agachado (s), impulso (m/s), parado na pose (s).
  arma: [3.1, 0.6], agacha: 0.27, salto: 3.5, pose: 1.3,
  parceiro: 14, desiste: 3.2,   // de até onde vem o companheiro chamado (m) e quanto se espera por ele (s)
  chamado: 6,                   // chamou e não havia ninguém: por quanto tempo o pedido vale quando eles chegam (s)
  toca: 0.98,                   // toca aqui: distância entre os dois (m)
  // Peitada: distância de onde saem do chão (m), agachados (s), impulso (m/s), distância no choque (m) e volta (m/s).
  peitada: { de: [1.75, 2.35], agacha: 0.14, vy: 2.55, junto: 0.46, volta: 1.1 },
  // Nas costas: de onde salta e onde fica (m atrás dele), altura (m), subida e descida (s), passo com ele em cima (m/s).
  cavalinho: { de: 1.05, tras: 0.27, alto: 0.4, sobe: 0.42, desce: 0.42, anda: 3.4 },
};

export const MATCH = {
  duration: 360,        // segundos reais de jogo
  displayMinutes: 90,   // o relógio mostra 90 minutos
  stoppage: 6,          // acréscimo máximo de cada tempo (s): espera o lance perigoso acabar
  advantageTime: 2.5,   // quanto dura a vantagem antes de o juiz deixar seguir
  advantageRoom: 6,     // campo livre à frente de quem sofreu para haver vantagem (m)
  // Parada antes da cobrança (parada.js): quanto o lance ainda corre até o corte (s);
  // depois de beatSkip um botão adianta. beatAfter: do corte até a bola valer.
  beat: { throwin: 0.7, corner: 0.9, goalkick: 0.9, foul: 1.3, offside: 0.9, penalty: 1.6, end: 1.9 }, // end: apito do intervalo e do fim
  beatSkip: 0.35, beatAfter: 0.5,
  // Gol sem comemoração (online, ou desligada nas opções): quanto a fase dura até a saída de bola (s), o tempo de a bola
  // morrer na rede. Com ela (Match, comemora), quem diz é FESTA.
  golSeco: 1.9,
  // Acréscimos: tempo perdido em segundos do relógio do jogo (não reais), por
  // lance; no fim de cada tempo vira minutos inteiros a mais (spLostMax no máximo).
  spLostBase: [30, 100], // por tempo: trocas, atendimento (não simulados)
  spLostGoal: 45,
  spLostPenalty: 40,
  spLostFoul: 12,
  spLostCard: 20,
  spLostCorner: 10,
  spLostGoalkick: 8,
  spLostThrowin: 5,
  spLostMax: 8,
};

// Elenco da carreira em campo (src/sim/bench.js): trocas, desgaste e lesão leve.
export const BENCH = {
  size: 7, subs: 5, perStop: 2, // reservas, limite de trocas e quantas por parada a IA faz
  from: 57, gap: 7,     // minuto em que o técnico da IA começa a trocar (antes, só por lesão) e espera entre uma leva e outra
  wait: 12, waitMax: 30, far: 18, // troca pedida há mais que isso (s): vale também com a bola na mão de um goleiro; e com o lance a mais de far (m) de quem sai
  tired: 0.85,          // fôlego a partir do qual o cansaço começa a pesar (a 0,6 a vaga já pede troca)
  lockGrace: 1.6,       // o jogador da carreira tem de estar bem pior que os outros para sair
  wear: 0.3,            // quanto o teto do fôlego cai em 90 min no ritmo médio (paceRef, m/s)
  paceRef: 2.7,
  halfRest: 0.06,       // e quanto volta no intervalo
  hurtFit: 0.6,         // lesão leve: o fôlego cai a essa fração
  hurtFoul: 0.012,      // chance por falta sofrida
  hurtStrain: 0.0009,   // e por minuto do relógio, num jogador qualquer (× 1,6 menos o fôlego)
};

// Nota do jogador (src/sim/ledger.js): começa em base e cada lance soma. Quatro
// números = peso por função [goleiro, defesa, meio, ataque].
export const RATING = {
  base: 6.05, soft: 8, softK: 0.55, // acima de soft cada lance vale softK
  // Os pesos valem numa partida de ref segundos. Em outra duração os lances comuns pesam
  // v = ref/duração vezes isso, e os raros (gols) v^rareK: a nota diz o mesmo em qualquer uma.
  // solo: o jogador da carreira procura a bola e participa bem mais que os outros.
  ref: 360, rareK: 0.6, rare: ['goal', 'assist', 'conceded'], fixed: ['yellow', 'red', 'ownGoal'], solo: 0.6,
  keyTime: 12,          // passe para finalização: até quanto depois do domínio o chute ainda conta (s)
  goal: [1.4, 1.3, 1.2, 1.05], assist: [0.8, 0.8, 0.75, 0.7], keyPass: 0.2, shot: -0.08, onTarget: 0.16,
  pass: [0.05, 0.06, 0.045, 0.04], passLost: [-0.07, -0.1, -0.09, -0.09],
  tackle: [0.2, 0.32, 0.24, 0.17], interception: [0.1, 0.26, 0.18, 0.13], dribble: [0, 0.13, 0.17, 0.17],
  lost: -0.09, beaten: [-0.18, -0.16, -0.09, -0.04],
  foul: -0.17, yellow: -0.3, red: -1.5, ownGoal: -0.9, badAsk: -0.05,
  fade: { pass: 25, tackle: 5, interception: 5, dribble: 5, save: 6 }, // a enésima repetição vale fade/(fade+n-1)
  save: [0.55, 0, 0, 0], conceded: [-0.3, -0.17, -0.1, -0.07],
  cleanSheet: [0.6, 0.4, 0.15, 0], win: 0.25, loss: -0.2,
  // Na quadra cada um aparece muito mais e saem muitos gols. lance: peso dos comuns por jogador de
  // cada lado e por segundo de jogo previsto · gol: o dos raros, dividido pelos gols que se
  // espera de cada time.
  quadra: { lance: 16, gol: 1.65 },
};

// Carreira de jogador, controlando uma vaga só (src/sim/solo.js e ai.js).
export const SOLO = {
  askTime: 1.6, askMax: 4,  // pedido: quanto vale com a bola no pé de um companheiro, e no total (s)
  hear: 0.1,                // reação de quem tem a bola (s)
  askOpen: 1.9,             // folga pedida na linha do passe (m), menos askTrust × confiança
  askTrust: 1.1,
  askRace: -0.5,            // e quanto o adversário pode chegar antes da bola (s)
  shootMax: 30,             // "chuta": até essa distância do gol (m)
  offerFar: 20, offerOpen: 2.2, // lugar indicado: mais longe que isso de quem tem a bola (m), ou com menos folga na linha do passe (m), chama para vir buscar...
  offerDist: 13, offerTime: 4.5, offerRest: 4, // ...a esta distância dele (m), por tanto tempo, e tanto depois pode chamar de novo (s)
  idleFrom: 4, idleFull: 18, // sem tocar na bola há tanto: os companheiros começam a procurá-lo, e procuram de vez (s)
  idleBonus: 3,             // peso disso na escolha do passe
  idleRate: 0.35,           // chance por decisão de tocar para ele só por isso
  takeWait: 8,                // bola parada com ele, sem comando há tanto (s): cobra sozinho
  awayFrom: 4, awayFull: 9,   // sem comando nenhum há tanto (s): o time passa a jogar sem contar com ele, e de vez
  slackEvery: 12, slackTime: 4.5, // a marcação se distrai a cada tanto, por tanto (s)...
  slack: { easy: 3.5, normal: 2.6, hard: 1.7 }, // ...e abre isso a mais (m)
  taker: 0.08,              // bola parada: a preferência dele na escolha do batedor
};

// Saída de bola (src/sim/saida.js), em s. campo e quadra: de todos no lugar até o apito, no começo de
// cada tempo e depois de um gol · ultima: com o tempo já esgotado · pronto: quanto antes do apito todos
// param de se aquecer · pressa: depois de tanto, um botão de passe ou chute adianta o apito · pique:
// chance de cada um dar uma corridinha · solta: na quadra, a bola está em jogo quando quem a tem andou
// tanto (m).
export const SAIDA = { campo: [5.6, 2.9], quadra: [3.4, 1.4], ultima: 1, pronto: 0.8, pressa: 0.9, pique: 0.25, solta: 0.35 };

// Jogo de quadra (src/sim/rua.js): tempos em s, forças em m/s.
export const RUA = {
  repoe: 0.35, cobra: 0.35, // da bola parada até ela valer: meta, lateral e falta (a saída: SAIDA)
  gol: 3.4, golSeco: 1.5, // fase de gol (s), com e sem a comemoração
  pausa: 0.6,           // as paradas (MATCH.beat) são mais curtas (×)
  espera: 4,            // regra dos quatro segundos: passou disso, a cobrança sai sozinha
  volta: 0.74, raspa: 0.93, // o que a parede devolve: contra ela e ao longo dela (×)
  batida: 2.5,          // a partir daqui a batida na parede faz barulho
  teto: 6,              // rede por cima da quadra (m)
  quente: 12, calor: 1.12, // bola quente: quanto dura e quanto soma no chute (×)
  raca: [2.6, 1.13],    // sem goleiro: quem perdeu a bola volta mais rápido, por quanto tempo (s) e quanto (×)
  pique: 0.65,          // e quem a leva em pique passa menos do trote (×): dá tempo de voltar e de driblar
  // Chute armado: até que distância (m) e a quanto da linha dele dá para jogar a perna, a que
  // distância da perna a bola bate, e quanto a IA tenta (× o block do nível).
  tapa: { longe: 3.4, lado: 1.25, pega: 0.2, tenta: 1.7 },
  // Na quadra a finta é o jogo (× a do campo): quanto erra, engana e protege a bola, quanto a IA
  // morde no primeiro movimento, quantos leem o drible inteiro (os outros não acertam a hora fraca
  // dele), quanto fica para trás quem foi driblado; e o embalo de quem passou (s).
  finta: { erro: 0.5, engana: 1.5, protege: 1.45, morde: 1.7, le: 0.45, fica: 1.3, embala: 0.9 },
  // Moral (0 a 1) que cada lance rende ao time.
  moral: { drible: 0.2, caneta: 0.34, finta: 0.07, bote: 0.1, defesa: 0.09, parede: 0.12, primeira: 0.05, sofreu: 0.18 },
};

// Cabeça do time de quadra (src/sim/quadra.js). Distâncias em m.
export const QUADRA_IA = {
  pensa: [0.2, 0.36],   // sem a bola, escolhe de novo o lugar a cada tanto (s)
  roda: [0.9, 2],       // e quanto espera nele sem receber até mudar de jeito (s)
  perto: 3, entre: 4,   // distância mínima boa até a bola e entre companheiros
  puxa: 0.16, viagem: 0.05, fica: 0.3, // peso da vaga dele e do caminho (por metro); vantagem do lugar de agora
  vai: 1.3,             // tocou e saiu: quanto tempo corre para receber de volta (s)
  chuta: 0.21, cansa: 0.03, // chance mínima do chute; e quanto ela cai por segundo com a bola
  alcance: [19, 11],    // de onde o chute já não vale: com goleiro, sem
  sobe: 0.9, vertical: 1.5, // quanto vale adiantar a bola: no passe e na condução
  toca: 0.16,           // quanto o passe tem de valer a mais que ficar com ela
  folga: 0.06,          // quanto antes de quem a cortaria a bola tem de passar (s)
  muro: 0.45,           // chance de tabelar com a parede quando não há passe direto
  dribla: 1.9, dribla1: 3, // vontade de driblar (× a do campo); no um contra um
  calma: 0.14,          // sem ninguém atrás, só dá o bote com esta folga a mais (m)
  marca: 1.1, solta: 0.13, // distância de quem marca; mais isto por metro que o homem está da bola
  ultimo: [1.7, 3.6],   // sem goleiro, o último fica a esta distância do gol
  // Sem goleiro, quem vai na bola sem ninguém atrás: até onde sai do gol para esperar (m), a que
  // distância da bola fica (mais isto por m/s de quem vem), quanto adianta o lugar dela (s) menos o
  // atraso do nível (×); e quanto morde a finta e entra em quem vem embalado (× a do campo).
  guarda: 7, cola: 1.15, recua: 0.4, adianta: 0.15, atrasa: 0.5, morde: 0.5, encara: 0.15,
  passa: 1, trave: 3,   // ficou para trás da bola: quanto passa à frente dela; e a que distância do gol já não dá tempo
};

export const TEAMS = [
  { name: 'Azul', short: 'AZU', shirt: 0x2f6fe4, shorts: 0xf4f6fa, gk: 0xf2c230 },
  { name: 'Laranja', short: 'LAR', shirt: 0xf07a1a, shorts: 0x20242c, gk: 0x35c46a },
];
