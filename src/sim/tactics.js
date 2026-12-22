// Time que pensa junto: bloco compacto, linha de defesa que sobe e recua junta,
// gatilhos de pressão, saída de bola e postura pelo placar e pelo relógio.
// O estado de cada time fica em m.tac (criado aqui na primeira vez; a partida
// não precisa saber dele). ai.js lê este módulo para posicionar e pressionar.
//
// Posição sem a bola por FUNÇÃO (squad.js, functionsOf): zagueiro, lateral,
// ala, volante, meia, meia ofensivo, meia aberto, ponta e centroavante agem
// cada um do seu jeito, com e sem a posse, pela zona da bola e pela tática.
// Coordenadas do time: x cresce para o gol adversário, z espelhado pelo lado.
import { PITCH, TACTICS as TC } from '../config.js';
import { clamp, distPointSeg } from './util.js';
import { attackDir } from './sides.js';
import { formationOf, functionsOf } from './squad.js';

const HL = PITCH.halfLength, HW = PITCH.halfWidth;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const fresh = () => ({
  line: 0, lineSet: false, // linha da zaga (coordenadas do time), suavizada: anda junta
  posture: 0,              // >0 perdendo no fim (sobe e arrisca), <0 ganhando no fim (recua e segura)
  pressT: 0, trigger: '', lastTrig: '', // pressão por gatilho em curso
  buildUp: false, dropId: -1, // saída de bola: goleiro ou zagueiro com a bola, meia que se aproxima
  ballSide: 1,             // lado da bola (+1/-1, coordenadas do time), com folga no meio
  stT: 3, stFlip: 0,       // centroavante: troca entre pivô e profundidade
  coverId: -1, supId: -1,  // quem fazia a cobertura e o apoio (ai.js: só troca com folga)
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
const tune = (m, T, key) => {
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
function withFn(m, T, fn) {
  if (!m.fnList) assignFns(m);
  return (m.fnList[T][fn] || []).filter((q) => !q.sentOff);
}
// Posição do jogador entre os da mesma função (0 = vaga menor).
const fnIndex = (m, p) => Math.max(0, withFn(m, p.team, p.fn).indexOf(p));
const hasFlank = (m, T, side) => ['FB', 'WB'].some((f) => withFn(m, T, f).some((q) => Math.sign(q.homeZ) === side));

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
  if (poss) { st.pressT = 0; st.trigger = ''; st.lastTrig = ''; }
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

// Gatilhos de pressão: passe para trás, domínio ruim, bola no canto, adversário
// de costas. O nível decide se o time enxerga o gatilho (um sorteio quando ele aparece).
function triggerNow(m, T) {
  const o = m.owner, od = attackDir(1 - T); // sentido do ataque do adversário
  if (o && o.team !== T) {
    // Pressão alta: a saída de bola deles já é gatilho.
    const hi = tune(m, T, 'press');
    if (hi > 0 && o.role !== 'GK' && o.x * od < -HL + TC.tacPressHigh * hi) return 'high';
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
  const trig = triggerNow(m, T), press = tune(m, T, 'press');
  if (trig && trig !== st.lastTrig && st.pressT <= 0 && m.phase === 'play') {
    if (m.rng() < sense + press * TC.tacPressSense) {
      st.pressT = TC.tacPressTime * (1 + TC.tacPressTimeK * press); st.trigger = trig;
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
  x += tune(m, T, 'line') * TC.tacLineShift;
  if (st.pressT > 0) x += TC.tacLinePress;
  const o = m.owner;
  // Bola saindo (rebatida, passe para trás do adversário): a linha sobe junta.
  if (!o && b.vx * dir > 6 && b.speed > 6) x += TC.tacLineStep;
  // Lançamento possível nas costas: recua antes de a bola sair.
  if (o && o.team !== T && st.lineSet && throughThreat(m, T, o, st.line)) x -= TC.tacLineDrop;
  x = Math.min(x, bx - 3);
  return clamp(x, -HL + 9, st.posture > 0.3 || tune(m, T, 'line') > 0.3 ? -2 : -6);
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
    || (poss ? attackSpot(m, p, fn, st, dir, bx, bz, side) : defendSpot(m, p, fn, st, dir, bx, bz, side));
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

// Com a posse. bx, bz: bola (como ele a vê) em coordenadas do time.
function attackSpot(m, p, fn, st, dir, bx, bz, side) {
  const T = p.team, line = m.offLine[T], post = st.posture;
  const o = m.owner && m.owner.team === T ? m.owner : null;
  const ox = o ? o.x * dir : bx, oz = o ? o.z * dir : bz;
  const base = p.homeX * HL * 0.8 + bx * 0.45 + 8 + post * (post > 0 ? TC.tacBlockLosing : TC.tacBlockWinning);
  const bs = st.ballSide, mine = bs === side;
  // Lateral do lado da bola subindo (o ponta daquele lado corta para dentro e o
  // volante encosta para cobrir).
  const overlap = bx > -12 && hasFlank(m, T, bs);
  let x = base, z = p.homeZ * HW * 0.85 * TC.tacWidthPoss + bz * 0.22, free = 0;
  switch (fn) {
    case 'CB': {
      x = Math.min(base, bx - 13);
      z = Math.abs(p.homeZ) < 0.1 ? 0 : side * Math.max(Math.abs(p.homeZ) * HW * 0.92, 8);
      z += bz * 0.15 + (overlap ? bs * 2 : 0);
      break;
    }
    case 'FB': case 'WB': {
      const wb = fn === 'WB';
      if (mine && bx > -12) { x = Math.min(Math.max(base, bx + (wb ? 8 : 6)), line - 1); z = side * (HW - 2.5); } // ultrapassa por fora
      else if (mine) { x = Math.max(base, bx - 3); z = side * (HW - 4); }       // saída aberta, atrás da bola
      else if (wb) { x = Math.min(base, bx - 6); z = side * (HW - 8); }
      else { x = Math.min(base, Math.max(bx - 16, -HL + 16)); z = side * 12; } // o do outro lado fecha por dentro
      break;
    }
    case 'DM': {
      // Passe de segurança atrás de quem tem a bola, protegendo a frente da zaga.
      x = clamp(bx - 7, -HL + 18, line - 6);
      z = clamp(bz * 0.35 + (overlap ? bs * 3 : 0), -12, 12);
      free = 3;
      break;
    }
    case 'CM': {
      if (Math.abs(bz) > 12 && Math.sign(bz) === side) { x = bx + 1; z = bz - side * 12; } // diagonal por dentro
      else { x = Math.max(bx + 2, base); z = side * 11 + bz * 0.3; }
      free = TC.posRadius;
      break;
    }
    case 'AM': {
      // Entre as linhas, nas costas do meio adversário.
      x = Math.min(line - 7, Math.max(bx + 8, base));
      z = bz * 0.35 + side * 3;
      free = TC.posRadius;
      break;
    }
    case 'WM': {
      // Do lado da bola sobe para dar espaço ao lateral; com ele passando por fora, entra.
      x = Math.min(line - 2, Math.max(bx + (mine ? 8 : 2), base));
      z = overlap && mine ? side * 15 : side * (HW - 7);
      free = 4;
      break;
    }
    case 'W': {
      // Aberto no último homem; com o lateral passando por fora, corta para dentro.
      x = Math.min(line - 1, Math.max(bx + 10, base + 4));
      z = side * (HW - 4);
      if (overlap && mine && bx > -5) { z = side * 12; x = Math.min(line - 1.5, Math.max(bx + 5, base)); }
      free = 4;
      break;
    }
    case 'ST': {
      const sts = withFn(m, T, 'ST'), two = sts.length > 1, k = fnIndex(m, p);
      // Dois centroavantes: cada um no ombro do zagueiro do seu lado.
      const zb = bz * 0.3 + (two ? side * 7 : 0);
      const drop = bx < HL - 35 && (two ? (k + st.stFlip) % 2 === 1 : st.stFlip === 1);
      if (drop) { x = clamp(bx + 12, bx + 5, line - 7); z = bz * 0.4 + (two ? side * 4 : 0); free = 4; } // pivô: vem buscar
      else { x = line - 0.9; const dz = lastLineZ(m, T, dir, line, zb); z = dz + (two ? side : Math.sign(bz - dz) || side) * 1.8; } // no ombro do último zagueiro
      break;
    }
  }
  // Bola na ponta perto da área: centroavante no primeiro pau, o outro e a
  // ponta do lado de lá no segundo, meia chegando de trás na marca do pênalti,
  // meia ofensivo na meia-lua, ponta do lado da bola para o passe para trás.
  if (o && o !== p && bx > HL - 38 && Math.abs(bz) > 9) {
    const s = Math.sign(bz), k = fnIndex(m, p);
    if (fn === 'ST') { if (k === 0) { x = HL - 6.5; z = s * 2.5; } else { x = HL - 8.5; z = -s * 3.5; } free = 0; }
    else if (fn === 'W') { if (side === s) { x = HL - 14; z = s * 10; } else { x = HL - 7; z = -s * 5.5; } free = 0; }
    else if (fn === 'AM') { x = HL - 17.5; z = s * 2; free = 0; }
    else if (fn === 'CM' && k === 0 && bx > HL - 32) { x = HL - 11.5; z = -s * 1.5; free = 0; }
    else if (fn === 'WM' && side !== s) { x = HL - 15; z = -s * 10; free = 0; }
    else if (fn === 'DM') { x = HL - 30; z = s * 5; }
  } else if (o && o !== p && bx > HL - 36 && !st.buildUp) {
    // Bola pelo meio perto da área: pontas e abertos fecham na diagonal, por
    // dentro do lateral, e um meia chega de trás para o rebote.
    if (fn === 'W' || fn === 'WM') { x = Math.min(line - 1, HL - 9); z = side * 13; free = 0; }
    else if (fn === 'CM' && fnIndex(m, p) === 0) { x = Math.max(x, Math.min(bx + 3, HL - 18)); z = side * 7; }
  }
  if (st.buildUp && o) {
    // Saída de bola: zagueiros abrem, laterais sobem pelos lados, volante vem buscar.
    if (fn === 'CB') { x = Math.max(-HL + 11, ox + 3); z = Math.abs(p.homeZ) < 0.1 ? 0 : side * 16; }
    else if (fn === 'FB' || fn === 'WB') { x = Math.max(x, -HL + 26); z = side * (HW - 5); }
    else if (p.id === st.dropId) { x = ox + 13; z = clamp(oz * 0.4 + side * 3, -12, 12); free = 3; }
  }
  return { x, z, free };
}

// z do defensor da última linha mais perto de zb (coordenadas do time).
function lastLineZ(m, T, dir, line, zb) {
  let best = zb, bd = Infinity;
  for (const q of m.players) {
    if (q.team === T || q.role === 'GK' || q.sentOff || Math.abs(q.x * dir - line) > 5) continue;
    const d = Math.abs(q.z * dir - zb);
    if (d < bd) { bd = d; best = q.z * dir; }
  }
  return best;
}

// Sem a posse: linha, volante na frente dela, meio e ataque compactos, e o
// meio puxando para a linha do passe do adversário mais perto (corta o passe).
function defendSpot(m, p, fn, st, dir, bx, bz) {
  const line = st.line, post = st.posture;
  let x = p.homeX * HL * 0.8 + bx * 0.45 - 5 + post * (post > 0 ? TC.tacBlockLosing : TC.tacBlockWinning);
  let z = p.homeZ * HW * 0.85 * TC.tacWidthDef + bz * TC.tacShiftDef;
  switch (fn) {
    case 'CB': case 'FB': x = line; break; // a linha anda junta
    case 'WB': x = Math.min(x, line + 3); break; // ala da linha de três volta para fechar o lado
    case 'DM': x = line + TC.tacGapHold; z = clamp(bz * 0.4, -12, 12); break;
    case 'CM': case 'WM': x = clamp(x, line + 4, line + TC.tacGapDM); break;
    case 'AM': x = clamp(x, line + 6, line + TC.tacGapDM + 3); break;
    case 'W': x = clamp(x, line + 6, line + TC.tacGapWide); break;
    default: x = clamp(x, line + 4, line + TC.tacGapDM + TC.tacGapMF);
  }
  const o = m.owner;
  if (TC.laneCut > 0 && o && o.team !== p.team && o.role !== 'GK' && (fn === 'CM' || fn === 'AM' || fn === 'WM' || fn === 'DM')) {
    // Adversário sem a bola mais perto do lugar dele: fica entre ele e a bola.
    const wx = x * dir, wz = z * dir;
    let q = null, qd = 10;
    for (const e of m.players) {
      if (e.team === p.team || e === o || e.role === 'GK' || e.sentOff) continue;
      const d = Math.hypot(e.x - wx, e.z - wz);
      if (d < qd) { qd = d; q = e; }
    }
    if (q) {
      const lx = (o.x + (q.x - o.x) * 0.6) * dir, lz = (o.z + (q.z - o.z) * 0.6) * dir;
      x = Math.max(line + 3, x + (lx - x) * TC.laneCut); z += (lz - z) * TC.laneCut;
    }
  }
  return { x, z };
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

// ---------- espaço livre ----------
// Em volta do ponto da função (w, mundo), o lugar com linha de passe livre de
// quem tem a bola, longe de marcador e de companheiro, a uma distância de
// passe. Cada um reavalia no seu tempo (posEvery ±20%) e só troca com folga
// (posStick); na troca arranca (burstT, ai.js): desmarque com mudança de
// ritmo e de direção. A escolha é guardada como deslocamento (posK), então o
// alvo acompanha o bloco entre uma avaliação e outra.
const CAND = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]];

function freeSpace(m, p, o, w, r) {
  const T = p.team, dir = attackDir(T), line = m.offLine[T];
  const score = (k) => {
    const cx = w.x + CAND[k][0] * r, cz = w.z + CAND[k][1] * r;
    let s = -0.08 * r * Math.hypot(CAND[k][0], CAND[k][1]);
    if (cx * dir > line - 0.8) s -= 3;
    if (Math.abs(cz) > HW - 1.5 || Math.abs(cx) > HL - 2) s -= 3;
    let mo = 8, lane = 5;
    for (const q of m.players) {
      if (q.sentOff) continue;
      if (q.team !== T) {
        mo = Math.min(mo, Math.hypot(q.x - cx, q.z - cz));
        lane = Math.min(lane, distPointSeg(q.x, q.z, o.x, o.z, cx, cz));
      } else if (q !== p && q !== o && q.role !== 'GK') {
        const d = q.callT > 0 ? Math.hypot(q.callX - cx, q.callZ - cz) : Math.hypot(q.x - cx, q.z - cz);
        if (d < 8) s -= (8 - d) * 0.65; // dois no mesmo espaço
      }
    }
    s += Math.min(mo, 7) * 0.45 + Math.min(lane, 4) * 0.5 - (lane < 1.6 ? 1.5 : 0);
    const d0 = Math.hypot(cx - o.x, cz - o.z);
    if (d0 < 7) s -= (7 - d0) * 0.4;
    if (d0 > 30) s -= (d0 - 30) * 0.15;
    return s;
  };
  if (m.time >= (p.posNext || 0) || p.posFor !== o) {
    p.posNext = m.time + TC.posEvery * (0.8 + 0.4 * m.rng());
    const cur = p.posFor === o ? (p.posK | 0) : 0;
    let best = cur, bs = score(cur) + TC.posStick;
    for (let k = 0; k < CAND.length; k++) {
      if (k === cur) continue;
      const s = score(k);
      if (s > bs) { bs = s; best = k; }
    }
    if (best !== cur) p.burstT = TC.posBurst;
    p.posK = best; p.posFor = o;
  }
  const k = p.posK | 0;
  return { x: w.x + CAND[k][0] * r, z: w.z + CAND[k][1] * r };
}

// Pressão por gatilho em curso: o time manda um segundo jogador na bola. Fora
// dos gatilhos só quem está mais perto vai na bola e o resto recompõe o bloco.
// (Um teste em que até esse primeiro só cercava de longe derrubou os gols de
// 2,7 para 1,9 por partida: ficou de fora.)
export const pressing = (m, T) => tacState(m, T).pressT > 0;
