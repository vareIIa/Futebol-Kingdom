// Como os passes chegam numa partida IA x IA (console: import('/tools/recepcao.js')).
// parado: % de recepções com quem recebe a menos de 1 m/s quando a bola chega;
// esperou: tempo médio parado antes de ela chegar; depois: velocidade 0,5 s depois.
export async function recepcao(raiz, seeds = [2100, 2101], seg = 90) {
  const { Match, IDLE_INPUT } = await import(`${raiz}/sim/match.js`);
  const R = [];
  for (const seed of seeds) {
    const m = new Match({ seed, demo: true }), idle = new Float64Array(22);
    let last = null, alvo = null, seguir = [];
    for (let i = 0; i < seg * 60; i++) {
      m.step(1 / 60, IDLE_INPUT); m.events.length = 0;
      if (m.phase !== 'play' || m.deadBall) { alvo = null; last = m.owner; continue; }
      for (const p of m.players) idle[p.id] = p.speed < 1 ? idle[p.id] + 1 / 60 : 0;
      if (m.passTarget) alvo = m.passTarget;
      const o = m.owner;
      if (o && o !== last && o === alvo && o.role !== 'GK') {
        const goal = o.team === 0 ? 1 : -1, dir = (m.half === 2 ? -1 : 1) * goal;
        const r = { v: o.speed, idle: idle[o.id], frente: Math.cos(o.facing) * dir, t: i, p: o };
        R.push(r); seguir.push(r);
      }
      if (o) { last = o; if (o !== alvo) alvo = null; }
      seguir = seguir.filter((r) => { if (i - r.t === 30) { r.v05 = r.p.speed; return false; } return true; });
    }
  }
  const med = (f) => +(R.reduce((a, r) => a + f(r), 0) / Math.max(1, R.length)).toFixed(2);
  return { n: R.length, velocidade: med((r) => r.v), parado: +(100 * med((r) => (r.v < 1 ? 1 : 0))).toFixed(0), esperou: med((r) => r.idle), deFrente: +(100 * med((r) => (r.frente > 0.3 ? 1 : 0))).toFixed(0), depois: med((r) => r.v05 || 0) };
}
