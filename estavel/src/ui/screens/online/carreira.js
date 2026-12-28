// A mesa da carreira em dupla (docs/multiplayer.md, seção 8): os dois personagens atrás, a ficha de
// inscrição de cada um na mesa e, no meio, a folha que vale para os dois. Cada um assina a sua.
// Assinadas as duas, elas se juntam, o carimbo cai na emenda e a contagem leva à carreira.
//
// Quem decide e o que viaja está em sessao.js; o que é válido, em regras.js. `liga`, `placa` e o
// resto que vem de fora são de sala.js, a mesma peça para todas as telas da sala.
import { button, selector, carteirinha, crest, stamp, esc } from '../../kit.js';
import { Signing, between } from '../../assinar.js';
import { optionOf, step } from '../../setup.js';
import { teamById } from '../../../data/teams.js';
import { coracao } from '../../../data/clubes.js';
import { listCraques, lastCraque, craqueById, shirtName, fullName, positionOf, styleOf, isFull } from '../../../data/craques.js';
import { listSaves } from '../../../career/index.js';
import { openCreator } from '../craque/index.js';
import { meters, footName } from '../craque/carta.js';
import { linhaCoracao, openCoracao } from '../clube/index.js';
import { teamOf, longName } from '../carreira/pecas.js';
import { FECHO } from './sessao.js';
import { guardadaDe, podeAssinar, trazPersonagem } from './regras.js';
import { copiaConvite } from './painel.js';
import { dupla, boneco, temaDoLugar } from './fundo.js';
import { COMECO, NOVA, quando, lista } from './textos.js';
import { VULTO } from './pecas.js';

const SIGN = [0.15, 1.05], HIT = 1.35, FIM = 1.75; // s: assinatura, carimbo, tranco no fim
const FESTA = 2.4;                                 // s que o boneco comemora a assinatura
const FORA = 0.306;                                 // onde cada um fica: atrás da sua ficha
const sobe = () => (window.innerWidth / window.innerHeight < 1.5 ? 0.11 : 0.07); // a mesa cobre metade da tela; na quadrada, mais (online.css)
const VALORES = { comeco: COMECO, difficulty: optionOf('difficulty').values, duration: optionOf('duration').values };
// Caneta em pé, com a ponta embaixo no meio: a tampa é da cor de quem assina.
const CANETA = (i) => `<svg class="on-caneta on-caneta-${i}" data-caneta="${i}" viewBox="-14 -170 28 172" aria-hidden="true"><path d="M0 0 L-6 -20 H6 Z" fill="var(--papel)" stroke="var(--tinta)" stroke-width="3.4" stroke-linejoin="round"/><path d="M0 0 L-2.4 -8 H2.4 Z" fill="var(--tinta)"/><rect x="-8" y="-96" width="16" height="77" fill="var(--papel-2)" stroke="var(--tinta)" stroke-width="3.4"/><path d="M-9 -166 H9 V-94 H-9 Z" fill="var(--p${i})" stroke="var(--tinta)" stroke-width="3.4" stroke-linejoin="round"/><path d="M9 -160 h5 v44" fill="none" stroke="var(--tinta)" stroke-width="3.4"/></svg>`;

// As carreiras em dupla desta máquina, da última salva para a mais antiga, como a sessão as conta.
// chama: { id, slot }, a carreira de um que esta sala abriu para outra pessoa. Enquanto a dupla não
// nasce, ela vem na frente; depois, a dupla guardada tem o mesmo id e toma o lugar dela.
export const minhasGuardadas = (chama = null) => {
  const L = listSaves(), duplas = L.filter((s) => s.dupla).sort((a, b) => b.savedAt - a.savedAt).map(resumo);
  return chama && !duplas.some((g) => g.id === chama.id) ? [{ ...resumo({ ...L[chama.slot - 1], id: chama.id, n: 0, eu: 0, ele: {} }), chama: true, slot: chama.slot }, ...duplas] : duplas;
};
const resumo = (s) => {
  const gente = s.eu ? [s.ele, s] : [s, s.ele], de = (k) => gente.map((x) => x[k]);
  return { id: s.id, n: s.n, eu: s.eu, nomes: de('name'), looks: de('look'), pos: de('pos'), numeros: de('number'), pes: de('foot'), alturas: de('height'), clubId: s.clubId, clubName: s.clubName, ano: s.year, semana: s.week, onde: s.weekLabel, parou: !!s.over };
};

export function registerMesa(flow, app, { topo, placa, baloes, falas, queda, conversa, pergunta, liga, passo, painel, abas, trocaAba, mudaTime, muda, acabou }) {
  const fechou = (S) => S.conta > 0 || S.fase === 'mundo';
  const lugarDaMesa = (S) => { const G = guardadaDe(S); return G ? (G.clubId ? ['estadio', 'night'] : ['rua', 'noite']) : S.carreira.comeco === 'rua' ? ['rua', 'tarde'] : ['terrao', 'manha']; };
  const meus = () => listCraques().filter((c) => c.kind !== 'tecnico');

  // ---------- as fichas ----------

  // Quem está inscrito no lugar i: o personagem da carreira guardada ou o que a pessoa trouxe.
  function inscrito(S, i) {
    const G = guardadaDe(S), c = S.gente[i] && S.gente[i].craque, colete = teamOf('coletes').kit;
    if (!trazPersonagem(S, i)) { const k = G.pessoa[i], T = teamById(G.clubId); return { nome: G.nomes[k], assina: G.nomes[k], look: G.looks[k], number: G.numeros[k], height: G.alturas[k], foot: G.pes[k], kit: T ? T.kit : colete, dados: [['Posição', (positionOf(G.pos[k]) || {}).label || ''], ['Pé', footName(G.pes[k])], ['Clube', G.clubName || 'Sem clube'], ['Altura', meters(G.alturas[k])]] }; }
    if (!c) return null;
    const estilo = styleOf(c.pos, c.style);
    return { nome: shirtName(c), assina: fullName(c) || shirtName(c), look: c.look, number: c.number, kit: colete, dados: [['Posição', positionOf(c.pos).label], ['Pé', footName(c.foot)], ['Estilo', estilo ? estilo.label : ''], ['Altura', meters(c.height)]] };
  }
  const inscricao = (p, i) => {
    const { S } = p.ses, x = inscrito(S, i), assinou = !!(S.gente[i] && S.gente[i].pronto);
    return `<div class="on-insc on-insc-${i}${x ? '' : ' on-branca'}${trazPersonagem(S, i) ? '' : ' on-inscrito'}" data-insc="${i}">${carteirinha(x
      ? { player: { look: x.look, number: x.number, kit: x.kit }, title: 'Jogador', name: x.nome, cls: longName(x.nome), number: x.number, w: 31, sign: assinou ? x.assina : false, seal: assinou ? { center: 'INSCRITO' } : null, fields: x.dados }
      : { title: 'Jogador', w: 31, record: '', sign: false, fields: [['Posição', ''], ['Pé', ''], ['Estilo', ''], ['Altura', '']] })}</div>`;
  };

  // ---------- a folha do meio ----------

  function folha(p) {
    const { S, eu } = p.ses, C = S.carreira, G = guardadaDe(S), g = S.gente[eu], outro = S.gente[1 - eu], gente = meus(), ids = ['nova', ...C.guardadas.map((x) => x.id)];
    const linha = (id, label) => { const L = VALORES[id], i = Math.max(0, L.findIndex(([v]) => v === C[id])); return selector({ id, label, value: L[i][1], desc: L[i][2], at: i, count: L.length }); };
    const quem = gente.length > 1 && g.craque ? selector({ id: 'quem', label: 'Quem joga', value: shirtName(g.craque), desc: 'O personagem que vai assinar com você.', at: gente.findIndex((c) => c.id === g.craque.id), count: gente.length }) : '';
    const corpo = G ? `${guardada(p, G)}${trazPersonagem(S, eu) ? quem : ''}` : `${quem}${linha('comeco', 'Começo')}${linhaCoracao({ desc: C.comeco === 'rua' ? 'O olheiro trabalha para ele. Sem escolher, sai no sorteio.' : 'Quando ele fizer proposta, ela aparece marcada na mesa.' })}${linha('difficulty', 'Dificuldade')}${linha('duration', 'Duração da partida')}`;
    const falta = !outro ? 'Falta alguém entrar' : outro.pronto ? '' : `Falta ${outro.nome}`;
    const botao = !podeAssinar(S, eu) ? { id: 'cria', act: 'cria', label: 'Criar o meu personagem', sub: 'Sem ele não dá para assinar', strong: true, first: true, ok: 'Criar' }
      : g.pronto ? { id: 'assina', act: 'assina', label: 'Apagar a assinatura', sub: falta, ok: 'Apagar' } : { id: 'assina', act: 'assina', label: G ? 'Assinar e continuar' : NOVA[C.comeco][1], strong: true, ok: 'Assinar' };
    return `<article class="on-dupla papel"><header><h2>Ficha da dupla</h2><span>${esc(G ? G.clubName || 'Bairro Novo' : NOVA[C.comeco][0])}</span></header><div data-group="dupla">
      ${ids.length > 1 ? selector({ id: 'qual', label: 'Carreira', value: !G ? 'Nova' : G.chama ? `A de ${G.nomes[0]}` : lista(G.nomes), desc: G ? '' : 'Os dois começam juntos, do zero.', at: ids.indexOf(C.qual), count: ids.length }) : ''}${corpo}
      ${G ? '' : '<p class="descricao" data-describe></p>'}${button(botao)}</div></article>`;
  }
  function guardada(p, G) {
    const { S } = p.ses, T = teamById(G.clubId), quem = G.tem.indexOf(true), outro = S.gente[1 - quem];
    if (G.chama) return `${capa(G, T)}<p class="on-nota">${esc(outro ? `${outro.nome} chega ${G.clubId ? 'com contrato no mesmo clube' : 'ao mesmo mural'}, e a carreira passa a ser dos dois.` : `Mande o código: quem entrar chega ${G.clubId ? 'com contrato no mesmo clube' : 'ao mesmo mural'}.`)} A original fica guardada.</p>`;
    const nota = G.tem[0] && G.tem[1] ? 'Os dois têm esta carreira guardada.' : outro ? `Só ${S.gente[quem].nome} tem esta carreira guardada. ${outro.nome} recebe tudo ao entrar.` : `Mande o código para ${G.nomes[G.pessoa[1 - quem]]}: a carreira só anda com os dois.`;
    return `${capa(G, T)}<p class="on-nota">${esc(nota)}</p>`;
  }
  const capa = (G, T) => `<div class="on-guardada">${T ? crest(T, 74) : ''}<div><span class="on-cabe"><b class="caber" data-fit="3.2" data-fit-max="3.2">${esc(G.clubName || 'Bairro Novo')}</b></span><p>${esc(quando(G))}</p></div></div>`;

  // ---------- as assinaturas ----------

  // Uma caneta para cada ficha assinada. Quem já tinha assinado quando a tela abriu não assina de novo.
  function canetas(p, el) {
    const { S, eu } = p.ses;
    for (const i of [0, 1]) {
      const assinou = !!(S.gente[i] && S.gente[i].pronto);
      if (!assinou) { if (p.tinta[i]) p.tinta[i].papel.rest(); p.tinta[i] = null; p.festa[i] = 0; continue; }
      if (!p.tinta[i]) {
        const papel = new Signing({ sign: SIGN, hit: HIT, flow, shake: [flow.box], onHit: () => { if (i === eu) app.input.rumble(180, 0.9, 0.4); p.festa[i] = FESTA; flow.dress(); } });
        p.tinta[i] = { papel, t: p.aberta ? 0 : FIM };
        if (!p.aberta) { papel.t = FIM; papel.done = true; }
      }
      p.tinta[i].papel.bind(el.querySelector(`[data-insc="${i}"]`));
    }
    p.aberta = true;
  }
  function assinando(p, dt) {
    for (const i of [0, 1]) {
      const a = p.tinta[i], c = flow.box.querySelector(`[data-caneta="${i}"]`);
      if (a && a.t < FIM) a.papel.at(a.t = Math.min(FIM, a.t + Math.min(dt, 0.05)));
      if (!c) continue;
      const s = a ? between(a.t, SIGN) : 1, risco = s < 1 && a.papel.pen.find((x) => s <= x.k[1]); // antes do risco, voa até ele
      c.classList.toggle('voa', !!risco && !s); c.classList.toggle('escreve', !!risco && s > 0);
      if (risco) {
        const q = risco.n.getPointAtLength(risco.len * between(s, risco.k)).matrixTransform(risco.n.getScreenCTM()), m = c.parentNode.getBoundingClientRect();
        c.style.transform = `translate(${(q.x - m.left).toFixed(1)}px, ${(q.y - m.top).toFixed(1)}px) rotate(${(34 + Math.sin(s * 40) * 3).toFixed(1)}deg)`;
      } else if (c.style.transform) c.style.transform = '';
    }
    let muda = false;
    for (const i of [0, 1]) if (p.festa[i] > 0 && (p.festa[i] -= dt) <= 0) muda = true;
    if (muda) flow.dress();
  }

  // Assinadas as duas: as fichas se juntam, o carimbo cai nas duas de uma vez e a contagem corre.
  const EMENDA = ['', 'junta', 'junta bate'];
  function fecho(p, dt) {
    const { S } = p.ses, m = flow.box.querySelector('[data-mesa]');
    if (S.fase === 'mundo' || !m) return;
    if (!S.conta) { p.fecho = null; return; }
    const f = (p.fecho ||= { t: 0, passo: 0, n: FECHO.conta + 1 });
    f.t += dt;
    const passo = f.t < FECHO.junta ? 0 : f.t < FECHO.bate ? 1 : 2;
    if (passo !== f.passo) {
      f.passo = passo; m.className = `on-mesa ${EMENDA[passo]}`;
      if (passo === 1) flow.play('change', 1);
      else { flow.play('stamp'); app.input.rumble(220, 1, 0.6); p.festa = [9, 9]; flow.dress(); }
    }
    const n = passo < 2 ? f.n : Math.max(0, Math.ceil(FECHO.conta - (f.t - FECHO.bate))), e = m.querySelector('[data-conta]');
    if (n === f.n) return;
    f.n = n; flow.play(n ? 'tab' : 'match');
    if (e) { e.textContent = n || 'Já!'; e.classList.remove('bate'); void e.offsetWidth; e.classList.add('bate'); }
  }

  // ---------- criar e voltar ----------

  // Sai da mesa sem sair da sala. Na volta, enter() vê o que mudou enquanto isso.
  const sai = (p, motivo) => { p.longe = motivo; p.ses.pede('longe', motivo); };
  function cria(p) {
    if (isFull()) { flow.toast('Seu álbum está cheio. Apague um craque em "Meu craque" para criar outro.', { type: 'erro', seconds: 5 }); return; }
    const volta = () => flow.reset('sala-mesa', p, ['main', p.casa]);
    sai(p, 'personagem');
    openCreator(flow, { club: p.ses.meu.time, onDone: (c) => { mudaTime(p, { craque: c }); volta(); }, onCancel: volta });
  }

  // ---------- a tela ----------

  const poe = (p, k, v) => { p.visto[k] = v; p.ses.pede('carreira', { [k]: v }); };
  flow.add('sala-mesa', {
    music: 'cheio',
    enter: (p) => {
      if (!p.preso) { p.preso = true; liga(p); }
      Object.assign(p, { tinta: [null, null], festa: [0, 0], fecho: null, aberta: false, visto: null });
      const { ses } = p, g = ses.meu;
      if (p.longe) {
        p.longe = '';
        if (ses.sala.estado === 'fechada') { acabou(p); return; }
        if (g.coracao !== coracao()) mudaTime(p, { coracao: coracao() });
        ses.pede('longe', null);
        if (ses.S.fase !== 'carreira') { muda(p); return; }
      }
      // Quem vinha jogando com o capitão do time tem personagem guardado: a ficha já sai com ele.
      if (!g.craque && meus().length) ses.pede('time', { time: g.time, uniforme: g.uniforme, coracao: g.coracao, craque: lastCraque().kind === 'tecnico' ? meus()[0] : lastCraque() });
    },
    leave: (p) => { for (const a of p.tinta) if (a) a.papel.rest(); },
    render: (p) => {
      const { S } = p.ses, fim = fechou(S), f = p.fecho, passo = S.fase === 'mundo' ? 2 : f ? f.passo : 0;
      const sem = (i) => (S.gente[i] && !inscrito(S, i) ? `<div class="on-semrosto on-semrosto-${i}">${VULTO}</div>` : '');
      return `<section class="tela on-sala on-fase-carreira${fim ? ' on-fechou' : ''}">${topo(p)}${sem(0)}${sem(1)}
        <div class="on-mesa${passo ? ` ${EMENDA[passo]} ja` : ''}" data-mesa><i class="on-tampo" aria-hidden="true"></i>${inscricao(p, 0)}${inscricao(p, 1)}${CANETA(0)}${CANETA(1)}
          ${fim ? `<div class="on-selo">${stamp({ around: 'CARREIRA EM DUPLA · CARREIRA EM DUPLA · ', center: 'FECHADO', r: 6.4, tilt: -9 })}</div><div class="on-contagem num" data-conta aria-live="assertive">${f && f.n <= FECHO.conta ? f.n || 'Já!' : ''}</div><div class="on-segura">${button({ id: 'segura', act: 'segura', label: 'Segura aí', small: true, first: true, ok: 'Segurar' })}</div>` : ''}</div>
        ${fim ? '' : folha(p)}<div class="on-palco">${baloes()}${placa(p, 0)}${placa(p, 1)}</div></section>`;
    },
    mount: (p, el) => {
      const { S, eu } = p.ses, C = S.carreira;
      canetas(p, el); falas(p, el); queda(p, el);
      // A regra que o outro mexeu acende na cor dele.
      for (const k of ['qual', 'comeco', 'difficulty', 'duration']) if (p.visto && p.visto[k] !== C[k]) { const l = el.querySelector(`[data-nav="${k}"]`); if (l) l.classList.add(`on-mexeu-${1 - eu}`); flow.play('change', 1); }
      p.visto = { qual: C.qual, comeco: C.comeco, difficulty: C.difficulty, duration: C.duration };
    },
    tick: (dt, p) => { assinando(p, dt); fecho(p, dt); passo(dt, p); },
    act: {
      assina: (el, p) => p.ses.pede('pronto', !p.ses.meu.pronto), segura: (el, p) => p.ses.pede('pronto', false),
      cria: (el, p) => cria(p), convite: (el, p) => copiaConvite(flow, p.ses.sala),
      coracao: (el, p) => { sai(p, 'coracao'); openCoracao(flow); },
    },
    adjust: (k, dir, p) => {
      const { S, meu } = p.ses, C = S.carreira;
      if (k === 'quem') { const L = meus().map((c) => c.id), at = L.indexOf(meu.craque.id); mudaTime(p, { craque: craqueById(L[(at + dir + L.length) % L.length]) }); } else if (k === 'qual') poe(p, k, step(['nova', ...C.guardadas.map((g) => g.id)], C.qual, dir));
      else poe(p, k, step(VALORES[k].map(([v]) => v), C[k], dir));
    },
    tabs: abas, tab: trocaAba,
    extra: (p) => {
      const { S, meu } = p.ses, fala = { west: { label: 'Conversar', run: () => conversa(p) } };
      return fechou(S) ? fala : { ...fala, ...(trazPersonagem(S, p.ses.eu) && meu.craque ? { north: { label: 'Criar outro', run: () => cria(p) } } : {}), zoom: { label: 'Sala e convite', run: () => painel(p) } };
    },
    back: (p) => { if (p.ses.S.conta) p.ses.pede('pronto', false); else pergunta(p); },
    backLabel: (p) => (p.ses.S.conta ? 'Segura aí' : 'Sair da sala'),
    turn: false,
    theme: (p) => temaDoLugar(...lugarDaMesa(p.ses.S)),
    scene: (p) => {
      const { S } = p.ses, G = guardadaDe(S);
      const pose = (i) => (p.pose[i] ? p.pose[i].id : p.festa[i] > 0 ? 'comemora' : S.gente[i].pronto ? 'bracos_cruzados' : i ? 'maos_cintura' : 'bola_no_braco');
      const de = (i) => { const g = S.gente[i], x = g && inscrito(S, i); return x ? (G && !trazPersonagem(S, i) ? { look: x.look, kit: x.kit, number: x.number, name: x.nome, height: x.height, foot: x.foot, pose: pose(i) } : boneco(g, { pose: pose(i) })) : null; };
      return dupla(...lugarDaMesa(S), [de(0), de(1)], FORA, sobe());
    },
  });
}
