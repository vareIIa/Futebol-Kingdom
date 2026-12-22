// O que se escolhe em cada aba. As de aparência saem de LOOK_SECTIONS e LOOK_OPTIONS:
// opção nova lá aparece aqui sozinha, no grupo que ela disser (`group`).
import { LOOK_SECTIONS, LOOK_OPTIONS } from '../../../data/looks.js';

export const optionById = (id) => LOOK_OPTIONS.find((o) => o.id === id) || null;
// O valor como está em LOOK_OPTIONS, a partir do texto que veio do HTML.
export const valueOf = (o, text) => { const v = o.values.find((x) => String(x.value) === String(text)); return v ? v.value : undefined; };
// Grade com foto só onde a foto diz mais que o nome (e a vitrine tem a vista).
export const pictured = (o) => o.type === 'choice' && o.values.length > 4 && (o.view === 'rosto' || o.view === 'pes');

// Partes de uma aba de aparência: [{ id, label, opts }].
function lookParts(section) {
  const out = [];
  for (const o of LOOK_OPTIONS) {
    if (o.section !== section) continue;
    let part = out.find((x) => x.label === o.group);
    if (!part) out.push(part = { id: o.id, label: o.group, opts: [] });
    part.opts.push(o);
  }
  return out;
}

const only = (id, label) => ({ id, label, opts: [] });
// Abas da criação. O técnico não escolhe chuteira nem posição.
export function tabsFor(kind) {
  const tabs = LOOK_SECTIONS.map((s) => {
    let parts = lookParts(s.id);
    if (s.id === 'corpo') parts = [{ id: 'fisico', label: 'Altura e porte', opts: parts.flatMap((x) => x.opts) }];
    if (s.id === 'uniforme') parts = [only('camisa', 'Camisa'), ...parts];
    return { ...s, parts };
  });
  const all = [{ id: 'doc', label: 'Documento', parts: [only('doc', 'Documento')] }, ...tabs,
    { id: 'campo', label: 'Em campo', parts: [only('funcao', 'Posição e estilo'), only('gol', 'Comemoração')] }];
  return kind === 'tecnico' ? all.filter((t) => t.id !== 'uniforme' && t.id !== 'campo') : all;
}
