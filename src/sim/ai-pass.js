// As opções de quem tem a bola: linha de passe, passe curto e forte, inversão,
// enfiada na hora da corrida, cruzamento (alto, no primeiro pau, rasteiro) e passe
// para trás na linha de fundo. Quem escolhe entre elas, e com o chute, o drible e a
// condução, é ai-ball.js.
import { Math } from '../core/mat.js';
import { AI_PLAY as AP, SOLO } from '../config.js';
import { HL, HW } from './campo.js';
import { angleDiff, clamp, distPointSeg, smoothstep } from './util.js';
import { attackDir } from './sides.js';
import { postureOf, senseOf } from './tactics.js';
import { shapeOf } from './tactics-attack.js';
import { runReady } from './ai-runs.js';

const PASS_U = [0.3, 0.6, 1];
// Velocidade média da bola (m/s): passe normal e forte rasteiro. FOLGA: quanto a
// folga pedida cresce por metro ao longo da linha (na bola mais rápida, menos).
const NORMAL = 12, FORTE = 17, FOLGA = { [NORMAL]: 0.35, [FORTE]: 0.22 };

// Linha do passe de p para mate: open = folga até o adversário mais perto dela
// (m); race = quanto a bola chega antes de quem a cortaria (s, negativo: perde).
export function laneTo(m, p, mate, v = NORMAL) {
  const t = Math.min(1.6, Math.hypot(mate.x - p.x, mate.z - p.z) / v) * 0.7, mx = mate.x + mate.vx * t, mz = mate.z + mate.vz * t;
  const d = Math.hypot(mx - p.x, mz - p.z) || 0.01;
  let open = Infinity, race = Infinity;
  for (const q of m.players) {
    if (q.team === p.team || q.sentOff) continue;
    // O jogador humano domina de mais longe e corta sem tempo de reação: a
    // linha perto dele precisa de mais folga (o nível decide quanto a IA sabe disso).
    const hq = q.hum ? AP.aiHumanReach * senseOf(m, p.team) : 0;
    // Folga pedida ao longo da linha: perto de quem passa a bola passa antes de
    // o marcador reagir, então só bloqueia quem está na frente, quase na linha.
    const along = ((q.x - p.x) * (mx - p.x) + (q.z - p.z) * (mz - p.z)) / d;
    const need = clamp(0.6 + along * FOLGA[v], 0.6, 2.5);
    open = Math.min(open, distPointSeg(q.x, q.z, p.x, p.z, mx, mz) - hq + (2.5 - need));
    // Corrida até a linha do passe: em cada ponto dela, quem chega antes da
    // bola (mais o armar do passe), já contando o embalo dele, corta; no fim, chega no recebedor junto com a
    // bola (a passada até o pé conta).
    for (const u of PASS_U) {
      const x = p.x + (mx - p.x) * u, z = p.z + (mz - p.z) * u;
      const tq = Math.max(0, Math.hypot(q.x + q.vx * 0.15 - x, q.z + q.vz * 0.15 - z) - (u < 1 ? 0.9 : 1.3) - hq) / 7.5 + (hq ? 0 : 0.12);
      race = Math.min(race, tq - (u * d / v + 0.1));
    }
  }
  return { open, race };
}

// O passe que ele está armando ainda vale? (enquanto se vira para o alvo a linha pode fechar)
export function aindaDa(m, p, mate) {
  if (!mate) return true;
  const L = laneTo(m, p, mate);
  return L.open > 1.7 && L.race > -0.55;
}

export const nearOpp = (m, T, x, z, max = 9) => {
  let d = max;
  for (const q of m.players) if (q.team !== T && !q.sentOff && q.role !== 'GK') d = Math.min(d, Math.hypot(q.x - x, q.z - z));
  return d;
};

// Quanto o jogador da carreira está esquecido (1 em idleFull s sem tocar, até 2).
const forgotten = (m, u) => clamp((m.soloIdle(u) - SOLO.idleFrom) / (SOLO.idleFull - SOLO.idleFrom), 0, 2) * (1 - m.soloAway(u));

// Os companheiros procuram o jogador da carreira esquecido: passe para qualquer
// lado se a linha está livre; esquecido de vez, também a bola pelo alto. true: foi.
export const seekSolo = (m, p, dir) => m.hum[p.team].some((u) => u.lock && u.controlled && procura(m, p, dir, u.controlled, forgotten(m, u)));

function procura(m, p, dir, h, fg) {
  if (!fg || m.rng() >= SOLO.idleRate * fg || h.x * dir > m.offLine[p.team]) return false;
  const d = Math.hypot(h.x - p.x, h.z - p.z), L = laneTo(m, p, h);
  if (d > 4 && d < 36 && L.open > 2.5 - 0.6 * fg && L.race > -0.1 - 0.25 * fg) { m.passTo(p, h); return true; }
  if (fg < 1 || d < 16 || d > 48) return false;
  for (const q of m.players) if (q.team !== p.team && !q.sentOff && Math.hypot(q.x - h.x, q.z - h.z) < 4.5 - fg) return false;
  m.lobTo(p, h);
  return true;
}

// O melhor passe ao pé: { mate, s, forte } ou null. post: postura do time
// (tactics.js); ganhando no fim aceita tocar mais para trás. S: o desenho do time.
export function bestPass(m, p, post = 0, S = null) {
  const T = p.team, dir = attackDir(T), px = p.x * dir, sense = senseOf(m, T);
  const contra = S && m.time < S.contra, calmo = S && S.frente >= 8, fecho = S ? crowdAt(m, p) : 0;
  // Sem pressa enquanto os da frente não chegaram: o passe para a frente vale menos.
  const frente = AP.passForward * (contra ? 1.25 : (calmo ? 0.7 : 1) * (S ? 0.5 + 0.5 * S.pronto : 1)), atras = -15 + Math.min(0, post) * 12 - (calmo ? 5 : 0);
  // Quem tem visão acha o passe longo e escolhe o melhor; quem não tem, o primeiro que vê.
  const dono = nearOpp(m, T, p.x, p.z), longe = 30 + 24 * m.attr(p, 'vision'), acaso = 1.4 * m.nota(p, 'enxerga');
  let best = null;
  for (const mate of m.players) {
    if (mate.team !== T || mate === p || mate.role === 'GK' || mate.sentOff) continue;
    const d = Math.hypot(mate.x - p.x, mate.z - p.z);
    if (d < 5.5 || d > longe) continue;
    const mx = mate.x * dir, forward = mx - px;
    if (forward < atras || mx > m.offLine[T] + 0.3) continue; // (impedido)
    // Carreira de jogador: quem está há muito sem tocar na bola é procurado.
    const solo = mate.hum && mate.hum.lock ? mate.hum : null, fg = solo ? forgotten(m, solo) : 0, gone = solo ? m.soloAway(solo) : 0;
    if (gone >= 1) continue;
    // Recebedor que o adversário alcança antes da bola: a bola chega com o
    // marcador em cima (quem lê o jogo evita; o nível pesa a leitura).
    const lim = -0.5 + 0.4 * sense, folga = 2.5 - 0.4 * fg;
    let L = d <= 34 ? laneTo(m, p, mate) : null, forte = false;
    if (!L || L.open < folga || L.race < lim || d > AP.drivenFrom) {
      const F = d > 10 ? laneTo(m, p, mate, FORTE) : null;
      if (F && F.open >= folga && F.race >= lim && (!L || F.race > L.race)) { L = F; forte = true; }
    }
    if (!L || L.open < folga || L.race < lim) continue;
    let s = Math.min(L.open, 8) + forward * frente + m.rng() * acaso + Math.min(0, L.race) * 4 * sense + fg * SOLO.idleBonus - gone * 5;
    // Às costas dele: ou se vira antes, ou sai de calcanhar. Apertado, aceita mais.
    s -= (dono < 2.5 ? 0.5 : 1) * AP.passTurn * smoothstep(1.2, 2.5, Math.abs(angleDiff(p.facing, Math.atan2(mate.z - p.z, mate.x - p.x))));
    // Quem pede a bola (tabela, desmarque) tem preferência.
    if ((mate.call || mate.runT > 0) && L.open > 3) s += 1.5;
    if (mate.runT > 0 && mate.runKind === 'tabela') s += AP.tabBack;
    // Perto da área: quem está de frente para o gol, em posição de chutar.
    if (Math.abs(mate.z) < 13 && Math.hypot(HL - mx, mate.z) < 23) s += AP.passShot;
    if (S) {
      // Passe que deixa adversário para trás; e para quem tem espaço para seguir.
      let passa = 0;
      if (forward > 3) for (const q of m.players) if (q.team !== T && q.role !== 'GK' && !q.sentOff && q.x * dir > px + 1 && q.x * dir < mx) passa++;
      s += Math.min(passa, 5) * AP.passLine * sense + (nearOpp(m, T, mate.x, mate.z) - 4) * 0.15;
      // Lado cheio: sai dele. Quem acabou de tocar não recebe de volta à toa.
      if (fecho > 3 && Math.abs(mate.z) < Math.abs(p.z) - 6) s += (fecho - 3) * AP.passOut;
      if (S.veio === mate.id && m.time - S.veioEm < 2.2 && !(mate.runT > 0) && forward < 4) s -= AP.passBack;
    }
    if (!best || s > best.s) best = { mate, s, forte };
  }
  return best;
}

// De primeira: a bola ainda vem e ele já sabe para quem tocar. Decide uma vez por bola, quando
// ela está para chegar: com alguém em cima, muitas vezes; livre, de vez em quando.
export function dePrimeira(m, p) {
  if (p.primSeq !== m.kickSeq) {
    p.primMate = null;
    if (p.rcvN < 0 || p.rcvN > 14 || p.kick) return;
    p.primSeq = m.kickSeq;
    const aperto = nearOpp(m, p.team, p.x, p.z, 6) < 2.8;
    const tabela = m.lastTouch && m.lastTouch.runT > 0 && m.lastTouch.tabCom === p.id;
    if (m.rng() > (aperto || tabela ? AP.primTight : AP.primFree) * (0.5 + m.attr(p, 'passing'))) return;
    const b = bestPass(m, p, postureOf(m, p.team), shapeOf(m, p.team));
    if (!b || b.forte || b.s < AP.primWorth - (aperto ? 1 : 0)) return;
    const dx = b.mate.x - p.x, dz = b.mate.z - p.z;
    if (Math.hypot(dx, dz) > 18 || Math.abs(angleDiff(p.facing, Math.atan2(dz, dx))) > 1.45) return;
    p.primMate = b.mate; p.primErr = m.passError(p);
  }
  const q = p.primMate;
  if (q && m.armaPrimeira(p, 'pass', (ox, oz) => m.groundTo(p, q, ox, oz, m.arriveFn(0, false), p.primErr), q) !== 'espera') p.primMate = null;
}

// Adversários em volta da bola, no lado dela.
export function crowdAt(m, p) {
  let n = 0;
  for (const q of m.players) if (q.team !== p.team && q.role !== 'GK' && !q.sentOff && Math.hypot(q.x - p.x, q.z - p.z) < 16) n++;
  return n;
}

// Dá o passe escolhido por bestPass.
export function givePass(m, p, b) {
  m.passTo(p, b.mate, { driven: b.forte });
  if (p.kick && b.forte) p.kickVariant = 'driven';
  return !!p.kick;
}

// Inversão: o lado da bola está cheio e há alguém sozinho do outro. Forte por
// baixo se a linha está limpa, senão lançamento. true: saiu.
export function switchPlay(m, p, S) {
  if (m.time - S.invAt < AP.switchCd && m.time >= S.invAt) return false;
  const T = p.team, dir = attackDir(T), px = p.x * dir;
  let best = null, bs = 0;
  for (const q of m.players) {
    if (q.team !== T || q === p || q.role === 'GK' || m.absent(q) || q.busy) continue;
    const dz = Math.abs(q.z - p.z), d = Math.hypot(q.x - p.x, q.z - p.z), fx = (q.x - p.x) * dir;
    if (dz < AP.switchMin || d > 56 || fx < -12 || q.x * dir > m.offLine[T] + 0.2) continue;
    const livre = nearOpp(m, T, q.x, q.z, 16);
    if (livre < AP.switchFree) continue;
    const s = livre + fx * 0.12 - d * 0.05 + (px < -20 ? -3 : 0);
    if (s > bs) { bs = s; best = q; }
  }
  if (!best) return false;
  const d = Math.hypot(best.x - p.x, best.z - p.z), F = d < 40 ? laneTo(m, p, best, FORTE) : null;
  if (F && F.open > 2.5 && F.race > 0) givePass(m, p, { mate: best, forte: true });
  else if (d > 24) m.lobTo(p, best);
  if (!p.kick) return false;
  S.invAt = m.time;
  return true;
}

// Companheiro na hora da corrida, com vantagem no ponto do passe em profundidade:
// { mate, como } ('chao', 'forte' ou 'alto') ou null.
export function runnerFor(m, p) {
  const dir = attackDir(p.team);
  let best = null, bs = AP.throughMargin;
  for (const q of m.players) {
    if (q.team !== p.team || q === p || !runReady(m, q)) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < 5 || d > 44) continue;
    const pt = m.throughPoint(p, q, m.ball.x, m.ball.z);
    if (!pt || (pt.x - q.x) * dir < 1) continue;
    let como = d > 24 ? 'forte' : 'chao', g = pt.margin;
    if (g < AP.throughMargin && d > 16) {
      // Linha fechada por baixo: por cima da defesa, se há campo atrás dela.
      const x = q.x + q.vx * 1.5, z = q.z + q.vz * 1.2;
      if (x * dir < HL - 11 && Math.abs(z) < HW - 2 && nearOpp(m, p.team, x, z) > AP.throughOver) { como = 'alto'; g = 0.25; }
    }
    if (g > bs) { bs = g; best = { mate: q, como }; }
  }
  return best;
}

export function giveThrough(m, p, r) {
  const q = r.mate;
  if (r.como === 'alto') m.queueKick(p, 'lob', (ox, oz) => m.lobToPoint(p, ox, oz, q.x + q.vx * 1.4, q.z + q.vz * 1.1, 36), q, { alto: true });
  else m.throughTo(p, q, { driven: r.como === 'forte' });
  if (!p.kick) return false;
  if (r.como === 'forte') p.kickVariant = 'driven';
  else if (r.como === 'alto') { p.kick.tag = 'throughball'; p.kickVariant = 'lofted'; }
  return true;
}

// Bola na ponta perto da área: { mate, tipo, s } com tipo 'high' (alto), 'near'
// (tenso no primeiro pau), 'low' (rasteiro para a pequena área) ou 'atras' (passe
// para trás, da linha de fundo para quem chega de frente), ou null. alta: só pelo ar
// (escanteio).
export function crossFor(m, p, alta = false) {
  const T = p.team, dir = attackDir(T), px = p.x * dir;
  let best = null;
  const vale = (mate, tipo, s) => { s += m.rng() * 1.8; if (!best || s > best.s) best = { mate, tipo, s }; };
  // Pelo ar: quem chega melhor, e onde (crosses.js).
  for (const tipo of ['high', 'near']) {
    const A = m.alvosDoCruzamento(p, m.ball.x, m.ball.z, { tipo, falta: 0.25 })[0];
    if (A) vale(A.mate, tipo, AP.crossAir + A.s * 1.2);
  }
  if (alta || px < HL - 18) return best;
  for (const q of m.players) {
    if (q.team !== T || q === p || q.role === 'GK' || m.absent(q)) continue;
    // Na área ou chegando nela (até a meia-lua, para o passe para trás).
    const x = q.x * dir, d = Math.hypot(q.x - p.x, q.z - p.z);
    if (x < HL - 23 || Math.abs(q.z) > 14 || x > m.offLine[T] + 0.3 || d < 6 || d > 24) continue;
    const L = laneTo(m, p, q, FORTE), open = nearOpp(m, T, q.x, q.z, 6);
    if (L.open < 1.6 || L.race < -0.25) continue;
    if (px - x > 2.5) vale(q, 'atras', 2.8 + open * 0.8 + (Math.abs(q.z) < 9 ? 0.8 : 0));
    else if (x > HL - 12) vale(q, 'low', 2.4 + open * 0.8);
  }
  return best;
}

export function giveCross(m, p, c) {
  if (c.tipo === 'atras') { givePass(m, p, { mate: c.mate, forte: true }); return !!p.kick; }
  m.crossTo(p, c.mate, 'cross', { type: c.tipo, livre: true });
  return !!p.kick;
}

// Chutão: lançamento para o companheiro mais adiantado ao alcance (em condição
// de jogo); sem ninguém, para a frente e para o lado da bola.
export function clear(m, p, dir) {
  let best = null, bx = -Infinity;
  for (const q of m.players) {
    if (q.team !== p.team || q === p || q.role === 'GK' || q.sentOff) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < 15 || d > 50 || q.x * dir > m.offLine[p.team] - 0.5) continue;
    if (q.x * dir > bx) { bx = q.x * dir; best = q; }
  }
  if (best) m.lobTo(p, best);
  else m.lob(p, dir * 0.85, Math.sign(p.z || 1) * 0.5);
  return !!p.kick;
}
