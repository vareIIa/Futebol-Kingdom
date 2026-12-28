// O time do coração: os vinte clubes em grade, o cartão de criar o seu e, ao lado, a ficha
// do clube em foco com o boneco vestido por ele.
//
// Estado (params da tela):
//   at      o clube da ficha, ou 'novo' · shown: o do boneco, que espera o foco parar
//   onDone  recebe o id escolhido, logo antes de a tela voltar para quem a abriu
//   criado  id que o editor acabou de pôr na liga: já é o escolhido, só falta voltar
import { button, optionGrid, crest, kitArt, esc, nav } from '../../kit.js';
import { nameLines } from '../../palco.js';
import { hex } from '../../theme.js';
import { captain } from '../../cast.js';
import { TEAM_DB, teamById } from '../../../data/teams.js';
import { clubeOriginal, coracao, edicaoDe, escolheCoracao, restauraClube } from '../../../data/clubes.js';
import { CORES, com, rascunhoDe, rascunhoNovo } from './partes.js';

const DIVISOES = [[1, 'Primeira divisão'], [2, 'Segunda divisão']];
const CORACAO = '<svg class="marca-coracao" viewBox="0 0 20 18" aria-hidden="true"><path d="M10 17C4 12.6 1 9.4 1 5.8A4.7 4.7 0 0 1 10 3.6 4.7 4.7 0 0 1 19 5.8C19 9.4 16 12.6 10 17Z"/></svg>';
// A camisa que ainda não tem dono.
const PANO = { shirt: 0xf6f7fa, shorts: 0xf6f7fa, socks: 0xf6f7fa, gk: 0xf6f7fa, p2: 0xdfe3e2, trim: 0x15181c, num: 0x15181c, crest: { shape: 'escudo', icon: 'estrela' } };
const milhar = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
const inicial = (s) => s[0].toUpperCase() + s.slice(1);
// Clube com outro nome é de quem joga; só com cores mudadas, ainda é o nosso.
const criado = (id) => { const e = edicaoDe(id); return !!(e && e.name && e.name !== clubeOriginal(id).name); };
const focoDo = (id) => (id === 'novo' ? 'novo' : `d${teamById(id).division}:${id}`);

export function registerEscolha(flow, app) {
  const S = app.setup;

  // O escolhido vira também o seu lado na partida rápida.
  function torce(p, id) {
    if (!escolheCoracao(id)) { flow.play('error'); flow.toast('Não deu para salvar: o navegador está sem espaço.', { type: 'erro' }); return; }
    const [meu, dele] = S.side ? ['away', 'home'] : ['home', 'away'];
    if (S[dele] === id) { S[dele] = S[meu]; S[`${dele}Kit`] = 'auto'; S[`${dele}Form`] = ''; }
    if (S[meu] !== id) { S[meu] = id; S[`${meu}Kit`] = 'auto'; S[`${meu}Form`] = ''; }
    app.saveSetup();
    if (p.onDone) p.onDone(id);
    flow.pop();
  }

  function cria(p) {
    // Vaga sugerida: a última da primeira divisão que ninguém ocupou.
    const livre = TEAM_DB.filter((t) => t.division === 1 && !edicaoDe(t.id) && t.id !== coracao()).pop();
    if (!livre) { flow.play('error'); flow.toast('A primeira divisão já é toda sua. Restaure um clube para abrir vaga.', { type: 'erro' }); return; }
    p.at = 'novo';
    flow.go('clube-editor', { draft: rascunhoNovo(livre.id), onDone: (id) => { p.criado = id; } });
  }

  const grade = (d, p) => optionGrid({
    id: `d${d}`, cols: 5, act: 'clube', value: p.at,
    options: TEAM_DB.filter((t) => t.division === d).map((t) => ({ value: t.id, label: t.name, media: `${crest(t, 60)}${coracao() === t.id ? CORACAO : ''}${criado(t.id) ? '<i class="marca-seu">Seu</i>' : ''}` })),
  });

  const dado = (k, v) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`;
  function ficha(p) {
    if (p.at === 'novo') {
      return `<h3 class="secao">Um clube que só existe aqui</h3>
        <ul class="criar-passos"><li><b>Nome</b>Sigla, artigo e como o narrador vai gritar.</li><li><b>Camisa</b>Desenho, cores e o segundo uniforme.</li><li><b>Escudo</b>Montado aqui ou uma imagem sua.</li><li><b>Lugar</b>Cidade, estádio e a vaga na primeira divisão.</li></ul>`;
    }
    const t = teamById(p.at), r = teamById(t.rival), meu = coracao() === t.id, seu = criado(t.id);
    return `<header class="coracao-topo">${crest(t, 92)}<div><h3>${esc(t.name)}</h3><p>${esc(t.city)}, desde ${t.founded}</p></div>
        <span class="coracao-uniformes">${kitArt(t.kit, { h: 6.4 })}${kitArt(t.alt, { h: 6.4 })}</span></header>
      <p class="frase">${esc(t.intro)}</p>
      <dl class="coracao-dados">${dado('Estádio', `${t.stadium.name}, ${milhar(t.stadium.capacity)} lugares`)}${r ? dado('Rival', r.name) : ''}${seu ? dado('No lugar', com(clubeOriginal(t.id), 'do')) : ''}</dl>
      <div class="coracao-acoes" data-group="acoes" data-geo>
        ${button({ id: 'torcer', act: 'torcer', label: meu ? 'Continuar com ele' : `Torcer ${com(t, 'pelo')}`, strong: true, ok: meu ? 'Continuar' : 'Torcer' })}
        ${t.division === 1 ? button({ id: 'editar', act: 'editar', label: 'Editar', small: true, ok: 'Editar' }) : ''}
        ${edicaoDe(t.id) ? button({ id: 'restaurar', act: 'restaurar', label: 'Restaurar original', small: true, ok: 'Restaurar' }) : ''}
        ${meu ? button({ id: 'largar', act: 'largar', label: 'Deixar de torcer', small: true, ok: 'Deixar' }) : ''}</div>`;
  }

  function mostra(p, id) {
    if (id === p.at) return;
    p.at = id; p.parado = 0;
    flow.box.querySelector('.coracao-ficha').innerHTML = ficha(p);
    for (const el of flow.box.querySelectorAll('.coracao-grade .opcao')) el.classList.toggle('escolhida', el.dataset.value === id);
  }
  const naFicha = () => { const f = flow.panel.focused; return !!f && !!f.closest('.coracao-ficha'); };

  flow.add('clube-coracao', {
    music: 'meio',
    enter: (p) => {
      p.at = p.at || coracao() || 'novo'; p.shown = p.at; p.parado = 0;
      if (p.criado) { const id = p.criado; p.criado = null; p.at = p.shown = id; torce(p, id); }
    },
    render: (p) => `<section class="tela tela-coracao"><div class="coracao-grade">
        <button type="button" class="criar-cartao papel"${nav({ id: 'novo', act: 'cria', ok: 'Criar', first: p.at === 'novo' })}><span class="criar-texto"><b>Criar o meu</b><small>Nome, camisa, escudo e cidade do seu jeito</small></span><span class="criar-tintas" aria-hidden="true">${CORES.map((c) => `<i style="background:${hex(c.value)}"></i>`).join('')}</span></button>
        ${DIVISOES.map(([d, nome]) => `<h3 class="secao">${nome}</h3>${grade(d, p)}`).join('')}</div>
      <aside class="coracao-ficha papel">${ficha(p)}</aside></section>`,
    // Direcional já mostra a ficha; mouse só com o clique, senão a ida até os botões trocaria.
    focus: (id, p, el, by) => { if (by !== 'mouse' && !el.closest('.coracao-ficha')) mostra(p, id === 'novo' ? id : id.split(':')[1]); },
    // O boneco troca quando o foco para: montar um a cada passo engasga a grade.
    tick: (dt, p) => { p.parado += dt; if (p.shown !== p.at && p.parado > 0.12) { p.shown = p.at; flow.dress(); } },
    act: {
      clube: (el, p) => { mostra(p, el.dataset.value); flow.panel.focusId('torcer'); },
      cria: (_, p) => cria(p),
      torcer: (_, p) => torce(p, p.at),
      largar: (_, p) => { escolheCoracao(null); flow.draw(focoDo(p.at)); flow.toast(`Você deixou de torcer ${com(teamById(p.at), 'pelo')}.`); },
      editar: (_, p) => flow.go('clube-editor', { draft: rascunhoDe(p.at), onDone: (id) => { p.at = id; } }),
      restaurar: async (_, p) => {
        const id = p.at, t = teamById(id), o = clubeOriginal(id), seu = criado(id), meu = seu && coracao() === id;
        const text = seu ? `${inicial(com(t, 'o'))} ${t.art.endsWith('s') ? 'saem' : 'sai'} da liga e o que você montou se perde.${meu ? ' Você fica sem time do coração.' : ''}` : 'As mudanças que você fez se perdem.';
        if (!(await flow.confirm({ title: seu ? `Trazer de volta ${com(o, 'o')}?` : `Restaurar ${com(o, 'o')}?`, text, ok: 'Restaurar', cancel: 'Deixar como está', danger: true }))) return;
        restauraClube(id);
        if (meu) escolheCoracao(null);
        flow.draw(focoDo(id)); flow.dress();
        flow.toast(`${o.name}: tudo como era.`, { type: 'ok' });
      },
    },
    // Da ficha, voltar é voltar ao clube na grade; da grade, sai.
    back: (p) => { if (!naFicha()) return true; flow.panel.focusId(focoDo(p.at)); return false; },
    backLabel: () => (naFicha() ? 'Voltar aos clubes' : 'Voltar'),
    theme: (p) => (p.at === 'novo' ? null : teamById(p.at)),
    scene: (p) => {
      // Nome e boneco em cima da ficha, no vão que ela deixa em qualquer tela.
      const box = flow.box.querySelector('.coracao-ficha'), W = window.innerWidth, k = (x) => Math.round((x / W) * 200) / 200;
      if (box && box.offsetWidth) { const r = box.getBoundingClientRect(); p.vao = [k(r.left), k(r.right)]; }
      const [a, b] = p.vao || [0.6, 0.96], quem = p.shown === 'novo' ? captain(TEAM_DB[0], { kit: PANO }) : captain(teamById(p.shown));
      return {
        print: { kind: 'letras', lines: p.at === 'novo' ? ['SEU', 'CLUBE'] : nameLines(teamById(p.at).name), box: [a, 0.05, b, 0.3] },
        models: [{ ...quem, pose: 'apresenta' }], view: 'corpo', side: Math.round((a + b) * 100) / 200 - 0.5, up: -0.155, zoom: W / window.innerHeight < 1.5 ? 0.98 : 1.1,
      };
    },
  });
}
