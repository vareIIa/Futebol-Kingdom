// Pernas de quem corre sem a bola (src/render/anim/locomotion.js, passos.js): elas se atravessam?
// Precisa de three: rodar numa página com o mapa de módulos (filmstrip.html, grafico.html).
//
//   const P = await import('/tools/pernas.js');
//   await P.jogo('/src', { seeds: [1, 2], de: 20, seg: 50 })
//   P.lance('/src', { seed: 1, id: 13, de: 1728, ate: 1746 })   // um jogador, quadro a quadro
//
// jogo: por ângulo entre o corpo e a corrida (frente, diagonal, lado, costas) e velocidade: % dos
// quadros com as coxas a menos de 10 e de 7 cm uma da outra (eixo a eixo; a coxa tem uns 8 cm de
// raio), idem as canelas (7 cm), a junta mais rápida (rad/s: mediana, p99, máximo) e a torção do
// tronco (rad: mediana, p99). piores: [cm, semente, jogador, passo, m/s, ângulo]; juntas: idem, em rad/s.
import * as THREE from 'three';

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
        o.tw.push(Math.abs(v.spine.rotation.y));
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
