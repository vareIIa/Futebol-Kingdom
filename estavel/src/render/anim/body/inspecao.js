// Ferramenta de inspeção (só para o console, nada do jogo importa isto): tira
// closes de um boneco já posado e monta uma prancha por cima da página, para
// conferir malha, tecido e rosto quadro a quadro. Uso, com tools/filmstrip.html
// (window.__pv) ou com o jogo (__game.playerViews[i]):
//   const I = await import('/src/render/anim/body/inspecao.js');
//   I.prancha(__pv, [{ alvo: 'corpo', cam: [3, 0.3, 0] }, { alvo: 'rosto', cam: [0.8, 0.05, 0.3] }]);
// alvo: corpo | quadril | rosto | maoE | maoD | peE | peD | joelhoE | joelhoD | ombroE | ombroD
// cam: deslocamento da câmera a partir do alvo, no referencial do jogador
// (frente, cima, direita), em metros. fov opcional (graus).
import * as THREE from 'three';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
let R = null;

function alvoDe(v, nome, o) {
  v.root.updateMatrixWorld(true);
  const st = v.bodyState;
  switch (nome) {
    case 'rosto': return o.setFromMatrixPosition((st ? st.headB : v.head).matrixWorld).add(_v.set(0, 0.07, 0));
    case 'maoE': return o.set(0.02, -0.3, 0).applyMatrix4(v.armL.elbow.matrixWorld);
    case 'maoD': return o.set(0.02, -0.3, 0).applyMatrix4(v.armR.elbow.matrixWorld);
    case 'peE': return o.set(0.07, -0.01, 0).applyMatrix4(v.legL.ankle.matrixWorld);
    case 'peD': return o.set(0.07, -0.01, 0).applyMatrix4(v.legR.ankle.matrixWorld);
    case 'joelhoE': return o.setFromMatrixPosition(v.legL.knee.matrixWorld);
    case 'joelhoD': return o.setFromMatrixPosition(v.legR.knee.matrixWorld);
    case 'ombroE': return o.setFromMatrixPosition(v.armL.shoulder.matrixWorld);
    case 'ombroD': return o.setFromMatrixPosition(v.armR.shoulder.matrixWorld);
    case 'quadril': return o.setFromMatrixPosition(v.body.matrixWorld);
    default: return o.setFromMatrixPosition(v.body.matrixWorld).add(_v.set(0, -0.05, 0));
  }
}

// Desenha as vistas e as mostra numa prancha fixa no canto da página.
// op: { w, h (tamanho de cada quadro), cols, rotulos }
export function prancha(v, vistas, op = {}) {
  const w = op.w || 260, h = op.h || 300, cols = op.cols || Math.min(3, vistas.length);
  const scene = op.cena || v.root.parent;
  if (!R) { R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true; }
  R.setPixelRatio(1); R.setSize(w, h);
  let cv = document.getElementById('insp');
  if (!cv) {
    cv = document.createElement('canvas'); cv.id = 'insp';
    cv.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#222';
    cv.onclick = () => cv.remove();
    document.body.appendChild(cv);
  }
  const rows = Math.ceil(vistas.length / cols);
  cv.width = w * cols; cv.height = h * rows;
  const g = cv.getContext('2d');
  const cam = new THREE.PerspectiveCamera(30, w / h, 0.02, 400);
  const T = new THREE.Vector3(), Pp = new THREE.Vector3();
  v.root.getWorldQuaternion(_q);
  vistas.forEach((vi, k) => {
    if (vi.antes) vi.antes(); // para comparar: muda algo antes deste quadro
    alvoDe(v, vi.alvo || 'corpo', T);
    const c = vi.cam || [3, 0.3, 0];
    // ref: 'cabeca' = deslocamento no referencial da cabeça (rosto de frente mesmo com a cabeça virada).
    if (vi.ref === 'cabeca') (v.bodyState ? v.bodyState.headB : v.head).getWorldQuaternion(_q); else v.root.getWorldQuaternion(_q);
    Pp.set(c[0], c[1], c[2]).applyQuaternion(_q).add(T);
    cam.fov = vi.fov || 30; cam.updateProjectionMatrix();
    cam.position.copy(Pp); cam.lookAt(T);
    R.render(scene, cam);
    const x = (k % cols) * w, y = Math.floor(k / cols) * h;
    g.drawImage(R.domElement, x, y, w, h);
    if (vi.txt || op.rotulos !== false) {
      g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x, y, w, 14);
      g.fillStyle = '#fff'; g.font = '11px system-ui'; g.textBaseline = 'top';
      g.fillText(vi.txt || (vi.alvo || 'corpo'), x + 3, y + 1);
    }
  });
  return [cv.width, cv.height];
}

// Pedaço da imagem de uma câmera do jogo em resolução maior (lupa sem perder
// pixels): z = aumento, (cx, cy) = centro do recorte em fração da tela (0..1).
export function lupa(scene, camera, z = 3, cx = 0.5, cy = 0.5, w = 800, h = 600) {
  if (!R) { R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true; }
  R.setPixelRatio(1); R.setSize(w, h);
  const cam = camera.clone();
  cam.aspect = w / h;
  const W = w * z, H = h * z;
  cam.setViewOffset(W, H, clamp01(cx * W - w / 2, W - w), clamp01(cy * H - h / 2, H - h), w, h);
  cam.updateProjectionMatrix();
  R.render(scene, cam);
  let cv = document.getElementById('insp');
  if (!cv) {
    cv = document.createElement('canvas'); cv.id = 'insp';
    cv.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#222';
    cv.onclick = () => cv.remove();
    document.body.appendChild(cv);
  }
  cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(R.domElement, 0, 0);
  return [w, h];
}
const clamp01 = (v, m) => Math.max(0, Math.min(m, v));

export function limpa() { const cv = document.getElementById('insp'); if (cv) cv.remove(); }

// Vértices da malha já com a pele aplicada (no mundo), por peça (índice de
// construção em geometry.userData.pecas), para medir interpenetração.
export function vertices(v, out = []) {
  const m = v.bodyMesh, pos = m.geometry.attributes.position, n = pos.count;
  m.skeleton.update();
  for (let i = 0; i < n; i++) {
    const p = out[i] || (out[i] = new THREE.Vector3());
    m.getVertexPosition(i, p); p.applyMatrix4(m.matrixWorld);
  }
  out.length = n;
  return out;
}
