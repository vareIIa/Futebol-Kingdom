// Depois da bola: o que o corpo faz quando ela sai do pé. Quem bateu parado passa por
// cima do pé de apoio e dá um passo; quem vinha correndo segue no embalo, abre o corpo
// para a bola, freia para ver o lance, corre atrás do rebote, tropeça ou cai (queda.js).
// O jeito sai da situação (que bola foi, força, velocidade, ângulo, marcação) e de um
// acaso do próprio lance; aqui não se sorteia, então o gerador da partida não muda.
//
// Campos do jogador (player.js), que o desenho também lê (render/anim/gestures/after.js):
//   depT  s desde o contato (-1: nada) · depD até quando o corpo ainda conta do lance
//   depK  que bola foi ('pass' | 'tabela' | 'through' | 'lob' | 'cross' | 'shot' | 'finesse' | 'chip')
//   depJ  o jeito ('passo' | 'segue' | 'abre' | 'freia' | 'olha' | 'rebote' | 'tropeca' | 'cai')
//   depM  até quando ele manda no passo · depP força (0 a 1) · depV variação (0 a 11)
//   depA  rumo da bola, no mundo · depF com que pé · depV0, depH velocidade e rumo dele no contato
//   depB  de onde sai o passo de quem bateu parado: o embalo ou, se ele vinha de lado ou recuando, o corpo
//   depR  tabela: rumo do lugar onde ele quer a bola de volta (tabela.js)
import { Math } from '../core/mat.js';
import { BALL, PLAYER } from '../config.js';
import { HL, ALCANCE } from './campo.js';
import { attackDir } from './sides.js';
import { balanceOf, pressureOn } from './execution.js';
import { angleDiff, clamp, passoDe, smoothstep } from './util.js';
import { cair } from './queda.js';

export const CHUTE = new Set(['shot', 'finesse', 'chip']);
const EMBALO = 0.35;   // nos primeiros instantes o corpo só segue, mesmo que a bola tenha sobrado para ele (s)
const CAI_EM = 0.07;   // do contato até o apoio falhar (s)
const PASSO = 0.72;    // bater parado: quanto dura o passo que vem depois (s)
export const SAIDA = 0.26; // na tabela esse passo já é a arrancada: a corrida começa aqui (s)
const SAI = 0.45;      // chutou correndo com o direcional apertado: leva isso para voltar à corrida (s)

// Acaso do lance, de 0 a 1: sempre o mesmo para o mesmo chute.
export const acaso = (m, p, k) => { const s = Math.sin((p.id + 1) * 12.9898 + (m.kickSeq || 0) * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };

// Bater parado: o corpo passa por cima do pé de apoio e pisa com o pé do chute. O que
// ele anda entre t0 e t1 s depois do contato (x, z em m; fase: o que a passada avança, em
// rad), para o desenho saber onde e quando esse pé cai.
const rumoDoPasso = (p) => p.depB + 0.6 * clamp(angleDiff(p.depB, p.depA), -0.9, 0.9);
const passo = (p, t) => (1.1 + 1.2 * p.depP) * smoothstep(0, 0.2, t) * (1 - 0.72 * smoothstep(0.26, 0.6, t));
const resto = (p, t) => p.depV0 * (1 - smoothstep(0, 0.25, t));
export function andaNoPasso(p, t0, t1, o) {
  const r = rumoDoPasso(p), n = Math.max(1, Math.ceil((t1 - t0) * 60)), h = (t1 - t0) / n;
  o.x = o.z = o.fase = 0; o.rumo = r;
  for (let i = 0; i < n; i++) {
    const t = t0 + (i + 0.5) * h, s = passo(p, t), e = resto(p, t), vx = Math.cos(r) * s + Math.cos(p.depH) * e, vz = Math.sin(r) * s + Math.sin(p.depH) * e, v = Math.hypot(vx, vz);
    o.x += vx * h; o.z += vz * h; o.fase += Math.PI * v * h / passoDe(p, v, false);
  }
  return o;
}

// A bola acabou de sair do pé de p: q é o chute armado (kicks.js), v a velocidade dela.
export function bateu(m, p, q, v) {
  p.depT = -1;
  if (q.kind === 'throw' || p.gkHand) return;
  const s = p.speed, P = clamp(p.kickPower, 0, 1), chute = CHUTE.has(q.kind), a = (k) => acaso(m, p, k), ar = 2 * Math.max(0, v[1]) / BALL.gravity;
  p.depT = 0; p.depK = q.tag === 'cross' ? 'cross' : q.kind; p.depP = P; p.depF = p.kickFoot; p.depV = Math.floor(a(1) * 12);
  p.depA = Math.atan2(v[2], v[0]); p.depV0 = s; p.depH = s > 0.8 ? Math.atan2(p.vz, p.vx) : p.facing;
  p.depB = Math.abs(angleDiff(p.facing, p.depH)) < 1.2 ? p.depH : p.facing;
  p.depD = chute ? 1.8 + 0.5 * a(2) : ar > 0.7 ? clamp(ar + 0.7, 1.3, 2.7) : 1.05 + 0.5 * a(2);
  p.depJ = q.still || s < PLAYER.kickStillSpeed ? 'passo' : p.role === 'GK' ? 'segue' : chute ? doChute(m, p, q, P, s, a) : doPasse(m, p, s, a);
  p.depM = { passo: PASSO, segue: 0.38 + 0.14 * a(4), abre: 0.3, freia: chute ? 1.1 : 0.75 + 0.3 * a(4), olha: 1.2 + 0.3 * a(4), rebote: 1, tropeca: 0.8, cai: CAI_EM + 0.05 }[p.depJ];
}

// Chute correndo: quanto mais forte, embalado, torto e apertado, mais o corpo paga.
function doChute(m, p, q, P, s, a) {
  const corre = smoothstep(2.2, 5.4, s), torto = 1 - balanceOf(p, p.kickAng), aperto = pressureOn(m.players, p), forte = q.kind === 'shot' ? smoothstep(0.4, 1, P) : 0.3 * P;
  const cai = corre * (0.015 + 0.05 * forte + 0.12 * torto * (0.4 + forte) + 0.07 * aperto * torto), trope = corre * (0.05 + 0.1 * forte + 0.2 * torto), r = a(3);
  if (r < cai) return 'cai';
  if (r < cai + trope) return 'tropeca';
  return Math.hypot(attackDir(p.team) * HL - p.x, p.z) < 16 * ALCANCE && a(5) < 0.55 ? 'rebote' : 'freia';
}

// Passe correndo: embalado ele segue; de lado ou para trás, abre o corpo e acompanha a
// bola; livre e sem pressa, freia e vê. No cruzamento, quase sempre olha a área.
function doPasse(m, p, s, a) {
  const vira = Math.abs(angleDiff(p.depH, p.depA)), r = a(3);
  if (p.depK === 'cross') return r < 0.68 ? 'olha' : 'segue';
  if (s > 5.4) return 'segue';
  const calmo = pressureOn(m.players, p) < 0.25 ? 1 : 0.4;
  if (p.depK === 'lob') return r < 0.6 * calmo ? 'freia' : r < 0.8 ? 'abre' : 'segue';
  if (vira > 1.9) return r < 0.35 * calmo ? 'freia' : 'abre';
  return r < (vira > 0.6 ? 0.6 : 0.3) ? 'abre' : r > 1 - 0.18 * calmo ? 'freia' : 'segue';
}

// A cada passo da simulação.
export function depoisAnda(m, p, dt) {
  if (!(p.depT >= 0)) return;
  p.depT += dt;
  if (p.depT > p.depD || p === m.owner || p.sentOff) { p.depT = -1; return; }
  if (p.depJ === 'cai' && p.depT >= CAI_EM && p.action === 'none') { cair(m, p); p.depT = -1; }
}

// Corte de cena: ninguém volta no meio do gesto que estava fazendo.
export function esquece(p) { p.depT = -1; if (p.action === 'queda' || p.action === 'acro') { p.action = 'none'; p.actionT = 0; } }

// Correndo com o direcional apertado, o chute segura um pouco a corrida, que volta aos poucos.
export const tetoDepois = (p) => (p.depT >= 0 && p.depT < SAI && CHUTE.has(p.depK) ? 0.7 + 0.3 * smoothstep(0, SAI, p.depT) : 1);

// O passo dele agora é do lance? Então anda (true). A posse mudou, a bola voltou para ele
// ou o pé que bateu já pousou e ele sai num desmarque: o jogo manda.
export function depoisMove(m, p, dt) {
  const t = p.depT, o = m.owner, J = p.depJ;
  if (!(t >= 0) || t > p.depM || o === p || m.passTarget === p || p.busy) return false;
  if (p.runT > 0 && t > (J === 'passo' ? SAIDA : 0.08)) return false;
  if (t > EMBALO && J !== 'passo' && (o ? o.team !== p.team : m.chasers[p.team] === p)) return false;
  const h = p.depH, vira = angleDiff(h, p.depA), u = t / p.depM, vai = (r, v) => m.steer(p, Math.cos(r), Math.sin(r), v, dt);
  // Anda para r e o corpo se abre para a bola, até L rad, conforme perde velocidade.
  const olhando = (r, L, v) => { const k = smoothstep(v, 0.35 * v, p.speed); if (k > 0) m.faceAng(p, r + k * clamp(angleDiff(r, Math.atan2(m.ball.z - p.z, m.ball.x - p.x)), -L, L), dt, 0.65); };
  switch (J) {
    case 'passo': {
      const r = rumoDoPasso(p), s = passo(p, t), e = resto(p, t);
      p.vx = Math.cos(r) * s + Math.cos(h) * e; p.vz = Math.sin(r) * s + Math.sin(h) * e;
      p.tvx = p.vx; p.tvz = p.vz; p.x += p.vx * dt; p.z += p.vz * dt;
      m.faceAng(p, r, dt, 0.7);
      return true;
    }
    case 'segue': case 'abre': vai(h + 0.3 * clamp(vira, -1.2, 1.2) * smoothstep(0, 1, u), Math.max(2.2, p.depV0 * (0.95 - 0.13 * u))); return true;
    case 'freia': case 'olha': {
      const r = h + 0.25 * clamp(vira, -1.2, 1.2) * smoothstep(0, 0.6, t);
      vai(r, Math.max(1.1, p.depV0 - (J === 'olha' ? 3.4 : CHUTE.has(p.depK) ? 4.6 : 3.8) * t));
      olhando(r, J === 'olha' ? 1.7 : 1.15, 3.9);
      return true;
    }
    case 'rebote': m.steerTo(p, attackDir(p.team) * (HL - 5 * ALCANCE), 0.65 * p.z, Math.max(4.4, 0.92 * p.depV0), dt, 2.5); return true;
    case 'tropeca': vai(h + (p.depF ? -1 : 1) * 0.28 * Math.sin(7 * t) * (1 - u), Math.max(1.4, p.depV0 * (1 - 0.62 * smoothstep(0.05, 0.65, t)))); return true;
    default: m.coast(p, dt); return true; // 'cai': o apoio ainda vai falhar
  }
}
