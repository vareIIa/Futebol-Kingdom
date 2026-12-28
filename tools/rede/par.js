// Dois elos ligados um no outro na mesma página, sem rede: a demora, o tremor e a perda que se
// pedir. É a interface de src/rede/elo.js, para as bancadas do lobby e da partida.
//
//   const [a, b] = par({ ida: 80, treme: 20, perde: 2 })   // ida e volta em ms, tremor em ms, perda em %
//   a.derruba(ms)     cai dos dois lados e volta sozinho depois (sem ms: até a.religa())
//   a.religa({ novo }) novo: como se a página do outro lado tivesse recomeçado
//   relogio: { agora(), depois(ms, fn) }   para rodar em tempo simulado · sorteia: () => 0 a 1
import { limpa } from '../../src/rede/limpa.js';

const DAQUI = { agora: () => performance.now(), depois: (ms, fn) => setTimeout(fn, ms) };

export function par({ ida = 0, treme = 0, perde = 0, relogio = DAQUI, sorteia = Math.random } = {}) {
  const R = { ida, treme, perde, no: true, vez: 0 }; // vez: o que saiu antes da queda não chega depois dela
  const cria = (oferece) => ({
    oferece, estado: 'aberto', ping: { ida, treme }, falhas: 0, rede: R, bytes: 0, pacotes: 0, fila: [], chega: 0,
    onestado() {}, onmsg() {}, oncomando() {},
    demora() { return R.ida / 2 + (sorteia() + sorteia() - 1) * R.treme; }, // o tremor em volta da média
    manda(obj) {
      const l = limpa(obj);
      if (l === null && obj !== null) throw new Error('Recado grande demais para a ligação.');
      if (this.estado !== 'fechado') { this.fila.push(JSON.stringify(l)); this.escoa(); }
      return l;
    },
    escoa() {
      if (this.estado !== 'aberto') return;
      for (const json of this.fila.splice(0)) {
        // Perdeu, manda de novo: chega mais tarde e segura os que vêm atrás.
        let d = this.demora();
        while (sorteia() * 100 < R.perde) d += R.ida + 50;
        this.chega = Math.max(this.chega, relogio.agora() + Math.max(0, d));
        const vez = R.vez;
        relogio.depois(this.chega - relogio.agora(), () => { if (vez === R.vez) this.outro.onmsg(limpa(JSON.parse(json))); else this.fila.push(json); });
      }
    },
    comanda(bytes) {
      if (this.estado !== 'aberto') return;
      this.bytes += bytes.length; this.pacotes++;
      if (sorteia() * 100 < R.perde) return;
      const copia = bytes.slice(), vez = R.vez;
      relogio.depois(Math.max(0, this.demora()), () => { if (vez === R.vez && this.outro.estado === 'aberto') this.outro.oncomando(copia); });
    },
    muda(e, mais = {}) { if (this.estado !== e) { this.estado = e; this.onestado(e, mais); } },
    derruba(ms) { if (this.estado !== 'aberto') return; R.vez++; this.muda('caiu', { volta: true }); this.outro.muda('caiu', { volta: true }); if (ms) relogio.depois(ms, () => this.religa()); },
    religa({ novo = false } = {}) {
      if (this.estado !== 'caiu') return;
      if (novo) this.fila = [];
      this.outro.muda('aberto', { volta: true, novo: false }); this.muda('aberto', { volta: true, novo });
      this.escoa(); this.outro.escoa();
    },
    fecha() { this.muda('fechado'); relogio.depois(R.ida / 2, () => this.outro.muda('fechado')); },
  });
  const a = cria(false), b = cria(true);
  a.outro = b; b.outro = a;
  return [a, b];
}
