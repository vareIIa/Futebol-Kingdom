// Dribles do catálogo (src/sim/skills.js) feitos pelo corpo inteiro.
//
// A simulação diz qual drible está em curso (p.action === 'skill', p.skill = id
// do catálogo, p.skillT, p.skillDur, p.skillDir, p.skillFoot, p.skillQ); daqui
// sai o corpo. Em vez de 25 animações, um gerador:
//  1. Tempo e espelho. A duração pedida dá o multiplicador de tempo (e a espera
//     das fases "segura"); o lado e o pé dizem se é a versão canônica (pé
//     direito) ou o espelho, e se o toque vai pela variante (alt).
//  2. Previsão. O caminho do corpo é o da simulação, passo a passo (p.sk.cam,
//     skills.js), e o da bola, o da ficha. O que o corpo e a bola fizerem de
//     diferente é corrigido a cada quadro.
//  3. Pés. Cada pé tem uma linha do tempo vinda do plano (skillplans.js): apoios
//     (o pé fica parado no MUNDO; pode girar sobre a ponta), pontos de passagem (a
//     perna que contorna a bola) e os toques (toquesDe), em que a face do pé da
//     ficha fica tangente à bola real. O lugar do apoio sai da força que ele faz: do
//     lado contrário ao da aceleração, longe do quadril. Entre um apoio e outro o pé
//     passa pelos toques com a velocidade da bola: empurra e segue com ela.
//  4. Quadril. Desce o que o plano pede (8 a 14 cm) e o que as pernas plantadas
//     mandam: é o joelho dobrado que deixa o pé pisar longe.
//  5. Tronco, braços e cabeça. O corpo deita para o lado da aceleração, na mesma
//     regra da corrida (upper.js); por cima, as fintas dos dados, que seguram um
//     instante no ponto mais aberto, e os acentos de cada plano. O olhar sai antes
//     dos ombros, e eles antes do quadril.
//  6. Entrada e saída. Os pés começam de onde estão e o resto do corpo da pose em
//     que estava. No fim a corrida recebe os pés onde estão, em fase com o que está
//     no chão, e o tronco já vem na inclinação dela.
// Qualidade baixa (p.skillQ) = gesto mais largo e mais atrasado; o estilo do
// jogador (style.js) muda atrasos, base e braços.
import { BALL, SIM_DT } from '../../../config.js';
import { angleDiff, clamp } from '../../../sim/util.js';
import { skillPorId, bolaNoInstante, caminhoDoDrible, corpoDoDrible, toquesDe } from '../../../sim/skills.js';
import { ANK, FOOT, IKO, LMAX, LegKin, TOE, lerp, smooth } from '../rig.js';
import { KICK_KEYS, footPt, legTo } from './kick.js';
import { pesDaqui } from '../passos.js';
import { sample } from '../timeline.js';
import { PLANOS } from './skillplans.js';
import * as THREE from 'three';

const R = BALL.radius;
const HZ = 1 / SIM_DT, TAIL = 0.8;
// Chaves que o drible controla (a mistura de camadas não as suaviza de novo):
// no modo cheio todas; no modo "sobre a corrida" só as de cima.
export const SKILL_KEYS = [...KICK_KEYS, 'head', 'drop'];
export const SKILL_UPPER = ['shL', 'elL', 'shR', 'elR', 'abd', 'abA', 'lean', 'roll', 'twist', 'yawP', 'sway', 'nod', 'fwdS', 'shift', 'head', 'drop'];

// Drible do catálogo novo? (os ids antigos 'cut', 'spin' seguem em dribble.js)
export const isCatalogSkill = (p) => p.action === 'skill' && !!skillPorId(p.skill) && !!PLANOS[p.skill];

// Faces do pé no referencial do tornozelo (x para a ponta, y para cima, z para a
// direita): ponto e normal para fora, z multiplicado pelo lado do pé.
// pitch: inclinação do pé no toque (positivo = ponta para cima).
const FACES = {
  dentro: { p: [0.07, -0.005, -0.055], n: [0, 0, -1], pitch: 0.04 },
  fora: { p: [0.09, -0.005, 0.055], n: [0, 0, 1], pitch: 0.04 },
  sola: { p: [0.07, -0.045, 0], n: [0, -1, 0], pitch: 0.38 },
  peito: { p: [0.2, 0.0, 0], n: [1, 0, 0], pitch: -0.08 },
  peitoAr: { p: [0.1, 0.045, 0], n: [0, 1, 0], pitch: -0.05 },
  bico: { p: [0.2, -0.03, 0], n: [1, 0, 0], pitch: 0.15 },
  calcanhar: { p: [-0.06, 0, 0], n: [-1, 0, 0], pitch: -0.25 },
};
const faceOf = (parte, h) => (parte === 'peito' && h > 0.2 ? FACES.peitoAr : FACES[parte] || FACES.dentro);
// Rumo da ponta do pé em relação ao rumo do empurrão, por face (pé direito; o esquerdo espelha).
const FACE_YAW = { dentro: Math.PI / 2, fora: -Math.PI / 2, peito: 0, peitoAr: 0, bico: 0, calcanhar: Math.PI, sola: 0 };

// ---------- tempo ----------
// Multiplicador de tempo e espera a partir da duração pedida pela simulação.
function timing(S, dur, q) {
  let non = 0, seg = null;
  for (const f of S.fases) { if (f.segura) seg = f; else non += f.dur; }
  let tempo, segura = null;
  if (!seg) tempo = dur / non;
  else {
    tempo = clamp(1.08 - 0.14 * q, 0.85, 1.4);
    segura = clamp(dur - tempo * non, seg.segura.min, seg.segura.max);
    tempo = (dur - segura) / non;
  }
  return { tempo: clamp(Number.isFinite(tempo) ? tempo : 1, 0.5, 2.5), segura };
}

// Tabela das fases: começo e duração canônicos (dos dados) e reais (com o tempo).
function phaseTable(sk) {
  const S = sk.S, c0 = [], cd = [], r0 = [], rd = [];
  let a = 0, b = 0;
  for (const f of S.fases) {
    const d = f.segura ? clamp(sk.segura == null ? f.dur : sk.segura, f.segura.min, f.segura.max) : f.dur * sk.tempo;
    c0.push(a); cd.push(f.dur); r0.push(b); rd.push(d);
    a += f.dur; b += d;
  }
  sk.c0 = c0; sk.cd = cd; sk.r0 = r0; sk.rd = rd; sk.Tc = a; sk.T = b;
}
// Tempo canônico (segundos dos dados) → tempo real.
function realT(sk, tc) {
  if (tc <= 0) return tc * sk.tempo;
  const n = sk.c0.length;
  for (let i = 0; i < n; i++) {
    if (tc <= sk.c0[i] + sk.cd[i] || i === n - 1) {
      if (tc > sk.c0[i] + sk.cd[i]) return sk.T + (tc - sk.Tc) * sk.tempo;
      return sk.r0[i] + (tc - sk.c0[i]) / sk.cd[i] * sk.rd[i];
    }
  }
  return tc;
}
function canonT(sk, tr) {
  if (tr <= 0) return tr / sk.tempo;
  const n = sk.r0.length;
  for (let i = 0; i < n; i++) {
    if (tr <= sk.r0[i] + sk.rd[i] || i === n - 1) {
      if (tr > sk.r0[i] + sk.rd[i]) return sk.Tc + (tr - sk.T) / sk.tempo;
      return sk.c0[i] + (tr - sk.r0[i]) / Math.max(1e-6, sk.rd[i]) * sk.cd[i];
    }
  }
  return tr;
}

// ---------- previsão ----------
// Corpo no mundo (posição, giro G e rumo Ru em relação ao de entrada, velocidade V e
// aceleração) e bola em relação a ele, um valor por passo da simulação. O caminho novo
// só troca do instante em que foi refeito em diante: o que já passou fica.
const CAMPOS = ['x', 'z', 'G', 'Ru', 'V', 'ax', 'az', 'Bf', 'Bs', 'Bh'];
function predict(sk) {
  const M = sk.M, C = M ? M.cam : sk.cam, n = Math.ceil((sk.T + TAIL) * HZ) + 3, k0 = sk.novo ? 0 : clamp(Math.round(C.t0 * HZ), 0, n - 1);
  let A = sk.pr;
  if (!A || A.x.length < n) {
    const B = {};
    for (const c of CAMPOS) { B[c] = new Float64Array(n + 40); if (A) B[c].set(A[c].subarray(0, Math.min(k0, A.n))); }
    A = sk.pr = B;
  }
  A.n = n;
  let ru = k0 > 0 ? A.Ru[k0 - 1] : 0;
  for (let k = k0; k < n; k++) {
    const t = k / HZ, i = clamp(Math.round((t - C.t0) * HZ), 0, C.n), r = t - C.t0 - i / HZ, vx = C.vx[i], vz = C.vz[i];
    A.x[k] = C.x[i] + vx * r; A.z[k] = C.z[i] + vz * r;
    A.V[k] = Math.hypot(vx, vz); A.G[k] = C.facing[i] - sk.yaw0;
    if (A.V[k] > 0.5) ru += angleDiff(ru, Math.atan2(vz, vx) - sk.yaw0);
    A.Ru[k] = ru; A.ax[k] = C.ax[i]; A.az[k] = C.az[i];
    const b = bolaNoInstante(sk.S, Math.min(t, sk.T), sk.opts);
    A.Bf[k] = b.f; A.Bs[k] = b.s; A.Bh[k] = b.h;
  }
  sk.novo = false; sk.ver = M ? M.ver : 0;
}
function at(arr, sk, t) {
  const x = clamp(t * HZ, 0, sk.pr.n - 1.001), k = Math.floor(x), u = x - k;
  return arr[k] + (arr[k + 1] - arr[k]) * u;
}
// Corpo e bola previstos no mundo (com a correção do quadro).
function bodyW(sk, t, o) { o.x = at(sk.pr.x, sk, t) + sk.eBx; o.z = at(sk.pr.z, sk, t) + sk.eBz; return o; }
function ballPlan(sk, t, o) {
  const f = at(sk.pr.Bf, sk, t), s = at(sk.pr.Bs, sk, t);
  o.x = at(sk.pr.x, sk, t) + f * sk.c - s * sk.s; o.z = at(sk.pr.z, sk, t) + f * sk.s + s * sk.c;
  return o;
}
function ballW(sk, t, o) {
  // Até o próximo toque ela rola (ou voa) como vai agora; depois, a simulação a
  // manda para o caminho do drible.
  const L = sk.livre;
  if (L && t < L.te) {
    const d = Math.max(0, t - sk.el), g = L.ar ? d : L.v > 0 ? Math.min(d, L.v / BALL.dribbleDecel) : 0, u = L.ar ? g : g - 0.5 * BALL.dribbleDecel * g * g / Math.max(1e-6, L.v);
    o.x = sk.bx + L.vx * u; o.z = sk.bz + L.vz * u; o.y = Math.max(R, sk.by + L.vy * d - 0.5 * BALL.gravity * d * d * (L.ar ? 1 : 0));
    return o;
  }
  ballPlan(sk, t, o); o.x += L ? sk.eBx : sk.eLx; o.z += L ? sk.eBz : sk.eLz; o.y = at(sk.pr.Bh, sk, t);
  return o;
}
const headingAt = (sk, t, giro) => sk.yaw0 + (giro ? at(sk.pr.G, sk, t) : at(sk.pr.Ru, sk, t));
const _p0 = { x: 0, z: 0 }, _p1 = { x: 0, z: 0 };
// Rumo (no mundo) da bola logo depois do instante t: para onde o toque a empurra.
function pushHeading(sk, t) {
  const t1 = t + 0.035, a = ballPlan(sk, t, _p0), b = ballPlan(sk, t1, _p1), df = b.x - a.x, ds = b.z - a.z;
  return { h: Math.atan2(ds, df), sp: Math.hypot(df, ds) / 0.035 };
}

// ---------- plano dos pés ----------
// Converte o plano canônico (skillplans.js) em eventos por pé (índice real 0/1),
// com o espelho aplicado, os toques dos dados e as emendas de entrada.
function compile(v, sk) {
  const PL = sk.plan, sg = sk.sg;
  const peIdx = (pe) => ((pe === 'R') !== sk.esp ? 1 : 0);
  const F = [[], []];
  const wide = 0.035 * (1 - sk.q) + (v.style.width || 0);
  for (const e of PL.pes || []) {
    const i = peIdx(e.pe), side = i ? 1 : -1;
    if (e.tipo === 'apoio') {
      F[i].push({ type: 'plant', a: e.a, b: e.b, ref: e.ref, f: e.f, s: sg * e.s + (e.ref === 'bola' ? side * wide : 0), tRef: e.at ?? (e.ref === 'forca' ? (e.a + e.b) / 2 : e.a), k: e.k ?? 1,
        yaw: e.yaw == null ? null : sg * e.yaw, yaw1: e.yaw1 == null ? null : sg * e.yaw1, fixed: null, side });
    } else {
      F[i].push({ type: 'key', a: e.t, b: e.t, ref: e.ref, f: e.f, s: sg * e.s, h: e.h, tRef: e.at ?? e.t, side,
        yaw: e.yaw == null ? null : sg * e.yaw, pitch: e.pitch });
    }
  }
  // Toques dos dados (tempo canônico). Sola seguida de sola no mesmo pé vira um só apoio na bola.
  const tq = toquesDe(sk.S, { espelho: sk.esp, alt: sk.alt });
  const over = PL.toques || {};
  let prev = null;
  tq.forEach((c, k) => {
    if (c.parte === 'tronco') return; // (a bola no peito é do tronco, nos acentos do plano)
    const i = c.pe === 'R' ? 1 : 0, o = over[k] || {};
    const end = o.ate ?? c.t + (c.dur || 0);
    if (prev && prev.i === i && prev.parte === c.parte && c.parte === 'sola' && c.t - prev.b < 0.07) { prev.b = Math.max(prev.b, end); return; }
    const ev = { type: 'touch', i, a: c.t, b: end, parte: c.parte, pitch: o.pitch, yawOff: o.yaw == null ? 0 : sg * o.yaw, side: i ? 1 : -1 };
    if (o.pulo) ev.skip = true;
    F[i].push(ev);
    prev = ev;
  });
  // Apoio que chega até um toque do mesmo pé (o pé estaria no chão e na bola ao
  // mesmo tempo, e saltava de um para o outro): termina a tempo de o pé sair do chão.
  for (let i = 0; i < 2; i++) {
    for (const e of F[i]) {
      if (e.type !== 'touch') continue;
      for (const pl of F[i]) if (pl.type === 'plant' && pl.a < e.a && pl.b > e.a - 0.065) pl.b = e.a - 0.065;
    }
    F[i] = F[i].filter((e) => e.type !== 'plant' || e.b > e.a + 0.03);
  }
  for (const L of F) L.sort((x, y) => x.a - y.a);
  sk.F = F;
  // Apoio longo demais para a velocidade (o corpo passaria do pé): vira passinhos.
  for (let i = 0; i < 2; i++) splitLong(sk, i);
  entryFix(v, sk);
  for (let i = 0; i < 2; i++) for (const e of sk.F[i]) if (e.type === 'plant' && !e.fixed) plantClear(sk, e);
  for (let i = 0; i < 2; i++) for (const e of sk.F[i]) if (e.type === 'plant') plantTrim(sk, e);
}

// Apoio no caminho da bola (o gancho da meia-volta, o rolinho e a sola passam
// rente ao pé de apoio): o lugar do apoio anda o mínimo para a chuteira ficar
// fora da bola durante todo o apoio. Desvio guardado no apoio (e.ox, e.oz, mundo).
const _pc = { x: 0, z: 0, y: 0 }, _pb = { x: 0, z: 0, y: 0 };
function plantClear(sk, e) {
  e.ox = 0; e.oz = 0;
  const ta = Math.max(realT(sk, e.a), sk.el), tb = realT(sk, e.b);
  if (tb <= ta) return;
  for (let it = 0; it < 4; it++) {
    plantLive(sk, e, _pc);
    let bx = 0, bz = 0, bd = 0;
    for (let t = ta; t <= tb + 1e-6; t += 0.01) {
      ballW(sk, t, _pb);
      const psi = drawnYaw(sk, e, t), cp = Math.cos(psi), sp = Math.sin(psi);
      const dx = _pb.x - _pc.x, dz = _pb.z - _pc.z, uy = _pb.y - FOOT;
      const ux = dx * cp + dz * sp, lz = -dx * sp + dz * cp;
      const qx = clamp(ux, BX0, BX1), qy = clamp(uy, BY0, BY1), qz = clamp(lz, -BZ, BZ);
      const ex = ux - qx, ey = uy - qy, ez = lz - qz, d = Math.hypot(ex, ey, ez), need = R + 0.01;
      if (d >= need) continue;
      // Quanto o pé anda (no chão) para a bola sair da caixa.
      const hx = ex, hz = ez, hn = Math.hypot(hx, hz);
      let mx, mz, m;
      if (hn > 1e-4 && d > 1e-4) { m = Math.sqrt(Math.max(0, need * need - ey * ey)) - hn; mx = -hx / hn; mz = -hz / hn; }
      else { const cx = ux - (BX0 + BX1) / 2, n = Math.max(1e-4, Math.hypot(cx, lz)); mx = -cx / n; mz = -lz / n; m = need + 0.06; }
      if (m > bd) { bd = m; bx = (mx * cp - mz * sp) * m; bz = (mx * sp + mz * cp) * m; }
    }
    if (bd < 0.002) break;
    e.ox += bx * 1.05; e.oz += bz * 1.05;
  }
  // Mais de 12 cm: o plano é que está errado; não leva o pé para longe do corpo.
  const n = Math.hypot(e.ox, e.oz);
  if (n > 0.12) { e.ox *= 0.12 / n; e.oz *= 0.12 / n; }
}
// Apoio que a bola ainda atravessa (o pé de apoio da corrida, que fica onde
// estava, ou um desvio que não bastou): o pé sai do chão antes de a bola chegar
// (o calcanhar já sobe um pouco antes), em vez de ficar plantado com a bola dentro.
function plantTrim(sk, e) {
  const ta = Math.max(realT(sk, e.a), sk.el), tb = realT(sk, e.b);
  if (tb <= ta + 0.05) return;
  const P = e.fixed || plantLive(sk, e, _pc);
  for (let t = ta; t <= tb + 1e-6; t += 0.005) {
    ballW(sk, t, _pb);
    const psi = drawnYaw(sk, e, t), cp = Math.cos(psi), sp = Math.sin(psi);
    const dx = _pb.x - P.x, dz = _pb.z - P.z, uy = _pb.y - FOOT;
    const ux = dx * cp + dz * sp, lz = -dx * sp + dz * cp;
    const ex = ux - clamp(ux, BX0, BX1), ey = uy - clamp(uy, BY0, BY1), ez = lz - clamp(lz, -BZ, BZ);
    if (Math.hypot(ex, ey, ez) >= R + 0.004) continue;
    const t1 = Math.max(t - 0.09, ta + 0.05); // (sobe com tempo: em 30 ms o joelho dobrava 50 graus num quadro)
    if (t1 < tb) e.b = canonT(sk, t1);
    return;
  }
}

function plantLive(sk, e, o) {
  // Posição do apoio no mundo (antes de pousar: prevista, com a correção do quadro).
  const tr = realT(sk, e.tRef);
  if (e.ref === 'forca') pisaForca(sk, e, tr, o);
  else if (e.ref === 'bola') {
    ballW(sk, tr, o);
    o.x += e.f * sk.c - e.s * sk.s; o.z += e.f * sk.s + e.s * sk.c;
  } else if (e.ref === 'corpo') {
    bodyW(sk, tr, o);
    o.x += e.f * sk.c - e.s * sk.s; o.z += e.f * sk.s + e.s * sk.c;
  } else {
    // 'passo' (rumo do movimento) ou 'giro' (para onde o tronco aponta): o pé na sua faixa.
    bodyW(sk, tr, o);
    const h = headingAt(sk, tr, e.ref === 'giro'), ch = Math.cos(h), sh = Math.sin(h);
    const lat = e.side * 0.11 + e.s;
    o.x += e.f * ch - lat * sh; o.z += e.f * sh + lat * ch;
  }
  if (e.ox) { o.x += e.ox; o.z += e.oz; }
  return o;
}

// Onde o pé pisa para dar ao corpo a aceleração que ele tem durante o apoio: do lado
// contrário ao dela, como o cabo de um pêndulo de cabeça para baixo (a regra da corrida,
// passos.js, com a perna mais dobrada). f, s: ajuste do plano; k: quanto da abertura.
const LONGE = 0.47, MOLE = 7, PERTO = 0.5, FUNDO = 0.6;
const _q0 = { x: 0, z: 0 }, _q1 = { x: 0, z: 0 };
function pisaForca(sk, e, tr, o) {
  const ta = realT(sk, e.a), tb = realT(sk, e.b), T = Math.max(0.05, tb - ta), h = headingAt(sk, tr, true), ch = Math.cos(h), sh = Math.sin(h);
  const vx = (t) => at(sk.pr.V, sk, t) * Math.cos(sk.yaw0 + at(sk.pr.Ru, sk, t)), vz = (t) => at(sk.pr.V, sk, t) * Math.sin(sk.yaw0 + at(sk.pr.Ru, sk, t));
  const ax = (vx(tb) - vx(ta)) / T, az = (vz(tb) - vz(ta)) / T, am = Math.hypot(ax, az), d = am > 0.3 ? LONGE * e.k * (1 - Math.exp(-am / MOLE)) / am : 0;
  let f = -(ax * ch + az * sh) * d + e.f, s = e.side * (ax * sh - az * ch) * d;
  // (Quem abre é o pé de fora; o de dentro quase não cruza por baixo do corpo.)
  if (s < 0) s = Math.max(0.5 * s, -0.12);
  s = e.side * (s + 0.11) + e.s;
  bodyW(sk, tr, o);
  o.x += f * ch - s * sh; o.z += f * sh + s * ch;
  // No alcance da perna ao pisar e ao sair.
  bodyW(sk, ta, _q0); bodyW(sk, tb, _q1);
  for (let k = 0; k < 2; k++) { puxa(o, _q1, FUNDO); puxa(o, _q0, PERTO); }
}
function puxa(o, q, r) { const dx = o.x - q.x, dz = o.z - q.z, d = Math.hypot(dx, dz); if (d > r) { o.x = q.x + dx * r / d; o.z = q.z + dz * r / d; } }

const TMP = { x: 0, z: 0, y: 0 }, TMP2 = { x: 0, z: 0, y: 0 };
function splitLong(sk, i) {
  const L = sk.F[i];
  for (let k = 0; k < L.length; k++) {
    const e = L[k];
    if (e.type !== 'plant' || e.fixed) continue;
    const ta = realT(sk, e.a), tb = realT(sk, e.b);
    plantLive(sk, e, TMP);
    let cut = -1;
    for (let t = ta + 0.02; t < tb; t += 0.01) {
      bodyW(sk, t, TMP2);
      if (Math.hypot(TMP.x - TMP2.x, TMP.z - TMP2.z) > FUNDO + 0.02) { cut = t; break; }
    }
    if (cut < 0 || cut - ta < 0.07 || tb - cut < 0.06) continue;
    // Pulinho: o apoio termina e recomeça um pouco à frente (no mesmo lado do corpo).
    const c1 = canonT(sk, cut - 0.012), c2 = canonT(sk, cut + 0.022);
    bodyW(sk, cut + 0.022, TMP2);
    const h = headingAt(sk, cut + 0.022, false), ch = Math.cos(h), sh = Math.sin(h);
    // offset do apoio original em relação ao corpo no seu início, no rumo
    bodyW(sk, ta, TMP2);
    const dx = TMP.x - TMP2.x, dz = TMP.z - TMP2.z;
    const lat = -dx * sh + dz * ch;
    const ne = { type: 'plant', a: c2, b: e.b, ref: 'passo', f: 0.14, s: lat - e.side * 0.11, tRef: c2, yaw: e.yaw1 ?? e.yaw, yaw1: e.yaw1, fixed: null, side: e.side, hop: true };
    e.b = c1;
    L.splice(k + 1, 0, ne);
  }
}

// Emenda com a passada em curso: o pé que está no chão continua plantado até a
// hora de sair para o primeiro evento dele; o que está no ar sai de onde está.
function entryFix(v, sk) {
  const el = sk.el, tc0 = canonT(sk, el);
  for (let i = 0; i < 2; i++) {
    const L = sk.F[i];
    const aw = v.ankW && v.ankW[i], av = v.ankV && v.ankV[i];
    const pos = aw ? { x: aw.x, y: aw.y, z: aw.z } : null;
    const st = sk.start[i] = { x: pos ? pos.x : 0, y: pos ? pos.y : FOOT, z: pos ? pos.z : 0, vx: av ? clamp(av.x, -9, 9) : 0, vy: av ? clamp(av.y, -4, 1) : 0, vz: av ? clamp(av.z, -9, 9) : 0, ok: !!pos };
    // Saindo de um toque, o pé não segue mais rápido que a bola que acabou de tocar.
    if (pos && sk.M && sk.M.toca) {
      const dx = sk.bx - pos.x, dz = sk.bz - pos.z, n = Math.hypot(dx, dz) || 1, r = ((st.vx - sk.bvx) * dx + (st.vz - sk.bvz) * dz) / n;
      if (n < 0.45 && r > 0) { st.vx -= r * dx / n; st.vz -= r * dz / n; }
    }
    const Fi = v.feet && v.feet[i];
    const planted = pos && pos.y < FOOT + 0.03 && (!Fi || Fi.wc > 0.5);
    st.planted = !!planted;
    // descarta o que já passou
    while (L.length && realT(sk, L[0].b) < el - 1e-4) L.shift();
    if (!pos) continue;
    let first = L[0];
    // O primeiro apoio longe demais para a hora marcada: o pé não teleporta,
    // pousa quando um passo normal chegaria lá (o pé no balanço anda ~5,5 m/s;
    // correndo, perto do dobro da velocidade do corpo — sem isso, no pique o apoio
    // da ficha era descartado e os dois pés ficavam no ar até o toque).
    let need = 0.05;
    if (first && first.type === 'plant') {
      plantLive(sk, first, TMP);
      const d = Math.hypot(TMP.x - pos.x, TMP.z - pos.z), vsw = Math.max(5.5, 1.8 * sk.vEnt);
      need = d < 0.32 && planted ? 0 : (planted ? 0.07 : 0.03) + d / vsw;
      const ta = realT(sk, first.a), tb = realT(sk, first.b);
      if (need > 0 && ta < el + need) {
        if (el + need <= tb - 0.045) first.a = canonT(sk, el + need);
        else {
          // Nem dá tempo: vira um passo normal da corrida, pousando quando der
          // (e saindo antes do próximo toque deste pé).
          let nt = Infinity;
          for (const e of L) if (e.type === 'touch' && realT(sk, e.a) > el + need) { nt = Math.min(nt, realT(sk, e.a)); }
          const a2 = el + need, b2 = Math.min(Math.max(tb, a2 + 0.1), nt - 0.06);
          if (b2 - a2 < 0.05) { L.shift(); first = L[0]; } else {
            first.a = canonT(sk, a2); first.b = canonT(sk, b2); first.tRef = first.a;
            first.ref = 'passo'; first.f = 0.12; first.s = 0; first.yaw = null; first.yaw1 = null;
            for (let k = L.length - 1; k > 0; k--) if (L[k].type !== 'touch' && realT(sk, L[k].a) < b2 + 0.02) L.splice(k, 1);
          }
        }
      }
    }
    if (!planted) continue;
    const yaw0 = sk.yaw0 + (v.style.toeOut || 0) * (i ? 1 : -1);
    if (first && first.type === 'plant' && realT(sk, first.a) - el < 0.12) {
      plantLive(sk, first, TMP);
      if (Math.hypot(TMP.x - pos.x, TMP.z - pos.z) < 0.32) {
        // O passo em curso vira o apoio.
        first.a = tc0; first.fixed = { x: pos.x, z: pos.z }; if (first.yaw == null) first.yaw = 0;
        continue;
      }
    }
    const tFirst = first ? realT(sk, first.a) : el + 0.15;
    // Sai do chão antes que o corpo passe longe dele (perna esticada para trás).
    let tReach = el + 0.18;
    for (let t = el; t < el + 0.18; t += 0.01) { bodyW(sk, t, TMP2); if (Math.hypot(TMP2.x - pos.x, TMP2.z - pos.z) > 0.5) { tReach = t; break; } }
    const lift = Math.min(tFirst - 0.075, tReach);
    if (lift > el + 0.015) L.unshift({ type: 'plant', a: tc0, b: canonT(sk, lift), ref: 'fixo', f: 0, s: 0, tRef: tc0, yaw: yaw0 - sk.yaw0, yaw1: null, fixed: { x: pos.x, z: pos.z }, side: i ? 1 : -1, entry: true });
  }
}

// ---------- pé num instante ----------
// Posição do tornozelo (mundo), rumo da ponta, inclinação e se está plantado.
function makeFoot() { return { x: 0, y: FOOT, z: 0, psi: 0, pitch: 0, planted: false, w: 0, touch: null, wT: 0 }; }
const SAI = 0.65; // quanto o calcanhar está alto quando o pé sai do chão (rad)
const NODES = [];
for (let k = 0; k < 12; k++) NODES.push({ t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hasV: false, psi: 0, pitch: 0, touch: false });

function plantYaw(sk, e, tr) {
  const side = e.side;
  const y0 = e.yaw != null ? sk.yaw0 + e.yaw : headingAt(sk, realT(sk, e.a), true) + side * 0.1;
  let y1 = y0;
  if (e.yaw1 != null) y1 = sk.yaw0 + e.yaw1;
  else if (!e.entry) y1 = y0 + 0.65 * (at(sk.pr.G, sk, realT(sk, e.b)) - at(sk.pr.G, sk, realT(sk, e.a)));
  const ta = realT(sk, e.a), tb = realT(sk, e.b);
  return lerp(y0, y1, smooth(ta + 0.02, tb - 0.02, tr));
}

// Rumo da ponta do pé de apoio como ele sai desenhado: o giro da perna em
// relação ao tronco é limitado em skillFeet (~45° para fora, 20° para dentro).
function drawnYaw(sk, e, tr) {
  const rh = headingAt(sk, Math.max(0, tr - 0.03 * sk.lagK), true);
  return rh + e.side * clamp(e.side * angleDiff(rh, plantYaw(sk, e, tr)), -0.35, 0.8);
}

// Nó de um toque: tornozelo previsto para a face na bola prevista.
function touchNode(v, sk, e, t, N) {
  const i = e.i, sgF = i ? 1 : -1;
  ballW(sk, t, TMP);
  const F = faceOf(e.parte, TMP.y);
  const ph = pushHeading(sk, Math.min(t, sk.T - 0.04));
  let psi;
  if (e.parte === 'sola') psi = headingAt(sk, t, true) + sgF * 0.12;
  else psi = ph.h + sgF * FACE_YAW[F === FACES.peitoAr ? 'peitoAr' : e.parte];
  psi += e.yawOff || 0;
  // Limite do giro da perna em relação ao tronco (o pé não vira ao contrário).
  const body = headingAt(sk, t, true);
  const rel = angleDiff(body, psi) * sgF;
  psi = body + sgF * clamp(rel, -0.6, 1.45);
  const th = e.pitch ?? F.pitch;
  // tornozelo = centro da bola - normal·R - ponto da face (rotacionados pelo pé)
  const ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(psi), sp = Math.sin(psi);
  const loc = (x, y, z, o) => { const u = x * ct - y * st, w = x * st + y * ct; o.f = u; o.y = w; o.r = z; return o; };
  const n = loc(F.n[0], F.n[1], F.n[2] * sgF, {}), p = loc(F.p[0], F.p[1], F.p[2] * sgF, {});
  const ox = (n.f + 0) * 0, nx = n.f * cp - n.r * sp, nz = n.f * sp + n.r * cp;
  const px = p.f * cp - p.r * sp, pz = p.f * sp + p.r * cp;
  N.x = TMP.x - nx * R - px + ox; N.z = TMP.z - nz * R - pz; N.y = Math.max(FOOT, TMP.y - n.y * R - p.y);
  N.psi = psi; N.pitch = th; N.touch = true;
  // O pé passa pelo toque com a velocidade da bola (empurra e segue junto).
  const k = e.parte === 'sola' ? 1 : 0.75;
  N.vx = Math.cos(ph.h) * ph.sp * k; N.vz = Math.sin(ph.h) * ph.sp * k; N.vy = 0; N.hasV = true;
  return N;
}

function keyNode(sk, e, N) {
  const tr = realT(sk, e.tRef);
  if (e.ref === 'bola') ballW(sk, tr, TMP); else { bodyW(sk, tr, TMP); }
  N.x = TMP.x + e.f * sk.c - e.s * sk.s; N.z = TMP.z + e.f * sk.s + e.s * sk.c; N.y = e.h;
  N.psi = e.yaw != null ? sk.yaw0 + e.yaw : headingAt(sk, tr, true) + e.side * 0.15;
  N.pitch = e.pitch ?? 0.05; N.hasV = false; N.touch = false;
  return N;
}

// Quanto a ponta está alta quando o pé pisa (rad). Guardado ao pousar.
function calcanhar(sk, e, P, ta) {
  if (e.calc != null) return e.calc;
  const h = headingAt(sk, ta, true); bodyW(sk, ta, _q0);
  const c = e.entry ? 0 : 0.08 + 0.24 * smooth(0.2, 0.45, (P.x - _q0.x) * Math.cos(h) + (P.z - _q0.z) * Math.sin(h));
  if (e.fixed) e.calc = c;
  return c;
}
function footAt(v, sk, i, tr, out) {
  const L = sk.F[i];
  out.planted = false; out.touch = null; out.wT = 0; out.solto = 0;
  // Dentro de um apoio?
  let prevP = null, nextP = null, pk = -1;
  for (let k = 0; k < L.length; k++) {
    const e = L[k];
    if (e.type !== 'plant') continue;
    const ta = realT(sk, e.a), tb = realT(sk, e.b);
    if (tr >= ta && tr <= tb) {
      const P = e.fixed || plantLive(sk, e, TMP);
      out.x = P.x; out.z = P.z;
      // Pisa com o calcanhar (mais, quanto mais à frente do corpo), assenta e, no fim, o
      // calcanhar sobe: a ponta empurra.
      const TT = Math.min(0.09, 0.5 * (tb - ta)), toe = L[k + 1] || tb < sk.tA ? smooth(tb - TT, tb, tr) : 0;
      out.pitch = calcanhar(sk, e, P, ta) * (1 - smooth(ta, ta + 0.05, tr)) - SAI * toe;
      out.y = FOOT + TOE * Math.sin(Math.max(0, -out.pitch));
      out.psi = plantYaw(sk, e, tr);
      out.planted = toe < 0.6;
      out.plantE = e;
      return out;
    }
    if (tb < tr) { prevP = e; pk = k; }
    else if (ta > tr && !nextP) nextP = e;
  }
  // No ar: curva pelos nós (fim do apoio anterior → toques e pontos → próximo apoio).
  let n = 0;
  const st = sk.start[i];
  const add = () => NODES[n++];
  if (prevP) {
    const N = add(), P = prevP.fixed || plantLive(sk, prevP, TMP);
    N.t = realT(sk, prevP.b); N.x = P.x; N.z = P.z; N.y = FOOT + TOE * Math.sin(SAI); N.psi = plantYaw(sk, prevP, N.t); N.pitch = -SAI;
    N.vx = N.vz = 0; N.vy = 0.3; N.hasV = true; N.touch = false;
  } else {
    const N = add();
    N.t = sk.el0; N.x = st.x; N.z = st.z; N.y = st.y; N.vx = st.vx; N.vy = st.vy; N.vz = st.vz; N.hasV = true; N.touch = false;
    N.psi = sk.yaw0 + (i ? 1 : -1) * 0.1; N.pitch = 0;
  }
  const t0 = NODES[0].t, t1 = nextP ? realT(sk, nextP.a) : Infinity;
  let curTouch = null;
  for (const e of L) {
    if (e.type === 'plant') continue;
    const ta = realT(sk, e.a);
    if (ta <= t0 + 1e-4 || ta >= t1 - 1e-4) continue;
    if (n >= NODES.length - 2) break;
    if (e.type === 'touch') {
      const N = touchNode(v, sk, e, ta, add()); N.t = ta; N.e = e;
      const tb = realT(sk, e.b);
      if (tb > ta + 0.02 && tb < t1 - 0.01) { const M = touchNode(v, sk, e, tb, add()); M.t = tb; M.e = e; }
      // Peso do toque exato (a face na bola real): platô no contato, cai em 0,07 s
      // (mais rápido, a perna girava de uma vez da face do toque para o passo).
      const w = tr < ta ? smooth(ta - 0.075, ta - 0.006, tr) : tr <= tb ? 1 : 1 - smooth(tb + 0.008, tb + 0.075, tr);
      if (w > out.wT) { out.wT = w; curTouch = e; }
    } else {
      const N = keyNode(sk, e, add()); N.t = ta;
    }
  }
  if (nextP) {
    const N = add(), P = nextP.fixed || plantLive(sk, nextP, TMP);
    N.t = t1; N.x = P.x; N.z = P.z; N.y = FOOT + 0.004; N.psi = plantYaw(sk, nextP, t1); N.pitch = calcanhar(sk, nextP, P, t1);
    // Pousa vindo de cima e acompanhando o chão (velocidade zero no mundo).
    N.vx = 0; N.vz = 0; N.vy = -0.35; N.hasV = true; N.touch = false;
  } else if (n === 1) {
    // Nada pela frente: o pé fica onde está (a saída para a corrida cuida dele).
    const N = add(); N.t = NODES[0].t + 0.25; N.x = NODES[0].x; N.z = NODES[0].z; N.y = FOOT; N.psi = NODES[0].psi; N.pitch = 0; N.vx = N.vz = N.vy = 0; N.hasV = true; N.touch = false;
  }
  out.touch = curTouch;
  // Quanto a perna está solta no ar: zero saindo do chão e chegando a um toque ou a um apoio.
  let d1 = 9;
  for (let k = 0; k < n; k++) if (NODES[k].t > tr && (NODES[k].touch || (nextP && k === n - 1))) { d1 = NODES[k].t - tr; break; }
  out.solto = (1 - out.wT) * smooth(0, 0.05, d1) * (prevP ? smooth(0, 0.03, tr - NODES[0].t) : 1);
  evalNodes(NODES, n, tr, out, sk);
  return out;
}

// Hermite pelos nós, com velocidades dadas ou pelos vizinhos; no balanço entre
// dois pontos baixos o pé sobe um pouco (não arrasta no chão).
function evalNodes(N, n, t, out, sk) {
  if (t <= N[0].t) { const a = N[0]; out.x = a.x; out.y = a.y; out.z = a.z; out.psi = a.psi; out.pitch = a.pitch; return; }
  if (t >= N[n - 1].t) { const a = N[n - 1]; out.x = a.x; out.y = a.y; out.z = a.z; out.psi = a.psi; out.pitch = a.pitch; return; }
  let k = 0;
  while (k < n - 2 && t > N[k + 1].t) k++;
  const a = N[k], b = N[k + 1], T = Math.max(1e-3, b.t - a.t), u = (t - a.t) / T;
  const tan = (j, c) => {
    const q = N[j];
    if (q.hasV) return c === 'x' ? q.vx : c === 'y' ? q.vy : q.vz;
    const p0 = N[Math.max(0, j - 1)], p1 = N[Math.min(n - 1, j + 1)];
    const dt = Math.max(1e-3, p1.t - p0.t);
    return (p1[c] - p0[c]) / dt;
  };
  const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  for (const c of ['x', 'y', 'z']) out[c] = h00 * a[c] + h10 * tan(k, c) * T + h01 * b[c] + h11 * tan(k + 1, c) * T;
  // sobe no balanço
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  if (!a.touch && !b.touch && a.y < 0.16 && b.y < 0.16) out.y += clamp(0.22 * d, 0.025, 0.11) * Math.sin(Math.PI * u);
  // Do chão direto para a bola: o pé sai da grama logo no começo (rente, ele ia arrastado).
  else if (!a.touch && b.touch) out.y += clamp(0.3 * d, 0, 0.08) * (1 - smooth(0.08, 0.15, a.y)) * Math.sin(Math.PI * Math.pow(u, 0.6));
  out.y = Math.max(FOOT, out.y);
  if (sk) {
    porCima(sk, a, b, tan, k, t, out);
    // A ponta do pé no ar gira junto com a bacia: interpola em relação ao tronco
    // (no giro rápido da roleta o caminho mais curto no mundo era o mais longo
    // para a perna, e a coxa virava de uma vez no limite do giro).
    const ha = headingAt(sk, a.t, true), hb = headingAt(sk, b.t, true), h = headingAt(sk, t, true);
    const ra = angleDiff(ha, a.psi), rb = angleDiff(hb, b.psi);
    out.psi = h + ra + (rb - ra) * smooth(0, 1, u);
  } else out.psi = a.psi + angleDiff(a.psi, b.psi) * smooth(0, 1, u);
  out.pitch = lerp(a.pitch, b.pitch, smooth(0, 1, u));
}

// O caminho do pé cruza a bola: ele sobe antes e passa por cima dela, em vez de
// esbarrar e saltar (avoidBall). Olha o trecho inteiro, com a bola prevista em cada
// instante, para o arco não mudar de um quadro para o outro.
function porCima(sk, a, b, tan, k, t, out) {
  const T = b.t - a.t;
  if (T < 0.05) return;
  const ax = tan(k, 'x') * T, az = tan(k, 'z') * T, bx = tan(k + 1, 'x') * T, bz = tan(k + 1, 'z') * T, sp = angleDiff(a.psi, b.psi);
  let dm = 9, tc = 0;
  for (let j = a.touch ? 3 : 0; j <= (b.touch ? 5 : 8); j++) {
    const u = j / 8, u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h3 = u3 - u2, tj = a.t + u * T, psi = a.psi + sp * u;
    ballW(sk, tj, PB);
    if (PB.y > 0.25) continue;
    // (Meio da chuteira: 7 cm à frente do tornozelo.)
    const d = Math.hypot(h0 * a.x + h1 * ax + (1 - h0) * b.x + h3 * bx + 0.07 * Math.cos(psi) - PB.x, h0 * a.z + h1 * az + (1 - h0) * b.z + h3 * bz + 0.07 * Math.sin(psi) - PB.z);
    if (d < dm) { dm = d; tc = tj; }
  }
  const w = (1 - smooth(0.16, 0.27, dm)) * (1 - smooth(0.02, 0.13, Math.abs(t - tc))) * smooth(0, 0.05, t - a.t) * smooth(0, 0.09, b.t - t);
  if (w > 0) out.y = Math.max(out.y, lerp(out.y, 0.32, w));
}
const PB = { x: 0, y: 0, z: 0 };

// ---------- começo ----------
// Durações deste drible (multiplicador de tempo e espera), a tabela das fases, os toques
// e a hora em que as pernas voltam para a corrida.
function tempos(sk, p) {
  const S = sk.S, tm = sk.M ? sk.M.opts : timing(S, p.skillDur > 0 ? p.skillDur : S.fases.reduce((a, f) => a + f.dur, 0), sk.q);
  sk.tempo = sk.opts.tempo = tm.tempo; sk.segura = sk.opts.segura = tm.segura ?? undefined;
  phaseTable(sk);
  sk.tq = toquesDe(S, { ...sk.opts, alt: sk.alt });
  sk.tA = realT(sk, sk.plan.fim ?? sk.Tc);
  sk.lastT = null;
}
function start(v, p, S, ball, el) {
  const sk = v.sk || (v.sk = {});
  const emenda = !!(sk.on && !sk.done && sk.sp); // um drible emendado no outro: a mola segue com a velocidade que tinha
  sk.on = true; sk.id = S.id; sk.S = S; sk.plan = PLANOS[S.id]; sk.cheio = sk.plan.modo !== 'sobre';
  sk.q = clamp(Number.isFinite(p.skillQ) ? p.skillQ : 0.7, 0, 1);
  const foot = p.skillFoot ?? p.kickFoot ?? 1;
  const pePrinc = S.pePrincipal || 'R';
  // p.skillDir é o lado de skills.js: +1 versão canônica, -1 espelhada.
  sk.esp = Number.isFinite(p.skillDir) && p.skillDir !== 0 ? p.skillDir < 0 : (foot === 1) !== (pePrinc === 'R');
  const peDec = sk.esp ? (pePrinc === 'R' ? 'L' : 'R') : pePrinc;
  sk.alt = !!S.alt && peDec !== (foot === 1 ? 'R' : 'L');
  if (sk.alt && sk.plan.alt) sk.plan = sk.plan.alt; // (toque com o outro pé: os apoios trocam)
  sk.sg = sk.esp ? -1 : 1;
  sk.M = p.sk && p.sk.def === S ? p.sk : null;
  // Referencial de entrada: rumo do corpo no começo do drible. Os eixos são os da
  // simulação (p.skillH0).
  const alpha = v.alpha ?? 1, rx = v.root.position.x, rz = v.root.position.z;
  sk.yaw0 = Number.isFinite(p.skillH0) ? p.skillH0 : p.pFacing + angleDiff(p.pFacing, p.facing) * alpha;
  sk.c = Math.cos(sk.yaw0); sk.s = Math.sin(sk.yaw0);
  sk.vEnt = Math.hypot(p.vx, p.vz);
  sk.opts = { espelho: sk.esp };
  tempos(sk, p);
  if (!sk.M) sk.cam = caminhoDoDrible({ x: rx, z: rz, vx: p.vx, vz: p.vz, ax: 0, az: 0, facing: sk.yaw0, w: 0 }, corpoDoDrible(S, sk.opts, sk.yaw0, sk.vEnt), 0);
  sk.novo = true;
  predict(sk);
  sk.eBx = sk.eBz = sk.eLx = sk.eLz = 0;
  sk.bx = ball.px + (ball.x - ball.px) * alpha; sk.bz = ball.pz + (ball.z - ball.pz) * alpha; sk.by = ball.py + (ball.y - ball.py) * alpha;
  sk.bvx = ball.vx; sk.bvz = ball.vz;
  sk.el = el; sk.el0 = el; sk.lastSkillT = p.skillT;
  sk.hand = false; sk.wOut = 0; sk.done = false; sk.hb = null; sk.hbT = null; sk.rel = null; sk.pousa = [null, null]; sk.hy0 = v.cur ? [v.cur.hyL, v.cur.hyR] : null; sk.fm = [{ ok: false }, { ok: false }];
  sk.start = [{}, {}];
  sk.H0 = v.hRef;
  sk.lagK = (v.style.lag || 1) * (1 + 0.6 * (1 - sk.q));
  sk.amp = 1 + 0.35 * (1 - sk.q);
  sk.d0 = {};
  const cur = v.cur || v.target;
  for (const k of SKILL_UPPER) sk.d0[k] = (cur[k] ?? 0) - (v.target[k] ?? 0);
  if (v.cur) sk.d0.head -= v.lagP || 0; // (layers.js soma o atraso do quadril de novo)
  if (!emenda) sk.sp = null; // (emendado, a mola segue de onde está)
  sk.foot = [makeFoot(), makeFoot()];
  sk.dbg = { touch: [], planted: [false, false] };
  livre(sk, ball);
  compile(v, sk);
}

// Fim do drible: a corrida herda os pés onde estão (o do chão fica onde está, o do ar
// segue dali até pisar: passos.js), em vez de puxá-los de uma vez para a passada que ela
// calculou por baixo. O quadro atual também (ela já rodou).
export function handFeetToLoco(v) {
  const A = v.ankW;
  if (!A || !v.feet) return;
  const rx = v.root.position.x, rz = v.root.position.z, yaw = -v.root.rotation.y;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  v.pesDados = 2;
  pesDaqui(v);
  for (let i = 0; i < 2; i++) {
    const o = v.plant[i], av = v.ankV && v.ankV[i], d = o.ar && av && v.sk ? v.sk.dt || 0 : 0;
    // (O pé no ar não para no quadro da troca.)
    const mx = d ? clamp(av.x, -12, 12) * d : 0, mz = d ? clamp(av.z, -12, 12) * d : 0;
    if (d) { o.r[0] += mx; o.r[1] += mz; }
    const dx = A[i].x + mx - rx, dz = A[i].z + mz - rz, F = v.feet[i];
    F.f = dx * cy + dz * sy; F.s = cy * dz - sy * dx;
    if (!o.ar) F.y = Math.min(F.y, A[i].y);
  }
}

// O drible devolve as pernas: além dos pés, a coxa fica no giro e o pé na inclinação em
// que estavam, e o quadril na altura dele (contact.js desmancha a diferença aos poucos).
function entrega(v, sk) {
  sk.hand = true; sk.wOut = 1; sk.dH = 0;
  if (!sk.cheio || !v.cur) return;
  emFase(v, sk);
  handFeetToLoco(v);
  sk.dH = null; v.d.drop = v.dv.drop = 0;
  for (let i = 0; i < 2; i++) {
    const S = i ? 'R' : 'L', o = v.plant[i];
    for (const k of ['hy', 'an', 'am']) v.loco[k + S] = v.target[k + S] = v.cur[k + S];
    for (const k of ['th', 'kn', 'hx', 'hy', 'an', 'am']) v.d[k + S] = v.dv[k + S] = 0;
    v.plantYaw[i] = v.hipYaw + (i ? 1 : -1) * (v.cur['hy' + S] - v.style.toeOut);
    const F = v.feet[i], y = v.ankW[i].y;
    F.wc = o.ar ? 0 : 1; F.y = y;
    if (o.ar) { o.r[2] = angleDiff(v.hipYaw, v.plantYaw[i]); o.u[3] = clamp(v.ankV[i].y, -2, 2); }
  }
}

// A bola está solta entre dois toques (a simulação só a leva com a sola em cima)?
// Guarda a velocidade dela e até quando: é por aí que os pés sabem onde ela vai estar.
function livre(sk, ball) {
  sk.livre = null;
  if (!sk.M) return;
  let te = sk.T + TAIL; // (depois do último toque ela segue rolando até a corrida a encontrar)
  for (const c of sk.tq) {
    if (sk.el < c.t - 1e-4) { te = c.t; break; }
    if (sk.el < c.fim - 1e-4) return;
  }
  const L = sk.lv || (sk.lv = {}), v = Math.hypot(ball.vx, ball.vz);
  L.te = te; L.vx = ball.vx; L.vz = ball.vz; L.vy = ball.vy; L.v = v; L.ar = ball.y > R + 0.02 || ball.vy > 0.3;
  sk.livre = L;
}

// ---------- por quadro (antes da mistura) ----------
const UP = {};
const _bw = { x: 0, z: 0, y: 0 };
export function skillPose(v, t, hasBall, ball, dt) {
  const p = v.p;
  const active = isCatalogSkill(p);
  let sk = v.sk;
  const alpha = v.alpha ?? 1;
  if (active) {
    const S = skillPorId(p.skill);
    const st = Number.isFinite(p.skillT) ? p.skillT : Math.max(0, (p.skillDur || 0) - Math.max(0, p.actionT));
    let el = Math.max(0, st - SIM_DT * (1 - alpha));
    // (Sem previsão ou plano: um começo que falhou no meio; começa de novo.)
    const fresh = !sk || !sk.on || !sk.pr || !sk.F || sk.id !== p.skill || (Number.isFinite(sk.lastSkillT) && st < sk.lastSkillT - 0.03) || sk.done;
    if (fresh) start(v, p, S, ball, el);
    sk = v.sk;
    sk.lastSkillT = st;
    // A simulação refez o caminho (espera segurada, saída inclinada, esbarrão) ou a duração mudou.
    const dur = p.skillDur > 0 && Math.abs(p.skillDur - sk.T) > 0.004;
    if (dur) tempos(sk, p);
    if (dur || (sk.M && sk.M.ver !== sk.ver)) predict(sk);
    sk.el = Math.max(sk.el, Math.min(el, sk.T));
  } else if (sk && sk.on) {
    if (!sk.pr || !sk.F) { sk.on = false; sk.done = true; return; }
    // A simulação já saiu do drible: a saída roda no próprio relógio, a não ser
    // que outra ação tenha tomado o corpo (chute, bote, queda).
    // Ou que o próximo toque da condução já esteja marcado: o pé dele é da corrida.
    const toca = p.action === 'none' && p.tp && p.tp.n < 13 && ball.y < 0.3;
    if (toca || p.kickT > 0 || (p.action !== 'none' && p.action !== 'skill') || (sk.hand && sk.el > lastTouch(sk) + 0.1) || sk.el > sk.T + TAIL - 0.05) {
      if (!(p.kickT > 0) && sk.cheio && !sk.hand) entrega(v, sk);
      sk.on = false; sk.done = true;
      return;
    }
    sk.el += dt;
  } else return;
  const el = sk.el;
  // Correções: raiz e bola reais contra as previstas.
  const rx = v.root.position.x, rz = v.root.position.z;
  sk.eBx = rx - at(sk.pr.x, sk, el); sk.eBz = rz - at(sk.pr.z, sk, el);
  const bx = ball.px + (ball.x - ball.px) * alpha, bz = ball.pz + (ball.z - ball.pz) * alpha, by = ball.py + (ball.y - ball.py) * alpha;
  sk.bx = bx; sk.bz = bz; sk.by = by;
  ballPlan(sk, el, _bw);
  let ex = bx - _bw.x - sk.eBx, ez = bz - _bw.z - sk.eBz;
  if (Math.hypot(ex, ez) > 0.6) { ex = 0; ez = 0; } // bola longe do previsto (perdida): não persegue
  sk.eLx = sk.eBx + ex; sk.eLz = sk.eBz + ez;
  livre(sk, ball);

  // Peso do tronco: entra logo (parte da pose em que estava). Quem o desfaz na saída é a
  // mistura das camadas (layers.js), que segue com a velocidade em que ele vinha.
  const tH = sk.tA, w = smooth(sk.el0, sk.el0 + 0.05, el);
  sk.w = w; sk.dt = dt;

  // Pés: congela os apoios que pousaram e calcula onde cada pé está agora.
  // (Com as pernas já entregues à corrida, só os toques que faltam: skillOverlay.)
  if (!sk.hand) for (let i = 0; i < 2; i++) {
    for (const e of sk.F[i]) {
      if (e.type !== 'plant') continue;
      // A bola real já saiu do toque: o apoio que vem (ou o que está no chão) se acerta com o
      // caminho dela, e não com o previsto lá no começo.
      const ta = realT(sk, e.a);
      if (sk.cheio && sk.livre && ta < el + 0.15 && realT(sk, e.b) > el) { if (!e.fixed && ta > el) plantClear(sk, e); plantTrim(sk, e); }
      if (!e.fixed && ta <= el) { const P = plantLive(sk, e, TMP); e.fixed = { x: P.x, z: P.z }; }
    }
    footAt(v, sk, i, el, sk.foot[i]);
    sk.dbg.planted[i] = sk.foot[i].planted && sk.cheio;
  }
  // As pernas voltam para a corrida de uma vez, de onde estão.
  if (!sk.hand && el >= tH) entrega(v, sk);

  // Giro do corpo: a raiz segue o tronco previsto (a bacia um pouco atrás dele, e já junto no fim).
  const fac = p.pFacing + angleDiff(p.pFacing, p.facing) * alpha;
  const pelvis = sk.yaw0 + at(sk.pr.G, sk, Math.max(0, el - 0.03 * sk.lagK));
  v.spinYaw = angleDiff(fac, pelvis) * w * (1 - smooth(tH - 0.12, tH, el));
  sk.rootH = fac + v.spinYaw;
  // O pé que está no ar não entra na bola nem atravessa a outra perna: contorna.
  if (sk.cheio && !sk.hand) {
    for (let i = 0; i < 2; i++) avoidBall(sk, sk.foot[i]);
    for (let i = 0; i < 2; i++) avoidLeg(v, sk, i);
    // E pousa com calma: o que passou por cima da bola caía 25 cm num passo e o joelho estalava.
    for (let i = 0; i < 2; i++) {
      const fo = sk.foot[i], y0 = sk.pousa[i];
      if (y0 != null && !fo.touch) fo.y = Math.max(fo.y, y0 - DESCE * dt);
      sk.pousa[i] = fo.y;
    }
  }
  // Devolvidas as pernas, o tronco é o da corrida com o que o plano ainda põe por cima.
  if (!sk.hand || !sk.cheio) { upperBody(v, sk, t, el, w); return; }
  const PD = sk.plan.depois, tc = canonT(sk, el);
  for (const k in PD) t[k] += sample(PD[k], tc) * (NEG[k] ? sk.sg : 1) * sk.amp;
}

// ---------- o pé contorna a bola e a outra perna ----------
// Chuteira como caixa no referencial do tornozelo (x para a ponta, y para cima, z para o lado).
const BX0 = -0.07, BX1 = 0.21, BY0 = -0.05, BY1 = 0.04, BZ = 0.06;
// Pé no ar (fora do toque) cuja chuteira entraria na bola: o tornozelo se afasta
// o que faltar, na direção que sai da bola (nunca para baixo do gramado). O
// afastamento é contínuo (zero quando a chuteira só encosta): o pé passa rente.
const entrou = (sk) => smooth(sk.el0, sk.el0 + (sk.M && sk.M.toca ? 0.02 : 0.08), sk.el);
// Quanto a chuteira ainda pode entrar na bola: nada no ar; um pouco no toque (a face
// encosta, e a caixa é maior que ela), no pé que apoia (sair dali é patinar) e nos
// primeiros 80 ms (o pé que chega da corrida pode estar onde a bola está; saindo de um
// toque, 20 ms). Mais fundo que isso ele sempre sai.
const quantoEntra = (sk, fo) => 0.045 * Math.max(1 - entrou(sk), fo.touch ? fo.wT : 0, fo.planted ? 1 : 0);
function avoidBall(sk, fo) {
  const folga = quantoEntra(sk, fo);
  const cp = Math.cos(fo.psi), sp = Math.sin(fo.psi), ct = Math.cos(fo.pitch), st = Math.sin(fo.pitch);
  const dx = sk.bx - fo.x, dz = sk.bz - fo.z, dy = sk.by - fo.y;
  const lx = dx * cp + dz * sp, lz = -dx * sp + dz * cp;
  const ux = lx * ct + dy * st, uy = -lx * st + dy * ct;
  const qx = clamp(ux, BX0, BX1), qy = clamp(uy, BY0, BY1), qz = clamp(lz, -BZ, BZ);
  const ex = ux - qx, ey = uy - qy, ez = lz - qz, d = Math.hypot(ex, ey, ez);
  const need = R + 0.012 - folga;
  if (d >= need) return;
  // Direção de saída (local): a normal da caixa quando o pé só raspa; quanto mais
  // fundo, mais para cima (o pé passa por cima da bola). Sem isso, quando o
  // caminho cruzava a bola a normal virava de lado de um quadro para o outro e o
  // pé saltava de um lado da bola para o outro.
  const n = Math.max(1e-4, d), hw = clamp(d / (0.6 * need), 0, 1);
  // "para cima" no referencial do pé (desfaz a inclinação)
  let lx0 = -ex / n * hw + st * (1 - hw), ly0 = -ey / n * hw + ct * (1 - hw), lz0 = -ez / n * hw;
  const ln = Math.max(1e-4, Math.hypot(lx0, ly0, lz0));
  lx0 /= ln; ly0 /= ln; lz0 /= ln;
  const push = shiftOut(ux, uy, lz, lx0, ly0, lz0, need);
  const mx = lx0 * push, my = ly0 * push, mz = lz0 * push;
  const wx = mx * ct - my * st, wy = mx * st + my * ct;
  let gx = wx * cp - mz * sp, gz = wx * sp + mz * cp, gy = wy;
  if (fo.y + gy < FOOT) {
    // Não desce: o que faltava vai para o lado (no plano do chão).
    const h = Math.hypot(gx, gz), want = Math.hypot(gx, gy, gz);
    gy = FOOT - fo.y;
    if (h > 1e-4) { gx *= want / h; gz *= want / h; }
  }
  fo.x += gx; fo.z += gz; fo.y += gy;
}
// Quanto a caixa da chuteira anda na direção (dx, dy, dz) (local) até a bola
// (centro em ux, uy, uz, local) ficar a "need" dela. Busca binária até 45 cm.
function shiftOut(ux, uy, uz, dx, dy, dz, need, x0 = BX0, x1 = BX1, y0 = BY0, y1 = BY1, zb = BZ) {
  const gap = (s) => {
    const a = ux - dx * s, b = uy - dy * s, c = uz - dz * s;
    return Math.hypot(a - clamp(a, x0, x1), b - clamp(b, y0, y1), c - clamp(c, -zb, zb));
  };
  if (gap(0) >= need) return 0;
  let lo = 0, hi = 0.45;
  if (gap(hi) < need) return hi;
  for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (gap(m) >= need) hi = m; else lo = m; }
  return hi;
}
// Pé no ar que passaria por dentro da outra perna (canela e coxa estimadas pela
// cinemática do joelho, que dobra para a frente): afasta no plano do chão.
const LEGP = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }];
function segPt(a, b, px, py, pz, o) {
  const vx = b.x - a.x, vy = b.y - a.y, vz = b.z - a.z, L2 = vx * vx + vy * vy + vz * vz;
  const u = L2 > 1e-9 ? clamp(((px - a.x) * vx + (py - a.y) * vy + (pz - a.z) * vz) / L2, 0, 1) : 0;
  o.x = a.x + vx * u; o.y = a.y + vy * u; o.z = a.z + vz * u;
  return Math.hypot(px - o.x, py - o.y, pz - o.z);
}
const _cp = { x: 0, y: 0, z: 0 };
function avoidLeg(v, sk, i) {
  const fo = sk.foot[i], ot = sk.foot[1 - i];
  // (Entra em 30 ms: na entrada a perna que vem da corrida para a bola passa
  // rente ao joelho da outra.)
  const k = (1 - fo.wT) * smooth(sk.el0, sk.el0 + 0.03, sk.el);
  if (k <= 0 || fo.planted) return;
  const rh = sk.rootH, ch = Math.cos(rh), sh = Math.sin(rh), sgO = i ? -1 : 1;
  const hipY = v.body.position.y;
  const H = LEGP[0], A = LEGP[1], Kn = LEGP[2];
  H.x = v.root.position.x - sh * sgO * 0.1; H.z = v.root.position.z + ch * sgO * 0.1; H.y = hipY;
  A.x = ot.x; A.y = ot.y; A.z = ot.z;
  const mx = (H.x + A.x) / 2, my = (H.y + A.y) / 2, mz = (H.z + A.z) / 2;
  const dx = A.x - H.x, dy = A.y - H.y, dz = A.z - H.z, d = Math.max(1e-4, Math.hypot(dx, dy, dz));
  const hk = Math.sqrt(Math.max(0, 0.44 * 0.44 - d * d / 4));
  // Joelho: para a frente do corpo, perpendicular à linha quadril–tornozelo.
  let fx = ch, fy = 0, fz = sh;
  const pr = (fx * dx + fy * dy + fz * dz) / (d * d);
  fx -= dx * pr; fy -= dy * pr; fz -= dz * pr;
  const fn = Math.max(1e-4, Math.hypot(fx, fy, fz));
  Kn.x = mx + fx / fn * hk; Kn.y = my + fy / fn * hk; Kn.z = mz + fz / fn * hk;
  const need = 0.12;
  // Pontos do pé que vale testar: tornozelo e meio da chuteira.
  for (const f of [0, 0.1]) {
    const px = fo.x + Math.cos(fo.psi) * f, pz = fo.z + Math.sin(fo.psi) * f, py = fo.y - 0.02 * (f > 0 ? 1 : 0);
    let best = 9, bx = 0, bz = 0;
    for (const [a, b] of [[Kn, A], [H, Kn]]) {
      const dd = segPt(a, b, px, py, pz, _cp);
      if (dd < best) { best = dd; bx = px - _cp.x; bz = pz - _cp.z; }
    }
    if (best >= need) continue;
    const hn = Math.hypot(bx, bz);
    if (hn < 1e-4) continue;
    const push = (need - best) * k;
    fo.x += bx / hn * push; fo.z += bz / hn * push;
  }
}

// Fim (tempo real) do último toque do plano.
function lastTouch(sk) {
  if (sk.lastT == null) {
    sk.lastT = 0;
    for (const L of sk.F) for (const e of L) if (e.type === 'touch') sk.lastT = Math.max(sk.lastT, realT(sk, e.b));
  }
  return sk.lastT;
}

// Emenda com a corrida: a passada é posta em fase com o pé plantado (ele vira o pé de
// apoio dela).
function emFase(v, sk) {
  const rx = v.root.position.x, rz = v.root.position.z, fac = v.p.facing, cy = Math.cos(fac), sy = Math.sin(fac), g = v.gait;
  // Com os dois no chão, o da frente é o que acabou de pousar: ele começa o
  // apoio da passada, e o de trás já sai para o balanço (como na corrida).
  let pi = -1, f = -9;
  for (let i = 0; i < 2; i++) {
    const F = sk.foot[i], d = (F.x - rx) * cy + (F.z - rz) * sy;
    if (F.planted && d > f) { f = d; pi = i; }
  }
  if (pi < 0 || !g || v.sp < 1) return;
  const a = clamp((g.front - f) / Math.max(0.05, g.front - g.backX), 0, 0.9);
  v.skPh = angleDiff(g.lp, g.FS + 2 * Math.PI * a * g.duty - pi * Math.PI) + (v.skPh || 0);
}

// ---------- tronco, braços, cabeça ----------
// lean, roll e sway chegam da corrida já deitados pela aceleração (upper.js): nelas o
// drible só soma o que é dele. As outras ele escreve inteiras.
const AC = {}, SOMA = { lean: 1, roll: 1, sway: 1 }, BRACOS = { shL: 1, shR: 1, elL: 1, elR: 1, abd: 1, abA: 1 };
function upperBody(v, sk, t, el, w) {
  const p = v.p, L = v.loco, sg = sk.sg, lagK = sk.lagK, amp = sk.amp;
  const tc = canonT(sk, el);
  // Pés no referencial do corpo desenhado (para braços e ombros contrários às pernas).
  const rh = sk.rootH, cy = Math.cos(rh), sy = Math.sin(rh), rx = v.root.position.x, rz = v.root.position.z;
  const fF = (i) => (sk.foot[i].x - rx) * cy + (sk.foot[i].z - rz) * sy;
  const legs = sk.cheio && !sk.hand ? clamp(fF(1) - fF(0), -0.8, 0.8) : 0;
  // Quanto o corpo está deitado pela força (upper.js), à frente e de lado (rad).
  const F = v.up.F, D = v.up.S;
  const vira = at(sk.pr.G, sk, el + 0.09) - at(sk.pr.G, sk, el - 0.03 * lagK);

  // Acentos do plano e fintas (canônico; espelho no lado).
  for (const k of SKILL_UPPER) AC[k] = 0;
  const PL = sk.plan;
  if (PL.acentos) {
    const lagOf = { lean: 0.025, twist: 0.025, sway: 0.025, roll: 0.01, shift: 0, drop: 0, yawP: 0, fwdS: 0, head: -0.04, nod: -0.02 };
    for (const k in PL.acentos) {
      const lg = (lagOf[k] ?? 0.06) * lagK / sk.tempo;
      AC[k] += sample(PL.acentos[k], tc - lg) * (NEG[k] ? sg : 1) * (k === 'drop' ? 1 : amp);
    }
  }
  for (const k in PL.depois) AC[k] += sample(PL.depois[k], tc) * (NEG[k] ? sg : 1) * amp;
  const eng = 0.7 + 0.5 * sk.q;
  for (const fi of sk.S.fintas || []) {
    // Cresce até pouco antes do pico, segura (é quando o olho lê) e desmancha depressa.
    const [j0, j1] = fi.janela, pk = fi.t;
    const b = tc < pk ? smooth(j0, pk - 0.03, tc) : 1 - smooth(pk + 0.03, j1 + 0.03, tc);
    if (b <= 0) continue;
    const f = fi.forca * eng * b * amp, lado = (fi.lado || 0) * sg;
    if (fi.tipo === 'lado') {
      // O quadril desliza, o ombro desse lado cai, os ombros e o olhar vão junto.
      AC.shift += lado * 0.13 * f; AC.roll += lado * 0.2 * f; AC.sway += lado * 0.26 * f; AC.twist -= lado * 0.22 * f; AC.head += lado * 0.4 * f;
      AC.abA -= lado * 0.5 * f; AC.abd += 0.22 * f; AC.drop += 0.03 * f;
    } else if (fi.tipo === 'chute') {
      const k1 = sk.esp ? -1 : 1; // braço do lado do apoio abre
      AC.abA += k1 * 0.5 * f; AC.abd += 0.2 * f; AC.lean -= 0.1 * f; AC.nod -= 0.12 * f; AC.twist -= k1 * 0.3 * f;
    } else if (fi.tipo === 'freio') { AC.lean += 0.12 * f; AC.abd += 0.35 * f; AC.drop += 0.02 * f; }
    else if (fi.tipo === 'altura') { AC.abd += 0.3 * f; AC.shL += 0.25 * f; AC.shR += 0.25 * f; }
    else if (fi.tipo === 'velocidade') AC.lean -= 0.12 * f;
  }
  // Toques: braço oposto ao pé que toca abre (contrapeso).
  for (let i = 0; i < 2; i++) { const wt = sk.foot[i].wT; if (wt > 0) AC.abA += (i ? 0.22 : -0.22) * wt; }

  // Valores gerados.
  const G = UP;
  // (No drible ele se joga mais do que correndo; freando com a bola no pé, o tronco fica por
  // cima dela em vez de cair para trás.)
  G.lean = AC.lean - (F > 0 ? 0.3 : -0.4) * F; G.roll = AC.roll + 0.2 * D; G.sway = AC.sway + 0.2 * D;
  // Ombros antes da bacia no giro; contrários às pernas na passada.
  G.twist = clamp(-0.85 * vira, -0.6, 0.6) - 0.3 * legs + AC.twist;
  G.yawP = 0.12 * legs + AC.yawP;
  G.shift = AC.shift;
  G.fwdS = AC.fwdS;
  G.drop = AC.drop;
  // Cabeça: na bola; perto da saída, para onde vai. As fintas a levam junto.
  const toBall = Math.atan2(sk.bz - rz, sk.bx - rx);
  const exitH = headingAt(sk, Math.min(el + 0.2, sk.T + 0.3), false), tU = sk.S.soltaBola ? sk.tA - 0.1 : lastTouch(sk);
  const kx = smooth(tU - 0.04, tU + 0.1, el);
  // A cabeça gira no máximo ~7 rad/s: com a bola passando por trás (giro) ela
  // vai de um ombro ao outro pela frente, sem salto.
  let hT = clamp(angleDiff(rh, toBall), -1.2, 1.2) * (1 - kx) + angleDiff(rh, exitH) * kx;
  // (Volta inteira: a cabeça vai na frente do giro, procurando a saída, até o corpo alcançá-la.)
  const Gf = at(sk.pr.G, sk, sk.T), Gt = at(sk.pr.G, sk, el);
  if (Math.abs(Gf) > 4) hT = lerp(hT, Math.sign(Gf) * clamp(Math.abs(Gf) - Math.abs(Gt), 0, 1.1), smooth(0.3, 1.1, Math.abs(Gt)));
  const dH = sk.hbT == null ? 0 : Math.max(0, el - sk.hbT);
  sk.hb = sk.hb == null ? hT : sk.hb + clamp(hT - sk.hb, -7 * dH, 7 * dH);
  sk.hbT = el;
  G.head = clamp(sk.hb, -1.2, 1.2) + AC.head;
  const dB = Math.hypot(sk.bx - rx, sk.bz - rz);
  const nodBall = clamp(-Math.atan2(1.55 - sk.by, Math.max(0.3, dB)) * 0.75, -0.6, 0.45);
  G.nod = lerp(nodBall, -0.12, kx) - 0.6 * (t.lean + G.lean + 0.1) + AC.nod;
  // Braços: contrários às pernas, abertos nas curvas, nas freadas e nos toques.
  const armK = (v.style.kickArm || 1), forca = Math.min(1, Math.hypot(F, D) / 0.3);
  const swing = clamp(1.4 * legs, -0.9, 0.9) * armK, arranca = clamp(F / 0.3, 0, 1), freia = clamp(-F / 0.3, 0, 1), cur = clamp(D / 0.34, -1, 1);
  const bias = 0.02 - 0.25 * freia;
  G.shL = bias + swing + AC.shL; G.shR = bias - swing + AC.shR;
  G.elL = 0.9 + 0.35 * arranca + 0.35 * Math.max(0, G.shL) + AC.elL; G.elR = 0.9 + 0.35 * arranca + 0.35 * Math.max(0, G.shR) + AC.elR;
  // Na curva o braço de fora abre e sobe; o de dentro recolhe.
  G.abd = 0.13 + 0.16 * forca * (1 - 0.6 * arranca) + 0.12 * freia + 0.65 * AC.abd * armK;
  G.abA = 0.16 * cur + 0.65 * AC.abA * armK;
  if (!sk.cheio) for (const k of SKILL_UPPER) if (k !== 'head' && k !== 'nod') G[k] = (SOMA[k] ? 0 : L[k]) + AC[k] * (k === 'abd' || k === 'abA' ? 0.65 * armK : 1);

  // Mistura com a pose de base (locomoção + o desvio que já havia ao começar).
  // O que vai para o corpo passa por uma mola criticamente amortecida (~45 ms):
  // as trilhas, as fintas, os braços contrários às pernas e a passada que volta
  // em outra fase na saída mudam de rumo sem estalo; a entrada parte da pose em
  // que o corpo estava (a mistura das camadas não suaviza estas chaves de novo).
  const dec = Math.exp(-(el - sk.el0) / 0.06);
  const sp = sk.sp || (sk.sp = {});
  const dt = clamp(sk.dt || 0, 0, 0.05), nS = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / nS;
  for (const k of SKILL_UPPER) {
    // (Os braços são pesados e vêm depois: ~80 ms.)
    const W = BRACOS[k] ? 25 : 45, b = SOMA[k] ? t[k] : 0, want = lerp(t[k] - b + (sk.d0[k] || 0) * dec, G[k], w);
    let S = sp[k];
    if (!S) S = sp[k] = { x: t[k] - b + (sk.d0[k] || 0), v: 0 };
    for (let j = 0; j < nS; j++) { S.v += (W * W * (want - S.x) - 2 * W * S.v) * h; S.x += S.v * h; }
    if (!Number.isFinite(S.x)) { S.x = want; S.v = 0; }
    t[k] = b + S.x;
  }
}
const NEG = { roll: 1, twist: 1, yawP: 1, sway: 1, head: 1, shift: 1, abA: 1 };

// ---------- pés e quadril (depois da mistura) ----------
const LC = { th: 0, kn: 0, hx: 0, hy: 0, aj: 0 };
const _F = new THREE.Vector3(), _N = new THREE.Vector3(), _V = new THREE.Vector3();

// Tornozelo da perna i em (ax, ay, az) com o giro da perna (L.hy) contado: como
// legTo de kick.js, mas com passo amortecido e guardando a melhor solução (com a
// perna muito girada a correção simples oscila e o pé ia parar longe do alvo).
const KIN2 = new LegKin(), _A = new THREE.Vector3();
// ref: ângulos da perna no quadro anterior (entre soluções parecidas, fica a
// mais perto deles: sem isso a perna saltava de uma solução a outra entre quadros).
function legAt(P, H, i, L, ax, ay, az, ref) {
  KIN2.set(P);
  // (Peso alto o bastante para a outra solução, a 1 rad de distância, só ganhar
  // se errar uns 7 cm a menos: no calcanhar da lambreta as duas se alternavam.)
  const pen = (th, kn, hx) => (ref ? 0.005 * ((th - ref.th) ** 2 + (kn - ref.kn) ** 2 + (hx - ref.hx) ** 2) : 0);
  let tx = ax, ty = ay, tz = az, bE = 9, bt = 0, bk = 0, bx = 0;
  let prevE = 9, g = 1;
  for (let it = 0; it < 12; it++) {
    KIN2.plantIK(i, tx, tz, ty, H);
    L.th = IKO.th; L.kn = IKO.kn; L.hx = IKO.hx;
    footPt(P, H, i, L, 0, 0, 0, _A);
    const ex = ax - _A.x, ey = ay - _A.y, ez = az - _A.z, e = ex * ex + ey * ey + ez * ez;
    const sc = e + pen(L.th, L.kn, L.hx);
    if (sc < bE) { bE = sc; bt = L.th; bk = L.kn; bx = L.hx; }
    if (e < 1e-7) break;
    if (e > prevE * 0.8) g = Math.max(0.3, g * 0.6); // oscilando: passo menor
    prevE = e;
    tx += ex * g; ty += ey * g; tz += ez * g;
  }
  // A mira simples de kick.js às vezes acha outra solução melhor (perna dobrada
  // para trás, no calcanhar): fica a que erra menos.
  legTo(P, H, i, L, ax, ay, az);
  footPt(P, H, i, L, 0, 0, 0, _A);
  const e2 = (ax - _A.x) ** 2 + (ay - _A.y) ** 2 + (az - _A.z) ** 2 + pen(L.th, L.kn, L.hx);
  if (e2 >= bE) { L.th = bt; L.kn = bk; L.hx = bx; }
  return L;
}
// (A memória do toque, alvo do tornozelo e ângulos do quadro anterior, fica em sk.fm por perna.)

// Ângulos da perna i para a face F do pé tangente à bola B (referencial do jogador).
function solveFace(P, H, i, F, psiB, th, bx, by, bz, L, mem) {
  const sgF = i ? 1 : -1, sideF = Math.abs(F.n[2]) > 0.9;
  const b = -P.twist * 0.5 + P.yawP;
  L.hy = clamp(i ? psiB + b : -(psiB + b), -0.6, 1.45);
  let ax = bx - 0.2, ay = Math.max(FOOT + 0.02, by), az = bz - sgF * 0.0;
  // Começa de onde o toque estava no quadro anterior (continuidade).
  const M = mem && mem.ok && Math.hypot(mem.ax - ax, mem.az - az) < 0.5 ? mem : null;
  if (M) { ax = M.ax; ay = M.ay; az = M.az; }
  const ref = M;
  for (let it = 0; it < 5; it++) {
    legAt(P, H, i, L, ax, ay, az, ref);
    L.aj = clamp(th - (P.lean * 0.4 + L.th + L.kn), -1.2, 0.5);
    footPt(P, H, i, L, F.p[0], F.p[1], F.p[2] * sgF, _F);
    footPt(P, H, i, L, F.p[0] + F.n[0] * 0.05, F.p[1] + F.n[1] * 0.05, (F.p[2] + F.n[2] * 0.05) * sgF, _N);
    const nx = (_N.x - _F.x) / 0.05, ny = (_N.y - _F.y) / 0.05, nz = (_N.z - _F.z) / 0.05;
    const cx = bx - nx * R, cyy = by - ny * R, cz = bz - nz * R;
    const ex = cx - _F.x, ey = cyy - _F.y, ez = cz - _F.z;
    ax += ex; ay += ey; az += ez;
    L.falta = Math.hypot(ex, ey, ez);
    ay = Math.max(FOOT * 0.6, ay);
    // Parte de dentro/de fora: o tornozelo na altura do centro da bola. Mais baixo,
    // a perna girada inclinava a sola, a face tocava a bola por baixo e o
    // nivelamento da chuteira no chão (rig.js) desvirava o pé para dentro dela.
    if (sideF) ay = Math.max(ay, by + 0.01);
    if (ex * ex + ey * ey + ez * ez < 1e-6) break;
  }
  if (M) {
    // O alvo do tornozelo anda no máximo 10 cm por chamada: quando a normal da
    // face vira com a perna, a correção pulava para o outro lado da bola.
    const dx = ax - M.ax, dy = ay - M.ay, dz = az - M.az, d = Math.hypot(dx, dy, dz);
    if (d > 0.1) { const k = 0.1 / d; ax = M.ax + dx * k; ay = M.ay + dy * k; az = M.az + dz * k; }
  }
  legAt(P, H, i, L, ax, ay, az, ref);
  L.aj = clamp(th - (P.lean * 0.4 + L.th + L.kn), -1.2, 0.5);
  // A chuteira não entra no gramado: sobe o tornozelo o que faltar.
  let lo = 9;
  for (const [x, y, z] of BOOT) lo = Math.min(lo, footPt(P, H, i, L, x, y, z, _V).y);
  if (lo < 0.004) { ay += 0.004 - lo; legAt(P, H, i, L, ax, ay, az, ref); L.aj = clamp(th - (P.lean * 0.4 + L.th + L.kn), -1.2, 0.5); }
  // A chuteira inteira (caixa) fora da bola: quando a perna não alcança a pose
  // pedida, a face ficava inclinada e a quina entrava 1–3 cm na bola (letra,
  // pedalada dupla, caneta). Recua o tornozelo o que a caixa entra.
  for (let k = 0; k < 2; k++) {
    footPt(P, H, i, L, 0, 0, 0, _O);
    footPt(P, H, i, L, 1, 0, 0, _X).sub(_O); footPt(P, H, i, L, 0, 1, 0, _Y).sub(_O); footPt(P, H, i, L, 0, 0, 1, _Z).sub(_O);
    const dx = bx - _O.x, dy = by - _O.y, dz = bz - _O.z;
    const ux = dx * _X.x + dy * _X.y + dz * _X.z, uy = dx * _Y.x + dy * _Y.y + dz * _Y.z, uz = dx * _Z.x + dy * _Z.y + dz * _Z.z;
    let ex = ux - clamp(ux, -0.06, 0.2), ey = uy - clamp(uy, -0.045, 0.045), ez = uz - clamp(uz, -0.055, 0.055);
    let d = Math.hypot(ex, ey, ez);
    if (d >= R - 0.002) break;
    if (d < 1e-4) { ex = (F.n[0]); ey = F.n[1]; ez = F.n[2] * sgF; d = 0; }
    const n = Math.max(1e-4, Math.hypot(ex, ey, ez)), push = R - d;
    // Para longe da bola (referencial do corpo).
    ax -= (ex * _X.x + ey * _Y.x + ez * _Z.x) / n * push;
    ay -= (ex * _X.y + ey * _Y.y + ez * _Z.y) / n * push;
    az -= (ex * _X.z + ey * _Y.z + ez * _Z.z) / n * push;
    ay = Math.max(FOOT * 0.6, ay);
    legAt(P, H, i, L, ax, ay, az, ref); L.aj = clamp(th - (P.lean * 0.4 + L.th + L.kn), -1.2, 0.5);
  }
  if (mem) { mem.ok = true; mem.ax = ax; mem.ay = ay; mem.az = az; mem.th = L.th; mem.kn = L.kn; mem.hx = L.hx; }
  return L;
}
const BOOT = [[0.2, -0.045, 0.055], [0.2, -0.045, -0.055], [-0.06, -0.045, 0.055], [-0.06, -0.045, -0.055]];

// Perna i com o tornozelo em (f, y, s), ponta no rumo psiB e inclinação th.
function solveAnkle(P, H, i, f, y, s, psiB, th, L) {
  const b = -P.twist * 0.5 + P.yawP;
  L.hy = clamp(i ? psiB + b : -(psiB + b), -0.5, 1.2);
  legAt(P, H, i, L, f, y, s);
  L.aj = clamp(th - (P.lean * 0.4 + L.th + L.kn), -1.2, 0.5);
  return L;
}

const DESCE = 5; // o mais depressa que o pé desce para pisar (m/s)
const GIRA_PE = 14; // o mais depressa que a ponta do pé gira em relação ao tronco (rad/s)
// Modo cheio: os dois pés e a altura do quadril saem do plano. Devolve true se tratou.
export function skillFeet(v, K, c, dt, ball) {
  const sk = v.sk;
  if (!sk || !sk.on || !sk.cheio) return false;
  // (As pernas entram sem rampa: o plano parte dos tornozelos onde estavam.)
  if (sk.hand) return false;
  const rx = v.root.position.x, rz = v.root.position.z;
  const rh = sk.rootH, cy = Math.cos(rh), sy = Math.sin(rh);
  const rel = (x, z, o) => { const dx = x - rx, dz = z - rz; o.f = dx * cy + dz * sy; o.s = -dx * sy + dz * cy; return o; };
  // Altura do quadril: a de corrida menos o agachamento, limitada pelo alcance das pernas plantadas.
  let H = sk.H0 - c.drop;
  const sr = Math.sin(c.roll);
  for (let i = 0; i < 2; i++) {
    const fo = sk.foot[i];
    if (!fo.planted) continue;
    const sg = i ? 1 : -1, r = rel(fo.x, fo.z, RL);
    const out = sg * (r.s - (sg * 0.1 + c.shift)), ff = r.f - c.fwdS;
    const need = Math.sqrt(Math.max(0, LMAX * LMAX - ff * ff - out * out)) + fo.y + sg * 0.1 * sr;
    if (need < H) H = need;
  }
  H = Math.max(H, sk.H0 - 0.19);
  const body = v.body.position;
  body.y += (H - body.y) * (1 - Math.exp(-45 * dt));
  if (Math.abs(body.y - H) > 0.08) body.y = H + Math.sign(body.y - H) * 0.08;
  const hipY = body.y;
  v.hRef += (v.locoH - v.hRef) * (1 - Math.exp(-6 * dt));
  v.airborne = false;
  // Pernas.
  const rw = v.reachW; rw[0] = rw[1] = 0;
  for (let i = 0; i < 2; i++) {
    const fo = sk.foot[i], S = i ? 'R' : 'L';
    const r = rel(fo.x, fo.z, RL);
    // Ponta do pé em relação ao tronco: no máximo ~45° para fora e 20° para
    // dentro (no giro sobre o apoio o pé gira junto, na ponta).
    const sgL = i ? 1 : -1;
    // (E sem saltar de um limite ao outro quando o corpo dá a volta por cima do pé, na roleta.)
    const bq = c.yawP - 0.5 * c.twist, rel0 = clamp(sgL * angleDiff(rh, fo.psi), -0.35, 0.8), RJ = sk.rel || (sk.rel = [null, null]);
    if (RJ[i] == null) RJ[i] = clamp((sk.hy0 ? sk.hy0[i] : rel0 + sgL * bq) - sgL * bq, -0.5, 1);
    RJ[i] += clamp(rel0 - RJ[i], -GIRA_PE * dt, GIRA_PE * dt);
    const psiB = sgL * RJ[i];
    solveAnkle(c, hipY, i, r.f, fo.y, r.s, psiB, fo.pitch, LC);
    // Confere com a cinemática do esqueleto (a mesma que desenha) e corrige: com
    // a perna muito girada (pé plantado e corpo virando) a mira simples erra.
    let an = fo.pitch;
    {
      const t0 = K.th[i], k0 = K.kn[i], x0 = K.hx[i], h0 = c['hy' + S];
      K.th[i] = LC.th; K.kn[i] = LC.kn; K.hx[i] = LC.hx; c['hy' + S] = LC.hy;
      fitAnkle(K, i, r.f, fo.y, r.s, hipY);
      // Pé no chão: a ponta fica no gramado. Se a perna não alcança a altura do
      // calcanhar levantado (corpo já longe do apoio), o pé assenta mais.
      if (fo.y < FOOT + TOE * 0.9 && !(fo.touch && fo.wT > 0)) {
        const ay = hipY + K.ankleAt(i, ANK).y;
        // (Só não deixa a ponta entrar no chão: no ar ela fica como o plano quer. Puxada para a grama, o tornozelo virava 60 graus num quadro.)
        if (an < 0) an = Math.max(an, -Math.asin(clamp((ay - FOOT) / TOE, 0, 0.9)));
        // Chuteira (cantos de baixo) acima do gramado: sobe o tornozelo o que faltar.
        LB.th = K.th[i]; LB.kn = K.kn[i]; LB.hx = K.hx[i]; LB.hy = LC.hy;
        LB.aj = clamp(an - (c.lean * 0.4 + LB.th + LB.kn), -1.2, 0.5);
        let lo = 9;
        for (const [x, y, z] of BOOT) lo = Math.min(lo, footPt(c, hipY, i, LB, x, y, z, _V).y);
        if (lo < 0.002) fitAnkle(K, i, r.f, ay + 0.002 - lo, r.s, hipY);
      }
      LC.th = K.th[i]; LC.kn = K.kn[i]; LC.hx = K.hx[i];
      K.th[i] = t0; K.kn[i] = k0; K.hx[i] = x0; c['hy' + S] = h0;
    }
    let th = LC.th, kn = LC.kn, hx = LC.hx, hy = LC.hy;
    if (!(fo.touch && fo.wT > 0)) sk.fm[i].ok = false;
    if (fo.touch && fo.wT > 0 && !fo.touch.skip) {
      // Toque: a face do pé na bola real. Depois do contato o pé termina onde
      // bateu (a bola já saiu): seguindo a bola que sobe, a perna procurava outra
      // solução a cada quadro e se revirava (calcanhar da lambreta).
      const FM = sk.fm[i], tbT = realT(sk, fo.touch.b);
      if (sk.el <= tbT + 0.02 || FM.hitE !== fo.touch) { FM.hitE = fo.touch; FM.bxW = sk.bx; FM.byW = sk.by; FM.bzW = sk.bz; }
      const bR = rel(FM.bxW, FM.bzW, RB), bY = FM.byW;
      const F = faceOf(fo.touch.parte, bY);
      touchNode(v, sk, fo.touch, Math.min(Math.max(sk.el, realT(sk, fo.touch.a)), tbT), TN);
      solveFace(c, hipY, i, F, angleDiff(rh, TN.psi), TN.pitch, bR.f, bY, bR.s, LF, FM);
      // (Bola onde a face não chega: a conta não fecha e a perna se revirava à procura. Fica o pé do plano.)
      const serve = 1 - smooth(0.07, 0.16, LF.falta);
      FM.serve = FM.serveE === fo.touch ? FM.serve + clamp(serve - FM.serve, -12 * dt, 12 * dt) : serve; FM.serveE = fo.touch;
      const k = fo.wT * FM.serve;
      th += (LF.th - th) * k; kn += (LF.kn - kn) * k; hx += (LF.hx - hx) * k; hy += (LF.hy - hy) * k;
      an += (TN.pitch - an) * k;
    }
    K.th[i] = th; K.kn[i] = kn; K.hx[i] = hx; c['hy' + S] = hy; c['an' + S] = an; c['am' + S] = 0;
  }
  maciez(v, sk, K, c, dt);
  // Chuteira fora da bola na pose final (pé no ar, fora do toque).
  {
    const bR = rel(sk.bx, sk.bz, RB), kIn = entrou(sk);
    const free = [0, 0];
    for (let i = 0; i < 2; i++) {
      const fo = sk.foot[i];
      free[i] = (fo.planted ? 0 : 1) * (1 - (fo.touch ? fo.wT : 0)) * kIn;
      clearBall(K, c, hipY, i, bR.f, sk.by, bR.s, 1, 0, quantoEntra(sk, fo));
    }
    // E as pernas não se encostam (move a que está livre).
    for (let i = 0; i < 2; i++) clearLegs(K, c, hipY, i, free[i], rw);
    // (Fugindo da outra perna o pé pode ter voltado para dentro da bola: ela ganha.)
    for (let i = 0; i < 2; i++) clearBall(K, c, hipY, i, bR.f, sk.by, bR.s, 1, 0, quantoEntra(sk, sk.foot[i]) + 0.01);
  }
  groundBoots(K, c, hipY, sk.foot);
  // O que ficou nas pernas vira a diferença da mistura: se o drible for
  // interrompido, a perna volta para a corrida suavizada, sem salto.
  const Lc = v.loco, d = v.d;
  if (d) {
    for (let i = 0; i < 2; i++) { const S = i ? 'R' : 'L'; d['th' + S] = K.th[i] - Lc['th' + S]; d['kn' + S] = K.kn[i] - Lc['kn' + S]; d['hx' + S] = K.hx[i] - Lc['hx' + S]; }
    for (const k of ['hyL', 'hyR', 'anL', 'anR', 'amL', 'amR']) d[k] = c[k] - Lc[k];
  }
  return true;
}
const RL = { f: 0, s: 0 }, RB = { f: 0, s: 0 }, TN = { x: 0, y: 0, z: 0, psi: 0, pitch: 0 };
const LF = { th: 0, kn: 0, hx: 0, hy: 0, aj: 0 }, LB = { th: 0, kn: 0, hx: 0, hy: 0, aj: 0 };

// Perna no ar entre um apoio e um toque: os ângulos passam por uma mola (~20 ms de
// atraso), que parte de como a perna estava desenhada. O pé cobre o caminho em 0,1 s
// e, sem ela, o joelho ia de parado a toda e de volta em dois quadros.
const MOLA = 90;
function maciez(v, sk, K, c, dt) {
  const M = sk.mo || (sk.mo = [0, 1].map(() => ({ q: [0, 0, 0, 0], qd: [0, 0, 0, 0], r: null }))), n = Math.max(1, Math.ceil(dt * 360)), h = dt / n;
  for (let i = 0; i < 2; i++) {
    const m = M[i], hy = i ? 'hyR' : 'hyL', r = [K.th[i], K.kn[i], K.hx[i], c[hy]], L = sk.foot[i].solto;
    if (!m.r || sk.el <= sk.el0 + dt) {
      const l = i ? v.legR : v.legL, s = v.swS;
      m.q = [l.hip.rotation.z, l.knee.rotation.z, i ? -l.hip.rotation.x : l.hip.rotation.x, i ? -l.hip.rotation.y : l.hip.rotation.y];
      for (let j = 0; j < 4; j++) m.qd[j] = s && j < 3 ? s.qd[i][j] : 0;
    } else if (L <= 0) for (let j = 0; j < 4; j++) { m.qd[j] = dt > 0 ? clamp((r[j] - m.r[j]) / dt, -30, 30) : 0; m.q[j] = r[j]; }
    m.r = r;
    if (L <= 0) continue;
    for (let j = 0; j < 4; j++) for (let k = 0; k < n; k++) { m.qd[j] += (MOLA * MOLA * (r[j] - m.q[j]) - 2 * MOLA * m.qd[j]) * h; m.q[j] += m.qd[j] * h; }
    K.th[i] = lerp(r[0], m.q[0], L); K.kn[i] = lerp(r[1], m.q[1], L); K.hx[i] = lerp(r[2], m.q[2], L); c[hy] = lerp(r[3], m.q[3], L);
  }
}

// Modo "sobre a corrida": as pernas são as da locomoção; o pé do toque vai à bola.
export function skillOverlay(v, K, c, hipH) {
  const sk = v.sk;
  if (!sk || !sk.on || (sk.cheio && sk.wOut < 0.999)) return false;
  const rx = v.root.position.x, rz = v.root.position.z;
  const rh = sk.rootH, cy = Math.cos(rh), sy = Math.sin(rh);
  const rw = v.reachW;
  const wk = sk.cheio ? 1 : sk.w; // modo cheio já devolvido à corrida: só os toques que faltam
  for (let i = 0; i < 2; i++) {
    const fo = sk.foot[i];
    // peso do toque, calculado direto dos eventos (sem plano de apoios)
    let best = 0, e0 = null;
    for (const e of sk.F[i]) {
      if (e.type !== 'touch') continue;
      const ta = realT(sk, e.a), tb = realT(sk, e.b), el = sk.el;
      // (A simulação toca a bola no começo do passo que contém o instante: o pé chega antes.)
      const wv = el < ta ? smooth(ta - 0.14, ta - 0.035, el) : el <= tb ? 1 : 1 - smooth(tb + 0.01, tb + 0.08, el);
      if (wv > best) { best = wv; e0 = e; }
    }
    fo.wT = best; fo.touch = e0;
    if (!e0 || best <= 0) continue;
    const dx = sk.bx - rx, dz = sk.bz - rz;
    const bf = dx * cy + dz * sy, bs = -dx * sy + dz * cy;
    touchNode(v, sk, e0, Math.min(Math.max(sk.el, realT(sk, e0.a)), realT(sk, e0.b)), TN);
    solveFace(c, hipH, i, faceOf(e0.parte, sk.by), angleDiff(rh, TN.psi), TN.pitch, bf, sk.by, bs, LF, sk.fm[i]);
    const k = best * wk, S = i ? 'R' : 'L';
    K.th[i] += (LF.th - K.th[i]) * k; K.kn[i] += (LF.kn - K.kn[i]) * k; K.hx[i] += (LF.hx - K.hx[i]) * k;
    // Saindo do chão para a bola, o joelho dobra no caminho: o pé não vai raspando a grama.
    if (sk.el < realT(sk, e0.a) && v.gaitTmp && v.gaitTmp[i]) { const s = 4 * k * (1 - k) * (v.gaitTmp[i].wc || 0); K.kn[i] -= 0.6 * s; K.th[i] += 0.2 * s; }
    c['hy' + S] += (LF.hy - c['hy' + S]) * k;
    c['an' + S] += (TN.pitch - c['an' + S]) * k;
    c['am' + S] *= 1 - k;
    rw[i] = Math.max(rw[i], k);
  }
  // A perna da corrida (e a do toque antes de chegar) não passa por dentro da
  // bola: no ar, afasta o pé o que faltar; o pé com peso no chão fica (não patina).
  const dx = sk.bx - rx, dz = sk.bz - rz, bf = dx * cy + dz * sy, bs = -dx * sy + dz * cy;
  const free = [0, 0];
  for (let i = 0; i < 2; i++) {
    const G = v.gaitTmp && v.gaitTmp[i], fo = sk.foot[i];
    // (Drible já devolvido à corrida: até mais perto da pisada, o pé que desce
    // na bola que volta ao pé passa por cima dela — vaca, chapéus.)
    const wg = sk.cheio ? 1 - smooth(0.45, 0.85, G ? G.wc || 0 : 0) : 1 - smooth(0.2, 0.6, G ? G.wc || 0 : 0);
    free[i] = wg * (1 - (fo.touch ? fo.wT : 0)) * wk;
    clearBall(K, c, hipH, i, bf, sk.by, bs, wk, rw[i], 0.045 * Math.max(1 - wg, fo.touch ? fo.wT : 0));
  }
  for (let i = 0; i < 2; i++) clearLegs(K, c, hipH, i, free[i], rw);
  return true;
}

// Chuteira fora da bola na pose final (a que se desenha): o pé no ar que não
// está tocando, e que a pose deixou dentro da bola (a perna da corrida passando
// pela bola que cai do chapéu, a perna que contorna a bola com a ponta girada
// diferente da prevista), afasta o tornozelo o que faltar, na direção que sai da
// bola. w: quanto vale; folga: quanto pode entrar (quantoEntra). bf, by, bs: bola no
// referencial do corpo.
const _O = new THREE.Vector3(), _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3(), LQ = { th: 0, kn: 0, hx: 0, hy: 0, aj: 0 };
function clearBall(K, c, hipY, i, bf, by, bs, w, rwi, folga) {
  if (!(w > 0.01)) return;
  const S = i ? 'R' : 'L', need = R + 0.012 - folga;
  for (let it = 0; it < 2; it++) {
    LQ.th = K.th[i]; LQ.kn = K.kn[i]; LQ.hx = K.hx[i]; LQ.hy = c['hy' + S];
    const shin = c.lean * 0.4 + LQ.th + LQ.kn, an = c['an' + S];
    let pitch = an + (shin - 0.3 - an) * clamp(c['am' + S], 0, 1);
    pitch += (0.05 - pitch) * (rwi || 0);
    LQ.aj = clamp(pitch - shin, -1.2, 0.5);
    footPt(c, hipY, i, LQ, 0, 0, 0, _O);
    footPt(c, hipY, i, LQ, 1, 0, 0, _X).sub(_O); footPt(c, hipY, i, LQ, 0, 1, 0, _Y).sub(_O); footPt(c, hipY, i, LQ, 0, 0, 1, _Z).sub(_O);
    const dx = bf - _O.x, dy = by - _O.y, dz = bs - _O.z;
    const ux = dx * _X.x + dy * _X.y + dz * _X.z, uy = dx * _Y.x + dy * _Y.y + dz * _Y.z, uz = dx * _Z.x + dy * _Z.y + dz * _Z.z;
    const ex = ux - clamp(ux, -0.06, 0.2), ey = uy - clamp(uy, -0.045, 0.045), ez = uz - clamp(uz, -0.055, 0.055);
    const d = Math.hypot(ex, ey, ez);
    if (d >= need) return;
    // Para fora da bola: pela normal quando só raspa, por cima quando entra fundo
    // (como avoidBall: sem trocar de lado no meio da passagem).
    const n = Math.max(1e-4, d), hw = clamp(d / (0.6 * need), 0, 1);
    let lx = -ex / n * hw + _X.y * (1 - hw), ly = -ey / n * hw + _Y.y * (1 - hw), lz = -ez / n * hw + _Z.y * (1 - hw);
    const ln = Math.max(1e-4, Math.hypot(lx, ly, lz));
    lx /= ln; ly /= ln; lz /= ln;
    const push = shiftOut(ux, uy, uz, lx, ly, lz, need, -0.06, 0.2, -0.045, 0.045, 0.055) * w;
    let gx = (lx * _X.x + ly * _Y.x + lz * _Z.x) * push, gy = (lx * _X.y + ly * _Y.y + lz * _Z.y) * push, gz = (lx * _X.z + ly * _Y.z + lz * _Z.z) * push;
    const a = K.ankleAt(i, ANK), ay = hipY + a.y;
    if (ay + gy < FOOT) {
      // Não desce: o que faltava vai para o lado.
      const h = Math.hypot(gx, gz), want = Math.hypot(gx, gy, gz);
      gy = FOOT - ay;
      if (h > 1e-4) { gx *= want / h; gz *= want / h; }
    }
    fitAnkle(K, i, a.f + gx, ay + gy, a.s + gz, hipY);
  }
}

// Canela e pé de uma perna (joelho, tornozelo, ponta) na pose final, no referencial do corpo.
const LEGS = [[new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]];
function legPts(K, c, hipY, i, rwi, o) {
  const S = i ? 'R' : 'L';
  LQ.th = K.th[i]; LQ.kn = K.kn[i]; LQ.hx = K.hx[i]; LQ.hy = c['hy' + S];
  const shin = c.lean * 0.4 + LQ.th + LQ.kn, an = c['an' + S];
  let pitch = an + (shin - 0.3 - an) * clamp(c['am' + S], 0, 1);
  pitch += (0.05 - pitch) * (rwi || 0);
  LQ.aj = clamp(pitch - shin, -1.2, 0.5);
  footPt(c, hipY, i, LQ, 0.44 * Math.sin(LQ.aj), 0.44 * Math.cos(LQ.aj), 0, o[0]);
  footPt(c, hipY, i, LQ, 0, 0, 0, o[1]);
  footPt(c, hipY, i, LQ, 0.2, -0.03, 0, o[2]);
  return o;
}
// Pontos mais próximos entre os segmentos p1q1 e p2q2 (devolve a distância; c1, c2 os pontos).
const _d1 = new THREE.Vector3(), _d2 = new THREE.Vector3(), _r = new THREE.Vector3(), _c1 = new THREE.Vector3(), _c2 = new THREE.Vector3();
function segSeg(p1, q1, p2, q2) {
  _d1.subVectors(q1, p1); _d2.subVectors(q2, p2); _r.subVectors(p1, p2);
  const a = _d1.dot(_d1), e = _d2.dot(_d2), f = _d2.dot(_r), cc = _d1.dot(_r), b = _d1.dot(_d2), den = a * e - b * b;
  let s = den > 1e-9 ? clamp((b * f - cc * e) / den, 0, 1) : 0;
  let t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = a > 1e-9 ? clamp(-cc / a, 0, 1) : 0; } else if (t > 1) { t = 1; s = a > 1e-9 ? clamp((b - cc) / a, 0, 1) : 0; }
  _c1.copy(p1).addScaledVector(_d1, s); _c2.copy(p2).addScaledVector(_d2, t);
  return _c1.distanceTo(_c2);
}
// Pernas que se encostam na pose final (a que vai à bola passando rente à canela
// da outra, a que cruza por trás na letra): a perna livre (w) afasta o tornozelo
// no plano do chão até a canela e o pé ficarem a ~4 cm da outra perna.
function clearLegs(K, c, hipY, i, w, rw) {
  if (!(w > 0.01)) return;
  const need = 0.04;
  for (let it = 0; it < 2; it++) {
    const A = legPts(K, c, hipY, i, rw[i], LEGS[0]), B = legPts(K, c, hipY, 1 - i, rw[1 - i], LEGS[1]);
    let best = 9, bx = 0, bz = 0;
    for (const [p, q] of [[A[0], A[1]], [A[1], A[2]]]) {
      for (const [r, s] of [[B[0], B[1]], [B[1], B[2]]]) {
        const d = segSeg(p, q, r, s);
        if (d < best) { best = d; bx = _c1.x - _c2.x; bz = _c1.z - _c2.z; }
      }
    }
    if (best >= need) return;
    let hn = Math.hypot(bx, bz);
    // Encostadas de todo: para o lado da própria perna.
    if (hn < 1e-3) { bx = 0; bz = i ? 1 : -1; hn = 1; }
    const push = (need - best) * w * 1.2;
    const a = K.ankleAt(i, ANK);
    fitAnkle(K, i, a.f + bx / hn * push, hipY + a.y, a.s + bz / hn * push, hipY);
  }
}

// Nenhum tornozelo abaixo do gramado (mira, confere com a direta, corrige).
// Nenhum tornozelo abaixo do gramado e nenhum canto da chuteira dentro dele
// (pose final, já misturada): sobe o tornozelo o que faltar.
function groundBoots(K, c, hipY, feet) {
  for (let i = 0; i < 2; i++) {
    const S = i ? 'R' : 'L';
    const a = K.ankleAt(i, ANK), ay = hipY + a.y;
    // No toque a face já foi posta na bola com a chuteira fora do chão (solveFace);
    // aqui só o tornozelo.
    if (feet[i].touch && feet[i].wT > 0.5) { if (ay < FOOT - 0.004) fitAnkle(K, i, a.f, FOOT, a.s, hipY); continue; }
    LB.th = K.th[i]; LB.kn = K.kn[i]; LB.hx = K.hx[i]; LB.hy = c['hy' + S];
    LB.aj = clamp(c['an' + S] - (c.lean * 0.4 + LB.th + LB.kn), -1.2, 0.5);
    let lo = 9;
    for (const [x, y, z] of BOOT) lo = Math.min(lo, footPt(c, hipY, i, LB, x, y, z, _V).y);
    const up = Math.max(FOOT - 0.002 - ay, 0.001 - lo);
    if (up > 0) fitAnkle(K, i, a.f, ay + up + 0.001, a.s, hipY);
  }
}
// Tornozelo da perna i em (f, y, s), pela conta exata (rig.js): mirar e corrigir aos poucos
// não fechava com a perna muito girada, e o pé ficava dentro da bola.
function fitAnkle(K, i, f, y, s, hipY) {
  K.exact(i, f, s, y, hipY);
  K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
}

// Para as tiras de quadros (tools/filmstrip.html): estado de depuração.
export function skillDebug(v) {
  const sk = v.sk;
  if (!sk || !sk.on) return null;
  return { id: sk.id, el: sk.el, T: sk.T, tA: sk.tA, w: sk.w, esp: sk.esp, alt: sk.alt, planted: sk.dbg.planted.slice(), wT: [sk.foot[0].wT, sk.foot[1].wT],
    touch: [sk.foot[0].touch && sk.foot[0].wT > 0.99 ? sk.foot[0].touch.parte : '', sk.foot[1].touch && sk.foot[1].wT > 0.99 ? sk.foot[1].touch.parte : ''], cheio: sk.cheio };
}
export { realT as skillRealT };
