// Passagem entre dois planos (evento 'cut' da partida): guarda o último quadro por cima
// do campo e o apaga enquanto o novo já corre por baixo, como na transmissão.
const TEMPO = 0.32;    // s
const LARGURA = 1280;  // o quadro guardado não precisa de mais que isto (px)

export class Passagem {
  constructor(tela) {
    this.tela = tela; this.t = 0;
    this.pedida = false;  // o próximo quadro desenhado é o último deste plano
    const c = this.el = document.createElement('canvas');
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none';
    this.cx = c.getContext('2d', { alpha: false });
    document.body.prepend(c); // acima do campo, abaixo do placar e das telas
  }

  // Logo depois de desenhar o campo, no mesmo quadro: depois o navegador já apagou o desenho.
  depois() {
    if (!this.pedida) return;
    this.pedida = false;
    const s = this.tela, c = this.el, k = Math.min(1, LARGURA / s.width), w = Math.round(s.width * k), h = Math.round(s.height * k);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.cx.drawImage(s, 0, 0, w, h);
    this.t = TEMPO; c.style.opacity = 1; c.style.display = 'block';
  }

  update(dt) {
    if (this.t <= 0) return;
    this.t -= dt;
    const u = Math.max(0, this.t / TEMPO);
    this.el.style.opacity = u * u * (3 - 2 * u);
    if (this.t <= 0) this.el.style.display = 'none';
  }
}
