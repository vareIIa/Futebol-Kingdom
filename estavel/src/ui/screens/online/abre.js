// O cartaz do confronto, na tela enquanto a quadra é montada. Serve ao jogo contra a IA, ao
// online e às partidas de quadra da carreira (que podem trazer spec.poster).
import { crest, esc } from '../../kit.js';
import { temaDaHora } from '../../palco.js';
import { hex, themeOf } from '../../theme.js';
import { modoDe, lugarDe } from '../../../data/campos.js';
import { SKINS, HAIR_COLORS } from '../../../data/looks.js';
import { horaDaArte } from './arte/lugares.js';
import { fimDe, horaDe, lista } from './textos.js';

// O recorte de papel de alguém: as cores do uniforme e as da pessoa.
export function recorte(p, kit) {
  const L = (p && p.look) || {}, fio = L.hair ? HAIR_COLORS[L.hair.color] : null, liso = L.hair && L.hair.style === 'careca', pele = SKINS[L.skin ?? 5];
  return { camisa: kit.shirt, calcao: kit.shorts, meia: kit.socks, detalhe: kit.num ?? kit.trim ?? 0xf3f5f4, pele, cabelo: liso ? pele : fio ? fio[1] : 'tinta', numero: (p && p.number) || 10 };
}

export function registerAbre(flow, app) {
  const lados = (spec) => (spec.order || [0, 1]).map((i) => {
    const T = spec.teams[i], gente = (spec.gente || []).filter((g, n) => spec.users && spec.users[n] && spec.users[n].team === i);
    return { T, gente, quem: T.squad && T.squad[T.captain ?? 0] };
  });
  flow.add('quadra-abre', {
    music: 'abertura',
    render: ({ spec }) => {
      const [modo, lugar] = spec.campo.split('@'), M = modoDe(modo), P = spec.poster || {}, L = lados(spec), regra = spec.regra || { gols: 0, tempo: spec.duration };
      const lado = ({ T, gente }, c) => `<div class="on-abre-lado on-abre-${c}" style="--lado:${hex(themeOf(T).main)};--lado-letra:${hex(themeOf(T).onMain)}">
        ${crest(T, 116)}<span class="on-cabe"><b class="caber" data-fit="6.2" data-fit-max="6.2">${esc(gente.length ? lista(gente.map((g) => g.nome)) : T.name)}</b></span>${gente.length ? `<small>${esc(T.name)}</small>` : ''}</div>`;
      return `<section class="tela tela-abertura on-abre">
        <header class="on-abre-topo papel"><b>${esc(P.title || M.nome)}</b><span>${esc(P.info || `${lugarDe(lugar).nome}, ${horaDe(spec.hora || lugarDe(lugar).horas[0])}`)}</span></header>
        <div class="on-abre-nomes">${lado(L[0], 'a')}<i class="on-abre-x">×</i>${lado(L[1], 'b')}</div>
        <footer class="on-abre-pe"><b>${esc(fimDe(regra))}</b>${regra.moral ? '<span>Bola quente ligada</span>' : ''}</footer>
        <i class="carregando-barra"></i></section>`;
    },
    any: () => app.skipPoster(),
    theme: ({ spec }) => temaDaHora(horaDaArte(spec.hora || lugarDe(spec.campo.split('@')[1]).horas[0])),
    scene: ({ spec }) => {
      const [, lugar] = spec.campo.split('@'), hora = horaDaArte(spec.hora || lugarDe(lugar).horas[0]);
      return { print: { kind: 'quadra', id: lugar, hora, duelo: lados(spec).map(({ T, quem }) => recorte(quem, T.kit)) } };
    },
  });
}
