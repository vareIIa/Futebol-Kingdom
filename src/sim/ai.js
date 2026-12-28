// IA de time: cada jogador sem controle humano escolhe um papel por passo —
// goleiro (keeper.js), dono da bola (ai-ball.js), receptor do passe, quem vai na
// bola solta, ataque sem a bola (ai-attack.js) ou defesa (ai-defense.js). O bloco,
// a linha e a postura do time moram em tactics*.js; aqui fica só a ligação.
import { Math } from '../core/mat.js';
import { PLAYER, AI_PLAY as AP } from '../config.js';
import { QUADRA } from './campo.js';
import { attackDir } from './sides.js';
import { goalkeeper } from './keeper.js';
import { updateTactics } from './tactics.js';
import { attackMove, endRun, endShort, humanCues, planAttack } from './ai-attack.js';
import { onBall } from './ai-ball.js';
import { defendMove, planDefense } from './ai-defense.js';
import { depoisMove } from './after.js';
import { aindaDa, dePrimeira } from './ai-pass.js';
import { dePrimeiraNaQuadra, defendeNaQuadra, donoNaQuadra, planoDaQuadra, seMostra } from './quadra.js';
import { clamp } from './util.js';

// A cabeça da partida: a do campo ou, com até cinco de cada lado, a da quadra (quadra.js).
const CAMPO = { dono: onBall, primeira: dePrimeira, ataca: attackMove, defende: defendMove };
const POUCOS = { dono: donoNaQuadra, primeira: dePrimeiraNaQuadra, ataca: seMostra, defende: defendeNaQuadra };

export function updateAI(m, p, dt) {
  p.close = false; p.jockey = false; p.shield = false;
  if (p.busy || p.sentOff) return;
  const C = QUADRA ? POUCOS : CAMPO;
  if (p.volleyQ) return m.firmaVoleio(p, dt);
  // Bateu parado: termina o gesto antes de sair (kicks.js, kickLock), no passo que vem dele.
  if (p.kickLock > 0 && m.owner !== p) { if (!depoisMove(m, p, dt)) m.steer(p, 0, 0, 0, dt); return; }
  if (p.wall) { m.steer(p, 0, 0, 0, dt); m.face(p, m.ball.x, m.ball.z, dt); return; } // barreira: espera a cobrança
  if (p.role === 'GK') return goalkeeper(m, p, dt);
  if (m.owner === p) {
    // Passe ou chute armado na corrida: segue no mesmo passo até a bola sair. (Parar
    // um instante ao decidir, frear ou virar deixava a bola ir embora do pé.)
    const x = p.x, z = p.z;
    if (!p.kick || m.deadBall) C.dono(m, p, dt);
    if (p.kick && !m.deadBall && p.action === 'none' && p.x === x && p.z === z) {
      // (Parado com a bola fora do alcance do pé: vai até ela; esperando no lugar, o
      // passe era armado e desfeito para sempre.)
      const longe = Math.hypot(m.ball.x - p.x, m.ball.z - p.z) > PLAYER.footReach;
      // (Vai passar para trás: conduz virando para o alvo, sem pressa. A linha fechou: desiste.)
      if (p.kick.gira > 0) {
        if (m.tick % 6 || aindaDa(m, p, p.kick.mate)) return m.steer(p, Math.cos(p.kick.dir), Math.sin(p.kick.dir), clamp(p.speed, 2, 3.9), dt);
        m.desarma(p); p.aiT = 0;
        return m.coast(p, dt);
      }
      // (A que ele adiantou no pique volta ao pé na hora marcada: segue correndo.)
      if (p.kick.espera > 0 && p.tp && p.tp.longo) return m.coast(p, dt);
      // (Idem esperando o toque que a ajeita para o pé.)
      if (longe && (p.kick.espera > 0 || p.kick.still || p.speed < PLAYER.kickStillSpeed)) m.steerTo(p, m.ball.x, m.ball.z, PLAYER.jogSpeed, dt);
      else if (p.kick.still || p.speed < PLAYER.kickStillSpeed) m.steer(p, 0, 0, 0, dt);
      else m.coast(p, dt);
    }
    return;
  }

  if (m.passTarget === p && !m.owner) {
    C.primeira(m, p); // já sabe para quem tocar: arma antes de a bola chegar
    if (p.kickPrim) return m.coast(p, dt); // (e não muda o passo até lá)
    if (m.ball.y > 0.5 && m.tentaNoAr(p, dt)) return; // bicicleta, voleio, peixinho (acrobatics.js)
    if (m.crossAim && m.crossAim.id === p.id && m.ball.y > 0.5 && m.atacaCruzamento(p, dt)) return;
    if (m.crossAim && m.crossAim.id === p.id) return m.meet(p, m.intercept(p), dt);
    const dir = attackDir(p.team), g = AP.recebeGol * m.rec.solto; // (livre, já recebe virado para o jogo)
    return m.recebe(p, dt, dir * g, clamp(-p.z * 0.03, -0.6, 0.6) * g);
  }

  if (depoisMove(m, p, dt)) return; // acabou de bater na bola: o corpo ainda está no lance (after.js)
  if (m.crossAim && m.disputaCruzamento(p, dt)) return; // cruzamento adversário: sobe com quem ataca
  // Bola solta: quem está mais perto vai nela.
  // (Tocou e saiu para a tabela: a bola é de quem vai receber.)
  if (m.chasers[p.team] === p && !m.owner && !(p.runKind === 'tabela' && p.runT > 0 && m.passTarget)) return looseBall(m, p, dt);
  if (m.possessionTeam() === p.team) C.ataca(m, p, dt); else C.defende(m, p, dt);
}

function looseBall(m, p, dt) {
  m.meet(p, m.intercept(p), dt);
}

// ---------- plano do time (uma vez por passo) ----------
// Sem a bola: um pressiona (chaser), o segundo faz a cobertura (se quem sai é
// zagueiro, o outro zagueiro cobre), os atacantes perigosos ganham marcador
// individual, e a linha de zaga se move junta.
// Com a bola: um companheiro dá o apoio curto, um vem buscar quando quem tem a
// bola é pressionado (callShort), e um por vez faz o desmarque em profundidade
// (runCue). O humano pede os dois com LB e RB no toque (humanCues).
export function planTeams(m, dt) {
  if (QUADRA) return planoDaQuadra(m, dt);
  m.cadaHumano(() => humanCues(m));
  for (const T of [0, 1]) {
    const poss = m.possessionTeam() === T;
    const pt = !m.owner ? m.passTarget : null;
    for (const p of m.players) {
      if (p.team !== T) continue;
      p.mark = null; p.cover = false; p.support = false; p.call = false; p.tacPress = false;
      if (p.burstT > 0) p.burstT -= dt;
      if (p.runT > 0) {
        p.runT -= dt;
        if (!poss || p.runT <= 0 || p === m.owner) endRun(m, p);
      } else if (p.runCue) endRun(m, p);
      if (p.callT > 0) {
        p.callT -= dt;
        // Acaba se ele recebeu, se o tempo passou ou se o passe foi para outro.
        if (!poss || p.callT <= 0 || p === m.owner || (pt && pt !== p)) endShort(p);
      } else if (p.callShort) endShort(p);
    }
    updateTactics(m, T, dt); // bloco, linha, gatilhos de pressão, postura (tactics.js)
    if (poss) planAttack(m, T); else planDefense(m, T);
  }
}
