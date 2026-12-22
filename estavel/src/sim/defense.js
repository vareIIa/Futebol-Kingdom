// Defesa: bote, carrinho, mergulho do goleiro e troca de jogador (manual,
// por direção e automática). Métodos da partida.
import { PITCH, PLAYER } from '../config.js';
import { clamp, turnToward } from './util.js';
import { attackDir } from './sides.js';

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
    // Bote do jogador humano: mira onde a bola vai estar quando o pé chegar, não
    // onde ela está no aperto (quem conduz saía da linha em um décimo de segundo).
    const o = this.owner;
    if (this.humanTackle(p) && o && o.team !== p.team && d < 6) {
      const t = Math.min(d / PLAYER.tackleSpeed, 0.3);
      dx += o.vx * t; dz += o.vz * t; d = Math.hypot(dx, dz);
    }
    if (d > 6 || d < 0.01) { dx = Math.cos(p.facing); dz = Math.sin(p.facing); } else { dx /= d; dz /= d; }
    p.action = kind;
    p.tackleKind = kind === 'tackle' ? style : '';
    p.actionT = kind === 'slide' ? PLAYER.slideTime : style === 'block' ? PLAYER.blockTime : PLAYER.tackleTime;
    p.adx = dx; p.adz = dz; p.hit = false; p.tackleWon = false;
    p.facing = Math.atan2(dz, dx);
    p.tackleCd = 0.5;
    if (p.jockey) p.jockeyT = 0.35; // a vantagem de quem cercava vale durante o bote
  },

  // A bola é do goleiro adversário de p (ele só a tem nas mãos ou parada no
  // tiro de meta: o goleiro não conduz com os pés).
  keeperHolds(p) {
    const o = this.owner;
    return !!o && o.role === 'GK' && o.team !== p.team;
  },

  // Bote dado pelo jogador humano (recebe ajuda de mira e de chance).
  humanTackle(p) { return p === this.controlled && !this.demo && p.team === 0; },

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
    if (o === this.controlled) W -= PLAYER.heldWindow * clamp(this.heldT - 1.2, 0, 1);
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
    if (!o || this.demo || o !== this.controlled) { this.heldT = 0; return; }
    if (!this.deadBall) this.heldT = o.speed < 0.8 && !o.kick && !o.busy ? this.heldT + dt * (o.shield ? 0.5 : 1) : Math.max(0, this.heldT - dt * 4);
  },

  // Defensor atrás de quem tem a bola (o corpo dele fica entre o pé e a bola).
  isBehind(p, o) {
    return Math.cos(o.facing) * (p.x - o.x) + Math.sin(o.facing) * (p.z - o.z) < -0.2;
  },

  updateTackle(p, dt) {
    const b = this.ball, block = p.tackleKind === 'block';
    const el = (block ? PLAYER.blockTime : PLAYER.tackleTime) - p.actionT;
    // O bloqueio arma devagar (corpo baixando) e só então entra.
    const sp = block ? (el < PLAYER.blockWind ? PLAYER.blockSpeed * 0.45 : PLAYER.blockSpeed) : PLAYER.tackleSpeed;
    if (!p.hit && this.humanTackle(p)) {
      // O pé acompanha a bola durante o bote (giro limitado), em vez de ir reto.
      const a = turnToward(Math.atan2(p.adz, p.adx), Math.atan2(b.z - p.z, b.x - p.x), PLAYER.tackleHoming * dt);
      p.adx = Math.cos(a); p.adz = Math.sin(a); p.facing = a;
    }
    p.vx = p.adx * sp; p.vz = p.adz * sp;
    p.x += p.vx * dt; p.z += p.vz * dt;
    const o = this.owner;
    const active = !block || el >= PLAYER.blockWind;
    const reach = block ? PLAYER.blockReach : PLAYER.pokeReach;
    const inReach = active && !p.hit && o && o.team !== p.team && o.role !== 'GK' && Math.hypot(b.x - p.x, b.z - p.z) < reach;
    // Drible em curso: a janela do drible no instante do bote (skills.js,
    // janelaEm/efeitoNoBote) decide. Protegida: passa direto. Vulnerável: o pé
    // está longe da bola e a chance sobe. Fora das duas: a conta normal.
    const ef = o ? this.skillTackleEffect(o) : null;
    if (inReach && ((ef && ef.estado === 'passa') || o.feintT > 0)) {
      // Bote no meio do drible: passa direto e fica para trás. (Quem dribla não
      // ganha velocidade de graça: segue com a do drible.)
      p.hit = true; p.tackleWon = false;
      p.action = 'recover'; p.actionT = block ? PLAYER.missRecoverBlock : 0.6;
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
      if (justTouched) chance *= this.humanTackle(p) ? 0.75 : 0.5;
      // Ajuda ao jogador humano, menor nos níveis mais altos (DIFFICULTY hu*).
      const H = this.humanTackle(p) ? this.levelOf(1 - p.team) : null;
      if (H) chance = Math.min(0.95, chance + H.huTackle);
      // Entre dois da IA, a nota decide mais: quem desarma bem contra quem protege mal.
      if (this.demo || (p !== this.controlled && o !== this.controlled)) chance = clamp(chance + (this.attr(p, 'tackling') - this.attr(o, 'dribbling')) * PLAYER.duelSway, 0.06, 0.95);
      if (ef) chance = Math.min(0.95, chance + ef.bonus);
      const won = this.rng() < chance;
      if (this.tackleLog) this.tackleLog.push({ dO, W, won, kind: p.tackleKind, jockey: p.jockeyT > 0, behind, justTouched, shield: o.shield, team: p.team, skill: ef ? o.skill : null, skillT: ef ? o.skillT : null, janela: ef ? (ef.bonus > 0 ? 'vulneravel' : 'normal') : null });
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
        : block ? PLAYER.foulChanceBlockMiss : justTouched ? PLAYER.foulChanceLate : 0)) {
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
    const gx = -attackDir(p.team) * PITCH.halfLength;
    const ux = gx - o.x, uz = -o.z * 0.6, l = Math.hypot(ux, uz) || 1;
    return { x: o.x + ux / l * dist + o.vx * 0.18, z: o.z + uz / l * dist + o.vz * 0.18 };
  },

  // Movimento de quem cerca: velocidade pedida (wx, wz em m/s) mais a ajuda que
  // puxa para o ponto de cerco, corpo sempre de frente para a bola.
  jockeyMove(p, o, wx, wz, dt, assist = 1) {
    const s = this.jockeySpot(p, o);
    let ex = (s.x - p.x) * PLAYER.jockeyGain, ez = (s.z - p.z) * PLAYER.jockeyGain;
    const el = Math.hypot(ex, ez), cap = PLAYER.jockeyAssist * assist;
    if (el > cap) { ex *= cap / el; ez *= cap / el; }
    let vx = wx + ex * assist, vz = wz + ez * assist;
    const top = PLAYER.jockeySpeed * (0.94 + 0.12 * this.attr(p, 'pace'));
    const vl = Math.hypot(vx, vz);
    if (vl > top) { vx *= top / vl; vz *= top / vl; }
    p.jockey = true; p.jockeyT = 0.35;
    const f = p.facing;
    this.steer(p, vx, vz, Math.hypot(vx, vz), dt);
    p.facing = turnToward(f, Math.atan2(this.ball.z - p.z, this.ball.x - p.x), PLAYER.turnRate * 1.2 * dt);
  },

  // Ombro a ombro: dois adversários correndo lado a lado, no mesmo rumo. O mais
  // forte (e mais embalado) empurra o outro para o lado e o faz perder passo; se
  // quem defende ganha a disputa com a bola mais perto do pé dele, fica com ela.
  updateDuels(dt) {
    for (const p of this.players) { if (!p.duel) p.duelWin = 0; p.duel = false; p.duelSide = 0; }
    const ps = this.players;
    for (let i = 0; i < 11; i++) {
      const a = ps[i];
      if (a.busy || a.role === 'GK' || a.sentOff) continue;
      const sa = a.speed;
      if (sa < 3.5) continue;
      for (let j = 11; j < 22; j++) {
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
        win.duelWin = (win.duelWin || 0) + dt; lose.duelWin = 0;
        const k = Math.min(1, Math.abs(fa - fc) * 4 + 0.3) * PLAYER.duelPush;
        const nx = (lose.x - win.x) / d, nz = (lose.z - win.z) / d;
        // Empurrão só na velocidade (o corpo anda pela física, sem salto): quem
        // perde é jogado para fora da linha e quem ganha ocupa o espaço.
        lose.vx += nx * k * dt * 8; lose.vz += nz * k * dt * 8;
        win.vx += nx * k * dt * 3; win.vz += nz * k * dt * 3;
        lose.vx *= 1 - 1.5 * dt; lose.vz *= 1 - 1.5 * dt; // perde o passo
        const o = this.owner;
        if (o === lose && this.protectT <= 0) {
          // Depois de ganhar o corpo por um tempo, quem defende entra na frente e
          // fica com a bola se ela estiver ao alcance dele (ou mais perto dele).
          const b = this.ball, dw = Math.hypot(b.x - win.x, b.z - win.z), dl = Math.hypot(b.x - o.x, b.z - o.z);
          // (Sempre com a bola ao alcance do pé dele: ganhar o corpo não traz a bola.)
          if ((dw < 0.75 && dw < dl) || (win.duelWin > 0.3 && dw <= PLAYER.footReach)) {
            this.setOwner(win);
            this.protectT = 0.5;
            this.events.push({ type: 'tackle', team: win.team, id: win.id, kind: 'shoulder', won: true });
          }
        }
      }
    }
  },

  updateSlide(p, dt) {
    const b = this.ball;
    const sp = 4 + 8 * Math.max(0, p.actionT / PLAYER.slideTime);
    p.vx = p.adx * sp; p.vz = p.adz * sp;
    p.x += p.vx * dt; p.z += p.vz * dt;
    if (!p.hit && b.y < 0.8 && Math.hypot(b.x - p.x, b.z - p.z) < PLAYER.slideReach) {
      const o = this.owner;
      if (!o || (o.team !== p.team && o.role !== 'GK')) { // bola nas mãos do goleiro: o carrinho passa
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
  startDive(p, tz, t, ballY) {
    if (p.busy) return;
    const dz = tz - p.z;
    p.action = 'dive'; p.actionT = PLAYER.diveTime;
    p.diveDir = Math.sign(dz) || 1;
    p.diveSpeed = clamp(Math.abs(dz) / Math.max(t, 0.15), 3, PLAYER.diveSpeed);
    p.diveH = clamp(ballY, 0.2, 2.1);
  },

  // Mergulho do goleiro: impulso lateral forte, perde força no fim e ele cai.
  updateDive(p, dt) {
    const k = 1 - Math.max(0, p.actionT) / PLAYER.diveTime;
    const sp = p.diveSpeed * (k < 0.7 ? 1 : (1 - k) / 0.3);
    p.vx = 0; p.vz = p.diveDir * sp;
    p.z += p.vz * dt;
    // Levanta rápido com a bola viva; com ela agarrada, sem pressa.
    if (p.actionT <= 0) { p.action = 'recover'; p.actionT = p.downT = p.downT0 = PLAYER.diveRecover * (this.owner === p ? 1.5 : 1); p.downDive = true; }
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
    let s = Math.hypot(tx - p.x, tz - p.z) / PLAYER.sprintSpeed;
    const behind = (p.x - tx) * dir; // > 0: mais longe do próprio gol que o lance
    if (behind > 1) s += 1.2 + behind * 0.08; else s -= 0.3;
    if (o && o.team !== p.team) {
      const ov = Math.hypot(o.vx, o.vz), dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 1;
      if (ov > 1 && (o.vx * dx + o.vz * dz) / (ov * d) > 0.5) s -= 0.4; // vem para cima dele
    }
    if (p.busy) s += 3;
    return s;
  },

  // Classificação dos candidatos à troca (time 0), melhor primeiro.
  switchRanking() {
    const list = [];
    for (const p of this.players) if (p.team === 0 && p.role !== 'GK' && !p.sentOff) list.push({ p, s: this.defenseScore(p) });
    list.sort((a, c) => a.s - c.s);
    return list;
  },

  // Troca de jogador (LB sem a bola). Um aperto vai para o melhor defensor do
  // lance; um segundo aperto logo em seguida (< 0,8 s) vai para o segundo da
  // MESMA classificação, e um terceiro volta ao melhor. Nunca passa do segundo.
  // Se o melhor já é o controlado, o aperto vai para o segundo.
  switchControl() {
    if (!this.owner && this.passTarget && this.passTarget.team === 0) return; // não tira de quem vai receber
    const c = this.controlled;
    this.switchAt = this.time; this.manualSwitchAt = this.time;
    // A classificação é refeita a cada aperto: o lance anda, e um par guardado do
    // primeiro aperto prendia a troca em dois jogadores que já não eram os melhores.
    const r = this.switchRanking();
    this.switchPair = [r[0] && r[0].p, r[1] && r[1].p];
    const [a, b2] = this.switchPair;
    const next = c === a ? b2 : a;
    if (next) this.controlled = next;
    this.events.push({ type: 'switch', id: next ? next.id : -1, manual: true });
  },

  // Troca por direção (analógico direito sem a bola): o companheiro naquela
  // direção a partir do controlado; o mais alinhado, e entre alinhados o mais perto.
  switchToward(dx, dz) {
    const c = this.controlled;
    if (!c) return;
    let best = null, bs = -Infinity;
    for (const p of this.players) {
      if (p.team !== 0 || p.role === 'GK' || p === c || p.sentOff) continue;
      const rx = p.x - c.x, rz = p.z - c.z, d = Math.hypot(rx, rz) || 1;
      const cos = (rx * dx + rz * dz) / d;
      if (cos < 0.5) continue;
      // Dentro de ~25° conta como alinhado: aí decide a distância.
      const s = (cos > 0.9 ? 10 : cos * 5) - d / 15;
      if (s > bs) { bs = s; best = p; }
    }
    if (best) {
      this.controlled = best; this.manualSwitchAt = this.time;
      this.events.push({ type: 'switch', id: best.id, manual: true, flick: true });
    }
  },

  // Troca automática (perdeu a bola, ou o adversário passou): vai para o melhor
  // defensor se ele for claramente melhor que o atual (histerese de 0,4 s).
  autoSwitchNow() {
    const c = this.controlled;
    if (!c || this.demo || this.lock || !this.autoSwitch) return;
    if (c.action === 'tackle' || c.action === 'slide' || this.time - this.manualSwitchAt < 1) return;
    if (this.owner && this.owner.team === 0) return;
    const r = this.switchRanking();
    if (r[0] && r[0].p !== c && r[0].s < this.defenseScore(c) - 0.4) {
      this.controlled = r[0].p;
      this.events.push({ type: 'switch', id: r[0].p.id, manual: false });
    }
  },
};
