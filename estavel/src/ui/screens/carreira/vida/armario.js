// Guarda-roupa e loja de roupa são a mesma tela: uma parte do corpo por aba, as peças na grade
// e o boneco provando a que está em foco. Na loja, comprar já veste; em casa, veste e tira.
//
// Estado: p.parte (a aba), p.sel (a peça em foco; 'nada' é ficar sem), p.cor { peça: número da
// cor } e p.prova (o que o boneco está provando: espera o foco parar).
import { esc, nav, empty, button } from '../../../kit.js';
import { hex } from '../../../theme.js';
import { nameLines, temaDaHora } from '../../../palco.js';
import { PARTES } from '../../../../data/roupas.js';
import { miniatura } from '../../../arte/objetos.js';
import { me, money, narrow, upper } from '../pecas.js';
import { CARO, PARADO } from './loja.js';

const ABA = { cima: 'Camisas', baixo: 'Calças', pe: 'Tênis', cabeca: 'Bonés', rosto: 'Óculos', pescoco: 'Correntes', pulso: 'Relógios' };
const SEM = { cabeca: 'Sem boné', rosto: 'Sem óculos', pescoco: 'Sem corrente', pulso: 'Sem relógio' };
// De onde a câmera vê cada parte, e a pose que a mostra.
const VISTA = { cima: 'busto', baixo: 'corpo', pe: 'pes', cabeca: 'rosto', rosto: 'rosto', pescoco: 'busto', pulso: 'busto' };
const POSE = { cima: 'maos_cintura', baixo: 'maos_cintura', pulso: 'bracos_cruzados' };

export function registerArmario(flow, app, run) {
  const { K } = run;
  const vestida = (p) => p.ver.partes.find((x) => x.id === p.parte).now;
  const pecas = (p) => (p.loja ? K.shopView(run.c, 'roupa', p.parte).items : p.ver.partes.find((x) => x.id === p.parte).items.map((q) => ({ ...q, owned: true })));
  const corDe = (p, q) => { const v = vestida(p); return p.cor[q.id] ?? (v && v.id === q.id ? v.color : 0); };
  const noCorpo = (p, q) => { const v = vestida(p); return !!v && v.id === q.id && v.color === corDe(p, q); };
  const peca = (p) => p.lista.find((q) => q.id === p.sel) || null;
  const chave = (p) => (p.sel ? `${p.sel}:${peca(p) ? corDe(p, peca(p)) : 0}` : null);
  const provando = (p) => { const q = p.prova && p.prova !== 'nada:0' ? peca(p) : null; return p.prova ? { parte: p.parte, id: q ? q.id : null, color: q ? corDe(p, q) : 0 } : null; };

  function cabide(p, q) {
    const [, a, b] = q.cores[corDe(p, q)], v = vestida(p), usa = !!v && v.id === q.id, igual = noCorpo(p, q);
    return `<button type="button" class="cabide${usa ? ' vestido' : ''}"${nav({ id: `peca:${q.id}`, act: 'pega', off: q.owned || q.can ? null : q.why, ok: !q.owned ? 'Comprar' : igual && q.cores.length > 1 ? 'Outra cor' : 'Vestir', first: q.id === p.sel, data: { id: q.id } })}>
      ${miniatura('roupa', q.id, { tipo: q.tipo, cor: a, cor2: b, arte: q.arte })}<b>${esc(q.nome)}</b><small class="num">${usa ? 'No corpo' : q.owned ? 'Seu' : money(q.preco)}</small></button>`;
  }
  const nada = (p) => (p.loja || !SEM[p.parte] ? '' : `<button type="button" class="cabide cabide-nada${vestida(p) ? '' : ' vestido'}"${nav({ id: 'peca:nada', act: 'pega', ok: 'Tirar', first: p.sel === 'nada', data: { id: 'nada' } })}><i></i><b>${SEM[p.parte]}</b><small>${vestida(p) ? '' : 'Do jeito que está'}</small></button>`);

  function ficha(p) {
    const q = peca(p), v = vestida(p), antes = v ? K.shopView(run.c, 'roupa', p.parte).items.find((x) => x.id === v.id).estilo : 0;
    if (!q) return p.sel === 'nada' ? '<p class="fala">Também é um estilo.</p>' : '';
    const d = q.estilo - antes, cor = corDe(p, q);
    return `<div class="armario-dito"><h3>${esc(q.nome)}</h3><p class="aparte">${esc(q.desc)}</p></div>
      <div class="armario-lado"><p>Estilo <b class="num">${q.estilo}</b>${d ? ` <em class="${d > 0 ? 'sobe' : 'cai'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}</em>` : ''}</p>
      <div class="loja-cores"><span>Cor: <b>${esc(q.cores[cor][0])}</b></span>${q.cores.length > 1 ? q.cores.map(([nome, a, b], i) => `<button type="button" tabindex="-1" class="amostra${i === cor ? ' escolhida' : ''}" data-act="cor" data-i="${i}" aria-label="${esc(nome)}" style="--cor:${hex(a)};--cor2:${hex(b)}"></button>`).join('') : ''}</div></div>`;
  }
  function pinta(p, i) {
    const q = peca(p), v = vestida(p);
    p.cor[q.id] = i; p.parado = PARADO;
    // Trocar a cor do que já está no corpo vale na hora.
    if (v && v.id === q.id) { K.wear(run.c, p.parte, q.id, i); run.save(); }
    flow.refresh();
  }
  const outraCor = (p) => { const q = peca(p); pinta(p, (corDe(p, q) + 1) % q.cores.length); };

  async function pega(el, p) {
    const { id } = el.dataset, q = p.lista.find((x) => x.id === id);
    if (id === 'nada') { K.wear(run.c, p.parte, null); run.save(); flow.play('page'); flow.refresh(); return; }
    if (q.owned) {
      if (noCorpo(p, q)) { if (q.cores.length > 1) outraCor(p); else flow.toast('Já está no corpo.'); return; }
      const r = K.wear(run.c, p.parte, id, corDe(p, q));
      if (r.ok) { run.save(); flow.play('page'); } else flow.toast(r.message, { type: 'erro' });
    } else {
      if (q.cost >= CARO && !(await flow.confirm({ title: `${q.nome}?`, text: `Custa ${money(q.cost)} e você tem ${money(run.c.me.cash)}.`, ok: 'Comprar' }))) return;
      const r = K.buy(run.c, 'roupa', id, corDe(p, q));
      flow.toast(r.message, { type: r.ok ? 'ok' : 'erro' }); if (r.ok) { run.save(); flow.play('stamp'); }
    }
    flow.refresh();
  }

  const abre = (p) => { p.ver = K.closetView(run.c); p.lista = pecas(p); const v = vestida(p); p.sel = v && p.lista.some((q) => q.id === v.id) ? v.id : p.loja || !SEM[p.parte] ? (p.lista[0] || {}).id : 'nada'; p.prova = null; p.parado = 0; };

  run.screen('car-armario', {
    enter: (p) => { p.parte = p.parte || 'cima'; p.cor = p.cor || {}; abre(p); },
    tabs: (p) => ({ items: PARTES.map(([id]) => ({ id, label: ABA[id] })), current: p.parte }),
    tab: (id, p) => { p.parte = id; abre(p); },
    render: (p) => {
      p.ver = K.closetView(run.c, provando(p)); p.lista = pecas(p);
      const vazio = `${empty(`Nada de ${ABA[p.parte].toLowerCase()} ainda`, 'A Galeria Central resolve. O bolso é outra conversa.')}${button({ id: 'loja', act: 'loja', label: 'Ir à loja', strong: true, cls: 'botao-cheio', first: true })}`;
      return `<section class="tela tela-central tela-armario"><header class="car-topo"><!--abas--><p><b class="num">${money(run.c.me.cash)}</b></p></header>
        <article class="folha papel armario-folha"><header><h2>${p.loja ? 'Loja de roupa' : 'Guarda-roupa'}</h2><span>Estilo: <b>${esc(p.ver.estilo.label)}</b></span></header>
          ${p.lista.length || (!p.loja && SEM[p.parte] && vestida(p)) ? `<div class="cabides" data-group="pecas" data-scroll="pecas-${p.parte}">${nada(p)}${p.lista.map((q) => cabide(p, q)).join('')}</div><div class="armario-ficha">${ficha(p)}</div>` : vazio}</article></section>`;
    },
    focus: (id, p) => {
      const [tipo, qual] = id.split(':');
      if (tipo !== 'peca' || qual === p.sel) return;
      p.sel = qual; p.parado = 0;
      flow.box.querySelector('.armario-ficha').innerHTML = ficha(p);
    },
    tick: (dt, p) => {
      if (p.prova === chave(p) || (p.parado += dt) < PARADO || (flow.wipe && !flow.wipe.done)) return;
      p.prova = chave(p); p.ver = K.closetView(run.c, provando(p));
      flow.box.querySelector('.armario-folha > header span b').textContent = p.ver.estilo.label;
      flow.dress();
    },
    act: { pega, cor: (el, p) => pinta(p, Number(el.dataset.i)), loja: (_, p) => flow.replace('car-armario', { loja: true, parte: p.parte }) },
    extra: (p) => { const q = p.lista && peca(p); return q && q.cores.length > 1 && !(q.owned && noCorpo(p, q)) ? { north: { label: 'Outra cor', run: () => outraCor(p) } } : {}; },
    theme: (p) => (p.loja ? temaDaHora('tarde') : undefined),
    scene: (p) => {
      const eu = run.c.players[run.c.me.id], estreito = narrow(), look = { ...eu.look, outfit: 'rua', roupa: K.outfit(run.c, provando(p)) };
      // Em casa, o cartaz atrás diz o estilo de quem está na frente do espelho.
      const print = p.loja ? { kind: 'lugar', id: 'galeria', hora: 'tarde', paisagem: K.lifeView(run.c).paisagem } : { kind: 'letras', lines: nameLines(upper(p.ver.estilo.label), 2), box: estreito ? [0.03, 0.12, 0.47, 0.42] : [0.042, 0.13, 0.55, 0.5] };
      return { print, models: [me(run, { pose: POSE[p.parte] || 'espera', look })], view: VISTA[p.parte], side: estreito ? -0.27 : -0.2, up: p.parte === 'cabeca' ? 0.03 : -0.02, zoom: p.parte === 'cabeca' ? 0.74 : 0.92, cut: false }; // chapéu precisa de teto
    },
  });
}
