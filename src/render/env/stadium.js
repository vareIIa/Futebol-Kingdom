// Estádio: entorno, placas, arquibancadas, cobertura e torres de iluminação.
import * as THREE from 'three';
import { HL, HW, STAND, tagEnv } from './common.js';
import { arquibancada } from './torcida/concreto.js';

// Placas de publicidade com mensagens inventadas (nada de marcas reais).
function boardTexture() {
  const cv = document.createElement('canvas');
  cv.width = 2048; cv.height = 64;
  const g = cv.getContext('2d');
  const items = [
    ['#14223f', '#f2c230', 'FUTEBOL ARCADE'],
    ['#f4f6fa', '#14223f', 'JOGO LIMPO'],
    ['#2f6fe4', '#ffffff', 'VAI, AZUL!'],
    ['#1f2a36', '#7fe08a', 'BOA PARTIDA'],
    ['#f07a1a', '#20242c', 'FORÇA, LARANJA!'],
    ['#ffffff', '#c23b2a', 'RESPEITE O ÁRBITRO'],
    ['#14223f', '#5fd0ff', 'CAMPO VERDE'],
    ['#2a1f3a', '#ffd27a', 'GOL É FESTA'],
  ];
  const w = cv.width / items.length;
  items.forEach(([bg, fg, txt], i) => {
    g.fillStyle = bg; g.fillRect(i * w, 0, w, 64);
    g.fillStyle = fg;
    g.font = 'bold 38px system-ui, "Segoe UI", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, i * w + w / 2, 34, w - 20);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

// Devolve { group, lamps, setLights, pinta }: lamps são os painéis acesos das torres (o brilho
// muda com o horário); pinta põe as cores dos times nas faixas da arquibancada.
export function buildStadium() {
  const grp = tagEnv(new THREE.Group());
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1200, 1200),
    new THREE.MeshLambertMaterial({ color: 0x2c5f2c }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.08; // (longe o bastante do gramado para a profundidade nunca confundir os dois)
  ground.receiveShadow = true;
  grp.add(ground);
  // Placas: uma faixa longa por lado, textura repetida.
  const tex = boardTexture();
  const leds = [], boardMat = (rep) => {
    const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rep, 1);
    const m = new THREE.MeshBasicMaterial({ map: t }); leds.push(m); return m; // básico: placa de LED, não depende da luz
  };
  const back = new THREE.MeshLambertMaterial({ color: 0x15181e });
  const board = (len, x, z, ry) => {
    // Caixa com 3 grupos em vez de 6 (lados escuros juntos, face de LED à parte):
    // metade das chamadas de desenho, na cena e na sombra.
    const geo = new THREE.BoxGeometry(len, 0.9, 0.12);
    geo.clearGroups();
    geo.addGroup(0, 24, 0); geo.addGroup(24, 6, 1); geo.addGroup(30, 6, 0);
    const m = new THREE.Mesh(geo, [back, boardMat(len / 32)]);
    m.position.set(x, 0.45, z);
    m.rotation.y = ry;
    m.castShadow = true;
    grp.add(m);
  };
  board(HL * 2 + 10, 0, -HW - 4, 0);
  board(HL * 2 + 10, 0, HW + 4.2, Math.PI);
  for (const s of [-1, 1]) for (const c of [-1, 1]) board(HW - 6, s * (HL + 5.5), c * (HW / 2 + 3.5), -s * Math.PI / 2);

  // Arquibancadas: degraus, escadas, túneis, muros e faixas (torcida/concreto.js).
  const arq = arquibancada(); grp.add(arq.malha);
  const sideLen = HL * 2 + 24, far = { depth: STAND.rowsFar * STAND.rowDepth, rise: STAND.rowsFar * STAND.rowRise };

  // Cobertura da arquibancada principal (do outro lado da câmera): telha clara, tesouras de
  // ferro por baixo, testeira na beirada e pilares.
  const roofMat = new THREE.MeshLambertMaterial({ color: 0xd3d8df, emissive: 0x2a2f36 }), colMat = new THREE.MeshLambertMaterial({ color: 0x6b7480, emissive: 0x0d0f12 });
  const roofD = far.depth * 0.75, roofL = sideLen * 0.9, roofY = STAND.baseH + far.rise + 7, roofZ = -HW - STAND.gapSide - far.depth + roofD / 2 - 0.5;
  const cob = new THREE.Group(); cob.position.set(0, roofY, roofZ); cob.rotation.x = -0.08; grp.add(cob);
  const peca = (w, h, d, x, y, z, m, rx = 0) => { const q = new THREE.BoxGeometry(w, h, d); q.rotateX(rx); q.translate(x, y, z); m.push(q); };
  const ferro = [], telha = []; peca(roofL, 0.18, roofD, 0, 0.35, 0, telha); peca(roofL, 0.9, 0.16, 0, 0.1, roofD / 2, telha);
  for (let i = 0, n = 18; i <= n; i++) { const x = (i / n - 0.5) * (roofL - 1); peca(0.14, 0.16, roofD - 0.4, x, -0.75, 0, ferro); peca(0.18, 0.2, roofD - 0.2, x, 0.18, 0, ferro); for (let k = 0; k < 6; k++) { const z = (k / 6 - 0.5) * roofD + roofD / 12; peca(0.09, 1.15, 0.09, x, -0.28, z, ferro, k % 2 ? 0.75 : -0.75); } }
  for (const z of [-0.36, 0, 0.36]) peca(roofL - 1, 0.12, 0.12, 0, 0.12, z * roofD, ferro);
  cob.add(new THREE.Mesh(junta(telha), roofMat), new THREE.Mesh(junta(ferro), colMat));
  const pil = []; for (let i = -3; i <= 3; i++) { const q = new THREE.CylinderGeometry(0.35, 0.35, roofY, 10); q.translate(i * sideLen * 0.13, roofY / 2, -HW - STAND.gapSide - far.depth - 0.2); pil.push(q); }
  grp.add(new THREE.Mesh(junta(pil), colMat));

  // Torres de iluminação nos cantos, com painéis acesos.
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x4a515c });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc });
  const lampBack = new THREE.MeshLambertMaterial({ color: 0x2a2f38 });
  const lamps = [];
  // Halo dos refletores: sprite somado à imagem. Aparece mesmo sem
  // pós-processamento; com ele, o brilho (bloom) completa.
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff4dc, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
  const glows = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (HL + 20), z = sz * (HW + 26), h = 46;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, h, 8), poleMat);
    pole.position.set(x, h / 2, z);
    grp.add(pole);
    const head = new THREE.Group();
    head.position.set(x, h + 2, z);
    head.lookAt(0, 0, 0);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(9, 5, 0.6), lampBack);
    head.add(panel);
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 4.4), lampMat);
    lamp.position.z = 0.31;
    head.add(lamp);
    grp.add(head);
    lamps.push(head);
    const glow = new THREE.Sprite(glowMat);
    glow.position.set(x * 0.985, h + 2, z * 0.985); // um pouco à frente do painel
    glow.scale.set(20, 20, 1);
    glow.renderOrder = 2;
    grp.add(glow);
    glows.push(glow);
  }

  // Telão atrás do gol da esquerda, com frases inventadas.
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTexture(), toneMapped: true });
  const scr = new THREE.Group();
  const backX = -(HL + STAND.gapEnd + STAND.rowsEnd * STAND.rowDepth + 1);
  const topY = STAND.baseH + STAND.rowsEnd * STAND.rowRise + 3;
  scr.position.set(backX, topY + 4.6, 0);
  scr.rotation.y = Math.PI / 2;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(17, 7.6, 0.8), lampBack);
  scr.add(frame);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(16, 6.6), screenMat);
  face.position.z = 0.41;
  scr.add(face);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.6, 0.6), poleMat);
    leg.position.set(s * 6, -5.9, 0);
    scr.add(leg);
  }
  grp.add(scr);

  const lampBase = new THREE.Color(0xfff6dc), off = new THREE.Color(0x3a3f47);
  const screenBase = new THREE.Color(0xffffff);
  // Acende/apaga conforme o horário. Valores acima de 1 passam do limiar do
  // brilho no pós-processamento.
  const shaded = [...arq.mats, roofMat, colMat].map((m) => [m, m.color.clone()]);
  const setLights = (lamp, glow, screen, shade = 1, boards = 1) => {
    for (const [m, c] of shaded) m.color.copy(c).multiplyScalar(shade);
    if (lamp > 0) lampMat.color.copy(lampBase).multiplyScalar(lamp); else lampMat.color.copy(off);
    glowMat.opacity = glow;
    for (const g of glows) g.visible = glow > 0.01;
    screenMat.color.copy(screenBase).multiplyScalar(screen);
    arq.janelas.emissiveIntensity = lamp > 2 ? 0.95 : lamp > 0 ? 0.6 : 0.16;
    for (const m of leds) m.color.setScalar(boards);
  };
  return { group: grp, lampMat, lamps, setLights, pinta: arq.pinta };
}

// Várias peças numa malha só: um desenho em vez de dezenas.
function junta(l) {
  const P = [], N = [], I = []; for (const g of l) { const o = P.length / 3; for (const v of g.attributes.position.array) P.push(v); for (const v of g.attributes.normal.array) N.push(v); for (const v of g.index.array) I.push(v + o); g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}

// Halo radial para os refletores.
function glowTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.12, 'rgba(255,250,235,0.45)');
  gr.addColorStop(0.4, 'rgba(255,240,215,0.1)');
  gr.addColorStop(1, 'rgba(255,240,215,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Telão: pontos de LED com texto inventado.
function screenTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 212;
  const g = cv.getContext('2d');
  g.fillStyle = '#05080f'; g.fillRect(0, 0, 512, 212);
  const gr = g.createLinearGradient(0, 0, 512, 0);
  gr.addColorStop(0, '#1d3f8f'); gr.addColorStop(1, '#0f6a5a');
  g.fillStyle = gr; g.fillRect(8, 8, 496, 196);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffe14a';
  g.font = '900 54px system-ui, "Segoe UI", sans-serif';
  g.fillText('FUTEBOL ARCADE', 256, 82, 470);
  g.fillStyle = '#ffffff';
  g.font = '700 34px system-ui, "Segoe UI", sans-serif';
  g.fillText('GOL É FESTA', 256, 150, 470);
  // Grade escura por cima: aspecto de painel de LED.
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let y = 0; y < 212; y += 4) g.fillRect(0, y, 512, 1);
  for (let x = 0; x < 512; x += 4) g.fillRect(x, 0, 1, 212);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
