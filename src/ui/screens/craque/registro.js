// O registro: a carteirinha vem para o centro, a caneta assina, o carimbo bate e o
// boneco comemora. A sequência inteira sai do relógio p.t (segundos), então qualquer
// botão pode pular para o fim.
import { button } from '../../kit.js';
import { Signing, between } from '../../assinar.js';
import { nameLines } from '../../palco.js';
import { teamById } from '../../../data/teams.js';
import { shirtName } from '../../../data/craques.js';
import { carta, doll } from './carta.js';

const COME = [0.1, 0.62];  // a carteirinha chega ao centro
const SIGN = [0.85, 2.1];
const HIT = 2.5;
const ASIDE = [2.95, 3.4]; // abre espaço para o boneco e as saídas
const END = 3.5;
const out3 = (k) => 1 - (1 - k) ** 3;

export function registerRecord(flow, app) {
  const NAME = 'craque-registro';
  const place = (p) => {
    const el = flow.box.querySelector('.registro-carta');
    if (!el) return;
    el.style.setProperty('--vem', out3(between(p.t, COME)).toFixed(4)); el.style.setProperty('--lado', out3(between(p.t, ASIDE)).toFixed(4));
  };
  const go = (p, t) => { p.t = t; p.paper.at(t); place(p); if (t >= END) { p.open = true; flow.refresh(); } };
  const skip = (p) => go(p, END);

  flow.add(NAME, {
    enter: (p) => {
      const again = !!p.paper; // voltou da carreira: já está tudo assinado
      p.t = 0; p.open = false;
      p.paper = new Signing({ sign: SIGN, hit: HIT, flow, shake: [flow.box, app.stage.renderer.domElement], onHit: () => { p.stamped = true; app.input.rumble(180, 0.9, 0.4); flow.dress(); } });
      if (again) { p.t = p.paper.t = END; p.open = p.paper.done = true; }
    },
    leave: (p) => p.paper.rest(),
    // Enquanto a cena corre, qualquer botão (ou clique) pula para o fim.
    get any() { return flow.cur === NAME && !flow.params.open ? skip : undefined; },
    render: (p) => {
      const career = flow.has('carreira');
      const list = p.onDone ? [{ id: 'done', label: 'Continuar', strong: true }]
        : [...(career ? [{ id: 'career', label: 'Começar carreira', strong: true }] : []), { id: 'play', label: 'Jogar com ele agora', strong: !career }, { id: 'menu', label: 'Voltar ao menu' }];
      return `<section class="tela tela-registro${p.open ? ' aberta' : ''}"><div class="registro-carta">${carta(p.craque, { w: 31, seal: { center: 'APTO' } })}</div>
        <div class="registro-acoes" data-group="acoes" data-wrap>${p.open ? list.map((b, i) => button({ ...b, act: b.id, first: i === 0 })).join('') : ''}</div></section>`;
    },
    mount: (p, el) => { p.paper.bind(el); place(p); },
    tick: (dt, p) => { if (!p.open && (!flow.wipe || flow.wipe.done)) go(p, p.t + Math.min(dt, 0.05)); },
    act: {
      done: (_, p) => p.onDone(p.craque),
      career: (_, p) => flow.go('carreira', { craque: p.craque }),
      play: () => { app.setup.craque = app.setup.craque === 'solo' ? 'solo' : 'time'; app.saveSetup(); flow.reset('quick', {}, ['main']); },
      menu: () => flow.reset('main'),
    },
    back: (p) => { if (!p.open) skip(p); else if (p.onDone) p.onDone(p.craque); else flow.reset('main'); },
    music: 'meio',
    theme: (p) => teamById(p.craque.club),
    scene: (p) => ({
      print: { kind: 'letras', lines: nameLines(shirtName(p.craque), 1), box: [0.042, 0.05, 0.958, 0.42] },
      models: [doll(p.craque, { pose: p.stamped ? 'comemora' : 'espera' })], view: 'corpo', side: 0.27, cut: false,
      zoom: innerWidth / innerHeight < 1.5 ? 0.84 : 1, // tela 4:3: de braços abertos ele ainda cabe
    }),
  });
}
