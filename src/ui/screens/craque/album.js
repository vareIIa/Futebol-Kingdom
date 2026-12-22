// Meus craques: as carteirinhas guardadas à esquerda e o escolhido no estúdio.
// É a tela `criar` do menu principal; sem ninguém guardado, vai direto à criação.
import { button, nav, esc, photo } from '../../kit.js';
import { nameLines } from '../../palco.js';
import { teamById } from '../../../data/teams.js';
import { listCraques, craqueById, lastCraque, useCraque, duplicateCraque, deleteCraque, isFull, shirtName, positionOf, MAX_CRAQUES } from '../../../data/craques.js';
import { doll, meters, footName } from './carta.js';
import { themeOf, hex } from '../../theme.js';

export function registerAlbum(flow, app, openCreator) {
  const NAME = 'criar';
  const cur = (p) => craqueById(p.id) || lastCraque();
  const create = () => {
    if (isFull()) { flow.play('error'); flow.toast(`Cabem ${MAX_CRAQUES} craques. Apague um para criar outro.`, { type: 'erro' }); return; }
    openCreator(flow, { kind: 'jogador' });
  };

  const tile = (c, on) => {
    const t = teamById(c.club), T = themeOf(t), P = positionOf(c.pos);
    return `<button type="button" class="craque-ficha${on ? ' escolhida' : ''}" style="--c1:${hex(T.inks[0])};--c2:${hex(T.inks[1])}"${nav({ id: `craque:${c.id}`, act: 'choose', ok: 'Escolher', first: on, data: { craque: c.id } })}>
      ${photo({ look: c.look, kit: t && t.kit, number: c.number }, { w: 5.7 })}<span class="craque-texto"><b>${esc(shirtName(c))}</b><small>${esc(P ? P.label : '')}</small><small>${footName(c.foot)}, ${meters(c.height)}</small></span><i class="num">${c.number}</i></button>`;
  };

  const select = (p, id) => {
    if (id === p.id) return;
    p.id = id; p.still = 0; useCraque(id);
    for (const el of flow.box.querySelectorAll('.craque-ficha')) el.classList.toggle('escolhida', el.dataset.craque === id);
  };

  flow.add(NAME, {
    // No menu principal: o último craque posa no lugar do capitão.
    entry: () => { const c = lastCraque(); return c ? { desc: `${shirtName(c)}, ${(positionOf(c.pos) || { label: '' }).label.toLowerCase()}. Jogue com ele ou crie outro.`, theme: teamById(c.club), models: [doll(c, { pose: 'bracos_cruzados' })] } : {}; },
    // Sem ninguém guardado a tela não tem o que mostrar: abre a criação no lugar dela.
    enter: (p) => { const c = cur(p); if (c) p.id = p.shown = c.id; else openCreator(flow, { replace: true }); },
    render: (p) => {
      const list = listCraques(), c = cur(p);
      return `<section class="tela tela-album"><div class="album papel"><header><h2>Meus craques</h2><span class="num">${list.length} de ${MAX_CRAQUES}</span></header>
        <div class="album-fichas" data-group="fichas">${list.map((x) => tile(x, x.id === c.id)).join('')}
          ${list.length < MAX_CRAQUES ? `<button type="button" class="craque-ficha craque-novo"${nav({ id: 'novo', act: 'create', ok: 'Criar' })}><b>Criar outro craque</b></button>` : ''}</div>
        <div class="album-acoes" data-group="acoes" data-geo>${button({ id: 'play', act: 'play', label: 'Jogar com ele', ok: 'Jogar', strong: true })}${button({ id: 'edit', act: 'edit', label: 'Editar', ok: 'Editar' })}${button({ id: 'copy', act: 'copy', label: 'Duplicar', ok: 'Duplicar' })}${button({ id: 'del', act: 'del', label: 'Apagar', ok: 'Apagar' })}</div></div></section>`;
    },
    // Direcional já escolhe; mouse só com o clique, senão a ida até os botões trocaria.
    focus: (id, p, el, by) => { if (by === 'move' && el.dataset.craque) select(p, el.dataset.craque); },
    // O boneco troca quando a escolha para: montar um a cada passo engasga a lista.
    tick: (dt, p) => { p.still += dt; if (p.shown !== p.id && p.still > 0.08) { p.shown = p.id; flow.dress(); } },
    act: {
      choose: (el, p) => { select(p, el.dataset.craque); flow.panel.focusId('play'); },
      play: (el, p) => { useCraque(p.id); app.setup.craque = app.setup.craque === 'solo' ? 'solo' : 'time'; app.saveSetup(); flow.go('quick'); },
      create,
      edit: (_, p) => openCreator(flow, { base: cur(p) }),
      copy: (_, p) => {
        if (isFull()) { flow.play('error'); flow.toast(`Cabem ${MAX_CRAQUES} craques. Apague um para duplicar.`, { type: 'erro' }); return; }
        const c = duplicateCraque(p.id);
        if (c) { p.id = p.shown = c.id; flow.draw(`craque:${c.id}`); flow.dress(); flow.toast(`${shirtName(c)} duplicado. Edite a cópia à vontade.`, { type: 'ok' }); }
      },
      del: async (_, p) => {
        const c = cur(p);
        if (!(await flow.confirm({ title: `Apagar ${shirtName(c)}?`, text: 'A carteirinha dele some de vez. Carreiras já começadas continuam.', ok: 'Apagar', cancel: 'Ficar com ele', danger: true }))) return;
        deleteCraque(c.id); p.id = null;
        if (!listCraques().length) { flow.reset('main'); return; }
        p.id = p.shown = lastCraque().id; flow.draw(`craque:${p.id}`); flow.dress();
      },
    },
    extra: (p) => ({ west: { label: 'Editar', run: () => openCreator(flow, { base: cur(p) }) }, north: { label: 'Criar outro', run: create } }),
    music: 'meio',
    theme: (p) => { const c = craqueById(p.shown); return c ? teamById(c.club) : null; },
    scene: (p) => {
      const c = craqueById(p.shown);
      // Nome e boneco no vão que sobra ao lado da folha, em qualquer tela.
      const box = flow.box.querySelector('.album'), a = box && box.offsetWidth ? box.getBoundingClientRect().right / window.innerWidth : 0.54, mid = Math.round((a + 1) * 100) / 200;
      return c ? { print: { kind: 'letras', lines: nameLines(shirtName(c), 2), box: [Math.round(a * 200 + 5) / 200, 0.06, 0.965, 0.62] }, models: [doll(c, { pose: 'bola_no_braco' })], view: 'corpo', side: mid - 0.5, cut: false } : {};
    },
  });
}
