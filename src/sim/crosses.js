// Cruzamento: quem ataca a bola, onde e com que voo ela chega, e a corrida até ela.
// Métodos da partida.
//
// Quem cruza compara, para cada companheiro e cada lugar de onde se finaliza bem, o tempo da
// bola com o dele, o do marcador mais perto e o do goleiro (alvosDoCruzamento): ela vai aonde o
// companheiro chega correndo junto com ela, longe das mãos do goleiro. Quem ataca lê o caminho
// da bola, segura o passo e sai na hora, para subir embalado (atacaCruzamento). A área começa a
// ser atacada quando a perna de quem cruza arma, não quando a bola já está no ar.
//
// Tipos: 'high' (por cima, com curva) · 'near' (tenso, no primeiro pau) · 'low' (rasteiro: é um
// passe forte).
import { Math } from '../core/mat.js';
import { CROSS, KEEPER_AI, MOVE, PLAYER } from '../config.js';
import { HL, BOXW, QUADRA } from './campo.js';
import { tempoAte } from './motion.js';
import { attackDir } from './sides.js';
import { atacaArea } from './tactics-attack.js';
import { angleDiff, clamp, smoothstep } from './util.js';

const V = PLAYER.sprintSpeed, DT = 1 / 30;
const CABECA = 0.35; // chega quem põe a cabeça a essa distância da bola (m)
const EMBALO = 6.6;  // o ritmo de quem ataca a bola: mais rápido, o corpo não acerta o salto (m/s)
const GESTO = 0.6;   // e quanto antes da bola ele já tem de estar indo: o salto (heading.js) (s)
const lerp = (a, b, t) => a + (b - a) * t;

export const crossMethods = {
  // Da ponta, perto da área: dali um lançamento é cruzamento.
  posicaoDeCruzar(p) { return !QUADRA && Math.abs(p.z) > BOXW - 6 && p.x * attackDir(p.team) > HL - 32; },

  // Marcador em cima de quem cruza: a bola bate nele em quais rumos? ([rumo, meia-largura])
  naFrente(D, ox, oz) {
    return D.map((q) => [q, Math.hypot(q.x - ox, q.z - oz)]).filter(([, r]) => r > 0.4 && r < 2.8).map(([q, r]) => [Math.atan2(q.z - oz, q.x - ox), Math.asin(Math.min(0.9, 0.55 / r))]);
  },

  // As melhores chegadas, da melhor para a pior: [{ mate, x, z, t, s }] (vazio: ninguém chega).
  // o: { tipo, mate (só ele), power (0 a 1: do primeiro ao segundo pau), dx, dz e aimed (direcional),
  // falta (s até a bola sair) }.
  alvosDoCruzamento(p, ox, oz, { tipo = 'high', mate = null, power = null, dx = 0, dz = 0, aimed = false, falta = 0 } = {}) {
    const C = CROSS[tipo], T = p.team, dir = attackDir(T), lado = Math.sign(oz * dir) || 1, gk = this.keeper(1 - T);
    const lim = this.deadBall === 'corner' ? HL : this.offLine[T] + 0.1, L = [];
    const Q = this.players.filter((q) => q.team === T && q !== p && (mate ? q === mate : q.role !== 'GK' && !this.absent(q) && !q.busy && q.x * dir <= lim && q.x * dir > HL - 30));
    if (!Q.length) return L;
    const D = this.players.filter((q) => q.team !== T && q.role !== 'GK' && !q.sentOff);
    const tapa = this.naFrente(D, ox, oz);
    const perto = Math.hypot((HL - 6) * dir - ox, lado * dir * 3.5 - oz), longe = Math.hypot((HL - 7) * dir - ox, -lado * dir * 6.5 - oz);
    for (const fx of C.x) for (const fz of C.z) {
      const x = (HL - fx) * dir, z = fz * lado * dir, d = Math.hypot(x - ox, z - oz);
      if (d < 8) continue;
      const t = C.t0 + C.td * d;
      // Perto do gol e de frente; e onde o goleiro não chega a tempo de pegar.
      let b = -0.24 * Math.max(0, Math.hypot(fx, fz) - 6) - 0.05 * Math.max(0, Math.abs(fz) - 5);
      if (gk && fx < KEEPER_AI.gkClaimDepth && Math.abs(fz) < 9.5) b -= 1.8 * clamp((t + 0.1 - 0.16 - tempoAte(gk, x, z, V, MOVE.keeper.go, 0.6)) / 0.4, 0, 1);
      if (tapa.length) { const a = Math.atan2(z - oz, x - ox); if (tapa.some(([c, w]) => Math.abs(angleDiff(c, a)) < w)) b -= 1.5; }
      if (power !== null) b -= 0.07 * Math.abs(d - lerp(perto, longe, power));
      if (aimed) b += 0.8 * ((x - ox) * dx + (z - oz) * dz) / d;
      let td = 9;
      for (const q of D) td = Math.min(td, tempoAte(q, x, z, V, 1, CABECA) + 0.12);
      for (const q of Q) {
        const ta = tempoAte(q, x, z, EMBALO, 1, CABECA), folga = t + falta - ta, l = Math.hypot(x - q.x, z - q.z);
        if (folga < -0.2 && !mate) continue;
        // Chega a tempo (de longe, com sobra: a bola erra mais), antes do marcador e no embalo,
        // correndo para o gol (não parado, esperando).
        const s = b - 5 * Math.max(0, 0.04 + 0.009 * Math.max(0, d - 16) - folga) - 0.25 * Math.max(0, folga - 1) + 1.1 * clamp((td - ta) / 0.5, -1, 1) + 0.7 * smoothstep(1, 4.5, l) * (0.5 + 0.5 * (x - q.x) * dir / Math.max(l, 0.1));
        L.push({ mate: q, x, z, t, s });
      }
    }
    return L.sort((a, c) => c.s - a.s);
  },

  // A saída da bola para a melhor chegada, contando quem a corta no caminho; marca quem ataca
  // (crossAim). previa: só o rumo e a força, enquanto o botão está apertado. Devolve { A, v, tipo },
  // ou null: ninguém chega.
  cruza(p, ox, oz, o, err, previa = false) {
    const L = this.alvosDoCruzamento(p, ox, oz, o), tipo = o.tipo || 'high';
    if (!L.length && !o.mate) return null;
    // (Pediram para este e ele não chega a lugar nenhum da área: vai à frente dele.)
    let A = L[0] || { mate: o.mate, x: o.mate.x + o.mate.vx, z: o.mate.z + o.mate.vz, s: 0 };
    if (previa) {
      const dx = A.x - ox, dz = A.z - oz, d = Math.hypot(dx, dz), v = this.velCruza(tipo, d);
      return { A, tipo, v: [dx / d * v * 0.92, v * 0.4, dz / d * v * 0.92, 0] };
    }
    // (O voo de verdade dos quatro melhores lugares diferentes: ali o companheiro tem ângulo para
    // cabecear? Alguém corta no caminho, como o marcador à frente dele: bate mais por baixo, e a
    // bola passa por cima.)
    const vistos = [];
    let bs = -Infinity, forca = 1, cortam = 0;
    for (const c of L) {
      if (vistos.length > 3 || c.s < bs) break;
      if (vistos.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < 2.4)) continue;
      vistos.push(c);
      for (let f = 1; f > 0.75; f -= 0.12) {
        const v = this.crossPlan(p, ox, oz, c.x, c.z, tipo, f), corte = this.cortada(p.team, ox, oz, v, Math.hypot(c.x - ox, c.z - oz));
        const s = c.s - 1.5 * (1 - f) - corte - (this.contatoAereo(c.mate, 0, 0, this.vooDe(ox, oz, v)) ? 0 : 1.5);
        if (s > bs) { bs = s; A = c; forca = f; cortam = corte; }
        if (corte < 0.2) break;
      }
    }
    // Tenso, com o primeiro homem no caminho: levanta a bola. Se é o goleiro que a alcança, vai para
    // quem estiver melhor, em qualquer lugar da área.
    if (tipo === 'near' && cortam > 0.9) return this.cruza(p, ox, oz, { ...o, tipo: 'high', power: cortam > 2 ? null : 0 }, err) || { A, tipo, v: this.crossPlan(p, ox, oz, A.x, A.z, tipo, forca, A.mate.id, err) };
    return { A, tipo, v: this.crossPlan(p, ox, oz, A.x, A.z, tipo, forca, A.mate.id, err) };
  },

  // Rasteiro (passe forte, da ponta): o companheiro que chega à bola antes de todos, e onde. Olha a área
  // em leque; em cada rumo segue a bola do pé até o companheiro, com a folga do adversário que mais perto
  // fica de cortá-la. Devolve { mate, x, z, d } ou null: ninguém chega.
  alvoRasteiro(p, ox, oz, { power = 0, dx = 0, dz = 0, aimed = false, falta = 0 } = {}) {
    const meu = p.team, dir = attackDir(meu), lim = this.offLine[meu] + 0.1, va = this.arriveFn(power, true), quer = lerp(10, 22, power);
    const Q = this.players.filter((q) => q.team === meu && q !== p && q.role !== 'GK' && !this.absent(q) && !q.busy && q.x * dir <= lim && q.x * dir > HL - 28);
    const D = this.players.filter((q) => q.team !== meu && !q.sentOff && !q.busy), a0 = aimed ? Math.atan2(dz, dx) : Math.atan2(-oz, (HL - 10) * dir - ox);
    const tapa = this.naFrente(D, ox, oz);
    let A = null, bs = -Infinity;
    for (let i = -10; i <= 10; i++) {
      const a = a0 + 0.1 * i, ux = Math.cos(a), uz = Math.sin(a);
      let folga = tapa.some(([c, w]) => Math.abs(angleDiff(c, a)) < w) ? -0.3 : 0.35;
      for (let r = 1.5; r < 28 && folga > -0.6; r += 1.5) {
        const x = ox + ux * r, z = oz + uz * r, fx = HL - x * dir, t = this.rollTime(r, va(r));
        if (fx < 2.5 || z * oz < 0 && Math.abs(z) > 14) break;
        for (const q of D) folga = Math.min(folga, (q.role === 'GK' ? tempoAte(q, x, z, V, MOVE.keeper.go, 0.9) + 0.16 : tempoAte(q, x, z, V, 1, 0.7) + 0.1) - t);
        if (r < 6 || fx > 20 || Math.abs(z) > 16) continue;
        // Perto do gol e de frente, com a linha livre, na direção e à distância pedidas, correndo para o gol.
        const b = 5 * folga - 0.08 * Math.max(0, Math.hypot(fx, z) - 8) - 0.05 * Math.max(0, Math.abs(z) - 6) - 0.05 * Math.abs(r - quer) + (aimed ? 1.2 * Math.cos(a - a0) : 0);
        for (const q of Q) {
          // (Chega a tempo, e o embalo de agora não o leva para longe dali.)
          const T = t + falta;
          if (tempoAte(q, x, z, V, 1, 0.4) + 0.1 > T || Math.hypot(x - q.x - q.vx * T, z - q.z - q.vz * T) > 0.4 + 5 * T * T) continue;
          const l = Math.hypot(x - q.x, z - q.z), s = b + 0.4 * smoothstep(1, 4, l) * (0.5 + 0.5 * (x - q.x) * dir / Math.max(l, 0.1));
          if (s > bs) { bs = s; A = { mate: q, x, z, d: r }; }
        }
      }
    }
    return A;
  },

  velCruza(tipo, d) { const C = CROSS[tipo]; return Math.min(C.vMax, C.v0 + C.vd * d); },

  // Quanto pesa contra esta bola quem a corta antes de ela chegar ao ponto, a d metros (0: ninguém):
  // o goleiro (a mesma conta de claimHigh, keeper.js) ou um defensor de cabeça, no caminho. (Perto
  // do ponto já é disputa com quem ataca, contada em alvosDoCruzamento.)
  cortada(T, ox, oz, v, d) {
    const g = this.ghost, dir = attackDir(T), alto = PLAYER.headMax;
    let pior = 0;
    g.x = ox; g.y = this.ball.y; g.z = oz; g.vx = v[0]; g.vy = v[1]; g.vz = v[2]; g.spinY = v[3];
    for (let t = DT, r = 0; t < 3 && r < d - 0.8; t += DT) {
      g.step(DT); r = Math.hypot(g.x - ox, g.z - oz);
      if (g.y > alto + 0.1) continue;
      for (const q of this.players) {
        if (q.team === T || q.sentOff || q.busy) continue;
        if (q.role === 'GK') {
          if (g.vy < 0 && HL - g.x * dir < KEEPER_AI.gkClaimDepth && Math.abs(g.z) < 9.5 && t - 0.16 > tempoAte(q, g.x, g.z, V, MOVE.keeper.go, 0.6)) return 2.5;
        } else if (r < d - 3.5 && Math.hypot(g.x - q.x, g.z - q.z) < 8) pior = Math.max(pior, clamp((t - 0.05 - tempoAte(q, g.x, g.z, V, 1, 0.6)) / 0.2, 0, 1));
      }
    }
    return 1.8 * pior;
  },

  // O caminho da bola que sai de (ox, oz) com v (como o de ballPath).
  vooDe(ox, oz, v) {
    const g = this.ghost, P = this.voo;
    g.x = ox; g.y = this.ball.y; g.z = oz; g.vx = v[0]; g.vy = v[1]; g.vz = v[2]; g.spinY = v[3];
    for (let i = 0; i < P.n; i++) { g.step(DT); P.x[i] = g.x; P.y[i] = g.y; P.z[i] = g.z; }
    return P;
  },

  // Saída da bola para passar por (tx, tz) na altura certa, com a curva do pé e o arrasto do ar
  // (kicks.js, solveArc). forca: menos de 1, bola mais alta. err: { a: desvio de rumo (rad), r:
  // erro de alcance (m) }. O ponto marcado é o pretendido, sem o erro: quem ataca lê a bola de verdade.
  crossPlan(p, ox, oz, tx, tz, tipo, forca = 1, id = -1, err = null) {
    const C = CROSS[tipo];
    this.crossAim = id >= 0 ? { x: tx, z: tz, id } : null; // (sem ninguém marcado não há quem ataque)
    this.mirou(tx, tz);
    if (err) {
      const c = Math.cos(err.a), s = Math.sin(err.a), rx = tx - ox, rz = tz - oz, l = Math.hypot(rx, rz) || 1, k = Math.max(0.5, (l + err.r) / l);
      tx = ox + (rx * c - rz * s) * k; tz = oz + (rx * s + rz * c) * k;
    }
    const giro = this.curlOf(p, C.giro, 14) * (p.kickFam === 'cruzfora' ? -1 : 1); // (de três dedos a bola curva para o outro lado)
    const v = this.solveArc(ox, oz, tx, tz, C.y, this.velCruza(tipo, Math.hypot(tx - ox, tz - oz)) * forca, giro, this.deadBall === 'corner' ? PLAYER.spCornerVMax : CROSS.vTopo);
    v[4] = C.top;
    return v;
  },

  // Erro do cruzamento pela nota de passe (o que a situação acrescenta vem em
  // kickUnderPressure). O humano erra menos: a mira é dele.
  crossError(p, human = false) {
    const k = 0.9 * this.nota(p, 'cruza') * (human ? 0.6 : 1);
    return { a: (this.rng() - 0.5) * 2 * k * CROSS.erroRumo, r: (this.rng() - 0.5) * 2 * k * CROSS.erroAlcance };
  },

  // Cruza para mate; com opt.livre, no contato vale quem estiver chegando melhor.
  crossTo(p, mate, tag = 'cross', opt = {}) {
    if (p.kick) return;
    if (this.throwInBy(p)) { this.throwTo(p, mate); return; }
    const tipo = opt.type || 'high';
    let voo = tipo;
    if (tipo === 'low') this.passTo(p, mate, { driven: true });
    else {
      const err = this.crossError(p), gesto = { tag: 'cross', variant: tipo };
      this.queueKick(p, 'lob', (ox, oz) => {
        const o = { tipo, power: opt.power ?? null, falta: p.kick ? p.kick.t : 0 };
        const R = (opt.livre && this.cruza(p, ox, oz, o, err)) || this.cruza(p, ox, oz, { ...o, mate }, err);
        p.kickVariant = gesto.variant = voo = R.tipo;
        return R.v;
      }, mate, gesto);
      atacaArea(this, p.team);
    }
    if (p.kick) { p.kick.tag = tag; p.kickVariant = voo; }
  },

  // Cruza para um ponto (escanteio sem ninguém bem colocado): vai nele quem estiver mais perto.
  crossToPoint(p, tx, tz, tipo = 'high') {
    if (p.kick) return;
    const q = this.nearestOutfield(p.team, tx, tz, p), err = this.crossError(p);
    this.queueKick(p, 'lob', (ox, oz) => this.crossPlan(p, ox, oz, tx, tz, tipo, 1, q ? q.id : -1, err), q, { tag: 'cross', variant: tipo });
    if (p.kick) { p.kick.tag = 'cross'; p.kickVariant = tipo; }
  },

  // De onde p cabeceia melhor a bola que vem, no caminho dela: onde o corpo tem de estar (x, z), com
  // a testa na bola (bx, bz), quando (t) e em quanto tempo ele chega (ta); null: não chega.
  // (ox, oz): quanto o direcional desloca o ponto (m). P: o caminho dela, se ainda não saiu (vooDe).
  contatoAereo(p, ox = 0, oz = 0, P = this.ballPath()) {
    const dir = attackDir(p.team), alto = PLAYER.headMax - 0.1;
    let A = null, bs = -Infinity;
    for (let i = 1; i < P.n; i++) {
      if (P.y[i] > alto || P.y[i] >= P.y[i - 1]) continue;
      if (P.y[i] < 1.2) break;
      const t = (i + 1) * DT, bx = P.x[i], bz = P.z[i], s = -0.12 * Math.hypot(HL - bx * dir, bz) - 0.7 * t - 0.6 * Math.abs(P.y[i] - 2.1);
      if (s <= bs || tempoAte(p, bx, bz, V, 1, 2 * CABECA) > t + 0.02) continue;
      const N = this.corpoNaBola(p, P, i, DT), x = N ? N.x + ox : 0, z = N ? N.z + oz : 0, ta = N ? tempoAte(p, x, z, EMBALO, 1, 0.12) : 9;
      if (ta > t + 0.02) continue;
      const S = s - 3 * Math.max(0, 0.12 - t + ta); // (em cima da hora, melhor o ponto seguinte)
      if (S > bs) { bs = S; A = { x, z, bx, bz, t, ta, s }; }
    }
    return A;
  },

  // A bola saiu, com o erro dela: segue sendo de quem foi mirado, se ele chega; senão, vai nela
  // quem chega melhor (a que passou do primeiro homem é de quem vem atrás).
  quemAtaca(p, mate) {
    let best = mate, A = this.contatoAereo(mate), bs = -Infinity;
    if (!A) for (const q of this.players) {
      if (q.team !== p.team || q === p || q.role === 'GK' || q.busy || q.sentOff || (this.offside && this.offside.has(q.id))) continue;
      const B = this.contatoAereo(q);
      if (B && B.s > bs) { bs = B.s; best = q; A = B; }
    }
    // Do outro lado, o que chega antes ao mesmo lugar sobe com ele (disputaCruzamento).
    const c = this.crossAim;
    let td = Infinity;
    c.id = best.id; c.em = this.time; c.def = -1;
    for (const q of this.players) {
      if (q.team === p.team || q.role === 'GK' || q.busy || q.sentOff || q.hum) continue;
      const t = tempoAte(q, A ? A.bx : c.x, A ? A.bz : c.z, V, 1, 0.5);
      if (t < td) { td = t; c.def = q.id; }
    }
    return best;
  },

  // Defensor que disputa o cruzamento: leu a bola, vai ao mesmo ponto pelo lado do gol, colado em
  // quem ataca, e salta com ele. false: não é ele (ou ainda está lendo).
  disputaCruzamento(p, dt) {
    const c = this.crossAim;
    if (!c || c.def !== p.id || this.owner || this.ball.y < 0.5 || this.time - c.em < this.levelOf(p.team).lag) return false;
    const q = this.players[c.id], no = q.action === 'acro' ? { bx: q.acroX, bz: q.acroZ } : q.acro; // (vai de bicicleta: não entra debaixo do pé dele, fecha o gol)
    const A = no || this.contatoAereo(q), x = A ? A.bx : c.x, z = A ? A.bz : c.z, gx = -attackDir(p.team) * HL - x, l = Math.hypot(gx, z) || 1, k = no ? 1.3 : 0.5;
    this.steerTo(p, x + gx / l * k, z - z / l * k, V, dt, 2.5);
    return true;
  },

  // Quem ataca a bola do cruzamento: sobra tempo, segura o passo, de lado (vendo a bola e já virado
  // para onde vai) e guardando distância para embalar, e sai na hora, no ritmo que o põe no ponto
  // junto com ela. false: não chega.
  atacaCruzamento(p, dt, ox = 0, oz = 0) {
    const A = this.contatoAereo(p, ox, oz);
    if (!A) return false;
    const dx = A.x - p.x, dz = A.z - p.z, d = Math.hypot(dx, dz), vai = Math.atan2(dz, dx), bola = Math.atan2(this.ball.z - p.z, this.ball.x - p.x);
    const cedo = d > 0.5 && A.t - Math.max(A.ta, GESTO) > (p.speed > 3.5 ? 0.3 : 0.12 + 0.1 * (1 - Math.cos(angleDiff(p.facing, vai)))); // (de costas, demora mais a sair)
    if (cedo) this.steer(p, dx, dz, clamp(0.6 * d / A.t, 1, 3) * clamp((d - 2.4) / 2, 0.1, 1), dt);
    else this.anda(p, dx, dz, Math.min(this.ritmo(p, V), 1.04 * d / A.t), dt);
    if (cedo || d < 0.6) this.faceAng(p, bola + (cedo ? clamp(angleDiff(bola, vai), -1.2, 1.2) : 0), dt);
    return true;
  },
};
