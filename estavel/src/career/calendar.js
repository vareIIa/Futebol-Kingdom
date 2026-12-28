// Calendário da temporada: 28 semanas, de março a setembro. A liga joga no fim de
// semana, a copa no meio dela. Jogos, sorteios e tabela saem daqui.
import { shuffle, chance, hash } from './rng.js';
import { CARTAZES } from '../data/bairro.js';
import { gente } from './duo.js';

// Competição do bairro (rua.js): existe só na fase antes do contrato, nunca na temporada.
const doBairro = (id, k, trophy = null) => ({ id, name: CARTAZES[k].nome, short: CARTAZES[k].nome, trophy, venue: CARTAZES[k].onde, time: CARTAZES[k].luz, kick: CARTAZES[k].kick, bairro: true });

export const COMPS = {
  D1: { id: 'D1', name: 'Liga Pindorama', short: 'Liga', trophy: 'Taça Pindorama' },
  D2: { id: 'D2', name: 'Liga do Acesso', short: 'Acesso', trophy: 'Troféu do Acesso' },
  CUP: { id: 'CUP', name: 'Copa Bola de Meia', short: 'Copa', trophy: 'Copa Bola de Meia' },
  FRI: { id: 'FRI', name: 'Amistoso', short: 'Amistoso', trophy: null },
  NAT: { id: 'NAT', name: 'Jogo da Seleção', short: 'Seleção', trophy: null },
  TRY: { id: 'TRY', name: 'Peneira', short: 'Peneira', trophy: null, venue: 'Campo do Bairro Novo', time: 'day', kick: '9h' },
  FUT: doBairro('FUT', 'futsal'), VAR: doBairro('VAR', 'varzea'), CBR: doBairro('CBR', 'copa', 'Copa do Bairro'), PEL: doBairro('PEL', 'pelada'),
};
export const CUP_STAGES = [null, 'Primeira fase', 'Oitavas de final', 'Quartas de final', 'Semifinal', 'Final'];
export const DIV_NAME = { 1: COMPS.D1.name, 2: COMPS.D2.name };

// Semanas: lg rodada da liga (domingo) · cup fase da copa (quarta; a final é no
// domingo) · fri amistoso · nat data da seleção · win janela de transferências.
const W = (label, o = {}) => ({ label, ...o });
export const WEEKS = [null,
  W('Reapresentação', { win: 1 }), W('Pré-temporada', { win: 1, fri: 1 }), W('Pré-temporada', { win: 1, fri: 2 }),
  W('Estreia', { win: 1, lg: 1 }), W('Semana cheia', { lg: 2, cup: 1 }), W('Rodada', { lg: 3 }), W('Rodada', { lg: 4 }),
  W('Semana cheia', { lg: 5, cup: 2 }), W('Rodada', { lg: 6 }), W('Rodada', { lg: 7 }), W('Rodada', { lg: 8 }),
  W('Data da seleção', { nat: 1 }), W('Fim do turno', { lg: 9 }), W('Intertemporada', { win: 2 }), W('Intertemporada', { win: 2, fri: 3 }),
  W('Começo do returno', { win: 2, lg: 10 }), W('Semana cheia', { win: 2, lg: 11, cup: 3 }), W('Rodada', { lg: 12 }), W('Rodada', { lg: 13 }),
  W('Semana cheia', { lg: 14, cup: 4 }), W('Data da seleção', { nat: 2 }), W('Reta final', { lg: 15 }), W('Reta final', { lg: 16 }),
  W('Reta final', { lg: 17 }), W('Última rodada', { lg: 18 }), W('Final da copa', { cup: 5 }), W('Data da seleção', { nat: 3 }), W('Encerramento', {}),
];
export const LAST_WEEK = WEEKS.length - 1;
export const windowOf = (week) => (WEEKS[week] && WEEKS[week].win) || 0;
// A semana de agora. Na fase do bairro ela conta para trás a partir de março: de -16 a -1.
const ruaDe = (c) => { const [me] = gente(c); return me ? me.rua : null; };
export const weekOf = (c) => { const R = ruaDe(c); return R ? R.semana - 17 : c.week; };
export const weekLabel = (c) => (ruaDe(c) ? `Semana ${ruaDe(c).semana} no bairro` : c.week ? WEEKS[c.week].label : 'Peneira');

const WD = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
const MO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
// Data de um dia da temporada (day: 0 segunda a 6 domingo). A semana 1 começa na
// primeira segunda-feira de março.
export function dateOf(year, week, day = 0) {
  const first = new Date(Date.UTC(year, 2, 1));
  const shift = (8 - first.getUTCDay()) % 7;
  const d = new Date(Date.UTC(year, 2, 1 + shift + (week - 1) * 7 + day));
  const o = { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), weekday: WD[day] };
  return { ...o, label: `${WD[day]}, ${o.d} de ${MO[o.m - 1]}`, short: `${String(o.d).padStart(2, '0')}/${String(o.m).padStart(2, '0')}` };
}

// ---------- jogos ----------
// Jogo salvo (vetor de ~200 por temporada, por isso as chaves curtas):
//   i número · k competição · rd rodada ou fase · w semana · d dia · h casa · a fora
//   s placar [casa, fora] · pk pênaltis · g gols [min, lado, autor, garçom, contra?]
//   n campo neutro · pub público

// Turno e returno pelo método do círculo. Mandos alternam; o returno inverte.
function roundRobin(ids) {
  const n = ids.length, t = ids.slice(), out = [];
  for (let k = 0; k < n - 1; k++) {
    const rd = [];
    for (let i = 0; i < n / 2; i++) {
      const a = t[i], b = t[n - 1 - i];
      rd.push((i === 0 ? k % 2 : i % 2) ? [b, a] : [a, b]);
    }
    out.push(rd);
    t.splice(1, 0, t.pop());
  }
  return [...out, ...out.map((rd) => rd.map(([h, a]) => [a, h]))];
}

export const fixturesOf = (c, week, day = null) => c.season.fx.filter((f) => f.w === week && (day == null || f.d === day));
export const fixtureById = (c, i) => c.season.fx.find((f) => f.i === i) || null;
export function addFixture(c, f) { f.i = c.season.fx.length ? c.season.fx[c.season.fx.length - 1].i + 1 : 1; f.s = null; f.g = []; c.season.fx.push(f); return f; }

// Monta os jogos da temporada. Os confrontos da copa entram fase a fase.
export function buildSeason(c, r) {
  c.season = { fx: [], cupIn: Object.keys(c.clubs), champs: {} };
  for (const div of [1, 2]) {
    const ids = shuffle(r, Object.values(c.clubs).filter((k) => k.div === div).map((k) => k.id));
    roundRobin(ids).forEach((games, i) => {
      const week = WEEKS.findIndex((w) => w && w.lg === i + 1);
      for (const [h, a] of games) addFixture(c, { k: `D${div}`, rd: i + 1, w: week, d: 6, h, a });
    });
  }
  WEEKS.forEach((w, week) => {
    if (!w || !w.fri) return;
    const ids = shuffle(r, Object.keys(c.clubs));
    for (let i = 0; i < ids.length; i += 2) addFixture(c, { k: 'FRI', rd: w.fri, w: week, d: 6, h: ids[i], a: ids[i + 1] });
  });
  drawCup(c, r, 1);
}

// Sorteio de uma fase. Na primeira entram os oito de pior campanha; quem é da
// divisão de baixo joga em casa. A final é em campo neutro.
export function drawCup(c, r, stage) {
  const week = WEEKS.findIndex((w) => w && w.cup === stage);
  const alive = c.season.cupIn;
  let ids = alive;
  if (stage === 1) {
    const rank = (id) => { const k = c.clubs[id]; return k.div * 100 + (k.lastPos || 10 - k.rep / 10); };
    ids = alive.slice().sort((a, b) => rank(b) - rank(a) || hash(c.seed, c.year, a) - hash(c.seed, c.year, b)).slice(0, 8);
  }
  const s = shuffle(r, ids), out = [];
  for (let i = 0; i < s.length; i += 2) {
    let [h, a] = [s[i], s[i + 1]];
    if (c.clubs[h].div < c.clubs[a].div || (c.clubs[h].div === c.clubs[a].div && chance(r, 0.5))) [h, a] = [a, h];
    const f = { k: 'CUP', rd: stage, w: week, d: stage === 5 ? 6 : 2, h, a };
    if (stage === 5) f.n = 1;
    out.push(addFixture(c, f));
  }
  return out;
}

// Vencedor de um jogo decidido (null em empate de liga).
export function winnerOf(f) {
  if (!f.s) return null;
  if (f.s[0] !== f.s[1]) return f.s[0] > f.s[1] ? f.h : f.a;
  return f.pk ? (f.pk[0] > f.pk[1] ? f.h : f.a) : null;
}

// ---------- tabela ----------

// Classificação de uma divisão, contada dos jogos: não há outra fonte.
// Critérios: pontos, vitórias, saldo, gols feitos, confronto fixo por sorteio.
export function standings(c, div, untilRound = 99) {
  const key = `D${div}`, T = {};
  const row = (id) => (T[id] ||= { id, name: c.clubs[id].name, short: c.clubs[id].short, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0, last: [] });
  for (const f of c.season.fx) {
    if (f.k !== key) continue;
    const H = row(f.h), A = row(f.a);
    if (!f.s || f.rd > untilRound) continue;
    const [x, y] = f.s;
    H.p++; A.p++; H.gf += x; H.ga += y; A.gf += y; A.ga += x;
    if (x > y) { H.w++; A.l++; H.pts += 3; H.last.push('V'); A.last.push('D'); }
    else if (x < y) { A.w++; H.l++; A.pts += 3; A.last.push('V'); H.last.push('D'); }
    else { H.d++; A.d++; H.pts++; A.pts++; H.last.push('E'); A.last.push('E'); }
  }
  const list = Object.values(T);
  for (const t of list) { t.gd = t.gf - t.ga; t.last = t.last.slice(-5); }
  list.sort((a, b) => b.pts - a.pts || b.w - a.w || b.gd - a.gd || b.gf - a.gf || hash(c.seed, c.year, a.id) - hash(c.seed, c.year, b.id));
  list.forEach((t, i) => { t.pos = i + 1; t.zone = div === 1 ? (i === 0 ? 'titulo' : i >= list.length - 2 ? 'queda' : '') : (i < 2 ? 'acesso' : ''); });
  return list;
}
export const positionOf = (c, clubId) => (standings(c, c.clubs[clubId].div).find((t) => t.id === clubId) || { pos: 0 }).pos;
export const roundsPlayed = (c, clubId) => c.season.fx.filter((f) => f.s && (f.k === 'D1' || f.k === 'D2') && (f.h === clubId || f.a === clubId)).length;
