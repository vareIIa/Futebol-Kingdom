// Gramado: textura desenhada em canvas (faixas, tufos, desgaste e linhas).
import * as THREE from 'three';
import { PITCH } from '../../config.js';
import { HL, HW, rng, tagEnv } from './common.js';

export function buildPitch(renderer) {
  const S = 16, M = 6; // pixels por metro, margem em metros
  const W = (HL * 2 + M * 2) * S, H = (HW * 2 + M * 2) * S;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const X = (x) => (x + HL + M) * S, Z = (z) => (z + HW + M) * S;
  const R = rng(7);

  g.fillStyle = '#2f7d32';
  g.fillRect(0, 0, W, H);
  const stripes = 14, sw = (HL * 2) / stripes;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? '#3a8f3c' : '#338536';
    g.fillRect(X(-HL + i * sw), Z(-HW), sw * S, HW * 2 * S);
  }
  // Textura fina: tufos claros e escuros quebram o verde liso.
  for (let i = 0; i < 26000; i++) {
    g.fillStyle = R() < 0.5 ? 'rgba(20,50,15,0.13)' : 'rgba(150,190,90,0.09)';
    g.fillRect(R() * W, R() * H, 1 + R() * 2, 1 + R() * 2);
  }
  // Desgaste: terra aparecendo onde mais se pisa (pequena área, marca do pênalti, centro).
  const wear = (x, z, rx, rz, a) => {
    for (let i = 0; i < 90; i++) {
      const px = x + (R() - 0.5) * 2 * rx, pz = z + (R() - 0.5) * 2 * rz;
      const r = (0.4 + R() * 1.4) * S;
      const gr = g.createRadialGradient(X(px), Z(pz), 0, X(px), Z(pz), r);
      gr.addColorStop(0, `rgba(112,98,58,${a * (0.5 + R() * 0.5)})`);
      gr.addColorStop(1, 'rgba(112,98,58,0)');
      g.fillStyle = gr;
      g.fillRect(X(px) - r, Z(pz) - r, r * 2, r * 2);
    }
  };
  for (const s of [-1, 1]) {
    wear(s * (HL - 2.2), 0, 2.2, 3.2, 0.38);
    wear(s * (HL - PITCH.penaltySpot), 0, 1.2, 1.2, 0.25);
    wear(s * (HL - 12), 0, 9, 10, 0.08);
  }
  wear(0, 0, 3, 3, 0.18);

  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 0.14 * S;
  const rect = (x0, z0, x1, z1) => g.strokeRect(X(x0), Z(z0), (x1 - x0) * S, (z1 - z0) * S);
  const arc = (x, z, r, a0, a1) => { g.beginPath(); g.arc(X(x), Z(z), r * S, a0, a1); g.stroke(); };
  const dot = (x, z) => { g.beginPath(); g.arc(X(x), Z(z), 0.2 * S, 0, Math.PI * 2); g.fill(); };

  rect(-HL, -HW, HL, HW);
  g.beginPath(); g.moveTo(X(0), Z(-HW)); g.lineTo(X(0), Z(HW)); g.stroke();
  arc(0, 0, PITCH.centerRadius, 0, Math.PI * 2);
  dot(0, 0);
  for (const s of [-1, 1]) {
    const gx = s * HL;
    rect(Math.min(gx, gx - s * PITCH.boxDepth), -PITCH.boxHalfWidth, Math.max(gx, gx - s * PITCH.boxDepth), PITCH.boxHalfWidth);
    rect(Math.min(gx, gx - s * PITCH.sixDepth), -PITCH.sixHalfWidth, Math.max(gx, gx - s * PITCH.sixDepth), PITCH.sixHalfWidth);
    const px = gx - s * PITCH.penaltySpot;
    dot(px, 0);
    const a = Math.acos((PITCH.boxDepth - PITCH.penaltySpot) / PITCH.centerRadius);
    if (s === 1) arc(px, 0, PITCH.centerRadius, Math.PI - a, Math.PI + a);
    else arc(px, 0, PITCH.centerRadius, -a, a);
    for (const c of [-1, 1]) {
      const start = Math.atan2(-c, -s);
      const a0 = s * c > 0 ? start : start - Math.PI / 2;
      arc(gx, c * HW, 1, a0, a0 + Math.PI / 2);
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  // Standard com rugosidade alta: um brilho leve da grama contra o sol baixo.
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0 });
  // Brilho direcional das faixas: a grama cortada deita para lados alternados,
  // então cada faixa clareia ou escurece conforme o lado de onde se olha (a
  // faixa "vira" quando a câmera passa para o outro lado dela).
  const uSheen = { value: 0.1 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSheen = uSheen;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrassW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGrassW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrassW; uniform float uSheen;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float idx = floor((vGrassW.x + ${HL.toFixed(3)}) / ${sw.toFixed(4)});
          float lean = mod(idx, 2.0) * 2.0 - 1.0;
          vec3 vd = normalize(cameraPosition - vGrassW);
          // Componente da visão ao longo do corte (x), mais forte olhando rasante.
          float k = lean * vd.x * (1.2 - vd.y);
          // Faixas transversais mais fracas (corte cruzado) para quebrar o liso.
          float cross = mod(floor((vGrassW.z + 60.0) / 5.0), 2.0) * 2.0 - 1.0;
          diffuseColor.rgb *= 1.0 + uSheen * (k + 0.18 * cross);
        }`);
  };
  const mesh = tagEnv(new THREE.Mesh(new THREE.PlaneGeometry(W / S, H / S), mat));
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.userData.sheen = uSheen;
  return mesh;
}
