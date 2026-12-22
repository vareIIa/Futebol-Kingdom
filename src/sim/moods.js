// Humor do lance: quem reage a quê. Lê os eventos que a partida acabou de emitir
// e escreve no jogador p.mood (nome), p.moodT (s desde o começo), p.moodDur, p.moodK
// (qual das versões do gesto) e p.moodX/moodZ (para onde ele olha ou aponta). O
// desenho está em render/anim/gestures/react.js; aqui não se sorteia nada (a versão
// sai do jogador e do número do lance), então o gerador da partida não muda.
//
// Humor nunca atrapalha o jogo: acaba na hora em que o jogador é chamado (bola,
// passe, perseguição, corrida). A exceção é 'caiu', de quem sofreu a falta e a bola
// já está parada: ele fica no chão e levanta (o companheiro cobra).
import { PITCH, PLAYER } from '../config.js';
import { clamp, stepLength } from './util.js';
import { attackDir } from './sides.js';

const HL = PITCH.halfLength;
const dist = (p, x, z) => Math.hypot(p.x - x, p.z - z);

function set(m, p, mood, dur, x = m.ball.x, z = m.ball.z) {
  if (!p || p.sentOff || p.mood === 'caiu') return;
  p.mood = mood; p.moodT = 0; p.moodDur = dur; p.moodX = x; p.moodZ = z;
  p.moodK = (p.id * 5 + m.moodN * 3 + (p.id >> 2)) % 12;
}
const each = (m, team, x, z, r, f) => {
  for (const p of m.players) if (p.team === team && !p.sentOff && dist(p, x, z) < r) f(p);
};

export function moodTick(m, dt, e0) {
  if (m.moodN === undefined) { m.moodN = 0; m.moodShot = null; m.moodPass = null; }
  for (const p of m.players) {
    if (!p.mood) continue;
    p.moodT += dt;
    if (p.mood === 'caiu') {
      const left = p.moodDur - p.moodT;
      if (left > 0 && m.phase !== 'goal') { p.action = 'stun'; p.actionT = left; continue; }
      p.action = 'none'; p.actionT = 0; p.mood = '';
      continue;
    }
    const called = p === m.owner || p === m.passTarget || (m.phase === 'play' && !m.deadBall && (m.chasers[0] === p || m.chasers[1] === p))
      || (p === m.controlled && Math.hypot(p.tvx, p.tvz) > 1) || p.action !== 'none' || p.kickT > 0 || p.jockey
      || (p.moodT > 0.3 && Math.hypot(p.tvx, p.tvz) > PLAYER.jogSpeed * 0.95);
    if (p.moodT > p.moodDur || called) p.mood = '';
  }
  // Passe em curso (quem tocou, para quem): dá sentido à bola que sai ou é cortada.
  const pt = m.passTarget, P = m.moodPass;
  if (pt && m.lastTouch && m.lastTouch !== pt && (!P || P.to !== pt || P.seq !== m.kickSeq)) m.moodPass = { from: m.lastTouch, to: pt, seq: m.kickSeq, t: m.time };
  else if (P && m.owner) {
    if (m.owner.team !== P.from.team && m.owner.role !== 'GK' && m.time - P.t < 4.5 && m.phase === 'play') {
      m.moodN++;
      if (dist(P.from, m.ball.x, m.ball.z) > 5) set(m, P.from, 'errei', 1.2);
      if (P.to !== P.from && dist(P.to, m.ball.x, m.ball.z) > 4) set(m, P.to, 'bronca', 1.2, P.from.x, P.from.z);
    }
    m.moodPass = null;
  }
  for (let i = e0; i < m.events.length; i++) react(m, m.events[i]);
}

function react(m, e) {
  const b = m.ball, S = m.moodShot, P = m.moodPass;
  const recent = S && m.time - S.t < 4;
  const near = (team, x, r, f) => { for (const p of m.players) if (p.team === team && p.role !== 'GK' && !p.sentOff && Math.abs(p.x - x) < r) f(p); };
  switch (e.type) {
    case 'shot': m.moodShot = { p: m.players[e.id], team: e.team, t: m.time, from: P && P.to.id === e.id ? P.from : null }; break;
    case 'goal': case 'halftime': case 'fulltime':
      m.moodShot = m.moodPass = null; m.moodN++;
      for (const p of m.players) p.mood = '';
      break;
    case 'post':
      if (!recent) break;
      m.moodN++;
      set(m, S.p, 'trave', 2.6);
      near(S.team, S.p.x, 26, (p) => { if (p !== S.p) set(m, p, 'lamenta', 1.7); });
      break;
    case 'save': case 'punch':
      if (!recent || S.team === e.team) break;
      m.moodN++;
      set(m, S.p, 'defesa', 2.0);
      near(S.team, S.p.x, 18, (p) => { if (p !== S.p && (p.id + m.moodN) % 2) set(m, p, 'lamenta', 1.4); });
      m.moodSave = m.time;
      break;
    case 'out': {
      m.moodN++;
      if (e.kind === 'goalkick' || e.kind === 'corner') {
        const atk = e.kind === 'corner' ? e.team : 1 - e.team, gx = attackDir(atk) * HL, gk = m.keeper(1 - atk);
        if (recent && S.team === atk) {
          if (S.p.mood !== 'trave') set(m, S.p, 'fora', 2.6);
          if (S.from && S.from !== S.p && (m.moodN & 1)) set(m, S.p, 'valeu', 2.0, S.from.x, S.from.z);
          near(atk, S.p.x, 24, (p) => { if (p !== S.p && p.mood !== 'lamenta') set(m, p, 'lamenta', 1.8); });
          near(1 - atk, gx, 24, (p) => { if ((p.id + m.moodN) % 3 === 0) set(m, p, 'alivio', 1.8, gk ? gk.x : gx, gk ? gk.z : 0); });
        }
        if (gk && gk !== m.owner) set(m, gk, 'comanda', 2.8, gx - attackDir(atk) * 12, 0);
        m.moodShot = null;
      } else if (e.kind === 'offside') {
        if (P) set(m, P.to, 'impedido', 2.2, P.from.x, P.from.z);
        each(m, e.team, b.x, b.z, 22, (p) => { if (p.role === 'DF' && (p.id + m.moodN) % 2) set(m, p, 'braco', 1.5); });
      } else if (e.kind === 'throwin' && P && P.from.team !== e.team && m.time - P.t < 3.5) {
        set(m, P.from, 'errei', 1.8, P.to.x, P.to.z);
        set(m, P.to, m.moodN % 3 ? 'valeu' : 'bronca', 1.7, P.from.x, P.from.z);
      }
      if (e.kind !== 'corner' && e.kind !== 'goalkick') m.moodShot = null;
      m.moodPass = null;
      break;
    }
    case 'foul': {
      const off = m.players[e.id], vic = m.players[e.victim];
      m.moodN++;
      if (m.phase !== 'restart') break; // vantagem: o lance segue
      if (vic !== m.owner && vic.role !== 'GK') {
        set(m, vic, 'caiu', 2.6);
        // Cai no embalo em que vinha (ou empurrado por quem fez a falta), para longe da bola.
        let ux = vic.x - b.x, uz = vic.z - b.z, l = Math.hypot(ux, uz);
        if (l < 0.3) { ux = vic.x - off.x; uz = vic.z - off.z; l = Math.hypot(ux, uz) || 1; }
        vic.vx = ux / l * 3.4; vic.vz = uz / l * 3.4;
      }
      set(m, off, e.card ? 'levou' : 'reclama', 2.6, b.x, b.z);
      each(m, e.team, b.x, b.z, 13, (p) => { if (p !== off && (p.id + m.moodN) % 3 === 0) set(m, p, 'calma', 2.0); });
      each(m, 1 - e.team, b.x, b.z, 16, (p) => { if (p !== vic && p !== m.owner && (p.id + m.moodN) % 3 === 0) set(m, p, 'cartao', 2.2, off.x, off.z); });
      break;
    }
    case 'card': set(m, m.players[e.id], 'levou', 2.8); break;
    case 'injury': if (e.id !== undefined) set(m, m.players[e.id], 'sentiu', 3); break;
  }
}

// Bola parada antes da cobrança: a partida fica congelada um instante. Quem vinha
// correndo freia andando, em vez de travar com a perna no ar.
export function settle(m, dt) {
  for (const p of m.players) {
    if (p === m.owner || p.wall || p.sentOff) continue;
    const s = p.speed;
    if (s > 0.02) {
      const k = Math.max(0, s - 6.5 * dt) / s;
      p.vx *= k; p.vz *= k; p.tvx = 0; p.tvz = 0;
      const lx = Math.max(HL - 0.3, Math.abs(p.px)), lz = Math.max(PITCH.halfWidth - 0.3, Math.abs(p.pz));
      p.x = clamp(p.x + p.vx * dt, -lx, lx); p.z = clamp(p.z + p.vz * dt, -lz, lz);
      p.stride += Math.PI * p.speed * dt / stepLength(p.speed, false);
    }
    if (s < 1.5 && p.mood !== 'caiu') m.face(p, m.ball.x, m.ball.z, dt * 0.5);
  }
}
