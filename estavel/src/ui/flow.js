// Telas: quais existem, qual está aberta e como se anda entre elas.
//
// flow.add(nome, tela). Tudo em `tela` é opcional menos render; params é o objeto
// passado em go(), vive enquanto a tela está na pilha e serve de estado dela.
//   render(params)          → HTML (peças em kit.js; marcação em panel.js)
//   enter(params, voltou) / leave(params)   ao abrir e ao sair
//   act: { nome(el, params) }        botões (data-act)
//   sons: { nome: som de audio/ui.js }  o que toca no lugar do carimbo de confirmar
//   adjust(chave, dir, params)       esquerda/direita num valor (data-adj); redesenha depois
//   set(chave, 0..1, params)         controle deslizante no mouse; redesenha depois
//   focus(id, params, el, by)        o foco mudou; se existir, tema e cena são reavaliados
//                             (by: 'move' direcional, 'mouse', ou '' se foi a tela)
//   back(params)            voltar; false = não dá para voltar; sem ele (ou se devolver
//                           true), tela anterior. backLabel: o nome na barra, ou função(params)
//   start(params)           Start; sem ele, confirma como Enter. No teclado só responde com o
//                           foco num item sem ação: o que importa precisa ter botão ou extra().
//                           startLabel: o nome dele na barra de comandos, ou função(params)
//   any(params)             qualquer botão ou clique (tela de abertura)
//   tabs(params)            → { items: [{ id, label }], current }: LB/RB, Q/E. O HTML das
//                             abas entra onde render puser <!--abas-->
//   tab(id, params)         trocar de aba (sem ele: params.tab = id)
//   extra(params, el)       → { west: { label, run, off }, north: {...} }: botões da esquerda
//                             e de cima (F e R no teclado), só enquanto fizerem sentido;
//                             zoom: {...} é o clique do analógico direito (T no teclado)
//   hints(params, el, base) → muda a barra de comandos (base = a lista padrão)
//   turn(rad, params)       analógico direito ou arrastar; sem ele, gira o boneco da vitrine (false: não gira)
//   zoom(v, params)         analógico direito na vertical (-1..1); sem ele, rola a tela
//   page(dir, params)       gatilhos fora de tabela; devolve true se mudou algo
//   mount(params, el)       depois de cada desenho, com o HTML já na página
//   tick(dt, params)        uma vez por quadro, com a tela aberta
//   joga(inp, params)       a tela é um jogo: recebe os comandos crus de cada quadro (input.js) e
//                           devolve true se eles são dela; aí o menu não anda
//   theme(params)           → time, tema de theme.js, null (cores do jogo) ou undefined (mantém)
//   music           cena da trilha (audio/music.js), ou função(params) que a devolve; sem
//                   ela, 'leitura' nos menus e silêncio com partida atrás
//   scene(params)           → cena de palco.js · 'field' (campo à mostra) · nada: só o degradê
//   vista(params)           → outro mundo no lugar da cena: { update(dt), render(), dispose() },
//                           ou null. Quem descarta é o fluxo, quando a tinta cobre a troca
//
// go() empilha, então "voltar" funciona igual em qualquer caminho. Diálogos são
// telas também: flow.modal(tela, params) devolve uma Promise resolvida por done().
import { Panel } from './panel.js';
import { applyTheme, themeOf, GAME_THEME, gradient } from './theme.js';
import { button, dialog, textBox, tabsBar } from './kit.js';
import { glyph } from './controls.js';
import { esc } from './html.js';

// Tinta passando: cobre, troca a tela embaixo e descobre (s).
const COVER = 0.12, REVEAL = 0.17;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const make = (parent, id, cls = '') => { const e = document.createElement('div'); e.id = id; e.className = cls; parent.append(e); return e; };
const cleanName = (s) => s.replace(/\s+/g, ' ').trim();

export class Flow {
  // root: elemento das telas · palco: fundo (palco.js) · sound: audio/ui.js
  constructor({ root, palco = null, sound = null }) {
    this.root = root; this.palco = palco; this.sound = sound;
    // A cena é pensada para a proporção da janela: mudou de tamanho, ela se arruma de novo.
    window.addEventListener('resize', () => { clearTimeout(this.janela); this.janela = setTimeout(() => { if (!this.wipe || this.wipe.done) this.dress(); }, 60); });
    this.veil = make(root, 'veu');
    this.box = make(root, 'screenBox');
    const layer = make(root, 'camada');
    this.bar = make(root, 'comandos');
    this.paint = make(root, 'tinta');
    this.notes = make(document.body, 'avisos');
    this.panel = new Panel({ el: root, box: this.box, layer });
    this.defs = {};
    this.stack = [];    // [{ name, params, focus }]
    this.cur = null; this.params = {};
    this.modals = [];   // [{ def, params, resolve }], o último é o que está aberto
    this.theme = GAME_THEME;
    this.family = 'keyboard';
    this.wipe = null;   // { t, dir, done, old } da transição em curso
    this.field = false; // campo à mostra atrás da tela
    this.vista = null;  // mundo próprio da tela aberta (def.vista), desenhado por main.js
    this.overMatch = () => false; // main.js: há partida atrás (pausa, intervalo, fim)?

    const P = this.panel;
    P.onAct = (name, el) => this.act(name, el);
    P.onAdjust = (key, dir) => { const { def, params } = this.active; if (def.adjust) { this.play('change', dir); def.adjust(key, dir, params); this.refresh(); } };
    P.onSet = (key, k) => { const { def, params } = this.active; if (def.set) { def.set(key, k, params); this.refresh(); } };
    P.onBlocked = (why) => { this.play('error'); this.toast(why, { type: 'erro' }); };
    P.onTurn = (rad) => this.turn(rad);
    P.onFocus = (el, by) => {
      if (by) this.play('focus');
      const { def, params } = this.active || {};
      if (def && def.focus) { def.focus(el.dataset.nav, params, el, by); if (!this.modals.length) this.dress(); }
      this.hints();
    };
    root.addEventListener('click', () => { const a = this.active; if (a && a.def.any) this.any(); });
  }

  // ---------- registro e consulta ----------

  add(name, def) { this.defs[name] = def; return this; }
  has(name) { return !!this.defs[name]; }
  get def() { return this.cur ? this.defs[this.cur] : null; }
  // Quem recebe os comandos: o diálogo aberto ou a tela.
  get active() { const m = this.modals[this.modals.length - 1]; return m || (this.cur ? { def: this.def, params: this.params } : null); }
  get music() { const m = this.def && this.def.music; return typeof m === 'function' ? m(this.params) : m; }
  play(name, x) { if (this.sound && this.sound[name]) this.sound[name](x); }

  // ---------- troca de tela ----------

  // Abre uma tela guardando a atual para o "voltar".
  go(name, params = {}) {
    if (this.cur) this.stack.push({ name: this.cur, params: this.params, focus: this.focusId() });
    this.open(name, params);
  }
  // Troca sem empilhar (o "voltar" pula a atual).
  replace(name, params = {}) { this.open(name, params); }
  // Recomeça a pilha. before: telas que o "voltar" deve encontrar, da mais funda à mais rasa.
  reset(name, params = {}, before = []) { this.stack = before.map((n) => (typeof n === 'string' ? { name: n, params: {} } : n)); this.open(name, params); }

  back() {
    const { def, params } = this.active;
    if (this.modals.length) { this.play('back'); if (def.back) def.back(params); else this.done(null); return; }
    if (def.back === false) return;
    if (def.back) { this.play('back'); if (def.back(params) !== true) return; }
    if (!this.stack.length) return;
    if (!def.back) this.play('back');
    this.pop();
  }
  // Volta à tela de baixo sem passar pelo back() da atual (que já perguntou, num
  // diálogo, o que tinha de perguntar). Sem nada embaixo, cai no menu.
  pop() { const prev = this.stack.pop(); if (prev) this.open(prev.name, prev.params, prev.focus, -1); else this.reset('main'); }

  open(name, params, focus = null, dir = 1) {
    if (!this.defs[name]) { console.warn('tela desconhecida:', name); return; }
    while (this.modals.length) this.done(null);
    const first = !this.cur;
    if (this.def && this.def.leave) this.def.leave(this.params);
    // A tela velha continua à vista até a tinta cobrir; a nova já está montada por
    // baixo e recebendo comandos, então nada apertado no meio se perde.
    if (!first && !calm.matches) {
      if (!this.wipe || this.wipe.done) {
        if (this.wipe) this.endWipe();
        const old = document.createElement('div');
        old.className = 'tela-velha'; old.append(...this.box.childNodes);
        this.root.insertBefore(old, this.box);
        this.wipe = { t: 0, dir, done: false, old };
      } else this.wipe.dir = dir;
      this.box.classList.add('escondida');
    }
    this.cur = name; this.params = params;
    if (this.def.enter) this.def.enter(params, dir < 0);
    if (this.cur !== name) return; // enter() mandou para outra tela
    this.root.classList.add('show');
    this.draw(focus);
    if (!this.wipe) { this.dress(); this.arrive(); }
  }

  // Fecha tudo (partida correndo).
  close() {
    while (this.modals.length) this.done(null);
    if (this.def && this.def.leave) this.def.leave(this.params);
    if (this.wipe) this.endWipe();
    this.olha(null);
    this.stack = []; this.cur = null; this.params = {};
    this.root.classList.remove('show'); this.panel.clear(); this.bar.replaceChildren(); this.hintKey = '';
  }

  arrive() { this.box.classList.remove('escondida', 'chegou'); void this.box.offsetWidth; this.box.classList.add('chegou'); }

  endWipe() {
    const w = this.wipe;
    this.wipe = null;
    if (w.old) w.old.remove();
    this.box.classList.remove('escondida');
    this.paint.style.transform = ''; this.paint.classList.remove('on');
  }

  // Uma vez por quadro: transição e avisos.
  update(dt) {
    const w = this.wipe;
    if (w) {
      w.t += Math.min(dt, 1 / 30); // quadro longo (cena montando) não pula a passagem
      if (!w.on) { w.on = true; this.paint.style.background = gradient(this.nextTheme()); this.paint.classList.add('on'); }
      if (!w.done && w.t >= COVER) {
        // Coberta: agora sim troca tintas, cena e conteúdo de uma vez.
        w.done = true; w.t = COVER; w.old.remove(); w.old = null;
        this.dress(); this.arrive();
      }
      const k = w.done ? 1 + Math.min(1, (w.t - COVER) / REVEAL) : w.t / COVER;
      const ease = w.done ? 1 + (k - 1) ** 2 * (3 - 2 * (k - 1)) : 1 - (1 - k) ** 2;
      this.paint.style.transform = `translateX(${((ease - 1) * 112 * w.dir).toFixed(2)}%)`;
      if (k >= 2) this.endWipe();
    }
    if (this.def && this.def.tick) this.def.tick(dt, this.params);
    for (const n of [...this.notes.children]) { n.left -= dt; if (n.left <= 0) { n.classList.add('sai'); if (n.left < -0.3) n.remove(); } }
  }

  // ---------- desenho ----------

  html(def, params) {
    let h;
    try { h = def.render(params); } catch (err) {
      // Tela com erro não pode deixar o jogador preso: mostra uma saída.
      console.error(err);
      return `<section class="tela tela-erro"><div class="papel"><h2>Esta tela não abriu</h2><p>Volte e tente de novo. Sua partida e sua carreira continuam salvas.</p>${button({ id: 'x', act: '__back', label: 'Voltar', first: true })}</div></section>`;
    }
    const t = def.tabs && def.tabs(params);
    return t ? h.replace('<!--abas-->', tabsBar(t, this.family)) : h;
  }

  draw(focus) {
    const t = this.def.tabs && this.def.tabs(this.params), kind = t ? `${this.cur}/${t.current}` : this.cur;
    this.root.dataset.kind = this.cur;
    // Aba já visitada volta com o foco onde estava.
    const last = focus === undefined && kind !== this.panel.kind ? (this.panel.memory[kind] || {}) : {};
    this.panel.show(kind, this.html(this.def, this.params), focus ?? last['*'] ?? undefined);
    if (this.def.mount) this.def.mount(this.params, this.box);
    this.hints();
  }

  // Redesenha a tela atual mantendo foco e rolagem.
  refresh() {
    if (!this.cur) return;
    this.draw();
    if (this.modals.length) this.drawModal();
    if (!this.wipe || this.wipe.done) this.dress();
  }

  nextTheme() {
    const d = this.def, t = d && d.theme ? d.theme(this.params) : null;
    return t === undefined ? this.theme : t === null ? GAME_THEME : t.inks ? t : themeOf(t);
  }

  // Tintas e cena da tela atual.
  dress() {
    if (!this.cur) return;
    this.theme = this.nextTheme();
    applyTheme(this.root, this.theme); applyTheme(this.notes, this.theme);
    this.olha(this.def.vista ? this.def.vista(this.params) : null);
    const s = this.def.scene && !this.vista ? this.def.scene(this.params) : null;
    this.field = this.overMatch() || s === 'field';
    this.root.classList.toggle('no-campo', this.field);
    if (this.palco) { this.palco.hide(this.field || !!this.vista); if (!this.field && !this.vista) this.palco.set(this.theme, s); }
    this.hints(); // a cena decide se dá para girar o boneco
  }

  olha(v) { if (this.vista && this.vista !== v) this.vista.dispose(); this.vista = v || null; }

  // Barra de comandos: o que cada botão faz agora, no dispositivo em uso.
  hints() {
    const a = this.active;
    if (!a) return;
    const { def, params } = a, el = this.panel.focused, F = this.family, list = [];
    if (el && el.dataset.adj) list.push({ btn: 'horiz', label: el.dataset.muda || 'Mudar', plain: true });
    if (el && el.dataset.act) list.push({ btn: 'ok', label: el.dataset.ok || 'Escolher', act: '__ok' });
    const x = def.extra ? def.extra(params, el) || {} : {};
    for (const b of ['west', 'north', 'zoom']) if (x[b]) list.push({ btn: b, label: x[b].label, act: `__${b}`, off: x[b].off });
    if (el && el.closest('[data-table]')) list.push({ btn: 'pageDown', label: 'Pular página', act: '__page' });
    if (!this.modals.length && this.palco && this.palco.scene && this.palco.scene.models && !this.field && !this.vista && def.turn !== false && !this.overMatch()) list.push({ btn: 'turn', label: 'Girar', plain: true });
    // Start só aparece se faz algo que o confirmar não faz agora. No teclado os dois são
    // Enter: ele só chega ao Start com o foco num item que não responde.
    const say = (label) => (typeof label === 'function' ? label(params) : label), start = say(def.startLabel);
    const same = list.some((h) => h.btn === 'ok' && h.label === start);
    if (def.start && start && (F === 'keyboard' ? this.idle : !same)) list.push({ btn: 'start', label: start, act: '__start' });
    if (this.modals.length ? true : def.back !== false && (def.back || this.stack.length)) list.push({ btn: 'back', label: say(def.backLabel) || (this.modals.length ? 'Cancelar' : 'Voltar'), act: '__back' });
    const out = def.any ? [] : def.hints ? def.hints(params, el, list) : list;
    const html = out.map((h) => (h.plain ? `<span class="comando">${glyph(h.btn, F)}${esc(h.label)}</span>`
      : `<button type="button" tabindex="-1" class="comando${h.off ? ' apagado' : ''}" data-cmd="1" data-act="${h.act}">${glyph(h.btn, F)}${esc(h.label)}</button>`)).join('');
    if (html !== this.hintKey) { this.hintKey = html; this.bar.innerHTML = html; }
  }

  // Dispositivo da última entrada: 'keyboard' | 'xbox' | 'ps' | 'nintendo'.
  setDevice(family) { if (family !== this.family) { this.family = family; this.root.classList.toggle('no-controle', family !== 'keyboard'); this.refresh(); } }

  // O item em foco não responde a confirmar (texto de leitura, ou nenhum item)?
  get idle() { const f = this.panel.focused; return !f || !(f.dataset.act || f.dataset.adj || f.dataset.off); }
  focusId() { const f = this.panel.focused; return f ? f.dataset.nav : null; }

  // ---------- comandos ----------

  act(name, el) {
    if (name.startsWith('__')) { this.press(name.slice(2), el); return; }
    const { def, params } = this.active || {};
    const fn = def && def.act && def.act[name];
    if (!fn) return;
    this.play((def.sons && def.sons[name]) || 'ok');
    fn(el, params);
  }

  press(btn, el) {
    const a = this.active;
    if (!a) return;
    if (btn === 'back') this.back();
    else if (btn === 'ok') this.panel.activate();
    else if (btn === 'page') { if (this.panel.page(1)) this.play('focus'); }
    else if (btn === 'tab') this.setTab(el.dataset.tab);
    else if (btn === 'start') { if (a.def.start) { this.play('ok'); a.def.start(a.params); } else this.panel.activate(); }
    else {
      const x = (a.def.extra ? a.def.extra(a.params, this.panel.focused) || {} : {})[btn];
      if (!x) return;
      if (x.off) this.panel.onBlocked(x.off); else { this.play('ok'); x.run(this.panel.focused); if (this.active && this.active.def === a.def) this.refresh(); }
    }
  }

  setTab(id) {
    const { def, params } = this.active, t = def.tabs && def.tabs(params);
    if (!t || id === t.current) return;
    this.play('tab');
    if (def.tab) def.tab(id, params); else params.tab = id;
    this.refresh();
    this.box.classList.remove('virou'); void this.box.offsetWidth; this.box.classList.add('virou');
  }

  stepTab(dir) {
    const { def, params } = this.active, t = def.tabs && def.tabs(params);
    if (!t) return false;
    const i = t.items.findIndex((x) => x.id === t.current), n = t.items.length;
    this.setTab(t.items[(i + dir + n) % n].id);
    return true;
  }

  turn(rad) {
    const a = this.active;
    if (!a || this.modals.length) return;
    if (a.def.turn) a.def.turn(rad, a.params);
    else if (a.def.turn !== false && this.palco && this.palco.scene && this.palco.scene.models) this.palco.showcase.turn(rad);
  }

  any() { const { def, params } = this.active; if (this.wipe) return; this.play('start'); def.any(params); }

  // Entrada de menu (uma vez por quadro, campos de Input.sample()).
  input(inp) {
    const a = this.active, P = this.panel;
    if (!a) return;
    if (a.def.any) { if (inp.anyPressed || inp.okPressed || inp.startPressed || inp.backPressed) this.any(); return; }
    if (a.def.joga && a.def.joga(inp, a.params)) return;
    if (inp.spinX) this.turn(inp.spinX * 0.055);
    if (inp.spinZ) { if (a.def.zoom) a.def.zoom(inp.spinZ, a.params); else P.scroll(inp.spinZ * 16); }
    if (inp.tabDir) { if (!this.stepTab(inp.tabDir) && a.def.shoulder) { a.def.shoulder(inp.tabDir, a.params, P.focused); this.play('change', inp.tabDir); this.refresh(); } }
    if (inp.pageDir) { if (P.page(inp.pageDir)) this.play('focus'); else if (a.def.page && a.def.page(inp.pageDir, a.params)) this.play('tab'); }
    if (inp.navZ) P.move(0, inp.navZ);
    else if (inp.navX) { if (P.focused && P.focused.dataset.adj) P.adjust(inp.navX); else P.move(inp.navX, 0); }
    // Enter é Start e confirmar ao mesmo tempo: confirmar ganha, a não ser que o item em
    // foco não tenha o que fazer.
    if (inp.okPressed && !(inp.startPressed && this.idle)) this.press('ok');
    else if (inp.startPressed) this.press('start');
    else if (inp.backPressed) this.press('back');
    else if (inp.westPressed) this.press('west');
    else if (inp.northPressed) this.press('north');
    else if (inp.zoomPressed) this.press('zoom');
  }

  // ---------- diálogos e avisos ----------

  modal(def, params = {}) {
    return new Promise((resolve) => {
      this.modals.push({ def, params, resolve });
      if (def.enter) def.enter(params);
      this.drawModal(true);
    });
  }

  drawModal(fresh = false) {
    const { def, params } = this.active;
    this.panel.showLayer(this.html(def, params), fresh ? null : undefined);
    if (def.mount) def.mount(params, this.panel.layer);
    this.hints();
  }

  // Fecha o diálogo aberto e entrega o valor a quem pediu.
  done(value) {
    const m = this.modals.pop();
    if (!m) return;
    this.panel.showLayer(null);
    if (this.modals.length) this.drawModal(true);
    this.hints();
    m.resolve(value);
  }

  // Pergunta de sim ou não → Promise<boolean>. danger: a ação apaga ou perde algo
  // (o foco começa no cancelar).
  confirm({ title, text = '', ok = 'Confirmar', cancel = 'Cancelar', danger = false }) {
    return this.modal({
      render: () => dialog({ title, text, buttons: button({ id: 'ok', act: 'ok', label: ok, strong: true, first: !danger }) + button({ id: 'no', act: 'no', label: cancel, first: danger }) }),
      act: { ok: () => this.done(true), no: () => this.done(false) },
      back: () => this.done(false),
    });
  }

  // Pede um texto → Promise<string | null>. check(valor) devolve o que está errado, ou nada.
  prompt({ title, label, value = '', max = 24, note = '', ok = 'Confirmar', check = (v) => (v ? '' : 'Escreva ao menos uma letra.') }) {
    const p = { value, upper: !value, bad: '' };
    const finish = () => {
      const v = cleanName(p.value);
      p.bad = check(v) || '';
      if (p.bad) { this.play('error'); this.refresh(); } else this.done(v);
    };
    const type = (c) => {
      if ([...p.value].length >= max) { this.play('error'); return; }
      this.play('key');
      p.value += c; p.bad = '';
      p.upper = /[\s\-']$/.test(p.value); // depois de espaço ou hífen vem maiúscula
      this.refresh();
    };
    const erase = () => { p.value = [...p.value].slice(0, -1).join(''); p.upper = !p.value || /[\s\-']$/.test(p.value); p.bad = ''; };
    return this.modal({
      render: () => {
        const pad = this.family !== 'keyboard';
        return dialog({ title, wide: pad, body: textBox({ label, value: p.value, max, note: p.bad || note, bad: !!p.bad, keyboard: pad, upper: p.upper }),
          buttons: pad ? '' : button({ id: 'ok', act: 'done', label: ok, strong: true }) + button({ id: 'no', act: 'no', label: 'Cancelar' }) });
      },
      // Teclado de verdade: o campo é do navegador (acento morto, colar, seleção);
      // Input.js deixa as letras passarem enquanto ele tem o foco.
      mount: (_, layer) => {
        const f = layer.querySelector('#textField');
        if (!f) return;
        f.focus(); f.setSelectionRange(f.value.length, f.value.length);
        f.oninput = () => { p.value = f.value; p.upper = !p.value; const n = layer.querySelector('.campo-nota .num'); if (n) n.textContent = `${[...p.value].length}/${max}`; };
      },
      act: { key: (el) => type(el.dataset.key), shift: () => { p.upper = !p.upper; this.refresh(); }, done: finish, no: () => this.done(null) },
      extra: () => (this.family === 'keyboard' ? {} : { west: { label: 'Apagar', run: erase }, north: { label: 'Espaço', run: () => type(' ') } }),
      start: finish, startLabel: this.family === 'keyboard' ? '' : 'Pronto',
      back: () => this.done(null),
    }, p);
  }

  // Aviso curto num canto, também durante a partida. type: 'ok' | 'erro' | 'info'.
  toast(text, { type = 'info', title = '', seconds = 3.2 } = {}) {
    const same = [...this.notes.children].find((n) => n.key === title + text && !n.classList.contains('sai'));
    if (same) { same.left = seconds; return; }
    const n = document.createElement('div');
    n.className = `aviso aviso-${type}`; n.key = title + text; n.left = seconds;
    n.innerHTML = `${title ? `<b>${esc(title)}</b>` : ''}<span>${esc(text)}</span>`;
    n.setAttribute('role', 'status');
    this.notes.append(n);
    while (this.notes.children.length > 3) this.notes.firstElementChild.remove();
  }
}
