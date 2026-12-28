// Comemoração do gol, com o time: para onde vai cada companheiro e o que se faz em dupla ou em
// grupo (abraço, peitada, toca aqui, pular nas costas). Métodos da partida, somados aos de
// celebration.js, que explica os campos.
//
// A turma são os seis que chegam antes, mais dois na segunda fila. Eles se arrumam conforme o que
// quem marcou está fazendo (F.modo): 'corre' atrás dele, em 'roda' por trás dele (a câmera fica do
// outro lado), em 'linha' na dança, em 'fila' na remada, 'perto' quando ele para (um abraça, outro
// põe o braço no ombro, outro bagunça o cabelo) e em 'grupo' no abraço de todos. O lugar de cada
// um sai do lado em que ele já está: ninguém cruza com ninguém.
import { Math } from '../core/mat.js';
import { FESTA as K } from '../config.js';
import { HL, HW } from './campo.js';
import { angleDiff, clamp, smoothstep } from './util.js';
import { attackDir } from './sides.js';
import { GESTOS, fase, gesto, ladoDaCamera } from './festa.js';

const G = 9.81;
const D2R = Math.PI / 180, TAU = 2 * Math.PI;

// Lugares em volta dele: [ângulo a partir das costas dele para a câmera (graus), distância (m)].
const RODA = [[-106, 1.95], [-63, 1.8], [-21, 1.75], [21, 1.75], [63, 1.8], [106, 1.95]];
const GRUPO = [[-94, 0.6], [-47, 0.66], [0, 0.7], [47, 0.66], [94, 0.6], [24, 1.3]];
// Quando ele só está parado: os de dentro encostam, os de fora vibram.
const DENTRO = [['abraca', -88, 0.42], ['pula', -42, 1.05], ['lado', 6, 0.48], ['cabeca', 78, 0.62]];
const FORA = [['palmas', -134, 1.75], ['aponta', 130, 1.85]];

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const mira = (p, q, m) => Math.abs(angleDiff(p.facing, Math.atan2(q.z - p.z, q.x - p.x))) < m;
const O = { x: 0, z: 0 };
// Rumo até (tx, tz) sem passar por dentro de q: se a reta corta o círculo de raio r em volta dele, contorna.
function contorna(p, tx, tz, q, r) {
  O.x = tx; O.z = tz;
  const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), lx = q.x - p.x, lz = q.z - p.z, l = Math.hypot(lx, lz);
  if (d < 0.05 || l < 0.05) return O;
  const vai = (lx * dx + lz * dz) / d, lado = Math.abs(lx * dz - lz * dx) / d;
  if (vai <= 0 || vai > d || lado >= r) return O;
  const a = Math.atan2(lz, lx), s = angleDiff(a, Math.atan2(dz, dx)) >= 0 ? 1 : -1, b = a + s * (l > r ? Math.asin(r / l) + 0.06 : Math.PI / 2 + 0.25);
  O.x = p.x + Math.cos(b) * Math.max(l, 1); O.z = p.z + Math.sin(b) * Math.max(l, 1);
  return O;
}

export const celebrationMates = {
  // Quem participa: por ordem de chegada. Os de longe se abraçam em dupla.
  celebTurma(sc) {
    const F = this.festa, mates = this.players.filter((p) => p.celeb === 'mate' && p.role !== 'GK').sort((a, b) => dist(a, sc) - dist(b, sc)), rest = [];
    mates.forEach((p, i) => { p.celebQ = sc.id; if (i < 8 && dist(p, sc) < 42) F.turma.push({ p, n: i, ang: 0, r: 2, papel: 'palmas' }); else rest.push(p); });
    while (rest.length) {
      const p = rest.shift();
      let best = -1, bd = 24;
      rest.forEach((q, i) => { const e = dist(p, q); if (e < bd) { bd = e; best = i; } });
      p.celebRole = 'longe';
      if (best < 0) continue;
      const q = rest.splice(best, 1)[0];
      p.celebRole = q.celebRole = 'par'; p.celebQ = q.id; q.celebQ = p.id;
    }
  },

  // De quem a turma está em volta: de quem marcou ou de quem chamou o abraço.
  celebCentro() { const F = this.festa; return F.junto && F.junto.k === 'grupo' ? F.junto.a : F.by >= 0 ? this.players[F.by] : null; },

  // O modo da turma e, quando ele muda, o lugar de cada um.
  celebArruma(dt) {
    const F = this.festa, L = this.celebCentro();
    if (!L) return;
    const f = L.celebPhase, g = L.celebKind, J = F.junto, corria = F.modo === 'corre';
    const m = J && J.k === 'grupo' ? 'grupo' : f === 'gesto' && g === 'danca' ? 'linha' : f === 'gesto' && g === 'remada' ? 'fila'
      : f === 'embalo' || f === 'levanta' || L.speed > (corria ? 1.6 : 2.6) ? 'corre' : f === 'solto' && !g ? 'perto' : 'roda';
    F.modoT += dt;
    if (m === F.modo || (F.modo && F.modoT < 0.35 && m !== 'grupo')) return;
    F.modo = m; F.modoT = 0;
    const T = F.turma, base = ladoDaCamera(L.x, L.z, F.lado) + Math.PI, seis = T.filter((q) => q.n < 6);
    const ang = (q) => angleDiff(base, Math.atan2(q.p.z - L.z, q.p.x - L.x)), porAngulo = (l) => l.slice().sort((a, b) => ang(a) - ang(b));
    for (const q of T) if (q.n > 5) { q.ang = (q.n & 1 ? 38 : -38) * D2R; q.r = 2.75; q.papel = 'palmas'; }
    if (m === 'roda' || m === 'grupo' || m === 'fila') {
      // (Com menos gente, os do meio.)
      const S = m === 'grupo' ? GRUPO : RODA, l = porAngulo(seis), e = S === GRUPO ? 0 : Math.floor((6 - l.length) / 2), slots = S.slice(e, e + l.length).sort((a, b) => a[0] - b[0]);
      l.forEach((q, i) => { q.ang = slots[i][0] * D2R; q.r = slots[i][1]; q.papel = ['aponta', 'palmas', 'pula', 'punho', 'palmas', 'aponta'][(i + L.id) % 6]; });
    } else if (m === 'perto') {
      const l = seis.slice().sort((a, b) => dist(a.p, L) - dist(b.p, L)), s = l.length && ang(l[0]) > 0 ? -1 : 1; // (o mais perto abraça, do lado dele)
      const poe = (g0, S) => { const q = porAngulo(g0), R = S.slice(0, g0.length).map(([p, a, r]) => [p, a * s, r]).sort((a, b) => a[1] - b[1]); q.forEach((u, i) => { u.papel = R[i][0]; u.ang = R[i][1] * D2R; u.r = R[i][2]; }); };
      poe(l.slice(0, 4), DENTRO); poe(l.slice(4), FORA);
    } else if (m === 'linha') {
      // Ao lado dele, na ordem em que estão: metade para cada lado.
      const lx = Math.cos(base + Math.PI / 2), lz = Math.sin(base + Math.PI / 2), l = seis.slice().sort((a, b) => ((a.p.x - b.p.x) * lx + (a.p.z - b.p.z) * lz)), meio = l.filter((q) => (q.p.x - L.x) * lx + (q.p.z - L.z) * lz < 0).length, c = clamp(meio, Math.ceil(l.length / 2) - 1, Math.floor(l.length / 2) + 1);
      l.forEach((q, i) => { q.fila = i < c ? i - c : i - c + 1; });
    }
    if (m === 'fila' || m === 'corre') seis.slice().sort((a, b) => dist(a.p, L) - dist(b.p, L)).forEach((q, i) => { q.vez = i; });
  },

  // O companheiro passa a fazer o mesmo gesto (k: '' volta ao jeito dele).
  celebImita(p, k) { if (p.celebKind !== k) { p.celebKind = k; p.celebS = 0; p.celebN++; p.celebD = 0; } },

  celebMate(p, dt) {
    const F = this.festa, L = this.celebCentro();
    p.pressa = 0.85; p.celebS += dt;
    if (p.celebPhase === 'sobe') { this.steer(p, 0, 0, 0, dt); if (p.celebF >= K.sobe.remada) { fase(p, ''); this.celebImita(p, ''); } return; }
    // Reage um instante depois (cada um no seu tempo): até lá segue embalado, freando.
    if (!L || p.celebT < 0.2 + (p.id % 5) * 0.09) { this.celebCoast(p, 3, dt); return; }
    if (p.role === 'GK') {
      // Goleiro: uns metros correndo para fora da área, vibrando.
      this.celebGo(p, clamp(p.celebX + attackDir(p.team) * 14, -HL + 1.5, HL - 1.5), p.celebZ, 4.2, 3, dt);
      return;
    }
    const T = F.turma.find((q) => q.p === p);
    if (!T) { this.celebLonge(p, L, dt); return; }
    const modo = F.modo, d = dist(p, L), sentado = p.celebKind === 'remada' && p.celebS > 0.3;
    if (sentado && modo !== 'fila') { fase(p, 'sobe'); return; }
    if (modo === 'corre') { this.celebSegue(p, T, L, d, dt); return; }
    const az = ladoDaCamera(L.x, L.z, F.lado);
    let tx, tz, imita = '', chega = 0.1, rumo = null; // rumo: para onde fica virado (null: para ele)
    if (modo === 'linha' && T.n < 6) {
      const s = T.fila, lx = Math.cos(az - Math.PI / 2), lz = Math.sin(az - Math.PI / 2), l = 1.22 * s, b = 0.3 * Math.abs(s);
      tx = L.x + lx * l - Math.cos(az) * b; tz = L.z + lz * l - Math.sin(az) * b;
      rumo = az; imita = 'danca'; chega = 0.45;
    } else if (modo === 'fila' && T.vez < 3 && T.n < 6) {
      const r = 0.95 * (T.vez + 1), b = L.facing + Math.PI;
      tx = L.x + Math.cos(b) * r; tz = L.z + Math.sin(b) * r;
      rumo = L.facing; imita = 'remada'; chega = 0.16;
      if (sentado) { this.steer(p, 0, 0, 0, dt); return; }
    } else {
      const a = az + Math.PI + T.ang;
      tx = L.x + Math.cos(a) * T.r; tz = L.z + Math.sin(a) * T.r;
      if (modo === 'grupo' && T.n < 6 && F.junto) { imita = 'grupo'; chega = 0.55; }
    }
    p.celebRole = T.papel; p.celebQ = L.id;
    tx = clamp(tx, -HL - K.fora, HL + K.fora); tz = clamp(tz, -HW - K.fora, HW + K.fora);
    const e = Math.hypot(tx - p.x, tz - p.z), o = contorna(p, tx, tz, L, Math.min(0.95, Math.max(0.35, T.r - 0.14)));
    // Vem correndo de longe e termina andando.
    const top = e > 7 ? K.corre : e > 2.6 ? 5.2 : 3.2;
    if (o.x === tx && o.z === tz) this.celebGo(p, tx, tz, top, 4.5, dt, 0.08); else this.steer(p, o.x - p.x, o.z - p.z, Math.min(top, 3.6), dt);
    const la = e < chega && p.speed < 1.2;
    if (rumo !== null && e < 1.2) this.faceAng(p, rumo, dt, 0.8); else if (d < 3.6 && e < 2.2) this.face(p, L.x, L.z, dt, 0.8);
    if (imita && (la || p.celebKind === imita)) { this.celebImita(p, imita); if (imita === 'grupo') p.celebS = F.junto.S; } else this.celebImita(p, '');
  },

  // Quem marcou está correndo: os da frente vão no encalço dele, abertos, os outros mais atrás.
  celebSegue(p, T, L, d, dt) {
    const s = L.speed, ux = s > 0.6 ? L.vx / s : Math.cos(L.facing), uz = s > 0.6 ? L.vz / s : Math.sin(L.facing), n = T.vez ?? T.n;
    const l = (n & 1 ? 1 : -1) * (0.95 + 0.32 * (n >> 1)), b = 1.35 + 0.62 * n, tx = L.x - ux * b - uz * l, tz = L.z - uz * b + ux * l, e = Math.hypot(tx - p.x, tz - p.z);
    const o = contorna(p, tx, tz, L, 0.95);
    this.steer(p, o.x - p.x, o.z - p.z, e < 0.3 ? s : clamp(s + 1.3 * e, Math.min(2.4, 2 * e), K.corre + 0.3), dt);
    p.celebRole = T.papel; p.celebQ = L.id;
    this.celebImita(p, L.celebKind === 'aviao' && n < 3 && d < 6 && p.speed > 2 ? 'aviao' : '');
  },

  // Longe do lance: em dupla com o mais perto, ou sozinho, vindo devagar.
  celebLonge(p, L, dt) {
    if (p.celebRole !== 'par') {
      if (p.celebT > 1.2) this.celebGo(p, L.x + (p.x - L.x) * 0.25, L.z + (p.z - L.z) * 0.25, 3.4, 2.5, dt, 0.5); else this.celebCoast(p, 4, dt);
      return;
    }
    const q = this.players[p.celebQ], dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 1;
    this.celebGo(p, q.x + dx / d * 0.42, q.z + dz / d * 0.42, 4.6, 4, dt, 0.06);
    if (d < 3) this.face(p, q.x, q.z, dt, 0.7);
  },

  // Espaço entre os corpos: quem se abraça chega mais perto do que os outros (bodies.js) ficam.
  celebApart() {
    const ps = this.players, J = this.festa && this.festa.junto, nas = J && J.k === 'cavalinho' && J.st !== 'vai' ? J.b : null;
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], c = ps[j], dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz);
      if (d >= 0.76 || d < 1e-4 || a === nas || c === nas || a.sentOff || c.sentOff || (J && J.b && ((J.a === a && J.b === c) || (J.a === c && J.b === a)))) continue;
      const min = a.celebQ === c.id || c.celebQ === a.id ? 0.4 : a.celebKind === 'grupo' && c.celebKind === 'grupo' ? 0.44 : a.celeb !== 'down' && c.celeb !== 'down' ? 0.56 : 0.76;
      if (d >= min) continue;
      // (Quem é comandado não é empurrado: ninguém tira ele do caminho. E ninguém é empurrado de um golpe só.)
      const e = Math.min(min - d, 0.045), wa = a.celeb === 'scorer' ? 0 : c.celeb === 'scorer' ? 1 : 0.5;
      a.x -= dx / d * e * wa; a.z -= dz / d * e * wa; c.x += dx / d * e * (1 - wa); c.z += dz / d * e * (1 - wa);
    }
  },

  // ---------- em dupla e em grupo ----------
  // F.junto = { k, A (o ator que chamou), a (ele), b (o parceiro), st, t (s desde o pedido), S (celebS dos dois) }

  // Chama alguém para o gesto k; false: não há ninguém.
  celebChama(A, k) {
    const F = this.festa, a = A.p;
    if (F.junto) this.celebSepara();
    let b = null;
    if (k === 'grupo') { if (!F.turma.some((T) => dist(T.p, a) < K.parceiro)) return false; } else if (!(b = this.celebParceiro(a, k))) return false;
    A.largou = A.C.len < 0.3;
    F.junto = { k, A, a, b, st: 'vai', t: 0, S: -1.5, x0: 0, z0: 0 };
    for (const p of [a, b]) if (p) { fase(p, 'junto'); gesto(p === a ? this : null, p, k, -1.5); }
    a.celebQ = b ? b.id : -1; if (b) b.celebQ = a.id;
    return true;
  },

  // O companheiro mais à mão. Na carreira, de preferência quem fez o gol; para pular nas costas, quem já está atrás.
  celebParceiro(a, k) {
    const F = this.festa, sc = this.players[F.by];
    if (a !== sc && dist(a, sc) < 20 && sc.celebPhase === 'solto') return sc;
    let best = null, bs = 1e9;
    for (const { p } of F.turma) {
      const d = dist(p, a);
      if (d > K.parceiro || p.busy || p.celebPhase === 'sobe' || (p.celebKind === 'remada' && p.celebS > 0.3)) continue;
      const s = d + (k === 'cavalinho' ? 1.6 * (1 + Math.cos(Math.atan2(p.z - a.z, p.x - a.x) - a.facing)) : 0);
      if (s < bs) { bs = s; best = p; }
    }
    return best;
  },

  celebSepara() {
    const F = this.festa, J = F.junto;
    if (!J) return;
    F.junto = null;
    for (const p of [J.a, J.b]) {
      if (!p) continue;
      p.celebY = 0; gesto(this, p, ''); fase(p, p.celeb === 'scorer' ? 'solto' : ''); p.celebQ = p.celeb === 'scorer' ? -1 : F.by;
    }
  },

  // Quem comanda puxou o direcional para sair (ou o parceiro não chega nunca).
  celebDesiste(J, t) { return (J.A.C.len > 0.5 && J.t > (J.A.largou ? t : t + 0.8)) || (J.st === 'vai' && J.t > K.desiste); },

  celebJunto(dt) {
    const F = this.festa, J = F.junto, A = J.A, vai = J.st === 'vai';
    J.t += dt; J.a.pressa = 1; if (J.b) J.b.pressa = 1;
    // Outro gesto pedido no meio: vale assim que este se resolver.
    this[{ grupo: 'juntoGrupo', toca: 'juntoToca', peitada: 'juntoPeitada', cavalinho: 'juntoCavalinho' }[J.k]](J, dt);
    if (F.junto !== J) return;
    // (Quem joga pediu e o outro chegou agora: a festa espera o fim do gesto.)
    if (vai && J.st === 'faz' && A.meu) F.fim = Math.min(K.teto + F.atraso, Math.max(F.fim, F.t + GESTOS[J.k].dura - J.S + 0.8));
    J.a.celebS = J.S; if (J.b) J.b.celebS = J.S;
    if (A.quer && J.st === 'vai' && J.t > 0.3) { const q = A.quer; A.quer = ''; this.celebSepara(); this.celebComeca(A, q); }
  },
  celebToque(J, forca) { this.events.push({ type: 'celebra', kind: J.k, fase: 'toque', id: J.a.id, com: J.b ? J.b.id : -1, team: J.a.team, e: forca }); },
  // Leva p a andar v m/s no rumo (ux, uz) já neste passo (o encontro tem hora marcada).
  celebPoe(p, ux, uz, v, dt) { p.vx = p.tvx = ux * v; p.vz = p.tvz = uz * v; p.x += p.vx * dt; p.z += p.vz * dt; },

  // Abraço de todos: ele para e abre os braços; quando os primeiros encostam, pulam juntos.
  juntoGrupo(J, dt) {
    const F = this.festa, a = J.a;
    this.steer(a, 0, 0, 0, dt);
    if (a.speed < 2) this.faceAng(a, ladoDaCamera(a.x, a.z, F.lado), dt, 0.7);
    if (J.st === 'vai') {
      const n = F.turma.filter((T) => T.n < 6 && dist(T.p, a) < 1.1).length, ha = F.turma.filter((T) => T.n < 6 && dist(T.p, a) < 14).length;
      if (n > 0 && (n >= Math.min(3, ha) || J.t > 1.6)) { J.st = 'faz'; J.S = 0; this.celebToque(J, 0.6); } else if (this.celebDesiste(J, 0.35)) this.celebSepara();
      return;
    }
    J.S += dt;
    if (J.S >= GESTOS.grupo.dura || (J.S > 0.5 && (J.A.quer || this.celebDesiste(J, GESTOS.grupo.solta)))) this.celebSepara();
  },

  // Mão com mão no alto e, depois, os punhos: o parceiro vem até um passo dele.
  juntoToca(J, dt) {
    const { a, b } = J, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3, ux = dx / d, uz = dz / d, S0 = J.S;
    this.steer(a, 0, 0, 0, dt);
    if (a.speed < 2.5) this.face(a, b.x, b.z, dt, 1);
    if (J.st === 'vai') {
      this.celebGo(b, a.x + ux * K.toca, a.z + uz * K.toca, d > 5 ? K.corre : 4.6, 4.5, dt, 0.05);
      if (d < 3.4) this.face(b, a.x, a.z, dt, 1);
      J.S = -clamp((d - K.toca) / Math.max(2, b.speed), 0.37, 1.5);
      if (d < K.toca + 0.65 && a.speed < 0.6 && mira(a, b, 0.5) && mira(b, a, 0.5)) { J.st = 'faz'; J.S = -0.36; } else if (this.celebDesiste(J, 0.35)) this.celebSepara();
      return;
    }
    J.S += dt;
    this.celebPoe(b, -ux, -uz, S0 < -0.03 ? clamp(1.5 * (d - K.toca) / -S0, -1.5, 3.2) : 0, dt); this.face(b, a.x, a.z, dt, 1);
    if (S0 < 0 && J.S >= 0) this.celebToque(J, 1);
    if (S0 < 0.62 && J.S >= 0.62) this.celebToque(J, 0.5);
    if (J.S >= GESTOS.toca.dura) this.celebSepara();
  },

  // Peitada: correm um para o outro, sobem juntos e batem de peito no alto; cada um volta um passo.
  juntoPeitada(J, dt) {
    const { a, b } = J, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3, ux = dx / d, uz = dz / d, V = K.peitada, sobe = V.vy / G, S0 = J.S;
    if (J.st === 'vai') {
      J.S = -clamp((d - 2) / 4, 0.42, 1.5);
      if (d < V.de[0]) { this.steer(a, -ux, -uz, 1.7, dt); this.steer(b, ux, uz, 1.7, dt); } // perto demais: um passo atrás, para embalar
      else { this.steer(a, ux, uz, clamp((d - 1.6) * 1.6, 0, 3), dt); this.steer(b, -ux, -uz, clamp((d - 1.2) * 1.6, 0, 5.6), dt); }
      this.face(a, b.x, b.z, dt, 1); if (d < 4) this.face(b, a.x, a.z, dt, 1);
      if (d >= V.de[0] && d <= V.de[1] && mira(a, b, 0.45) && mira(b, a, 0.45)) { J.st = 'faz'; J.S = -(sobe + V.agacha); } else if (this.celebDesiste(J, 0.35)) this.celebSepara();
      return;
    }
    J.S += dt;
    const v = S0 < -0.01 ? clamp((d - V.junto) / -S0 / 2, 0, 4) : J.S < sobe ? -V.volta : null;
    for (const [p, s] of [[a, 1], [b, -1]]) {
      if (v !== null) this.celebPoe(p, ux * s, uz * s, v, dt); else this.celebCoast(p, 5, dt);
      this.face(p, p === a ? b.x : a.x, p === a ? b.z : a.z, dt, 1);
      p.celebY = Math.abs(J.S) < sobe ? 0.5 * G * (sobe * sobe - J.S * J.S) : 0;
    }
    if (S0 < 0 && J.S >= 0) this.celebToque(J, 1);
    if (J.S >= GESTOS.peitada.dura) this.celebSepara();
  },

  // Pula nas costas: ele segura o passo, o outro vem por trás e sobe; dali os dois andam juntos.
  juntoCavalinho(J, dt) {
    const { a, b, A } = J, V = K.cavalinho, fx = Math.cos(a.facing), fz = Math.sin(a.facing), S0 = J.S;
    if (J.st === 'vai') {
      this.celebAnda(A, Math.min(1, A.C.len) * 1.2, dt);
      const tx = a.x - fx * V.de, tz = a.z - fz * V.de, e = Math.hypot(tx - b.x, tz - b.z), o = contorna(b, tx, tz, a, 0.72);
      if (o.x === tx && o.z === tz) this.celebGo(b, tx, tz, e > 4 ? K.corre : 4.4, 5, dt, 0.06); else this.steer(b, o.x - b.x, o.z - b.z, 3.8, dt);
      if (e < 1.4) this.face(b, a.x, a.z, dt, 1);
      J.S = -clamp(e / 3 + V.sobe, V.sobe + 0.02, 1.5);
      if (e < 0.35 && a.speed < 1.5 && mira(b, a, 0.5)) { J.st = 'faz'; J.S = -V.sobe; J.x0 = b.x; J.z0 = b.z; } else if (J.t > K.desiste) this.celebSepara();
      return;
    }
    J.S += dt;
    const S = J.S, sx = a.x - fx * V.tras, sz = a.z - fz * V.tras;
    if (J.st === 'faz' && S > 0.1 && (S >= GESTOS.cavalinho.dura || (S > 0.8 && A.quer) || this.festa.acabou)) { J.st = 'desce'; fase(b, 'desce'); }
    this.celebAnda(A, J.st === 'desce' || S < 0 ? 0 : A.C.len * V.anda, dt);
    if (S > 0 && A.C.len < 0.12 && a.speed < 0.6) this.faceAng(a, ladoDaCamera(a.x, a.z, this.festa.lado), dt, 0.35);
    let k = S < 0 ? smoothstep(0, 1, 1 + S / V.sobe) : 1, bx = J.x0, bz = J.z0;
    if (J.st === 'desce') { k = 1 - smoothstep(0, 1, b.celebF / V.desce); bx = a.x - fx * 0.78; bz = a.z - fz * 0.78; b.celebF += dt; }
    b.x = bx + (sx - bx) * k; b.z = bz + (sz - bz) * k;
    b.vx = b.tvx = (b.x - b.px) / dt; b.vz = b.tvz = (b.z - b.pz) / dt;
    b.facing += angleDiff(b.facing, a.facing) * (S < 0 ? 0.25 : 1);
    // (Subindo ele passa um pouco do lugar e senta.)
    b.celebY = V.alto * k + (S < 0 ? 0.13 * Math.sin(Math.PI * clamp(1 + S / V.sobe, 0, 1)) : 0);
    if (S0 < 0 && S >= 0) this.celebToque(J, 0.7);
    if (J.st === 'desce' && b.celebF >= V.desce) this.celebSepara();
  },
};
