// O que os botões de ombro segurados mudam em quem joga, com a bola no pé e esperando por ela.
//
// Com a bola (conduzNoModo):
//   LB + direção          anda de lado, sem virar o corpo: aos poucos ele se vira para o marcador
//   LB + RB + direção     o mesmo, com o corpo travado no rumo em que estava
//   LB, sem direção       para e se vira para o gol
//   LT + RT               devagar; sem direção, de frente para o marcador (na quadra, com direção: um drible simples)
// Esperando o passe (recebeNoModo), com RB segurado:
//   sem direção           corta-luz: deixa a bola passar para um companheiro
//   para onde ela vai     deixa correr: vira com ela e a domina mais à frente
//   para onde ela vem     domínio disfarçado: abre para um lado e a leva para o outro
// Bola no alto, com LT (disputaNoAlto): briga com o corpo pelo lugar onde ela vai cair.
// E as fintas (pedeFinta): o passe apertado com um chute ou um lançamento já a caminho.
//
// Métodos da partida (entram em Match.prototype), por isso usam this. Números em config.js, MODOS.
import { Math } from '../core/mat.js';
import { ADIANTA, GESTO, MODOS as M, PLAYER } from '../config.js';
import { HL } from './campo.js';
import { angleDiff, clamp } from './util.js';
import { attackDir } from './sides.js';
import { SHOTS } from './kicks.js';

const PATH_DT = 1 / 30; // (o passo de ballPath, match.js)

export const modosMethods = {
  // ---------- fintas ----------

  // Chute ou lançamento a caminho (carregando, armado ou guardado) e o passe apertado: era finta. Desfaz o que ia
  // sair e devolve o drible, pelo botão de ombro e pela direção: { id, lado, ang, em }. null: não é finta.
  pedeFinta(p, input, moving, ang) {
    if (!input.passPressed || this.owner !== p || this.ball.y > PLAYER.bolaAlta) return null;
    const q = p.kick, B = this.buf ? this.buf.kind : '';
    const chute = q ? SHOTS.has(q.kind) : this.charge > 0 || B === 'shoot', lanca = q ? q.kind === 'lob' : B === 'lob';
    if (!chute && !lanca) return null;
    if (q) this.desarma(p, false);
    this.swallowShot = input.shootHeld; this.charge = 0; this.buf = null;
    const a = moving ? angleDiff(p.facing, ang) : 0, m = Math.abs(a), lado = m > M.reto ? Math.sign(a) : 0, tras = m > 2.2;
    let id;
    if (input.closeHeld && lado) id = tras ? 'letra' : 'corte_atras';
    else if (input.chipHeld && !tras) id = 'abre_finta';
    else if (tras) id = 'cruyff';
    // (Devagar, ou correndo sem sair do lugar, dá para fingir o passe inteiro.)
    else if ((lanca || input.sprint) && p.speed < GESTO.lento && (p.stars || 3) > 2) id = lado ? 'finta_passe_sai' : 'finta_passe';
    else id = moving && m < 1.1 ? 'abre_finta' : 'finta_chute';
    return { id, lado, ang: moving ? ang : p.facing, mods: 0, em: this.tick };
  },

  // LT e RT apertados juntos: desiste do passe ou do chute que vinha (carregando, guardado, ou armado sem a perna ter
  // ido à bola) e do drible à espera.
  desiste(p, input) {
    const G = this.gesto, on = !!input.closeHeld && !!input.sprint, ja = G.juntos, q = this.owner === p ? p.kick : null;
    G.juntos = on;
    if (!on || ja || (q && q.t < M.tarde)) return;
    if (q) this.desarma(p, false);
    if (this.charge > 0) this.swallowShot = !!input.shootHeld;
    this.charge = 0; this.buf = null;
    // (O drible e o tapa que ele acabou de pedir ficam: trocando de um gatilho para o outro, os dois se cruzam.)
    const velho = (t) => this.tick - t > ADIANTA.junto;
    if (!this.skillCmd || velho(this.skillCmd.em)) { this.skillQueued = 0; this.skillCmd = null; }
    if (p.sklEsp && (!p.sklEsp.cmd || velho(p.sklEsp.cmd.em))) p.sklEsp = null;
    if (velho(p.adiEm)) p.adiCmd = 0;
  },

  // ---------- com a bola ----------

  // Adversário mais perto dele até dist m, fora o goleiro: para quem se vira.
  marcadorPerto(p, dist) {
    let q = null, bd = dist;
    for (const o of this.players) {
      if (o.team === p.team || o.sentOff || o.role === 'GK') continue;
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d < bd) { bd = d; q = o; }
    }
    return q;
  },

  // Anda pelos botões de ombro neste passo? (false: conduz como sempre.) ang: para onde o analógico aponta.
  conduzNoModo(p, input, moving, ang, len, dt) {
    const G = this.gesto, b = this.ball, lento = !!input.closeHeld && !!input.sprint;
    const lado = !!input.chipHeld && !input.closeHeld && !input.sprint && this.tick - G.lb >= M.espera && !(this.charge > 0);
    if (!(lado || lento) || p.adiN > 0 || p.adiCmd || p.kick || p.sklEsp || b.y > PLAYER.bolaAlta || (p.tp && p.tp.longo && p.tp.n > 1) || Math.hypot(b.x - p.x, b.z - p.z) > PLAYER.touchReach) { G.rosto = null; return false; } // (primeiro chega na bola que adiantou)
    p.close = true;
    if (lento && moving) { G.rosto = null; this.corre(p, ang, PLAYER.jogSpeed * M.lento * len, dt); return true; }
    if (G.rosto === null) G.rosto = p.facing;
    // Para onde o corpo se vira: o marcador; parado sem ninguém por perto, o gol.
    if (!(lado && input.finesseHeld)) {
      const q = lado && !moving ? null : this.marcadorPerto(p, M.marcador), gx = attackDir(p.team) * HL;
      const alvo = q ? Math.atan2(q.z - p.z, q.x - p.x) : moving ? G.rosto : Math.atan2(-p.z, gx - p.x);
      G.rosto += clamp(angleDiff(G.rosto, alvo), -M.vira * dt, M.vira * dt);
    }
    p.travado = true; p.rosto = G.rosto;
    const v = moving ? (M.lado[0] + (M.lado[1] - M.lado[0]) * Math.max(0, Math.cos(angleDiff(p.rosto, ang)))) * len : 0;
    this.steer(p, moving ? Math.cos(ang) : 0, moving ? Math.sin(ang) : 0, v, dt);
    return true;
  },

  // Nas quadras, LT + RT e uma direção: um drible simples para aquele lado, sem o analógico direito. Um por
  // empurrão do analógico (ou por mudança de direção).
  dribleSimples(p, input, moving, ang) {
    const G = this.gesto;
    if (!(input.closeHeld && input.sprint && moving)) { G.simples = null; return null; }
    if (G.simples !== null && Math.abs(angleDiff(G.simples, ang)) < M.muda) return null;
    G.simples = ang;
    const a = angleDiff(p.facing, ang), m = Math.abs(a), e = p.stars || 3;
    const id = m < 0.5 ? 'pedalada' : m < 1.15 ? 'finta_corpo' : m < 2.2 ? (e > 2 ? 'rolinho' : 'corte') : 'puxada';
    return { id, lado: m < 0.2 || m > 2.9 ? 0 : Math.sign(a), ang, mods: 0, em: this.tick };
  },

  // ---------- esperando a bola ----------

  // O que o analógico direito e os botões de ombro já pedem com o passe a caminho (cmd: o gesto feito): adiantar ou
  // ajeitar a bola no primeiro toque, girar de primeira (LB + RB), ou um drible assim que ela chegar.
  leEsperando(p, input, cmd, moving, ang) {
    const G = this.gesto;
    G.rbOn = !!input.finesseHeld; G.rbLimpo = false; // (o RB que já vinha apertado não é finta quando ela chegar)
    if (cmd && cmd.id === 'ajeita') { p.adiCmd = 3; p.adiA = cmd.ang; p.adiEm = this.tick; } else if (cmd) { this.skillQueued = PLAYER.sklQueue; this.skillCmd = cmd; }
    if (input.chipHeld && input.finesseHeld && !input.sprint) {
      const a = moving ? angleDiff(p.facing, ang) : 0, lado = Math.abs(a) > M.reto && Math.abs(a) < 2.8 ? Math.sign(a) : 0, id = 'giro_primeira';
      p.sklEsp = { cmd: { id, lado, ang: p.facing, mods: 0, em: this.tick }, kind: id, side: lado, chain: false, ate: this.tick + 6, primeira: true };
    } else if (p.sklEsp && p.sklEsp.primeira) p.sklEsp = null;
    return null;
  },

  // Quando a bola, como vem, passa mais perto de p (s) e a que distância (m).
  passagem(p) {
    const b = this.ball, v2 = b.vx * b.vx + b.vz * b.vz, dx = p.x - b.x, dz = p.z - b.z;
    if (v2 < 1) return { t: 9, d: 9 };
    return { t: (dx * b.vx + dz * b.vz) / v2, d: Math.abs(dx * b.vz - dz * b.vx) / Math.sqrt(v2) };
  },

  // O passe vem para ele, com RB segurado. true: já andou neste passo.
  recebeNoModo(p, input, moving, mx, mz, len, dt) {
    const G = this.gesto, b = this.ball;
    p.disfarce = false;
    if (!input.finesseHeld) G.cortou = false;
    if (!input.finesseHeld || G.cortou || input.chipHeld || G.fora || p.kick || b.y > 0.8) return false; // (cortou: quem a recebe não a deixa passar também)
    const v = Math.hypot(b.vx, b.vz), { t, d } = this.passagem(p);
    if (v < 2 || t > M.recebe || d > 1.5) return false;
    if (!moving) {
      if (G.neutro < M.solto || t > M.cortaLuz || t < 0.04 || d > 1) return false;
      return this.cortaLuz(p);
    }
    const para = (mx * b.vx + mz * b.vz) / (len * v);
    if (para < -0.35) { p.disfarce = true; return false; }
    if (para < 0.35) return false;
    // Deixa correr: não toca nela até ela passar, e já sai no rumo dela.
    if (t > -0.12) { this.noPickupId = p.id; this.noPickupT = 0.05; }
    if (t < 0.05) return false; // (passou: é uma bola que ele alcança correndo, receive.js)
    const C = this.rec;
    if (C.id !== p.id || C.seq !== this.kickSeq) { C.id = p.id; C.seq = this.kickSeq; C.lado = C.passa = 0; C.frente = false; }
    C.T = this.time + t + M.corre; C.ate = this.tick + 2;
    this.recebe(p, dt, mx / len, mz / len, false, true);
    return true;
  },

  // Corta-luz: finge que vai nela e a deixa passar. Ela é de quem do time chegar primeiro mais adiante (que passa a
  // ser o jogador de quem joga); os marcadores dele podem ir na finta.
  cortaLuz(p) {
    const P = this.ballPath(), T = this.passagem(p).t;
    let mate = null;
    for (let i = Math.max(0, Math.round((T + 0.15) / PATH_DT)); i < P.n && !mate; i += 2) {
      let bf = 0.01;
      for (const q of this.players) {
        if (q.team !== p.team || q === p || q.role === 'GK' || q.sentOff || q.busy || (this.offside && this.offside.has(q.id))) continue;
        const f = this.faltaAte(q, P.x[i], P.z[i], (i + 1) * PATH_DT);
        if (f < bf) { bf = f; mate = q; }
      }
    }
    if (!mate) return false; // (ninguém para receber: é dele mesmo)
    this.noPickupId = p.id; this.noPickupT = T + 0.45;
    this.passTarget = mate; this.gesto.cortou = true;
    p.feintT = p.feintDur = M.finge; p.skillDir = this.passaDoLado(p); // (o pé passa por cima dela sem tocar)
    this.events.push({ type: 'cortaLuz', team: p.team, id: p.id, to: mate.id });
    this.enganaPerto(p, 'velocidade', 0, 0.8);
    if (!p.hum || !p.hum.lock) this.takeControl(mate);
    return true;
  },

  // De que lado do corpo a bola que vem vai passar (1 direita, -1 esquerda).
  passaDoLado(p) {
    const b = this.ball, t = Math.max(0, this.passagem(p).t), x = b.x + b.vx * t - p.x, z = b.z + b.vz * t - p.z;
    return Math.cos(p.facing) * z - Math.sin(p.facing) * x >= 0 ? 1 : -1;
  },

  // Domínio disfarçado (chamado no primeiro toque, carry.js): ele abre para o lado do marcador e a bola sai para o outro.
  disfarca(p) {
    const q = this.marcadorPerto(p, 5), b = this.ball, vem = Math.atan2(-b.vz, -b.vx); // (de onde ela vem)
    const s = q ? Math.sign(angleDiff(vem, Math.atan2(q.z - p.z, q.x - p.x))) || 1 : p.foot === 'L' ? 1 : -1;
    p.adiCmd = 3; p.adiEm = this.tick; p.adiA = vem - s * M.disfarca;
    p.disfarce = false;
    this.events.push({ type: 'disfarce', team: p.team, id: p.id });
    this.enganaPerto(p, 'lado', s, 0.75);
  },

  // Quem marca de perto pode ir na finta de p, feita sem drible do catálogo (carry.js, skillFeint).
  enganaPerto(p, tipo, lado, forca) {
    const c = Math.cos(p.facing), s = Math.sin(p.facing);
    this.skillFeint(p, { h0: p.facing, fx: c, fz: s, opts: {}, engana: 0.4 + 0.6 * this.attr(p, 'dribbling') }, { tipo, lado, t: 0, janela: [0, 1], forca });
  },

  // Bola no alto e LT segurado: briga com o corpo pelo lugar onde ela vai cair. Quem segura o lugar cede menos na
  // trombada (bodies.js, firmeza) e leva vantagem pelo alto (heading.js). true: já andou neste passo.
  disputaNoAlto(p, input, dt) {
    if (!input.closeHeld || input.sprint || this.owner || this.ball.y < M.alto || this.crossAim) return false;
    const q = this.marcadorPerto(p, M.briga);
    if (!q) return false;
    const ex = q.x - p.x, ez = q.z - p.z, e = Math.hypot(ex, ez) || 1;
    p.shield = true; p.shieldX = ex / e; p.shieldZ = ez / e;
    if (this.passTarget === p) return false; // (o passe é para ele: já vai ao encontro dela)
    const T = this.intercept(p);
    this.steerTo(p, T.x, T.z, PLAYER.sprintSpeed, dt, 1);
    return true;
  },
};
