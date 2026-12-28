// O parceiro no pé da tela, à direita da barra de comandos: quem é, onde está e, quando ele quer
// alguma coisa, o que é. Aparece em toda tela da carreira em dupla; o clique abre a sala.
import { esc, mountPhotos } from '../../../kit.js';
import { medida } from '../../online/pecas.js';
import { dizOnde, rosto } from './pecas.js';

const CHAMA = { jogar: 'quer jogar', aovivo: 'quer acompanhar', simular: 'quer só o resultado', toca: 'quer jogar a semana', resolve: 'quer o resultado da semana', vira: 'já fechou a semana', larga: 'quer largar o mural', espera: 'quer esperar no bairro', segue: 'quer seguir sem assinar' };
const FALTA = { caiu: 'Sem ligação, voltando', saiu: 'Saiu da sala', fechou: 'A sala fechou', mesa: 'Voltou para a sala', campo: 'Ainda em campo' };

export class FaixaDupla {
  constructor(flow) {
    this.el = document.createElement('button');
    Object.assign(this.el, { type: 'button', id: 'parceiro', tabIndex: -1, onclick: () => this.D && !flow.modals.length && this.D.pausa() });
    flow.bar.after(this.el); this.D = null; this.html = '';
  }
  liga(D) {
    const cor = (ele) => `var(--p${D.lugar(ele)})`, { style } = this.el.parentElement;
    style.setProperty('--meu', cor(false)); style.setProperty('--dele', cor(true));
    this.D = D; D.ouve = () => this.poe(); this.relogio = setInterval(() => this.poe(), 1000); this.poe();
  }
  solta() { clearInterval(this.relogio); this.D = null; this.el.className = ''; }

  // O que ele quer de mim agora, ou o que anda fazendo.
  diz() {
    const { D } = this;
    if (D.falta) return [FALTA[D.falta], 'longe'];
    const [meu, dele] = D.votos();
    if (dele && dele !== meu && CHAMA[dele]) return [CHAMA[dele], 'chama'];
    if (D.chamei) return ['Vendo o seu convite', ''];
    return [dizOnde(D.presenca), ''];
  }
  poe() {
    const { D } = this;
    if (!D || !D.run.c || D.emCampo || D.flow.vista) { this.el.className = ''; return; } // jogando, a tela é só do jogo
    const [texto, cls] = this.diz(), m = medida(D.sala), html = `${rosto(D.run, true, 2.3)}<span><b>${esc(D.nome)}</b><small>${esc(texto)}</small></span><i class="on-barras on-barras-${D.junto ? m.barras : 0}" aria-hidden="true"><i></i><i></i><i></i></i>`;
    this.el.className = `show ${cls}`;
    if (html !== this.html) { this.html = html; this.el.innerHTML = html; mountPhotos(this.el); }
  }
}
