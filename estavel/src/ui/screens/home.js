// Início (o cartaz do jogo) e menu principal.
import { letterList, describe, esc, nav } from '../kit.js';
import { teamById } from '../../data/teams.js';
import { captain } from '../cast.js';

const today = () => new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export function registerHome(flow, app) {
  const S = app.setup;
  // Quem posa no início e no menu: o capitão do último time escolhido.
  const mine = () => teamById(S.side ? S.away : S.home);

  flow.add('title', {
    music: 'cheio',
    render: () => `<section class="tela tela-inicio">
      <header class="inicio-topo"><span>${cap(today())}</span><span>Onze contra onze</span></header>
      <footer class="inicio-pe"><b class="aperte">Aperte qualquer botão${app.convite() ? ` e entre na sala ${esc(app.convite())}` : app.guardada() ? ` e volte à sala ${esc(app.guardada())}` : ''}</b></footer></section>`,
    // Quem veio por um convite, ou recarregou a página no meio de uma sala, vai direto para ela.
    any: () => { flow.reset('main'); app.chegando(); },
    theme: () => null,
    scene: () => ({
      print: { kind: 'letras', lines: ['FUTEBOL', 'ARCADE'], box: [0.042, 0.115, 0.958, 0.86] },
      models: [captain(mine(), { pose: 'bola_no_braco' })], view: 'corpo', side: 'center',
    }),
  });

  // Uma tela que queira entrar no menu pode dizer como em `entry()`:
  // { label, desc, theme, models } (a carreira em andamento, por exemplo). Com `saved`,
  // o modo só aparece se entry() devolver algo: sem carreira salva não há o que continuar.
  // `pe`: vai na linha de baixo do cartaz, em letra menor, lado a lado com as outras.
  const MODES = [
    { id: 'continuar', label: 'Continuar', desc: 'Volte para a sua carreira.', size: 13, optional: true, saved: true },
    { id: 'carreira', label: 'Carreira', desc: 'Comece um clube ou um jogador e viva temporada após temporada.', size: 11, optional: true },
    { id: 'quadra', label: 'Quadra', desc: 'Futsal, gaiola, golzinho, dupla ou mano a mano. Escolha onde e jogue.', size: 9.4, optional: true },
    { id: 'online', label: 'Online', desc: 'Crie uma sala, mande o código e escolham o jogo juntos.', size: 9.4, optional: true },
    { id: 'quick', label: 'Partida rápida', desc: 'Onze contra onze: escolha dois times e jogue agora.', pe: true },
    { id: 'criar', label: 'Meu craque', desc: 'Crie seu jogador: rosto, corpo, chuteira e jeito de jogar.', pe: true, optional: true },
    { id: 'options', label: 'Opções', desc: 'Dificuldade, câmera, imagem, som e controles.', pe: true },
  ];
  const modes = () => MODES.filter((m) => !m.optional || flow.has(m.id)).map((m) => [m, flow.defs[m.id].entry ? flow.defs[m.id].entry() : {}]).filter(([m, e]) => e || !m.saved).map(([m, e]) => ({ ...m, ...e }));
  const at = (p) => modes().find((m) => m.id === p.at) || null;

  flow.add('main', {
    music: 'cheio',
    render: () => {
      // Quatro linhas grandes cabem na altura de três: todas encolhem na mesma proporção.
      const list = modes(), alto = list.filter((m) => !m.pe), k = alto.length > 3 ? 0.86 : 1.1;
      return `<section class="tela tela-principal"><b class="marca">Futebol Arcade</b><div class="principal-lista">
        ${letterList(alto.map((m, i) => ({ id: m.id, act: 'open', label: m.label, size: m.size * k, desc: m.desc, first: i === 0 })))}
        <div class="principal-pe" data-group="pe">${list.filter((m) => m.pe).map((m) => `<button type="button" class="letreiro-item"${nav({ id: m.id, act: 'open', data: { desc: m.desc } })}>${esc(m.label)}</button>`).join('')}</div>
        ${describe(alto[0].desc)}</div></section>`;
    },
    focus: (id, p) => { p.at = id; },
    act: { open: (el) => flow.go(el.dataset.nav) },
    back: () => flow.reset('title'),
    theme: (p) => { const m = at(p); return (m && m.theme) || null; },
    scene: (p) => {
      const m = at(p);
      return { models: (m && m.models) || [captain(mine(), { pose: 'bracos_cruzados' })], view: 'corpo', side: 0.27 };
    },
  });
}
