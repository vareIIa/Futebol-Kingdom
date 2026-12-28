// O editor: a ficha à esquerda, o boneco no estúdio e a carteirinha que vai se
// preenchendo à direita.
//
// Estado (params da tela):
//   draft    o personagem como está escolhido · base: como começou
//   preview  { pos, look, club... } do item em foco: aparece no boneco e some se o foco sair
//   history  [{ draft, tab, key }] para desfazer
//   tab, part { aba: parte }    onde se está
// Nada aqui muda draft.look por dentro: cada escolha é um objeto novo (writeLook).
import { button, optionGrid, swatches, slider, selector, describe, kitArt, glyph, esc, nav, loadPhoto } from '../../kit.js';
import { nameLines } from '../../palco.js';
import { readLook, writeLook, lookFromSeed } from '../../../data/looks.js';
import { TEAM_DB, teamById } from '../../../data/teams.js';
import { CELEBRATIONS } from '../../../sim/festa.js';
import { NUMBERS, NICK_MAX, POSITIONS, positionOf, shirtName, nameProblem, randomName, saveCraque } from '../../../data/craques.js';
import { carta, portrait, doll, meters } from './carta.js';
import { Minis, mini } from './minis.js';
import { tabsFor, optionById, valueOf, pictured } from './partes.js';
import { functionPart, attrPanel, heightEffect, heightRange, USUAL } from './campo.js';

const SETTLE = 0.7;   // s sem mudança até a foto da carteirinha ser refeita
const STILL = 0.05;   // s de foco parado até a prévia ir para o boneco
const SAME = 1.4;     // s em que mexidas no mesmo controle contam como uma só no desfazer
// Quanto cada vista precisa de vão para caber entre os papéis (altura que ela mostra
// dividida pela largura do corpo, as duas em metros): vão estreito afasta a câmera.
const ROOM = { corpo: 3.1, busto: 2, rosto: 2.15, pes: 1.95, costas: 2.5 };
// A outra distância de cada vista, no botão de aproximar e afastar.
const OTHER = { corpo: 'busto', busto: 'corpo', rosto: 'corpo', pes: 'corpo', costas: 'corpo' };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const TEXT = {
  first: { label: 'Nome', title: 'Qual é o nome dele?', max: 18 },
  last: { label: 'Sobrenome', title: 'E o sobrenome?', max: 18 },
  nick: { label: 'Apelido', title: 'Como a torcida chama?', max: NICK_MAX, note: 'Vai nas costas da camisa. Vazio, vai o sobrenome.' },
};
const RANDOM = { doc: 'Sortear nome', rosto: 'Sortear rosto', cabelo: 'Sortear cabelo', corpo: 'Sortear físico', uniforme: 'Sortear uniforme', campo: 'Sortear função' };

// Como o boneco reage ao que muda (gestures/reacoes.js). Olhando uma opção, ele a mostra; escolhida, ele
// a estreia. Uma lista reveza.
const ESPIA = { boots: 'chuteira', bootColor: 'chuteira', socks: 'chuteira', sleeves: 'manga', wrist: 'pulso', tape: 'pulso', gloves: 'pulso', club: 'camisa', band: 'perfil', hair: 'perfil', beard: 'perfil', mold: 'perfil', brows: 'perfil' };
const ESTREIA = { ...ESPIA, club: ['escudo', 'camisa'], hair: ['cabelo', 'perfil'], hairColor: ['cabelo', 'perfil'], beard: ['barba', 'perfil'], beardColor: ['barba', 'perfil'], skin: 'sorriso', eyes: 'sorriso', noseW: 'perfil', mouthW: 'sorriso', browW: 'perfil',
  height: 'estica', build: 'porte', first: 'oi', last: 'oi', nick: 'nome', number: 'nome', foot: 'bico', pos: 'oi', style: 'oi', sorteio: 'sorriso' };
const SOLTA = new Set(['height', 'build', 'noseW', 'mouthW', 'browW', 'number', 'hairColor', 'beardColor', 'sleeves', 'wrist', 'tape', 'gloves', 'band']); // mexidos aos poucos
const REPARA = 0.5;   // s de foco parado (ou de controle solto) até ele reagir
const DESCANSA = 2.6; // s sem repetir a mesma reação só por passar pelas opções

// O que as fotos das grades mostram: o resto do visual fica fixo, para a mesma cara
// com outra chuteira não ser fotografada de novo.
const NEUTRAL = { boots: { model: 0, color: 0 }, body: { build: 0.5 } };
const headLook = (L) => ({ ...L, ...NEUTRAL, extras: { sleeves: 'curta', socks: 'alta', band: L.extras.band, wrist: 'nao', tape: 'nao', gloves: 'nao' } });
const footLook = (L) => ({ seed: 1, skin: L.skin, hair: { style: 'careca', color: 0 }, beard: { style: 'nada', color: 0 }, body: NEUTRAL.body, boots: L.boots, extras: { sleeves: 'curta', socks: L.extras.socks, band: 'nao', wrist: 'nao', tape: 'nao', gloves: 'nao' } });

export function newDraft(kind, look, club) {
  return { id: '', kind, first: '', last: '', nick: '', number: null, pos: kind === 'tecnico' ? null : '', style: '', foot: '', height: kind === 'tecnico' ? 1.76 : null, celebration: '', club, look };
}

export function registerEditor(flow, app) {
  const minis = new Minis(app.showcase);
  const NAME = 'craque-editor';
  const tabs = (p) => (p.tabs = p.tabs || tabsFor(p.draft.kind));
  const tabOf = (p) => tabs(p).find((t) => t.id === p.tab) || tabs(p)[0];
  const partOf = (p) => { const t = tabOf(p); return t.parts.find((x) => x.id === p.part[t.id]) || t.parts[0]; };
  const seen = (p) => (p.preview ? { ...p.draft, ...p.preview } : p.draft);
  const dirty = (p) => p.history.length > 0;

  // ---------- mudar e desfazer ----------

  // key: controle que mudou. Mexer várias vezes seguidas no mesmo é um passo só.
  function commit(p, change, key, redraw = true) {
    const last = p.history[p.history.length - 1], now = performance.now() / 1000;
    if (!last || last.key !== key || now - last.at > SAME) p.history.push({ draft: p.draft, tab: p.tab, part: { ...p.part }, key, at: now }); else last.at = now;
    if (p.history.length > 120) p.history.shift();
    p.draft = { ...p.draft, ...change };
    p.preview = p.want = null; p.settle = SETTLE; reage(p, ESTREIA, key.split(':')[0], true);
    if (redraw) flow.refresh();
  }
  // Marca a reação; tick a manda quando a pessoa para de mexer.
  function reage(p, de, key, sim) {
    const l = de[key], n = Array.isArray(l) ? l[p.vez = ((p.vez ?? -1) + 1) % l.length] : l;
    p.reacao = n && (sim || n !== p.feita || performance.now() / 1000 - p.feitaEm > DESCANSA) ? { n, t: sim && !SOLTA.has(key) ? 0.12 : REPARA } : null;
  }
  function undo(p) {
    const h = p.history.pop();
    if (!h) return;
    // Volta também para onde a mudança foi feita: dá para ver o que se desfez.
    p.draft = h.draft; p.tab = h.tab; p.part = h.part; p.preview = p.want = null; p.settle = SETTLE;
  }

  // Trocar de posição arrasta o que depende dela: estilo, limites de altura e, se ainda
  // forem os de costume da posição anterior, pé, altura e número.
  const middle = (P) => Math.round((P.height[0] + P.height[1]) * 50) / 100;
  function withPos(c, id) {
    const P = positionOf(id), old = positionOf(c.pos), own = (v, usual) => v && !(old && v === usual);
    return {
      pos: id, style: P.styles.some((s) => s.id === c.style) ? c.style : P.styles[0].id,
      foot: own(c.foot, old && old.foot) ? c.foot : P.foot, height: own(c.height, old && middle(old)) ? clamp(c.height, ...P.height) : middle(P),
      number: own(c.number, USUAL[c.pos]) ? c.number : USUAL[id],
    };
  }
  // O que uma opção (id do foco "chave:valor") muda no personagem.
  function change(c, key, text) {
    const o = optionById(key);
    if (o) { const v = valueOf(o, text); return v === undefined ? null : { look: writeLook(c.look, o.path, v) }; }
    if (key === 'club') return { club: text };
    if (key === 'pos') return withPos(c, text);
    if (key === 'style') return { style: text };
    if (key === 'gol') return { celebration: text };
    return null;
  }
  const fixedValue = (c, key) => { const o = optionById(key); return String(o ? readLook(c.look, o.path) : { club: c.club, pos: c.pos, style: c.style, gol: c.celebration }[key]); };

  function randomize(p) {
    const c = p.draft, t = tabOf(p);
    if (t.id === 'doc') return commit(p, { ...randomName(), number: c.kind === 'tecnico' ? null : Math.random() < 0.6 ? 2 + Math.floor(Math.random() * 10) : 12 + Math.floor(Math.random() * 80) }, 'sorteio', false);
    if (t.id === 'campo') {
      const P = pick(POSITIONS);
      return commit(p, { ...withPos({ ...c, height: 0 }, P.id), style: pick(P.styles).id, height: Math.round((P.height[0] + Math.random() * (P.height[1] - P.height[0])) * 100) / 100, celebration: pick(CELEBRATIONS).id }, 'sorteio', false);
    }
    // Cabelo sai de alguém com o mesmo tom de pele, para a mistura fazer sentido.
    let other = null;
    for (let i = 0; i < 60; i++) { other = lookFromSeed((Math.random() * 0xffffffff) >>> 0, { age: c.kind === 'tecnico' ? 50 : 24 }); if (t.id !== 'cabelo' || Math.abs(other.skin - c.look.skin) <= 1) break; }
    let look = c.look;
    for (const o of t.parts.flatMap((x) => x.opts)) look = writeLook(look, o.path, readLook(other, o.path));
    const more = {};
    if (t.id === 'corpo') { const [a, b] = heightRange(c); more.height = Math.round((a + Math.random() * (b - a)) * 100) / 100; }
    if (t.id === 'uniforme') more.club = pick(TEAM_DB).id;
    commit(p, { look, ...more }, 'sorteio', false);
  }

  // Volta a parte aberta ao que era quando a criação começou.
  const partChanged = (p) => { const x = partOf(p), a = p.draft, b = p.base; return x.opts.some((o) => readLook(a.look, o.path) !== readLook(b.look, o.path)) || (x.id === 'camisa' && a.club !== b.club) || (x.id === 'fisico' && !!b.height && a.height !== b.height); };
  function resetPart(p) {
    const x = partOf(p), b = p.base;
    let look = p.draft.look;
    for (const o of x.opts) look = writeLook(look, o.path, readLook(b.look, o.path));
    commit(p, { look, ...(x.id === 'camisa' ? { club: b.club } : {}), ...(x.id === 'fisico' && b.height ? { height: b.height } : {}) }, `volta:${x.id}`);
  }

  // ---------- andar ----------

  function setPart(p, id) {
    p.part = { ...p.part, [p.tab]: id }; p.preview = p.want = null; p.near = false; p.mag = 1;
    (flow.panel.memory[`${NAME}/${p.tab}`] ||= {}).partes = `parte:${id}`; // subir até as partes para na aberta
  }
  function stepPart(p, dir) {
    const t = tabOf(p), i = t.parts.indexOf(partOf(p)) + dir;
    if (!t.parts[i]) return false;
    setPart(p, t.parts[i].id); p.fresh = true; flow.refresh();
    return true;
  }
  function goTo(p, tab, part, focus) { p.tab = tab; if (part) setPart(p, part); p.preview = p.want = null; flow.draw(focus); flow.dress(); }

  // O que falta para registrar, na ordem em que se resolve.
  function missing(c) {
    const bad = nameProblem(c, true);
    if (bad) return { text: bad, short: c.first ? 'mudar o nome' : 'o nome', tab: 'doc', part: 'doc', focus: c.first && !c.last ? 'last' : 'first' };
    if (c.kind !== 'tecnico' && !c.pos) return { text: 'Falta escolher a posição.', short: 'a posição', tab: 'campo', part: 'funcao', focus: 'pos:MC' };
    return null;
  }
  function finish(p) {
    const no = missing(p.draft);
    if (no) { flow.play('error'); flow.toast(no.text, { type: 'erro' }); goTo(p, no.tab, no.part, no.focus); return; }
    const c = { ...p.draft, number: p.draft.number || 10, celebration: p.draft.celebration || CELEBRATIONS[0].id };
    // O técnico pertence à carreira que o criou; só os jogadores ficam no álbum.
    const saved = c.kind === 'tecnico' ? { ...c, id: c.id || 'tecnico', createdAt: c.createdAt || Date.now() } : saveCraque(c) || { ...c, id: c.id || 'avulso', createdAt: Date.now() };
    if (p.edit) { p.history = []; flow.toast('Carteirinha atualizada.', { type: 'ok' }); p.onDone(saved); return; }
    flow.replace('craque-registro', { craque: saved, onDone: p.onDone });
  }
  async function leave(p) {
    if (dirty(p) && !(await flow.confirm({ title: p.edit ? 'Sair sem salvar?' : 'Sair sem registrar?', text: 'O que você mudou aqui se perde.', ok: 'Sair', cancel: p.edit ? 'Continuar editando' : 'Continuar criando', danger: true }))) return;
    p.onCancel();
  }

  // ---------- o que cada parte mostra ----------

  const lookControl = {
    choice(o, c) {
      const v = readLook(c.look, o.path);
      if (pictured(o)) return optionGrid({ id: o.id, value: v, cols: o.view === 'pes' ? 3 : 5, cls: `grade-fotos${o.view === 'pes' ? ' grade-pes' : ''}`, options: o.values.map((x) => ({ value: x.value, label: x.label, desc: x.label, media: mini(`${o.id}:${x.value}`) })) });
      const at = o.values.findIndex((x) => x.value === v);
      return selector({ id: o.id, label: o.label, first: true, value: (o.values[at] || o.values[0]).label, at, count: o.values.length });
    },
    color(o, c) { return swatches({ id: o.id, value: readLook(c.look, o.path), cols: o.values.length > 12 ? 9 : o.values.length > 8 ? 6 : o.values.length, colors: o.values }); },
    slider(o, c) {
      const v = readLook(c.look, o.path), k = (v - o.min) / (o.max - o.min), [a, b] = o.ends || ['Menos', 'Mais'];
      return slider({ id: o.id, label: o.label, first: true, value: Math.round(k * 100), text: esc(k < 0.34 ? a : k > 0.66 ? b : 'Médio'), desc: `De ${a.toLowerCase()} a ${b.toLowerCase()}.` });
    },
  };
  const control = (o, c, alone) => `${o.type === 'slider' || (o.type === 'choice' && !pictured(o)) || alone ? '' : `<h3 class="secao">${esc(o.label)}</h3>`}${lookControl[o.type](o, c)}`;

  const line = (c, k) => { const T = TEXT[k], v = c[k]; return `<button type="button" class="doc-linha${v ? '' : ' vago'}"${nav({ id: k, act: 'text', ok: v ? 'Mudar' : 'Escrever', first: k === 'first', data: { field: k, desc: T.note || '' } })}><small>${T.label}${k === 'nick' ? ' na camisa' : ''}</small><b>${esc(v) || '&nbsp;'}</b></button>`; };
  const heightRow = (c) => { const [a, b] = heightRange(c), h = c.height || Math.round((a + b) * 50) / 100; return slider({ id: 'height', label: 'Altura', value: Math.round(h * 100), min: Math.round(a * 100), max: Math.round(b * 100), text: meters(h), first: true, desc: c.pos ? `De ${meters(a)} a ${meters(b)} para a posição.` : '' }); };

  const bodies = {
    doc: (c) => `<div class="doc" data-group="doc">${line(c, 'first')}${line(c, 'last')}${line(c, 'nick')}
      ${c.kind === 'tecnico' ? '' : selector({ id: 'number', label: 'Número', html: `<span class="doc-numero">${c.number || '–'}</span>`, desc: 'De 2 a 99. O 1 é do goleiro.' })}</div>
      <p class="recado">${c.first || c.nick ? 'O nome já está na camisa e no cartaz. Gire o boneco para ver.' : 'Sem ideia? O sorteio também dá nome.'}</p>`,
    fisico: (c, x) => `${heightRow(c)}${x.opts.map((o) => control(o, c)).join('')}${heightEffect(c)}`,
    camisa: (c) => optionGrid({ id: 'club', value: c.club, cols: 4, cls: 'grade-camisas', options: TEAM_DB.map((t) => ({ value: t.id, label: t.name, desc: 'É a camisa da foto e dos menus. Em campo, vale a do time.', media: kitArt(t.kit, { h: 6.4, number: c.number || '' }) })) }),
    funcao: (c) => functionPart(c),
    gol: (c) => optionGrid({ id: 'gol', value: c.celebration || null, cols: 2, cls: 'grade-gols', options: CELEBRATIONS.map((x) => ({ value: x.id, label: x.label, desc: 'É assim que ele comemora em campo.' })) }),
  };

  // Fotos das grades à mostra, na ordem da tela.
  function wanted(p) {
    const c = p.draft, kit = (teamById(c.club) || {}).kit;
    return partOf(p).opts.filter(pictured).flatMap((o) => o.values.map((x) => {
      const L = writeLook(c.look, o.path, x.value), foot = o.view === 'pes', front = o.section === 'rosto';
      return { id: `${o.id}:${x.value}`, spec: { look: foot ? footLook(L) : headLook(L), kit, number: 10 }, size: foot ? { w: 216, h: 144, shot: 'pes' } : { w: 200, h: 200, shot: front ? 'documento' : 'rosto' } }; // rosto se compara de frente
    }));
  }

  // ---------- a cena ----------

  function viewOf(p, near = p.near) {
    const f = p.at || '', o = optionById(f.split(':')[0]);
    const v = o ? o.view : p.tab === 'doc' ? (f === 'nick' || f === 'number' ? 'costas' : 'corpo') : p.tab === 'rosto' || p.tab === 'cabelo' ? 'rosto' : (partOf(p).opts[0] || {}).view || 'corpo';
    return near ? OTHER[v] : v;
  }
  // De perto, parado de frente: a espera olha em volta e tira o rosto do lugar.
  const POSE = { doc: 'maos_cintura', corpo: 'bracos_cruzados', campo: 'bola_no_braco', rosto: 'retrato', cabelo: 'retrato' };
  const poseOf = (p, view) => (partOf(p).id === 'gol' ? 'comemora' : view === 'busto' ? 'retrato' : view === 'corpo' || view === 'rosto' ? POSE[p.tab] || 'espera' : 'espera');
  function scene(p) {
    const c = seen(p), view = viewOf(p), W = window.innerWidth;
    // O boneco fica no meio do vão entre a ficha e a carteirinha, em qualquer tela.
    const L = flow.box.querySelector('.ficha'), R = flow.box.querySelector('.cracha');
    if (L && R && L.offsetWidth) p.gap = [L.getBoundingClientRect().right / W, R.getBoundingClientRect().left / W];
    const [a, b] = p.gap || [0.41, 0.71], side = Math.round(((a + b) / 2 - 0.5) * 200) / 200, fit = Math.min(1, (b - a) * (W / window.innerHeight) * ROOM[view]);
    const name = shirtName(c), gol = partOf(p).id === 'gol';
    return {
      print: { kind: 'letras', lines: name ? nameLines(name, 2) : c.kind === 'tecnico' ? ['NOVO', 'TÉCNICO'] : ['NOVO', 'CRAQUE'], box: [Math.round(a * 200 + 4) / 200, 0.05, 0.965, 0.46] },
      models: [doll(c, { pose: poseOf(p, view) })],
      view, side, zoom: Math.round(p.mag * fit * (gol && !p.near ? 0.86 : 1) * 50) / 50, cut: false, // comemorando, os braços abrem
    };
  }
  // Altura e porte trocam a malha do corpo a cada degrau (3,1 cm ou 1/8 do porte): os
  // dois degraus de cada lado ficam prontos antes de o controle chegar neles. O do meio
  // entra na lista porque, sem altura escolhida, o boneco ainda não está nele.
  function warm(p) {
    const c = p.draft, [a, b] = heightRange(c), at = (k, lo, hi, v) => [0, 1, -1, 2, -2].map((n) => clamp(v + n * k, lo, hi));
    const near = p.at === 'height' ? at(0.0313, a, b, c.height || (a + b) / 2).map((height) => ({ ...c, height }))
      : p.at === 'build' ? at(0.125, 0, 1, c.look.body.build).map((v) => ({ ...c, look: writeLook(c.look, 'body.build', v) })) : null;
    if (near) app.showcase.warm(near.map((x) => doll(x)));
  }
  function zoomBy(p, k) { p.mag = clamp(p.mag * k, 0.7, 1.7); flow.dress(); }

  // ---------- a tela ----------

  flow.add(NAME, {
    enter: (p) => {
      Object.assign(p, { base: p.base || p.draft, history: p.history || [], tab: p.tab || 'doc', part: p.part || {}, preview: null, want: null, still: 0, settle: 0, mag: 1, near: false, photo: p.photo || null });
      if (!p.photo) p.settle = 0.4;
      p.feitaEm = 0; p.reacao = { n: 'oi', t: 0.9 };
      setPart(p, p.part[p.tab] || tabOf(p).parts[0].id);
    },
    leave: () => minis.clear(),
    tabs: (p) => ({ items: tabs(p), current: p.tab }),
    tab: (id, p) => { p.tab = id; setPart(p, p.part[id] || tabOf(p).parts[0].id); p.fresh = true; },
    page: (dir, p) => stepPart(p, dir),

    render: (p) => {
      const c = p.draft, t = tabOf(p), x = partOf(p), F = flow.family, no = missing(c);
      const chips = t.parts.length > 1 ? `<nav class="partes" data-group="partes">${t.parts.map((q) => `<button type="button" class="parte${q === x ? ' ativa' : ''}"${nav({ id: `parte:${q.id}`, act: 'part', ok: 'Abrir', data: { part: q.id } })}>${esc(q.label)}</button>`).join('')}<span class="partes-teclas">${glyph('pageUp', F)}${glyph('pageDown', F)}</span></nav>` : '';
      const body = bodies[x.id] ? bodies[x.id](c, x) : x.opts.map((o) => control(o, c, x.opts.length === 1)).join('');
      return `<section class="tela tela-craque" data-aba="${p.tab}" data-parte="${x.id}">
        <div class="ficha papel"><!--abas-->${chips}<div class="conteudo" data-scroll="${p.tab}-${x.id}">${body}
          ${partChanged(p) ? button({ id: 'volta', act: 'reset', label: `Voltar ${t.id === 'corpo' ? 'o físico' : x.label.toLowerCase()} ao original`, small: true, ok: 'Voltar ao original' }) : ''}</div>${describe()}</div>
        <aside class="cracha" data-group="cracha">${x.id === 'funcao' ? `<div class="cracha-painel">${attrPanel(seen(p), c)}</div>` : ''}
          <div class="cracha-carta">${carta(c, { photo: p.photo || undefined, w: 30 })}</div>
          ${button({ id: 'registrar', act: 'finish', label: p.edit ? 'Salvar mudanças' : c.kind === 'tecnico' ? 'Registrar técnico' : 'Registrar jogador', sub: no ? `Falta ${no.short}` : '', strong: true, ok: p.edit ? 'Salvar' : 'Registrar' })}</aside></section>`;
    },
    mount: (p, el) => {
      minis.want(wanted(p)); minis.mount(el); warm(p);
      // Aba ou parte nova: o foco vai para o que há nela, não fica no botão de registrar.
      if (p.fresh) {
        p.fresh = false;
        const box = el.querySelector('.conteudo'), to = box.contains(flow.panel.focused) ? null : box.querySelector('[data-default]') || box.querySelector('[data-nav]');
        if (to) flow.panel.focusId(to.dataset.nav);
      }
      // A mesma foto continua sendo o mesmo elemento: redesenhar não a faz piscar.
      const img = el.querySelector('.cracha .foto img');
      if (img && p.img && p.img.src === img.src) img.replaceWith(p.img); else if (img) p.img = img;
    },
    tick: (dt, p) => {
      p.still += dt;
      if (p.want !== p.preview && p.still > STILL && (!flow.wipe || flow.wipe.done)) {
        p.preview = p.want; flow.dress(); if (p.preview) reage(p, ESPIA, (p.at || '').split(':')[0]);
        const box = partOf(p).id === 'funcao' && flow.box.querySelector('.cracha-painel');
        if (box) box.innerHTML = attrPanel(seen(p), p.draft);
      }
      if (p.reacao && (p.reacao.t -= dt) <= 0) { p.feita = p.reacao.n; p.feitaEm = performance.now() / 1000; p.reacao = null; app.showcase.gesto(p.feita, viewOf(p) === 'pes' ? 1 : undefined); } // (o pé direito é o do lado da câmera)
      minis.tick(dt, p.at);
      // Assentou: refaz a foto do documento e só troca quando a nova está pronta.
      if (p.settle > 0 && (p.settle -= dt) <= 0) {
        const c = p.draft, shot = portrait(c);
        loadPhoto(shot).then((url) => { if (url && p.draft === c && flow.params === p) { p.photo = shot; flow.refresh(); } });
      }
    },
    focus: (id, p, el, by) => {
      const same = p.at === id;
      p.at = id; p.still = 0; minis.hold();
      const [key, text] = id.split(':');
      // No mouse a parte só abre com o clique: passar por cima, a caminho da grade, não.
      if (key === 'parte') { p.want = null; if (by === 'move' && text !== partOf(p).id) { setPart(p, text); flow.refresh(); } return; }
      if (same) return;
      if (p.reacao && p.reacao.n !== 'oi') p.reacao = null;
      warm(p);
      p.want = text !== undefined && text !== fixedValue(p.draft, key) ? change(p.draft, key, text) : null;
    },
    act: {
      pick: (el, p) => {
        const { key, value } = el.dataset, ch = value === fixedValue(p.draft, key) ? null : change(p.draft, key, value), old = p.draft.height;
        if (!ch) return;
        commit(p, ch, `${key}:${value}`);
        if (key === 'pos' && old && (old < ch.height ? ch.height === positionOf(value).height[0] : old > ch.height && ch.height === positionOf(value).height[1])) flow.toast(`A altura foi para ${meters(ch.height)}, o limite da posição.`);
      },
      part: (el, p) => { setPart(p, el.dataset.part); flow.refresh(); },
      reset: (_, p) => resetPart(p),
      finish: (_, p) => finish(p),
      text: async (el, p) => {
        const k = el.dataset.field, T = TEXT[k];
        const v = await flow.prompt({ title: T.title, label: T.label, value: p.draft[k], max: T.max, note: T.note || '', check: (s) => (!s && k === 'first' ? 'Escreva ao menos uma letra.' : nameProblem({ ...p.draft, [k]: s })) });
        if (v === null || v === p.draft[k]) return;
        commit(p, { [k]: v }, k);
        // Quem está escrevendo vai de linha em linha.
        if (k === 'first' && !p.draft.last) flow.panel.focusId('last'); else if (k === 'last' && !p.draft.nick) flow.panel.focusId('nick');
      },
    },
    adjust: (key, dir, p) => {
      const c = p.draft, o = optionById(key);
      if (key === 'number') { const [a, b] = NUMBERS, n = c.number ? c.number + dir : 10; commit(p, { number: n > b ? a : n < a ? b : n }, key, false); }
      else if (key === 'foot') commit(p, { foot: c.foot === 'L' ? 'R' : 'L' }, key, false);
      else if (key === 'height') { const [a, b] = heightRange(c); commit(p, { height: Math.round(clamp((c.height || (a + b) / 2) + dir * 0.01, a, b) * 100) / 100 }, key, false); }
      else if (o && o.type === 'slider') commit(p, { look: writeLook(c.look, o.path, Math.round(clamp(readLook(c.look, o.path) + dir * o.step, o.min, o.max) * 100) / 100) }, key, false);
      else if (o) { const n = o.values.length, i = o.values.findIndex((x) => x.value === readLook(c.look, o.path)); commit(p, { look: writeLook(c.look, o.path, o.values[(i + dir + n) % n].value) }, key, false); }
    },
    set: (key, k, p) => {
      const o = optionById(key);
      if (key === 'height') { const [a, b] = heightRange(p.draft); commit(p, { height: Math.round((a + (b - a) * k) * 100) / 100 }, key, false); }
      else if (o) commit(p, { look: writeLook(p.draft.look, o.path, Math.round((o.min + (o.max - o.min) * k) * 50) / 50) }, key, false);
    },
    extra: (p) => ({
      west: { label: 'Desfazer', off: dirty(p) ? null : 'Nada para desfazer ainda.', run: () => undo(p) },
      north: { label: RANDOM[p.tab] || `Sortear ${tabOf(p).label.toLowerCase()}`, run: () => randomize(p) },
      zoom: { label: viewOf(p, !p.near) === 'corpo' ? 'Afastar' : 'Aproximar', run: () => { p.near = !p.near; p.mag = 1; } },
    }),
    zoom: (v, p) => zoomBy(p, 1 - v * 0.02),
    // Prévia aberta: voltar a desfaz e devolve o foco ao que está escolhido.
    back: (p) => {
      const key = (p.at || '').split(':')[0];
      if (p.want && flow.panel.focusId(`${key}:${fixedValue(p.draft, key)}`)) return;
      if (p.want) { p.want = null; p.still = 1; return; }
      leave(p);
    },
    start: (p) => finish(p), startLabel: 'Registrar',
    music: 'meio',
    theme: (p) => teamById(p.draft.club),
    scene,
  });

  // Mouse fora da ficha: a prévia não fica presa na última opção por onde ele passou.
  const mine = (e) => flow.cur === NAME && !flow.modals.length && !(e.target.closest && e.target.closest('.ficha, .cracha, #comandos'));
  flow.root.addEventListener('pointermove', (e) => {
    const p = flow.params;
    if (!mine(e) || !p.want) return;
    const key = p.at.split(':')[0];
    if (!flow.panel.focusId(`${key}:${fixedValue(p.draft, key)}`)) p.want = null;
  });
  flow.root.addEventListener('wheel', (e) => { if (mine(e)) zoomBy(flow.params, e.deltaY < 0 ? 1.08 : 1 / 1.08); }, { passive: true });
}
