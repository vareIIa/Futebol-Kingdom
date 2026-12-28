// Defensor contra quem tem a bola: chega em pique e freia antes, cerca de lado
// conduzindo o atacante para fora, corre junto se ele passa e escolhe a hora do bote.
// Quem é ele, e quem ajuda, está em ai-defense.js.
import { Math } from '../core/mat.js';
import { PLAYER, AI_PLAY as AP, QUADRA_IA, RUA } from '../config.js';
import { HL } from './campo.js';
import { angleDiff, clamp, smoothstep, naMao } from './util.js';
import { attackDir } from './sides.js';
import { chegada, tempoAte } from './motion.js';
import { standOff, tacState } from './tactics.js';
import { janelaEm } from './skills.js';


// Vai atrás de um ponto que anda a (vx, vz): chega freando e segue no ritmo dele.
// gain: com que pressa corrige o que falta de perto (baixa: não fica se ajeitando).
export function follow(m, p, x, z, vx, vz, top, dt, gain = 9) {
  const ex = x - p.x, ez = z - p.z, e = Math.hypot(ex, ez), ap = e > 0.08 ? Math.min(gain, chegada(e, 0, p.pressa) / e) : 0;
  const wx = vx + ex * ap, wz = vz + ez * ap;
  m.steer(p, wx, wz, Math.min(top, Math.hypot(wx, wz)), dt);
}

// tackle: true (bote de verdade) | 'mate' (companheiro do humano: só na hora boa) |
// 'so' (na quadra, sem ninguém atrás: não se atira) | false (só cerca). help: tem cobertura perto.
export function duel(m, p, o, dt, tackle = true, help = false) {
  // Goleiro com a bola na mão: não se encosta nele (o bote no goleiro virava
  // gol de rebote); espera a uns metros, do lado do campo, a reposição.
  if (naMao(o)) {
    const k = AP.aiGkGap / (Math.hypot(o.x, o.z) || 1);
    return m.steerTo(p, o.x - o.x * k, o.z - o.z * k, PLAYER.jogSpeed, dt);
  }
  // Adiantou a bola: quem chega antes dele (ou quase) vai nela; quem não chega corre junto.
  if (m.adiantada(o)) {
    const t = m.intercept(p);
    if (t.t < m.intercept(o).t + AP.vaiNaSolta) return m.meet(p, t, dt);
  }
  // Pressão baixa pedida pelo técnico: no campo deles só cerca de longe.
  const held = o.hum && o.hum.heldT > AP.heldFrom[m.levels[p.team]]; // humano parado com a bola: vai nele
  const away = held || p.helpPress ? 0 : standOff(m, p.team);
  if (away > 0) {
    const s = m.jockeySpot(p, o, away);
    m.steerTo(p, s.x, s.z, PLAYER.jogSpeed, dt); m.face(p, m.ball.x, m.ball.z, dt);
    return;
  }
  const L = m.levelOf(p.team), top = PLAYER.sprintSpeed * L.press, os = o.speed;
  const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz);
  // lag: a IA reage ao movimento de quem tem a bola com atraso (mudança de rumo
  // abre espaço; é o que dá chance ao drible).
  const lx = -o.vx * L.lag, lz = -o.vz * L.lag;
  const coming = os < 1 || o.vx * dx + o.vz * dz > 0.4 * os * d;
  if (held && d < 4.2) { // dá a volta até a frente da bola e entra
    const bx = m.ball.x - o.x, bz = m.ball.z - o.z, bl = Math.hypot(bx, bz) || 1;
    m.steerTo(p, o.x + bx / bl * 1.4, o.z + bz / bl * 1.4, PLAYER.jogSpeed, dt); m.face(p, m.ball.x, m.ball.z, dt);
  } else if (d < 4.2 && os > PLAYER.jockeySpeed + 0.3 && !coming) chase(m, p, o, d, top, dt);
  else if (d > 4.2) {
    const s = m.jockeySpot(p, o, 1.2);
    m.steerTo(p, s.x + lx, s.z + lz, top, dt);
  } else {
    // Cerca conduzindo: fica um pouco para dentro, para o caminho livre ser o de fora,
    // com o corpo aberto para lá (dá para sair correndo junto).
    const s = m.jockeySpot(p, o, L.jockeyDist), open = Math.sign(o.z) * smoothstep(5, 14, Math.abs(o.z));
    s.z -= open * AP.shade;
    const a = Math.atan2(m.ball.z - p.z, m.ball.x - p.x), turn = open ? Math.sign(angleDiff(a, Math.sign(open) * Math.PI / 2)) * Math.abs(open) * AP.sideOn * smoothstep(0.8, 3, os) : 0;
    m.jockeyMove(p, o, (s.x + lx - p.x) * 3, (s.z + lz - p.z) * 3, dt, L.assist, turn);
  }
  if (tackle) aiTackle(m, p, o, L, tackle === 'mate', help, tackle === 'so' ? QUADRA_IA.calma : 0);
}

// Embalado passando por ele: larga o cerco e corre junto, do lado do gol, ombro a ombro.
// Ganhando o corpo, entra na frente e vai na bola. Se já ficou para trás, corre para o
// ponto em que ainda o alcança, em vez de seguir as costas dele.
function chase(m, p, o, d, top, dt) {
  const gx = -attackDir(p.team) * HL - o.x, os = o.speed, ux = o.vx / os, uz = o.vz / os;
  let nx = -uz, nz = ux;
  if (nx * gx - nz * o.z < 0) { nx = -nx; nz = -nz; }
  if (p.duelWin > 0.2 && d < 2.4) return follow(m, p, m.ball.x + o.vx * 0.1, m.ball.z + o.vz * 0.1, o.vx, o.vz, top, dt);
  if (d < 2.6) return m.steerTo(p, o.x + nx * 0.8 + o.vx * 0.12, o.z + nz * 0.8 + o.vz * 0.12, top, dt, os);
  let t = d / top, x = 0, z = 0;
  for (let i = 0; i < 2; i++) { x = o.x + nx * 0.8 + o.vx * t; z = o.z + nz * 0.8 + o.vz * t; t = Math.min(AP.chaseLead, tempoAte(p, x, z, top)); }
  m.steerTo(p, x, z, top, dt, os);
}

// Quadra sem goleiro: com o chute armado na frente dele, joga a perna na linha. Uma decisão por chute.
export function fechaChute(m, p, o) {
  if (!o.kick || p.tackleCd > 0 || p.busy) return false;
  const L = m.levelOf(p.team);
  if (p.aiTapaK !== o.kick) { p.aiTapaK = o.kick; p.aiTapa = m.rng() < L.block * RUA.tapa.tenta; }
  const l = p.aiTapa ? m.linhaDoChute(p) : null;
  if (!l || l.per < 0.15) return false; // (já está na linha: o corpo tapa)
  go(m, p, L, 'block', false);
  return true;
}

// Hora do bote: prevê onde bola e adversário vão estar quando o pé chegar e só
// entra se a bola estiver longe do pé dele (com a folga do nível). O nível
// também decide quanto a IA enxerga essa hora e quanto entra fora de hora.
// mate: companheiro do humano (menos botes, só na hora boa, nunca fora de hora). calma: a mais
// na folga que ele exige, sem ninguém atrás (m).
export function aiTackle(m, p, o, L, mate, help, calma = 0) {
  // Contra o jogador humano a decisão é uma por toque dele na bola: vai nesta ou espera
  // a próxima. (Sorteada a cada passo, a hora boa nunca passava em branco.)
  const hu = !!o.hum;
  if (hu && o.touchT > (p.aiSeeT || 0)) p.aiSee = m.rng() < L.huRead;
  p.aiSeeT = hu ? o.touchT : 0;
  if (p.tackleCd > 0 || p.busy) return;
  const b = m.ball, db = Math.hypot(b.x - p.x, b.z - p.z);
  if (db > 2.4 || Math.abs(angleDiff(p.facing, Math.atan2(b.z - p.z, b.x - p.x))) > 1.3) return; // (o pé não chega nas costas)
  if (hu && o.hum.heldT > AP.heldFrom[m.levels[p.team]]) {
    if (db < 1.5 && m.rng() < AP.heldRate) go(m, p, L, 'block', mate);
    return;
  }
  // Passe ou chute já armado: a bola sai em ~0,1 s, menos do que ele leva para
  // reagir; só de vez em quando estava entrando naquela hora.
  if (o.kick && m.rng() > AP.aiKickBite) return;
  if (mate && !mateMayTackle(m, p, o)) return;
  // Embalado vindo de frente para cima dele: a bola vai à frente do pé e o
  // corpo plantado na frente toma (quem conduz em pique tem de desviar ou driblar).
  const os = o.speed, dp = Math.hypot(p.x - o.x, p.z - o.z) || 1, along = os > 0.1 ? (o.vx * (p.x - o.x) + o.vz * (p.z - o.z)) / (os * dp) : 0;
  const head = os > AP.aiHeadOnSpeed && along > 0.8;
  const block = o.shield || o.close || head || (db < 1.7 && m.rng() < L.block * 0.1);
  const style = block ? 'block' : 'poke';
  const t = m.tackleTimeTo(p, style);
  if (t > 0.3) return;
  // Drible em curso: a leitura do drible decide (dribbleTackle).
  if (o.action === 'skill' && o.sk) {
    if (dribbleTackle(m, p, o, L, t, mate, calma)) go(m, p, L, style, mate);
    return;
  }
  const bx = b.x + b.vx * t * 0.85, bz = b.z + b.vz * t * 0.85, ox = o.x + o.vx * t, oz = o.z + o.vz * t;
  const margin = Math.hypot(bx - ox, bz - oz) - m.tackleWindowFor(p, o, style);
  const read = mate ? L.read * AP.aiMateRead : L.read;
  // Correndo junto (ombro a ombro) com quem conduz embalado: a bola vai à frente
  // do pé e o bote de lado entra com menos folga. Com a cobertura atrás, arrisca mais.
  const side = os > AP.aiHeadOnSpeed && !head && Math.abs(along) < 0.5;
  const need = L.margin + (mate ? AP.aiMateMargin : 0) - (side ? AP.aiSideMargin : 0) - (help ? AP.helpMargin : 0) + calma;
  if ((margin > need && o.touchT < PLAYER.touchAnim - 0.1 && (!hu || p.aiSee) && m.rng() < read)
    || (head && t < 0.16 && m.rng() < read * AP.aiHeadOn * (calma ? QUADRA_IA.encara : 1))
    || (!mate && !calma && m.rng() < L.rash)) go(m, p, L, style, mate);
}

function go(m, p, L, style, mate) {
  m.startTackle(p, 'tackle', style);
  p.tackleCd = L.tackleCd;
  if (mate) tacState(m, p.team).mateCd = m.time + AP.aiMateCd;
}

// Leitura do drible (docs/dribles.md, seção 7). Quem lê bem (desarme alto,
// nível difícil) espera a finta passar e só entra se o pé vai chegar com o
// drible na janela vulnerável (o pé de quem dribla longe da bola); na janela
// protegida, nunca. Quem lê mal vai no primeiro movimento, uma vez por drible,
// e costuma entrar na janela protegida: é driblado.
function dribbleTackle(m, p, o, L, t, mate, calma) {
  const S = o.sk;
  const lei = clamp(0.6 * m.attr(p, 'tackling') + L.aiDribRead, 0, 1);
  if (p.aiBitSk !== S) {
    p.aiBitSk = S; // a mordida no primeiro movimento é sorteada uma vez por drible
    p.aiLeu = !m.rua || m.rng() < lei * RUA.finta.le;
    if (!mate && o.skillT < 0.25 && m.rng() < L.aiBite * (1 - lei) * (calma ? QUADRA_IA.morde : m.rua ? RUA.finta.morde : 1)) return true;
  }
  if (!p.aiLeu) return false;
  const w = janelaEm(S.def, o.skillT + t, { tempo: S.opts.tempo, protecao: S.prot });
  if (w === 'protegido') return false;
  if (w === 'vulneravel') return m.rng() < lei * (mate ? 0.25 : 0.6);
  // Fora das janelas: só quem lê bem arrisca, e pouco.
  return m.rng() < lei * lei * 0.08;
}

// Companheiro do humano: só um bote a cada tanto no time, e nunca com o humano
// chegando perto da bola (o bote é dele).
function mateMayTackle(m, p, o) {
  if (m.time < (tacState(m, p.team).mateCd || 0)) return false;
  return !m.hum[p.team].some(({ controlled: h }) => h && h !== p && !h.busy && Math.hypot(h.x - o.x, h.z - o.z) < AP.aiMateHuman);
}
