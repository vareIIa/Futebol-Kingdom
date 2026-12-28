// Opções em abas. Cada mudança vale na hora e fica salva.
import { selector, slider, describe, esc, nav } from '../kit.js';
import { OPTIONS, optionOf, step } from '../setup.js';
import { controlSections, DEVICE_NAMES } from '../controls.js';
import { desenhaPedido, gruposDeDribles } from '../dribles.js';
import { entregaArquivo, pedeArquivo } from '../arquivo.js';
import { fazBagagem, leBagagem, temAqui } from '../../data/bagagem.js';
import { teamById } from '../../data/teams.js';
import { linhaCoracao, openCoracao } from './clube/index.js';
import { captain } from '../cast.js';

const TABS = [{ id: 'jogo', label: 'Jogo' }, { id: 'imagem', label: 'Imagem' }, { id: 'som', label: 'Som' }, { id: 'controles', label: 'Controles' }, { id: 'arquivo', label: 'Arquivo' }];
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
    jogo: () => rows('jogo') + timeDoCoracao(),
    imagem: () => rows('imagem'),
    som: () => SOUND.map(([k, label, desc], i) => slider({ id: k, label, value: Math.round(volume(k) * 100), unit: '%', desc, first: i === 0 })).join(''),
    controles: (p) => {
      const fam = p.device || flow.family, list = Object.keys(DEVICE_NAMES);
      const secao = ([title, items]) => (items.length ? `<section><h3>${title}</h3>${items.map(([b, t]) => `<p><span>${b}</span><span>${t}</span></p>`).join('')}</section>` : '');
      const coluna = (L) => `<div>${L.map(secao).join('')}</div>`, dribles = p.lista === 'dribles';
      let A, B;
      if (dribles) {
        const G = gruposDeDribles().map(([t, L]) => [t, L.map((d) => [d.pedidos.slice(0, 2).map((q) => desenhaPedido(q, fam)).join('<i class="mais">ou</i>'), esc(d.nome)])]);
        A = [G[0], G[1], G[2], G[5], G[6]]; B = [G[3], G[4]];
      } else { const G = controlSections(fam); A = G.slice(0, 3); B = G.slice(3); }
      return selector({ id: 'device', label: 'Mostrar os botões de', value: DEVICE_NAMES[fam], at: list.indexOf(fam), count: list.length, first: true, desc: 'A ação segue a posição do botão: em todo controle, o de baixo é o passe.' })
        + selector({ id: 'lista', label: 'Lista', value: dribles ? 'Dribles, por estrela' : 'Comandos', at: dribles ? 1 : 0, count: 2, desc: 'Os comandos do jogo ou como se faz cada drible.' })
        + (dribles ? `<p class="aparte">${fam === 'keyboard' ? 'As figuras são as direções apertadas com U segurado' : 'As figuras são o analógico direito'}, com o jogador virado para cima. Bolinha na ponta: segure. Para o outro lado, faça ao contrário. Cada um faz os dribles até as estrelas que tem; se dois têm o mesmo comando, sai o mais difícil que ele sabe.</p>` : '')
        + `<div class="ct${dribles ? ' ct-dribles' : ''}" data-nav="list" data-reader data-desc="Cima e baixo rolam a lista.">${coluna(A)}${coluna(B)}</div>`;
    },
    arquivo: () => linha({ id: 'guarda', act: 'guarda', ok: 'Guardar', first: true, nome: 'Guardar tudo num arquivo', diz: conteudo(temAqui()), data: { desc: 'Carreiras, personagens, clubes e opções. O arquivo vai para os seus downloads.' } })
      + linha({ id: 'traz', act: 'traz', ok: 'Escolher o arquivo', nome: 'Trazer de um arquivo', diz: 'Escolher', off: app.inMatch() ? 'Termine a partida antes.' : null, data: { desc: 'Troca tudo o que está neste navegador pelo que está no arquivo.' } })
      + '<p class="aparte arquivo-diz">O que você joga fica guardado neste navegador e neste endereço. Para continuar em outro computador, ou no jogo publicado em outro endereço, guarde tudo aqui e traga lá.</p>',
  };
  // Linha que faz uma coisa, em vez de um valor que se passa com as setas.
  const linha = ({ nome, diz, ...o }) => `<button type="button" class="valor valor-abre"${nav(o)}><span class="valor-nome">${nome}</span><span class="valor-caixa"><span class="valor-atual"><b>${esc(diz)}</b></span></span></button>`;
  // Não é um valor que se passa com as setas: abre a tela de escolha. Com partida atrás ela não
  // abre, porque trocaria a camisa de quem está em campo.
  const timeDoCoracao = () => linhaCoracao({ desc: 'O clube por quem você torce. Escolha um dos vinte ou crie o seu.', off: app.inMatch() ? 'Termine a partida para trocar de time.' : null });
  function rows(tab) {
    return OPTIONS.filter((o) => o.tab === tab).map((o, i) => {
      const at = Math.max(0, o.values.findIndex(([v]) => v === S[o.key])), v = o.values[at];
      return selector({ id: o.key, label: o.label, value: v[1], desc: v[2], at, count: o.values.length, first: i === 0 });
    }).join('');
  }

  // ---------- o arquivo ----------

  const varios = (n, um, muitos) => (n ? [n === 1 ? `1 ${um}` : `${n} ${muitos}`] : []);
  const conteudo = (t) => { const l = [...varios(t.carreiras, 'carreira', 'carreiras'), ...varios(t.personagens, 'personagem', 'personagens'), ...varios(t.clubes, 'clube seu', 'clubes seus')]; return l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0] || 'só as opções'; };
  function guarda() {
    entregaArquivo(`futebol-arcade-${new Date().toISOString().slice(0, 10)}.json`, fazBagagem());
    flow.toast('O arquivo foi para os seus downloads. No outro navegador, abra esta mesma aba e escolha Trazer.', { type: 'ok', seconds: 6 });
  }
  async function traz(arquivo) {
    const r = leBagagem(await arquivo.text());
    if (!r.ok) { flow.play('error'); flow.toast(r.message, { type: 'erro', seconds: 5 }); return; }
    const dia = r.dia.split('-').reverse().join('/');
    if (!(await flow.confirm({ title: 'Trocar tudo pelo arquivo?', text: `O arquivo${dia ? `, de ${dia},` : ''} tem ${conteudo(r.tem)}. O que está neste navegador sai: ${conteudo(temAqui())}.`, ok: 'Trocar', cancel: 'Deixar como está', danger: true }))) return;
    if (r.troca()) location.reload();
    else flow.toast('Não coube neste navegador. Ficou tudo como estava.', { type: 'erro', seconds: 5 });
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
      if (key === 'lista') { p.lista = p.lista === 'dribles' ? 'comandos' : 'dribles'; return; }
      const o = optionOf(key);
      if (!o) { setVolume(key, Math.min(1, Math.max(0, volume(key) + dir * 0.05))); return; }
      S[key] = step(o.values.map(([v]) => v), S[key], dir);
      app.saveSetup(); app.applySetup();
    },
    act: { coracao: () => openCoracao(flow), guarda, traz: () => pedeArquivo(flow, '.json,application/json', traz) },
    set: (key, k) => setVolume(key, k),
    theme: () => undefined,
    // Imagem: o estádio aparece atrás para ver o efeito na hora. Nas outras abas, fora
    // de partida, quem estava no menu espera ao lado da folha.
    scene: (p) => (p.tab === 'imagem' || app.inMatch() ? 'field'
      : { models: [captain(teamById(S.side ? S.away : S.home), { pose: 'maos_cintura' })], view: 'corpo', side: -0.335, up: -0.09, zoom: 0.88 }),
  });
}
