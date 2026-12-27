// Mede o corpo com corpo numa partida IA x IA (console: import('/tools/contato.js')).
// salto: quanto a posição mudou num passo além do que a velocidade explica (cm);
// encostados: % do tempo com alguém a menos de um ombro do outro.
export async function contato(raiz, seeds = [2100, 2101], seg = 60) {
  const { Match, IDLE_INPUT } = await import(`${raiz}/sim/match.js`);
  const S = [], A = []; let ep = 0, mate = 0, n = 0, enc = 0, min = 9;
  for (const seed of seeds) {
    const m = new Match({ seed, demo: true }), last = new Map();
    for (let i = 0; i < seg * 60; i++) {
      const b = m.players.map((p) => [p.x, p.z, p.vx, p.vz]);
      m.step(1 / 60, IDLE_INPUT); m.events.length = 0;
      if (m.phase !== 'play') continue;
      m.players.forEach((p, k) => {
        if (p.busy || p.role === 'GK') return;
        S.push(100 * Math.min(Math.hypot(p.x - b[k][0] - p.vx / 60, p.z - b[k][1] - p.vz / 60), Math.hypot(p.x - b[k][0] - b[k][2] / 60, p.z - b[k][1] - b[k][3] / 60)));
        A.push(60 * Math.hypot(p.vx - b[k][2], p.vz - b[k][3]));
      });
      n++; let any = false;
      for (let a = 0; a < 22; a++) for (let c = a + 1; c < 22; c++) {
        const p = m.players[a], q = m.players[c], d = Math.hypot(p.x - q.x, p.z - q.z);
        if (d < 0.8) { any = true; if (d < min) min = d; const k = a * 22 + c; if (!last.has(k) || i - last.get(k) > 20) { ep++; if (p.team === q.team) mate++; } last.set(k, i); }
      }
      if (any) enc++;
    }
  }
  const q = (L, f) => +L[Math.min(L.length - 1, Math.floor(L.length * f))].toFixed(2);
  S.sort((x, y) => x - y); A.sort((x, y) => x - y);
  const min_ = seeds.length * seg / 60;
  return { encontrosPorMin: +(ep / min_).toFixed(1), entreCompanheiros: +(mate / min_).toFixed(1), encostados: +(100 * enc / n).toFixed(1), maisPerto: +min.toFixed(2), salto: { p99: q(S, 0.99), p999: q(S, 0.999), max: q(S, 1) }, acel: { p99: q(A, 0.99), p999: q(A, 0.999), max: q(A, 1) } };
}
