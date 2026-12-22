// Em campo: o gramado com as posições, os estilos, o radar de atributos e o que a
// altura muda. Os números são os da carreira (previewPlayer), sem sorteio.
import { esc, nav, radar, item, selector, meter } from '../../kit.js';
import { previewPlayer } from '../../../career/index.js';
import { POSITIONS, positionOf } from '../../../data/craques.js';
import { footName, meters } from './carta.js';

// Onde cada posição fica no desenho (%): o time ataca para a direita.
const SPOT = { ZAG: [13, 50], LD: [21, 85], LE: [21, 15], VOL: [31.5, 50], MC: [50, 50], MEI: [68.5, 50], PD: [77, 85], PE: [77, 15], ATA: [88, 50] };
// Número de costume da posição, para quem ainda não escolheu o seu.
export const USUAL = { ZAG: 3, LD: 2, LE: 6, VOL: 5, MC: 8, MEI: 10, PD: 7, PE: 11, ATA: 9 };

const LINES = `<svg class="gramado" viewBox="0 0 164 100" preserveAspectRatio="none" aria-hidden="true"><g class="faixas">${[0, 2, 4, 6].map((i) => `<rect x="${i * 20.5}" width="20.5" height="100"/>`).join('')}</g>
  <g class="cal"><rect x="2" y="2.5" width="160" height="95"/><path d="M82 2.5v95M2 25h22v50H2M2 38h8v24H2M162 25h-22v50h22M162 38h-8v24h8"/><circle cx="82" cy="50" r="13"/><path d="M24 42a11 11 0 0 1 0 16M140 42a11 11 0 0 0 0 16"/></g></svg>`;

export function pitch(c) {
  return `<div class="campinho" data-group="pos">${LINES}${POSITIONS.map((P) => {
    const [x, y] = SPOT[P.id] || [50, 50], on = P.id === c.pos;
    return `<button type="button" class="posto${on ? ' escolhido' : ''}" style="left:${x}%;top:${y}%"${nav({ id: `pos:${P.id}`, act: 'pick', first: on || (!c.pos && P.id === 'MC'), data: { key: 'pos', value: P.id, desc: `${P.label}: de ${meters(P.height[0]).replace(' m', '')} a ${meters(P.height[1])}` } })} aria-label="${esc(P.label)}"><b>${P.id}</b></button>`;
  }).join('')}</div>`;
}

export function functionPart(c) {
  const P = positionOf(c.pos);
  if (!P) return `${pitch(c)}<p class="recado">Escolha onde ele joga. A posição decide os atributos, a altura possível e os estilos.</p>`;
  return `${pitch(c)}<h3 class="secao">${esc(P.label)}</h3><div class="estilos" data-group="style">${P.styles.map((s) => item({ id: `style:${s.id}`, act: 'pick', title: s.label, sub: s.desc, cls: s.id === c.style ? 'escolhido' : '', data: { key: 'style', value: s.id, desc: '' } })).join('')}</div>
    ${selector({ id: 'foot', label: 'Pé bom', value: footName(c.foot), at: c.foot === 'L' ? 0 : 1, count: 2, desc: 'O outro pé sai mais fraco e torto; dá para treinar na carreira.' })}`;
}

// ---------- atributos ----------

// Seis pontas: doze eixos não se leem de longe. Cada ponta é a média de dois.
const AXES = [['Velocidade', 'pace', 'accel'], ['Finalização', 'shooting', 'composure'], ['Passe', 'passing', 'vision'], ['Drible', 'dribbling', 'firstTouch'], ['Defesa', 'tackling', 'heading'], ['Físico', 'strength', 'stamina']];
const sheet = (c) => { const v = previewPlayer(c), a = Object.fromEntries(v.attrs.map((x) => [x.id, x.value])); return { ...v, a, axes: AXES.map(([label, x, y]) => ({ label, value: (a[x] + a[y]) / 2 })) }; };

const star = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.6l2.6 5.5 6 .8-4.4 4.1 1.1 6L10 15.1 4.7 18l1.1-6L1.4 7.9l6-.8z"/></svg>';
// now: o que está à mostra no boneco (prévia) · fixed: o que já foi escolhido, que
// fica tracejado quando a prévia é outra.
export function attrPanel(now, fixed) {
  if (!now.pos) return '';
  const v = sheet(now), P = positionOf(now.pos), S = P.styles.find((s) => s.id === now.style) || P.styles[0];
  const other = fixed.pos && (fixed.pos !== now.pos || fixed.style !== now.style || fixed.height !== now.height) ? sheet(fixed) : null;
  return `<section class="atributos papel"><header><div><b>${esc(P.label)}</b><span>${esc(S.label)}</span></div><p class="nota"><b class="num">${v.ovr}</b><span>Nota inicial</span></p></header>
    ${radar({ size: 424, min: 15, max: 80, values: v.axes.map((x, i) => ({ ...x, compare: other ? other.axes[i].value : undefined })) })}
    <p class="fintas"><span>Dribles</span><i aria-label="${v.stars} de 5">${[1, 2, 3, 4, 5].map((n) => (n <= v.stars ? `<em>${star}</em>` : star)).join('')}</i>${other ? '<small>Tracejado: como está agora</small>' : ''}</p></section>`;
}

// ---------- altura ----------

const TALL = [['strength', 'Força'], ['heading', 'Cabeceio'], ['accel', 'Arranque'], ['dribbling', 'Drible']];
export const heightRange = (c) => { const P = positionOf(c.pos); return P ? P.height : c.kind === 'tecnico' ? [1.6, 1.95] : [1.66, 1.96]; };
export function heightEffect(c) {
  const P = positionOf(c.pos);
  if (c.kind === 'tecnico') return '';
  if (!P) return '<p class="recado">A altura mexe na força, na bola aérea e no arranque. Escolha a posição em Em campo para ver quanto.</p>';
  const mid = Math.round((P.height[0] + P.height[1]) * 50) / 100, h = c.height || mid, a = sheet({ ...c, height: h }).a, b = sheet({ ...c, height: mid }).a, k = (h - mid) / 0.1, who = P.label.toLowerCase();
  const text = k > 0.3 ? `Alto para ${who}: ganha no corpo e no alto, mas demora mais a arrancar.` : k < -0.3 ? `Baixo para ${who}: arranca e dribla melhor, mas perde no corpo e no alto.` : `Altura comum para ${who}: quase não mexe nos atributos.`;
  return `<div class="efeito"><p>${esc(text)}</p>${TALL.map(([id, label]) => meter({ label, value: a[id], delta: a[id] - b[id] })).join('')}</div>`;
}
