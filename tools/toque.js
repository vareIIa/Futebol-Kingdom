// O pé chega à bola ou pula até ela? A cada toque (domínio e condução), a junta da perna mais rápida
// no quadro do contato (rad/s), por tipo de toque: combinado antes ou de surpresa, e com que parte do
// pé. Acima de 40 a perna salta aos olhos. No console de tools/filmstrip.html (que tem o three.js):
//
//   await (await import('/tools/toque.js')).toques('/src', { seeds: [1, 2, 3] })
//
// piores: [rad/s, tipo, semente, jogador, passo, velocidade, giro].
import * as THREE from 'three';

const DT = 1 / 60;
const pernas = (v) => [v.legL.hip, v.legR.hip, v.legL.knee, v.legR.knee].map((o) => o.quaternion.clone());
export const giroMaximo = (A, B) => B.reduce((g, q, i) => Math.max(g, 2 * Math.acos(Math.min(1, Math.abs(q.dot(A[i])))) / DT), 0);

export async function toques(raiz = '/src', { seeds = [1, 2, 3], de = 20, seg = 120, lim = 40, bruto = false } = {}) {
  const { Match } = await import(raiz + '/sim/match.js'), { PlayerView } = await import(raiz + '/render/actors.js');
  const T = {}, L = [];
  for (const seed of seeds) {
    const m = new Match({ seed, demo: true }), cena = new THREE.Scene(), vs = m.players.map((p) => new PlayerView(cena, p)), ant = [];
    PlayerView.match = m; // (o domínio lê a partida)
    for (let i = 0; i < 60 * (de + seg) && m.phase !== 'fulltime'; i++) {
      const antes = m.players.map((p) => ({ tp: p.tp && { ...p.tp }, r: p.rcvN, pe: p.rcvFoot, dono: m.owner === p, t: p.touchT }));
      m.step(DT); m.events.length = 0;
      if (i < 60 * de - 60) continue;
      for (const v of vs) {
        const p = v.p, a = antes[p.id];
        v.update(1, DT, false, m.owner === p, m.ball);
        const A = ant[p.id], B = ant[p.id] = pernas(v);
        if (i < 60 * de || m.phase !== 'play' || p.role === 'GK' || !(p.touchT > a.t + 1e-6)) continue;
        const certo = a.dono ? a.tp && a.tp.n <= 2 && a.tp.foot === p.touchSide : a.r > 0 && a.r <= 2 && a.pe === p.touchSide;
        const k = `${a.dono ? 'conduz' : 'domina'} ${certo ? 'combinado' : 'de surpresa'} ${p.touchKind}`, g = giroMaximo(A, B);
        (T[k] ||= []).push(g);
        if (g > lim) L.push([Math.round(g), k, seed, p.id, i, +p.speed.toFixed(1), +p.w.toFixed(1)]);
      }
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  PlayerView.match = null;
  L.sort((x, y) => y[0] - x[0]);
  const R = Object.fromEntries(Object.entries(T).sort().map(([k, a]) => [k, `${a.length} · salta ${Math.round(100 * a.filter((g) => g > lim).length / a.length)}% · média ${Math.round(a.reduce((s, g) => s + g, 0) / a.length)}`]));
  const todos = Object.values(T).flat();
  return { toques: todos.length, salta: todos.filter((g) => g > lim).length, ...R, piores: bruto ? L : L.slice(0, 12).map(String) };
}
