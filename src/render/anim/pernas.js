// As pernas não se atravessam: a última palavra sobre elas, com a pose já montada (view.js).
//
// Cada perna são três cápsulas (a metade de baixo da coxa, a canela e o pé). Quando uma vai entrar na
// outra, as duas se afastam pela menor mudança de juntas que resolve: a que está no ar contorna; a que
// tem o pé no chão (ou na bola) só vira o joelho, sem o pé sair do lugar. Vale para tudo: corrida,
// giro, chute, drible, lateral e comemoração.
//
// De que lado da outra cada parte passa (à frente, atrás, por fora) fica guardado e só muda aos
// poucos: se a passada pedisse para atravessar, a perna dá a volta em vez de saltar para o outro lado.
import { clamp } from '../../sim/util.js';
import { FOOT, IKO, SHIN, THIGH, smooth } from './rig.js';

const RAIO = [0.06, 0.046, 0.04]; // grossura de cada parte (m): coxa, canela, pé
const CEDE = 0.008;   // quanto duas partes encostadas afundam uma na outra (m)
const MACIO = 0.03;   // a que folga elas começam a se afastar (m): chegam a encostar sem tranco
const VOLTA = 11;     // o mais depressa que uma parte dá a volta na outra, encostadas (rad/s)
const CUSTO = [1, 0.7, 1, 1.5]; // o que custa mexer cada junta: coxa, joelho, abertura, giro
const TETO = [0.6, 0.6, 0.5, 0.5]; // e o mais que ela sai de onde a pose a pôs (rad)
const ENTRA = 15, SAI = 9; // o mais depressa que a correção de uma junta cresce e some (rad/s)
const VOLTAS = 6;

// Perna no referencial do quadril (x à frente, y para cima, z para a direita).
// q: coxa, joelho, abertura (hx), giro (hy). pt: meio da coxa, joelho, tornozelo, calcanhar, ponta.
// ex: eixo de cada junta. seg: quanto o pé está preso. pe, am: inclinação do pé e quanto ele segue a canela.
const nova = () => ({ q: new Float64Array(4), pt: new Float64Array(15), ex: new Float64Array(12), J: new Float64Array(12), M: new Float64Array(16), d: new Float64Array(4), g: 1, z: 0, an: 0, am: 0, tp: 0, rw: 0, tl: 0, seg: 0 });
const LG = [nova(), nova()];

function monta(L) {
  const q = L.q, p = L.pt, X = L.ex, a = L.g * q[2], h = L.g * q[3];
  const ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(q[0]), st = Math.sin(q[0]), ch = Math.cos(h), sh = Math.sin(h), ck = Math.cos(q[1]), sk = Math.sin(q[1]);
  const tx = st, ty = -ca * ct, tz = -sa * ct;
  p[0] = tx * THIGH / 2; p[1] = ty * THIGH / 2; p[2] = L.z + tz * THIGH / 2;
  p[3] = tx * THIGH; p[4] = ty * THIGH; p[5] = L.z + tz * THIGH;
  // (x, y, z) da canela (dobrada e girada com a perna) → quadril.
  const poe = (x, y, z, o, k) => {
    const x1 = ch * x + sh * z, z1 = -sh * x + ch * z, X1 = ct * x1 - st * y, Y1 = st * x1 + ct * y;
    p[k] = X1 + p[o]; p[k + 1] = ca * Y1 - sa * z1 + p[o + 1]; p[k + 2] = sa * Y1 + ca * z1 + p[o + 2];
  };
  poe(sk * SHIN, -ck * SHIN, 0, 3, 6);
  const canela = L.tl + q[0] + q[1], w = L.an + (canela - 0.3 - L.an) * L.am, aj = clamp(w + (L.tp - w) * L.rw - canela, -1.2, 0.5) + q[1];
  const cj = Math.cos(aj), sj = Math.sin(aj);
  poe(-0.03 * cj + 0.01 * sj, -0.03 * sj - 0.01 * cj, 0, 6, 9);
  poe(0.17 * cj + 0.02 * sj, 0.17 * sj - 0.02 * cj, 0, 6, 12);
  X[0] = 0; X[1] = -sa; X[2] = ca;                                   // coxa
  X[3] = ct * sh; X[4] = ca * st * sh - sa * ch; X[5] = sa * st * sh + ca * ch; // joelho
  X[6] = L.g; X[7] = 0; X[8] = 0;                                    // abertura
  X[9] = -st * L.g; X[10] = ca * ct * L.g; X[11] = sa * ct * L.g;    // giro
}
// Como o ponto (x, y, z) da parte k anda com cada junta: colunas em o. (O pé fica nivelado: a coxa e
// o joelho só o carregam.)
function anda(L, k, x, y, z, o) {
  const X = L.ex, p = L.pt;
  for (let j = 0; j < 4; j++) {
    const pe = k === 2 && j < 2;
    if (k === 0 && j === 1) { o[3] = o[4] = o[5] = 0; continue; }
    const rx = (pe ? p[6] : x) - (j === 1 ? p[3] : 0), ry = (pe ? p[7] : y) - (j === 1 ? p[4] : 0), rz = (pe ? p[8] : z) - (j === 1 ? p[5] : L.z), i = j * 3;
    o[i] = X[i + 1] * rz - X[i + 2] * ry; o[i + 1] = X[i + 2] * rx - X[i] * rz; o[i + 2] = X[i] * ry - X[i + 1] * rx;
  }
}

// Pontos mais próximos dos segmentos a1a2 (em A) e b1b2 (em B): C fica com os dois e a diferença.
const C = new Float64Array(9);
function perto(A, a1, a2, B, b1, b2) {
  const ux = A[a2] - A[a1], uy = A[a2 + 1] - A[a1 + 1], uz = A[a2 + 2] - A[a1 + 2], vx = B[b2] - B[b1], vy = B[b2 + 1] - B[b1 + 1], vz = B[b2 + 2] - B[b1 + 2];
  const rx = A[a1] - B[b1], ry = A[a1 + 1] - B[b1 + 1], rz = A[a1 + 2] - B[b1 + 2];
  const a = ux * ux + uy * uy + uz * uz, e = vx * vx + vy * vy + vz * vz, f = vx * rx + vy * ry + vz * rz, c = ux * rx + uy * ry + uz * rz, b = ux * vx + uy * vy + uz * vz, den = a * e - b * b;
  let s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
  C[0] = A[a1] + ux * s; C[1] = A[a1 + 1] + uy * s; C[2] = A[a1 + 2] + uz * s;
  C[3] = B[b1] + vx * t; C[4] = B[b1 + 1] + vy * t; C[5] = B[b1 + 2] + vz * t;
  C[6] = C[0] - C[3]; C[7] = C[1] - C[4]; C[8] = C[2] - C[5];
  return Math.hypot(C[6], C[7], C[8]);
}
const DE = [0, 3, 9], ATE = [3, 6, 12]; // onde cada parte começa e acaba em pt

// M·d = g por eliminação (4 × 4, simétrica e positiva).
function resolve(M, g, d) {
  const m = AUX; m.set(M);
  for (let i = 0; i < 4; i++) d[i] = g[i];
  for (let i = 0; i < 4; i++) for (let r = i + 1; r < 4; r++) {
    const f = m[r * 4 + i] / m[i * 4 + i];
    for (let k = i; k < 4; k++) m[r * 4 + k] -= f * m[i * 4 + k];
    d[r] -= f * d[i];
  }
  for (let i = 3; i >= 0; i--) { for (let k = i + 1; k < 4; k++) d[i] -= m[i * 4 + k] * d[k]; d[i] /= m[i * 5]; }
}
const AUX = new Float64Array(16), JC = [new Float64Array(4), new Float64Array(4)], JP = new Float64Array(12), ALVO = new Float64Array(9);

// Peso com que o pé de cada perna está preso (0 livre a 1): no chão, na bola ou batendo nela.
function preso(v, i, y) {
  const p = v.p, kk = v.kk;
  // (No fim do apoio o calcanhar já subiu, mas a ponta segura o pé no lugar.)
  let w = Math.max(smooth(FOOT + 0.035, FOOT + 0.01, y), smooth(0.75, 1, v.reachW[i]), v.plant[i].ar || Math.abs(y - v.feet[i].y) > 0.02 ? 0 : 1);
  if (p.kickT > 0 && kk && kk.on && kk.i === i) w = Math.max(w, Math.exp(-(((kk.el - kk.T) / 0.06) ** 2)));
  const fo = v.sk && v.sk.on && v.sk.foot ? v.sk.foot[i] : null;
  if (fo && fo.touch) w = Math.max(w, clamp(fo.wT ?? 1, 0, 1));
  return w;
}

const TA = { f: 0, s: 0, y: 0 };
export function separaPernas(v, K, dt) {
  if (!K) return;
  const c = K.c, H = v.body.position.y, S = v.sep || (v.sep = { n: new Float64Array(27), d: new Float64Array(8), seg: [0, 0], clock: -1, w: 0 }), novo = !(v.clock - S.clock < 0.1);
  S.clock = v.clock;
  if (novo) S.d.fill(0);
  for (let i = 0; i < 2; i++) {
    const L = LG[i], R = i ? 'R' : 'L';
    L.g = i ? -1 : 1; L.z = i ? 0.1 : -0.1;
    L.q[0] = K.th[i]; L.q[1] = K.kn[i]; L.q[2] = K.hx[i]; L.q[3] = c['hy' + R];
    L.an = c['an' + R]; L.am = clamp(c['am' + R], 0, 1); L.tp = v.touchPit ? v.touchPit[i] : 0.05; L.rw = clamp(v.reachW[i], 0, 1); L.tl = K.tl;
    monta(L);
  }
  // Quanto falta (ou sobra) entre cada par de partes, e por que lado.
  const A = LG[0].pt, B = LG[1].pt, n = S.n;
  let falta = false;
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) {
    const k = x * 3 + y, i = k * 3, r = RAIO[x] + RAIO[y] - CEDE, d = perto(A, DE[x], ATE[x], B, DE[y], ATE[y]);
    let nx = C[6], ny = C[7], nz = C[8];
    if (d > 1e-4) { nx /= d; ny /= d; nz /= d; } else { nx = n[i]; ny = n[i + 1]; nz = n[i + 2]; }
    if (novo || d > 1.6 * r) { n[i] = nx; n[i + 1] = ny; n[i + 2] = nz; } else gira(n, i, nx, ny, nz, (VOLTA + 50 * smooth(r, 1.6 * r, d)) * dt);
    const e = C[6] * n[i] + C[7] * n[i + 1] + C[8] * n[i + 2] - r;
    ALVO[k] = r + (e < MACIO ? MACIO * Math.exp((e - MACIO) / MACIO) : MACIO * Math.exp((MACIO - e) / MACIO));
    if (e < MACIO) falta = true;
  }
  if (!falta && !S.w) return;
  // Para cima, no referencial do quadril.
  const cr = K.cr, sr = K.sr, ct = Math.cos(K.tl), st = Math.sin(K.tl);
  const ux = cr * st + sr * K.sb * ct, uy = cr * ct - sr * K.sb * st, uz = -sr * K.cb;
  const y0 = [0, 1].map((i) => H + LG[i].pt[6] * ux + LG[i].pt[7] * uy + LG[i].pt[8] * uz), P0 = [0, 1].map((i) => { const o = K.ankleAt(i, TA); return [o.f, o.s, o.y]; });
  for (let i = 0; i < 2; i++) LG[i].seg = S.seg[i] = Math.max(preso(v, i, y0[i]), novo ? 0 : S.seg[i] - dt / 0.07); // (e se solta aos poucos)
  for (let it = 0; falta && it < VOLTAS; it++) {
    let pior = 0.0015, px = -1, py = 0;
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) {
      const k = x * 3 + y, i = k * 3; perto(A, DE[x], ATE[x], B, DE[y], ATE[y]);
      const f = ALVO[k] - (C[6] * n[i] + C[7] * n[i + 1] + C[8] * n[i + 2]);
      if (f > pior) { pior = f; px = x; py = y; }
    }
    if (px < 0) break;
    perto(A, DE[px], ATE[px], B, DE[py], ATE[py]);
    const k = (px * 3 + py) * 3; let soma = 0.008;
    for (let i = 0; i < 2; i++) {
      const L = LG[i], o = i * 3, sg = i ? -1 : 1, g = JC[i], M = L.M, J = L.J;
      anda(L, i ? py : px, C[o], C[o + 1], C[o + 2], JP);
      for (let j = 0; j < 4; j++) g[j] = sg * (JP[j * 3] * n[k] + JP[j * 3 + 1] * n[k + 1] + JP[j * 3 + 2] * n[k + 2]);
      // Custo: mexer as juntas, tirar do lugar o pé preso, e baixar ou subir o que está solto.
      anda(L, 1, L.pt[6], L.pt[7], L.pt[8], J);
      const wh = 0.4 + 4000 * L.seg * L.seg, wv = 25 + 4000 * L.seg * L.seg;
      for (let a = 0; a < 4; a++) for (let b = a; b < 4; b++) {
        const ja = a * 3, jb = b * 3, ua = J[ja] * ux + J[ja + 1] * uy + J[ja + 2] * uz, ub = J[jb] * ux + J[jb + 1] * uy + J[jb + 2] * uz;
        M[a * 4 + b] = M[b * 4 + a] = wh * (J[ja] * J[jb] + J[ja + 1] * J[jb + 1] + J[ja + 2] * J[jb + 2]) + (wv - wh) * ua * ub + (a === b ? CUSTO[a] : 0);
      }
      resolve(M, g, L.d);
      for (let j = 0; j < 4; j++) soma += g[j] * L.d[j];
    }
    const l = pior / soma;
    for (let i = 0; i < 2; i++) {
      const L = LG[i], q = L.q, m = Math.min(1, 0.35 / Math.max(1e-6, l * Math.max(Math.abs(L.d[0]), Math.abs(L.d[1]), Math.abs(L.d[2]), Math.abs(L.d[3]))));
      for (let j = 0; j < 4; j++) { const o = j < 1 ? K.th[i] : j < 2 ? K.kn[i] : j < 3 ? K.hx[i] : c[i ? 'hyR' : 'hyL']; q[j] = clamp(q[j] + L.d[j] * l * m, o - TETO[j], o + TETO[j]); }
      q[1] = Math.min(q[1], Math.max(K.kn[i], -0.04));
      monta(L);
    }
  }
  // A correção entra e some aos poucos: nenhuma junta salta por causa dela.
  S.w = 0;
  for (let i = 0; i < 2; i++) {
    const L = LG[i], q = L.q, D = S.d, hk = i ? 'hyR' : 'hyL', h = i * 4;
    const quer = (j, o) => { const a = D[h + j], e = q[j] - o - a, m = (Math.abs(q[j] - o) > Math.abs(a) ? ENTRA : SAI) * dt; D[h + j] = a + clamp(e, -m, m); S.w = Math.max(S.w, Math.abs(D[h + j])); return o + D[h + j]; };
    K.th[i] = quer(0, K.th[i]); K.kn[i] = Math.min(-0.01, quer(1, K.kn[i])); K.hx[i] = quer(2, K.hx[i]); c[hk] = quer(3, c[hk]);
    // O pé preso volta exatamente ao lugar; o solto não desce abaixo do gramado.
    const o = P0[i], a = K.ankleAt(i, TA), w = L.seg, y = Math.max(a.y, Math.min(FOOT - H, o[2]));
    if (w > 0.01 || y > a.y + 0.001) {
      K.exact(i, a.f + (o[0] - a.f) * w, a.s + (o[1] - a.s) * w, H + y + (o[2] - y) * w, H);
      K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
    }
  }
}

// Vira n[i..i+2] até (x, y, z), no máximo de ang rad. Do lado oposto, vai pela frente ou por trás (e não por cima).
function gira(n, i, x, y, z, ang) {
  const a = n[i], b = n[i + 1], c = n[i + 2], co = clamp(a * x + b * y + c * z, -1, 1), an = Math.acos(co);
  if (an <= ang) { n[i] = x; n[i + 1] = y; n[i + 2] = z; return; }
  // Direção da volta: a parte do alvo perpendicular a onde está.
  let tx = x - co * a, ty = y - co * b, tz = z - co * c, l = Math.hypot(tx, ty, tz);
  if (co < 0 && l < 0.35) { const f = (Math.abs(a) > 0.2 ? a : x) >= 0 ? 0.35 : -0.35; tx += f * (1 - a * a); ty -= f * a * b; tz -= f * a * c; l = Math.hypot(tx, ty, tz) || 1; }
  const s = Math.sin(ang) / l, q = Math.cos(ang);
  n[i] = a * q + tx * s; n[i + 1] = b * q + ty * s; n[i + 2] = c * q + tz * s;
  const m = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= m; n[i + 1] /= m; n[i + 2] /= m;
}
