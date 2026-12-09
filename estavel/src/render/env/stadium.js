// Estádio: entorno, placas, arquibancadas, cobertura e torres de iluminação.
import * as THREE from 'three';
import { HL, HW, STAND, CORNERS, tagEnv } from './common.js';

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

// Devolve { group, lamps }: lamps são os painéis acesos das torres (o brilho
// muda com o horário).
export function buildStadium() {
  const grp = tagEnv(new THREE.Group());
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1200, 1200),
    new THREE.MeshLambertMaterial({ color: 0x2c5f2c }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  grp.add(ground);
  // Placas: uma faixa longa por lado, textura repetida.
  const tex = boardTexture();
  const boardMat = (rep) => {
    const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rep, 1);
    return new THREE.MeshBasicMaterial({ map: t }); // básico: placa de LED, não depende da luz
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

  // Arquibancadas: blocos inclinados de concreto (poucas malhas grandes).
  const concrete = new THREE.MeshLambertMaterial({ color: 0x7d838c });
  const wall = new THREE.MeshLambertMaterial({ color: 0x2b3445 });
  const stand = (len, rows, along, cx, cz, ry) => {
    // along: 'x' arquibancada lateral (cresce em z), 'z' atrás do gol (cresce em x),
    // 'r' girada por ry (cantos).
    const depth = rows * STAND.rowDepth, rise = rows * STAND.rowRise;
    const g = new THREE.Group();
    // Cunha maciça: perfil (muro da frente + rampa dos degraus) extrudado no comprimento.
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.lineTo(0, STAND.baseH); sh.lineTo(depth, STAND.baseH + rise); sh.lineTo(depth, 0); sh.closePath();
    const wedge = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
    wedge.rotateY(Math.PI / 2); // perfil vai para -z (para trás), extrusão para +x
    wedge.translate(-len / 2, 0, 0);
    g.add(new THREE.Mesh(wedge, concrete));
    const front = new THREE.Mesh(new THREE.BoxGeometry(len, STAND.baseH, 0.3), wall);
    front.position.set(0, STAND.baseH / 2, 0.1);
    g.add(front);
    const back = new THREE.Mesh(new THREE.BoxGeometry(len, STAND.baseH + rise + 3, 0.6), wall);
    back.position.set(0, (STAND.baseH + rise + 3) / 2, -depth - 0.3);
    g.add(back);
    // Orienta: a frente da arquibancada olha para o campo.
    g.position.set(cx, 0, cz);
    if (along === 'x') g.rotation.y = cz < 0 ? 0 : Math.PI;
    else if (along === 'z') g.rotation.y = cx < 0 ? Math.PI / 2 : -Math.PI / 2;
    else g.rotation.y = ry;
    grp.add(g);
    return { depth, rise };
  };
  const sideLen = HL * 2 + 24, endLen = HW * 2 + 14;
  const far = stand(sideLen, STAND.rowsFar, 'x', 0, -HW - STAND.gapSide);
  stand(sideLen, STAND.rowsNear, 'x', 0, HW + STAND.gapSide);
  for (const s of [-1, 1]) stand(endLen, STAND.rowsEnd, 'z', s * (HL + STAND.gapEnd), 0);
  // Cantos: arquibancada em diagonal que nasce no encontro das duas vizinhas.
  // As partes que ficam fora do canto entram nas vizinhas e não aparecem; sem
  // isso o céu aparecia entre as arquibancadas.
  for (const c of CORNERS) {
    const D = c.rows * STAND.rowDepth;
    stand(2 * D + 4, c.rows, 'r', c.x, c.z, c.ry);
  }

  // Cobertura da arquibancada principal (do outro lado da câmera).
  const roofMat = new THREE.MeshLambertMaterial({ color: 0xc9ced6, side: THREE.DoubleSide });
  const roofD = far.depth * 0.75;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(sideLen * 0.9, 0.35, roofD), roofMat);
  roof.position.set(0, STAND.baseH + far.rise + 7, -HW - STAND.gapSide - far.depth + roofD / 2 - 0.5);
  roof.rotation.x = -0.08;
  grp.add(roof);
  const colMat = new THREE.MeshLambertMaterial({ color: 0x59616e });
  for (let i = -3; i <= 3; i++) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, STAND.baseH + far.rise + 7, 8), colMat);
    col.position.set(i * sideLen * 0.13, (STAND.baseH + far.rise + 7) / 2, -HW - STAND.gapSide - far.depth - 0.2);
    grp.add(col);
  }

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
  const shaded = [concrete, wall, roofMat, colMat].map((m) => [m, m.color.clone()]);
  const setLights = (lamp, glow, screen, shade = 1) => {
    for (const [m, c] of shaded) m.color.copy(c).multiplyScalar(shade);
    if (lamp > 0) lampMat.color.copy(lampBase).multiplyScalar(lamp); else lampMat.color.copy(off);
    glowMat.opacity = glow;
    for (const g of glows) g.visible = glow > 0.01;
    screenMat.color.copy(screenBase).multiplyScalar(screen);
  };
  return { group: grp, lampMat, lamps, setLights };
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
