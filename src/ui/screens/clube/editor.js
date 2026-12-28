// O editor de clube: a ficha à esquerda, o boneco com a camisa no meio e a carteirinha do
// clube, com o escudo grande, à direita. Mesmo jeito do editor de personagem (craque/).
//
// Estado (params da tela):
//   draft    o clube sendo montado (partes.js) · base: como começou
//   preview  o que o item em foco muda em draft: aparece no boneco e na carteirinha
//   history  [{ draft, tab, part, peca, key }] para desfazer
//   tab, part { aba: parte }, peca    onde se está
//   lida     { inteira, recortada }: as versões da última imagem aberta
//   onDone   recebe o id do clube salvo, logo antes de a tela voltar
// Nada aqui muda draft por dentro, nem mexe na liga: só o botão de salvar (data/clubes.js).
import { button, optionGrid, swatches, slider, selector, describe, crest, kitArt, glyph, esc, nav } from '../../kit.js';
import { nameLines } from '../../palco.js';
import { themeOf, themeVars, hex } from '../../theme.js';
import { captain } from '../../cast.js';
import { pedeArquivo } from '../../arquivo.js';
import { HORAS, folha, paletaDe } from '../../arte/traco.js';
import { fundo } from '../../arte/lugares/paisagens.js';
import { TEAM_DB, teamById } from '../../../data/teams.js';
import { ANOS, ARTIGOS, DESENHOS, LIMITES, PAISAGENS, clubeOriginal, coracao, edicaoDe, editaClube, escolheCoracao, problemaDe, reservas, restauraClube } from '../../../data/clubes.js';
import { CREST_ICONS, CREST_SHAPES } from '../../../data/crests.js';
import { ABAS, ART, CORES, DESENHO, FORMA, PAISAGEM, PECAS, SIMBOLO, avisoDe, clubeDe, com, corDaPeca, dadosDe, donos, sorteiaCamisa, sorteiaCasa, sorteiaEscudo, sorteiaNome } from './partes.js';
import { leEscudo } from './imagem.js';

const NAME = 'clube-editor';
const STILL = 0.05;  // s de foco parado até a prévia ir para o boneco
const SAME = 1.4;    // s em que mexidas no mesmo controle contam como uma só no desfazer
const ROOM = { corpo: 3.1, busto: 2, costas: 2.5 }; // vão que cada vista pede entre os papéis (craque/editor.js)
const SORTEIO = { nome: 'Sortear nome', camisa: 'Sortear camisa', escudo: 'Sortear escudo', lugar: 'Sortear lugar' };
const TEXTO = {
  name: { label: 'Nome', title: 'Como o clube se chama?', max: LIMITES.name, note: 'É o que vai no placar e na tabela.' },
  short: { label: 'Sigla', title: 'Três letras para o placar', max: LIMITES.short, note: 'Vazio, ela sai do nome.' },
  letras: { label: 'Letras do escudo', title: 'O que vai escrito no escudo?', max: LIMITES.letras, note: 'De uma a três letras.' },
  city: { label: 'Cidade', title: 'De que cidade ele é?', max: LIMITES.city, note: 'Vazio, fica na cidade do clube que sai.' },
  stadium: { label: 'Estádio', title: 'Onde ele joga em casa?', max: LIMITES.stadium, note: 'Vazio, fica no estádio do clube que sai.' },
};
// O que cada parte muda: para dizer se mudou e voltar atrás.
const CAMPOS = { nome: ['name', 'short', 'art'], desenho: ['kit'], cores: ['kit'], segundo: ['alt'], montar: ['crest'], imagem: ['crest'], casa: ['city', 'stadium', 'paisagem', 'founded'], vaga: ['id'] };
const forca = (t) => Math.round((t.ratings.attack + t.ratings.midfield + t.ratings.defense) / 3);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Miniaturas das paisagens: caras de pintar, saem uma por quadro e ficam guardadas.
const vistas = new Map();
function pintaVista(id) {
  const c = document.createElement('canvas'), W = (c.width = 352), H = (c.height = 220), g = c.getContext('2d'), ceu = g.createLinearGradient(0, 0, 0, H * 0.9);
  HORAS.manha.ceu.forEach((x, i) => ceu.addColorStop(i / 2, hex(x)));
  g.fillStyle = ceu; g.fillRect(0, 0, W, H);
  const T = folha(g, W, H, paletaDe('manha'), 3, { k: W / 900, x: 0, y: 0 }), seco = ['mar', 'sertao', 'cidade'].includes(id);
  T.astro(690, 120, 46); fundo(T, id, 440, { alto: 290, x0: -20, x1: 920 });
  T.ret(-10, 440, 940, 140, seco ? T.mistura('longe', 'papel', 0.35) : T.mistura(T.mato, 'papel', 0.18)); T.reticula(-10, 440, 940, 140, 'tinta', (u, v) => v * 0.4, { passo: 14, a: 0.4 });
  T.gasto();
  vistas.set(id, c.toDataURL('image/jpeg', 0.9));
}

export function registerEditor(flow) {
  // Um dos nossos só com outra roupa não troca de vaga: ele já é o dono dela.
  const abas = (p) => ABAS.map((a) => (a.id === 'lugar' && p.draft.de && !edicaoDe(p.draft.de) ? { ...a, partes: a.partes.slice(0, 1) } : a));
  const abaDe = (p) => abas(p).find((a) => a.id === p.tab);
  const parteDe = (p) => { const a = abaDe(p); return a.partes.find((x) => x.id === p.part[a.id]) || a.partes[0]; };
  const visto = (p) => (p.preview ? { ...p.draft, ...p.preview } : p.draft);
  const mudou = (p) => p.history.length > 0;
  const segundo = (p) => parteDe(p).id === 'segundo';
  const reservaDe = (c) => c.alt || reservas(c.kit)[0];
  const kitDe = (p, c = p.draft) => (segundo(p) ? reservaDe(c) : c.kit);
  // Uniforme da parte aberta com outra cor ou outro desenho.
  const comKit = (p, c, novo) => (segundo(p) ? { alt: { ...reservaDe(c), ...novo } } : { kit: { ...c.kit, ...novo } });

  // ---------- mudar e desfazer ----------

  const onde = (p) => ({ tab: p.tab, part: { ...p.part }, peca: p.peca });
  function commit(p, change, key, redraw = true) {
    const last = p.history[p.history.length - 1], now = performance.now() / 1000;
    if (!last || last.key !== key || now - last.at > SAME) p.history.push({ draft: p.draft, ...onde(p), key, at: now }); else last.at = now;
    if (p.history.length > 120) p.history.shift();
    p.draft = { ...p.draft, ...change }; p.preview = p.want = null;
    if (redraw) flow.refresh();
  }
  function undo(p) {
    const h = p.history.pop();
    // Volta também para onde a mudança foi feita: dá para ver o que se desfez.
    if (h) Object.assign(p, { draft: h.draft, tab: h.tab, part: h.part, peca: h.peca, preview: null, want: null });
  }

  // O que uma opção (id do foco "chave:valor") muda no clube.
  function change(p, key, v) {
    const c = p.draft;
    if (key === 'desenho') return comKit(p, c, { pattern: v });
    if (key === 'cor') return comKit(p, c, { [p.peca]: Number(v) });
    if (key === 'reserva') return { alt: Number(v) ? reservas(c.kit)[Number(v)] : null };
    if (key === 'forma') { const { img, ...resto } = c.crest; return { crest: { ...resto, shape: v } }; }
    if (key === 'simbolo') return { crest: v === 'letras' ? { shape: c.crest.shape, letras: clubeDe(c).short || 'FC' } : { shape: c.crest.shape, icon: v } };
    if (key === 'paisagem') return { paisagem: v };
    if (key === 'vaga') return { id: v };
    return null;
  }
  // O valor de agora, no mesmo formato; '' se nenhuma das opções é a de agora.
  function atual(p, key) {
    const c = p.draft, K = kitDe(p);
    if (key === 'reserva') { if (!c.alt) return '0'; const i = reservas(c.kit).findIndex((k) => JSON.stringify(k) === JSON.stringify(c.alt)); return i > 0 ? String(i) : ''; }
    return String({ desenho: K.pattern || 'liso', cor: corDaPeca(K, p.peca), forma: c.crest.img ? '' : c.crest.shape, simbolo: c.crest.img ? '' : c.crest.letras ? 'letras' : c.crest.icon, paisagem: clubeDe(c).paisagem, vaga: c.id }[key]);
  }

  function sorteia(p) {
    const c = p.draft, x = parteDe(p).id;
    if (p.tab === 'nome') return commit(p, sorteiaNome(c), 'sorteio', false);
    if (p.tab === 'escudo') return commit(p, { crest: sorteiaEscudo(c.crest) }, 'sorteio', false);
    if (p.tab === 'lugar') return commit(p, sorteiaCasa(c), 'sorteio', false);
    if (x === 'segundo') { const l = reservas(c.kit), i = c.alt ? Number(atual(p, 'reserva')) || 0 : 0; return commit(p, { alt: l[(i + 1 + Math.floor(Math.random() * (l.length - 1))) % l.length] }, 'sorteio', false); }
    const k = sorteiaCamisa(c.kit);
    return commit(p, { kit: x === 'desenho' ? { ...c.kit, pattern: k.pattern } : { ...k, pattern: c.kit.pattern } }, 'sorteio', false);
  }

  const parteMudou = (p) => CAMPOS[parteDe(p).id].some((k) => JSON.stringify(p.draft[k]) !== JSON.stringify(p.base[k]));

  // ---------- andar ----------

  function setPart(p, id) {
    p.part = { ...p.part, [p.tab]: id }; p.preview = p.want = null;
    (flow.panel.memory[`${NAME}/${p.tab}`] ||= {}).partes = `parte:${id}`; // subir até as partes para na aberta
    lembraCor(p);
  }
  // Descer das peças para as cores cai na cor que a peça tem.
  function lembraCor(p) { (flow.panel.memory[`${NAME}/camisa`] ||= {}).cor = `cor:${corDaPeca(kitDe(p), p.peca)}`; }
  function stepPart(p, dir) {
    const l = abaDe(p).partes, to = l[l.indexOf(parteDe(p)) + dir];
    if (!to) return false;
    setPart(p, to.id); p.fresh = true; flow.refresh();
    return true;
  }
  function goTo(p, tab, part, focus) { p.tab = tab; setPart(p, part); flow.draw(focus); flow.dress(); }
  const setPeca = (p, id) => { p.peca = id; p.want = p.preview = null; lembraCor(p); flow.refresh(); };

  // ---------- salvar ----------

  function falta(c) {
    const nome = problemaDe('name', c.name, donos(c)), sigla = nome ? '' : problemaDe('short', clubeDe(c).short, donos(c));
    return nome ? { text: c.name ? nome : 'Falta o nome do clube.', short: c.name ? 'Falta mudar o nome' : 'Falta o nome', focus: 'name' } : sigla ? { text: sigla, short: 'Falta mudar a sigla', focus: 'short' } : null;
  }
  async function finish(p) {
    const c = p.draft, no = falta(c), sai = clubeOriginal(c.id);
    if (no) { flow.play('error'); flow.toast(no.text, { type: 'erro' }); goTo(p, 'nome', 'nome', no.focus); return; }
    // A vaga é escolha de quem joga: se ele ainda não passou por ela, a pergunta vem aqui.
    if (!c.de && !p.vagaVista && !(await flow.confirm({ title: `Entrar no lugar ${com(sai, 'do')}?`, text: `${c.name} herda o elenco, o dinheiro, o técnico e o rival. Dá para trocar de vaga ou restaurar o clube antigo depois.`, ok: 'Pôr na liga', cancel: 'Escolher outra vaga' }))) {
      if (flow.cur === NAME) goTo(p, 'lugar', 'vaga', `vaga:${c.id}`);
      return;
    }
    // Trocou de vaga: a antiga volta ao dono antes, senão o nome estaria repetido.
    const antes = c.de && c.de !== c.id ? edicaoDe(c.de) : null;
    if (antes) restauraClube(c.de);
    const r = editaClube(c.id, dadosDe(c));
    if (!r.ok) { if (antes) editaClube(c.de, antes); flow.play('error'); flow.toast(r.message, { type: 'erro' }); return; }
    if (antes && coracao() === c.de) escolheCoracao(c.id);
    flow.toast(c.de ? 'Clube salvo.' : `${c.name} entrou na primeira divisão.`, { type: 'ok' });
    p.onDone(c.id); flow.pop();
  }
  async function leave(p) {
    if (mudou(p) && !(await flow.confirm({ title: 'Sair sem salvar?', text: 'O que você mudou aqui se perde.', ok: 'Sair', cancel: 'Continuar editando', danger: true }))) return;
    flow.pop();
  }

  // ---------- a imagem do computador ----------

  const escolheArquivo = (p) => pedeArquivo(flow, 'image/*', (f) => recebe(p, f));
  async function recebe(p, arquivo) {
    const r = await leEscudo(arquivo);
    if (flow.cur !== NAME || flow.params !== p) return;
    if (r.recusa) { flow.play('error'); flow.toast(r.recusa, { type: 'erro', seconds: 5 }); return; }
    p.lida = r;
    const { letras, icon = 'estrela', shape } = p.draft.crest;
    commit(p, { crest: { shape, icon, img: r.recortada || r.inteira } }, 'imagem', false);
    flow.play('ok');
    goTo(p, 'escudo', 'imagem', 'arquivo');
  }

  // ---------- o que cada parte mostra ----------

  const linha = (c, k, valor, automatico) => { const T = TEXTO[k]; return `<button type="button" class="doc-linha${valor ? '' : ' vago'}"${nav({ id: k, act: 'texto', ok: valor ? 'Mudar' : 'Escrever', first: k === 'name' || k === 'city', data: { field: k, desc: T.note } })}><small>${T.label}${automatico ? ', automática' : ''}</small><b>${esc(valor) || '&nbsp;'}</b></button>`; };
  // Cor que não está na paleta (a de um clube nosso) deixa a grade sem escolhida: o foco começa na peça.
  const pecas = (p) => { const K = kitDe(p), fora = !CORES.some((c) => c.value === corDaPeca(K, p.peca)); return `<div class="tintas" data-group="pecas">${PECAS.map(([id, nome]) => `<button type="button" class="tinta-peca${id === p.peca ? ' ativa' : ''}"${nav({ id: `peca:${id}`, act: 'peca', ok: 'Escolher cor', first: fora && id === p.peca, data: { peca: id, desc: '' } })}><i style="background:${hex(corDaPeca(K, id))}"></i><span>${nome}</span></button>`).join('')}</div>`; };
  const paleta = (p) => swatches({ id: 'cor', value: Number(atual(p, 'cor')), cols: 8, colors: CORES });
  const aviso = (p) => { const c = p.draft, dois = segundo(p), t = avisoDe(kitDe(p), dois ? c.kit : reservaDe(c), dois); return `<p class="clube-aviso${t && t.leve ? ' leve' : ''}">${t ? `<b>${t.leve ? 'Número' : 'Atenção'}</b>${esc(t.text)}` : ''}</p>`; };
  // Uniforme ou escudo da opção, como ele ficaria.
  const seria = (p, key, v) => ({ ...clubeDe(p.draft), ...clubeDe({ ...p.draft, ...change(p, key, v) }) });

  const bodies = {
    nome: (p) => {
      const c = p.draft, t = clubeDe(c), n = c.name || 'Seu Clube', x = { name: n, art: t.art }, os = t.art.endsWith('s');
      return `<div class="doc" data-group="doc">${linha(c, 'name', c.name)}
        <div class="doc-par">${linha(c, 'short', t.short, !c.short)}${selector({ id: 'art', label: 'Artigo', value: t.art, at: ARTIGOS.indexOf(t.art), count: 4, desc: c.art ? 'Confira nas frases aqui embaixo.' : 'Saiu do nome. Confira nas frases aqui embaixo.' })}</div></div>
        <div class="frases" aria-label="Como fica falado"><p>Gol ${esc(com(x, 'do'))}!</p><p>Vitória ${esc(com(x, 'do'))} no clássico.</p><p>${ART[t.art].o[0].toUpperCase()}${ART[t.art].o.slice(1)} ${esc(n)} ${os ? 'jogam' : 'joga'} em casa no domingo.</p></div>`;
    },
    desenho: (p) => `${optionGrid({ id: 'desenho', value: atual(p, 'desenho'), cols: 4, cls: 'grade-camisas', options: DESENHOS.map((d) => ({ value: d, label: DESENHO[d], media: kitArt({ ...p.draft.kit, pattern: d }, { h: 7.6 }) })) })}${aviso(p)}`,
    cores: (p) => `${pecas(p)}${paleta(p)}${aviso(p)}`,
    segundo: (p) => `${optionGrid({ id: 'reserva', value: atual(p, 'reserva'), cols: 6, cls: 'grade-camisas grade-reservas', options: reservas(p.draft.kit).map((k, i) => ({ value: String(i), label: i ? DESENHO[k.pattern] : 'Automático', desc: i ? 'Montado com as cores do clube. Troque peça por peça aqui embaixo.' : 'O jogo monta e refaz quando a camisa principal muda.', media: kitArt(k, { h: 5.8 }) })) })}
      ${selector({ id: 'desenho2', label: 'Desenho', value: DESENHO[atual(p, 'desenho')], at: DESENHOS.indexOf(atual(p, 'desenho')), count: DESENHOS.length })}${pecas(p)}${paleta(p)}${aviso(p)}`,
    montar: (p) => {
      const c = p.draft;
      return `${c.crest.img ? '<p class="recado recado-topo">O escudo agora é a sua imagem. Escolher uma forma ou um símbolo volta ao desenhado.</p>' : ''}<h3 class="secao">Forma</h3>
        ${optionGrid({ id: 'forma', value: atual(p, 'forma'), cols: 6, cls: 'grade-escudos', options: CREST_SHAPES.map((s) => ({ value: s, label: FORMA[s], media: crest(seria(p, 'forma', s), 60) })) })}
        <h3 class="secao">Símbolo</h3>
        ${optionGrid({ id: 'simbolo', value: atual(p, 'simbolo'), cols: 8, cls: 'grade-simbolos', options: ['letras', ...CREST_ICONS].map((s) => ({ value: s, label: s === 'letras' ? 'Letras' : SIMBOLO[s], desc: s === 'letras' ? 'As iniciais, no lugar do símbolo.' : 'As cores do escudo são as da camisa.', media: crest(seria(p, 'simbolo', s), 44) })) })}
        ${c.crest.letras ? linha(c, 'letras', c.crest.letras) : ''}`;
    },
    imagem: (p) => {
      const c = p.draft, img = c.crest.img, t = clubeDe(c), l = p.lida, dois = img && l && l.recortada && (img === l.recortada || img === l.inteira);
      return `<div class="solta${img ? ' cheia' : ''}">${img ? `${crest(t, 160)}<div class="solta-tamanhos">${[80, 48, 24].map((n) => crest(t, n)).join('')}<span>No jogo ele aparece em vários tamanhos.</span></div>` : '<b>Solte a imagem aqui</b><span>ou copie e cole com Ctrl+V</span>'}</div>
        <div class="solta-acoes" data-group="arquivo" data-geo>${button({ id: 'arquivo', act: 'arquivo', label: img ? 'Trocar imagem' : 'Escolher arquivo', ok: 'Escolher', first: true })}
        ${dois ? selector({ id: 'fundo', label: 'Fundo', value: img === l.recortada ? 'Recortado' : 'Como veio', at: img === l.recortada ? 0 : 1, count: 2, desc: 'O jogo tira o fundo liso em volta do escudo.' }) : ''}
        ${img ? button({ id: 'semImagem', act: 'semImagem', label: 'Voltar ao escudo desenhado', small: true, ok: 'Voltar' }) : ''}</div>
        <p class="recado">PNG, JPG, WebP ou SVG. Fundo transparente fica melhor na camisa. A imagem não sai deste computador.</p>`;
    },
    casa: (p) => {
      const c = p.draft, t = clubeDe(c);
      return `<div class="doc" data-group="doc">${linha(c, 'city', t.city)}${linha(c, 'stadium', t.stadium.name)}
        ${slider({ id: 'founded', label: 'Fundado em', value: t.founded, min: ANOS[0], max: ANOS[1], text: String(t.founded) })}</div><h3 class="secao">Paisagem</h3>
        ${optionGrid({ id: 'paisagem', value: t.paisagem, cols: 4, cls: 'grade-vistas', options: PAISAGENS.map((v) => ({ value: v, label: PAISAGEM[v], desc: 'É a cidade que aparece na carreira.', media: `<span class="vista" data-vista="${v}">${vistas.has(v) ? `<img src="${vistas.get(v)}" alt="">` : ''}</span>` })) })}`;
    },
    vaga: (p) => {
      const c = p.draft;
      return `<p class="recado recado-topo">Um clube da primeira divisão dá lugar ao seu. O que é dele passa a ser do seu.</p>
        ${optionGrid({ id: 'vaga', value: c.id, cols: 5, cls: 'grade-vagas', options: TEAM_DB.filter((t) => t.division === 1).map((t) => { const x = clubeOriginal(t.id), dono = t.id !== c.de && edicaoDe(t.id); return { value: t.id, label: dono ? t.name : x.name, media: crest(dono ? t : x, 52), off: dono ? 'Esta vaga já tem um clube que você mudou.' : null }; }) })}
        <div class="heranca">${heranca(c.id)}</div>`;
    },
  };
  // O que se ganha com a vaga; acompanha o foco.
  function heranca(id) {
    const o = clubeOriginal(id), r = teamById(o.rival), linha = (k, v) => `<p><span>${k}</span><b>${esc(v)}</b></p>`;
    return linha('Força', forca(o)) + linha('Caixa', `R$ ${Math.round(o.money / 1e6)} milhões`) + linha('Rival', r.name) + linha('Lugares', String(o.stadium.capacity).replace(/\B(?=(\d{3})+$)/g, '.'));
  }

  // A carteirinha do clube, com a prévia aplicada.
  function carteira(p) {
    const t = clubeDe(visto(p)), campo = (k, v) => `<div class="${v ? '' : 'vago'}"><dt>${k}</dt><dd>${esc(v) || '&nbsp;'}</dd></div>`;
    return `<article class="carteirinha clube-carta" style="${themeVars(themeOf(t))}"><header><span class="cart-orgao">Federação de Futebol Arcade</span><b>Clube</b></header>
      <div class="clube-frente">${crest(t, 168)}<p class="cart-nome${t.name ? '' : ' vago'}">${esc(t.name) || '&nbsp;'}</p></div>
      <div class="cart-dados"><dl>${campo('Sigla', t.short)}${campo('Fundação', t.founded)}${campo('Cidade', t.city)}${campo('Estádio', t.stadium.name)}</dl></div>
      <div class="clube-uniformes"><figure>${kitArt(t.kit, { h: 7 })}<figcaption>Principal</figcaption></figure><figure>${kitArt(t.alt, { h: 7 })}<figcaption>Segundo</figcaption></figure><figure>${kitArt(t.kit, { h: 7, gk: true })}<figcaption>Goleiro</figcaption></figure></div></article>`;
  }

  // ---------- a cena ----------

  function scene(p) {
    const c = visto(p), t = clubeDe(c), W = window.innerWidth, view = p.tab === 'escudo' ? 'busto' : p.tab === 'camisa' && p.peca === 'num' && parteDe(p).id !== 'desenho' ? 'costas' : 'corpo';
    // O boneco fica no meio do vão entre a ficha e a carteirinha, em qualquer tela.
    const L = flow.box.querySelector('.ficha'), R = flow.box.querySelector('.cracha');
    if (L && R && L.offsetWidth) p.gap = [L.getBoundingClientRect().right / W, R.getBoundingClientRect().left / W];
    const [a, b] = p.gap || [0.41, 0.71], gk = p.tab === 'camisa' && p.peca === 'gk' && parteDe(p).id !== 'desenho';
    const lines = p.tab === 'lugar' && parteDe(p).id === 'casa' ? nameLines(t.city, 2) : c.name ? nameLines(c.name) : ['NOVO', 'CLUBE'];
    return {
      print: { kind: 'letras', lines, box: [Math.round(a * 200 + 4) / 200, 0.05, 0.965, 0.42] },
      models: [captain(teamById(c.id), { kit: segundo(p) ? t.alt : t.kit, pose: view === 'costas' ? 'espera' : 'maos_cintura', ...(gk ? { gk: true, number: 1 } : {}) })],
      view, side: Math.round(((a + b) / 2 - 0.5) * 200) / 200, zoom: Math.round(Math.min(1, (b - a) * (W / window.innerHeight) * ROOM[view]) * 50) / 50, cut: false,
    };
  }

  // ---------- a tela ----------

  flow.add(NAME, {
    music: 'meio',
    enter: (p) => {
      Object.assign(p, { base: p.base || p.draft, history: p.history || [], tab: p.tab || 'nome', part: p.part || {}, peca: p.peca || 'shirt', preview: null, want: null, still: 0 });
      setPart(p, parteDe(p).id);
    },
    tabs: (p) => ({ items: ABAS, current: p.tab }),
    tab: (id, p) => { p.tab = id; setPart(p, parteDe(p).id); p.fresh = true; },
    page: (dir, p) => stepPart(p, dir),

    render: (p) => {
      const c = p.draft, a = abaDe(p), x = parteDe(p), F = flow.family, no = falta(c), sai = clubeOriginal(c.id);
      const chips = a.partes.length > 1 ? `<nav class="partes" data-group="partes">${a.partes.map((q) => `<button type="button" class="parte${q.id === x.id ? ' ativa' : ''}"${nav({ id: `parte:${q.id}`, act: 'parte', ok: 'Abrir', data: { part: q.id } })}>${esc(q.label)}</button>`).join('')}<span class="partes-teclas">${glyph('pageUp', F)}${glyph('pageDown', F)}</span></nav>` : '';
      if (x.id === 'vaga') p.vagaVista = true;
      return `<section class="tela tela-craque tela-clube" data-parte="${x.id}"><div class="ficha papel"><!--abas-->${chips}<div class="conteudo" data-scroll="${p.tab}-${x.id}">${bodies[x.id](p)}
          ${parteMudou(p) && x.id !== 'imagem' ? button({ id: 'volta', act: 'volta', label: 'Voltar ao que era', small: true, ok: 'Voltar ao que era' }) : ''}</div>${describe()}</div>
        <aside class="cracha" data-group="cracha"><div class="cracha-carta">${carteira(p)}</div>
          ${button({ id: 'salvar', act: 'salvar', label: c.de ? 'Salvar clube' : 'Pôr na liga', sub: no ? no.short : c.de === c.id ? '' : `No lugar ${com(sai, 'do')}`, strong: true, ok: 'Salvar' })}</aside></section>`;
    },
    mount: (p, el) => {
      if (!p.fresh) return;
      // Aba ou parte nova: o foco vai para o que há nela, não fica no botão de salvar.
      p.fresh = false;
      const box = el.querySelector('.conteudo'), to = box.contains(flow.panel.focused) ? null : box.querySelector('[data-default]') || box.querySelector('[data-nav]');
      if (to) flow.panel.focusId(to.dataset.nav);
    },
    tick: (dt, p) => {
      p.still += dt;
      if (p.want !== p.preview && p.still > STILL && (!flow.wipe || flow.wipe.done)) {
        p.preview = p.want; flow.dress();
        const box = flow.box.querySelector('.cracha-carta');
        if (box) box.innerHTML = carteira(p);
        const vaga = flow.box.querySelector('.heranca');
        if (vaga) vaga.innerHTML = heranca(visto(p).id);
      }
      const v = [...flow.box.querySelectorAll('.vista')].find((e) => !e.firstChild);
      if (v) { if (!vistas.has(v.dataset.vista)) pintaVista(v.dataset.vista); v.innerHTML = `<img src="${vistas.get(v.dataset.vista)}" alt="">`; }
    },
    focus: (id, p, el, by) => {
      const same = p.at === id;
      p.at = id; p.still = 0;
      const [key, v] = id.split(':');
      // No mouse a parte e a peça só abrem com o clique: passar por cima, a caminho das cores, não.
      if (key === 'parte') { p.want = null; if (by === 'move' && v !== parteDe(p).id) { setPart(p, v); flow.refresh(); } return; }
      if (key === 'peca') { p.want = null; if (by === 'move' && v !== p.peca) setPeca(p, v); return; }
      if (!same) p.want = v !== undefined && !el.dataset.off && v !== atual(p, key) ? change(p, key, v) : null;
    },
    act: {
      pick: (el, p) => { const { key, value } = el.dataset; if (value !== atual(p, key)) commit(p, change(p, key, value), `${key}:${value}`); lembraCor(p); },
      parte: (el, p) => { setPart(p, el.dataset.part); flow.refresh(); },
      // Confirmar a peça desce para as cores.
      peca: (el, p) => { if (el.dataset.peca !== p.peca) setPeca(p, el.dataset.peca); if (!flow.panel.focusId(`cor:${atual(p, 'cor')}`)) flow.panel.focusId(`cor:${CORES[0].value}`); },
      volta: (_, p) => commit(p, Object.fromEntries(CAMPOS[parteDe(p).id].map((k) => [k, p.base[k]])), `volta:${parteDe(p).id}`),
      salvar: (_, p) => finish(p),
      arquivo: (_, p) => escolheArquivo(p),
      semImagem: (_, p) => { const { img, ...resto } = p.draft.crest; commit(p, { crest: resto }, 'semImagem'); },
      texto: async (el, p) => {
        const k = el.dataset.field, T = TEXTO[k], c = p.draft, t = clubeDe(c), livre = ['short', 'city', 'stadium'].includes(k);
        const de = { name: c.name, short: c.short || '', letras: c.crest.letras, city: t.city, stadium: t.stadium.name }[k];
        const v = await flow.prompt({ title: T.title, label: T.label, value: de, max: T.max, note: T.note, check: (s) => (livre && !s ? '' : problemaDe(k, s, donos(c))) });
        if (v === null || v === de) return;
        const alto = v.toLocaleUpperCase('pt-BR'), antes = t.short, x = k === 'name' ? { name: v } : k === 'short' ? { short: alto || null } : k === 'letras' ? { crest: { ...c.crest, letras: alto } } : { [k]: v || null };
        // Escudo com as iniciais acompanha a sigla.
        const depois = clubeDe({ ...c, ...x }).short;
        if (c.crest.letras && c.crest.letras === antes && k !== 'letras' && depois) x.crest = { ...c.crest, letras: depois };
        commit(p, x, k);
        if (k === 'city') flow.panel.focusId('stadium'); // quem está escrevendo vai de linha em linha
      },
    },
    adjust: (key, dir, p) => {
      const c = p.draft, roda = (l, v) => l[(l.indexOf(v) + dir + l.length) % l.length];
      if (key === 'art') commit(p, { art: roda(ARTIGOS, clubeDe(c).art) }, key, false);
      else if (key === 'desenho2') commit(p, comKit(p, c, { pattern: roda(DESENHOS, atual(p, 'desenho')) }), key, false);
      else if (key === 'founded') commit(p, { founded: clamp(clubeDe(c).founded + dir, ...ANOS) }, key, false);
      else if (key === 'fundo') commit(p, { crest: { ...c.crest, img: c.crest.img === p.lida.recortada ? p.lida.inteira : p.lida.recortada } }, key, false);
    },
    set: (key, k, p) => { if (key === 'founded') commit(p, { founded: Math.round(ANOS[0] + (ANOS[1] - ANOS[0]) * k) }, key, false); },
    extra: (p) => ({
      west: { label: 'Desfazer', off: mudou(p) ? null : 'Nada para desfazer ainda.', run: () => undo(p) },
      north: { label: SORTEIO[p.tab], run: () => sorteia(p) },
    }),
    // Prévia aberta: voltar a desfaz e devolve o foco ao que está escolhido.
    back: (p) => {
      const key = (p.at || '').split(':')[0];
      if (!p.want) { leave(p); return; }
      if (!flow.panel.focusId(`${key}:${atual(p, key)}`)) { p.want = null; p.still = 1; }
    },
    start: (p) => finish(p), startLabel: 'Salvar',
    theme: (p) => clubeDe(visto(p)),
    scene,
  });

  // Mouse fora dos papéis: a prévia não fica presa na última opção por onde ele passou.
  const aqui = () => flow.cur === NAME && !flow.modals.length;
  flow.root.addEventListener('pointermove', (e) => {
    const p = flow.params;
    if (!aqui() || !p.want || (e.target.closest && e.target.closest('.ficha, .cracha, #comandos'))) return;
    const key = p.at.split(':')[0];
    if (!flow.panel.focusId(`${key}:${atual(p, key)}`)) p.want = null;
  });

  // Colar e soltar valem em qualquer aba. Soltar é sempre nosso enquanto o editor está aberto: o
  // navegador sairia do jogo para mostrar o arquivo.
  window.addEventListener('paste', (e) => { if (!aqui()) return; e.preventDefault(); recebe(flow.params, e.clipboardData.files[0]); });
  window.addEventListener('dragover', (e) => { if (flow.cur === NAME) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  window.addEventListener('drop', (e) => { if (flow.cur !== NAME) return; e.preventDefault(); if (aqui()) recebe(flow.params, e.dataTransfer.files[0]); });
}
