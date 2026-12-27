// Cenas da chuteira e do meião (grafico.html?tema=chuteira). Os seis modelos lado a lado
// estão em tools/rosto.html?folha=chuteiras&vista=pes.
export const cenas = {
  parada: {
    fotos: 4,
    async monta(J, foto) {
      J.parte(84, 30); const v = J.g.playerViews[7]; J.olha(J.em(v, 'corpo', [2.6, 0.35, 1.5])); await J.assenta();
      foto(J.em(v, 'peD', [0.42, 0.22, 0.32]), 'três quartos'); foto(J.em(v, 'peD', [0.05, 0.08, 0.55]), 'de lado'); foto(J.em(v, 'peD', [-0.45, 0.2, 0.25]), 'por trás'); foto(J.em(v, 'joelhoD', [0.75, 0.05, 0.5]), 'joelho e meião');
      return {};
    },
  },
  // O pé de apoio do assentar ao soltar do chão, com a câmera parada ao lado dele.
  apoio: {
    fotos: 8,
    async monta(J, foto) {
      J.parte(84, 200); let v = null;
      const corre = (q) => q.p.role !== 'GK' && Math.hypot(q.p.vx, q.p.vz) > 6.5, no = (q, l) => q.bodyState.calcado.apoio[l === 'D' ? 1 : 0];
      J.ate(() => { v = J.g.playerViews.find(corre); return !!v; }, 4000); J.olha(J.em(v, 'corpo', [2.6, 0.35, 1.5])); await J.assenta();
      for (let k = 0, a = [0, 0]; k < 300; k++) { J.passo(1); const n = [no(v, 'E'), no(v, 'D')]; if (corre(v) && n[1] > 0.6 && a[1] <= 0.6) break; a = n; }
      const c = J.em(v, 'peD', [0.35, 0.10, 0.85], 34); c.look[1] = 0.12; c.cam[1] = 0.16;
      for (let k = 0; k < 8; k++) { foto(c, `${k * 2}/60 s, dobra ${(v.bodyState.calcado.d[31] * 57.3).toFixed(0)}°`); J.passo(2); }
      return {};
    },
  },
  impulso: {
    fotos: 6,
    async monta(J, foto) {
      J.parte(84, 200); J.ate((m) => m.players.some((p) => p.role !== 'GK' && Math.hypot(p.vx, p.vz) > 7.5), 4000);
      const p = J.m.players.filter((q) => q.role !== 'GK').sort((a, b) => Math.hypot(b.vx, b.vz) - Math.hypot(a.vx, a.vz))[0], v = J.g.playerViews[p.id];
      J.olha(J.em(v, 'corpo', [2.6, 0.35, 1.5])); await J.assenta();
      for (let k = 0; k < 6; k++) { J.passo(3); foto(J.em(v, 'peD', [0.1, 0.12, 0.8]), `passada ${k * 3}/60 s`); }
      return {};
    },
  },
};

// Estúdio de perto, sem partida: folha de contato de chuteiras no pé de um boneco parado.
//   const E = await (await import('/tools/grafico/chuteira.js')).estudio();
//   await E.folha([{ m: 0, c: 1, cam: [0.3, 0.2, 0.3], pe: 'D', luz: 'estudio' | 'day' | 'dusk' | 'night', hero: 4 }], { w, h, cols });
// cam: frente, cima, direita (m) a partir do meio do pé, ou da junta em (joelho, quadril, ombro, cotovelo, pulso).
// giro: [quadril, joelho, tornozelo] força a pose da perna D; braco: [abre, frente, cotovelo], a do braço D.
export async function estudio() {
  const THREE = await import('three'), { PlayerView } = await import('/src/render/actors.js'), { Player } = await import('/src/sim/player.js'), { TIMES } = await import('/src/render/env/times.js'), LK = await import('/src/data/looks.js'), { TEAM_DB } = await import('/src/data/teams.js'), { updateBody } = await import('/src/render/anim/body/index.js');
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.setPixelRatio(1);
  const s0 = new THREE.Scene(), bola = new THREE.SphereGeometry(8, 24, 16), P = bola.attributes.position, col = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 8; col.fill(y > 0 ? 0.42 + 0.55 * y : 0.42 + 0.26 * y, i * 3, i * 3 + 3); }
  bola.setAttribute('color', new THREE.BufferAttribute(col, 3)); s0.add(new THREE.Mesh(bola, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, w, h, k] of [[-3.4, 3.0, 3.6, 3.0, 2.2, 8], [4.2, 1.8, 2.2, 0.9, 3.2, 5], [0.5, 4.8, -2.5, 4.5, 1.4, 5]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.material.color.setScalar(k); m.position.set(x, y, z); m.lookAt(0, 1, 0); s0.add(m); }
  const env = new THREE.PMREMGenerator(r).fromScene(s0, 0.035).texture, stage = { renderer: r, quality: () => 'high', timeOfDay: () => 'day' };
  const cena = new THREE.Scene(); cena.userData.stage = stage;
  const L = [0, 1, 2, 3].map(() => new THREE.DirectionalLight()), hemi = new THREE.HemisphereLight(); L[0].castShadow = true; L[0].shadow.mapSize.set(2048, 2048); L[0].shadow.bias = -0.0004; L[0].shadow.normalBias = 0.014; Object.assign(L[0].shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: 0.5, far: 20 });
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.9 })); chao.receiveShadow = true;
  cena.add(hemi, ...L, chao);
  const luzes = (n) => {
    const p = (l, c, i, x, y, z) => { l.color.set(c); l.intensity = i; l.position.set(x, y, z); };
    if (n === 'estudio') { p(L[0], 0xfff1e2, 2.25, -1.9, 3.1, 3.6); p(L[1], 0xe4ecff, 0.7, 3, 1.6, 3); p(L[2], 0xffffff, 1.7, -3, 2.6, -2.6); p(L[3], 0xffffff, 2.1, 3, 2.2, -2.4); hemi.color.set(0xffffff); hemi.groundColor.set(0x888888); hemi.intensity = 0.42; cena.environment = env; cena.environmentIntensity = 0.42; cena.background = new THREE.Color(0xaab3b9); chao.material.color.set(0x9aa2a8); r.toneMappingExposure = 0.86; return; }
    const T = TIMES[n], v = new THREE.Vector3(), q = (l, s) => { v.set(...s.pos).normalize().multiplyScalar(8); p(l, s.color, s.intensity, v.x, v.y, v.z); };
    q(L[0], T.sun); q(L[1], T.fill); q(L[2], T.fill2); L[3].intensity = 0; hemi.color.set(T.hemi.sky); hemi.groundColor.set(T.hemi.ground); hemi.intensity = T.hemi.intensity; cena.environment = null; cena.background = new THREE.Color(n === 'night' ? 0x1a2a20 : 0x5f9a4a); chao.material.color.set(0x3f7a2c); r.toneMappingExposure = T.exposure;
  };
  const visao = new THREE.PerspectiveCamera(20, 1, 0.02, 60), bonecos = new Map();
  const look = (m, c, o) => LK.completeLook({ seed: 7, skin: 6, boots: { model: m, color: c }, extras: { socks: 'alta', sleeves: 'curta' }, ...o }, 7);
  const E = {
    r, cena, THREE, bonecos,
    boneco(o) {
      const k = JSON.stringify([o.m, o.c, o.hero ?? 4, o.pose, o.look]); let v = bonecos.get(k);
      if (!v) { const p = new Player(900 + bonecos.size, 0, -1, 'FW', 0, 0); Object.assign(p, { look: look(o.m | 0, o.c | 0, o.look), height: 1.8, number: 10, hero: o.hero ?? 4, menuPose: o.pose || 'perfilado', menuT: 0, facing: 0, pFacing: 0, menuEye: visao.position }); v = new PlayerView(cena, p); v.setKit(TEAM_DB[o.time || 0].kit, false); for (let i = 0; i < 20; i++) v.update(1, 1 / 30, false, false, null); bonecos.set(k, v); }
      for (const x of bonecos.values()) x.root.visible = x === v;
      return v;
    },
    foto(o, w = 640, h = 480) {
      luzes(o.luz || 'estudio'); const v = E.boneco(o); r.setSize(w, h, false);
      for (let i = 0; i < 2; i++) {
        v.update(1, 0, false, false, null);
        if (o.giro) { v.legR.hip.rotation.set(0, 0, o.giro[0]); v.legR.knee.rotation.z = o.giro[1]; v.legR.ankle.rotation.set(0, 0, o.giro[2]); v.root.updateMatrixWorld(true); updateBody(v, 0, null); }
        if (o.braco) { v.armR.shoulder.rotation.set(o.braco[0], 0, o.braco[1]); v.armR.elbow.rotation.set(0, 0, o.braco[2]); v.root.updateMatrixWorld(true); updateBody(v, 0, null); }
        const pe = o.pe === 'E' ? v.legL : v.legR, e = ({ joelho: pe.knee, quadril: pe.hip, ombro: v.armR.shoulder, cotovelo: v.armR.elbow, pulso: v.armR.hand[0] }[o.em] || pe.ankle).matrixWorld.elements, c = o.cam || [0.4, 0.2, 0.35], a = o.alvo || [0.07, -0.005, 0], x = e[12] + e[0] * a[0] + e[4] * a[1], y = e[13] + e[1] * a[0] + e[5] * a[1], z = e[14] + e[2] * a[0] + e[6] * a[1] + a[2];
        visao.fov = o.fov || 30; visao.aspect = w / h; visao.position.set(x + c[0], y + c[1], z + c[2]); visao.lookAt(x, y, z); visao.updateProjectionMatrix(); visao.updateMatrixWorld(); chao.visible = o.chao !== false && visao.position.y > 0;
        r.render(cena, visao);
      }
      return r.domElement;
    },
    // Pontos sem número da vista o (ver semNumero, para a partida).
    invalidos(o, w = 640, h = 480) {
      E.foto(o, w, h); const rt = E.rt || (E.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, samples: 4 })), b = new Float32Array(w * h * 4);
      r.setRenderTarget(rt); r.render(cena, visao); r.readRenderTargetPixels(rt, 0, 0, w, h, b); r.setRenderTarget(null);
      let n = 0; for (const x of b) if (!Number.isFinite(x)) n++; return n;
    },
    async folha(cel, { w = 420, h = 320, cols = 3 } = {}) {
      let cv = document.getElementById('estudio'); if (!cv) { cv = document.createElement('canvas'); cv.id = 'estudio'; cv.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;max-width:100vw;max-height:100vh'; document.documentElement.appendChild(cv); }
      cv.width = w * cols; cv.height = h * Math.ceil(cel.length / cols); const g = cv.getContext('2d');
      for (const [i, o] of cel.entries()) { g.drawImage(E.foto(o, w, h), (i % cols) * w, Math.floor(i / cols) * h); if (o.txt) { g.font = '12px system-ui'; g.fillStyle = '#000a'; g.fillRect((i % cols) * w, Math.floor(i / cols) * h, 8 + o.txt.length * 7, 16); g.fillStyle = '#fff'; g.fillText(o.txt, (i % cols) * w + 4, Math.floor(i / cols) * h + 12); } await new Promise((k) => setTimeout(k, 0)); }
      return [cv.width, cv.height];
    },
  };
  return E;
}

// Medidas de encaixe numa partida sem desenho: sola no chão, ponta dobrada, meião contra a
// chuteira. ticks: quantos passos; devolve milímetros. No console: await (await import('/tools/grafico/chuteira.js')).encaixe(J.novo, 3600)
export async function encaixe(J, ticks = 1800) {
  const { baixo } = await J.imp('src/render/anim/body/calcado/pisada.js'), S = { quadros: 0, fundo: 1, abaixo3: 0, pior: null, apoio: 0, vao: 0, vaoMax: 0, vao5: 0, dobraMax: 0, angMax: 0, hist: {}, ex: [], torn: [9, -9, 9, -9] };
  for (let t = 0; t < ticks; t++) {
    J.passo(1);
    for (const v of J.g.playerViews) {
      if (v.off || !v.root.visible) continue;
      for (let i = 0; i < 2; i++) {
        const an = (i ? v.legR : v.legL).ankle, e = an.matrixWorld.elements, f = v.bodyState.calcado.d[27 + 4 * i], y = baixo(e, f, i ? 1 : -1) * 1000, ang = Math.asin(Math.max(-1, Math.min(1, -e[1])));
        S.quadros++; S.dobraMax = Math.max(S.dobraMax, f); const z = an.rotation.z, x = an.rotation.x; S.torn = [Math.min(S.torn[0], z), Math.max(S.torn[1], z), Math.min(S.torn[2], x), Math.max(S.torn[3], x)];
        if (y < S.fundo * 1000) { S.fundo = y / 1000; S.pior = { t, id: v.p.id, pe: i, y: +y.toFixed(1), acao: v.p.action, ang: +ang.toFixed(2), f: +f.toFixed(2) }; }
        if (y < -3) S.abaixo3++;
        if (ang > 0.15 && v.bodyState.calcado.apoio[i] > 0.98) { S.apoio++; S.vao += y; S.vaoMax = Math.max(S.vaoMax, y); if (y > 5) { S.vao5++; if (S.ex.length < 12 && S.vao5 % 7 === 1) S.ex.push(`${v.p.action} vão ${y.toFixed(1)} f ${f.toFixed(2)} ang ${ang.toFixed(2)} lado ${e[9].toFixed(2)} alt ${e[13].toFixed(3)} rz ${z.toFixed(2)} joelho ${(i ? v.legR : v.legL).knee.rotation.z.toFixed(2)}`); } S.angMax = Math.max(S.angMax, ang); const k = Math.round(y); S.hist[k] = (S.hist[k] || 0) + 1; }
      }
    }
  }
  S.vao /= S.apoio || 1; S.fundo *= 1000; return S;
}

// Meião contra a chuteira, na pose de agora de cada boneco: leva os dois do repouso para a pose
// (o meião pelos ossos, a chuteira pela conta do sombreador) e mede, em mm e no referencial do
// pé, a folga até a parede de fora do cabedal e quanto do meião está abaixo da borda do cano.
// Uso: const M = await meiao(J); J.passo(1); M.mede(); … M.S
export async function meiao(J) {
  const { malha } = await J.imp('src/render/anim/body/calcado/malha.js'), { DOBRA } = await J.imp('src/render/anim/body/calcado/forma.js'), { LOD_DIST } = await J.imp('src/render/anim/body/index.js');
  const r0 = (J.g ? J.g.playerViews : J.bonecos)[0].root, Vector3 = r0.position.constructor, Matrix4 = r0.matrix.constructor, Quaternion = r0.quaternion.constructor, S = { pes: 0, cruza: 0, folga: 99, dentro: 99, cano: 99, pior: null, acoes: {} }, pares = new Map(), fim = (g) => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
  LOD_DIST.high = LOD_DIST.medium = LOD_DIST.low = 999;
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, o = new Vector3(0, DOBRA.y, 0), a = new Vector3(), b = new Vector3(), c = new Vector3(), m = new Matrix4(), inv = new Matrix4();
  const calca = (p, h, out) => { // calcaPose do sombreador, sem a ponta
    const A = ss(DOBRA.an0, DOBRA.y, p.y), B = ss(DOBRA.y, DOBRA.an2, p.y); out.copy(p).sub(o);
    a.copy(out).applyQuaternion(h); b.copy(a).applyQuaternion(h); return out.lerp(a, A).lerp(b, B).add(o);
  };
  // Pares: cada vértice do meião que fica dentro do cano e o ponto mais próximo da parede de fora (triângulo e pesos).
  const V = (A, i) => new Vector3(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]);
  const perto = (p, A, B, D) => { // ponto do triângulo mais perto de p, em pesos
    let bd = 9, best = null; const e1 = B.clone().sub(A), e2 = D.clone().sub(A), n = e1.clone().cross(e2), l2 = n.lengthSq(); if (l2 < 1e-16) return [9, null];
    const w = p.clone().sub(A), g = e1.clone().cross(w).dot(n) / l2, be = w.clone().cross(e2).dot(n) / l2, tenta = (x, y, z) => { const q = A.clone().multiplyScalar(x).addScaledVector(B, y).addScaledVector(D, z), d = q.distanceToSquared(p); if (d < bd) { bd = d; best = [x, y, z]; } };
    if (g >= 0 && be >= 0 && g + be <= 1) { tenta(1 - g - be, be, g); return [bd, best]; }
    for (const [P, Q, f] of [[A, B, (t) => [1 - t, t, 0]], [B, D, (t) => [0, 1 - t, t]], [D, A, (t) => [t, 0, 1 - t]]]) { const u = Q.clone().sub(P), t = Math.max(0, Math.min(1, p.clone().sub(P).dot(u) / u.lengthSq())); tenta(...f(t)); }
    return [bd, best];
  };
  const emparelha = (v, st) => {
    const k = `${st.look.bootDesign}|${st.look.b}|${st.look.low}`; if (pares.has(k)) return pares.get(k);
    const M = fim(malha(st.look.bootDesign | 0, false)), g = st.geo[0].g, P = g.attributes.position, fundo = [[], []], par = [], T = [[], []], topo = [[], []];
    for (let i = 0; i < M.P.length / 3; i++) if (M.K[i * 4 + 1] === 0 && M.N[i * 3 + 1] > 0.6 && M.P[i * 3 + 1] > 0.03 && M.P[i * 3] < 0.035) topo[M.K[i * 4]].push(V(M.P, i)); // borda do cano
    const fora = (i) => M.K[i * 4 + 1] === 0 && M.P[i * 3 + 1] > -0.02 && M.N[i * 3 + 1] < 0.7 && M.P[i * 3] * M.N[i * 3] + M.P[i * 3 + 2] * M.N[i * 3 + 2] > 0; // só a face de fora
    for (let i = 0; i < M.I.length; i += 3) { const t = [M.I[i], M.I[i + 1], M.I[i + 2]]; if (t.every(fora)) T[M.K[t[0] * 4]].push(t.map((x) => V(M.P, x))); }
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i) - 0.05, z = P.getZ(i), x = P.getX(i); if (y > 0.095 || y < -0.02 || Math.abs(z) > 0.16 || Math.abs(x) > 0.07) continue; // (d do tornozelo = 0,88: y = 0,05)
      const s = z > 0 ? 1 : 0, p = new Vector3(x, y, z - (s ? 0.1 : -0.1)); let best = null, bd = 0.0002; // (até 14 mm: a parede do lado de cá)
      if (y < 0) fundo[s].push(i);
      for (const t of T[s]) { if (Math.max(t[0].y, t[1].y, t[2].y) < y - 0.012 || Math.min(t[0].y, t[1].y, t[2].y) > y + 0.012) continue; const [d, w] = perto(p, ...t); if (d < bd) { bd = d; best = { i, s, t, w }; } }
      if (!best) continue; const q = best.t[0].clone().multiplyScalar(best.w[0]).addScaledVector(best.t[1], best.w[1]).addScaledVector(best.t[2], best.w[2]);
      if (y <= q.y + 0.001) par.push(best); // acima da borda não há parede
    }
    const r = { par, topo, fundo }; pares.set(k, r); return r;
  };
  const mede = (so) => {
    for (const v of J.g ? J.g.playerViews : J.bonecos) {
      const st = v.bodyState; if (v.off || !v.root.visible || !st.geo[0] || st.lod !== 0 || (so && !so(v))) continue;
      const G = emparelha(v, st), g = st.geo[0].g, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, K = v.bodyMesh.skeleton, C = st.calcado.d;
      v.root.updateMatrixWorld(true); const pele = [], hs = [];
      for (let s = 0; s < 2; s++) { inv.copy((s ? v.legR : v.legL).ankle.matrixWorld).invert(); pele.push(K.bones.map((B, i) => new Matrix4().multiplyMatrices(inv, m.multiplyMatrices(B.matrixWorld, K.boneInverses[i])))); const k = 24 + 4 * s; hs.push(new Quaternion(C[k], C[k + 1], C[k + 2], Math.sqrt(Math.max(0, 1 - C[k] ** 2 - C[k + 1] ** 2 - C[k + 2] ** 2)))); }
      const poe = (i, s, out) => { c.fromBufferAttribute(P, i); out.set(0, 0, 0); for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); if (w) out.addScaledVector(b.copy(c).applyMatrix4(pele[s][SI.getComponent(i, k)]), w); } return out; };
      const x = new Vector3(), y = new Vector3(), A3 = new Vector3(), B3 = new Vector3(), D3 = new Vector3(), min = [99, 99], onde = [];
      for (const q of G.par) {
        poe(q.i, q.s, x); calca(q.t[0], hs[q.s], A3); calca(q.t[1], hs[q.s], B3); calca(q.t[2], hs[q.s], D3);
        y.set(0, 0, 0).addScaledVector(A3, q.w[0]).addScaledVector(B3, q.w[1]).addScaledVector(D3, q.w[2]); const n = B3.sub(A3).cross(D3.sub(A3)).normalize(), f = -x.sub(y).dot(n) * 1000; if (f < min[q.s]) { min[q.s] = f; onde[q.s] = q; }
      }
      for (let s = 0; s < 2; s++) {
        let cano = 99, baixo = 99; for (const t of G.topo[s]) cano = Math.min(cano, calca(t, hs[s], y).y); for (const i of G.fundo[s]) baixo = Math.min(baixo, poe(i, s, x).y);
        const dentro = (cano - baixo) * 1000; S.pes++; const A = v.p && v.p.action || 'nada', R = S.acoes[A] || (S.acoes[A] = [99, 99]);
        R[0] = Math.min(R[0], +min[s].toFixed(1)); R[1] = Math.min(R[1], +dentro.toFixed(0));
        if (min[s] < -0.5) S.cruza++;
        if (min[s] < S.folga) { S.folga = min[s]; S.pior = { id: v.p && v.p.id, m: st.look.bootDesign, s, acao: A, meia: c.fromBufferAttribute(P, onde[s].i).toArray().map((e) => +e.toFixed(3)), parede: onde[s].t.map((t) => t.toArray().map((e) => +e.toFixed(3)).join(' ')), q: hs[s].toArray().map((e) => +e.toFixed(2)) }; }
        S.dentro = Math.min(S.dentro, dentro); S.cano = Math.min(S.cano, cano * 1000);
      }
    }
  };
  return { S, mede, pares };
}

// Pontos sem número (NaN) na chuteira: um só já vira retângulo preto com o brilho da imagem.
// Anda a partida e olha os pés de perto em corrida, chute, bote, carrinho e mergulho.
export async function semNumero(J, porCaso = 14) {
  const casos = { corrida: (p) => Math.hypot(p.vx, p.vz) > 6.5, chute: (p) => p.kickT > 0, bote: (p) => p.action === 'tackle', carrinho: (p) => p.action === 'slide', mergulho: (p) => p.action === 'dive' }, S = { vistas: 0, ruins: 0, onde: [], casos: {} };
  const cams = [[0.4, 0.2, 0.35], [0.05, 0.08, 0.5], [-0.4, 0.2, 0.25], [0.1, 0.5, 0.1], [0.3, 0.03, -0.45], [1.0, 0.4, 0.8], [2.0, 0.8, 1.6]];
  for (const [nome, se] of Object.entries(casos)) for (let k = 0; k < porCaso; k++) {
    // (a máquina quase nunca dá carrinho: pede um; e nesta semente o goleiro voa aos 12 s)
    if (nome === 'mergulho' && k % 5 === 0) J.parte(84, 700);
    let v = null; const achou = () => { if (nome === 'carrinho' && !J.m.players.some(se)) { const q = J.m.players.find((p) => p.role !== 'GK' && p !== J.m.owner && !p.busy && !(p.tackleCd > 0) && Math.hypot(p.vx, p.vz) > 4); if (q) J.m.startTackle(q, 'slide'); } v = J.g.playerViews.find((q) => !q.off && q.root.visible && se(q.p)); return !!v; };
    if (J.ate(achou, 6000) < 0) break; J.passo(3, undefined, 0); // (só anda: o pano não importa aqui)
    const c = J.em(v, k & 1 ? 'peE' : 'peD', cams[k % cams.length], 34); J.olha(c); if (v.bodyState.lod) await J.assenta(4);
    const n = await J.invalidos(c); S.vistas++; S.casos[nome] = (S.casos[nome] || 0) + 1; if (n) { S.ruins++; S.onde.push(`${nome} ${k}: ${n}`); }
  }
  return S;
}
