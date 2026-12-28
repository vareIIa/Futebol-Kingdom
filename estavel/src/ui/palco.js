// O palco das telas: o degradê de três tintas, a letra gigante impressa nele e os
// jogadores da vitrine na frente. As telas só descrevem a cena (flow.js, scene()):
//
//   { print, quadro, models, props, view, side, cut, up, zoom, alvo, avanca }
//   print   o que está impresso no fundo, em dados:
//           { kind: 'letras', lines: ['FUTEBOL', 'ARCADE'], box: [x0, y0, x1, y1] }
//           { kind: 'duelo', a: time, b: time, box: [y0, y1], w }  (duas metades rasgadas;
//           w: largura de cada nome, para sobrar meio de tela para os jogadores)
//           { kind: 'lugar', id, hora, ...o que o lugar pedir }   (arte/lugares.js)
//           { kind: 'quadra', id, hora, duelo }    (screens/online/arte/lugares.js)
//           { kind: 'cidade', paisagem, hora, cor }                (arte/cidade.js)
//           { kind: 'vitrine', tipo, id, cor, hora, paisagem }     (arte/objetos.js)
//           box em fração da tela; color, worn e align são os de type.js. Nos quatro
//           últimos o tema da tela é temaDaHora(hora): o céu do desenho é o degradê
//   quadro  { zoom, x, y }: a câmera enquadra um pedaço do desenho, que se mexe com ela
//   models  bonecos de showcase.show() (docs/contrato.md) · view, side,
//           cut, up, zoom, alvo e avanca: os de showcase.view()
//   props   objetos em volta deles (taça, armário, mesa...): os de showcase.props()
//
// O desenho do fundo é um canvas só: com a vitrine ligada ele vai para trás do
// jogador; sem ela, fica no próprio DOM.
import { GAME_THEME, themeOf, themeOfInks, hex, mixLab } from './theme.js';
import { printLines, onFont } from './type.js';
import { HORAS } from './arte/traco.js';
import { pintaLugar } from './arte/lugares.js';
import { pintaCidade } from './arte/cidade.js';
import { pintaVitrine } from './arte/objetos.js';
import { pintaQuadra } from './screens/online/arte/lugares.js';

const LITTLE = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o']);

// Nome do clube em até três linhas de cartaz; "da", "do" ficam com a palavra seguinte.
export function nameLines(name, max = 3) {
  const words = name.split(' ');
  const parts = [];
  let hold = '';
  for (const w of words) { if (LITTLE.has(w.toLowerCase())) hold += `${w} `; else { parts.push(hold + w); hold = ''; } }
  if (hold) parts.push(hold.trim());
  while (parts.length > max) { // junta o par mais curto
    let k = 0;
    for (let i = 1; i < parts.length - 1; i++) if ((parts[i] + parts[i + 1]).length < (parts[k] + parts[k + 1]).length) k = i;
    parts.splice(k, 2, `${parts[k]} ${parts[k + 1]}`);
  }
  return parts.map((s) => s.toLocaleUpperCase('pt-BR'));
}

// O céu de cada hora como tintas da tela, e a luz que ele põe nos bonecos.
export const temaDaHora = (hora) => themeOfInks(hora, HORAS[hora].ceu);
const LUZ = {
  madrugada: { cor: 0xffc79a, forca: 1.55, enche: 0x7f90e8, encheForca: 0.95, ceu: 0.36, ambiente: 0.3 },
  manha: { cor: 0xfff0d8, forca: 2.35, enche: 0xcfe6ff, encheForca: 0.8, ceu: 0.46, ambiente: 0.44 },
  tarde: { cor: 0xffc27a, forca: 2.3, enche: 0xffb9a0, encheForca: 0.6, ceu: 0.4, ambiente: 0.36 },
  noite: { cor: 0xffcf9c, forca: 1.6, enche: 0x8c86ff, encheForca: 0.9, ceu: 0.34, ambiente: 0.28 },
};

function fillInks(g, theme, x, y, w, h) {
  const gr = g.createLinearGradient(0, y, 0, y + h);
  // O canvas mistura em RGB: paradas no meio do caminho acompanham a mistura da vitrine.
  const n = theme.inks.length - 1;
  for (let i = 0; i < n; i++) for (let k = i ? 1 : 0; k <= 6; k++) gr.addColorStop((i + k / 6) / n, hex(mixLab(theme.inks[i], theme.inks[i + 1], k / 6)));
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}

// Borda rasgada entre dois cartazes colados: de cima a baixo, com o branco do papel.
function tornPath(g, x0, x1, H, amp, seed) {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
  const n = Math.max(24, Math.round(H / 14));
  let j = 0;
  const pts = [];
  for (let i = 0; i <= n; i++) { j = j * 0.7 + r() * amp; pts.push([x0 + ((x1 - x0) * i) / n + j, (H * i) / n]); }
  return pts;
}

const PRINTS = {
  letras(g, W, H, theme, p) {
    const [x0, y0, x1, y1] = p.box || [0.04, 0.06, 0.96, 0.9];
    printLines(g, p.lines, { x: x0 * W, y: y0 * H, w: (x1 - x0) * W, h: (y1 - y0) * H, color: p.color ?? theme.type, worn: p.worn ?? 0.6, align: p.align });
  },
  duelo(g, W, H, theme, p) {
    const ta = themeOf(p.a), tb = themeOf(p.b), [y0, y1] = p.box || [0.1, 0.55];
    const u = Math.min(W / 1920, H / 1080), xt = W * 0.535, xb = W * 0.465;
    fillInks(g, ta, 0, 0, W, H);
    const edge = tornPath(g, xt, xb, H, 9 * u, 4211), fringe = tornPath(g, xt - 7 * u, xb - 7 * u, H, 12 * u, 977);
    const right = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineTo(W, H); g.lineTo(W, 0); g.closePath(); };
    // Sombra curta do papel de cima, a fibra branca do rasgo e o segundo cartaz.
    g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 14 * u; g.shadowOffsetX = -3 * u; g.fillStyle = '#f3f5f4'; right(fringe); g.fill(); g.restore();
    g.save(); right(edge); g.clip(); fillInks(g, tb, 0, 0, W, H); g.restore();
    // Letras num canvas à parte: as falhas de tinta não podem furar o papel.
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const q = c.getContext('2d'), m = W * 0.035, w = W * (p.w || 0.395);
    const side = (team, t, x, w) => printLines(q, nameLines(team.name), { x, y: y0 * H, w, h: (y1 - y0) * H, color: t.type, worn: 0.6, align: p.align || 'middle' });
    side(p.a, ta, m, w);
    side(p.b, tb, W - m - w, w);
    g.drawImage(c, 0, 0);
  },
  lugar(g, W, H, theme, p) { pintaLugar(g, W, H, p); },
  quadra(g, W, H, theme, p) { pintaQuadra(g, W, H, p); },
  cidade(g, W, H, theme, p) { pintaCidade(g, W, H, p); },
  vitrine(g, W, H, theme, p) { pintaVitrine(g, W, H, p); },
};

export class Palco {
  constructor(el, showcase) {
    this.el = el; this.showcase = showcase;
    this.canvas = document.createElement('canvas');
    el.append(this.canvas);
    this.theme = GAME_THEME; this.scene = null; this.key = ''; this.off = false;
    window.addEventListener('resize', () => { clearTimeout(this.timer); this.timer = setTimeout(() => this.paint(), 60); });
    onFont(() => this.paint());
  }

  // Troca tintas e cena. Não refaz o que não mudou: as telas chamam a cada redesenho.
  set(theme, scene) {
    const look = JSON.stringify([theme.inks, scene && scene.print]), cast = JSON.stringify(scene && scene.models || null);
    const cam = JSON.stringify(scene && [scene.view, scene.side, scene.cut, scene.up, scene.zoom, scene.alvo, scene.avanca, scene.quadro]);
    const S = this.showcase, props = JSON.stringify((scene && scene.models && scene.models.length && scene.props) || []);
    this.theme = theme; this.scene = scene;
    if (cast !== this.cast) {
      this.cast = cast;
      if (scene && scene.models && scene.models.length) { S.show(scene.models); this.cam = null; } else S.clear();
    }
    if (props !== this.props) { this.props = props; S.props(JSON.parse(props)); }
    if (scene && scene.models && cam !== this.cam) { this.cam = cam; S.view(scene.view || 'corpo', { side: scene.side ?? 'right', cut: scene.cut !== false, up: scene.up, zoom: scene.zoom, alvo: scene.alvo, avanca: scene.avanca }); S.quadro(scene.quadro || null); }
    if (look !== this.key || this.live !== S.active) { this.key = look; this.paint(); }
  }

  // Campo à mostra (pausa, intervalo, fim, opções de imagem): o palco sai da frente.
  hide(off) { if (off !== this.off) { this.off = off; this.el.classList.toggle('fora', off); } }

  paint() {
    const S = this.showcase, c = this.canvas, p = this.scene && this.scene.print;
    this.live = S.active;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const W = Math.round(window.innerWidth * dpr), H = Math.round(window.innerHeight * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    if (p) PRINTS[p.kind](g, W, H, this.theme, p);
    this.el.classList.toggle('atras', !!S.active);
    if (S.active) S.setBackdrop(this.theme.inks, { print: p ? c : null, luz: p && LUZ[p.hora] });
  }
}
