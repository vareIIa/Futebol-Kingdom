// Medidor de furos: pele ou calção aparecendo por cima do pano que devia cobri-los.
//
// Desenha só o corpo de um boneco, com os mesmos vértices do jogo (esqueleto, tecido e recuo na
// profundidade), de uma direção qualquer. Primeiro guarda onde estão as roupas que cobrem; depois
// desenha tudo e marca o ponto em que a frente é de quem devia estar coberto e a roupa está logo
// atrás (até 4 cm). Um pano solto no ar, com o corpo longe, não conta.
//
//   const M = await medidor(J);  M.olha(v, giro, altura) → { pele, calcao, coxa } em mm²
const LADO = 0.004, W = 320, H = 440, PERTO = 0.04; // m por ponto; pontos; m

export async function medidor(J) {
  const T = await J.W.eval("import('three')"), { PANO_VERT, PANO_VERT_PARS } = await J.imp('src/render/anim/body/panoglsl.js');
  const r = J.g.renderer, cena = J.S.scene, cam = new T.OrthographicCamera(-W * LADO / 2, W * LADO / 2, H * LADO / 2, -H * LADO / 2, 0.1, 8), mats = new WeakMap();
  cam.layers.set(5);
  const alvo = (type) => new T.WebGLRenderTarget(W, H, { type, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  const camisa = alvo(T.HalfFloatType), calcao = alvo(T.HalfFloatType), fim = alvo(T.UnsignedByteType), bytes = new Uint8Array(W * H * 4), p = new T.Vector3();
  // passo: 1 = camisa e mangas, 2 = calção, 0 = tudo, comparando com os dois.
  const material = (U, passo) => {
    const m = new T.MeshDepthMaterial();
    m.onBeforeCompile = (sh) => {
      for (const k of ['uPanoD', 'uPanoB', 'uPanoT']) sh.uniforms[k] = U[k];
      Object.assign(sh.uniforms, { tCamisa: { value: camisa.texture }, tCalcao: { value: calcao.texture } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vZ; varying vec3 vQue;\n' + PANO_VERT_PARS).replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + PANO_VERT)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vZ = -mvPosition.z; vQue = vec3(pano.z, pano.z == 0.0 ? 0.0 : pano.x < 50.5 || pano.y < 15.0 ? 1.0 : 2.0, pano.w);
          if (pano.w > 0.0) { vec4 q = projectionMatrix * (mvPosition - vec4(0.0, 0.0, pano.w, 0.0)); gl_Position.z = q.z / q.w * gl_Position.w; }`);
      sh.fragmentShader = `uniform sampler2D tCamisa, tCalcao; varying float vZ; varying vec3 vQue;
        void main() {
          bool pano = vQue.y > 0.5, camisa = vQue.y < 1.5, fora = vQue.x > 0.01;
          ${passo ? `if (!pano || !fora || camisa != ${passo === 1}) discard; gl_FragColor = vec4(vZ, 0.0, 0.0, 1.0);` : `
          ivec2 c = ivec2(gl_FragCoord.xy); float a = texelFetch(tCamisa, c, 0).r, b = texelFetch(tCalcao, c, 0).r; vec3 o = vec3(0.0);
          if (vQue.z > 0.001) {
            bool sobCamisa = a > 0.0 && a > vZ - 0.001 && a < vZ + ${PERTO}, sobCalcao = b > 0.0 && b > vZ - 0.001 && b < vZ + ${PERTO};
            if (!pano && sobCamisa) o.r = 1.0; else if (pano && !camisa && sobCamisa) o.g = 1.0; else if (!pano && sobCalcao) o.b = 1.0;
          }
          gl_FragColor = vec4(o, 1.0);`}
        }`;
    };
    m.customProgramCacheKey = () => 'furos-' + passo;
    return m;
  };
  return {
    cam, fotoDe: null,
    olha(v, giro, altura) {
      const U = v.bodyState.U, mesh = v.bodyMesh; let M = mats.get(U); if (!M) mats.set(U, (M = [0, 1, 2].map((k) => material(U, k))));
      v.root.updateMatrixWorld(true); v.body.getWorldPosition(p); p.y += 0.05;
      const c = Math.cos(altura), a = v.root.rotation.y + giro;
      cam.position.set(p.x + 3 * c * Math.cos(a), p.y + 3 * Math.sin(altura), p.z - 3 * c * Math.sin(a)); cam.lookAt(p); cam.updateMatrixWorld(true);
      const era = mesh.material, cor = r.getClearColor(new T.Color()), alfa = r.getClearAlpha(), rt = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, fundo = cena.background, mat = cena.matrixWorldAutoUpdate;
      r.shadowMap.autoUpdate = false; r.setClearColor(0, 0); cena.background = null; cena.matrixWorldAutoUpdate = false; mesh.layers.enable(5);
      for (const [k, t] of [[1, camisa], [2, calcao], [0, fim]]) { mesh.material = M[k]; r.setRenderTarget(t); r.clear(); r.render(cena, cam); }
      r.readRenderTargetPixels(fim, 0, 0, W, H, bytes);
      mesh.material = era; mesh.layers.disable(5); r.setRenderTarget(rt); r.setClearColor(cor, alfa); r.shadowMap.autoUpdate = auto; cena.background = fundo; cena.matrixWorldAutoUpdate = mat;
      const o = [0, 0, 0]; let cx = 0, cy = 0, n = 0;
      for (let i = 0; i < bytes.length; i += 4) for (let k = 0; k < 3; k++) if (bytes[i + k]) { o[k]++; cx += (i / 4) % W; cy += Math.floor(i / 4 / W); n++; }
      const mm = LADO * LADO * 1e6, q = { pele: Math.round(o[0] * mm), calcao: Math.round(o[1] * mm), coxa: Math.round(o[2] * mm) };
      // Câmera em cima do furo, para ver de perto.
      if (n) { const x = (cx / n - W / 2) * LADO, y = (cy / n - H / 2) * LADO, e = cam.matrixWorld.elements, at = [p.x + e[0] * x + e[4] * y, p.y + e[1] * x + e[5] * y, p.z + e[2] * x + e[6] * y]; q.cam = { look: at, cam: at.map((s, i) => s + e[8 + i] * 1.6), fov: 14 }; }
      return q;
    },
  };
}

// Leitura do pano: posição de cada ponto da grade (X) e onde ele estaria preso ao corpo (T), no mundo.
export async function leitor(J) {
  const { PECAS, BLOCO: [BW, BH] } = await J.imp('src/render/anim/body/pecas.js'), r = J.g.renderer, gl = r.getContext(), motor = () => J.S.scene.userData.pano;
  const le = (f, p) => { const b = new Float32Array(BW * BH * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.readPixels(p.x, p.y, BW, BH, gl.RGBA, gl.FLOAT, b); return b; };
  const L = {
    PECAS,
    tudo(v) { const m = motor(), p = v.bodyState.pano, o = { X: le(m.X[1].f, p), T: le(m.T[1].f, p) }; r.resetState(); return o; },
    linha(P, j) { return Array.from({ length: P.c }, (_, k) => ((P.y + j) * BW + P.x + k) * 4); },
    // Só o pano anda (o boneco fica parado na pose).
    congela(v, n = 1, dt = 1 / 60) { const m = motor(), p = v.bodyState.pano; J.S.scene.updateMatrixWorld(); for (let i = 0; i < n; i++) { p.dt += dt; p.pede = true; m.quadro(r); } },
    // Quanto cada ponto solto andou entre duas leituras: média e maior, em mm.
    andou(a, b) { let s = 0, n = 0, m = 0; for (let i = 0; i < a.X.length; i += 4) { if (a.T[i + 3] <= 0) continue; const d = Math.hypot(a.X[i] - b.X[i], a.X[i + 1] - b.X[i + 1], a.X[i + 2] - b.X[i + 2]) * 1000; s += d; n++; if (d > m) m = d; } return { media: s / n, maior: m }; },
    // Tremor com o boneco parado na pose, depois de `antes` quadros (mm por quadro).
    tremor(v, antes = 120, n = 30) { L.congela(v, antes); let a = L.tudo(v), media = 0, maior = 0; for (let i = 0; i < n; i++) { L.congela(v); const b = L.tudo(v), q = L.andou(b, a); media += q.media / n; maior = Math.max(maior, q.maior); a = b; } return { media: +media.toFixed(3), maior: +maior.toFixed(2) }; },
    // Segundos até o pano chegar (e ficar) a menos de `mm` de onde vai parar, com o corpo parando de repente.
    assenta(v, mm = 10, n = 90) { const q = []; for (let i = 0; i < n; i++) { q.push(L.tudo(v)); L.congela(v); } const f = q[n - 1]; let t = 0; q.forEach((o, i) => { if (L.andou(o, f).maior > mm) t = i + 1; }); let m = 0; q.forEach((o, i) => { if (L.andou(o, f).media > mm / 3) m = i + 1; }); return { todos: +(t / 60).toFixed(2), media: +(m / 60).toFixed(2) }; },
    // Atraso da barra da camisa (cm): contra o movimento, para cima, para fora.
    barra(v) { const o = L.tudo(v), P = PECAS.camisa, p = v.p, s = Math.hypot(p.vx, p.vz) || 1, i = L.linha(P, P.l - 1), d = i.map((q) => [-( (o.X[q] - o.T[q]) * p.vx + (o.X[q + 2] - o.T[q + 2]) * p.vz) / s * 100, (o.X[q + 1] - o.T[q + 1]) * 100]); const m = (k) => d.reduce((a, b) => a + b[k], 0) / d.length; return { tras: m(0), cima: m(1), maisTras: Math.max(...d.map((e) => e[0])) }; },
  };
  return L;
}
