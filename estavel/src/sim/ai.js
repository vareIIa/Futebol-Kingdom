// IA de time: cada jogador sem controle humano escolhe um papel por tick —
// goleiro, dono da bola, receptor do passe, quem vai na bola, ou posição tática.
// A leitura do goleiro mora em keeper.js e a do time (bloco, linha, pressão,
// postura) em tactics.js; aqui fica a escolha do papel e a ligação.
import { PITCH, PLAYER } from '../config.js';
import { clamp, distPointSeg } from './util.js';
import { attackDir } from './sides.js';
import { goalkeeper } from './keeper.js';
import { updateTactics, anchorOf, pressing, postureOf } from './tactics.js';

const HL = PITCH.halfLength, HW = PITCH.halfWidth, GHW = PITCH.goalHalfWidth;

export function updateAI(m, p, dt) {
  p.close = false; p.jockey = false; p.shield = false;
  if (p.busy || p.sentOff) return;
  if (p.wall) { m.steer(p, 0, 0, 0, dt); m.face(p, m.ball.x, m.ball.z, dt); return; } // barreira: espera a cobrança
  if (p.role === 'GK') return goalkeeper(m, p, dt);
  if (m.owner === p) return onBall(m, p, dt);

  if (m.passTarget === p && !m.owner) {
    // Cruzamento: corre para o ponto onde a bola vai cair, chegando junto com ela.
    const ca = m.crossAim;
    if (ca && ca.id === p.id && m.ball.y > 0.5) return m.steerTo(p, ca.x, ca.z, PLAYER.sprintSpeed, dt);
    const t = m.intercept(p);
    return m.steerTo(p, t.x, t.z, PLAYER.sprintSpeed, dt);
  }

  if (m.chasers[p.team] === p) {
    const o = m.owner;
    if (!o) {
      // Cruzamento adversário: vai disputar com quem vai cabecear, colado nele
      // e do lado do gol (não adivinha a trajetória para chegar antes sozinho).
      const ca = m.crossAim;
      if (ca && m.ball.y > 0.5 && m.players[ca.id].team !== p.team) {
        const gx = -attackDir(p.team) * HL;
        const dx = gx - ca.x, dz = -ca.z, d = Math.hypot(dx, dz) || 1;
        return m.steerTo(p, ca.x + dx / d * 0.7, ca.z + dz / d * 0.7, PLAYER.sprintSpeed, dt);
      }
      const t = m.intercept(p);
      return m.steerTo(p, t.x, t.z, PLAYER.sprintSpeed, dt);
    }
    if (p.team === 1 || m.demo || p.helpPress) return defendOwner(m, p, o, dt);
    return contain(m, p, o, dt);
  }
  // Pressão do companheiro (finesse segurado sem a bola): vai em cima de quem tem a bola.
  if (p.helpPress && m.owner && m.owner.team !== p.team) return defendOwner(m, p, m.owner, dt);
  // Gatilho de pressão (tactics.js): o segundo homem também vai na bola, mas só
  // cerca e fecha a saída; o bote fica com o primeiro (botes demais travavam o jogo).
  if (p.tacPress && m.owner && m.owner.team !== p.team) return contain(m, p, m.owner, dt);

  // Desmarque em curso: pique até o ponto do desmarque.
  if (p.runT > 0) return m.steerTo(p, p.runX, p.runZ, PLAYER.sprintSpeed, dt);
  // Marcação: colado no adversário, do lado do gol. Acompanha no ritmo dele.
  if (p.mark) {
    const t = markSpot(m, p, p.mark);
    const d = Math.hypot(t.x - p.x, t.z - p.z);
    m.steerTo(p, t.x, t.z, d > 3 ? PLAYER.sprintSpeed : Math.max(PLAYER.jogSpeed, p.mark.speed + 1), dt);
    if (d < 1.2) m.face(p, m.ball.x, m.ball.z, dt);
    return;
  }

  const a = p.cover ? coverSpot(m, p) : p.support ? supportSpot(m, p) : anchorOf(m, p);
  const d = Math.hypot(a.x - p.x, a.z - p.z);
  // Só sai do lugar se estiver longe da posição, e para quando chega: sem isso
  // o jogador fica dando passinhos a cada movimento da bola. O ritmo depende
  // da distância: anda, trota ou dá um pique. Cobertura e apoio seguem a bola
  // de perto (tolerância menor).
  const loose = p.cover || p.support ? 1.0 : 2.2;
  if (p.aiMove ? d > 0.5 : d > loose) {
    p.aiMove = true;
    m.steerTo(p, a.x, a.z, d > 12 ? PLAYER.sprintSpeed : d > 4 ? PLAYER.jogSpeed : PLAYER.walkSpeed, dt);
  } else {
    p.aiMove = false;
    m.steer(p, 0, 0, 0, dt);
    m.face(p, m.ball.x, m.ball.z, dt);
  }
}

// ---------- plano do time (uma vez por passo) ----------
// Sem a bola: um pressiona (chaser), o segundo faz a cobertura, os atacantes
// perigosos ganham marcador individual, e a linha de zaga se move junta.
// Com a bola: um companheiro se aproxima para a tabela, e um atacante por vez
// faz o desmarque em profundidade, pedindo a bola.
const RUN_TIME = 1.9;

export function planTeams(m, dt) {
  for (const T of [0, 1]) {
    const poss = m.possessionTeam() === T;
    for (const p of m.players) {
      if (p.team !== T) continue;
      p.mark = null; p.cover = false; p.support = false; p.call = false; p.tacPress = false;
      if (p.runT > 0) {
        p.runT -= dt;
        if (!poss || p.runT <= 0 || p === m.owner) { p.runT = 0; p.runCd = 4 + m.rng() * 4; }
      }
    }
    updateTactics(m, T, dt); // bloco, linha, gatilhos de pressão, postura (tactics.js)
    if (poss) planAttack(m, T); else planDefense(m, T);
  }
}

function planDefense(m, T) {
  const dir = attackDir(T), gx = -dir * HL;
  const b = m.ball, ch = m.chasers[T], human = m.demo ? null : m.controlled;
  const free = (p) => p.team === T && p.role !== 'GK' && p !== ch && p !== human && !p.busy;
  // Cobertura: o mais perto da bola depois de quem pressiona, se estiver do lado do gol.
  let cover = null, cd = Infinity;
  for (const p of m.players) {
    if (!free(p) || p.x * dir > b.x * dir + 2) continue;
    const d = Math.hypot(p.x - b.x, p.z - b.z);
    if (d < cd) { cd = d; cover = p; }
  }
  if (cover && cd < 22) cover.cover = true; else cover = null;
  // Gatilho de pressão: quem cobria vira o segundo homem na bola.
  if (cover && m.owner && m.owner.team !== T && pressing(m, T)) { cover.cover = false; cover.tacPress = true; }
  // Ameaças: atacantes sem a bola perto do nosso gol, o mais perigoso primeiro.
  // O alvo de um cruzamento vem antes de todos.
  const threats = [];
  for (const q of m.players) {
    if (q.team === T || q.role === 'GK' || q === m.owner || q.sentOff) continue;
    const dg = Math.hypot(q.x - gx, q.z);
    if (dg < 32) threats.push({ q, s: dg - (m.crossAim && m.crossAim.id === q.id ? 100 : 0) - (q.runT > 0 ? 6 : 0) });
  }
  threats.sort((a, c) => a.s - c.s);
  let n = 0;
  for (const { q } of threats) {
    if (n >= 4) break; // marcação individual nos quatro mais perigosos; o resto guarda zona
    let best = null, bd = q.runT > 0 || m.crossAim ? 26 : 18;
    for (const p of m.players) {
      if (!free(p) || p.cover || p.mark) continue;
      const d = Math.hypot(p.x - q.x, p.z - q.z) + (p.role === 'FW' ? 8 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { best.mark = q; n++; }
  }
}

function planAttack(m, T) {
  const o = m.owner && m.owner.team === T ? m.owner : null;
  const dir = attackDir(T), line = m.offLine[T];
  const human = m.demo ? null : m.controlled;
  let running = null;
  for (const p of m.players) {
    if (p.team !== T) continue;
    if (p.runT > 0) { running = p; p.call = p.x * dir <= line; }
  }
  if (!o || o.role === 'GK') return;
  const orx = o.x * dir;
  // Apoio para a tabela: o meia ou atacante mais perto de quem tem a bola.
  let sup = null, sd = 25;
  for (const p of m.players) {
    if (p.team !== T || p === o || p === human || p.runT > 0 || p.role === 'GK' || p.role === 'DF' || p.sentOff) continue;
    const d = Math.hypot(p.x - o.x, p.z - o.z);
    if (d < sd) { sd = d; sup = p; }
  }
  if (sup) sup.support = true;
  // Desmarque em profundidade: um por vez, de quem está em condição de jogo e
  // tem espaço nas costas da zaga. Começa com a bola no pé de quem pode lançar.
  // ~1 tentativa a cada 2 s; perdendo no fim, mais; ganhando, quase nenhuma (tactics.js).
  if (running || orx < -20 || m.rng() > 0.01 * (1 + 0.7 * postureOf(m, T))) return;
  let best = null, bs = -Infinity;
  for (const p of m.players) {
    if (p.team !== T || p === o || p === human || p === sup || p.runCd > 0 || p.busy || p.sentOff) continue;
    if (!(p.role === 'FW' || p.slot === 5 || p.slot === 8)) continue;
    const rx = p.x * dir;
    if (rx > line - 0.2 || rx < orx - 10 || Math.hypot(p.x - o.x, p.z - o.z) > 40) continue;
    const s = (p.role === 'FW' ? 1 : 0) + m.rng() * 1.5 - Math.abs(rx - line) * 0.1;
    if (s > bs) { bs = s; best = p; }
  }
  if (!best) return;
  const tx = Math.min(HL - 7, line + 8 + m.rng() * 6);
  const tz = best.role === 'FW' ? best.z * 0.5 + (m.rng() - 0.5) * 8 : Math.sign(best.z) * Math.max(Math.abs(best.z), 14);
  best.runT = RUN_TIME; best.runX = tx * dir; best.runZ = clamp(tz, -HW + 3, HW - 3);
  m.events.push({ type: 'run', team: T, id: best.id });
}

// Lugar do marcador: entre o atacante e o gol, um pouco puxado para a bola.
function markSpot(m, p, q) {
  const gx = -attackDir(p.team) * HL;
  let vx = gx - q.x, vz = -q.z;
  const vl = Math.hypot(vx, vz) || 1;
  let bx = m.ball.x - q.x, bz = m.ball.z - q.z;
  const bl = Math.hypot(bx, bz) || 1;
  // Perto do gol, colado; mais longe, a uns 2-3 m (dá para fechar no domínio sem
  // ficar na linha do passe e roubar tudo antes do toque).
  const k = clamp(vl * 0.09, 1.2, 3.2);
  return { x: q.x + vx / vl * k + bx / bl * 0.2 + q.vx * 0.2, z: q.z + vz / vl * k + bz / bl * 0.2 + q.vz * 0.2 };
}

// Cobertura: atrás de quem pressiona, entre a bola e o gol, fechando o meio.
function coverSpot(m, p) {
  const gx = -attackDir(p.team) * HL, b = m.ball;
  const vx = gx - b.x, vz = -b.z, vl = Math.hypot(vx, vz) || 1;
  const k = Math.min(7, vl * 0.5);
  return { x: b.x + vx / vl * k, z: (b.z + vz / vl * k) * 0.85 };
}

// Apoio: ao lado e um pouco atrás de quem tem a bola, numa linha de passe livre.
function supportSpot(m, p) {
  const o = m.owner, dir = attackDir(p.team);
  if (!o) return anchorOf(m, p);
  const side = Math.abs(o.z) > 10 ? -Math.sign(o.z) : Math.sign(p.z - o.z) || 1;
  let x = o.x - dir * 2.5, z = o.z + side * 9;
  // Desvia de quem estiver no caminho do passe.
  for (const q of m.players) {
    if (q.team === p.team) continue;
    if (distPointSeg(q.x, q.z, o.x, o.z, x, z) < 1.5) { x -= dir * 3; z += side * 2; break; }
  }
  x = Math.min(x * dir, m.offLine[p.team] - 0.8) * dir;
  return { x, z: clamp(z, -HW + 2, HW - 2) };
}

// Marcação de quem tem a bola: chega correndo pelo lado do gol e, perto, cerca
// (de frente, passos laterais) esperando a bola sair do pé para dar o bote.
// Se o adversário passa embalado, larga o cerco e corre junto (ombro a ombro).
function defendOwner(m, p, o, dt, tackle = true) {
  const L = m.levelOf(p.team);
  const d = Math.hypot(o.x - p.x, o.z - p.z), os = o.speed;
  const coming = os < 1 || (o.vx * (p.x - o.x) + o.vz * (p.z - o.z)) > 0.4 * os * d;
  // lag: a IA reage ao movimento de quem tem a bola com atraso (mudança de rumo
  // abre espaço; é o que dá chance ao drible).
  const lx = -o.vx * L.lag, lz = -o.vz * L.lag;
  if (d > 4.2) {
    const s = m.jockeySpot(p, o, 1.2);
    m.steerTo(p, s.x + lx, s.z + lz, PLAYER.sprintSpeed * L.press, dt);
  } else if (os > PLAYER.jockeySpeed + 0.3 && !coming) {
    // Embalado passando por ele: corre colado, do lado do gol, ombro a ombro.
    const gx = -attackDir(p.team) * HL;
    const ux = o.vx / os, uz = o.vz / os;
    let nx = -uz, nz = ux;
    if (nx * (gx - o.x) + nz * (-o.z) < 0) { nx = -nx; nz = -nz; }
    // Ganhando o ombro, entra na frente e vai na bola.
    if (p.duel && p.duelWin > 0.2) m.steerTo(p, m.ball.x + o.vx * 0.1, m.ball.z + o.vz * 0.1, PLAYER.sprintSpeed * L.press, dt);
    else m.steerTo(p, o.x + nx * 0.8 + o.vx * 0.12, o.z + nz * 0.8 + o.vz * 0.12, PLAYER.sprintSpeed * L.press, dt);
  } else {
    const s = m.jockeySpot(p, o, L.jockeyDist);
    m.jockeyMove(p, o, (s.x + lx - p.x) * 3, (s.z + lz - p.z) * 3, dt, L.assist);
  }
  if (tackle) aiTackle(m, p, o, L);
}

// Hora do bote: prevê onde bola e adversário vão estar quando o pé chegar e só
// entra se a bola estiver longe do pé dele (com a folga do nível). O nível
// também decide quanto a IA enxerga essa hora e quanto entra fora de hora.
function aiTackle(m, p, o, L) {
  if (p.tackleCd > 0 || p.busy) return;
  const b = m.ball, db = Math.hypot(b.x - p.x, b.z - p.z);
  if (db > 2.3) return;
  const block = o.shield || o.close || (db < 1.7 && m.rng() < L.block * 0.1);
  const style = block ? 'block' : 'poke';
  const reach = block ? PLAYER.blockReach : PLAYER.pokeReach;
  const t = Math.max(0, db - reach) / (block ? PLAYER.blockSpeed : PLAYER.tackleSpeed) + (block ? PLAYER.blockWind : 0);
  if (t > 0.3) return;
  const bx = b.x + b.vx * t * 0.85, bz = b.z + b.vz * t * 0.85, ox = o.x + o.vx * t, oz = o.z + o.vz * t;
  const margin = Math.hypot(bx - ox, bz - oz) - m.tackleWindowFor(p, o, style);
  if ((margin > L.margin && o.touchT < PLAYER.touchAnim - 0.1 && m.rng() < L.read) || m.rng() < L.rash) {
    m.startTackle(p, 'tackle', style);
    p.tackleCd = L.tackleCd;
  }
}

// Companheiro do jogador humano: fecha o caminho do gol sem dar o bote.
function contain(m, p, o, dt) {
  defendOwner(m, p, o, dt, false);
}

function nearestOpponent(m, p) {
  let best = null, bd = Infinity;
  for (const q of m.players) {
    if (q.team === p.team || q.sentOff) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < bd) { bd = d; best = q; }
  }
  return { opp: best, dist: bd };
}

// post: postura do time (tactics.js); ganhando no fim aceita tocar mais para trás.
function bestPass(m, p, post = 0) {
  const dir = attackDir(p.team);
  let best = null, bs = -Infinity;
  for (const mate of m.players) {
    if (mate.team !== p.team || mate === p || mate.role === 'GK' || mate.sentOff) continue;
    const d = Math.hypot(mate.x - p.x, mate.z - p.z);
    if (d < 6 || d > 34) continue;
    const forward = (mate.x - p.x) * dir;
    if (forward < -15 + Math.min(0, post) * 12) continue;
    if (mate.x * dir > m.offLine[p.team] + 0.3) continue; // impedido
    let open = Infinity;
    for (const q of m.players) {
      if (q.team === p.team) continue;
      open = Math.min(open, distPointSeg(q.x, q.z, p.x, p.z, mate.x, mate.z));
    }
    if (open < 2.5) continue; // com marcação individual a linha precisa de mais folga
    // Quem pede a bola (tabela, desmarque) tem preferência.
    const s = Math.min(open, 8) + forward * 0.3 + m.rng() + ((mate.call || mate.runT > 0) && open > 3 ? 1.5 : 0);
    if (s > bs) { bs = s; best = mate; }
  }
  return best;
}

// Companheiro em desmarque, recém-arrancado e ainda em condição de jogo, com o
// caminho do passe livre: é a hora do passe em profundidade.
function runnerFor(m, p) {
  const dir = attackDir(p.team);
  for (const mate of m.players) {
    if (mate.team !== p.team || mate.runT <= 0 || mate.runT < RUN_TIME - 0.9) continue;
    if (mate.x * dir > m.offLine[p.team] - 0.6) continue;
    const d = Math.hypot(mate.x - p.x, mate.z - p.z);
    if (d < 6 || d > 38) continue;
    let open = Infinity;
    for (const q of m.players) if (q.team !== p.team) open = Math.min(open, distPointSeg(q.x, q.z, p.x, p.z, mate.runX, mate.runZ));
    if (open > 1.6) return mate;
  }
  return null;
}

// Alvo do cruzamento: companheiro na área, em condição de jogo, o mais livre.
function crossTarget(m, p) {
  const dir = attackDir(p.team);
  let best = null, bs = -Infinity;
  for (const mate of m.players) {
    if (mate.team !== p.team || mate === p || mate.role === 'GK' || mate.sentOff) continue;
    // Na área ou chegando nela (entre a marca do pênalti e a meia-lua).
    if (mate.x * dir < HL - 21 || Math.abs(mate.z) > 13) continue;
    if (mate.x * dir > m.offLine[p.team] + 0.3) continue;
    if (Math.hypot(mate.x - p.x, mate.z - p.z) < 8) continue;
    let open = 6;
    for (const q of m.players) if (q.team !== p.team) open = Math.min(open, Math.hypot(q.x - mate.x, q.z - mate.z));
    const s = open - Math.abs(mate.z) * 0.12 + m.rng() * 1.5;
    if (s > bs) { bs = s; best = mate; }
  }
  return best;
}

// Escolha do chute da IA: cavadinha se o goleiro saiu, colocado com ângulo e
// espaço, senão o normal com força pela distância (perto, colocado; longe, forte).
function aiShoot(m, p, dGoal, space) {
  const k = m.keeper(1 - p.team);
  const off = HL - Math.abs(k.x); // quanto o goleiro saiu da linha
  // Canto longe do goleiro (às vezes o outro, para não ser previsível). aim é o z do direcional.
  const aim = (k.z > 0 ? -1 : 1) * (0.6 + m.rng() * 0.4) * (m.rng() < 0.8 ? 1 : -1);
  if (off > 3.5 && dGoal > 10 && dGoal < 26 && m.rng() < 0.7) {
    m.shoot(p, clamp(0.62 + (m.rng() - 0.5) * 0.15, 0.4, 0.85), 0, 'chip');
  } else if (dGoal > 12 && dGoal < 20 && space && Math.abs(p.z) < 12 && m.rng() < 0.55) {
    m.shoot(p, 0.75 + m.rng() * 0.25, aim, 'finesse');
  } else {
    const pw = dGoal < 9 ? 0.3 + m.rng() * 0.25 : dGoal < 19 ? 0.5 + m.rng() * 0.25 : 0.65 + m.rng() * 0.3;
    m.shoot(p, pw, aim);
  }
}

// Bola parada da IA: pênalti com canto escolhido, falta direta por cima ou em
// volta da barreira, escanteio cruzado na área (espera alguém chegar lá).
function setPiece(m, p, dGoal) {
  const db = m.deadBall;
  if (db === 'penalty') {
    const r = m.rng();
    m.shoot(p, 0.55 + m.rng() * 0.25, r < 0.15 ? 0 : r < 0.575 ? -1 : 1);
    return true;
  }
  if (db === 'freekick' && dGoal < 30 && Math.abs(p.z) < 20 && m.players.some((q) => q.wall) && m.rng() < 0.7) {
    // A barreira fecha a trave mais perto: o colocado vai no outro canto, com curva.
    m.shoot(p, 0.8 + m.rng() * 0.2, -(Math.sign(p.z) || 1), 'finesse');
    return true;
  }
  if (db === 'corner') {
    const t = crossTarget(m, p);
    if (t) m.crossTo(p, t);
    else { p.aiT = 0.1; m.steer(p, 0, 0, 0, 1 / 60); }
    return true;
  }
  return false;
}

function onBall(m, p, dt) {
  p.aiT -= dt;
  if (p.aiT <= 0 && m.ballInReach(p) && !p.kick) { // só decide com a bola no pé e sem chute armado
    const L = m.levelOf(p.team);
    p.aiT = L.think;
    p.aiShield = 0;
    const dir = attackDir(p.team);
    const gx = dir * HL;
    const dGoal = Math.hypot(gx - p.x, p.z);
    const { opp, dist } = nearestOpponent(m, p);
    if (setPiece(m, p, dGoal)) return;

    // Finalização. Espaço à frente (ninguém num cone de 6 m) libera o chute de fora.
    // Com um defensor plantado na linha do chute, o mais comum é tentar tirar dele
    // antes (drible ou passe); chutar em cima dele é bola bloqueada.
    const space = !m.players.some((q) => q.team !== p.team && q.role !== 'GK' && !q.sentOff
      && (q.x - p.x) * dir > 0 && Math.hypot(q.x - p.x, q.z - p.z) < 5);
    // Postura (tactics.js): perdendo no fim arrisca o chute de mais longe;
    // ganhando, só chuta de perto e prefere ficar com a bola.
    const post = postureOf(m, p.team);
    const R = L.shotRange * (1 + 0.12 * post);
    // Linha fechada: um defensor perto cobre o caminho para os dois cantos.
    const covers = (q, z) => distPointSeg(q.x, q.z, p.x, p.z, gx, z) < 0.9;
    const blocked = m.players.some((q) => q.team !== p.team && q.role !== 'GK' && !q.sentOff
      && Math.hypot(q.x - p.x, q.z - p.z) < 6 && covers(q, GHW - 0.5) && covers(q, 0.5 - GHW));
    if (((dGoal < 24 * R && Math.abs(p.z) < 16 && (dGoal < 16 * R || m.rng() < 0.6))
      || (dGoal < 29 * R && Math.abs(p.z) < 14 && space && m.rng() < 0.4))
      && !(blocked && dGoal > 8 && m.rng() < 0.55)) {
      aiShoot(m, p, dGoal, space);
      return;
    }
    // Na ponta, no último terço: cruza para quem ataca a área.
    const rx = p.x * dir;
    if (Math.abs(p.z) > 11 && rx > HL - 32) {
      const t = crossTarget(m, p);
      if (t && (rx > HL - 18 || dist < 5 || m.rng() < 0.3)) { m.crossTo(p, t); return; }
    }
    const runner = runnerFor(m, p);
    if (runner && m.rng() < 0.6) { m.throughTo(p, runner); return; }
    if (dist < 4.5 || m.rng() < 0.06 * (1 - Math.min(0, post) * 1.5)) {
      const mate = bestPass(m, p, post);
      if (mate) { m.passTo(p, mate); return; }
    }

    // Marcador colado por trás ou de lado e ninguém livre: protege a bola com o
    // corpo até abrir um passe (a decisão seguinte reavalia).
    p.wishX = 0; p.wishZ = 0;
    if (opp && dist < 1.6 && (opp.x - p.x) * Math.cos(p.facing) + (opp.z - p.z) * Math.sin(p.facing) < 0 && m.rng() < 0.6) {
      p.aiShield = 0.5; p.aiShieldFrom = opp;
    }
    // Marcador colado e de frente: tenta o drible (corte para o lado livre ou pedalada).
    if (opp && dist < 2.4 && p.skillCd <= 0 && p.feintT <= 0 && m.rng() < 0.3) {
      const fx = Math.cos(p.facing), fz = Math.sin(p.facing);
      const ox = opp.x - p.x, oz = opp.z - p.z;
      if (ox * fx + oz * fz > 0) {
        const side = fx * oz - fz * ox > 0 ? -1 : 1;
        if (m.startSkill(p, m.rng() < 0.7 ? 'cut' : 'stepover', side)) return;
      }
    }

    // Conduz para o gol, desviando do marcador que estiver na frente.
    // Pela ponta, desce rente à linha lateral até a altura de cruzar; pelo meio, vai para o gol.
    let dx = gx - p.x, dz = -p.z * 0.3;
    if (Math.abs(p.z) > 12 && rx < HL - 15) { dx = dir; dz = -Math.sign(p.z) * 0.08; }
    let d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    if (opp && dist < 6) {
      const ox = opp.x - p.x, oz = opp.z - p.z;
      if (ox * dx + oz * dz > 0) {
        const side = dx * oz - dz * ox > 0 ? -1 : 1;
        const px = -dz * side * 0.9, pz = dx * side * 0.9;
        dx += px; dz += pz;
      }
    }
    if (Math.abs(p.z) > HW - 3) dz -= Math.sign(p.z) * 0.8;
    d = Math.hypot(dx, dz) || 1;
    p.aiDx = dx / d; p.aiDz = dz / d;
    p.aiSprint = dist > 5;
  }
  if (p.aiShield > 0) {
    p.aiShield -= dt;
    const q = p.aiShieldFrom;
    if (q && Math.hypot(q.x - p.x, q.z - p.z) < PLAYER.shieldRange) {
      p.close = true;
      m.steer(p, 0, 0, 0, dt); // segura parado, de costas para o marcador
      m.shieldBody(p, q, 0, dt);
      return;
    }
  }
  const top = (p.aiSprint ? PLAYER.sprintSpeed : PLAYER.jogSpeed) * PLAYER.dribbleFactor;
  m.steer(p, p.aiDx, p.aiDz, top, dt);
}
