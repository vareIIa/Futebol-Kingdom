// IA de quem tem a bola: chutar, cruzar, passar, driblar, conduzir ou proteger, e o
// pedido de bola do jogador da carreira. As opções de passe estão em ai-pass.js; o
// que fazem os companheiros sem ela, em ai-attack.js e ai-runs.js.
import { Math } from '../core/mat.js';
import { PLAYER, AI_PLAY as AP, SOLO } from '../config.js';
import { CAMPO, HL, HW, GHW, ALCANCE, QUADRA } from './campo.js';
import { angleDiff, clamp, distPointSeg, smoothstep } from './util.js';
import { attackDir } from './sides.js';
import { postureOf, senseOf } from './tactics.js';
import { shapeOf } from './tactics-attack.js';
import { runComing } from './ai-runs.js';
import { bestPass, clear, crossFor, crowdAt, giveCross, givePass, giveThrough, laneTo, runnerFor, seekSolo, switchPlay } from './ai-pass.js';
import { SKILLS, escolherDribleIA, vontadeDeDriblar, anguloRelativo } from './skills.js';


// ---------- pedidos do jogador da carreira (solo.js) ----------
// p tem a bola e o jogador pediu: atende se dá, na hora. A confiança (nota do
// jogo) diz quanto risco o time aceita por ele. Enquanto não dá, segue jogando
// virado para o lado dele; o motivo da recusa fica no pedido. true: atendeu.
function answerAsk(m, p, u, chuta) {
  const a = u.ask, h = u.controlled;
  if (!a || !h || a.age < SOLO.hear || !m.ballInReach(p) || m.deadBall === 'penalty') return false;
  const dir = attackDir(p.team), trust = m.soloTrust(u);
  const no = (why, bad = false) => { a.why = why; a.bad = bad; return false; };
  const yes = () => {
    if (!p.kick) return false;
    u.ask = null;
    m.events.push({ type: 'ask', ok: true, kind: a.kind, id: h.id, by: p.id, user: u.n });
    return true;
  };
  if (a.kind === 'shoot') {
    const dGoal = Math.hypot(dir * HL - p.x, p.z);
    const R = SOLO.shootMax * ALCANCE;
    if (dGoal > R * (0.75 + 0.35 * trust) || Math.abs(p.z) > 19 || (CAMPO.zona && p.x * dir < HL - CAMPO.zona)) return no('longe', dGoal > R * 1.3);
    if (faceGoal(m, p, dGoal)) return no('girando');
    chuta(m, p, dGoal);
    return yes();
  }
  const d = Math.hypot(h.x - p.x, h.z - p.z) / ALCANCE, off = h.x * dir > m.offLine[p.team] + 0.3;
  if (m.deadBall === 'throwin' && d > m.throwRange(p) * 0.9) return no('longe');
  if (off && m.deadBall !== 'throwin' && m.deadBall !== 'corner') return no('impedido', true);
  if (a.kind === 'through') {
    if (d < 5 || d > 45) return no('longe');
    const pt = m.throughPoint(p, h, m.ball.x, m.ball.z);
    if (pt && pt.margin > 0.1 - 0.6 * trust && (pt.x - h.x) * dir > 1) { m.throughTo(p, h); return yes(); }
    return no('marcado', !pt || pt.margin < -1);
  }
  if (a.kind === 'lob') {
    if (d < 11 || d > 55) return no(d < 11 ? 'perto' : 'longe');
    if (m.inAttackBox(h) && Math.abs(p.z) > 11) m.crossTo(p, h); else m.lobTo(p, h);
    return yes();
  }
  if (d < 2.5 || d > 38) return no('longe', d > 45);
  const L = laneTo(m, p, h);
  if (L.open < SOLO.askOpen - SOLO.askTrust * trust || L.race < SOLO.askRace - 0.3 * trust) return no('marcado', L.open < 0.4);
  m.passTo(p, h);
  return yes();
}

export function nearestOpponent(m, p) {
  let best = null, bd = Infinity;
  for (const q of m.players) {
    if (q.team === p.team || q.sentOff) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < bd) { bd = d; best = q; }
  }
  return { opp: best, dist: bd };
}

// De costas para o gol o chute sai para onde ele está virado (kicks.js):
// metade dos chutes da IA saía para trás. Primeiro gira com a bola para o gol e
// decide de novo logo depois. true: está girando.
export function faceGoal(m, p, dGoal) {
  const gx = attackDir(p.team) * HL, gl = dGoal || 1;
  if ((Math.cos(p.facing) * (gx - p.x) - Math.sin(p.facing) * p.z) / gl >= AP.aiShotFacing) return false;
  rumo(p, (gx - p.x) / gl, -p.z / gl); p.aiPasso = 1; p.aiT = Math.min(p.aiT, AP.aiTurnT);
  return true;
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
    const P = AP.aiShotPow, k2 = dGoal < 9 ? 0 : dGoal < 19 ? 1 : 2;
    const pw = P[k2] + m.rng() * P[3];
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
    const c = crossFor(m, p, true);
    if (c) giveCross(m, p, c);
    else { p.aiT = 0.1; m.steer(p, 0, 0, 0, 1 / 60); }
    return true;
  }
  // Lateral: com as mãos, para o mais livre ao alcance (restarts.js); sem
  // ninguém, espera (a cobrança automática resolve no tempo-limite).
  if (db === 'throwin' && m.throwTarget && m.throwTo) {
    const t = m.throwTarget(p);
    if (t) m.throwTo(p, t);
    else p.aiT = 0.15;
    return true;
  }
  return false;
}

// ---------- drible da IA (docs/dribles.md, seção 8) ----------
// Situação do lance para escolherDribleIA: o marcador mais perto (fora o
// goleiro) em relação ao corpo de quem tem a bola, a velocidade, o lado com
// espaço e se está em zona de chute.
export function dribbleSit(m, p, dGoal) {
  let q = null, d = 4.5;
  for (const o of m.players) {
    if (o.team === p.team || o.role === 'GK' || o.sentOff) continue;
    const dd = Math.hypot(o.x - p.x, o.z - p.z);
    if (dd < d) { d = dd; q = o; }
  }
  if (!q) return null;
  const dx = q.x - p.x, dz = q.z - p.z;
  const ang = Math.abs(anguloRelativo(dx, dz, p.facing));
  const closing = -(q.vx * dx + q.vz * dz) / Math.max(0.1, d); // > 0: ele vem na direção da bola
  const ps = p.speed, qs = q.speed;
  const along = ps > 1 && qs > 1 ? (q.vx * p.vx + q.vz * p.vz) / (ps * qs) : 0; // correm no mesmo rumo
  let marcador = null;
  if (ang > 2.2) marcador = d < 1.5 ? 'costas' : null;
  else if (ang > 1.1) marcador = qs > 3 && d < 2.5 && along > 0.5 ? 'lado' : closing > 3 && d < 3 ? 'vindo' : null;
  else if (d < 1.2) marcador = 'colado';
  else if (closing > 3) marcador = 'vindo';
  else marcador = 'frente';
  if (!marcador) return null;
  // De costas para o gol que ataca, com o marcador colado atrás (entre ele e o
  // gol): é o lance de girar em cima dele (meia-volta, Cruyff, roleta, puxada
  // em V), que o catálogo chama de marcador colado. Virado para o gol, quem
  // vem atrás não se dribla: só se corre.
  let girar = false;
  if (marcador === 'costas') {
    if (Math.cos(p.facing) * attackDir(p.team) < -0.2) { marcador = 'colado'; girar = true; } else return null;
  }
  // Lado livre: menos adversários (os perto pesam mais) e longe da lateral.
  const rx = -Math.sin(p.facing), rz = Math.cos(p.facing); // direita de quem conduz
  const busy = [0, 0];
  for (const o of m.players) {
    if (o.team === p.team || o.sentOff || o === q) continue;
    const ox = o.x - p.x, oz = o.z - p.z, od = Math.hypot(ox, oz);
    if (od > 10) continue;
    busy[ox * rx + oz * rz > 0 ? 1 : 0] += 3 / Math.max(2, od);
  }
  for (const s of [-1, 1]) if (Math.abs(p.z + rz * s * 4) > HW - 2.5) busy[s > 0 ? 1 : 0] += 2;
  const ladoLivre = Math.abs(busy[1] - busy[0]) < 0.25 ? 0 : busy[1] < busy[0] ? 1 : -1;
  return { marcador, dist: d, vel: p.speed, ang, ladoLivre, gol: dGoal < 26 * ALCANCE && Math.abs(p.z) < 18, q, girar, crowd: Math.min(busy[0], busy[1]) };
}

// Peso da situação na vontade: marcador fechando o caminho é a hora do drible;
// ao lado, correndo junto, quase sempre é melhor seguir correndo; de costas, só
// o giro quando não há passe.
const SIT_WANT = { frente: 1, vindo: 1, colado: 0.9, lado: 0.45, costas: 0.3 };

// Quanto o drible combina com o lance (0..1). escolherDribleIA já filtra pela
// situação e pelo nível; aqui entram a zona e o objetivo: na ponta, os de
// velocidade e de saída para a frente; perto da área, os que abrem o chute; no
// próprio campo, nada de bola solta; o craque prefere o drible dele.
function dribbleFit(m, p, sk, zone, wing, sit) {
  // De costas: só os que giram em cima do marcador (a puxada só recua).
  if (sit.girar && ((Math.abs(sk.saida.rumo) < 1.6 && sk.id !== 'roleta') || sk.id === 'puxada')) return 0;
  let f = 1;
  if (zone === 0 && (sk.soltaBola || sk.estrelas >= 4)) f *= 0.2;
  if (wing && !sk.fintas.some((x) => x.tipo === 'velocidade' || x.tipo === 'lado') && Math.abs(sk.saida.rumo) > 1.6) f *= 0.4;
  if (zone === 3 && (sk.soltaBola || Math.abs(sk.saida.rumo) > 2)) f *= 0.5; // perto da área: sair de frente para o gol
  if (p.stars >= 4 && sk.estrelas < p.stars - 2) f *= 0.6;
  if (sk.fintas.length && !sk.contraBote && sit.ang > 0.9) f *= 0.35; // marcador já de lado: a finta quase não pega
  return f;
}

// Tenta um drible que sirva ao lance. mais: quanto a vontade cresce (×). Devolve true se começou.
export function tryDribble(m, p, L, sit, zone, wing, escape = false, mais = 1) {
  if (!sit || p.skillCd > 0 || m.time < (p.aiSkillNext || 0)) return false;
  const lvl = m.levels[p.team];
  // Vontade: por nível e estrelas (skills.js), mais o peso das estrelas (o de 1
  // e 2 quase não arrisca), da zona e do objetivo (marcador de costas não se
  // dribla sem o drible certo; saída congestionada desanima). Pressionado e sem
  // passe, o drible é a saída: a zona pesa menos.
  const zw = escape ? Math.max(AP.aiDribZone[zone], AP.aiDribEscape) * AP.aiDribPress : AP.aiDribZone[zone];
  let want = mais * vontadeDeDriblar(p.stars, lvl) * L.aiDrib * (AP.aiDribStars[p.stars] ?? 1) * zw
    * SIT_WANT[sit.girar ? 'costas' : sit.marcador];
  if (sit.crowd > 1.2) want *= AP.aiDribCrowd;
  if (m.rng() >= want) return false;
  if (sit.girar && !QUADRA && bestPass(m, p)) return false; // de costas, com passe: toca (o giro é para quando não há)
  // Craque de costas, colado: o chapéu de costas antes do giro.
  const first = sit.girar ? escolherDribleIA({ ...sit, marcador: 'costas' }, p.stars, lvl, m.rng, p.aiLastSkill || null) : null;
  for (let k = 0; k < 4; k++) {
    const c = first && k === 0 ? first : escolherDribleIA(sit, p.stars, lvl, m.rng, p.aiLastSkill || null);
    if (!c) return false;
    // Fugindo do bote, os de contra-bote (ganham de quem já se jogou) vêm primeiro.
    const fit = c === first ? 1 : dribbleFit(m, p, SKILLS[c.id], zone, wing, sit) * (escape && !SKILLS[c.id].contraBote ? 0.5 : 1);
    if (fit <= 0 || (k < 3 && m.rng() > fit)) continue;
    if (!m.startSkill(p, c.id, c.lado || (m.rng() < 0.5 ? 1 : -1))) return false;
    // (Com a bola longe do pé o drible fica combinado para o próximo toque: conta de quando sair.)
    p.aiLastSkill = c.id; p.aiSkillMk = sit.q; p.aiSkillAt = p.action === 'skill' ? m.time : 0; p.aiSkillEsp = !p.aiSkillAt;
    p.aiSkillNext = m.time + AP.aiDribCd * (1.3 - 0.12 * p.stars) * (0.7 + 0.6 * m.rng());
    return true;
  }
  return false;
}

// Logo depois do drible: se o marcador ficou para trás (enganado, driblado ou
// passado), segue embalado na direção da saída por um instante, em vez de
// frear para pensar (é o que faz o drible servir ao lance).
function afterDribble(m, p, dir) {
  if (p.aiSkillEsp) {
    const q = p.aiSkillMk;
    if (!p.sklEsp) { p.aiSkillEsp = false; p.aiSkillAt = p.skillCd > 0 ? m.time : 0; } // já saiu, ou não deu
    else if (q && (q.action === 'recover' || q.action === 'stun' || Math.hypot(q.x - p.x, q.z - p.z) > 5.5)) { p.sklEsp = null; p.aiSkillEsp = false; } // o marcador saiu do lance
  }
  if (!p.aiSkillAt || m.time - p.aiSkillAt > (p.skillDur || 0.5) + 0.2 || p.aiExitT > 0) return;
  p.aiSkillAt = 0;
  const q = p.aiSkillMk;
  const beat = !q || q.busy || (q.x - p.x) * dir < -0.2 || Math.hypot(q.x - p.x, q.z - p.z) > 2.6;
  if (!beat) { p.aiT = Math.min(p.aiT, 0.05); return; }
  let fx = Math.cos(p.facing), fz = Math.sin(p.facing);
  if (fx * dir < 0.2) { fx = dir * 0.6 + fx * 0.4; } // saiu para trás ou de lado: abre para a frente
  const l = Math.hypot(fx, fz) || 1;
  rumo(p, fx / l, fz / l); p.aiDx = p.aiTx; p.aiDz = p.aiTz; p.aiPasso = 2;
  p.aiExitT = AP.aiDribExit; p.aiT = AP.aiDribExit * 0.5;
}

// Adversário chegando para o bote: perto, de pé (não caído nem enganado) e
// vindo na direção da bola, ou já colado.
function presser(m, p) {
  const b = m.ball;
  for (const q of m.players) {
    if (q.team === p.team || q.sentOff || q.busy || q.role === 'GK') continue;
    const dx = b.x - q.x, dz = b.z - q.z, d = Math.hypot(dx, dz);
    if (d > 2.4) continue;
    if (d < 1.5 || (q.vx * dx + q.vz * dz) / Math.max(0.1, d) > 1.5) return q;
  }
  return null;
}

// ---------- condução ----------
// Rumo que ele quer (aiTx, aiTz); o comando (aiDx, aiDz) gira até lá em curva.
export function rumo(p, x, z) { p.aiTx = x; p.aiTz = z; }

const LEQUE = [0, 0.25, -0.25, 0.5, -0.5, 0.85, -0.85, 1.25, -1.25];

// O rumo com mais campo em volta do objetivo (ox, oz): longe de quem fecha, sem
// ângulo seco em relação ao embalo e dentro do campo. Devolve os metros livres.
function escolheRumo(m, p, ox, oz, encara) {
  const a0 = Math.atan2(oz, ox), v = p.speed, va = Math.atan2(p.vz, p.vx);
  let best = 0, bs = -Infinity, bl = 0;
  for (const da of LEQUE) {
    const a = a0 + da, ux = Math.cos(a), uz = Math.sin(a);
    let livre = 12;
    for (const q of m.players) {
      if (q.team === p.team || q.sentOff || q.role === 'GK') continue;
      const rx = q.x + q.vx * 0.35 - p.x, rz = q.z + q.vz * 0.35 - p.z, along = rx * ux + rz * uz;
      if (along > 0 && along < livre && Math.abs(rx * uz - rz * ux) < 1.2 + along * 0.35) livre = along;
    }
    let s = Math.cos(da) * AP.carryAim + livre * (encara ? 0.12 : AP.carryFree);
    if (v > 1.5) s -= Math.abs(angleDiff(va, a)) * AP.carryBend * v / 6.4;
    const fz = Math.abs(p.z + uz * 5), fx = Math.abs(p.x + ux * 5);
    if (fz > HW - 1.5 || fx > HL - 1.5) s -= 3; else if (fz > HW - 3.5) s -= 0.6;
    if (s > bs) { bs = s; best = a; bl = livre; }
  }
  rumo(p, Math.cos(best), Math.sin(best));
  return bl;
}

// Para onde a jogada leva: pelo meio, para o gol; na ponta, rente à linha até a
// altura de cruzar e daí para dentro. Com o lateral passando por fora, ou se é dia
// de cortar para o meio (aiCorta), o ponta entra e arrasta o marcador.
function objetivo(m, p, dir, rx) {
  const gx = dir * HL, s = Math.sign(p.z) || 1;
  let dx = gx - p.x, dz = -p.z * 0.3;
  if (Math.abs(p.z) > 12) {
    const fora = m.players.some((q) => q.team === p.team && q.runT > 0 && q.runKind === 'fora');
    if (fora || (p.aiCorta && rx > HL - 40 && rx < HL - 16)) { dx = dir * 0.6; dz = -s * 0.8; }
    else if (rx < HL - 9) { dx = dir; dz = -s * 0.08; }
    else { dx = dir * (HL - 5) - p.x; dz = s * 7 - p.z; }
  }
  const d = Math.hypot(dx, dz) || 1;
  return [dx / d, dz / d];
}

const PASSO = [PLAYER.jogSpeed * 0.65, PLAYER.jogSpeed, PLAYER.sprintSpeed, PLAYER.runSpeed]; // aiPasso: espera, trote, pique, corrida solta

// Um passo de condução: o comando gira até o rumo sem quina, mais aberto no pique.
function conduz(m, p, dt, solto) {
  if (!p.aiDx && !p.aiDz) {
    const a = p.speed > 1 ? Math.atan2(p.vz, p.vx) : p.facing;
    p.aiDx = Math.cos(a); p.aiDz = Math.sin(a);
  }
  const c = Math.atan2(p.aiDz, p.aiDx), g = (p.aiPasso >= 2 ? AP.carryTurn[1] : AP.carryTurn[0]) * (solto ? 1 : 1.8) * dt;
  const a = c + clamp(angleDiff(c, Math.atan2(p.aiTz, p.aiTx)), -g, g);
  p.aiDx = Math.cos(a); p.aiDz = Math.sin(a);
  // (Deu um toque comprido: segue no embalo dele até o pé alcançá-la de novo. Mudar de ideia no meio era cutucá-la às
  // pressas, com a perna saltando até a bola.)
  const T = p.tp;
  if (T && T.longo && T.n > 1 && !p.kick) return m.anda(p, T.tvx, T.tvz, Math.hypot(T.tvx, T.tvz), dt);
  m.steer(p, p.aiDx, p.aiDz, PASSO[p.aiPasso] * PLAYER.dribbleFactor * m.nota(p, 'conduz'), dt);
}

// Um passo de quem tem a bola. cabeca: { recebeu, decide, chuta }, a do campo (aqui) ou a da
// quadra (quadra.js); S: o estado do time que ela usa.
export function comBola(m, p, dt, cabeca, S) {
  p.aiT -= dt;
  const L = m.levelOf(p.team), dir = attackDir(p.team), rx = p.x * dir;
  if (p.aiExitT > 0) p.aiExitT -= dt;
  if (p.aiTx === undefined) { rumo(p, dir, 0); p.aiPasso = 1; } // primeira bola dele, e já de bola parada
  // Vai adiantar a bola (adianta.js): corre para onde pediu até o toque; daí, atrás dela.
  if (p.adiCmd && (p.kick || p.action !== 'none' || m.tick - p.adiEm > 40)) p.adiCmd = 0;
  if (p.adiCmd) return conduz(m, p, dt, true);
  if (p.adiN > 0 && !(p.tp && m.ballInReach(p)) && !p.kick && p.action === 'none') {
    p.aiT = Math.min(p.aiT, 0.05); p.aiShield = 0;
    m.alcancaAdiante(p);
    return m.steerTo(p, p.gX, p.gZ, PLAYER.sprintSpeed, dt, PLAYER.sprintSpeed);
  }
  // Recebeu: já dominou saindo para o espaço, e decide logo. O nível decide quão
  // logo, e com que frequência ele já sabia o que ia fazer (aiLeu).
  if (m.time - (m.ownSince || 0) < 0.02 && !m.deadBall) {
    p.aiExitT = 0; p.aiSkillAt = 0; p.aiSkillEsp = false; p.aiEspera = 0; p.aiAte = 0;
    cabeca.recebeu(m, p, S, dir, L);
  }
  if (!p.kick && p.action === 'none' && m.hum[p.team].some((u) => answerAsk(m, p, u, cabeca.chuta))) return;
  // Caindo do peito ou da coxa (dominio.js): vai com ela até o pé, e já pode decidir o que fazer; ou bate nela no ar.
  const cai = m.ball.y > PLAYER.bolaAlta && !(p.cedeN > 0) && !m.deadBall && !p.kick && p.action === 'none';
  if (cai && (m.bateCaindo(p) || p.aiT > 0 || !m.ballInReach(p))) return m.vaiDebaixo(p, dt);
  afterDribble(m, p, dir);
  // Marcador chegando para o bote: não espera a próxima decisão (o bote em cima
  // de quem só conduz quase sempre ganha). O nível decide quão rápido percebe.
  if (p.aiT > 0 && p.aiExitT <= 0 && m.time - (p.aiDecAt || 0) > L.aiRecv + 0.08 && presser(m, p)) p.aiT = 0;
  if (p.aiT <= 0 && m.ballInReach(p) && !p.kick && !(p.tp && p.tp.longo && p.tp.n > AP.adiante)) { // só decide com a bola no pé (não recém-adiantada) e sem chute armado
    p.aiT = L.think; p.aiDecAt = m.time;
    p.aiShield = 0;
    if (cabeca.decide(m, p, L, S, dir, rx)) return;
  }
  if (cai) return m.vaiDebaixo(p, dt);
  // Bola fora do pé (sobrou de um drible, de um toque ruim) e ele não está indo
  // para ela: vai buscar. Sem isto ficava parado com a bola a 1,5 m, sem decidir
  // nada, até alguém tomar: uma partida já ficou dois minutos assim.
  const bx = m.ball.x - p.x, bz = m.ball.z - p.z, bd = Math.hypot(bx, bz);
  if ((p.touchCd > 0 || (bd > PLAYER.footReach && !(p.tp && p.tp.longo) && p.aiDx * bx + p.aiDz * bz < 0.85 * bd)) && !p.kick && p.action === 'none') {
    p.aiShield = 0;
    m.steerTo(p, m.ball.x + m.ball.vx * 0.15, m.ball.z + m.ball.vz * 0.15, PLAYER.sprintSpeed, dt);
    return;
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
  conduz(m, p, dt, !p.aiPerto);
}

function recebeu(m, p, S, dir, L) {
  p.aiT = Math.min(p.aiT, nearestOpponent(m, p).dist < 4 ? L.aiRecv : L.aiRecv + 0.1);
  p.aiLeu = m.rng() < AP.readAhead * senseOf(m, p.team);
  p.aiCorta = m.rng() < AP.cutIn;
  const [ox, oz] = objetivo(m, p, dir, p.x * dir);
  p.aiPasso = escolheRumo(m, p, ox, oz, false) > 8 ? (m.time < S.contra ? 2 : 3) : 1;
}

// Uma decisão com a bola no pé. true: armou alguma coisa (ou começou um drible).
function decide(m, p, L, S, dir, rx) {
  const T = p.team, gx = dir * HL, dGoal = Math.hypot(gx - p.x, p.z), { opp, dist } = nearestOpponent(m, p);
  p.aiPerto = dist < 2.6;
  if (setPiece(m, p, dGoal)) return true;
  const rival = (q) => q.team !== T && q.role !== 'GK' && !q.sentOff;

  // Finalização. Espaço à frente (ninguém num cone de 5 m) libera o chute de fora.
  // Com um defensor plantado na linha do chute, o mais comum é tentar tirar dele
  // antes (drible ou passe); chutar em cima dele é bola bloqueada.
  const space = !m.players.some((q) => rival(q) && (q.x - p.x) * dir > 0 && Math.hypot(q.x - p.x, q.z - p.z) < 5);
  // Postura (tactics.js): perdendo no fim arrisca o chute de mais longe;
  // ganhando, só chuta de perto e prefere ficar com a bola.
  const post = postureOf(m, T), R = L.shotRange * AP.shotFrom * (1 + 0.12 * post);
  // Linha fechada: um defensor perto cobre o caminho para os dois cantos.
  const covers = (q, z) => distPointSeg(q.x, q.z, p.x, p.z, gx, z) < 0.9;
  const blocked = dGoal < 32 * R && m.players.some((q) => rival(q)
    && Math.hypot(q.x - p.x, q.z - p.z) < 6 && covers(q, GHW - 0.5) && covers(q, 0.5 - GHW));
  if (((dGoal < 13 * R && Math.abs(p.z) < 13) || (dGoal < 19 * R && Math.abs(p.z) < 15 && m.rng() < (space ? AP.shotMid : AP.shotMid * 0.5))
    || (dGoal < 27 * R && Math.abs(p.z) < 14 && space && m.rng() < AP.shotFar))
    && !(blocked && m.rng() < AP.aiShotBlocked)) {
    if (!faceGoal(m, p, dGoal)) { aiShoot(m, p, dGoal, space); return true; }
    return false;
  }
  // Na ponta: perto da linha de fundo a bola vai para a área (alta, no primeiro pau,
  // rasteira ou para trás); antes disso, só apertado ou de vez em quando. Se dá
  // tempo, espera os companheiros atacarem os lugares deles.
  let segura = false;
  if (Math.abs(p.z) > 11 && rx > HL - 32) {
    const c = crossFor(m, p), hora = rx > HL - AP.crossFrom;
    if (hora && !(S.cruza > m.time)) { S.cruza = m.time + 1.8; p.aiAte = m.time + AP.crossWait; }
    if (c && c.s > AP.crossMin && (hora || dist < AP.crossPress || (rx > HL - 26 && m.rng() < AP.crossEarly))) {
      if (m.time < p.aiAte && dist > 2.2 && rx < HL - 4) { segura = true; p.aiT = 0.1; } else if (giveCross(m, p, c)) return true;
    }
  }
  // Companheiro na hora da corrida: a enfiada. Ainda armando a corrida, e com tempo,
  // segura a bola por ela.
  const r = runnerFor(m, p);
  if (r && giveThrough(m, p, r)) return true;
  if (!r && dist > 2.6 && m.players.some((q) => q.team === T && q !== p && runComing(m, q))) {
    if (!p.aiEspera) p.aiEspera = m.time;
    if (m.time - p.aiEspera < AP.passWait) { segura = true; p.aiT = 0.1; }
  }
  // Drible: com marcador no caminho, pelo catálogo (estrelas, situação, nível),
  // antes do passe — mais no ataque, quase nunca no próprio campo.
  const zone = rx < -HL / 3 ? 0 : rx < HL / 3 ? 1 : dGoal < 25 ? 3 : 2;
  const wing = Math.abs(p.z) > HW - 12 && rx > 0;
  const sit = p.feintT <= 0 ? dribbleSit(m, p, dGoal) : null;
  if (zone >= 2 && tryDribble(m, p, L, sit, zone, wing)) return true;
  if (seekSolo(m, p, dir)) return true;

  const [ox, oz] = objetivo(m, p, dir, rx);
  // Quem sabe driblar, no ataque e com o drible pronto, encara o marcador (vai para
  // cima dele para tirá-lo do lugar); os outros desviam.
  const encara = p.stars >= 3 && zone >= 2 && dist > 2 && p.skillCd <= 0 && m.time >= (p.aiSkillNext || 0);
  const livre = escolheRumo(m, p, ox, oz, encara);
  // Mais rápido que o marcador e com campo atrás dele: adianta a bola e ganha na corrida.
  if (zone > 0 && !segura && !m.deadBall && m.adiantaIA(p, p.aiTx, p.aiTz, m.time < S.contra)) {
    rumo(p, Math.cos(p.adiA), Math.sin(p.adiA)); p.aiPasso = 2;
    return true;
  }
  if (!segura || p.aiPerto) {
    // Lado cheio: vira o jogo. Senão toca quando o passe vale mais que o campo que
    // tem pela frente; quanto mais tempo com ela, mais fácil soltar. Livre e com a bola
    // recém-dominada, primeiro levanta a cabeça (sem isto ela voava de pé em pé).
    if (dist > 2.2 && crowdAt(m, p) >= AP.switchCrowd && m.rng() < AP.switchRate * senseOf(m, T) && switchPlay(m, p, S)) return true;
    const b = bestPass(m, p, post, S);
    const tem = m.time - m.ownSince, calma = m.time < S.contra ? 0 : AP.carryCalm * smoothstep(2.5, 6, dist) * Math.max(0, 1 - tem / AP.carryCalmT);
    const pede = AP.carryWorth + calma + livre * 0.4 - tem * AP.carryTire - (p.aiLeu ? AP.readBonus : 0) + Math.min(0, post) * 2 - (rx > HL - 32 ? 1.5 : 0) + (m.time < S.contra ? 0 : 2 * (1 - S.pronto));
    if (b && (dist < AP.carryNear || b.s > pede) && givePass(m, p, b)) return true;
    p.aiLeu = false;
  }
  // Do meio para trás só dribla para sair da pressão, sem passe (escape); no
  // ataque, pressionado e sem passe, tenta de novo como escape.
  if ((zone < 2 || dist < 2.5) && tryDribble(m, p, L, sit, zone, wing, dist < 2.5)) return true;
  // Pressionado no terço de defesa, sem passe nem drible: afasta para a frente.
  if (zone === 0 && dist < 2.2 && clear(m, p, dir)) return true;

  // Marcador colado por trás ou de lado e ninguém livre: protege a bola com o
  // corpo até abrir um passe (a decisão seguinte reavalia).
  p.wishX = 0; p.wishZ = 0;
  if (opp && dist < 1.6 && (opp.x - p.x) * Math.cos(p.facing) + (opp.z - p.z) * Math.sin(p.facing) < 0 && m.rng() < 0.6) {
    p.aiShield = 0.5; p.aiShieldFrom = opp;
  }
  // Campo livre: acelera, e no pique mesmo só no contra-ataque, para entrar na área ou com
  // alguém no encalço. Com o adversário fechado e sem pressa, conduz andando e espera a
  // linha abrir.
  const contra = m.time < S.contra;
  p.aiPasso = segura && livre < 9 ? 0 : (livre > 7 && (S.pronto > 0.4 || contra || rx < -10)) || (dist > 1.8 && livre > 4.5 && contra) ? (contra || dist < 4 || dGoal < 32 ? 2 : 3) : dist > 6 && (S.frente >= 8 || S.pronto < 0.6) ? 0 : 1;
  return false;
}

const DO_CAMPO = { recebeu, decide, chuta: (m, p, dGoal) => aiShoot(m, p, dGoal, false) };
export const onBall = (m, p, dt) => comBola(m, p, dt, DO_CAMPO, shapeOf(m, p.team));
