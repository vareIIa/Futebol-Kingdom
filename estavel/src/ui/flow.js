// Máquina de estados das telas. Cada tela é registrada com add(nome, def):
//
//   def.render(params)  → HTML da tela (usa a marcação descrita em panel.js)
//   def.act[nome](el)   → ações dos botões (data-act)
//   def.adjust(k, dir)  → valores ajustáveis (data-adj); a tela é redesenhada depois
//   def.back()          → botão de voltar; sem ele, volta para a tela anterior
//   def.start()         → botão Start; sem ele, Start confirma como Enter
//
// go() empilha a tela atual, então "voltar" funciona igual em qualquer caminho
// (os controles abrem tanto do menu quanto da pausa). Modo novo = telas novas
// registradas aqui e uma entrada em MODES; nada mais muda.
import { Panel } from './panel.js';

// Modos do menu principal. Só os prontos aparecem: botão que não faz nada não entra.
export const MODES = [
  { id: 'quick', label: 'Partida rápida', desc: 'Escolha dois times e jogue', ready: true },
  { id: 'league', label: 'Campeonato', desc: 'Pontos corridos entre os oito times', ready: false },
  { id: 'training', label: 'Treino', desc: 'Campo livre para treinar jogadas', ready: false },
];

export class Flow {
  constructor(panel = new Panel()) {
    this.panel = panel;
    this.defs = {};
    this.stack = [];   // [{ name, params, focus }]
    this.cur = null;
    this.params = {};
    panel.onAct = (name, el) => this.act(name, el);
    panel.onAdjust = (key, dir) => {
      const d = this.def;
      if (d && d.adjust) { d.adjust(key, dir, this.params); this.refresh(); }
    };
  }

  get def() { return this.cur ? this.defs[this.cur] : null; }

  add(name, def) { this.defs[name] = def; return this; }

  // Abre uma tela guardando a atual para o "voltar".
  go(name, params = {}) {
    if (this.cur) this.stack.push({ name: this.cur, params: this.params, focus: this.focusId() });
    this.open(name, params);
  }

  // Troca de tela sem empilhar (o "voltar" pula a atual).
  replace(name, params = {}) { this.open(name, params); }

  // Recomeça a pilha a partir de uma tela (ex.: sair da partida para o menu).
  reset(name, params = {}) { this.stack = []; this.open(name, params); }

  back() {
    const d = this.def;
    if (d && d.back) { d.back(this.params); return; }
    const prev = this.stack.pop();
    if (prev) this.open(prev.name, prev.params, prev.focus);
  }

  // Fecha todas as telas (partida correndo).
  close() { this.stack = []; this.cur = null; this.params = {}; this.panel.hide(); }

  // Redesenha a tela atual mantendo o foco (troca de valor, de dispositivo...).
  refresh() { if (this.cur) this.panel.show(this.cur, this.render(), this.focusId()); }

  act(name, el) {
    if (name === '__back') { this.back(); return; }
    const d = this.def;
    const fn = d && d.act && d.act[name];
    if (fn) fn(el, this.params);
  }

  open(name, params, focus) {
    if (!this.defs[name]) { console.warn('tela desconhecida:', name); return; }
    this.cur = name;
    this.params = params;
    this.panel.show(name, this.render(), focus || null);
  }

  render() {
    try { return this.def.render(this.params); }
    catch (err) {
      // Tela com erro não pode deixar o jogador preso: mostra uma saída.
      console.error(err);
      return '<h2>Algo deu errado nesta tela</h2><div class="sc-btns"><button data-nav="x" data-act="__back">Voltar</button></div>';
    }
  }

  focusId() { const f = this.panel.focused; return f ? f.dataset.nav : null; }

  // Entrada de menu (uma vez por quadro, campos de Input.sample()).
  input(inp) {
    if (!this.cur) return;
    const p = this.panel;
    if (inp.navZ) p.move(inp.navZ);
    else if (inp.navX) {
      const f = p.focused;
      if (f && f.dataset.adj) p.adjust(inp.navX); else p.move(inp.navX);
    }
    if (!this.cur) return;
    // Enter é Start e confirmar ao mesmo tempo: confirmar ganha e o Start é ignorado.
    if (inp.okPressed) p.activate();
    else if (inp.startPressed) { const d = this.def; if (d.start) d.start(this.params); else p.activate(); }
    else if (inp.backPressed) this.back();
  }
}
