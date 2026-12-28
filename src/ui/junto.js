// O que a tela diz sobre o outro durante a partida online, por cima do jogo: que se espera por
// ele, a contagem para a bola voltar a rolar e o sinal fraco. app/online.js manda.
export class Faixa {
  constructor() {
    const faz = (id, html) => { const ja = document.getElementById(id); if (ja) return ja; const el = document.createElement('div'); el.id = id; el.innerHTML = html; el.setAttribute('role', 'status'); document.body.append(el); return el; };
    this.el = faz('junto', '<i></i><b></b>'); this.texto = this.el.querySelector('b');
    this.num = faz('conta', '<b></b>'); this.n = 0;
    this.fraco = faz('sinal', '<i></i><i></i><i></i><span></span>'); this.nivel = 0;
    this.diz = '';
  }

  espera(texto) {
    if (texto === this.diz) return;
    this.diz = texto;
    if (texto) this.texto.textContent = texto;
    this.el.classList.toggle('show', !!texto);
  }

  conta(n) {
    if (n === this.n) return;
    this.n = n;
    const b = this.num.firstElementChild;
    if (n) b.textContent = n;
    this.num.classList.remove('show');
    if (n) { void this.num.offsetWidth; this.num.classList.add('show'); }
  }

  // 0 bom (não aparece), 1 fraco, 2 ruim.
  sinal(nivel) {
    if (nivel === this.nivel) return;
    this.nivel = nivel;
    this.fraco.className = nivel ? `show nivel${nivel}` : '';
    this.fraco.querySelector('span').textContent = nivel === 2 ? 'Conexão ruim' : 'Conexão fraca';
  }

  limpa() { this.espera(''); this.conta(0); this.sinal(0); }
}
