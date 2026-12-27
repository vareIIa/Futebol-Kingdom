// Um lugar da cidade: quem chama, o que se faz com uma folga e as portas que ele tem. O que
// aconteceu aparece ali mesmo, com o que mudou.
import { esc, nav, button } from '../../../kit.js';
import { temaDaHora } from '../../../palco.js';
import { beats, custas, efeito, goLabel, money, narrow } from '../pecas.js';
import { euNo } from './elenco.js';
import { PORTA, chamado, folgas, vales } from './comum.js';
import { CARO } from './loja.js';

// O desenho de cada lugar e, depois de certos atos, o do canto em que eles acontecem.
const FUNDO = { bairro: 'rua' }, CANTO = { campinho: 'campinho', pelada: 'campinho', almoco: 'sala' };

export function registerLugar(flow, app, run) {
  const { K } = run;
  const ver = (p) => (p.v = K.placeView(run.c, p.id));

  const preco = (a) => [a.ganha ? `<b class="sobe">+${money(a.ganha)}</b>` : a.cost ? money(a.cost) : '', a.folga ? vales(a.folga) : 'sem gastar folga'].filter(Boolean).join(' ');
  const ato = (a) => `<button type="button" class="ato"${nav({ id: `ato:${a.id}`, act: 'faz', off: a.why, ok: a.modos ? 'Escolher' : a.jogo ? 'Jogar' : 'Fazer', data: { id: a.id } })}>
    <span class="ato-cab"><b>${esc(a.t)}${a.jogo ? '<em class="joga">para jogar</em>' : ''}</b><i class="num">${preco(a)}</i></span><small>${esc(a.can ? a.d : a.why)}</small>${a.can && !a.modos && !a.cena ? `<span class="efeitos">${custas(a.hints)}</span>` : ''}</button>`;
  const fim = (o) => `<div class="lugar-fim papel"><small>${esc(o.t)}</small><p>${esc(o.text)}</p><ul>${o.changes.map(efeito).join('')}</ul></div>`;

  async function faz(el, p) {
    const a = p.v.atos.find((x) => x.id === el.dataset.id);
    let modo = 0;
    if (a.modos) {
      modo = await flow.modal({
        render: () => `<div class="dialogo dialogo-largo"><h2>${esc(a.t)}</h2><p>${esc(a.d)}</p><div class="respostas" data-group="modos" data-wrap>${a.modos.map((m) => `<button type="button" class="resposta"${nav({ id: `m${m.index}`, act: 'modo', ok: 'Escolher', first: !m.index, data: { i: m.index } })}><b>${esc(m.t)}</b><span class="efeitos">${custas(m.hints)}</span></button>`).join('')}</div></div>`,
        act: { modo: (b) => flow.done(Number(b.dataset.i)) },
      });
      if (modo == null) return;
    } else if (a.cost >= CARO && !(await flow.confirm({ title: `${a.t}?`, text: `Custa ${money(a.cost)} e você tem ${money(run.c.me.cash)}.`, ok: 'Pagar' }))) return;
    const out = K.doAct(run.c, a.id, modo);
    if (!out.ok) { flow.toast(out.message, { type: 'erro' }); return; }
    if (out.scene || out.jogo) { run.aba = 'cidade'; run.step(); return; }
    run.save(); p.out = { t: a.t, ...out }; p.canto = CANTO[a.id] || null; p.t = 0;
    flow.refresh();
  }

  run.screen('car-lugar', {
    enter: (p) => { p.out = p.canto = null; p.t = 0; },
    render: (p) => {
      const v = ver(p), c = K.cityView(run.c), hub = (p.hub = K.hub(run.c));
      return `<section class="tela tela-lugar">${p.out ? fim(p.out) : ''}<article class="folha papel lugar-folha"><header><h2>${esc(v.nome)}</h2><span class="num">${money(run.c.me.cash)}</span></header>
        <p class="aparte">${esc(v.desc)}${v.longe ? ' De ônibus, a ida e a volta custam passagem e canseira.' : ''}</p>
        <div class="lugar-lista" data-scroll="atos">${v.chamados.map((s) => chamado(s, { id: `cena:${s.id}`, act: 'visita', off: s.can ? null : 'Acabaram as folgas da semana. Eles esperam.', ok: 'Encontrar', data: { id: s.id } })).join('')}${v.atos.map(ato).join('')}</div>
        ${v.portas.length ? `<div class="lugar-portas" data-group="portas" data-geo>${v.portas.map((d) => button({ id: `porta:${d.id}`, act: 'porta', label: d.label, small: true, ok: 'Entrar', data: { id: d.id } })).join('')}</div>` : ''}
        <div class="lugar-pe">${folgas(c)}${c.free ? '' : button({ id: 'go', act: 'go', label: goLabel(hub), strong: true, small: true, ok: goLabel(hub) })}</div></article></section>`;
    },
    act: {
      faz,
      visita: (el) => { const r = K.visit(run.c, el.dataset.id); if (!r.ok) { flow.toast(r.message, { type: 'erro' }); return; } run.aba = 'cidade'; run.step(); },
      porta: (el) => { const [tela, o] = PORTA[el.dataset.id]; flow.go(tela, { ...o }); },
      go: () => { K.advance(run.c); run.step(); },
    },
    mount: (p, el) => { if (p.out) beats(p, 0, el); },
    tick: (dt, p) => { if (p.out && p.t < 3) beats(p, dt, flow.box); },
    backLabel: 'Mapa',
    theme: (p) => temaDaHora((p.v || ver(p)).hora),
    scene: (p) => {
      const v = p.v, casa = p.id === 'casa' && !p.canto ? K.lifeView(run.c).home.id : null, id = p.canto || (casa === 'fundos' ? 'quarto' : casa === 'pensao' ? 'pensao' : FUNDO[p.id] || p.id);
      const print = casa && !['fundos', 'pensao'].includes(casa) ? { kind: 'vitrine', tipo: 'casa', id: casa, hora: v.hora, paisagem: v.paisagem } : { kind: 'lugar', id, hora: v.hora, paisagem: v.paisagem, cor: run.team.kit.shirt };
      return { print, models: [euNo(run, id, { pose: 'maos_cintura' })], view: 'corpo', side: narrow() ? -0.27 : -0.22, up: -0.03, zoom: 0.95 };
    },
  });
}
