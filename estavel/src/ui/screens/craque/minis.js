// Miniaturas das grades: a foto do próprio personagem com cada opção.
//
// A tela diz o que está à mostra (want) e este arquivo pede à vitrine uma foto por
// vez, na folga entre um comando e outro, começando pelo que está em foco. A imagem é
// um elemento que sobrevive ao redesenho da tela: some do HTML velho, entra no novo, e
// a foto anterior fica no lugar até a nova chegar (a grade nunca pisca em branco).
const CACHE = 220;   // fotos guardadas enquanto a criação está aberta
const REST = 0.05;   // s entre duas fotos
const QUIET = 0.22;  // s sem comando antes de voltar a fotografar

export class Minis {
  constructor(showcase) { this.showcase = showcase; this.cache = new Map(); this.nodes = new Map(); this.list = []; this.busy = false; this.wait = 0; this.gen = 0; }

  // list: [{ id, spec, size }] na ordem em que devem aparecer. spec: o que vai para
  // showcase.photo; size: { w, h, shot, bg }.
  want(list) {
    this.list = list.map((o) => ({ ...o, key: JSON.stringify([o.spec, o.size]) }));
    for (const o of this.list) this.show(o);
  }
  show(o) {
    let n = this.nodes.get(o.id);
    if (!n) { n = document.createElement('img'); n.alt = ''; n.className = 'mini-foto'; this.nodes.set(o.id, n); }
    const url = this.cache.get(o.key);
    if (url && n.src !== url) { n.src = url; n.classList.add('pronta'); }
    n.key = o.key;
  }
  // Depois de cada desenho: devolve as imagens aos lugares (data-mini="id").
  mount(root) { for (const el of root.querySelectorAll('[data-mini]')) { const n = this.nodes.get(el.dataset.mini); if (n) el.append(n); } }

  // Alguém mexeu na tela: a próxima foto espera.
  hold() { this.wait = QUIET; }
  // first: id que deve passar na frente (o que está em foco).
  tick(dt, first) {
    if ((this.wait -= dt) > 0 || this.busy) return;
    const todo = this.list.filter((o) => !this.cache.has(o.key));
    if (!todo.length) return;
    const o = todo.find((x) => x.id === first) || todo[0], gen = this.gen;
    this.busy = true;
    this.showcase.photo(o.spec, o.size).catch(() => null).then((url) => {
      this.busy = false; this.wait = Math.max(this.wait, REST);
      if (gen !== this.gen) return;
      this.cache.set(o.key, url || '');
      if (this.cache.size > CACHE) this.cache.delete(this.cache.keys().next().value);
      if (this.list.some((x) => x.id === o.id && x.key === o.key)) this.show(o);
    });
  }
  get left() { return this.list.filter((o) => !this.cache.has(o.key)).length; }

  // Saiu da criação: solta as imagens.
  clear() { this.gen++; this.cache.clear(); this.nodes.clear(); this.list = []; }
}

export const mini = (id) => `<span class="mini" data-mini="${id}"></span>`;
