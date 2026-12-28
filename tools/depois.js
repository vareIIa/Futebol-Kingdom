// O que o corpo faz depois do passe e do chute (src/sim/after.js, queda.js). Só simulação.
//
//   const D = await import('/tools/depois.js');
//   await D.jogos('/src', { seeds: [1, 2, 3] })
//
// Por tipo de bola: quantas vezes cada jeito, por quanto tempo o jogador ficou parado no
// lugar logo depois do contato (s, média), quantos em 100 chutes acabam em queda (quedas, por
// jogo, conta também o pouso das bicicletas, tesouras e peixinhos), reações a passe bom por
// partida e, por jeito, aceleração (m/s²) e giro (°/s): [mediana, p99, máximo].
export async function jogos(raiz = '/src', { seeds = [1, 2, 3], dur = 0 } = {}) {
  const { Match } = await import(`${raiz}/sim/match.js`), { BALL } = await import(`${raiz}/config.js`);
  const K = {}, R = { chutes: 0, finaliza: 0, quedas: 0, boa: 0, gols: 0, golCaido: 0, erros: 0, bola: 0 }, dv = {}, giro = {}, parado = {}, caiu = {}, poe = (o, k, v) => (o[k] || (o[k] = [])).push(v);
  for (const seed of seeds) {
    const m = new Match({ seed, demo: true, duration: dur, comemora: true }), T = new Map(), mood = [], ant = m.players.map(() => ({ vx: 0, vz: 0, f: 0 }));
    for (let i = 0; i < 60 * 900 && m.phase !== 'fulltime'; i++) {
      const bx = m.ball.x, bz = m.ball.z, fase = m.phase, act = m.players.map((p) => p.action);
      m.step(1 / 60); const evs = m.events; m.events = [];
      if (fase === 'play' && m.phase === 'play' && Math.hypot(m.ball.x - bx, m.ball.z - bz) > 0.75 && !m.deadBall) R.bola++;
      if (!m.players.every((p) => Number.isFinite(p.x + p.z + p.vx + p.vz + p.facing))) { R.erros++; break; }
      for (const p of m.players) {
        const A = ant[p.id], on = p.depT >= 0 && p.depT < p.depM && p !== m.owner;
        if (p.depT === 0 || (p.depT > 0 && p.depT < 1 / 90)) {
          const k = p.depK; (K[k] || (K[k] = {}))[p.depJ] = (K[k][p.depJ] || 0) + 1;
          if (['shot', 'finesse', 'chip'].includes(k)) R.chutes++;
          T.set(p.id, { k, t: 0, quieto: 0 });
        }
        const E = T.get(p.id);
        if (E) { E.t += 1 / 60; if (E.t < 0.8 && p.speed < 0.35) E.quieto += 1 / 60; if (E.t > 0.8) { (parado[E.k] || (parado[E.k] = [])).push(E.quieto); T.delete(p.id); } }
        if ((on || p.action === 'queda') && m.phase === 'play') { const j = p.action === 'queda' ? 'queda' : p.depJ; poe(dv, j, Math.hypot(p.vx - A.vx, p.vz - A.vz) * 60); poe(giro, j, Math.abs(Math.atan2(Math.sin(p.facing - A.f), Math.cos(p.facing - A.f))) * 60 * 57.3); }
        A.vx = p.vx; A.vz = p.vz; A.f = p.facing;
        if (p.action === 'queda' && act[p.id] !== 'queda') { R.quedas++; caiu[p.quedaK] = (caiu[p.quedaK] || 0) + 1; }
        if (p.mood === 'boa' && mood[p.id] !== 'boa') R.boa++;
        mood[p.id] = p.mood;
      }
      R.finaliza += evs.filter((e) => e.type === 'shot').length;
      for (const e of evs) if (e.type === 'goal') { R.gols++; if (e.scorer >= 0 && m.players[e.scorer].celebPhase === 'levanta') R.golCaido++; }
      if (i % 4000 === 0) await new Promise((r) => setTimeout(r, 0));
    }
  }
  const pct = (a, q) => (a.length ? +[...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(q * a.length))].toFixed(1) : 0), med = (a) => +(a.reduce((x, y) => x + y, 0) / (a.length || 1)).toFixed(2), n = seeds.length;
  return { porJogo: { finalizacoes: +(R.finaliza / n).toFixed(1), chutes: +(R.chutes / n).toFixed(1), gols: +(R.gols / n).toFixed(2), boa: +(R.boa / n).toFixed(1), quedas: +(R.quedas / n).toFixed(2) }, caiPor100Chutes: +(100 * ['shot', 'finesse', 'chip'].reduce((s, k) => s + ((K[k] || {}).cai || 0), 0) / (R.chutes || 1)).toFixed(1), golCaido: R.golCaido,
    jeitos: K, caiu, parado: Object.fromEntries(Object.entries(parado).map(([k, a]) => [k, med(a)])), acel: Object.fromEntries(Object.entries(dv).map(([k, a]) => [k, [pct(a, 0.5), pct(a, 0.99), pct(a, 1)]])), giro: Object.fromEntries(Object.entries(giro).map(([k, a]) => [k, [pct(a, 0.5), pct(a, 0.99), pct(a, 1)]])), erros: R.erros, bola: R.bola };
}
