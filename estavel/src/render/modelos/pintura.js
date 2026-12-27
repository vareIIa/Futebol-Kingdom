// Pintura projetada de frente num modelo: rosto (olhos, sobrancelhas, boca), campinho do quadro
// tático e texto da placa da taça. Medidas em metros, no modelo em pé; centro e tam são da área pintada.
import * as THREE from 'three';

const css = (h, a = 1) => `rgba(${(h >> 16) & 255},${(h >> 8) & 255},${h & 255},${a})`;
let nada = null;
export const semPintura = () => (nada ||= Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true }));

const fecha = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; t.anisotropy = 8; return t; };
export function pintura(p) { return p.tipo === 'campo' ? campinho(p) : p.tipo === 'placa' ? placa(p) : rosto(p); }

// Campo do quadro tático: riscos brancos sobre a lousa. c: { x, y0, y1 } dos limites, em metros.
function campinho({ centro: [cx, cy], tam: [w, h], c, cor = '#f4f8f3' }) {
  const e = 1500, cv = document.createElement('canvas'); cv.width = w * e; cv.height = h * e; const g = cv.getContext('2d'), X = (x) => (x - cx + w / 2) * e, Y = (y) => (cy + h / 2 - y) * e, m = (c.y0 + c.y1) / 2;
  g.strokeStyle = cor; g.lineWidth = 0.0042 * e; g.lineJoin = 'round'; const cx2 = (x0, y0, x1, y1) => g.strokeRect(X(x0), Y(y1), (x1 - x0) * e, (y1 - y0) * e);
  cx2(-c.x, c.y0, c.x, c.y1); g.beginPath(); g.moveTo(X(-c.x), Y(m)); g.lineTo(X(c.x), Y(m)); g.stroke(); g.beginPath(); g.arc(X(0), Y(m), c.r * e, 0, 7); g.stroke();
  for (const s of [-1, 1]) { const b = s < 0 ? c.y0 : c.y1, q = (d) => (s < 0 ? [b, b + d] : [b - d, b]); for (const [x, d] of c.areas) { const [a, z] = q(d); cx2(-x, a, x, z); } const d = c.areas[0][1]; g.beginPath(); g.arc(X(0), Y(b - s * d), c.r * 0.72 * e, s < 0 ? Math.PI : 0, s < 0 ? 2 * Math.PI : Math.PI); g.stroke(); g.fillStyle = cor; g.beginPath(); g.arc(X(0), Y(b - s * d * 0.72), 0.005 * e, 0, 7); g.fill(); }
  // Jogada desenhada à mão: X de um time, O do outro e a seta da corrida.
  g.lineWidth = 0.005 * e; const xis = (x, y) => { const d = 0.011 * e; g.strokeStyle = '#ffd84a'; g.beginPath(); g.moveTo(X(x) - d, Y(y) - d); g.lineTo(X(x) + d, Y(y) + d); g.moveTo(X(x) + d, Y(y) - d); g.lineTo(X(x) - d, Y(y) + d); g.stroke(); }, bola = (x, y) => { g.strokeStyle = cor; g.beginPath(); g.arc(X(x), Y(y), 0.012 * e, 0, 7); g.stroke(); };
  for (const [x, y] of [[-0.12, 1.3], [0.03, 1.28], [0.13, 1.33], [-0.04, 1.47], [0.1, 1.52]]) xis(x, y); for (const [x, y] of [[-0.09, 1.57], [0.02, 1.6], [0.12, 1.62], [-0.02, 1.36]]) bola(x, y);
  g.strokeStyle = '#ffd84a'; g.setLineDash([0.012 * e, 0.009 * e]); g.beginPath(); g.moveTo(X(-0.12), Y(1.315)); g.quadraticCurveTo(X(-0.17), Y(1.46), X(-0.1), Y(1.66)); g.stroke(); g.setLineDash([]); g.beginPath(); g.moveTo(X(-0.118), Y(1.638)); g.lineTo(X(-0.1), Y(1.664)); g.lineTo(X(-0.094), Y(1.632)); g.stroke();
  return fecha(cv);
}

// Placa da taça: linhas de texto gravadas.
function placa({ tam: [w, h], linhas, cor = '#3a2606' }) {
  const e = 1024 / w, cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(h * e); const g = cv.getContext('2d'), n = linhas.length; g.textAlign = 'center'; g.textBaseline = 'middle';
  linhas.forEach((l, i) => { const y = cv.height * ((i + 1) / (n + 1)), t = (i ? 0.2 : 0.3) * cv.height; g.font = `${i ? 600 : 800} ${t}px Georgia, "Times New Roman", serif`; g.fillStyle = 'rgba(255,236,180,.55)'; g.fillText(l, 512, y + t * 0.05, 940); g.fillStyle = cor; g.fillText(l, 512, y, 940); });
  return fecha(cv);
}

function rosto(r, lado = 512) {
  const cv = document.createElement('canvas'); cv.width = cv.height = lado; const g = cv.getContext('2d'), e = lado / r.tam[0], [cx, cy] = r.centro;
  const X = (x) => (x - cx) * e + lado / 2, Y = (y) => lado / 2 - (y - cy) * e; g.lineCap = 'round';
  if (r.barba) { // sombra da barba por fazer: queixo, maxilar e bigode
    g.save(); g.filter = `blur(${0.006 * e}px)`; g.fillStyle = css(r.corBarba ?? 0x2a211c, r.barba); g.beginPath(); g.moveTo(X(-0.066), Y(r.boca.y + 0.022)); g.quadraticCurveTo(X(-0.05), Y(r.boca.y - 0.05), X(0), Y(r.boca.y - 0.062)); g.quadraticCurveTo(X(0.05), Y(r.boca.y - 0.05), X(0.066), Y(r.boca.y + 0.022));
    g.quadraticCurveTo(X(0.03), Y(r.boca.y + 0.006), X(0.012), Y(r.boca.y + 0.02)); g.lineTo(X(-0.012), Y(r.boca.y + 0.02)); g.quadraticCurveTo(X(-0.03), Y(r.boca.y + 0.006), X(-0.066), Y(r.boca.y + 0.022)); g.fill(); g.restore();
  }
  const b = r.boca;
  if (b.aberta) { // falando: o escuro da boca, com a fileira de cima dos dentes
    const w = b.w * (0.86 - 0.12 * b.aberta), d = 0.0115 * b.aberta; g.save(); g.beginPath(); g.moveTo(X(-w), Y(b.y)); g.quadraticCurveTo(X(0), Y(b.y + 0.0034), X(w), Y(b.y)); g.quadraticCurveTo(X(w * 0.5), Y(b.y - d * 1.5), X(0), Y(b.y - d * 1.5)); g.quadraticCurveTo(X(-w * 0.5), Y(b.y - d * 1.5), X(-w), Y(b.y)); g.closePath();
    g.fillStyle = '#2a0f0e'; g.fill(); g.clip(); g.fillStyle = '#e9e2d8'; g.fillRect(X(-w * 0.72), Y(b.y + 0.003), w * 1.44 * e, 0.0052 * e); g.restore();
  }
  if (b.alfa) { // lábios: dois arcos macios e a linha entre eles
    g.save(); g.filter = `blur(${0.0014 * e}px)`; g.fillStyle = css(b.cor, b.alfa); g.beginPath(); g.moveTo(X(-b.w), Y(b.y)); g.quadraticCurveTo(X(-b.w * 0.4), Y(b.y + b.h), X(0), Y(b.y + b.h * 0.72)); g.quadraticCurveTo(X(b.w * 0.4), Y(b.y + b.h), X(b.w), Y(b.y)); g.quadraticCurveTo(X(0), Y(b.y - b.h * 2.1), X(-b.w), Y(b.y)); g.fill(); g.restore();
    g.strokeStyle = css(0x2a1210, 0.55); g.lineWidth = 0.0011 * e; g.beginPath(); g.moveTo(X(-b.w), Y(b.y)); g.quadraticCurveTo(X(0), Y(b.y - 0.0012), X(b.w), Y(b.y)); g.stroke();
  }
  for (const s of [-1, 1]) {
    const o = r.olho, x = (o.meio || 0) + s * o.x, y = o.y, w = o.w / 2, h = o.h / 2, t = (o.tomba || 0) * o.w, pal = 2.05 - 3.6 * (o.pisca || 0); // pal: altura da pálpebra (pisca: 0 aberto, 1 fechado)
    g.save(); g.filter = `blur(${0.0035 * e}px)`; g.fillStyle = css(0x3a1c14, 0.3); g.beginPath(); g.ellipse(X(x), Y(y + h * 0.4), w * 1.25 * e, h * 2.0 * e, 0, 0, 7); g.fill(); g.restore();
    const contorno = () => { g.beginPath(); g.moveTo(X(x - s * w), Y(y - t * 0.5)); g.quadraticCurveTo(X(x - s * w * 0.1), Y(y + h * pal), X(x + s * w), Y(y + t * 0.5)); g.quadraticCurveTo(X(x), Y(y - h * 1.75), X(x - s * w), Y(y - t * 0.5)); };
    contorno(); g.save(); g.clip(); g.fillStyle = '#d9d2ca'; g.fillRect(0, 0, lado, lado);
    const R = h * 1.12, ix = x + (o.olha || 0); g.fillStyle = css(r.iris); g.beginPath(); g.arc(X(ix), Y(y + h * 0.12), R * e, 0, 7); g.fill(); g.strokeStyle = 'rgba(10,8,6,.65)'; g.lineWidth = R * 0.24 * e; g.stroke();
    g.fillStyle = '#070504'; g.beginPath(); g.arc(X(ix), Y(y + h * 0.12), R * 0.46 * e, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(X(ix - R * 0.34), Y(y + h * 0.12 + R * 0.4), R * 0.17 * e, 0, 7); g.fill();
    const som = g.createLinearGradient(0, Y(y + h * 1.1), 0, Y(y)); som.addColorStop(0, 'rgba(20,8,5,.6)'); som.addColorStop(1, 'rgba(20,8,5,0)'); g.fillStyle = som; g.fillRect(0, 0, lado, lado); g.restore();
    g.strokeStyle = css(o.cilio ?? 0x1c100b, 0.92); g.lineWidth = (o.risco || 0.0016) * e; g.beginPath(); g.moveTo(X(x - s * w), Y(y - t * 0.5)); g.quadraticCurveTo(X(x - s * w * 0.1), Y(y + h * pal), X(x + s * w * (o.gato || 1)), Y(y + t * 0.5 + (o.gato ? 0.0015 : 0))); g.stroke();
    g.strokeStyle = css(0x5a2a1e, 0.45); g.lineWidth = 0.0009 * e; g.beginPath(); g.moveTo(X(x + s * w), Y(y + t * 0.5)); g.quadraticCurveTo(X(x), Y(y - h * 1.75), X(x - s * w), Y(y - t * 0.5)); g.stroke();
    const q = r.sobr; if (!q) continue; // sobrancelha: muitos fios curtos
    for (let i = 0; i < q.fios; i++) {
      const u = i / q.fios, f = Math.sin(i * 127.1) * 43758.5, k = f - Math.floor(f), px = (o.meio || 0) + s * (q.x0 + (q.x1 - q.x0) * u), py = q.y + q.arco * Math.sin(u * 2.6) + (k - 0.5) * q.alt * (1 - 0.6 * u);
      g.strokeStyle = css(q.cor, 0.75); g.lineWidth = 0.0009 * e; g.beginPath(); g.moveTo(X(px), Y(py)); g.lineTo(X(px + s * 0.0045), Y(py + 0.0022 * (1 - 1.5 * u))); g.stroke();
    }
  }
  return fecha(cv);
}
