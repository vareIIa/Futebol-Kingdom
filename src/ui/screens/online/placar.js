// Placar e revanche. A mesma folha para a sala (com o placar da noite entre os dois) e para o jogo
// contra a máquina.
import { button, crest, esc } from '../../kit.js';
import { modoDe } from '../../../data/campos.js';
import { rivalDe } from './regras.js';
import { dupla, boneco, uniformes, clubeDe, temaDoLugar } from './fundo.js';
import { ondeE } from './textos.js';

// Risquinhos de caderno: quatro em pé e o quinto atravessado.
function riscos(n) {
  const w = 58, k = Math.ceil(n / 5) || 1;
  const p = Array.from({ length: Math.min(n, 25) }, (_, i) => { const x = Math.floor(i / 5) * w, j = i % 5; return j < 4 ? `M${x + 6 + j * 10 + ((i * 7) % 3)} 5 l${((i * 5) % 4) - 2} 32` : `M${x + 1} 30 L${x + 44} 10`; }).join('');
  return `<svg viewBox="0 0 ${Math.min(k, 5) * w} 42" class="on-riscos" aria-hidden="true"><path d="${p}" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>`;
}
// lados: [{ nome, T }] · noite: [n, n] ou null
export function folhaDoPlacar({ titulo, lados, placar, gols, noite, onde, botoes, nota = '' }) {
  const lista = (s) => gols.filter((g) => g.side === s).map((g) => `<li><b class="num">${esc(g.min)}’</b><span>${esc(g.name)}${g.note ? ` <small>${esc(g.note)}</small>` : ''}</span></li>`).join('') || '<li class="on-sem">Não marcou</li>';
  const lado = (i) => `<div class="on-fim-lado on-fim-${i}">${crest(lados[i].T, 72)}<span class="on-cabe"><b class="caber" data-fit="3.4" data-fit-max="3.4">${esc(lados[i].nome)}</b></span></div>`;
  return `<h1 class="on-fim-titulo papel"><span>${esc(titulo)}</span></h1><div class="on-fim papel">
    <header>${lado(0)}<p class="on-fim-gols num" aria-label="${placar[0]} a ${placar[1]}"><b>${placar[0]}</b><i>×</i><b>${placar[1]}</b></p>${lado(1)}</header>
    <div class="on-fim-autores"><ul data-scroll="g0">${lista(0)}</ul><div class="on-noite">${noite ? `<small>A noite de vocês</small><div>${riscos(noite[0])}<b class="num">${noite[0]} a ${noite[1]}</b>${riscos(noite[1])}</div>` : ''}<span>${esc(onde)}</span></div><ul data-scroll="g1">${lista(1)}</ul></div>
    ${nota ? `<p class="on-nota">${esc(nota)}</p>` : ''}<div class="on-fim-acoes" data-group="acoes">${botoes}</div></div>`;
}

export function registerPlacar(flow, { topo, placa, baloes, falas, queda, conversa, pergunta, liga, passo, painel }) {
  flow.add('sala-placar', {
    music: 'cheio',
    enter: (p) => { liga(p); },
    render: (p) => {
      const { S, eu } = p.ses, { placar, gols, motivo } = S.ultimo, outro = S.gente[1 - eu], meu = S.gente[eu], g = S.gente, vence = placar[0] === placar[1] ? -1 : placar[0] > placar[1] ? 0 : 1;
      const lados = S.juntos ? [{ nome: g[1] ? `${g[0].nome} e ${g[1].nome}` : g[0].nome, T: clubeDe(g[0]) }, { nome: rivalDe(S).name, T: rivalDe(S) }] : g.map((x) => ({ nome: x ? x.nome : 'Lugar vago', T: x ? clubeDe(x) : rivalDe(S) }));
      const titulo = motivo !== 'fim' ? 'Parou no meio' : vence < 0 ? 'Ficou no empate' : S.juntos ? (vence ? 'A máquina levou' : 'Vitória dos dois') : `${lados[vence].nome} levou`;
      const quer = meu.voto === 'revanche', ele = outro && outro.voto === 'revanche';
      const botoes = button({ id: 'revanche', act: 'revanche', label: quer ? 'Revanche marcada' : 'Revanche', sub: !outro ? 'Falta alguém entrar' : quer ? `Falta ${outro.nome}` : ele ? `${outro.nome} já quer` : 'Mesmos times, mesma quadra', strong: !quer, first: true, ok: quer ? 'Desmarcar' : 'Revanche' })
        + button({ id: 'trocar', act: 'trocar', label: 'Trocar de jogo', sub: 'Volta para a parede, os dois juntos' }) + button({ id: 'sai', act: 'sai', label: 'Sair da sala' });
      return `<section class="tela on-sala on-fase-placar">${topo(p)}<div class="on-palco">${baloes()}${placa(p, 0)}${placa(p, 1)}</div>${folhaDoPlacar({ titulo, lados, placar, gols, noite: S.noite, onde: `${modoDe(S.modo).nome}, ${ondeE(S.lugar, S.hora)}`, botoes })}</section>`;
    },
    mount: (p, el) => { falas(p, el); queda(p, el); },
    tick: (dt, p) => passo(dt, p),
    act: { revanche: (el, p) => p.ses.pede('voto', 'revanche'), trocar: (el, p) => p.ses.pede('trocar'), sai: (el, p) => pergunta(p) },
    extra: (p) => ({ west: { label: 'Conversar', run: () => conversa(p) }, zoom: { label: 'Sala e convite', run: () => painel(p) } }),
    back: (p) => pergunta(p), backLabel: 'Sair da sala', turn: false,
    theme: (p) => temaDoLugar(p.ses.S.lugar, p.ses.S.hora),
    scene: (p) => {
      const { S } = p.ses, kits = uniformes(S), [a, b] = S.ultimo.placar;
      const pose = (i) => (p.pose[i] ? p.pose[i].id : a === b ? 'maos_cintura' : (S.juntos ? a > b : (a > b) === !i) ? 'comemora' : 'maos_cintura');
      return dupla(S.lugar, S.hora, S.gente.map((g, i) => g && boneco(g, { pose: pose(i) }, kits[S.juntos ? 0 : i])));
    },
  });
}
