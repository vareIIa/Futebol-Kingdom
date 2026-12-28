// A baliza a dois, em conta: a mesma vaga, uma tentativa de cada um. Enquanto um dirige, o outro fica
// na calçada e orienta com cinco sinais; depois trocam. Vale para os dois a melhor das duas.
//
//   const R = new Revezo({ primeiro })      a pessoa (0 ou 1) que dirige antes
//   R.passo(dt, [cmd, cmd])                 { moveX volante, aimX gas, aimZ freio, flickX, flickZ, passPressed } de cada um
//   R.dirige · R.prova                      quem está ao volante e a prova dele (prova.js)
//   R.sinal, R.sinalT                       o que quem orienta manda agora ('' = nada) e há quanto tempo
//   R.feitas                                [{ q, ok, toques, manobras, t, folga, torto, motivo }] · R.melhor   a que vale
//   R.troca                                 s até a próxima vez, com a de agora já decidida (senão, 9) · R.pedal   o pé de quem dirige, 0 a 1
//   R.fase                                  'prova' → 'fim' · R.sinais   os da prova, e mais: sinal { k }, troca { k: quem dirige }
//   R.larga(q)                              q foi embora: a vez dele fica com o outro
import { Math } from '../../core/mat.js';
import { Prova } from './prova.js';

export const SINAIS = ['vem', 'esquerda', 'direita', 'para', 'agora'];
const FICA = 1.1, PISCA = 0.5;               // s que o sinal dura depois de solto · que o "agora" segura a vez
const OLHA = { bom: 3.6, ruim: 0.9 };        // s olhando como ficou, antes da troca (quem errou já esperou a bronca)
const TETO = 0.5;                            // quanto do direcional vale como sinal
const PARADO = { volante: 0, gas: 0, freio: 0 };

export class Revezo {
  constructor({ primeiro = 0 } = {}) { Object.assign(this, { turnos: [primeiro, 1 - primeiro], vez: 0, feitas: [], espera: 0, sinal: '', sinalT: 0, tinha: '', pedal: 0, foi: -1, fase: 'prova', sinais: [], prova: new Prova({ tentativas: 1 }) }); }

  get dirige() { return this.turnos[this.vez]; }
  get troca() { const P = this.prova; return P.fase !== 'fim' || this.fase === 'fim' ? 9 : (P.ok ? OLHA.bom : OLHA.ruim) - this.espera; }
  get orienta() { const q = 1 - this.dirige; return this.foi === q ? -1 : q; }
  // Passar vale mais; entre duas iguais, menos toques e menos manobras.
  get melhor() { const nota = (f) => (f.ok ? 0 : 100) + f.toques * 10 + f.manobras; return this.feitas.reduce((a, b) => (!a || nota(b) < nota(a) ? b : a), null); }

  passo(dt, cmds) {
    const P = this.prova, c = this.fase === 'prova' ? cmds[this.dirige] : null, o = this.orienta;
    const pe = c && c.moveX !== undefined ? { volante: c.moveX, gas: Math.max(0, c.aimX), freio: Math.max(0, c.aimZ) } : PARADO; this.pedal = Math.max(pe.gas, pe.freio); P.passo(dt, pe); if (P.sinais.length) this.sinais.push(...P.sinais.splice(0));
    if (this.fase === 'fim') return;
    this.sinaliza(dt, P.fase === 'prova' && o >= 0 ? cmds[o] : null);
    if (P.fase === 'fim' && ((this.espera += dt), this.troca <= 0 || this.vez + 1 >= this.turnos.length)) this.passa();
  }
  sinaliza(dt, c) {
    const x = (c && c.flickX) || 0, z = (c && c.flickZ) || 0, ax = Math.abs(x), az = Math.abs(z), novo = !c ? '' : c.passPressed ? 'agora' : Math.max(ax, az) < TETO ? '' : ax >= az ? (x < 0 ? 'esquerda' : 'direita') : z < 0 ? 'vem' : 'para';
    this.sinalT += dt; if (novo && novo !== this.tinha && !(this.sinal === 'agora' && novo !== 'agora' && this.sinalT < PISCA)) { this.tinha = this.sinal = novo; this.sinalT = 0; this.sinais.push({ tipo: 'sinal', k: novo }); return; }
    if (!novo) this.tinha = ''; else if (novo === this.sinal && novo !== 'agora') this.sinalT = Math.min(this.sinalT, 0.4); // (enquanto segura, não some)
    if (this.sinal && this.sinalT > FICA) this.sinal = '';
  }
  // Fecha a vez de quem dirigiu e chama o outro.
  passa() {
    const P = this.prova; this.feitas.push({ q: this.dirige, ok: P.ok, toques: P.toques, manobras: P.manobras, t: P.t, folga: P.folga, torto: P.torto, motivo: P.motivo }); this.sinal = this.tinha = ''; this.espera = 0;
    if (this.vez + 1 >= this.turnos.length) { this.fase = 'fim'; return; }
    this.vez++; this.prova = new Prova({ tentativas: 1 }); this.sinais.push({ tipo: 'troca', k: this.dirige });
  }
  // Quem foi embora ao volante deixa a prova no meio: ela recomeça com quem ficou.
  larga(q) {
    if (this.fase === 'fim') return; const era = this.dirige; this.foi = q; this.turnos = this.turnos.map((t, i) => (i < this.vez || (i === this.vez && this.prova.fase === 'fim') ? t : 1 - q)); this.sinal = this.tinha = '';
    if (era === q && this.prova.fase !== 'fim') { this.prova = new Prova({ tentativas: 1 }); this.espera = 0; this.sinais.push({ tipo: 'troca', k: this.dirige }); }
  }
  // O que tem de ser igual nas duas máquinas.
  numeros() { const P = this.prova, v = P.v; return [this.vez, this.feitas.length, this.espera, SINAIS.indexOf(this.sinal), this.sinalT, P.t, P.manobras, P.toques, P.marcha, P.troca, P.quieto, P.espera, P.perto, v.x, v.z, v.yaw, v.u, v.v, v.r, v.d, v.vol, v.ax, v.ay, v.roda, ...P.cones.flatMap((k) => [k.x, k.z, k.ang, k.va, k.anda])]; }
}
