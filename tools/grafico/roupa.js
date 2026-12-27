// Cenas do uniforme (grafico.html?tema=roupa). Usa bonecos da partida nas situações dela.
import { leitor, medidor } from './furos.js';

const dt = 1 / 60;
const rapido = (J) => { let b = null, s = 0; for (const p of J.m.players) { if (p.role === 'GK' || p === J.m.owner) continue; const v = Math.hypot(p.vx, p.vz); if (v > s) { s = v; b = p; } } return J.g.playerViews[b.id]; };
const corre = async (J) => { J.parte(84, 200); J.ate((m) => m.players.some((p) => p.role !== 'GK' && p !== m.owner && Math.hypot(p.vx, p.vz) > 7.8), 4000); const v = rapido(J); J.olha(J.em(v, 'corpo', [2.6, 0.35, 1.5])); await J.assenta(); return v; };
const mais = (J, n) => { for (let i = 0; i < n; i++) J.passo(1); };
// Lances em que o pano sofre mais, provocados em quem está correndo: [nome, provoca, passos até
// a primeira foto, entre as duas]. provoca(J, v) devolve o boneco do lance.
export const LANCES = [
  ['carrinho', (J, v) => { v.p.tackleCd = 0; J.m.startTackle(v.p, 'slide'); return v; }, 14, 16],
  // Chutes de fora da área, cada vez mais no canto, até o goleiro ter de pular.
  ['mergulho', (J) => {
    for (const vz of [4, 3.4, 4.6, 3, 5, 2.6]) {
      J.emJogo(84); const b = J.m.ball, gk = J.m.players.find((p) => p.role === 'GK' && p.team === 1); J.esvazia(gk);
      gk.x = gk.px = 50.5; gk.z = gk.pz = 0; gk.vx = gk.vz = 0; b.x = 30; b.z = 0; b.y = 0.3; b.vx = 25; b.vz = vz; b.vy = 3.6; J.m.lastTouch = J.m.players.find((p) => p.team === 0 && p.role !== 'GK');
      if (J.ate(() => gk.action === 'dive', 90) > 0) return J.g.playerViews[gk.id];
    }
    throw new Error('o goleiro não mergulhou em nenhum chute');
  }, 14, 22],
  ['salto', (J, v) => { v.p.action = 'header'; v.p.actionT = 0.55; v.p.headKind = ''; return v; }, 14, 12],
  ['queda', async (J, v) => { const p = v.p; p.depA = p.depH = p.facing; p.depV = 1; p.depF = 0; (await J.imp('src/sim/queda.js')).cair(J.m, p); return v; }, 20, 26],
  ['joelhos', (J, v) => {
    const p = v.p, b = J.m.ball, d = p.team === 0 ? 1 : -1; p.celebration = 'joelho';
    J.solta(); p.x = p.px = d * 34; p.z = p.pz = 6; b.x = d * 50; b.z = 0; b.y = 0.6; b.vx = d * 24; b.vz = b.vy = 0; J.m.lastTouch = p;
    J.ate(() => p.celebPhase === 'slide', 900); return v;
  }, 16, 24],
];

// Finalizações no ar (sim/acrobatics.js): [jeito, onde ele espera, de onde a bola sai, por onde
// passa, em quantos segundos]. noAr deixa só ele perto, com a bola a caminho.
const NOAR = {
  bicicleta: [[41, -1], [44, 1.2, 24], [42.2, 1.95, -1.2], 1.25], tesoura: [[40, 1], [44, 1.2, 24], [42.4, 1.3, 1], 1.25],
  peixinho: [[36, 0], [45, 1.2, 24], [43, 1.0, 0.5], 1.25], voleio: [[40, 1], [51, 0.8, 9], [41.4, 0.42, 1.1], 1],
};
export async function noAr(J, jeito) {
  const { JEITO } = await J.imp('src/sim/acrobatics.js'), { BALL } = await J.imp('src/config.js'), [em, de, por, T] = NOAR[jeito], gosto = {};
  const m = J.emJogo(84), p = m.players.find((q) => q.team === 0 && q.role === 'FW'), b = m.ball, k = (1 + 0.0065 * Math.hypot(por[0] - de[0], por[2] - de[2])) / T;
  J.esvazia(p); p.x = p.px = em[0]; p.z = p.pz = em[1]; p.vx = p.vz = 0;
  b.place(de[0], de[2]); b.y = b.py = de[1]; b.vx = (por[0] - de[0]) * k; b.vz = (por[2] - de[2]) * k; b.vy = (por[1] - de[1]) / T + 0.5 * BALL.gravity * T;
  m.lastTouch = m.players.find((q) => q.team === 0 && q !== p); m.passTarget = p; m.kickSeq = (m.kickSeq || 0) + 1; p.acroSeq = m.kickSeq; p.acroVai = true;
  for (const K in JEITO) { gosto[K] = JEITO[K].gosto; JEITO[K].gosto = K === jeito ? 5 : -99; }
  const v = J.g.playerViews[p.id]; J.olha(J.em(v, 'corpo', [2.6, 0.7, 1.5])); await J.assenta(20);
  const n = J.ate(() => (jeito === 'voleio' ? p.volleyQ : p.action === 'acro'), 120); for (const K in JEITO) JEITO[K].gosto = gosto[K]; if (n < 0) throw new Error(`não saiu: ${jeito}`);
  return v;
}

export const cenas = {
  noar: {
    fotos: 20,
    async monta(J, foto) {
      const visto = {};
      for (const jeito in NOAR) {
        const v = await noAr(J, jeito), p = v.p, pe = jeito === 'voleio', bate = Math.round((pe ? p.volleyQ.t : p.acroC) * 60), chao = pe ? bate + 22 : Math.round(p.acroG * 60);
        let q = 0; const ate = (n, nome, c) => { J.olha(J.em(v, 'corpo', c)); while (q < n) { J.passo(1); q++; } foto(J.em(v, 'corpo', c, 40), `${jeito}: ${nome}`); };
        ate(bate - 7, 'sobe', [1.2, 0.5, 2.4]); ate(bate, 'bate', [0.6, 0.5, 2.5]); ate(Math.min(bate + 7, chao - 2), 'depois', [-1.2, 0.7, 2.2]); ate(chao + 8, 'no chão', [0.9, 1.2, 2.1]); ate(chao + 52, 'levanta', [1.8, 0.7, 1.7]);
        visto[jeito] = [bate, chao, p.acroOk];
      }
      return visto;
    },
  },
  pique: {
    fotos: 4,
    async monta(J, foto) {
      const v = await corre(J);
      foto(J.em(v, 'corpo', [2.6, 0.35, 1.5]), 'corpo'); foto(J.em(v, 'quadril', [1.1, -0.25, 0.9]), 'barra e calção'); foto(J.em(v, 'quadril', [-1.2, 0.1, -0.7]), 'costas'); foto(J.em(v, 'ombroD', [0.7, -0.25, 0.55]), 'manga');
      return { velocidade: +v.p.speed.toFixed(1), triangulos: v.bodyMesh.geometry.index.count / 3 };
    },
  },
  passada: {
    fotos: 6,
    async monta(J, foto) { const v = await corre(J); for (let k = 0; k < 6; k++) { mais(J, 3); foto(J.em(v, 'quadril', [0.5, 0.25, 2.3]), `passada ${k * 3}/60 s`); } return {}; },
  },
  parado: {
    fotos: 4,
    async monta(J, foto) {
      J.parte(84, 30); const v = J.g.playerViews[7]; J.olha(J.em(v, 'corpo', [2.6, 0.35, 1.5])); await J.assenta();
      foto(J.em(v, 'corpo', [2.8, 0.3, 0.9]), 'frente'); foto(J.em(v, 'corpo', [-2.8, 0.3, 0.6]), 'costas'); foto(J.em(v, 'quadril', [1.0, 0.0, 0.7]), 'barra'); foto(J.em(v, 'ombroD', [0.6, 0.1, 0.6]), 'ombro e gola');
      return {};
    },
  },
  extremos: {
    fotos: LANCES.length * 2,
    async monta(J, foto) {
      const visto = {};
      for (const [nome, provoca, n0, dn] of LANCES) {
        const v = await provoca(J, await corre(J)); visto[nome] = v.p.action || v.p.celebPhase;
        for (let i = 0; i < 2; i++) {
          J.olha(J.em(v, 'corpo', [2.6, 0.7, 1.5])); if (!i) await J.assenta(4); J.passo(i ? dn : n0);
          foto(J.em(v, 'corpo', i ? [-1.6, 0.8, 1.9] : [2.0, 0.8, 1.6], 34), nome);
        }
      }
      return visto;
    },
  },
  // Quanto o corpo aparece por cima da roupa: 400 momentos sorteados de uma partida, três vistas
  // de cada, e o pior de cada lance de LANCES. Em mm² na vista (16 é um ponto só da medida); as
  // fotos são dos casos acima de 64.
  furos: {
    fotos: 12,
    async monta(J, foto) {
      const M = await medidor(J), vistas = { 'até 16': 0, 'até 100': 0, 'até 1000': 0, mais: 0 }, lances = {}; let s = 1234567, n = 0;
      const sorte = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
      const ve = (v, giro, altura, nome) => { const q = M.olha(v, giro, altura), a = Math.max(q.pele, q.calcao, q.coxa); if (a > 64 && n++ < 12) foto(q.cam, `${nome}: ${a} mm²`); return a; };
      J.parte(84, 60);
      for (let i = 0; i < 400; i++) {
        const v = J.g.playerViews[Math.floor(sorte() * 22)];
        for (let k = 0; k < 8; k++) { J.olha(J.em(v, 'corpo', [2.6, 0.35, 1.5])); J.passo(1); if (J.g.session.replay) J.g.endReplay(); }
        for (let k = 0; k < 3; k++) { const a = ve(v, sorte() * 6.283, sorte() * 0.8 - 0.05, `jogador ${v.p.id}, ${J.m.time.toFixed(1)} s`); vistas[a <= 16 ? 'até 16' : a <= 100 ? 'até 100' : a <= 1000 ? 'até 1000' : 'mais']++; }
      }
      for (const [nome, provoca, n0, dn] of LANCES) {
        const v = await provoca(J, await corre(J)); lances[nome] = 0;
        for (let t = 1; t <= n0 + dn; t++) { J.olha(J.em(v, 'corpo', [2.6, 0.7, 1.5])); J.passo(1); if (t % 6 === 0) for (let k = 0; k < 12; k++) lances[nome] = Math.max(lances[nome], ve(v, k * Math.PI / 6, [0.05, 0.35, 0.7][k % 3], nome)); }
      }
      return { vistas, lances };
    },
  },
  // Peso do pano em números: quanto a barra da camisa sai do lugar no pique (cm), em quanto tempo
  // assenta quando o corpo para (s) e quanto treme com o corpo parado na pose (mm por quadro).
  medidas: {
    fotos: 1,
    async monta(J, foto) {
      const L = await leitor(J), v = await corre(J), B = []; for (let i = 0; i < 40; i++) { J.passo(1); B.push(L.barra(v)); }
      const media = (k) => +(B.reduce((a, b) => a + b[k], 0) / B.length).toFixed(1); foto(J.em(v, 'corpo', [2.6, 0.35, 1.5], 40), 'pique');
      return { velocidade: +v.p.speed.toFixed(1), barra: { tras: media('tras'), cima: media('cima'), maior: +Math.max(...B.map((b) => b.maisTras)).toFixed(1) }, assenta: L.assenta(v), tremor: L.tremor(v, 60) };
    },
  },
  tv: {
    fotos: 2,
    async monta(J, foto) { J.parte(84, 600); const b = J.m.ball; foto({ cam: [b.x, 27, 50], look: [b.x, 0.5, b.z * 0.3] }, 'câmera do jogo'); foto({ cam: [b.x, 27, 50], look: [b.x, 0.8, b.z], fov: 9 }, 'câmera do jogo, aproximada 4×'); return {}; },
    async mede(J) { return { placa: await J.gpu(), ...J.conta(), bonecos: J.cpu(() => { for (const v of J.g.playerViews) v.update(1, dt, false, v.p === J.m.owner, J.m.ball); }) }; },
  },
};
