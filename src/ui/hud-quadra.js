// O placar na quadra (sim/rua.js): quanto falta para acabar, a Moral de cada time embaixo do
// nome dele, a bola quente e o que cada lance rendeu. hud.js chama; no estádio nada disto
// aparece.
import { RUA } from '../config.js';

// O que encheu a Moral (evento 'lance'), dito embaixo do placar.
const LANCE = { caneta: 'Caneta!', drible: 'Drible', finta: 'Enganou', bote: 'Roubou', defesa: 'Defendeu', parede: 'Na parede', primeira: 'De primeira' };
const LANCE_T = 1.1; // s
const FORA = { corner: 'Escanteio', throwin: 'Lateral', goalkick: 'Bola do goleiro', foul: 'Falta', penalty: 'Pênalti' };

const relogio = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export class HudQuadra {
  constructor(hud) { this.hud = hud; this.on = false; }

  // Partida montada. Na quadra, põe as peças dentro do placar.
  monta(match) {
    const board = this.hud.el.board, velho = board.querySelector('#quente');
    if (velho) velho.remove();
    this.on = match.campo.pequeno; this.lances = [0, 0];
    board.classList.toggle('na-quadra', this.on);
    if (!this.on) return;
    this.lado = [0, 1].map((k) => {
      const el = document.getElementById(`pl${k}`);
      el.insertAdjacentHTML('beforeend', '<span class="pl-moral"><i></i></span><span class="pl-lance"></span>');
      return { moral: el.querySelector('.pl-moral'), cheio: el.querySelector('.pl-moral i'), lance: el.querySelector('.pl-lance') };
    });
    board.insertAdjacentHTML('beforeend', '<div id="quente"><i></i><b>Bola quente</b><span>o gol vale 2</span></div>');
    this.quente = board.querySelector('#quente');
  }

  // Um lance da partida. Devolve true se já disse tudo que havia a dizer.
  evento(e) {
    if (!this.on) return false;
    const { hud } = this;
    switch (e.type) {
      case 'lance': this.diz(e.team, LANCE[e.nome]); return true;
      case 'quente': hud.say('Bola quente', 'O próximo gol vale 2, de quem for', 2.2, e.team); return true;
      case 'esfriou': hud.say('Esfriou', 'O gol volta a valer 1', 1.4); return true;
      case 'ouro': hud.say('Gol de ouro', 'Quem marcar leva', 2.6); return true;
      case 'whistle': hud.say('Acabou', '', 1.7); return true;
      case 'out':
        if (e.kind === 'longe') hud.say('De longe não vale', 'Chute de dentro da zona', 1.8);
        else if (FORA[e.kind]) hud.say(FORA[e.kind], (hud.teams[e.team] || {}).name || '', 1.1, e.team);
        return true;
      default: return false;
    }
  }

  // Embaixo do nome do time, um lance por vez: o novo troca o velho.
  diz(team, texto) {
    const { hud } = this, k = hud.order.indexOf(team), el = this.lado[k].lance;
    hud.put(el, 'text', texto); hud.put(el, 'class', 'pl-lance');
    void el.offsetWidth; hud.put(el, 'class', 'pl-lance show');
    this.lances[k] = LANCE_T;
  }

  update(match, dt) {
    const { hud } = this, { regra: R, rua: Q } = match, E = hud.el;
    const falta = R.tempo ? Math.max(0, Math.ceil(R.tempo - match.time)) : Math.floor(match.time);
    hud.put(E.clock, 'text', Q.ouro ? 'Ouro' : relogio(falta));
    hud.put(E.clock, 'class', Q.ouro ? 'ouro' : R.tempo && falta <= 10 ? 'acaba' : '');
    hud.put(E.added, 'text', R.gols && !Q.ouro ? `até ${R.gols}` : '');

    hud.put(this.quente, 'class', Q.quente > 0 ? 'show' : '');
    if (Q.quente > 0) hud.put(this.quente.firstElementChild, 'transform', `scaleX(${(Q.quente / RUA.quente).toFixed(3)})`);
    this.lado.forEach((L, k) => {
      const t = hud.order[k], v = R.moral ? Q.moral[t] : 0, cheia = v >= 1 && !(Q.quente > 0);
      hud.put(L.moral, 'class', !R.moral || Q.quente > 0 ? 'pl-moral some' : cheia ? 'pl-moral cheia' : 'pl-moral');
      hud.put(L.cheio, 'transform', `scaleX(${v.toFixed(3)})`);
      // Cheia e minha: já dá para esquentar a bola. Senão, o último lance.
      if (cheia && t === match.U.team && !match.demo) {
        this.lances[k] = 0;
        hud.put(L.lance, 'text', 'Moral cheia'); hud.put(L.lance, 'class', 'pl-lance chama');
      } else if (this.lances[k] > 0) this.lances[k] -= dt;
      else { hud.put(L.lance, 'class', 'pl-lance'); hud.put(L.lance, 'text', ''); }
    });
  }
}
