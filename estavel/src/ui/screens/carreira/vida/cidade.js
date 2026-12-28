// Aba Cidade: o mapa, com um marco por lugar, e a folha do que há no lugar em foco. O dia
// passa conforme as folgas acabam: manhã, tarde e noite.
import { esc, nav, button } from '../../../kit.js';
import { temaDaHora } from '../../../palco.js';
import { PONTOS } from '../../../arte/cidade.js';
import { foto } from './elenco.js';
import { folgas, vales } from './comum.js';
import { goLabel, money, seedOf, tip } from '../pecas.js';
import { dizOnde, noMapa, rosto } from '../dupla/pecas.js';

const HORA = ['noite', 'tarde', 'manha'];
// No mapa cabe o nome curto; o inteiro está na folha.
const CURTO = { ct: 'CT', galeria: 'Galeria', escritorio: 'Empresário', radio: 'Rádio', laje: 'Laje', kart: 'Kartódromo', casa: 'Casa' };

export const horaDaSemana = (free) => HORA[Math.min(2, free)];

export const cityTab = ({ flow, run, K }) => {
  const olha = (p) => (p.cidade = p.cidade || K.cityView(run.c));

  // Em dupla, onde cada um está: eu, no último lugar em que entrei; ele, onde a máquina dele diz.
  const aqui = (id) => (!run.dupla ? [] : [run.lugar === id || (!run.lugar && id === 'casa') ? false : null, run.dupla.junto && noMapa(run.dupla.presenca) === id ? true : null].filter((x) => x != null));
  const pinos = (id) => { const L = aqui(id); return L.length ? `<span class="ponto-dupla">${L.map((ele) => `<i class="pino-${run.dupla.lugar(ele)}">${rosto(run, ele)}</i>`).join('')}</span>` : ''; };

  function ponto(q, p) {
    const { x, y, h } = PONTOS[q.id];
    return `<button type="button" class="ponto${q.abertos || q.chama.length ? '' : ' parado'}" style="--x:${x};--y:${y};--h:${h}"${nav({ id: `lugar:${q.id}`, act: 'lugar', ok: 'Ir para lá', first: q.id === p.lugar, data: { id: q.id } })}>
      ${q.chama.length ? `<span class="ponto-quem">${foto(q.chama[0])}</span>` : ''}<span class="ponto-nome">${esc(CURTO[q.id] || q.nome)}</span>${pinos(q.id)}</button>`;
  }
  const preco = (a) => `${a.ganha ? `+${money(a.ganha)}` : a.cost ? money(a.cost) : ''} ${a.folga ? vales(a.folga) : ''}`;
  // O rosto dele na linha: esse dá para fazer junto.
  const linha = (a) => `<li class="${a.can ? '' : 'fechado'}"><span>${esc(a.t)}</span><i class="num">${a.can && run.dupla && a.junto === null ? rosto(run, true, 1.5) : ''}${a.can ? preco(a) : ''}</i></li>`;
  const eleAqui = (id) => (aqui(id).includes(true) ? `<p class="dupla-linha">${rosto(run, true, 2.6)}<span><b>${esc(run.dupla.nome)}</b> ${esc(dizOnde(run.dupla.presenca).toLowerCase())}</span></p>` : '');

  function folha(p, v) {
    const q = K.placeView(run.c, p.lugar), dica = tip(run, 'cidade', 'Cada folga paga um programa. Entrar nas lojas é de graça, e o que sobrar vira descanso.');
    return `<aside class="folha papel cidade-folha"><header><h2>${esc(q.nome)}</h2></header>
      <div class="cidade-lugar"><p class="cidade-desc">${esc(q.desc)}${q.longe ? ' <b>Ida e volta de ônibus.</b>' : ''}</p>${eleAqui(q.id)}
        ${q.chamados.map((s) => `<p class="chamado">${foto(s.quem)}<span><small>${esc(s.nome)} está esperando você</small><b>${esc(s.titulo)}</b></span></p>`).join('')}
        <ul class="cidade-atos">${q.atos.map(linha).join('')}</ul>${q.portas.length ? `<p class="cidade-portas"><small>Portas</small> ${q.portas.map((d) => `<b>${esc(d.label)}</b>`).join('')}</p>` : ''}${dica}</div>
      <div class="cidade-pe">${folgas(v)}${button({ id: 'go', act: 'go', label: goLabel(p.hub), ok: goLabel(p.hub), strong: !v.free, cls: 'botao-cheio' })}</div></aside>`;
  }

  return {
    html: (p) => {
      p.cidade = null; const v = olha(p);
      p.lugar = p.lugar || (v.lugares.find((q) => q.chama.length) || v.lugares[0]).id;
      const a = PONTOS[p.luzDe || p.lugar], b = PONTOS[p.lugar]; p.luzDe = null;
      return `<div class="cidade-mapa" data-group="mapa"><i class="cidade-luz" style="--x:${b.x};--y:${b.y};--ax:${a.x};--ay:${a.y}"></i>${v.lugares.map((q) => ponto(q, p)).join('')}</div>${folha(p, v)}`;
    },
    focus: (id, p) => { const [k, v] = id.split(':'); if (k === 'lugar' && v !== p.lugar) { p.luzDe = p.lugar; p.lugar = v; flow.refresh(); } },
    act: { lugar: (el) => flow.go('car-lugar', { id: el.dataset.id }) },
    theme: (p) => temaDaHora(horaDaSemana(olha(p).free)),
    scene: (p) => { const v = olha(p); return { print: { kind: 'cidade', paisagem: v.paisagem, hora: horaDaSemana(v.free), semente: seedOf(v.nome) % 997, cor: run.team.kit.shirt } }; },
  };
};
