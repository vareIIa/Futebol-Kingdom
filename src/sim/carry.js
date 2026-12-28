// Condução: toques do pé combinados com a passada (o plano é de touch.js), bola
// presa (goleiro, bola parada, dribles), os dribles e o domínio da bola solta.
// Métodos da partida (entram em Match.prototype), por isso usam this.
import { Math } from '../core/mat.js';
import { ADIANTA, BALL, DOMINIO, GUIA, MOVE, PLAYER, RUA, SIM_DT } from '../config.js';
import { HL, HW } from './campo.js';
import { clamp, passoDe, angleDiff, smoothstep, naMao } from './util.js';
import {
  NMAX, NMIN, PX, PZ, PF, PV, BX, BY, BZ, TX, TZ, ajusteDeFase, custo, encontro, escolher, fase, forca, maiorDistancia,
  COSTAS, parteDoPe, prever, quandoPe, rolar, semVirar,
} from './touch.js';
import { rumoDoToque } from './direcional.js';
import { resolveChallenge } from './collide.js';
import { pressureOn, balanceOf, touchError } from './execution.js';
import { noChao } from './queda.js';
import { soltaBola } from './goleiro-controle.js';
import { abriu, bolaNasMaos, gkStandReach, keeperSave, diveBody, recolhe } from './keeper.js';
import { encosta } from './dominio.js';
import {
  SKILLS, bolaNoInstante, corpoNoInstante, corpoDoDrible, andaNoDrible, caminhoDoDrible, toquesDe, duracao, execucao, nivelDe,
  podeEmendar, podeVirar, janelaEm, efeitoNoBote, chanceFinta, EFEITO_FINTA, anguloRelativo,
} from './skills.js';

const DV = {}; // corpo do goleiro no mergulho (diveBody)
const ENC = { n: 0, t: 9, f: 0, s: 0, y: 0, b: 0, chega: false, tras: false };
const CHEGA = 12;   // até quantos passos se espera a bola que ainda chega ao alcance do pé
const CRUZA = 0.45; // até onde o pé combinado cruza o corpo para dominar a bola (m)

// Dribles de antes (a IA ainda pede por estes nomes) → ids de skills.js.
const OLD_IDS = { cut: 'corte', stepover: 'pedalada', spin: 'puxada' };
const smooth01 = (u) => { const t = clamp(u, 0, 1); return t * t * (3 - 2 * t); };
const flipPe = (pe) => (pe === 'R' ? 'L' : 'R');

// Como o drible pedido sai: para que lado, com que pé, e se é ele mesmo. lado: o da saída (0: o que deixa o
// toque decisivo no pé bom). limitar: troca pela reserva até caber no que o jogador sabe; quem joga pode
// tentar um de uma estrela acima (folga), que sai pior. ia: conta o nível que a ficha dá para a IA.
export function resolverPorId(id, lado, estrelas, peBom = 'R', limitar = false, folga = 0, ia = false) {
  let sk = SKILLS[id];
  if (!sk) return null;
  if (limitar && nivelDe(sk, ia) > estrelas + folga) {
    while (nivelDe(sk, ia) > estrelas && sk.reserva) sk = SKILLS[sk.reserva];
    if (nivelDe(sk, ia) > estrelas) sk = SKILLS.corte;
  }
  const canon = Math.sign(sk.saida.rumo) || 0, peCanon = sk.pePrincipal || 'R';
  let espelho;
  if (canon === 0 || !lado) espelho = peCanon !== peBom;
  else espelho = (lado >= 0 ? 1 : -1) !== canon;
  let pe = espelho ? flipPe(peCanon) : peCanon, fraco = pe !== peBom, alt = false;
  if (fraco && sk.alt) { alt = true; pe = peBom; fraco = false; }
  return { id: sk.id, pedido: id, espelho, pe, fraco, alt, acimaDoNivel: nivelDe(sk, ia) > estrelas, lado: espelho ? -1 : 1 };
}

// Reposição do goleiro com a mão: onde a bola vai no preparo (u de 0 a 1), no
// referencial do corpo [à frente, à direita, altura]: do peito para trás e daí,
// acelerando, até o ponto em que sai. (Primeiro sobe ou desce, depois vai para
// trás: em linha reta ela passaria colada no ombro, onde a mão não chega.)
const HAND = { roll: [[-0.06, 0.36, 0.8], [0.56, 0.17, 0.4]], over: [[-0.16, 0.34, 1.78], [0.34, 0.2, 1.88]] };
const HP = [0, 0, 0];
function handPath(how, u) {
  const [A, B] = HAND[how], ax = smoothstep(0.15, 0.55, u), ay = smoothstep(0, 0.45, u), b = Math.pow(clamp((u - 0.5) / 0.5, 0, 1), 1.7);
  for (let i = 0; i < 3; i++) { const h = i === 0 ? 0.35 : i === 1 ? 0 : 1.05, q = h + (A[i] - h) * (i ? ay : ax); HP[i] = q + (B[i] - q) * b; }
  return HP;
}

export const carryMethods = {
  // Dá para passar ou chutar já? (Logo depois de um domínio ruim, touchCd, ela ainda está fugindo do pé.
  // Caindo do peito ou da coxa, dá quando ela vai estar embaixo no tempo de a perna chegar.)
  ballInReach(p) {
    const b = this.ball, T = 0.13;
    return naMao(p) || (!(p.touchCd > 0) && !(p.cedeN > 0) && (!!this.deadBall || b.y <= PLAYER.bolaAlta || (b.vy < 0 && b.y + b.vy * T - 0.5 * BALL.gravity * T * T < PLAYER.bolaAlta + 0.1)) && Math.hypot(this.ball.x - p.x, this.ball.z - p.z) <= PLAYER.kickReach);
  },

  // Dá para quem joga armar já o passe ou o chute? A bola que ele acabou de adiantar ainda foge do pé: armada
  // ali, a perna ia ao ar e voltava sem bater. A que ele está alcançando se arma antes, e bate ao chegar.
  prontoParaBater(p, alcanca = this.ballInReach(p)) {
    if (!p.gModo || this.deadBall || p.speed < 0.6 || this.ball.y > PLAYER.bolaAlta) return alcanca;
    if (p.touchCd > 0 || p.cedeN > 0) return false;
    const b = this.ball, dx = b.x - p.x, dz = b.z - p.z, D = Math.hypot(dx, dz), foge = ((b.vx - p.vx) * dx + (b.vz - p.vz) * dz) / Math.max(D, 0.1);
    if (foge > 0.3) return D + foge * 0.085 < PLAYER.touchReach;
    return this.reachWait(p, PLAYER.kickRelease, PLAYER.kickArma) < PLAYER.kickArma;
  },

  // Condução: a bola rola solta e só muda de rumo quando um pé encosta nela.
  // Cada toque já sai com o próximo combinado (p.tp): com que pé, com que parte
  // dele e em que passo, e manda a bola para onde esse pé vai estar.
  carryBall(dt) {
    const p = this.owner, b = this.ball;
    // Bola parada (restarts.js): fica na marca, ou nas mãos no lateral, até a
    // cobrança. Só a velocidade é zerada; a bola não é movida.
    // (Arremessando o lateral, ela vai com as mãos: atrás da cabeça e de volta.)
    if (this.deadBall === 'throwin' && p.kick && p.role !== 'GK') { p.tp = null; this.attachBall(dt); return; }
    if (this.setPieceLock(p)) { b.vx = 0; b.vy = 0; b.vz = 0; p.tp = null; return; }
    // Drible: a bola segue o caminho do drible só por velocidade (driveSkillBall).
    if (p.action === 'skill' && p.sk) { p.tp = null; this.driveSkillBall(p, dt); return; }
    if (p.role === 'GK' && (!p.gkPes || p.gkSolta > 0)) {
      this.forceTouch = true;
      if (p.gkSolta > 0) { soltaBola(this, p, dt); return; } // pondo a bola no chão (goleiro-controle.js)
      // Chutão: a bola saiu das mãos e cai pela física até o pé (kicks.js).
      if (p.gkDrop && p.kick) { b.decel = BALL.rollDecel; b.step(dt); return; }
      p.gkDrop = false;
      this.attachBall(dt);
      return;
    }
    // Condução: o pé decide com a bola onde ela está agora (é ali o contato,
    // a no máximo PLAYER.footReach do corpo) e só depois ela anda, já com a
    // velocidade nova.
    this.carryInner(dt);
    b.decel = BALL.dribbleDecel;
    b.step(dt);
  },

  // Os toques do pé na condução (a bola ainda não andou neste passo).
  carryInner(dt) {
    const p = this.owner, b = this.ball;
    let dx = b.x - p.x, dz = b.z - p.z;
    let d = Math.hypot(dx, dz);
    const R = PLAYER.footReach; // até onde a perna alcança a bola: só aí ela muda de rumo
    // Bola que escapou (bem além do pé): ninguém é dono de bola que não alcança.
    // Vira bola solta e quem chegar primeiro fica com ela — o humano também
    // (antes ele seguia "dono" de uma bola parada a dezenas de metros e o jogo
    // travava).
    if (p.adiN > 0) p.adiN--;
    if (d > (p.adiN > 0 ? ADIANTA.solta : PLAYER.looseDist)) {
      this.owner = null; this.passTarget = null; this.firstTouch = false; this.touchIn = null;
      p.tp = null; p.adiN = 0;
      return;
    }

    // Bola longe do pé e um adversário em cima dela: ele rouba.
    if (d > 1.0 && this.protectT <= 0) {
      for (const q of this.players) {
        if (q.team === p.team || noChao(q)) continue;
        if (Math.hypot(b.x - q.x, b.z - q.z) < 0.6 && this.bolaNaFrente(q)) {
          this.setOwner(q);
          this.events.push({ type: 'tackle', team: q.team, id: q.id, kind: 'loose', won: true });
          return;
        }
      }
    }
    if (p.busy) { p.tp = null; p.cedeN = 0; return; }
    if (p.cedeN > 0) return this.cede(p); // ainda encostada nele (dominio.js)

    // Primeiro toque direcionado: o humano recebe com o direcional apertado e o
    // domínio já leva a bola ~1 m para o lado pedido (só velocidade, sem salto).
    // Sem direção, a condução normal mata a bola no pé.
    // (Só com a bola ao alcance do pé: ganha de um bote ou de uma dividida, ela
    // pode estar um pouco longe e o primeiro toque espera o pé chegar.)
    if (this.firstTouch && d <= R) {
      this.firstTouch = false;
      // Domínio imperfeito (execution.js): bola forte, alta ou com marcador em
      // cima escapa do pé. Passe normal com o jogador livre sai limpo.
      const tin = this.touchIn;
      this.touchIn = null;
      if (tin) {
        const te = touchError(p, { pressure: pressureOn(this.players, p), balance: balanceOf(p, 0), relSpeed: tin.rel, height: tin.y }, this.rng);
        if (tin.corpo) return this.bateNoCorpo(p, tin.corpo, te);
        if (te.heavy > 0.05 && d > 0.01) {
          const wx = b.vx, wz = b.vz, cf = Math.cos(p.facing), sf = Math.sin(p.facing), s = cf * dz - sf * dx;
          const pe = this.peDoDominio(p, s);
          this.settle(b);
          if (te.loose) {
            // Escapou de vez: sai do corpo dele para o lado em que bateu e fica em disputa.
            const ca = Math.cos(te.angle), sa = Math.sin(te.angle);
            const ux = (dx * ca - dz * sa) / d, uz = (dx * sa + dz * ca) / d;
            // (No ar nada a freia: a que chega quicando sai mais devagar, para parar na mesma distância.)
            const h = Math.max(0, b.y - BALL.radius), vq = Math.sqrt(b.vy * b.vy + 2 * BALL.gravity * h);
            const ar = h > 0.02 ? (vq + b.vy + 1.6 * BALL.restitution * vq) / BALL.gravity : 0;
            const a = BALL.rollDecel, v0 = a * (Math.sqrt(ar * ar + 2 * (0.4 + te.heavy) / a) - ar);
            b.vx = p.vx * 0.5 + ux * v0; b.vz = p.vz * 0.5 + uz * v0;
            this.owner = null; this.passTarget = null;
            this.noPickupId = p.id; this.noPickupT = 0.3;
          } else {
            // Domínio ruim que não escapou: sai comprida, fora do alcance do pé, no caminho dele
            // (parado, para o lado de onde veio), e ele vai buscá-la.
            const n = 16, k = n - 1;
            prever(p, this.pesoDe(p), p.tvTurn);
            const rumo = Math.hypot(p.tvx, p.tvz) > 1 ? Math.atan2(PZ[k] - PZ[k - 4], PX[k] - PX[k - 4]) : Math.atan2(dz, dx);
            this.aimTouch(p, k, rumo + clamp(te.angle, -0.6, 0.6), Math.min(0.72 + 0.4 * te.heavy, 1.1), 0, n);
            p.touchCd = (n - 2) * SIM_DT;
          }
          this.marcaToque(p, pe, this.parteDoDominio(p, pe), wx, wz, dx * cf + dz * sf, s);
          p.tp = null;
          this.forceTouch = false;
          this.events.push({ type: 'heavyTouch', team: p.team, id: p.id, heavy: te.heavy, loose: te.loose });
          return;
        }
      }
      if (PLAYER.directedTouch && p.hum && Math.hypot(p.wishX, p.wishZ) > 0.3) {
        this.events.push({ type: 'firstTouch', directed: true, team: p.team, id: p.id });
      }
      if (p.disfarce) this.disfarca(p); // (modos.js)
      if (tin) { const c = Math.cos(p.facing), s = Math.sin(p.facing); if (this.cedeNoPe(p, dx * c + dz * s, c * dz - s * dx)) return; }
    }
    // (Drible combinado, à espera da bola: no lance em que ela servir, começa.)
    // (O giro de primeira sai do próprio domínio: o pé já está nela.)
    if (p.sklEsp && (p.sklEsp.primeira ? d <= R && this.skillTenta(p, true) : this.skillTenta(p, false, 1))) return;
    this.planTouch(p, d);
  },

  // O ritmo da condução. A cada passo: prevê corpo, passada e bola; na hora
  // marcada, toca; se o plano não fecha mais (mudou o rumo, a bola vai sair do
  // alcance), combina outro com o pé que chega primeiro; e acerta a passada
  // (passos mais curtos ou mais longos) para esse pé estar lá no contato.
  planTouch(p, d) {
    const b = this.ball, R = PLAYER.footReach, tvs = Math.hypot(p.tvx, p.tvz);
    // Comando girando (o analógico rodando): a previsão continua o giro.
    const ang = Math.atan2(p.tvz, p.tvx), w = tvs > 1 && p.tvAng !== null ? angleDiff(p.tvAng, ang) / SIM_DT : 0;
    p.tvTurn = Math.abs(w) < 9 ? p.tvTurn + (w - p.tvTurn) * 0.35 : 0;
    p.tvAng = tvs > 1 ? ang : null;
    const muda = Math.hypot(p.tvx - p.vx, p.tvz - p.vz);
    p.stride += Math.max(0, fase(p, p.speed, muda) - Math.PI * p.speed * SIM_DT / passoDe(p, p.speed, true));
    prever(p, this.pesoDe(p), p.tvTurn, p.tp ? Math.max(0, p.tp.n - 1) : -1);
    if (p.adiCmd) this.miraAdianta(p); // (vai adiantar a bola: o toque é para lá)
    rolar(b);
    // Caindo do peito ou da coxa (dominio.js): o pé espera ela descer, e o próximo toque é lá embaixo.
    let alto = 0;
    if (b.y > PLAYER.bolaAlta) while (alto < NMAX && BY[alto] > PLAYER.bolaAlta) alto++;
    let T = p.tp;
    const embalo = T && T.longo ? T.vel : p.gL;
    if (T) T.n--;
    if (T && T.longo && T.n > NMIN + 3 && p.gModo && !T.cedo && this.mudouDeIdeia(T)) {
      const n = T.n, ja = PLAYER.touchPausa[p.close || p.shield ? 1 : 0] - (this.tick - p.toqueEm);
      T.cedo = true;
      for (let k = this.maisCedo(p, n, Math.max(NMIN, ja)); k < n - 2 && T.n === n; k += 3) {
        p.gX = BX[k]; p.gZ = BZ[k]; prever(p, this.pesoDe(p), p.tvTurn, k);
        const N = escolher(p, k, Math.min(n, k + 6), false);
        if (N && this.cabe(p, N, T.longo)) { N.longo = T.longo; N.vel = T.vel; N.cedo = true; T = N; T.tvx = TX[T.n]; T.tvz = TZ[T.n]; }
      }
      if (T.n === n) { p.gX = BX[n]; p.gZ = BZ[n]; prever(p, this.pesoDe(p), p.tvTurn, n); }
    }
    // Até quando a bola, como está, continua ao alcance do pé.
    // (O toque comprido de quem adianta a bola no pique, T.longo: ela sai do alcance e volta a ele na hora marcada.)
    const longe = (k) => Math.hypot(BX[k] - PX[k], BZ[k] - PZ[k]), naHora = () => T.n > 0 && longe(T.n) <= R - (T.n < NMIN ? 0.005 : 0.03) && maiorDistancia(T.n) < T.longo;
    // Mudou de rumo ou de passo logo depois dele, e na hora marcada ela ainda estaria longe: remarca para um pouco mais
    // tarde. (Tocar já, antes de ela sair do alcance, era a bola mudar de rumo com o pé a meio metro. Com adversário
    // perto toca já, sim: esperando, ela ficava para ele.)
    if (T && T.longo && p.gModo && T.n > 1 && !alto && !naHora() && this.espaco(p, p.facing) > PLAYER.touchEspaco[0]) {
      const n = T.n;
      for (let k = n + 1; k < NMAX && T.n === n; k += 3) {
        p.gX = BX[k]; p.gZ = BZ[k]; prever(p, this.pesoDe(p), p.tvTurn, k);
        const N = escolher(p, k, Math.min(NMAX, k + 4), false);
        if (N && this.cabe(p, N, T.longo + 0.5)) { N.longo = Math.max(T.longo, maiorDistancia(N.n) + 0.12); N.vel = T.vel; N.cedo = T.cedo; T = N; T.tvx = TX[T.n]; T.tvz = TZ[T.n]; }
      }
      if (T.n === n) { p.gX = BX[n]; p.gZ = BZ[n]; prever(p, this.pesoDe(p), p.tvTurn, n); }
    }
    let lim = 0;
    if (T && T.longo && naHora()) lim = T.n;
    while (lim < NMAX && longe(lim + 1) <= R - 0.03) lim++; // (a mesma folga de escolher)
    // A que ele alcança de longe (a do domínio ruim, a que adiantou) está chegando ao pé, não fugindo dele: em
    // quantos passos chega. Sem isto ele a cutucava a cada passo, na ponta do pé, com a perna saltando até ela.
    let chega = 0;
    if (lim < 1 && !alto) {
      for (chega = 2; chega <= CHEGA && longe(chega) > R - 0.03;) chega++;
      if (chega > CHEGA) chega = 0;
      else for (lim = chega; lim < NMAX && longe(lim + 1) <= R - 0.03;) lim++;
    }
    const perto = d <= R || lim > 0;
    // Primeiro toque; a hora marcada; ou a bola que sairia do alcance no próximo
    // passo (é o que garante que ninguém a perde sozinho ao girar o analógico).
    // Chute armado: ele conta com a bola onde ela vai estar; só leva toque se ela for escapar dele.
    const arma = p.kick && !(p.kick.hold && p.kick.hold.on) && !(p.kick.espera > 0 || p.kick.gira > 0);
    // (Domínio ruim, touchCd: a bola corre e ele vai atrás.)
    let foge = lim < 1 && !(p.touchCd > 0) && !alto;
    if (foge && arma) { const n = clamp(Math.ceil(p.kick.t / SIM_DT), 1, NMAX); foge = Math.hypot(BX[n] - PX[n], BZ[n] - PZ[n]) > 0.8; }
    // Corpo barrado (encostou em outro jogador) com a bola indo embora: a previsão não vê isso,
    // mas a bola está mais longe do que o previsto. Mata a bola antes de ela sair do alcance.
    const g = d - p.pertoD, preso = this.time - p.pertoEm < 1.5 * SIM_DT && d > 0.5 && d - p.pertoP > 0.025 && d + 1.5 * g > R - 0.02 && !arma && !alto;
    p.pertoD = d; p.pertoP = Math.hypot(BX[1] - PX[1], BZ[1] - PZ[1]); p.pertoEm = this.time;
    if (d <= R && ((this.forceTouch && !arma) || (T && T.n <= 0) || foge || preso)) { this.touchBall(p, this.forceTouch || preso || !T || T.n > 0 ? null : T, preso); return; }
    // Com o chute armado (ou logo depois de um domínio ruim) não há toque marcado.
    // (Segurando o botão do passe a condução segue: sem isso ele passava por cima da bola.)
    // (O fim desse tempo já serve para combinar: o pé precisa dele para chegar à bola.)
    if (arma || p.touchCd > NMIN * SIM_DT) { p.tp = null; return; }
    if (tvs < 0.3 && lim >= NMAX && b.y < BALL.radius + 0.05 && !p.adiCmd) {
      // Parado com a bola no pé (ou ela chegando lá sozinha): nada a fazer.
      const cf = Math.cos(PF[NMAX]), sf = Math.sin(PF[NMAX]), dx = BX[NMAX] - PX[NMAX], dz = BZ[NMAX] - PZ[NMAX];
      const f = dx * cf + dz * sf, s = cf * dz - sf * dx;
      if (f > 0.16 && f < 0.5 && Math.abs(s) < 0.24) { p.tp = null; return; }
    }
    const nMax = alto ? Math.min(NMAX, alto + 10) : perto ? lim : NMAX, parado = p.speed < 0.6;
    // Arrancando com a bola ficando para trás: toca o quanto antes.
    const atras = (BX[NMIN] - PX[NMIN]) * Math.cos(PF[NMIN]) + (BZ[NMIN] - PZ[NMIN]) * Math.sin(PF[NMIN]) < 0.08, nMin = Math.max(atras ? 3 : NMIN, alto, chega, p.gModo && !p.adiCmd ? PLAYER.touchPausa[p.close || p.shield ? 1 : 0] - (this.tick - p.toqueEm) : p.adiCmd === 1 ? this.esperaTapa(p) : 0);
    // (Pé já a caminho da bola: numa troca às pressas, é ele que vai.)
    const ido = T && T.n < 9 ? T.foot : -1, kI = T ? T.kind : '', bI = T ? T.b : 0;
    if (T && (T.n > nMax || T.n < 1)) T = null; // (n < 1: a hora passou com a bola fora do alcance)
    let cT = Infinity;
    if (T) {
      const kd = T.kind, bd = T.b, novo = this.mudouDeIdeia(T);
      cT = custo(p, T.foot, T.n, T, parado);
      // A parte do pé combinada continua; com o pé já a caminho, o rumo do
      // empurrão também (trocar no fim torcia a perna de uma vez).
      if (T.n < NMIN || (T.kind !== 'sola' && kd !== 'sola' && (Math.abs(T.b) < 0.6 || (T.n < 9 && !novo)))) T.kind = kd;
      if (T.n < 9 && T.kind === kd) { const g = novo ? 0.3 : 0.1; T.b = semVirar(kd, T.foot, bd, bd + clamp(angleDiff(bd, T.b), -g, g)); }
    }
    // Drible à espera: o toque de que ele sai é o mais cedo que der. (Se ele já soltou a direção, continua longo: sem isso
    // ele freava antes de chegar na bola, e ela ia embora.)
    if ((p.sklEsp || p.adiCmd) && T && T.n > NMIN + 2) { const N = escolher(p, nMin, Math.min(nMax, T.n - 2), parado, ido); if (N && N.custo < cT + 0.6) { T = N; T.tvx = TX[T.n]; T.tvz = TZ[T.n]; cT = N.custo; if (p.gPara && maiorDistancia(T.n) > R - 0.05) T.longo = maiorDistancia(T.n) + 0.12; } }
    // (Pé quase na bola: vai até o fim. Trocar aí por um toque mais tarde, passo após
    // passo, era passar por cima da bola sem tocar nela.)
    if (!T || (T.n >= NMIN && (cT > T.custo + (T.longo ? 1.5 : 0.2) || this.mudouDeIdeia(T)))) {
      const N = d > R && T ? null : escolher(p, Math.min(nMin, nMax), Math.min(nMax, T ? Math.max(T.n, NMIN) : alto ? nMax : 22), parado, ido);
      if (N && N.custo < cT - 0.06 && (!T || !p.gModo || N.n === T.n || this.trocaPor(p, N, T))) {
        T = N;
        // (Adiantou o toque do pé que já ia: chega pelo lado da bola em que vinha. Dar a volta nela não dá tempo.)
        if (N.foot === ido && N.n < NMIN && kI !== 'sola' && N.kind !== 'sola') { N.kind = kI; N.b = bI + clamp(angleDiff(bI, N.b), -0.3, 0.3); }
      }
      if (T) { T.tvx = TX[T.n]; T.tvz = TZ[T.n]; T.custo = Math.min(T.custo ?? cT, cT); if (p.gModo && maiorDistancia(T.n) > R - 0.05) T.longo = Math.max(T.longo || 0, maiorDistancia(T.n) + 0.12); }
    }
    p.tp = T;
    if (!T) return;
    T.vel ??= embalo; // (o que o plano conta que ele vai ter)
    p.gX = BX[T.n]; p.gZ = BZ[T.n];
    // A passada: o que falta de fase para o pé do toque chegar na hora, dividido
    // pelos passos que restam (parado ela corre mais: o pé sai dali mesmo).
    p.stride += clamp(ajusteDeFase(T) / T.n, -0.09, parado ? 0.3 : 0.14);
  },

  // O comando no toque T não é mais o que se esperava quando ele foi combinado?
  mudouDeIdeia(T) { return Math.hypot(TX[T.n] - T.tvx, TZ[T.n] - T.tvz) > 1.2; },

  // O toque: a bola está no pé (T: o plano; null: primeiro toque ou emergência,
  // com o pé que der) e sai para onde o pé do próximo toque vai estar.
  // (preso: o corpo não está saindo do lugar; a bola fica onde ele está. mesmo: ela ainda está no
  // pé que a amorteceu, dominio.js, e é ele que a solta.)
  touchBall(p, T, preso = false, mesmo = false) {
    if (p.sklEsp && this.skillTenta(p, true)) return; // o drible pedido sai deste toque
    if (p.adiCmd) { this.adiantaNoToque(p, T); return; }
    p.adiN = 0;
    const b = this.ball, tvs = Math.hypot(p.tvx, p.tvz), wx = b.vx, wz = b.vz;
    const dx = b.x - p.x, dz = b.z - p.z, cf = Math.cos(p.facing), sf = Math.sin(p.facing);
    const f = dx * cf + dz * sf, s = cf * dz - sf * dx;
    // (No domínio, o pé do lado em que ela chega: é o que o desenho já levou ao encontro dela.)
    const foot = T ? T.foot : mesmo ? p.cedePe : this.peDoDominio(p, s), jeito = T ? T.kind : mesmo ? p.touchKind : this.parteDoDominio(p, foot);
    p.rcvTick = -9;
    this.forceTouch = false;
    this.settle(b); // (antes da conta da força: a que vem quicando ainda cai e bate no chão)
    if (p.gModo) { p.gC = rumoDoToque(p, p.speed); if (!T || T.n > 0) prever(p, this.pesoDe(p), 0, 0); } // (é neste toque que ele vira)
    let next = null;
    if (tvs < 0.3 || preso) {
      // Parando: pisa na bola e a deixa logo à frente de onde o corpo vai parar.
      let k = 0;
      while (!preso && k < NMAX && PV[k] > 0.05) k++;
      if (!this.aimTouch(p, k, PF[k], 0.33, foot ? 0.05 : -0.05, NMAX)) next = escolher(p, 6, 14, p.speed < 0.35);
    } else next = this.nextTouch(p, foot, T ? T.kind : '', tvs);
    p.pertoP = Math.hypot(BX[1] - PX[1], BZ[1] - PZ[1]);
    p.tp = next; p.toqueEm = this.tick;
    if (next) { next.tvx = TX[next.n]; next.tvz = TZ[next.n]; next.vel = p.gL; p.gX = BX[next.n]; p.gZ = BZ[next.n]; }
    this.marcaToque(p, foot, jeito, wx, wz, f, s, T ? T.b : NaN);
    p.skillChain = 0; // toque normal: o próximo drible não conta como emendado
  },

  // Para o desenho: pé, parte dele (a combinada, ou a que servir) e direção do empurrão
  // (no mundo) que tirou a bola da velocidade (wx, wz) que ela trazia, em (f, s) do corpo.
  // (b: o rumo combinado, para o pé não dar a volta na bola no instante do contato.)
  marcaToque(p, foot, jeito, wx, wz, f, s, b = NaN) {
    const ix = this.ball.vx - wx, iz = this.ball.vz - wz;
    p.touchAng = Math.hypot(ix, iz) > 0.2 ? Math.atan2(iz, ix) : p.facing;
    if (jeito && b === b) p.touchAng = p.facing + semVirar(jeito, foot, b, angleDiff(p.facing, p.touchAng));
    p.touchKind = jeito || parteDoPe(foot, angleDiff(p.facing, p.touchAng), f, s, Math.hypot(p.tvx, p.tvz), p.speed, p.foot === 'L' ? 0 : 1, Math.hypot(wx, wz));
    p.touchSide = foot; p.touchT = PLAYER.touchAnim;
  },

  // Velocidade da bola para estar a f m à frente e s m à direita do corpo daqui a
  // n passos, no rumo ang (k: em que passo da previsão se olha o corpo). Se o
  // caminho passaria por baixo do corpo (meia-volta), manda a bola só até o lado
  // para onde ele está girando, e devolve false: outro toque a leva o resto.
  aimTouch(p, k, ang, f, s, n) {
    const b = this.ball, c = Math.cos(ang), q = Math.sin(ang);
    let ox = f * c - s * q, oz = f * q + s * c, direto = true;
    const dx = b.x - PX[0], dz = b.z - PZ[0], a0 = Math.atan2(dz, dx), volta = angleDiff(a0, Math.atan2(oz, ox));
    if (Math.abs(volta) > 1.75 && Math.hypot(dx, dz) > 0.15 && !(p.gModo && this.passaLivre(PX[k] + ox, PZ[k] + oz, n))) {
      let j = 1;
      while (j < NMAX && Math.abs(angleDiff(PF[0], PF[j])) < 0.2) j++;
      const giro = angleDiff(PF[0], PF[j]), a = a0 + (Math.abs(giro) >= 0.2 ? Math.sign(giro) : Math.sign(volta)) * 1.45;
      ox = 0.36 * Math.cos(a); oz = 0.36 * Math.sin(a); direto = false;
      n = Math.min(n, 10); k = n - 1;
    }
    const tx = PX[k] + ox - b.x, tz = PZ[k] + oz - b.z, D = Math.hypot(tx, tz), v = forca(D, n, b);
    b.vx = D > 1e-4 ? tx / D * v : 0; b.vz = D > 1e-4 ? tz / D * v : 0;
    rolar(b);
    return direto;
  },

  // Mandando a bola daqui até (x, z) em n passos, ela passa ao lado do corpo (que já vai saindo dali), sem bater nele?
  passaLivre(x, z, n) {
    const b = this.ball, D = Math.hypot(x - b.x, z - b.z), v = forca(D, n, b);
    if (D < 1e-3) return true;
    rolar(b, (x - b.x) / D * v, (z - b.z) / D * v);
    for (let k = 1; k < n; k++) if (Math.hypot(BX[k] - PX[k], BZ[k] - PZ[k]) < 0.24) return false;
    return true;
  },

  // Mudou de direção com a bola longe: em quantos passos, no mínimo, ele chega nela apertando o passo.
  maisCedo(p, n, de) {
    const v0 = p.speed, vm = Math.max(v0, Math.min(GUIA.aperta[1], p.gL * GUIA.aperta[0]) * p.gF), a = 0.6 * MOVE.go;
    for (let k = de; k < n; k++) {
      const t = k * SIM_DT, ta = Math.min(t, (vm - v0) / a);
      if (Math.hypot(BX[k] - p.x, BZ[k] - p.z) - GUIA.noPe < v0 * t + a * ta * (t - ta / 2) + 0.12) return k;
    }
    return n;
  },

  // Quem joga só vira a partir do toque: mudando a hora dele, muda o caminho até lá. Refaz a previsão para o toque
  // N e diz se nela a bola ainda passa pelo pé (sem se afastar mais do que longo).
  cabe(p, N, longo) {
    p.gX = BX[N.n]; p.gZ = BZ[N.n]; prever(p, this.pesoDe(p), p.tvTurn, N.n);
    N.custo = custo(p, N.foot, N.n, N, false);
    return Math.hypot(BX[N.n] - PX[N.n], BZ[N.n] - PZ[N.n]) <= PLAYER.footReach - 0.03 && maiorDistancia(N.n) < longo;
  },
  // Troca o toque T, já combinado, por N? Se N não serve no caminho novo, fica tudo como estava.
  trocaPor(p, N, T) {
    if (this.cabe(p, N, Math.max(T.longo || 0, PLAYER.footReach))) return true;
    p.gX = BX[T.n]; p.gZ = BZ[T.n]; prever(p, this.pesoDe(p), p.tvTurn, T.n);
    return false;
  },

  // Combina o próximo toque logo depois de um (pé foot, parte kind) e dá a força.
  // Com espaço à frente a bola vai longe, e mais longe a cada toque em que ele segue reto: duas
  // passadas entre um e outro, depois três e, no pique, até cinco (quem dribla bem, menos;
  // PLAYER.touchLongo). Com um adversário por perto, no pique é um toque a cada duas passadas, com o
  // mesmo pé (peito do pé), e no trote o pé bom leva com a parte de fora, ajeita com a de dentro duas
  // passadas depois, e o outro devolve na seguinte. Virando ou arrancando, duas passadas; bola colada
  // ou devagar, um toque a cada passada, de um pé para o outro.
  nextTouch(p, foot, kind, tvs) {
    const L = PLAYER, g = p.gModo > 0, bom = p.foot === 'L' ? 0 : 1, ta = g ? p.gC : Math.atan2(p.tvz, p.tvx);
    if (g) tvs = p.gL * p.gF; // (virando ele freia, mas é a essa velocidade que quer ir)
    const muda = Math.hypot(p.tvx - p.vx, p.tvz - p.vz), vira = Math.abs(angleDiff(p.speed > 1 ? Math.atan2(p.vz, p.vx) : p.facing, ta));
    const colada = p.close || p.shield || tvs < 2.8, gira = Math.abs(g ? p.gR : p.tvTurn) > 1 || muda > 3 || (g && vira > 0.3);
    const esp = this.espaco(p, ta), E = g ? L.touchEspaco : L.touchEspacoIA, livre = colada || (!g && this.time - this.ownSince < L.touchCalma) ? 0 : smoothstep(E[0], E[1], esp), pique = colada ? 0 : smoothstep(5, 6.2, tvs);
    const lead = p.shield ? 0.24 : p.close ? 0.26 : (L.touchLead + 0.05 * smoothstep(5, 6.8, tvs)) * this.nota(p, 'adianta'), escapa = this.nota(p, 'escapa');
    let steps = 1, dMax = L.touchFar;
    p.retos = gira || livre < 0.5 ? 0 : p.retos + 1;
    if (gira && !colada) { steps = livre > 0 ? 2 : 1; dMax += (L.touchVira - dMax) * livre; }
    else if (!colada) {
      // (A IA, que decide o passe a cada instante, adianta menos.)
      const R = g ? p.retos : Math.min(p.retos, esp > E[2] ? 2 : 1);
      steps = pique > 0.5 ? (R ? Math.min(5, 2 + R) : livre > 0 && g ? 3 : 2) : R > 2 ? 3 : livre > 0 || (foot === bom && kind !== 'dentro') ? 2 : 1;
      dMax = dMax * Math.min(1, escapa) * (1 - livre) + (L.touchLongo[0] + (L.touchLongo[1] - L.touchLongo[0]) * pique) * escapa * livre;
    }
    // (Bola já no fim do alcance: o próximo toque vem mais cedo, até ela parar de se afastar.)
    dMax = Math.max(dMax, Math.hypot(this.ball.x - p.x, this.ball.z - p.z) + 1e-4);
    const parte = (f) => (pique > 0.5 ? 'peito' : f === bom ? 'fora' : 'dentro');
    if (g && gira && steps > 1) return this.toqueNaVirada(p, foot, ta, lead, dMax) || escolher(p, 9, 16, false);
    let nf = steps & 1 ? 1 - foot : foot, nk = parte(nf), n = quandoPe(nf, nk, (steps - 0.6) * Math.PI, NMIN);
    for (let t = 0; t < 16; t++) {
      const k = n - 1, a = PF[k] + clamp(angleDiff(PF[k], ta), -0.6, 0.6), lado = (nf ? 1 : -1) * (nk === 'dentro' ? 0.05 : 0.09);
      // Protegendo, a bola fica do lado oposto ao do marcador.
      const sh = p.shield ? 0.14 : 0, cs = Math.cos(a), sn = Math.sin(a);
      const f = lead + PV[n] * SIM_DT - sh * (p.shieldX * cs + p.shieldZ * sn), s = lado - sh * (cs * p.shieldZ - sn * p.shieldX);
      if (!this.aimTouch(p, k, a, f, s, n)) return escolher(p, g ? 9 : 6, g ? 16 : 14, false);
      if (maiorDistancia(n) <= dMax || n <= NMIN) break;
      if (steps > 1) { steps--; nf = 1 - nf; nk = parte(nf); n = quandoPe(nf, nk, (steps - 0.6) * Math.PI, NMIN); } else n = Math.max(NMIN, n - 2);
    }
    const N = {};
    N.custo = custo(p, nf, n, N, false);
    if (Math.abs(N.b) < 0.6) N.kind = nk;
    if (maiorDistancia(n) > L.footReach - 0.05) N.longo = dMax + 0.12; // (sai do alcance do pé e volta a ele)
    return N;
  },

  // Quem joga, virando: o corpo dá a volta e a bola tem de estar à frente dele quando a der. Experimenta o próximo
  // toque com um pé e com o outro, duas passadas depois (ou uma, ou três), e fica com o que o corpo alcança melhor.
  toqueNaVirada(p, foot, ta, lead, dMax) {
    let bom = null, bc = Infinity, vx = 0, vz = 0;
    const b = this.ball, ix = b.vx, iz = b.vz;
    for (let steps = 1; steps <= 3; steps++) {
      const nf = steps & 1 ? 1 - foot : foot, n = quandoPe(nf, 'fora', (steps - 0.6) * Math.PI, NMIN), k = n - 1;
      if (n >= NMAX) continue;
      const a = PF[k] + clamp(angleDiff(PF[k], ta), -0.6, 0.6);
      b.vx = ix; b.vz = iz;
      if (!this.aimTouch(p, k, a, lead + PV[n] * SIM_DT, (nf ? 1 : -1) * 0.07, n)) continue;
      const N = {}, c = custo(p, nf, n, N, false) - 0.028 * n, d = maiorDistancia(n);
      const q = c + 0.35 * Math.abs(steps - 2) + 3 * Math.max(0, d - dMax);
      if (q < bc) { bc = q; bom = N; N.custo = c + 0.028 * n; vx = b.vx; vz = b.vz; if (d > PLAYER.footReach - 0.05) N.longo = Math.max(d, dMax) + 0.12; }
    }
    if (!bom) { // nenhum serve: a bola só dá a volta até o lado do corpo
      b.vx = ix; b.vz = iz;
      this.aimTouch(p, 9, PF[9] + clamp(angleDiff(PF[9], ta), -0.6, 0.6), lead, 0, 10);
      return null;
    }
    b.vx = vx; b.vz = vz; rolar(b);
    return bom;
  },

  // Quanto espaço há para adiantar a bola no rumo ang: a distância do adversário mais perto de onde ela vai (m).
  espaco(p, ang) {
    const x = p.x + 2 * Math.cos(ang), z = p.z + 2 * Math.sin(ang);
    let d = 99;
    for (const q of this.players) if (q.team !== p.team && !q.sentOff) d = Math.min(d, Math.hypot(q.x - x, q.z - z));
    return d;
  },

  // O pé que toca na bola no ar a amortece: alta, desce com ela; quase no chão, ela ainda pula
  // um dedo do pé. No chão, fica no chão. (A que vem ao peito e à coxa: dominio.js.)
  settle(b) { const h = b.y - BALL.radius; b.vy = h > 0.35 ? -3 : h > 0.15 ? -1 : b.vy < -1 ? Math.min(0.6, -0.12 * b.vy) : 0; },

  // Bola presa ao jogador: goleiro com ela nas mãos e bola parada. (Os dribles
  // não passam mais por aqui: driveSkillBall dirige a bola só por velocidade.)
  attachBall(dt) {
    const p = this.owner, b = this.ball;
    if (!p) return;
    const gk = p.role === 'GK';
    // Encaixe em curso (keeper.js, catchFlight): a bola segue voando, na
    // velocidade com que chegou, até o ponto em que os braços a alcançam.
    if (gk && p.gkCatchFly > 0) {
      p.gkCatchFly -= dt;
      const mx = p.x + p.gkCatchX, mz = p.z + p.gkCatchZ, my = p.gkCatchY;
      const dx = mx - b.x, dy = my - b.y, dz = mz - b.z, d = Math.hypot(dx, dy, dz), s = p.gkCatchV;
      if (d > s * dt + 1e-4 && p.gkCatchFly > 0) {
        b.vx = dx / d * s; b.vy = dy / d * s; b.vz = dz / d * s;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        return;
      }
      b.x = mx; b.y = my; b.z = mz; // chegou (no máximo s·dt do ponto: sem salto)
      b.vx = p.vx; b.vy = 0; b.vz = p.vz;
      p.gkCatchFly = 0; p.gkPega = 0;
      return;
    }
    // Lateral: a bola vai para as mãos, sobre a cabeça de quem cobra. Tiro de
    // meta: o goleiro bate com a bola no chão.
    const thr = !gk && this.deadBall === 'throwin';
    const gkFloor = gk && this.deadBall === 'goalkick';
    const frac = Math.min(1, p.speed / PLAYER.sprintSpeed);
    const fx = Math.cos(p.facing), fz = Math.sin(p.facing);
    // Arremesso: a bola vai atrás da cabeça e volta até o ponto em que sai.
    const u = thr && p.kickT > 0 ? clamp((p.kickDur - p.kickT) / p.kickWind, 0, 1) : 0, back = smoothstep(0, 0.55, u) * (1 - smoothstep(0.62, 0.95, u));
    const hand = gk && p.kick && p.gkHand ? handPath(p.gkHand, clamp((p.kickDur - p.kickT) / p.kickWind, 0, 1)) : null;
    let ahead = hand ? hand[0] : thr ? 0.12 - 0.36 * back : gk ? (gkFloor ? 0.45 : 0.35) : 0.45 + 0.15 * frac;
    const ox = fx, oz = fz;
    let sx = 0, sz = 0, sy = 0, kr = 1; // no mergulho: a bola fica de lado, onde os braços a pegaram
    if (gk && !gkFloor && !hand) {
      // De onde os braços a pegaram para junto do peito, no tempo de quem a recolhe (keeper.js).
      const M = bolaNasMaos(p);
      ahead = M[0]; sx = -fz * M[1]; sz = fx * M[1]; sy = M[2];
      p.gkPega += dt;
      const T = recolhe(p);
      kr = smoothstep(T > 0.5 ? 0.12 : 0.02, T, p.gkPega);
    }
    if (hand) { sx = -fz * hand[1]; sz = fx * hand[1]; }
    let tx = p.x + ox * ahead + sx, tz = p.z + oz * ahead + sz;
    if (kr < 1) { tx = p.x + p.gkCatchX + (tx - p.x - p.gkCatchX) * kr; tz = p.z + p.gkCatchZ + (tz - p.z - p.gkCatchZ) * kr; sy = p.gkCatchY + (sy - p.gkCatchY) * kr; }
    if (gk) tx = clamp(tx, -HL + 0.25, HL - 0.25); // bola agarrada não entra no gol
    // Aproxima aos poucos (no máximo ~7 m/s além do jogador), sem salto. Com
    // dt grande (bola parada sendo posicionada) vai direto.
    const k = u > 0 || hand || kr < 1 ? 1 : 1 - Math.exp(-14 * dt);
    let mx = (tx - b.x) * k, mz = (tz - b.z) * k;
    const ml = Math.hypot(mx, mz), cap = dt < 0.1 ? 7 * dt : Infinity;
    if (ml > cap) { mx *= cap / ml; mz *= cap / ml; }
    const ty = hand ? hand[2] : thr ? PLAYER.spThrowHeight - 0.2 * back : gkFloor ? BALL.radius : gk ? sy : BALL.radius;
    const my = dt < 0.1 ? clamp(ty - b.y, -10 * dt, 10 * dt) : ty - b.y;
    b.x += mx; b.y += my; b.z += mz;
    // A velocidade é a do movimento que a bola fez (presa às mãos, ela anda com
    // elas): a posição nunca muda sem a velocidade dizer o mesmo.
    if (dt < 0.1) { b.vx = mx / dt; b.vy = my / dt; b.vz = mz / dt; } else { b.vx = p.vx; b.vy = 0; b.vz = p.vz; }
  },

  // Altura das mãos do goleiro com a bola, pelo corpo: no mergulho, a do corpo
  // no ar (sobe ao ápice e cai de lado); no chão, junto ao peito deitado; e só
  // volta à altura de segurar (1,05 m) com ele levantando. Mesmas curvas do
  // desenho (render/anim/gestures/keeper.js: dive, getUp, smother), para as
  // mãos desenhadas alcançarem a bola onde a simulação a tem.
  gkHandsY(p) {
    return bolaNasMaos(p)[2];
  },

  // ---------------------------------------------------------------------------
  // Dribles (dados e funções puras em skills.js; regras em docs/dribles.md).
  //
  // O drible descreve onde a bola deve estar em relação ao corpo a cada
  // instante, em eixos fixos no rumo de entrada (p.skillH0), e o que o corpo pede.
  // O corpo obedece com o peso que tem (andaNoDrible, a conta da corrida com a
  // força de um gesto); o caminho que ele vai fazer está em S.cam, e é por ele que
  // os toques mandam a bola e a animação planta os pés. A bola só muda por
  // velocidade: em jogo corrido ela nunca é reposicionada.
  // ---------------------------------------------------------------------------

  // Pedido pelo nome (a IA): 'cut' | 'stepover' | 'spin' (nomes antigos) ou um id
  // de skills.js. side: lado da saída (+1 direita, -1 esquerda).
  // Com a bola longe do pé, fica combinado para o próximo toque (skillTenta).
  startSkill(p, kind, side = 1) {
    if (this.owner !== p || p.busy || p.skillCd > 0 || naMao(p)) return false;
    p.sklEsp = { kind: OLD_IDS[kind] || kind, side, ate: this.tick + PLAYER.sklWait };
    return this.skillTenta(p, false) || !!p.sklEsp;
  },

  // Comando do humano: cmd = { id, lado, ang (para onde o analógico direito aponta, no campo) } (comandos.js).
  startHumanSkill(p, cmd, chain = false) {
    if (this.owner !== p || naMao(p)) return false;
    // O empurrão durante a carga do chute cancela a carga, e o soltar do botão
    // que vem depois é engolido (senão sairia um chute fraco sozinho).
    if (this.charge > 0) { this.charge = 0; this.swallowShot = true; }
    p.sklEsp = { cmd, kind: cmd.id, side: cmd.lado, chain, ate: this.tick + PLAYER.sklWaitJ };
    return this.skillTenta(p, false);
  },

  // Começa o drible pedido se a bola serve: ou ela, rolando, vai estar no pé na hora
  // do primeiro toque, ou este é um toque da condução (toca) e o pé já a manda para
  // lá. Senão espera (no máximo PLAYER.sklWait passos), com a condução seguindo.
  // (passo: 1 se o corpo já andou neste passo e a bola ainda não.)
  skillTenta(p, toca, passo = 0) {
    const e = p.sklEsp;
    if (!e) return false;
    if (this.tick > e.ate || p.kick) { p.sklEsp = null; return false; }
    const res = resolverPorId(e.kind, e.side, p.stars || 3, p.foot || 'R', true, e.cmd ? 1 : 0, !e.cmd);
    if (!res) { p.sklEsp = null; return false; }
    e.id = res.id; e.lado = res.espelho ? -1 : 1; // (o corpo já se arma para ele: armaDrible, gestures/dribble.js)
    return this.beginSkill(p, res, { toca, passo, human: !!e.cmd, ang: e.cmd ? e.cmd.ang : 0, chain: !!e.chain });
  },

  // Velocidade máxima do jogador agora (a mesma conta de steer, no pique).
  topSpeedOf(p) {
    const s = PLAYER.jogSpeed + (PLAYER.sprintSpeed - PLAYER.jogSpeed) * (0.35 + 0.65 * p.stamina);
    return s * this.piqueDe(p, s);
  },

  // Como o drible sai para quem o faz (skills.js, execucao).
  saiDrible(def, quem) {
    const ex = execucao(def, quem), K = RUA.finta;
    if (this.rua) { ex.chanceErro *= K.erro; ex.engana *= K.engana; ex.protecao *= K.protege; }
    return ex;
  },

  // Começa um drible resolvido (resolverPorId).
  // extra: { human (acompanha o analógico para os compostos), ang (rumo do empurrão),
  // chain, toca (o pé está na bola agora), segue (mais uma volta do mesmo: embaixada.js), h0 (rumo de entrada) }.
  // Devolve false se a bola ainda não serve.
  beginSkill(p, res, extra = {}) {
    const def = SKILLS[res.id];
    if (!def || this.owner !== p || naMao(p)) return false;
    const b = this.ball;
    const h0 = extra.h0 ?? p.facing, fx = Math.cos(h0), fz = Math.sin(h0);
    // Execução (estrelas, pé ruim, pressão, cercado): tempo, erro, finta, proteção.
    const jk = this.jockeyedBy(p);
    const exIn = {
      estrelas: p.stars || 3, dribbling: this.attr(p, 'dribbling') * (1 - 0.1 * (1 - p.stamina)),
      fraco: res.fraco, weakFoot: p.weakFoot ?? 0.6, pressao: pressureOn(this.players, p), cercado: !!jk, nivel: nivelDe(def, !extra.human),
    };
    const ex = this.saiDrible(def, exIn);
    // Cada drible seguido sem um toque normal no meio soma na chance de erro.
    const ce = def.seguro ? 0 : extra.segue ? ex.chanceErro * (def.parteDe ? 0.3 : 1) : Math.min(0.9, ex.chanceErro + PLAYER.sklChainErr * (p.skillChain || 0));
    const opts = { espelho: res.espelho, tempo: ex.tempo, alt: res.alt };
    const seg = def.fases.find((f) => f.segura);
    // (O humano segura quanto quiser; a IA, o tempo da ficha.)
    if (seg) opts.segura = extra.human ? seg.segura.min : seg.dur;
    const S = {
      ...corpoDoDrible(def, opts, h0, p.speed, this.topSpeedOf(p), 0.85 + 0.3 * this.attr(p, 'accel')),
      cam: {}, ver: 0, bux: 0, buz: 0, // caminho previsto do corpo (ver: conta as vezes que mudou) e quanto ele desvia (m/s) para reencontrar a bola
      fx, fz, exIn, ce, erro: false,
      toca: !!extra.toca, // (começou num toque: o pé está na bola)
      solto: -1, guia: -1, alvo: null, // último toque dado, o da sola que leva a bola e onde o corpo a reencontra
      off: { f: 0, s: 0, h: 0 }, corrA: 0, corrB: 0,
      prot: ex.protecao, engana: ex.engana, T: 0, holding: false, marca: null, immune: null,
      humano: !!extra.human, largou: false, // (largou: o analógico já voltou ao centro)
      ang: extra.ang ?? h0,
    };
    S.T = duracao(def, opts);
    caminhoDoDrible(p, S, 0, S.cam);
    if (!extra.toca && !this.skillServe(p, S, extra.passo || 0)) return false;
    p.sklEsp = null;
    S.erro = this.rng() < ce;
    const erro = S.erro;
    if (!extra.segue) p.skillChain = (p.skillChain || 0) + 1;
    this.skillErrSetup(S);
    S.fintas = (def.fintas || []).map((f) => ({ ...f, tt: f.t * ex.tempo, done: false }));
    // Bola solta de propósito e drible certo (caneta, chapéu, chapéu de costas,
    // lambreta): o marcador driblado não alcança a bola enquanto ela está solta
    // (por baixo das pernas ou por cima dele) e quem dribla passa ao lado dele.
    // No drible da vaca a bola contorna o marcador: é de quem chegar.
    if (def.soltaBola) S.marca = this.frontFoe(p, 2.5, def.id === 'chapeu_costas' || !!def.noAr);
    if (!def.contorna && !erro) S.immune = S.marca;
    p.sk = S;
    p.action = 'skill'; p.skill = def.id; p.skillT = 0; p.skillDur = S.T; p.actionT = S.T;
    p.skillDir = res.lado; p.skillFoot = res.pe === 'L' ? 0 : 1; p.skillH0 = h0;
    p.skillQ = clamp(1 - ce, 0, 1) * (erro ? 0.4 : 1);
    p.skillCd = S.T + PLAYER.skillCooldown;
    if (!extra.segue) p.stamina = Math.max(0, p.stamina - PLAYER.skillStamina);
    p.adx = fx; p.adz = fz; p.feintT = 0; p.tp = null;
    if (!def.parteDe) this.events.push({ type: 'skill', kind: def.id, pedido: res.pedido, team: p.team, id: p.id, erro, chain: !!extra.chain });
    if (extra.toca) { const L = toquesDe(def, opts); this.skillBate(p, S, L, -1, 0); }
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
    if (S.guina && r.fase >= S.guinaF) {
      // Saída inclinada para o rumo do analógico: a bola vai junto com o corpo.
      const w = S.guina * smooth01((t - S.guinaT) / (S.T - S.guinaT)), c = Math.cos(w), q = Math.sin(w);
      [f, s] = [f * c - s * q, f * q + s * c];
    }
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
    Object.assign(S, corpoDoDrible(def, S.opts, S.h0, S.vIn, S.top, S.K.brake / PLAYER.sklForca));
    // Mesmo tempo do começo (o começo é igual); erro, finta e proteção do composto.
    const ex = this.saiDrible(def, S.exIn);
    const ce = Math.min(0.9, ex.chanceErro + PLAYER.sklChainErr * Math.max(0, (p.skillChain || 1) - 1));
    if (!S.erro && ce > S.ce && this.rng() < (ce - S.ce) / (1 - S.ce)) S.erro = true;
    S.ce = Math.max(S.ce, ce); S.prot = ex.protecao; S.engana = ex.engana;
    S.T = duracao(def, S.opts);
    this.skillErrSetup(S);
    S.fintas = (def.fintas || []).map((f) => ({ ...f, tt: f.t * S.opts.tempo, done: f.t * S.opts.tempo <= t }));
    S.off = { f: 0, s: 0, h: 0 }; S.corrA = t; S.corrB = t;
    const raw = this.skillRel(S, t);
    S.off = { f: before.f - raw.f, s: before.s - raw.s, h: before.h - raw.h }; S.corrB = t + 0.12;
    this.skillCaminho(p, S, t);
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

  // Comandos durante o drible (só o humano). cmd: o drible que o gesto acabou de pedir (comandos.js), ou null;
  // fora: o analógico direito continua fora do centro. O que começa igual ao que está em curso o vira
  // (podeVirar); outro, na janela de emenda, começa; fora dela fica guardado e sai quando ela abrir (ou no fim).
  skillGesture(p, cmd, fora) {
    const S = p.sk, t = p.skillT;
    if (!fora) S.largou = true;
    S.holding = !S.largou; // (as fases "segura" duram enquanto o analógico está fora)
    if (cmd) {
      if (podeVirar(S.def.id, cmd.id, t, p.stars || 3)) { this.switchSkill(p, cmd.id, this.ladoDoComposto(S, cmd)); return; }
      this.skillQueued = PLAYER.sklQueue; this.skillCmd = cmd;
    }
    const c = this.skillQueued > 0 ? this.skillCmd : null;
    if (!c) return;
    const r = this.resolveCmd(p, c);
    if (r && podeEmendar(S.def.id, r.id, t)) { this.skillQueued = 0; this.skillCmd = null; this.startHumanSkill(p, c, true); }
  },
  // De que lado o composto segue: o do que já começou, a não ser que o começo dos dois não tenha lado.
  ladoDoComposto(S, cmd) { const d = SKILLS[cmd.id]; return d.viraLado && cmd.lado ? { espelho: cmd.lado !== (Math.sign(d.saida.rumo) || 1) } : null; },

  // Como o comando sairia agora (só para conferir a emenda). Só emenda o que o jogador pode tentar.
  resolveCmd(p, cmd) { return resolverPorId(cmd.id, cmd.lado, p.stars || 3, p.foot || 'R', true, 1); },

  // O caminho do corpo mudou (outro drible, espera segurada, saída inclinada):
  // refaz a previsão a partir de agora (instante t do drible).
  skillCaminho(p, S, t) { caminhoDoDrible(p, S, t, S.cam); S.ver++; },

  // Alguém encostou nele (bodies.js muda a velocidade de quem trombou): a previsão se
  // refaz de onde ele está, e o próximo toque vai para onde o corpo de fato vai estar.
  skillConfere(p, S, t) {
    const C = S.cam, i = clamp(Math.round((t - C.t0) / SIM_DT), 0, C.n);
    if (Math.hypot(p.vx - C.vx[i], p.vz - C.vz[i]) > 0.03) this.skillCaminho(p, S, t);
  },

  // Corpo durante o drible.
  updateSkill(p, dt) {
    // (Emenda pedida com a bola fora do pé: sai assim que ela servir.)
    if (p.sklEsp && p.skillT > 0) this.skillTenta(p, false);
    const S = p.sk;
    if (!S || this.owner !== p) { this.endSkill(p, false); return; }
    const t = p.skillT + dt;
    p.skillT = t;
    // Fase "segura" (para e arranca): dura enquanto o analógico está segurado.
    const si = S.def.fases.findIndex((f) => f.segura);
    let mudou = false;
    if (si >= 0 && S.holding) {
      let ts = 0;
      for (let i = 0; i < si; i++) ts += S.def.fases[i].dur * S.opts.tempo;
      const g = S.def.fases[si].segura;
      if (t > ts) { const seg = clamp(t - ts + dt, g.min, g.max); mudou = seg !== S.opts.segura; S.opts.segura = seg; }
    }
    S.T = duracao(S.def, S.opts);
    p.skillDur = S.T; p.actionT = Math.max(0, S.T - t);
    // Bola solta (caneta, chapéu...): o corpo acerta a corrida para reencontrá-la, e
    // passa ao lado do marcador driblado em vez de trombar nele (bodies.js
    // também os deixa passar).
    S.livreNow = bolaNoInstante(S.def, t, S.opts).livre;
    this.skillConfere(p, S, t - dt);
    let ex = 0, ez = 0;
    if (S.livreNow && S.alvo) {
      const n = Math.max(4, Math.round((S.alvo.te - t) / dt) + 1), [x, z] = this.skillCorpo(p, S, t - dt, n);
      ex = S.bux + (S.alvo.x - x) / (n * dt); ez = S.buz + (S.alvo.z - z) / (n * dt);
      const e = Math.hypot(ex, ez), m = PLAYER.sklBusca;
      if (e > m) { ex *= m / e; ez *= m / e; }
    }
    S.bux = ex; S.buz = ez;
    const q = S.marca;
    if (S.livreNow && q && !S.erro) {
      const dx = q.x - p.x, dz = q.z - p.z;
      const fa = dx * S.fx + dz * S.fz, sa = -dx * S.fz + dz * S.fx; // marcador no referencial de entrada
      if (fa > -0.2 && fa < 1.2 && Math.abs(sa) < 0.8) {
        const sg = sa >= 0 ? -1 : 1, k = 2.2 * (1 - Math.abs(sa) / 0.8);
        ex += -S.fz * sg * k; ez += S.fx * sg * k;
      }
    }
    if (Math.hypot(ex - S.ex, ez - S.ez) > 1e-3 || mudou) { S.ex = ex; S.ez = ez; caminhoDoDrible(p, S, t - dt, S.cam); if (mudou) S.ver++; }
    andaNoDrible(p, S, t);
    p.tvx = S.tx; p.tvz = S.tz;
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

  // Onde o corpo vai estar daqui a n passos, se agora está no instante t do drible:
  // o deslocamento do caminho previsto, a partir de onde ele está.
  skillCorpo(p, S, t, n) {
    this.skillConfere(p, S, t);
    const C = S.cam, i = clamp(Math.round((t - C.t0) / SIM_DT), 0, C.n), j = Math.min(C.n, i + n), r = (i + n - j) * SIM_DT;
    return [p.x + C.x[j] - C.x[i] + C.vx[j] * r, p.z + C.z[j] - C.z[i] + C.vz[j] * r];
  },

  // A bola, rolando como está, passa pelo pé na hora do primeiro toque do drible?
  skillServe(p, S, passo) {
    const b = this.ball, t0 = toquesDe(S.def, S.opts)[0], te = t0 ? t0.t : 0, n = Math.floor(te / SIM_DT + 1e-6);
    if (n < 4 || b.y > BALL.radius + 0.05) return false;
    rolar(b);
    // (A previsão da bola acaba antes do primeiro toque da pedalada dupla: segue no mesmo passo.)
    const i = Math.min(NMAX, n + passo), m = n + passo - i, bx = BX[i] + (BX[i] - BX[i - 1]) * m, bz = BZ[i] + (BZ[i] - BZ[i - 1]) * m;
    const [x, z] = this.skillCorpo(p, S, 0, n), dx = bx - x, dz = bz - z;
    const r = bolaNoInstante(S.def, te, S.opts), f = dx * S.fx + dz * S.fz, s = dz * S.fx - dx * S.fz;
    // (Parado, com a bola parada, o corpo tem tempo de se ajeitar para ela.)
    return Math.hypot(f, s) <= PLAYER.footReach - 0.08 && Math.abs(f - r.f) <= PLAYER.sklSlackF && Math.abs(s - r.s) <= PLAYER.sklSlackS + (p.speed < 0.6 ? 0.07 : 0);
  },

  // Um toque do drible: a bola sai com a força que a leva (rolando, ou pelo alto)
  // até onde o próximo toque vai ser; depois do último, até onde o passo seguinte da
  // corrida a encontra (o corpo sai acelerando atrás dela, e não com ela embaixo).
  // t: instante do drible em que o corpo está agora (a bola ainda não andou no passo).
  skillBate(p, S, L, k, t) {
    const b = this.ball, dt = SIM_DT;
    let te = k + 1 < L.length ? L[k + 1].t : S.def.soltaBola || S.def.larga || S.def.noAr === true ? S.T : S.T + PLAYER.sklRola;
    // Último toque: a saída se inclina para onde o analógico aponta (até sklGuina), e a
    // corrida já o pega no rumo certo.
    if (k === L.length - 1 && k >= 0 && !S.def.soltaBola && !S.def.larga && p.hum && Math.hypot(p.wishX, p.wishZ) > 0.3) {
      const d = angleDiff(S.h0 + corpoNoInstante(S.def, S.T, S.opts).rumo, Math.atan2(p.wishZ, p.wishX));
      if (Math.abs(d) < 1.3) { S.guina = clamp(d, -PLAYER.sklGuina, PLAYER.sklGuina); S.guinaF = L[k].fase; S.guinaT = t; this.skillCaminho(p, S, t); }
    }
    // (Só até onde o pé ainda alcança: bola fugindo do alcance é toque de emergência na certa.)
    if (te > S.T) te = this.skillRola(p, S, t, te);
    const n = Math.max(1, Math.floor((te - t) / dt + 1 + 1e-6)), T = n * dt;
    const [x, z] = this.skillCorpo(p, S, t, n - 1), r = this.skillRel(S, te), m = bolaNoInstante(S.def, (t + te) / 2, S.opts);
    const ox = r.f * S.fx - r.s * S.fz, oz = r.f * S.fz + r.s * S.fx, q = S.marca;
    let dx = x + ox - b.x, dz = z + oz - b.z;
    const D = Math.hypot(dx, dz);
    if (m.livre && !m.arco && q && !S.erro) {
      // Caneta: por baixo das pernas do marcador. Drible da vaca: por um lado dele
      // (o corpo passa pelo outro e os dois se encontram atrás).
      const lado = S.immune ? 0 : PLAYER.sklVacaLado * (S.def.contorna || 1) * (S.opts.espelho ? -1 : 1), qx = q.x + q.vx * 0.15 - S.fz * lado, qz = q.z + q.vz * 0.15 + S.fx * lado;
      const a = S.h0 + clamp(angleDiff(S.h0, Math.atan2(qz - b.z, qx - b.x)), -0.6, 0.6);
      dx = D * Math.cos(a); dz = D * Math.sin(a);
    }
    if (m.arco || r.h > BALL.radius + 0.02 || b.y > BALL.radius + 0.02) {
      const v = D / T * (1 + 0.5 * BALL.airDrag * D);
      b.vx = D > 1e-4 ? dx / D * v : 0; b.vz = D > 1e-4 ? dz / D * v : 0;
      b.vy = (r.h - b.y) / T + BALL.gravity * dt * (n + 1) / 2;
      if (S.erro && m.arco) b.vy *= 0.67; // (sai errada: sobe pouco e bate no marcador)
    } else {
      b.vy = 0;
      const v = forca(D, n, b);
      b.vx = D > 1e-4 ? dx / D * v : 0; b.vz = D > 1e-4 ? dz / D * v : 0;
    }
    b.spinY = 0;
    // Bola solta de propósito: o corpo acerta a corrida para chegar nela na hora.
    S.alvo = m.livre && !S.erro ? { x: b.x + dx - ox, z: b.z + dz - oz, te } : null;
  },

  // Quando a corrida reencontra a bola do último toque: o mais tarde (até te) em que ela não
  // passa do alcance do pé, do fim do drible em diante.
  skillRola(p, S, t, te) {
    const b = this.ball, dt = SIM_DT, r = this.skillRel(S, S.T), ox = r.f * S.fx - r.s * S.fz, oz = r.f * S.fz + r.s * S.fx;
    const m = Math.floor((S.T - t) / dt), lim = PLAYER.footReach - 0.08;
    for (; te > S.T + 1e-6; te -= 2 * dt) {
      const n = Math.max(1, Math.floor((te - t) / dt + 1 + 1e-6)), [x, z] = this.skillCorpo(p, S, t, n - 1);
      const dx = x + ox - b.x, dz = z + oz - b.z, D = Math.hypot(dx, dz), v = forca(D, n, b);
      if (D < 1e-4) continue;
      rolar(b, dx / D * v, dz / D * v);
      let ok = true;
      for (let j = Math.max(1, m); ok && j <= Math.min(n, NMAX); j += 2) { const [cx, cz] = this.skillCorpo(p, S, t, j - 1); ok = Math.hypot(BX[j] - cx, BZ[j] - cz) <= lim; }
      if (ok) return te;
    }
    return S.T;
  },

  // Bola durante o drible: só muda de velocidade com o pé nela. Em cada toque ela
  // sai para onde vai ser o seguinte (skillBate) e rola (ou voa) livre até lá; com
  // a sola em cima, segue o caminho do drible enquanto o pé a leva.
  driveSkillBall(p, dt) {
    const S = p.sk, b = this.ball, t = p.skillT, tp = Math.max(0, t - dt), C = this.skillRel(S, t);
    const L = toquesDe(S.def, S.opts), rx = b.x - p.px, rz = b.z - p.pz, d0 = Math.hypot(rx, rz);
    let k = -1;
    while (k + 1 < L.length && L[k + 1].t < tp + dt - 1e-6) k++;
    const pega = k >= 0 && d0 <= PLAYER.footReach;
    if (pega && k > S.solto && tp < L[k].fim - 1e-6 && !(S.def.noAr && b.y > 0.2)) { // (no alto não há sola: o pé bate e pronto)
      const fx = S.fx, fz = S.fz;
      if (S.guia !== k) {
        // A sola pega a bola onde ela está; a diferença até o caminho some aos poucos.
        const r = bolaNoInstante(S.def, tp, S.opts);
        S.guia = k; S.off = { f: rx * fx + rz * fz - r.f, s: rz * fx - rx * fz - r.s, h: 0 };
        S.corrA = tp; S.corrB = tp + Math.max(0.08, L[k].fim - tp);
      }
      const A = this.skillRel(S, tp), G = this.skillRel(S, t), df = G.f - A.f, ds = G.s - A.s;
      let ex = (A.f * fx - A.s * fz - rx) * PLAYER.sklGain, ez = (A.f * fz + A.s * fx - rz) * PLAYER.sklGain;
      const el = Math.hypot(ex, ez);
      if (el > PLAYER.sklCorrMax) { ex *= PLAYER.sklCorrMax / el; ez *= PLAYER.sklCorrMax / el; }
      b.vx = (p.x - p.px) / dt + (df * fx - ds * fz) / dt + ex; b.vz = (p.z - p.pz) / dt + (df * fz + ds * fx) / dt + ez; b.vy = 0;
      b.x += b.vx * dt; b.z += b.vz * dt; b.y = Math.max(BALL.radius, b.y - 2 * dt); b.spinY = 0;
    } else {
      if (k > S.solto) {
        S.solto = k;
        if (pega && p.sklEsp && this.skillTenta(p, true)) { b.decel = BALL.dribbleDecel; b.step(dt); return; } // (emenda)
        if (pega && k === L.length - 1 && S.def.segue && this.segueDrible(p, S)) { b.decel = BALL.dribbleDecel; b.step(dt); return; } // (mais uma volta: embaixada.js)
        if (pega && Math.abs(b.y - bolaNoInstante(S.def, L[k].t, S.opts).h) < 0.35) this.skillBate(p, S, L, k, t);
      }
      b.decel = BALL.dribbleDecel; b.step(dt);
      // Longe demais (escapou de vez): o drible acaba e ela vira bola solta.
      if (d0 > PLAYER.looseDist && !C.livre) { this.endSkill(p, false); this.owner = null; this.passTarget = null; this.firstTouch = false; return; }
    }
    // Bola longe do pé (drible errado) ou solta de propósito (caneta, chapéu, vaca):
    // adversário em cima dela fica com ela. Ninguém do time de quem dribla disputa.
    const d = Math.hypot(b.x - p.x, b.z - p.z);
    // (No toquinho por cima do pé dele, a janela protegida vale para ela também.)
    const loose = C.livre ? S.def.soltaBola || S.def.noAr || this.protectT <= 0 : d > 1.0 && this.protectT <= 0;
    if (loose && b.y < 1.2) {
      const reach = C.livre ? PLAYER.sklLooseReach : 0.6;
      for (const q of this.players) {
        if (q.team === p.team || (C.livre && q === S.immune) || q.sentOff || noChao(q)) continue;
        if (Math.hypot(b.x - q.x, b.z - q.z) < reach && this.bolaNaFrente(q)) {
          this.endSkill(p, false);
          this.setOwner(q);
          this.events.push({ type: 'tackle', team: q.team, id: q.id, kind: 'loose', won: true });
          return;
        }
      }
    }
    if (t >= S.T - 1e-9) { this.endSkill(p, true); if (S.def.larga && !S.erro) this.largaNoAr(p); }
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
      if (q.hum) continue; // o humano vê a finta e decide sozinho
      const dx = q.x - p.x, dz = q.z - p.z, dist = Math.hypot(dx, dz);
      if (dist > PLAYER.sklFeintDist || dist < 1e-3) continue;
      // Leitura: desarme do defensor e leitura do nível (read: 0,08 fácil a 0,28 difícil).
      const leitura = clamp(0.5 * this.attr(q, 'tackling') + this.levelOf(q.team).read, 0, 1);
      const ch = chanceFinta(f, { ang: Math.abs(anguloRelativo(dx, dz, S.h0)), dist, leitura, cercando: !!q.jockey, engana: S.engana });
      if (this.rng() >= Math.min(0.9, ch * PLAYER.sklFeintGain)) continue;
      const E = EFEITO_FINTA[f.tipo] || EFEITO_FINTA.lado, trava = E.trava * (this.rua ? RUA.finta.fica : 1);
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
      q.action = 'recover'; q.actionT = trava;
      q.foolT = trava; q.foolVX = vx; q.foolVZ = vz;
      // Perfil do deslize (match.js, updateAction): parte da velocidade que tinha.
      q.foolDur = trava; q.foolV0X = q.vx; q.foolV0Z = q.vz; q.foolBell = f.tipo === 'lado' || f.tipo === 'chute';
      q.tackleCd = Math.max(q.tackleCd, trava + 0.2);
      this.events.push({ type: 'fooled', team: q.team, id: q.id, kind: f.tipo, by: p.id });
    }
  },

  // Onde p vai encontrar a bola solta (touch.js, encontro), em ENC.
  encontroDe(p) {
    const b = this.ball, c = Math.cos(p.facing), q = Math.sin(p.facing), dx = b.x - p.x, dz = b.z - p.z, rx = b.vx - p.vx, rz = b.vz - p.vz;
    return encontro(ENC, dx * c + dz * q, c * dz - q * dx, b.y, rx * c + rz * q, c * rz - q * rx, b.vy, this.tick - p.rcvTick < 3 ? p.rcvJa : 0);
  },
  // Quem está para dominar a bola solta combina o encontro: onde, quando e com que pé: o do
  // lado em que ela chega (contando com o que o corpo ainda vira até lá); de frente, o bom
  // (parado) ou o que a passada vai ter no ar. Com a perna já a caminho, só troca se ela não
  // alcança: trocar no fim era uma perna saltar para o lugar da outra. O desenho leva esse pé até ela (contact.js,
  // receiveReach). A que só passa perto, ele tenta cortar se for do adversário.
  // (Na coxa ou no peito é outro gesto, e a que o pé levantado pega encosta nele mais perto: dominio.js.)
  preparaPe() {
    const b = this.ball, reagiu = this.time - this.livreEm >= PLAYER.reage;
    for (const p of this.players) {
      const dele = this.passTarget === p;
      p.rcvN = -1;
      if (p.role === 'GK' || p.busy || !(dele || reagiu) || Math.hypot(b.x - p.x, b.z - p.z) > 3.74) continue;
      const E = this.encontroDe(p), M = encosta(p, b, 0.4);
      if (M && M.parte !== 'pe') continue;
      if (M) { E.n = Math.max(1, Math.ceil(M.t / SIM_DT)); E.t = M.t; E.f = M.f; E.s = M.s; E.y = M.y; E.b = M.b; E.chega = true; E.tras = E.cruza = false; }
      if (!E.n || E.t > 0.4 || (!M && E.y > DOMINIO.baixa + 0.08)) continue;
      const novo = this.tick - p.rcvTick > 2;
      if (!E.chega && !dele && !(this.lastTouch && this.lastTouch.team !== p.team && Math.hypot(E.f, E.s) < 1.15 && (!novo || E.n > 4))) continue; // (em cima da hora, a perna não chega: nem sai)
      const era = p.rcvFoot, g = p.w * Math.min(E.t, 0.1), lado = E.s * Math.cos(g) - E.f * Math.sin(g);
      if (E.cruza && (novo || E.n > 5)) p.rcvFoot = E.b > 0 ? 0 : 1; // (o pé de trás)
      else if (novo || (E.n > 9 ? Math.abs(lado) > 0.25 : lado * (era ? 1 : -1) < -CRUZA)) {
        p.rcvFoot = Math.abs(lado) > 0.12 ? (lado > 0 ? 1 : 0) : p.speed < 1.5 ? (p.foot === 'L' ? 0 : 1) : Math.floor((p.stride + fase(p.speed, 0) * E.n - 0.7) / Math.PI) & 1;
      }
      // (De dentro; de fora só a que vem pelo lado de fora do pé. Também não troca mais: na hora do
      // contato o pé tinha de dar a volta na bola num quadro.)
      if (novo || p.rcvFoot !== era) p.rcvK = E.b * (p.rcvFoot ? 1 : -1) > 0.35 ? 'fora' : 'dentro';
      p.rcvTick = this.tick; p.rcvN = E.n; p.rcvF = E.f; p.rcvS = E.s; p.rcvY = E.y; p.rcvB = novo || p.rcvFoot !== era ? E.b : semVirar(p.rcvK, p.rcvFoot, p.rcvB, E.b); p.rcvJa = E.tras ? 1 : E.cruza ? 2 : 0;
    }
  },
  // Pé do primeiro toque: o combinado (preparaPe); sem ele, o do lado da bola.
  peDoDominio(p, s) {
    return this.tick - p.rcvTick < 3 && s * (p.rcvFoot ? 1 : -1) > -CRUZA ? p.rcvFoot : Math.abs(s) > 0.1 || this.forceTouch ? (s > 0 ? 1 : 0) : Math.floor((p.stride - 0.7) / Math.PI) & 1;
  },
  // E a parte dele: a combinada, se o pé é aquele.
  parteDoDominio(p, foot) { return this.tick - p.rcvTick < 3 && foot === p.rcvFoot ? p.rcvK : ''; },
  // A bola vem de trás e vai passar ao lado de p, ou vem de lado e cruza à frente dele: deixa
  // correr até lá, a não ser que um adversário chegue nela antes.
  deixaCorrer(p) {
    const E = this.encontroDe(p), b = this.ball;
    if (!(E.tras || (E.cruza && E.n > 1)) || p.kick) return false;
    const X = b.x + b.vx * E.t, Z = b.z + b.vz * E.t;
    return !this.players.some((o) => o.team !== p.team && o.action !== 'stun' && Math.hypot(o.x + o.vx * E.t - X, o.z + o.vz * E.t - Z) < 1.1);
  },

  // p tocou na bola: estava impedido no passe? Aí o lance para (true).
  impedido(p) {
    if (!this.offside || p.team !== this.offsideTeam || !this.offside.has(p.id)) return false;
    const team = 1 - p.team;
    this.stopPlay({ team, x: clamp(p.x, -HL + 1, HL - 1), z: clamp(p.z, -HW + 1, HW - 1), kind: 'freekick' }, 'offside');
    this.events.push({ type: 'out', kind: 'offside', team });
    return true;
  },

  // A bola não está às costas de p? (No bote conta para onde ele se estica.)
  bolaNaFrente(p) {
    const dx = this.ball.x - p.x, dz = this.ball.z - p.z;
    return (p.action === 'tackle' ? dx * p.adx + dz * p.adz : dx * Math.cos(p.facing) + dz * Math.sin(p.facing)) > COSTAS;
  },

  // O passe é para outro do time e ainda vai na direção dele: quem está no caminho não o toma.
  deixaPassar(p) {
    const q = this.passTarget, b = this.ball;
    if (!q || q === p || q.team !== p.team || p.role === 'GK') return false;
    const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz), v = Math.hypot(b.vx, b.vz);
    return v > 5 && d > 1.5 && b.vx * dx + b.vz * dz > 0.6 * v * d;
  },

  // Bola solta: quem está mais perto e em condição domina (ou o goleiro defende).
  checkPickup() {
    const b = this.ball;
    if (this.tick - this.livreTick > 1 || this.kickTick === this.tick) this.livreEm = this.time;
    this.livreTick = this.tick;
    this.preparaPe();
    // Bola que acabou de ser chutada (neste passo): o próximo contato é no passo
    // seguinte. Pegá-la já, com o primeiro toque na hora, trocava a velocidade
    // dela duas vezes num passo só.
    if (this.kickTick === this.tick) return;
    let best = null, bd = Infinity, bestGk = false, bestReach = 1, corpo = null;
    for (const p of this.players) {
      if (noChao(p) || p.action === 'slide' || p.action === 'header' || p.sentOff) continue;
      if (p.id === this.noPickupId && this.noPickupT > 0) continue;
      if (this.deixaPassar(p)) continue;
      if (p.volleyQ || (p.kick && p.kick.primeira)) continue; // armou o voleio (aerial.js) ou o passe de primeira (kicks.js): bate quando a bola chegar ao pé
      const gkBox = naMao(p) && this.inOwnBox(p);
      // O goleiro que saiu na bola alta (gkClaim, keeper.js) salta para ela.
      if (b.y > (gkBox ? 2.5 + (p.gkClaim ? 0.25 : 0) : DOMINIO.peito.ate + 0.1)) continue;
      // Bola que já passou da linha do gol não pode mais ser defendida. (Sem isso
      // o goleiro "agarrava" atrás da linha e a defesa virava gol.)
      if (gkBox && Math.abs(b.x) > HL - 0.05) continue;
      // No mergulho o goleiro vai para o lado, não para a frente: a bola tem de
      // chegar à linha do corpo dele (sem isso ele "pegava" a bola 1 m à frente,
      // antes de a curva do chute colocado abrir).
      const nela = gkBox && p.diveSeq === this.kickSeq && (p.action === 'dive' || (p.downDive && p.downT > 0));
      if (nela) {
        // Atirou-se nesta bola: pega se a conta de quando saiu do chão deu (defense.js, startDive), e
        // só quando ela chega às mãos.
        const dx = Math.abs(b.x - p.x), dd = Math.hypot(dx, b.z - p.z);
        if (p.diveVai && dx < 0.5 && dd < 1.7 && dd < bd) { bd = dd; best = p; bestGk = true; bestReach = 1.7; corpo = null; }
        if (p.diveVai || diveBody(p, DV).t < p.diveTc + 0.2) continue;
      }
      if (gkBox && p.action === 'dive' && Math.abs(b.x - p.x) > 0.6) continue;
      // Mergulhando ou caído, a mão só chega até um braço acima ou abaixo do corpo
      // (gkHandsY): a bola alta que passa quando ele já está no chão não é dele.
      if (gkBox && (p.action === 'dive' || p.downT > 0) && Math.abs(b.y - this.gkHandsY(p)) > PLAYER.gkArmReach) continue;
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      // Acabou de chutar e a bola voltou de um rebote: com a perna ainda no ar, só a que vier ao pé dele.
      if (p.kickT > 0 && !p.kick && !gkBox && d > 0.4) continue;
      // Soco: só com a bola ao alcance dos punhos (a partir do ombro de quem saltou).
      if (gkBox && p.gkClaim === 'punch' && b.y > 1.3 && Math.hypot(d, b.y - 1.8) > PLAYER.gkPunchArm) continue;
      // Quem o jogador controla e quem espera o passe dominam a bola de um pouco mais longe.
      const eager = !!p.hum || p === this.passTarget;
      // Quem cerca corta a linha de passe com mais alcance.
      const cut = p.jockey && this.lastTouch && this.lastTouch.team !== p.team ? PLAYER.jockeyIntercept : 1;
      // No mergulho, bola alta (ângulo) é mais difícil de alcançar que bola baixa.
      // Bola rápida passa antes de a mão chegar: o alcance encolhe com a velocidade
      // (é o que dá valor à força do chute sem tornar o goleiro inútil no fraco).
      const fast = clamp(1.35 - Math.hypot(b.vx, b.vz) / 40, 0.5, 1);
      const gr = gkBox ? 0.9 + 0.2 * this.attr(p, 'reach') : 1;
      // Bola na altura do voleio: a perna levantada chega um pouco mais longe
      // (touchReach) para bater de primeira; dominar, só ao alcance normal.
      const volleyH = b.y > 0.3 && b.y < PLAYER.headLow;
      // Fora o goleiro, nunca além do alcance da perna (footReach): a posse só começa
      // quando a bola chega de verdade ao pé, e o primeiro toque é um contato. (Com
      // o alcance maior de quem espera o passe ou cerca, a bola a 1,1–1,3 m virava
      // posse e o toque a puxava até o pé: parecia teletransporte.)
      // Às costas dele ninguém domina: a bola passa, ou ele se vira.
      if (!gkBox && !this.bolaNaFrente(p)) continue;
      const reach = gkBox ? (p.action === 'dive' ? PLAYER.gkDiveReach * abriu(this, p) * fast * (b.y > 1.7 ? 0.75 : 1) : gkStandReach(this, p, fast)) * gr
        : Math.min(volleyH ? PLAYER.touchReach : PLAYER.footReach, PLAYER.controlRadius * (eager ? 1.25 : 1) * cut);
      if (!(d < reach && d < bd)) continue;
      // Alta, é dele quando encostar no peito, na coxa ou no pé levantado, não antes: dominada ao
      // alcance da perna, ela parava no ar à frente dele. (Neste passo ela já pode ter passado do ponto.)
      const M = p.role !== 'GK' && !p.busy && b.y > DOMINIO.baixa ? encosta(p, b, 0.02) : undefined;
      if (M === null || (M && M.t > 1e-6)) continue;
      bd = d; best = p; bestGk = gkBox; bestReach = reach; corpo = M ? { ...M } : null;
    }
    if (!best) return;

    if (this.impedido(best)) return;

    // (O voleio é decidido antes, com a perna armada: planVolleys, aerial.js.)
    // Além do alcance da perna (só o voleio chega lá): ainda não é dele.
    if (!bestGk && bd > PLAYER.footReach) return;
    if (!bestGk && !corpo && best.action === 'none' && this.deixaCorrer(best)) return;
    if (!bestGk && best.role !== 'GK' && this.contest(best, bd)) return;

    const rel = this.ctlSpeed(best);
    if (bestGk) {
      // Goleiro: agarra, espalma, manda por cima, rebate com o corpo ou soca (keeper.js).
      keeperSave(this, best, rel, bd, bestReach);
    } else if (rel > this.controlLimit(best) || (rel > 4 && best !== this.passTarget && best.action === 'none' && this.time - this.livreEm < PLAYER.reage)) {
      // Bola rápida demais para dominar, ou que acabou de sair de um pé ali do lado (não
      // dá tempo de reagir): só muda de rumo se bater de verdade no corpo dele
      // (ballHitsBody, logo depois). Passar perto não basta.
    } else {
      this.setOwner(best);
      // Como a bola chegou, para o primeiro toque: forte, alta ou com marcador em
      // cima, ela pode escapar do pé.
      this.touchIn = { rel, y: corpo ? corpo.y : b.y, corpo };
      // No meio do bote: o pé esticado segura a bola que passa (sem isso era "dele" e ia embora na mesma velocidade).
      if (best.action === 'tackle') { b.vx = best.vx * 0.55; b.vz = best.vz * 0.55; this.settle(b); }
      // O primeiro toque é agora, com a bola ainda ao alcance da perna (no
      // próximo passo o jogador já andou e ela, rápida, podia ter saído dele).
      this.carryInner(SIM_DT);
      // (Solta, a bola já andou neste passo: o toque marcado conta um a mais, e no próximo ela ainda está
      // aqui. Sem isso ele achava que ela fugia, e a matava onde estava em vez de levá-la na corrida.)
      best.pertoEm = -9;
      if (best.tp) best.tp.n++;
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
    return (p === this.passTarget ? 26 : PLAYER.maxControlSpeed) + (this.attr(p, 'firstTouch') - 0.5) * 12;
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
    if (len < 0.5) this.faceAng(p, Math.atan2(-dz, -dx), dt, 1);
  },

  touch(p, lock) {
    this.lastTouch = p; this.passTarget = null; this.offside = null; this.lastHow = 'other';
    this.noPickupId = p.id; this.noPickupT = lock;
  },
};
