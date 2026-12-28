// Pernas que saltam: a velocidade das juntas (quadril, joelho, tornozelo) de cada
// jogador, quadro a quadro, com a partida desenhada. Conta os quadros acima de lim
// (rad/s) por situação (corre, conduz, chute...) e os graves, acima de grave, em que
// a perna se vê saltar. Na página da tira (filmstrip.html, que tem o three):
//   const T = await import('/tools/estalos.js'); await T.estalos('/src', { seeds: [1, 2, 3] })
const JUNTAS = [['quadril', 'hip'], ['joelho', 'knee'], ['tornozelo', 'ankle']];

export async function estalos(raiz, { seeds = [1, 2, 3], seg = 60, de = 20, lim = 40, grave = 75, campo = null } = {}) {
  const THREE = await import('three');
  const { Match } = await import(raiz + '/sim/match.js'), { PlayerView } = await import(raiz + '/render/actors.js');
  const por = {}, graves = {}, lista = [];
  let min = 0, total = 0;
  for (const seed of seeds) {
    const m = new Match({ seed, demo: true, ...(campo ? { campo } : null) }), cena = new THREE.Scene(), vs = m.players.map((p) => new PlayerView(cena, p)), antes = [], toque = [];
    PlayerView.match = m;
    for (let i = 0; i < 60 * (de + seg) && m.phase !== 'fulltime'; i++) {
      m.step(1 / 60); m.events.length = 0;
      if (i < 60 * (de - 1)) continue;
      for (const v of vs) {
        const p = v.p, a = antes[p.id], t0 = toque[p.id] || 0;
        v.update(1, 1 / 60, false, m.owner === p, m.ball);
        const q = antes[p.id] = JUNTAS.flatMap(([, j]) => [v.legL[j].quaternion.clone(), v.legR[j].quaternion.clone()]);
        toque[p.id] = p.touchT || 0;
        if (i < 60 * de || !a || m.phase !== 'play' || p.sentOff) continue;
        min += 1 / 3600;
        let w = 0, k = 0;
        q.forEach((x, j) => { const g = 2 * Math.acos(Math.min(1, Math.abs(x.dot(a[j])))) * 60; if (g > w) { w = g; k = j; } });
        if (w <= lim) continue;
        const o = (p.role === 'GK' ? 'goleiro ' : '') + (p.action !== 'none' ? p.action : p.kickT > 0 ? 'chute' : p.depT >= 0 && p.depT < 1 ? 'depois' : p.touchT > t0 + 1e-6 ? 'toque'
          : m.owner === p ? 'conduz' : m.passTarget === p ? 'recebe' : 'corre');
        total++; por[o] = (por[o] || 0) + 1;
        if (w > grave) { graves[o] = (graves[o] || 0) + 1; lista.push([Math.round(w), o, JUNTAS[k >> 1][0], seed, p.id, i, p.speed.toFixed(1), p.kickT > 0 ? (p.kickFam || p.kickKind) + ' ' + p.kickStyle : ''].join(' ')); }
      }
    }
    PlayerView.match = null;
    await new Promise((r) => setTimeout(r, 0));
  }
  lista.sort((x, y) => parseFloat(y) - parseFloat(x));
  return { min: +min.toFixed(1), porMin: +(total / min).toFixed(2), por, graves, lista: lista.slice(0, 40) };
}
