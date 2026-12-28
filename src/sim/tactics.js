// Time que pensa junto: bloco compacto, linha de defesa que sobe e recua junta,
// gatilhos de pressão, saída de bola e postura pelo placar e pelo relógio.
// O estado de cada time fica em m.tac (criado aqui na primeira vez; a partida
// não precisa saber dele). ai.js lê este módulo para posicionar e pressionar.
//
// Posição sem a bola por FUNÇÃO (squad.js, functionsOf): zagueiro, lateral,
// ala, volante, meia, meia ofensivo, meia aberto, ponta e centroavante agem
// cada um do seu jeito, com e sem a posse, pela zona da bola e pela tática.
// Coordenadas do time: x cresce para o gol adversário, z espelhado pelo lado.
import { Math } from '../core/mat.js';
import { TACTICS as TC } from '../config.js';
import { HL, HW } from './campo.js';
import { clamp } from './util.js';
import { attackDir } from './sides.js';
import { formationOf, functionsOf } from './squad.js';
import { attackSpot, freeSpace } from './tactics-attack.js';
import { defendSpot, lineTarget, updatePress } from './tactics-defense.js';

const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const fresh = () => ({
  line: 0, lineSet: false, // linha da zaga (coordenadas do time), suavizada: anda junta
  posture: 0,              // >0 perdendo no fim (sobe e arrisca), <0 ganhando no fim (recua e segura)
  pressT: 0, trigger: '', lastTrig: '', // pressão por gatilho em curso
  buildUp: false, dropId: -1, // saída de bola: goleiro ou zagueiro com a bola, meia que se aproxima
  ballSide: 1,             // lado da bola (+1/-1, coordenadas do time), com folga no meio
  stT: 3, stFlip: 0,       // centroavante: troca entre pivô e profundidade
  coverId: -1, coverAte: 0, supId: -1, // quem fazia a cobertura (e até quando a segura) e o apoio (ai.js: só troca com folga)
  chaserId: -1, chaserOn: -1, // quem ia na bola, e em quem (ai-defense.js: idem)
  hadAt: -9, contraAt: 0,  // última vez com a posse; quando pode pressionar a perda de novo
  loose: 0,                // quanto quem tem a bola está solto e de frente (tactics-defense.js)
  shortCd: 0,              // espera até o próximo "vem buscar" da IA (ai.js)
});

// Estado tático do time T. Recria se a partida recomeçou (relógio voltou).
export function tacState(m, T) {
  if (!m.tac || m.time < m.tac.time - 1) m.tac = { time: m.time, s: [fresh(), fresh()] };
  m.tac.time = m.time;
  return m.tac.s[T];
}

// Tática do técnico: mentality já vai de -1 a 1; press, line e width chegam de 0
// a 1 e viram -1 a 1 (0 = o jogo de sempre).
export const tune = (m, T, key) => {
  const t = m.teams[T].tactics, v = t ? t[key] : null;
  return v == null ? 0 : clamp(key === 'mentality' ? v : (v - 0.5) * 2, -1, 1);
};
// Pressão baixa: distância a mais de quem vai na bola no campo do adversário (m).
export const standOff = (m, T) => (m.ball.x * attackDir(T) > 0 ? TC.tacPressOff * Math.max(0, -tune(m, T, 'press')) : 0);

// Quanto o nível da IA lê o jogo (0 a 1).
export const senseOf = (m, T) => TC.tacSense[m.levels[T]] ?? 0.75;
export const postureOf = (m, T) => tacState(m, T).posture;
export const lineOf = (m, T) => tacState(m, T).line;

// ---------- funções ----------
// p.fn: função do jogador pela formação do time (squad.js). Feita uma vez por partida.
// p.fnFor guarda um número da partida (não a partida: o jogador continua
// serializável, sem referência circular).
let fnStamp = 0;
function assignFns(m) {
  m.fnList = [{}, {}];
  if (!m.fnStamp) m.fnStamp = ++fnStamp;
  for (const T of [0, 1]) {
    const fns = functionsOf(formationOf(m.teams[T].formation));
    for (const p of m.players) {
      if (p.team !== T) continue;
      p.fn = fns[p.seat] || (p.role === 'GK' ? 'GK' : 'CM'); p.fnFor = m.fnStamp;
      (m.fnList[T][p.fn] ||= []).push(p);
    }
  }
}
// Alguém mudou de lugar na formação: refaz as funções na próxima consulta.
export function dropFns(m) { m.fnStamp = 0; m.fnList = null; }
export function fnOf(m, p) {
  if (!m.fnStamp || p.fnFor !== m.fnStamp) assignFns(m);
  return p.fn;
}
// Jogadores do time com a função (em campo), na ordem das vagas.
export function withFn(m, T, fn) {
  if (!m.fnList) assignFns(m);
  return (m.fnList[T][fn] || []).filter((q) => !q.sentOff);
}
// Posição do jogador entre os da mesma função (0 = vaga menor).
export const fnIndex = (m, p) => Math.max(0, withFn(m, p.team, p.fn).indexOf(p));
export const hasFlank = (m, T, side) => ['FB', 'WB'].some((f) => withFn(m, T, f).some((q) => Math.sign(q.homeZ) === side));

// Bola como o jogador a vê: chega com um atraso pequeno, diferente para cada um
// (TC.seeRate). Sem isso o bloco inteiro virava no mesmo passo quando a bola
// mudava de rumo. Bola parada ou saltos grandes (reinício) valem na hora.
export function seenBall(m, p) {
  const b = m.ball;
  if (p.seeTick !== m.tick) {
    const gap = m.tick - (p.seeTick ?? -99);
    if (gap > 3 || Math.abs(b.x - p.seeX) + Math.abs(b.z - p.seeZ) > 12) { p.seeX = b.x; p.seeZ = b.z; }
    else {
      const r = TC.seeRate[0] + (TC.seeRate[1] - TC.seeRate[0]) * ((p.id * 7) % 11) / 10;
      const k = 1 - Math.exp(-r * gap / 60);
      p.seeX += (b.x - p.seeX) * k; p.seeZ += (b.z - p.seeZ) * k;
    }
    p.seeTick = m.tick;
  }
}

// Uma vez por passo, para cada time, antes do plano de ataque ou de defesa.
export function updateTactics(m, T, dt) {
  const st = tacState(m, T), dir = attackDir(T), sense = senseOf(m, T);
  if (!m.fnList) assignFns(m);
  // Postura: só pesa no fim. Perdendo, sobe; ganhando, segura. O nível modula.
  const D = m.duration, late = smooth(TC.tacLateFrom * D, TC.tacLateFull * D, m.time);
  const diff = m.score[T] - m.score[1 - T];
  st.posture = clamp(late * sense * (diff < 0 ? Math.min(1, 0.75 + 0.25 * -diff) : diff > 0 ? -1 : 0) + tune(m, T, 'mentality') * TC.tacMental, -1, 1);

  const poss = m.possessionTeam() === T;
  if (poss) { st.pressT = 0; st.trigger = ''; st.lastTrig = ''; st.hadAt = m.time; }
  else updatePress(m, T, st, dt, sense);

  // Linha: anda junta, mais devagar subindo que recuando.
  const target = lineTarget(m, T, st);
  if (!st.lineSet) { st.line = target; st.lineSet = true; }
  st.line += clamp(target - st.line, -TC.tacLineDown * dt, TC.tacLineUp * dt);

  // Lado da bola com folga: quem sobe pelo lado e quem fecha por dentro não
  // trocam de papel a cada vez que a bola cruza o meio.
  const bz = m.ball.z * dir;
  if (bz > 6) st.ballSide = 1; else if (bz < -6) st.ballSide = -1;
  // Centroavante: alterna vir buscar (pivô) e jogar na linha (profundidade).
  if ((st.stT -= dt) <= 0) { st.stFlip ^= 1; st.stT = TC.stSwap[0] + (TC.stSwap[1] - TC.stSwap[0]) * m.rng(); }
  if (st.shortCd > 0) st.shortCd -= dt;

  // Saída de bola: goleiro ou zagueiro com a bola no terço de defesa.
  const o = m.owner;
  st.buildUp = !!o && o.team === T && (o.role === 'GK' || (o.role === 'DF' && o.x * dir < -HL + 30));
  st.dropId = -1;
  if (st.buildUp) {
    // O volante vem buscar; sem volante, o meia central mais perto de quem tem a bola.
    const dm = withFn(m, T, 'DM').find((p) => p !== o);
    if (dm) st.dropId = dm.id;
    else {
      let bd = Infinity;
      for (const p of m.players) {
        if (p.team !== T || p.role !== 'MF' || p.sentOff || p === o || Math.abs(p.homeZ) > 0.35) continue;
        const d = Math.hypot(p.x - o.x, p.z - o.z);
        if (d < bd) { bd = d; st.dropId = p.id; }
      }
    }
  }
}

// ---------- posição sem a bola ----------

// Posição do jogador sem a bola (coordenadas do mundo), pela função.
export function anchorOf(m, p) {
  const T = p.team, st = tacState(m, T), dir = attackDir(T), fn = fnOf(m, p);
  seenBall(m, p);
  const bx = p.seeX * dir, bz = p.seeZ * dir;
  const poss = m.possessionTeam() === T;
  const side = Math.sign(p.homeZ) || (p.id % 2 ? 1 : -1);
  const s = (m.deadBall && m.spState && setPieceSpot(m, p, fn, poss, bx, bz, side))
    || (poss ? attackSpot(m, p) : defendSpot(m, p, fn, st, dir, bx, bz, side));
  let x = s.x, z = s.z * (m.deadBall ? 1 : 1 + tune(m, T, 'width') * TC.tacWidth);
  if (poss) x = Math.min(x, m.offLine[T] - 0.8); // não fica em impedimento
  x = clamp(x, s.lo ? -HL + 1 : -HL + 9, HL - 4);
  z = clamp(z, -HW + 2, HW - 2);
  const w = { x: x * dir, z: z * dir };
  const o = m.owner;
  // Com a bola: procura o espaço livre em volta do ponto da função.
  if (s.free && poss && o && o.team === T && o !== p && o.role !== 'GK' && !m.deadBall) return freeSpace(m, p, o, w, s.free);
  p.posK = 0;
  return w;
}

// Escanteio e falta de cruzamento: cada função no seu lugar da área. Na falta
// de quem defende vale a linha de sempre (a barreira é de restarts.js).
function setPieceSpot(m, p, fn, poss, bx, bz, side) {
  const kind = m.deadBall;
  if (p === m.spState.taker) return null;
  const cornerLike = kind === 'corner' || (kind === 'freekick' && poss && bx > HL - 40 && Math.hypot(HL - bx, bz) > 24);
  if (!cornerLike) return null;
  const s = Math.sign(bz) || 1, k = fnIndex(m, p);
  if (poss) {
    const A = {
      ST: [[HL - 5, s * 2.5], [HL - 7, -s * 3]], CB: [[HL - 10, s * 1], [2, 0], [0, -s * 8]],
      AM: [[HL - 17, -s * 2]], CM: [[HL - 13, s * 5], [HL - 16, -s * 7]], DM: [[HL - 27, 0]],
      W: side === s ? [[HL - 18, s * 8]] : [[HL - 11, -s * 7]], WM: side === s ? [[HL - 19, s * 10]] : [[HL - 14, -s * 9]],
      FB: [[8, side * 18]], WB: [[12, side * 20]],
    }[fn];
    if (!A) return null;
    const [x, z] = A[Math.min(k, A.length - 1)];
    return { x, z };
  }
  if (kind !== 'corner') return null;
  // Defendendo o escanteio: quem não marca guarda uma zona; um fica na frente para o contra-ataque.
  const D = {
    FB: side === s ? [[-HL + 1.2, s * 3.4]] : [[-HL + 5, -s * 5]], WB: side === s ? [[-HL + 1.2, s * 3.4]] : [[-HL + 5, -s * 5]],
    CB: [[-HL + 5.5, s * 1.5], [-HL + 6, -s * 2], [-HL + 9, 0]], DM: [[-HL + 11, s * 2]], CM: [[-HL + 12, -s * 4], [-HL + 14, s * 6]],
    AM: [[-HL + 17, 0]], W: side === s ? [[-HL + 18, s * 12]] : [[-HL + 16, -s * 11]], WM: side === s ? [[-HL + 18, s * 12]] : [[-HL + 16, -s * 11]],
    ST: [[-12, s * 8], [-HL + 22, -s * 3]],
  }[fn];
  if (!D) return null;
  const [x, z] = D[Math.min(k, D.length - 1)];
  return { x, z, lo: true };
}

// Pressão por gatilho em curso: o time manda um segundo jogador na bola. Fora
// dos gatilhos só quem está mais perto vai na bola e o resto recompõe o bloco.
// (Um teste em que até esse primeiro só cercava de longe derrubou os gols de
// 2,7 para 1,9 por partida: ficou de fora.)
export const pressing = (m, T) => tacState(m, T).pressT > 0;
