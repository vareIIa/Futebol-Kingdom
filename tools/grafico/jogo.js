// Uma versão do jogo inteira, aberta num quadro oculto da bancada (grafico.html) e
// dirigida à mão: sem laço próprio, cada passo e cada foto acontecem quando a cena pede.
//
//   const J = await abre('novo', '/index.html', 1280, 720);
//   J.g        o __game daquela versão (session, stage, playerViews, nets, camera...)
//   J.imp(p)   módulo daquela versão: J.imp('src/config.js')
//   J.parte()  partida nova; J.passo(n) anda n ticks com bonecos, gramado e rede, sem desenhar
//   J.ate(f)   anda até f(partida) valer; J.foto({ cam, look, fov }) desenha e devolve a tela
//   J.em(v, 'quadril', [frente, cima, direita], fov) câmera em volta de um boneco (para foto)
//   J.invalidos() pontos sem número (NaN) no desenho da câmera atual, sem o pós-processamento
//   J.gpu(f)   ms na placa; J.cpu(f) ms no processador (medianas); J.conta(f) desenhos e triângulos
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// Pontos do boneco para mirar a câmera: [articulação, deslocamento nela].
const ALVO = {
  corpo: (v) => [v.body, 0, -0.05, 0], quadril: (v) => [v.body, 0, 0, 0], barriga: (v) => [v.body, 0, 0.18, 0], rosto: (v) => [v.bodyState.headB, 0, 0.07, 0],
  ombroE: (v) => [v.armL.shoulder, 0, 0, 0], ombroD: (v) => [v.armR.shoulder, 0, 0, 0], joelhoE: (v) => [v.legL.knee, 0, 0, 0], joelhoD: (v) => [v.legR.knee, 0, 0, 0],
  peE: (v) => [v.legL.ankle, 0.07, -0.01, 0], peD: (v) => [v.legR.ankle, 0.07, -0.01, 0],
};
const mediana = (a) => { a.sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };

export async function abre(nome, pagina, w, h, { hora = 'dusk', q = 'high' } = {}) {
  const f = document.createElement('iframe');
  f.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;border:0;opacity:0.01;pointer-events:none;z-index:-1`;
  const base = pagina.replace(/index\.html$/, '');
  f.src = `${pagina}?teste&demo&bancada=${Math.random().toString(36).slice(2, 7)}`; // (módulos sempre relidos)
  document.body.appendChild(f);
  const W = f.contentWindow;
  for (let i = 0; i < 200 && !(W.__game && W.__game.session && W.__game.session.match); i++) await espera(100);
  const g = W.__game;
  if (!g || !g.session) throw new Error(`${nome}: o jogo não abriu (${pagina})`);
  g.renderer.setAnimationLoop(null);
  const hud = W.document.getElementById('hud'); if (hud) hud.style.display = 'none';
  const imp = (p) => W.eval(`import(${JSON.stringify(base + p)})`);
  const { IDLE_INPUT } = await imp('src/sim/match.js'), S = g.stage;
  S.autoQuality = false;
  S.setQuality(q);
  for (let i = 0; i < 100 && q !== 'low' && !S._env.post.composer && !S._env.post.pronto; i++) { S.render(); await espera(50); } // pós-processamento carregado

  const gl = g.renderer.getContext(), T = gl.getExtension('EXT_disjoint_timer_query_webgl2'), render = S.render, nada = () => {};
  const J = {
    nome, W, g, S, imp, w, h, IDLE: IDLE_INPUT,
    get m() { return g.session.match; },
    get bola() { return g.session.ballView.mesh; },
    parte(seed = 84, passos = 90) { g.startMatch({ seed }); S.setTimeOfDay(hora); S.setQuality(q); J.passo(passos); return J.m; },
    // Partida nova já com a bola rolando (sem bola parada), e a bola sem dono.
    emJogo(seed = 84) { J.parte(seed, 1); J.ate((m) => m.phase === 'play' && !m.deadBall && !m.parada && m.time > 1.5, 1500); J.solta(); return J.m; },
    solta() { const m = J.m; J.esvazia(); m.owner = null; m.passTarget = null; for (const p of m.players) { p.kick = null; p.kickT = 0; p.action = null; } },
    // Quadro inteiro (bonecos, bola, gramado, rede, câmera, torcida), sem o desenho. O tecido é
    // calculado na placa junto do desenho: aqui, só nos últimos passos (pano).
    passo(n = 1, input = IDLE_INPUT, pano = 45) {
      S.render = nada; g.session.stage.render = nada;
      try { for (let i = 0; i < n; i++) { g.tick(input); g.session.draw(1, 1 / 60, {}); if (n - i <= pano) J.pano(); } } finally { S.render = render; }
    },
    ate(cond, max = 6000, input = IDLE_INPUT) { for (let i = 0; i < max; i++) { J.passo(1, input, 0); if (cond(J.m)) return i + 1; } return -1; },
    pano() { const P = S.scene.userData.pano; if (P) { S.scene.updateMatrixWorld(); P.quadro(g.renderer); } },
    olha({ cam, look, fov = 36 }) {
      const c = S.camera; c.fov = fov; c.near = 0.05; c.position.set(...cam); c.lookAt(...look); c.updateProjectionMatrix(); c.updateMatrixWorld(true);
      const u = S.scene.userData.cam; if (u) u.setFromMatrixPosition(c.matrixWorld);
      g.renderer.info.render.frame++; // (quem está fora da câmera é decidido por quadro desenhado: view.js)
    },
    // Nível de detalhe dos bonecos para a câmera atual: a malha de perto entra uma por quadro.
    async assenta(n = 24) { for (let i = 0; i < n; i++) { for (const v of g.playerViews) v.update(1, 1e-5, false, v.p === J.m.owner, J.m.ball); render(); await espera(13); } },
    // Câmera em volta de um boneco: alvo (ALVO), deslocamento [frente, cima, direita] em metros.
    em(v, alvo, [fr, up, di], fov = 30) {
      v.root.updateMatrixWorld(true);
      const [o, x, y, z] = ALVO[alvo](v), e = o.matrixWorld.elements, a = v.root.rotation.y, c = Math.cos(a), s = Math.sin(a);
      const look = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
      return { look, fov, cam: [look[0] + fr * c + di * s, Math.max(0.03, look[1] + up), look[2] - fr * s + di * c] };
    },
    // Tira do caminho todos menos os da lista (bonecos longe, parados).
    esvazia(...ficam) { for (const p of J.m.players) if (!ficam.includes(p)) { p.x = p.px = -48 + p.id * 0.8; p.z = p.pz = 33.5; p.vx = p.vz = 0; } },
    foto(o) { if (o) J.olha(o); render(); return g.renderer.domElement; },
    async invalidos(o, lw = 640, lh = 360) {
      if (o) J.olha(o);
      const { WebGLRenderTarget, FloatType } = await W.eval("import('three')"), r = g.renderer, rt = J._rt || (J._rt = new WebGLRenderTarget(lw, lh, { type: FloatType, samples: 4 })), b = new Float32Array(lw * lh * 4), antes = r.getRenderTarget();
      r.setRenderTarget(rt); r.render(S.scene, S.camera); r.readRenderTargetPixels(rt, 0, 0, lw, lh, b); r.setRenderTarget(antes);
      let n = 0; for (let i = 0; i < b.length; i++) if (!Number.isFinite(b[i])) n++;
      return n;
    },
    async gpu(fn = render, n = 20) {
      if (!T) return null;
      const Q = [];
      for (let i = 0; i < n; i++) { const k = gl.createQuery(); gl.beginQuery(T.TIME_ELAPSED_EXT, k); fn(i); gl.endQuery(T.TIME_ELAPSED_EXT); gl.flush(); Q.push(k); await espera(12); }
      await espera(150);
      const o = []; for (const k of Q) { if (gl.getQueryParameter(k, gl.QUERY_RESULT_AVAILABLE)) o.push(gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(k); }
      return o.length ? +mediana(o).toFixed(2) : null;
    },
    cpu(fn, n = 40) { const o = []; for (let i = 0; i < n; i++) { const t = W.performance.now(); fn(i); o.push(W.performance.now() - t); } return +mediana(o).toFixed(3); },
    conta(fn = render) { const I = g.renderer.info; I.autoReset = false; I.reset(); fn(); const r = { desenhos: I.render.calls, triangulos: I.render.triangles }; I.autoReset = true; return r; },
    fecha() { try { g.renderer.dispose(); g.renderer.forceContextLoss(); } catch { /* já fechado */ } f.remove(); },
  };
  return J;
}
