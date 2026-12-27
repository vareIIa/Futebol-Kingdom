// Cenas da rede (grafico.html?tema=rede): a bola de verdade da partida chutada para o
// gol da direita, sem ninguém no caminho. O gol é marcado pela simulação, como no jogo.
//
// Fotos: direto, lado, area20, area14, fraco, angulo, frente, tv, fora, corpo, parada.
// Medidas (números no pé da página, sem foto por quadro): medidas (vão, fundo, onda e
// suavidade a 8, 14, 20, 28 e 35 m/s, em 30, 60 e 144 quadros por segundo), repeticao, igual
// (a simulação não muda com a rede), caos (chutes ao acaso: a bola nunca atravessa).
const HL = 52.5, R = 0.11, DT = 1 / 60;
const nada = () => {};

const chutada = (J, b) => {
  const B = J.m.ball;
  Object.assign(B, { x: HL + b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, spinY: b.fx || 0, topSpin: 0 }); B.savePrev();
};
const seco = (J, fn) => { const S = J.S, r = S.render; S.render = nada; try { return fn(); } finally { S.render = r; } };

// Bola saindo de b (x contado a partir da linha do gol) e fotos nos tempos ts,
// contados do instante em que ela passa pela linha.
function chute(b, ts, cam) {
  return async (J, foto) => {
    J.emJogo(); chutada(J, b);
    const N = J.S.nets, r = {}; let t = null, i = 0;
    for (let k = 0; k < 400 && i < ts.length; k++) {
      J.esvazia(); J.passo(1);
      const P = J.bola.position;
      if (t === null && P.x > HL) t = 0; else if (t !== null) t += DT;
      if (t !== null && t >= ts[i] - 1e-6) { foto(cam, `${t.toFixed(2)} s, bola a ${(P.x - HL).toFixed(2)} m da linha`); i++; }
    }
    if (N.lastHit) r.batida = { velocidade: +N.lastHit.speed.toFixed(1), afunda: +N.lastHit.depth.toFixed(2) };
    r.placar = [...J.m.score]; r.custo = +N.cost.toFixed(2);
    return r;
  };
}

// Laço igual ao do jogo, a hz quadros por segundo, sem desenhar. fn(dt) depois de cada quadro.
function roda(J, hz, seg, fn) {
  let sobra = 0;
  seco(J, () => {
    for (let k = 0; k < seg * hz; k++) {
      sobra += 1 / hz;
      while (sobra >= DT - 1e-9) { J.esvazia(); J.g.tick(J.IDLE); sobra -= DT; }
      J.g.session.draw(sobra / DT, 1 / hz, {});
      if (fn(1 / hz) === false) break;
    }
  });
}

// Rede como foi desenhada no quadro (textura de posições), nas medidas do gol.
function vao(J, goal) {
  const o = goal.r.pos.image.data, M = goal.r.M, P = J.bola.position, x = P.x * goal.lado - HL, y = P.y, z = P.z;
  let m = 9;
  for (let f = 0; f < M.nf; f++) {
    const a = M.ij[f * 2] * 4, b = M.ij[f * 2 + 1] * 4, ax = o[a] - x, ay = o[a + 1] - y, az = o[a + 2] - z;
    if (Math.abs(ax) > 0.6 || Math.abs(ay) > 0.6 || Math.abs(az) > 0.6) continue;
    const ux = o[b] - o[a], uy = o[b + 1] - o[a + 1], uz = o[b + 2] - o[a + 2];
    const t = Math.max(0, Math.min(1, -(ax * ux + ay * uy + az * uz) / (ux * ux + uy * uy + uz * uz + 1e-12)));
    m = Math.min(m, Math.hypot(ax + ux * t, ay + uy * t, az + uz * t));
  }
  return m - R;
}

// Um chute medido: vão da batida até o ponto mais fundo, onda longe, suavidade e custo.
function mede(J, b, hz = 60, seg = 5) {
  J.emJogo(); chutada(J, b);
  const N = J.S.nets, G = N.goals[0], o = { v: b.vx, hz, vaoMax: -9, vaoMin: 9, longe60ms: 0, salto: 0 };
  let toque = null, t = 0, ant = null, va = null, fundo = 0, pico = false, y2 = 9; const ms = [], onde = [0, 0, 0], trilha = [];
  roda(J, hz, seg, (dt) => {
    const P = J.bola.position, d = P.x - HL, pos = [P.x, P.y, P.z];
    t += dt;
    const v = ant && pos.map((q, i) => (q - ant[i]) / dt);
    const toca = N.gol === G && N.bola.toca > 0;
    if (G.acordado) ms.push(N.cost);
    if (toca && toque === null) { toque = t; onde.splice(0, 3, d, P.y, P.z); o.chega = +Math.hypot(...va || [0]).toFixed(1); }
    if (toque !== null && !pico) {
      if (d < fundo - 0.002) { pico = true; o.tFundo = +(t - toque).toFixed(3); }
      else if (t - toque < 1) { fundo = Math.max(fundo, d); const g = vao(J, G); o.vaoMax = Math.max(o.vaoMax, g); o.vaoMin = Math.min(o.vaoMin, g); }
    }
    if (toque !== null && t - toque <= 0.06) {
      const p = G.r.pos.image.data, q = G.r.M.repouso;
      for (let i = 0; i < G.r.M.n; i++) {
        const k = i * 3, l = i * 4;
        if (Math.hypot(q[k] - onde[0] - R, q[k + 1] - onde[1], q[k + 2] - onde[2]) < 1.5) continue;
        o.longe60ms = Math.max(o.longe60ms, Math.hypot(p[l] - q[k], p[l + 1] - q[k + 1], p[l + 2] - q[k + 2]));
      }
    }
    // Salto: mudança de velocidade entre quadros fora da rede e do quique, sem a gravidade.
    const quica = ant && Math.min(P.y, ant[1], y2) < R + 0.02 + Math.abs(v[1]) * dt; y2 = ant ? ant[1] : 9;
    if (v && va && d > -2.5 && !toca && !o.tocava && (!quica || Math.abs(v[1]) + Math.abs(va[1]) < 0.02)) {
      const s = Math.hypot(v[0] - va[0], v[1] - va[1] + 9.81 * dt, v[2] - va[2]);
      if (s > o.salto) { o.salto = s; o.saltoEm = +d.toFixed(2); }
    }
    o.tocava = toca; va = v; ant = pos;
    if (trilha.length < t / 0.1) trilha.push(`${d.toFixed(2)},${P.y.toFixed(2)}`);
    if (v && Math.hypot(...v) < 0.02 && toque !== null && o.para === undefined) o.para = +(t - toque).toFixed(2);
    if (!G.acordado && toque !== null && o.dorme === undefined) o.dorme = +(t - toque).toFixed(2);
  });
  delete o.tocava;
  const H = N.lastHit;
  Object.assign(o, { afunda: H ? +H.depth.toFixed(3) : null, vaoMax: +o.vaoMax.toFixed(3), vaoMin: +o.vaoMin.toFixed(3), longe60ms: +o.longe60ms.toFixed(3), salto: +o.salto.toFixed(3),
    fim: [J.bola.position.x - HL, J.bola.position.y, J.bola.position.z].map((q) => +q.toFixed(2)), ms: ms.length ? +ms[ms.length >> 1].toFixed(2) : null, placar: J.m.score.join('-'), trilha: trilha.join(' ') });
  return o;
}
const TIROS = [{ x: -4, y: 0.6, z: 0.5, vx: 8, vy: 3.2, vz: 0 }, ...[14, 20, 28, 35].map((v) => ({ x: -4, y: 1, z: 0.5, vx: v, vy: 28 / v, vz: 0.3 }))];

const TS = [0.05, 0.1, 0.15, 0.2, 0.3, 0.45, 0.7, 1.2];
export const TRAS = { cam: [HL + 6.2, 1.9, 4.8], look: [HL + 1.7, 1.1, 0.3], fov: 34 };
export const PERTO = { cam: [HL + 5.2, 1.7, 2.6], look: [HL + 2.3, 1.0, 0.4], fov: 38 };
export const LADO = { cam: [HL + 1.3, 1.5, 8.5], look: [HL + 1.5, 1.2, 0], fov: 30 };
export const FRENTE = { cam: [HL - 6, 1.7, 3.2], look: [HL + 1.6, 1.1, 0], fov: 38 };
export const TV = { cam: [30, 27, 50], look: [HL - 8, 0.5, 0], fov: 36 };
const FORTE = { x: -3, y: 1.0, z: 0.5, vx: 28, vy: 1.6, vz: 0.4 };

export const cenas = {
  direto: { fotos: 8, monta: chute(FORTE, TS, TRAS) },
  perto: { fotos: 8, monta: chute(FORTE, TS, PERTO) },
  lado: { fotos: 8, monta: chute(FORTE, TS, LADO) },
  area20: { fotos: 8, monta: chute({ x: -3, y: 0.4, z: -0.8, vx: 20, vy: 2.2, vz: 0.3 }, TS, LADO) },
  area14: { fotos: 8, monta: chute({ x: -3, y: 0.3, z: -0.8, vx: 14, vy: 2.6, vz: 0.2 }, TS, LADO) },
  fraco: { fotos: 8, monta: chute({ x: -2, y: 0.11, z: 0.6, vx: 8, vy: 0, vz: 0 }, [0.05, 0.15, 0.25, 0.35, 0.5, 0.8, 1.2, 2], LADO) },
  angulo: { fotos: 8, monta: chute({ x: -4, y: 1.4, z: 2.4, vx: 24, vy: 4.4, vz: 5 }, TS, TRAS) },
  frente: { fotos: 8, monta: chute(FORTE, TS, FRENTE) },
  tv: { fotos: 4, monta: chute(FORTE, [0.05, 0.15, 0.3, 1.2], TV) },
  // Bola que bate na rede por fora: no lado e em cima.
  fora: {
    fotos: 8,
    async monta(J, foto) {
      const r = {};
      for (const [nome, b, cam] of [['lado', { x: -6, y: 1.2, z: 8.6, vx: 20, vy: 1.5, vz: -13.5 }, { cam: [HL + 5, 1.8, 8.5], look: [HL + 1.2, 1.1, 3.4], fov: 36 }],
        ['teto', { x: -7, y: 4.6, z: 0.5, vx: 14, vy: 0.4, vz: 0.6 }, { cam: [HL + 5.6, 3.6, 4], look: [HL + 1.2, 2, 0.6], fov: 38 }]]) {
        J.emJogo(); chutada(J, b);
        let t = null, i = 0; const ts = [0, 0.08, 0.25, 0.7];
        for (let k = 0; k < 200 && i < ts.length; k++) {
          J.esvazia(); J.passo(1);
          const N = J.S.nets, P = J.bola.position;
          if (t === null && N.gol && N.bola.toca) t = 0; else if (t !== null) t += DT;
          if (t !== null && t >= ts[i] - 1e-6) { foto(cam, `${nome} ${t.toFixed(2)} s, bola (${(P.x - HL).toFixed(2)}, ${P.y.toFixed(2)}, ${P.z.toFixed(2)})`); i++; }
        }
        r[nome] = J.S.nets.lastHit && +J.S.nets.lastHit.depth.toFixed(2);
      }
      return r;
    },
  },
  // Jogador correndo para dentro do gol até a rede (posto à mão; a simulação só anima, e o
  // segura a 2 m da linha). A bola fica por perto: boneco fora da câmera do jogo não é posado.
  corpo: {
    fotos: 4,
    async monta(J, foto) {
      const m = J.emJogo(), p = m.players[9], r = {}; let i = 0;
      const G = J.S.nets.goals[0], { repouso } = G.r.M, { x } = G.r.pano;
      for (let k = 0; k < 90 && i < 4; k++) {
        m.ball.place(HL - 5, 5);
        J.esvazia(p); p.px = p.x = HL - 1 + Math.min(3, k * 0.08); p.pz = p.z = 0.6; p.vx = k * 0.08 < 3 ? 4.8 : 0; p.vz = 0; p.facing = 0;
        J.passo(1);
        for (let q = 0; q < x.length; q += 3) r.empurra = Math.max(r.empurra || 0, x[q] - repouso[q]);
        if (k === [30, 38, 44, 80][i]) { foto({ cam: [HL + 5.4, 1.7, 3.6], look: [HL + 2.1, 1.0, 0.6], fov: 36 }, `corpo a ${(p.x - HL).toFixed(2)} m`); i++; }
      }
      r.custo = +J.S.nets.cost.toFixed(2);
      return r;
    },
  },
  medidas: {
    fotos: 1,
    async monta(J, foto) {
      const r = {};
      for (const b of TIROS) r[`v${b.vx}`] = mede(J, b);
      for (const hz of [30, 144]) for (const b of [TIROS[1], TIROS[3]]) r[`v${b.vx} a ${hz} Hz`] = mede(J, b, hz);
      r.rasteiro8 = mede(J, { x: -5, y: R, z: 0.6, vx: 9.4, vy: 0, vz: 0 });
      r.fraco4 = mede(J, { x: -2, y: R, z: 0.6, vx: 4, vy: 0, vz: 0 });
      foto(LADO, 'fim'); console.table(r);
      return r;
    },
  },
  // Chutes ao acaso, até 35 m/s e com quadros de 1/144 a 1/20 s: a bola tem de acabar dentro.
  caos: {
    fotos: 1,
    async monta(J, foto) {
      let s = 9; const a = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      const r = { chutes: 0, fora: [], pior: 0 };
      for (let k = 0; k < 60; k++) {
        const v = 6 + 29 * a(), T = 3 / v, y0 = 0.3 + 1.7 * a(), z0 = (a() * 2 - 1) * 3.2, y1 = R + 0.05 + 2.1 * a(), z1 = (a() * 2 - 1) * 3.4;
        const b = { x: -3, y: y0, z: z0, vx: v, vy: (y1 - y0) / T + 4.9 * T, vz: (z1 - z0) / T };
        J.emJogo(84 + (k % 3)); chutada(J, b);
        const N = J.S.nets, G = N.goals[0]; let teve = false, max = 0;
        roda(J, [144, 60, 30, 20][k % 4], 2.6, () => {
          if (N.gol === G) { teve = true; const B = N.bola; max = Math.max(max, B.x); if (B.y < R - 0.001) r.chao = B.y; }
        });
        if (!teve) continue;
        const B = N.bola, dentro = B.x < 3.5 && Math.abs(B.z) < 4.6 && B.y < 2.6 && !atravessou(G, B);
        r.chutes++; r.pior = Math.max(r.pior, +max.toFixed(2));
        if (!dentro) r.fora.push({ k, v: +v.toFixed(1), b, fim: [B.x, B.y, B.z].map((q) => +q.toFixed(2)) });
      }
      foto(LADO, 'fim');
      return r;
    },
  },
  repeticao: {
    fotos: 8,
    async monta(J, foto) {
      const g = J.g, S = g.session, r = {};
      J.emJogo(); J.passo(200); J.solta(); chutada(J, FORTE);
      const vivo = [], rep = [];
      let t = null;
      for (let k = 0; k < 235; k++) { J.esvazia(); J.passo(1); const P = J.bola.position; if (t === null && P.x > HL) t = 0; if (t !== null) { vivo.push([t, P.x - HL, P.y, P.z]); t += DT; } }
      const N = S.stage.nets, fimVivo = J.bola.position.toArray();
      r.comecou = S.startReplay(); t = null; let i = 0, ant = null, salto = 0, va = null; const ts = [0.05, 0.12, 0.2, 0.35, 0.6, 0.85];
      for (let k = 0; k < 900 && r.comecou; k++) {
        let segue; seco(J, () => { segue = S.drawReplay(DT); });
        if (!segue) break;
        const P = J.bola.position, dt = DT * S.replay.rate;
        if (ant) { const v = [(P.x - ant[0]) / dt, (P.y - ant[1]) / dt, (P.z - ant[2]) / dt]; if (va && N.gol && !N.bola.toca && P.y > 0.2) salto = Math.max(salto, Math.hypot(v[0] - va[0], v[1] - va[1] + 9.81 * dt, v[2] - va[2])); va = v; }
        ant = P.toArray();
        if (t === null && P.x > HL) t = 0; else if (t !== null) t += dt;
        if (t !== null) { rep.push([t, P.x - HL, P.y, P.z]); if (t >= ts[i]) { foto(i % 2 ? PERTO : TRAS, `repetição ${t.toFixed(2)} s`); i++; } }
      }
      // Mesma trajetória ao vivo e na repetição, no mesmo instante depois da linha.
      r.diferenca = +Math.max(...rep.filter((q) => q[0] < 0.88).map((q) => { const j = Math.min(vivo.length - 2, Math.floor(q[0] / DT)), f = q[0] / DT - j, A = vivo[j], B = vivo[j + 1]; return Math.hypot(...[1, 2, 3].map((c) => A[c] + (B[c] - A[c]) * f - q[c])); })).toFixed(3);
      r.salto = +salto.toFixed(3); r.quadros = rep.length;
      if (g.endReplay) g.endReplay(); S.endReplay(); J.passo(2);
      foto(TRAS, 'de volta ao vivo'); J.passo(30); foto(TRAS, 'meio segundo depois');
      r.fimVivo = fimVivo.map((q) => +q.toFixed(2)); r.depois = J.bola.position.toArray().map((q) => +q.toFixed(2));
      return r;
    },
  },
  // Três minutos da mesma partida com a rede e sem ela: bola, jogadores e placar iguais.
  igual: {
    fotos: 1,
    async monta(J, foto) {
      const N = J.S.nets, passa = (com) => {
        const u = N.update; if (!com) N.update = nada;
        J.g.startMatch({ seed: 4242 });
        const o = []; let soma = 0;
        seco(J, () => { for (let k = 0; k < 10800; k++) { J.g.tick(J.IDLE); if (k % 4 === 0) J.g.session.draw(1, 4 * DT, {}); const m = J.m; soma = (soma * 31 + m.ball.x * 1e4 + m.ball.y * 1e3 + m.ball.z * 1e4) % 1e9; for (const p of m.players) soma = (soma + p.x * 997 + p.z * 463) % 1e9; if (k % 1800 === 0) o.push(+soma.toFixed(3)); } });
        o.push(+soma.toFixed(6), J.m.score.join('-')); N.update = u; return o.join(' ');
      };
      const a = passa(true), b = passa(false);
      foto(TV, 'fim');
      return { igual: a === b, com: a, sem: b };
    },
  },
  parada: {
    fotos: 4,
    async monta(J, foto) {
      J.emJogo(); J.passo(2);
      foto(TRAS, 'por trás'); foto(FRENTE, 'pela frente'); foto({ cam: [HL + 2.9, 1.3, 1.2], look: [HL + 2.2, 1.2, 0.4], fov: 30 }, 'fio a 1 m'); foto(TV, 'câmera do jogo');
      return {};
    },
    async mede(J) {
      const N = J.S.nets, r = { ...J.conta() }, nets = N.goals;
      // Placa com e sem a rede, nas duas câmeras; o processador parado e balançando.
      for (const [nome, o] of [['tras', TRAS], ['tv', TV]]) {
        J.olha(o); r[nome] = await J.gpu();
        const guarda = nets.map((g) => g.grp && g.r ? [g.r.rede, g.r.sombra] : [g.mesh]); guarda.flat().forEach((m) => { m.layers.disable(0); });
        r[`${nome}Sem`] = await J.gpu(); guarda.flat().forEach((m) => { m.layers.enable(0); });
      }
      const longe = { x: 0, y: 0.11, z: 0, vx: 0, vy: 0, vz: 0 };
      r.parada = J.cpu(() => N.update(DT, longe));
      return r;
    },
  },
};

// A bola saiu da caixa e não há pano do lado de fora dela, na altura dela: atravessou.
// (O pano que ela arrastou pode ficar também por baixo e por cima.)
function atravessou(G, B) {
  const { x, n } = G.r.pano, z = Math.abs(B.z), s = Math.sign(B.z);
  const eixo = z > 3.8 ? 2 : B.y > 2.6 ? 1 : B.x > 2.3 ? 0 : -1;
  if (eixo < 0) return false;
  for (let i = 0; i < n; i++) {
    const v = [x[i * 3] - B.x, x[i * 3 + 1] - B.y, x[i * 3 + 2] - B.z], fora = eixo === 2 ? v[2] * s : v[eixo];
    if (fora > 0.06 && fora < 0.35 && Math.hypot(...v) < 0.35 && v[1] > -0.09) return false;
  }
  return true;
}
