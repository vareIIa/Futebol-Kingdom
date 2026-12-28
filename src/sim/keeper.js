// Goleiro com leitura: fecha o ângulo, sai no um contra um na hora certa, vai
// (ou não) na bola alta, escolhe a defesa (agarrar, espalmar, por cima, com o
// corpo, socar) e repõe rápido quando há contra-ataque. ai.js chama
// goalkeeper(); o checkPickup de carry.js chama keeperSave() quando a bola chega nele.
//
// Estado para desenho e som (campos novos do jogador):
//   p.gkMode  'set' posição · 'sweep' adiantado atrás da zaga · 'rush' saindo no
//             atacante · 'claim' indo na bola alta · 'save' indo na bola chutada ·
//             'back' recuando na cavadinha · 'hold' bola na mão · 'goalkick'
//             tiro de meta (bola no chão, na marca)
//   p.gkClaim '' | 'catch' | 'punch' (bola alta que ele decidiu buscar)
//   p.gkSave, p.gkSaveAt  última defesa ('catch' | 'parry' | 'tip' | 'body' |
//             'spill' | 'punch' | 'smother' | 'block') e o instante (m.time)
import { Math } from '../core/mat.js';
import { PLAYER, BALL, KEEPER_AI as K } from '../config.js';
import { HL, GHW, GH, BOXW, QUADRA, CHUTE, ALCANCE, MAO, naArea } from './campo.js';
import { clamp, distPointSeg, smoothstep } from './util.js';
import { alcance, doGoleiro, tempoAte } from './motion.js';
import { attackDir } from './sides.js';
import { postureOf, lineOf } from './tactics.js';
import { noChao } from './queda.js';
import { reposicao } from './quadra.js';

const GK_BACK = 3.3; // goleiro correndo de costas para o próprio gol (m/s)

// O corpo no mergulho: das pernas dobradas ao ponto em que a mão chega na bola (diveTc), na
// altura que ela pede, e dali cai com a gravidade. Na bola alta o mergulho acaba com ele no ar,
// e a queda segue no começo de 'recover'. A mesma conta serve às mãos (bolaNasMaos) e ao
// desenho (render/anim/gestures/keeper.js).
// t: tempo desde o impulso · ta: hora do ápice · tl: hora em que cai · h: altura do quadril ·
// lift: do impulso ao ápice (0..1) · fall: fração da queda (0..1)
// up: deitado (0) até de pé (1), nos últimos diveUpMax s de quem ficou caído.
// No abafa ele desaba de onde está, já recolhendo as pernas (up começa em FOLD).
const ABAFA = 0.24; // s
export const AGACHADO = 0.72; // quadril na hora do impulso (m)
// Altura do quadril no ápice, pela altura da bola: [bola, voando, caindo ao lado].
const APICE = [[0.1, 0.4, 0.3], [0.5, 0.52, 0.42], [1.1, 0.82, 0.66], [1.7, 1.06, 0.82], [2.3, 1.28, 0.95]];
export function apice(y, curta) {
  let i = 1;
  while (i < APICE.length - 1 && y > APICE[i][0]) i++;
  const A = APICE[i - 1], B = APICE[i], c = curta ? 2 : 1;
  return A[c] + (B[c] - A[c]) * clamp((y - A[0]) / (B[0] - A[0]), 0, 1);
}
export const FOLD = 0.14;
export const LYING = 0.2; // quadril de quem está deitado de lado (m)
export function diveBody(p, o = {}) {
  const T = PLAYER.diveTime, d0 = p.downT0 || PLAYER.diveRecover;
  if (p.action !== 'dive' && !p.downDive) {
    o.t = Math.max(0, d0 - p.downT); o.ta = 0; o.tl = ABAFA; o.apex = LYING; o.lift = 1;
    o.fall = Math.pow(clamp(o.t / ABAFA, 0, 1), 2); o.h = 0.8 + (LYING - 0.8) * o.fall;
    o.up = FOLD + (1 - FOLD) * clamp((o.t - ABAFA) / Math.max(0.1, d0 - ABAFA), 0, 1);
    return o;
  }
  o.t = p.action === 'dive' ? T - Math.max(0, p.actionT) : T + Math.max(0, d0 - p.downT);
  o.apex = apice(p.diveH, p.diveCurta);
  o.ta = clamp(p.diveTc, p.diveCurta ? 0.16 : 0.2, 0.36);
  o.tl = o.ta + Math.sqrt(2 * (o.apex - LYING) / BALL.gravity);
  o.lift = smoothstep(0.03, o.ta, o.t);
  o.fall = Math.pow(clamp((o.t - o.ta) / (o.tl - o.ta), 0, 1), 2);
  o.h = AGACHADO + (o.apex - AGACHADO) * o.lift; o.h += (LYING - o.h) * o.fall;
  const u0 = Math.max(o.tl, T + d0 - PLAYER.diveUpMax);
  o.up = clamp((o.t - u0) / Math.max(0.1, T + d0 - u0), 0, 1);
  if (p.diveCurta) o.up = FOLD + (1 - FOLD) * o.up; // (caiu ao lado já com as pernas dobradas)
  return o;
}

// Com a bola nas mãos, caído: onde ela fica em relação ao quadril, por up (diveBody). f: à
// frente · l: para o lado em que caiu · y: altura. Deitado, junto ao peito; de joelhos, acima
// da coxa da frente; em pé, na altura de segurar. O desenho leva as mãos até ela.
const NAS_MAOS = {
  f: [[0, 0.24], [0.28, 0.28], [0.44, 0.38], [0.62, 0.4], [1, 0.35]],
  l: [[0, 0.26], [0.3, 0.26], [0.46, 0.2], [0.62, 0.03], [0.75, 0]],
  y: [[0, LYING + 0.05], [0.3, LYING + 0.05], [0.44, 0.46], [0.6, 0.72], [0.7, 0.8], [1, 1.05]],
};
export function heldAt(eixo, up) {
  const K = NAS_MAOS[eixo]; let i = 1;
  while (i < K.length - 1 && up > K[i][0]) i++;
  const [u0, a] = K[i - 1], [u1, b] = K[i];
  return a + (b - a) * smoothstep(u0, u1, up);
}

// Onde a bola fica nas mãos dele agora: [à frente, à direita, altura], no referencial do corpo.
// Em pé, junto ao peito; caindo, no peito de quem está deitado de lado; e levantando com ele.
const NM = [0, 0, 0], DN = {};
export function bolaNasMaos(p) {
  if (p.action === 'dive' || p.downT > 0) {
    const D = diveBody(p, DN), s = p.diveDir * (Math.cos(p.facing) >= 0 ? 1 : -1);
    NM[0] = heldAt('f', D.up); NM[1] = s * (heldAt('l', D.up) + 0.16 * (1 - D.fall)); NM[2] = D.fall < 1 ? Math.max(D.h + 0.05, 0.18) : heldAt('y', D.up);
  } else { NM[0] = 0.3; NM[1] = 0; NM[2] = 1.05; }
  return NM;
}
// Quanto tempo ele leva para trazê-la dali, de onde a pegou (s): a rasteira ele colhe do chão.
export const recolhe = (p) => (p.action === 'dive' || p.downT > 0 ? 0.3 : p.gkCatchY < 0.5 ? 0.62 : p.gkCatchY > 1.7 ? 0.45 : 0.3);

// Tempo de reação do goleiro: base, nível da IA e reflexos.
// Com um humano em campo soma o ajuste do nível (match.js, keeperBias).
export const gkReaction = (m, p) => {
  const L = m.levelOf(p.team);
  return PLAYER.gkReaction + L.gkReact + m.keeperBias(p) - (m.attr(p, 'reflexes') - 0.5) * 0.1;
};

// Quanto do alcance dele vale agora (0 a 1). Na quadra o chute sai de perto: a mão só chega longe
// se deu tempo de reagir e abrir o braço; antes disso, só o corpo está no caminho.
// (falta: daqui a quantos segundos.)
export const abriu = (m, p, falta = 0) => (QUADRA && p.gkMode === 'save' ? MAO + (1 - MAO) * clamp((p.threatT + falta - gkReaction(m, p)) / K.gkAbre, 0, 1) : 1);

export function goalkeeper(m, p, dt) {
  const dir = attackDir(p.team);
  const gx = -dir * HL;
  const b = m.ball;
  if (p.gkSmotherCd > 0) p.gkSmotherCd -= dt;
  p.gkClaim = '';

  // Tiro de meta: bola no chão, na marca (attachBall já a põe no chão); o modo
  // diz ao desenho que não é bola na mão.
  if (m.owner === p) { p.gkMode = m.deadBall === 'goalkick' ? 'goalkick' : 'hold'; distribute(m, p, dt); return; }

  // Bola desviada (cabeceio, voleio, chute de primeira): o tempo de reação recomeça.
  // Cabeceio e voleio no meio da área atrasam um pouco mais (a bola muda de rumo perto).
  if (p.seenKick !== m.kickSeq) { p.seenKick = m.kickSeq; p.threatT = m.lastHow === 'header' || m.lastHow === 'volley' ? -K.gkTurnLag : 0; }
  const dBall = Math.hypot(b.x - gx, b.z) || 1;
  const toward = -b.vx * dir; // velocidade da bola em direção ao próprio gol
  let tx, tz, speed = PLAYER.jogSpeed, vf = 0, threat = false, mode = 'set'; // vf: velocidade com que passa pelo ponto (bola: não para em cima dela)

  // Bola por cobertura (cavadinha) que vai no gol: recua de costas até o ponto
  // em que ela desce ao alcance das mãos, se chegar a tempo. Mergulhar não adianta.
  // Cruzamento que ele decidiu buscar (claimHigh só aceita bola que não vai no
  // gol): sai nela até o fim. Antes, a bola vindo forte para o lado do gol caía
  // no ramo de defesa na linha e ele voltava, deixando a cabeçada livre.
  let claim = claimHigh(m, p, dir);
  // (Só segue o ponto antigo se ninguém tocou na bola desde então: cabeceada no
  // gol é defesa na linha, não mais saída.)
  if (claim) { p.gkClaimX = claim.x; p.gkClaimZ = claim.z; p.gkClaimKind = claim.kind; p.gkClaimUntil = m.time + 0.35; p.gkClaimSeq = m.kickSeq; }
  else if (!m.owner && m.time < (p.gkClaimUntil || 0) && b.y > 0.9 && p.gkClaimSeq === m.kickSeq) claim = { x: p.gkClaimX, z: p.gkClaimZ, kind: p.gkClaimKind };
  else p.gkClaimUntil = 0;
  let lobbed = false;
  if (!claim && !m.owner && (b.y > 1.6 || b.vy > 2.5) && m.lastTouch && m.lastTouch.team !== p.team) {
    const P = m.ballPath();
    let cross = -1;
    for (let i = 0; i < P.n; i++) if (P.x[i] * dir < -HL) { cross = i; break; }
    // Só é cobertura se a bola passa por cima dele (acima do alcance na linha em
    // que ele está) ou se já passou dele. Chute forte que sobe até 2 m não é
    // cavadinha: antes ele recuava de costas nesses e não mergulhava.
    let over = b.x * dir < p.x * dir;
    for (let i = 0; i < cross && !over; i++) if (P.x[i] * dir <= p.x * dir) { over = P.y[i] > 2.5; break; }
    if (cross > 0 && over && Math.abs(P.z[cross]) < GHW + 0.3 && P.y[cross] < GH + 0.3) {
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

  if (!claim && !lobbed && !m.owner && toward > 7 && dBall < 40) {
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
        if (shot && t < PLAYER.diveTime * 0.9 && !p.busy) {
          p.gkMode = 'save';
          const longe = Math.abs(tz - p.z) > 1.0 + 0.2 * m.attr(p, 'reach');
          if (longe ? voa(m, p, tz, t) : t < K.gkCurtaT && caiAoLado(m, p, tz, t)) return;
        }
      }
    }
  }
  if (!threat) p.threatT = 0;

  // Bola alta: sai para agarrar ou socar, se chega a tempo; senão fica.
  // (Saiu, vai até o fim: se a previsão oscila no caminho, segue o último ponto
  // por um instante em vez de voltar para o gol no meio da saída.)
  if (tx === undefined && claim) { tx = claim.x; tz = claim.z; vf = K.gkClaimPass; speed = PLAYER.sprintSpeed; p.gkClaim = claim.kind; mode = 'claim'; }

  // Um contra um: atacante sozinho vindo para o gol.
  if (tx === undefined) {
    const r = oneOnOne(m, p, dir, gx);
    if (r === 'done') { p.gkMode = 'rush'; return; }
    if (r) { tx = r.x; tz = r.z; vf = r.vf || 0; speed = r.speed; mode = 'rush'; }
  }

  if (tx === undefined) {
    const ballInBox = naArea(b.x, b.z, -dir);
    if (!m.owner && ballInBox && b.speed < 9 && b.y < 1.5) {
      // Bola solta na área: sai nela, no ponto onde a alcança.
      const t = m.intercept(p);
      tx = t.x; tz = t.z; vf = 3; speed = PLAYER.sprintSpeed; mode = 'sweep';
    } else {
      const a = anglePosition(m, p, dir, gx, dt);
      tx = a.x; tz = a.z; mode = a.sweep ? 'sweep' : 'set';
      if (Math.hypot(tx - p.x, tz - p.z) > 4) speed = PLAYER.sprintSpeed;
    }
  }
  tx = clamp(tx, -HL + 0.6, HL - 0.6);
  p.gkMode = mode;
  if (mode === 'rush') p.gkRushAt = m.time;

  // Saída na bola alta: salta para ela, com o pico na hora em que ela chega
  // (gkJumpT; o desenho faz o salto por ele). No ar segue o embalo, e por isso a
  // conta de quando e a que distância ela passa é em relação a ele.
  // (Também no chute por cima da cabeça dele: sobe para ela em vez de esticar o braço parado.)
  if ((mode === 'claim' || (mode === 'save' && tz !== p.z && p.threatT > gkReaction(m, p))) && p.gkJumpT <= 0) {
    const rx = b.x - p.x, rz = b.z - p.z, ux = b.vx - p.vx, uz = b.vz - p.vz, hv2 = ux * ux + uz * uz;
    if (hv2 > 1) {
      const tc = -(rx * ux + rz * uz) / hv2, yc = b.y + b.vy * tc - 0.5 * BALL.gravity * tc * tc;
      const miss = Math.hypot(rx + ux * tc, rz + uz * tc);
      if (tc > 0 && tc < PLAYER.gkJumpTime * 0.5 && miss < (mode === 'claim' ? 1.6 : 0.8) && yc > PLAYER.gkJumpFrom) p.gkJumpT = PLAYER.gkJumpTime;
    }
  }
  if (p.gkJumpT > 0) {
    p.tvx = p.vx; p.tvz = p.vz;
    p.x += p.vx * dt; p.z += p.vz * dt;
    m.face(p, b.x, b.z, dt);
    return;
  }

  const d = Math.hypot(tx - p.x, tz - p.z);
  if (d > 0.1) {
    // O goleiro anda de lado: move sem virar o corpo.
    m.steerTo(p, tx, tz, speed, dt, vf);
  } else {
    m.steer(p, 0, 0, 0, dt);
  }
  m.face(p, b.x, b.z, dt);
}

// ---------- atirar-se na bola ----------
// Pegar ou não é conta de alcance: até onde ele chega de lado no tempo que tem (centro) mais o
// braço (R0), que encolhe com a força da bola. O corpo sai dessa conta: ele se atira de modo que a
// mão esteja na bola no ponto em que ela passa (diveA à frente do corpo), e não o umbigo; se ela
// está fora do alcance, a mão fica curta.

// Onde e quando a bola cruza a linha das mãos dele: { t, y, z }, ou null.
const CZ = { t: 0, y: 0, z: 0 };
function cruza(m, p) {
  const P = m.ballPath(), b = m.ball, X = p.x + attackDir(p.team) * 0.25, s = Math.sign(X - b.x);
  let x0 = b.x, y0 = b.y, z0 = b.z;
  for (let i = 0; i < P.n; i++) {
    if ((P.x[i] - X) * s >= 0) {
      const u = clamp((X - x0) / ((P.x[i] - x0) || 1e-6), 0, 1);
      CZ.t = (i + u) / 30; CZ.y = y0 + (P.y[i] - y0) * u; CZ.z = z0 + (P.z[i] - z0) * u;
      return CZ;
    }
    x0 = P.x[i]; y0 = P.y[i]; z0 = P.z[i];
  }
  return null;
}

// Quanto o alcance do braço vale contra a força da bola.
const forcaDaBola = (b) => clamp(1.35 - Math.hypot(b.vx, b.vz) / 40, 0.5, 1);

// O mergulho de verdade: empurra com a perna de perto e voa.
export function voa(m, p, tz, t) {
  const C = cruza(m, p), dz = tz - p.z, lado = Math.sign(dz) || 1;
  const y = C ? C.y : 0.6, tc = clamp(C ? C.t : t, 0.03, 0.5);
  // Até onde vai: de 3 m/s ao teto dele, perdendo força no fim.
  const v = clamp(Math.abs(dz) / Math.max(t, 0.15), 3, PLAYER.diveSpeed), T = PLAYER.diveTime, e = Math.max(0, tc - 0.7 * T);
  const centro = p.z + lado * v * (Math.min(tc, 0.7 * T) + e - e * e / (0.6 * T));
  const R0 = PLAYER.gkDiveReach * abriu(m, p, tc) * forcaDaBola(m.ball) * (y > 1.7 ? 0.75 : 1) * (0.9 + 0.2 * m.attr(p, 'reach'));
  // E a altura a que o corpo sobe nesse tempo.
  const hN = clamp((y - 0.25) / 1.75, 0, 1), topo = 0.95 + (0.72 * hN - 0.4) * smoothstep(0.1, 0.42, tc / T);
  const alto = y - topo > PLAYER.gkArmReach || y > 2.5;
  m.startDive(p, tz, tc, y, { alvo: C ? C.z : tz, centro, R0, vai: !alto });
  return true;
}

// A bola passa ao lado, perto: não dá para voar nem dá tempo de andar até ela. Ele dobra a perna
// de perto e cai nela (rasteira), ou estica o corpo todo de um passo só. false: dá para ir em pé.
function caiAoLado(m, p, tz, t) {
  const C = cruza(m, p);
  if (!C || C.y > 2.1) return false;
  const dz = C.z - p.z, lado = Math.sign(dz) || 1, D = Math.abs(dz);
  const anda = clamp(alcance(p, 0, lado, PLAYER.gkSpeed, C.t, doGoleiro().go), 0, D), res = D - anda;
  if (res < (C.y < 0.75 ? K.gkCurta[0] : K.gkCurta[1])) return false;
  const R0 = gkStandReach(m, p, forcaDaBola(m.ball)) * (0.9 + 0.2 * m.attr(p, 'reach'));
  m.startDive(p, C.z, clamp(C.t, 0.03, 0.4), C.y, { alvo: C.z, centro: p.z + lado * anda, R0, vai: true, curta: true });
  return true;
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
  const w = QUADRA ? 0 : smoothstep(30, 48, dBall);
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
  const depth = (K.gkClaimDepth + (rush - 0.5) * 5 + (reach - 0.5) * 2) * ALCANCE;
  const wide = (9.5 + (rush - 0.5) * 4) * ALCANCE;
  const top = 2.5 + (reach - 0.5) * 0.3;
  // Já saindo na bola, a reação já passou: não desconta de novo a cada passo
  // (senão os pontos mais cedo, antes dos atacantes, nunca pareciam alcançáveis).
  const react = m.time < (p.gkClaimUntil || 0) ? 0 : gkReaction(m, p) * 0.6;
  for (let i = 1; i < P.n; i++) {
    // Só a bola já descendo (logo depois do cruzamento ela ainda está baixa e
    // subindo, perto de quem cruzou) e ainda acima da cintura.
    if (P.y[i] > top || P.y[i] >= P.y[i - 1]) continue;
    if (P.y[i] < 0.9) return null; // cai antes de chegar na zona dele
    const rx = P.x[i] * dir;
    if (rx <= -HL) return null;
    if (!(rx < -HL + depth && Math.abs(P.z[i]) < wide)) continue; // ainda fora da zona
    const t = (i + 1) / 30;
    const slack = t - react - tempoAte(p, P.x[i], P.z[i], PLAYER.sprintSpeed, doGoleiro().go, 0.6);
    if (slack < 0) continue; // ali não chega; mais perto do gol, talvez
    // Atacante cabeceia antes de ele chegar: sair deixaria o gol vazio; fica na linha.
    if (headedFirst(m, p, P, i)) return null;
    // Quem vai estar em cima dele na hora da bola (não quem está por perto agora).
    let crowd = 0;
    const k = Math.min(t, 0.6);
    for (const q of m.players) {
      if (q.team !== p.team && q.role !== 'GK' && !q.sentOff && Math.hypot(q.x + q.vx * k - P.x[i], q.z + q.vz * k - P.z[i]) < K.gkPunchNear) crowd++;
    }
    const hand = m.attr(p, 'handling');
    // Agarrar ou socar: resolve enquanto sai; com a bola chegando, os braços já
    // estão armados e fica como está.
    const armed = t < 0.25 && m.time < (p.gkClaimUntil || 0);
    const punch = armed ? p.gkClaimKind === 'punch'
      : crowd >= K.gkPunchCrowd || (crowd >= 1 && (hand < 0.45 || P.y[i] < K.gkPunchLow));
    return { x: P.x[i], z: P.z[i], kind: punch ? 'punch' : 'catch' };
  }
  return null;
}

// Algum adversário alcança a bola, na altura de cabecear, num ponto do caminho
// bem antes do ponto i (onde o goleiro a pegaria)? Quase junto, a mão do goleiro
// chega primeiro (checkPickup tem prioridade sobre o cabeceio).
function headedFirst(m, p, P, i) {
  const hi = PLAYER.headMax;
  const last = i - Math.round(K.gkHeadMargin * 30);
  for (const q of m.players) {
    if (q.team === p.team || q.role === 'GK' || q.sentOff || q.busy) continue;
    if (Math.hypot(q.x - P.x[i], q.z - P.z[i]) > 12) continue;
    for (let j = 1; j < last; j++) {
      if (P.y[j] < PLAYER.headLow || P.y[j] > hi) continue;
      const d = Math.hypot(q.x - P.x[j], q.z - P.z[j]) - PLAYER.headReach;
      if (d <= 0 || d / K.gkHeadRun < (j + 1) / 30) return true;
    }
  }
  return false;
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
  if (dGoal > K.gkRushDist * ALCANCE * (0.85 + 0.3 * rush) || Math.abs(o.z) > BOXW + 3) return null;
  const tow = (o.vx * (gx - o.x) + o.vz * -o.z) / dGoal; // velocidade dele em direção ao gol
  if (tow < 1 && dGoal > 13 * ALCANCE) return null;
  // (Bola ao alcance ou solta à frente do atacante é do goleiro, mesmo com um zagueiro chegando.)
  if (m.inOwnBox(p) && trySmother(m, p, o, dir)) return 'done';
  const helped = defenderComing(m, p, o, dir, gx);
  // Bola adiantada do pé: onde ela vai estar quando o goleiro chegar, se ele chegar antes.
  const db = Math.hypot(b.x - o.x, b.z - o.z), bs = b.speed;
  if (db > 0.7 && bs > 0.5) {
    const ux = b.vx / bs, uz = b.vz / bs, stop = bs / BALL.dribbleDecel;
    for (let t = 0.05; t < 1.2; t += 0.05) {
      const tt = Math.min(t, stop), s = bs * tt - 0.5 * BALL.dribbleDecel * tt * tt;
      const x = b.x + ux * s, z = b.z + uz * s;
      if (x * dir < -HL + 0.5) break;
      const tk = tempoAte(p, x, z, PLAYER.sprintSpeed, doGoleiro().go, K.gkSmotherReach * 0.8) + 0.1;
      const ta = Math.max(0, Math.hypot(x - o.x, z - o.z) - PLAYER.touchReach) / Math.max(4, o.speed);
      if (tk <= t && tk < ta - (helped ? 0.15 : 0.05) + (rush - 0.5) * 0.15) return { x, z, vf: 3, speed: PLAYER.sprintSpeed };
    }
  }
  if (helped) return null;
  // Avança na linha bola–gol, encurtando o ângulo conforme ele se aproxima.
  const ux = (o.x - gx) / dGoal, uz = o.z / dGoal;
  const r = Math.max(K.gkAngleMin, Math.min(dGoal * (0.28 + 0.12 * rush), dGoal - 2.5));
  return { x: gx + ux * r, z: uz * r, speed: PLAYER.sprintSpeed * (0.8 + 0.3 * rush) };
}

// Alguém do time em cima do atacante, ou entre ele e o gol, chegando.
function defenderComing(m, p, o, dir, gx) {
  for (const q of m.players) {
    if (q.team !== p.team || q === p || q.role === 'GK' || q.sentOff) continue;
    if (noChao(q)) continue;
    const d = Math.hypot(q.x - o.x, q.z - o.z);
    if (d < 2.6) return true;
    if ((q.x - o.x) * dir < 0.5 && d < 9 * ALCANCE && distPointSeg(q.x, q.z, o.x, o.z, gx, 0) < (QUADRA ? 1.2 : 2.5)) return true;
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
  const dO = Math.hypot(b.x - o.x, b.z - o.z);
  // Bola colada no pé e o atacante ainda não em cima: espera o toque mais longo
  // (é nele que o bom goleiro cai e fica com a bola), em vez de se atirar no pé.
  const exposed = clamp((dO - K.gkSmotherFoot) / 0.4, 0, 1);
  if (exposed < 0.5 && Math.hypot(o.x - p.x, o.z - p.z) > K.gkSmotherWait && o.speed > 3) return false;
  p.gkSmotherCd = 0.8;
  const side = Math.sign(b.z - p.z) || 1;
  p.diveDir = side;
  const down = (t) => { p.action = 'recover'; p.actionT = t; p.downT = t; p.downT0 = t; p.downDive = false; };
  if ((m.protectT > 0 && o.action === 'skill') || o.feintT > 0) {
    down(K.gkSmotherDown.beaten);
    m.events.push({ type: 'beaten', team: o.team, id: p.id, kind: 'smother' });
    return true;
  }
  // Em pique, a bola vai à frente do pé e ele não consegue tirá-la da mão do
  // goleiro que se atira: o abafa limpo é mais provável.
  const run = K.gkSmotherRun * clamp((o.speed - 4) / 3.5, 0, 1);
  const pWin = clamp(0.15 + 0.7 * exposed + run + (m.attr(p, 'rushing') - 0.5) * 0.4, 0.05, 0.92);
  const r = m.rng();
  if (r < pWin) {
    m.setOwner(p); m.protectT = 0.5;
    down(K.gkSmotherDown.win);
    p.gkSave = 'smother'; p.gkSaveAt = m.time;
    m.events.push({ type: 'save', team: p.team, id: p.id, how: 'smother' });
  } else if (r < pWin + (1 - pWin) * 0.6) {
    m.owner = null; m.passTarget = null; m.offside = null;
    const ux = dir, uz = side * (0.8 + m.rng()), l = Math.hypot(ux, uz), v = 4 + m.rng() * 4;
    b.vx = ux / l * v; b.vz = uz / l * v; b.vy = 0.8 + m.rng() * 1.5;
    m.touch(p, 0.35);
    down(K.gkSmotherDown.block);
    p.gkSave = 'block'; p.gkSaveAt = m.time;
    m.events.push({ type: 'save', team: p.team, id: p.id, how: 'block' });
  } else if (dO < 0.9 && m.rng() < K.gkSmotherFoul) {
    m.foul(p, o, 'late');
  } else {
    down(K.gkSmotherDown.beaten);
    m.events.push({ type: 'beaten', team: o.team, id: p.id, kind: 'smother' });
  }
  return true;
}

// Saiu no atacante há pouco: chute à queima-roupa ele fecha abrindo braços e pernas.
const spreadOut = (m, p) => m.time - p.gkRushAt < 0.6;
// Alcance em pé (checkPickup, carry.js). fast: quanto a força da bola o encolhe.
export const gkStandReach = (m, p, fast) => PLAYER.gkReach * abriu(m, p) * Math.max(0.75, fast) * (spreadOut(m, p) ? K.gkSpread : 1);

// ---------- a bola chega no goleiro (checkPickup) ----------
// d: distância da bola ao goleiro; reach: alcance dele neste lance.
// A dificuldade cresce com a força da bola, o quanto ele se estica, a altura e
// gente em volta; a mão boa segura mais. Sem segurar: bola alta indo no gol vai
// por cima, no corpo rebate, fraca escapa da mão, forte é espalmada para o lado.
export function keeperSave(m, p, rel, d, reach) {
  const b = m.ball, dir = attackDir(p.team);
  rel /= CHUTE; // (na quadra o chute é mais fraco, e a defesa tão difícil quanto)
  if (p.gkClaim === 'punch' && b.y > 1.3) { punch(m, p, dir); return; }
  const hand = m.attr(p, 'handling'), refl = m.attr(p, 'reflexes');
  // Atirado nesta bola (startDive): o quanto ele se esticou é o que faltava quando saiu do chão.
  const planejada = p.diveSeq === m.kickSeq && (p.action === 'dive' || p.downDive && p.downT > 0);
  const diving = p.action === 'dive' && !(planejada && p.diveCurta);
  const stretch = planejada ? (p.diveCurta ? 0.87 : clamp(Math.hypot(0.4, p.diveLat), 0, 1)) : clamp(d / Math.max(0.3, reach), 0, 1);
  const fast = clamp((rel - 14) / 18, 0, 1.4);
  let crowd = 0;
  for (const q of m.players) if (q.team !== p.team && !q.sentOff && Math.hypot(q.x - p.x, q.z - p.z) < 1.8) crowd++;
  let diff = fast * (0.6 + 0.7 * stretch) + (diving ? 0.12 : 0) + Math.max(0, b.y - 1.8) * 0.4 + crowd * 0.1;
  // Cruzamento que ele saiu para buscar: leu a bola desde o pé de quem cruzou.
  if (p.gkClaim === 'catch') diff *= 0.15;
  diff *= 1.3 - 0.6 * hand;
  const save = (how) => { p.gkSave = how; p.gkSaveAt = m.time; };
  // Bola forte no limite do alcance passa pela ponta dos dedos: sem isso todo
  // chute que ele alcançava virava defesa e os gols caíam abaixo de 2 por partida.
  // Só vale para bola que vai no gol (a que ia para fora ele deixa sair).
  const gl = -dir * HL, tg = (gl - b.x) / (b.vx || 1e-6);
  const onTarget = tg > 0 && tg < 1 && Math.abs(b.z + b.vz * tg) < GHW && b.y + b.vy * tg - 4.9 * tg * tg < GH;
  // Medido de lado (distância da linha da bola até ele): a bola chega de frente,
  // então a distância no toque é sempre perto do alcance, até a que vem no corpo.
  const sp = Math.hypot(b.vx, b.vz) || 1;
  const lat = planejada ? p.diveLat : clamp(Math.abs(b.vx * (p.z - b.z) - b.vz * (p.x - b.x)) / sp / Math.max(0.3, reach), 0, 1);
  // Reflexo e alcance fora do teto: o bom goleiro ainda pega mais no canto.
  const beat = onTarget ? clamp(K.gkBeat * fast * lat * lat, 0, 0.65) * (1.4 - 0.4 * refl - 0.4 * m.attr(p, 'reach')) : 0;
  const saved = (how) => { save(how); m.touch(p, 0.4); m.events.push({ type: 'save', team: p.team, id: p.id, how }); };
  if (rel > 14 && beat > 0 && m.rng() < beat) {
    p.diveVai = false;
    if (diving && m.rng() < K.gkTip * (0.5 + refl)) { const how = turnAway(b, gl); if (how) { saved(how); return; } }
    m.noPickupId = p.id; m.noPickupT = 0.3; return;
  }
  const spread = !diving && rel > 10 && b.y < 1.7 && spreadOut(m, p);
  if (!spread && (rel < 10 || m.rng() < clamp(K.gkCatch - diff, 0.04, 0.99))) {
    if (QUADRA ? m.time < m.tiroAte : rel > 12) m.events.push({ type: 'save', team: p.team, id: p.id, how: 'catch' });
    save('catch');
    m.setOwner(p);
    catchFlight(m, p);
    return;
  }
  const toGoal = b.vx * dir < 0;
  let how;
  if (toGoal && b.y > 2.0) how = 'tip';
  // No corpo: medido de lado (lat), porque a distância no toque é sempre perto
  // do alcance (com d < 0,6 do alcance a defesa com o corpo quase nunca saía).
  else if (spread || (!diving && lat < K.gkBodyLat && b.y < 1.6 && fast >= 0.15)) how = 'body';
  else if (!diving && b.y < 0.55) how = 'foot'; // rasteira ao lado: vai com o pé
  else if (fast < 0.4) how = 'spill';
  else how = 'parry';
  // Esticado, metade das espalmadas sai pela linha de fundo.
  if (how === 'parry' && diving && onTarget && m.rng() < 0.5) { const fora = turnAway(b, gl); if (fora) { saved(fora); return; } }
  if (how === 'tip') {
    // Por cima do travessão: a bola perde a força para o gol e sobe o bastante.
    const vx = b.vx * 0.5, t = Math.abs(-dir * HL - b.x) / Math.max(1, Math.abs(vx)) * 1.15;
    b.vx = vx; b.vz *= 0.6;
    b.vy = clamp((GH + 0.35 - b.y + 0.5 * BALL.gravity * t * t) / Math.max(t, 0.05), 3, 11);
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
  // (Caído ao lado, quem está na bola é a mão, não o pé nem a barriga.)
  saved(p.action === 'dive' && p.diveCurta && (how === 'foot' || how === 'body') ? 'parry' : how);
}

// Ponta dos dedos: tira a bola do gol sem segurá-la, ao lado da trave ou por cima do
// travessão (o que exigir menos). gl: x da linha do gol. null: não há ângulo, ela entra.
function turnAway(b, gl) {
  const vx = b.vx * 0.6, t = Math.abs(gl - b.x) / Math.max(3, Math.abs(vx)) + 1e-3;
  const vz = (GHW + 0.5 - Math.abs(b.z)) / t, vy = (GH + 0.4 - b.y) / t + 0.5 * BALL.gravity * t;
  if (Math.min(vz, vy) > K.gkTipV) return null;
  b.vx = vx;
  if (vz <= vy) { b.vz = (Math.sign(b.z) || 1) * Math.max(vz, 2); b.vy = clamp(b.vy * 0.4 + 0.8, 0, 3); return 'parry'; }
  b.vy = vy; b.vz *= 0.6;
  return 'tip';
}

// Encaixe: a defesa é decidida com a bola ainda a até 1 m (o alcance do
// goleiro), longe das mãos. Antes ela era puxada dali para as mãos e o desenho
// a fazia "pular". Agora ela segue voando, sem perder a força, até o ponto em
// que os braços a alcançam (gkCatchX/Y/Z, relativo ao corpo); só ali para nas
// mãos (attachBall, carry.js). Bola que já chegou perto: nada a fazer.
function catchFlight(m, p) {
  const b = m.ball, rx = b.x - p.x, rz = b.z - p.z, d = Math.hypot(rx, rz) || 1e-6;
  const down = p.action === 'dive' || p.downT > 0;
  const r = down ? PLAYER.gkCatchArmDive : PLAYER.gkCatchArm;
  // No mergulho ou no chão, as mãos estão na altura do corpo (gkHandsY): a bola
  // vai até elas, não a um ponto fixo.
  const hy = down ? m.gkHandsY(p) : 0, planejada = down && p.diveSeq === m.kickSeq;
  const y = down ? clamp(b.y, planejada ? 0.13 : Math.max(0.2, hy - 0.2), planejada ? 2.45 : hy + 0.2) : clamp(b.y, 0.13, 2.45);
  p.gkPega = 0;
  const k = Math.min(1, r / d);
  if (d <= r && Math.abs(y - b.y) < 0.05) { p.gkCatchX = rx; p.gkCatchZ = rz; p.gkCatchY = y; p.gkCatchFly = 0; return; }
  p.gkCatchX = rx * k; p.gkCatchZ = rz * k; p.gkCatchY = y;
  p.gkCatchV = Math.max(6, b.speed);
  p.gkCatchFly = 0.3; // teto de segurança: depois disso fica nas mãos de qualquer jeito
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
  m.faceAng(p, dir === 1 ? 0 : Math.PI, dt);
  if (p.kick || p.busy) return;
  if (p.gkPes) { if (p.holdT > 0.3) release(m, p, buildTarget(m, p, dir), false); return; } // (o jogador saiu com ela no chão e largou a partida)
  // Na quadra joga logo, com quem estiver livre; em quatro segundos, com quem der.
  if (QUADRA) {
    const q = p.holdT < K.gkQuickThink ? null : reposicao(m, p);
    if (q) m.passTo(p, q);
    if (p.kick) m.events.push({ type: 'gkRelease', team: p.team, id: p.id, to: q.id, how: 'throw', quick: true });
    return;
  }
  const post = postureOf(m, p.team);
  const wait = post < -0.2 ? K.gkWait + (K.gkHoldMax - K.gkWait) * Math.min(1, -post)
    : post > 0.3 ? K.gkQuickThink + 0.15 : K.gkWait;
  const inHands = m.deadBall !== 'goalkick';
  if (p.holdT < K.gkQuickThink) return;
  const asked = m.askedMate(p); // o jogador da carreira pediu e está livre (solo.js)
  if (asked) { release(m, p, asked, true); return; }
  if (inHands && post > -0.2 && p.holdT < wait) {
    const c = counterTarget(m, p, dir);
    if (c) release(m, p, c, true);
    return;
  }
  if (p.holdT < wait) return;
  release(m, p, buildTarget(m, p, dir), false);
}

// O jogador não decidiu a tempo (goleiro-controle.js): sai como a IA sairia.
export function repoeSozinho(m, p) {
  const q = QUADRA ? reposicao(m, p) : null;
  if (q) m.passTo(p, q); else if (!QUADRA) release(m, p, buildTarget(m, p, attackDir(p.team)), false);
}

function release(m, p, mate, quick) {
  const d = Math.hypot(mate.x - p.x, mate.z - p.z);
  // Atacante parado na frente (ficou na área depois do cruzamento): espera ele
  // sair em vez de bater a bola nele (o rebote ia para o gol vazio).
  if (p.holdT < K.gkHoldMax + 1) {
    const ux = (mate.x - p.x) / (d || 1), uz = (mate.z - p.z) / (d || 1);
    for (const q of m.players) {
      if (q.team === p.team || q.sentOff || q.role === 'GK') continue;
      const rx = q.x - p.x, rz = q.z - p.z, along = rx * ux + rz * uz;
      if (along > -0.5 && along < K.gkClearLane && Math.abs(rx * uz - rz * ux) < 1.6) return;
    }
  }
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

// Reposição normal: para quem está no meio, uns 25 m à frente — na saída de bola é o meia
// que veio buscar (tactics.js) —, se a bola chega limpa. Com o atacante que ficou na área no
// caminho, serve outro que esteja livre; sem ninguém, chuta para a disputa no meio-campo.
// (Sempre para o mais livre, o jogo ficava sem bola disputada no meio, de onde saem os
// contra-ataques.)
function buildTarget(m, p, dir) {
  const meio = m.nearestOutfield(p.team, p.x + dir * 25, 0, null);
  if (limpo(m, p, meio)) return meio;
  let best = null, bs = -Infinity;
  for (const q of m.players) {
    const d = q.team !== p.team || q === p || q.sentOff || q.busy ? 0 : Math.hypot(q.x - p.x, q.z - p.z);
    if (d < 9 || d > K.gkThrowMax || !limpo(m, p, q)) continue;
    const s = (q.x - p.x) * dir - 0.4 * d;
    if (s > bs) { bs = s; best = q; }
  }
  return best || m.nearestOutfield(p.team, p.x + dir * 46, 0, null);
}

// Ninguém deles perto do caminho da bola (a folga cresce com a distância) nem de quem recebe.
function limpo(m, p, mate) {
  const dx = mate.x - p.x, dz = mate.z - p.z, d = Math.hypot(dx, dz) || 1;
  return !m.players.some((q) => {
    if (q.team === p.team || q.sentOff || q.role === 'GK') return false;
    const a = clamp(((q.x - p.x) * dx + (q.z - p.z) * dz) / d, 0, d);
    return Math.hypot(p.x + dx / d * a - q.x, p.z + dz / d * a - q.z) < 1.8 + 0.11 * a;
  });
}
