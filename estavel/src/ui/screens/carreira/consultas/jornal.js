// O jornal da carreira: a primeira página, com a notícia escolhida na manchete.
import { photo, crest, esc, nav } from '../../../kit.js';
import { teamOf } from '../pecas.js';
import { letters, startAt } from './comum.js';

// Manchete em uma ou duas linhas que ocupam a largura toda, como em jornal de verdade.
function headline(text) {
  const w = text.split(' '); if (text.length < 15 || w.length < 2) return [text];
  let at = 1, best = 1e9;
  for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < best) { best = d; at = i; } }
  return [w.slice(0, at).join(' '), w.slice(at).join(' ')];
}

const KIND = { jogo: 'Rodada', mercado: 'Mercado da bola', clube: 'Bastidores', voce: 'Sua carreira', premio: 'Premiação', selecao: 'Seleção', geral: 'Geral' };
// Classificados: o pé da página, um par por semana.
const ADS = [
  'Vende-se apito pouco usado. Tratar com o quarto árbitro.', 'Procura-se ponta que volte para marcar. Paga-se bem.', 'Perdi uma chuteira esquerda na beira do rio. Gratifico.', 'Alugo casa com vista para o alambrado. Barulho incluso.',
  'Troco figurinha repetida do goleiro reserva por qualquer coisa.', 'Costuro rede, bandeira e meião furado. Entrego no domingo.', 'Aulas de cabeceio. Traga a própria cabeça.', 'Doa-se cachorro que invade campo. Muito veloz, bom de drible.',
  'Pipoca do seu Nonô: agora também no segundo tempo.', 'Compro radinho de pilha que só pega jogo.', 'Benzedeira especialista em joelho. Atende no intervalo.', 'Vendo lugar na sombra, arquibancada norte.',
];

export function registerJornal(flow, app, run) {
  const { K } = run;

  function picture(n) {
    const c = run.c, id = n.player, P = id && c.players[id], clubs = (n.clubs || []).map(teamOf).filter(Boolean);
    if (P) return `<figure class="gazeta-foto">${photo({ look: P.look, kit: P.club ? teamOf(P.club).kit : undefined, number: P.num, gk: P.pos === 'GOL', height: P.height }, { w: 18 })}<figcaption>${esc(P.name)}${P.club ? `, ${esc(teamOf(P.club).name)}` : ''}</figcaption></figure>`;
    const list = clubs.length ? clubs.slice(0, 2) : run.team ? [run.team] : [];
    return list.length ? `<figure class="gazeta-foto"><div class="gazeta-escudos">${list.map((t) => crest(t, list.length > 1 ? 130 : 200)).join('')}</div><figcaption>${esc(list.map((t) => t.name).join(' e '))}</figcaption></figure>` : '';
  }

  run.screen('car-noticias', {
    enter: (p) => { p.at = p.at || 0; },
    render: (p) => {
      const list = K.news(run.c, 40), top = list[p.at] || list[0], c = run.c, issue = (c.year - c.startYear) * 28 + Math.max(1, c.week);
      if (!top) return `<section class="tela tela-gazeta"><article class="gazeta papel"><h1>Gazeta do Alambrado</h1><p class="nada">A primeira edição sai na semana que vem.</p></article></section>`;
      const k = (issue * 5) % ADS.length, open = top.player && c.players[top.player] ? 'Ver o jogador' : top.clubs && top.clubs.length ? 'Ver o clube' : '';
      return `<section class="tela tela-gazeta"><article class="gazeta papel">
        <header><span>Edição ${issue}</span><h1>Gazeta do Alambrado</h1><span>${esc(K.hub(c).date.label)} de ${c.year}</span></header><p class="gazeta-lema">O jornal de quem vê o jogo em pé</p>
        <div class="gazeta-pagina"><section class="gazeta-capa${picture(top) ? '' : ' sem-foto'}"${open ? nav({ id: 'capa', act: 'open', ok: open }) : ''}>
          <h2>${letters(headline(top.title), 7.4, 9)}</h2><div class="gazeta-corpo">${picture(top)}<div><p class="gazeta-chapeu">${esc(KIND[top.kind] || 'Geral')}${top.date ? `, ${esc(top.date)}` : ''}</p><p class="gazeta-texto">${esc(top.text)}</p></div></div>
          <aside class="gazeta-classificados"><b>Classificados</b><p>${esc(ADS[k])}</p><p>${esc(ADS[(k + 3) % ADS.length])}</p><p>${esc(ADS[(k + 7) % ADS.length])}</p></aside></section>
        <div class="gazeta-notas" data-group="notas" data-scroll="notas">${list.map((n, i) => `<button type="button" class="gazeta-nota${i === p.at ? ' na-capa' : ''}"${nav({ id: `nota:${i}`, act: 'read', ok: i === p.at ? 'Já está na capa' : 'Pôr na capa', data: { at: i } })}><small>${esc(KIND[n.kind] || 'Geral')}${n.date ? ` · ${esc(n.date)}` : ''}</small><b>${esc(n.title)}</b><span>${esc(n.text)}</span></button>`).join('')}</div></div></article></section>`;
    },
    mount: (p) => startAt(flow, p, `nota:${p.at}`),
    act: {
      read: (el, p) => { p.at = Number(el.dataset.at); flow.refresh(); },
      open: (_, p) => { const n = K.news(run.c, 40)[p.at]; if (n.player && run.c.players[n.player]) flow.go('car-jogador', { id: n.player }); else flow.go('car-clube', { id: n.clubs[0] }); },
    },
  });
}
