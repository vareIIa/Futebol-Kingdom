// A rua da autoescola, de manhã: asfalto remendado, calçada, casas e comércio, árvores, postes com
// fiação, bandeirinhas, os cavaletes que fecham o trecho da prova e a vaga entre quatro cones.
// Só desenho: o que conta para o jogo está em prova.js.
//
//   const r = new Rua(mundo);
//   r.cones(prova.cones) · r.update(dt)
//
// As fachadas de cada lado são um desenho só, em metros (elevacao()); o que salta da parede é uma
// caixa com o pedaço do desenho que cai em cima dela (relevo()).
import * as THREE from 'three';
import { rng } from '../../render/env/common.js';
import { arvores, cadeira, granito, ruido } from '../coisas.js';
import { Monta, letra, materiais, pintada, veste } from '../monta.js';
import { RUA, VAGA } from './prova.js';

const lim = (v, a, b) => (v < a ? a : v > b ? b : v), hex = (h) => new THREE.Color(h);
const PAPEL = '#f3efe2', TINTA = '#15181c', VIVO = '#d8412f', MOSTARDA = '#f2b61c', AZUL = '#1f4f9c';
const X0 = -18, X1 = 30, MURO = 6.2, ALTO = 0.15; // trecho com fachada, onde ela começa e a altura da calçada
export const CADEIRA = [4.3, 5.0, 0.35, ALTO];    // da senhora que veio assistir: x, z, quanto vira para a vaga e o chão dela

// ---------- fachadas ----------

// Pincel em metros sobre a elevação de um lado da rua. dir: 1 à direita (quem olha vê x maior à
// esquerda), −1 do outro lado.
function pincel(g, W, H, k, dir, R) {
  const X = (x) => (dir > 0 ? (X1 - x) * k : (x - X0) * k), Y = (y) => H - y * k;
  const P = {
    X, Y, k, g, R,
    ret(x0, x1, y0, y1, cor) { g.fillStyle = cor; const a = Math.min(X(x0), X(x1)); g.fillRect(a, Y(y1), Math.abs(X(x1) - X(x0)), (y1 - y0) * k); },
    // Reboco com manchas, escorrido de chuva embaixo do beiral e barrado no pé.
    parede(x0, x1, h, cor, { barra = null, alt = 0.7 } = {}) {
      P.ret(x0, x1, 0, h, cor); const a = Math.min(X(x0), X(x1)), w = Math.abs(X(x1) - X(x0)); g.save(); g.beginPath(); g.rect(a, Y(h), w, h * k); g.clip(); if (barra) P.ret(x0, x1, 0, alt, barra);
      for (let i = 0; i < w / 5; i++) { const x = a + R() * w, y = Y(h) + R() * h * k, r = (0.1 + R() * 0.6) * k, q = g.createRadialGradient(x, y, 0, x, y, r); const c = R() < 0.5 ? '255,250,235' : '40,34,28'; q.addColorStop(0, `rgba(${c},.07)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
      for (let i = 0; i < w / 26; i++) { const x = a + R() * w, l = (0.2 + R() * 0.9) * k, q = g.createLinearGradient(0, Y(h), 0, Y(h) + l); q.addColorStop(0, 'rgba(38,32,28,.26)'); q.addColorStop(1, 'rgba(38,32,28,0)'); g.fillStyle = q; g.fillRect(x, Y(h), (0.02 + R() * 0.07) * k, l); }
      const s = g.createLinearGradient(0, Y(0.5), 0, Y(0)); s.addColorStop(0, 'rgba(52,42,32,0)'); s.addColorStop(1, 'rgba(52,42,32,.42)'); g.fillStyle = s; g.fillRect(a, Y(0.5), w, 0.5 * k); g.restore();
    },
    vidro(x0, x1, y0, y1, dentro = '#26323a') {
      P.ret(x0, x1, y0, y1, dentro); const a = Math.min(X(x0), X(x1)), w = Math.abs(X(x1) - X(x0)), h = (y1 - y0) * k; g.save(); g.beginPath(); g.rect(a, Y(y1), w, h); g.clip(); const q = g.createLinearGradient(a, Y(y1), a + w * 0.4, Y(y0)); q.addColorStop(0, 'rgba(178,208,228,.55)'); q.addColorStop(0.55, 'rgba(178,208,228,.12)'); q.addColorStop(1, 'rgba(178,208,228,.02)'); g.fillStyle = q; g.fillRect(a, Y(y1), w, h);
      g.fillStyle = 'rgba(255,255,255,.13)'; for (const s of [0.12, 0.34]) { g.beginPath(); g.moveTo(a + w * s + h * 0.25, Y(y1)); g.lineTo(a + w * (s + 0.11) + h * 0.25, Y(y1)); g.lineTo(a + w * (s + 0.11) - h * 0.25, Y(y0)); g.lineTo(a + w * s - h * 0.25, Y(y0)); g.fill(); } g.restore();
    },
    janela(x, y, w, h, cor, { grade = false, cortina = null } = {}) {
      P.ret(x - w / 2 - 0.1, x + w / 2 + 0.1, y - 0.1, y + h + 0.1, 'rgba(30,24,20,.28)'); P.ret(x - w / 2 - 0.07, x + w / 2 + 0.07, y - 0.05, y + h + 0.08, cor); P.vidro(x - w / 2, x + w / 2, y, y + h); if (cortina) for (const s of [-1, 1]) P.ret(x + s * w * 0.5, x + s * w * 0.27, y, y + h, cortina);
      P.ret(x - 0.025, x + 0.025, y, y + h, cor); P.ret(x - w / 2, x + w / 2, y + h * 0.62, y + h * 0.62 + 0.045, cor); if (grade) for (let i = 1; i < w / 0.13; i++) P.ret(x - w / 2 + i * 0.13 - 0.009, x - w / 2 + i * 0.13 + 0.009, y - 0.02, y + h + 0.02, '#e9e6da');
      const s = g.createLinearGradient(0, Y(y + h), 0, Y(y + h - 0.35)); s.addColorStop(0, 'rgba(0,0,0,.4)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(Math.min(X(x - w / 2), X(x + w / 2)), Y(y + h), w * k, 0.35 * k); P.ret(x - w / 2 - 0.12, x + w / 2 + 0.12, y - 0.13, y - 0.05, '#d9d3c4');
    },
    porta(x, w, h, cor, { vidro = false } = {}) { P.ret(x - w / 2 - 0.09, x + w / 2 + 0.09, 0, h + 0.09, 'rgba(30,24,20,.35)'); P.ret(x - w / 2, x + w / 2, 0, h, cor); if (vidro) P.vidro(x - w / 2 + 0.08, x + w / 2 - 0.08, 0.3, h - 0.09); else for (const [a, b] of [[0.16, 0.94], [1.1, h - 0.16]]) { P.ret(x - w / 2 + 0.11, x + w / 2 - 0.11, a, b, 'rgba(0,0,0,.2)'); P.ret(x - w / 2 + 0.13, x + w / 2 - 0.13, a + 0.02, b - 0.025, 'rgba(255,255,255,.1)'); } P.ret(x + w * 0.32, x + w * 0.37, 0.98, 1.1, '#d8c27a'); },
    enrolar(x0, x1, y0, y1, cor) { P.ret(x0, x1, y0, y1, cor); for (let y = y0; y < y1; y += 0.11) { P.ret(x0, x1, y, y + 0.022, 'rgba(0,0,0,.28)'); P.ret(x0, x1, y + 0.05, y + 0.075, 'rgba(255,255,255,.14)'); } },
    texto(s, x, y, w, h, cor, o) { letra(g, s, X(x), Y(y), w * k, h * k, cor, o); },
    placa(x0, x1, y0, y1, fundo, s, cor, { h = (y1 - y0) * 0.7, borda = null } = {}) { P.ret(x0, x1, y0, y1, fundo); if (borda) { g.strokeStyle = borda; g.lineWidth = 0.05 * k; const a = Math.min(X(x0), X(x1)); g.strokeRect(a + 0.07 * k, Y(y1) + 0.07 * k, Math.abs(X(x1) - X(x0)) - 0.14 * k, (y1 - y0) * k - 0.14 * k); } if (s) P.texto(s, (x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) * 0.92, h, cor); },
    disco(x, y, r, cor) { g.fillStyle = cor; g.beginPath(); g.arc(X(x), Y(y), r * k, 0, 7); g.fill(); },
  };
  return P;
}

// Lado da vaga. Cada lote: [x de um lado, do outro, altura, recuo da parede].
const DIREITA = [[30, 22.5, 2.7, 0.3], [22.5, 15, 6.3, 0], [15, 6, 4.7, 0.05], [6, -4, 4.9, 0], [-4, -10.5, 3.7, 0.15], [-10.5, -18, 4.5, 0]];
function elevacaoDireita(P) {
  const { g, X, Y, k, R } = P;
  // Muro pintado pela turma da rua.
  P.parede(30, 22.5, 2.7, '#e6d8b8'); P.ret(30, 22.5, 0.3, 2.5, '#2a8f86'); for (let i = 0; i < 9; i++) { g.save(); g.globalAlpha = 0.9; g.fillStyle = [MOSTARDA, VIVO, PAPEL, AZUL][i % 4]; g.beginPath(); const x = X(29.6 - i * 0.82), y = Y(0.3 + R() * 1.1); g.moveTo(x, y); g.lineTo(x + 0.9 * k, y - 0.4 * k); g.lineTo(x + 0.35 * k, y - 1.2 * k); g.fill(); g.restore(); }
  P.disco(28.4, 1.42, 0.78, PAPEL); g.fillStyle = TINTA; for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3, r = i ? 0.5 : 0, x = X(28.4) + Math.cos(a) * r * k, y = Y(1.42) + Math.sin(a) * r * k; g.beginPath(); for (let j = 0; j < 5; j++) g.lineTo(x + Math.cos(a + j * 1.257) * 0.19 * k, y + Math.sin(a + j * 1.257) * 0.19 * k); g.fill(); }
  P.texto('BAIRRO NOVO', 25.1, 1.66, 4.2, 1.0, PAPEL); P.texto('AQUI A BOLA É DE TODO MUNDO', 25.1, 0.86, 4.2, 0.36, MOSTARDA);
  // Sobrado.
  P.parede(22.5, 15, 6.3, '#8cc6b8', { barra: '#4c8d80' }); P.ret(22.5, 15, 3.12, 3.3, '#e9e4d2'); P.ret(22.5, 15, 6.05, 6.3, '#e9e4d2'); P.porta(21.3, 0.95, 2.15, '#7a4a2c'); P.janela(18.9, 1.0, 1.4, 1.15, PAPEL, { grade: true, cortina: '#d9b7c0' }); P.enrolar(17.4, 15.5, 0, 2.3, '#8f969c');
  P.ret(21.6, 19.9, 3.3, 5.5, '#e9e4d2'); P.vidro(21.5, 20.0, 3.3, 5.4); P.ret(20.78, 20.72, 3.3, 5.4, PAPEL); P.janela(16.7, 4.0, 1.5, 1.2, PAPEL, { cortina: '#e8dfc8' });
  P.placa(20.68, 19.82, 1.25, 1.85, '#fdf8dc', '', TINTA); P.texto('GELADINHO', 20.25, 1.68, 0.78, 0.17, VIVO); P.texto('R$ 2', 20.25, 1.42, 0.6, 0.24, TINTA);
  // Oficina.
  P.parede(15, 6, 4.7, '#b9482f', { barra: '#26292e', alt: 1.1 }); P.ret(15, 6, 3.35, 4.7, '#1d2025'); P.texto('ASSOMBRO MOTORES', 10.5, 4.15, 8.4, 0.82, MOSTARDA); P.texto('SE MORREU, A GENTE TENTA', 10.5, 3.56, 5.6, 0.3, PAPEL);
  P.ret(13.9, 8.3, 0, 3.0, '#0f1114'); { const q = g.createLinearGradient(0, Y(3), 0, Y(0)); q.addColorStop(0, 'rgba(255,214,150,.05)'); q.addColorStop(1, 'rgba(255,214,150,.2)'); g.fillStyle = q; g.fillRect(X(13.9), Y(3), 5.6 * k, 3 * k); } P.ret(12.8, 9.9, 1.25, 1.34, '#4b525a'); for (const x of [12.5, 10.2]) P.ret(x, x - 0.1, 0, 1.3, '#4b525a'); g.fillStyle = '#5d2a24'; g.beginPath(); [[12.9, 1.45], [12.9, 1.95], [12.4, 2.05], [12.0, 2.45], [10.8, 2.45], [10.3, 2.02], [9.8, 1.95], [9.8, 1.45]].forEach(([x, y]) => g.lineTo(X(x), Y(y))); g.fill(); P.disco(12.3, 1.45, 0.3, '#15171a'); P.disco(10.45, 1.45, 0.3, '#15171a'); P.enrolar(13.9, 8.3, 2.55, 3.05, '#9aa0a5');
  P.placa(7.9, 6.4, 1.5, 2.5, PAPEL, '', TINTA, { borda: VIVO }); P.texto('FIADO', 7.15, 2.2, 1.2, 0.34, VIVO); P.texto('SÓ COM TESTEMUNHA', 7.15, 1.82, 1.25, 0.2, TINTA);
  // Autoescola.
  P.parede(6, -4, 4.9, '#f1ead6', { barra: AZUL, alt: 0.85 }); P.ret(6, -4, 3.22, 4.72, MOSTARDA); P.texto('AUTOESCOLA PONTO MORTO', 0.45, 4.1, 8.0, 0.98, TINTA); P.texto('PRIMEIRA HABILITAÇÃO. SEGUNDA CHANCE. TERCEIRA TAMBÉM.', 0.45, 3.42, 7.6, 0.24, TINTA);
  { const x = X(5.3), y = Y(3.97), r = 0.52 * k; g.strokeStyle = TINTA; g.lineWidth = 0.13 * k; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.lineWidth = 0.11 * k; for (const a of [Math.PI / 2, -0.35, Math.PI + 0.35]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); } P.disco(5.3, 3.97, 0.16, TINTA); }
  P.ret(5.35, 1.55, 0.6, 2.75, '#e7e3d6'); P.vidro(5.25, 3.5, 0.7, 2.65, '#2d3b44'); P.vidro(3.4, 1.65, 0.7, 2.65, '#2d3b44'); P.placa(5.0, 3.9, 1.35, 2.3, PAPEL, '', TINTA); P.texto('PACIÊNCIA', 4.45, 1.98, 0.98, 0.24, VIVO); P.texto('INCLUSA', 4.45, 1.66, 0.98, 0.3, TINTA); { g.save(); g.translate(X(2.5), Y(1.78)); g.rotate(Math.PI / 4); g.fillStyle = MOSTARDA; g.fillRect(-0.36 * k, -0.36 * k, 0.72 * k, 0.72 * k); g.strokeStyle = TINTA; g.lineWidth = 0.045 * k; g.strokeRect(-0.31 * k, -0.31 * k, 0.62 * k, 0.62 * k); g.restore(); P.texto('!', 2.5, 1.78, 0.5, 0.66, TINTA); }
  P.porta(0.7, 1.05, 2.45, '#e7e3d6', { vidro: true }); P.placa(0.98, 0.42, 1.3, 1.62, VIVO, 'ABERTO', PAPEL, { h: 0.18 }); P.texto('BALIZA SEM TRAUMA*', -1.95, 2.3, 3.6, 0.5, AZUL); P.texto('*COM ALGUM TRAUMA', -1.95, 1.86, 2.4, 0.2, TINTA); P.placa(-0.55, -3.3, 1.02, 1.6, PAPEL, 'EXAME HOJE: FAVOR NÃO RIR', VIVO, { h: 0.3, borda: TINTA });
  // Casa com portão.
  P.parede(-4, -10.5, 3.7, '#e8a48c', { barra: '#a85a48' }); P.janela(-5.7, 1.0, 1.5, 1.2, '#2b6f9e', { grade: true, cortina: PAPEL }); P.porta(-7.5, 0.95, 2.2, '#2b6f9e'); P.ret(-8.5, -10.2, 0, 2.35, '#5b7f6a'); for (let i = 0; i < 13; i++) P.ret(-8.55 - i * 0.13, -8.6 - i * 0.13, 0.1, 2.25, '#24443a'); P.ret(-8.5, -10.2, 1.1, 1.2, '#24443a'); P.texto('47', -6.75, 1.9, 0.4, 0.3, PAPEL);
  // Padaria.
  P.parede(-10.5, -18, 4.5, '#f5e2b4', { barra: '#8c3a2a' }); P.ret(-10.5, -18, 3.1, 4.2, '#8c3a2a'); P.texto('PADARIA SONHO DE ONTEM', -14.25, 3.72, 6.9, 0.7, '#f8e7bd'); P.texto('O DE HOJE JÁ ACABOU', -14.25, 3.27, 3.6, 0.22, '#f8e7bd'); P.ret(-11.0, -15.9, 0.5, 2.7, '#5a3322'); P.vidro(-11.1, -13.4, 0.95, 2.6, '#6b4a2c'); P.vidro(-13.5, -15.8, 0.95, 2.6, '#6b4a2c'); for (let i = 0; i < 26; i++) P.disco(-11.3 - (i % 13) * 0.35, 1.08 + (i > 12 ? 0.42 : 0), 0.13, ['#d99a4e', '#e8b56a', '#c27f3a'][i % 3]); P.porta(-16.8, 1.1, 2.4, '#8c3a2a', { vidro: true });
}
// O outro lado, quase sempre atrás da câmera: mais simples.
const ESQUERDA = [[-18, -11, 3.6, 0], [-11, -4.5, 5.9, 0.1], [-4.5, 2.5, 3.8, 0.1], [2.5, 10.5, 4.4, 0], [10.5, 18, 6.2, 0.1], [18, 30, 3.9, 0.2]];
function elevacaoEsquerda(P) {
  const cores = [['#d9c58f', '#8d7a4c'], ['#c9d3da', '#66747f'], ['#dd8f6f', '#8d4a34'], ['#a8c39a', '#5a7a50'], ['#e4d7c4', '#9a7b5c'], ['#93b2cf', '#4c6a88']];
  ESQUERDA.forEach(([a, b, h], i) => { const [c, d] = cores[i]; P.parede(a, b, h, c, { barra: d }); P.ret(a, b, h - 0.2, h, PAPEL); P.porta(a + 1.3, 0.95, 2.2, ['#6b3f26', '#2b4f6f', '#3f5a3a'][i % 3]); for (let x = a + 3.2; x < b - 0.9; x += 2.5) P.janela(x, 1.0, 1.3, 1.2, PAPEL, { grade: i % 2 === 0, cortina: '#e2cdb0' }); if (h > 5) for (let x = a + 1.6; x < b - 0.8; x += 2.6) P.janela(x, 3.8, 1.3, 1.2, PAPEL, { cortina: '#d4dbe0' }); });
  P.ret(2.5, 10.5, 3.0, 4.2, '#2f7a52'); P.texto('MERCEARIA DOIS IRMÃOS', 6.5, 3.76, 7.2, 0.6, PAPEL); P.texto('(BRIGADOS)', 6.5, 3.28, 2.4, 0.26, MOSTARDA);
}

export class Rua {
  constructor(mundo) {
    this.mundo = mundo; this.cena = mundo.cena; this.r = rng(41); this.n1 = ruido(15); this.n2 = ruido(23); this.t = 0; this.mats = materiais();
    this.asfalto(); this.calcadas(); this.pinturas(); this.fachadas(DIREITA, elevacaoDireita, 1, 4096, 640); this.fachadas(ESQUERDA, elevacaoEsquerda, -1, 2048, 320); this.miudezas(); this.verde(); this.fiacao(); this.bandeirinhas(); this.balizas(); this.fundo();
  }
  malha(geo, mat, sombra = false) { const m = new THREE.Mesh(geo, mat); m.castShadow = sombra; m.receiveShadow = true; this.cena.add(m); return m; }
  // Chão em grade, com a cor de cada ponto dada por f(x, z) e a textura presa ao mundo.
  tapete(x0, x1, z0, z1, passo, uv, f, mat, y = 0) {
    const nx = Math.round((x1 - x0) / passo), nz = Math.max(1, Math.round((z1 - z0) / passo)), g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2), P = g.attributes.position, U = g.attributes.uv, C = new Float32Array(P.count * 3), q = new THREE.Color();
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); f(x, z, q); q.toArray(C, i * 3); U.setXY(i, x / uv, z / uv); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return this.malha(g, mat);
  }

  asfalto() {
    const mapa = granito(this.r), mat = this.piche = new THREE.MeshStandardMaterial({ vertexColors: true, map: mapa, bumpMap: mapa, bumpScale: 0.7, roughness: 0.86, envMapIntensity: 0.4 }), a = hex(0x7c7a76), b = hex(0x5b5b5c), po = hex(0x9a8f7c), { n1, n2 } = this;
    // Trilho dos pneus mais escuro, poeira na sarjeta.
    this.tapete(-60, 90, -RUA.meio, RUA.meio, 0.45, 2.6, (x, z, q) => { const t = Math.exp(-(((Math.abs(z) - 1.0) / 0.42) ** 2)) + Math.exp(-(((Math.abs(z) - 2.5) / 0.42) ** 2)); q.copy(a).lerp(b, lim(0.45 * t + 0.6 * (n1(x * 0.24, z * 0.5) - 0.4), 0, 1)).lerp(po, lim((Math.abs(z) - RUA.meio + 0.75) / 0.75, 0, 1) * 0.6).multiplyScalar(0.86 + 0.28 * n2(x * 0.7, z * 0.7)); }, mat);
    // Remendos, tampa de bueiro e bocas de lobo.
    const m = new Monta(), R = rng(9), chato = (P, y) => { const c = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]); m.solta(P.flatMap((p, i) => { const q = P[(i + 1) % P.length]; return [c[0], y, c[1], q[0], y, q[1], p[0], y, p[1]]; }), { fechada: false }); };
    for (const [x, z, w, d] of [[-9.4, 1.4, 2.4, 1.1], [6.8, -1.6, 1.7, 2.2], [14, 1.2, 3.2, 1.3], [-0.6, -2.5, 3.4, 0.8], [21, -1.2, 2.2, 1.6]]) { m.tinta([0x3c3d40, 0x47474a][Math.floor(R() * 2)], 'fosco'); chato([[-1, -1], [0, -1.05], [1, -0.96], [1.03, 0], [0.97, 1], [0, 1.04], [-0.98, 0.97], [-1.04, 0]].map(([p, q]) => [x + p * w / 2 + (R() - 0.5) * 0.12, z + q * d / 2 + (R() - 0.5) * 0.1]), 0.006); }
    const roda = (x, z, r, y) => chato(Array.from({ length: 28 }, (_, i) => [x + Math.cos(i * 0.2244) * r, z + Math.sin(i * 0.2244) * r]), y); m.tinta(0x37393c, 'metal'); roda(9.2, 0.6, 0.36, 0.008); m.tinta(0x505357, 'metal'); roda(9.2, 0.6, 0.3, 0.012); m.tinta(0x2f3134, 'metal'); for (let i = -3; i <= 3; i++) m.caixa(0.05, 0.01, 0.5 * Math.sqrt(1 - (i / 3.6) ** 2), 9.2 + i * 0.075, 0.013, 0.6);
    for (const x of [-6.4, 13.4]) { m.tinta(0x17181a, 'fosco').caixa(0.9, 0.012, 0.34, x, 0.004, RUA.meio - 0.2); m.tinta(0x4a4d52, 'metal'); for (let i = 0; i < 8; i++) m.caixa(0.03, 0.016, 0.34, x - 0.39 + i * 0.111, 0.009, RUA.meio - 0.2); }
    this.cena.add(veste(m.geometrias(), this.mats, { sombra: false }));
  }

  calcadas() {
    const R = this.r, { n1, n2 } = this, mapa = pintada(256, 256, (g) => {
      // Ladrilho de calçada: quadrados de 20 cm com nove botões cada um.
      g.fillStyle = '#c4c0b6'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 186 + R() * 34; g.fillStyle = `rgb(${v},${v - 3},${v - 10})`; g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const x = i * 64 + 12 + a * 20, y = j * 64 + 12 + b * 20; g.fillStyle = 'rgba(70,62,52,.42)'; g.beginPath(); g.arc(x + 1.5, y + 1.8, 7.5, 0, 7); g.fill(); g.fillStyle = `rgb(${v + 20},${v + 17},${v + 8})`; g.beginPath(); g.arc(x, y, 6.6, 0, 7); g.fill(); } }
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '40,34,28' : '255,250,240'},${R() * 0.12})`; g.fillRect(R() * 256, R() * 256, 2, 2); }
    }, { repete: true }), mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: mapa, bumpMap: mapa, bumpScale: 0.8, roughness: 0.93, envMapIntensity: 0.3 }), claro = hex(0xc9c1b0), sujo = hex(0x8f8574);
    for (const s of [1, -1]) this.tapete(-60, 90, s > 0 ? RUA.meio + 0.14 : -9, s > 0 ? 9 : -RUA.meio - 0.14, 0.6, 0.8, (x, z, q) => { q.copy(claro).lerp(sujo, lim(1.3 * n1(x * 0.3 + 30, z * 0.5) - 0.35, 0, 0.8)).lerp(sujo, lim((Math.abs(z) - 5.7) / 0.6, 0, 0.7)).multiplyScalar(0.9 + 0.2 * n2(x, z)); }, mat, ALTO);
    // Meio-fio em blocos caiados, gastos; amarelo perto da vaga, onde só a autoescola para.
    const m = new Monta(), c = new THREE.Color(), cal = hex(0xe4e0d4), conc = hex(0x9b968b), ama = hex(0xe0b02c); m.mat = 'fosco';
    for (const s of [1, -1]) for (let x = -40; x < 60; x += 1) { const am = s > 0 && ((x >= -9 && x < VAGA.x0 - 0.8) || (x >= VAGA.x1 && x < 9)); c.copy(am ? ama : cal).lerp(conc, 0.2 + 0.55 * R()); m.tinta(c.getHex()).caixa(0.985, 0.3, 0.16, x + 0.5, ALTO - 0.15 + (R() - 0.5) * 0.008, s * (RUA.meio + 0.08), { r: 0.018, k: 1 }); }
    this.cena.add(veste(m.geometrias(), this.mats));
  }

  // Tinta no chão: eixo da rua, DEVAGAR, a vaga e o nome dela.
  pinturas() {
    const R = rng(5), folha = pintada(2048, 1024, (g) => {
      const gasta = (x, y, w, h, n) => { g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { g.globalAlpha = 0.25 + R() * 0.6; const r = 1 + R() * R() * 13; g.beginPath(); g.ellipse(x + R() * w, y + R() * h, r, r * (0.3 + R()), R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
      letra(g, 'DEVAGAR', 512, 256, 980, 460, '#f2f0e6'); gasta(0, 0, 1024, 512, 3400); letra(g, 'EXAME', 1536, 256, 980, 400, '#f2f0e6'); gasta(1024, 0, 1024, 512, 2600); g.fillStyle = '#f2f0e6'; g.fillRect(0, 540, 1024, 200); gasta(0, 540, 1024, 200, 1500); g.fillStyle = '#e8b42c'; g.fillRect(1024, 540, 1024, 200); gasta(1024, 540, 1024, 200, 2600);
    }), mat = new THREE.MeshStandardMaterial({ map: folha, transparent: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }), Q = [], U = [];
    // Quadrilátero no chão: [canto do alto à esquerda de quem lê, à direita, embaixo à direita, embaixo à esquerda].
    const poe = (c, [u0, v0, u1, v1]) => { for (const [i, u, v] of [[0, u0, v1], [2, u1, v0], [1, u1, v1], [0, u0, v1], [3, u0, v0], [2, u1, v0]]) { Q.push(c[i][0], 0.009, c[i][1]); U.push(u, v); } }, br = [0.01, 0.29, 0.49, 0.46], am = [0.51, 0.29, 0.99, 0.46];
    const linha = (x0, z0, x1, z1, w, uv, a = R() * 0.4) => { const l = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / l * w / 2, nz = (x1 - x0) / l * w / 2, k = Math.min(0.48, l * 0.09), q = [uv[0] + (0.48 - k) * a, uv[1] + 0.02, uv[0] + (0.48 - k) * a + k, uv[1] + 0.05 + w * 0.3]; poe([[x0 - nx, z0 - nz], [x1 - nx, z1 - nz], [x1 + nx, z1 + nz], [x0 + nx, z0 + nz]], q); };
    for (let x = -38; x < 60; x += 4) linha(x, -0.02, x + 2, -0.02, 0.12, am); // (o eixo passa por baixo da prova)
    const { x0, x1, z0 } = VAGA; linha(x0, z0, x1, z0, 0.1, br, 0.1); linha(x0, z0, x0, RUA.meio - 0.02, 0.1, br); linha(x1, z0, x1, RUA.meio - 0.02, 0.1, br);
    // Quem lê vem dirigindo: o alto da letra fica à frente.
    poe([[-5.6, -3.05], [-5.6, -0.5], [-8.6, -0.5], [-8.6, -3.05]], [0.005, 0.51, 0.495, 0.99]); poe([[1.0, 1.4], [1.0, 3.42], [-1.0, 3.42], [-1.0, 1.4]], [0.505, 0.51, 0.995, 0.99]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); this.malha(g, mat).renderOrder = 1;
  }

  // Um lado da rua: o desenho inteiro numa textura e as paredes, com o topo e os lados lisos.
  fachadas(lotes, desenho, dir, W, H) {
    const k = W / (X1 - X0), folha = pintada(W, H, (g) => { g.fillStyle = '#b8b0a0'; g.fillRect(0, 0, W, H); desenho(pincel(g, W, H, k, dir, rng(60 + dir))); }), mat = new THREE.MeshStandardMaterial({ map: folha, roughness: 0.92, envMapIntensity: 0.35, vertexColors: true }), Q = [], U = [], C = [], alto = H / k;
    const face = (x0, x1, y0, y1, z) => { const [a, b] = dir > 0 ? [Math.max(x0, x1), Math.min(x0, x1)] : [Math.min(x0, x1), Math.max(x0, x1)], u = (x) => (dir > 0 ? (X1 - x) / (X1 - X0) : (x - X0) / (X1 - X0)), v = (y) => y / alto; for (const [x, y] of [[a, y1], [a, y0], [b, y0], [a, y1], [b, y0], [b, y1]]) { Q.push(x, y + ALTO, dir * z); U.push(u(x), v(y)); C.push(1, 1, 1); } }, m = new Monta(); this.relevo = (x0, x1, y0, y1, prof, cor, z = MURO) => { face(x0, x1, y0, y1, z - prof); m.tinta(cor, 'fosco').caixa(Math.abs(x1 - x0), y1 - y0, prof, (x0 + x1) / 2, (y0 + y1) / 2 + ALTO, dir * (z - prof / 2 + 0.002)); };
    lotes.forEach(([a, b, h, z], i) => { face(a, b, 0, h, MURO + z); m.tinta([0xa9a294, 0x9c9486][i % 2], 'fosco').caixa(Math.abs(b - a), h, 5, (a + b) / 2, h / 2 + ALTO, dir * (MURO + z + 2.503)); if (h > 3) m.tinta(0xd9d3c4, 'fosco').caixa(Math.abs(b - a) + 0.06, 0.12, 0.3, (a + b) / 2, h + 0.06 + ALTO, dir * (MURO + z + 0.08)); });
    if (dir > 0) {
      this.relevo(6, -4, 3.22, 4.72, 0.16, 0xc99518); this.relevo(15, 6, 3.35, 4.7, 0.1, 0x15171b, MURO + 0.05); this.relevo(-10.5, -18, 3.1, 4.2, 0.12, 0x6d2c20);
      // Toldo da padaria, sacada do sobrado, degraus e pingadeiras.
      const toldo = (x0, x1, y, p, a, b) => { const n = Math.round(Math.abs(x1 - x0) / 0.4), w = (x1 - x0) / n; for (let i = 0; i < n; i++) { const xa = x0 + i * w, xb = xa + w; m.tinta(i % 2 ? a : b, 'fosco').solta([...[xa, y, MURO], ...[xb, y, MURO], ...[xb, y - 0.55, MURO - p], ...[xa, y, MURO], ...[xb, y - 0.55, MURO - p], ...[xa, y - 0.55, MURO - p], ...[xa, y - 0.55, MURO - p], ...[xb, y - 0.55, MURO - p], ...[xb, y - 0.75, MURO - p], ...[xa, y - 0.55, MURO - p], ...[xb, y - 0.75, MURO - p], ...[xa, y - 0.75, MURO - p]], { fechada: false, vinco: 10 }); } }; toldo(-10.9, -17.6, 3.2, 1.1, 0xd8412f, 0xf3efe2);
      m.tinta(0xd9d3c4, 'fosco').caixa(3.4, 0.14, 0.95, 20.75, 3.36, MURO - 0.47); m.tinta(0x2b3036, 'metal').caixa(3.4, 0.05, 0.05, 20.75, 4.35, MURO - 0.92); for (let i = 0; i <= 17; i++) m.caixa(0.022, 0.95, 0.022, 19.05 + i * 0.2, 3.88, MURO - 0.92); for (const x of [19.05, 22.45]) m.caixa(0.04, 0.04, 0.9, x, 4.35, MURO - 0.47);
      m.tinta(0xb5aea0, 'fosco').caixa(1.5, 0.12, 0.35, 0.7, 0.2, MURO - 0.17); m.caixa(1.3, 0.12, 0.35, -7.5, 0.2, MURO - 0.02);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); this.malha(g, mat, false); const corpo = veste(m.geometrias(), { ...this.mats, fosco: this.reboco || (this.reboco = Object.assign(this.mats.fosco.clone(), { side: THREE.DoubleSide })) }); this.cena.add(corpo);
  }

  // Pilha de pneus, ar-condicionado, caixa-d'água, vasos, latão e os cavaletes da prova.
  miudezas() {
    const m = new Monta(), R = rng(77), y = ALTO;
    const pneu = (x, h, z) => m.em(x, h, z, () => m.tinta(0x1f2023, 'borracha').torno([[0.17, 0.012], [0.21, 0], [0.29, 0.008], [0.312, 0.045], [0.312, 0.13], [0.29, 0.167], [0.21, 0.175], [0.17, 0.163]], { lados: 20, vinco: 50 }), { ry: R() * 6 }); for (let i = 0; i < 4; i++) pneu(7.5 + (R() - 0.5) * 0.06, y + i * 0.176, 5.75 + (R() - 0.5) * 0.06); for (let i = 0; i < 2; i++) pneu(6.75, y + i * 0.176, 5.8);
    for (const [x, h] of [[-9.6, 2.75], [16.6, 5.55]]) { m.tinta(0xe4e4de, 'plastico').caixa(0.82, 0.56, 0.3, x, h, MURO - 0.12, { r: 0.03 }); m.em(x - 0.12, h, MURO - 0.275, () => m.tinta(0x3a3e44, 'fosco').torno([[0, 0.004], [0.2, 0.004], [0.2, -0.004], [0, -0.004]], { eixo: 'z', lados: 24 })); }
    // Em cima das lajes: caixas-d'água e varal.
    for (const [x, h, z, s] of [[18.4, 6.3, 8.6, 1], [12.6, 4.7, 9, 0.9], [-1.6, 4.9, 9.2, 1], [-7.9, 3.7, 8.4, 0.95], [-13.2, 4.5, 9.4, 0.9], [-8, 5.9, -8.8, 1], [6, 4.4, -9, 0.95]]) m.em(x, h + y, z, () => { m.tinta(0x9a948a, 'fosco').caixa(1.5, 0.35, 1.5, 0, 0.17, 0); m.tinta(0x3f77b5, 'plastico').torno([[0, 0.35], [0.62, 0.35], [0.7, 1.25], [0.78, 1.27], [0.78, 1.34], [0, 1.51]], { lados: 28 }); }, { s });
    m.tinta(0x6d5a44, 'fosco'); for (const x of [-9.9, -5.6]) m.tubo([[x, 3.7, 7.6], [x, 5.55, 7.6]], 0.035, { lados: 6 }); m.tinta(0xe8e4d8, 'fosco').tubo([[-9.9, 5.4, 7.6], [-7.7, 5.3, 7.6], [-5.6, 5.4, 7.6]], 0.008, { lados: 4 }); [0xd8412f, 0xf3efe2, 0x1f4f9c, 0xf2b61c, 0xe0679a].forEach((c, i) => m.tinta(c, 'fosco').caixa(0.52, 0.66 + 0.14 * (i % 2), 0.012, -9.3 + i * 0.78, 4.98 - 0.07 * (i % 2), 7.6));
    // Vasos com planta.
    for (const [x, z, s] of [[1.75, 5.9, 1], [-0.35, 5.9, 0.85], [-4.6, 6.0, 1], [-6.6, 6.0, 0.8], [15.4, 5.9, 1.1]]) { m.em(x, y, z, () => { m.tinta(0xb5603a, 'fosco').torno([[0, 0], [0.14, 0], [0.19, 0.3], [0.21, 0.3], [0.21, 0.35], [0.17, 0.35], [0.16, 0.3], [0, 0.3]], { lados: 18 }); for (let i = 0; i < 16; i++) { const a = i * 2.4, l = 0.32 + R() * 0.3, b = 0.35 + R() * 0.75; m.tinta([0x3f7a3a, 0x58923f, 0x2f6235][i % 3], 'fosco').loft([[[0, 0.3, 0], [0.01, 0.3, 0.012], [-0.01, 0.3, 0.012]], [[Math.cos(a) * l * b * 0.5, 0.3 + l * 0.75, Math.sin(a) * l * b * 0.5], [Math.cos(a + 0.35) * l * b * 0.55, 0.3 + l * 0.7, Math.sin(a + 0.35) * l * b * 0.55], [Math.cos(a - 0.35) * l * b * 0.55, 0.3 + l * 0.7, Math.sin(a - 0.35) * l * b * 0.55]], [[Math.cos(a) * l * b, 0.3 + l, Math.sin(a) * l * b], [Math.cos(a) * l * b + 0.004, 0.3 + l, Math.sin(a) * l * b], [Math.cos(a) * l * b, 0.296 + l, Math.sin(a) * l * b + 0.004]]], { vinco: 60 }); } }, { s }); }
    // Cavaletes: três em cada ponta.
    for (const [x, d] of [[RUA.x0 - 0.35, 1], [RUA.x1 + 0.35, -1]]) for (const z of [-2.4, 0, 2.4]) m.em(x, 0, z, () => { m.tinta(0xc9a06a, 'fosco'); for (const s of [-1, 1]) for (const q of [-1, 1]) m.tubo([[q * 0.24, 0, s * 0.85], [0, 0.98, s * 0.85]], 0.024, { lados: 5 }); for (const h of [0.86, 0.52]) for (let i = 0; i < 8; i++) m.tinta(i % 2 ? 0xf1eee4 : 0xd23a2a, 'plastico').caixa(0.035, 0.17, 0.262, h > 0.6 ? 0 : d * 0.06, h, -0.92 + i * 0.262); });
    // Cadeira da senhora que veio assistir.
    m.em(CADEIRA[0], y, CADEIRA[1], () => cadeira(m), { ry: Math.PI / 2 + CADEIRA[2] });
    this.cena.add(veste(m.geometrias(), this.mats));
    const aviso = pintada(512, 160, (g) => { g.fillStyle = MOSTARDA; g.fillRect(0, 0, 512, 160); g.strokeStyle = TINTA; g.lineWidth = 10; g.strokeRect(8, 8, 496, 144); letra(g, 'RUA EM PROVA', 256, 80, 450, 110, TINTA); }), q = this.malha(new THREE.PlaneGeometry(1.7, 0.53), new THREE.MeshStandardMaterial({ map: aviso, roughness: 0.8 }), true); q.position.set(RUA.x1 + 0.29, 1.3, 0); q.rotation.y = -Math.PI / 2;
  }

  verde() {
    const { tipos, folhagem } = arvores(), e = new THREE.Euler(), q = new THREE.Quaternion(), L = [[-12.6, 4.35, 0.92, 0], [9.6, 4.35, 1.0, 1], [26, 4.4, 1.05, 2], [4.6, -4.7, 0.98, 2], [14.6, -4.55, 1.05, 0], [24.5, -4.6, 0.95, 1], [-21, 4.5, 1, 1], [-20, -4.6, 1, 2], [25.4, 9.6, 1.5, 0], [28.5, 10.4, 1.7, 2], [38, 5, 1.3, 1], [39, -5.4, 1.4, 0], [47, 6, 1.5, 2], [46, -6.2, 1.4, 1]];
    // Uma de cada três dá flor amarela.
    tipos.forEach(([copa, folha], t) => { const l = L.filter((o) => o[3] === t); for (const [geo, mat] of [[copa, this.mats.fosco], [folha, folhagem]]) { const I = new THREE.InstancedMesh(geo, mat, l.length); l.forEach(([x, z, s], i) => { I.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 0.1, z), q.setFromEuler(e.set(0, x * 1.7, 0)), new THREE.Vector3(s, s * 1.08, s))); I.setColorAt(i, t === 2 && mat === folhagem ? new THREE.Color(4.6, 2.05, 0.45) : new THREE.Color(1.15, 1.15, 1.1)); }); I.computeBoundingSphere(); I.castShadow = I.receiveShadow = true; this.cena.add(I); } });
    // Canteiro no pé de cada árvore da calçada.
    const m = new Monta(); for (const [x, z] of L.slice(0, 8)) { m.tinta(0x5b4632, 'fosco').caixa(0.95, 0.03, 0.95, x, ALTO + 0.004, z); m.tinta(0xbdb6a7, 'fosco'); for (const s of [-1, 1]) { m.caixa(1.07, 0.08, 0.07, x, ALTO + 0.03, z + s * 0.5, { r: 0.012, k: 1 }); m.caixa(0.07, 0.08, 1.07, x + s * 0.5, ALTO + 0.03, z, { r: 0.012, k: 1 }); } } this.cena.add(veste(m.geometrias(), this.mats));
  }

  // Postes de concreto com transformador, braço de luz e o emaranhado de fios.
  fiacao() {
    const m = new Monta(), f = new Monta(), P = [-32, -9.4, 11.2, 32, 54], z = 4.0;
    for (const [i, x] of P.entries()) m.em(x, 0, z, () => { m.tinta(0xaca79c, 'fosco').tubo([[0, 0, 0], [0, 4, 0], [0, 8.6, 0]], (u) => 0.15 - 0.055 * u, { lados: 8, vinco: 30 }); m.tinta(0x6d5a44, 'fosco').caixa(0.1, 0.11, 2.0, 0, 8.2, 0); m.tinta(0x8a5a40, 'plastico'); for (const q of [-0.9, -0.3, 0.9]) m.em(0, 8.26, q, () => m.torno([[0, 0], [0.045, 0], [0.035, 0.06], [0.05, 0.08], [0.03, 0.15], [0, 0.15]], { lados: 10 })); m.tinta(0x8b9096, 'metal').tubo([[0, 7.1, 0], [0, 7.5, -0.7], [0, 7.62, -1.6]], 0.03, { lados: 6 }); m.tinta(0xd5d8da, 'plastico').caixa(0.2, 0.09, 0.55, 0, 7.6, -1.75, { r: 0.03 }); if (i % 2) { m.em(0.32, 6.3, 0, () => m.tinta(0x8e959b, 'metal').torno([[0, 0], [0.24, 0], [0.24, 0.8], [0.2, 0.86], [0, 0.86]], { lados: 20 })); } m.tinta(0x3a3d42, 'metal').caixa(0.24, 0.34, 0.16, 0, 3.1, -0.18, { r: 0.02 }); });
    const fio = (x0, x1, h, q, cai, r) => f.tubo(Array.from({ length: 9 }, (_, i) => { const u = i / 8; return [x0 + (x1 - x0) * u, h - cai * 4 * u * (1 - u), z + q]; }), r, { lados: 4 }); f.tinta(0x24262a, 'fosco'); for (let i = 0; i + 1 < P.length; i++) { for (const q of [-0.9, -0.3, 0.9]) fio(P[i], P[i + 1], 8.42, q, 0.45, 0.008); for (const [h, c, r] of [[6.05, 0.55, 0.018], [5.9, 0.75, 0.014], [5.75, 0.5, 0.02], [5.62, 0.9, 0.012]]) fio(P[i], P[i + 1], h, -0.16, c, r); }
    for (const [x, xp, h] of [[-9.4, -6.6, 3.75], [11.2, 5.4, 4.95], [11.2, 17.5, 5.2], [-9.4, -14.5, 4.55]]) f.tubo(Array.from({ length: 7 }, (_, i) => { const u = i / 6; return [x + (xp - x) * u, 5.8 + (h - 5.8) * u - 0.5 * 4 * u * (1 - u) * 0.4, z + (MURO - z) * u]; }), 0.01, { lados: 4 });
    this.cena.add(veste(m.geometrias(), this.mats)); this.cena.add(veste(f.geometrias(), this.mats, { sombra: false }));
  }

  // Bandeirinhas atravessando a rua, com um balanço leve.
  bandeirinhas() {
    const Q = [], C = [], F = [], cores = [0xd8412f, 0xf2b61c, 0x1f4f9c, 0x2f9a62, 0xf3efe2, 0xe0679a].map(hex), f = new Monta(); f.tinta(0xe8e4d8, 'fosco'); let n = 0;
    for (const [x0, x1] of [[8.2, 7.4], [10.8, 11.6], [15.4, 14.6], [18.2, 19.0]]) { const p = (u) => [x0 + (x1 - x0) * u, 5.0 - 0.75 * 4 * u * (1 - u), -MURO + 0.1 + 2 * (MURO - 0.1) * u]; f.tubo(Array.from({ length: 13 }, (_, i) => p(i / 12)), 0.006, { lados: 4 }); for (let i = 1; i < 40; i++) { const [x, y, z] = p(i / 40), w = 0.085, h = 0.27, c = cores[n++ % 6]; for (const [a, b] of [[-w, 0], [w, 0], [0, -h * 0.72], [-w, 0], [0, -h * 0.72], [-w, -h], [w, 0], [w, -h], [0, -h * 0.72]]) { Q.push(x, y + b, z + a); C.push(c.r, c.g, c.b); F.push(-b, i * 0.9 + x0); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(F, 2)); g.computeVertexNormals(); this.vento = { value: 0 };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }); mat.onBeforeCompile = (s) => { s.uniforms.uT = this.vento; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; attribute vec2 aF;').replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.x += aF.x * (0.35 * sin(uT * 2.1 + aF.y) + 0.22 * sin(uT * 3.7 + aF.y * 1.7));'); }; this.malha(g, mat, true); this.cena.add(veste(f.geometrias(), this.mats, { sombra: false }));
  }

  // Cones de verdade: base de borracha, corpo laranja com faixas e a haste da baliza.
  balizas() {
    const m = new Monta(); m.tinta(0x2a2c30, 'borracha').caixa(0.36, 0.035, 0.36, 0, 0.018, 0, { r: 0.012 }); const r = (y) => 0.135 - 0.2 * y; let y0 = 0.035; for (const [y1, c] of [[0.18, 0xe85a1c], [0.27, 0xf6f4ec], [0.36, 0xe85a1c], [0.43, 0xf6f4ec], [0.52, 0xe85a1c]]) { m.tinta(c, 'plastico').torno([[r(y0), y0], [r(y1), y1]], { lados: 22, fechada: false }); y0 = y1; }
    for (let i = 0; i < 7; i++) m.tinta(i % 2 ? 0xf6f4ec : 0xd23a2a, 'plastico').tubo([[0, 0.5 + i * 0.14, 0], [0, 0.64 + i * 0.14, 0]], 0.017, { lados: 10 }); const g = m.geometrias(), mats = { ...this.mats, plastico: Object.assign(this.mats.plastico.clone(), { side: THREE.DoubleSide }) };
    this.quatro = Array.from({ length: 4 }, () => { const e = new THREE.Group(); e.add(veste(g, mats)); this.cena.add(e); return e; });
  }
  // k: { x, z, ang, dx, dz } de prova.js. O cone tomba pela beira da base, para o lado (dx, dz).
  cones(L) { L.forEach((k, i) => { const e = this.quatro[i], c = Math.cos(k.ang), s = Math.sin(k.ang), b = 0.17; _e.set(k.dz, 0, -k.dx).normalize(); e.quaternion.setFromAxisAngle(_e, k.ang); e.position.set(k.x + k.dx * b * (1 - c), b * s, k.z + k.dz * b * (1 - c)); }); }

  // O morro de casinhas no fim da rua e o céu em volta.
  fundo() {
    const R = rng(19), t = pintada(4096, 512, (g, W, H) => {
      const serra = (base, alto, cor, f) => { const y = (x) => base - alto * (0.4 + 0.6 * Math.abs(Math.sin((x / W) * Math.PI * f + f))) * (0.85 + 0.15 * Math.sin(x * 0.013 * f)); g.fillStyle = cor; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, y(x)); g.lineTo(W, H); g.fill(); return y; };
      serra(330, 190, '#9db8c4', 3); const a = serra(430, 230, '#7d9a7c', 4), tons = ['#d98d6a', '#e4c48c', '#c9d2cf', '#b9654c', '#8fb0c4', '#e9e0cc', '#c98a4a', '#a9bf9a'];
      for (let i = 0; i < 2600; i++) { const x = R() * W, y0 = a(x), y = y0 + 6 + (i / 2600) * (H - y0 - 10), s = 8 + ((y - 180) / 330) * 9, c = tons[Math.floor(R() * tons.length)]; g.fillStyle = c; g.fillRect(x, y, s * 1.7, s * 1.35); g.fillStyle = 'rgba(40,34,30,.35)'; g.fillRect(x, y, s * 1.7, s * 0.16); g.fillStyle = 'rgba(50,60,70,.75)'; g.fillRect(x + s * 0.3, y + s * 0.45, s * 0.35, s * 0.4); g.fillRect(x + s, y + s * 0.45, s * 0.35, s * 0.4); if (R() < 0.12) { g.fillStyle = '#3f77b5'; g.fillRect(x + s * 0.4, y - s * 0.4, s * 0.6, s * 0.42); } if (R() < 0.1) { g.fillStyle = '#5b8552'; g.beginPath(); g.arc(x, y + s, s * 0.8, 0, 7); g.fill(); } }
      const n = g.createLinearGradient(0, 160, 0, H); n.addColorStop(0, 'rgba(206,222,232,.46)'); n.addColorStop(1, 'rgba(206,222,232,.2)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = n; g.fillRect(0, 0, W, H);
    }), q = new THREE.Mesh(new THREE.CylinderGeometry(230, 230, 56, 64, 1, true), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, transparent: true, fog: false, depthWrite: false })); q.position.y = 24; q.renderOrder = -1; this.cena.add(q);
    // O chão em volta e uns blocos simples depois das fachadas.
    const m = new Monta(), B = rng(33), cor = [0xd9c58f, 0xc9d3da, 0xdd8f6f, 0xa8c39a, 0xe4d7c4, 0x93b2cf, 0xe8a48c]; m.tinta(0xa89f8c, 'fosco').caixa(300, 0.1, 300, 0, -0.08, 0); for (const s of [1, -1]) for (const [x0, x1] of [[30, 92], [-62, -18]]) for (let x = x0; x < x1;) { const w = 6 + B() * 4, h = 3.2 + B() * 3.6; m.tinta(cor[Math.floor(B() * 7)], 'fosco').caixa(w - 0.05, h, 8, x + w / 2, h / 2, s * (MURO + 4.1 + B() * 0.4)); m.tinta(0x39444c, 'fosco'); for (let q2 = x + 1; q2 < x + w - 1; q2 += 2.1) for (let y = 1.1; y < h - 1.2; y += 2.7) m.caixa(1.1, 1.1, 0.1, q2 + 0.4, y + 0.6, s * (MURO + 0.12)); x += w; }
    this.cena.add(veste(m.geometrias(), this.mats));
  }

  update(dt) { this.t += dt; this.vento.value = this.t; }
}
const _e = new THREE.Vector3();
