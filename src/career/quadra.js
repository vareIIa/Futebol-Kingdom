// Jogo curto: futsal (cinco de cada lado, quarenta minutos) e golzinho (três, até cinco gols).
// A conta segue a regra da quadra (src/sim/rua.js) e o volume que a partida jogada tem. Os dois
// jeitos devolvem o mesmo relatório, e quem saiu no meio do jogo deixa o resto para a conta.
import { Math } from '../core/mat.js';
import { RATING as RT } from '../config.js';
import { modoDe } from '../data/campos.js';
import { pesosDaQuadra } from '../sim/ledger.js';
import { rngFrom, clamp, round, gauss, weighted, chance } from './rng.js';
import { fill } from './text.js';

const REF = 240;  // s de bola rolando: a medida das médias daqui de baixo
const PASSO = 3;  // s entre uma chance e outra, na conta
const QUENTE = 0.2; // de cada cinco gols, um sai com a bola quente e vale dois

// minutos: os que o placar conta · alvo: acaba em tantos gols (0: só no tempo) · chutes: por time
// em REF, entre iguais · gol: chance de um chute médio entrar.
export const CURTO = {
  futsal: { gente: ['GOL', 'ZAG', 'MC', 'MEI', 'ATA'], minutos: 40, alvo: 0, chutes: 9.5, gol: 0.27 },
  golzinho: { gente: ['ZAG', 'MEI', 'ATA'], minutos: 24, alvo: 5, chutes: 18, gol: 0.24 },
};
// A regra que a partida leva. O tempo acompanha a duração escolhida na carreira: de três a seis minutos.
export const regraCurta = (modo, duration) => ({ gols: CURTO[modo].alvo, tempo: 60 * Math.round(2 + duration / 240), moral: true });

const SETOR = { GOL: 'gol', ZAG: 'fixo', VOL: 'fixo', LD: 'fixo', LE: 'fixo', MC: 'ala', MEI: 'ala', PD: 'ala', PE: 'ala', ATA: 'pivo' };
// O que cada função faz em REF. Medido na quadra: medirQuadra('futsal') em tools/carreira.html.
const USUAL = {
  futsal: {
    passes: { gol: 9, fixo: 12, ala: 12, pivo: 13 }, tackles: { gol: 0, fixo: 4, ala: 3, pivo: 3.2 }, interceptions: { gol: 0, fixo: 0.6, ala: 0.5, pivo: 0.6 },
    dribbles: { gol: 0, fixo: 0.4, ala: 0.8, pivo: 0.6 },
  },
  golzinho: {
    passes: { gol: 0, fixo: 18, ala: 16, pivo: 17 }, tackles: { gol: 0, fixo: 4.6, ala: 3.4, pivo: 3.8 }, interceptions: { gol: 0, fixo: 0.6, ala: 0.6, pivo: 0.6 },
    dribbles: { gol: 0, fixo: 0.4, ala: 0.7, pivo: 0.6 },
  },
};
export const usualCurto = (modo, key, pos) => USUAL[modo][key][SETOR[pos]];
const CHUTA = { gol: 0, fixo: 1.1, ala: 1, pivo: 1.05 }, PASSA = { gol: 0.35, fixo: 1, ala: 1, pivo: 1 };

// A nota é a da súmula da quadra (src/sim/ledger.js), com os mesmos pesos. PERDE: o que só ela vê,
// como a bola que lhe tomaram.
const GRUPO = { gol: 0, fixo: 1, ala: 2, pivo: 3 }, PERDE = 0.17;
function notaDe(q, setor, res, [v, raro]) {
  const g = GRUPO[setor], peso = (key) => (Array.isArray(RT[key]) ? RT[key][g] : RT[key]);
  // Repetir o mesmo lance vale cada vez menos.
  const soma = (key, n) => { let s = 0; for (let i = 0, f = RT.fade[key] / v; i < n; i++) s += peso(key) * v * (f ? f / (f + i) : 1); return s; };
  let s = RT.base - PERDE + (q.goals * peso('goal') + q.assists * peso('assist') + q.conceded * peso('conceded')) * raro + (q.conceded ? 0 : peso('cleanSheet')) + (res > 0 ? RT.win : RT.loss);
  s += soma('keyPass', q.keyPasses) + soma('shot', q.shots) + soma('onTarget', q.onTarget) + soma('pass', q.passesOk) + soma('passLost', q.passes - q.passesOk) + soma('tackle', q.tackles) + soma('interception', q.interceptions) + soma('dribble', q.dribbles) + soma('foul', q.fouls) + soma('save', q.saves);
  return clamp(s > RT.soft ? RT.soft + (s - RT.soft) * RT.softK : s, 3, 10);
}

// Bola no chão, pouco espaço: vale o pé. A nota da posição entra pela metade, para zagueiro e
// atacante do mesmo tamanho chegarem parecidos na quadra.
const pe = (p) => { const a = p.attrs; return p.ovr * 0.5 + (a.dribbling * 0.26 + a.firstTouch * 0.22 + a.passing * 0.18 + a.accel * 0.18 + a.shooting * 0.16) * 0.5; };
const mao = (p) => (p.attrs.reflexes || 20) * 0.6 + (p.attrs.positioning || 20) * 0.4;

const LANCES = {
  futsal: {
    dois: ['{b} rola no segundo pau, e {a} só empurra.', 'Tabela curta entre {b} e {a}. A rede fechou a conversa.', '{b} segura dois marcadores e deixa {a} de frente.', 'Escanteio rasteiro de {b}, e {a} chega batendo.', '{b} acha {a} nas costas do fixo.'],
    um: ['{a} finge o chute, corta para dentro e bate cruzado.', '{a} gira em cima do fixo e acerta o canto.', 'Goleiro adiantado, e {a} vai de cavadinha.', '{a} rouba no meio da quadra e vai sozinho.', '{a} arrisca de longe. A bola pesada entrou pesada.'],
  },
  golzinho: {
    dois: ['{b} toca no muro, e {a} aparece do outro lado.', '{b} deixa de calcanhar para {a}.', '{b} grita “deixa”, {a} deixa passar e chega antes dela.'],
    um: ['{a} chuta entre os dois chinelos. Discutiram dois minutos, e valeu.', '{a} dribla até o cachorro e rola para dentro.', 'Bateu no meio-fio, voltou em {a}, e foi gol.', '{a} passa a bola por baixo do portão da dúvida.'],
  },
};

// Quantas vezes sai um lance que costuma sair `media` vezes: tem dia de um desarme e dia de sete.
const vezes = (r, media) => { const fim = Math.exp(-media); let n = 0; for (let p = r(); p > fim; p *= r()) n++; return n; };

const CONTAS = ['goals', 'assists', 'shots', 'onTarget', 'keyPasses', 'saves', 'passes', 'passesOk', 'tackles', 'interceptions', 'dribbles', 'fouls'];

// sides: [[jogador], [jogador]], na ordem de CURTO[modo].gente · regra: regraCurta() ·
// jogado: o relatório da partida em campo (session.report()), se houve uma.
export function jogoCurto({ seed, modo, regra, sides, jogado = null }) {
  const M = CURTO[modo], r = rngFrom(seed), tr = rngFrom(seed ^ 0x3c6e), de = jogado ? jogado.segundos : 0, minuto = (s) => Math.max(1, Math.ceil((s / regra.tempo) * M.minutos - 1e-6)); // (o relógio da quadra passa do fim por um fio)
  const score = jogado ? jogado.score.slice() : [0, 0], events = jogado ? jogado.events.map(({ s, ...e }) => ({ ...e, min: minuto(s) })) : [], lances = [];
  const S = sides.map((on) => ({ on: on.map((p, slot) => ({ p, slot, pos: M.gente[slot], setor: SETOR[M.gente[slot]], v: (pe(p) + gauss(r) * 1.6 + (p.form - 6.5) * 0.9) * (0.8 + 0.2 * clamp(p.energy / 62, 0, 1)), st: { goals: 0, assists: 0, shots: 0, onTarget: 0, keyPasses: 0, saves: 0 } })) }));
  for (const T of S) { const q = T.on.filter((x) => x.setor !== 'gol'); T.linha = q.reduce((s, x) => s + x.v, 0) / q.length; T.gk = T.on.find((x) => x.setor === 'gol') || null; }
  const media = (S[0].linha + S[1].linha) / 2;
  // Empatado na hora, o próximo gol decide.
  let t = de, vez = 0;
  const acabou = () => score[0] !== score[1] && (t >= regra.tempo || (regra.gols > 0 && Math.max(score[0], score[1]) >= regra.gols));
  while (!acabou()) {
    t = t < regra.tempo ? Math.min(t + PASSO, regra.tempo) : t + PASSO; // (o apito é na hora; dali em diante, só o gol encerra)
    for (const i of ++vez % 2 ? [0, 1] : [1, 0]) {
      const T = S[i], U = S[1 - i];
      if (acabou() || !chance(r, M.chutes * (PASSO / REF) * Math.exp((T.linha - U.linha) / 26))) continue;
      const a = weighted(r, T.on, (x) => CHUTA[x.setor] * Math.sqrt(x.p.attrs.shooting / 50)), b = chance(r, 0.68) ? weighted(r, T.on.filter((x) => x !== a), (x) => PASSA[x.setor] * (x.p.attrs.passing / 50)) : null;
      a.st.shots++; if (b) b.st.keyPasses++;
      const g = clamp(M.gol * Math.exp((a.p.attrs.shooting * 0.6 + a.p.attrs.composure * 0.4 - media) / 50 + (U.gk ? (media - mao(U.gk.p)) / 70 : 0)), 0.06, 0.6), k = r();
      if (k < g) {
        const vale = chance(r, QUENTE) ? 2 : 1, min = minuto(t), quem = { min, team: i, id: a.p.id, assist: b ? b.p.id : null };
        a.st.onTarget++; a.st.goals++; if (b) b.st.assists++; score[i] += vale;
        events.push({ type: 'goal', ...quem, ...(vale > 1 ? { vale } : null) });
        const L = LANCES[modo][b ? 'dois' : 'um'];
        lances.push({ type: 'gol', ...quem, score: score.slice(), text: fill(L[Math.floor(tr() * L.length)], { a: a.p.name, b: b ? b.p.name : '' }) });
      } else if (U.gk && k < g + 0.27) { a.st.onTarget++; U.gk.st.saves++; }
    }
  }
  const P = pesosDaQuadra(modoDe(modo), regra.gols, regra.tempo), parte = (t - de) / REF, conta = (key, x, attr) => vezes(r, USUAL[modo][key][x.setor] * parte * (attr / 52));
  const players = S.map((T, i) => T.on.map((x) => {
    const a = x.p.attrs, res = score[i] - score[1 - i], passes = conta('passes', x, 52);
    const q = {
      id: x.p.id, name: x.p.name, slot: x.slot, pos: x.pos, start: true, minutes: minuto(t), rating: 0, ...x.st, passes, passesOk: Math.round(passes * clamp(0.72 + a.passing / 330 + (r() - 0.5) * 0.12, 0.5, 0.97)),
      tackles: conta('tackles', x, 30 + a.tackling * 0.5), interceptions: conta('interceptions', x, 52), dribbles: conta('dribbles', x, a.dribbling), fouls: vezes(r, 0.6 * parte), yellow: 0, red: 0, conceded: score[1 - i],
    };
    q.rating = notaDe(q, x.setor, res, P) + gauss(r) * 0.25;
    const jogou = jogado && jogado.players[i].find((l) => l.id === q.id);
    if (jogou) { for (const key of CONTAS) q[key] += jogou[key]; q.rating = (jogou.rating * de + q.rating * (t - de)) / t; }
    q.rating = round(q.rating, 1);
    return q;
  }));
  return { score, minute: minuto(t), players, pens: null, events, lances };
}
