// Tabela de linhas focáveis com cabeçalho fixo. Só as linhas perto da vista vão
// para o DOM (janela): um mercado com 800 jogadores custa o mesmo que um de 30.
//
//   table({
//     id: 'mercado',                       // também é o grupo de foco
//     cols: [{ key, label, w, align, sort, html(row, i) }],   // w: coluna do CSS grid ('1fr', '5rem')
//     rows, rowId: (r) => r.id,
//     act: 'abrir',                        // ação ao confirmar uma linha (el.dataset.row = id)
//     current: id,                         // linha marcada (o meu clube, o meu jogador)
//     sort: { key, dir },                  // seta no cabeçalho; clicar chama act 'sort' com el.dataset.col
//     off: (r) => 'motivo' | null,         // linha desativada, com o motivo
//     adj: (r) => 'chave' | null,          // esquerda/direita mudam um valor da linha
//     mark: (r) => 'sobe' | 'cai' | '',    // faixa na borda da linha (classe)
//     empty: 'Nenhum jogador com esse filtro.',
//   })
// data-nav de cada linha: `${id}:${rowId}`. O Panel chama syncTables() depois de
// desenhar a tela, ao rolar e ao mover o foco.
import { esc } from './html.js';

const TABLES = new Map(); // id → spec da última vez que foi desenhada
const EXTRA = 12;         // linhas além da vista, para o foco sempre achar a próxima

export function table(spec) {
  const s = { rowId: (r) => r.id, ...spec };
  TABLES.set(s.id, s);
  const head = s.cols.map((c) => {
    const on = s.sort && s.sort.key === c.key, tag = c.sort ? 'button' : 'span';
    return `<${tag} class="${c.align === 'right' ? 'dir ' : c.align === 'center' ? 'meio ' : ''}${on ? 'ativa' : ''}"${c.sort ? ` type="button" tabindex="-1" data-act="sort" data-col="${c.key}"` : ''}${on ? ` aria-sort="${s.sort.dir < 0 ? 'descending' : 'ascending'}"` : ''}>${c.label ?? ''}${on ? `<i class="seta">${s.sort.dir < 0 ? '▼' : '▲'}</i>` : ''}</${tag}>`;
  }).join('');
  const body = s.rows.length
    ? `<div class="tabela-janela" style="height:calc(${s.rows.length} * var(--linha-h))"></div>`
    : `<p class="tabela-vazia">${esc(s.empty || 'Nada para mostrar.')}</p>`;
  return `<div class="tabela ${s.cls || ''}" role="table" data-table="${esc(s.id)}" data-group="${esc(s.id)}" style="--cols:${s.cols.map((c) => c.w || '1fr').join(' ')}">
    <div class="tabela-cab" role="row">${head}</div>
    <div class="tabela-corpo" data-scroll="${esc(s.id)}">${body}</div></div>`;
}

function rowHTML(s, r, i) {
  const id = s.rowId(r, i), off = s.off && s.off(r), adj = s.adj && s.adj(r);
  const cells = s.cols.map((c) => `<span role="cell" class="${c.align === 'right' ? 'dir ' : c.align === 'center' ? 'meio ' : ''}${c.cls || ''}">${c.html ? c.html(r, i) : esc(r[c.key] ?? '')}</span>`).join('');
  return `<div class="linha ${s.mark ? s.mark(r, i) || '' : ''}${s.current != null && s.current === id ? ' minha' : ''}" role="row" data-nav="${esc(s.id)}:${esc(id)}" data-row="${esc(id)}"${s.act ? ` data-act="${s.act}"` : ''}${adj ? ` data-adj="${esc(adj)}"` : ''}${off ? ` data-off="${esc(off)}"` : ''} style="top:calc(${i} * var(--linha-h))">${cells}</div>`;
}

const rowH = (body) => { const w = body.firstElementChild; return w && w.offsetHeight ? w.offsetHeight / Math.max(1, specOf(body).rows.length) : 0; };
const specOf = (body) => TABLES.get(body.parentElement.dataset.table);

// Desenha a janela de linhas. keep: data-nav que precisa existir (volta para uma
// tela com o foco no meio da lista). Devolve true se trocou linhas.
export function syncTable(el, keep = null) {
  const body = el.querySelector('.tabela-corpo'), win = body && body.querySelector('.tabela-janela');
  const s = TABLES.get(el.dataset.table);
  if (!win || !s) return false;
  const h = rowH(body);
  if (!h) return false;
  if (keep && keep.startsWith(`${s.id}:`) && !win.querySelector(`[data-nav="${CSS.escape(keep)}"]`)) {
    const id = keep.slice(s.id.length + 1), i = s.rows.findIndex((r, k) => String(s.rowId(r, k)) === id);
    if (i >= 0) body.scrollTop = i * h - body.clientHeight / 2;
  }
  const first = Math.max(0, Math.floor(body.scrollTop / h) - EXTRA);
  const last = Math.min(s.rows.length, Math.ceil((body.scrollTop + body.clientHeight) / h) + EXTRA);
  // Só refaz quando a vista chegou perto da borda do que já está desenhado.
  const a = Number(win.dataset.a ?? -1), b = Number(win.dataset.b ?? -1);
  const top = Math.floor(body.scrollTop / h), bottom = Math.ceil((body.scrollTop + body.clientHeight) / h);
  if (a >= 0 && (a === 0 || top - a >= 3) && (b >= s.rows.length || b - bottom >= 3) && a <= top && b >= Math.min(bottom, s.rows.length)) return false;
  let html = '';
  for (let i = first; i < last; i++) html += rowHTML(s, s.rows[i], i);
  win.innerHTML = html; win.dataset.a = first; win.dataset.b = last;
  return true;
}

export const syncTables = (root, keep) => root.querySelectorAll('[data-table]').forEach((el) => syncTable(el, keep));

// Pula uma página (gatilhos, PgUp/PgDn): devolve o data-nav de destino.
export function pageTarget(el, nav, dir) {
  const s = TABLES.get(el.dataset.table), body = el.querySelector('.tabela-corpo');
  if (!s || !s.rows.length) return null;
  const h = rowH(body), n = Math.max(1, Math.floor(body.clientHeight / h) - 1);
  const cur = s.rows.findIndex((r, i) => `${s.id}:${s.rowId(r, i)}` === nav);
  const i = Math.min(s.rows.length - 1, Math.max(0, (cur < 0 ? 0 : cur) + dir * n));
  return `${s.id}:${s.rowId(s.rows[i], i)}`;
}
