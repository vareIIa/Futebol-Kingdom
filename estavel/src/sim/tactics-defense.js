// O time sem a posse: a linha da zaga, os gatilhos de pressão, o lugar de cada
// função no bloco e quem cuida de quem na zona. Chamado por updateTactics e
// anchorOf (tactics.js) e por planDefense (ai-defense.js).
// Coordenadas do time: x cresce para o gol adversário, z espelhado pelo lado.
import { Math } from '../core/mat.js';
import { TACTICS as TC } from '../config.js';
import { HL, HW } from './campo.js';
import { clamp, smoothstep } from './util.js';
import { attackDir } from './sides.js';
import { tacState, tune } from './tactics.js';

const at = (T, v) => {
  for (let i = 1; i < T.length; i++) if (v <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]); }
  return T[T.length - 1][1];
};

// ---------- pressão ----------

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

export function updatePress(m, T, st, dt, sense) {
  if (st.pressT > 0) st.pressT -= dt;
  const press = tune(m, T, 'press'), go = (time, why) => {
    st.pressT = time; st.trigger = why;
    m.events.push({ type: 'press', team: T, trigger: why });
  };
  // Acabou de perder a bola no campo de ataque: alguns segundos em cima, todos os que
  // estão perto; se não roubou, volta correndo para o bloco.
  if (m.time - (st.hadAt ?? -9) < 0.1 && m.phase === 'play' && !m.deadBall && m.time > (st.contraAt || 0)
    && m.ball.x * attackDir(T) > TC.tacContraFrom - 12 * press) {
    st.contraAt = m.time + TC.tacContraCd;
    if (m.rng() < sense + press * TC.tacPressSense) go(TC.tacContraTime * (0.7 + 0.4 * sense), 'lost');
  }
  const trig = triggerNow(m, T);
  if (trig && trig !== st.lastTrig && st.pressT <= 0 && m.phase === 'play' && m.rng() < sense + press * TC.tacPressSense) {
    go(TC.tacPressTime * (1 + TC.tacPressTimeK * press), trig);
  }
  st.lastTrig = trig;
  if (st.pressT <= 0) st.trigger = '';
}

// ---------- linha ----------

// Quanto quem tem a bola está solto e de frente para o nosso gol (0 a 1): é ele que
// pode lançar nas costas da zaga.
function looseOnBall(m, T, o) {
  let d = 9;
  for (const q of m.players) if (q.team === T && !q.busy && q.role !== 'GK') d = Math.min(d, Math.hypot(q.x - o.x, q.z - o.z));
  return smoothstep(2.5, 6.5, d) * smoothstep(-0.2, 0.6, -Math.cos(o.facing) * attackDir(T));
}

export function lineTarget(m, T, st) {
  const dir = attackDir(T), b = m.ball, bx = b.x * dir, o = m.owner;
  let x = at(TC.tacLine, bx + HL) - HL;
  x += st.posture * (st.posture > 0 ? TC.tacBlockLosing : TC.tacBlockWinning);
  x += tune(m, T, 'line') * TC.tacLineShift;
  if (st.pressT > 0) x += TC.tacLinePress;
  // Bola saindo (rebatida, passe para trás do adversário): a linha sobe junta e deixa
  // impedido quem ficou.
  if (!o && b.vx * dir > 6 && b.speed > 6) x += TC.tacLineStep;
  // Solto e de frente: recua antes de a bola sair. Apertado ou de costas: volta a subir.
  if (o && o.team !== T && o.role !== 'GK') st.loose = (st.loose || 0) + (looseOnBall(m, T, o) - (st.loose || 0)) * 0.07;
  else st.loose = (st.loose || 0) * 0.97;
  x -= TC.tacLineDrop * st.loose * smoothstep(75, 45, bx + HL);
  // Vai sair um cruzamento: todos correm para o próprio gol, para não serem atacados nas costas.
  const S = tacState(m, 1 - T).shape;
  if (S && S.cruza > m.time) x -= TC.tacLineCross;
  x = Math.min(x, bx - 3);
  return clamp(x, -HL + 9, st.posture > 0.3 || tune(m, T, 'line') > 0.3 ? -2 : -6);
}

// ---------- bloco ----------

// Sem a posse: quatro linhas que deslizam juntas para o lado da bola. O do outro lado
// fecha por dentro até a trave mais longe; quanto mais perto do nosso gol, mais estreito.
// (p.bsX, p.bsZ guardam o lugar puro, antes de ele se ajeitar por um adversário.)
export function defendSpot(m, p, fn, st, dir, bx, bz) {
  const line = st.line, D = bx + HL;
  const wide = smoothstep(14, 40, D), mid = line + TC.tacGapDM, side = Math.sign(p.homeZ) || 1;
  const near = side * bz > 0, far = smoothstep(8, 24, Math.abs(bz)); // do lado da bola; bola aberta
  let x, z;
  switch (fn) {
    case 'CB': case 'FB': case 'WB':
      x = line;
      z = bz * (TC.tacShiftBack - 0.09 * (1 - wide)) + p.homeZ * (17.5 + 5 * wide);
      // Lateral do lado da bola sai um pouco da linha; o outro fecha meio metro atrás dos zagueiros.
      if (fn !== 'CB') x += near ? 1.5 * far : -0.5;
      break;
    case 'DM': case 'CM': case 'WM':
      x = mid + (fn === 'DM' ? -2 : fn === 'WM' ? (near ? 1 : -1) * far : 1);
      z = bz * TC.tacShiftMid + p.homeZ * (14.5 + 3.5 * wide);
      break;
    case 'AM': x = mid + 5; z = bz * TC.tacShiftMid + p.homeZ * 14; break;
    case 'W': x = mid + (near ? 3 : 1.5); z = bz * TC.tacShiftMid + p.homeZ * (15 + 3 * wide); break;
    default: { // atacantes: o do lado da bola fecha a volta, o outro fica entre as linhas e o contra-ataque
      x = mid + TC.tacGapMF + (near ? -1.5 : 1.5) * far;
      z = bz * 0.36 + p.homeZ * 22;
    }
  }
  const back = fn === 'CB' || fn === 'FB' || fn === 'WB', front = fn === 'ST';
  // Ninguém do meio fica à frente da bola: ela passou, eles voltam.
  if (!back) x = Math.min(x, Math.max(bx + (front ? 7 : -1.5), line + (front ? 12 : 4.5)));
  p.bsX = x; p.bsZ = z;
  // Alguém na zona dele (zoneMen): quem é da linha encosta de lado, do lado do gol;
  // quem é do meio entra na linha do passe até ele.
  const q = p.zone, o = m.owner || m.passTarget;
  if (q && o && o.team !== p.team && !q.sentOff && q !== m.owner) {
    const qx = q.x * dir, qz = q.z * dir;
    if (back) {
      z += clamp(qz + q.vz * dir * 0.25 - z, -4.5, 4.5) * (TC.zoneBack + (0.85 - TC.zoneBack) * smoothstep(34, 20, qx + HL));
      // Corrida nas costas com quem lança solto (ou a bola já no ar): vai junto.
      const run = -q.vx * dir;
      if (run > 3.5 && qx < line + 3 && (st.loose > 0.5 || !m.owner)) x = Math.min(x, qx - 1.2 - run * 0.3);
      // Perto do gol quem manda é o atacante, não a linha.
      else if (qx + HL < 20) x = Math.min(x, Math.max(qx - 1.2, line - 5));
    } else if (o.role !== 'GK') {
      const u = 0.62, lx = o.x * dir + (qx - o.x * dir) * u, lz = o.z * dir + (qz - o.z * dir) * u;
      x = Math.max(line + 3, x + clamp(lx - x, -4, 4) * TC.laneCut); z += clamp(lz - z, -5, 5) * TC.laneCut;
    }
  }
  return { x, z };
}

// Quem cuida de quem na zona: cada um pega o adversário mais perto do lugar dele no
// bloco. Quem sai da zona passa para o companheiro; a folga evita que troquem a toda hora.
// Refeito poucas vezes por segundo (o time não reage todo no mesmo passo).
const PAR = [];
export function zoneMen(m, T, st) {
  if ((m.tick + T * 5) % 10) return;
  const dir = attackDir(T);
  let n = 0;
  for (const p of m.players) {
    if (p.team !== T || p.role === 'GK' || p.sentOff) continue;
    const old = p.zone; p.zone = null;
    if (p.bsX === undefined || p.hum) continue;
    const back = p.fn === 'CB' || p.fn === 'FB' || p.fn === 'WB';
    if (p.fn === 'ST') continue;
    for (const q of m.players) {
      if (q.team === T || q.role === 'GK' || q === m.owner || q.sentOff) continue;
      const dx = q.x * dir + q.vx * dir * 0.3 - p.bsX, dz = q.z * dir + q.vz * dir * 0.3 - p.bsZ;
      if (back ? dx > 11 : dx < -5) continue; // na frente do meio é do meio; nas costas dele, da linha
      const c = Math.hypot(back ? Math.max(0, dx) * 0.7 : dx, dz) - (q === old ? 2 : 0);
      if (c < 9) { const e = PAR[n] || (PAR[n] = {}); e.c = c; e.p = p; e.q = q; n++; }
    }
  }
  const L = PAR.slice(0, n).sort((a, b) => a.c - b.c);
  st.zoned = st.zoned || new Set(); st.zoned.clear();
  for (const { p, q } of L) if (!p.zone && !st.zoned.has(q.id)) { p.zone = q; st.zoned.add(q.id); }
}
