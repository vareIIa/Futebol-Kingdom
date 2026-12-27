// Barbearia Navalha Mansa: o foco prova no rosto, confirmar escolhe, e no fim paga tudo junto.
// Sem boné: na cadeira ninguém usa.
//
// Estado: p.look (o que está escolhido), p.prova (o que está em foco, se for outro) e p.quer
// (espera o foco parar). Os cortes e as cores são os da criação de personagem.
import { esc, optionGrid, swatches, button } from '../../../kit.js';
import { temaDaHora } from '../../../palco.js';
import { completeLook, readLook, writeLook } from '../../../../data/looks.js';
import { optionById, valueOf } from '../../craque/partes.js';
import { Minis, mini } from '../../craque/minis.js';
import { me, money, narrow } from '../pecas.js';
import { PARADO } from './loja.js';

const ABAS = [['hair', 'Corte'], ['hairColor', 'Cor'], ['beard', 'Barba'], ['beardColor', 'Cor da barba']];

export function registerBarbearia(flow, app, run) {
  const { K } = run, minis = new Minis(app.showcase);
  const op = (p) => optionById(p.aba), valor = (p) => readLook(p.look, op(p).path);
  const conta = (p) => K.barberBill(run.c, p.look);
  // As fotos da grade mostram só a cabeça: o resto do visual não entra na conta do cache.
  const cabeca = (L) => ({ ...L, boots: { model: 0, color: 0 }, body: { build: 0.5 }, extras: { ...L.extras, band: 'nao', gloves: 'nao' } });

  const corpo = (p) => {
    const o = op(p);
    return o.type === 'color' ? swatches({ id: o.id, value: valor(p), cols: 6, colors: o.values })
      : optionGrid({ id: o.id, value: valor(p), cols: 5, cls: 'grade-fotos', options: o.values.map((x) => ({ value: x.value, label: x.label, media: mini(`${o.id}:${x.value}`) })) });
  };
  const nota = (b) => `<dl class="navalha">${b.itens.map(([t, v]) => `<div><dt>${esc(t)}</dt><dd class="num">${money(v)}</dd></div>`).join('') || '<div><dt>Escolha um corte, uma cor ou uma barba.</dt></div>'}</dl>`;
  const mudou = (p) => conta(p).itens.length > 0;

  run.screen('car-barbearia', {
    enter: (p) => { p.aba = p.aba || 'hair'; p.look = completeLook(run.c.players[run.c.me.id].look); p.prova = p.quer = null; p.parado = 0; },
    leave: () => minis.clear(),
    tabs: (p) => ({ items: ABAS.map(([id, label]) => ({ id, label })), current: p.aba }),
    tab: (id, p) => { p.aba = id; p.prova = p.quer = null; },
    render: (p) => {
      const b = conta(p);
      return `<section class="tela tela-lugar tela-barbearia"><article class="folha papel lugar-folha barbearia-folha"><header><h2>Navalha Mansa</h2><span class="num">${money(run.c.me.cash)}</span></header><!--abas-->
        <div class="conteudo" data-scroll="${p.aba}">${corpo(p)}</div>
        <div class="barbearia-pe">${nota(b)}${button({ id: 'pagar', act: 'paga', label: b.total ? `Pagar ${money(b.total)}` : 'Pagar', strong: true, ok: 'Pagar', off: b.why })}</div></article></section>`;
    },
    mount: (p, el) => {
      const o = op(p), kit = run.team ? run.team.kit : undefined;
      minis.want(o.type === 'color' ? [] : o.values.map((x) => ({ id: `${o.id}:${x.value}`, spec: { look: cabeca(writeLook(p.look, o.path, x.value)), kit, number: 10 }, size: { w: 200, h: 200, shot: 'rosto' } })));
      minis.mount(el);
    },
    focus: (id, p) => {
      const [k, texto] = id.split(':');
      p.parado = 0; minis.hold(); p.at = id;
      p.quer = k === p.aba && texto !== String(valor(p)) ? writeLook(p.look, op(p).path, valueOf(op(p), texto)) : null;
    },
    tick: (dt, p) => {
      if (p.quer !== p.prova && (p.parado += dt) > PARADO && (!flow.wipe || flow.wipe.done)) { p.prova = p.quer; flow.dress(); }
      minis.tick(dt, p.at);
    },
    act: {
      pick: (el, p) => { p.look = writeLook(p.look, op(p).path, valueOf(op(p), el.dataset.value)); p.prova = p.quer = null; flow.refresh(); },
      paga: (_, p) => {
        const r = K.barber(run.c, p.look);
        flow.toast(r.message, { type: r.ok ? 'ok' : 'erro' });
        if (r.ok) { flow.play('stamp'); run.save(); flow.pop(); }
      },
    },
    extra: (p) => (mudou(p) ? { north: { label: 'Voltar ao que era', run: () => { p.look = completeLook(run.c.players[run.c.me.id].look); p.prova = p.quer = null; } } } : {}),
    back: (p) => {
      if (!mudou(p)) return true;
      flow.confirm({ title: 'Levantar da cadeira?', text: 'Você sai com o cabelo de antes.', ok: 'Sair', cancel: 'Continuar', danger: true }).then((sim) => { if (sim) flow.pop(); });
      return false;
    },
    theme: () => temaDaHora('tarde'),
    scene: (p) => {
      const look = { ...(p.prova || p.look), outfit: 'rua', roupa: K.outfit(run.c, { parte: 'cabeca', id: null }) };
      return { print: { kind: 'lugar', id: 'barbearia', hora: 'tarde', paisagem: K.lifeView(run.c).paisagem }, models: [me(run, { pose: 'perfilado', look })], view: 'rosto', side: narrow() ? -0.27 : -0.21, zoom: 0.86, cut: false };
    },
  });
}
