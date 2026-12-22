// Peças das telas: funções que devolvem HTML. Nenhuma guarda estado nem escuta
// evento; quem cuida de foco, clique e ajuste é o Panel (atributos em html.js) e o
// que acontece fica no act/adjust de cada tela. Veja todas em tools/interface.html.
//
// Controles     button  letterList  item  tabsBar  selector  slider  swatches
//               optionGrid  textBox
// Dados         table (table.js)  meter  duelBar  radar  trend  fact
// Figuras       crest  kitArt  photo  signature  stamp
// Peças         cartaz  carteirinha  sumula  dialog  empty
import { esc, attrs, nav } from './html.js';
import { hex, themeOf, themeVars, GAME_THEME } from './theme.js';
import { glyph } from './controls.js';
import { nameLines } from './palco.js';
import { crestURL, kitColors, numberInk } from '../data/crests.js';

export { esc, attrs, nav } from './html.js';
export { table } from './table.js';
export { glyph } from './controls.js';
export { nameLines } from './palco.js';

let uid = 0;

// ---------- controles ----------

// Botão. strong: a ação principal da tela · small: menor · sub: segunda linha.
export function button({ label, sub, strong, small, cls = '', ...o }) {
  return `<button type="button" class="botao${strong ? ' botao-forte' : ''}${small ? ' botao-curto' : ''} ${cls}"${nav(o)}><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
}

// Lista composta como cartaz: cada item é uma linha que ocupa a largura toda.
// items: [{ id, label, act, size (altura da letra em rem), desc, off, data }]
export function letterList(items, { group = 'letreiro' } = {}) {
  return `<div class="letreiro" data-group="${group}" data-wrap>${items.map((it) => `<button type="button" class="letreiro-item"${nav({ ...it, data: { ...it.data, desc: it.desc } })}>${it.lines ? `<span class="letreiro-bloco">${it.lines.map((l) => `<span class="caber" data-fit="${it.size}">${esc(l)}</span>`).join('')}</span>` : `<span class="caber" data-fit="${it.size || 6}" data-fit-max="${it.size || 6}">${esc(it.label)}</span><i></i>`}</button>`).join('')}</div>`;
}

// Frase do item em foco (data-desc); o Panel mantém em dia.
export const describe = (text = '') => `<p class="descricao" data-describe>${esc(text)}</p>`;

// Linha de lista: figura à esquerda, título, detalhe e valor à direita (HTML).
export function item({ title, sub, media = '', end = '', cls = '', ...o }) {
  return `<button type="button" class="item ${cls}"${nav(o)}>${media ? `<span class="item-figura">${media}</span>` : ''}<span class="item-texto"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${end ? `<span class="item-fim">${end}</span>` : ''}</button>`;
}

// Abas (LB/RB, Q/E). items: [{ id, label }]. O flow põe sozinho as de def.tabs().
export function tabsBar({ items, current }, family) {
  return `<nav class="abas">${glyph('prev', family)}${items.map((t) => `<button type="button" tabindex="-1" class="aba${t.id === current ? ' ativa' : ''}" data-act="__tab" data-tab="${esc(t.id)}"${t.id === current ? ' aria-current="page"' : ''}>${esc(t.label)}</button>`).join('')}${glyph('next', family)}</nav>`;
}

const arrow = (d) => `<button type="button" class="valor-seta" data-adjust="${d}" tabindex="-1" aria-label="${d < 0 ? 'Anterior' : 'Próximo'}"><svg viewBox="0 0 12 20" aria-hidden="true"><path d="${d < 0 ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'}"/></svg></button>`;

// Seletor: esquerda e direita trocam o valor. value: texto; html: já montado.
// at/count (opcional): posição na lista, desenhada como traços embaixo do valor.
export function selector({ id, label, value, html, desc, at, count, ...o }) {
  const dots = count > 1 && count <= 12 ? `<i class="valor-passos">${Array.from({ length: count }, (_, i) => `<i${i === at ? ' class="on"' : ''}></i>`).join('')}</i>` : '';
  return `<div class="valor" role="spinbutton"${nav({ id, adj: id, ...o, data: { desc, ...o.data } })}><span class="valor-nome">${esc(label)}</span><span class="valor-caixa">${arrow(-1)}<span class="valor-atual"><b>${html ?? esc(value)}</b>${dots}</span>${arrow(1)}</span></div>`;
}

// Liga e desliga: um seletor de dois valores com a caixa marcada.
export const toggle = ({ value, on = 'Ligado', off = 'Desligado', ...o }) => selector({ ...o, value: value ? on : off, at: value ? 1 : 0, count: 2 });

// Controle deslizante. Esquerda/direita chamam adjust(id, ±1); no mouse, clicar ou
// arrastar no trilho chama set(id, 0..1).
export function slider({ id, label, value, min = 0, max = 100, unit = '', desc, text, ...o }) {
  const k = (value - min) / (max - min || 1);
  return `<div class="valor" role="slider" aria-valuenow="${value}"${nav({ id, adj: id, ...o, data: { desc, ...o.data } })}><span class="valor-nome">${esc(label)}</span><span class="valor-caixa"><span class="regua" data-track="${esc(id)}" style="--k:${k.toFixed(4)}"><i></i></span><b class="regua-num">${text ?? `${value}${unit}`}</b></span></div>`;
}

// Amostras de cor. colors: [{ value, color: 0xrrggbb, accent (2ª cor), label }]. Cada uma recebe
// foco (id:valor) e chama act com el.dataset.value.
export function swatches({ id, colors, value, act = 'pick', cols = 8 }) {
  return `<div class="amostras" data-group="${esc(id)}" style="--n:${cols}">${colors.map((c) => {
    const on = c.value === value, dark = themeInk(c.color);
    return `<button type="button" class="amostra${on ? ' escolhida' : ''}" style="--cor:${hex(c.color)};--cor2:${hex(c.accent ?? c.color)};--marca:${dark}"${nav({ id: `${id}:${c.value}`, act, first: on, data: { value: c.value, key: id, desc: c.label } })} aria-label="${esc(c.label)}" aria-pressed="${on}">${on ? '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg>' : ''}</button>`;
  }).join('')}</div>`;
}
const themeInk = (c) => ((0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) > 140 ? '#15181c' : '#f3f5f4');

// Grade de opções com miniatura. options: [{ value, label, media (HTML), off }].
export function optionGrid({ id, options, value, act = 'pick', cols = 4, cls = '' }) {
  return `<div class="grade ${cls}" data-group="${esc(id)}" style="--n:${cols}">${options.map((c) => `<button type="button" class="opcao${c.value === value ? ' escolhida' : ''}"${nav({ id: `${id}:${c.value}`, act, off: c.off, first: c.value === value, data: { value: c.value, key: id, desc: c.desc } })}>${c.media ? `<span class="opcao-figura">${c.media}</span>` : ''}<span class="opcao-nome">${esc(c.label)}</span></button>`).join('')}</div>`;
}

// Campo de texto e teclado na tela. O teclado só aparece para quem está no
// controle; no teclado de verdade o campo recebe a digitação direto (flow.prompt).
const KEYS = ['QWERTYUIOP', 'ASDFGHJKLÇ', "ZXCVBNM-'.", 'ÁÂÃÀÉÊÍÓÔÕ', 'ÚÜÑ'];
export function textBox({ value, label, max = 24, note = '', bad = false, keyboard = false, upper = true }) {
  const field = keyboard
    ? `<div class="campo-linha" aria-live="polite"><span>${esc(value)}</span><i class="cursor"></i></div>`
    : `<input id="textField" class="campo-linha" type="text" maxlength="${max}" value="${esc(value)}" autocomplete="off" spellcheck="false" data-nav="field" data-act="done">`;
  const cap = (c) => (upper ? c : c.toLocaleLowerCase('pt-BR'));
  const board = !keyboard ? '' : `<div class="teclas" data-group="teclas" data-geo>${KEYS.map((row) => [...row].map((c) => `<button type="button"${nav({ id: `k:${c}`, act: 'key', data: { key: cap(c) }, ok: 'Escrever', first: c === 'G' })}>${esc(cap(c))}</button>`).join('')).join('')}
    <button type="button" class="t2"${nav({ id: 'k:shift', act: 'shift', ok: 'Trocar' })}>${upper ? 'minúsculas' : 'MAIÚSCULAS'}</button><button type="button" class="t2"${nav({ id: 'k:space', act: 'key', data: { key: ' ' }, ok: 'Espaço' })}>Espaço</button><button type="button" class="t3"${nav({ id: 'k:done', act: 'done', ok: 'Pronto' })}>Pronto</button></div>`;
  return `<div class="campo${bad ? ' campo-erro' : ''}"><label class="campo-nome">${esc(label)}</label>${field}<p class="campo-nota"><span>${esc(note)}</span><span class="num">${[...value].length}/${max}</span></p>${board}</div>`;
}

// ---------- dados ----------

// Barra de medida: número e régua. delta: variação (+2, −1) · max 99 por padrão.
export function meter({ label, value, max = 99, delta = 0, text }) {
  const d = Math.round(delta);
  return `<div class="medida"><span class="medida-nome">${esc(label)}</span><span class="medida-barra" style="--k:${Math.max(0, Math.min(1, value / max)).toFixed(3)}"><i></i></span><b class="medida-num">${text ?? Math.round(value)}</b>${d ? `<em class="${d > 0 ? 'sobe' : 'cai'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</em>` : ''}</div>`;
}

// Uma medida dos dois lados: barras que saem do meio. a e b já como texto; na e nb
// são os números que dão o comprimento (se faltarem, saem do texto).
export function duelBar({ label, a, b, na, nb }) {
  const n = (v, x) => (x != null ? x : parseFloat(String(v).replace(',', '.')) || 0);
  const x = n(a, na), y = n(b, nb), t = Math.max(1e-6, x + y);
  return `<div class="duelo-linha"><b class="${x > y ? 'maior' : ''}">${esc(a)}</b><span class="duelo-nome">${esc(label)}</span><b class="${y > x ? 'maior' : ''}">${esc(b)}</b><span class="duelo-barras" style="--a:${(x / t).toFixed(3)};--b:${(y / t).toFixed(3)}"><i></i><i></i></span></div>`;
}

// Radar de atributos. values: [{ label, value, compare }] (0 a max), 3 a 8 eixos.
export function radar({ values, max = 99, min = 30, size = 320 }) {
  const n = values.length, R = 100, k = (v) => Math.max(0.04, (Math.min(max, v) - min) / (max - min));
  const pt = (i, r) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [Math.cos(a) * r, Math.sin(a) * r]; };
  const poly = (f) => values.map((v, i) => pt(i, f(v) * R).map((c) => c.toFixed(1)).join(',')).join(' ');
  const rings = [0.25, 0.5, 0.75, 1].map((q) => `<polygon points="${values.map((_, i) => pt(i, q * R).map((c) => c.toFixed(1)).join(',')).join(' ')}"/>`).join('');
  const labels = values.map((v, i) => {
    const [x, y] = pt(i, R + 15), anchor = Math.abs(x) < 12 ? 'middle' : x > 0 ? 'start' : 'end';
    return `<text x="${x.toFixed(1)}" y="${(y + (Math.abs(x) < 12 ? (y < 0 ? -9 : 14) : 0)).toFixed(1)}" text-anchor="${anchor}">${esc(v.label)}<tspan x="${x.toFixed(1)}" dy="15" class="num">${Math.round(v.value)}</tspan></text>`;
  }).join('');
  return `<svg class="radar" viewBox="-178 -142 356 284" style="width:${size / 16}rem" role="img" aria-label="${esc(values.map((v) => `${v.label} ${Math.round(v.value)}`).join(', '))}">
    <g class="radar-fio">${rings}${values.map((_, i) => { const [x, y] = pt(i, R); return `<line x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('')}</g>
    ${values.some((v) => v.compare != null) ? `<polygon class="radar-outro" points="${poly((v) => k(v.compare ?? min))}"/>` : ''}
    <polygon class="radar-area" points="${poly((v) => k(v.value))}"/><g class="radar-nome">${labels}</g></svg>`;
}

// Linha de evolução. points: números em ordem; from/to: rótulos das pontas.
export function trend({ points, from = '', to = '', min, max, height = 7 }) {
  if (points.length < 2) return `<div class="evolucao evolucao-vazia">Ainda sem histórico.</div>`;
  const lo = min ?? Math.min(...points), hi = max ?? Math.max(...points), W = 400, H = 100, pad = 10;
  const x = (i) => (i / (points.length - 1)) * W, y = (v) => H - pad - ((v - lo) / (hi - lo || 1)) * (H - 2 * pad);
  const d = points.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const last = points[points.length - 1], up = last - points[0];
  return `<figure class="evolucao"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${height}rem" aria-hidden="true"><path class="evolucao-area" d="${d}L${W} ${H}L0 ${H}Z"/><path class="evolucao-linha" d="${d}"/></svg>
    <i class="evolucao-ponto" style="top:${((y(last) / H) * height).toFixed(2)}rem"></i><figcaption><span>${esc(from)} <b class="num">${points[0]}</b></span><span class="${up > 0 ? 'sobe' : up < 0 ? 'cai' : ''}">${up > 0 ? '▲' : up < 0 ? '▼' : '='} ${Math.abs(Math.round(up * 10) / 10)}</span><span>${esc(to)} <b class="num">${last}</b></span></figcaption></figure>`;
}

// Um dado solto com nome: [Valor grande, nome embaixo].
export const fact = (label, value) => `<div class="fato"><b>${value ?? '–'}</b><span>${esc(label)}</span></div>`;

// ---------- figuras ----------

export const crest = (team, px = 96, cls = '') => `<img class="escudo ${cls}" src="${crestURL(team, Math.round(px * Math.min(2, window.devicePixelRatio || 1)))}" alt="" width="${px}" height="${px}" style="width:${px / 16}rem;height:${px / 16}rem">`;

const SHIRT = 'M35 7C40 14 60 14 65 7L82 13L98 37L84 47L77 38L77 80L23 80L23 38L16 47L2 37L18 13Z';
// Uniforme inteiro (camisa com o padrão do clube, calção e meião). gk: o do goleiro;
// shirt: só a camisa, recortada como figurinha (prancheta e banco).
export function kitArt(kit, { h = 6, number = '', gk = false, shirt = false } = {}) {
  const id = `kt${++uid}`, s = hex(gk ? kit.gk : kit.shirt), p2 = hex(kit.p2 ?? kit.shirt), num = numberInk(kitColors(kit, gk), 'peito');
  const pat = gk ? 'liso' : kit.pattern || 'liso';
  const art = {
    liso: '',
    listras: [27, 41, 55, 69].map((x) => `<path d="M${x} 0h6v80h-6z"/>`).join(''),
    aros: [20, 40, 60].map((y) => `<path d="M23 ${y}h54v9h-54z"/>`).join(''),
    faixa: '<path d="M58 6h15L40 80H23v-6z"/>',
    ombros: '<path d="M0 0h100v26L77 27L50 34L23 27L0 26z"/>',
    mangas: '<path d="M0 0h20L25 38L16 50L0 40zM100 0H80L75 38L84 50L100 40z"/>',
    metade: '<path d="M50 0h50v80H50z"/>',
  }[pat] || '';
  return `<svg class="uniforme" viewBox="0 0 100 ${shirt ? 82 : 132}" style="height:${h}rem" aria-hidden="true"><defs><clipPath id="${id}"><path d="${SHIRT}"/></clipPath></defs>
    ${shirt ? `<path d="${SHIRT}" fill="none" stroke="#f3f5f4" stroke-width="11" stroke-linejoin="round"/>` : ''}<path d="${SHIRT}" fill="${s}"/><g clip-path="url(#${id})" fill="${p2}">${art}<path d="M23 38h9L28 80h-5zM77 38h-9L72 80h5z" fill="#000" opacity=".12"/></g>
    <path d="M35 7C40 14 60 14 65 7" fill="none" stroke="${hex(kit.trim ?? kit.shorts)}" stroke-width="3.5"/>
    ${number !== '' ? `<text x="50" y="${shirt ? 63 : 62}" text-anchor="middle" fill="${hex(num.fill)}"${num.wide ? ` stroke="${hex(num.line)}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"` : ''} class="uniforme-num"${shirt ? ' style="font-size:37px"' : ''}>${esc(number)}</text>` : ''}
    ${shirt ? '' : `<path d="M24 82H76L80 109H54L50 96L46 109H20Z" fill="${hex(kit.shorts)}"/><path d="M27 113h14v17H27zM59 113h14v17H59z" fill="${hex(kit.socks)}"/>`}
    <g fill="none" stroke="#15181c" stroke-width="${shirt ? 3 : 1.6}" stroke-linejoin="round"><path d="${SHIRT}"/>${shirt ? '' : '<path d="M24 82H76L80 109H54L50 96L46 109H20Z"/><path d="M27 113h14v17H27zM59 113h14v17H59z"/>'}</g></svg>`;
}

// Foto 3×4. O pedido vai para a vitrine e a imagem entra quando ficar pronta; até
// lá (ou sem vitrine) fica a silhueta. player: { look, kit, number, gk }.
let photoSource = null;
const photos = new Map(); // chave → dataURL (ou a promessa dela)
export const setPhotoSource = (fn) => { photoSource = fn; };
const photoKey = (player) => {
  const spec = { look: player.look, kit: player.kit, number: player.number, gk: !!player.gk, height: player.height }, key = JSON.stringify(spec);
  photoSpecs.set(key, spec);
  return key;
};
export function photo(player, { w = 9, cls = '' } = {}) {
  const key = photoKey(player), ready = photos.get(key);
  return `<span class="foto ${cls}" style="--w:${w}rem" data-photo="${esc(key)}"><svg viewBox="0 0 30 40" aria-hidden="true"><path d="M15 7a6.6 7.6 0 0 1 6.6 7.8c0 3.6-1.8 6.6-3.6 7.9v2.4c5 1.4 9 3 10 8.4L28.6 40H1.4L2 33.5c1-5.4 5-7 10-8.4v-2.4c-1.8-1.3-3.6-4.3-3.6-7.9A6.6 7.6 0 0 1 15 7z"/></svg>${typeof ready === 'string' ? `<img src="${ready}" alt="">` : ''}</span>`;
}
const photoSpecs = new Map();
function askPhoto(key) {
  if (!photos.has(key)) {
    const w = 180;
    if (photos.size > 240) { const old = photos.keys().next().value; photos.delete(old); photoSpecs.delete(old); }
    photos.set(key, Promise.resolve(photoSource(photoSpecs.get(key), { w, h: Math.round((w * 4) / 3) })).then((url) => { if (url) photos.set(key, url); else photos.delete(key); return url; }).catch(() => { photos.delete(key); }));
  }
  return photos.get(key);
}
// Adianta uma foto: quando a promessa resolve, photo() já a traz pronta.
export const loadPhoto = (player) => (photoSource ? Promise.resolve(askPhoto(photoKey(player))) : Promise.resolve(null));
// Chamado pelo Panel depois de desenhar: pede as fotos que faltam.
export function mountPhotos(root) {
  if (!photoSource) return;
  for (const el of root.querySelectorAll('[data-photo]')) {
    const key = el.dataset.photo;
    if (el.querySelector('img') || !photoSpecs.has(key)) continue;
    askPhoto(key);
    const put = (url) => { if (url && el.isConnected && !el.querySelector('img')) el.insertAdjacentHTML('beforeend', `<img src="${url}" alt="">`); };
    const got = photos.get(key);
    if (typeof got === 'string') put(got); else got.then(put);
  }
}

const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };

// Assinatura à caneta: o mesmo nome dá sempre o mesmo rabisco, com as hastes nas
// letras que têm haste.
export function signature(name, { h = 3 } = {}) {
  const t = String(name || '').normalize('NFD').replace(/[^A-Za-z ]/g, '');
  if (!t) return '';
  let s = hash(name) || 1;
  const r = () => ((s = Math.imul(s, 48271) >>> 0) / 4294967296);
  let x = 8, d = '';
  const base = 44, words = t.split(' ').filter(Boolean).slice(0, 3);
  for (const w of words) {
    const big = 24 + r() * 10;
    d += `M${x} ${base - big * 0.4}C${x - 6} ${base - big * 1.3} ${x + 15} ${base - big * 1.25} ${x + 9} ${base - big * 0.35}S${x - 7} ${base + 7} ${x + 13} ${base - 5}`;
    x += 13;
    for (const c of w.slice(1, 8).toLowerCase()) {
      const up = 'bdfhklt'.includes(c) ? 21 + r() * 7 : 6 + r() * 5, down = 'gjpqy'.includes(c) ? 15 + r() * 6 : 0, step = 6 + r() * 4;
      d += down ? `C${x + 3} ${base - 9} ${x + step} ${base - 7} ${x + step * 0.6} ${base + down * 0.5}S${x - 5} ${base + down} ${x + step} ${base - 3}`
        : `C${x + step * 0.5} ${base - up * 0.6} ${x + step * 0.9} ${base - up * 1.2} ${x + step * 0.4} ${base - up * 0.7}S${x + step * 0.4} ${base + 4} ${x + step} ${base - 3}`;
      x += step;
    }
    x += 7;
  }
  d += `C${x + 14} ${base - 14} ${x + 20} ${base + 6} ${x * 0.55} ${base + 13}S${x * 0.4} ${base + 8} ${x * 0.9} ${base + 9}`;
  return `<svg class="assinatura" viewBox="0 0 ${Math.ceil(x + 26)} 66" style="height:${h}rem" aria-hidden="true"><path d="${d}" transform="skewX(-12) translate(10 0)"/></svg>`;
}

// Carimbo redondo: texto em volta e no meio.
export function stamp({ around, center, r = 3.2, tilt = -12 }) {
  const id = `cb${++uid}`;
  return `<svg class="carimbo" viewBox="-60 -60 120 120" style="width:${r * 2}rem;--giro:${tilt}deg" aria-hidden="true"><defs><path id="${id}" d="M0 -42A42 42 0 1 1 -0.1 -42"/></defs><circle r="56"/><circle r="35"/><text class="carimbo-volta"><textPath href="#${id}" textLength="252">${esc(around)}</textPath></text><text y="7" text-anchor="middle" class="carimbo-meio">${esc(center)}</text></svg>`;
}

// ---------- peças de papel ----------

// Cartaz menor, dentro de uma tela: tintas do clube, bloco de letras e uma linha em
// cima e outra embaixo. lines: até três linhas (ou team, que usa o nome do clube).
export function cartaz({ team, theme, lines, top = '', bottom = '', size = 5, cls = '', media = '' }) {
  const t = theme || (team ? themeOf(team) : GAME_THEME), L = lines || (team ? nameLines(team.name) : []);
  return `<div class="cartaz ${cls}" style="${themeVars(t)}">${top ? `<p class="cartaz-topo">${top}</p>` : ''}<div class="cartaz-letra">${L.map((l) => `<span class="caber" data-fit="${size}">${esc(l)}</span>`).join('')}</div>${media}${bottom ? `<p class="cartaz-pe">${bottom}</p>` : ''}</div>`;
}

// Carteirinha de federação. fields: [[nome, valor]]; valor vazio vira linha
// pontilhada a preencher (a criação de personagem vai completando). sign: false, sem
// assinatura; texto, assina com ele em vez do nome de cima.
export function carteirinha({ player = {}, team, title = 'Atleta', name = '', fields = [], number, record, sign = true, seal, w = 34, cls = '' }) {
  const t = team ? themeOf(team) : GAME_THEME, reg = record ?? String(100000 + (hash(name + (team ? team.id : '')) % 899999)).replace(/(\d{3})$/, '.$1');
  return `<article class="carteirinha ${cls}" style="${themeVars(t)};width:${w}rem">
    <header>${team ? crest(team, 44) : ''}<span class="cart-orgao">Federação de Futebol Arcade</span><b>${esc(title)}</b></header>
    <div class="cart-corpo">${photo({ ...player, kit: player.kit || (team && team.kit) }, { w: 8.6 })}
      <div class="cart-dados"><p class="cart-nome${name ? '' : ' vago'}">${esc(name) || '&nbsp;'}</p>
        <dl>${fields.map(([k, v]) => `<div class="${v == null || v === '' ? 'vago' : ''}"><dt>${esc(k)}</dt><dd>${esc(v ?? '') || '&nbsp;'}</dd></div>`).join('')}</dl></div>
      ${number != null && number !== '' ? `<b class="cart-numero">${esc(number)}</b>` : ''}</div>
    <footer><span class="cart-assina">${sign && name ? signature(typeof sign === 'string' ? sign : name) : ''}<i>Assinatura</i></span><span class="cart-registro">Registro <b class="num">${esc(reg)}</b></span></footer>
    ${seal ? stamp({ around: seal.around || 'FEDERAÇÃO DE FUTEBOL ARCADE · ', center: seal.center || 'REGISTRADO' }) : ''}</article>`;
}

// Súmula: o papel do jogo. left/right: { team, name, score }; goals: [{ min, side: 0|1,
// name, note }]; rows: [[nome, a, b]]; info: linha de cima; result: o carimbo do fim
// (com ele, o árbitro assina embaixo).
export function sumula({ left, right, info = '', goals = [], rows = [], result = '', extra = '', cls = '' }) {
  const list = (side) => goals.filter((g) => g.side === side).map((g) => `<li><b class="num">${g.min}’</b><span>${esc(g.name)}${g.note ? ` <small>${esc(g.note)}</small>` : ''}</span></li>`).join('');
  const none = !goals.length ? `<p class="sum-semgols">${left.score + right.score ? 'Gols sem autor registrado.' : 'Sem gols.'}</p>` : '';
  const la = themeOf(left.team), lb = themeOf(right.team);
  return `<article class="sumula ${cls}" style="--a-club:${hex(la.main)};--b-club:${hex(lb.main)}">
    <header class="sum-topo"><b>Súmula</b><span>${info}</span></header>
    <div class="sum-placar"><div class="sum-time">${crest(left.team, 92)}<b>${esc(left.name || left.team.name)}</b></div>
      <p class="sum-gols num"><b>${left.score}</b><i>×</i><b>${right.score}</b></p>
      <div class="sum-time direita"><b>${esc(right.name || right.team.name)}</b>${crest(right.team, 92)}</div></div>
    ${none || `<div class="sum-autores"><ul>${list(0)}</ul><ul class="direita">${list(1)}</ul></div>`}
    <div class="sum-dados">${rows.map(([k, a, b]) => duelBar({ label: k, a, b })).join('')}</div>${extra}
    ${result ? `<footer class="sum-fim"><span class="cart-assina">${signature(`${left.team.id} Arbitro ${right.team.id}`, { h: 2.3 })}<i>Assinatura do árbitro</i></span><b class="sum-carimbo">${esc(result)}</b></footer>` : ''}</article>`;
}

// Miolo de um diálogo (o flow abre e fecha: flow.confirm, flow.prompt, flow.modal).
export function dialog({ title, text = '', body = '', buttons = '', wide = false }) {
  return `<div class="dialogo${wide ? ' dialogo-largo' : ''}" role="dialog" aria-modal="true"><h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}${body}<div class="dialogo-botoes" data-group="dialogo">${buttons}</div></div>`;
}

// Lugar vazio: o que falta e o que fazer.
export const empty = (title, text = '') => `<div class="vazio"><b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ''}</div>`;
