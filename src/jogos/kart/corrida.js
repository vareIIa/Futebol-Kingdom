// Uma corrida ou uma tentativa de recorde: largada, voltas, posições, pancadas e bandeirada.
// Conta pura, em passo fixo. A cena (cena.js) e o placar só leem.
//
//   const C = new Corrida({ modo: 'corrida' | 'recorde', voltas, pilotos: [{ nome, ritmo, vaga, ... }], seed });
//   C.passo(dt, { volante, gas, freio })    um passo: o comando é do kart 0
//   C.fase       'grade' (luzes) → 'valendo' → 'fim'
//   C.karts[i]   { v: Veiculo, s, n, volta, tempo, melhor, voltas: [], pos, fim }
//   C.sinais     o que aconteceu neste passo, para som e câmera; quem lê esvazia
import { KART, Veiculo } from '../veiculo.js';
import { LARGADA, entre, giro, lugar, onde, pista } from './pista.js';
import { Piloto } from './piloto.js';

export const DT = 1 / 120;
const G = 9.81, RAIO = 0.62, MEIO = 0.4; // o kart nas pancadas: dois discos, um na frente e um atrás
const lim = (v, a, b) => (v < a ? a : v > b ? b : v);
const CHAO = { asfalto: { mu: 1, arrasto: 0 }, zebra: { mu: 0.93, arrasto: 0.35 }, grama: { mu: 0.56, arrasto: 3.1 } };

export class Corrida {
  constructor({ modo = 'corrida', voltas = 3, pilotos = [], seed = 1 } = {}) {
    const P = this.P = pista();
    Object.assign(this, { modo, voltas, t: 0, fase: 'grade', luz: 0, conta: modo === 'corrida' ? 4.2 : 0, sinais: [], grava: [], passos: 0 });
    this.karts = pilotos.map((p, i) => this.kart(p, i, pilotos.length, seed));
    this.ordem = this.karts.slice().sort((a, b) => a.pos - b.pos);
    if (modo === 'recorde') { this.fase = 'valendo'; }
  }

  kart(p, i, total, seed) {
    const { P } = this, v = new Veiculo(KART), k = { id: i, nome: p.nome, p, v, i: 0, s: 0, n: 0, m: 0, volta: 0, t0: 0, melhor: 0, voltas: [], parciais: [], pos: (p.vaga ?? i) + 1, fim: 0, espera: 0, vacuo: 0, chao: 'asfalto', treme: 0, batida: 0, reto: 1 };
    // Grade: duas filas desencontradas atrás da linha (vaga 0 é a pole). No recorde, parado na
    // última curva: a reta embala antes de o tempo começar.
    const vaga = p.vaga ?? i, recorde = this.modo === 'recorde', atras = recorde ? 74 : 5 + vaga * 4.4, lado = recorde ? entre(P, P.linha, LARGADA - atras) : (vaga % 2 ? 1 : -1) * 1.75, o = lugar(P, LARGADA - atras, lado);
    v.poe(o.x, o.z, o.yaw);
    k.m = -atras; k.i = Math.round(((LARGADA - atras + P.L) % P.L) / P.ds) % P.n; Object.assign(k, onde(P, v.x, v.z, k.i, {}));
    if (i) k.auto = new Piloto(P, { ...p, seed: seed * 31 + i * 7 });
    else if (p.ritmo) k.auto = new Piloto(P, { ...p, seed });
    return k;
  }

  passo(dt, cmd) {
    this.t += dt; this.passos++;
    if (this.fase === 'grade') {
      this.conta -= dt; const luz = this.conta < 3.2 ? Math.min(3, 1 + Math.floor((3.2 - this.conta) / 1)) : 0;
      if (this.conta <= 0) { this.fase = 'valendo'; this.t = 0; this.luz = 4; this.sinal('verde'); } else if (luz !== this.luz) { this.luz = luz; this.sinal('luz', luz); }
    }
    for (const k of this.karts) this.anda(k, dt, cmd);
    for (let a = 0; a < this.karts.length; a++) for (let b = a + 1; b < this.karts.length; b++) this.encosta(this.karts[a], this.karts[b]);
    for (const k of this.karts) this.mede(k, dt);
    this.ordem.sort((a, b) => (a.fim && b.fim ? a.fim - b.fim : a.fim ? -1 : b.fim ? 1 : b.m - a.m)); this.ordem.forEach((k, i) => { k.pos = i + 1; });
    if (this.modo === 'recorde' && this.passos % 8 === 0) { const k = this.karts[0]; if (k.volta > 0) this.grava.push(k.v.x, k.v.z, k.v.yaw); }
  }

  sinal(tipo, k = 0, id = 0, extra = null) { this.sinais.push({ tipo, k, id, extra }); }

  anda(k, dt, cmd) {
    const { v } = k, { P } = this, preso = this.fase === 'grade';
    // Vácuo: colado atrás de outro, o ar pesa menos.
    let vac = 0; if (v.u > 8) for (const o of this.karts) { if (o === k) continue; let ds = o.s - k.s; ds -= P.L * Math.round(ds / P.L); if (ds > 1.5 && ds < 9 && Math.abs(o.n - k.n) < 1.1) vac = Math.max(vac, 1 - (ds - 1.5) / 7.5); }
    k.vacuo += (vac - k.vacuo) * Math.min(1, dt * 4); k.espera = preso;
    if (k.auto && (k.id || k.fim || !cmd)) k.auto.dirige(k, this.karts, dt, k.id ? this.elastico(k) : 1);
    else { v.volante = cmd.volante; v.gas = cmd.gas; v.freio = cmd.freio; }
    if (k.fim) { v.gas = Math.min(v.gas, v.u > 9 ? 0 : 0.4); if (v.u > 11) v.freio = Math.max(v.freio, 0.25); } // depois da bandeira, volta devagar
    if (preso) { v.acelera = v.gas; v.gas = 0; v.freio = 0; v.u = v.v = v.r = 0; } else v.acelera = v.gas;

    // O chão de cada roda: na beira, uma metade agarra e a outra não.
    const w = entre(P, P.w, k.s), za = P.zebra[0][k.i], zb = P.zebra[1][k.i], meia = v.T.bitola / 2;
    let mu = 0, arr = 0, pior = 0; for (const l of [-meia, meia]) { const n = Math.abs(k.n + l), z = k.n + l < 0 ? za : zb, c = n < w ? CHAO.asfalto : z && n < w + 0.85 ? CHAO.zebra : CHAO.grama; mu += c.mu / 2; arr += c.arrasto / 2; pior = Math.max(pior, c === CHAO.grama ? 2 : c === CHAO.zebra ? 1 : 0); }
    k.chao = ['asfalto', 'zebra', 'grama'][pior]; k.treme = pior * Math.min(1, v.vel / 12);
    const arr0 = v.T.arrasto; CH.mu = mu; CH.arrasto = arr;
    if (k.vacuo > 0.02) v.T = { ...v.T, arrasto: arr0 * (1 - 0.42 * k.vacuo) };
    v.passo(dt, CH); if (k.vacuo > 0.02) v.T = KART;
    this.parede(k);
  }

  // Quem ficou longe do jogador anda um pouco mais; quem sumiu na frente, um pouco menos.
  elastico(k) { const eu = this.karts[0]; if (eu.fim || this.modo !== 'corrida') return 1; const d = eu.m - k.m; return 1 + lim(d / 420, -0.045, 0.05); }

  // Barreira: empurra de volta, tira velocidade e vira o kart para o rumo dela.
  parede(k) {
    const { v } = k, { P } = this, c = Math.cos(v.yaw), s = Math.sin(v.yaw); let forte = 0, onde_ = null;
    for (const f of [MEIO, -MEIO]) {
      const bx = c * f, bz = s * f, q = onde(P, v.x + bx, v.z + bz, k.i, Q), a = entre(P, P.me, q.s), b = entre(P, P.md, q.s), fora = q.n > b - RAIO ? q.n - (b - RAIO) : q.n < -(a - RAIO) ? q.n + (a - RAIO) : 0;
      if (!fora) continue;
      // De bico na barreira e acelerando, ele desliza até apontar para a frente da pista.
      if (f > 0 && v.gas > 0.2 && v.vel < 4) { const e = giro(Math.atan2(P.tz[q.i], P.tx[q.i]) - v.yaw); if (Math.abs(e) > 0.12) v.yaw += Math.sign(e) * Math.min(3.2 * v.gas * DT, Math.abs(e)); }
      const lado = Math.sign(fora), nx = P.tz[q.i] * lado, nz = -P.tx[q.i] * lado; // aponta para dentro da pista
      v.x += nx * Math.abs(fora); v.z += nz * Math.abs(fora);
      const [vx, vz] = v.em(bx, bz), vn = vx * nx + vz * nz; if (vn >= 0) continue;
      const tx = -nz, tz = nx, vt = vx * tx + vz * tz, j = -vn * 1.28 * v.T.massa * 0.72, at = lim(-vt * v.T.massa * 0.4, -j * 0.26, j * 0.26);
      v.bate(nx * j + tx * at, nz * j + tz * at, bx, bz, 0.42); if (-vn > forte) { forte = -vn; onde_ = [v.x + bx - nx * RAIO, v.z + bz - nz * RAIO]; }
    }
    if (forte > 1.2 && this.t - k.batida > 0.18) { k.batida = this.t; this.sinal('barreira', lim(forte / 9, 0.1, 1), k.id, onde_); }
  }

  encosta(A, B) {
    const a = A.v, b = B.v, dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 5.5) return;
    const ca = Math.cos(a.yaw), sa = Math.sin(a.yaw), cb = Math.cos(b.yaw), sb = Math.sin(b.yaw); let forte = 0, px = 0, pz = 0;
    for (const f of [MEIO, -MEIO]) for (const g of [MEIO, -MEIO]) {
      const ax = ca * f, az = sa * f, bx = cb * g, bz = sb * g, x = b.x + bx - a.x - ax, z = b.z + bz - a.z - az, d = Math.hypot(x, z), e = RAIO * 2 - d; if (e <= 0 || d < 1e-4) continue;
      const nx = x / d, nz = z / d; a.x -= nx * e * 0.5; a.z -= nz * e * 0.5; b.x += nx * e * 0.5; b.z += nz * e * 0.5;
      const va = a.em(ax, az), vb = b.em(bx, bz), vn = (vb[0] - va[0]) * nx + (vb[1] - va[1]) * nz; if (vn >= 0) continue;
      const j = -vn * 1.22 * KART.massa * 0.38; // (pouco giro: encostar roda com roda não faz ninguém rodar)
      a.bate(-nx * j, -nz * j, ax, az, 0.22); b.bate(nx * j, nz * j, bx, bz, 0.22); if (-vn > forte) { forte = -vn; px = a.x + ax + nx * RAIO; pz = a.z + az + nz * RAIO; }
    }
    if (forte > 0.7 && this.t - Math.max(A.toque || 0, B.toque || 0) > 0.2) { A.toque = B.toque = this.t; this.sinal('toque', lim(forte / 6, 0.12, 1), A.id === 0 || B.id === 0 ? 0 : A.id, [px, pz]); }
  }

  mede(k, dt) {
    const { P } = this, antes = k.s; onde(P, k.v.x, k.v.z, k.i, k);
    let ds = k.s - antes; ds -= P.L * Math.round(ds / P.L); if (Math.abs(ds) > 3) ds = 0; k.m += ds;
    if (this.fase === 'grade') return;
    // Contramão: só quem joga precisa do aviso.
    if (!k.id) { const torto = k.v.u > 2 && Math.cos(k.v.yaw - Math.atan2(P.tz[k.i], P.tx[k.i])) < -0.4; k.contra = torto ? (k.contra || 0) + dt : 0; if (k.contra > 0.8) { k.contra = -2.5; this.sinal('contramao'); } }
    // Cruzou a linha: a volta fecha no instante exato, não no passo.
    const v = Math.floor(k.m / P.L) + 1;
    if (v > k.volta && ds > 0) {
      const passou = k.m - (v - 1) * P.L, t = this.t - dt * lim(passou / ds, 0, 1);
      if (k.volta > 0) { const q = t - k.t0; k.voltas.push(q); const novo = !k.melhor || q < k.melhor; if (novo) { k.melhor = q; k.boas = k.parciais; } this.sinal('volta', q, k.id, novo); if (!k.id && this.modo === 'recorde') { if (novo) this.melhorVolta = this.grava.slice(); } }
      k.volta = v; k.t0 = t; k.parciais = []; if (!k.id) this.grava.length = 0;
      if (k.volta > this.voltas && !k.fim) { k.fim = t; k.v.acelera = 0; this.sinal('chegou', 0, k.id); if (!k.id) this.fim(); }
    }
    // Tempo a cada vinte metros da volta: é o que a diferença para a melhor compara.
    const p = Math.floor((k.m - (k.volta - 1) * P.L) / 20); if (k.volta > 0 && p > k.parciais.length - 1 && p >= 0) while (k.parciais.length <= p) k.parciais.push(this.t - k.t0);
  }

  fim() { this.fase = 'fim'; }
  // Quem ainda corre quando o jogador chega: o tempo sai do ritmo que vinha fazendo.
  resultado() {
    const { P } = this, prev = (k) => k.fim || this.t + Math.max(0.05, (this.voltas * P.L - k.m) / Math.max(9, (k.m + 1) / Math.max(1, this.t)));
    return this.karts.map((k) => ({ id: k.id, nome: k.nome, t: prev(k), melhor: k.melhor, fechou: !!k.fim })).sort((a, b) => a.t - b.t);
  }
  // Diferença para uma volta de referência (tempos a cada vinte metros), no ponto em que ele
  // está, em segundos: negativa é mais rápido.
  diferenca(base, k = this.karts[0]) { const n = k.parciais.length; return base && n > 1 && base.length >= n ? k.parciais[n - 1] - base[n - 1] : null; }
}
const CH = { mu: 1, arrasto: 0 }, Q = {};
