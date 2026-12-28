// A cabeça do time de quadra (campo.js, QUADRA): de um a cinco de cada lado. Aqui não há linha,
// ponta nem bloco; há quem tem a bola, quem se mostra para recebê-la, quem fica para trás e quem
// marca quem. ai.js e match.js chamam estas funções no lugar das do campo (tactics*.js,
// ai-attack.js, ai-ball.js, ai-defense.js). O duelo, o drible, a condução, o passe e o chute são os
// mesmos.
//
// Por time (estado): bola (onde ela está, no sentido do ataque, e de que lado; meta: na mão do
// goleiro) · ultimo (sem goleiro, quem guarda o gol) · caca, de (quem vai na bola, e em quem) · veio, veioEm (de quem a
// bola veio). No jogador: qVaga, qJeito o que ele faz sem a bola, e até quando (qAte) · qx, qz
// para onde vai · qT passo em que repensa · qVai quanto ainda corre depois de tocar · qVem até
// quando vem buscar · mark quem ele marca.
import { Math } from '../core/mat.js';
import { PLAYER, AI_PLAY as AP, QUADRA_IA as Q, RUA } from '../config.js';
import { CAMPO, HL, HW, GHW, PAREDE } from './campo.js';
import { attackDir } from './sides.js';
import { clamp, distPointSeg, smoothstep, naMao } from './util.js';
import { tempoAte } from './motion.js';
import { noChao } from './queda.js';
import { aiTackle, duel, fechaChute, follow } from './ai-duel.js';
import { comBola, dribbleSit, faceGoal, nearestOpponent, rumo, tryDribble } from './ai-ball.js';
import { peloMuro } from './rua.js';

const TOP = PLAYER.sprintSpeed;
const PASSE = 10.5; // velocidade média de um passe de quadra (m/s)

const novo = () => ({ bola: { x: 0, z: 0, lado: 1, k: 1, meta: false }, ultimo: -1, caca: -1, de: -1, veio: -1, veioEm: -9 });
function estado(m, T) {
  if (!m.qd) m.qd = [novo(), novo()];
  return m.qd[T];
}
const daLinha = (p) => p.role !== 'GK' && !p.sentOff;

// ---------- o que cada lugar vale ----------

// Quanto do gol se vê de (rx, z), no sentido do ataque: 1 a quatro metros, de frente.
function abertura(rx, z) {
  const d = Math.max(0.4, HL - rx);
  return clamp((Math.atan2(GHW - z, d) + Math.atan2(GHW + z, d)) / (2 * Math.atan2(GHW, 4)), 0, 1.25);
}

function maisPerto(m, T, x, z, max = 5) {
  let d = max;
  for (const q of m.players) if (q.team !== T && daLinha(q)) d = Math.min(d, Math.hypot(q.x - x, q.z - z));
  return d;
}

// Ter a bola ali: gol à vista, adiantado, sem ninguém em cima.
const valor = (m, T, x, z) => { const rx = x * attackDir(T); return abertura(rx, z) + Q.sobe * (rx + HL) / (2 * HL) + 0.17 * maisPerto(m, T, x, z, 3.5); };

// Folga (s) de uma bola rasteira de (ax, az) a (bx, bz): quanto antes ela passa de quem a
// cortaria. Negativa: cortam.
export function folga(m, T, ax, az, bx, bz, v = PASSE) {
  const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz) || 0.01;
  let f = 2;
  for (const q of m.players) {
    if (q.team === T || q.sentOff || noChao(q)) continue;
    if (distPointSeg(q.x, q.z, ax, az, ax + dx / d * Math.min(d, 1.6), az + dz / d * Math.min(d, 1.6)) < 0.5) return -1; // em cima da saída
    for (const u of [0.25, 0.5, 0.75, 1]) {
      const x = ax + dx * u, z = az + dz * u;
      const t = Math.max(0, Math.hypot(q.x + q.vx * 0.15 - x, q.z + q.vz * 0.15 - z) - (u < 1 ? 0.7 : 1)) / 7 + 0.14;
      f = Math.min(f, t - u * d / v - 0.05);
    }
  }
  return f;
}

// O gol visto de (x, z): a maior janela livre entre as traves. l: largura dela (m) · z: o meio.
const JAN = { l: 0, z: 0 }, N = 13;
export function janela(m, T, x, z) {
  const gx = attackDir(T) * HL, d = Math.hypot(gx - x, z) || 1, passo = 2 * (GHW - 0.13) / (N - 1);
  JAN.l = 0; JAN.z = 0;
  let ini = -1;
  for (let i = 0; i <= N; i++) {
    let livre = i < N;
    if (livre) {
      const zz = -GHW + 0.13 + i * passo;
      for (const q of m.players) {
        if (q.team === T || q.sentOff) continue;
        const dq = Math.hypot(q.x - x, q.z - z);
        // O goleiro alcança mais quanto mais longe é o chute.
        const w = q.role === 'GK' ? 0.5 + 0.75 * smoothstep(3, 11, d) : 0.42;
        if (dq > 0.3 && dq < d + 0.4 && distPointSeg(q.x + q.vx * 0.12, q.z + q.vz * 0.12, x, z, gx, zz) < w) { livre = false; break; }
      }
    }
    if (livre && ini < 0) ini = i;
    if (!livre && ini >= 0) {
      const l = (i - 1 - ini) * passo + 0.26;
      if (l > JAN.l) { JAN.l = l; JAN.z = -GHW + 0.13 + (ini + i - 1) / 2 * passo; }
      ini = -1;
    }
  }
  return JAN;
}

// ---------- plano do time (uma vez por passo) ----------

export function planoDaQuadra(m, dt) {
  m.cadaHumano(() => pedidos(m));
  for (const T of [0, 1]) {
    const S = estado(m, T);
    for (const p of m.players) {
      if (p.team !== T) continue;
      p.mark = null; p.cover = false; p.support = false; p.call = false; p.tacPress = false;
      if (p.burstT > 0) p.burstT -= dt;
      if (p.qVai > 0) p.qVai -= dt;
    }
    if (m.possessionTeam() !== T) defende(m, T, S); else if ((m.tick + T * 5) % 10 === 0) reparte(m, T, S);
  }
}

// O humano com a bola manda correr (LB) ou vir buscar (RB) quem está na direção do comando.
function pedidos(m) {
  const c = m.controlled, i = m.input;
  if (!c || (!i.cueRun && !i.cueShort) || m.owner !== c || c.kick || m.charge > 0) return;
  let best = null, bs = -Infinity;
  for (const q of m.players) {
    if (q.team !== c.team || q === c || !daLinha(q) || q.hum || q.busy) continue;
    const dx = q.x - c.x, dz = q.z - c.z, d = Math.hypot(dx, dz) || 1, s = (dx * i.moveX + dz * i.moveZ) / d * 3 - d * 0.05;
    if (s > bs) { bs = s; best = q; }
  }
  if (!best) return;
  best.qVai = i.cueRun ? 1.8 : 0; best.qVem = i.cueShort ? m.time + 1.6 : 0; best.qT = 0;
}

// ---------- sem a bola, com o time ----------

// As vagas em volta de quem tem a bola, no sentido do ataque (x para a frente). s: o lado dela;
// k: tamanho da quadra (1: futsal). Cada uma tem dois jeitos; quem espera demais num passa ao
// outro, e é isso que mantém o time rodando.
const VAGAS = {
  // Atrás da bola: no meio, para recomeçar; ou aberto na diagonal, para virar o jogo.
  cobre: [(b, s, k) => [b.x - 4.8 * k, b.z * 0.3 - s], (b, s, k) => [b.x - 2.6 * k, -s * HW * 0.55]],
  // Do outro lado: aberto na linha; ou fechando no segundo pau.
  abre: [(b, s, k) => [b.x + 2.6 * k, -s * HW * 0.76], (b) => [Math.max(b.x + 1, HL - 1.7), -Math.sign(b.z || 1) * (GHW + 0.3)]],
  // Na frente: o pivô, de costas para o gol; ou a paralela, na beira do lado da bola.
  fura: [(b, s, k) => [Math.max(b.x + 7.5 * k, HL * 0.45), -s * HW * 0.12], (b, s, k) => [b.x + 6 * k, s * HW * 0.76]],
};
// Com o goleiro (a bola na mão dele): abre dos dois lados, e um na meia quadra.
const SAIDA = {
  cobre: (b, s) => [-HL + 4.2 * b.k, s * HW * 0.62],
  abre: (b, s) => [-HL + 6.5 * b.k, -s * HW * 0.7],
  fura: (b, s) => [HL * 0.05, s * HW * 0.2],
};
const JOGO = [[], ['fura'], ['cobre', 'fura'], ['cobre', 'abre', 'fura']]; // as que se usam, por quantos estão sem a bola

function alvo(p, bola, dir) {
  const s = bola.lado, [x, z] = bola.meta ? SAIDA[p.qVaga](bola, s) : VAGAS[p.qVaga][p.qJeito](bola, s, bola.k);
  return { x: clamp(x, -HL + 1.4, HL - 1.3) * dir, z: clamp(z, -HW + 0.9, HW - 0.9) };
}

// Quem faz o quê: cada vaga para o mais perto dela, e quem já a tem fica com ela.
function reparte(m, T, S) {
  const o = m.owner && m.owner.team === T ? m.owner : m.passTarget && m.passTarget.team === T ? m.passTarget : null, dir = attackDir(T), B = S.bola;
  const bx = o ? o.x + o.vx * 0.35 : m.ball.x, bz = o ? o.z + o.vz * 0.35 : m.ball.z;
  B.x = clamp(bx, -HL, HL) * dir; B.z = clamp(bz, -HW, HW); B.k = clamp(HL / 20, 0.55, 1);
  B.meta = !!o && o.role === 'GK';
  if (Math.abs(B.z) > 1.2) B.lado = Math.sign(B.z);
  const L = m.players.filter((p) => p.team === T && daLinha(p) && p !== o), vagas = JOGO[Math.min(3, L.length)].slice();
  while (vagas.length < L.length) vagas.push('abre');
  // O humano escolhe o lugar dele: a vaga mais perto conta como preenchida.
  for (const h of L.filter((p) => p.hum)) {
    let i = 0, bd = Infinity;
    vagas.forEach((v, k) => { h.qVaga = v; h.qJeito = 0; const a = alvo(h, B, dir), d = Math.hypot(a.x - h.x, a.z - h.z); if (d < bd) { bd = d; i = k; } });
    h.qVaga = vagas.splice(i, 1)[0];
  }
  const livres = L.filter((p) => !p.hum);
  for (const v of vagas) {
    let best = null, bd = Infinity;
    for (const p of livres) {
      const era = p.qVaga; p.qVaga = v;
      const a = alvo(p, B, dir), d = Math.hypot(a.x - p.x, a.z - p.z) - (era === v ? 2.6 : 0);
      p.qVaga = era;
      if (d < bd) { bd = d; best = p; }
    }
    if (best.qVaga !== v) { best.qVaga = v; best.qJeito = m.rng() < 0.5 ? 0 : 1; best.qT = 0; best.qAte = m.time + Q.roda[0] + (Q.roda[1] - Q.roda[0]) * m.rng(); }
    livres.splice(livres.indexOf(best), 1);
  }
}

// Quanto vale esperar a bola em (x, z). A: o ponto da vaga dele.
function nota(m, p, x, z, B, dir, A) {
  if (Math.abs(x) > HL - 0.8 || Math.abs(z) > HW - 0.7) return -99;
  const T = p.team, bx = B.x * dir, bz = B.z, rx = x * dir, d = Math.hypot(x - bx, z - bz) || 0.01, vai = p.qVai > 0;
  let s = -0.4 * Math.max(0, Q.perto - d), linha = 1.8, livre = 3.4;
  for (const q of m.players) {
    if (q.sentOff || q === p || q === m.owner) continue;
    if (q.team === T) {
      if (q.role === 'GK' || q === m.passTarget) continue;
      // (De quem já decidiu para onde vai conta o destino, não o lugar.)
      const fixo = q.hum || !q.qT, ex = fixo ? q.x : q.qx, ez = fixo ? q.z : q.qz;
      s -= 0.4 * Math.max(0, Q.entre - Math.hypot(ex - x, ez - z));
      continue;
    }
    const qx = q.x + q.vx * 0.3, qz = q.z + q.vz * 0.3, along = ((qx - bx) * (x - bx) + (qz - bz) * (z - bz)) / d;
    if (q.role !== 'GK') livre = Math.min(livre, Math.hypot(qx - x, qz - z));
    if (along > 0.2 && along < d + 0.6) linha = Math.min(linha, distPointSeg(qx, qz, bx, bz, x, z) - clamp(along * 0.1, 0, 0.7));
  }
  s += 0.8 * linha + 0.34 * livre - Q.viagem * Math.hypot(x - p.x, z - p.z);
  if (vai) return s + 1.3 * abertura(rx, z) + 0.16 * clamp(rx - B.x, -6, 6);
  return s + 0.6 * abertura(rx, z) - Q.puxa * Math.hypot(x - A.x, z - A.z);
}

const OITO = Math.PI / 4;
function escolheLugar(m, p, S) {
  const dir = attackDir(p.team), B = S.bola;
  if (!p.qVaga) { reparte(m, p.team, S); p.qVaga ||= 'fura'; } // (com a bola no pé dele não entra na conta)
  // Cansou de esperar ali: o outro jeito da mesma vaga.
  if (m.time > p.qAte) { p.qJeito = 1 - p.qJeito; p.qAte = m.time + Q.roda[0] + (Q.roda[1] - Q.roda[0]) * m.rng(); }
  const A = p.qVai > 0 ? { x: B.x * dir, z: B.z } : alvo(p, B, dir);
  let bestX = p.qx, bestZ = p.qz, bs = p.qT ? nota(m, p, p.qx, p.qz, B, dir, A) + Q.fica : -99;
  const ve = (x, z) => { const s = nota(m, p, x, z, B, dir, A); if (s > bs) { bs = s; bestX = x; bestZ = z; } };
  const a0 = m.rng() * OITO, raios = p.qVai > 0 ? [3.5, 5.5, 8] : [1.4, 2.8];
  ve(A.x, A.z);
  for (const r of raios) for (let k = 0; k < 8; k++) { const a = a0 + k * OITO; ve(A.x + Math.cos(a) * r, A.z + Math.sin(a) * r); }
  if (p.qVai > 0) for (const s of [-1, 1]) ve(dir * (HL - 1.5), s * (GHW + 0.4)); // no pé da trave, para a bola que cruza a frente do gol
  p.qx = bestX; p.qz = bestZ;
  p.qT = m.tick + Math.round((Q.pensa[0] + (Q.pensa[1] - Q.pensa[0]) * m.rng()) * 60);
}

export function seMostra(m, p, dt) {
  const S = estado(m, p.team), o = m.owner;
  if (o && m.time < (p.qVem || 0)) { // chamado: vem buscar no pé
    const d = Math.hypot(o.x - p.x, o.z - p.z) || 1, k = Math.max(0, d - 2.6) / d;
    p.call = true;
    return m.steerTo(p, p.x + (o.x - p.x) * k, p.z + (o.z - p.z) * k, TOP, dt);
  }
  if (m.tick >= p.qT) escolheLugar(m, p, S);
  const d = Math.hypot(p.qx - p.x, p.qz - p.z), corre = p.qVai > 0 || d > 3.2 || (o && d > 1.8 && maisPerto(m, o.team, o.x, o.z, 3) < 2.2);
  // Livre e perto do gol: levanta o braço.
  p.call = !!o && d < 1.5 && abertura(p.x * attackDir(p.team), p.z) > 0.5 && maisPerto(m, p.team, p.x, p.z, 3) > 2;
  m.steerTo(p, p.qx, p.qz, corre ? TOP : PLAYER.jogSpeed, dt, corre ? 2 : 0);
}

// Lugar de quem tem a vaga fixa (solo.js): onde a IA se mostraria no lugar dele.
export function lugarNaQuadra(m, p) {
  const S = estado(m, p.team);
  if (m.tick >= p.qT) escolheLugar(m, p, S);
  return { x: p.qx, z: p.qz };
}

// Acabou de tocar para c: corre para receber de volta, à frente.
export function tocouESaiu(m, p, c, pedida) {
  const S = estado(m, p.team);
  S.veio = p.id; S.veioEm = m.time;
  if (p.role === 'GK' || (!pedida && p.qVaga === 'cobre' && m.lados > 2)) return;
  p.qVai = pedida ? Q.vai * 1.5 : Q.vai; p.qT = 0;
}

// ---------- sem a bola, defendendo ----------

// Quem vai na bola. No comando do humano a bola é dele: se ele está no lance, os outros marcam.
export function cacador(m, T) {
  const S = estado(m, T), b = m.ball, dir = attackDir(T), o = m.owner, on = o ? o.id : -1;
  const pt = !o && m.passTarget && m.passTarget.team !== T ? m.passTarget : null;
  let best = null, bs = Infinity, hum = null;
  for (const p of m.players) {
    if (p.team !== T || !daLinha(p) || p.busy) continue;
    let s;
    if (o && m.adiantada(o)) s = m.intercept(p).t;
    else if (o) {
      s = tempoAte(p, o.x + o.vx * 0.3 - dir * 1.1, o.z + o.vz * 0.3, TOP, 1, 0.6);
      const past = (p.x - o.x) * dir;
      if (past > 0.4 && m.lados > 1) s += 0.45 + Math.min(0.6, past * 0.12); // ficou do lado errado da bola
      if (p.id === S.ultimo) s += 0.25;
    } else s = m.intercept(p).t + Math.hypot(b.x - p.x, b.z - p.z) * 0.01;
    if (p.id === S.caca && S.de === on) s -= 0.3;
    if (p.hum) { if (p.hum.lock ? m.soloAway(p.hum) < 0.5 : true) hum = { p, s }; continue; }
    if (s < bs) { bs = s; best = p; }
  }
  S.caca = best ? best.id : -1; S.de = on;
  // O humano chega antes, ou já está em cima: o companheiro cobre em vez de dobrar.
  if (hum && best && o && hum.s < bs + 0.15 && Math.hypot(hum.p.x - o.x, hum.p.z - o.z) < 3.6 && !best.helpPress) best = null;
  if (best && pt && m.intercept(best).t > m.intercept(pt).t - AP.cutLead / m.levelOf(T).cut) best = null; // não corta: espera marcando
  return best;
}

function defende(m, T, S) {
  const dir = attackDir(T), gx = -dir * HL, ch = m.chasers[T], o = m.owner && m.owner.team !== T ? m.owner : m.passTarget && m.passTarget.team !== T ? m.passTarget : null;
  const livres = m.players.filter((p) => p.team === T && daLinha(p) && !p.hum && p !== ch && !p.helpPress && !p.busy);
  // Sem goleiro, o mais recuado guarda o gol.
  S.ultimo = -1;
  if (!CAMPO.goleiro && m.lados > 2 && livres.length > 1) {
    let u = null, bd = Infinity;
    for (const p of livres) { const d = Math.hypot(p.x - gx, p.z) - (p.id === S.eraUltimo ? 1.5 : 0); if (d < bd) { bd = d; u = p; } }
    S.ultimo = u.id;
  }
  S.eraUltimo = S.ultimo;
  // Um para cada um, o mais perigoso primeiro. Quem o humano já marca fica com ele.
  const A = m.players.filter((q) => q.team !== T && daLinha(q) && q !== o);
  A.sort((a, c) => Math.hypot(a.x - gx, a.z) - Math.hypot(c.x - gx, c.z) || a.id - c.id);
  for (const q of A) {
    if (m.hum[T].some(({ controlled: h }) => h && h !== ch && Math.hypot(h.x - q.x, h.z - q.z) < 2.2)) continue;
    let best = null, bd = Infinity;
    for (const p of livres) {
      if (p.mark || p.id === S.ultimo) continue;
      const d = Math.hypot(p.x - q.x, p.z - q.z) - (p.markWas === q.id ? 1.6 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) best.mark = q;
  }
  for (const p of livres) { p.markWas = p.mark ? p.mark.id : -1; p.cover = !p.mark && p.id !== S.ultimo; }
}

// Alguém do time entre a bola e o gol, atrás de p.
function coberto(m, p, gx) {
  const b = m.ball, dp = Math.hypot(p.x - gx, p.z);
  return m.players.some((q) => q !== p && q.team === p.team && !q.sentOff && !noChao(q) && Math.hypot(q.x - gx, q.z) < dp - 0.8 && distPointSeg(q.x, q.z, b.x, b.z, gx, 0) < 1.5);
}

// Ficou para trás da bola, sem goleiro e sem ninguém atrás dele: correr do lado de quem a leva
// só acompanha o gol. Passa por fora e volta a ficar entre a bola e a trave; dali é que se marca.
function voltaParaFrente(m, p, o, gx, db, top, dt) {
  const b = m.ball, ux = (gx - b.x) / db, uz = -b.z / db, rx = p.x - b.x, rz = p.z - b.z, frente = rx * ux + rz * uz;
  p.qVolta = !CAMPO.goleiro && !p.helpPress && db > Q.trave && frente < (p.qVolta ? Q.passa : 0.2) && !coberto(m, p, gx);
  if (!p.qVolta) return false;
  const lado = rx * -uz + rz * ux, fora = (lado < 0 ? -1 : 1) * Math.max(0, 1 - Math.max(0, frente)), t = Math.min(0.5, Math.hypot(rx, rz) / top + 0.2);
  m.steerTo(p, b.x + o.vx * t + ux * Q.passa * 1.6 - uz * fora, b.z + o.vz * t + uz * Q.passa * 1.6 + ux * fora, top, dt, o.speed);
  return true;
}

// Sem goleiro e sem ninguém atrás, quem marca é o goleiro. Anda na linha da bola ao meio do gol, a
// um passo dela: de perto um corpo tapa o gol pequeno inteiro. Espera adiantado quem vem de longe,
// recua com ele, e só vai no pé na hora boa.
function fechaOGol(m, p, o, gx, top, dt, L) {
  const A = Q.adianta - L.lag * Q.atrasa, bx = m.ball.x + o.vx * A, bz = m.ball.z + o.vz * A, db = Math.hypot(gx - bx, bz) || 1;
  const ux = (gx - bx) / db, uz = -bz / db, vem = o.vx * ux + o.vz * uz;
  const g = clamp(db - Q.cola - Math.max(0, vem - 2) * Q.recua, 0.8, Q.guarda), x = gx - ux * g, z = -uz * g, d = Math.hypot(x - p.x, z - p.z);
  if (d > 1.5 || vem > PLAYER.jockeySpeed) m.steerTo(p, x, z, top, dt, Math.max(2, vem));
  else m.guardMove(p, (x - p.x) * 6, (z - p.z) * 6, Math.atan2(m.ball.z - p.z, m.ball.x - p.x), dt);
  aiTackle(m, p, o, L, false, false, db < Q.trave ? 0 : Q.calma); // (em cima do gol não há o que esperar)
}

export function defendeNaQuadra(m, p, dt) {
  const T = p.team, S = estado(m, T), dir = attackDir(T), gx = -dir * HL, b = m.ball, L = m.levelOf(T), top = TOP * L.press;
  const o = m.owner && m.owner.team !== T ? m.owner : null, cheio = p.helpPress ? true : m.lados < 3 ? 'so' : m.mando[T] ? 'mate' : true;
  const db = Math.hypot(b.x - gx, b.z) || 1;
  // Bola na mão do goleiro deles: desce para a meia quadra e espera a saída.
  if (o && naMao(o) && !p.helpPress) {
    const q = p.mark, rx = Math.min(-0.6, q ? q.x * dir - 1.2 : -HL * 0.18), z = q ? q.z * 0.8 : b.z * 0.4;
    m.steerTo(p, rx * dir, z, PLAYER.jogSpeed * 1.25, dt);
    if (p.x * dir < 1) m.face(p, b.x, b.z, dt, 0.8);
    return;
  }
  if (o && (m.chasers[T] === p || p.helpPress)) {
    if ((!CAMPO.goleiro && fechaChute(m, p, o)) || voltaParaFrente(m, p, o, gx, db, top, dt)) return;
    if (CAMPO.goleiro || p.helpPress || coberto(m, p, gx)) return duel(m, p, o, dt, cheio, m.lados > 2);
    return fechaOGol(m, p, o, gx, top, dt, L);
  }
  if (p.mark) {
    // Entre o homem e o gol, um passo para o lado da bola; longe dela, larga um pouco e fecha o meio.
    const q = p.mark, dq = Math.hypot(q.x - b.x, q.z - b.z), gd = Math.hypot(gx - q.x, q.z) || 1, k = Math.min(gd * 0.6, Q.marca + Q.solta * dq);
    let x = q.x + (gx - q.x) / gd * k, z = q.z - q.z / gd * k;
    const lado = Math.min(0.9, dq * 0.12) / (dq || 1);
    x += (b.x - q.x) * lado; z += (b.z - q.z) * lado;
    return follow(m, p, x, z, q.vx * 0.75, q.vz * 0.75, top, dt, 5);
  }
  // O último, ou quem sobrou: na linha da bola ao meio do gol.
  const g = p.id === S.ultimo ? clamp(db * 0.3, Q.ultimo[0], Q.ultimo[1]) : clamp(db * 0.55, 2, db - 1.6);
  const x = gx + (b.x - gx) / db * g, z = b.z / db * g;
  m.steerTo(p, x, z, Math.hypot(x - p.x, z - p.z) > 2 ? top : PLAYER.jogSpeed, dt);
  m.face(p, b.x, b.z, dt, 0.8);
}

// ---------- com a bola ----------

// O melhor passe: { mate, s, muro } ou null. muro: por onde tabelar com a parede (rua.js, peloMuro).
function melhorPasse(m, p, S, aperto) {
  const T = p.team, dir = attackDir(T), b = m.ball, sabe = m.attr(p, 'vision');
  let best = null;
  for (const q of m.players) {
    if (q.team !== T || q === p || q.sentOff || m.absent(q) || q.busy) continue;
    const x = q.x + q.vx * 0.35, z = q.z + q.vz * 0.35, d = Math.hypot(x - b.x, z - b.z);
    if (d < 2 || d > 24) continue;
    if (q.role === 'GK' && (aperto > 2 || q.x * dir > b.x * dir)) continue;
    let f = folga(m, T, b.x, b.z, x, z), muro = null;
    if (f < 0.02 && PAREDE && q.role !== 'GK' && m.rng() < Q.muro * (0.5 + sabe)) {
      for (const lado of ['z', 'x']) for (const s of [-1, 1]) {
        const M = peloMuro(b.x, b.z, x, z, lado, s, 6);
        if (!M || M.d > 16 || M.v > 17) continue;
        const g = Math.min(folga(m, T, b.x, b.z, M.x, M.z, M.v), folga(m, T, M.x, M.z, x, z, 7) - 0.12);
        if (g > f && g > 0.05) { f = g; muro = M; }
      }
    }
    if (f < (aperto < 1.6 ? -0.02 : Q.folga)) continue;
    let s = valor(m, T, x, z) + Math.min(f, 0.5) * 0.9 + (m.rng() - 0.5) * 0.25;
    if (q.qVai > 0) s += 0.35;
    if (q.hum) s += 0.12 + (q.hum.ask ? 0.8 : 0);
    if (q.role === 'GK') s -= 0.9;
    if (muro) s -= 0.1;
    if (S.veio === q.id && m.time - S.veioEm < 1.6 && !(q.qVai > 0)) s -= 0.35; // devolver à toa
    if (!best || s > best.s) best = { mate: q, s, muro };
  }
  return best;
}

function passa(m, p, P) {
  if (P.muro) m.passaPeloMuro(p, P.mate, P.muro);
  else m.passTo(p, P.mate);
  return !!p.kick;
}

// Para onde leva a bola: o rumo com mais quadra livre, puxando para o gol (ou para onde se abre
// a visão dele). Devolve os metros livres.
function leva(m, p, dir) {
  const v = p.speed, va = Math.atan2(p.vz, p.vx), ag = Math.atan2(-p.z * 0.6, dir * HL * 0.9 - p.x);
  let best = ag, bs = -Infinity, bl = 0;
  for (let k = 0; k < 16; k++) {
    const a = ag + (k & 1 ? -1 : 1) * Math.ceil(k / 2) * Math.PI / 8, ux = Math.cos(a), uz = Math.sin(a);
    // Até a parede (ou a linha), e até quem fecha o caminho.
    let livre = Math.min(9, (HL - 0.7 - Math.sign(ux) * p.x) / Math.max(0.05, Math.abs(ux)), (HW - 0.7 - Math.sign(uz) * p.z) / Math.max(0.05, Math.abs(uz)));
    for (const q of m.players) {
      if (q.team === p.team || q.sentOff) continue;
      const rx = q.x + q.vx * 0.3 - p.x, rz = q.z + q.vz * 0.3 - p.z, along = rx * ux + rz * uz;
      if (along > 0 && along < livre && Math.abs(rx * uz - rz * ux) < 0.9 + along * 0.3) livre = along;
    }
    let s = Math.min(livre, 5) * 0.3 + Math.cos(a - ag) * Q.vertical;
    const x = p.x + ux * Math.min(livre, 3), z = p.z + uz * Math.min(livre, 3);
    s += 0.5 * abertura(x * dir, z);
    if (v > 1.5) s -= Math.abs(Math.atan2(Math.sin(a - va), Math.cos(a - va))) * 0.05 * v;
    if (s > bs) { bs = s; best = a; bl = livre; }
  }
  rumo(p, Math.cos(best), Math.sin(best));
  return bl;
}

// Recebeu: já sai para o espaço e decide logo.
function recebeu(m, p, S, dir, L) {
  p.aiT = Math.min(p.aiT, nearestOpponent(m, p).dist < 3 ? L.aiRecv : L.aiRecv + 0.08);
  p.aiPasso = leva(m, p, dir) > 3 ? 2 : 1;
}

function chuta(m, p, J, dGoal) {
  const forca = clamp((CAMPO.goleiro ? 0.42 : 0.2) + dGoal * 0.035 + m.rng() * 0.2, 0.2, 0.95);
  // Com espaço e ângulo, às vezes de chapa.
  const como = CAMPO.goleiro && dGoal > 6 && dGoal < 12 && m.rng() < 0.3 ? 'finesse' : 'shot';
  m.shoot(p, forca, Math.sign(J.z) || 1, como, J.z);
}

// Uma decisão com a bola no pé. true: armou alguma coisa (ou começou um drible).
function decide(m, p, L, S, dir, rx) {
  const T = p.team, b = m.ball, dGoal = Math.hypot(dir * HL - p.x, p.z), { opp, dist } = nearestOpponent(m, p), parada = m.deadBall;
  p.aiPerto = dist < 2.2;
  if (parada === 'penalty') { m.shoot(p, 0.5 + m.rng() * 0.25, m.rng() < 0.5 ? -1 : 1); return true; }
  const com = m.time - (m.ownSince || 0), so = m.lados === 1;
  if (m.podeEsquentar(T) && rx > -2 && dist > 1.5 && m.rng() < 0.25) m.esquenta(T);

  // Chute: a chance que a janela dá, de onde está. Com o tempo na bola ele fica menos exigente.
  if (parada !== 'kickin' && (CAMPO.goleiro || rx > HL - CAMPO.zona + 0.2)) {
    const J = janela(m, T, b.x, b.z), g = CAMPO.goleiro ? 0 : 1;
    const chance = smoothstep(0.12, Math.min(1, GHW), J.l) * clamp(1.3 - dGoal / (Q.alcance[g] * L.shotRange), 0, 1);
    // Sozinho e com caminho, chega mais perto antes; com alguém em cima, bate com o que tem.
    const paz = smoothstep(1.4, 3, dist) * (m.players.some((q) => q.team !== T && (q.x - p.x) * dir > 0.3 && Math.hypot(q.x - p.x, q.z - p.z) < 4) ? 0.3 : 1);
    if (chance > Q.chuta + 0.35 * paz - Q.cansa * com - (m.rua.quente > 0 ? 0.06 : 0)) {
      if (faceGoal(m, p, dGoal)) return false;
      chuta(m, p, J, dGoal);
      return true;
    }
  }
  const P = so ? null : melhorPasse(m, p, S, dist);
  if (parada) { // lateral e falta: o melhor passe que houver
    if (P) return passa(m, p, P);
    p.aiT = 0.12;
    return false;
  }
  const meu = valor(m, T, p.x, p.z), aperto = 0.35 * (1 - smoothstep(1.2, 2.6, dist)), quer = Q.toca - aperto - 0.05 * com;
  const enfeita = so ? Q.dribla1 : Q.dribla, zona = rx > 0 ? 3 : rx > -HL * 0.5 ? 2 : 1;
  const sit = p.feintT <= 0 ? dribbleSit(m, p, dGoal) : null;
  // Passe que melhora a jogada; senão tira o marcador da frente; apertado, o passe que houver.
  if (P && P.s > meu + quer && passa(m, p, P)) return true;
  if (dist < 2.6 && tryDribble(m, p, L, sit, zona, false, dist < 1.6, enfeita)) return true;
  if (P && dist < 1.7 && P.s > meu - 0.5 && passa(m, p, P)) return true;

  p.wishX = 0; p.wishZ = 0;
  if (opp && dist < 1.4 && (opp.x - p.x) * Math.cos(p.facing) + (opp.z - p.z) * Math.sin(p.facing) < 0 && m.rng() < (so ? 0.3 : 0.5)) {
    p.aiShield = 0.45; p.aiShieldFrom = opp;
  }
  const livre = leva(m, p, dir);
  // (Sozinho não entra em pique no marcador: perdeu ali, o gol dele está vazio.)
  p.aiPasso = livre > (so ? 5 : 3.2) ? 2 : dist > 3 && com < 1.2 ? 0 : 1;
  return false;
}

const CABECA = { recebeu, decide, chuta: (m, p, dGoal) => chuta(m, p, janela(m, p.team, m.ball.x, m.ball.z), dGoal) };
export const donoNaQuadra = (m, p, dt) => comBola(m, p, dt, CABECA, estado(m, p.team));

// De primeira: a bola vem e ele já sabe para quem (kicks.js, armaPrimeira).
export function dePrimeiraNaQuadra(m, p) {
  if (p.primSeq !== m.kickSeq) {
    p.primMate = null;
    if (p.rcvN < 0 || p.rcvN > 14 || p.kick || m.lados < 2) return;
    p.primSeq = m.kickSeq;
    const aperto = maisPerto(m, p.team, p.x, p.z, 4) < 2.2;
    if (m.rng() > (aperto ? AP.primTight : AP.primFree * 1.6) * (0.5 + m.attr(p, 'passing'))) return;
    const P = melhorPasse(m, p, estado(m, p.team), aperto ? 1.5 : 3);
    if (!P || P.muro || P.mate.role === 'GK' || P.s < valor(m, p.team, p.x, p.z)) return;
    const dx = P.mate.x - p.x, dz = P.mate.z - p.z, a = Math.atan2(dz, dx) - p.facing;
    if (Math.cos(a) < 0.15) return; // às costas dele
    p.primMate = P.mate; p.primErr = m.passError(p);
  }
  const q = p.primMate;
  if (q && m.armaPrimeira(p, 'pass', (ox, oz) => m.groundTo(p, q, ox, oz, m.arriveFn(0, false), p.primErr), q) !== 'espera') p.primMate = null;
}

// Goleiro com a bola na mão (keeper.js, distribute): solta logo para quem está livre, de
// preferência à frente. Devolve quem recebe, ou null (espera mais um pouco).
export function reposicao(m, p) {
  const T = p.team, dir = attackDir(T);
  let best = null, bs = -Infinity;
  for (const q of m.players) {
    if (q.team !== T || q === p || q.sentOff || q.busy) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < 2.5) continue;
    const f = folga(m, T, p.x + dir * 0.5, p.z, q.x + q.vx * 0.3, q.z + q.vz * 0.3), s = Math.min(f, 0.6) * 2 + (q.x - p.x) * dir * 0.05 + maisPerto(m, T, q.x, q.z, 4) * 0.15 + (q.hum && q.hum.ask ? 0.8 : 0);
    if (f < 0.08 && p.holdT < RUA.espera - 0.6) continue;
    if (s > bs) { bs = s; best = q; }
  }
  return best;
}

// O humano que mira a parede (kicks.js): quem recebe a bola se ela bater ali. { mate, muro } ou null.
export function alvoPelaParede(m, p, dx, dz, chega) {
  if (!PAREDE) return null;
  let best = null, bs = 0.955; // (a mira tem de ser na parede mesmo: até uns 17 graus)
  for (const q of m.players) {
    if (q.team !== p.team || q === p || !daLinha(q)) continue;
    for (const lado of ['z', 'x']) for (const s of [-1, 1]) {
      const M = peloMuro(m.ball.x, m.ball.z, q.x + q.vx * 0.4, q.z + q.vz * 0.4, lado, s, chega);
      if (!M || M.d > 22 || M.v > 24) continue;
      const ax = M.x - m.ball.x, az = M.z - m.ball.z, c = (ax * dx + az * dz) / (Math.hypot(ax, az) || 1);
      if (c > bs) { bs = c; best = { mate: q, muro: M, c }; }
    }
  }
  return best;
}

