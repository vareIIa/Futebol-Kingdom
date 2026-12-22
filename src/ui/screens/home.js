// Início (o cartaz do jogo) e menu principal.
import { letterList, describe } from '../kit.js';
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
      <footer class="inicio-pe"><b class="aperte">Aperte qualquer botão</b></footer></section>`,
    any: () => flow.reset('main'),
    theme: () => null,
    scene: () => ({
      print: { kind: 'letras', lines: ['FUTEBOL', 'ARCADE'], box: [0.042, 0.115, 0.958, 0.86] },
      models: [captain(mine(), { pose: 'bola_no_braco' })], view: 'corpo', side: 'center',
    }),
  });

  // Uma tela que queira entrar no menu pode dizer como em `entry()`:
  // { label, desc, theme, models } (a carreira em andamento, por exemplo). Com `saved`,
  // o modo só aparece se entry() devolver algo: sem carreira salva não há o que continuar.
  const MODES = [
    { id: 'continuar', label: 'Continuar', desc: 'Volte para a sua carreira.', size: 13, optional: true, saved: true },
    { id: 'carreira', label: 'Carreira', desc: 'Comece um clube ou um jogador e viva temporada após temporada.', size: 11, optional: true },
    { id: 'quick', label: 'Partida rápida', desc: 'Escolha dois times e jogue agora.', size: 8 },
    { id: 'criar', label: 'Meu craque', desc: 'Crie seu jogador: rosto, corpo, chuteira e jeito de jogar.', size: 7, optional: true },
    { id: 'options', label: 'Opções', desc: 'Dificuldade, câmera, imagem, som e controles.', size: 5 },
  ];
  const modes = () => {
    const list = MODES.filter((m) => !m.optional || flow.has(m.id)).map((m) => [m, flow.defs[m.id].entry ? flow.defs[m.id].entry() : {}]).filter(([m, e]) => e || !m.saved);
    // Cinco linhas na altura de quatro: todas encolhem na mesma proporção.
    return list.map(([m, e]) => ({ ...m, ...e, size: m.size * (list.length > 4 ? 0.76 : 1) }));
  };
  const at = (p) => modes().find((m) => m.id === p.at) || null;

  flow.add('main', {
    music: 'cheio',
    render: () => {
      // Com dois modos só, o principal ocupa duas linhas: o cartaz enche do mesmo jeito.
      const list = modes(), few = list.length < 3;
      return `<section class="tela tela-principal"><b class="marca">Futebol Arcade</b><div class="principal-lista">
        ${letterList(list.map((m, i) => ({ id: m.id, act: 'open', label: m.label, lines: few && !i ? m.label.split(' ') : null, size: few ? (i ? 7 : 13) : m.size, desc: m.desc, first: i === 0 })))}
        ${describe(list[0].desc)}</div></section>`;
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
