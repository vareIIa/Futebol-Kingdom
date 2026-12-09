// Goleiro com leitura: fecha o ângulo, sai no um contra um na hora certa, vai
// (ou não) na bola alta, escolhe a defesa (agarrar, espalmar, por cima, com o
// corpo, socar) e repõe rápido quando há contra-ataque. ai.js chama
// goalkeeper(); o checkPickup de carry.js chama keeperSave() quando a bola chega nele.
//
// Estado para desenho e som (campos novos do jogador):
//   p.gkMode  'set' posição · 'sweep' adiantado atrás da zaga · 'rush' saindo no
//             atacante · 'claim' indo na bola alta · 'save' indo na bola chutada ·
//             'back' recuando na cavadinha · 'hold' bola na mão
//   p.gkClaim '' | 'catch' | 'punch' (bola alta que ele decidiu buscar)
//   p.gkSave, p.gkSaveAt  última defesa ('catch' | 'parry' | 'tip' | 'body' |
//             'spill' | 'punch' | 'smother' | 'block') e o instante (m.time)
import { PITCH, PLAYER, BALL, KEEPER_AI as K } from '../config.js';
import { clamp, distPointSeg, smoothstep } from './util.js';
import { attackDir } from './sides.js';
import { postureOf, lineOf } from './tactics.js';

const HL = PITCH.halfLength, GHW = PITCH.goalHalfWidth;
const GK_BACK = 3.3; // goleiro correndo de costas para o próprio gol (m/s)

// Tempo de reação do goleiro: base, nível da IA e reflexos.
export const gkReaction = (m, p) => PLAYER.gkReaction + m.levelOf(p.team).gkReact - (m.attr(p, 'reflexes') - 0.5) * 0.1;

export function goalkeeper(m, p, dt) {
  const dir = attackDir(p.team);
  const gx = -dir * HL;
  const b = m.ball;
  if (p.gkSmotherCd > 0) p.gkSmotherCd -= dt;
  p.gkClaim = '';

  if (m.owner === p) { p.gkMode = 'hold'; distribute(m, p, dt); return; }

  // Bola desviada (cabeceio, voleio, chute de primeira): o tempo de reação recomeça.
  // Cabeceio e voleio no meio da área atrasam um pouco mais (a bola muda de rumo perto).
  if (p.seenKick !== m.kickSeq) { p.seenKick = m.kickSeq; p.threatT = m.lastHow === 'header' || m.lastHow === 'volley' ? -0.25 : 0; }
  const dBall = Math.hypot(b.x - gx, b.z) || 1;
  const toward = -b.vx * dir; // velocidade da bola em direção ao próprio gol
  let tx, tz, speed = PLAYER.jogSpeed, threat = false, mode = 'set';

  // Bola por cobertura (cavadinha) que vai no gol: recua de costas até o ponto
  // em que ela desce ao alcance das mãos, se chegar a tempo. Mergulhar não adianta.
  let lobbed = false;
  if (!m.owner && (b.y > 1.6 || b.vy > 2.5) && m.lastTouch && m.lastTouch.team !== p.team) {
    const P = m.ballPath();
    let cross = -1;
    for (let i = 0; i < P.n; i++) if (P.x[i] * dir < -HL) { cross = i; break; }
    // Só é cobertura se a bola passa por cima dele (acima do alcance na linha em
    // que ele está) ou se já passou dele. Chute forte que sobe até 2 m não é
    // cavadinha: antes ele recuava de costas nesses e não mergulhava.
    let over = b.x * dir < p.x * dir;
    for (let i = 0; i < cross && !over; i++) if (P.x[i] * dir <= p.x * dir) { over = P.y[i] > 2.5; break; }
    if (cross > 0 && over && Math.abs(P.z[cross]) < GHW + 0.3 && P.y[cross] < PITCH.goalHeight + 0.3) {
      lobbed = true;
      let k = cross - 1;
      for (let i = 1; i < cross; i++) {
        if (P.y[i] > 2.45 || P.y[i] >= P.y[i - 1]) continue; // só a bola já descendo
        const t = (i + 1) / 30 - gkReaction(m, p);
        if (Math.hypot(P.x[i] - p.x, P.z[i] - p.z) <= GK_BACK * Math.max(0, t) + PLAYER.gkReach * 0.8) { k = i; break; }
      }
      p.threatT += dt;
      // Recuar de costas para o gol é lento: é o que faz a cavadinha valer contra goleiro adiantado.
      if (p.threatT > gkReaction(m, p)) { tx = P.x[k]; tz = P.z[k]; speed = GK_BACK; }
      else { tx = p.x; tz = p.z; }
      threat = true; mode = 'back';
    }
  }

  if (!lobbed && !m.owner && toward > 7 && dBall < 40) {
    // Tempo até a bola chegar na linha do goleiro, contando que ela perde
    // velocidade (ar e grama). Sem isso ele se atirava cedo demais.
    const sp = b.speed, vxa = Math.abs(b.vx), gap = Math.abs(p.x - b.x);
    const ax = (BALL.airDrag * sp * sp + (b.y < 0.2 ? BALL.rollDecel : 0)) * (vxa / sp);
    const disc = vxa * vxa - 2 * ax * gap;
    const t = (p.x - b.x) / b.vx > 0 && disc > 0 ? (vxa - Math.sqrt(disc)) / ax : -1;
    if (t > 0 && t < 1.6) {
      threat = true; mode = 'save';
      p.threatT += dt;
      if (p.threatT > gkReaction(m, p)) {
        tx = p.x; tz = clamp(b.z + (b.vz / b.vx) * (p.x - b.x), -GHW - 1, GHW + 1);
        speed = PLAYER.gkSpeed;
        // Só mergulha em chute do adversário que vai no gol (em cruzamento e bola
        // para fora ele ficava no chão com o gol aberto). Bola no corpo: não
        // mergulha, defende de pé (keeperSave escolhe agarrar ou rebater).
        const zGoal = b.z + b.vz * ((gx - b.x) / b.vx);
        const shot = m.lastTouch && m.lastTouch.team !== p.team && Math.abs(zGoal) < GHW + 1;
        // Mergulha quando a bola chega antes de o mergulho acabar: com 0,55 s ele
        // caía antes de o chute de longe (que perde velocidade) chegar.
        if (shot && Math.abs(tz - p.z) > 1.0 + 0.2 * m.attr(p, 'reach') && t < PLAYER.diveTime * 0.9) {
          m.startDive(p, tz, t, Math.max(0.2, b.y + b.vy * t - 4.9 * t * t));
          p.gkMode = 'save';
          return;
        }
      }
    }
  }
  if (!threat) p.threatT = 0;

  // Bola alta: sai para agarrar ou socar, se chega a tempo; senão fica.
  if (tx === undefined) {
    let c = claimHigh(m, p, dir);
    // Saiu, vai até o fim: se a previsão oscila no caminho, segue o último ponto
    // por um instante em vez de voltar para o gol no meio da saída.
    if (c) { p.gkClaimX = c.x; p.gkClaimZ = c.z; p.gkClaimKind = c.kind; p.gkClaimUntil = m.time + 0.35; }
    else if (!m.owner && m.time < (p.gkClaimUntil || 0) && b.y > 0.9) c = { x: p.gkClaimX, z: p.gkClaimZ, kind: p.gkClaimKind };
    if (c) { tx = c.x; tz = c.z; speed = PLAYER.sprintSpeed; p.gkClaim = c.kind; mode = 'claim'; }
  }

  // Um contra um: atacante sozinho vindo para o gol.
  if (tx === undefined) {
    const r = oneOnOne(m, p, dir, gx);
    if (r === 'done') { p.gkMode = 'rush'; return; }
    if (r) { tx = r.x; tz = r.z; speed = r.speed; mode = 'rush'; }
  }

  if (tx === undefined) {
    const ballInBox = (b.x * dir) < -HL + PITCH.boxDepth && Math.abs(b.z) < PITCH.boxHalfWidth;
    if (!m.owner && ballInBox && b.speed < 9 && b.y < 1.5) {
      // Bola solta na área: sai nela, no ponto onde a alcança.
      const t = m.intercept(p);
      tx = t.x; tz = t.z; speed = PLAYER.sprintSpeed; mode = 'sweep';
    } else {
      const a = anglePosition(m, p, dir, gx, dt);
      tx = a.x; tz = a.z; mode = a.sweep ? 'sweep' : 'set';
      if (Math.hypot(tx - p.x, tz - p.z) > 4) speed = PLAYER.sprintSpeed;
    }
  }
  tx = clamp(tx, -HL + 0.6, HL - 0.6);
  p.gkMode = mode;

  const d = Math.hypot(tx - p.x, tz - p.z);
  if (d > 0.1) {
    // O goleiro anda de lado: move sem virar o corpo.
    const f = p.facing;
    m.steerTo(p, tx, tz, speed, dt);
    p.facing = f;
  } else {
    m.steer(p, 0, 0, 0, dt);
  }
  m.face(p, b.x, b.z, dt);
}

// ---------- posição: fechar o ângulo ----------
// Na bissetriz do ângulo que a bola enxerga entre as traves, a uma distância da
// linha que cresce com a distância da bola e o perigo, até um teto (a cavadinha
// pune o goleiro adiantado). Bola longe: adianta atrás da zaga (líbero). Bola
// na linha de fundo (ângulo fechado): fica colado no poste.
function anglePosition(m, p, dir, gx, dt) {
  const b = m.ball;
  const pos = m.attr(p, 'positioning');
  const dBall = Math.hypot(b.x - gx, b.z) || 1;
  const ax = gx - b.x, a1z = -GHW - b.z, a2z = GHW - b.z;
  const l1 = Math.hypot(ax, a1z) || 1, l2 = Math.hypot(ax, a2z) || 1;
  const ux = ax / l1 + ax / l2, uz = a1z / l1 + a2z / l2;
  const ang = Math.acos(clamp((ax * ax + a1z * a2z) / (l1 * l2), -1, 1)); // ângulo do gol visto da bola
  const opp = m.owner && m.owner.team !== p.team ? m.owner : null;
  const danger = opp && dBall < 28 ? 1 : 0.4;
  let off = clamp(dBall * (0.1 + 0.035 * danger), K.gkAngleMin, K.gkAngleMax) * clamp(ang / 0.45, 0.35, 1);
  // Líbero: a distância vem da linha da zaga (nunca colado nela, para não ser encoberto).
  const room = HL + lineOf(m, p.team) - 9;
  const sweep = clamp(Math.min(K.gkSweepMax * (0.75 + 0.5 * pos), room), off, K.gkSweepMax + 2);
  const w = smoothstep(30, 48, dBall);
  off += (sweep - off) * w;
  const x = gx + dir * off;
  let z = Math.abs(ux) > 0.05 ? b.z + uz * ((x - b.x) / ux) : b.z;
  const zMax = GHW - 0.3 + 0.3 * Math.max(0, off - 2);
  z = clamp(z, -zMax, zMax);
  // Erro de posição: uma deriva lenta, maior para quem se posiciona mal.
  if ((p.gkErrT = (p.gkErrT || 0) - dt) <= 0) {
    p.gkErrT = 1.2;
    p.gkErrTo = (m.rng() - 0.5) * 2 * Math.max(0, 0.75 - pos) * 1.1;
  }
  p.gkErr = (p.gkErr || 0) + clamp((p.gkErrTo || 0) - (p.gkErr || 0), -0.5 * dt, 0.5 * dt);
  return { x, z: z + p.gkErr, sweep: w > 0.5 };
}

// ---------- bola alta ----------
// Primeiro ponto em que a bola desce ao alcance das mãos (saltando). Se cai na
// zona dele (mais funda para quem sai bem) e ele chega com folga, vai: agarra
// com pouca gente em volta, soca no meio da disputa ou chegando no limite.
function claimHigh(m, p, dir) {
  const b = m.ball;
  if (m.owner || !(b.y > 0.5 || b.vy > 1) || !m.lastTouch || m.lastTouch.team === p.team) return null;
  const P = m.ballPath();
  // Bola que vai no gol não é cruzamento: aí vale a defesa na linha.
  for (let i = 0; i < P.n; i++) if (P.x[i] * dir < -HL) { if (Math.abs(P.z[i]) < GHW + 0.5) return null; break; }
  const rush = m.attr(p, 'rushing'), reach = m.attr(p, 'reach');
  const depth = K.gkClaimDepth + (rush - 0.5) * 5 + (reach - 0.5) * 2;
  const wide = 9.5 + (rush - 0.5) * 4;
  const top = 2.5 + (reach - 0.5) * 0.3;
  const react = gkReaction(m, p) * 0.6;
  for (let i = 1; i < P.n; i++) {
    // Só a bola já descendo (logo depois do cruzamento ela ainda está baixa e
    // subindo, perto de quem cruzou) e ainda acima da cintura.
    if (P.y[i] > top || P.y[i] >= P.y[i - 1]) continue;
    if (P.y[i] < 0.9) return null; // cai antes de chegar na zona dele
    const rx = P.x[i] * dir;
    if (rx <= -HL) return null;
    if (!(rx < -HL + depth && Math.abs(P.z[i]) < wide)) continue; // ainda fora da zona
    const t = (i + 1) / 30;
    const slack = t - react - Math.max(0, Math.hypot(P.x[i] - p.x, P.z[i] - p.z) - 0.6) / PLAYER.sprintSpeed;
    if (slack < 0) continue; // ali não chega; mais perto do gol, talvez
    let crowd = 0;
    for (const q of m.players) {
      if (q.team !== p.team && q.role !== 'GK' && !q.sentOff && Math.hypot(q.x - P.x[i], q.z - P.z[i]) < 2.5) crowd++;
    }
    const hand = m.attr(p, 'handling');
    const punch = crowd >= K.gkPunchCrowd || (crowd >= 1 && (hand < 0.42 || slack < 0.12));
    return { x: P.x[i], z: P.z[i], kind: punch ? 'punch' : 'catch' };
  }
  return null;
}

// ---------- um contra um ----------
// Atacante com a bola, sozinho (ninguém do time em cima nem no caminho), vindo
// para o gol. O goleiro avança fechando o ângulo e, quando a bola se adianta do
// pé dele, sai nela para abafar; colado, divide. Com defensor chegando, fica.
function oneOnOne(m, p, dir, gx) {
  const o = m.owner, b = m.ball;
  if (!o || o.team === p.team || o.role === 'GK') return null;
  const dGoal = Math.hypot(o.x - gx, o.z) || 1;
  const rush = m.attr(p, 'rushing');
  if (dGoal > K.gkRushDist * (0.85 + 0.3 * rush) || Math.abs(o.z) > PITCH.boxHalfWidth + 3) return null;
  const tow = (o.vx * (gx - o.x) + o.vz * -o.z) / dGoal; // velocidade dele em direção ao gol
  if (tow < 1 && dGoal > 13) return null;
  if (defenderComing(m, p, o, dir, gx)) return null;
  if (m.inOwnBox(p) && trySmother(m, p, o, dir)) return 'done';
  // Bola adiantada do pé: onde ela vai estar quando o goleiro chegar, se ele chegar antes.
  const db = Math.hypot(b.x - o.x, b.z - o.z), bs = b.speed;
  if (db > 0.7 && bs > 0.5) {
    const ux = b.vx / bs, uz = b.vz / bs, stop = bs / BALL.dribbleDecel;
    for (let t = 0.05; t < 1.2; t += 0.05) {
      const tt = Math.min(t, stop), s = bs * tt - 0.5 * BALL.dribbleDecel * tt * tt;
      const x = b.x + ux * s, z = b.z + uz * s;
      if (x * dir < -HL + 0.5) break;
      const tk = Math.max(0, Math.hypot(x - p.x, z - p.z) - K.gkSmotherReach * 0.8) / PLAYER.sprintSpeed + 0.1;
      const ta = Math.max(0, Math.hypot(x - o.x, z - o.z) - PLAYER.touchReach) / Math.max(4, o.speed);
      if (tk <= t && tk < ta - 0.05 + (rush - 0.5) * 0.15) return { x, z, speed: PLAYER.sprintSpeed };
    }
  }
  // Avança na linha bola–gol, encurtando o ângulo conforme ele se aproxima.
  const ux = (o.x - gx) / dGoal, uz = o.z / dGoal;
  const r = Math.max(K.gkAngleMin, Math.min(dGoal * (0.28 + 0.12 * rush), dGoal - 2.5));
  return { x: gx + ux * r, z: uz * r, speed: PLAYER.sprintSpeed * (0.8 + 0.3 * rush) };
}

// Alguém do time em cima do atacante, ou entre ele e o gol, chegando.
function defenderComing(m, p, o, dir, gx) {
  for (const q of m.players) {
    if (q.team !== p.team || q === p || q.role === 'GK' || q.sentOff) continue;
    if (q.action === 'stun' || q.action === 'recover') continue;
    const d = Math.hypot(q.x - o.x, q.z - o.z);
    if (d < 2.6) return true;
    if ((q.x - o.x) * dir < 0.5 && d < 9 && distPointSeg(q.x, q.z, o.x, o.z, gx, 0) < 2.5) return true;
  }
  return false;
}

// Abafa: goleiro chega na bola do atacante. Bola longe do pé: fica com ela.
// Colada: divide (a bola espirra para longe do gol) ou chega tarde (fica no
// chão, às vezes derruba: pênalti). No meio de um drible, é driblado.
function trySmother(m, p, o, dir) {
  if (p.gkSmotherCd > 0 || p.busy) return false;
  const b = m.ball;
  if (b.y > 0.7) return false;
  const reach = K.gkSmotherReach * (0.9 + 0.2 * m.attr(p, 'reach'));
  if (Math.hypot(b.x - p.x, b.z - p.z) > reach) return false;
  p.gkSmotherCd = 0.8;
  const dO = Math.hypot(b.x - o.x, b.z - o.z);
  const side = Math.sign(b.z - p.z) || 1;
  p.diveDir = side;
  const down = (t) => { p.action = 'recover'; p.actionT = t; p.downT = t; };
  if ((m.protectT > 0 && o.action === 'skill') || o.feintT > 0) {
    down(0.6);
    m.events.push({ type: 'beaten', team: o.team, id: p.id, kind: 'smother' });
    return true;
  }
  const exposed = clamp((dO - 0.35) / 0.5, 0, 1);
  const pWin = clamp(0.1 + 0.6 * exposed + (m.attr(p, 'rushing') - 0.5) * 0.4, 0.05, 0.9);
  const r = m.rng();
  if (r < pWin) {
    m.setOwner(p); m.protectT = 0.5;
    down(0.45);
    p.gkSave = 'smother'; p.gkSaveAt = m.time;
    m.events.push({ type: 'save', team: p.team, id: p.id, how: 'smother' });
  } else if (r < pWin + (1 - pWin) * 0.6) {
    m.owner = null; m.passTarget = null; m.offside = null;
    const ux = dir, uz = side * (0.8 + m.rng()), l = Math.hypot(ux, uz), v = 4 + m.rng() * 4;
    b.vx = ux / l * v; b.vz = uz / l * v; b.vy = 0.8 + m.rng() * 1.5;
    m.touch(p, 0.35);
    down(0.5);
    p.gkSave = 'block'; p.gkSaveAt = m.time;
    m.events.push({ type: 'save', team: p.team, id: p.id, how: 'block' });
  } else if (dO < 0.9 && m.rng() < 0.3) {
    m.foul(p, o, 'late');
  } else {
    down(0.6);
    m.events.push({ type: 'beaten', team: o.team, id: p.id, kind: 'smother' });
  }
  return true;
}

// ---------- a bola chega no goleiro (checkPickup) ----------
// d: distância da bola ao goleiro; reach: alcance dele neste lance.
// A dificuldade cresce com a força da bola, o quanto ele se estica, a altura e
// gente em volta; a mão boa segura mais. Sem segurar: bola alta indo no gol vai
// por cima, no corpo rebate, fraca escapa da mão, forte é espalmada para o lado.
export function keeperSave(m, p, rel, d, reach) {
  const b = m.ball, dir = attackDir(p.team);
  if (p.gkClaim === 'punch' && b.y > 1.3) { punch(m, p, dir); return; }
  const hand = m.attr(p, 'handling'), refl = m.attr(p, 'reflexes');
  const diving = p.action === 'dive';
  const stretch = clamp(d / Math.max(0.3, reach), 0, 1);
  const fast = clamp((rel - 14) / 18, 0, 1.4);
  let crowd = 0;
  for (const q of m.players) if (q.team !== p.team && !q.sentOff && Math.hypot(q.x - p.x, q.z - p.z) < 1.8) crowd++;
  let diff = fast * (0.6 + 0.7 * stretch) + (diving ? 0.12 : 0) + Math.max(0, b.y - 1.8) * 0.4 + crowd * 0.1;
  diff *= 1.3 - 0.6 * hand;
  const save = (how) => { p.gkSave = how; p.gkSaveAt = m.time; };
  // Bola forte no limite do alcance passa pela ponta dos dedos: sem isso todo
  // chute que ele alcançava virava defesa e os gols caíam abaixo de 2 por partida.
  // Só vale para bola que vai no gol (a que ia para fora ele deixa sair).
  const gl = -dir * HL, tg = (gl - b.x) / (b.vx || 1e-6);
  const onTarget = tg > 0 && tg < 1 && Math.abs(b.z + b.vz * tg) < GHW && b.y + b.vy * tg - 4.9 * tg * tg < PITCH.goalHeight;
  // Medido de lado (distância da linha da bola até ele): a bola chega de frente,
  // então a distância no toque é sempre perto do alcance, até a que vem no corpo.
  const sp = Math.hypot(b.vx, b.vz) || 1;
  const lat = clamp(Math.abs(b.vx * (p.z - b.z) - b.vz * (p.x - b.x)) / sp / Math.max(0.3, reach), 0, 1);
  // Reflexo e alcance fora do teto: o bom goleiro ainda pega mais no canto.
  const beat = onTarget ? clamp(K.gkBeat * fast * lat * lat, 0, 0.65) * (1.4 - 0.4 * refl - 0.4 * m.attr(p, 'reach')) : 0;
  if (rel > 14 && beat > 0 && m.rng() < beat) { m.noPickupId = p.id; m.noPickupT = 0.3; return; }
  if (rel < 10 || m.rng() < clamp(1.05 - diff, 0.04, 0.99)) {
    if (rel > 12) m.events.push({ type: 'save', team: p.team, id: p.id, how: 'catch' });
    save('catch');
    m.setOwner(p);
    return;
  }
  const toGoal = b.vx * dir < 0;
  let how;
  if (toGoal && b.y > 2.0) how = 'tip';
  else if (!diving && d < 0.6 * reach && b.y < 1.6) how = 'body';
  else if (fast < 0.4) how = 'spill';
  else how = 'parry';
  if (how === 'tip') {
    // Por cima do travessão: a bola perde a força para o gol e sobe o bastante.
    const vx = b.vx * 0.5, t = Math.abs(-dir * HL - b.x) / Math.max(1, Math.abs(vx)) * 1.15;
    b.vx = vx; b.vz *= 0.6;
    b.vy = clamp((PITCH.goalHeight + 0.35 - b.y + 0.5 * BALL.gravity * t * t) / Math.max(t, 0.05), 3, 11);
  } else if (how === 'body') {
    b.vx = -b.vx * (0.2 + 0.15 * m.rng()); b.vz = b.vz * 0.3 + (m.rng() - 0.5) * 5; b.vy = 0.5 + m.rng() * 2;
  } else if (how === 'spill') {
    b.vx = -b.vx * 0.12; b.vz = b.vz * 0.2 + (m.rng() - 0.5) * 3; b.vy = 1 + m.rng() * 1.5;
  } else {
    // Espalmada: quem tem boa mão e reflexo manda para o lado, longe da frente
    // do gol; o mediano e o fraco devolvem na área (o rebote é parte do jogo:
    // espalmar sempre para longe derrubava os gols).
    const side = diving ? p.diveDir : Math.sign(b.z) || (m.rng() < 0.5 ? -1 : 1);
    const q = clamp(0.5 * hand + 0.5 * refl, 0, 1);
    b.vz = side * (2 + 12 * q * q + m.rng() * 3);
    b.vx = -b.vx * (0.15 + 0.35 * (1 - q) * m.rng());
    b.vy = 1.5 + m.rng() * 3;
  }
  save(how);
  m.touch(p, 0.4);
  m.events.push({ type: 'save', team: p.team, id: p.id, how });
}

// Soco: para longe do gol e para o lado de onde a bola está.
function punch(m, p, dir) {
  const b = m.ball;
  const side = Math.sign(b.z) || (m.rng() < 0.5 ? -1 : 1);
  const ux = dir, uz = side * (0.4 + 0.6 * m.rng()), l = Math.hypot(ux, uz);
  const v = (10 + 7 * m.rng()) * (0.85 + 0.3 * m.attr(p, 'reach'));
  b.vx = ux / l * v; b.vz = uz / l * v; b.vy = 4 + 3 * m.rng();
  m.touch(p, 0.4);
  m.crossAim = null;
  p.gkSave = 'punch'; p.gkSaveAt = m.time;
  m.events.push({ type: 'punch', team: p.team, id: p.id });
}

// ---------- reposição ----------
// Com a bola na mão: depois de um instante, se há companheiro livre para puxar o
// contra-ataque (adversários que ficaram para trás), solta logo — lança com a
// mão perto, chuta longe. Senão espera, e repõe curto para quem abriu (saída de
// bola) ou lança. Ganhando no fim, segura; perdendo, tem pressa.
function distribute(m, p, dt) {
  const dir = attackDir(p.team);
  p.holdT += dt;
  m.steer(p, 0, 0, 0, dt);
  p.facing = dir === 1 ? 0 : Math.PI;
  if (p.kick || p.busy) return;
  const post = postureOf(m, p.team);
  const wait = post < -0.2 ? K.gkWait + (K.gkHoldMax - K.gkWait) * Math.min(1, -post)
    : post > 0.3 ? K.gkQuickThink + 0.15 : K.gkWait;
  const inHands = m.deadBall !== 'goalkick';
  if (p.holdT < K.gkQuickThink) return;
  if (inHands && post > -0.2 && p.holdT < wait) {
    const c = counterTarget(m, p, dir);
    if (c) release(m, p, c, true);
    return;
  }
  if (p.holdT < wait) return;
  release(m, p, buildTarget(m, p, dir), false);
}

function release(m, p, mate, quick) {
  const d = Math.hypot(mate.x - p.x, mate.z - p.z);
  const how = d < K.gkThrowMax ? 'throw' : 'kick';
  if (how === 'throw') m.passTo(p, mate); else m.lobTo(p, mate);
  if (p.kick) m.events.push({ type: 'gkRelease', team: p.team, id: p.id, to: mate.id, how, quick });
}

// Companheiro livre para o contra-ataque: ninguém perto dele, linha do passe
// limpa (no lançamento com a mão) e adversários que ficaram para trás da bola.
function counterTarget(m, p, dir) {
  let best = null, bs = -Infinity;
  const px = p.x * dir;
  for (const mate of m.players) {
    if (mate.team !== p.team || mate === p || mate.sentOff || mate.busy) continue;
    const d = Math.hypot(mate.x - p.x, mate.z - p.z);
    if (d < 12 || d > 55) continue;
    const mx = mate.x * dir;
    if (mx > m.offLine[p.team] - 0.5) continue;
    let near = Infinity, lane = Infinity, behind = 0;
    for (const q of m.players) {
      if (q.team === p.team || q.sentOff) continue;
      near = Math.min(near, Math.hypot(q.x - mate.x, q.z - mate.z));
      if (d < K.gkThrowMax) lane = Math.min(lane, distPointSeg(q.x, q.z, p.x, p.z, mate.x, mate.z));
      if (q.role !== 'GK' && q.x * dir < mx) behind++;
    }
    if (near < 6 || lane < 3.5 || (behind < 4 && mx < -12)) continue;
    const s = (mx - px) * 0.05 + behind * 0.5 + Math.min(near, 12) * 0.15;
    if (s > bs) { bs = s; best = mate; }
  }
  return best;
}

// Reposição normal: para quem está no meio, uns 25 m à frente — na saída de
// bola é o meia que veio buscar (tactics.js). Dois testes que escolhiam o mais
// livre (com a mão para o zagueiro aberto, ou o chutão lá para a frente)
// derrubaram os gols de 3,5 para 1,4 a 1,9 por partida: o jogo ficava sem a
// bola disputada no meio, que é de onde saem os contra-ataques.
function buildTarget(m, p, dir) {
  return m.nearestOutfield(p.team, p.x + dir * 25, 0, null);
}
