// Cenas do gramado (grafico.html?tema=grama). As marcas nascem do mesmo jeito que no
// jogo: Turf.update lendo bonecos e bola. Aqui um boneco de mentira faz os lances.
const DT = 1 / 60;

// ev(J, x, z): lances em sequência perto de (x, z). Devolve quantos passos levou.
export function lances(J, x, z) {
  const T = J.S.turf, p = { id: 900, team: 0, role: 'MF', x, z, vx: 0, vz: 0, ax: 0, az: 0, facing: 0, action: null, downT: 0, stride: 0 };
  const W = [{ x, y: 0.05, z: z - 0.1 }, { x, y: 0.05, z: z + 0.1 }], v = { p, ankW: W, off: false }, longe = { x: 0, y: 0.11, z: 0, px: 0, py: 0.11, pz: 0, vx: 0, vy: 0, vz: 0 };
  let n = 0;
  const anda = (b = longe) => { T.update(DT, [v], b); n++; };
  const pes = (fs = 0) => { for (const [i, w] of W.entries()) { w.x += fs * DT; w.z = p.z + (i ? 0.1 : -0.1); } };
  const solta = (nx, nz) => { p.id++; p.action = null; p.x = nx; p.z = nz; p.vx = p.vz = p.ax = p.az = 0; for (const [i, w] of W.entries()) { w.x = nx; w.z = nz + (i ? 0.1 : -0.1); w.y = 0.05; } anda(); anda(); };
  // Carrinho: entra a 7,5 m/s e para em 3,5 m.
  solta(x, z); p.vx = 7.5; anda(); p.action = 'slide';
  for (let k = 0; k < 60 && p.vx > 0.4; k++) { p.x += p.vx * DT; p.vx -= 8 * DT; W[0].x = W[1].x = p.x + 0.5; anda(); }
  p.action = null; anda();
  // Freada do pique, corte e arrancada: o pé pisa com a força do corpo.
  const pisa = (nx, nz, vx, ax, az) => { solta(nx, nz); p.vx = vx; p.ax = ax; p.az = az; for (const w of W) w.y = 0.3; anda(); anda(); for (const w of W) w.y = 0.05; for (let k = 0; k < 6; k++) anda(); for (const w of W) w.y = 0.3; anda(); anda(); };
  pisa(x + 0.5, z + 1.2, 7, -16, 0); pisa(x + 1.8, z + 1.2, 6, 0, 16); pisa(x + 3, z + 1.2, 4, 15, 0);
  // Chutes fortes: a bola sai do lugar a 26 m/s.
  const chuta = (nx, nz, a = 0) => { const b = { ...longe, x: nx, z: nz, px: nx, pz: nz }; anda(b); anda(b); Object.assign(b, { px: nx, pz: nz, x: nx + 0.43 * Math.cos(a), z: nz + 0.43 * Math.sin(a), y: 0.2, vx: 26 * Math.cos(a), vz: 26 * Math.sin(a), vy: 3 }); anda(b); };
  chuta(x + 1, z + 2.2); chuta(x + 2.4, z + 2.3, 0.5);
  // Mergulho do goleiro.
  solta(x + 4, z + 1.6); p.action = 'dive'; p.diveDir = 1; for (let k = 0; k < 40; k++) { p.z += 1.2 * DT; anda(); } p.action = null; anda();
  return n;
}
const LIMPO = async (J) => { J.emJogo(); J.passo(2); };
const PARADA = { x: 0, y: 0.11, z: 0, px: 0, py: 0.11, pz: 0, vx: 0, vy: 0, vz: 0 }; // bola longe, para o gramado andar sozinho
// Câmeras das medidas: transmissão, repetição e duas rentes, onde a grama tem altura.
const CAM = { tv: { cam: [20, 27, 50], look: [22, 0.5, 0] }, rasante: { cam: [33, 1.6, 9], look: [33, 0.3, 3] }, chao: { cam: [33, 0.5, 6], look: [33, 0.2, 3] }, rente: { cam: [36, 0.35, 0.9], look: [36, 0, 0], fov: 40 } };
// Tempo de placa em 1920×1080 cheio (1024×768 no nível baixo), seja qual for a escala da
// tela de quem mede.
async function placa(J, quais = Object.keys(CAM)) {
  const R = J.g.renderer, P = J.S._env.post, C = P.composer, r = {}, [w, h] = J.S.quality() === 'low' ? [1024, 768] : [1920, 1080];
  R.setPixelRatio(1); R.setSize(w, h, false); if (C) { C.setPixelRatio(1); C.setSize(w, h); } else P.setSize();
  for (const k of quais) { J.olha(CAM[k]); J.foto(); J.foto(); r[k] = { ms: [await J.gpu(), await J.gpu()], ...J.conta() }; }
  return r;
}
// Pontos do mapa de dano em volta de (x, z), para comparar dois instantes.
function mapa(J, x, z, n = 200) {
  const rt = J.S.turf.dano.rt, b = new Uint8Array(n * n * 4), M = [57.5, 57.5 * rt.height / rt.width];
  J.g.renderer.readRenderTargetPixels(rt, Math.round((x / M[0] + 1) / 2 * rt.width), Math.round((z / M[1] + 1) / 2 * rt.height), n, n, b);
  return b;
}
// Registros por tipo (dano.js): passadas, travas, chutes, trechos de carrinho, pontas, corpos, joelhos.
function conta(J) { const D = J.S.turf.dano, c = [0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < D.n; i++) c[D.R[i * 12 + 8]]++; return c; }

export const cenas = {
  geral: {
    fotos: 4,
    async monta(J, foto) {
      J.parte(84, 400);
      foto({ cam: [20, 27, 50], look: [22, 0.5, 0] }, 'câmera do jogo'); foto({ cam: [-30, 27, 50], look: [-34, 0.5, 0] }, 'câmera do jogo, outro lado');
      foto({ cam: [40, 5, 18], look: [40, 0, 2] }, '5 m'); foto({ cam: [38, 2.6, 12], look: [44, 0.6, 0] }, 'repetição');
      return {};
    },
    mede: (J) => placa(J),
  },
  perto: {
    fotos: 4,
    async monta(J, foto) {
      await LIMPO(J);
      foto({ cam: [33, 1.6, 9], look: [33, 0, 3.5] }, '1,6 m'); foto({ cam: [33, 0.6, 5.4], look: [33, 0, 3] }, '0,6 m, linha da meia-lua');
      foto({ cam: [47, 3, 8], look: [50, 0.5, 0] }, 'pequena área'); foto({ cam: [36, 0.35, 0.9], look: [36, 0, 0], fov: 40 }, '1 m do chão');
      return {};
    },
  },
  dano: {
    fotos: 6,
    async monta(J, foto) {
      await LIMPO(J); const n = lances(J, 24, 3);
      foto({ cam: [27, 2.4, 9], look: [26.6, 0, 4] }, 'todos os lances, 2,4 m'); foto({ cam: [25.6, 0.8, 5.2], look: [26, 0, 3], fov: 40 }, 'carrinho'); foto({ cam: [25.4, 0.6, 6.4], look: [25.6, 0, 5.2], fov: 40 }, 'chutes');
      foto({ cam: [24.8, 0.6, 5.4], look: [25.2, 0, 4.2], fov: 40 }, 'freada, corte, arrancada'); foto({ cam: [26, 27, 50], look: [27, 0.5, 4], fov: 14 }, 'câmera do jogo, aproximada');
      // Dois minutos depois: o que ficou.
      for (let k = 0; k < 120; k++) J.S.turf.update(1, [], PARADA);
      foto({ cam: [27, 2.4, 9], look: [26.6, 0, 4] }, 'dois minutos depois');
      return { passos: n };
    },
    // O campo com nenhuma marca e com 1500 custa o mesmo (só a versão nova tem o mapa).
    async mede(J) {
      const T = J.S.turf, D = T.dano, r = {}; if (!D) return r;
      for (const n of [0, 1500]) {
        D.clear(); for (let i = 0; i < n; i++) { const k = i % 4; D.marca([1, 2, 3, 5][k], 20 + Math.random() * 30, (Math.random() - 0.5) * 30, Math.random() * 6.28, [0.4, 0.66, 0.5, 2.1][k], [0.17, 0.36, 0.66, 1][k], 0.8, Math.random(), T.t, 0, 0.8, 1); }
        for (let k = 0; k < 10; k++) T.update(DT, [], PARADA);
        r[`marcas${n}`] = await placa(J, ['tv', 'rasante']);
      }
      return r;
    },
  },
  // A grama com altura: fios, bola e chuteira dentro dela.
  volume: {
    fotos: 4,
    async monta(J, foto) {
      J.parte(84, 1); J.ate((m) => m.phase === 'play' && m.owner && m.owner.role !== 'GK' && !m.deadBall && !m.parada && m.time > 2, 1500); J.passo(20);
      const v = J.g.playerViews[(J.m.owner || J.m.players[9]).id]; await J.assenta(12); const b = J.bola.position;
      foto({ cam: [b.x + 0.5, 0.35, b.z + 1.3], look: [b.x, 0.15, b.z], fov: 40 }, 'bola, 0,35 m'); foto(J.em(v, 'corpo', [1.5, 0.5, 4], 30), 'jogador');
      foto(CAM.rente, 'linha, 0,35 m'); foto({ cam: [b.x - 11, 2.6, b.z - 15], look: [b.x, 0.6, b.z] }, 'câmera da repetição');
      return {};
    },
    mede: (J) => placa(J, ['rasante', 'chao', 'rente']),
  },
  // O campo volta ao que era na hora do lance, e depois ao que é: diferenca tem de dar zero.
  repeticao: {
    fotos: 4,
    async monta(J, foto) {
      await LIMPO(J); lances(J, 24, 3);
      const T = J.S.turf, D = T.dano, c = { cam: [25.4, 1.0, 4.3], look: [25.2, 0, 3], fov: 45 }; if (!D) { for (const t of ['agora', 'antes do lance', 'no meio', 'depois']) foto(c, t); return {}; }
      for (let k = 0; k < 8; k++) T.update(DT, [], PARADA);
      const h = []; for (let i = 0; i < D.n; i++) if (D.R[i * 12 + 8] === 3) h.push(D.R[i * 12 + 3]);
      const [t0, t1] = [h[0], h[h.length - 1]], agora = mapa(J, 23, 1), n = D.n, em = (t) => T.update(0, [], PARADA, T.t - t);
      foto(c, 'agora'); em(t0 - 0.05); foto(c, 'antes do lance'); em((t0 + t1) / 2); foto(c, 'no meio'); for (let t = (t0 + t1) / 2; t < t1 + 0.4; t += DT / 2) em(t); foto(c, 'depois');
      T.update(DT, [], PARADA); const volta = mapa(J, 23, 1); let diferenca = 0; for (let i = 0; i < agora.length; i += 4) if (agora[i + 2] !== volta[i + 2] || agora[i + 3] !== volta[i + 3]) diferenca++;
      return { registros: [n, D.n], carimbados: D.feito, diferenca };
    },
  },
  // O campo depois de jogar meio minuto de relógio (uns quatro minutos de partida).
  fim: {
    fotos: 4,
    async monta(J, foto) {
      J.parte(84, 1); const t0 = performance.now(); while (performance.now() - t0 < 25000 && J.m.phase !== 'fulltime') { J.passo(300, undefined, 0); if (J.g.state === 'halftime') J.g.resume(); }
      foto({ cam: [0, 27, 50], look: [0, 0.5, 0] }, 'câmera do jogo'); foto({ cam: [38, 2.6, 12], look: [44, 0.6, 0] }, 'repetição'); foto({ cam: [3, 1.0, 5], look: [2, 0, 1.5], fov: 45 }, '1 m'); foto({ cam: [46, 6, 9], look: [50, 0, 0], fov: 40 }, 'gol');
      return { tempo: Math.round(J.m.time), registros: J.S.turf.dano ? conta(J) : 0 };
    },
  },
};
