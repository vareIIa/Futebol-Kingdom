// Assinar e carimbar um papel: a caneta escreve a assinatura traço a traço e o carimbo
// cai com um tranco. Serve para qualquer HTML com signature() e stamp() do kit (a
// carteirinha, o contrato). Quem manda é o relógio da tela, em segundos:
//
//   const papel = new Signing({ sign: [0.85, 2.1], hit: 2.5, flow, shake: [flow.box] });
//   mount(p, el) { papel.bind(el) }       // depois de cada desenho
//   tick(dt, p) { papel.at(p.t += dt) }   // qualquer t, também parado ou para o fim
//   leave() { papel.rest() }              // tira o tranco se saiu no meio
//
// sign: começo e fim da assinatura · hit: quando o carimbo toca o papel (null: sem
// carimbo) · shake: elementos que tremem na batida · onHit: a batida aconteceu.
const FALL = 0.11;   // s de queda do carimbo
const TREMOR = 0.26; // s de tranco
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
export const between = (t, [a, b]) => Math.min(1, Math.max(0, (t - a) / (b - a)));

export class Signing {
  constructor({ sign = [0.2, 1.4], hit = null, flow, shake = [], onHit = null }) {
    this.sign = sign; this.hitAt = hit; this.flow = flow; this.shake = shake; this.onHit = onHit;
    this.pen = []; this.drawn = 0; this.done = false; this.t = 0;
  }

  // Separa a assinatura em traços (um por movimento da caneta), cada um com o seu
  // pedaço do tempo na proporção do comprimento.
  bind(root) {
    this.seal = root.querySelector('.carimbo'); this.pen = [];
    const path = root.querySelector('.assinatura path');
    if (path) {
      this.pen = path.getAttribute('d').split(/(?=M)/).map((d) => {
        const n = path.cloneNode(); n.setAttribute('d', d); path.before(n);
        const len = n.getTotalLength(); n.style.strokeDasharray = `${len + 1} ${len + 9}`;
        return { n, len };
      });
      path.remove();
      const all = this.pen.reduce((s, x) => s + x.len, 0) || 1;
      let from = 0;
      for (const s of this.pen) s.k = [from / all, (from += s.len) / all];
    }
    this.draw(this.t);
  }

  at(t) {
    const s = between(t, this.sign), n = this.pen.filter((x) => s > x.k[0]).length;
    if (n > this.drawn) { const [a, b] = this.pen[n - 1].k; this.drawn = n; if (s < 1) this.flow.play('pen', (b - a) * (this.sign[1] - this.sign[0])); }
    if (this.hitAt !== null && !this.done && t >= this.hitAt) { this.done = true; this.flow.play('stamp'); if (this.onHit) this.onHit(); }
    this.t = t; this.draw(t);
  }

  draw(t) {
    const s = between(t, this.sign);
    for (const x of this.pen) x.n.style.strokeDashoffset = ((x.len + 1) * (1 - between(s, x.k))).toFixed(1);
    if (this.hitAt === null) return;
    const drop = between(t, [this.hitAt - FALL, this.hitAt]), q = t - this.hitAt;
    if (this.seal) { this.seal.style.opacity = drop > 0 ? (0.25 + 0.57 * drop).toFixed(2) : '0'; this.seal.style.scale = (1 + 1.7 * (1 - drop) ** 2).toFixed(3); }
    // A mesa desce e volta: um tranco curto que some sozinho.
    const k = !calm.matches && q >= 0 && q < TREMOR ? Math.exp(-q * 14) * Math.cos(q * 62) : 0, move = k ? `translate(${(k * 5).toFixed(1)}px, ${(k * 13).toFixed(1)}px)` : '';
    for (const el of this.shake) el.style.transform = move;
  }

  rest() { for (const el of this.shake) el.style.transform = ''; }
}
