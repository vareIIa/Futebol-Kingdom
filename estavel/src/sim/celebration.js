// Fase de gol. Sem comemoração (o padrão), quem marcou solta o embalo e volta trotando, e a bola
// vai logo para o meio. Com ela (Match, comemora), a festa anda em campo: quem marcou corre para a bandeira de
// escanteio (ou a lateral) mais perto, freia e faz a comemoração dele virado para a
// câmera; os companheiros chegam cada um de um jeito, na ordem em que estão perto;
// os de longe se abraçam em dupla; quem sofreu freia, anda um pouco de cabeça baixa
// e para. Ninguém sai do campo e a bola fica na rede. Métodos da partida (match.js
// chama updateCelebration); o desenho é de render/anim/gestures/celebrate.js.
//
// Campos (player.js): p.celeb ('scorer' | 'mate' | 'down'; '' sem comemoração), p.celebKind (id em
// CELEBRATIONS; o companheiro leva a de quem marcou), p.celebPhase ('levanta' | 'run' | 'slide' |
// 'stop', só de quem marcou), p.celebT (s desde o gol, ou desde que levantou: quem chutou
// caindo primeiro fica em pé, e a fase dura mais celebAtraso), p.celebS (s desde que parou),
// p.celebRole (jeito do companheiro) e p.celebQ (id de quem ele procura).
import { Math } from '../core/mat.js';
import { PLAYER, MATCH } from '../config.js';
import { HL, HW } from './campo.js';
import { angleDiff, clamp, stepLength } from './util.js';
import { attackDir } from './sides.js';
import { updateQueda } from './queda.js';
import { atePe, updateAcro } from './acrobatics.js';

// As comemorações, na ordem da tela de criação. player.celebration (elenco) escolhe.
export const CELEBRATIONS = [
  { id: 'aviao', label: 'Avião' },
  { id: 'joelho', label: 'Deslize de joelhos' },
  { id: 'soco', label: 'Soco no ar' },
  { id: 'ceu', label: 'Aponta para o céu' },
  { id: 'abraco', label: 'Chama o abraço' },
  { id: 'escudo', label: 'Bate no escudo' },
  { id: 'ouvido', label: 'Ouve a torcida' },
  { id: 'arqueiro', label: 'Arco e flecha' },
  { id: 'maestro', label: 'Maestro' },
  { id: 'pipa', label: 'Empina pipa' },
  { id: 'remada', label: 'Remada' },
  { id: 'danca', label: 'Dancinha' },
];
const IDS = CELEBRATIONS.map((c) => c.id);
// Quanto o show dura parado antes de o abraço fechar (s): até lá os companheiros
// param em volta (na dança e na remada, entram nela).
const SHOW = { aviao: 0, joelho: 0.7, soco: 0.4, ceu: 0.9, abraco: 0, escudo: 0.9, ouvido: 1.1, arqueiro: 1.5, maestro: 1.8, pipa: 1.8, remada: 9, danca: 9 };
const ROLES = ['abraca', 'lado', 'pula', 'cabeca', 'aponta', 'palmas'];
const GAP = { abraca: 0.4, lado: 0.46, pula: 1.15, cabeca: 0.62, aponta: 2.1, palmas: 1.7 }; // distância de cada jeito (m)
const IN = 1.5; // folga das linhas para quem corre
const VOLTA = 12; // sem comemoração: para onde quem marcou começa a voltar (m)

export const celebrationMethods = {
  // Gol de `team`; lt: último a tocar na bola.
  startCelebration(team, lt) {
    let sc = lt && lt.team === team && lt.role !== 'GK' && !lt.sentOff ? lt : null;
    if (!sc) sc = this.nearestOutfield(team, this.ball.x, this.ball.z, null); // gol contra: o mais perto
    const festa = this.comemora;
    this.celebBy = sc && festa ? sc.id : -1; this.celebAtraso = 0;
    const goals = this.score[0] + this.score[1];
    for (const p of this.players) {
      p.celeb = ''; p.celebKind = ''; p.celebT = 0; p.celebS = 0; p.celebPhase = ''; p.celebRole = ''; p.celebQ = -1;
      if (p.sentOff) continue;
      p.celeb = p.team !== team ? 'down' : !festa ? '' : p === sc ? 'scorer' : 'mate';
      // Quem vai andar: alguns passos de volta para o próprio campo.
      const dir = attackDir(p.team);
      p.celebX = clamp(p.x - dir * (p.celeb ? 4 : VOLTA), -HL + IN, HL - IN); p.celebZ = clamp(p.z * 0.92, -HW + IN, HW - IN);
    }
    if (!sc || !festa) return;
    // A do personagem, se ele tem uma; senão varia de gol para gol (sem sorteio: não
    // mexe no gerador da partida).
    const kind = sc.celebKind = IDS.includes(sc.celebration) ? sc.celebration : IDS[(sc.id * 5 + goals * 7) % IDS.length];
    sc.celebPhase = 'run';
    if (sc.action === 'acro') { sc.celebPhase = 'levanta'; this.phaseT += this.celebAtraso = atePe(sc); } // ainda no ar
    else if (sc.action === 'queda') {
      sc.celebPhase = 'levanta';
      if (sc.quedaT < sc.quedaS - 0.3) { sc.quedaF -= sc.quedaS - sc.quedaT - 0.3; sc.quedaS = sc.quedaT + 0.3; } // (viu entrar: levanta já)
      this.phaseT += this.celebAtraso = Math.max(0, sc.quedaF - sc.quedaT);
    }
    // Rumo: bandeira de escanteio mais perto (perto do gol) ou a lateral.
    const sx = Math.sign(sc.x) || 1, sz = Math.sign(sc.z) || (sc.id & 1 ? 1 : -1);
    const tx = Math.abs(sc.x) > HL - 24 ? sx * (HL - 3) : sc.x + sx * 6, tz = sz * (HW - 3);
    const dx = tx - sc.x, dz = tz - sc.z, d = Math.hypot(dx, dz) || 1;
    // Distância que cabe no tempo de corrida (arrancada e freada inclusas); a do
    // joelho soma o deslize.
    let L = MATCH.celebSpeed * MATCH.celebRun[kind] * 0.72;
    if (kind === 'joelho') L += MATCH.celebSpeed * MATCH.celebSpeed / (2 * MATCH.celebSlide) * 0.7;
    L = Math.min(d, Math.max(4, L));
    sc.celebX = clamp(sc.x + dx / d * L, -HL + IN, HL - IN);
    sc.celebZ = clamp(sc.z + dz / d * L, -HW + IN, HW - IN);
    // Companheiros: os seis que chegam antes, um jeito para cada; os outros, em dupla
    // com o mais perto, ou sozinhos.
    const far = (p) => Math.hypot(p.x - sc.celebX, p.z - sc.celebZ);
    const mates = this.players.filter((p) => p.celeb === 'mate' && p.role !== 'GK').sort((a, b) => far(a) - far(b));
    const rest = [];
    mates.forEach((p, i) => {
      p.celebKind = kind;
      if (i < ROLES.length && far(p) < 34) { p.celebRole = ROLES[i]; p.celebQ = sc.id; } else rest.push(p);
    });
    while (rest.length) {
      const p = rest.shift();
      let best = -1, bd = 22;
      rest.forEach((q, i) => { const e = Math.hypot(q.x - p.x, q.z - p.z); if (e < bd) { bd = e; best = i; } });
      if (best < 0) { p.celebRole = 'longe'; continue; }
      const q = rest.splice(best, 1)[0];
      p.celebRole = q.celebRole = 'par'; p.celebQ = q.id; q.celebQ = p.id;
    }
  },

  updateCelebration(dt) {
    const sc = this.celebBy >= 0 ? this.players[this.celebBy] : null;
    for (const p of this.players) {
      if (p.sentOff) continue;
      if (p.action === 'acro') { updateAcro(p, dt); continue; }
      if (p.action === 'queda') { updateQueda(this, p, dt); if (p.action === 'queda') continue; }
      if (p.celebPhase === 'levanta') p.celebPhase = 'run';
      p.celebT += dt;
      if (p.celeb === 'down' && p.role === 'GK' && this.celebBeaten(p, dt)) continue;
      p.action = 'none';
      if (p.celeb === 'scorer') this.celebScorer(p, dt);
      else if (p.celeb === 'mate') this.celebMate(p, sc, dt);
      else if (p.celeb) this.celebDown(p, dt);
      else this.celebVolta(p, dt);
    }
    this.celebApart();
    for (const p of this.players) {
      if (p.sentOff) continue;
      // Ninguém sai do campo (quem já estava fora, no gol, não é empurrado).
      const lx = Math.max(HL - 0.4, Math.abs(p.px)), lz = Math.max(HW - 0.4, Math.abs(p.pz));
      p.x = clamp(p.x, -lx, lx); p.z = clamp(p.z, -lz, lz);
      // Passada (o desenho mexe as pernas por ela); deslizando de joelhos não há passo.
      const s = p.speed;
      if (p.celebPhase !== 'slide') p.stride += (Math.PI * s * dt) / stepLength(s, false);
    }
  },

  // Espaço entre os corpos: quem se abraça chega mais perto do que os outros (bodies.js) ficam.
  celebApart() {
    const ps = this.players;
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], c = ps[j], dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz);
      const min = a.celebQ === c.id || c.celebQ === a.id ? 0.38 : a.celeb === 'mate' && c.celeb === 'mate' ? 0.55 : PLAYER.radius * 2;
      if (d >= min || d < 1e-4) continue;
      // (Quem marcou não é empurrado: a comemoração dele fica no lugar.)
      const e = min - d, wa = a.celeb === 'scorer' ? 0 : c.celeb === 'scorer' ? 1 : 0.5;
      a.x -= dx / d * e * wa; a.z -= dz / d * e * wa; c.x += dx / d * e * (1 - wa); c.z += dz / d * e * (1 - wa);
    }
  },

  // Freia suave até parar em (tx, tz): velocidade que ainda dá para frear a dec m/s².
  celebGo(p, tx, tz, top, dec, dt, tol = 0.25) {
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d < tol) { this.steer(p, 0, 0, 0, dt); return d; }
    this.steer(p, dx, dz, Math.min(top, Math.sqrt(2 * dec * Math.max(0, d - tol * 0.8))), dt);
    return d;
  },

  // Sem passos: a velocidade cai a dec m/s² (freada no fim da corrida, deslize).
  celebCoast(p, dec, dt) {
    const s = p.speed, ns = Math.max(0, s - dec * dt);
    if (s > 1e-4) { p.vx *= ns / s; p.vz *= ns / s; }
    p.tvx = p.vx; p.tvz = p.vz;
    p.x += p.vx * dt; p.z += p.vz * dt;
    return ns;
  },

  celebScorer(p, dt) {
    const k = p.celebKind;
    if (p.celebPhase !== 'run') p.celebS += dt;
    if (p.celebPhase === 'slide') {
      if (this.celebCoast(p, MATCH.celebSlide, dt) <= 0) p.celebPhase = 'stop';
      return;
    }
    if (p.celebPhase === 'stop') {
      this.steer(p, 0, 0, 0, dt);
      // Parado, vira para a câmera (sempre do lado +z), um pouco para o meio do campo.
      // Quando o abraço chega, vira para quem o abraça.
      const h = SHOW[k] < 5 && this.players.find((q) => q.celebRole === 'abraca'), near = h && p.celebS > SHOW[k] && Math.hypot(h.x - p.x, h.z - p.z) < 1.7;
      if (k !== 'joelho') this.faceAng(p, near ? Math.atan2(h.z - p.z, h.x - p.x) : Math.atan2(1, -Math.sign(p.x) * 0.55), dt);
      return;
    }
    const dx = p.celebX - p.x, dz = p.celebZ - p.z, d = Math.hypot(dx, dz);
    // Joelho: na hora em que dá para parar deslizando, cai de joelhos e desliza.
    if (k === 'joelho' && p.speed > 3.2 && d < p.speed * p.speed / (2 * MATCH.celebSlide) + 0.2) { p.celebPhase = 'slide'; return; }
    if (p.celebT > MATCH.celebRun[k] + 0.8) { if (this.celebCoast(p, MATCH.celebDecel * 1.5, dt) <= 0) p.celebPhase = 'stop'; return; }
    this.celebGo(p, p.celebX, p.celebZ, MATCH.celebSpeed, MATCH.celebDecel, dt);
    if (d < 0.3 && p.speed < 0.5) p.celebPhase = 'stop';
  },

  celebMate(p, sc, dt) {
    // Reage um instante depois (cada um no seu tempo): até lá segue embalado, freando.
    if (p.celebT < 0.2 + (p.id % 5) * 0.09) { this.celebCoast(p, 3, dt); return; }
    if (p.role === 'GK') {
      // Goleiro: uns metros correndo para fora da área, vibrando.
      const dir = attackDir(p.team);
      this.celebGo(p, clamp(p.celebX + dir * 10, -HL + IN, HL - IN), p.celebZ, PLAYER.jogSpeed * 0.8, 3, dt);
      return;
    }
    if (p.celebRole === 'longe' || !sc) { this.celebCoast(p, 4, dt); this.face(p, sc ? sc.x : 0, sc ? sc.z : 0, dt, 0.5); return; }
    const q = this.players[p.celebQ], dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 1;
    if (p.celebRole === 'par') {
      this.celebGo(p, q.x + dx / d * GAP.abraca, q.z + dz / d * GAP.abraca, PLAYER.jogSpeed, 4, dt, 0.06);
      if (d < 3) this.face(p, q.x, q.z, dt, 0.6);
      return;
    }
    // Vai para onde ele vai parar, pelo lado de onde vem, sem ficar em cima de quem
    // chega antes (cada um abre um ângulo para o de trás na ordem).
    const run = sc.celebPhase === 'run', cx = run ? sc.celebX : sc.x, cz = run ? sc.celebZ : sc.z;
    let a = Math.atan2(p.z - cz, p.x - cx), gap = GAP[p.celebRole];
    const n = ROLES.indexOf(p.celebRole), kind = sc.celebKind;
    if (kind === 'remada' && n < 3) {
      // Entra no barco: senta atrás dele, em fila.
      const back = sc.facing + Math.PI, r = 0.95 * (n + 1);
      this.celebGo(p, sc.x + Math.cos(back) * r, sc.z + Math.sin(back) * r, PLAYER.sprintSpeed * 0.9, MATCH.celebDecel, dt, 0.12);
      if (p.speed < 1) this.faceAng(p, sc.facing, dt);
      p.celebS = p.speed < 0.3 && Math.hypot(p.x - sc.x, p.z - sc.z) < 3.4 ? p.celebS + dt : 0;
      return;
    }
    // Enquanto o show dura, a roda fica aberta.
    if (run || sc.celebS < SHOW[kind]) gap = Math.max(gap, kind === 'danca' ? 1.35 : 1.7);
    for (const o of this.players) {
      const m = o.celebQ === sc.id ? ROLES.indexOf(o.celebRole) : 9;
      if (m >= n) continue;
      const df = angleDiff(Math.atan2(o.z - cz, o.x - cx), a);
      if (Math.abs(df) < 1.0) a += (Math.sign(df) || (n & 1 ? 1 : -1)) * (1.0 - Math.abs(df));
    }
    const tx = clamp(cx + Math.cos(a) * gap, -HL + 0.5, HL - 0.5), tz = clamp(cz + Math.sin(a) * gap, -HW + 0.5, HW - 0.5);
    this.celebGo(p, tx, tz, d > 9 ? PLAYER.sprintSpeed * 0.92 : PLAYER.jogSpeed, MATCH.celebDecel, dt, 0.08);
    // Dançando, olha para o mesmo lado que ele; senão, para ele.
    if (kind === 'danca' && !run && d < 2) this.faceAng(p, sc.facing, dt);
    else if (d < 3) this.face(p, sc.x, sc.z, dt, 0.6);
    p.celebS = p.speed < 0.5 && d < 2.6 ? p.celebS + dt : 0;
  },

  // Goleiro vencido: o mergulho segue até o chão (e quem foi pego no contrapé cai
  // atrasado, com a bola já na rede); fica deitado e se levanta devagar.
  celebBeaten(p, dt) {
    if (p.celebT <= dt * 1.5 && !p.busy && Math.abs(this.ball.z - p.z) > 0.9) this.startDive(p, this.ball.z, 0.35, clamp(this.ball.y, 0.3, 1.6));
    if (p.action !== 'dive' && !(p.downT > 0)) return false;
    p.actionT -= dt;
    if (p.action === 'dive') { this.updateDive(p, dt); if (p.action !== 'dive') p.actionT = p.downT = p.downT0 = 2.3; }
    return true;
  },

  // Sem comemoração: cada um solta o embalo do lance no seu tempo e volta trotando.
  celebVolta(p, dt) {
    if (p.role === 'GK') this.steer(p, 0, 0, 0, dt);
    else if (p.celebT < 0.4 + (p.id % 5) * 0.12) this.celebCoast(p, 4, dt);
    else this.celebGo(p, p.celebX, p.celebZ, PLAYER.jogSpeed * 0.75, 3, dt);
  },

  // Time que sofreu: freia sem tranco; um em cada três ainda anda uns passos de
  // volta, cabisbaixo; os outros ficam.
  celebDown(p, dt) {
    if (p.celebT < 1.1 && p.speed > 0.15) { this.celebCoast(p, 6, dt); return; }
    if (p.role !== 'GK' && p.id % 3 === 0 && p.celebT < 3.6) { this.celebGo(p, p.celebX, p.celebZ, 1.2, 2, dt); return; }
    this.steer(p, 0, 0, 0, dt);
  },
};
