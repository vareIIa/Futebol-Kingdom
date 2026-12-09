// Dribles do catálogo (src/sim/skills.js) feitos pelo corpo inteiro.
//
// A simulação diz qual drible está em curso (p.action === 'skill', p.skill = id
// do catálogo, p.skillT, p.skillDur, p.skillDir, p.skillFoot, p.skillQ); daqui
// sai o corpo. Em vez de 25 animações, um gerador:
//  1. Tempo e espelho. A duração pedida dá o multiplicador de tempo (e a espera
//     das fases "segura"); o lado e o pé dizem se é a versão canônica (pé
//     direito) ou o espelho, e se o toque vai pela variante (alt).
//  2. Previsão. O caminho do corpo (corpoNoInstante, integrado) e o da bola
//     (bolaNoInstante) no referencial de entrada. A diferença entre o previsto e
//     o real (raiz e bola desenhadas) é corrigida a cada quadro.
//  3. Pés. Cada pé tem uma linha do tempo vinda do plano da família
//     (skillplans.js): apoios (o pé fica parado no MUNDO; pode girar sobre a
//     ponta nos giros), pontos de passagem (a perna que contorna a bola) e os
//     toques (toquesDe), em que a face do pé da ficha (dentro, fora, sola,
//     peito, bico, calcanhar) fica tangente à bola real. Entre um apoio e outro o
//     pé faz uma curva que passa pelos toques com a velocidade da bola: o pé
//     empurra a bola e segue com ela, em vez de bater e voltar.
//  4. Quadril. A altura sai das pernas de apoio (o quadril só desce o que a
//     perna plantada pede, mais o agachamento previsto na ficha).
//  5. Tronco, braços e cabeça. Saem da própria cinemática (freada joga o tronco
//     para trás, curva deita o corpo para dentro, ombros giram antes da bacia,
//     braços contrários às pernas, braço oposto ao toque abre) mais as fintas
//     dos dados (ombro e bacia para o lado da finta, cabeça junto) e os acentos
//     de cada plano. Cada parte com o seu atraso.
//  6. Entrada e saída. Os pés começam de onde estão (tornozelos no mundo) e o
//     resto do corpo da pose em que estava. Na saída, a passada (locomotion.js)
//     é posta em fase com o último apoio: o pé plantado vira o pé de apoio da
//     corrida e o drible se desfaz sem tranco.
// Qualidade baixa (p.skillQ) = gesto mais largo e mais atrasado; o estilo do
// jogador (style.js) muda atrasos, base e braços.
import { BALL, SIM_DT } from '../../../config.js';
import { angleDiff, clamp } from '../../../sim/util.js';
import { skillPorId, corpoNoInstante, bolaNoInstante, toquesDe } from '../../../sim/skills.js';
import { ANK, FOOT, IKO, LMAX, LegKin, TOE, lerp, smooth } from '../rig.js';
import { KICK_KEYS, footPt, legTo } from './kick.js';
import { sample } from '../timeline.js';
import { PLANOS } from './skillplans.js';
import * as THREE from 'three';

const R = BALL.radius;
const HZ = 240, TAIL = 0.8;
// Chaves que o drible controla (a mistura de camadas não as suaviza de novo):
// no modo cheio todas; no modo "sobre a corrida" só as de cima.
export const SKILL_KEYS = [...KICK_KEYS, 'head', 'drop'];
export const SKILL_UPPER = ['shL', 'elL', 'shR', 'elR', 'abd', 'abA', 'lean', 'roll', 'twist', 'yawP', 'sway', 'nod', 'fwdS', 'shift', 'head', 'drop'];
const LEG_KEYS = ['thL', 'knL', 'thR', 'knR', 'hxL', 'hxR'];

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
// Corpo (deslocamento, rumo, giro, velocidade) e bola em relação ao corpo, no
// referencial de entrada, amostrados a 240 Hz.
function predict(sk) {
  const n = Math.ceil((sk.T + TAIL) * HZ) + 2;
  const A = sk.pr && sk.pr.n >= n ? sk.pr : { n, Df: new Float64Array(n), Ds: new Float64Array(n), G: new Float64Array(n), Ru: new Float64Array(n), V: new Float64Array(n), Bf: new Float64Array(n), Bs: new Float64Array(n), Bh: new Float64Array(n) };
  const o = sk.opts;
  let f = 0, s = 0, pv = 0, pr = 0;
  for (let k = 0; k < n; k++) {
    const t = k / HZ;
    const c = corpoNoInstante(sk.S, Math.min(t, sk.T), o);
    if (k > 0) { f += 0.5 * (pv * Math.cos(pr) + c.v * Math.cos(c.rumo)) / HZ; s += 0.5 * (pv * Math.sin(pr) + c.v * Math.sin(c.rumo)) / HZ; }
    pv = c.v; pr = c.rumo;
    A.Df[k] = f; A.Ds[k] = s; A.G[k] = c.giro; A.Ru[k] = c.rumo; A.V[k] = c.v;
    const b = bolaNoInstante(sk.S, Math.min(t, sk.T), o);
    A.Bf[k] = b.f; A.Bs[k] = b.s; A.Bh[k] = b.h;
  }
  A.n = n;
  sk.pr = A;
}
function at(arr, sk, t) {
  const x = clamp(t * HZ, 0, sk.pr.n - 1.001), k = Math.floor(x), u = x - k;
  return arr[k] + (arr[k + 1] - arr[k]) * u;
}
// Ponto (f, s) do referencial de entrada → mundo.
const WP = { x: 0, z: 0 };
function toW(sk, f, s, o = WP) { o.x = sk.x0 + f * sk.c - s * sk.s; o.z = sk.z0 + f * sk.s + s * sk.c; return o; }
// Corpo e bola previstos no mundo (com a correção do quadro).
function bodyW(sk, t, o) { toW(sk, at(sk.pr.Df, sk, t), at(sk.pr.Ds, sk, t), o); o.x += sk.eBx; o.z += sk.eBz; return o; }
function ballW(sk, t, o) {
  const f = at(sk.pr.Df, sk, t) + at(sk.pr.Bf, sk, t), s = at(sk.pr.Ds, sk, t) + at(sk.pr.Bs, sk, t);
  toW(sk, f, s, o); o.x += sk.eLx; o.z += sk.eLz; o.y = at(sk.pr.Bh, sk, t);
  return o;
}
const headingAt = (sk, t, giro) => sk.yaw0 + (giro ? at(sk.pr.G, sk, t) : at(sk.pr.Ru, sk, t));
// Rumo (no mundo) da bola logo depois do instante t: para onde o toque a empurra.
function pushHeading(sk, t) {
  const t1 = t + 0.035;
  const df = at(sk.pr.Df, sk, t1) + at(sk.pr.Bf, sk, t1) - at(sk.pr.Df, sk, t) - at(sk.pr.Bf, sk, t);
  const ds = at(sk.pr.Ds, sk, t1) + at(sk.pr.Bs, sk, t1) - at(sk.pr.Ds, sk, t) - at(sk.pr.Bs, sk, t);
  const sp = Math.hypot(df, ds) / 0.035;
  return { h: sk.yaw0 + Math.atan2(ds, df), sp };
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
      F[i].push({ type: 'plant', a: e.a, b: e.b, ref: e.ref, f: e.f, s: sg * e.s + (e.ref === 'bola' ? side * wide : 0), tRef: e.at ?? e.a,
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
    const i = c.pe === 'R' ? 1 : 0, o = over[k] || {};
    const end = o.ate ?? c.t + (c.dur || 0);
    if (prev && prev.i === i && prev.parte === c.parte && c.parte === 'sola' && c.t - prev.b < 0.07) { prev.b = Math.max(prev.b, end); return; }
    const ev = { type: 'touch', i, a: c.t, b: end, parte: c.parte, pitch: o.pitch, yawOff: o.yaw == null ? 0 : sg * o.yaw, side: i ? 1 : -1 };
    if (o.pulo) ev.skip = true;
    F[i].push(ev);
    prev = ev;
  });
  for (const L of F) L.sort((x, y) => x.a - y.a);
  sk.F = F;
  // Apoio longo demais para a velocidade (o corpo passaria do pé): vira passinhos.
  for (let i = 0; i < 2; i++) splitLong(sk, i);
  entryFix(v, sk);
}

function plantLive(sk, e, o) {
  // Posição do apoio no mundo (antes de pousar: prevista, com a correção do quadro).
  const tr = realT(sk, e.tRef);
  if (e.ref === 'bola') {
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
  return o;
}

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
      if (Math.hypot(TMP.x - TMP2.x, TMP.z - TMP2.z) > 0.46) { cut = t; break; }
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
    const st = sk.start[i] = { x: pos ? pos.x : 0, y: pos ? pos.y : FOOT, z: pos ? pos.z : 0, vx: av ? clamp(av.x, -9, 9) : 0, vy: av ? clamp(av.y, -4, 4) : 0, vz: av ? clamp(av.z, -9, 9) : 0, ok: !!pos };
    const Fi = v.feet && v.feet[i];
    const planted = pos && pos.y < FOOT + 0.03 && (!Fi || Fi.wc > 0.5);
    st.planted = !!planted;
    // descarta o que já passou
    while (L.length && realT(sk, L[0].b) < el - 1e-4) L.shift();
    if (!pos) continue;
    let first = L[0];
    // O primeiro apoio longe demais para a hora marcada: o pé não teleporta,
    // pousa quando um passo normal chegaria lá (balanço de ~5,5 m/s).
    let need = 0.05;
    if (first && first.type === 'plant') {
      plantLive(sk, first, TMP);
      const d = Math.hypot(TMP.x - pos.x, TMP.z - pos.z);
      need = d < 0.32 && planted ? 0 : (planted ? 0.07 : 0.03) + d / 5.5;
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
    for (let t = el; t < el + 0.18; t += 0.01) { bodyW(sk, t, TMP2); if (Math.hypot(TMP2.x - pos.x, TMP2.z - pos.z) > 0.42) { tReach = t; break; } }
    const lift = Math.min(tFirst - 0.075, tReach);
    if (lift > el + 0.015) L.unshift({ type: 'plant', a: tc0, b: canonT(sk, lift), ref: 'fixo', f: 0, s: 0, tRef: tc0, yaw: yaw0 - sk.yaw0, yaw1: null, fixed: { x: pos.x, z: pos.z }, side: i ? 1 : -1, entry: true });
  }
}

// ---------- pé num instante ----------
// Posição do tornozelo (mundo), rumo da ponta, inclinação e se está plantado.
function makeFoot() { return { x: 0, y: FOOT, z: 0, psi: 0, pitch: 0, planted: false, w: 0, touch: null, wT: 0 }; }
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

function footAt(v, sk, i, tr, out) {
  const L = sk.F[i];
  out.planted = false; out.touch = null; out.wT = 0;
  // Dentro de um apoio?
  let prevP = null, nextP = null, pk = -1;
  for (let k = 0; k < L.length; k++) {
    const e = L[k];
    if (e.type !== 'plant') continue;
    const ta = realT(sk, e.a), tb = realT(sk, e.b);
    if (tr >= ta && tr <= tb) {
      const P = e.fixed || plantLive(sk, e, TMP);
      out.x = P.x; out.z = P.z;
      // Pisa com o calcanhar, assenta e, no fim, o calcanhar sobe (a ponta empurra).
      const toe = L[k + 1] || tb < sk.tA ? smooth(tb - Math.min(0.07, 0.45 * (tb - ta)), tb, tr) : 0;
      out.pitch = 0.1 * (1 - smooth(ta, ta + 0.04, tr)) - 0.5 * toe;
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
    N.t = realT(sk, prevP.b); N.x = P.x; N.z = P.z; N.y = FOOT + TOE * Math.sin(0.5); N.psi = plantYaw(sk, prevP, N.t); N.pitch = -0.5;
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
      // Peso do toque exato (a face na bola real): platô no contato, cai em 0,05 s.
      const w = tr < ta ? smooth(ta - 0.05, ta - 0.008, tr) : tr <= tb ? 1 : 1 - smooth(tb + 0.008, tb + 0.05, tr);
      if (w > out.wT) { out.wT = w; curTouch = e; }
    } else {
      const N = keyNode(sk, e, add()); N.t = ta;
    }
  }
  if (nextP) {
    const N = add(), P = nextP.fixed || plantLive(sk, nextP, TMP);
    N.t = t1; N.x = P.x; N.z = P.z; N.y = FOOT + 0.004; N.psi = plantYaw(sk, nextP, t1); N.pitch = 0.12;
    // Pousa vindo de cima e acompanhando o chão (velocidade zero no mundo).
    N.vx = 0; N.vz = 0; N.vy = -0.35; N.hasV = true; N.touch = false;
  } else if (n === 1) {
    // Nada pela frente: o pé fica onde está (a saída para a corrida cuida dele).
    const N = add(); N.t = NODES[0].t + 0.25; N.x = NODES[0].x; N.z = NODES[0].z; N.y = FOOT; N.psi = NODES[0].psi; N.pitch = 0; N.vx = N.vz = N.vy = 0; N.hasV = true; N.touch = false;
  }
  out.touch = curTouch;
  evalNodes(NODES, n, tr, out);
  return out;
}

// Hermite pelos nós, com velocidades dadas ou pelos vizinhos; no balanço entre
// dois pontos baixos o pé sobe um pouco (não arrasta no chão).
function evalNodes(N, n, t, out) {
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
  out.y = Math.max(FOOT, out.y);
  out.psi = a.psi + angleDiff(a.psi, b.psi) * smooth(0, 1, u);
  out.pitch = lerp(a.pitch, b.pitch, smooth(0, 1, u));
}

// ---------- começo ----------
function start(v, p, S, ball, el) {
  const sk = v.sk || (v.sk = {});
  const plan = PLANOS[S.id];
  sk.on = true; sk.id = S.id; sk.S = S; sk.plan = plan; sk.cheio = plan.modo !== 'sobre';
  sk.q = clamp(Number.isFinite(p.skillQ) ? p.skillQ : 0.7, 0, 1);
  const foot = p.skillFoot ?? p.kickFoot ?? 1;
  const pePrinc = S.pePrincipal || 'R';
  // p.skillDir é o lado de skills.js: +1 versão canônica, -1 espelhada.
  sk.esp = Number.isFinite(p.skillDir) && p.skillDir !== 0 ? p.skillDir < 0 : (foot === 1) !== (pePrinc === 'R');
  const peDec = sk.esp ? (pePrinc === 'R' ? 'L' : 'R') : pePrinc;
  sk.alt = !!S.alt && peDec !== (foot === 1 ? 'R' : 'L');
  sk.sg = sk.esp ? -1 : 1;
  sk.dur = p.skillDur > 0 ? p.skillDur : null;
  const tm = timing(S, sk.dur || S.fases.reduce((a, f) => a + f.dur, 0), sk.q);
  sk.tempo = tm.tempo; sk.segura = tm.segura;
  phaseTable(sk);
  const vEnt = Math.hypot(p.vx, p.vz);
  sk.opts = { espelho: sk.esp, tempo: sk.tempo, segura: sk.segura, vEntrada: vEnt };
  predict(sk);
  // Referencial de entrada: rumo do corpo e raiz no começo do drible.
  const alpha = v.alpha ?? 1;
  const fac = p.pFacing + angleDiff(p.pFacing, p.facing) * alpha;
  // Eixos do drible: o rumo de entrada da simulação (p.skillH0); sem ele, o
  // tronco de agora menos o giro previsto até aqui.
  sk.yaw0 = Number.isFinite(p.skillH0) ? p.skillH0 : fac - at(sk.pr.G, sk, el);
  sk.c = Math.cos(sk.yaw0); sk.s = Math.sin(sk.yaw0);
  const rx = v.root.position.x, rz = v.root.position.z;
  const df = at(sk.pr.Df, sk, el), ds = at(sk.pr.Ds, sk, el);
  sk.x0 = rx - (df * sk.c - ds * sk.s); sk.z0 = rz - (df * sk.s + ds * sk.c);
  sk.eBx = sk.eBz = sk.eLx = sk.eLz = 0;
  sk.el = el; sk.el0 = el; sk.lastSkillT = p.skillT;
  sk.tA = realT(sk, plan.fim ?? sk.Tc);
  sk.hand = false; sk.wOut = 0; sk.done = false; sk.lastT = null; sk.wl = [0, 0]; sk.hb = null; sk.hbT = null; sk.fm = [{ ok: false }, { ok: false }];
  sk.start = [{}, {}];
  sk.H0 = v.hRef;
  sk.lagK = (v.style.lag || 1) * (1 + 0.6 * (1 - sk.q));
  sk.amp = 1 + 0.35 * (1 - sk.q);
  sk.d0 = {};
  const cur = v.cur || v.target;
  for (const k of SKILL_UPPER) sk.d0[k] = (cur[k] ?? 0) - (v.target[k] ?? 0);
  sk.foot = [makeFoot(), makeFoot()];
  sk.dbg = { touch: [], planted: [false, false] };
  compile(v, sk);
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
    const fresh = !sk || !sk.on || sk.id !== p.skill || (Number.isFinite(sk.lastSkillT) && st < sk.lastSkillT - 0.03) || sk.done;
    if (fresh) start(v, p, S, ball, el);
    sk = v.sk;
    sk.lastSkillT = st;
    // Duração mudou (espera segurada mais tempo): refaz o tempo e a previsão.
    if (p.skillDur > 0 && Math.abs(p.skillDur - sk.T) > 0.004) {
      const tm = timing(S, p.skillDur, sk.q);
      sk.tempo = tm.tempo; sk.segura = tm.segura; phaseTable(sk);
      sk.opts.tempo = sk.tempo; sk.opts.segura = sk.segura;
      predict(sk); sk.tA = realT(sk, sk.plan.fim ?? sk.Tc); sk.lastT = null;
    }
    sk.el = Math.max(sk.el, Math.min(el, sk.T));
  } else if (sk && sk.on) {
    // A simulação já saiu do drible: a saída roda no próprio relógio, a não ser
    // que outra ação tenha tomado o corpo (chute, bote, queda).
    if (p.kickT > 0 || (p.action !== 'none' && p.action !== 'skill') || sk.el > Math.max(sk.tA + 0.2, lastTouch(sk) + 0.1) || sk.el > sk.T + TAIL - 0.05) { sk.on = false; sk.done = true; return; }
    sk.el += dt;
  } else return;
  const el = sk.el;
  // Correções: raiz e bola reais contra as previstas.
  const rx = v.root.position.x, rz = v.root.position.z;
  toW(sk, at(sk.pr.Df, sk, el), at(sk.pr.Ds, sk, el), _bw);
  sk.eBx = rx - _bw.x; sk.eBz = rz - _bw.z;
  const bx = ball.px + (ball.x - ball.px) * alpha, bz = ball.pz + (ball.z - ball.pz) * alpha, by = ball.py + (ball.y - ball.py) * alpha;
  sk.bx = bx; sk.bz = bz; sk.by = by;
  const fb = at(sk.pr.Df, sk, el) + at(sk.pr.Bf, sk, el), sb = at(sk.pr.Ds, sk, el) + at(sk.pr.Bs, sk, el);
  toW(sk, fb, sb, _bw);
  let ex = bx - _bw.x - sk.eBx, ez = bz - _bw.z - sk.eBz;
  if (Math.hypot(ex, ez) > 0.6) { ex = 0; ez = 0; } // bola longe do previsto (perdida): não persegue
  sk.eLx = sk.eBx + ex; sk.eLz = sk.eBz + ez;

  // Pesos: entra logo (os pés partem de onde estão) e sai na emenda com a corrida.
  const wIn = smooth(sk.el0, sk.el0 + 0.05, el);
  const tH = sk.tA;
  sk.wOut = smooth(tH, tH + 0.12, el);
  const w = wIn * (1 - sk.wOut);
  sk.w = w;
  if (sk.wOut >= 1 && !active && el > lastTouch(sk) + 0.1) { sk.on = false; sk.done = true; return; }

  // Pés: congela os apoios que pousaram e calcula onde cada pé está agora.
  for (let i = 0; i < 2; i++) {
    for (const e of sk.F[i]) {
      if (e.type === 'plant' && !e.fixed && realT(sk, e.a) <= el) { const P = plantLive(sk, e, TMP); e.fixed = { x: P.x, z: P.z }; }
    }
    footAt(v, sk, i, el, sk.foot[i]);
    sk.dbg.planted[i] = sk.foot[i].planted && sk.cheio;
  }
  if (!sk.hand && el >= tH) handover(v, sk);

  // Giro do corpo: a raiz segue o tronco previsto (a bacia um pouco atrás dele).
  const fac = p.pFacing + angleDiff(p.pFacing, p.facing) * alpha;
  const pelvis = sk.yaw0 + at(sk.pr.G, sk, Math.max(0, el - 0.03 * sk.lagK));
  v.spinYaw = angleDiff(fac, pelvis) * w;
  sk.rootH = fac + v.spinYaw;

  upperBody(v, sk, t, el, w);
}

// Fim (tempo real) do último toque do plano.
function lastTouch(sk) {
  if (sk.lastT == null) {
    sk.lastT = 0;
    for (const L of sk.F) for (const e of L) if (e.type === 'touch') sk.lastT = Math.max(sk.lastT, realT(sk, e.b));
  }
  return sk.lastT;
}

// Emenda com a corrida: a passada é posta em fase com o pé plantado (ele vira o
// pé de apoio dela); parado, os pés plantados da espera passam a ser estes.
function handover(v, sk) {
  sk.hand = true;
  const p = v.p;
  const rx = v.root.position.x, rz = v.root.position.z, fac = p.facing, cy = Math.cos(fac), sy = Math.sin(fac);
  // Com os dois no chão, o da frente é o que acabou de pousar: ele começa o
  // apoio da passada, e o de trás já sai para o balanço (como na corrida).
  let pi = -1, best = -9;
  for (let i = 0; i < 2; i++) {
    const F = sk.foot[i];
    if (F.planted) { const f = (F.x - rx) * cy + (F.z - rz) * sy; if (f > best) { best = f; pi = i; } }
  }
  for (let i = 0; i < 2; i++) { v.plant[i].x = sk.foot[i].x; v.plant[i].z = sk.foot[i].z; }
  v.planted = true; v.stepI = -1;
  const g = v.gait;
  if (pi < 0 || !g || v.sp < 1) return;
  const f = (sk.foot[pi].x - rx) * cy + (sk.foot[pi].z - rz) * sy;
  const a = clamp((g.front - f) / Math.max(0.05, g.front - g.backX), 0, 0.9);
  const want = g.FS + 2 * Math.PI * a * g.duty - pi * Math.PI;
  v.skPh = angleDiff(g.lp, want) + (v.skPh || 0);}

// ---------- tronco, braços, cabeça ----------
const AC = {};
function upperBody(v, sk, t, el, w) {
  const p = v.p, L = v.loco, sg = sk.sg, lagK = sk.lagK, amp = sk.amp;
  const tc = canonT(sk, el);
  // Cinemática prevista: aceleração e velocidade de giro do rumo.
  const acc = (tt) => (at(sk.pr.V, sk, tt + 0.02) - at(sk.pr.V, sk, tt - 0.02)) / 0.04;
  const om = (tt) => (at(sk.pr.Ru, sk, tt + 0.02) - at(sk.pr.Ru, sk, tt - 0.02)) / 0.04;
  const tT = el - 0.03 * lagK, tA = el - 0.07 * lagK;
  const a = clamp(acc(tT), -30, 40), vel = at(sk.pr.V, sk, tT), wr = om(tT);
  // Pés no referencial do corpo desenhado (para braços e ombros contrários às pernas).
  const rh = sk.rootH, cy = Math.cos(rh), sy = Math.sin(rh), rx = v.root.position.x, rz = v.root.position.z;
  const fF = (i) => (sk.foot[i].x - rx) * cy + (sk.foot[i].z - rz) * sy;
  const fS = (i) => -(sk.foot[i].x - rx) * sy + (sk.foot[i].z - rz) * cy;
  const legs = sk.cheio ? clamp(fF(1) - fF(0), -0.8, 0.8) : 0;
  // Apoio: a bacia vai para cima do pé plantado.
  let sup = 0, ns = 0;
  for (let i = 0; i < 2; i++) if (sk.foot[i].planted && sk.cheio) { sup += fS(i); ns++; }
  const shiftA = ns ? clamp(0.35 * sup / ns, -0.07, 0.07) : 0;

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
  const eng = 0.7 + 0.5 * sk.q;
  for (const fi of sk.S.fintas || []) {
    const [j0, j1] = fi.janela, pk = fi.t;
    const b = tc < pk ? smooth(j0, pk, tc) : 1 - smooth(pk, j1 + 0.04, tc);
    if (b <= 0) continue;
    const f = fi.forca * eng * b * amp, lado = (fi.lado || 0) * sg;
    if (fi.tipo === 'lado') {
      AC.shift += lado * 0.075 * f; AC.roll += lado * 0.2 * f; AC.sway += lado * 0.16 * f; AC.head += lado * 0.5 * f;
      AC.abA += -lado * 0.35 * f; AC.drop += 0.02 * f;
    } else if (fi.tipo === 'chute') {
      const k1 = sk.esp ? -1 : 1; // braço do lado do apoio abre
      AC.abA += k1 * 0.45 * f; AC.lean -= 0.1 * f; AC.nod -= 0.12 * f; AC.twist += k1 * 0.18 * f;
    } else if (fi.tipo === 'freio') { AC.lean += 0.12 * f; AC.abd += 0.15 * f; }
    else if (fi.tipo === 'altura') { AC.abd += 0.3 * f; AC.shL += 0.25 * f; AC.shR += 0.25 * f; }
    else if (fi.tipo === 'velocidade') AC.lean -= 0.06 * f;
  }
  // Toques: braço oposto ao pé que toca abre (contrapeso).
  for (let i = 0; i < 2; i++) { const wt = sk.foot[i].wT; if (wt > 0) AC.abA += (i ? 0.22 : -0.22) * wt; }

  // Valores gerados.
  const G = UP;
  G.lean = L.lean + clamp(-0.011 * a, -0.24, 0.2) + AC.lean + (v.style.lean || 0) * 0.3;
  G.roll = 0.3 * L.roll + clamp(0.009 * wr * vel, -0.34, 0.34) + AC.roll;
  G.sway = -0.5 * G.roll + AC.sway;
  // Ombros antes da bacia no giro; contrários às pernas na passada.
  const lead = (at(sk.pr.G, sk, el + 0.05 / lagK) - at(sk.pr.G, sk, el - 0.03 * lagK));
  G.twist = clamp(-0.8 * lead, -0.5, 0.5) - 0.3 * legs + AC.twist;
  G.yawP = 0.12 * legs + AC.yawP;
  G.shift = shiftA + AC.shift;
  G.fwdS = 0 + AC.fwdS;
  G.drop = clamp(-0.0015 * a, 0, 0.03) + AC.drop;
  // Cabeça: na bola; perto da saída, para onde vai. As fintas a levam junto.
  const toBall = Math.atan2(sk.bz - rz, sk.bx - rx);
  const exitH = headingAt(sk, Math.min(el + 0.15, sk.T + 0.3), false);
  const kx = smooth(sk.tA - 0.16, sk.tA + 0.05, el);
  // A cabeça gira no máximo ~7 rad/s: com a bola passando por trás (giro) ela
  // vai de um ombro ao outro pela frente, sem salto.
  const hT = clamp(angleDiff(rh, toBall), -1.2, 1.2) * (1 - kx) + angleDiff(rh, exitH) * kx;
  const dH = sk.hbT == null ? 0 : Math.max(0, el - sk.hbT);
  sk.hb = sk.hb == null ? hT : sk.hb + clamp(hT - sk.hb, -7 * dH, 7 * dH);
  sk.hbT = el;
  G.head = clamp(sk.hb, -1.2, 1.2) + AC.head;
  const dB = Math.hypot(sk.bx - rx, sk.bz - rz);
  const nodBall = clamp(-Math.atan2(1.55 - sk.by, Math.max(0.3, dB)) * 0.75, -0.6, 0.45);
  G.nod = lerp(nodBall, -0.12, kx) - 0.4 * (G.lean - L.lean) + AC.nod;
  // Braços: contrários às pernas, abertos nas curvas, nas freadas e nos toques.
  const armK = (v.style.kickArm || 1);
  const swing = clamp(1.3 * legs, -0.85, 0.85) * armK;
  const bias = 0.05 + 0.12 * Math.max(0, a) / 20;
  G.shL = bias + swing + AC.shL; G.shR = bias - swing + AC.shR;
  G.elL = 0.85 + 0.35 * Math.max(0, G.shL) + AC.elL; G.elR = 0.85 + 0.35 * Math.max(0, G.shR) + AC.elR;
  G.abd = 0.2 + 0.22 * Math.min(1, Math.abs(wr) / 5) + 0.14 * Math.min(1, Math.abs(a) / 14) + AC.abd * armK;
  G.abA = AC.abA * armK;
  if (!sk.cheio) { G.shL = L.shL + AC.shL; G.shR = L.shR + AC.shR; G.elL = L.elL + AC.elL; G.elR = L.elR + AC.elR; G.twist = L.twist + AC.twist + clamp(-0.8 * lead, -0.5, 0.5); G.yawP = AC.yawP; }

  // Mistura com a pose de base (locomoção + o desvio que já havia ao começar).
  const dec = Math.exp(-(el - sk.el0) / 0.06);
  for (const k of SKILL_UPPER) {
    const base = (t[k] ?? 0) + (sk.d0[k] || 0) * dec;
    t[k] = lerp(base, G[k], w);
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
  const pen = (th, kn, hx) => (ref ? 0.0025 * ((th - ref.th) ** 2 + (kn - ref.kn) ** 2 + (hx - ref.hx) ** 2) : 0);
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
  const sgF = i ? 1 : -1;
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
    ay = Math.max(FOOT * 0.6, ay);
    if (ex * ex + ey * ey + ez * ez < 1e-6) break;
  }
  legAt(P, H, i, L, ax, ay, az, ref);
  L.aj = clamp(th - (P.lean * 0.4 + L.th + L.kn), -1.2, 0.5);
  // A chuteira não entra no gramado: sobe o tornozelo o que faltar.
  let lo = 9;
  for (const [x, y, z] of BOOT) lo = Math.min(lo, footPt(P, H, i, L, x, y, z, _V).y);
  if (lo < 0.004) { ay += 0.004 - lo; legAt(P, H, i, L, ax, ay, az, ref); L.aj = clamp(th - (P.lean * 0.4 + L.th + L.kn), -1.2, 0.5); }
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

// Modo cheio: os dois pés e a altura do quadril saem do plano. Devolve true se tratou.
export function skillFeet(v, K, c, dt, ball) {
  const sk = v.sk;
  if (!sk || !sk.on || !sk.cheio) return false;
  const w = sk.w;
  // Saída: o pé que ficou plantado só passa para a corrida quando ela também o
  // tem no chão e o levanta (senão ele patinaria até o lugar do pé da corrida).
  const wl = sk.wl || (sk.wl = [0, 0]);
  for (let i = 0; i < 2; i++) {
    const G = v.gaitTmp && v.gaitTmp[i];
    const hold = sk.hand && sk.foot[i].planted && G && G.wc > 0.5;
    const tgt = hold ? Math.max(w, wl[i]) : w;
    wl[i] = tgt < wl[i] ? wl[i] + (tgt - wl[i]) * (1 - Math.exp(-dt / 0.04)) : tgt;
  }
  if (sk.wOut >= 0.999 && wl[0] < 0.01 && wl[1] < 0.01) return false;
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
  // Sem agachar mais que a corrida (só os da ficha com "centro de gravidade baixo").
  H = Math.max(H, sk.H0 - (sk.plan.agacha ? 0.09 : 0.04));
  H = lerp(v.locoH, H, w);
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
    const psiB = sgL * clamp(sgL * angleDiff(rh, fo.psi), -0.35, 0.8);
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
        if (an < 0) an = -Math.asin(clamp((ay - FOOT) / TOE, 0, 0.9));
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
      // Toque: a face do pé na bola real.
      const bR = rel(sk.bx, sk.bz, RB);
      const F = faceOf(fo.touch.parte, sk.by);
      touchNode(v, sk, fo.touch, Math.min(Math.max(sk.el, realT(sk, fo.touch.a)), realT(sk, fo.touch.b)), TN);
      solveFace(c, hipY, i, F, angleDiff(rh, TN.psi), TN.pitch, bR.f, sk.by, bR.s, LF, sk.fm[i]);
      const k = fo.wT;
      th += (LF.th - th) * k; kn += (LF.kn - kn) * k; hx += (LF.hx - hx) * k; hy += (LF.hy - hy) * k;
      an += (TN.pitch - an) * k;
    }
    const wi = wl[i];
    K.th[i] += (th - K.th[i]) * wi; K.kn[i] += (kn - K.kn[i]) * wi; K.hx[i] += (hx - K.hx[i]) * wi;
    c['hy' + S] += (hy - c['hy' + S]) * wi;
    c['an' + S] += (an - c['an' + S]) * wi;
    c['am' + S] *= 1 - wi;
  }
  groundBoots(K, c, hipY, sk.foot);
  // O que ficou nas pernas vira a diferença da mistura: se o drible for
  // interrompido, a perna volta para a corrida suavizada, sem salto.
  const Lc = v.loco, d = v.d;
  if (d) {
    for (let i = 0; i < 2; i++) { const S = i ? 'R' : 'L'; d['th' + S] = K.th[i] - Lc['th' + S]; d['kn' + S] = K.kn[i] - Lc['kn' + S]; d['hx' + S] = K.hx[i] - Lc['hx' + S]; }
    for (const k of ['hyL', 'hyR', 'anL', 'anR', 'amL', 'amR']) d[k] = c[k] - Lc[k];
  }
  ankleWorld(v, K, hipY, dt);
  return true;
}
const RL = { f: 0, s: 0 }, RB = { f: 0, s: 0 }, TN = { x: 0, y: 0, z: 0, psi: 0, pitch: 0 };
const LF = { th: 0, kn: 0, hx: 0, hy: 0, aj: 0 }, LB = { th: 0, kn: 0, hx: 0, hy: 0, aj: 0 };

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
      const wv = el < ta ? smooth(ta - 0.09, ta - 0.01, el) : el <= tb ? 1 : 1 - smooth(tb + 0.01, tb + 0.08, el);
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
    c['hy' + S] += (LF.hy - c['hy' + S]) * k;
    c['an' + S] += (TN.pitch - c['an' + S]) * k;
    c['am' + S] *= 1 - k;
    rw[i] = Math.max(rw[i], k);
  }
  return true;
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
// Tornozelo da perna i em (f, y, s) pela cinemática de K (a do esqueleto):
// mira com plantIK, confere com ankleAt e corrige a mira pelo erro.
function fitAnkle(K, i, f, y, s, hipY) {
  let a = K.ankleAt(i, ANK);
  let tf = f, ty = y, ts = s;
  let bE = 9, bt = K.th[i], bk = K.kn[i], bx = K.hx[i];
  for (let it = 0; it < 9; it++) {
    const ef = f - a.f, ey = y - (hipY + a.y), es = s - a.s, e = ef * ef + ey * ey + es * es;
    if (e < bE) { bE = e; bt = K.th[i]; bk = K.kn[i]; bx = K.hx[i]; }
    if (e < 4e-6 || it === 8) break;
    if (it > 0) { tf += 0.8 * ef; ty += 0.8 * ey; ts += 0.8 * es; }
    K.plantIK(i, tf, ts, ty, hipY);
    K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
    a = K.ankleAt(i, ANK);
  }
  K.th[i] = bt; K.kn[i] = bk; K.hx[i] = bx;
}

function ankleWorld(v, K, hipY, dt) {
  const rx = v.root.position.x, rz = v.root.position.z;
  const yaw = v.sk.rootH, cy = Math.cos(yaw), sy = Math.sin(yaw);
  const aw = v.ankW || (v.ankW = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]);
  const av = v.ankV || (v.ankV = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]);
  for (let i = 0; i < 2; i++) {
    const a = K.ankleAt(i, ANK);
    const x = rx + a.f * cy - a.s * sy, z = rz + a.f * sy + a.s * cy, y = hipY + a.y;
    if (dt > 0 && v.ankInit) { const k = 0.5; av[i].x += ((x - aw[i].x) / dt - av[i].x) * k; av[i].z += ((z - aw[i].z) / dt - av[i].z) * k; av[i].y += ((y - aw[i].y) / dt - av[i].y) * k; }
    aw[i].x = x; aw[i].y = y; aw[i].z = z;
  }
  v.ankInit = true;
}

// Para as tiras de quadros (tools/filmstrip.html): estado de depuração.
export function skillDebug(v) {
  const sk = v.sk;
  if (!sk || !sk.on) return null;
  return { id: sk.id, el: sk.el, T: sk.T, tA: sk.tA, w: sk.w, esp: sk.esp, alt: sk.alt, planted: sk.dbg.planted.slice(), wT: [sk.foot[0].wT, sk.foot[1].wT],
    touch: [sk.foot[0].touch && sk.foot[0].wT > 0.99 ? sk.foot[0].touch.parte : '', sk.foot[1].touch && sk.foot[1].wT > 0.99 ? sk.foot[1].touch.parte : ''], cheio: sk.cheio };
}
export { realT as skillRealT };
