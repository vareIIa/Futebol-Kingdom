// Recepção do passe: em que ponto do caminho da bola quem recebe a encontra, e a que passo vai.
//
// Ninguém sai em disparada para o primeiro ponto em que a alcança. Cada ponto do caminho dela
// tem um preço: o tempo até lá, quanto ele teria de mudar do embalo em que está, com que
// velocidade chegaria e quem do outro time chega antes. Livre, ele fica com o mais cômodo e
// vai no passo que dá, já virado para o jogo; marcado, vai buscá-la. O rumo do jogo (o direcional
// de quem joga; na IA, o gol) entra como gosto: apontado para onde ela corre, ele a deixa
// correr e a domina andando; contra ela, vai ao encontro. Nunca o tira dela: o passe é dele
// até alguém tocar na bola.
//
// A escolha é um instante (rec.T), refeita algumas vezes por segundo, e a nova só entra se for
// bem melhor: a corrida é uma só, e não um vaivém a cada quadro.
// Métodos da partida (entram em Match.prototype), por isso usam this. Números em config.js, RECEBE.
import { Math } from '../core/mat.js';
import { DOMINIO, MOVE, PLAYER, RECEBE as R } from '../config.js';
import { HL, HW } from './campo.js';
import { angleDiff, clamp, smoothstep } from './util.js';
import { chegada, tempoAte } from './motion.js';

const quad = (v) => v * v; // (** não dá o mesmo resultado em todo navegador: core/mat.js)

const PATH_DT = 1 / 30; // (o passo de ballPath, match.js)
const lerp = (a, b, t) => a + (b - a) * t;
const Q = { x: 0, y: 0, z: 0 };

export const receiveMethods = {
  // A bola daqui a t segundos, no caminho previsto.
  bolaEm(t) {
    const P = this.ballPath(), b = this.ball, u = clamp(t / PATH_DT - 1, -1, P.n - 1), i = Math.floor(u), f = u - i;
    const j = Math.min(P.n - 1, i + 1), x0 = i < 0 ? b.x : P.x[i], y0 = i < 0 ? b.y : P.y[i], z0 = i < 0 ? b.z : P.z[i];
    Q.x = lerp(x0, P.x[j], f); Q.y = lerp(y0, P.y[j], f); Q.z = lerp(z0, P.z[j], f);
    return Q;
  },

  // Escolhe o instante do encontro. gx, gz: para onde o jogo vai (tamanho 0 a 1); ataca: quem joga
  // segura a corrida, e ele vai buscá-la.
  escolheEncontro(p, gx, gz, ataca, novo) {
    const P = this.ballPath(), C = this.rec, era = novo ? -1 : Math.round((C.T - this.time) / PATH_DT) - 1, perto = [];
    let livre = 9;
    for (const q of this.players) {
      if (q.team === p.team || q.sentOff) continue;
      livre = Math.min(livre, Math.hypot(q.x - p.x, q.z - p.z));
      perto.push(q);
    }
    C.solto = smoothstep(R.livre[0], R.livre[1], livre);
    const alfa = lerp(R.pressa[1], R.pressa[0], C.solto) + (ataca ? R.ataca : 0), top = (this.prefersControl(p) ? DOMINIO.peito.ate - 0.1 : PLAYER.headTop);
    let bj = Infinity, je = Infinity, bt = 0, noAr = this.ball.y > 0.6 || this.ball.vy > 2, dentro = 0;
    for (let i = 0; i < P.n; i++) {
      // (Dali em diante ela já saiu: ou ele a alcança antes, ou no último ponto em que ainda está em campo.)
      if (Math.abs(P.x[i]) > HL - R.linha || Math.abs(P.z[i]) > HW - R.linha) break;
      dentro = (i + 1) * PATH_DT;
      if (P.y[i] > top) continue;
      const cai = noAr;
      if (P.y[i] < DOMINIO.baixa) noAr = false;
      const t = (i + 1) * PATH_DT, X = P.x[i], Z = P.z[i], dx = X - p.x, dz = Z - p.z;
      // Se não mudar nada, erra a bola por isto; e a força para acertar.
      const erra = Math.max(0, Math.hypot(dx - p.vx * t, dz - p.vz * t) - R.pe), a = 2 * erra / (t * t) / R.forca;
      const chega = Math.hypot(2 * dx / t - p.vx, 2 * dz / t - p.vz), f = this.faltaAte(p, X, Z, t);
      let J = alfa * t + Math.min(a * a, 4) + R.veloz * quad(Math.max(0, chega - 4.5)) + (f > 0 ? 4 + 3 * f : 0);
      // (No peito, na coxa, no pé levantado ou onde ela cai, do jeito que ela vier: custa o mesmo. De cabeça, mais.)
      if (cai || P.y[i] > DOMINIO.baixa) J += P.y[i] < DOMINIO.peito.ate ? R.alta[0] : R.alta[1];
      J -= R.gosto * clamp(dx * gx + dz * gz, -6, 6);
      if (J < bj || i === era) for (const q of perto) {
        const qx = X - q.x, qz = Z - q.z, l = PLAYER.sprintSpeed * (t + R.folga) + 1;
        if (qx * qx + qz * qz > l * l) continue;
        const sobra = t + R.folga - tempoAte(q, X, Z, this.topSpeedOf(q), 1, 0.9) - R.reage;
        if (sobra > 0) J += R.risco * sobra;
      }
      if (i === era) je = J;
      if (J < bj) { bj = J; bt = t; }
    }
    if (je - bj < R.fica) return; // (o de antes, sem mexer: deslizando um pouco a cada escolha, ele chegava sempre atrasado)
    C.T = this.time + (bt || Math.max(PATH_DT, dentro));
  },

  // p recebe o passe: vai ao encontro da bola, no passo que o faz chegar junto com ela. (vira: já de frente para
  // onde corre, e não para ela: vai deixá-la passar, modos.js.)
  recebe(p, dt, gx = 0, gz = 0, ataca = false, vira = false) {
    const C = this.rec, b = this.ball, novo = C.id !== p.id || C.seq !== this.kickSeq;
    if (novo || this.tick >= C.ate || C.T < this.time + 0.02) {
      if (novo) { C.id = p.id; C.seq = this.kickSeq; C.lado = C.passa = 0; C.frente = false; }
      this.escolheEncontro(p, gx, gz, ataca, novo);
      C.ate = this.tick + 6;
    }
    const t = Math.max(0.03, C.T - this.time), v = Math.hypot(b.vx, b.vz), k = C.solto;
    let { x, z } = this.bolaEm(t), cruza = 0, atras = 0;
    // Rasteira: onde o corpo tem de estar para ela chegar ao pé, e não a ele.
    if (v > 3 && b.y < 0.6) {
      const c = Math.cos(p.facing), s = Math.sin(p.facing), ux = b.vx / v, uz = b.vz / v, q = c * ux + s * uz;
      // Atravessa o caminho dele: mira um passo antes da linha dela, e no embalo ela cruza à
      // frente do corpo, para o pé de trás. (Mirando na linha, passava atrás dele.)
      const r = lerp(R.antesDaLinha[0], R.antesDaLinha[1], k);
      cruza = smoothstep(0.5, 0.9, Math.sqrt(Math.max(0, 1 - q * q)));
      x -= r * (c - q * ux); z -= r * (s - q * uz);
      // Vem de trás, no mesmo rumo: corre ao lado da linha dela, e ela passa por ele e fica à
      // frente do pé daquele lado (e não no meio das pernas).
      atras = smoothstep(0.6, 0.9, q);
      if (atras > 0) {
        const l = (p.x - x) * -uz + (p.z - z) * ux;
        if (!C.passa || Math.abs(l) > 0.35) C.passa = Math.abs(l) > 0.08 ? Math.sign(l) : p.foot === 'L' ? 1 : -1;
        x -= atras * (R.passa[0] * c + C.passa * R.passa[1] * uz); z -= atras * (R.passa[0] * s - C.passa * R.passa[1] * ux);
      }
    }
    // (Chegar um instante antes dela é para a que vem de frente. À que vem de trás, isso era correr dela: ele
    // acelerava, ela demorava mais a passá-lo, e os dois iam lado a lado sem ninguém dominar.)
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1e-6, ta = Math.max(0.06, t - R.antes * k * (1 - Math.max(cruza, atras)));
    // O passo: a média até lá, mais o que a arrancada custa. No sentido da bola, segue nele
    // ao dominar; contra ela, passa andando, sem frear em cima.
    const ja = (p.vx * dx + p.vz * dz) / d;
    let s = d / ta;
    s = Math.min(PLAYER.sprintSpeed, 1.04 * (d + quad(Math.max(0, s - ja)) / (1.5 * MOVE.reach)) / ta);
    const junto = v > 1 ? smoothstep(-0.2, 0.6, (dx * b.vx + dz * b.vz) / (d * v)) : 0;
    // (Nesse passo mesmo, cansado ou não, até o máximo dele. No ritmo de quem corre à toa ele se
    // atrasava, o encontro fugia para mais adiante e a bola saía de campo com ele ao lado.)
    if (d < 0.15 && s < 1) this.anda(p, 0, 0, 0, dt);
    else this.anda(p, dx, dz, Math.min(s, this.topSpeedOf(p), chegada(d, Math.min(s, lerp(3.2, s, Math.max(junto, cruza))), p.pressa)), dt);
    // De frente para ela, com o corpo aberto para o lado do jogo, se vai devagar.
    C.frente = !vira && s < (C.frente ? 4.2 : 3.4);
    if (!C.frente) return;
    const ab = Math.atan2(b.z - p.z, b.x - p.x), g = Math.hypot(gx, gz);
    let abre = 0;
    if (g > 0.1) {
      const e = angleDiff(ab, Math.atan2(gz, gx));
      if (!C.lado || Math.abs(e) < 2.4) C.lado = Math.sign(e) || 1; // (de costas, não troca de lado a cada passo)
      abre = C.lado * Math.min(Math.abs(e), R.abre * (0.3 + 0.7 * k)) * Math.min(1, g);
    }
    this.faceAng(p, ab + abre, dt, 1);
  },
};
