// Ritmo: mantém o jogo em 60 quadros por segundo quando a placa não acompanha. Mede quanto
// ela leva para desenhar a cena e, se passar do teto, pede a cena menor que a tela; quando
// sobra folga, volta a crescer. Só muda a imagem do campo: placar e menus são página.
//
//   const r = new Ritmo(gl);
//   r.comeca(); desenha(); r.termina();   em volta do desenho da cena
//   if (r.quadro(intervalo)) usa(r.escala);   uma vez por quadro, em ms
const ESCALAS = [1, 0.87, 0.75, 0.63]; // lado da cena em relação à tela
const TETO = 13.5, FOLGA = 10.5;       // ms na placa: acima encolhe; cresce se couber abaixo
const LENTO = 24;                      // sem medida da placa, vale o intervalo entre quadros (ms)
const CADA = 6, MEDIDAS = 5;           // mede um quadro a cada CADA; decide pela mediana

export class Ritmo {
  constructor(gl) {
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); // (falta em alguns navegadores)
    this.fila = []; this.aberta = null; this.conta = 0;
    this.zera();
  }

  zera() { this.i = 0; this.recomeca(); }
  recomeca() { this.ms = []; this.tempo = 0; this.media = 0; }
  get escala() { return ESCALAS[this.i]; }
  get placa() { return this.ms.length < MEDIDAS ? null : [...this.ms].sort((a, b) => a - b)[MEDIDAS >> 1]; }
  // Ainda dá para encolher, e é a placa que segura o quadro.
  get podeEncolher() { return this.i < ESCALAS.length - 1 && (!this.ext || this.placa === null || this.placa > TETO); }

  comeca() {
    if (!this.ext || this.fila.length > 2 || ++this.conta % CADA) return;
    this.aberta = this.gl.createQuery(); this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.aberta);
  }
  termina() {
    if (!this.aberta) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.fila.push([this.aberta, this.i]); this.aberta = null;
  }

  // Devolve true quando a escala mudou.
  quadro(dt) {
    const gl = this.gl;
    while (this.fila.length && gl.getQueryParameter(this.fila[0][0], gl.QUERY_RESULT_AVAILABLE)) {
      const [q, i] = this.fila.shift();
      if (i === this.i) { this.ms.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); if (this.ms.length > MEDIDAS) this.ms.shift(); }
      gl.deleteQuery(q);
    }
    this.tempo += dt; this.media = this.media ? this.media + (dt - this.media) * 0.08 : dt;
    const placa = this.placa, menor = this.i < ESCALAS.length - 1;
    const encolhe = menor && (this.ext ? placa !== null && placa > TETO && this.tempo > 600 : this.media > LENTO && this.tempo > 1500);
    // Para crescer, o custo previsto no tamanho maior tem de caber com folga. (Sem medida da
    // placa não há como prever: fica no tamanho que funcionou.)
    const cresce = !encolhe && this.i > 0 && placa !== null && this.tempo > 5000 && placa * (ESCALAS[this.i - 1] / this.escala) ** 2 < FOLGA;
    if (!encolhe && !cresce) return false;
    this.i += encolhe ? 1 : -1; this.recomeca();
    return true;
  }
}
