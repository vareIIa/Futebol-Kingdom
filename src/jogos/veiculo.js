// Física de um veículo de quatro rodas no plano: pneu que agarra até um ponto e depois
// escorrega, peso que vai para a frente na freada e para trás na arrancada, e motor de
// potência fixa. Conta pura, em passo fixo: serve ao kart e ao carro da autoescola.
//
//   const v = new Veiculo(KART);
//   v.volante = -1..1; v.gas = 0..1; v.freio = 0..1;
//   v.passo(dt, chao)      chao: { mu, mude, arrasto } sob os pneus (1, 1, 0 = asfalto seco)
//
// Unidades: metro, segundo, radiano. O rumo (yaw) é o mesmo `facing` dos jogadores: a frente é
// (cos, sin) em (x, z) e a direita é (-sin, cos). u anda para a frente, v escorrega para a
// direita, r gira para a direita.
import { Math } from '../core/mat.js';

const G = 9.81;
const lim = (v, a, b) => (v < a ? a : v > b ? b : v);
const macio = (a, b, v) => { const t = lim((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// a, b: do centro de massa ao eixo da frente e ao de trás · h: altura dele · giro: inércia em
// torno do eixo vertical · mu: aderência da frente e de trás · pico: ângulo em que o pneu mais
// segura · trava: quanto o volante vira a roda · freio: fração do peso, e quanto dela vai atrás
export const KART = {
  massa: 165, a: 0.60, b: 0.47, h: 0.24, giro: 34, bitola: 1.02, mu: [1.2, 1.3], pico: 0.135, queda: 1.34,
  potencia: 5200, empurra: 620, arrasto: 0.62, rola: 62, freia: 0.86, atras: 0.62, re: 2.4, trava: 0.52, ajuda: 0.62, solta: [5.2, 8.5],
};

export class Veiculo {
  constructor(tipo) {
    this.T = tipo; this.L = tipo.a + tipo.b;
    this.volante = this.gas = this.freio = 0;
    this.poe(0, 0, 0);
  }

  // Parado num ponto, virado para um rumo.
  poe(x, z, yaw) {
    Object.assign(this, { x, z, yaw, px: x, pz: z, pyaw: yaw, u: 0, v: 0, r: 0, d: 0, ax: 0, ay: 0, af: 0, ar: 0, gira: 0, trava: 0, vol: 0, roda: 0, tras: 0 });
  }

  get vel() { return Math.hypot(this.u, this.v); }
  // Quanto as rodas estão escorregando (0 agarrado, 1 solto).
  get derrapa() { return this.vel < 2 ? 0 : Math.max(macio(1.15, 2.6, Math.abs(this.af) / this.T.pico), macio(1.15, 2.6, Math.abs(this.ar) / this.T.pico), this.trava * 0.8, this.gira); }

  // Volante no batente leva a roda até onde o pneu mais segura na velocidade de agora, e não
  // além: com a tecla ou o analógico no fim o kart faz a curva que dá, sem ficar de lado.
  batente(u = this.u) { const T = this.T; return Math.min(T.trava, T.pico * 1.12 + (this.L * T.mu[0] * G) / Math.max(1, u * u)); }

  passo(dt, chao) {
    const T = this.T, m = T.massa, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.px = this.x; this.pz = this.z; this.pyaw = this.yaw;
    // O volante tem peso: vira num ritmo e volta ao centro mais depressa.
    const alvo = lim(this.volante, -1, 1), ritmo = Math.abs(alvo) < Math.abs(this.vol) || alvo * this.vol < 0 ? T.solta[1] : T.solta[0];
    this.vol += lim(alvo - this.vol, -ritmo * dt, ritmo * dt);
    const au = Math.abs(this.u), um = Math.max(au, 3), sinal = this.u < -0.1 ? -1 : 1;
    // O cáster do kart puxa a roda para onde ele escorrega: metade do contraesterço vem de graça.
    const foge = sinal > 0 && au > 2 ? Math.atan2(this.v + T.a * this.r, um) : 0;
    this.d = lim(this.vol * this.batente(au) + foge * T.ajuda, -T.trava, T.trava);

    // Peso em cada eixo, com a transferência da freada e da arrancada.
    const passa = lim((m * this.ax * T.h) / this.L, -m * G * 0.3, m * G * 0.3), Ff = Math.max(m * G * 0.1, (m * G * T.b) / this.L - passa), Fr = Math.max(m * G * 0.1, (m * G * T.a) / this.L + passa);
    const mf = T.mu[0] * chao.mu * Ff, mr = T.mu[1] * chao.mu * Fr;

    // Ao longo: motor atrás, freio nos dois eixos, ar e rolamento.
    let puxa = this.gas * Math.min(T.empurra, T.potencia / Math.max(1, au)), fF = 0, fR = 0;
    if (this.freio > 0) {
      if (this.u > 0.4) { const F = this.freio * T.freia * m * G; fF = F * (1 - T.atras); fR = F * T.atras; }
      else puxa = this.u > -T.re ? -this.freio * T.empurra * 0.8 : 0; // parado, o freio vira ré
    }
    this.trava = this.freio > 0 && fR > mr * 1.02 ? macio(1.02, 1.5, fR / mr) : 0;
    fF = Math.min(fF, mf); fR = Math.min(fR, mr);
    this.gira = puxa > mr ? macio(1, 1.6, puxa / mr) : 0;
    const xr = lim(puxa - fR * sinal, -mr, mr), xf = -fF * sinal;
    // Rodando sem gás o motor segura um pouco. O chão fofo segura conforme a velocidade: freia
    // quem entra correndo, mas deixa sair quem parou nele.
    const segura = (T.rola + (this.gas < 0.05 && puxa >= 0 ? 70 : 0) + chao.arrasto * m * (0.25 + 0.75 * macio(1.5, 8, au))) * Math.sign(this.u) * Math.min(1, au / 0.6) + T.arrasto * this.u * au;

    // De lado: a força nasce do ângulo entre a roda e o caminho dela, e divide a borracha com
    // a de frear ou puxar. (Quase parado o ângulo encolhe junto com a velocidade: roda virada não freia.)
    this.af = Math.atan2(this.v + T.a * this.r, um) - this.d * sinal * (au / um); this.ar = Math.atan2(this.v - T.b * this.r, um);
    const curva = (al) => Math.sin(T.queda * Math.atan((al / T.pico) * Math.tan(Math.PI / 2 / T.queda)));
    const sobra = (F, M) => { const q = F / M; return Math.sqrt(Math.max(0.12, 1 - q * q)); };
    const yf = -mf * curva(this.af) * sobra(xf, mf), yr = -mr * curva(this.ar) * sobra(xr, mr), cd = Math.cos(this.d), sd = Math.sin(this.d);

    const fx = xr + xf * cd - yf * sd - segura, fy = yf * cd + xf * sd + yr;
    this.ax += (fx / m - this.ax) * Math.min(1, dt * 14); this.ay = fy / m;
    this.u += (fx / m + this.v * this.r) * dt; this.v += (fy / m - this.u * this.r) * dt;
    this.r += ((T.a * (yf * cd + xf * sd) - T.b * yr) / T.giro) * dt;
    // Devagar quase não há escorregão: vale a geometria das rodas.
    const k = macio(1.2, 4, au);
    if (k < 1) { const e = (1 - k) * Math.min(1, dt * 30), rg = (this.u * Math.tan(this.d)) / this.L; this.r += (rg - this.r) * e; this.v += (rg * T.b - this.v) * e; }
    if (!this.gas && !this.freio && au < 0.15) this.u *= Math.max(0, 1 - 8 * dt);

    this.x += (this.u * c - this.v * s) * dt; this.z += (this.u * s + this.v * c) * dt; this.yaw += this.r * dt;
    // Rodas desenhadas: a de trás patina na arrancada e para na freada travada.
    this.roda += this.u * dt; this.tras += (this.u * (1 - this.trava) + this.gira * 9) * dt;
  }

  // Empurrão num ponto (referencial do mundo): j em N·s, braço do centro até o ponto.
  bate(jx, jz, bx, bz, giro = 1) {
    const T = this.T, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.u += (jx * c + jz * s) / T.massa; this.v += (-jx * s + jz * c) / T.massa;
    this.r += (giro * (bx * jz - bz * jx)) / T.giro;
  }
  // Velocidade de um ponto do veículo no mundo.
  em(bx, bz) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.u * c - this.v * s - this.r * bz, this.u * s + this.v * c + this.r * bx]; }
}
