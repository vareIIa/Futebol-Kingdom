// As lojas da cidade: casa, carro, celular e os projetos do escritório. Casa e carro são o
// cartaz inteiro; o celular aparece ligado, na frente da galeria. A folha traz a lista e a
// ficha do item em foco. Com `meus`, é a garagem: só os carros dele.
//
// Estado: p.at (o item em foco), p.cor { carro: número da cor escolhida } e p.mostra (o item
// do cartaz: espera o foco parar, para o desenho não correr atrás da lista).
import { esc, nav, button, empty, item } from '../../../kit.js';
import { hex } from '../../../theme.js';
import { temaDaHora } from '../../../palco.js';
import { miniatura } from '../../../arte/objetos.js';
import { money, narrow } from '../pecas.js';
import { aparelho, vitrineDoFone } from './celular.js';
import { eu } from './elenco.js';

export const CARO = 1000;     // a partir daqui, pergunta antes de cobrar
export const PARADO = 0.09;   // s de foco parado até o cartaz (ou o boneco) acompanhar
const NOME = { casa: 'Chave Virada', carro: 'Assombro Motores', celular: 'Celulares', projeto: 'Projetos' };
// Todo anúncio escolhe a melhor hora para a foto.
const HORA = { boto: 'noite', lobisomem: 'noite', mula: 'tarde', boitata: 'tarde', quitinete: 'tarde', apartamento: 'noite', loft: 'tarde', cobertura: 'noite' };
const FUNDO = { celular: ['galeria', 'tarde'], projeto: ['escritorio', 'tarde'] };
const EM_USO = { casa: 'Mora aqui', carro: 'Em uso', celular: 'Em uso' };

export function registerLoja(flow, app, run) {
  const { K } = run;
  const cartaz = (p) => p.kind === 'casa' || p.kind === 'carro';
  const hora = (p) => (FUNDO[p.kind] ? FUNDO[p.kind][1] : HORA[p.mostra] || (p.mostra ? 'manha' : 'tarde'));

  // Tudo que se vende, no mesmo formato.
  function lista(p) {
    if (p.kind === 'projeto') return K.assetsView(run.c).map((a) => ({ id: a.id, nome: a.label, sub: a.effect, desc: a.desc, efeitos: [a.effect], preco: a.cost, cost: a.cost, owned: a.owned, off: a.owned ? 'Já é seu.' : a.afford ? null : `Faltam ${money(a.cost - run.c.me.cash)}.`, back: 0 }));
    return K.shopView(run.c, p.kind).items.filter((q) => !p.meus || q.owned)
      .map((q) => ({ ...q, sub: q.linha || q.bairro || q.effects[q.alcance > 1 ? 1 : 0], efeitos: q.effects, off: q.can ? null : q.why, rotulo: q.use ? EM_USO[p.kind] : q.owned ? 'Seu' : '' }));
  }
  const atual = (p) => p.lista.find((q) => q.id === p.at) || p.lista[0] || null;
  const corDe = (p, q) => p.cor[q.id] ?? q.color ?? 0;
  const valor = (q) => (q.tipo === 'clube' ? 'O clube paga' : q.tipo === 'familia' ? 'Da família' : q.rent ? `${money(q.mes)}` : money(q.preco));
  const porMes = (q) => (q.rent ? 'por mês' : q.mes ? `mais ${money(q.mes)} por mês` : '');
  const pinta = (p, q) => q.owned && q.cores && corDe(p, q) !== q.color;

  function linha(p, q) {
    const fig = p.kind === 'carro' ? miniatura('carro', q.id, { cor: corDe(p, q) }) : p.kind === 'casa' ? miniatura('casa', q.id) : '';
    const ok = !q.owned ? (q.rent ? 'Alugar' : 'Comprar') : pinta(p, q) ? 'Pintar' : p.kind === 'casa' ? 'Morar aqui' : 'Usar';
    const fim = q.rotulo || q.owned ? `<em class="selo-on">${esc(q.rotulo || 'Seu')}</em>` : `<span class="num">${valor(q)}</span>${q.rent ? '<small>por mês</small>' : ''}`;
    return item({ id: `item:${q.id}`, act: q.use && !pinta(p, q) ? null : 'fecha', adj: q.cores ? 'cor' : null, muda: 'Outra cor', off: q.off, ok, first: q.id === p.at, data: { id: q.id }, media: fig, title: q.nome, sub: q.sub, end: fim });
  }
  const cores = (p, q) => (q.cores ? `<div class="loja-cores"><span>Cor: <b>${esc(q.cores[corDe(p, q)][0])}</b></span>${q.cores.map(([nome, a, b], i) => `<button type="button" tabindex="-1" class="amostra${i === corDe(p, q) ? ' escolhida' : ''}" data-act="cor" data-i="${i}" aria-label="${esc(nome)}" style="--cor:${hex(a)};--cor2:${hex(b)}"></button>`).join('')}${pinta(p, q) ? `<small>Pintura: ${money(K.paintCost(q.id))}</small>` : ''}</div>` : '');
  const ficha = (p, q) => `<div class="loja-placa${cartaz(p) ? ' papel' : ''}"><div>${cartaz(p) ? `<small>${esc(q.sub)}</small>` : ''}<h1>${esc(q.nome)}</h1></div><p><b class="num">${valor(q)}</b>${porMes(q) ? `<span>${porMes(q)}</span>` : ''}</p></div>
    <p class="fala">${esc(q.desc)}</p>${cores(p, q)}<ul class="ganhos">${q.efeitos.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>${q.off && !q.use && !q.owned ? `<p class="aparte">${esc(q.off)}</p>` : ''}`;
  const fone = (q) => aparelho(q, vitrineDoFone(q), { hora: '14:36', cls: 'fone-loja' });

  async function fecha(el, p) {
    const q = p.lista.find((x) => x.id === el.dataset.id), cor = corDe(p, q);
    if (pinta(p, q)) { if (!(await flow.confirm({ title: `Pintar o ${q.nome}?`, text: `${q.cores[cor][0]}, por ${money(K.paintCost(q.id))}. Você tem ${money(run.c.me.cash)}.`, ok: 'Pintar' }))) return; }
    else if (!q.owned && q.cost >= CARO && !(await flow.confirm({ title: `${q.nome}?`, text: `Custa ${money(q.cost)}${q.rent ? ' por mês' : porMes(q) ? `, ${porMes(q)}` : ''}. Você tem ${money(run.c.me.cash)}.`, ok: q.rent ? 'Alugar' : 'Comprar' }))) return;
    dito(q.owned ? K.use(run.c, p.kind, q.id, q.cores ? cor : null) : p.kind === 'projeto' ? K.buyAsset(run.c, q.id) : K.buy(run.c, p.kind, q.id, cor));
  }
  async function vende(p, q) {
    if (await flow.confirm({ title: `Vender: ${q.nome}?`, text: `Você recebe ${money(q.back)} na hora.`, ok: 'Vender', danger: true })) dito(K.sell(run.c, p.kind, q.id));
  }
  function dito(r) {
    flow.toast(r.message, { type: r.ok ? 'ok' : 'erro' });
    if (r.ok) { flow.play('stamp'); run.save(); }
    flow.refresh();
  }

  run.screen('car-loja', {
    enter: (p) => { p.cor = p.cor || {}; p.parado = 0; p.lista = lista(p); p.at = p.at || (p.lista.find((q) => q.use) || p.lista[0] || {}).id; p.mostra = p.at; },
    render: (p) => {
      p.lista = lista(p);
      const q = atual(p); if (q) p.at = q.id;
      const corpo = q ? `<div class="loja-lista" data-group="lista" data-scroll="lista">${p.lista.map((x) => linha(p, x)).join('')}</div><div class="loja-ficha">${ficha(p, q)}</div>`
        : `${empty('Garagem vazia', 'Por enquanto, só uma goteira e um pneu que ninguém sabe de quem é.')}${button({ id: 'patio', act: 'patio', label: 'Ver os carros', strong: true, cls: 'botao-cheio', first: true })}`;
      return `<section class="tela tela-loja ${cartaz(p) ? 'loja-cartaz' : 'loja-balcao'}">${p.kind === 'celular' ? `<div class="loja-fone">${fone(q)}</div>` : ''}
        <article class="folha papel loja-folha"><header><h2>${p.meus ? 'Garagem' : NOME[p.kind]}</h2><span class="num">${money(run.c.me.cash)}</span></header>${corpo}</article></section>`;
    },
    focus: (id, p) => {
      const [tipo, qual] = id.split(':');
      if (tipo !== 'item' || qual === p.at) return;
      p.at = qual; p.parado = 0;
      const q = atual(p), f = flow.box.querySelector('.loja-fone');
      flow.box.querySelector('.loja-ficha').innerHTML = ficha(p, q);
      if (f) f.innerHTML = fone(q);
    },
    adjust: (_, dir, p) => { const q = atual(p), n = q.cores.length; p.cor[q.id] = (corDe(p, q) + dir + n) % n; p.mostra = p.at; flow.dress(); },
    tick: (dt, p) => { if (p.mostra !== p.at && (p.parado += dt) > PARADO && (!flow.wipe || flow.wipe.done)) { p.mostra = p.at; flow.dress(); } },
    act: {
      fecha,
      cor: (el, p) => { p.cor[p.at] = Number(el.dataset.i); p.mostra = p.at; flow.refresh(); },
      patio: () => flow.replace('car-loja', { kind: 'carro' }),
    },
    extra: (p) => { const q = p.lista && atual(p); return q && q.owned && q.back > 0 ? { west: { label: 'Vender', run: () => vende(p, q) } } : {}; },
    theme: (p) => temaDaHora(hora(p)),
    scene: (p) => {
      const q = p.lista.find((x) => x.id === p.mostra) || null, { paisagem } = K.lifeView(run.c);
      if (cartaz(p)) return { print: q ? { kind: 'vitrine', tipo: p.kind, id: q.id, cor: p.kind === 'carro' ? corDe(p, q) : 0, hora: hora(p), paisagem } : { kind: 'lugar', id: 'patio', hora: 'tarde', paisagem } };
      const print = { kind: 'lugar', id: FUNDO[p.kind][0], hora: hora(p), paisagem };
      return p.kind === 'projeto' ? { print, models: [eu(run, { pose: 'maos_cintura' })], view: 'corpo', side: narrow() ? -0.27 : -0.22, up: -0.03, zoom: 0.95 } : { print };
    },
  });
}
