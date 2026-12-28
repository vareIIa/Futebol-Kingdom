// O mural da semana: seis cartazes no muro da padaria, três turnos para encher e, na folha ao
// lado, a conta de cada escolha antes de ela ser feita. Aqui se decide a fase inteira.
//
// Estado: p.s (K.now), p.foco (o cartaz da folha) e p.dica (primeira vez no mural).
import { esc, nav, button, crest, dialog } from '../../../kit.js';
import { themeOfInks, themeVars } from '../../../theme.js';
import { HORAS } from '../../../arte/traco.js';
import { teamOf, money } from '../pecas.js';
import { caderno, fama, medidas, nivel, pintaTelas, tela, tintas } from './pecas.js';
import { comVotos } from '../dupla/pecas.js';

// O desenho e o quanto cada cartaz ficou torto na parede.
const DESENHO = { futsal: 'ginasio', varzea: 'terrao', copa: 'taca', pelada: 'rua', treino: 'portao', bico: 'entrega' };
const GIRO = { futsal: -1.2, varzea: 0.7, copa: -0.6, pelada: 1.1, treino: -0.8, bico: 0.9 };
const MENOR = new Set(['pelada', 'treino', 'bico']); // a fileira de baixo
const ENSINA = 1.7; // quanto o treino soma no grupo escolhido
const sinal = (v) => (v ? `+${v}` : '–');
const lista = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0] || '');

export function registerMural(flow, app, run) {
  const { K } = run;
  let ultimo = 'futsal'; // o cartaz em que ele parou na semana passada
  const atual = (p) => p.s.cartazes.find((q) => q.id === p.foco);
  const relê = (p) => { p.s = run.s = K.now(run.c); };
  const diz = (r) => { if (!r.ok) flow.toast(r.message, { type: 'info' }); return r.ok; };

  // ---------- a parede ----------

  function cartaz(p, q) {
    const nela = q.marcados.map((t) => p.s.turnos[t].nome), topo = q.jogo || q.foco ? q.onde : 'Entrega da feira', paga = q.paga[0] + q.paga[1];
    return `<button type="button" class="lambe-lambe${q.aberto ? '' : ' fechado'}" style="${themeVars(tintas(q))};--giro:${GIRO[q.id]}deg"${nav({ id: `c:${q.id}`, act: 'cola', ok: nela.length && q.vaga == null ? 'Tirar da semana' : 'Marcar na semana', first: p.foco === q.id, data: { k: q.id } })}>
      <span class="lambe-topo"><span>${esc(topo)}</span><span>${esc(q.quando)}</span></span>
      ${q.linhas.map((l) => `<span class="caber" data-fit="${q.linhas.length > 1 ? 4.4 : MENOR.has(q.id) ? 5.6 : 7.4}">${esc(l)}</span>`).join('')}${tela(DESENHO[q.id], q.hora)}
      <span class="lambe-pe"><span>${esc(q.why || lista(q.ganha.slice(0, 2).map((g) => g.nome)) || (q.foco ? 'Você escolhe o treino' : 'Dinheiro na mão'))}</span><b>${paga && q.aberto ? `${q.paga[1] ? 'até ' : ''}${money(paga)}` : ''}</b></span>
      ${nela.length ? `<span class="lambe-marca">${esc(lista(nela))}</span>` : ''}${q.olho != null && q.pede ? '<span class="selo">Tem olheiro</span>' : ''}</button>`;
  }
  function turno(q, livre) {
    const corpo = (nome, pe) => `<span><small>${esc(q.hora ? `${q.nome}, ${q.hora}` : q.nome)}</small><small class="num${q.chega < 45 ? ' cai' : ''}"><i>fôlego </i>${q.chega}%</small></span><span><b>${esc(nome)}</b>${q.olho ? '<em class="selo-olho">olheiro</em>' : ''}</span><span class="turno-pe">${esc(pe).replace(/^contra /, '<i>contra </i>')}</span>`;
    return q.k ? `<button type="button" class="turno papel"${nav({ id: `t:${q.t}`, act: 'tira', ok: 'Tirar', data: { t: q.t } })}>${corpo(q.titulo, q.onde)}</button>`
      : `<button type="button" class="turno papel vago"${nav({ id: `t:${q.t}`, act: 'tira', off: 'Dia livre é descanso. Escolha um cartaz para ele.' })}>${corpo('Livre', `Descanso, +${livre}`)}</button>`;
  }

  // ---------- a folha ----------

  const conta = (q) => [['Experiência', sinal(q.xp)], ['Paga', q.paga[0] ? money(q.paga[0]) : '–'], ['Se ganhar', q.paga[1] ? `+${money(q.paga[1])}` : '–'], ['Fama', sinal(q.fama)], ['Cansa', q.cansa]];
  // O caminho até a taça: quem já caiu, quem é o próximo.
  const chave = (s) => `<ol class="rua-chave">${s.chave.map((x, i) => `<li class="${s.copa < 0 ? 'fora' : i < s.copa ? 'passou' : i === s.copa ? 'vez' : ''}">${crest(teamOf(x.id), 34)}<span><small>${esc(x.fase)}</small><b>${esc(teamOf(x.id).short)}</b></span></li>`).join('')}</ol>`;
  // O que pesa na decisão, do mais importante ao menos: cabem dois.
  function avisos(p, q) {
    const { s } = p, L = [];
    if (q.why && q.id === 'copa' && s.copa === 0) L.push(`<p class="alerta"><b>Convite com ${q.abre || 40} de fama.</b> Você tem ${s.fama}.</p>`);
    if (q.pede) L.push(`<p class="alerta"><b>Olheiro ${esc(s.turnos[q.olho].nome.toLowerCase())}.</b> Ele quer ${esc(q.pede.diz)}: ${esc(q.pede.meta[0].toLowerCase() + q.pede.meta.slice(1))}.</p>`);
    if (q.semPar) L.push(`<p class="dica-nova"><b>Falta o calçado: ${esc(q.semPar.nome.toLowerCase())}, ${money(q.semPar.preco)}.</b> ${esc(q.semPar.efeito)}.</p>`);
    if (q.banco) L.push(`<p class="dica-nova"><b>Começa no banco.</b> Com ${q.banco} de fama, vira titular.</p>`);
    return L.slice(0, 2).join('');
  }
  function sobre(p) {
    const q = atual(p);
    return `<header><h2>${esc(q.nome)}</h2><span>${esc(q.quando)}<br>${esc(q.onde)}</span></header>
      ${q.id === 'copa' && q.aberto ? chave(p.s) : `<p class="mural-desc">${esc(q.desc)}</p>`}
      <dl class="conta">${conta(q).map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${v}</dd></div>`).join('')}</dl>${avisos(p, q)}`;
  }
  const setas = (p) => { const q = atual(p); return q.foco ? { [p.treino || p.s.grupoSugerido]: ENSINA } : Object.fromEntries(q.ganha.map((g) => [g.id, g.v])); };
  function folha(p) {
    const { s } = p, casa = teamOf(s.coracao), cheios = s.turnos.filter((q) => q.k).length;
    return `<aside class="folha papel mural-folha"><div class="mural-sobre" data-parte="sobre">${sobre(p)}</div>
      <h3 class="secao">Você <span>Geral ${s.ovr} · fôlego ${s.folego}%</span></h3>${nivel(s)}${fama(s)}<div data-parte="medidas">${medidas(s, setas(p))}</div>
      <div class="mural-dono">${crest(casa, 48)}<div><h3 class="secao">Caderno do olheiro <span>${s.volta ? `Ele volta na semana ${s.volta}` : `${s.notas.length} de 3`}</span></h3><p>Ele trabalha para: <b>${esc(casa.name)}</b></p></div></div>
      ${caderno(s)}${p.dica ? '<p class="dica-nova">Marque até três cartazes e jogue a semana. O que você joga é o que você vira. Três anotações nesse caderno levam ao teste no clube.</p>' : ''}
      <div class="mural-acoes" data-group="acoes" data-geo>${comVotos(run, 'toca', button({ id: 'toca', act: 'toca', label: cheios ? 'Jogar a semana' : 'Descansar a semana', sub: cheios === 3 ? 'Os três turnos cheios' : `${3 - cheios} ${cheios === 2 ? 'turno' : 'turnos'} de descanso`, strong: true, ok: 'Jogar', cls: 'botao-cheio' }))}
        ${comVotos(run, 'resolve', button({ id: 'resolve', act: 'resolve', label: 'Só o resultado', small: true, off: cheios ? null : 'Marque alguma coisa antes.', ok: 'Resolver' }))}${button({ id: 'feira', act: 'feira', label: 'Feira', small: true, ok: 'Abrir' })}${comVotos(run, 'larga', button({ id: 'peneira', act: 'peneira', label: 'Ir à peneira', small: true, ok: 'Ir' }))}</div></aside>`;
  }

  // ---------- o que se faz ----------

  // O treino pergunta o quê: o grupo que mais pesa na posição dele já vem em foco.
  const pergunta = (p) => flow.modal({
    render: () => dialog({ title: 'O que treinar?', text: 'Dois atributos do grupo sobem. Seu Nonato só olha.', body: `<div class="treino-grupos" data-group="grupos" data-geo>${p.s.grupos.map((g) => button({ id: `g:${g.id}`, act: 'pega', label: g.nome, sub: `${Math.round(g.value)}${g.id === p.s.grupoSugerido ? ', o que mais pesa' : ''}`, first: g.id === (p.treino || p.s.grupoSugerido), ok: 'Treinar', data: { g: g.id } })).join('')}</div>` }),
    act: { pega: (el) => flow.done(el.dataset.g) }, back: () => flow.done(null),
  }, {});
  async function cola(el, p) {
    const q = p.s.cartazes.find((x) => x.id === el.dataset.k), dias = q.dias;
    // Apertar de novo num cartaz que já ocupa os dias dele tira da semana.
    if (q.aberto && q.vaga == null && q.marcados.length) { for (const t of q.marcados) K.marcaNoMural(run.c, null, { t }); pronto(p); return; }
    let foco = null;
    if (q.foco && q.vaga != null) { foco = await pergunta(p); if (!foco) return; p.treino = foco; }
    // Cartaz de um dia só entra no lugar do que estava ali.
    const troca = q.aberto && q.vaga == null && dias.length === 1 ? p.s.turnos[dias[0]] : null;
    if (!diz(K.marcaNoMural(run.c, q.id, { t: troca ? dias[0] : null, foco }))) return;
    if (troca) flow.toast(`${q.nome} no lugar de ${troca.titulo.toLowerCase()}, ${troca.nome.toLowerCase()}.`, { type: 'info' });
    pronto(p);
  }
  function pronto(p) { run.save(); relê(p); flow.refresh(); }
  function anda(p, r) { p.dica = false; if (diz(r)) run.step(); }
  async function peneira() {
    if (await flow.confirm({ title: 'Largar o mural?', text: 'A peneira aberta do Bairro Novo é segunda-feira. Quem vai não volta para o mural.', ok: 'Ir à peneira', cancel: 'Ficar' })) { K.largaMural(run.c); run.step(); }
  }
  const marcado = (p) => p.s.turnos.some((q) => q.k);
  function limpa(p) { for (const q of p.s.turnos) if (q.k) K.marcaNoMural(run.c, null, { t: q.t }); pronto(p); }
  // Em dupla o plano é um só: o que o outro mudou na parede aparece, e é dito.
  function releia(p, antes) {
    for (const [i, q] of p.s.turnos.entries()) if (antes.turnos[i].k !== q.k) flow.toast(q.k ? `${run.dupla.nome} marcou ${q.titulo.toLowerCase()} ${q.nome.toLowerCase()}.` : `${run.dupla.nome} deixou ${q.nome.toLowerCase()} livre.`, { type: 'info' });
  }

  run.stop('mural', 'car-mural', {
    chama: true,
    music: 'meio', releia,
    enter: (p) => { relê(p); p.foco = p.foco || ultimo; p.dica = p.dica ?? run.firstTime('mural'); },
    render: (p) => `<section class="tela tela-mural"><div class="mural-muro">${tela('muro', 'tarde')}<div class="mural-cola">
      <header class="mural-topo"><p class="tira papel"><b>Semana ${p.s.semana} de ${p.s.semanas}</b> Bairro Novo, muro da padaria</p><p class="tira papel"><b class="num">${money(p.s.cash)}</b></p><span>É proibido colar cartaz</span></header>
      <div class="cartazes" data-group="cartazes" data-geo>${p.s.cartazes.map((q) => cartaz(p, q)).join('')}</div>
      <div class="turnos" data-group="turnos" data-geo>${p.s.turnos.map((q) => turno(q, p.s.livre)).join('')}</div></div></div>${folha(p)}</section>`,
    mount: (p, el) => pintaTelas(el),
    // A folha acompanha o foco sem redesenhar a parede.
    focus: (id, p) => {
      const [tipo, k] = id.split(':'); if (tipo !== 'c' || k === p.foco) return;
      p.foco = ultimo = k;
      for (const [parte, html] of [['sobre', sobre(p)], ['medidas', medidas(p.s, setas(p))]]) { const el = flow.box.querySelector(`[data-parte="${parte}"]`); if (el) el.innerHTML = html; }
    },
    act: {
      cola, tira: (el, p) => { K.marcaNoMural(run.c, null, { t: Number(el.dataset.t) }); pronto(p); },
      toca: (_, p) => anda(p, K.tocaSemana(run.c)), resolve: (_, p) => anda(p, K.resolveSemana(run.c)), feira: () => flow.go('car-feira'), peneira,
    },
    sons: { cola: 'stamp', tira: 'page' },
    start: (p) => anda(p, K.tocaSemana(run.c)), startLabel: 'Jogar a semana', backLabel: 'Salvar e sair',
    extra: (p) => ({
      west: marcado(p) ? { label: 'Limpar a semana', run: () => limpa(p) } : { label: 'Sugestão', run: () => { K.sugereNoMural(run.c); pronto(p); } },
      north: { label: 'Feira', run: () => flow.go('car-feira') },
    }),
    theme: () => themeOfInks('rua', HORAS.tarde.ceu),
  }, 'player');
}
