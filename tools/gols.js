// De onde vêm os gols e as finalizações, em partidas IA x IA. Só simulação.
//
//   const G = await import('/tools/gols.js');
//   await G.origem('/src', { seeds: [1, 2, 3, 4] })
//
// Por partida: gols, finalizações (pé, cabeça, voleio), no alvo e cruzamentos; e, de cada
// gol, como foi (pé, cabeça, voleio), de que distância e o que veio antes (cruzamento, enfiada,
// tabela, sobra).
export async function origem(raiz = '/src', { seeds = [1, 2, 3, 4], dur = 0 } = {}) {
  const { Match, attackDir } = await import(`${raiz}/sim/match.js`), { PITCH } = await import(`${raiz}/config.js`);
  const S = { pe: 0, cabeca: 0, voleio: 0, alvo: 0, cruzamentos: 0, escanteios: 0 }, gols = [], placar = [];
  for (const seed of seeds) {
    const m = new Match({ seed, demo: true, duration: dur });
    let ult = null, cruz = -99, enf = -99, tab = -99, reb = -99;
    for (let i = 0; i < 60 * 900 && m.phase !== 'fulltime'; i++) {
      m.step(1 / 60); const evs = m.events; m.events = [];
      for (const e of evs) {
        if (e.type === 'cross') { S.cruzamentos++; cruz = m.time; }
        else if (e.type === 'throughball') enf = m.time;
        else if (e.type === 'run' && e.giveAndGo) tab = m.time;
        else if (e.type === 'save' || e.type === 'post' || e.type === 'deflect' || e.type === 'punch') { if (e.type === 'save') S.alvo++; reb = m.time; }
        else if (e.type === 'out' && e.kind === 'corner') S.escanteios++;
        else if (e.type === 'shot') {
          const p = m.players[e.id], dir = attackDir(p.team), como = e.header ? 'cabeca' : e.volley ? 'voleio' : 'pe';
          S[como]++;
          const veio = m.time - reb < 2.5 ? 'sobra' : m.time - cruz < 3.5 ? 'cruzamento' : m.time - enf < 4 ? 'enfiada' : m.time - tab < 4 ? 'tabela' : 'jogada';
          ult = { como, d: Math.hypot(dir * PITCH.halfLength - m.ball.x, m.ball.z), veio, estilo: e.style || '' };
        } else if (e.type === 'goal') gols.push({ seed, t: Math.round(m.time), ...(ult || {}), contra: !!e.ownGoal });
      }
      if (i % 4000 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    placar.push(m.score[0] + m.score[1]);
  }
  const n = seeds.length, conta = (k) => { const o = {}; for (const g of gols) o[g[k]] = (o[g[k]] || 0) + 1; return o; };
  return { golsPorPartida: +(gols.length / n).toFixed(2), placar, porPartida: Object.fromEntries(Object.entries(S).map(([k, v]) => [k, +(v / n).toFixed(1)])), como: conta('como'), veio: conta('veio'),
    distancia: +(gols.reduce((a, g) => a + (g.d || 0), 0) / (gols.length || 1)).toFixed(1), gols: gols.map((g) => `${g.como} ${g.estilo} ${(g.d || 0).toFixed(0)}m ${g.veio}${g.contra ? ' contra' : ''}`) };
}
