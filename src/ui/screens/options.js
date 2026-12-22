// Opções em abas. Cada mudança vale na hora e fica salva.
import { selector, slider, describe } from '../kit.js';
import { OPTIONS, optionOf, step } from '../setup.js';
import { controlSections, DEVICE_NAMES } from '../controls.js';
import { teamById } from '../../data/teams.js';
import { captain } from '../cast.js';

const TABS = [{ id: 'jogo', label: 'Jogo' }, { id: 'imagem', label: 'Imagem' }, { id: 'som', label: 'Som' }, { id: 'controles', label: 'Controles' }];
const SOUND = [
  ['master', 'Volume geral', 'Tudo o que o jogo toca.'],
  ['sfx', 'Efeitos', 'Bola, apito, trave e rede.'],
  ['crowd', 'Torcida', 'O barulho da arquibancada.'],
  ['music', 'Música', 'A batucada dos menus. Na partida ela para.'],
  ['ui', 'Interface', 'Os toques dos menus.'],
];

export function registerOptions(flow, app) {
  const S = app.setup, snd = app.sound;
  const volume = (k) => (k === 'master' ? (snd.muted ? 0 : snd.volume) : snd.buses[k]);
  const setVolume = (k, v) => { v = Math.round(v * 20) / 20; if (k === 'master') snd.setVolume(v); else snd.setBus(k, v); };

  const body = {
    jogo: () => rows('jogo'),
    imagem: () => rows('imagem'),
    som: () => SOUND.map(([k, label, desc], i) => slider({ id: k, label, value: Math.round(volume(k) * 100), unit: '%', desc, first: i === 0 })).join(''),
    controles: (p) => {
      const fam = p.device || flow.family, list = Object.keys(DEVICE_NAMES);
      const blocks = controlSections(fam).map(([title, items]) => `<section><h3>${title}</h3>${items.map(([b, t]) => `<p><span>${b}</span><span>${t}</span></p>`).join('')}</section>`), last = blocks.length - 1;
      return selector({ id: 'device', label: 'Mostrar os botões de', value: DEVICE_NAMES[fam], at: list.indexOf(fam), count: list.length, first: true, desc: 'A ação segue a posição do botão: em todo controle, o de baixo é o passe.' })
        + `<div class="ct" data-nav="list" data-reader data-desc="Cima e baixo rolam a lista."><div>${blocks[0]}${blocks[last]}</div><div>${blocks.slice(1, last).join('')}</div></div>`;
    },
  };
  function rows(tab) {
    return OPTIONS.filter((o) => o.tab === tab).map((o, i) => {
      const at = Math.max(0, o.values.findIndex(([v]) => v === S[o.key])), v = o.values[at];
      return selector({ id: o.key, label: o.label, value: v[1], desc: v[2], at, count: o.values.length, first: i === 0 });
    }).join('');
  }

  flow.add('options', {
    enter: (p) => { p.tab = p.tab || 'jogo'; },
    tabs: (p) => ({ items: TABS, current: p.tab }),
    // Na aba de som a batucada toca inteira, até na pausa: senão o volume é às cegas.
    music: (p) => (p.tab === 'som' ? 'cheio' : null),
    render: (p) => `<section class="tela tela-folha"><div class="lambe"><span class="caber" data-fit="9">Opções</span></div>
      <div class="folha papel"><!--abas--><div class="conteudo" data-scroll="opts">${body[p.tab](p)}</div>${describe()}</div></section>`,
    adjust: (key, dir, p) => {
      if (key === 'device') { p.device = step(Object.keys(DEVICE_NAMES), p.device || flow.family, dir); return; }
      const o = optionOf(key);
      if (!o) { setVolume(key, Math.min(1, Math.max(0, volume(key) + dir * 0.05))); return; }
      S[key] = step(o.values.map(([v]) => v), S[key], dir);
      app.saveSetup(); app.applySetup();
    },
    set: (key, k) => setVolume(key, k),
    theme: () => undefined,
    // Imagem: o estádio aparece atrás para ver o efeito na hora. Nas outras abas, fora
    // de partida, quem estava no menu espera ao lado da folha.
    scene: (p) => (p.tab === 'imagem' || app.inMatch() ? 'field'
      : { models: [captain(teamById(S.side ? S.away : S.home), { pose: 'maos_cintura' })], view: 'corpo', side: -0.335, up: -0.09, zoom: 0.88 }),
  });
}
