// Defesa: bote, carrinho, mergulho do goleiro e troca de jogador (manual,
// por direção e automática). Métodos da partida.
import { Math } from '../core/mat.js';
import { PLAYER, RUA } from '../config.js';
import { HL } from './campo.js';
import { angleDiff, clamp, smoothstep, turnToward, naMao } from './util.js';
import { apice, diveBody } from './keeper.js';

const DV = {}; // corpo do goleiro no mergulho (diveBody)
import { attackDir } from './sides.js';
import { tempoAte } from './motion.js';
import { footAt, lungeFrom, lungeReach, lungeSpeed, lungeStep, lungeTime, lungeTurn } from './lunge.js';

export const defenseMethods = {
  // kind: 'tackle' (bote em pé) | 'slide' (carrinho). style do bote em pé:
  // 'poke' estica o pé (rápido, alcance maior, a bola costuma sair espirrada) ou
  // 'block' entra com o corpo (demora a armar, alcance menor, janela maior e
  // fica com a bola; errar custa mais caro).
  startTackle(p, kind, style = 'poke') {
    if (p.busy || p.tackleCd > 0 || p.sentOff) return;
    // Goleiro com a bola (nas mãos ou no tiro de meta): não existe bote nele.
    if (this.keeperHolds(p)) return;
    const b = this.ball;
    let dx = b.x - p.x, dz = b.z - p.z;
    let d = Math.hypot(dx, dz);
    // Mira onde a bola vai estar quando o pé chegar, não onde ela está agora (quem
    // conduz saía da linha em um décimo de segundo).
    const o = this.owner;
    if (o && o.team !== p.team && d < 6) {
      const t = Math.min(this.tackleTimeTo(p, kind === 'slide' ? 'poke' : style), lungeTime(style));
      dx += o.vx * t; dz += o.vz * t; d = Math.hypot(dx, dz);
    }
    if (d > 6 || d < 0.01) { dx = Math.cos(p.facing); dz = Math.sin(p.facing); } else { dx /= d; dz /= d; }
    const L = this.rua && kind === 'tackle' ? this.linhaDoChute(p) : null;
    if (L && L.per > 0.1) { dx = (L.x - p.x) / L.per; dz = (L.z - p.z) / L.per; } // (o ponto está de lado: per é a distância)
    p.action = kind;
    p.tackleKind = kind === 'tackle' ? style : '';
    p.actionT = kind === 'slide' ? PLAYER.slideTime : lungeTime(style);
    p.adx = dx; p.adz = dz; p.hit = false; p.tackleWon = false;
    lungeFrom(p); p.fresh = true;
    p.tackleCd = 0.5;
    if (p.jockey) p.jockeyT = 0.35; // a vantagem de quem cercava vale durante o bote
  },

  // Em quanto tempo o pé de p chega na bola se ele der o bote agora (s; Infinity:
  // não chega). A bola segue com quem a conduz.
  tackleTimeTo(p, style) {
    const b = this.ball, o = this.owner;
    return lungeReach(p, style, b.x, b.z, o ? o.vx : b.vx, o ? o.vz : b.vz);
  },

  // A bola é do goleiro adversário de p: nas mãos ou parada no tiro de meta (no
  // chão, com os pés, ela é de quem a tirar: goleiro-controle.js).
  keeperHolds(p) {
    const o = this.owner;
    return !!o && naMao(o) && o.team !== p.team;
  },

  // Distância bola–adversário acima da qual o bote ganha (parte sem sorte). A IA
  // usa a mesma conta para escolher a hora do bote.
  tackleWindowFor(p, o, style) {
    let W = PLAYER.tackleWindow;
    if (p.jockeyT > 0 || p.jockey) W -= PLAYER.jockeyWindow;
    if (style === 'block') W -= PLAYER.blockWindow;
    // Proteção com o corpo pesa menos contra quem também entra com o corpo.
    if (o.shield) W += PLAYER.shieldWindow * (style === 'block' ? 0.55 : 1);
    else if (o.close) W += PLAYER.closeWindow;
    if (this.isBehind(p, o)) W += PLAYER.behindWindow;
    if (o.hum) W -= PLAYER.heldWindow * clamp(o.hum.heldT - 1.2, 0, 1);
    W -= (this.attr(p, 'tackling') - 0.5) * 0.12;
    W += (this.attr(o, 'dribbling') - 0.5) * 0.1;
    if (style === 'block') W -= (this.attr(p, 'strength') - this.attr(o, 'strength')) * 0.09;
    return W;
  },

  // Há quanto tempo o jogador humano segura a bola parado (protegendo com o corpo
  // conta metade). Depois de um tempo os adversários param de cercar e entram
  // (ai.js, aiTackle): sem isso ele ficava minutos com ela e o jogo parava.
  trackHeld(dt) {
    const o = this.owner;
    if (!o || o !== this.controlled) { this.heldT = 0; return; }
    if (!this.deadBall) this.heldT = o.speed < 0.8 && !o.kick && !o.busy ? this.heldT + dt * (o.shield ? 0.5 : 1) : Math.max(0, this.heldT - dt * 4);
  },

  // Defensor atrás de quem tem a bola (o corpo dele fica entre o pé e a bola).
  isBehind(p, o) {
    return Math.cos(o.facing) * (p.x - o.x) + Math.sin(o.facing) * (p.z - o.z) < -0.2;
  },

  // Decidiu o bote depois de andar neste passo: o corpo não anda duas vezes.
  lungeWait(p, dt) {
    const wait = p.fresh && (p.x !== p.px || p.z !== p.pz);
    p.fresh = false;
    if (wait) p.actionT += dt;
    return wait;
  },

  updateTackle(p, dt) {
    if (this.lungeWait(p, dt)) return;
    const b = this.ball, block = p.tackleKind === 'block', o = this.owner;
    const el = lungeTime(p.tackleKind) - p.actionT;
    const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz) || 1e-3;
    // O pé acompanha a bola durante o bote (giro limitado): mais o do humano, que recebe ajuda de mira e de chance.
    if (!p.hit && d < 4) {
      const a = turnToward(Math.atan2(p.adz, p.adx), Math.atan2(dz, dx), PLAYER.tackleHoming * (p.hum ? 1 : 0.4) * dt);
      p.adx = Math.cos(a); p.adz = Math.sin(a);
    }
    // Prepara (o corpo baixa e vira), estica: o impulso é só o que falta para o pé chegar.
    const vo = o ? o.vx * p.adx + o.vz * p.adz : 0;
    let sp = lungeSpeed(p.tackleKind, el, d, vo);
    // Encostou no corpo do outro: o pé chega, o corpo não atravessa.
    if (o && Math.hypot(o.x - p.x, o.z - p.z) < PLAYER.radius * 2 && (o.x - p.x) * p.adx + (o.z - p.z) * p.adz > 0) sp = Math.min(sp, Math.max(0, vo) + 1.2);
    lungeStep(p, p.adx * sp, p.adz * sp, dt);
    lungeTurn(p, Math.atan2(p.adz, p.adx), dt);
    const bd = Math.hypot(b.x - p.x, b.z - p.z);
    // (O pé só chega aonde o corpo já se virou.)
    if (this.rua && !p.hit && this.tapaChute(p, footAt(p.tackleKind, el))) p.hit = true;
    const inReach = !p.hit && o && o.team !== p.team && !naMao(o) && bd < footAt(p.tackleKind, el)
      && Math.abs(angleDiff(p.facing, Math.atan2(b.z - p.z, b.x - p.x))) < 1.35;
    // Drible em curso: a janela do drible no instante do bote (skills.js,
    // janelaEm/efeitoNoBote) decide. Protegida: passa direto. Vulnerável: o pé
    // está longe da bola e a chance sobe. Fora das duas: a conta normal.
    const ef = o ? this.skillTackleEffect(o) : null;
    if (inReach && ((ef && ef.estado === 'passa') || o.feintT > 0)) {
      // Bote no meio do drible: passa direto e fica para trás. (Quem dribla não
      // ganha velocidade de graça: segue com a do drible.)
      p.hit = true; p.tackleWon = false;
      p.action = 'recover'; p.actionT = (block ? PLAYER.missRecoverBlock : 0.6) * (this.rua ? RUA.finta.fica : 1);
      this.events.push({ type: 'beaten', team: o.team, id: p.id, kind: p.tackleKind, skill: o.skill, skillT: o.skillT });
    } else if (inReach && (this.protectT <= 0 || ef)) {
      p.hit = true;
      const behind = this.isBehind(p, o);
      const dO = Math.hypot(b.x - o.x, b.z - o.z);
      const W = this.tackleWindowFor(p, o, p.tackleKind);
      // Pé do adversário ainda na bola (acabou de tocar): chegou tarde.
      const justTouched = o.touchT > PLAYER.touchAnim - PLAYER.touchGuard;
      // O tempo pesa, mas não decide sozinho. Antes o bote só ganhava com a bola
      // além de uma distância exata do pé dele, e quem acertava a bola de frente
      // perdia quase sempre. Agora acertar a bola dá chance real, que cresce com a
      // bola longe do pé (margem) e cai se ele acabou de tocar nela.
      const margin = dO - W;
      let chance = clamp(0.5 + margin * PLAYER.tackleSlope, 0.08, 0.95);
      if (justTouched) chance *= p.hum ? 0.75 : 0.5;
      // Ajuda ao jogador humano contra a IA, menor nos níveis mais altos (DIFFICULTY hu*).
      const H = p.hum ? this.levelOf(1 - p.team) : null;
      if (H && !o.hum) chance = Math.min(0.95, chance + H.huTackle);
      if (o.hum && !p.hum) chance = Math.max(0.05, chance - this.levelOf(p.team).huKeep);
      // Entre dois da IA, a nota decide mais: quem desarma bem contra quem protege mal.
      const ia = !p.hum && !o.hum;
      chance = clamp(chance + (this.attr(p, 'tackling') - this.attr(o, 'dribbling')) * (ia ? PLAYER.duelSway : PLAYER.duelSwayHu), 0.06, 0.95);
      if (ef) chance = Math.min(0.95, chance + ef.bonus);
      const won = this.rng() < chance;
      if (this.tackleLog) this.tackleLog.push({ dO, W, chance, won, kind: p.tackleKind, jockey: p.jockeyT > 0, behind, justTouched, shield: o.shield, team: p.team, skill: ef ? o.skill : null, skillT: ef ? o.skillT : null, janela: ef ? (ef.bonus > 0 ? 'vulneravel' : 'normal') : null });
      if (won) {
        p.tackleWon = true;
        o.action = 'stun'; o.actionT = block ? 0.5 : 0.4;
        // Bloqueio fica com a bola; o pé esticado só fica com ela se chegou com
        // folga e perto, senão a bola sai espirrada para a frente do bote.
        // Posse limpa só com a bola ao alcance da perna (footReach); mais longe o
        // pé esticado só a desvia (antes o bote "ganhava" a 1,1 m e a bola ia
        // sozinha até o pé).
        const near = Math.hypot(b.x - p.x, b.z - p.z) <= PLAYER.footReach;
        const clean = near && (block || margin > 0.04);
        if (clean) {
          this.setOwner(p);
          this.protectT = 0.7;
          // O pé que a ganhou também a segura: ela vai com ele (com a velocidade que tinha, ia embora enquanto ele se levanta).
          b.vx = p.vx * 0.55; b.vz = p.vz * 0.55; b.vy = 0;
        } else {
          this.owner = null; this.passTarget = null; this.offside = null;
          const a = (this.rng() - 0.5) * 0.8, c = Math.cos(a), s = Math.sin(a);
          const v = 3.2 + this.rng() * 1.6;
          b.vx = (p.adx * c - p.adz * s) * v + o.vx * 0.25; b.vz = (p.adx * s + p.adz * c) * v + o.vz * 0.25; b.vy = 0;
          this.lastTouch = p; this.lastHow = 'other'; this.noPickupId = o.id; this.noPickupT = 0.45;
        }
        p.action = 'recover'; p.actionT = 0.12;
        this.events.push({ type: 'tackle', team: p.team, id: p.id, kind: p.tackleKind, won: true, loose: !clean });
      } else if (this.rng() < (behind ? (block ? PLAYER.foulChanceBlockBehind : PLAYER.foulChanceBehind)
        : block ? PLAYER.foulChanceBlockMiss : justTouched ? PLAYER.foulChanceLate : 0) * (H ? PLAYER.foulHuman : 1)) {
        // Fora de hora: por trás, atrasado ou com o corpo, o bote pega o jogador.
        p.tackleWon = false;
        this.foul(p, o, behind ? 'behind' : block ? 'block' : 'late');
      } else {
        // Errou o tempo: passa do lance e fica para trás.
        p.tackleWon = false;
        p.action = 'recover'; p.actionT = (block ? PLAYER.missRecoverBlock : PLAYER.missRecoverPoke) + (H ? H.huMiss : 0);
        if (justTouched) o.boostT = Math.max(o.boostT, 0.3);
        // Bote errado do humano: quem escapou arranca (apertar bote sem parar custa caro).
        if (H && H.huBurst) o.boostT = Math.max(o.boostT, H.huBurst);
        this.events.push({ type: 'tackleMiss', team: p.team, id: p.id, kind: p.tackleKind, early: !justTouched && dO < W, late: justTouched });
      }
    } else if (p.actionT <= 0) { p.action = 'recover'; p.actionT = 0.3; }
  },

  // Depois do bote: quem errou (ou passou do ponto) freia, já se virando para o lance,
  // e volta a correr antes de poder disputar de novo; quem ganhou sai com a bola.
  recoverTackle(p, dt) {
    const b = this.ball, T = p.actionDur || 0.3, u = 1 - p.actionT / T;
    if (p.tackleWon || u < 0.45) this.steer(p, 0, 0, 0, dt);
    else if (p.hum) this.steer(p, p.wishX, p.wishZ, PLAYER.jogSpeed * Math.min(1, Math.hypot(p.wishX, p.wishZ)), dt);
    else this.steer(p, b.x + b.vx * 0.3 - p.x, b.z + b.vz * 0.3 - p.z, PLAYER.jogSpeed, dt);
    if (!p.tackleWon) this.face(p, b.x, b.z, dt, 0.7);
  },

  // Adversário cercando quem tem a bola: perto, de frente para ele e na frente do corpo dele.
  jockeyedBy(o) {
    const fx = Math.cos(o.facing), fz = Math.sin(o.facing);
    for (const q of this.players) {
      if (q.team === o.team || !q.jockey) continue;
      const dx = q.x - o.x, dz = q.z - o.z, d = Math.hypot(dx, dz);
      if (d < PLAYER.jockeyedRange && dx * fx + dz * fz > 0.3 * d) return q;
    }
    return null;
  },

  // Ponto de cerco: do lado do gol, a jockeyDist de quem tem a bola, um pouco
  // adiantado no rumo dele.
  jockeySpot(p, o, dist = PLAYER.jockeyDist) {
    const gx = -attackDir(p.team) * HL;
    const ux = gx - o.x, uz = -o.z * 0.6, l = Math.hypot(ux, uz) || 1;
    return { x: o.x + ux / l * dist + o.vx * 0.18, z: o.z + uz / l * dist + o.vz * 0.18 };
  },

  // Movimento de quem cerca: velocidade pedida (wx, wz em m/s) mais a ajuda que
  // puxa para o ponto de cerco, corpo de frente para a bola (turn: quanto abre para o lado).
  jockeyMove(p, o, wx, wz, dt, assist = 1, turn = 0) {
    const s = this.jockeySpot(p, o);
    let ex = (s.x - p.x) * PLAYER.jockeyGain, ez = (s.z - p.z) * PLAYER.jockeyGain;
    const el = Math.hypot(ex, ez), cap = PLAYER.jockeyAssist * assist;
    if (el > cap) { ex *= cap / el; ez *= cap / el; }
    this.guardMove(p, wx + ex * assist, wz + ez * assist, Math.atan2(this.ball.z - p.z, this.ball.x - p.x) + turn, dt);
  },

  // Passo de quem cerca: base baixa, anda para qualquer lado com o corpo virado para ang.
  guardMove(p, vx, vz, ang, dt) {
    p.jockey = true; p.jockeyT = 0.35;
    this.steer(p, vx, vz, Math.min(PLAYER.jockeySpeed, Math.hypot(vx, vz)), dt);
    this.faceAng(p, ang, dt, 1.2);
  },

  // Ombro a ombro: dois adversários correndo lado a lado, no mesmo rumo. O mais
  // forte (e mais embalado) empurra o outro para o lado e o faz perder passo; se
  // quem defende ganha a disputa com a bola mais perto do pé dele, fica com ela.
  updateDuels(dt) {
    // duelWin: há quanto tempo ele vem ganhando o corpo; some aos poucos depois da
    // disputa, porque quem ganhou o ombro ainda está entrando na frente.
    for (const p of this.players) { if (!p.duel && p.duelWin > 0) p.duelWin = Math.max(0, p.duelWin - 0.5 * dt); p.duel = false; p.duelSide = 0; }
    this.shoulderWin();
    const ps = this.players, n = this.lados;
    for (let i = 0; i < n; i++) {
      const a = ps[i];
      if (a.busy || a.role === 'GK' || a.sentOff) continue;
      const sa = a.speed;
      if (sa < 3.5) continue;
      for (let j = n; j < ps.length; j++) {
        const c = ps[j];
        if (c.duel || a.duel || c.busy || c.role === 'GK' || c.sentOff) continue;
        const sc = c.speed;
        if (sc < 3.5) continue;
        const rx = c.x - a.x, rz = c.z - a.z, d = Math.hypot(rx, rz);
        if (d > 1.25) continue;
        if ((a.vx * c.vx + a.vz * c.vz) / (sa * sc) < 0.75) continue;
        let ux = a.vx + c.vx, uz = a.vz + c.vz;
        const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
        const along = rx * ux + rz * uz, lat = ux * rz - uz * rx; // lat > 0: c à direita de a
        if (Math.abs(along) > 0.7 || Math.abs(lat) < 0.42) continue;
        a.duel = c.duel = true;
        a.duelSide = lat > 0 ? 1 : -1; c.duelSide = -a.duelSide;
        // Força: atributo, embalo e um tempero de sorte. Com a bola pesa um pouco menos.
        const str = (q, s) => this.attr(q, 'strength') + s * 0.03 + (q === this.owner ? -0.05 : 0) + this.rng() * 0.12;
        const fa = str(a, sa), fc = str(c, sc);
        const win = fa >= fc ? a : c, lose = win === a ? c : a;
        // Quem vai ganhando a disputa acumula; perder um passo zera.
        win.duelWin = Math.min(0.6, (win.duelWin || 0) + dt); lose.duelWin = Math.max(0, (lose.duelWin || 0) - 2 * dt);
        const k = Math.min(1, Math.abs(fa - fc) * 4 + 0.3) * PLAYER.duelPush;
        const nx = (lose.x - win.x) / d, nz = (lose.z - win.z) / d;
        // Empurrão só na velocidade (o corpo anda pela física, sem salto): quem
        // perde é jogado para fora da linha e quem ganha ocupa o espaço.
        lose.vx += nx * k * dt * 8; lose.vz += nz * k * dt * 8;
        win.vx += nx * k * dt * 3; win.vz += nz * k * dt * 3;
        lose.vx *= 1 - 1.5 * dt; lose.vz *= 1 - 1.5 * dt; // perde o passo
      }
    }
  },

  // Quem ganhou o corpo entra na frente e fica com a bola quando o pé chega nela.
  // (Ganhar o ombro não traz a bola: ele tem de ir buscar, ai-duel.js, chase.)
  shoulderWin() {
    const o = this.owner, b = this.ball;
    if (!o || naMao(o) || this.protectT > 0) return;
    const dl = Math.hypot(b.x - o.x, b.z - o.z);
    for (const p of this.players) {
      if (p.team === o.team || !(p.duelWin > 0.12) || p.busy) continue;
      const dw = Math.hypot(b.x - p.x, b.z - p.z);
      if (dw > PLAYER.footReach || (dw > dl && p.duelWin < 0.3) || !this.bolaNaFrente(p)) continue;
      // Ganhou o corpo, falta tirar a bola: nem sempre sai; aí disputa de novo.
      p.duelWin = 0;
      if (this.rng() > PLAYER.duelTake + (this.attr(p, 'strength') - this.attr(o, 'strength')) * PLAYER.duelTakeStr) continue;
      this.setOwner(p);
      this.protectT = 0.5;
      this.events.push({ type: 'tackle', team: p.team, id: p.id, kind: 'shoulder', won: true });
      return;
    }
  },

  updateSlide(p, dt) {
    if (this.lungeWait(p, dt)) return;
    const b = this.ball;
    // Se joga com o embalo que tem e mais um impulso; depois a grama vai freando.
    const el = PLAYER.slideTime - p.actionT;
    if (el <= PLAYER.slideWind) p.slideV = Math.max(PLAYER.slideMin, Math.min(PLAYER.slideTop, p.vx * p.adx + p.vz * p.adz + PLAYER.slidePush));
    else p.slideV = Math.max(1.5, p.slideV - PLAYER.slideDecel * dt);
    lungeStep(p, p.adx * p.slideV, p.adz * p.slideV, dt);
    lungeTurn(p, Math.atan2(p.adz, p.adx), dt);
    if (!p.hit && el > PLAYER.slideWind * 0.6 && b.y < 0.8 && Math.hypot(b.x - p.x, b.z - p.z) < PLAYER.slideReach) {
      const o = this.owner;
      if (!o || (o.team !== p.team && !naMao(o))) { // bola nas mãos do goleiro: o carrinho passa
        p.hit = true;
        if (o) {
          // Carrinho por trás é sempre falta; de frente, às vezes pega o jogador.
          const behind = Math.cos(o.facing) * (p.x - o.x) + Math.sin(o.facing) * (p.z - o.z) < -0.2;
          if (behind || this.rng() < PLAYER.foulChanceSlide) { this.foul(p, o, behind ? 'slideBehind' : 'slide'); return; }
          o.action = 'stun'; o.actionT = 0.7;
        }
        this.owner = null; this.passTarget = null; this.offside = null;
        b.vx = p.adx * 9 + (this.rng() - 0.5) * 3; b.vz = p.adz * 9 + (this.rng() - 0.5) * 3; b.vy = 1.5;
        this.lastTouch = p; this.lastHow = 'other'; this.noPickupId = p.id; this.noPickupT = 0.4;
        p.hit = true;
        this.events.push({ type: 'tackle', team: p.team, id: p.id, kind: 'slide', won: true });
      }
    }
    if (p.actionT <= 0) { p.action = 'recover'; p.actionT = 0.55; }
  },

  // Goleiro se atira para o lado. tz: onde a bola vai passar; t: em quanto tempo;
  // ballY: altura prevista da bola nesse ponto.
  // Com a conta do alcance (keeper.js, voa e caiAoLado): alvo: o z em que ela cruza as mãos;
  // centro: até onde o corpo chegaria; R0: o braço; vai: a altura dá; curta: cai ao lado, sem voar.
  startDive(p, tz, t, ballY, { alvo = tz, centro = null, R0 = 0, vai = false, curta = false } = {}) {
    if (p.busy) return;
    const falta = centro === null ? 0 : Math.abs(alvo - centro);
    p.diveVai = vai && falta <= R0; p.diveLat = R0 > 0 ? clamp(falta / R0, 0, 1) : 0;
    p.diveSeq = centro === null ? -1 : this.kickSeq;
    const dz = (p.diveVai ? alvo : tz) - p.z, D = Math.abs(dz);
    p.action = 'dive'; p.actionT = PLAYER.diveTime; p.diveCurta = curta;
    p.diveDir = Math.sign(dz) || 1; p.diveTc = t; p.diveH = clamp(ballY, 0.1, 2.3);
    // O corpo para a um braço da bola. Fora do alcance, a mão fica um palmo antes dela.
    // (Do quadril à bola são gkBraco m, corpo e braço esticados: quanto mais alta ela vai, menos ao lado.)
    const R = curta ? PLAYER.gkBraco[1] + 0.32 * smoothstep(0.2, 1.2, ballY) : PLAYER.gkBraco[0], dy = p.diveH - apice(p.diveH, curta), braco = Math.sqrt(Math.max(0.16, R * R - dy * dy));
    let S = Math.max(0.12, D - braco);
    if (centro !== null && !p.diveVai) S = Math.min(S, Math.max(0.2, Math.abs(centro - p.z) + R0 - braco - 0.15));
    p.diveA = D - S;
    // Do embalo que já tem à velocidade do impulso em RAMPA s: a que o põe lá na hora.
    const r = Math.min(PLAYER.diveRampa, 0.6 * t);
    p.diveV0 = clamp(p.vz * p.diveDir, -2, PLAYER.gkSpeed);
    p.diveSpeed = clamp((S - p.diveV0 * r / 2) / Math.max(0.03, t - r / 2), curta ? 0.3 : 1.4, PLAYER.diveTeto);
  },

  // Mergulho do goleiro: a perna empurra, ele voa no embalo dela, bate no chão e ainda desliza.
  updateDive(p, dt) {
    this.voaNoMergulho(p, PLAYER.diveTime - Math.max(0, p.actionT), dt);
    // Levanta rápido com a bola viva; com ela agarrada, sem pressa.
    if (p.actionT <= 0) { p.action = 'recover'; p.actionT = p.downT = p.downT0 = (p.diveCurta ? PLAYER.diveRecoverCurta : PLAYER.diveRecover) * (this.owner === p ? 1.5 : 1); p.downDive = true; }
  },
  // el: tempo desde o impulso (s). Segue valendo enquanto ele está caído (match.js, updateAction).
  voaNoMergulho(p, el, dt) {
    const D = diveBody(p, DV);
    if (el > D.tl) p.diveSpeed = Math.max(0, p.diveSpeed - PLAYER.diveDesliza * dt);
    const r = Math.min(PLAYER.diveRampa, 0.6 * p.diveTc), v = p.diveV0 + (p.diveSpeed - p.diveV0) * clamp((el - dt / 2) / Math.max(0.01, r), 0, 1);
    const f = Math.max(0, 1 - 9 * dt);
    p.vx *= f; p.vz = p.diveDir * v; p.tvx = p.tvz = 0;
    p.x += p.vx * dt; p.z += p.vz * dt;
  },

  // Nota de defensor para o lance, em segundos (menor = melhor): tempo até onde a
  // bola (ou o adversário com ela) vai estar, bônus para quem está entre o lance
  // e o próprio gol, para quem o adversário está atacando, e castigo para quem
  // ficou para trás do lance ou está caído/se recuperando.
  defenseScore(p) {
    if (p.role === 'GK') return Infinity;
    const o = this.owner, dir = attackDir(p.team);
    let tx, tz;
    if (o && o.team !== p.team) { tx = o.x + o.vx * 0.6; tz = o.z + o.vz * 0.6; }
    else { const t = this.intercept(p); tx = t.x; tz = t.z; }
    let s = tempoAte(p, tx, tz, this.topSpeedOf(p));
    const behind = (p.x - tx) * dir; // > 0: mais longe do próprio gol que o lance
    if (behind > 1) s += 1.2 + behind * 0.08; else s -= 0.3;
    if (o && o.team !== p.team) {
      const ov = Math.hypot(o.vx, o.vz), dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 1;
      if (ov > 1 && (o.vx * dx + o.vz * dz) / (ov * d) > 0.5) s -= 0.4; // vem para cima dele
    }
    if (p.busy) s += 3;
    return s;
  },

  // Classificação dos candidatos à troca do humano da vez, melhor primeiro. (Quem joga ao
  // lado dele não perde o seu.)
  switchRanking() {
    const list = [], u = this.U;
    for (const p of this.players) if (p.team === u.team && p.role !== 'GK' && !p.sentOff && (!p.hum || p.hum === u)) list.push({ p, s: this.defenseScore(p) });
    list.sort((a, c) => a.s - c.s);
    return list;
  },

  // Troca de jogador (LB sem a bola). Um aperto vai para o melhor defensor do
  // lance; um segundo aperto logo em seguida (< 0,8 s) vai para o segundo da
  // MESMA classificação, e um terceiro volta ao melhor. Nunca passa do segundo.
  // Se o melhor já é o controlado, o aperto vai para o segundo.
  switchControl() {
    if (!this.owner && this.passTarget && this.passTarget.team === this.U.team) return; // não tira de quem vai receber
    const c = this.controlled;
    this.switchAt = this.time; this.manualSwitchAt = this.time;
    // A classificação é refeita a cada aperto: o lance anda, e um par guardado do
    // primeiro aperto prendia a troca em dois jogadores que já não eram os melhores.
    const r = this.switchRanking();
    this.switchPair = [r[0] && r[0].p, r[1] && r[1].p];
    const [a, b2] = this.switchPair;
    const next = c === a ? b2 : a;
    if (next) this.controlled = next;
    this.events.push({ type: 'switch', id: next ? next.id : -1, manual: true, user: this.U.n });
  },

  // Troca por direção (analógico direito sem a bola): o companheiro naquela
  // direção a partir do controlado; o mais alinhado, e entre alinhados o mais perto.
  switchToward(dx, dz) {
    const c = this.controlled;
    if (!c) return;
    let best = null, bs = -Infinity;
    for (const p of this.players) {
      if (p.team !== c.team || p.role === 'GK' || p.hum || p.sentOff) continue;
      const rx = p.x - c.x, rz = p.z - c.z, d = Math.hypot(rx, rz) || 1;
      const cos = (rx * dx + rz * dz) / d;
      if (cos < 0.5) continue;
      // Dentro de ~25° conta como alinhado: aí decide a distância.
      const s = (cos > 0.9 ? 10 : cos * 5) - d / 15;
      if (s > bs) { bs = s; best = p; }
    }
    if (best) {
      this.controlled = best; this.manualSwitchAt = this.time;
      this.events.push({ type: 'switch', id: best.id, manual: true, flick: true, user: this.U.n });
    }
  },

  // Troca automática (perdeu a bola, ou o adversário passou): vai para o melhor
  // defensor se ele for claramente melhor que o atual (histerese de 0,4 s).
  autoSwitchNow() {
    const c = this.controlled;
    if (!c || this.lock || this.input.semTroca) return;
    if (c.action === 'tackle' || c.action === 'slide' || this.time - this.manualSwitchAt < 1) return;
    if (this.owner && this.owner.team === c.team) return;
    const r = this.switchRanking();
    if (r[0] && r[0].p !== c && r[0].s < this.defenseScore(c) - 0.4) {
      this.controlled = r[0].p;
      this.events.push({ type: 'switch', id: r[0].p.id, manual: false, user: this.U.n });
    }
  },
};
