// "De quem você parte?": doze rostos prontos em foto de documento, ou o sorteio.
import { nav, button, esc } from '../../kit.js';
import { PRESETS, randomLook, lookFromSeed, writeLook } from '../../../data/looks.js';
import { teamById } from '../../../data/teams.js';
import { doll } from './carta.js';
import { Minis, mini } from './minis.js';
import { newDraft } from './editor.js';

const SIZE = { w: 252, h: 336, shot: 'documento' };
// Técnicos: semente e idade; saem de lookFromSeed com o cabelo e a barba da idade.
const COACHES = [[19, 58], [31, 63], [23, 51], [77, 66], [58, 55], [36, 41], [64, 47], [93, 60], [85, 42], [7, 44], [108, 53], [121, 49]];
const coach = (seed, age) => writeLook(lookFromSeed(seed, { age }), 'outfit', 'agasalho');
export const startLooks = (kind) => (kind === 'tecnico' ? COACHES.map(([s, a], i) => ({ id: `t${s}`, label: `Rosto ${i + 1}, ${a} anos`, look: coach(s, a) })) : PRESETS);
export const drawLook = (kind) => (kind === 'tecnico' ? coach((Math.random() * 1e9) >>> 0, 38 + Math.floor(Math.random() * 28)) : randomLook());

export function registerStart(flow, app) {
  const minis = new Minis(app.showcase), NAME = 'craque-inicio';
  const at = (p) => p.list.find((x) => `rosto:${x.id}` === p.at) || null;
  const begin = (p, look) => flow.go('craque-editor', { draft: newDraft(p.kind, look, p.club), onDone: p.onDone, onCancel: () => flow.pop() });
  // Sorteado: aparece no boneco e na última foto; confirmar leva ao editor com ele.
  const roll = (p) => { p.rolled = drawLook(p.kind); p.preview = p.rolled; };

  flow.add(NAME, {
    enter: (p) => { p.list = startLooks(p.kind); p.at = p.at || `rosto:${p.list[0].id}`; p.preview = p.rolled && p.at === 'sorteio' ? p.rolled : (at(p) || p.list[0]).look; p.still = 1; },
    leave: () => minis.clear(),
    render: (p) => `<section class="tela tela-comeco"><div class="contato papel">
        <header><h2>De quem você parte?</h2><p>Escolha um rosto. Depois você muda tudo.</p></header>
        <div class="contato-fotos" data-group="rostos">${p.list.map((x, i) => `<button type="button" class="contato-foto"${nav({ id: `rosto:${x.id}`, act: 'pick', first: i === 0, ok: 'Partir deste', data: { value: x.id } })} aria-label="${esc(x.label)}">${mini(x.id)}</button>`).join('')}</div>
        <div class="contato-pe" data-group="sorteio">${button({ id: 'sorteio', act: 'roll', label: p.rolled ? 'Sortear outro' : 'Sortear um rosto', ok: 'Sortear', strong: true })}${p.rolled ? button({ id: 'ficar', act: 'keep', label: 'Ficar com este', ok: 'Ficar com este' }) : ''}</div></div></section>`,
    mount: (p, el) => { const kit = (teamById(p.club) || {}).kit; minis.want(p.list.map((x) => ({ id: x.id, spec: { look: x.look, kit, number: 10 }, size: SIZE }))); minis.mount(el); },
    tick: (dt, p) => {
      minis.tick(dt, (p.at || '').split(':')[1]);
      const x = at(p);
      if (x && (p.still += dt) > 0.06 && p.preview !== x.look && (!flow.wipe || flow.wipe.done)) { p.preview = x.look; flow.dress(); }
    },
    focus: (id, p) => { if (id !== p.at) { p.at = id; p.still = 0; minis.hold(); } if (p.rolled && (id === 'sorteio' || id === 'ficar')) p.preview = p.rolled; },
    act: {
      pick: (el, p) => begin(p, p.list.find((x) => x.id === el.dataset.value).look),
      roll: (_, p) => { roll(p); flow.refresh(); },
      keep: (_, p) => begin(p, p.rolled),
    },
    extra: (p) => ({ north: { label: 'Sortear', run: () => { roll(p); p.at = 'sorteio'; flow.draw('sorteio'); } } }),
    back: (p) => { p.onCancel(); },
    music: 'meio',
    theme: (p) => teamById(p.club),
    scene: (p) => {
      // Letras e boneco no vão à esquerda da folha, em qualquer tela.
      const el = flow.box.querySelector('.contato'), b = el && el.offsetWidth ? Math.round((el.getBoundingClientRect().left / window.innerWidth) * 200) / 200 : 0.54;
      return {
        print: { kind: 'letras', lines: p.kind === 'tecnico' ? ['NOVO', 'TÉCNICO'] : ['NOVO', 'CRAQUE'], box: [0.042, 0.06, Math.min(0.44, b - 0.02), 0.62] },
        models: [doll({ kind: p.kind, club: p.club, look: p.preview }, { pose: 'maos_cintura' })], view: 'corpo', side: Math.round(b * 100) / 200 - 0.5, cut: false,
      };
    },
  });
}
