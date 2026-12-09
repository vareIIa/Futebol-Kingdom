// Condução: toques do pé, arrasto nas viradas, bola presa (goleiro, bola parada,
// dribles), os três dribles e o domínio da bola solta. Métodos da partida
// (entram em Match.prototype), por isso usam this.
import { PITCH, BALL, PLAYER } from '../config.js';
import { clamp, stepLength, angleDiff, smoothstep, turnToward } from './util.js';
import { attackDir } from './sides.js';
import { resolveChallenge } from './collide.js';
import { pressureOn, balanceOf, touchError } from './execution.js';
import { keeperSave } from './keeper.js';
import {
  SKILLS, bolaNoInstante, corpoNoInstante, duracao, execucao, resolverComando, promover,
  podeEmendar, janelaEm, efeitoNoBote, chanceFinta, EFEITO_FINTA, anguloRelativo,
} from './skills.js';

const HL = PITCH.halfLength;

// Dribles de antes (a IA ainda pede por estes nomes) → ids de skills.js.
const OLD_IDS = { cut: 'corte', stepover: 'pedalada', spin: 'puxada' };
const smooth01 = (u) => { const t = clamp(u, 0, 1); return t * t * (3 - 2 * t); };
const wrapAng = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const flipPe = (pe) => (pe === 'R' ? 'L' : 'R');

// Ponto de decisão dos compostos de "segurar" e "meia-lua" que começam com cada drible.
const DECISAO = {};
for (const s of Object.values(SKILLS)) {
  if (!s.prefixo || (s.comando.gesto !== 'segurar' && s.comando.gesto !== 'meiaLua')) continue;
  DECISAO[s.prefixo] = Math.min(DECISAO[s.prefixo] ?? Infinity, s.decisao);
}

// Resolução para quem pede o drible pelo id e pelo lado da saída (IA, testes):
// mesma regra de lado e de pé de resolverComando. limitar: troca pela reserva
// até caber nas estrelas do jogador (a IA nunca tenta acima do nível).
export function resolverPorId(id, lado, estrelas, peBom = 'R', limitar = false) {
  let sk = SKILLS[id];
  if (!sk) return null;
  if (limitar) {
    while (sk.estrelas > estrelas && sk.reserva) sk = SKILLS[sk.reserva];
    if (sk.estrelas > estrelas) sk = SKILLS.corte;
  }
  const canon = Math.sign(sk.saida.rumo) || 0, peCanon = sk.pePrincipal || 'R';
  let espelho;
  if (sk.comando.dir === 'ladoForte' || sk.comando.dir === 'ladoFraco') espelho = peBom === 'L';
  else if (canon === 0) espelho = peCanon !== peBom;
  else espelho = (lado >= 0 ? 1 : -1) !== canon;
  let pe = espelho ? flipPe(peCanon) : peCanon, fraco = pe !== peBom, alt = false;
  if (fraco && sk.alt) { alt = true; pe = peBom; fraco = false; }
  return { id: sk.id, pedido: id, espelho, pe, fraco, alt, acimaDoNivel: sk.estrelas > estrelas, lado: espelho ? -1 : 1 };
}

export const carryMethods = {
  ballInReach(p) {
    return p.role === 'GK' || Math.hypot(this.ball.x - p.x, this.ball.z - p.z) <= PLAYER.kickReach;
  },

  // Condução: a bola rola solta e só muda de rumo quando um pé encosta nela.
  // Cada toque manda a bola para onde o jogador vai estar dali a alguns passos,
  // então ela sai na frente, perde força na grama e ele a alcança para o próximo.
  carryBall(dt) {
    const p = this.owner, b = this.ball;
    // Drible: a bola segue o caminho do drible só por velocidade (driveSkillBall).
    if (p.action === 'skill' && p.sk) { this.driveSkillBall(p, dt); return; }
    if (p.role === 'GK') { this.forceTouch = true; this.attachBall(dt); return; }

    b.decel = BALL.dribbleDecel;
    b.step(dt);
    let dx = b.x - p.x, dz = b.z - p.z;
    let d = Math.hypot(dx, dz);
    // Guia: por movimento próprio a bola nunca se afasta mais que isso do pé.
    // Na corrida normal ela não chega nessa distância; a guia só entra quando o
    // jogador muda de rumo várias vezes seguidas (analógico girando), e é o que
    // garante que ele não perde a bola sozinho. Perder, só por desarme.
    // A guia nunca move a bola de lugar (isso seria um salto visível): ela só
    // troca a velocidade, fazendo a bola acompanhar o jogador e voltar para o pé.
    if (d > PLAYER.leash) {
      const back = Math.min(4, (d - PLAYER.leash) * 6 + 1.5);
      b.vx = p.vx - (dx / d) * back; b.vz = p.vz - (dz / d) * back;
      this.forceTouch = true;
    }

    // Bola longe do pé e um adversário em cima dela: ele rouba.
    if (d > 1.0 && this.protectT <= 0) {
      for (const q of this.players) {
        if (q.team === p.team || q.action === 'stun' || q.action === 'recover') continue;
        if (Math.hypot(b.x - q.x, b.z - q.z) < 0.6) {
          this.setOwner(q);
          this.events.push({ type: 'tackle', team: q.team });
          return;
        }
      }
    }
    if (p.busy) { p.drag = false; return; }

    // Primeiro toque direcionado: o humano recebe com o direcional apertado e o
    // domínio já leva a bola ~1 m para o lado pedido (só velocidade, sem salto).
    // Sem direção, a condução normal mata a bola no pé.
    if (this.firstTouch) {
      this.firstTouch = false;
      // Domínio imperfeito (execution.js): bola forte, alta ou com marcador em
      // cima escapa do pé. Passe normal com o jogador livre sai limpo.
      const tin = this.touchIn;
      this.touchIn = null;
      if (tin) {
        const te = touchError(p, { pressure: pressureOn(this.players, p), balance: balanceOf(p, 0), relSpeed: tin.rel, height: tin.y }, this.rng);
        if (te.heavy > 0.05 && d > 0.01) {
          // Sai do corpo dele para o lado em que bateu, só por velocidade (sem salto).
          const ca = Math.cos(te.angle), sa = Math.sin(te.angle);
          const ux = (dx * ca - dz * sa) / d, uz = (dx * sa + dz * ca) / d;
          const v0 = Math.sqrt(2 * (te.loose ? BALL.rollDecel : BALL.dribbleDecel) * (0.4 + te.heavy));
          b.vx = p.vx * 0.5 + ux * v0; b.vz = p.vz * 0.5 + uz * v0;
          this.settle(b);
          p.touchSide = Math.cos(p.facing) * dz - Math.sin(p.facing) * dx > 0 ? 1 : 0;
          p.touchT = PLAYER.touchAnim; p.touchCd = 0.2 + te.heavy * 0.15;
          this.forceTouch = false;
          this.events.push({ type: 'heavyTouch', team: p.team, id: p.id, heavy: te.heavy, loose: te.loose });
          if (te.loose) {
            // Escapou de vez: a bola fica em disputa.
            this.owner = null; this.passTarget = null;
            this.noPickupId = p.id; this.noPickupT = 0.3;
          }
          return;
        }
      }
      const wl = Math.hypot(p.wishX, p.wishZ);
      if (PLAYER.directedTouch && p === this.controlled && !this.demo && wl > 0.3 && d <= PLAYER.touchReach + 0.3) {
        const ux = p.wishX / wl, uz = p.wishZ / wl, T = 0.3;
        // Onde o jogador vai estar quando a bola parar (já virando para lá), mais
        // ~0,9 m à frente dele: a bola sai na frente e ele a alcança andando.
        const along = Math.max(0, p.vx * ux + p.vz * uz);
        const go = Math.min(PLAYER.sprintSpeed * T, along * T + 0.25 * this.accelOf(p) * T * T) + 0.9;
        const tx = p.x + ux * go - b.x, tz = p.z + uz * go - b.z;
        const D = Math.hypot(tx, tz);
        if (D > 0.05) {
          const v0 = Math.min(9, D / T + 0.5 * BALL.dribbleDecel * T);
          b.vx = tx / D * v0; b.vz = tz / D * v0;
          this.settle(b);
          const side = Math.cos(p.facing) * dz - Math.sin(p.facing) * dx;
          p.touchSide = side > 0 ? 1 : 0; p.touchCd = T; p.touchT = PLAYER.touchAnim;
          this.forceTouch = false; this.directT = T;
          this.events.push({ type: 'firstTouch', directed: true, team: p.team, id: p.id });
          return;
        }
      }
    }
    // Enquanto o toque direcionado corre, nada de arrasto nem novo toque: o jogador vira e vai atrás.
    if (this.directT > 0) { this.directT -= dt; p.drag = false; return; }

    const tvs = Math.hypot(p.tvx, p.tvz);
    const fcx = Math.cos(p.facing), fcz = Math.sin(p.facing);
    let ux = fcx, uz = fcz;
    if (tvs > 0.3) { ux = p.tvx / tvs; uz = p.tvz / tvs; }

    // Virada fechada (o corpo ainda aponta para um lado e o jogador quer ir para
    // outro): em vez de tocar e correr atrás, ele arrasta a bola com o pé e ela
    // acompanha a volta. É o que impede a bola de ficar para trás em curvas e meias-voltas.
    const off = tvs > 0.3 ? Math.acos(clamp(fcx * ux + fcz * uz, -1, 1)) : 0;
    if (!p.kick && (p.drag ? off > 0.3 : off > 0.8) && d < 1.3) {
      p.drag = true;
      p.dragSide = fcx * uz - fcz * ux > 0 ? 1 : 0; // pé do lado para onde vira
      let gx = fcx + ux, gz = fcz + uz; // a bola vai um pouco à frente da virada
      const gl = Math.hypot(gx, gz);
      if (gl < 0.3) { gx = ux; gz = uz; } else { gx /= gl; gz /= gl; }
      // A bola é levada pela velocidade, não reposicionada: acompanha o jogador
      // e fecha a distância até o ponto do pé a no máximo 5 m/s (sem saltos).
      const ex = p.x + gx * 0.42 - b.x, ez = p.z + gz * 0.42 - b.z;
      const el = Math.hypot(ex, ez), pull = Math.min(5, el * 12);
      b.vx = p.vx + (el > 0.01 ? ex / el * pull : 0); b.vz = p.vz + (el > 0.01 ? ez / el * pull : 0);
      this.settle(b);
      this.forceTouch = true; // ao alinhar o corpo, um toque retoma a condução
      return;
    }
    p.drag = false;
    if (d > PLAYER.touchReach || p.touchCd > 0) return;
    // Protegendo, a bola fica mais colada e puxada para longe do marcador.
    const lead = p.shield ? 0.24 : p.close ? 0.26 : PLAYER.touchLead;
    const ahead = dx * ux + dz * uz, lat = Math.abs(dx * uz - dz * ux);
    const bs = Math.hypot(b.vx, b.vz);
    const fwd = b.vx * ux + b.vz * uz; // velocidade da bola no rumo desejado
    const offCourse = fwd < bs * 0.8 || ahead < 0;

    let needs;
    if (tvs < 0.3) needs = Math.hypot(b.x - (p.x + ux * lead), b.z - (p.z + uz * lead)) > 0.3 || bs > 1.2;
    else needs = (ahead <= lead + 0.15 && fwd < tvs + 0.2) || lat > 0.35 || offCourse;

    // O toque acontece quando um pé passa pela bola (a cada meia passada).
    // Exceções: primeiro toque, jogador quase parado, ou bola indo para o lado errado.
    const footIdx = Math.floor((p.stride - 0.7) / Math.PI);
    const footPassing = footIdx !== Math.floor((p.pStride - 0.7) / Math.PI);
    const urgent = offCourse && d > 0.6;
    // Com o chute armado só vale o toque de domínio (bola que acabou de chegar ou
    // que está indo embora): ele a ajeita e o chute sai em seguida.
    if (p.kick && !(this.forceTouch || urgent)) return;
    // Parar também é na hora: o jogador pisa na bola assim que solta a direção.
    if (!(this.forceTouch || urgent || (needs && (footPassing || p.speed < 2.5 || tvs < 0.3)))) return;

    // Mudando de rumo o toque é curto (a bola fica perto); no pique em linha reta é mais longo.
    const ex = p.tvx - p.vx, ez = p.tvz - p.vz;
    const turn = Math.hypot(ex, ez);
    // Bola no pé: um toque por passada no trote, a cada duas no pique. Com mais
    // passadas por toque a bola passava a maior parte do tempo longe do pé.
    const steps = p.close || tvs < 6.5 || turn > 3 ? 1 : 2;
    const T = tvs > 0.3 ? clamp(steps * stepLength(tvs, true) / tvs, 0.14, 0.95) : 0.22;
    // Onde o jogador vai estar daqui a T, contando o tempo que o corpo leva para virar.
    const tau = turn / this.accelOf(p);
    let mx, mz;
    if (tau <= T) { mx = p.tvx * T - ex * tau / 2; mz = p.tvz * T - ez * tau / 2; }
    else { const k = (T * T) / (2 * tau); mx = p.vx * T + ex * k; mz = p.vz * T + ez * k; }
    const sh = p.shield ? 0.14 : 0;
    const tx = p.x + mx + ux * lead - p.shieldX * sh - b.x, tz = p.z + mz + uz * lead - p.shieldZ * sh - b.z;
    const D = Math.hypot(tx, tz);
    if (D < 0.02) { b.vx = 0; b.vz = 0; } else {
      const v0 = Math.min(15, D / T + 0.5 * BALL.dribbleDecel * T);
      b.vx = tx / D * v0; b.vz = tz / D * v0;
    }
    this.settle(b);
    // Pé do toque: no ritmo da corrida, o pé da passada; num toque fora do ritmo,
    // o pé do lado em que a bola está.
    const side = Math.cos(p.facing) * dz - Math.sin(p.facing) * dx; // > 0: bola à direita do corpo
    p.touchSide = footPassing || Math.abs(side) < 0.06 ? footIdx & 1 : side > 0 ? 1 : 0;
    p.touchCd = 0.1; p.touchT = PLAYER.touchAnim;
    p.skillChain = 0; // toque normal: o próximo drible não conta como emendado
    this.forceTouch = false;
  },

  // Bola dominada no ar (peito, coxa): não é colada no chão de uma vez, só
  // empurrada para baixo, e cai pela física. No chão, fica no chão.
  settle(b) {
    if (b.y > BALL.radius + 0.02) b.vy = Math.min(b.vy, -3);
    else b.vy = 0;
  },

  // Bola presa ao jogador: goleiro com ela nas mãos e bola parada. (Os dribles
  // não passam mais por aqui: driveSkillBall dirige a bola só por velocidade.)
  attachBall(dt) {
    const p = this.owner, b = this.ball;
    if (!p) return;
    const gk = p.role === 'GK';
    const frac = Math.min(1, p.speed / PLAYER.sprintSpeed);
    const fx = Math.cos(p.facing), fz = Math.sin(p.facing);
    let ahead = gk ? 0.35 : 0.45 + 0.15 * frac;
    const ox = fx, oz = fz;
    if (gk && (p.action === 'dive' || p.downT > 0)) {
      ahead = 0.1; // agarrada no chão, junto ao corpo
    }
    let tx = p.x + ox * ahead;
    const tz = p.z + oz * ahead;
    if (gk) tx = clamp(tx, -HL + 0.25, HL - 0.25); // bola agarrada não entra no gol
    // Aproxima aos poucos (no máximo ~7 m/s além do jogador), sem salto. Com
    // dt grande (bola parada sendo posicionada) vai direto.
    const k = 1 - Math.exp(-(gk ? 11 : 14) * dt);
    let mx = (tx - b.x) * k, mz = (tz - b.z) * k;
    const ml = Math.hypot(mx, mz), cap = dt < 0.1 ? 7 * dt : Infinity;
    if (ml > cap) { mx *= cap / ml; mz *= cap / ml; }
    b.x += mx; b.z += mz;
    const ty = gk ? (p.action === 'dive' || p.downT > 0 ? 0.35 : 1.05) : BALL.radius;
    b.y = dt < 0.1 ? b.y + clamp(ty - b.y, -6 * dt, 6 * dt) : ty;
    b.vx = p.vx; b.vy = 0; b.vz = p.vz;
  },

  // ---------------------------------------------------------------------------
  // Dribles (dados e funções puras em skills.js; regras em docs/dribles.md).
  //
  // O drible descreve onde a bola deve estar em relação ao corpo a cada
  // instante, em eixos fixos no rumo de entrada (p.skillH0). O corpo segue o
  // deslocamento previsto (corpoNoInstante) e a bola persegue o caminho
  // (bolaNoInstante) só por velocidade: em jogo corrido ela nunca é reposicionada.
  // ---------------------------------------------------------------------------

  // Pedido pelo nome (a IA): 'cut' | 'stepover' | 'spin' (nomes antigos) ou um id
  // de skills.js. side: lado da saída (+1 direita, -1 esquerda).
  startSkill(p, kind, side = 1) {
    if (this.owner !== p || p.busy || p.skillCd > 0 || p.role === 'GK') return false;
    const res = resolverPorId(OLD_IDS[kind] || kind, side, p.stars || 3, p.foot || 'R', true);
    return !!res && this.beginSkill(p, res);
  },

  // Comando do humano: cmd = { dir: [x, z] no mundo (null = para a frente), mods }.
  startHumanSkill(p, cmd, chain = false) {
    const dir = cmd.dir || [Math.cos(p.facing), Math.sin(p.facing)];
    const res = resolverComando({ gesto: 'toque', x: dir[0], z: dir[1], facing: p.facing, mods: cmd.mods || {}, estrelas: p.stars || 3, peBom: p.foot || 'R' });
    if (!res) return false;
    // O empurrão durante a carga do chute cancela a carga, e o soltar do botão
    // que vem depois é engolido (senão sairia um chute fraco sozinho).
    if (this.charge > 0) { this.charge = 0; this.swallowShot = true; }
    return this.beginSkill(p, res, { human: true, ang: Math.atan2(dir[1], dir[0]), chain });
  },

  // Velocidade máxima do jogador agora (a mesma conta de steer, no pique).
  topSpeedOf(p) {
    const s = PLAYER.jogSpeed + (PLAYER.sprintSpeed - PLAYER.jogSpeed) * (0.35 + 0.65 * p.stamina);
    return s * (0.94 + 0.12 * this.attr(p, 'pace'));
  },

  // Começa um drible resolvido (resolverComando ou resolverPorId).
  // extra: { human (acompanha o analógico para os compostos), ang (rumo do empurrão), chain }
  beginSkill(p, res, extra = {}) {
    const def = SKILLS[res.id];
    if (!def || this.owner !== p || p.role === 'GK') return false;
    const b = this.ball;
    const h0 = p.facing, fx = Math.cos(h0), fz = Math.sin(h0);
    // Execução (estrelas, pé ruim, pressão, cercado): tempo, erro, finta, proteção.
    const jk = this.jockeyedBy(p);
    const exIn = {
      estrelas: p.stars || 3, dribbling: this.attr(p, 'dribbling') * (1 - 0.1 * (1 - p.stamina)),
      fraco: res.fraco, weakFoot: p.weakFoot ?? 0.6, pressao: pressureOn(this.players, p), cercado: !!jk,
    };
    const ex = execucao(def, exIn);
    // Cada drible seguido sem um toque normal no meio soma na chance de erro.
    const ce = Math.min(0.9, ex.chanceErro + PLAYER.sklChainErr * (p.skillChain || 0));
    const erro = this.rng() < ce;
    p.skillChain = (p.skillChain || 0) + 1;
    const opts = { espelho: res.espelho, tempo: ex.tempo, alt: res.alt };
    const seg = def.fases.find((f) => f.segura);
    if (seg) opts.segura = seg.segura.min;
    // Onde a bola está de verdade, no referencial de entrada: a diferença para o
    // primeiro ponto do caminho some aos poucos (correção de entrada).
    const dx = b.x - p.x, dz = b.z - p.z;
    const r0 = bolaNoInstante(def, 0, opts);
    const off = { f: dx * fx + dz * fz - r0.f, s: -dx * fz + dz * fx - r0.s, h: b.y - r0.h };
    const ph0 = def.fases[0].dur * ex.tempo;
    // Velocidade: os números da ficha são para vRef; o drible escala pela
    // velocidade com que o jogador entrou (nunca dá velocidade que ele não tinha,
    // além da arrancada que a própria ficha prevê).
    const vIn = p.speed;
    const S = {
      def, opts, h0, fx, fz, exIn, ce, erro, vIn, k: Math.min(vIn, def.entrada[1]) / def.vRef,
      off, corrA: 0, corrB: Math.max(ph0, 0.15),
      fromX: p.vx, fromZ: p.vz, blendA: 0, blendB: Math.max(ph0, 0.1),
      prot: ex.protecao, engana: ex.engana, T: 0, holding: false, immune: null,
      gest: extra.human ? { ang: extra.ang ?? h0, sweep: 0, lado: 0, solto: false, decidido: false } : null,
    };
    S.T = duracao(def, opts);
    this.skillErrSetup(S);
    S.fintas = (def.fintas || []).map((f) => ({ ...f, tt: f.t * ex.tempo, done: false }));
    // Bola solta de propósito e drible certo (caneta, chapéu, chapéu de costas,
    // lambreta): o marcador driblado não alcança a bola enquanto ela está solta
    // (por baixo das pernas ou por cima dele) e quem dribla passa ao lado dele.
    // No drible da vaca a bola contorna o marcador: é de quem chegar.
    if (def.soltaBola && def.id !== 'drible_vaca' && !erro) S.immune = this.frontFoe(p, 2.5, def.id === 'chapeu_costas');
    p.sk = S;
    p.action = 'skill'; p.skill = def.id; p.skillT = 0; p.skillDur = S.T; p.actionT = S.T;
    p.skillDir = res.lado; p.skillFoot = res.pe === 'L' ? 0 : 1; p.skillH0 = h0;
    p.skillQ = clamp(1 - ce, 0, 1) * (erro ? 0.4 : 1);
    p.skillCd = S.T + PLAYER.skillCooldown;
    p.stamina = Math.max(0, p.stamina - PLAYER.skillStamina);
    p.adx = fx; p.adz = fz; p.feintT = 0; p.drag = false;
    this.events.push({ type: 'skill', kind: def.id, pedido: res.pedido, team: p.team, id: p.id, erro, chain: !!extra.chain });
    return true;
  },

  // Erro: a bola termina em def.erro.bola (longe do pé), por velocidade, a partir
  // de um terço do drible (ou antes, para a fuga durar pelo menos 0,3 s e não
  // virar salto). Não entrega a bola: deixa o bote fácil.
  skillErrSetup(S) {
    const E = S.def.erro ? S.def.erro.bola : [0.9, 0];
    const end = bolaNoInstante(S.def, S.T, S.opts);
    S.tErr = Math.max(0, Math.min(0.35 * S.T, S.T - 0.3));
    S.errF = E[0] - end.f; S.errS = E[1] * (S.opts.espelho ? -1 : 1) - end.s;
  },

  // Adversário mais perto à frente (ou em qualquer direção: anyDir), até dist m, fora o goleiro.
  frontFoe(p, dist, anyDir = false) {
    let best = null, bd = dist;
    const fx = Math.cos(p.facing), fz = Math.sin(p.facing);
    for (const q of this.players) {
      if (q.team === p.team || q.role === 'GK' || q.sentOff) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d < bd && (anyDir || dx * fx + dz * fz > 0.5 * d)) { bd = d; best = q; }
    }
    return best;
  },

  // Bola pedida no instante t, no referencial de entrada: caminho + correção
  // (entrada, troca de drible) + erro.
  skillRel(S, t) {
    const r = bolaNoInstante(S.def, t, S.opts);
    let f = r.f, s = r.s, h = r.h;
    if (t < S.corrB) {
      const c = t <= S.corrA ? 1 : 1 - smooth01((t - S.corrA) / (S.corrB - S.corrA));
      f += S.off.f * c; s += S.off.s * c; h += S.off.h * c;
    }
    if (S.erro && t > S.tErr && S.T > S.tErr) {
      const w = smooth01((t - S.tErr) / (S.T - S.tErr));
      f += S.errF * w; s += S.errS * w;
    }
    if (S.erro && r.arco) {
      // Bola no ar que sai errada sobe pouco (bate no marcador): só a parte da
      // gravidade do arco encolhe, então as pontas da fase não saltam.
      let t0 = 0;
      for (let i = 0; i < r.fase; i++) t0 += S.def.fases[i].segura ? S.opts.segura : S.def.fases[i].dur * S.opts.tempo;
      const dur = S.def.fases[r.fase].dur * S.opts.tempo, u = clamp((t - t0) / dur, 0, 1);
      h -= 0.55 * (BALL.gravity / 2) * (u * dur) * ((1 - u) * dur);
    }
    return { f, s, h, livre: r.livre };
  },

  // Troca o drible em curso por outro que começa igual (composto) sem salto:
  // a diferença de caminho no instante da troca some em 0,12 s.
  switchSkill(p, newId, o = null) {
    const S = p.sk, t = p.skillT, def = SKILLS[newId];
    if (!S || !def) return false;
    const before = this.skillRel(S, t);
    if (o && o.espelho != null) S.opts.espelho = o.espelho;
    S.def = def;
    const seg = def.fases.find((f) => f.segura);
    if (seg) S.opts.segura = seg.segura.min;
    // Mesmo tempo do começo (o começo é igual); erro, finta e proteção do composto.
    const ex = execucao(def, S.exIn);
    const ce = Math.min(0.9, ex.chanceErro + PLAYER.sklChainErr * Math.max(0, (p.skillChain || 1) - 1));
    if (!S.erro && ce > S.ce && this.rng() < (ce - S.ce) / (1 - S.ce)) S.erro = true;
    S.ce = Math.max(S.ce, ce); S.prot = ex.protecao; S.engana = ex.engana;
    S.T = duracao(def, S.opts);
    this.skillErrSetup(S);
    S.fintas = (def.fintas || []).map((f) => ({ ...f, tt: f.t * S.opts.tempo, done: f.t * S.opts.tempo <= t }));
    S.off = { f: 0, s: 0, h: 0 }; S.corrA = t; S.corrB = t;
    const raw = this.skillRel(S, t);
    S.off = { f: before.f - raw.f, s: before.s - raw.s, h: before.h - raw.h }; S.corrB = t + 0.12;
    S.fromX = p.vx; S.fromZ = p.vz; S.blendA = t; S.blendB = t + 0.1;
    const peCanon = def.pePrincipal || 'R', peBom = p.foot || 'R';
    let pe = S.opts.espelho ? flipPe(peCanon) : peCanon;
    if (pe !== peBom && def.alt) { pe = peBom; S.opts.alt = true; }
    p.skill = newId; p.skillDur = S.T; p.actionT = S.T - t;
    p.skillDir = S.opts.espelho ? -1 : 1; p.skillFoot = pe === 'L' ? 0 : 1;
    p.skillQ = clamp(1 - S.ce, 0, 1) * (S.erro ? 0.4 : 1);
    p.skillCd = S.T - t + PLAYER.skillCooldown;
    this.events.push({ type: 'skill', kind: newId, team: p.team, id: p.id, erro: S.erro, composto: true });
    return true;
  },

  // Comandos durante o drible (só o humano): duplo, segurar e meia-lua viram o
  // composto; empurrão na janela de emenda começa o próximo drible; fora dela,
  // fica guardado e sai quando a janela abrir (ou no fim do drible).
  skillGesture(p, input, push, wantSkill, mods, dt) {
    const S = p.sk, G = S.gest, t = p.skillT;
    const ax = input.aimX || 0, az = input.aimZ || 0, am = Math.hypot(ax, az);
    if (G) {
      // Analógico acompanhado desde o empurrão: quanto varreu e para que lado.
      if (am > 0.5) {
        const rel = angleDiff(G.ang, Math.atan2(az, ax));
        if (Math.abs(rel) > Math.abs(G.sweep)) { G.sweep = rel; G.lado = Math.sign(anguloRelativo(ax, az, S.h0)) || 1; }
      }
      if (am < 0.3) G.solto = true;
      S.holding = !G.solto && am >= 0.3; // soltar abaixo de 0,3 termina a espera
      const dec = DECISAO[S.def.id];
      if (!G.decidido && (dec == null || t + dt > dec + 1e-9 || G.solto)) {
        G.decidido = true;
        if (dec != null && !G.solto && am > 0.5) {
          const td = Math.min(t, dec);
          let novo = null, o = null;
          if (Math.abs(G.sweep) >= PLAYER.sklSweepAng) {
            novo = promover(S.def.id, td, 'meiaLua', p.stars || 3);
            o = { espelho: G.lado < 0 }; // a roleta sai para o lado do giro
          } else if (Math.abs(angleDiff(G.ang, Math.atan2(az, ax))) < PLAYER.sklHoldAng) {
            novo = promover(S.def.id, td, 'segurar', p.stars || 3);
          }
          if (novo) this.switchSkill(p, novo, o);
        }
      }
    }
    // Comando guardado: sai assim que a janela de emenda abrir.
    if (this.skillQueued > 0 && this.skillCmd && !wantSkill) {
      const r = this.resolveCmd(p, this.skillCmd);
      if (r && podeEmendar(S.def.id, r.id, t)) {
        const cmd = this.skillCmd; this.skillQueued = 0; this.skillCmd = null;
        this.startHumanSkill(p, cmd, true);
      }
      return;
    }
    if (!wantSkill) return;
    const dir = push || [Math.cos(p.facing), Math.sin(p.facing)];
    // Duplo: segundo empurrão no mesmo setor do primeiro, antes do ponto de decisão.
    if (G && Math.abs(angleDiff(G.ang, Math.atan2(dir[1], dir[0]))) < PLAYER.sklDuploAng) {
      const novo = promover(S.def.id, t, 'duplo', p.stars || 3);
      if (novo) { this.switchSkill(p, novo); return; }
    }
    const cmd = { dir: push, mods };
    const r = this.resolveCmd(p, cmd);
    if (r && podeEmendar(S.def.id, r.id, t)) { this.startHumanSkill(p, cmd, true); return; }
    this.skillQueued = PLAYER.sklQueue; this.skillCmd = cmd;
  },

  // Que drible o comando daria agora (só para conferir a emenda). Só emenda o
  // que o jogador pode tentar: até uma estrela acima.
  resolveCmd(p, cmd) {
    const dir = cmd.dir || [Math.cos(p.facing), Math.sin(p.facing)];
    const r = resolverComando({ gesto: 'toque', x: dir[0], z: dir[1], facing: p.facing, mods: cmd.mods || {}, estrelas: p.stars || 3, peBom: p.foot || 'R' });
    return r && SKILLS[r.id].estrelas <= (p.stars || 3) + 1 ? r : null;
  },

  // Corpo durante o drible.
  updateSkill(p, dt) {
    const S = p.sk;
    if (!S || this.owner !== p) { this.endSkill(p, false); return; }
    const t = p.skillT + dt;
    p.skillT = t;
    // Fase "segura" (para e arranca): dura enquanto o analógico está segurado.
    const si = S.def.fases.findIndex((f) => f.segura);
    if (si >= 0 && S.holding) {
      let ts = 0;
      for (let i = 0; i < si; i++) ts += S.def.fases[i].dur * S.opts.tempo;
      const g = S.def.fases[si].segura;
      if (t > ts) S.opts.segura = clamp(t - ts + dt, g.min, g.max);
    }
    S.T = duracao(S.def, S.opts);
    p.skillDur = S.T; p.actionT = Math.max(0, S.T - t);
    // Deslocamento previsto: velocidade da ficha escalada pela de entrada. O
    // ganho sobre a entrada nunca passa do que a ficha prevê (c.v − vRef: a
    // arrancada do drible), e há teto na velocidade máxima do jogador. No começo
    // (e numa troca de drible) a velocidade sai de onde estava, sem tranco.
    const c = corpoNoInstante(S.def, t, S.opts);
    const v = Math.min(c.v * S.k, S.vIn + Math.max(0, c.v - S.def.vRef), this.topSpeedOf(p));
    const a = S.h0 + c.rumo;
    let vx = Math.cos(a) * v, vz = Math.sin(a) * v;
    if (t < S.blendB) {
      const w = smooth01((t - S.blendA) / (S.blendB - S.blendA));
      vx = S.fromX + (vx - S.fromX) * w; vz = S.fromZ + (vz - S.fromZ) * w;
    }
    // Bola solta (caneta, chapéu...): quem dribla passa ao lado do marcador
    // driblado em vez de trombar nele (separate em match.js também os deixa passar).
    S.livreNow = bolaNoInstante(S.def, t, S.opts).livre;
    const q = S.immune;
    if (S.livreNow && q) {
      const dx = q.x - p.x, dz = q.z - p.z;
      const fa = dx * S.fx + dz * S.fz, sa = -dx * S.fz + dz * S.fx; // marcador no referencial de entrada
      if (fa > -0.2 && fa < 1.2 && Math.abs(sa) < 0.8) {
        const sg = sa >= 0 ? -1 : 1, k = 2.2 * (1 - Math.abs(sa) / 0.8);
        vx += -S.fz * sg * k; vz += S.fx * sg * k;
      }
    }
    p.vx = vx; p.vz = vz; p.tvx = vx; p.tvz = vz;
    p.x += vx * dt; p.z += vz * dt;
    p.facing = wrapAng(turnToward(p.facing, S.h0 + c.giro, 30 * dt));
    // Fintas: avaliadas no pico de cada uma (drible errado não engana ninguém).
    if (!S.erro) for (const f of S.fintas) if (!f.done && t >= f.tt) { f.done = true; this.skillFeint(p, S, f); }
    // Janela protegida: quem der o bote agora passa direto (defense.js lê a janela;
    // protectT também vale para o goleiro, o roubo de bola longe do pé e o ombro a ombro).
    if (janelaEm(S.def, t, { tempo: S.opts.tempo, protecao: S.prot }) === 'protegido') this.protectT = Math.max(this.protectT, dt * 1.5);
  },

  // Efeito do drible no bote de quem acerta a bola agora (defense.js).
  skillTackleEffect(o) {
    const S = o.sk;
    if (o.action !== 'skill' || !S) return null;
    return efeitoNoBote(S.def, o.skillT, { tempo: S.opts.tempo, protecao: S.prot });
  },

  // Bola durante o drible: velocidade = a do corpo + a do caminho + um ganho
  // (com teto) que fecha a diferença até o ponto pedido. Nunca move a bola de lugar.
  driveSkillBall(p, dt) {
    const S = p.sk, b = this.ball, t = p.skillT, tp = Math.max(0, t - dt);
    const A = this.skillRel(S, tp), C = this.skillRel(S, t);
    const fx = S.fx, fz = S.fz;
    // Ponto pedido no começo do passo (corpo onde estava) e quanto o caminho andou.
    const ax = p.px + A.f * fx - A.s * fz, az = p.pz + A.f * fz + A.s * fx;
    const df = C.f - A.f, ds = C.s - A.s;
    let ex = (ax - b.x) * PLAYER.sklGain, ez = (az - b.z) * PLAYER.sklGain;
    const el = Math.hypot(ex, ez);
    if (el > PLAYER.sklCorrMax) { ex *= PLAYER.sklCorrMax / el; ez *= PLAYER.sklCorrMax / el; }
    b.vx = (p.x - p.px) / dt + (df * fx - ds * fz) / dt + ex;
    b.vz = (p.z - p.pz) / dt + (df * fz + ds * fx) / dt + ez;
    b.vy = (C.h - A.h) / dt + clamp((A.h - b.y) * PLAYER.sklGain, -3, 3);
    b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt;
    if (b.y < BALL.radius) { b.y = BALL.radius; if (b.vy < 0) b.vy = 0; }
    b.spinY = 0;
    // Bola longe do pé (drible errado) ou solta de propósito (caneta, chapéu, vaca):
    // adversário em cima dela fica com ela. Ninguém do time de quem dribla disputa.
    const d = Math.hypot(b.x - p.x, b.z - p.z);
    const loose = C.livre || (d > 1.0 && this.protectT <= 0);
    if (loose && b.y < 1.2) {
      const reach = C.livre ? PLAYER.sklLooseReach : 0.6;
      for (const q of this.players) {
        if (q.team === p.team || (C.livre && q === S.immune) || q.sentOff || q.action === 'stun' || q.action === 'recover') continue;
        if (Math.hypot(b.x - q.x, b.z - q.z) < reach) {
          this.endSkill(p, false);
          this.setOwner(q);
          this.events.push({ type: 'tackle', team: q.team, id: q.id, kind: 'loose', won: true });
          return;
        }
      }
    }
    if (t >= S.T - 1e-9) this.endSkill(p, true);
  },

  // Fim do drible (ok = terminou inteiro). A velocidade de saída fica um instante
  // (sem acelerar além dela: ver boostT em match.js).
  endSkill(p, ok) {
    if (p.action === 'skill') p.action = 'none';
    p.sk = null; p.actionT = 0;
    if (ok) { p.boostT = Math.max(p.boostT, PLAYER.sklHoldExit); this.forceTouch = false; }
  },

  // Finta: cada defensor da IA perto avalia uma vez, no pico (chanceFinta). Quem
  // cai sofre o efeito do tipo, sempre por velocidade, e fica sem dar o bote.
  skillFeint(p, S, f) {
    const lado = (f.lado || 0) * (S.opts.espelho ? -1 : 1);
    const rx = -S.fz, rz = S.fx; // direita de quem dribla
    for (const q of this.players) {
      if (q.team === p.team || q.role === 'GK' || q.sentOff || q.busy) continue;
      if (q === this.controlled && !this.demo) continue; // o humano vê a finta e decide sozinho
      const dx = q.x - p.x, dz = q.z - p.z, dist = Math.hypot(dx, dz);
      if (dist > PLAYER.sklFeintDist || dist < 1e-3) continue;
      // Leitura: desarme do defensor e leitura do nível (read: 0,08 fácil a 0,28 difícil).
      const leitura = clamp(0.5 * this.attr(q, 'tackling') + this.levelOf(q.team).read, 0, 1);
      const ch = chanceFinta(f, { ang: Math.abs(anguloRelativo(dx, dz, S.h0)), dist, leitura, cercando: !!q.jockey, engana: S.engana });
      if (this.rng() >= Math.min(0.9, ch * PLAYER.sklFeintGain)) continue;
      const E = EFEITO_FINTA[f.tipo] || EFEITO_FINTA.lado;
      let vx = 0, vz = 0;
      if (f.tipo === 'lado') {
        const sg = lado || (this.rng() < 0.5 ? 1 : -1);
        vx = rx * sg * E.desloc / E.trava; vz = rz * sg * E.desloc / E.trava;
      } else if (f.tipo === 'freio') {
        vx = q.vx * E.freia; vz = q.vz * E.freia;
      } else if (f.tipo === 'chute') {
        vx = -dx / dist * E.desloc / E.trava; vz = -dz / dist * E.desloc / E.trava;
      } else if (f.tipo === 'velocidade') {
        const qs = Math.hypot(q.vx, q.vz), sp = Math.max(qs, E.desloc / E.trava);
        const ux = qs > 0.3 ? q.vx / qs : -dx / dist, uz = qs > 0.3 ? q.vz / qs : -dz / dist;
        vx = ux * sp; vz = uz * sp;
      }
      q.action = 'recover'; q.actionT = E.trava;
      q.foolT = E.trava; q.foolVX = vx; q.foolVZ = vz;
      q.tackleCd = Math.max(q.tackleCd, E.trava + 0.2);
      this.events.push({ type: 'fooled', team: q.team, id: q.id, kind: f.tipo, by: p.id });
    }
  },

  // Bola solta: quem está mais perto e em condição domina (ou o goleiro defende).
  checkPickup() {
    const b = this.ball;
    let best = null, bd = Infinity, bestGk = false, bestReach = 1;
    for (const p of this.players) {
      if (p.action === 'stun' || p.action === 'recover' || p.action === 'slide' || p.sentOff) continue;
      if (p.id === this.noPickupId && this.noPickupT > 0) continue;
      const gkBox = p.role === 'GK' && this.inOwnBox(p);
      // A barreira salta: bloqueia mais alto que um jogador parado. O goleiro que
      // saiu na bola alta (gkClaim, keeper.js) salta para ela.
      if (b.y > (gkBox ? 2.5 + (p.gkClaim ? 0.25 : 0) : p.wall ? 1.95 : 1.2)) continue;
      // Bola que já passou da linha do gol não pode mais ser defendida. (Sem isso
      // o goleiro "agarrava" atrás da linha e a defesa virava gol.)
      if (gkBox && Math.abs(b.x) > HL - 0.05) continue;
      // No mergulho o goleiro vai para o lado, não para a frente: a bola tem de
      // chegar à linha do corpo dele (sem isso ele "pegava" a bola 1 m à frente,
      // antes de a curva do chute colocado abrir).
      if (gkBox && p.action === 'dive' && Math.abs(b.x - p.x) > 0.6) continue;
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      // Quem o jogador controla e quem espera o passe dominam a bola de um pouco mais longe.
      const eager = p === this.controlled || p === this.passTarget;
      // Quem cerca corta a linha de passe com mais alcance.
      const cut = p.jockey && this.lastTouch && this.lastTouch.team !== p.team ? PLAYER.jockeyIntercept : 1;
      // No mergulho, bola alta (ângulo) é mais difícil de alcançar que bola baixa.
      // Bola rápida passa antes de a mão chegar: o alcance encolhe com a velocidade
      // (é o que dá valor à força do chute sem tornar o goleiro inútil no fraco).
      const fast = clamp(1.35 - Math.hypot(b.vx, b.vz) / 40, 0.5, 1);
      const gr = gkBox ? 0.9 + 0.2 * this.attr(p, 'reach') : 1;
      const reach = gkBox ? (p.action === 'dive' ? PLAYER.gkDiveReach * fast * (b.y > 1.7 ? 0.75 : 1) : PLAYER.gkReach * Math.max(0.75, fast)) * gr
        : PLAYER.controlRadius * (eager ? 1.25 : 1) * cut;
      if (d < reach && d < bd) { bd = d; best = p; bestGk = gkBox; bestReach = reach; }
    }
    if (!best) return;

    if (this.offside && best.team === this.offsideTeam && this.offside.has(best.id)) {
      const team = 1 - best.team;
      this.restart(team, clamp(best.x, -HL + 1, HL - 1), clamp(best.z, -PITCH.halfWidth + 1, PITCH.halfWidth - 1), 'freekick');
      this.events.push({ type: 'out', kind: 'offside', team });
      return;
    }

    // Bola caindo perto do gol: dá para bater de primeira (voleio). Na própria
    // área, com atacante em cima, a defesa da IA afasta de primeira.
    if (!bestGk && best.role !== 'GK' && b.y > 0.3 && b.y < PLAYER.headLow && !(this.noVolleyT > 0)) {
      const dir = attackDir(best.team);
      const human = best === this.controlled && !this.demo;
      const ga = Math.atan2(-best.z, dir * HL - best.x);
      const dGoal = Math.hypot(dir * HL - best.x, best.z);
      if (dGoal < 22 && Math.abs(best.z) < 15 && Math.cos(best.facing - ga) > -0.2
        && (human ? this.humanIntent(best) === 'shoot' : this.rng() < PLAYER.volleyChance)) {
        this.volley(best, false); return;
      }
      if (!human && this.inOwnBox(best) && this.rng() < 0.7
        && this.players.some((q) => q.team !== best.team && Math.hypot(q.x - best.x, q.z - best.z) < 3)) {
        this.volley(best, true); return;
      }
    }

    if (!bestGk && best.role !== 'GK' && this.contest(best, bd)) return;

    const rel = this.ctlSpeed(best);
    if (bestGk) {
      // Goleiro: agarra, espalma, manda por cima, rebate com o corpo ou soca (keeper.js).
      keeperSave(this, best, rel, bd, bestReach);
    } else if (rel > this.controlLimit(best)) {
      // Bola rápida demais para dominar: só muda de rumo se bater de verdade no
      // corpo dele (ballHitsBody, logo depois). Passar perto não basta.
    } else {
      this.setOwner(best);
      // Como a bola chegou, para o primeiro toque (carryBall): forte, alta ou
      // com marcador em cima, ela pode escapar do pé.
      this.touchIn = { rel, y: b.y };
    }
  },

  // Velocidade da bola para efeito de domínio. Conta a bola inteira e só parte
  // da corrida do jogador: quem corre ao encontro de um passe normal domina (com
  // um toque mais pesado), em vez de a bola rebater nele como se fosse um chute.
  ctlSpeed(p) {
    const b = this.ball;
    return Math.hypot(b.vx - p.vx * 0.4, b.vy, b.vz - p.vz * 0.4);
  },

  // Até que velocidade o jogador domina. Quem espera o passe amortece bola mais forte.
  controlLimit(p) {
    return (p === this.passTarget ? 26 : PLAYER.maxControlSpeed) + (this.attr(p, 'firstTouch') - 0.5) * 8;
  },

  // Dividida: um adversário chega na bola junto com quem ia dominar. Ela espirra,
  // e para que lado depende da força e do embalo de cada um (collide.js).
  contest(best, bd) {
    const b = this.ball;
    if (this.time < (this.contestUntil || 0) || Math.hypot(b.vx, b.vz) > 12 || b.y > 0.6) return false;
    let rival = null, rd = Infinity;
    for (const q of this.players) {
      if (q.team === best.team || q.role === 'GK' || q.busy || q.sentOff) continue;
      if (q.id === this.noPickupId && this.noPickupT > 0) continue;
      const d = Math.hypot(b.x - q.x, b.z - q.z);
      if (d < PLAYER.controlRadius * 1.1 && d - bd < 0.22 && d < rd) { rd = d; rival = q; }
    }
    if (!rival) return false;
    // Os dois precisam estar indo na bola; parado ao lado dela não disputa.
    const going = (p) => { const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz) || 1; return (p.vx * dx + p.vz * dz) / d; };
    if (going(best) < 1.5 || going(rival) < 1.5) return false;
    const r = resolveChallenge(b, best, rival, this.rng, this.attr(best, 'strength'), this.attr(rival, 'strength'));
    this.contestUntil = this.time + 0.8;
    const won = r.favor || best;
    this.touch(won, 0.2);
    if (r.favor) {
      // Quem perdeu a dividida fica um instante para trás.
      const lost = r.favor === best ? rival : best;
      lost.action = 'recover'; lost.actionT = 0.25;
      this.noPickupId = lost.id; this.noPickupT = 0.35;
    }
    this.lastHow = 'other'; this.lastShot = null;
    this.events.push({ type: 'challenge', team: won.team, id: won.id, a: best.id, b: rival.id, clean: !!r.favor, speed: r.speed });
    return true;
  },

  // Marcador perto o bastante para a proteção de bola (o mais próximo).
  shieldFrom(p) {
    let best = null, bd = PLAYER.shieldRange;
    for (const q of this.players) {
      if (q.team === p.team || q.sentOff || q.role === 'GK') continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  },

  // Proteção: o corpo fica entre o marcador e a bola. Parado ou devagar, o
  // jogador gira de costas para o marcador (a condução mantém a bola à frente do
  // corpo, ou seja, do lado oposto); andando, o corpo segue o movimento.
  shieldBody(p, q, len, dt) {
    p.shield = true;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
    p.shieldX = dx / d; p.shieldZ = dz / d; // direção do marcador, para o desenho
    if (len < 0.5) p.facing = turnToward(p.facing, Math.atan2(-dz, -dx), PLAYER.turnRate * 0.7 * dt);
  },

  touch(p, lock) {
    this.lastTouch = p; this.passTarget = null; this.offside = null; this.lastHow = 'other';
    this.noPickupId = p.id; this.noPickupT = lock;
  },
};
