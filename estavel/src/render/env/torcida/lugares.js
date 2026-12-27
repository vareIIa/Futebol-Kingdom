// Onde cada lugar da arquibancada fica. As medidas vêm de STAND e CORNERS (common.js); o
// concreto (stadium.js) usa os mesmos blocos, então cadeira, escada e degrau sempre batem.
import { HL, HW, STAND, CORNERS, rng } from '../common.js';

// Blocos: c = meio da beira da frente, ry = para onde o bloco olha, len = comprimento.
const lado = HL * 2 + 24, fim = HW * 2 + 14;
export const BLOCOS = [
  { id: 'fundo', x: 0, z: -HW - STAND.gapSide, ry: 0, len: lado, rows: STAND.rowsFar },
  { id: 'camera', x: 0, z: HW + STAND.gapSide, ry: Math.PI, len: lado, rows: STAND.rowsNear },
  ...[-1, 1].map((s) => ({ id: s < 0 ? 'golE' : 'golD', x: s * (HL + STAND.gapEnd), z: 0, ry: -s * Math.PI / 2, len: fim, rows: STAND.rowsEnd })),
  ...CORNERS.map((c) => ({ id: 'canto', x: c.x, z: c.z, ry: c.ry, len: 2 * c.rows * STAND.rowDepth + 4, rows: c.rows, canto: c })),
];
export const pisoDe = (r) => STAND.baseH + r * STAND.rowRise;   // altura do degrau r
export const paraMundo = (b, u, d) => { const c = Math.cos(b.ry), s = Math.sin(b.ry); return [b.x + u * c - d * s, b.z - u * s - d * c]; };
const ESCADA = 1.3; // largura da escada (m)

// Escadas de cada bloco (posição ao longo da fileira) e túneis de acesso [u, primeira fileira].
export function acessos(b) {
  if (b.canto) return { escadas: [0], tuneis: [] };
  const n = Math.round(b.len / 13), escadas = Array.from({ length: n - 1 }, (_, i) => -b.len / 2 + ((i + 1) * b.len) / n);
  return { escadas, tuneis: escadas.filter((_, i) => i % 2 === (n % 4 ? 0 : 1)).map((u) => [u, Math.min(7, b.rows - 9)]).filter(([, r]) => r > 2) };
}
export const TUNEL = { w: 2.6, rows: 5 };

// Lista de lugares: { x, y, z, ry, fan (0 | 1), r, org (torcida organizada), vazio }.
export function lugares() {
  const R = rng(42), L = [];
  for (const b of BLOCOS) {
    const { escadas, tuneis } = acessos(b), W = b.len - 2;
    for (let r = 0; r < b.rows; r++) {
      const d = (r + 0.56) * STAND.rowDepth, meia = b.canto ? d + 0.4 : W / 2, n = Math.floor((2 * meia) / STAND.seat);
      for (let i = 0; i < n; i++) {
        const u = -meia + (i + 0.5) * STAND.seat; if (escadas.some((e) => Math.abs(u - e) < ESCADA / 2 + STAND.seat * 0.5)) continue;
        if (tuneis.some(([e, t]) => Math.abs(u - e) < TUNEL.w / 2 + 0.35 && r >= t && r < t + TUNEL.rows)) continue;
        const [x, z] = paraMundo(b, u, d), gol = b.id === 'golE' || b.id === 'golD';
        // Nas laterais as torcidas se misturam no meio; atrás de cada gol fica uma só.
        const fan = gol ? (b.x < 0 ? 0 : 1) : b.canto ? (b.canto.sx < 0 ? 0 : 1) : R() < 1 / (1 + Math.exp(-x / 12)) ? 1 : 0;
        const org = gol && Math.abs(u) < 15 && r < 11, cheio = 0.93 - 0.2 * Math.max(0, r / b.rows - 0.55) * 2;
        L.push({ x, y: pisoDe(r), z, ry: b.ry, fan, r, org, vazio: !org && R() > cheio });
      }
    }
  }
  return L;
}
export const LARGURA_ESCADA = ESCADA;
