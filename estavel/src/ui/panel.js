// Painel único das telas (menu, pausa, intervalo, fim). Só cuida do DOM e do
// foco; o que cada tela mostra e faz fica em menus.js, e a troca de telas em flow.js.
//
// Marcação usada pelas telas:
//   data-nav="id"     item que recebe foco (ordem do HTML = ordem do foco)
//   data-act="nome"   ação ao confirmar ou clicar
//   data-adj="chave"  item ajustável: esquerda/direita mudam o valor
//   data-adjust="±1"  botão de seta dentro de um item ajustável (mouse)
//
// O foco é uma classe nossa, não o foco do navegador: Enter e Espaço também são
// teclas do jogo e um botão com foco nativo "clicaria" de novo.

export class Panel {
  constructor() {
    // HTML antigo em cache sem o painel: cria um, tela faltando não pode travar o jogo.
    this.el = document.getElementById('screen');
    if (!this.el) {
      this.el = document.createElement('div'); this.el.id = 'screen';
      document.body.appendChild(this.el);
    }
    this.box = document.getElementById('screenBox');
    if (!this.box) {
      this.box = document.createElement('div'); this.box.id = 'screenBox';
      this.el.appendChild(this.box);
    }
    this.kind = null;
    this.items = [];
    this.index = 0;
    this.onAct = null;    // (acao, elemento)
    this.onAdjust = null; // (chave, direcao)

    this.el.addEventListener('click', (e) => {
      const arrow = e.target.closest('[data-adjust]');
      const item = e.target.closest('[data-nav]');
      if (item) this.focusEl(item);
      if (arrow && item && item.dataset.adj) { this.adjust(Number(arrow.dataset.adjust)); return; }
      // Item ajustável com ação própria (cartão de time): o clique só dá o foco;
      // a ação dele é para quem confirma pelo teclado ou controle.
      const b = e.target.closest('[data-act]');
      if (b && item && b === item && item.dataset.adj) return;
      if (b && this.onAct) this.onAct(b.dataset.act, b);
      else if (item && item.dataset.adj) this.adjust(1);
    });
    // Mouse por cima move o foco: teclado, controle e mouse mostram o mesmo item.
    this.el.addEventListener('mousemove', (e) => {
      const item = e.target.closest('[data-nav]');
      if (item && item !== this.focused) this.focusEl(item);
    });
    this.el.addEventListener('mousedown', (e) => { if (e.target.closest('button,[data-nav]')) e.preventDefault(); });
  }

  get focused() { return this.items[this.index] || null; }

  hide() {
    this.kind = null;
    this.items = [];
    this.el.classList.remove('show');
  }

  // keep: id do item que deve continuar com o foco (re-render da mesma tela).
  show(kind, html, keep) {
    const prev = keep !== undefined ? keep : (this.kind === kind && this.focused ? this.focused.dataset.nav : null);
    this.kind = kind;
    this.box.innerHTML = html;
    this.el.dataset.kind = kind;
    this.el.classList.add('show');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    this.items = [...this.box.querySelectorAll('[data-nav]')];
    let i = prev ? this.items.findIndex((el) => el.dataset.nav === prev) : -1;
    if (i < 0) i = Math.max(0, this.items.findIndex((el) => el.hasAttribute('data-default')));
    this.setIndex(i);
  }

  setIndex(i) {
    const n = this.items.length;
    if (!n) { this.index = 0; return; }
    this.index = ((i % n) + n) % n;
    this.items.forEach((el, k) => {
      el.classList.toggle('focus', k === this.index);
      el.setAttribute('aria-selected', k === this.index ? 'true' : 'false');
    });
    const el = this.focused;
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }

  focusEl(el) { const i = this.items.indexOf(el); if (i >= 0) this.setIndex(i); }
  move(d) { this.setIndex(this.index + d); }

  adjust(dir) {
    const el = this.focused;
    if (el && el.dataset.adj && this.onAdjust) this.onAdjust(el.dataset.adj, dir);
  }

  // Confirmar: ação do item; item só ajustável avança o valor.
  activate() {
    const el = this.focused;
    if (!el) return;
    if (el.dataset.act && this.onAct) this.onAct(el.dataset.act, el);
    else if (el.dataset.adj) this.adjust(1);
  }
}

// ---------- pedaços de HTML reaproveitados pelas telas ----------

export const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

// Placar com nomes e cores; teams na ordem da tela (casa à esquerda).
export function scoreLine(left, right, a, b) {
  return `<div class="sc-line">
    <span class="sc-team"><i style="background:${hex(left.shirt)}"></i>${esc(left.name)}</span>
    <span class="sc-num">${a} – ${b}</span>
    <span class="sc-team">${esc(right.name)}<i style="background:${hex(right.shirt)}"></i></span>
  </div>`;
}

// rows: [rótulo, valor da esquerda, valor da direita]
export function statsTable(rows) {
  return `<table class="sc-stats">${rows.map(([k, a, b]) => `<tr><td>${a}</td><th>${k}</th><td>${b}</td></tr>`).join('')}</table>`;
}
