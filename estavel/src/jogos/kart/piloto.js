// Quem dirige os outros karts. Usa o mesmo volante, gás e freio do jogador, na mesma física:
// não atravessa curva nem ganha velocidade do nada. Segue a linha de corrida, freia onde ela
// manda, sai da linha para ultrapassar e às vezes erra.
//
//   ritmo    0.80 a 1.05: quanto do pneu ele usa
//   coragem  0 a 1: a que distância arrisca passar, e quanto fecha a porta
//   mao      0 a 1: capricho; pouco capricho erra mais o ponto de freada
import { Math } from '../../core/mat.js';
import { rng } from '../../render/env/common.js';
import { entre, giro } from './pista.js';

const lim = (v, a, b) => (v < a ? a : v > b ? b : v);

// Que ritmo fecha a volta num tempo (s): medido volta a volta em tools/jogos.html.
const VOLTAS = [[37.9, 1.05], [38.2, 1], [38.9, 0.95], [39.8, 0.9], [40.8, 0.85], [41.95, 0.8], [43.2, 0.75], [44.6, 0.7], [46.2, 0.65], [48, 0.6], [50, 0.55], [52.3, 0.5]];
export function ritmoDe(t) {
  const i = lim(VOLTAS.findIndex(([v]) => v >= t), 1, VOLTAS.length - 1), [a, x] = VOLTAS[i - 1], [b, y] = VOLTAS[i];
  return x + (y - x) * lim((t - a) / (b - a), 0, 1);
}

export class Piloto {
  constructor(P, { ritmo = 0.95, coragem = 0.5, mao = 0.7, seed = 1 } = {}) {
    Object.assign(this, { P, ritmo, coragem, mao, r: rng(seed) });
    this.lado = 0; this.quer = 0; this.erro = 0; this.erroT = 3 + this.r() * 8; this.preso = 0; this.susto = 0;
    this.jeito = (this.r() - 0.5) * 0.5; // cada um corre um pouco fora da linha dos outros
  }

  // k: o kart dele ({ v: Veiculo, s, n, i }) · outros: todos · puxao: ajuste de ritmo da corrida
  dirige(k, outros, dt, puxao = 1) {
    const { P } = this, v = k.v, u = Math.max(0, v.u), L = P.L;
    // Erro: de vez em quando freia tarde ou abre demais.
    if ((this.erroT -= dt) <= 0) { const falha = this.r() > this.mao * 0.75 + 0.2; this.erro = falha ? 0.5 + this.r() * 0.6 : 0; this.erroT = falha ? 0.7 + this.r() * 0.5 : 5 + this.r() * 9; }

    // ---------- tráfego ----------
    let segue = 99, quer = this.jeito;
    const frente = 5 + u * 0.55;
    for (const o of outros) {
      if (o === k || o.fora) continue;
      let ds = o.s - k.s; ds -= L * Math.round(ds / L);
      if (ds < -2.6 || ds > frente) continue;
      const dn = o.n - k.n, junto = Math.abs(dn) < 1.5, chega = v.u - o.v.u;
      if (ds > 1.2) {
        // Vai passar pelo lado em que sobra pista e que serve para a próxima curva.
        if (chega > -1.2 + (1 - this.coragem)) {
          const w = entre(P, P.w, o.s) - 0.85, dir = w - o.n, esq = o.n + w, curva = entre(P, P.k, k.s + 14), lado = (dir + curva * 26) > (esq - curva * 26) ? 1 : -1, cabe = lado > 0 ? dir : esq;
          if (cabe > 1.55) { const alvo = o.n + lado * 1.75 - entre(P, P.linha, o.s); if (Math.abs(alvo) > Math.abs(quer) || Math.sign(alvo) !== Math.sign(quer)) quer = alvo; }
          else if (junto) segue = Math.min(segue, o.v.u + (ds - 2.3) * 1.4);
        }
        if (junto && ds < 2.6 + Math.max(0, chega) * 0.32) segue = Math.min(segue, o.v.u + (ds - 2.2) * 1.2);
      } else if (Math.abs(dn) < 2.1) quer = lim(k.n - Math.sign(dn || 1) * 0.5 - entre(P, P.linha, k.s), -2, 2); // lado a lado: dá espaço
    }
    this.quer = quer; this.lado += lim(quer - this.lado, -2.6 * dt, 2.6 * dt);

    // ---------- volante ----------
    const olha = 2.6 + u * 0.36, sa = k.s + olha, w = entre(P, P.w, sa) - 0.75;
    const n = lim(entre(P, P.linha, sa) + this.lado * (1 - Math.min(0.6, Math.abs(entre(P, P.kl, sa)) * 6)) + this.erro * 0.8 * Math.sign(-entre(P, P.k, sa) || 1), -w, w);
    const tx = entre(P, P.tx, sa), tz = entre(P, P.tz, sa), x = entre(P, P.x, sa) - tz * n, z = entre(P, P.z, sa) + tx * n;
    const dx = x - v.x, dz = z - v.z, d = Math.hypot(dx, dz), e = giro(Math.atan2(dz, dx) - v.yaw), alvo = Math.atan((2 * v.L * Math.sin(e)) / Math.max(1.5, d));
    v.volante = lim((alvo * (1 + 0.012 * u) - v.r * 0.012) / Math.max(0.05, v.batente()) * 1.55, -1, 1);

    // ---------- gás e freio ----------
    const g = this.ritmo * puxao, vt = (s) => entre(P, P.vl, s) * Math.sqrt(g);
    // Olha a velocidade um pouco adiante: o kart demora a responder.
    let vai = Math.min(vt(k.s + u * 0.10), vt(k.s + u * 0.22) + 0.6) + this.erro * 1.1;
    const solto = Math.max(0, Math.abs(v.ar) - v.T.pico * 1.15); vai = Math.min(vai, segue);
    const falta = vai - v.u;
    v.gas = falta > 0 ? lim(0.35 + falta * 1.6, 0, 1) * (1 - lim(solto * 5, 0, 0.9)) : falta > -0.35 ? 0.25 : 0; v.freio = falta < -0.35 ? lim((-falta - 0.2) * 0.62, 0, 1) : 0;

    // Parado contra a barreira: dá ré e volta.
    if (v.vel < 1.1 && !k.espera) { this.preso += dt; if (this.preso > 1.2) this.susto = 0.9; } else this.preso = Math.max(0, this.preso - dt);
    if (this.susto > 0) { this.susto -= dt; v.gas = 0; v.freio = 1; v.volante *= -1; if (this.susto <= 0) this.preso = 0; }
  }
}
