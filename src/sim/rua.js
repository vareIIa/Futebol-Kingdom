// O jogo de quadra (campo.js, QUADRA): futsal, gaiola, golzinho, dupla e mano a mano. O corpo,
// a bola, o drible e o chute são os do campo; aqui está o que muda: a saída, a beira, as
// cobranças, como a partida acaba e a Moral. A cabeça dos times está em quadra.js.
//
//   m.regra  { gols, tempo, moral }: acaba no primeiro a `gols` e/ou em `tempo` segundos de bola
//            rolando (0: não conta). Empatado na hora, o próximo gol decide ('ouro').
//   m.rua    { ouro, moral: [0 a 1, 0 a 1], quente, chute }  chute: de quem e de onde (x, no
//            sentido do ataque dele) a bola saiu para o gol · dono: o último time que a teve
//
// Moral: quem dribla, rouba, tabela e defende enche a do time. Cheia, vira bola quente por
// alguns segundos: chuta mais forte e o próximo gol vale 2, de quem for. Esquentar e perder a
// bola é dar o presente ao outro.
import { Math } from '../core/mat.js';
import { BALL, RUA } from '../config.js';
import { CAMPO, HL, HW, GHW, GH, RAIO, MARCA, DIST } from './campo.js';
import { attackDir } from './sides.js';
import { clamp, distPointSeg } from './util.js';
import { SHOTS } from './kicks.js';
import { tocouESaiu } from './quadra.js';

const R = BALL.radius;
const dentro = (x) => x > HL - CAMPO.zona - 0.3; // x no sentido do ataque

// A bola na parede: volta com quase tudo, menos na boca do gol. Devolve a força da batida
// (m/s; 0: não bateu). Serve também à previsão (match.js, ballPath).
export function parede(b) {
  const lx = HL - R, lz = HW - R, ax = Math.abs(b.x), az = Math.abs(b.z);
  let v = 0;
  if (az > lz) {
    const s = Math.sign(b.z);
    b.z = s * lz;
    if (b.vz * s > 0) { v = b.vz * s; b.vz *= -RUA.volta; b.vx *= RUA.raspa; b.spinY *= 0.4; }
  }
  if (ax > lx && !(az < GHW && b.y < GH)) {
    const s = Math.sign(b.x);
    b.x = s * lx;
    if (b.vx * s > 0) { v = Math.max(v, b.vx * s); b.vx *= -RUA.volta; b.vz *= RUA.raspa; b.spinY *= 0.4; }
  }
  if (b.y > RUA.teto && b.vy > 0) { b.y = RUA.teto; b.vy *= -0.25; b.vx *= 0.7; b.vz *= 0.7; } // a rede de cima
  return v;
}

export const ruaMethods = {
  comecaRua(meio) {
    this.qd = null;
    if (meio) this.time = meio.time;
    return { ouro: !!(meio && meio.ouro), moral: meio ? meio.moral.slice() : [0, 0], quente: 0, chute: { team: -1, x: 0 }, muro: null, dono: -1 };
  },

  // A bola encostou na parede neste passo.
  naParede() {
    const b = this.ball, v = parede(b);
    if (!v) return;
    if (v > RUA.batida) this.events.push({ type: 'wall', speed: v, x: b.x, y: b.y, z: b.z });
    if (!this.owner && this.lastTouch) this.rua.muro = this.lastTouch.id;
  },

  // ---------- saída e cobranças ----------

  // Saída do meio: a bola é do mais adiantado e ele já sai jogando. Sem goleiro, quem levou o
  // gol sai da frente do próprio gol (do meio, sem ninguém atrás, eram três segundos até outro).
  saidaNaQuadra(team, curta) {
    const deTras = !CAMPO.goleiro && this.score[0] + this.score[1] > 0, bx = deTras ? 2 - HL : 0;
    this.limpaLance();
    this.ball.place(bx * attackDir(team), 0);
    this.rua.quente = 0; this.rua.muro = null; this.rua.chute.team = -1;
    const quem = this.vaga(team, deTras ? 0 : this.lados - 1);
    for (const p of this.players) {
      const dir = attackDir(p.team), rx = p === quem ? bx - 0.45 : Math.min(p.homeX * HL, p.team === team ? -1 : -RAIO - 0.6);
      p.resetState();
      p.x = rx * dir; p.z = p === quem ? 0 : p.homeZ * HW * dir;
      p.facing = dir === 1 ? 0 : Math.PI;
      p.savePrev();
    }
    this.daBola(quem, 0);
    this.preparaSaida(quem, curta);
  },

  // A bola é de p, livre para jogar daqui a `espera` segundos.
  daBola(p, espera) {
    for (const u of this.users) u.controlled = this.soloPlayer(u); // sem vaga fixa, null: setOwner escolhe
    this.setOwner(p);
    this.firstTouch = this.forceTouch = false; // (ela já está parada na frente dele)
    for (const u of this.users) if (!u.lock && !u.controlled) u.controlled = this.livrePerto(u.team, this.ball.x, this.ball.z);
    this.attachBall(1);
    this.ball.savePrev();
    this.phase = 'restart'; this.phaseT = espera;
    this.benchDue = false;
  },

  // kind: 'kickin' (lateral e escanteio, com o pé) | 'goalkick' | 'freekick' | 'penalty'
  cobraNaQuadra(team, x, z, kind, taker) {
    const dir = attackDir(team);
    this.advantage = null; this.rua.chute.team = -1;
    // Meta: o goleiro joga com as mãos. Sem goleiro, o último sai com ela da frente do gol.
    if (kind === 'goalkick') {
      const k = this.keeper(team), p = k || this.nearestOutfield(team, -dir * HL, 0, null) || this.vaga(team, 0);
      p.resetState();
      p.x = -dir * (HL - (k ? 1 : 1.6)); p.z = 0; p.facing = dir === 1 ? 0 : Math.PI;
      this.ball.place(p.x + dir * 0.45, 0);
      this.abreEspaco(team, p.x, 0, p);
      this.daBola(p, RUA.repoe);
      return;
    }
    const p = taker && !taker.sentOff ? taker : this.nearestOutfield(team, x, z, null) || this.vaga(team, this.lados - 1);
    this.ball.place(x, z);
    p.resetState();
    // De frente para o gol na falta e no pênalti; na beira, do lado de fora da linha.
    const a = kind === 'kickin' ? Math.atan2(-z, -x * 0.4) : Math.atan2(-z, dir * HL - x);
    p.x = x - Math.cos(a) * 0.5; p.z = z - Math.sin(a) * 0.5; p.facing = a;
    if (kind === 'penalty') {
      for (const q of this.players) {
        if (q === p) continue;
        q.resetState();
        if (q === this.keeper(1 - team)) { q.x = dir * (HL - 0.4); q.z = 0; } else {
          q.x = dir * (HL - MARCA - 2.2 - (q.slot % 2) * 1.1); q.z = ((q.id % 5) - 2) * HW * 0.3;
        }
        q.facing = Math.atan2(z - q.z, x - q.x);
      }
    } else this.abreEspaco(team, x, z, p);
    // Falta sem goleiro no gol: a bola é dele e o jogo segue (chute direto ali seria gol certo).
    if (kind === 'freekick' && !CAMPO.goleiro) return this.daBola(p, RUA.cobra);
    for (const u of this.users) { u.buf = null; if (!u.lock) u.controlled = null; }
    this.setOwner(p);
    for (const u of this.users) if (!u.lock && !u.controlled) u.controlled = this.livrePerto(u.team, x, z);
    this.beginSetPiece(p, kind);
    this.attachBall(1);
    this.phase = 'restart'; this.phaseT = kind === 'penalty' ? 1.2 : RUA.cobra;
    this.benchDue = false;
  },

  // Quem defende fica a DIST da bola.
  abreEspaco(team, x, z, menos) {
    for (const p of this.players) {
      if (p === menos || p.team === team) continue;
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), l = Math.hypot(x, z) || 1;
      if (d >= DIST) continue;
      const ux = d > 0.05 ? dx / d : -x / l, uz = d > 0.05 ? dz / d : -z / l;
      p.resetState();
      p.x = clamp(x + ux * DIST, -HL + 0.5, HL - 0.5); p.z = clamp(z + uz * DIST, -HW + 0.5, HW - 0.5);
      p.facing = Math.atan2(z - p.z, x - p.x);
    }
  },

  // ---------- gol ----------

  // Sem goleiro, o gol só vale chutado de dentro da zona (ou levado até lá, ou desviado por quem
  // defende). Não valeu: a bola é de quem defende.
  valeGol(team) {
    const S = this.rua.chute;
    if (CAMPO.goleiro || this.owner || S.team !== team || dentro(S.x) || (this.lastTouch && this.lastTouch.team !== team)) return true;
    this.stopPlay({ team: 1 - team, x: 0, z: 0, kind: 'goalkick' });
    this.events.push({ type: 'out', kind: 'longe', team: 1 - team });
    return false;
  },

  // Chute de p agora valeria? (para a tela avisar)
  naZona(p) { return CAMPO.goleiro || dentro(this.ball.x * attackDir(p.team)); },

  // Quanto vale o gol que acabou de sair. Quem sofreu ganha um pouco de Moral.
  pesoDoGol(team) {
    const Q = this.rua, vale = Q.quente > 0 ? 2 : 1;
    Q.quente = 0;
    this.ganha(1 - team, RUA.moral.sofreu);
    return vale;
  },

  // ---------- fim ----------

  ruaAcabou() {
    const { gols, tempo } = this.regra, [a, b] = this.score;
    return a !== b && (this.rua.ouro || (gols > 0 && Math.max(a, b) >= gols) || (tempo > 0 && this.time >= tempo));
  },

  // Relógio, bola quente e o botão da Moral (uma vez por passo de bola rolando).
  stepRua(dt) {
    const Q = this.rua, { tempo } = this.regra;
    if (Q.quente > 0 && this.phase === 'play' && (Q.quente -= dt) <= 0) { Q.quente = 0; this.events.push({ type: 'esfriou' }); }
    for (const u of this.users) if (u.input.moralPressed && !u.input.chipHeld && !u.input.closeHeld && !u.lockOut) this.esquenta(u.team); // (com LB ou LT é drible: comandos.js)
    if (!tempo || this.phase !== 'play' || Q.ouro || this.time < tempo || this.time < this.tiroAte) return; // (chute no ar: espera)
    if (this.score[0] === this.score[1]) { Q.ouro = true; this.events.push({ type: 'ouro' }); return; }
    this.stopPlay({ kind: 'end' });
    this.events.push({ type: 'whistle', half: 2 });
  },

  // ---------- Moral ----------

  // nome: o lance, para a tela dizer o que encheu.
  ganha(team, v, nome = '') {
    const Q = this.rua;
    if (!this.regra.moral || Q.moral[team] >= 1) return;
    Q.moral[team] = Math.min(1, Q.moral[team] + v);
    if (nome) this.events.push({ type: 'lance', team, nome });
    if (Q.moral[team] >= 1) this.events.push({ type: 'moral', team });
  },

  podeEsquentar(team) { return this.regra.moral && this.rua.moral[team] >= 1 && !(this.rua.quente > 0) && this.phase === 'play'; },

  esquenta(team) {
    if (!this.podeEsquentar(team)) return false;
    this.rua.moral[team] = 0; this.rua.quente = RUA.quente;
    this.events.push({ type: 'quente', team });
    return true;
  },

  // O que cada lance rende: lê os eventos deste passo (a partir de e0).
  contaMoral(e0) {
    const Q = this.rua, G = RUA.moral, n = this.events.length;
    for (let i = e0; i < n; i++) {
      const e = this.events[i];
      if (e.type === 'beaten' && e.skill) { e.skill === 'caneta' ? this.ganha(e.team, G.caneta, 'caneta') : this.ganha(e.team, G.drible, 'drible'); this.embala(this.owner); }
      else if (e.type === 'fooled') { this.ganha(1 - e.team, G.finta, 'finta'); this.embala(this.players[e.by]); }
      else if (e.type === 'tackle' && e.won && e.kind !== 'loose') this.ganha(e.team, G.bote, 'bote');
      else if (e.type === 'save') this.ganha(e.team, G.defesa, 'defesa');
    }
    const o = this.owner;
    if (!o) return;
    // Sem goleiro, perder a bola lá na frente era gol certo: quem perdeu volta com gana.
    if (Q.dono !== o.team) {
      if (!CAMPO.goleiro && this.phase === 'play') for (const p of this.players) p.raca = p.team === o.team ? 0 : this.time + RUA.raca[0];
      Q.dono = o.team;
    }
    // A bola chegou a alguém pela parede.
    if (Q.muro !== null) { if (Q.muro !== o.id && this.players[Q.muro].team === o.team) this.ganha(o.team, G.parede, 'parede'); Q.muro = null; }
  },

  // Sem goleiro, quem marca é o goleiro. Com o chute armado, o bote joga a perna na linha dele:
  // aqui, o ponto dela mais perto de p (null: não alcança).
  linhaDoChute(p) {
    const o = this.owner, K = o && o.team !== p.team && o.kick;
    if (!K || !SHOTS.has(K.kind)) return null;
    const b = this.ball, ux = Math.cos(K.dir), uz = Math.sin(K.dir), rx = p.x - b.x, rz = p.z - b.z, ao = rx * ux + rz * uz, per = Math.abs(rz * ux - rx * uz);
    return ao > 0.4 && ao < RUA.tapa.longe && per < RUA.tapa.lado ? { x: b.x + ux * ao, z: b.z + uz * ao, per } : null;
  },

  // A bola chutada pega na perna esticada de p (pe: até onde ela vai agora) e espirra.
  tapaChute(p, pe) {
    const b = this.ball, v = Math.hypot(b.vx, b.vz);
    if (this.owner || pe <= 0 || v < 7 || b.y > 0.6 || !this.lastTouch || this.lastTouch.team === p.team) return false;
    // O caminho da bola neste passo, visto do corpo dele, contra o segmento da perna.
    const ax = b.px + p.x - p.px, az = b.pz + p.z - p.pz, fx = p.x + p.adx * pe, fz = p.z + p.adz * pe;
    const corta = (x0, z0, x1, z1, x, z) => (x1 - x0) * (z - z0) - (z1 - z0) * (x - x0);
    const cruza = corta(p.x, p.z, fx, fz, ax, az) * corta(p.x, p.z, fx, fz, b.x, b.z) < 0 && corta(ax, az, b.x, b.z, p.x, p.z) * corta(ax, az, b.x, b.z, fx, fz) < 0;
    if (!cruza && Math.min(distPointSeg(ax, az, p.x, p.z, fx, fz), distPointSeg(b.x, b.z, p.x, p.z, fx, fz), distPointSeg(fx, fz, ax, az, b.x, b.z)) > RUA.tapa.pega) return false;
    // Volta na normal da perna, com o acaso do contato, e sobe um pouco.
    let nx = -p.adz, nz = p.adx;
    if (b.vx * nx + b.vz * nz > 0) { nx = -nx; nz = -nz; }
    const a = (this.rng() - 0.5) * 1.2, c = Math.cos(a), s = Math.sin(a), mx = nx * c - nz * s, mz = nx * s + nz * c, vn = Math.max(v * 0.4, -(b.vx * mx + b.vz * mz));
    b.vx = (b.vx + vn * mx) * 0.55 + vn * mx * 0.4; b.vz = (b.vz + vn * mz) * 0.55 + vn * mz * 0.4; b.vy = 0.6 + v * 0.12 * this.rng();
    this.espirrou(p, 'legs', v);
    this.ganha(p.team, RUA.moral.defesa, 'defesa');
    return true;
  },

  // Passou pelo marcador: sai dele embalado (match.js, steer).
  embala(p) { if (p) p.raca = Math.max(p.raca, this.time + RUA.finta.embala); },

  // Bola que acabou de sair do pé de p (kicks.js, kick).
  saiuDoPe(p) {
    const S = this.rua.chute;
    S.team = p.team; S.x = this.ball.x * attackDir(p.team);
    this.rua.muro = null;
  },

  // Passe de p para mate (kicks.js, afterPass; q: o chute armado, ou null numa cabeçada): quem tocou sai para receber.
  tocou(p, mate, q) {
    if (q && q.primeira) this.ganha(p.team, RUA.moral.primeira, 'primeira');
    tocouESaiu(this, p, mate, !!(q && q.hold && q.hold.loft));
  },

  // Quanto a bola quente soma no chute (×).
  calor() { return this.rua && this.rua.quente > 0 ? RUA.calor : 1; },
};

// Passe pela parede: para onde mirar (o ponto da batida) e com que velocidade chegar lá para a
// bola sobrar em (tx, tz) a `chega` m/s. A parede devolve menos do que recebe para fora do que ao
// longo dela, e a conta leva isso em conta. lado: 'z' as laterais, 'x' o fundo; s: ±1. null: não dá.
export function peloMuro(ox, oz, tx, tz, lado, s, chega) {
  const lat = lado === 'z', W = s * ((lat ? HW : HL) - R), a = Math.abs(W - (lat ? oz : ox)), c = Math.abs(W - (lat ? tz : tx));
  if (a < 0.4 || c < 0.4) return null;
  const k = ((lat ? tx - ox : tz - oz)) / (a + c * RUA.raspa / RUA.volta); // quanto anda ao longo por metro contra ela
  const ao = (lat ? ox : oz) + k * a, lim = (lat ? HL : HW) - 0.3;
  if (Math.abs(ao) > lim || (!lat && Math.abs(ao) < GHW + 0.4)) return null; // (nem no canto nem dentro do gol)
  const d2 = c * Math.hypot(1, k * RUA.raspa / RUA.volta), perde = Math.hypot(RUA.volta, k * RUA.raspa) / Math.hypot(1, k);
  const v = Math.sqrt(chega * chega + 2 * (BALL.rollDecel + 0.6) * d2) / perde;
  return { x: lat ? ao : W, z: lat ? W : ao, v, d: a * Math.hypot(1, k) + d2, lado, s };
}
