// Time que pensa junto: bloco compacto, linha de defesa que sobe e recua junta,
// gatilhos de pressão, saída de bola e postura pelo placar e pelo relógio.
// O estado de cada time fica em m.tac (criado aqui na primeira vez; a partida
// não precisa saber dele). ai.js lê este módulo para posicionar e pressionar.
import { PITCH, TACTICS as TC } from '../config.js';
import { clamp } from './util.js';
import { attackDir } from './sides.js';

const HL = PITCH.halfLength, HW = PITCH.halfWidth;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const fresh = () => ({
  line: 0, lineSet: false, // linha da zaga (coordenadas do time), suavizada: anda junta
  posture: 0,              // >0 perdendo no fim (sobe e arrisca), <0 ganhando no fim (recua e segura)
  pressT: 0, trigger: '', lastTrig: '', // pressão por gatilho em curso
  buildUp: false, dropId: -1, // saída de bola: goleiro ou zagueiro com a bola, meia que se aproxima
});

// Estado tático do time T. Recria se a partida recomeçou (relógio voltou).
export function tacState(m, T) {
  if (!m.tac || m.time < m.tac.time - 1) m.tac = { time: m.time, s: [fresh(), fresh()] };
  m.tac.time = m.time;
  return m.tac.s[T];
}

// Quanto o nível da IA lê o jogo (0 a 1).
export const senseOf = (m, T) => TC.tacSense[m.levels[T]] ?? 0.75;
export const postureOf = (m, T) => tacState(m, T).posture;
export const lineOf = (m, T) => tacState(m, T).line;

// Uma vez por passo, para cada time, antes do plano de ataque ou de defesa.
export function updateTactics(m, T, dt) {
  const st = tacState(m, T), dir = attackDir(T), sense = senseOf(m, T);
  // Postura: só pesa no fim. Perdendo, sobe; ganhando, segura. O nível modula.
  const D = m.duration, late = smooth(TC.tacLateFrom * D, TC.tacLateFull * D, m.time);
  const diff = m.score[T] - m.score[1 - T];
  st.posture = late * sense * (diff < 0 ? Math.min(1, 0.75 + 0.25 * -diff) : diff > 0 ? -1 : 0);

  const poss = m.possessionTeam() === T;
  if (poss) { st.pressT = 0; st.trigger = ''; st.lastTrig = ''; }
  else updatePress(m, T, st, dt, sense);

  // Linha: anda junta, mais devagar subindo que recuando.
  const target = lineTarget(m, T, st);
  if (!st.lineSet) { st.line = target; st.lineSet = true; }
  st.line += clamp(target - st.line, -TC.tacLineDown * dt, TC.tacLineUp * dt);

  // Saída de bola: goleiro ou zagueiro com a bola no terço de defesa.
  const o = m.owner;
  st.buildUp = !!o && o.team === T && (o.role === 'GK' || (o.role === 'DF' && o.x * dir < -HL + 30));
  st.dropId = -1;
  if (st.buildUp) {
    // O meia central mais perto de quem tem a bola vem buscar.
    let bd = Infinity;
    for (const p of m.players) {
      if (p.team !== T || p.role !== 'MF' || p.sentOff || p === o || Math.abs(p.homeZ) > 0.35) continue;
      const d = Math.hypot(p.x - o.x, p.z - o.z);
      if (d < bd) { bd = d; st.dropId = p.id; }
    }
  }
}

// Gatilhos de pressão: passe para trás, domínio ruim, bola no canto, adversário
// de costas. O nível decide se o time enxerga o gatilho (um sorteio quando ele aparece).
function triggerNow(m, T) {
  const o = m.owner, od = attackDir(1 - T); // sentido do ataque do adversário
  if (o && o.team !== T) {
    if (m.time - (m.ownSince || 0) < 0.6 && Math.hypot(m.ball.x - o.x, m.ball.z - o.z) > 1.3) return 'heavyTouch';
    // Canto do campo de defesa dele (preso entre a linha e a pressão).
    if (Math.abs(o.z) > HW - 7 && o.x * od < -HL + 24) return 'corner';
    // De costas para o gol que ataca, logo depois de receber, no campo dele.
    if (o.role !== 'GK' && m.time - (m.ownSince || 0) < 0.8 && o.x * od < 0
      && Math.cos(o.facing) * od < -0.5 && o.speed < 4.5) return 'backToGoal';
  } else if (!o) {
    const pt = m.passTarget, lt = m.lastTouch;
    if (pt && lt && pt.team !== T && lt.team !== T && pt !== lt && (pt.x - lt.x) * od < -4) return 'backPass';
  }
  return '';
}

function updatePress(m, T, st, dt, sense) {
  if (st.pressT > 0) st.pressT -= dt;
  const trig = triggerNow(m, T);
  if (trig && trig !== st.lastTrig && st.pressT <= 0 && m.phase === 'play') {
    if (m.rng() < sense) {
      st.pressT = TC.tacPressTime; st.trigger = trig;
      m.events.push({ type: 'press', team: T, trigger: trig });
    }
  }
  st.lastTrig = trig;
  if (st.pressT <= 0) st.trigger = '';
}

// Lançamento possível nas costas da zaga: quem tem a bola está livre, de
// frente para o nosso gol, a uma distância de lançar, com alguém perto da linha.
function throughThreat(m, T, o, line) {
  const dir = attackDir(T);
  const ox = o.x * dir;
  if (ox - line < 10 || ox - line > 45 || Math.cos(o.facing) * dir > -0.2) return false;
  for (const q of m.players) if (q.team === T && !q.sentOff && Math.hypot(q.x - o.x, q.z - o.z) < 4) return false;
  for (const q of m.players) {
    if (q.team === T || q === o || q.role === 'GK' || q.sentOff) continue;
    if (Math.abs(q.x * dir - line) < 7) return true;
  }
  return false;
}

function lineTarget(m, T, st) {
  const dir = attackDir(T), b = m.ball, bx = b.x * dir;
  let x = -0.66 * HL * 0.8 + bx * 0.45 - 5; // acompanha a bola (a linha de antes)
  x += st.posture * (st.posture > 0 ? TC.tacBlockLosing : TC.tacBlockWinning);
  if (st.pressT > 0) x += TC.tacLinePress;
  const o = m.owner;
  // Bola saindo (rebatida, passe para trás do adversário): a linha sobe junta.
  if (!o && b.vx * dir > 6 && b.speed > 6) x += TC.tacLineStep;
  // Lançamento possível nas costas: recua antes de a bola sair.
  if (o && o.team !== T && st.lineSet && throughThreat(m, T, o, st.line)) x -= TC.tacLineDrop;
  x = Math.min(x, bx - 3);
  return clamp(x, -HL + 9, st.posture > 0.3 ? -2 : -6);
}

// Posição tática do jogador sem a bola (coordenadas do mundo).
export function anchorOf(m, p) {
  const st = tacState(m, p.team), dir = attackDir(p.team);
  const bx = m.ball.x * dir, bz = m.ball.z * dir;
  const poss = m.possessionTeam() === p.team;
  const post = st.posture;
  let x = p.homeX * HL * 0.8 + bx * 0.45 + (poss ? 8 : -5) + post * (post > 0 ? TC.tacBlockLosing : TC.tacBlockWinning);
  if (p.role === 'FW' && poss) x += 4;
  if (p.role === 'DF') x = poss ? Math.min(x, bx - 8) : st.line; // sem a bola, a linha anda junta
  else if (p.wingBack && !poss) x = Math.min(x, st.line + 3); // ala da linha de três volta para fechar o lado
  else if (!poss) {
    // Bloco compacto: meio e ataque não se afastam da linha da zaga.
    const front = p.role === 'FW' ? TC.tacGapDM + TC.tacGapMF : TC.tacGapDM;
    x = clamp(x, st.line + 4, st.line + front);
  }
  // Sem a bola o time se fecha e desliza para o lado da bola; com ela, se abre.
  let z = poss ? p.homeZ * HW * 0.85 * TC.tacWidthPoss + bz * 0.22 : p.homeZ * HW * 0.85 * TC.tacWidthDef + bz * TC.tacShiftDef;
  z = clamp(z, -HW + 2, HW - 2);

  if (poss && st.buildUp && m.owner) {
    // Saída de bola: zagueiros centrais se abrem, laterais sobem pelos lados,
    // um meia vem buscar entre as linhas.
    const ox = m.owner.x * dir, oz = m.owner.z * dir;
    if (p.role === 'DF' && Math.abs(p.homeZ) < 0.45) {
      x = Math.max(-HL + 11, ox + 3);
      z = Math.abs(p.homeZ) < 0.1 ? 0 : Math.sign(p.homeZ) * 16;
    } else if (p.role === 'DF') {
      x = Math.max(x, -HL + 26); z = Math.sign(p.homeZ) * (HW - 5);
    } else if (p.id === st.dropId) {
      x = ox + 14; z = clamp(oz * 0.4 + Math.sign(p.homeZ || 1) * 3, -12, 12);
    }
  }

  // Bola na ponta perto da área: os atacantes ocupam primeiro pau, segundo pau
  // e a meia-lua para receber o cruzamento.
  if (poss && bx > HL - 38 && Math.abs(bz) > 9) {
    const s = Math.sign(bz);
    if (p.slot === 9) { x = HL - 7; z = s * 2.5; }
    else if (p.slot === 10) { x = HL - 10; z = -s * 3.5; }
    else if (p.role === 'MF' && Math.sign(p.homeZ) === -s) { x = HL - 14; z = -s * 9; }
    else if (p.role === 'MF' && Math.abs(p.homeZ) < 0.5 && p.slot === (s > 0 ? 7 : 6)) { x = HL - 19; z = s * 2; }
  }
  if (poss) x = Math.min(x, m.offLine[p.team] - 0.8); // não fica em impedimento
  x = clamp(x, -HL + 9, HL - 5);
  return { x: x * dir, z: z * dir };
}

// Pressão por gatilho em curso: o time manda um segundo jogador na bola. Fora
// dos gatilhos só quem está mais perto vai na bola e o resto recompõe o bloco.
// (Um teste em que até esse primeiro só cercava de longe derrubou os gols de
// 2,7 para 1,9 por partida: ficou de fora.)
export const pressing = (m, T) => tacState(m, T).pressT > 0;
