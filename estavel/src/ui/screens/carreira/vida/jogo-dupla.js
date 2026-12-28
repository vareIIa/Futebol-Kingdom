// O que as telas dos jogos da cidade mostram quando se joga a dois: quem está junto no cartaz, a pausa
// dos dois, a espera e o nome por cima do outro. Quem conduz é jogos/dupla.js (J.D).
import { button, esc } from '../../../kit.js';

export const tinta = (c) => (typeof c === 'number' ? c : parseInt(String(c).slice(1), 16) || 0);
export const css = (c) => `#${tinta(c).toString(16).padStart(6, '0')}`;
export const longe = (a, b) => Math.hypot(((a >> 16) & 255) - ((b >> 16) & 255), (((a >> 8) & 255) - ((b >> 8) & 255)) * 1.3, (a & 255) - (b & 255));

// Linha do cartaz: com quem se joga e se ele já entrou.
export const comQuem = (d) => { const g = d.gente[1 - d.eu]; return `<p class="jogo-dois"><i style="--cor:${css(g.cor)}"></i><b>${esc(g.nome)}</b><span data-j="dois">joga com você</span></p>`; };
export const jaVem = (D) => (D.corre ? 'já está jogando' : D.dele ? 'já está esperando você' : 'joga com você');

// Nome por cima do outro (el: .jg-nome). o: { x, y, d } em pixels e metros, ou null fora da vista.
export function nomeia(el, o) { el.classList.toggle('show', !!o); if (o) { el.style.transform = `translate(${o.x.toFixed(1)}px, ${o.y.toFixed(1)}px) translate(-50%, -100%)`; el.style.opacity = Math.min(1, Math.max(0.45, 1.3 - o.d / 60)).toFixed(2); } }
export const nome = (d) => { const g = d.gente[1 - d.eu]; return `<div class="jg-nome" data-j="nome" style="--cor:${css(g.cor)}"><b>${esc(g.nome)}</b></div>`; };

// Janela da pausa e da espera. O andamento fecha sozinho quando o jogo volta (jogo.js).
export function janela(flow, D, titulo) {
  const g = (i) => D.gente[i], outro = () => esc(D.nome);
  const linha = (i, pausa) => {
    const eu = i === D.eu, quer = eu ? D.quero : D.eleQuer, longe_ = !eu && (D.so ? 'Saiu do jogo' : !D.ligado ? 'Sem ligação' : D.eleVolta ? 'Voltando' : D.fora ? 'Em outra janela' : '');
    return `<li${pausa && quer && !longe_ ? ' class="quer"' : ''}><i style="--cor:${css(g(i).cor)}"></i><b>${esc(eu ? 'Você' : g(i).nome)}</b><small>${longe_ || (pausa ? (quer ? 'Pronto para voltar' : 'Na pausa') : eu ? 'Aqui' : 'A caminho')}</small></li>`;
  };
  const larga = button({ id: 'larga', act: 'larga', label: 'Desistir' });
  return {
    render: () => {
      const p = D.parou, pausa = !!p && p.onde === 'pausa', e = D.espera, lista = `<ul class="jogo-gente">${linha(0, pausa)}${linha(1, pausa)}</ul>`;
      if (pausa) {
        const diz = D.so ? titulo : D.quero ? 'O jogo volta quando os dois quiserem.' : D.eleQuer ? `${outro()} já quer voltar.` : p.quem === 1 - D.eu ? `Pausa pedida por ${outro()}.` : 'O jogo volta quando os dois quiserem.';
        return `<div class="dialogo"><h2>Pausa</h2><p>${diz}</p>${D.so ? '' : lista}<div class="dialogo-botoes" data-group="pausa">${button({ id: 'segue', act: 'quer', label: D.quero && !D.so ? `Esperando ${D.nome}` : 'Continuar', strong: true, first: true })}${larga}</div></div>`;
      }
      const diz = e.voltando ? `${outro()} recarregou a página e está voltando.` : e.caiu ? `A ligação com ${outro()} caiu. Estamos tentando de novo.` : D.P ? `O jogo de ${outro()} parou de responder.` : `${outro()} ainda não entrou.`;
      return `<div class="dialogo"><h2>Esperando ${outro()}</h2><p>${diz}</p>${lista}<div class="dialogo-botoes" data-group="pausa">${button({ id: 'so', act: 'so', label: `${D.P ? 'Seguir' : 'Começar'} sem ${D.nome}`, sub: e.falta ? `Dá para escolher em ${e.falta} s` : 'A máquina fica no lugar', off: e.falta ? `Espere mais ${e.falta} s: pode ser só a ligação.` : '', strong: true, first: true })}${D.P ? '' : button({ id: 'volta', act: 'volta', label: 'Esperar' })}${larga}</div></div>`;
    },
    act: { quer: () => { D.quer(); flow.drawModal(); }, so: () => D.segueSo(true), volta: () => flow.done('segue'), larga: () => flow.done('larga') },
    back: () => { if (D.parou && D.parou.onde === 'pausa') { D.quer(); flow.drawModal(); } else if (!D.P) flow.done('segue'); }, start: () => { if (D.parou && D.parou.onde === 'pausa') { D.quer(); flow.drawModal(); } },
  };
}
