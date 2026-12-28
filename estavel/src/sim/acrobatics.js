// Finalização no ar: bicicleta, tesoura (o voleio com o corpo deitado), peixinho e o voleio em
// pé, de corpo inteiro. Quem joga pede segurando LT e apertando passe, lançamento ou chute com
// a bola no ar perto do gol; a IA arrisca uma ou outra (ai.js).
//
// A bola nunca é puxada. Ele lê o caminho dela, escolhe um ponto em que o corpo cabe (a altura,
// de que lado ela vem, para onde fica o gol), corre até lá, se vira, sobe e bate no passo exato
// em que ela passa. Se alguém mexe nela antes, ele erra a bola e cai do mesmo jeito.
//
// Campos do jogador (player.js) com p.action 'acro', que o desenho também lê
// (render/anim/gestures/acro.js):
//   acroK  'bicicleta' | 'tesoura' | 'peixinho' · acroL pé que bate (+1 direito, -1 esquerdo)
//   acroT  s desde o começo · acroO sai do chão · acroC bate · acroG o corpo chega ao gramado
//   acroX, acroY, acroZ  onde a bola vai estar no contato · acroA rumo do gol, dali (mundo)
//   acroH, acroV  altura (m) e subida (m/s) do quadril ao sair do chão; depois, só a gravidade
//   acroF  rumo do corpo no ar · acroOk 1: acertou a bola, -1: errou
//   acroPX, acroPZ  onde o corpo vai estar no contato · acroF0, acroW0  rumo e giro do começo
//   acroV0X, acroV0Z, acroV1X, acroV1Z  velocidade agora e a de quando sair do chão
// O cabeceio usa os mesmos campos e o mesmo passo a passo, com p.action 'header' (heading.js).
// O voleio em pé usa o gesto do chute (volleyQ, aerial.js), com o balanço inteiro.
import { Math } from '../core/mat.js';
import { AI_PLAY, BALL, MOVE, PLAYER, SIM_DT as DT } from '../config.js';
import { HL, GHW, GH, CHUTE, ALCANCE } from './campo.js';
import { angleDiff, clamp, smoothstep } from './util.js';
import { attackDir } from './sides.js';
import { tempoAte } from './motion.js';
import { acaso } from './after.js';
import { pressureOn } from './execution.js';
import { BATE, noChao } from './queda.js';
import { pisaAgora } from './touch.js';

const G = BALL.gravity, V = PLAYER.sprintSpeed;
const LE = 100;        // quantos passos à frente ele lê a bola
const PERTO = 25;      // daqui para a frente do gol (m) o pedido vale
const APERTA = 0.76;   // pediu tarde: o gesto inteiro cabe em até isto do tempo dele
export const PERNA = 16; // o que as pernas mudam da corrida antes de sair do chão (m/s²)

// sai, bate: passos até sair do chão e até a bola · y: altura da bola · hq: quadril abaixo dela,
// entre h[0] e h[1] · hs: quadril ao sair do chão · voa: o mais rápido que anda no ar (m/s) ·
// antes: precisa estar no lugar isto antes do contato (s) · frente: de onde a bola pode vir
// (1 de frente, -1 das costas) · cai, chao, sobe: como cai, quanto fica no chão e quanto leva
// para levantar (s) · gosto: preferência, com tudo igual · vira: quanto pesa ter de se virar (por rad).
export const JEITO = {
  bicicleta: { sai: 14, bate: 28, y: [1.55, 2.25], hq: 0.9, h: [0.7, 1.33], hs: 0.95, voa: 3, antes: 0.26, frente: -0.4, cai: 'costas', chao: 0.5, sobe: 1.2, gosto: 1, vira: 0.24 },
  tesoura: { sai: 12, bate: 24, y: [0.95, 1.6], hq: 0.17, h: [0.84, 1.24], hs: 0.93, voa: 4.4, antes: 0.2, frente: -0.1, cai: 'lado', chao: 0.45, sobe: 0.95, gosto: 1.02, vira: 0.12 },
  peixinho: { sai: 10, bate: 20, y: [0.5, 1.3], hq: 0.32, h: [0.4, 1], hs: 0.84, voa: 6.8, antes: 0.1, frente: -0.3, cai: 'peito', chao: 0.5, sobe: 1.1, gosto: 1, vira: 0.12 },
  // Em pé: de frente (bola à altura do joelho) ou de lado (à da cintura, a perna passa por fora).
  voleio: { bate: 16, y: [0.32, 0.8], antes: 0.12, frente: -0.1, gosto: 1.05, vira: 0.12 },
  voleiolado: { bate: 16, y: [0.55, 1.14], antes: 0.12, frente: -0.1, gosto: 1.1, vira: 0.12 },
};
const EMPE = ['voleio', 'voleiolado'];
// v: velocidade da bola · err, porM: erro no alvo (m), fixo e por metro até o gol · sobe: quanto
// esse erro levanta a bola.
const BATIDA = {
  bicicleta: { v: [15, 21], err: 1.2, porM: 0.2, sobe: 1.1 },
  tesoura: { v: [19, 26], err: 1.25, porM: 0.18, sobe: 1 },
  voleio: { v: [19, 27], err: 0.85, porM: 0.15, sobe: 1 },
};

// Quanto o corpo quase parado consegue virar em t s, contando o arranque do giro (rad).
export const viraAte = (t) => Math.min(1.3, MOVE.yaw * t - 0.35);

// Tem o corpo no ar (ou saindo do chão para isso)? Aí as pernas não são da corrida.
export const voando = (p) => p.action === 'acro' || (p.action === 'header' && p.acroK === 'cabeca');

// A corrida muda por igual até sair do chão, daqui a O s, e no ar fica a que saiu: a que leva a
// (x, z) em T s, com o que as pernas dão e até voa m/s. x, z: essa velocidade · px, pz: onde o
// corpo vai estar · falta: a que distância do ponto (m).
const U = { x: 0, z: 0, px: 0, pz: 0, falta: 0 };
export function corridaAte(p, x, z, T, O, voa) {
  let ux = (x - p.x - p.vx * O / 2) / (T - O / 2), uz = (z - p.z - p.vz * O / 2) / (T - O / 2);
  const m = Math.min(1, PERNA * O / Math.max(1e-6, Math.hypot(ux - p.vx, uz - p.vz)));
  ux = p.vx + (ux - p.vx) * m; uz = p.vz + (uz - p.vz) * m;
  const r = Math.min(1, voa / Math.max(1e-6, Math.hypot(ux, uz)));
  U.x = ux * r; U.z = uz * r;
  U.px = p.x + (p.vx + U.x) * O / 2 + U.x * (T - O); U.pz = p.z + (p.vz + U.z) * O / 2 + U.z * (T - O);
  U.falta = Math.hypot(U.px - x, U.pz - z);
  return U;
}

// Começa o gesto A ({ k, L, F, ang, x, z, bx, by, bz }): contato daqui a T s, fora do chão daqui a O.
// hs, h: altura do quadril ao sair e no contato · teto: a maior subida (m/s) · chao: a que altura
// do quadril ele volta ao gramado · fica: em pé, quanto o gesto dura depois da bola (s).
export function decola(p, action, A, T, O, U, { hs, h, teto, chao, fica = 0.1 }) {
  const ar = T - O;
  p.action = action; p.acro = null; p.acroK = A.k; p.acroL = A.L; p.acroT = 0; p.acroO = O; p.acroC = T; p.acroOk = 0;
  p.acroX = A.bx; p.acroY = A.by; p.acroZ = A.bz; p.acroA = A.ang; p.acroPX = A.x; p.acroPZ = A.z;
  p.acroV0X = p.vx; p.acroV0Z = p.vz; p.acroV1X = U.x; p.acroV1Z = U.z;
  p.acroF0 = p.facing; p.acroW0 = clamp(p.w, -6, 6); p.acroF = p.facing + angleDiff(p.facing, A.F);
  p.acroH = hs; p.acroV = ar > 0 ? clamp((h - hs) / ar + 0.5 * G * ar, -0.6, teto) : 0;
  p.acroG = ar > 0 ? Math.max(T + fica, O + (p.acroV + Math.sqrt(p.acroV * p.acroV + 2 * G * (hs - chao))) / G) : T + fica;
  p.actionT = p.acroG; p.kick = null; p.kickT = 0; p.kickPrim = false; p.depT = -1; p.headCd = p.acroG;
}

// Onde a bola fica no contato: f à frente do corpo e l para o lado do pé (m).
const O = { f: 0, l: 0 };
function onde(K, phi) {
  if (K === 'bicicleta') { O.f = 0.12; O.l = 0.12; }
  else if (K === 'tesoura') { O.f = 0.8 * Math.sin(phi) + 0.2 * Math.cos(phi); O.l = 0.8 * Math.cos(phi) - 0.2 * Math.sin(phi); }
  else if (K === 'peixinho') { O.f = 1.05; O.l = 0; }
  else if (K === 'voleiolado') { O.f = 0.84 * Math.sin(phi) + 0.15 * Math.cos(phi); O.l = 0.84 * Math.cos(phi) - 0.15 * Math.sin(phi); } else { O.f = 0.78; O.l = 0.12; }
  return O;
}

export const acroMethods = {
  // O caminho da bola no ar, passo a passo (i: daqui a i + 1 passos), até cair perto do chão.
  bolaNoAr() {
    const P = this.noAr || (this.noAr = { bx: 0, by: -1, vx: 0, vy: 0, n: 0, x: new Float64Array(LE), y: new Float64Array(LE), z: new Float64Array(LE) });
    const g = this.ghost, b = this.ball;
    if (P.by === b.y && P.bx === b.x && P.vx === b.vx && P.vy === b.vy) return P; // (nada mudou desde a última leitura)
    P.bx = b.x; P.by = b.y; P.vx = b.vx; P.vy = b.vy;
    g.x = b.x; g.y = b.y; g.z = b.z; g.vx = b.vx; g.vy = b.vy; g.vz = b.vz; g.spinY = b.spinY; g.decel = BALL.rollDecel;
    for (P.n = 0; P.n < LE; P.n++) {
      g.step(DT);
      if (g.y < 0.3 && g.vy < 0) break;
      P.x[P.n] = g.x; P.y[P.n] = g.y; P.z[P.n] = g.z;
    }
    return P;
  },

  // De todos os pontos em que ele chega a tempo, o melhor lugar e o melhor jeito de bater.
  // Devolve { k, L, F, x, z, lado, em, bx, by, bz, seq }: jeito, pé, rumo do corpo, onde ele fica, em
  // que passo da partida é o contato e a bola nessa hora. null: nada cabe.
  planoNoAr(p, minimo = -9) {
    const P = this.bolaNoAr(), gx = attackDir(p.team) * HL;
    let A = null, bs = minimo, td = 9;
    // Quando o primeiro adversário alcança a bola: melhor bater antes disso.
    for (const q of this.players) {
      if (q.team === p.team || q.sentOff || noChao(q)) continue;
      for (let i = 2; i < P.n && (i + 1) * DT < td; i += 3) {
        if (P.y[i] > 2.3 || Math.hypot(P.x[i] - q.x, P.z[i] - q.z) > 9 || tempoAte(q, P.x[i], P.z[i], V, 1, 0.55) + 0.08 > (i + 1) * DT) continue;
        td = (i + 1) * DT; break;
      }
    }
    for (const K in JEITO) {
      const J = JEITO[K], meio = (J.y[0] + J.y[1]) / 2, larg = (J.y[1] - J.y[0]) / 2, gosto = J.gosto + 0.3 * acaso(this, p, K.length);
      for (let i = Math.ceil(J.bate * APERTA) - 1; i < P.n; i += 2) {
        const x = P.x[i], y = P.y[i], z = P.z[i], t = (i + 1) * DT;
        if (y < J.y[0] || y > J.y[1] || Math.abs(x) > HL - 0.6) continue;
        const dG = Math.hypot(gx - x, z);
        if (dG > PERTO * ALCANCE) continue;
        const a0 = Math.atan2(-z, gx - x), vx = x - P.x[i - 1], vz = z - P.z[i - 1], vl = Math.hypot(vx, vz) || 1;
        const reto = Math.abs(vx * Math.cos(a0) + vz * Math.sin(a0)) / vl; // 1: vem na linha do gol; 0: atravessada
        for (let L = -1; L <= 1; L += 2) {
          const d0 = angleDiff(a0, p.facing);
          let F, phi = 0;
          if (K === 'bicicleta') F = a0 + Math.PI + clamp(angleDiff(a0 + Math.PI, p.facing), -0.5, 0.5);
          else if (K === 'tesoura' || K === 'voleiolado') { phi = clamp(L * d0, 0.7, 1.25); F = a0 + L * phi; }
          else F = a0 + clamp(angleDiff(a0, Math.hypot(x - p.x, z - p.z) > 1 ? Math.atan2(z - p.z, x - p.x) : p.facing), -0.8, 0.8);
          const c = Math.cos(F), s = Math.sin(F);
          if (-(vx * c + vz * s) / vl < J.frente) continue;
          onde(K, phi);
          const rx = x - O.f * c + O.l * L * s, rz = z - O.f * s - O.l * L * c, giro = Math.abs(angleDiff(p.facing, F));
          if (tempoAte(p, rx, rz, V, 1, 0.2) + 0.07 * giro > t - J.antes) continue;
          // (O pé bom vale um pouco mais. Em pé: atravessada, de lado e com o pé de onde ela vem; reta, de frente.)
          const pe = (p.foot === 'L') === (L < 0) ? 0.08 : 0, lado = K === 'voleio' ? 0.3 * (reto - 0.6)
            : K === 'voleiolado' ? 0.3 * (0.6 - reto) + 0.15 * Math.sign(vx * Math.sin(a0) - vz * Math.cos(a0)) * L
              : 0;
          // Tem de chegar correndo: é bola de peixinho, não de se armar para bater.
          const ax = rx - p.x, az = rz - p.z, corre = smoothstep(2.5, 5, Math.hypot(ax, az) / t) * (K === 'peixinho' ? 0.55 * Math.max(0, (ax * c + az * s) / (Math.hypot(ax, az) || 1)) : -0.15);
          const n = gosto + pe + lado + corre - 0.55 * t - 0.045 * dG - J.vira * giro - 0.25 * Math.pow((y - meio) / larg, 2) - 0.35 * Math.abs(Math.sin(a0)) - clamp((t - td) / 0.35, 0, 1);
          if (n > bs) { bs = n; A = { k: K, L, F, x: rx, z: rz, lado: K === 'voleiolado', em: this.tick + i, bx: x, by: y, bz: z, seq: this.kickSeq || 0 }; }
        }
      }
    }
    return A;
  },

  // LT com a bola no ar: passe, lançamento ou chute viram o pedido, que vale enquanto LT ficar
  // apertado. Devolve o comando sem esses botões (com a bola longe eles fariam outra coisa).
  pedeNoAr(input) {
    const p = this.controlled, pediu = this.buf && this.buf.acro;
    if (!input.closeHeld || this.owner || this.phase !== 'play' || this.ball.y < 0.5) return input;
    if (input.passPressed || input.shootPressed || (input.lobPressed && !input.switchPressed)) {
      if (!pediu && Math.hypot(attackDir(p.team) * HL - p.x, p.z) > (PERTO + 5) * ALCANCE) return input;
      this.buf = { kind: 'shoot', t: 0.5, acro: true }; this.bufPower = 0.85; this.bufKind = 'shot'; this.charge = 0;
    } else if (pediu) this.buf.t = 0.5;
    else return input;
    return { ...input, passPressed: false, lobPressed: input.lobPressed && input.switchPressed, shootHeld: false, shootPressed: false, shootReleased: false };
  },

  // IA: só de vez em quando, e só quando a bola pede.
  tentaNoAr(p, dt) {
    const seq = this.kickSeq || 0;
    if (p.acroSeq !== seq) { p.acroSeq = seq; p.acroVai = this.rng() < AI_PLAY.acroTenta * (0.5 + this.attr(p, 'shooting')); }
    return p.acroVai && this.finalizaNoAr(p, dt, AI_PLAY.acroMin);
  },

  // Daqui a quantos passos a bola é de quem já subiu para ela (quem vai de cabeça conta com isso, heading.js). 0: não subiu.
  faltaNoAr(p) { return p.action === 'acro' && !p.acroOk ? Math.max(1, Math.round((p.acroC - p.acroT) * 60)) : p.volleyQ ? Math.max(1, Math.round(p.volleyQ.t * 60)) : 0; },

  // Alguém do time vai nesta bola com o corpo no ar? (Os companheiros deixam passar.)
  vaiNoAr(team) {
    const seq = this.kickSeq || 0;
    return this.players.find((p) => p.team === team && (this.faltaNoAr(p) || (p.acro && p.acro.seq === seq && p.acro.em >= this.tick))) || null;
  },

  // O pedido deste passo: corre para o ponto, se vira e, na hora, sobe. false: não há bola que
  // sirva (segue o jogo de sempre: cabeceio ou voleio comum).
  finalizaNoAr(p, dt, minimo) {
    const P = this.bolaNoAr();
    let A = p.acro, i = A ? A.em - this.tick : -1;
    // O plano vale enquanto a bola segue o mesmo caminho e ele ainda chega.
    if (A && (A.seq !== (this.kickSeq || 0) || i < 0 || i >= P.n || Math.hypot(P.x[i] - A.bx, P.y[i] - A.by, P.z[i] - A.bz) > 0.06
      || tempoAte(p, A.x, A.z, V, 1, 0.25) > (i + 1) * DT - 0.5 * JEITO[A.k].antes)) A = null;
    if (!A) { A = p.acro = p.kickT > 0 ? null : this.planoNoAr(p, minimo); if (A) i = A.em - this.tick; }
    if (!A) return false;
    const J = JEITO[A.k], falta = (i + 1) * DT, sobra = falta - J.bate * DT;
    if (i < J.bate && this.sobe(p, A, i + 1)) return true;
    if (i + 1 < J.bate * APERTA) { p.acro = null; return false; }
    const dx = A.x - p.x, dz = A.z - p.z, d = Math.hypot(dx, dz);
    // No peixinho chega no embalo: com tempo sobrando, segura o passo antes.
    if (A.k === 'peixinho' && d > 0.8 && falta - tempoAte(p, A.x, A.z, V, 1, 0.2) > 0.14) this.steer(p, dx, dz, clamp(0.7 * d / falta, 1, 3.6), dt);
    else this.steerTo(p, A.x, A.z, V, dt, A.k === 'peixinho' ? 6 : EMPE.includes(A.k) ? 2 : 0);
    if (sobra < 0.12 || (p.speed < 4.5 && (sobra < 0.5 || d < 1.5))) this.faceAng(p, A.F, dt, 1);
    return true;
  },

  // Começa o gesto: n passos até a bola. false: daqui o corpo não chega ao ponto a tempo.
  sobe(p, A, n) {
    const J = JEITO[A.k], T = n * DT, ang = Math.atan2(-A.bz, attackDir(p.team) * HL - A.bx);
    if (EMPE.includes(A.k)) {
      if (Math.hypot(A.x - p.x - p.vx * T, A.z - p.z - p.vz * T) > 0.4 * PERNA * T * T || Math.abs(angleDiff(p.facing, A.F)) > viraAte(T)) return false;
      this.armaVoleio(p, T, A, ang, false, 0.95);
      this.firmaVoleio(p, DT);
      return true;
    }
    const k = Math.min(1, n / J.bate), O2 = Math.max(4, Math.round(J.sai * k)) * DT;
    if (Math.abs(angleDiff(p.facing, A.F)) > 1.5) return false;
    const U = corridaAte(p, A.x, A.z, T, O2, J.voa);
    if (U.falta > 0.16) return false;
    decola(p, 'acro', { ...A, ang, x: U.px, z: U.pz }, T, O2, U, { hs: J.hs, h: clamp(A.by - J.hq, J.h[0], J.h[1]), teto: 2.8, chao: 0.2 });
    if (p.hum) p.hum.buf = null;
    this.events.push({ type: 'acro', team: p.team, id: p.id, style: A.k });
    return true;
  },

  // Voleio de quem já está quase no lugar: com que pé, de frente ou de lado, onde ficar e para onde
  // virar para bater na direção ang a bola que vai estar em (x, y, z) daqui a t s. nota: quanto
  // menor, melhor. null: a perna não chega lá.
  poseVoleio(p, x, y, z, t, ang) {
    const b = this.ball, px = p.x + p.vx * t, pz = p.z + p.vz * t, chega = 0.4 * PERNA * t * t + 0.1, d0 = angleDiff(ang, p.facing);
    const reto = Math.abs(b.vx * Math.cos(ang) + b.vz * Math.sin(ang)) / (Math.hypot(b.vx, b.vz) || 1);
    let A = null;
    for (const K of EMPE) for (let L = -1; L <= 1; L += 2) {
      const [y0, y1] = JEITO[K].y, lado = K === 'voleiolado';
      if (y < y0 || y > y1) continue;
      const phi = lado ? clamp(L * d0, 0.6, 1.25) : 0, F = ang + (lado ? L * phi : clamp(d0, -0.8, 0.8)), giro = Math.abs(angleDiff(p.facing, F));
      if (giro > viraAte(t)) continue;
      onde(K, phi);
      const c = Math.cos(F), s = Math.sin(F), rx = x - O.f * c + O.l * L * s, rz = z - O.f * s - O.l * L * c, d = Math.hypot(rx - px, rz - pz);
      if (d > chega) continue;
      const nota = 0.6 * t + 0.5 * d + 0.25 * giro + 0.3 * Math.pow((y - (y0 + y1) / 2) / 0.3, 2) + 0.3 * (lado ? reto : 1 - reto) + ((p.foot === 'L') === (L < 0) ? 0 : 0.1);
      if (!A || nota < A.nota) A = { L, F, x: rx, z: rz, lado, nota };
    }
    return A;
  },
  // Arma a perna: bate daqui a T s (planVolleys, aerial.js, conta o tempo).
  armaVoleio(p, T, A, ang, clear, forca) {
    p.volleyQ = { t: T, clear, seq: this.kickSeq || 0, x: A.x, z: A.z, F: A.F }; p.volleyArmed = true; p.volleySeq = this.kickSeq || 0;
    p.volleyLado = A.lado; p.volleyX = A.x; p.volleyZ = A.z; p.volleyF = A.F;
    p.kickKind = 'shot'; p.kickStyle = 'volley'; p.kickErra = false; p.kickFam = ''; p.kickPower = forca; p.kickFoot = A.L > 0 ? 1 : 0; p.kickAng = angleDiff(A.F, ang);
    p.kickWind = T; p.kickDur = p.kickT = T + PLAYER.kicks.shot.follow; p.depT = -1; p.acro = null;
    if (p.hum) p.hum.buf = null;
  },
  // Com a perna armada, os últimos passos e o giro do corpo terminam na hora do contato.
  firmaVoleio(p, dt) {
    const q = p.volleyQ, k = 1 / Math.max(DT, q.t), dx = (q.x - p.x) * k - p.vx, dz = (q.z - p.z) * k - p.vz, m = Math.min(1, PERNA * dt / (Math.hypot(dx, dz) || 1));
    p.vx += dx * m; p.vz += dz * m; p.tvx = p.vx; p.tvz = p.vz; p.x += p.vx * dt; p.z += p.vz * dt;
    p.w = p.pw + clamp(clamp(angleDiff(p.pFacing, q.F) * k, -MOVE.yaw, MOVE.yaw) - p.pw, -MOVE.yawStep, MOVE.yawStep);
    p.facing = p.pFacing + p.w * dt;
  },

  // Chamada depois de a bola andar: quem está no ar bate nela no passo combinado. true: bateu.
  bateNoAr() {
    const b = this.ball;
    for (const p of this.players) {
      if ((p.action !== 'acro' && p.action !== 'header') || p.acroOk || p.acroT < p.acroC - 1e-6) continue;
      p.acroOk = -1;
      if (this.owner || this.phase !== 'play' || Math.hypot(b.x - p.acroX, b.y - p.acroY, b.z - p.acroZ) > 0.12 // alguém mexeu nela...
        || Math.hypot(p.acroPX - p.x, p.acroPZ - p.z) > 0.24) continue;   // ...ou o tirou do caminho
      p.acroOk = 1;
      if (this.impedido(p)) return true;
      if (p.action === 'header') { this.header(p); return true; }
      const peixe = p.acroK === 'peixinho', v = peixe ? this.headAtGoal(p, false) : this.tiroNoAr(p, p.acroK);
      this.kick(p, v[0], v[1], v[2], 0);
      this.lastHow = peixe ? 'header' : 'volley'; this.lastShot = p.acroK; this.crossAim = null; this.tiroAte = this.time + 0.8; this.noPickupT = 0.8;
      if (peixe) p.headKind = 'peixinho';
      this.events.push(peixe ? { type: 'header', aim: 'goal', team: p.team, id: p.id, style: p.acroK } : { type: 'volley', team: p.team, id: p.id, clear: false, style: p.acroK },
        { type: 'shot', team: p.team, id: p.id, header: peixe, volley: !peixe, style: p.acroK });
      return true;
    }
    return false;
  },

  // Bola batida no ar para o gol: no canto que o direcional pede (sem ele, e na IA, no longe do
  // goleiro). Bonito e difícil: o erro cresce com a distância e é maior para cima.
  tiroNoAr(p, K) {
    const b = this.ball, T = BATIDA[K], gx = attackDir(p.team) * HL, human = !!p.hum;
    const mz = human ? this.input.moveZ : 0, sorte = () => this.rng() + this.rng() - 1;
    let tz = (Math.abs(mz) > 0.35 ? Math.sign(mz) : this.farSide(this.keeper(1 - p.team))) * (GHW - Math.min(0.55, 0.35 * GHW)) * (0.5 + 0.5 * this.rng());
    const err = (T.err + Math.hypot(gx - b.x, tz - b.z) * T.porM) * (1.45 - 0.8 * this.attr(p, 'shooting')) * (human ? 0.8 : 1) * (1 + 0.4 * pressureOn(this.players, p));
    tz += err * sorte();
    const d = Math.hypot(gx - b.x, tz - b.z) || 1, h = (T.v[0] + (T.v[1] - T.v[0]) * this.rng()) * CHUTE * this.calor(), t = d / h * (1 + 0.0065 * d);
    const ty = clamp((0.1 + 1.5 * this.rng()) * (GH / 2.44) + T.sobe * err * Math.max(-0.35, sorte()), -0.5, 6);
    return [(gx - b.x) / d * h, (ty - b.y) / t + 0.5 * G * t, (tz - b.z) / d * h];
  },
};

// Um passo do gesto (match.js, updateAction; na festa do gol, celebration.js).
export function updateAcro(p, dt) {
  const D = p.acroO, r = D - p.acroT; // (quanto falta para sair do chão)
  if (r > 1e-6) {
    // Conta de novo a corrida até o ponto: um encontrão no caminho se corrige com o pé no chão.
    const T = p.acroC - p.acroT - r / 2, dx = (p.acroPX - p.x - p.acroV0X * r / 2) / T - p.acroV1X, dz = (p.acroPZ - p.z - p.acroV0Z * r / 2) / T - p.acroV1Z;
    const m = Math.min(1, 0.5 * PERNA * dt / (Math.hypot(dx, dz) || 1)), k = Math.min(1, dt / r);
    p.acroV1X += dx * m; p.acroV1Z += dz * m;
    const ax = (p.acroV1X - p.acroV0X) * k, az = (p.acroV1Z - p.acroV0Z) * k;
    p.vx = p.acroV0X + ax / 2; p.vz = p.acroV0Z + az / 2;
    p.acroV0X += ax; p.acroV0Z += az;
  } else { p.vx = p.acroV1X; p.vz = p.acroV1Z; }
  p.acroT += dt;
  const t = p.acroT;
  p.tvx = p.vx; p.tvz = p.vz; p.x += p.vx * dt; p.z += p.vz * dt;
  // O corpo termina de se virar com o pé no chão, saindo do giro em que vinha; no ar, não gira mais.
  const s = Math.min(1, t / D), s2 = s * s, s3 = s2 * s;
  p.facing = p.acroF0 + (p.acroF - p.acroF0) * (3 * s2 - 2 * s3) + p.acroW0 * D * (s3 - 2 * s2 + s);
  if (t < p.acroG) return;
  if (p.action === 'header') { // de volta ao chão, em pé: segue correndo
    if (p.acroK === 'cabeca') pisaAgora(p, p.acroL > 0 ? 1 : 0);
    p.action = 'none'; p.actionT = 0; return;
  }
  const J = JEITO[p.acroK];
  p.action = 'queda'; p.quedaK = J.cai; p.quedaL = -p.acroL; p.quedaT = BATE + t - p.acroG;
  p.quedaS = BATE + J.chao * (p.celebPhase === 'levanta' ? 0.8 : 1); p.quedaF = p.quedaS + J.sobe; p.actionT = p.quedaF - p.quedaT; // (fez o gol: levanta já)
}

// Quanto falta para quem está no ar cair e ficar de pé, sem descanso no chão (s).
export const atePe = (p) => p.acroG - p.acroT + 0.8 * JEITO[p.acroK].chao + JEITO[p.acroK].sobe;
