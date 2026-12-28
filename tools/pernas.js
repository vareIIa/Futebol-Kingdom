// Pernas de quem corre sem a bola (src/render/anim/locomotion.js, passos.js): elas se atravessam?
// Precisa de three: rodar numa página com o mapa de módulos (filmstrip.html, grafico.html).
//
//   const P = await import('/tools/pernas.js');
//   await P.jogo('/src', { seeds: [1, 2], de: 20, seg: 50 })
//   P.lance('/src', { seed: 1, id: 13, de: 1728, ate: 1746 })   // um jogador, quadro a quadro
//   await P.atravessa('/src', { seeds: [1, 2], seg: 50 })       // todo mundo, em qualquer lance
//
// atravessa: por situação (corre, conduz, toque, chute, drible...), em segundos por jogador-minuto: uma
// perna mais de 2 cm (e mais de 4 cm) dentro da outra, com a grossura de cada parte (PARTES), pé que
// anda no chão (> 0,5 m/s com a sola encostada, no meio do apoio), pé abaixo do gramado e junta que salta (> 40 rad/s).
//
// jogo: por ângulo entre o corpo e a corrida (frente, diagonal, lado, costas) e velocidade: % dos
// quadros com as coxas a menos de 10 e de 7 cm uma da outra (eixo a eixo; a coxa tem uns 8 cm de
// raio), idem as canelas (7 cm), a junta mais rápida (rad/s: mediana, p99, máximo) e a torção do
// tronco (rad: mediana, p99). piores: [cm, semente, jogador, passo, m/s, ângulo]; juntas: idem, em rad/s.
import * as THREE from 'three';
import { costas } from './coluna.js';

const DT = 1 / 60, V = THREE.Vector3, r2 = (x) => +x.toFixed(2);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const quant = (a, f) => { a.sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(f * a.length))] : 0; };
const D1 = new V(), D2 = new V(), R = new V(), P1 = new V(), P2 = new V();

// Menor distância entre os segmentos ab e cd.
function entre(a, b, c, d) {
  D1.subVectors(b, a); D2.subVectors(d, c); R.subVectors(a, c);
  const A = D1.dot(D1), E = D2.dot(D2), F = D2.dot(R), C = D1.dot(R), B = D1.dot(D2), den = A * E - B * B, lim = (x) => Math.min(1, Math.max(0, x));
  let s = den > 1e-9 ? lim((B * F - C * E) / den) : 0, t = (B * s + F) / E;
  if (t < 0) { t = 0; s = lim(-C / A); } else if (t > 1) { t = 1; s = lim((B - C) / A); }
  return P1.copy(D1).multiplyScalar(s).add(a).distanceTo(P2.copy(D2).multiplyScalar(t).add(c));
}
const O = Array.from({ length: 8 }, () => new V());
export function pernas(v) {
  const [q0, j0, q1, j1, c0, c1, t0, t1] = O;
  q0.setFromMatrixPosition(v.legL.hip.matrixWorld); j0.setFromMatrixPosition(v.legL.knee.matrixWorld); t0.setFromMatrixPosition(v.legL.ankle.matrixWorld);
  q1.setFromMatrixPosition(v.legR.hip.matrixWorld); j1.setFromMatrixPosition(v.legR.knee.matrixWorld); t1.setFromMatrixPosition(v.legR.ankle.matrixWorld);
  c0.lerpVectors(q0, j0, 0.3); c1.lerpVectors(q1, j1, 0.3); // (a parte de cima, dentro do calção, está sempre perto)
  return { coxa: entre(c0, j0, c1, j1), canela: entre(j0, t0, j1, t1) };
}
// Partes da perna [raio]: coxa (da metade para baixo), canela e pé. entra: quanto uma perna está
// dentro da outra (m; negativo: folga) e em que par de partes.
const RAIO = [0.06, 0.046, 0.04], NOME = ['coxa', 'canela', 'pe'], E8 = Array.from({ length: 12 }, () => new V());
export function entra(v) {
  const S = [];
  [v.legL, v.legR].forEach((g, i) => {
    const [h, j, t, a, b] = E8.slice(i * 6), m = g.ankle.matrixWorld;
    h.setFromMatrixPosition(g.hip.matrixWorld); j.setFromMatrixPosition(g.knee.matrixWorld); t.setFromMatrixPosition(m);
    h.lerp(j, 0.5); a.set(-0.03, -0.01, 0).applyMatrix4(m); b.set(0.17, -0.02, 0).applyMatrix4(m);
    S.push([[h, j], [j, t], [a, b]]);
  });
  let pior = -9, onde = '';
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) {
    const d = RAIO[x] + RAIO[y] - entre(S[0][x][0], S[0][x][1], S[1][y][0], S[1][y][1]);
    if (d > pior) { pior = d; onde = x <= y ? NOME[x] + '-' + NOME[y] : NOME[y] + '-' + NOME[x]; }
  }
  return { d: pior, onde };
}

// Junta os defeitos de um quadro de v, por situação k, em T (ver atravessa). E: o que havia no quadro anterior dele.
const QN = ['hip', 'knee', 'ankle'], AT = new V();
export function confere(v, E, T, k, dt = DT) {
  const o = T[k] || (T[k] = { s: 0, d2: 0, d4: 0, anda: 0, baixo: 0, salta: 0, par: {}, lista: [] }), r = entra(v), q = [], pe = [];
  for (const g of [v.legL, v.legR]) { for (const n of QN) q.push(g[n].quaternion.clone()); AT.setFromMatrixPosition(g.ankle.matrixWorld); pe.push(AT.x, AT.y, AT.z); }
  o.s += dt;
  if (r.d > 0.02) { o.d2 += dt; o.par[r.onde] = (o.par[r.onde] || 0) + dt; }
  if (r.d > 0.04) o.d4 += dt;
  const A = E.q ? E : null; let w = 0, solto = 0, junta = '';
  if (A) {
    q.forEach((x, i) => { const a = 2 * Math.acos(Math.min(1, Math.abs(x.dot(A.q[i])))) / dt; if (a > w) { w = a; junta = ['quadril', 'joelho', 'tornozelo'][i % 3] + (i < 3 ? 'E' : 'D'); } });
    if (w > 40) o.salta += dt;
    // (Pisando e saindo do chão o pé passa um quadro baixo e andando: só conta o meio do apoio.)
    const B = E.baixo || (E.baixo = [[], []]);
    for (let i = 0; i < 2; i++) {
      if (pe[i * 3 + 1] >= 0.062 || A.pe[i * 3 + 1] >= 0.062) { B[i].length = 0; continue; }
      B[i].push(Math.hypot(pe[i * 3] - A.pe[i * 3], pe[i * 3 + 2] - A.pe[i * 3 + 2]) / dt);
      if (B[i].length > 3) solto = Math.max(solto, B[i][B[i].length - 2]);
    }
    if (solto > 0.5) o.anda += dt;
  } else E.baixo = null;
  if (Math.min(pe[1], pe[4]) < 0.03) o.baixo += dt;
  E.q = q; E.pe = pe;
  return { d: r.d, onde: r.onde, w, junta, solto, y: Math.min(pe[1], pe[4]) };
}
export function resumo(T) {
  const L = {}; let S = 0; const G = { d2: 0, d4: 0, anda: 0, baixo: 0, salta: 0 };
  for (const k of Object.keys(T).sort((a, b) => T[b].d2 - T[a].d2)) {
    const o = T[k], f = (x) => (60 * x / o.s).toFixed(2); S += o.s; for (const c in G) G[c] += o[c];
    L[k] = `${o.s.toFixed(0)}s · dentro >2cm ${f(o.d2)} >4cm ${f(o.d4)} · escorrega ${f(o.anda)} · abaixo ${f(o.baixo)} · salta ${f(o.salta)} · ${Object.entries(o.par).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, t]) => n + ' ' + t.toFixed(1)).join(', ')}`;
  }
  return { tudo: Object.fromEntries(Object.entries(G).map(([c, x]) => [c, +(60 * x / S).toFixed(2)])), ...L };
}
// Situação do jogador, para separar os defeitos.
export function situacao(m, p, t0) {
  if (p.celeb) return 'festa ' + (p.celebKind || p.celebRole || p.celeb) + (p.celebPhase ? '/' + p.celebPhase : '');
  const s = p.role === 'GK' ? 'goleiro ' : '';
  if (p.action !== 'none') return s + (p.action === 'skill' ? 'drible ' + (p.sk ? p.sk.id : p.skill) : p.action);
  if (p.kickT > 0) return s + 'chute ' + (p.kickFam || p.kickKind || '');
  if (p.depT >= 0 && p.depT < 1) return s + 'depois do chute';
  if (m.owner === p) return s + (p.touchT > (t0 || 0) + 1e-6 || p.touchT > 0.1 ? 'toque' : 'conduz');
  if (m.passTarget === p || p.rcvN > 0) return s + 'recebe';
  return s + (p.speed < 0.6 ? 'parado' : p.speed < 3 ? 'anda' : 'corre') + (p.jockey ? ' cercando' : '');
}
export async function atravessa(raiz = '/src', { seeds = [1, 2], de = 20, seg = 50, piores = 12, so = null } = {}) {
  const { Match } = await import(raiz + '/sim/match.js'), { PlayerView } = await import(raiz + '/render/actors.js');
  const T = {}, lista = [], saltos = [], anda = [], cena = new THREE.Scene();
  for (const seed of seeds) {
    const m = new Match({ seed, demo: true }), vs = m.players.map((p) => new PlayerView(cena, p)), E = vs.map(() => ({})), t0 = [];
    PlayerView.match = m;
    for (let i = 0; i < 60 * (de + seg) && m.phase !== 'fulltime'; i++) {
      m.step(DT); m.events.length = 0;
      if (i < 60 * de - 20) continue;
      for (const v of vs) {
        const p = v.p; if (p.sentOff) continue;
        const k = situacao(m, p, t0[p.id]); t0[p.id] = p.touchT || 0;
        v.update(1, DT, false, m.owner === p, m.ball);
        const pulou = Math.hypot(p.x - (E[p.id].x ?? p.x), p.z - (E[p.id].z ?? p.z)) > 0.5; E[p.id].x = p.x; E[p.id].z = p.z; // (reposto no campo)
        if (i < 60 * de || pulou) { E[p.id].q = null; continue; }
        const r = confere(v, E[p.id], T, k);
        if (so && !k.includes(so)) continue;
        const onde = [k, seed, p.id, i, p.speed.toFixed(1)];
        if (r.d > 0.03) lista.push([+(100 * r.d).toFixed(1), r.onde, ...onde]);
        if (r.w > 40) saltos.push([Math.round(r.w), r.junta, ...onde]);
        if (r.solto > 0.8) anda.push([+r.solto.toFixed(1), 'm/s', ...onde]);
      }
    }
    PlayerView.match = null;
    await new Promise((r) => setTimeout(r, 0));
  }
  // Os piores lances: um por jogador e situação a cada 40 passos.
  const topo = (lista) => {
    const vi = new Set(), top = [];
    for (const l of lista.sort((a, b) => b[0] - a[0])) { const c = `${l[2]} ${l[3]} ${l[4]} ${Math.round(l[5] / 40)}`; if (vi.has(c)) continue; vi.add(c); top.push(l.join(' ')); if (top.length >= piores) break; }
    return top;
  };
  return { ...resumo(T), piores: topo(lista), saltos: topo(saltos), arrasta: topo(anda) };
}
const juntas = (v) => [v.legL.hip.rotation.z, v.legR.hip.rotation.z, v.legL.knee.rotation.z, v.legR.knee.rotation.z, v.legL.hip.rotation.x, v.legR.hip.rotation.x];

export async function jogo(raiz = '/src', { seeds = [1, 2], de = 20, seg = 50 } = {}) {
  const { Match } = await import(raiz + '/sim/match.js'), { PlayerView } = await import(raiz + '/render/actors.js');
  const T = {}, piores = [], rapidas = [], cena = new THREE.Scene();
  for (const seed of seeds) {
    const m = new Match({ seed, demo: true }), vs = m.players.map((p) => new PlayerView(cena, p)), ant = [], antes = [];
    PlayerView.match = m; // (o domínio lê a partida)
    for (let i = 0; i < 60 * (de + seg) && m.phase !== 'fulltime'; i++) {
      m.step(DT); m.events.length = 0;
      if (i < 60 * de - 20) continue;
      for (const v of vs) {
        const p = v.p, n = p.id;
        if (p.sentOff) continue;
        v.update(1, DT, false, m.owner === p, m.ball);
        const A = ant[n], J = juntas(v), livre = m.phase === 'play' && p.role !== 'GK' && p.action === 'none' && !(p.kickT > 0) && p.speed >= 0.8, foi = antes[n];
        ant[n] = J; antes[n] = livre;
        if (i < 60 * de || !livre) continue;
        const a = Math.abs(wrap(Math.atan2(p.vz, p.vx) - p.facing)), d = pernas(v), s = p.speed;
        const k = (a < 0.45 ? '1 frente' : a < 0.9 ? '2 diagonal' : a < 2.2 ? '3 lado' : '4 costas') + (s < 3 ? ' lento' : s < 4.6 ? ' medio' : ' rapido');
        const o = T[k] || (T[k] = { n: 0, c10: 0, c7: 0, t7: 0, v: [], tw: [] });
        o.n++; if (d.coxa < 0.1) o.c10++; if (d.coxa < 0.07) o.c7++; if (d.canela < 0.07) o.t7++;
        if (d.coxa < 0.05) piores.push([+(100 * d.coxa).toFixed(1), seed, n, i, r2(s), r2(a)]);
        if (A && foi) { let g = 0; for (let z = 0; z < 6; z++) g = Math.max(g, Math.abs(J[z] - A[z]) / DT); o.v.push(g); if (g > 45) rapidas.push([+g.toFixed(0), seed, n, i, r2(s), r2(a)]); }
        o.tw.push(Math.abs(costas(v).rotation.y));
      }
    }
  }
  PlayerView.match = null;
  const pc = (x, o) => (100 * x / o.n).toFixed(1) + '%', L = {};
  for (const k of Object.keys(T).sort()) {
    const o = T[k];
    L[k] = `${o.n} q · coxa <10 ${pc(o.c10, o)} <7 ${pc(o.c7, o)} · canela <7 ${pc(o.t7, o)} · junta ${quant(o.v, 0.5).toFixed(0)}/${quant(o.v, 0.99).toFixed(0)}/${quant(o.v, 1).toFixed(0)} · torce ${quant(o.tw, 0.5).toFixed(2)}/${quant(o.tw, 0.99).toFixed(2)}`;
  }
  piores.sort((x, y) => x[0] - y[0]); rapidas.sort((x, y) => y[0] - x[0]);
  return { ...L, abaixoDe5cm: piores.length, piores: piores.slice(0, 8).map(String), juntas: rapidas.slice(0, 8).map(String) };
}

// Um jogador, quadro a quadro: tornozelos e joelhos em relação ao quadril dele (frente, direita, altura).
export async function lance(raiz = '/src', { seed = 1, id = 9, de = 0, ate = 60, desde = 1180 } = {}) {
  const { Match } = await import(raiz + '/sim/match.js'), { PlayerView } = await import(raiz + '/render/actors.js');
  const m = new Match({ seed, demo: true }), v = new PlayerView(new THREE.Scene(), m.players[id]), p = v.p, L = [];
  PlayerView.match = m;
  for (let i = 0; i <= ate; i++) {
    m.step(DT); m.events.length = 0;
    if (i < Math.min(desde, de - 60)) continue;
    v.update(1, DT, false, m.owner === p, m.ball);
    if (i < de) continue;
    const c = Math.cos(v.hipYaw), s = Math.sin(v.hipYaw), rumo = Math.atan2(p.vz, p.vx), d = pernas(v), G = v.gaitTmp;
    const em = (j) => { const e = j.matrixWorld.elements, x = e[12] - v.root.position.x, z = e[14] - v.root.position.z; return [r2(x * c + z * s), r2(c * z - s * x), r2(e[13])].join(' '); };
    L.push(`${i} v${r2(p.speed)} corpo ${r2(wrap(rumo - p.facing))} quadril ${r2(wrap(rumo - v.hipYaw))} giro ${r2(p.w)} ${p.action} · coxa ${(100 * d.coxa).toFixed(0)} canela ${(100 * d.canela).toFixed(0)}`
      + ` · E${G[0].st} ${r2(G[0].a)} ${em(v.legL.ankle)} j ${em(v.legL.knee)} · D${G[1].st} ${r2(G[1].a)} ${em(v.legR.ankle)} j ${em(v.legR.knee)}`);
  }
  return L;
}
