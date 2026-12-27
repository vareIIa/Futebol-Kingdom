// Calça comprida de rua: o corte do calção (calcao.js) descendo até o tornozelo, uma metade por
// perna. Não é pano solto: as rugas do joelho e do tornozelo são da malha.
import { clamp, g1, lerp, range, smooth } from '../geo.js';
import { corte, pesosCalcao } from '../calcao.js';
import { legWeights } from '../perna.js';
import { pele, retalho } from './cima.js';
import { RUA, recuo, vCalca } from './moldes.js';

const EIXO = 0.102, X0 = 0.003, CINTURA = 1.045; // os da perna em calcao.js

// Quanto o pano sai do corte em (u, altura): dobras que dão a volta tortas.
function amassa(B, s, u, y) {
  const d = 0.93 - y, a = 2 * Math.PI * (s < 0 ? 0.5 - u : u), frente = Math.sin(a), fim = B.punho || B.barra;
  let o = 0;
  // Tornozelo: a calça descansa no tênis e empilha.
  const t = smooth(fim - 0.20, fim - 0.05, d) * smooth(fim + 0.004, fim - 0.022, d);
  o += B.ruga * t * (Math.sin(d * 150 + 2.6 * Math.sin(a + s) + 1.1 * Math.sin(2 * a + 1)) * (0.55 + 0.45 * Math.sin(a * 2 + d * 31 + s)) + 0.25);
  // Atrás do joelho, dobras curtas; na frente, só um bojo.
  o += B.ruga * 0.8 * g1(d - 0.455, 0.055) * smooth(0.25, -0.7, frente) * Math.sin(d * 230 + 1.2 * Math.cos(a));
  o += 0.0025 * g1(d - 0.43, 0.05) * smooth(0.3, 0.9, frente);
  // Virilha: pregas em leque, da costura para o lado.
  o += B.ruga * 0.6 * g1(d - 0.15, 0.05) * smooth(0.0, 0.7, frente) * Math.sin(d * 150 + 5 * Math.cos(a));
  if (B.vinco) o += B.vinco * (g1(Math.abs(Math.sin(a)) - 1, 0.012) + 0.4 * g1(Math.abs(Math.sin(a)) - 1, 0.05)) * smooth(0.04, 0.16, d);
  return o;
}

// A superfície da calça do lado s, para o que vai costurado nela.
function naPerna(C, F, s) {
  const o = [0, 0, 0], wPe = legWeights(s);
  const ponto = (u, y) => { F.ponto(u, y, 0, o, 0, s); const e = amassa(C.baixo, s, u, y), dx = o[0] - X0, dz = o[2] - EIXO * s, l = Math.hypot(dx, dz) || 1, m = y > 0.80 ? smooth(0, 0.03, Math.abs(o[2])) : 1; return [o[0] + dx / l * e * m, o[1], o[2] + dz / l * e * m]; };
  return pele(ponto, EIXO * s, vCalca, (k, u, x, y, z) => { const d = 0.93 - y; return d < 0.2 ? pesosCalcao(x, y, z, s) : wPe(d); });
}

export function* calcaRua(g, C) {
  const F = corte(C), B = C.baixo, N = 40;
  for (const s of [-1, 1]) {
    const S = naPerna(C, F, s), rect = s < 0 ? RUA.shortsL : RUA.shortsR, rings = [];
    // Barra: um dedo mais alta no peito do pé.
    const sobe = (u, d) => 0.011 * Math.max(0, Math.sin(2 * Math.PI * u)) * smooth(B.barra - 0.09, B.barra, d) * (B.punho ? 0 : 1);
    const anel = (d, ins) => { const p = new Float32Array((N + 1) * 3); for (let k = 0; k <= N; k++) { const u = k / N, q = S.ponto(u, 0.93 - d + sobe(u, d)), l = Math.hypot(q[0] - X0, q[2] - EIXO * s) || 1; p[k * 3] = q[0] - (q[0] - X0) / l * ins; p[k * 3 + 1] = q[1]; p[k * 3 + 2] = q[2] - (q[2] - EIXO * s) / l * ins; } return p; };
    const cls = (d) => (d < 0.3 ? (s < 0 ? 2 : 3) : d > 0.47 && d < 0.8 ? (s < 0 ? 4 : 5) : 0);
    const alto = C.cima.barra(0), ao = (x, y, z) => 1 - 0.34 * smooth(alto - 0.07, alto + 0.01, y) - 0.30 * smooth(0.045, 0.0, Math.abs(z)) * smooth(0.90, 0.80, y) * smooth(0.60, 0.74, y) - 0.14 * clamp(-(z - s * 0.1) * s / 0.07, 0, 1) * smooth(0.45, 0.75, y);
    const w = S.w, fundo = recuo(C.cima);
    rings.push({ p: anel(B.barra - 0.030, 0.006), v: 0.8, rect: RUA.innerS, w, ao: 0.35 }, { p: anel(B.barra, 0.0035), v: 0, rect: RUA.innerS, w, ao: 0.6 });
    const pinta = (p) => Array.from({ length: N + 1 }, (_, k) => vCalca(p[k * 3 + 1]));
    const boca = anel(B.barra, 0.0035); rings.push({ p: boca, vs: pinta(boca), rect, w, brk: true, cls: 0, ao });
    const ds = [...range(B.barra, 0.62, 34), ...range(0.62, 0.36, 24).slice(1), ...range(0.36, 0.93 - CINTURA, 30).slice(1)];
    for (const [i, d] of ds.entries()) { if (i % 16 === 15) yield; const p = anel(d, 0); rings.push({ p, vs: pinta(p), rect, w, cls: cls(d), ao, fundo }); }
    g.tube(rings, N);
    // Cargo: bolso sanfonado do lado de fora da coxa, com tampa.
    if (C.L.rua.baixo === 'cargo') {
      const u0 = s < 0 ? 0.5 : 0, uv = (a, b) => [a, b], em = (h0, h1, la) => (a, b) => [u0 + (a - 0.5) * la * s, 0.93 - lerp(h0, h1, b)];
      retalho(g, S, 9, 10, em(0.520, 0.352, 0.235), (a, b) => 0.008 + 0.006 * Math.sin(Math.PI * b) * Math.sin(Math.PI * a), RUA.bolso, (a, b) => uv(a, b * 0.68));
      retalho(g, S, 9, 4, em(0.396, 0.338, 0.250), (a, b) => 0.0175 - 0.012 * b, RUA.bolso, (a, b) => uv(a, 0.70 + 0.30 * b));
    }
    yield;
  }
}
