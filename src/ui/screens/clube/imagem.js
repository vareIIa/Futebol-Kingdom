// A imagem de quem joga vira escudo: lida do arquivo, sem as sobras em volta e reduzida a
// um quadro de 256 px. Nada sai do computador.
//
// Imagem com fundo liso (o quadrado branco de muito arquivo) volta em duas versões, com e
// sem ele: na camisa, o escudo recortado é o que se quer quase sempre.
import { guardaFigura } from '../../../data/crests.js';

const LADO = 256, MESA = 768, MARGEM = 3; // MESA: tamanho em que se recorta, folgado para a borda sair macia
const PESO = 30e6;

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return [c, g]; };
const abre = (url) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = url; });
class Recusa extends Error {}

// Fundo liso: as quatro pontas opacas e parecidas, e quase toda a beirada da mesma cor.
function corDoFundo({ data, width: w, height: h }) {
  const px = (x, y) => { const i = (y * w + x) * 4; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; };
  const f = px(1, 1), igual = (p) => p[3] > 250 && Math.hypot(p[0] - f[0], p[1] - f[1], p[2] - f[2]) < 28;
  if (![px(1, 1), px(w - 2, 1), px(1, h - 2), px(w - 2, h - 2)].every(igual)) return null;
  let n = 0, boas = 0;
  for (let x = 1; x < w; x += 4) for (const y of [1, h - 2]) { n++; boas += igual(px(x, y)); }
  for (let y = 1; y < h; y += 4) for (const x of [1, w - 2]) { n++; boas += igual(px(x, y)); }
  return boas / n > 0.8 ? f : null;
}

// Apaga o fundo a partir da beirada: branco de dentro do escudo fica. Os pontos de
// transição ganham transparência conforme se afastam da cor do fundo.
function recorta(im, f) {
  const { data, width: w, height: h } = im, visto = new Uint8Array(w * h), fila = [];
  const longe = (i) => Math.hypot(data[i * 4] - f[0], data[i * 4 + 1] - f[1], data[i * 4 + 2] - f[2]);
  const entra = (i) => { if (!visto[i]) { visto[i] = 1; fila.push(i); } };
  for (let x = 0; x < w; x++) { entra(x); entra((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { entra(y * w); entra(y * w + w - 1); }
  while (fila.length) {
    const i = fila.pop(), d = longe(i), x = i % w;
    if (d > 130) continue;
    data[i * 4 + 3] = d < 40 ? 0 : Math.round(((d - 40) / 90) * 255);
    if (d > 60) continue;
    if (x) entra(i - 1); if (x < w - 1) entra(i + 1); if (i >= w) entra(i - w); if (i < w * (h - 1)) entra(i + w);
  }
}

// Só o que está pintado, centrado no quadro.
function enquadra(im) {
  const { data, width: w, height: h } = im;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const [mesa, m] = canvas(w, h); m.putImageData(im, 0, 0);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = (LADO - 2 * MARGEM) / Math.max(cw, ch), [out, g] = canvas(LADO, LADO);
  g.drawImage(mesa, x0, y0, cw, ch, (LADO - cw * k) / 2, (LADO - ch * k) / 2, cw * k, ch * k);
  return guardaFigura(out.toDataURL('image/png'), out);
}

// arquivo: File ou Blob. Devolve { inteira, recortada }: chaves de figura (crests.js);
// recortada é null se não havia fundo liso. O que não serve vira { recusa: 'frase' }.
export async function leEscudo(arquivo) {
  let url = null;
  try {
    if (!arquivo || (arquivo.type && !arquivo.type.startsWith('image/'))) throw new Recusa('Isso não é uma imagem. Use um arquivo PNG, JPG, WebP ou SVG.');
    if (arquivo.size > PESO) throw new Recusa('Essa imagem é pesada demais. Use uma de até 30 MB.');
    url = URL.createObjectURL(arquivo);
    const fig = await abre(url), fw = fig.naturalWidth || LADO, fh = fig.naturalHeight || LADO;
    // Desenho em vetor não tem tamanho certo: cresce até a mesa. Foto pequena fica como é.
    const k = arquivo.type === 'image/svg+xml' ? MESA / Math.max(fw, fh) : Math.min(1, MESA / Math.max(fw, fh)), w = Math.max(3, Math.round(fw * k)), h = Math.max(3, Math.round(fh * k)), [, g] = canvas(w, h);
    g.drawImage(fig, 0, 0, w, h);
    const im = g.getImageData(0, 0, w, h), fundo = corDoFundo(im), inteira = enquadra(im);
    if (!inteira) throw new Recusa('Essa imagem está vazia. Escolha outra.');
    if (!fundo) return { inteira, recortada: null };
    recorta(im, fundo);
    return { inteira, recortada: enquadra(im) };
  } catch (e) {
    return { recusa: e instanceof Recusa ? e.message : 'Não deu para abrir essa imagem. Tente salvar como PNG ou JPG.' };
  } finally { if (url) URL.revokeObjectURL(url); }
}
