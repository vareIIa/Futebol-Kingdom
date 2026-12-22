// Painel das telas: DOM, foco, rolagem e mouse. O que cada tela mostra e faz fica
// nas telas; a troca entre elas, em flow.js.
//
// Marcação (o ajudante nav() de html.js escreve quase tudo):
//   data-nav="id"       item que recebe foco
//   data-act="nome"     ação ao confirmar ou clicar
//   data-adj="chave"    esquerda/direita mudam o valor em vez de mover o foco
//   data-adjust="±1"    seta de mouse dentro de um item ajustável
//   data-track="chave"  trilho de controle deslizante (clicar e arrastar)
//   data-off="motivo"   desativado: recebe foco, não age, e a tela diz o motivo
//   data-default        recebe o foco ao abrir
//   data-group="id"     grupo: ao voltar para ele, o foco vai para onde estava
//     data-geo          ...menos neste: entra pelo vizinho mais próximo (grades, formulários)
//     data-wrap         do último item desce para o primeiro
//   data-scroll="id"    área que rola (a posição sobrevive ao redesenho)
//   data-reader         texto comprido em foco: cima/baixo rolam antes de sair
//   data-describe       recebe o data-desc do item em foco
//
// O foco é uma classe nossa, não o foco do navegador: Enter e Espaço também são
// teclas do jogo e um botão com foco nativo "clicaria" de novo.
import { syncTable, syncTables, pageTarget } from './table.js';
import { mountPhotos } from './kit.js';
import { fitAll, onFont } from './type.js';

const q = (id) => `[data-nav="${CSS.escape(id)}"]`;

export class Panel {
  // box: onde as telas entram; layer: onde entram os diálogos, por cima.
  constructor({ el, box, layer }) {
    this.el = el; this.box = box; this.layer = layer;
    this.scope = box;           // onde o foco anda agora: a tela ou o diálogo
    this.current = null;        // elemento em foco
    this.kind = null;
    this.memory = {};           // tela → { grupo: último foco nele }
    this.anchor = { x: 0, y: 0 }; // coluna e linha de onde o foco veio: descer e subir não anda de lado
    this.saved = null;          // foco da tela enquanto há diálogo
    // Ganchos: quem escuta é o flow.
    this.onAct = this.onAdjust = this.onSet = this.onFocus = this.onBlocked = this.onTurn = () => {};
    this.mouse();
    window.addEventListener('resize', () => { fitAll(this.el); syncTables(this.scope); this.reveal(); });
  }

  // ---------- mouse ----------

  mouse() {
    const { el } = this;
    const inScope = (n) => n && this.scope.contains(n);
    el.addEventListener('click', (e) => {
      if (this.dragged) { this.dragged = false; return; }
      if (e.target.closest('[data-track]')) return;
      const arrow = e.target.closest('[data-adjust]'), act = e.target.closest('[data-act]'), item = e.target.closest('[data-nav]');
      if (!inScope(e.target)) { if (act && act.dataset.cmd) this.onAct(act.dataset.act, act); return; }
      if (item) this.focusEl(item, 'mouse');
      if (arrow && item) { this.adjust(Number(arrow.dataset.adjust)); return; }
      if (act) { if (act === item) this.activate(); else this.onAct(act.dataset.act, act); } else if (item && item.dataset.adj) this.adjust(1);
    });
    // Mouse por cima move o foco: teclado, controle e mouse mostram o mesmo item. Só
    // conta se o mouse andou mesmo: tela nova embaixo do cursor parado não rouba o foco.
    let mx = -1, my = -1;
    el.addEventListener('pointermove', (e) => {
      const moved = Math.abs(e.clientX - mx) + Math.abs(e.clientY - my) > 2 && mx >= 0;
      mx = e.clientX; my = e.clientY;
      if (this.drag) { this.dragMove(e); return; }
      if (!moved) return;
      const item = e.target.closest && e.target.closest('[data-nav]');
      if (item && inScope(item) && item !== this.current) this.focusEl(item, 'mouse');
    });
    // Arrastar no vazio gira o boneco; no trilho de um controle deslizante, muda o valor.
    el.addEventListener('pointerdown', (e) => {
      this.dragged = false;
      const track = e.target.closest('[data-track]');
      if (track && inScope(track)) { this.drag = { track: track.dataset.track, box: track.getBoundingClientRect() }; this.focusEl(track.closest('[data-nav]'), 'mouse'); this.dragMove(e); } else if (!e.target.closest('button,input,[data-nav],[data-scroll]')) this.drag = { x: e.clientX, far: 0 };
    });
    const end = () => { if (this.drag && this.drag.far > 6) this.dragged = true; this.drag = null; };
    window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end); window.addEventListener('blur', end);
    el.addEventListener('mousedown', (e) => { if (!e.target.closest('input')) e.preventDefault(); });
    el.addEventListener('scroll', (e) => { const t = e.target.closest && e.target.closest('[data-table]'); if (t && syncTable(t)) this.relink(); }, true);
  }

  dragMove(e) {
    const d = this.drag;
    if (d.track) this.onSet(d.track, Math.min(1, Math.max(0, (e.clientX - d.box.left) / d.box.width)));
    else { const dx = e.clientX - d.x; d.x = e.clientX; d.far += Math.abs(dx); if (dx) this.onTurn(dx * 0.012); }
  }

  // ---------- desenho ----------

  // Troca o conteúdo da tela. focus: id que deve ficar com o foco.
  show(kind, html, focus) {
    const same = this.kind === kind;
    this.kind = kind;
    if (this.saved === null) this.fill(this.box, html, focus, same);
    else { this.fill(this.box, html, null, same, false); if (focus) this.saved = focus; }
  }

  // html null fecha o diálogo e devolve o foco à tela.
  showLayer(html, focus) {
    if (html === null) {
      if (this.saved === null) return;
      const back = this.saved;
      this.saved = null; this.layer.replaceChildren(); this.layer.classList.remove('aberta');
      this.scope = this.box; this.current = null;
      this.focusId(back) || this.focusFirst();
      return;
    }
    const open = this.saved !== null;
    if (!open) { this.saved = this.focused ? this.focused.dataset.nav : ''; if (this.current) this.current.classList.remove('foco'); }
    this.scope = this.layer; this.layer.classList.add('aberta');
    this.fill(this.layer, html, focus, open);
  }

  fill(root, html, focus, same, take = true) {
    const scrolls = {};
    if (same) root.querySelectorAll('[data-scroll]').forEach((e) => { scrolls[e.dataset.scroll] = e.scrollTop; });
    const keep = focus ?? (same && this.current && root.contains(this.current) ? this.current.dataset.nav : null);
    root.innerHTML = html;
    root.querySelectorAll('[data-scroll]').forEach((e) => { if (scrolls[e.dataset.scroll]) e.scrollTop = scrolls[e.dataset.scroll]; });
    fitAll(root); onFont(() => { if (root.isConnected) fitAll(root); });
    syncTables(root, keep);
    mountPhotos(root);
    if (!take) return;
    this.current = null;
    if (!(keep && this.focusId(keep))) this.focusFirst();
  }

  clear() { this.box.replaceChildren(); this.showLayer(null); this.current = null; this.kind = null; this.scope = this.box; }

  // ---------- foco ----------

  get focused() { return this.current && this.current.isConnected ? this.current : null; }
  items(root = this.scope) { return [...root.querySelectorAll('[data-nav]')].filter((e) => e.offsetParent !== null); }

  focusId(id) {
    if (!id) return false;
    let el = this.scope.querySelector(q(id));
    if (!el) { syncTables(this.scope, id); el = this.scope.querySelector(q(id)); }
    if (!el) return false;
    this.focusEl(el);
    return true;
  }

  focusFirst() {
    const el = this.scope.querySelector('[data-nav][data-default]') || this.items()[0];
    if (el) this.focusEl(el); else this.describe(null);
  }

  // by: 'move' (direção), 'mouse' ou nada (a tela decidiu).
  focusEl(el, by = '') {
    if (!el || el === this.focused) return;
    if (this.current) { this.current.classList.remove('foco'); this.current.removeAttribute('aria-current'); }
    this.current = el;
    el.classList.add('foco'); el.setAttribute('aria-current', 'true');
    // Último foco da tela ('*') e do grupo.
    const g = el.closest('[data-group]'), mem = (this.memory[this.kind] = this.memory[this.kind] || {});
    if (this.scope === this.box) mem['*'] = el.dataset.nav;
    if (g) mem[g.dataset.group] = el.dataset.nav;
    if (by !== 'move') { const r = el.getBoundingClientRect(); this.anchor = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    if (by !== 'mouse') this.reveal();
    this.describe(el);
    this.onFocus(el, by);
  }

  describe(el) {
    const d = this.scope.querySelector('[data-describe]');
    if (d && el && el.dataset.desc !== undefined && d.textContent !== el.dataset.desc) d.textContent = el.dataset.desc;
  }

  // Tabela redesenhou a janela de linhas: o elemento em foco é outro, o item não.
  relink() {
    const cur = this.current;
    if (!cur || cur.isConnected) return;
    const el = this.scope.querySelector(q(cur.dataset.nav));
    if (el) { this.current = el; el.classList.add('foco'); }
  }

  // Rola a área do item em foco, deixando à vista o que vem depois dele.
  reveal() {
    const el = this.focused, box = el && el.closest('[data-scroll]');
    if (!box) return;
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (el.hasAttribute('data-reader') && el.contains(box)) return;
    const pad = Math.min(r.height * 1.4, b.height * 0.28);
    if (r.top - pad < b.top) box.scrollTop -= b.top - (r.top - pad);
    else if (r.bottom + pad > b.bottom) box.scrollTop += r.bottom + pad - b.bottom;
    const t = box.closest('[data-table]');
    if (t && syncTable(t)) this.relink();
  }

  // ---------- navegação em duas dimensões ----------

  // Vizinho na direção (dx, dz): o mais perto à frente, descontando o quanto sai da
  // linha. Primeiro dentro do grupo; saindo dele, o grupo novo lembra onde estava.
  move(dx, dz) {
    const cur = this.focused;
    if (!cur) { this.focusFirst(); return !!this.focused; }
    const reader = cur.hasAttribute('data-reader') && (cur.matches('[data-scroll]') ? cur : cur.querySelector('[data-scroll]') || cur.closest('[data-scroll]'));
    if (reader && dz) {
      const before = reader.scrollTop;
      reader.scrollTop += dz * reader.clientHeight * 0.3;
      if (Math.abs(reader.scrollTop - before) > 1) return true;
    }
    const all = this.items(), group = cur.closest('[data-group]');
    const own = group ? all.filter((e) => group.contains(e)) : all.filter((e) => !e.closest('[data-group]'));
    let to = (dz && cur.hasAttribute('data-adj') && this.inRow(cur, own, dz)) || this.nearest(cur, own, dx, dz);
    if (!to) {
      const rest = all.filter((e) => !own.includes(e));
      to = this.nearest(cur, dz && group ? this.notBeside(group, own, rest) : rest, dx, dz);
      const g = to && to.closest('[data-group]');
      // Grupo dentro de grupo: quem sobe para o de fora já estava nele, então vale o vizinho.
      if (g && !g.contains(cur) && !g.hasAttribute('data-geo')) {
        const id = (this.memory[this.kind] || {})[g.dataset.group], el = id && g.querySelector(q(id));
        if (el) to = el;
      }
    }
    if (!to && group && group.hasAttribute('data-wrap') && dz) to = dz > 0 ? own[0] : own[own.length - 1];
    if (!to || to === cur) return false;
    const r = to.getBoundingClientRect();
    if (dx) this.anchor = { x: r.left + r.width / 2, y: this.clampTo(this.anchor.y, r.top, r.bottom) };
    else this.anchor = { x: this.anchor.x, y: r.top + r.height / 2 };
    this.focusEl(to, 'move');
    return true;
  }
  clampTo(v, a, b) { return Math.min(b, Math.max(a, v)); }

  // Num seletor os lados mudam o valor: ao vizinho da mesma linha se chega descendo, e se volta subindo.
  inRow(cur, list, dz) {
    const c = cur.getBoundingClientRect();
    let best = null, gap = Infinity;
    for (const e of list) {
      const r = e.getBoundingClientRect(), y = (r.top + r.bottom) / 2, d = dz > 0 ? r.left - c.right : c.left - r.right;
      if (e !== cur && y > c.top && y < c.bottom && d > -4 && d < gap) { gap = d; best = e; }
    }
    return best;
  }

  // Grupos lado a lado são colunas: de uma para a outra se vai pelos lados, não descendo.
  // Vale a área dos itens, não a do grupo, que pode ser uma coluna inteira com um botão só.
  notBeside(group, own, rest) {
    const area = (list) => list.map((e) => e.getBoundingClientRect()).reduce((a, r) => ({ l: Math.min(a.l, r.left), t: Math.min(a.t, r.top), r: Math.max(a.r, r.right), b: Math.max(a.b, r.bottom) }), { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity });
    const a = area(own), column = new Map();
    return rest.filter((e) => {
      const g = e.closest('[data-group]');
      if (!g || g.contains(group) || group.contains(g)) return true;
      if (!column.has(g)) {
        const b = area(rest.filter((x) => g.contains(x)));
        column.set(g, (a.r <= b.l || b.r <= a.l) && Math.min(a.b, b.b) - Math.max(a.t, b.t) > Math.min(a.b - a.t, b.b - b.t) * 0.3);
      }
      return !column.get(g);
    });
  }

  nearest(cur, list, dx, dz) {
    const c = cur.getBoundingClientRect(), A = this.anchor;
    // A âncora só vale enquanto está dentro do item atual (senão veio de outro lugar).
    const ax = A.x >= c.left - 2 && A.x <= c.right + 2 ? A.x : c.left + c.width / 2, ay = A.y >= c.top - 2 && A.y <= c.bottom + 2 ? A.y : c.top + c.height / 2;
    let best = null, score = Infinity;
    for (const e of list) {
      if (e === cur) continue;
      const r = e.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, ox = c.left + c.width / 2, oy = c.top + c.height / 2;
      const ahead = dx > 0 ? r.left - c.right : dx < 0 ? c.left - r.right : dz > 0 ? r.top - c.bottom : c.top - r.bottom;
      const center = dx ? (cx - ox) * dx : (cy - oy) * dz;
      if (center <= 1 || ahead < -Math.min(dx ? r.width : r.height, dx ? c.width : c.height) * 0.45) continue;
      // Fora da linha: distância da âncora até o vão do candidato, mais um pouco pelo centro.
      const off = dx ? Math.max(0, r.top - ay, ay - r.bottom) : Math.max(0, r.left - ax, ax - r.right);
      const mid = dx ? Math.abs(cy - ay) : Math.abs(cx - ax);
      // De lado, a mesma linha ganha mesmo que esteja longe (da coluna da casa para a
      // do visitante); para cima e para baixo, a distância pesa mais.
      const s = Math.max(0, ahead) * (dx ? 0.35 : 1) + off * (dx ? 6 : 2.4) + mid * 0.08;
      if (s < score) { score = s; best = e; }
    }
    return best;
  }

  // Página de tabela (gatilhos). Devolve false se o foco não está numa.
  page(dir) {
    const t = this.focused && this.focused.closest('[data-table]');
    if (!t) return false;
    const id = pageTarget(t, this.focused.dataset.nav, dir);
    return !!id && this.focusId(id);
  }

  // Analógico direito na vertical: rola a área da tela.
  scroll(px) {
    const f = this.focused, box = (f && (f.closest('[data-scroll]') || f.querySelector('[data-scroll]'))) || this.scope.querySelector('[data-scroll]');
    if (box) box.scrollTop += px;
  }

  // ---------- ações ----------

  adjust(dir) {
    const el = this.focused;
    if (!el || !el.dataset.adj) return;
    if (el.dataset.off) this.onBlocked(el.dataset.off, el); else this.onAdjust(el.dataset.adj, dir, el);
  }

  // Confirmar: ação do item; item só ajustável avança o valor.
  activate() {
    const el = this.focused;
    if (!el) return;
    if (el.dataset.off) this.onBlocked(el.dataset.off, el);
    else if (el.dataset.act) this.onAct(el.dataset.act, el);
    else if (el.dataset.adj) this.adjust(1);
  }
}
