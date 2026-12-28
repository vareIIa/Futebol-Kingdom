// A saída de bola, do lugar de cada um até a bola rolar. Métodos da partida.
//
//   antes do apito   fase 'kickoff': cada um chega ao seu lugar e se aquece do seu jeito
//                    (pula, alonga, solta os braços, dá uma corridinha e volta). No fim todos
//                    param e firmam a base. Nenhum comando vale.
//   depois do apito  fase 'play', com this.saida ainda de pé: só quem tem a bola joga. Os
//                    outros esperam no próprio campo, o adversário fora do círculo, e o
//                    relógio não anda. Acaba quando a bola sai do lugar.
//
// this.saida: null com a bola em jogo, ou { n, t, dur, quem, x, z, P }: a quantas saídas,
// há quanto tempo, quando apita, de quem é a bola, onde ele estava e o roteiro de cada um.
// O gesto em curso vai em p.mood 'aquece' com p.aquece (nome, em GESTOS) e p.aqLado, para o
// desenho (render/anim/gestures/aquece.js). O gerador da partida não é usado: quem faz o quê
// sai do jogador, da semente e do número da saída, e é igual nas duas máquinas.
import { Math } from '../core/mat.js';
import { PLAYER, RUA, SAIDA } from '../config.js';
import { ALCANCE, HL, HW, QUADRA, RAIO } from './campo.js';
import { corpos } from './bodies.js';
import { attackDir } from './sides.js';
import { clamp, makeRng } from './util.js';

// Quanto dura cada gesto (s) e, nos que se repetem, o mínimo que ainda vale a pena.
export const GESTOS = {
  pulinho: [2.3, 1.2], salto: [2.3], corre: [2.2, 1.3], coxa: [3.1], joelho: [2.7], posterior: [3], afundo: [3.6], tronco: [2.7, 1.6], bracos: [2.4, 1.4],
  ombro: [2.6], pendulo: [2.7, 1.8], solta: [2.1, 1.3], pescoco: [2.4], chuteira: [3.2], palmas: [1.7, 1], toca: [2.1], luvas: [2, 1.2], bola: [3, 1.8],
};
// Quem faz o quê: no começo de cada tempo, só os curtos depois de um gol, o goleiro e quem vai sair.
const INTEIRO = ['salto', 'coxa', 'bracos', 'posterior', 'pulinho', 'tronco', 'joelho', 'corre', 'afundo', 'ombro', 'pendulo', 'chuteira', 'pescoco', 'solta', 'palmas'];
const CURTO = ['pulinho', 'palmas', 'solta', 'corre', 'bracos', 'salto'];
const GOLEIRO = ['toca', 'luvas', 'bracos', 'salto', 'ombro', 'corre', 'afundo'];
const NA_BOLA = ['bola', 'pescoco', 'pulinho', 'bola'];

const ACABA = 0.45; // o gesto que tem de parar no meio se desfaz em tanto (s)

const mede = (p, x, z) => Math.hypot(x - p.x, z - p.z);

export const saidaMethods = {
  // Todos já estão no lugar (kickoff, saidaNaQuadra): parte deles volta uns passos para chegar
  // andando, e cada um ganha o seu roteiro. gol: recomeço depois de um; quem: sai com a bola.
  preparaSaida(quem, gol) {
    const n = ++this.saidas, [jogo, depois] = QUADRA ? SAIDA.quadra : SAIDA.campo;
    const dur = this.acabouOTempo() ? SAIDA.ultima : gol ? depois : jogo;
    // Um baralho de gestos por time: dois vizinhos não fazem a mesma coisa.
    const baralho = [0, 1].map((T) => {
      const r = makeRng(this.semente + 7919 * n + 101 * T), L = (gol ? CURTO : INTEIRO).slice();
      for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
      return L;
    });
    const P = this.players.map((p) => {
      const r = makeRng(this.semente + 7919 * n + 13007 * (p.id + 1)), S = { x: p.x, z: p.z, fila: [], i: 0, t: 0 };
      const L = p === quem ? NA_BOLA : p.role === 'GK' ? GOLEIRO : baralho[p.team], k = p === quem || p.role === 'GK' ? Math.floor(r() * L.length) : p.slot;
      const gesto = (i) => ({ g: L[(k + i * 11) % L.length], lado: r() < 0.5 ? 0 : 1 }); // (11: passa por todos, seja qual for o baralho)
      if (p !== quem && !p.sentOff) this.vemChegando(p, S, r, gol);
      // Uma corridinha: vai alguns metros e volta de costas, olhando a bola.
      const dir = attackDir(p.team), perto = QUADRA ? 1.6 : 3.4;
      if (!gol && p !== quem && p.role !== 'GK' && r() < SAIDA.pique) {
        const x = Math.min(S.x * dir + perto, p.team === quem.team ? -0.8 : -RAIO - 0.8) * dir;
        if (Math.abs(x - S.x) > 1) S.fila.push({ x, z: S.z, v: PLAYER.jogSpeed * 0.75 }, { x: S.x, z: S.z, v: PLAYER.walkSpeed * 1.3 });
      }
      const veio = S.fila.length > 0; // (quem chega andando assenta os pés antes)
      S.fila.push({ d: (veio ? 0.25 : 0) + r() * (gol ? 0.3 : 0.6) }, gesto(0), { d: 0.15 + 0.35 * r() }, gesto(1), gesto(2), gesto(3), gesto(4));
      return S;
    });
    this.saida = { n, t: 0, dur, quem, x: quem.x, z: quem.z, P };
    this.phase = 'kickoff'; this.phaseT = dur;
  },

  // Quem vem chegando ao lugar: de trás dele no começo do tempo e no time que levou o gol; do
  // lado, no que marcou e volta para o próprio campo.
  vemChegando(p, S, r, gol) {
    const marcou = gol && this.kickoffTeam !== p.team, chance = r(), dist = r(), rumo = r() - 0.5, lado = r() < 0.5 ? -1 : 1;
    if (p.role === 'GK' || chance > (gol ? 0.8 : 0.55)) return;
    const tras = attackDir(p.team) > 0 ? Math.PI : 0, a = tras + (marcou ? lado * (1.1 + 0.6 * rumo) : 1.7 * rumo);
    const d = (1 + 1.7 * dist) * (QUADRA ? 0.6 : 1), x = clamp(S.x + Math.cos(a) * d, -HL + 1, HL - 1), z = clamp(S.z + Math.sin(a) * d, -HW + 1, HW - 1);
    if (mede(p, x, z) < 0.5) return;
    p.x = x; p.z = z;
    // Já vem no passo: parado, ele arrancaria na frente da câmera.
    const v = PLAYER.walkSpeed, l = mede(p, S.x, S.z);
    p.vx = p.pvx = (S.x - x) / l * v; p.vz = p.pvz = (S.z - z) / l * v;
    p.facing = Math.atan2(p.vz, p.vx);
    p.savePrev(); p.ax = p.az = 0;
    S.fila.push({ x: S.x, z: S.z, v: PLAYER.walkSpeed * 1.15 });
  },

  // Um passo antes do apito.
  aquece(dt) {
    const S = this.saida;
    S.t += dt;
    let falta = S.dur - SAIDA.pronto - S.t; // até a hora de parar
    // Com pressa: passe ou chute não joga nada antes do apito, mas o faz sair logo.
    if (falta > ACABA && S.t > SAIDA.pressa && this.users.some(({ input: i }) => i.passPressed || i.shootPressed || i.throughPressed || i.lobPressed)) {
      S.dur -= falta - ACABA; this.phaseT -= falta - ACABA; falta = ACABA;
      for (const p of this.players) if (p.mood === 'aquece') p.moodDur = Math.min(p.moodDur, p.moodT + ACABA);
    }
    for (const p of this.players) {
      if (p.sentOff) continue;
      const q = S.P[p.id], a = q.fila[q.i];
      if (falta <= 0 && !(a && a.x !== undefined)) { this.firma(p, dt); continue; }
      if (!a) this.aguarda(p, dt);
      else if (a.x !== undefined) {
        const d = mede(p, a.x, a.z);
        if (d < 0.2 || (d < 0.5 && q.i + 1 < q.fila.length && q.fila[q.i + 1].x !== undefined)) q.i++;
        this.steerTo(p, a.x, a.z, falta < 0.6 ? PLAYER.jogSpeed : a.v, dt);
      } else if (a.g) {
        this.aguarda(p, dt);
        if (q.t === 0) {
          // Só começa parado e se der para acabar antes do apito.
          if (p.speed > 0.12) continue;
          const [d, min = d] = GESTOS[a.g];
          if (min > falta) { q.i++; continue; }
          p.mood = 'aquece'; p.moodT = 0; p.moodDur = q.d = Math.min(d, falta); p.aquece = a.g; p.aqLado = a.lado;
        }
        if ((q.t += dt) > q.d) { q.t = 0; q.i++; }
      } else { this.aguarda(p, dt); if (p.speed < 0.12 && (q.t += dt) > a.d) { q.t = 0; q.i++; } }
    }
    corpos(this, dt);
    this.passadas(dt);
    this.animFields(dt);
  },

  // Parado, de frente para a bola.
  aguarda(p, dt) {
    this.steer(p, 0, 0, 0, dt);
    if (p !== this.owner && p.speed < 1) this.face(p, this.ball.x, this.ball.z, dt, 0.5);
  },
  firma(p, dt) {
    this.aguarda(p, dt);
    if (p.mood === '' && p !== this.owner && p.role !== 'GK') { p.mood = 'pronto'; p.moodT = 0; p.moodDur = 99; p.moodK = p.id % 3; }
  },

  // O apito. (Com o tempo esgotado, o que vem é o do fim.)
  apita() { if (!this.acabouOTempo()) this.events.push({ type: 'apito', team: this.saida.quem.team }); },

  // Quem não sai com a bola espera por ela; se algo o tirou do lugar, volta.
  esperaBola(p, dt) {
    if (p.busy) return;
    const q = this.saida.P[p.id];
    if (mede(p, q.x, q.z) > (p.speed > 0.3 ? 0.2 : 0.6)) this.steerTo(p, q.x, q.z, PLAYER.walkSpeed, dt);
    else this.firma(p, dt);
  },

  // Até a bola sair, cada time no seu campo e o adversário fora do círculo (quem se controla
  // pode andar). Depois disso, joga-se.
  esperaSaida(dt) {
    const S = this.saida, q = S.quem, b = this.ball;
    S.t += dt;
    const saiu = QUADRA ? this.owner !== q || !!q.kick || mede(q, S.x, S.z) > SAIDA.solta || S.t - S.dur > RUA.espera : this.deadBall !== 'kickoff';
    if (saiu) {
      this.saida = null;
      for (const p of this.players) if (p.mood === 'pronto') p.mood = '';
      return;
    }
    for (const p of this.players) {
      if (p === q || p.sentOff) continue;
      const dir = attackDir(p.team), r = RAIO + 0.3 * ALCANCE;
      if (p.x * dir > -0.4) { p.x = -0.4 * dir; if (p.vx * dir > 0) p.vx = 0; }
      const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz);
      if (p.team === q.team || d >= r || d < 1e-4) continue;
      const ux = dx / d, uz = dz / d, v = p.vx * ux + p.vz * uz;
      p.x = b.x + ux * r; p.z = b.z + uz * r;
      if (v < 0) { p.vx -= v * ux; p.vz -= v * uz; }
    }
  },
};
