// Braços abertos demais? Em cada situação da partida: quanto cada braço se afasta do tronco (graus, no plano
// dos ombros) e a distância entre os cotovelos (m). Só jogadores de linha, com a bola rolando. Na página da tira:
//   const B = await import('/tools/bracos.js'); await B.bracos('/src', { seeds: [1, 2] })
// ang: [metade, 9 em cada 10, 99 em cada 100]; cot: idem; largo: % do tempo com os cotovelos a mais de 0,95 m.
export async function bracos(raiz, { seeds = [1, 2], seg = 25, de = 15, cada = 3 } = {}) {
  const THREE = await import('three');
  const { Match } = await import(raiz + '/sim/match.js'), { PlayerView } = await import(raiz + '/render/actors.js');
  const S = {}, a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  for (const seed of seeds) {
    const m = new Match({ seed, demo: true }), cena = new THREE.Scene(), vs = m.players.map((p) => new PlayerView(cena, p));
    PlayerView.match = m;
    for (let i = 0; i < 60 * (de + seg) && m.phase !== 'fulltime'; i++) {
      m.step(1 / 60); m.events.length = 0;
      if (i < 60 * (de - 1)) continue;
      for (const v of vs) {
        const p = v.p; v.update(1, 1 / 60, false, m.owner === p, m.ball);
        if (i < 60 * de || i % cada || m.phase !== 'play' || p.sentOff || p.role === 'GK') continue;
        const o = p.action !== 'none' ? p.action : p.kickT > 0 ? 'chute ' + p.kickKind : p.depT >= 0 && p.depT < 1 ? 'depois' : m.owner === p ? (p.close ? 'conduz curto' : 'conduz') : p.jockey ? 'cerca' : m.passTarget === p ? 'recebe'
          : p.speed < 0.4 ? 'parado' : p.speed < 2.2 ? 'anda' : p.speed < 5.4 ? 'corre' : 'pique';
        const e = S[o] || (S[o] = { ang: [], cot: [] });
        v.root.updateMatrixWorld(true);
        for (const [arm, sg] of [[v.armL, -1], [v.armR, 1]]) { d.set(0, -1, 0).applyQuaternion(arm.shoulder.quaternion); e.ang.push(Math.asin(Math.max(-1, Math.min(1, sg * d.z))) * 180 / Math.PI); }
        a.setFromMatrixPosition(v.armL.skin[1].matrixWorld); b.setFromMatrixPosition(v.armR.skin[1].matrixWorld); e.cot.push(a.distanceTo(b));
      }
    }
    PlayerView.match = null; await new Promise((r) => setTimeout(r, 0));
  }
  const q = (l, f) => l[Math.min(l.length - 1, Math.floor(l.length * f))], fora = {};
  const tot = Object.values(S).reduce((s, e) => s + e.cot.length, 0);
  for (const [k, e] of Object.entries(S).sort((x, y) => y[1].cot.length - x[1].cot.length)) {
    e.ang.sort((x, y) => x - y); const largo = e.cot.filter((x) => x > 0.95).length / e.cot.length; e.cot.sort((x, y) => x - y);
    fora[k] = `${(100 * e.cot.length / tot).toFixed(1)}% do tempo · ang ${[0.5, 0.9, 0.99].map((f) => q(e.ang, f).toFixed(0)).join('/')} · cot ${[0.5, 0.9, 0.99].map((f) => q(e.cot, f).toFixed(2)).join('/')} · largo ${(100 * largo).toFixed(0)}%`;
  }
  return fora;
}
