// A laje da pensão à noite: piso de cimento com a roda riscada a giz, mureta de tijolo com o recorde
// escrito, caixa-d'água, varal, caixa de som, cordão de lâmpadas; em volta, os telhados dos vizinhos e
// o morro aceso. Só desenho: quem conta os toques é roda.js.
//
//   const L = new Laje(mundo, { recorde, dono, camisa: [cor, cor2] });
//   L.acende(n)      n lâmpadas do cordão acesas (de L.total); cada uma estala ao acender
//   L.vizinhos(k)    k telhados com a luz acesa e gente olhando (0 a 3); os outros ficam vazios
//   L.update(dt, { batida, forca })   forca: quanto a música pulsa nas luzes · L.aplaude(s)
//   L.escreve(recorde, dono)          o giz da mureta
import * as THREE from 'three';
import { rng } from '../../render/env/common.js';
import { Crowd } from '../../render/env/torcida/index.js';
import { cadeira, ruido } from '../coisas.js';
import { Monta, letra, materiais, pintada, veste } from '../monta.js';
import { MURO } from './roda.js';

const lim = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;
const PAPEL = '#f3efe2', TINTA = '#15181c', GIZ = 'rgba(240,238,226,.86)';
const X0 = -6.6, X1 = 7.4, Z1 = 4.8, ALTO = 0.95; // a laje, da mureta (z = MURO) para cá, e a altura da mureta
const ACESA = new THREE.Color(7.5, 4.7, 1.9), FOSCA = new THREE.Color(1.9, 1.15, 0.42), APAGADA = new THREE.Color(0x3b352b), RODA = [0.28, 0.08, 2.15]; // centro e raio do giz
// Telhados vizinhos: centro, largura, fundo e a altura do piso. A gente fica na beira virada para cá.
const EM_PE = 1.4, CAMISAS = [0xc9c4b6, 0x8c5a46, 0x4d6a7c, 0x9a4038, 0x5a6b4c, 0xb8975a, 0x3a4152, 0xa9788a, 0x6f7f8f, 0xd2b8a0], NOITE = new THREE.Color(0x5d6a86); // com esse ânimo a torcida fica de pé
const VIZINHOS = [[-3.9, -10.2, 6.4, 5, 0.05], [4.1, -11.4, 7, 5.4, 0.85], [0.3, -18.6, 8, 5, 3.1]];

export class Laje {
  constructor(mundo, { recorde = 'A BATER', dono = '', camisa = [0x17a05a, 0xf4d21f] } = {}) {
    Object.assign(this, { mundo, cena: mundo.cena, mats: materiais(), t: 0, tempo: { value: 0 }, acesas: 0, telhados: [] });
    this.piso(); this.mureta(recorde, dono); this.escada(); this.tralha(); this.som(); this.cordao(); this.varal(camisa); VIZINHOS.forEach((v, i) => this.telhado(v, i)); this.morro(); this.lua();
  }
  poe(m) { const g = veste(m.geometrias(), this.mats); this.cena.add(g); return g; }
  placa(t, w, h, [x, y, z], { ry = 0, rx = 0, rz = 0, luz = 0, corta = false } = {}) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, transparent: corta, ...(luz ? { emissive: 0xffffff, emissiveMap: t, emissiveIntensity: luz } : {}) })); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.receiveShadow = true; this.cena.add(m); return m;
  }

  // ---------- a laje ----------

  // Cimento desempenado à mão: placas, manchas de chuva, remendos, e a roda a giz com o "é aqui".
  piso() {
    const W = X1 - X0, D = Z1 - MURO, K = 146, R = rng(5), f = ruido(21), X = (x) => (x - X0) * K, Y = (z) => (z - MURO) * K;
    const t = pintada(Math.round(W * K), Math.round(D * K), (g, w, h) => {
      const q = 4, d = g.createImageData(Math.ceil(w / q), Math.ceil(h / q)), a = document.createElement('canvas'); a.width = d.width; a.height = d.height;
      for (let j = 0; j < d.height; j++) for (let i = 0; i < d.width; i++) { const x = (i * q) / K, z = (j * q) / K, v = 118 + 34 * (f(x * 0.55, z * 0.55) - 0.5) + 26 * (f(x * 2.3 + 9, z * 2.3) - 0.5) + 16 * (f(x * 9, z * 9 + 5) - 0.5) + (R() - 0.5) * 9, k = (j * d.width + i) * 4; d.data[k] = v * 1.03; d.data[k + 1] = v * 0.985; d.data[k + 2] = v * 0.92; d.data[k + 3] = 255; }
      a.getContext('2d').putImageData(d, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, w, h);
      for (let i = 0; i < 9000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,250,238,.10)' : 'rgba(30,26,22,.16)'; g.fillRect(R() * w, R() * h, 1 + R() * 2.4, 1 + R() * 2.4); }
      // Juntas, remendos mais claros e rachaduras finas.
      for (const [x, z, a1, b] of [[-3.1, -1.7, 1.1, 0.8], [3.5, 1.9, 1.5, 0.9], [0.2, 3.2, 0.8, 1.2]]) { g.save(); g.translate(X(x), Y(z)); g.rotate((R() - 0.5) * 0.3); g.fillStyle = 'rgba(196,190,176,.20)'; g.fillRect(0, 0, a1 * K, b * K); g.strokeStyle = 'rgba(30,26,22,.3)'; g.lineWidth = 2; g.strokeRect(0, 0, a1 * K, b * K); g.restore(); }
      g.strokeStyle = 'rgba(26,23,20,.62)'; g.lineWidth = 0.022 * K; for (let x = X0 + 2.33; x < X1; x += 2.33) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), h); g.stroke(); } for (const z of [-0.4, 2.2]) { g.beginPath(); g.moveTo(0, Y(z)); g.lineTo(w, Y(z)); g.stroke(); }
      for (let i = 0; i < 7; i++) { let x = R() * w, y = R() * h, r = R() * 6.28; g.strokeStyle = 'rgba(24,20,18,.5)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { r += (R() - 0.5) * 0.9; x += Math.cos(r) * 16; y += Math.sin(r) * 16; g.lineTo(x, y); } g.stroke(); }
      // A luz das lâmpadas cai no meio; as beiras ficam na sombra. Pé da mureta encardido.
      const o = g.createRadialGradient(X(0.2), Y(-0.2), 1.6 * K, X(0.2), Y(-0.2), 6.4 * K); o.addColorStop(0, 'rgba(14,16,30,0)'); o.addColorStop(1, 'rgba(14,16,30,.74)'); g.fillStyle = o; g.fillRect(0, 0, w, h);
      const s = g.createLinearGradient(0, 0, 0, 0.7 * K); s.addColorStop(0, 'rgba(22,19,17,.6)'); s.addColorStop(1, 'rgba(22,19,17,0)'); g.fillStyle = s; g.fillRect(0, 0, w, 0.7 * K);
      // Giz: risca falhada, por cima do grão.
      const risca = (n, larg, pt) => { for (let k = 0; k < 3; k++) { g.strokeStyle = GIZ; g.globalAlpha = 0.34; g.lineWidth = larg * K * (1 - k * 0.24); g.setLineDash([18 + k * 13, 3 + k * 5, 7, 4]); g.beginPath(); for (let i = 0; i <= n; i++) g.lineTo(...pt(i / n, k)); g.stroke(); } g.setLineDash([]); g.globalAlpha = 1; };
      const [cx, cz, r0] = RODA; risca(120, 0.045, (u, k) => { const q = u * 6.35 + 0.4, r = r0 * (1 + 0.012 * Math.sin(q * 3 + k)); return [X(cx + Math.cos(q) * r), Y(cz + Math.sin(q) * r)]; });
      // Amarelinha das meninas do terceiro andar, já meio apagada.
      g.save(); g.translate(X(4.35), Y(3.9)); g.rotate(-0.16); g.globalAlpha = 0.6; g.strokeStyle = GIZ; g.lineWidth = 5; [[0, 0], [0, 1], [-0.5, 2], [0.5, 2], [0, 3], [-0.5, 4], [0.5, 4]].forEach(([a1, b], i) => { g.strokeRect((a1 - 0.5) * 0.42 * K, -b * 0.42 * K, 0.42 * K, 0.42 * K); letra(g, String(i + 1), a1 * 0.42 * K, (0.5 - b) * 0.42 * K, 50, 0.3 * K, GIZ); }); g.restore();
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.88, envMapIntensity: 0.5 })); m.position.set((X0 + X1) / 2, 0, (MURO + Z1) / 2); m.receiveShadow = true; this.cena.add(m);
  }

  // O recorde, a giz, no reboco: um desenho à parte, para ser reescrito.
  escreve(recorde, dono) {
    const g = this.quadro.image.getContext('2d'), w = 780, h = 285; g.clearRect(0, 0, w, h); g.globalAlpha = 0.9; letra(g, 'RECORDE DA LAJE', w / 2, h * 0.2, 750, h * 0.17, '#ece8d8'); letra(g, String(recorde), w / 2, h * 0.52, 760, h * 0.42, '#ffffff'); if (dono) letra(g, dono, w / 2, h * 0.83, 750, h * 0.16, '#ffd86b'); g.globalAlpha = 1; this.quadro.needsUpdate = true;
  }
  // Tijolo baiano aparente, com o reboco que acabou no meio.
  mureta(recorde, dono) {
    const W = X1 - X0, K = 300, H = Math.round(ALTO * K), col = 0.295, lin = ALTO / 5, X = (x) => (x - X0) * K;
    const parede = (g, w, h, rel) => {
      g.fillStyle = rel ? '#555' : '#8b8378'; g.fillRect(0, 0, w, h); const r = rng(3);
      for (let j = 0; j < 5; j++) for (let i = -1; i * col < W; i++) {
        const x = (i + (j % 2) / 2) * col * K, y = j * lin * K, e = 0.013 * K, bw = col * K - e, bh = lin * K - e, v = 0.82 + r() * 0.34; g.fillStyle = rel ? '#b8b8b8' : `rgb(${160 * v},${96 * v},${70 * v})`; g.fillRect(x + e / 2, y + e / 2, bw, bh);
        for (let k = 1; k < 7; k++) { g.fillStyle = rel ? '#8a8a8a' : 'rgba(60,24,12,.24)'; g.fillRect(x + e / 2, y + e / 2 + (k * bh) / 7, bw, 1.6); } if (!rel && r() < 0.4) { g.fillStyle = 'rgba(150,140,128,.4)'; g.beginPath(); g.ellipse(x + r() * bw, y + r() * bh, 10 + r() * 26, 5 + r() * 12, r(), 0, 7); g.fill(); }
      }
      // Reboco: dois trechos de beira irregular.
      for (const [a, b] of [[-2.1, 1.0], [4.7, X1]]) { const p = rng(12); g.beginPath(); for (let k = 0; k <= 34; k++) g.lineTo(X(mix(a, b, k / 34)), (0.02 + 0.03 * p()) * h); g.lineTo(X(b) + (p() - 0.5) * 60, h * 0.5); g.lineTo(X(b) + (p() - 0.5) * 50, h); g.lineTo(X(a) + 30 * p(), h); for (let k = 8; k > 0; k--) g.lineTo(X(a) + (p() - 0.4) * 64, (h * k) / 9); g.closePath(); g.fillStyle = rel ? '#e2e2e2' : '#a49c8e'; g.fill(); if (!rel) { g.save(); g.clip(); for (let i = 0; i < 260; i++) { g.fillStyle = p() < 0.5 ? 'rgba(255,250,236,.07)' : 'rgba(40,32,26,.09)'; g.beginPath(); g.ellipse(X(mix(a, b, p())), p() * h, 14 + p() * 46, 6 + p() * 18, p() * 3, 0, 7); g.fill(); } g.restore(); } }
      if (rel) return; const s = g.createLinearGradient(0, h * 0.5, 0, h); s.addColorStop(0, 'rgba(26,20,16,0)'); s.addColorStop(1, 'rgba(26,20,16,.55)'); g.fillStyle = s; g.fillRect(0, h * 0.5, w, h / 2);
    };
    const t = pintada(Math.round(W * K), H, (g, w, h) => parede(g, w, h, false)), b = pintada(Math.round(W * 150), Math.round(ALTO * 150), (g, w, h) => { g.scale(0.5, 0.5); parede(g, w * 2, h * 2, true); }, { cor: false });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(W, ALTO), new THREE.MeshStandardMaterial({ map: t, bumpMap: b, bumpScale: 2.2, roughness: 0.94, envMapIntensity: 0.5 })); q.position.set((X0 + X1) / 2, ALTO / 2, MURO); q.receiveShadow = true; this.cena.add(q);
    this.quadro = pintada(780, 285, () => {}); this.escreve(recorde, dono); this.placa(this.quadro, 2.6, ALTO, [-0.6, ALTO / 2, MURO + 0.004], { corta: true });
    const m = new Monta(); m.tinta(0x8f887b, 'fosco').caixa(W + 0.1, 0.07, 0.22, (X0 + X1) / 2, ALTO + 0.03, MURO - 0.08, { r: 0.015 }); m.tinta(0x6b3a26, 'fosco').caixa(W, ALTO, 0.12, (X0 + X1) / 2, ALTO / 2, MURO - 0.075);
    // Espera de ferro das colunas do andar que vem, com garrafa na ponta.
    for (const x of [-2.35, 2.15, 5.1]) { m.tinta(0x9a9284, 'fosco').caixa(0.22, 1.22, 0.24, x, 0.61, MURO - 0.05, { r: 0.012 }); m.tinta(0x6a3f2c, 'metal'); [[-0.07, -0.07], [0.07, -0.07], [0.07, 0.07], [-0.07, 0.07]].forEach(([a, c], k) => { const h = 1.5 + 0.13 * ((k * 7 + x * 3) % 1.3), inc = 0.03 * (k - 1.5); m.tubo([[x + a, 1.2, MURO - 0.05 + c], [x + a + inc, h, MURO - 0.05 + c]], 0.009, { lados: 5 }); }); }
    for (const [x, y, cor] of [[-2.42, 1.42, 0x49b276], [2.08, 1.4, 0x49b276], [2.22, 1.5, 0xd8e8ea], [5.03, 1.41, 0x49b276]]) m.em(x, y, MURO - 0.12, () => m.tinta(cor, 'vidro').torno([[0.013, 0], [0.015, 0.03], [0.044, 0.09], [0.046, 0.24], [0.04, 0.27], [0, 0.272]], { lados: 12 }));
    // Dois copos esquecidos em cima.
    for (const [x, cor] of [[1.32, 0xf0962e], [1.45, 0xd84a5a]]) m.em(x, ALTO + 0.066, MURO - 0.06, () => m.tinta(cor, 'plastico').torno([[0, 0], [0.032, 0], [0.04, 0.12], [0.035, 0.12], [0.03, 0.09], [0, 0.09]], { lados: 14 }));
    this.poe(m);
  }

  // A casinha da escada, com a luz do corredor na porta e a caixa-d'água em cima.
  escada() {
    const m = new Monta(), x0 = -6.4, x1 = -3.55, z0 = MURO - 0.1, z1 = -1.1, h = 2.42, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const t = pintada(1024, 860, (g, w, a) => { const R = rng(17); g.fillStyle = '#7e9aa0'; g.fillRect(0, 0, w, a); for (let i = 0; i < 420; i++) { g.fillStyle = R() < 0.5 ? 'rgba(235,240,236,.06)' : 'rgba(26,30,34,.08)'; g.beginPath(); g.ellipse(R() * w, R() * a, 20 + R() * 90, 10 + R() * 40, R() * 3, 0, 7); g.fill(); } for (let i = 0; i < 26; i++) { const x = R() * w, l = 60 + R() * 260, q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, 'rgba(24,24,26,.34)'); q.addColorStop(1, 'rgba(24,24,26,0)'); g.fillStyle = q; g.fillRect(x, 0, 6 + R() * 18, l); }
      // Descascado que mostra a cor de antes, e o barrado no pé.
      for (const [x, y, r] of [[220, 560, 90], [820, 300, 60], [700, 690, 110]]) { g.fillStyle = '#b98f5e'; g.beginPath(); for (let k = 0; k < 16; k++) { const q = (k / 16) * 6.283, d = r * (0.6 + 0.5 * R()); g.lineTo(x + Math.cos(q) * d * 1.3, y + Math.sin(q) * d); } g.fill(); } g.fillStyle = 'rgba(38,52,58,.9)'; g.fillRect(0, a * 0.72, w, a * 0.28); letra(g, 'PENSÃO DA DONA MARLENE', w / 2, a * 0.18, 700, 58, 'rgba(243,239,226,.9)'); letra(g, 'ÚLTIMO ANDAR: SÓ ESTENDER ROUPA', w / 2, a * 0.27, 700, 34, 'rgba(243,239,226,.72)'); });
    const f = this.placa(t, x1 - x0, h, [cx, h / 2, z1 + 0.004]); f.castShadow = false; m.tinta(0x6d868c, 'fosco').caixa(x1 - x0, h, z1 - z0, cx, h / 2, cz); m.tinta(0x8f887b, 'fosco').caixa(x1 - x0 + 0.3, 0.13, z1 - z0 + 0.3, cx, h + 0.06, cz, { r: 0.02 });
    // Porta do lado da roda: vão aceso, batente e a folha de ferro aberta.
    m.tinta(new THREE.Color(1.15, 0.8, 0.42), 'luz').caixa(0.02, 1.98, 0.8, x1 + 0.006, 0.99, -2.05); m.tinta(0x2b3136, 'fosco'); for (const z of [-2.48, -1.62]) m.caixa(0.09, 2.06, 0.07, x1 + 0.03, 1.03, z); m.caixa(0.09, 0.07, 0.93, x1 + 0.03, 2.04, -2.05); m.tinta(0x3f5a4a, 'pintura').caixa(0.8, 1.96, 0.035, x1 + 0.42, 0.99, -2.5);
    for (let i = 0; i < 4; i++) m.tinta(new THREE.Color(0.86 - i * 0.18, 0.58 - i * 0.12, 0.3 - i * 0.065), 'luz').caixa(0.012, 0.16, 0.78, x1 + 0.018, 0.08 + i * 0.2, -2.05);
    // Caixa-d'água azul, com tampa, cano e a escada de ferro.
    const wx = -4.75, wz = -2.1, y = h + 0.13; m.tinta(0x2f6fb5, 'plastico'); m.em(wx, y, wz, () => { m.torno([[0, 0.02], [0.56, 0.02], [0.6, 0.06], [0.7, 0.72], [0.74, 0.74], [0.74, 0.8], [0, 0.8]], { lados: 36, vinco: 30 }); for (const q of [0.2, 0.4, 0.58]) m.torno([[0.6 + q * 0.13, q - 0.025], [0.625 + q * 0.13, q], [0.6 + q * 0.13, q + 0.025]], { lados: 36, vinco: 60, fechada: false }); m.tinta(0x3f84cc, 'plastico').torno([[0.78, 0.76], [0.78, 0.83], [0.5, 0.92], [0.18, 0.95], [0, 0.95]], { lados: 36, vinco: 30, fechada: false }); });
    m.tinta(0xd9dbd6, 'plastico').tubo([[wx + 0.6, y + 0.12, wz + 0.2], [wx + 0.95, y + 0.12, wz + 0.3], [x1 + 0.03, y + 0.1, wz + 0.4], [x1 + 0.045, 0.4, wz + 0.42]], 0.022, { lados: 8 }); m.tinta(0xb9bdbf, 'metal'); for (const z of [-1.5, -1.16]) m.tubo([[x1 + 0.62, 0, z], [x1 + 0.08, 2.85, z]], 0.018, { lados: 6 }); for (let i = 0; i < 9; i++) { const u = 0.1 + i * 0.1; m.tubo([[x1 + 0.62 - 0.54 * u, 2.85 * u, -1.5], [x1 + 0.62 - 0.54 * u, 2.85 * u, -1.16]], 0.013, { lados: 5 }); }
    // Antena de peixe e a parabólica que não pega nada.
    m.tubo([[-5.9, h, -2.7], [-5.9, h + 1.7, -2.7]], 0.02, { lados: 6 }); for (let i = 0; i < 7; i++) m.tubo([[-5.9 - 0.36 + i * 0.03, h + 1.6, -3.1 + i * 0.13], [-5.9 + 0.36 - i * 0.03, h + 1.6, -3.1 + i * 0.13]], 0.007, { lados: 4 }); m.tubo([[-5.9, h + 1.6, -3.14], [-5.9, h + 1.6, -2.28]], 0.009, { lados: 4 });
    m.em(-3.85, h + 0.34, -2.72, () => { m.tinta(0xc9ccc9, 'fosco').torno([[0, 0], [0.16, 0.02], [0.3, 0.075], [0.36, 0.12], [0.35, 0.135], [0.29, 0.09], [0.15, 0.035], [0, 0.015]], { lados: 28, fechada: false }); m.tinta(0x8b8f90, 'metal').tubo([[0, 0.02, 0], [0, 0.34, 0]], 0.012, { lados: 5 }); m.caixa(0.06, 0.06, 0.06, 0, 0.36, 0); }, { rx: 0.75, ry: 0.5 }); this.poe(m);
  }

  // Cadeiras, isopor do suco, vaso de planta e a bola murcha que ninguém jogou fora.
  tralha() {
    const m = new Monta(); for (const [x, z, ry, cor] of [[-2.75, -1.95, -0.75, 0xf2f1ea], [2.75, -2.1, -1.95, 0xd8412f], [5.35, 0.4, -2.9, 0xf2f1ea]]) m.em(x, 0, z, () => cadeira(m, cor), { ry });
    m.em(1.45, 0, -2.42, () => { m.tinta(0xeef0ee, 'plastico').caixa(0.66, 0.38, 0.42, 0, 0.21, 0, { r: 0.03 }); m.tinta(0x2f6fb5, 'plastico').caixa(0.7, 0.08, 0.46, 0, 0.44, 0, { r: 0.025 }); m.tinta(0x15181c, 'plastico').tubo([[-0.2, 0.47, 0], [-0.18, 0.53, 0], [0.18, 0.53, 0], [0.2, 0.47, 0]], 0.012, { lados: 6 }); }, { ry: 0.12 });
    const S = pintada(256, 128, (g) => { g.fillStyle = PAPEL; g.fillRect(0, 0, 256, 128); letra(g, 'SUCO', 128, 48, 230, 74, TINTA); letra(g, 'da casa', 128, 100, 200, 34, '#d8412f'); }); this.placa(S, 0.36, 0.18, [1.45 + 0.026, 0.22, -2.42 + 0.212], { ry: 0.12 });
    // Lata de tinta com manjericão, tijolos que sobraram e um balde.
    m.em(3.32, 0, -2.76, () => { m.tinta(0xb8bcb8, 'metal').torno([[0, 0], [0.14, 0], [0.14, 0.3], [0.125, 0.3], [0.12, 0.27], [0, 0.27]], { lados: 20 }); const R = rng(6); for (let i = 0; i < 34; i++) { const q = R() * 6.283, r = R() * 0.14, a = 0.3 + R() * 0.2; m.tinta([0x3e7a3a, 0x2f6530, 0x55924a][i % 3], 'fosco').caixa(0.09, 0.012, 0.05, Math.cos(q) * r, a, Math.sin(q) * r, { ry: q, rz: (R() - 0.5) * 1.2 }); } });
    m.tinta(0xa9583a, 'fosco'); for (const [x, y, z, ry] of [[-3.05, 0.095, -2.75, 0.1], [-2.98, 0.095, -2.5, -0.2], [-3.02, 0.285, -2.66, 0.5]]) m.caixa(0.29, 0.19, 0.14, x, y, z, { r: 0.008, ry }); this.poe(m);
  }

  // As caixas de som do bairro, com os cones batendo na música e o aviso do dono.
  som() {
    const m = new Monta(), x = 3.95, z = -2.35, ry = -Math.PI / 2 - 0.42; this.cones = []; this.leds = [];
    const face = (w, h, d, y, C) => {
      m.tinta(0x1d2025, 'fosco').caixa(d, h, w, 0, y + h / 2, 0, { r: 0.018 }); m.tinta(0x2b2f36, 'plastico').caixa(0.02, h - 0.05, w - 0.05, d / 2 + 0.004, y + h / 2, 0, { r: 0.008 }); m.tinta(0x9aa0a4, 'metal'); for (const s of [-1, 1]) for (const v of [0.03, h - 0.03]) m.caixa(0.05, 0.05, 0.05, d / 2 - 0.01, y + v, s * (w / 2 - 0.02), { r: 0.012 });
      for (const [cy, r] of C) { m.em(d / 2 + 0.016, y + cy, 0, () => m.tinta(0x9aa0a4, 'metal').torno([[r, 0], [r + 0.016, 0], [r + 0.016, -0.018], [r, -0.018]], { lados: 32 }), { rz: -Math.PI / 2 }); this.cones.push([d / 2 + 0.012, y + cy, r]); }
    };
    m.em(x, 0, z, () => { face(0.68, 0.86, 0.5, 0.06, [[0.33, 0.25], [0.72, 0.075]]); face(0.6, 0.56, 0.44, 0.94, [[0.26, 0.19], [0.47, 0.05]]); m.tinta(0x111316, 'fosco').caixa(0.42, 0.06, 0.6, 0, 0.03, 0); m.tinta(0x15181c, 'plastico').caixa(0.16, 0.012, 0.08, 0.05, 1.507, 0.12, { ry: 0.3 }); m.tinta(new THREE.Color(0.6, 1.6, 2.4), 'luz').caixa(0.14, 0.003, 0.065, 0.05, 1.515, 0.12, { ry: 0.3 }); }, { ry }); this.poe(m);
    const G = this.caixas = new THREE.Group(); G.position.set(x, 0, z); G.rotation.y = ry; this.cena.add(G); const cone = new Monta(); cone.tinta(0x33373d, 'borracha').torno([[1, 0], [0.86, 0.02], [0.8, -0.02], [0.34, -0.2], [0, -0.14]], { lados: 32, fechada: false }); cone.tinta(0x5b6068, 'plastico').torno([[0.34, -0.2], [0.26, -0.08], [0, -0.03]], { lados: 24, fechada: false }); const geos = cone.geometrias();
    this.cones = this.cones.map(([a, b, r]) => { const c = veste(geos, this.mats, { sombra: false }); c.position.set(a, b, 0); c.rotation.z = -Math.PI / 2; c.scale.setScalar(r); G.add(c); return { no: c, x: a, r }; });
    // Barra de luz da caixa: sobe com a música.
    for (let i = 0; i < 9; i++) { const q = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.03), new THREE.MeshBasicMaterial({ color: 0x15181c })); q.position.set(0.234, 1.04, -0.16 + i * 0.04); q.name = 'luz'; G.add(q); this.leds.push(q.material); }
    const a = pintada(512, 300, (g) => { g.fillStyle = PAPEL; g.fillRect(0, 0, 512, 300); g.fillStyle = 'rgba(216,65,47,.8)'; g.fillRect(200, 0, 112, 34); letra(g, 'NÃO MEXER.', 256, 122, 460, 108, TINTA); letra(g, 'ASS.: BINHO', 256, 226, 420, 70, TINTA); }), q = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.2), new THREE.MeshStandardMaterial({ map: a, roughness: 0.9 })); q.position.set(0.272, 0.88, 0.13); q.rotation.set(0, Math.PI / 2, 0.06, 'YXZ'); G.add(q);
  }

  // Dois mastros no fundo, dois na frente (fora do quadro) e as lâmpadas atravessando a laje.
  cordao() {
    const m = new Monta(), P = [[-3.42, 3.05, -2.86], [2.42, 3.25, -2.93], [5.6, 3.12, -2.9], [6.2, 3.3, 3.9], [-5.4, 3.35, 3.9]], L = []; m.tinta(0x54585c, 'metal'); for (const [x, y, z] of P) m.tubo([[x, 0, z], [x + 0.02, y + 0.08, z]], 0.028, { lados: 8 });
    const fio = (a, b, cai) => { const n = 40, pt = (u) => [mix(a[0], b[0], u), mix(a[1], b[1], u) - cai * 4 * u * (1 - u), mix(a[2], b[2], u)], c = Array.from({ length: n + 1 }, (_, i) => pt(i / n)), T = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); m.tinta(0x15181c, 'fosco').tubo(c, 0.007, { lados: 5 }); const k = Math.round(T / 0.44); for (let i = 1; i < k; i++) { const p = pt(i / k); m.tinta(0x15181c, 'fosco').caixa(0.034, 0.06, 0.034, p[0], p[1] - 0.03, p[2]); L.push(p); } };
    fio(P[0], P[1], 0.42); fio(P[1], P[2], 0.26); fio(P[0], P[3], 0.62); fio(P[4], P[2], 0.62); this.poe(m).traverse((o) => { o.castShadow = false; }); // (a sombra dos fios riscava o chão inteiro)
    // Acendem do meio do fundo para fora.
    L.sort((a, b) => Math.hypot(a[0] - 0.5, (a[2] + 2.9) * 1.3) - Math.hypot(b[0] - 0.5, (b[2] + 2.9) * 1.3)); const g = new THREE.SphereGeometry(0.036, 12, 10), B = this.bulbos = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff }), L.length), M = new THREE.Matrix4(); L.forEach(([x, y, z], i) => { B.setMatrixAt(i, M.makeScale(1, 1.25, 1).setPosition(x, y - 0.1, z)); B.setColorAt(i, APAGADA); }); B.name = 'luz'; B.frustumCulled = false; this.cena.add(B); this.brilho = L.map(() => 0); this.total = L.length;
  }
  acende(n) { this.acesas = lim(Math.round(n), 0, this.total); }

  // Roupa no varal, com vento.
  varal(cores) {
    const [c1, c2] = cores.map((h) => `#${new THREE.Color(h).getHexString()}`), a = [5.6, 2.0, -2.86], b = [7.4, 2.05, -0.7], m = new Monta(), ry = -Math.atan2(b[2] - a[2], b[0] - a[0]); m.tinta(0xdadfd8, 'plastico').tubo(Array.from({ length: 13 }, (_, i) => { const u = i / 12; return [mix(a[0], b[0], u), mix(a[1], b[1], u) - 0.4 * u * (1 - u), mix(a[2], b[2], u)]; }), 0.005, { lados: 4 }); m.tinta(0x54585c, 'metal').tubo([[b[0], 0, b[2]], [b[0], 2.1, b[2]]], 0.022, { lados: 6 }); this.poe(m);
    const pano = (w, h, f, u, larg, alto) => {
      const t = pintada(w, h, f), M = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }); M.onBeforeCompile = (s) => { s.uniforms.uT = this.tempo; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', 'vec3 transformed = position; float kv = 1.0 - uv.y, ph = modelMatrix[3].x * 3.1; transformed.z += kv * kv * (0.10 * sin(uT * 1.5 + ph + uv.x * 1.6) + 0.035 * sin(uT * 3.7 + ph * 2.0 + uv.x * 4.0) + 0.05);'); };
      const q = new THREE.Mesh(new THREE.PlaneGeometry(larg, alto, 6, 8).translate(0, -alto / 2, 0), M); q.position.set(mix(a[0], b[0], u), mix(a[1], b[1], u) - 0.4 * u * (1 - u), mix(a[2], b[2], u)); q.rotation.y = ry; q.castShadow = q.receiveShadow = true; this.cena.add(q);
    };
    const camisa = (cor, cor2, num) => (g, w, h) => { g.fillStyle = cor; g.beginPath(); [[0.2, 0.02], [0.4, 0.0], [0.5, 0.05], [0.6, 0], [0.8, 0.02], [1, 0.27], [0.86, 0.36], [0.77, 0.26], [0.77, 1], [0.23, 1], [0.23, 0.26], [0.14, 0.36], [0, 0.27]].forEach(([x, y]) => g.lineTo(x * w, y * h)); g.fill(); g.strokeStyle = cor2; g.lineWidth = w * 0.03; g.beginPath(); g.moveTo(0.4 * w, 0); g.quadraticCurveTo(0.5 * w, 0.12 * h, 0.6 * w, 0); g.stroke(); letra(g, num, w / 2, h * 0.5, w * 0.4, h * 0.36, cor2); };
    pano(256, 256, camisa(c1, c2, '9'), 0.16, 0.62, 0.66); pano(256, 256, camisa(PAPEL, TINTA, '7'), 0.46, 0.6, 0.66); pano(160, 256, (g, w, h) => { g.fillStyle = '#d8412f'; g.fillRect(0, 0, w, h); g.fillStyle = PAPEL; for (let i = 0; i < 6; i++) g.fillRect(0, h * (0.1 + i * 0.16), w, h * 0.06); }, 0.75, 0.45, 0.8);
  }

  // ---------- em volta ----------

  // Um prédio vizinho: parede com janelas, a laje dele, uma lâmpada e gente na beira, tudo apagado até a
  // sequência chegar lá.
  telhado([x, z, w, d, y], i) {
    const m = new Monta(), R = rng(40 + i), cor = [0x4a3a34, 0x3c4650, 0x4d4636][i], z1 = z + d / 2; m.tinta(cor, 'fosco').caixa(w, 14, d, x, y - 7, z); m.tinta(0x55524c, 'fosco').caixa(w + 0.2, 0.1, d + 0.2, x, y - 0.02, z); m.tinta(cor, 'fosco').caixa(w, 0.55, 0.12, x, y + 0.27, z1 - 0.06); for (const s of [-1, 1]) m.caixa(0.12, 0.55, d, x + s * (w / 2 - 0.06), y + 0.27, z);
    m.tinta(0x24507f, 'plastico'); m.em(x + (i % 2 ? -1 : 1) * (w / 2 - 1.1), y, z - d / 2 + 1, () => m.torno([[0, 0.5], [0.5, 0.5], [0.62, 1.15], [0.64, 1.2], [0, 1.26]], { lados: 24 })); m.tinta(0x33373b, 'metal').tubo([[x, y, z - 0.6], [x, y + 2.7, z - 0.6]], 0.03, { lados: 6 }); m.tubo([[x, y + 2.7, z - 0.6], [x, y + 2.75, z + 0.3]], 0.02, { lados: 5 }); this.poe(m);
    const luz = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshBasicMaterial({ color: APAGADA })); luz.position.set(x, y + 2.68, z + 0.3); luz.name = 'luz'; this.cena.add(luz);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, d - 0.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pintada(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,205,130,1)'); q.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); halo.position.set(x, y + 0.05, z); this.cena.add(halo);
    const L = []; for (let k = 0; k < Math.floor(w / 0.62) - 1; k++) for (const f of [0, 1]) if (R() < (f ? 0.42 : 0.86)) L.push({ x: x - w / 2 + 0.75 + k * 0.62 + (R() - 0.5) * 0.2, y, z: z1 - 0.42 - f * 0.7, ry: 0, fan: R() < 0.5 ? 0 : 1, r: 2 + f, org: false, vazio: false });
    const povo = new Crowd(this.cena, this.mundo.renderer, null, L); povo.cadeiras.visible = povo.bandeiras.visible = false; povo.setShade(0.02); povo.uniforms.uExcite.value = EM_PE; povo.tinge(() => CAMISAS[Math.floor(R() * CAMISAS.length)]);
    this.janelas(w, 3.2, cor, i, [x, y - 1.68, z1 + 0.01]); this.telhados.push({ povo, luz, halo, w: 0, alvo: 0 });
  }
  // Parede com janelas, umas acesas: a luz é um desenho à parte.
  janelas(w, h, cor, i, p) {
    const K = 72, f = (acesa) => pintada(Math.round(w * K), Math.round(h * K), (g, W, H) => {
      const R = rng(70 + i); g.fillStyle = acesa ? '#000' : `#${new THREE.Color(cor).multiplyScalar(1.7).getHexString()}`; g.fillRect(0, 0, W, H); for (let k = 0; k < 90; k++) { const a = [R() * W, R() * H, 20 + R() * 90, 8 + R() * 40]; if (!acesa) { g.fillStyle = k % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'; g.fillRect(...a); } }
      for (let x = 0.7; x < w - 1.2; x += 1.5 + R() * 0.9) { const on = R() < 0.55, lw = 0.75 + R() * 0.35, y = 0.75, lh = 1.05, X = x * K, Y = y * K; if (!acesa) { g.fillStyle = '#8f897c'; g.fillRect(X - 5, Y - 5, lw * K + 10, lh * K + 12); g.fillStyle = '#20252c'; g.fillRect(X, Y, lw * K, lh * K); } else if (on) { g.fillStyle = ['#ffcf7a', '#ffdc9a', '#a8d2ff'][Math.floor(R() * 3)]; g.fillRect(X, Y, lw * K, lh * K); g.fillStyle = 'rgba(40,20,10,.55)'; g.fillRect(X, Y, lw * K * 0.34, lh * K); g.fillStyle = '#000'; g.fillRect(X + (lw * K) / 2 - 2, Y, 4, lh * K); } if (on !== acesa && !on) R(); }
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: f(false), emissive: 0xffffff, emissiveMap: f(true), emissiveIntensity: 1.1 })); m.position.set(...p); this.cena.add(m);
  }
  vizinhos(k) { this.telhados.forEach((q, i) => { q.alvo = i < k ? 1 : 0; }); }
  get pronta() { return Promise.all(this.telhados.map((q) => q.povo.pronta)); }

  // Casinhas subindo o morro: quatro paredes desenhadas, um tom para cada uma, umas janelas acesas.
  morro() {
    const R = rng(23), N = 256, pinta = (acesa) => pintada(N * 4, N, (g, w, h) => {
      const r = rng(61); g.fillStyle = acesa ? '#000' : '#cfc9bd'; g.fillRect(0, 0, w, h);
      for (let v = 0; v < 4; v++) { const x0 = v * N; if (!acesa) { for (let i = 0; i < 60; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.09)'; g.fillRect(x0 + r() * N, r() * N, 10 + r() * 60, 4 + r() * 30); } if (v % 2) for (let j = 0; j < 16; j++) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x0, j * 16, N, 2); } } else for (let i = 0; i < 60; i++) { r(); r(); r(); r(); }
        const J = [[[30, 60, 58, 62], [150, 60, 70, 62]], [[40, 50, 80, 70], [168, 90, 50, 166]], [[28, 70, 60, 54], [106, 70, 46, 54], [176, 70, 54, 54]], [[96, 40, 80, 80], [30, 160, 60, 50]]][v];
        J.forEach(([a, b, c, d], k) => { const on = (v * 3 + k * 2) % 5 < 3; if (acesa) { if (!on) return; g.fillStyle = ['#ffcf7a', '#ffe2a8', '#9fd0ff', '#ffb45e'][(v + k) % 4]; g.fillRect(x0 + a, b, c, d); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x0 + a + c / 2 - 2, b, 4, d); g.fillRect(x0 + a, b + d * 0.45, c, 4); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x0 + a, b, c * 0.3, d); } else { g.fillStyle = '#6d685f'; g.fillRect(x0 + a - 5, b - 5, c + 10, d + 10); g.fillStyle = '#2b2f36'; g.fillRect(x0 + a, b, c, d); } }); }
    });
    const cor = pinta(false), luz = pinta(true), tons = [0xb5623c, 0xa9583a, 0x9b9890, 0xc9b48f, 0x6f93a5, 0xc98d7a, 0x7f9b78, 0xd9cfc0], chao = (x, z) => { const u = lim((16 - x) / 44, 0, 1); return -7 + (-z - 22) * (0.17 + 0.34 * u * u * (3 - 2 * u)) + 2.4 * Math.sin(x * 0.11 + z * 0.05); }, q = new THREE.Quaternion(), e = new THREE.Euler(), M = new THREE.Matrix4(), c = new THREE.Color(), L = [[], [], [], [], []];
    for (let f = 0; f < 15; f++) { const z = -26 - f * 4.3, passo = 5.2 + f * 0.1; for (let x = -34 - f * 3.6; x < 36 + f * 3.6; x += passo * (0.8 + R() * 0.42)) { const zz = z + (R() - 0.5) * 2.6, w = 4 + R() * 2.2, h = 3.4 + R() * 3.6, y = chao(x, zz); L[Math.floor(R() * 5)].push([x, y, zz, w, h, 4.2 + R() * 1.6, (R() - 0.5) * 0.36, tons[Math.floor(R() * 8)], 0.4 + R() * 0.26]); } }
    // As quatro primeiras têm janela acesa; a quinta é a que já foi dormir.
    L.forEach((l, v) => { const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), U = g.attributes.uv, k = v % 4; for (let i = 0; i < U.count; i++) { const face = Math.floor(i / 4); if (face === 2 || face === 3) U.setXY(i, (k + 0.01) / 4, 0.99); else U.setXY(i, (k + 0.004 + U.getX(i) * 0.992) / 4, U.getY(i)); } const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ map: cor, ...(v < 4 ? { emissive: 0xffffff, emissiveMap: luz, emissiveIntensity: 1.5 } : {}) }), l.length); l.forEach(([x, y, z, w, h, d, ry, tom, claro], i) => { m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y - 2, z), q.setFromEuler(e.set(0, ry, 0)), new THREE.Vector3(w, h + 2, d))); m.setColorAt(i, c.set(tom).lerp(NOITE, 0.5).multiplyScalar(claro)); }); m.frustumCulled = false; m.receiveShadow = false; this.cena.add(m); });
    // O chão do morro, só para não ver o céu entre as casas, e os postes.
    const g = new THREE.PlaneGeometry(190, 74, 38, 14).rotateX(-Math.PI / 2).translate(0, 0, -59), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, chao(P.getX(i), P.getZ(i)) - 0.6); g.computeVertexNormals(); this.cena.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x11140f })));
    const n = 70, B = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.1, 1.2) }), n); for (let i = 0; i < n; i++) { const z = -25 - R() * 58, x = (R() - 0.5) * (70 + -z * 1.2); B.setMatrixAt(i, M.makeTranslation(x, chao(x, z) + 6.4 + R() * 1.4, z)); } B.frustumCulled = false; B.name = 'luz'; this.cena.add(B);
  }
  lua() { const t = pintada(256, 256, (g) => { const q = g.createRadialGradient(128, 128, 40, 128, 128, 128); q.addColorStop(0, 'rgba(214,224,255,.55)'); q.addColorStop(0.35, 'rgba(180,196,240,.16)'); q.addColorStop(1, 'rgba(160,180,230,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); g.fillStyle = '#f6f3e6'; g.beginPath(); g.arc(128, 128, 42, 0, 7); g.fill(); g.fillStyle = 'rgba(190,190,186,.45)'; for (const [x, y, r] of [[116, 114, 11], [140, 132, 14], [124, 146, 8], [146, 110, 6]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }), m = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, depthWrite: false })); m.material.color.setScalar(1.5); m.position.set(46, 41, -200); m.lookAt(0, 2, 6); m.renderOrder = 1001; this.cena.add(m); }

  // ---------- por quadro ----------

  aplaude(s = 3) { for (const q of this.telhados) if (q.alvo) q.povo.jump = [s, s]; }
  update(dt, { batida = 0, forca = 0 } = {}) {
    this.t += dt; this.tempo.value += dt; const c = this.cor || (this.cor = new THREE.Color()), pulsa = Math.exp(-6 * (((batida % 1) + 1) % 1)) * forca, B = this.bulbos, luz = this.mundo.q === 'low' ? FOSCA : ACESA; // sem o brilho em volta, a lâmpada forte sairia branca
    // Cada lâmpada estala ao acender e assenta; com a música, todas respiram.
    this.brilho.forEach((b, i) => { const alvo = i < this.acesas ? 1 : 0; if (alvo && b < 0.05) b = 2.4; b += (alvo - b) * Math.min(1, dt * (b > 1 ? 4 : 7)); this.brilho[i] = b; B.setColorAt(i, c.copy(APAGADA).lerp(luz, Math.min(1, b)).multiplyScalar(b > 1 ? b : 1 + 0.32 * pulsa)); }); B.instanceColor.needsUpdate = true;
    for (const q of this.cones) q.no.position.x = q.x + 0.09 * q.r * pulsa;
    const n = Math.round(9 * lim(0.45 * forca + 0.6 * pulsa, 0, 1)); this.leds.forEach((m, i) => { if (i < n) m.color.setRGB(...(i > 6 ? [5, 0.8, 0.4] : i > 4 ? [4.4, 3, 0.4] : [0.5, 4.2, 1.2])); else m.color.setHex(0x15181c); });
    for (const q of this.telhados) { q.w += (q.alvo - q.w) * Math.min(1, dt * 2.6); q.luz.material.color.copy(APAGADA).lerp(luz, q.w); q.halo.material.opacity = 0.42 * q.w; q.povo.figuras.visible = q.w > 0.01; q.povo.setShade(0.03 + 0.5 * q.w); q.povo.update(dt, EM_PE); }
  }
}
