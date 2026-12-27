// Arquibancada: degraus, escadas com borda pintada, túneis de acesso, muros, guarda-corpo e faixas
// das torcidas. Tudo numa malha só, com a cor e a sombra do canto no próprio ponto.
import * as THREE from 'three';
import { STAND, tagEnv } from '../common.js';
import { BLOCOS, LARGURA_ESCADA, TUNEL, acessos, paraMundo, pisoDe } from './lugares.js';

const PISO = 0x858b93, MURO = 0x46556f, DEGRAU = 0xa6abb0, AMARELO = 0xd9b13a, FERRO = 0x9aa3ad, BREU = 0x0b0d10, FUNDO = 0x3b475c;

export function arquibancada() {
  const V = [], N = [], C = [], I = [], c = new THREE.Color(); let b = null, cs = 1, sn = 0;
  // Quatro pontos na medida do bloco: u ao longo, y altura, d para trás. k = claridade de cada ponto.
  const face = (p, n, cor, k = [1, 1, 1, 1]) => {
    const o = V.length / 3; c.setHex(cor);
    // A ordem dos pontos segue a normal, para a face olhar para o lado certo.
    const [a, e, f] = p, ux = e[0] - a[0], uy = e[1] - a[1], uz = e[2] - a[2], vx = f[0] - a[0], vy = f[1] - a[1], vz = f[2] - a[2], vira = -((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2]) < 0;
    p.forEach(([u, y, d], i) => { const [x, z] = paraMundo(b, u, d); V.push(x, y, z); N.push(n[0] * cs - n[2] * sn, n[1], -n[0] * sn - n[2] * cs); C.push(c.r * k[i], c.g * k[i], c.b * k[i]); }); if (vira) I.push(o, o + 2, o + 1, o, o + 3, o + 2); else I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  // Caixa: faces de cima, da frente e dos lados (as outras não aparecem).
  const caixa = (u0, u1, y0, y1, d0, d1, cor, k = 1, lados = true) => {
    face([[u0, y1, d0], [u1, y1, d0], [u1, y1, d1], [u0, y1, d1]], [0, 1, 0], cor, [k, k, k, k]); face([[u0, y0, d0], [u1, y0, d0], [u1, y1, d0], [u0, y1, d0]], [0, 0, -1], cor, [k * 0.7, k * 0.7, k, k]);
    if (lados) { face([[u1, y0, d0], [u1, y0, d1], [u1, y1, d1], [u1, y1, d0]], [1, 0, 0], cor, [k * 0.7, k * 0.7, k, k]); face([[u0, y0, d1], [u0, y0, d0], [u0, y1, d0], [u0, y1, d1]], [-1, 0, 0], cor, [k * 0.7, k * 0.7, k, k]); }
  };
  const faixas = [];
  for (b of BLOCOS) {
    cs = Math.cos(b.ry); sn = Math.sin(b.ry); const h = b.len / 2, D = STAND.rowDepth, S = STAND.rowRise, { escadas, tuneis } = acessos(b), topo = pisoDe(b.rows - 1);
    for (let r = 0; r < b.rows; r++) {
      const y = pisoDe(r), d = r * D; face([[-h, y, d], [h, y, d], [h, y, d + D], [-h, y, d + D]], [0, 1, 0], PISO, [1, 1, 0.62, 0.62]);
      if (r + 1 < b.rows) face([[-h, y, d + D], [h, y, d + D], [h, y + S, d + D], [-h, y + S, d + D]], [0, 0, -1], PISO, [0.5, 0.5, 0.86, 0.86]);
      if (r + 1 < b.rows) for (const u of escadas) {
        const e = LARGURA_ESCADA / 2; if (tuneis.some(([t, q]) => t === u && r >= q - 1 && r < q + TUNEL.rows)) continue;
        caixa(u - e, u + e, y, y + S / 2, d + D * 0.5, d + D, DEGRAU, 0.95); face([[u - e, y + 0.004, d], [u + e, y + 0.004, d], [u + e, y + 0.004, d + D * 0.5], [u - e, y + 0.004, d + D * 0.5]], [0, 1, 0], DEGRAU, [1, 1, 0.8, 0.8]);
        for (const [q, z] of [[y + S / 2, d + D * 0.5], [y, d]]) face([[u - e, q + 0.008, z], [u + e, q + 0.008, z], [u + e, q + 0.008, z + 0.06], [u - e, q + 0.008, z + 0.06]], [0, 1, 0], AMARELO);
      }
    }
    for (const [u, r] of tuneis) { // túnel: boca escura com moldura de concreto e guarda-corpo por cima
      const w = TUNEL.w / 2, y0 = pisoDe(r), y1 = y0 + 2.25, d0 = r * D, d1 = d0 + TUNEL.rows * D; caixa(u - w, u + w, y0, y1, d0 + 0.5, d1, DEGRAU, 0.9);
      face([[u - w + 0.25, y0 + 0.01, d0 + 0.49], [u + w - 0.25, y0 + 0.01, d0 + 0.49], [u + w - 0.25, y1 - 0.25, d0 + 0.49], [u - w + 0.25, y1 - 0.25, d0 + 0.49]], [0, 0, -1], BREU, [1.6, 1.6, 0.5, 0.5]);
      for (const y of [0.45, 0.9]) caixa(u - w, u + w, y1 + y - 0.03, y1 + y + 0.03, d0 + 0.52, d0 + 0.58, FERRO, 1, false); for (let i = 0; i <= 4; i++) caixa(u - w + (i * TUNEL.w) / 4 - 0.025, u - w + (i * TUNEL.w) / 4 + 0.025, y1, y1 + 0.9, d0 + 0.53, d0 + 0.57, FERRO);
    }
    // Muro da frente com pingadeira, guarda-corpo, muro do fundo e fechamento dos lados.
    caixa(-h, h, 0, STAND.baseH, -0.25, 0.05, MURO); caixa(-h, h, STAND.baseH, STAND.baseH + 0.07, -0.3, 0.1, DEGRAU, 0.9);
    for (const y of [0.55, 0.95]) caixa(-h, h, STAND.baseH + y - 0.025, STAND.baseH + y + 0.025, -0.11, -0.06, FERRO, 1, false);
    for (let i = 0, n = Math.round(b.len / 2.2); i <= n; i++) { const u = -h + (i * b.len) / n; caixa(u - 0.025, u + 0.025, STAND.baseH, STAND.baseH + 0.97, -0.12, -0.05, FERRO); }
    const fd = b.rows * D; caixa(-h, h, topo, topo + S + 3, fd, fd + 0.6, FUNDO, 1, false); for (const s of [-1, 1]) face(s > 0 ? [[h, 0, 0], [h, 0, fd], [h, topo, fd], [h, STAND.baseH, 0]] : [[-h, 0, fd], [-h, 0, 0], [-h, STAND.baseH, 0], [-h, topo, fd]], [s, 0, 0], FUNDO);
    if (!b.canto) { const n = b.id[0] === 'g' ? 3 : 5; for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n - 0.5) * (b.len - 14), [x, z] = paraMundo(b, u, -0.262); faixas.push({ x, z, ry: b.ry, u, fan: b.id === 'golE' ? 0 : b.id === 'golD' ? 1 : x < 0 ? 0 : 1 }); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), malha = tagEnv(new THREE.Mesh(g, mat)); malha.name = 'arquibancada';
  const pano = panos(faixas), cam = camarotes(); malha.add(pano.malha, cam); return { malha, mats: [mat, pano.malha.material], pinta: pano.pinta, janelas: cam.material };
}

// Camarotes no alto do muro do fundo: vidro escuro de dia, salas acesas à noite.
function camarotes() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const g = cv.getContext('2d'); let s = 9; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  g.fillStyle = '#10141b'; g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 16; i++) { // cada sala: vidro, luz do teto, gente em contraluz e montantes
    const x = i * 64, q = 0.45 + 0.55 * R(), a = R() < 0.18, d = g.createLinearGradient(0, 14, 0, 112); d.addColorStop(0, a ? '#1a2028' : `rgb(${255 * q},${222 * q},${170 * q})`); d.addColorStop(1, a ? '#141920' : `rgb(${120 * q},${92 * q},${62 * q})`); g.fillStyle = d; g.fillRect(x + 3, 14, 58, 98);
    g.fillStyle = 'rgba(12,12,16,.88)'; for (let k = 0; k < 4; k++) if (R() < 0.75) { const u = x + 10 + k * 14 + R() * 5, h = 40 + R() * 16; g.beginPath(); g.ellipse(u, 112 - h, 4, 5, 0, 0, 7); g.fill(); g.fillRect(u - 6, 112 - h + 6, 12, h); }
    g.fillStyle = '#c9ced6'; g.fillRect(x, 8, 3, 112);
  }
  g.fillStyle = '#c9ced6'; g.fillRect(0, 8, 1024, 5); g.fillRect(0, 113, 1024, 6);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; const V = [], N = [], U = [], I = [];
  for (const b of BLOCOS) {
    const topo = pisoDe(b.rows - 1) + 0.9, d = b.rows * STAND.rowDepth - 0.03, h = b.canto ? b.len / 2 : b.len / 2 - 0.5, o = V.length / 3, n = Math.round((2 * h) / 25.6);
    [[-h, 0], [h, 0], [h, 1], [-h, 1]].forEach(([u, y]) => { const [x, z] = paraMundo(b, u, d); V.push(x, topo + y * 2.2, z); N.push(Math.sin(b.ry), 0, Math.cos(b.ry)); U.push(u < 0 ? 0 : n, y); }); I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); m.setIndex(I);
  const c = tagEnv(new THREE.Mesh(m, new THREE.MeshLambertMaterial({ color: 0x3c444f, map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.2, side: THREE.DoubleSide }))); c.name = 'camarotes'; return c;
}

// Faixas de pano no muro, com frases inventadas nas cores de cada torcida.
const FRASES = ['DAQUI NINGUÉM ARREDA', 'A ARQUIBANCADA JOGA JUNTO', 'ATÉ O APITO FINAL', 'NOSSA CASA', 'CANTA ALTO', 'RAÇA E FESTA', 'SÓ SAI QUEM GANHAR', 'JUNTO NA CHUVA', 'BATE O BUMBO', 'GENTE DA GENTE', 'HOJE TEM', 'NA PONTA DO PÉ'];
function panos(F) {
  const L = 1024, H = 96, por = Math.ceil(F.length / 2), cv = document.createElement('canvas'); cv.width = L * 2; cv.height = H * por; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const V = [], N = [], U = [], I = [], W = 9.6, A = 0.9;
  F.forEach((f, i) => { const o = V.length / 3, c = Math.cos(f.ry), s = Math.sin(f.ry), cx = i % 2, cy = Math.floor(i / 2); for (const [a, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { V.push(f.x + (a * W * c) / 2, 0.42 + y * A, f.z - (a * W * s) / 2); N.push(s, 0, c); U.push((cx + (a + 1) / 2) / 2, 1 - (cy + 1 - y) / por); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const malha = tagEnv(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }))), css = (h) => '#' + h.toString(16).padStart(6, '0'), luz = (h) => ((h >> 16) & 255) * 0.3 + ((h >> 8) & 255) * 0.59 + (h & 255) * 0.11;
  const pinta = (a, b) => { // [cor principal, segunda cor] de cada torcida
    const q = cv.getContext('2d'); q.textAlign = 'center'; q.textBaseline = 'middle';
    F.forEach((f, i) => {
      let [c1, c2] = f.fan ? b : a; if (Math.abs(luz(c1) - luz(c2)) < 70) c2 = luz(c1) > 128 ? 0x14171c : 0xf4f4f0; if (i % 3 === 1) [c1, c2] = [c2, c1];
      const x = (i % 2) * L, y = Math.floor(i / 2) * H; q.fillStyle = css(c1); q.fillRect(x, y, L, H); q.fillStyle = css(c2); q.fillRect(x, y + 5, L, 4); q.fillRect(x, y + H - 9, L, 4); q.font = '900 58px "Arial Narrow", "Segoe UI", sans-serif'; q.fillText(FRASES[i % 11], x + L / 2, y + H / 2 + 3, L - 60);
      const d = q.createLinearGradient(x, 0, x + L, 0); for (let k = 0; k <= 12; k++) d.addColorStop(k / 12, `rgba(0,0,0,${k % 2 ? 0.16 : 0})`); q.fillStyle = d; q.fillRect(x, y, L, H); // ondas do pano preso
    }); t.needsUpdate = true;
  };
  return { malha, pinta };
}
