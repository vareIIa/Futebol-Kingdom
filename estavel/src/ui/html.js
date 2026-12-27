// Montagem de HTML em texto: escape e atributos.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

// { 'data-x': 1, hidden: true, title: null } → ' data-x="1" hidden'
export const attrs = (o) => Object.entries(o).map(([k, v]) => (v == null || v === false ? '' : v === true ? ` ${k}` : ` ${k}="${esc(v)}"`)).join('');

// Atributos de um item que recebe foco (o que cada um faz está em panel.js).
//   id foco · act ação ao confirmar · adj valor que esquerda/direita mudam · muda verbo delas
//   off motivo de estar desativado · ok verbo na barra de comandos
//   first recebe o foco ao abrir a tela · data { chave: valor } → data-chave
export function nav({ id, act, adj, muda, off, ok, first, data } = {}) {
  const o = { 'data-nav': id, 'data-act': act, 'data-adj': adj, 'data-muda': muda, 'data-off': off || null, 'data-ok': ok, 'data-default': !!first };
  for (const k in data || {}) o[`data-${k}`] = data[k];
  return attrs(o);
}
