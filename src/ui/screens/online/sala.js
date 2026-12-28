// A sala: os dois de pé na quadra, a parede de cartazes na frente e um pino para cada um.
// O que se escolhe e quem decide está em sessao.js; aqui é o que se vê, se ouve e se aperta.
import { button, selector, crest, kitArt, esc } from '../../kit.js';
import { fitAll } from '../../type.js';
import { TEAM_DB } from '../../../data/teams.js';
import { listCraques, craqueById, shirtName } from '../../../data/craques.js';
import { SKINS } from '../../../data/looks.js';
import { hex, themeOf } from '../../theme.js';
import { step } from '../../setup.js';
import { goalList } from '../match.js';
import { Sessao, opcoesDe } from './sessao.js';
import { TANTO, GOLS, TEMPOS, modoDe, lugarDe, regraDe, rivalDe, trazPersonagem } from './regras.js';
import { VULTO, parede, pintaCartazes, pino, cabeca, Pinos, sinal, poeSinal, codigo, mao, dizer } from './pecas.js';
import { dupla, boneco, uniformes, clubeDe, temaDoLugar } from './fundo.js';
import { fimDe, NIVEIS, ondeE, horaDe } from './textos.js';
import { abrePainel, abreConversa, copiaConvite, perguntaSaida } from './painel.js';
import { guardaPessoa } from './quem.js';
import { registerPlacar } from './placar.js';
import { registerMesa, minhasGuardadas } from './carreira.js';

const calmo = window.matchMedia('(prefers-reduced-motion: reduce)');
const TRILHA = [['jogo', 'Jogo'], ['quadra', 'Quadra'], ['times', 'Times'], ['pronto', 'Em campo']];
const LUGAR0 = 'rua';            // o fundo de quando ainda não há quadra
const BALAO = 5.5, GESTO = 4.5;  // segundos que a frase e o gesto ficam
const ABRE_MAL = 22, GUARDA = 60; // s: ligação que não abre · lugar guardado para quem caiu

// A tela de cada fase. Em 'partida' e 'mundo' quem manda na tela é o jogo.
export const telaDe = (S) => (S.fase === 'placar' ? 'sala-placar' : S.fase === 'carreira' ? 'sala-mesa' : 'sala');
const DA_SALA = ['sala', 'sala-placar', 'sala-mesa'];
// O que uma carreira nova vale até alguém mudar: as opções de quem abriu a mesa.
const padrao = (app) => ({ comeco: 'rua', difficulty: app.setup.difficulty, duration: app.setup.duration });
let atual = null;
export const naSala = () => !!atual;

// Abre a tela com uma Sala da rede já em mãos. volta: recarreguei a página no meio dela.
// mesa: { qual, chama } abre direto na mesa da carreira, e quem sai dali volta para as vagas.
export function abreSala(flow, app, sala, pessoa, { volta = false, mesa = null } = {}) {
  const ses = new Sessao(sala, pessoa, { volta, guardadas: app.dupla ? minhasGuardadas(mesa && mesa.chama) : null }), p = atual = { ses, chama: mesa && mesa.chama, pinos: new Pinos(ses.eu), lento: 0, balao: [null, null], pose: [null, null], ouvida: 0, gesto: [0, 0], ligada: performance.now(), foco: '', dois: !!ses.S.gente[1], casa: mesa ? 'carreira' : 'online' };
  ses.prende();
  if (mesa) { ses.pede('mesa', padrao(app)); ses.pede('carreira', { qual: mesa.qual }); }
  flow.reset(volta ? 'sala-volta' : telaDe(ses.S), p, ['main', p.casa]);
  return p;
}

export function registerSala(flow, app) {
  const nomeDe = (S, i) => (S.gente[i] ? S.gente[i].nome : 'Lugar vago');
  const opcoes = (S) => [...opcoesDe(S), TANTO];
  const lugarDeFundo = (p) => { const { S } = p.ses, id = p.foco.slice(2); return S.fase === 'quadra' && lugarDe(id) ? [id, null] : [S.lugar || LUGAR0, S.lugar ? S.hora : null]; };

  // ---------- pedaços ----------

  const topo = (p) => {
    const { ses } = p, { S } = ses, at = TRILHA.findIndex(([id]) => id === S.fase);
    return `<header class="on-topo"><div class="on-topo-codigo"><small>${esc(ses.sala.nome)}</small>${codigo(ses.sala.codigo)}</div>
      ${S.fase === 'placar' ? '<span></span>' : ['carreira', 'mundo'].includes(S.fase) ? '<div class="on-sala-abas"><!--abas--></div>' : `<ol class="on-trilha">${TRILHA.map(([id, nome], i) => `<li class="${i === at ? 'agora' : i < at ? 'feito' : ''}"${i === at ? ' aria-current="step"' : ''}>${nome}</li>`).join('')}</ol>`}
      <div class="on-topo-rede">${sinal(ses.sala)}</div></header>`;
  };
  // O que a mesa da carreira espera de cada um.
  const naMesa = (S, i, eu) => { const g = S.gente[i]; return g.pronto ? 'Assinou' : trazPersonagem(S, i) && !g.craque ? (i === eu ? 'Crie o seu personagem' : 'Ainda sem personagem') : i === eu ? 'Falta a sua assinatura' : 'Lendo a ficha'; };
  const LONGE = { personagem: 'Criando o personagem', coracao: 'Escolhendo o time do coração', carreira: 'Ainda na carreira' };
  // A placa embaixo de cada boneco: quem é, o que já fez e o que falta.
  const placa = (p, i) => {
    const { S, eu, sala } = p.ses, g = S.gente[i];
    if (!g) return `<div class="on-vazio">${VULTO}<div class="papel"><b>Falta um</b><p>Mande o código ou o convite para quem vai jogar.</p>${codigo(sala.codigo, 'media')}${button({ id: 'convite', act: 'convite', label: 'Copiar convite', small: true, ok: 'Copiar' })}</div></div>`;
    const v = g.voto, dito = !v ? '' : v === TANTO ? 'Tanto faz' : v === 'revanche' ? 'Quer revanche' : `Cravou ${dizer(S.fase === 'jogo' ? 'modo' : 'lugar', v).nome}`;
    const estado = i !== eu && sala.estado !== 'aberta' ? '' : g.longe ? LONGE[g.longe] : S.fase === 'carreira' ? naMesa(S, i, eu) : S.fase === 'placar' && !v ? (i === eu ? 'E agora?' : 'Decidindo') : S.fase === 'times' ? (g.pronto ? 'Pronto' : S.juntos && i ? (i === eu ? 'Escolha o adversário' : 'Escolhendo o adversário') : i === eu ? 'Escolha o seu time' : 'Escolhendo o time') : dito || (i === eu ? 'Crave o seu voto' : 'Pensando');
    return `<div class="on-placa on-placa-${i}${v || g.pronto ? ' certo' : ''}">${cabeca(i)}<span><b>${esc(g.nome)}</b><small>${esc(estado)}</small></span></div>${i !== eu ? '<p class="on-queda" data-queda hidden></p>' : ''}`;
  };
  const baloes = () => [0, 1].map((i) => `<p class="on-balao on-balao-${i}" data-balao="${i}" hidden></p>`).join('');

  // O miolo da parede: o que é o cartaz em foco. É trocado sem redesenhar a tela.
  const ficha = (p) => {
    const { S } = p.ses, tipo = S.fase === 'jogo' ? 'modo' : 'lugar', id = p.foco.startsWith('c:') ? p.foco.slice(2) : opcoes(S)[0], d = dizer(tipo, id);
    const regra = tipo === 'modo' && id !== TANTO ? (S.mexeu ? S.regra : regraDe(id)) : null;
    return `<b class="caber" data-fit="4.4" data-fit-max="4.4">${esc(d.nome)}</b><p>${esc(d.frase)}</p>${d.fatos.length ? `<ul>${[...d.fatos, ...(regra ? [fimDe(regra)] : [])].map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}`;
  };

  const escolha = (p) => {
    const { S, eu } = p.ses, D = S.decisao, tipo = S.fase === 'jogo' ? 'modo' : 'lugar', sozinho = !S.gente[1 - eu];
    const falta = S.gente.filter((g) => g && !g.voto).map((g) => g.nome), lista = opcoes(S);
    const recado = D ? '' : sozinho ? 'Vá escolhendo enquanto espera' : falta.length === 2 ? 'Cada um crava o seu cartaz' : `Falta ${falta[0] === S.gente[eu].nome ? 'o seu voto' : `${falta[0]} cravar`}`;
    const itens = lista.map((id) => ({ id, off: S.juntos && id === 'mano' ? 'É um só de cada lado' : null }));
    if (S.juntos && S.fase === 'jogo') itens.splice(itens.length - 1, 0, { id: 'mano', off: 'É um só de cada lado' });
    return `<div class="on-meio"><!--abas-->${D ? decisao(p, D) : `<div class="on-ficha papel" data-ficha>${ficha(p)}</div>`}<p class="on-recado">${esc(recado)}</p></div>
      ${parede(tipo, itens, { primeiro: S[S.fase === 'jogo' ? 'modo' : 'lugar'] || itens[0].id, cls: D ? 'decidindo' : '', dentro: `<div class="on-pinos">${S.gente.map((g, i) => (g ? pino(i, g.nome, !!g.voto) : '')).join('')}</div>` })}`;
  };

  // Votos iguais, um voto só, sorte, ou os dois na mão.
  const decisao = (p, D) => {
    const { S } = p.ses, d = dizer(S.fase === 'jogo' ? 'modo' : 'lugar', D.id);
    if (D.tipo !== 'par') return `<div class="on-decide papel on-decide-${D.tipo}"><small>${D.tipo === 'igual' ? 'Os dois querem' : D.tipo === 'sorte' ? 'A sorte escolheu' : S.gente[1] ? `${esc(nomeDe(S, D.vence))} escolheu` : 'Escolhido'}</small><b class="caber" data-fit="5" data-fit-max="5">${esc(d.nome)}</b></div>`;
    const soma = D.dedos[0] + D.dedos[1], pele = (g) => (g && g.craque ? SKINS[g.craque.look.skin] : 0xa06741);
    const lado = (i) => `<div class="on-jogada on-jogada-${i}"><span class="on-punho">${mao(0, pele(S.gente[i]), i)}</span><span class="on-aberta">${mao(D.dedos[i], pele(S.gente[i]), i)}</span><b>${D.par === i ? 'Par' : 'Ímpar'}</b></div>`;
    return `<div class="on-impar" data-impar><h2>Par ou ímpar?</h2>${lado(0)}${lado(1)}<p class="on-soma"><b class="num">${soma}</b><span>${soma % 2 ? 'Ímpar' : 'Par'}</span></p>
      <p class="on-deu papel">Vai o de <b>${esc(nomeDe(S, D.vence))}</b>: ${esc(d.nome)}</p></div>`;
  };

  // ---------- times ----------

  // O que cada um muda no seu lado. Em dupla os dois vestem o time do dono, e quem entrou escolhe
  // o adversário.
  const fichaDoTime = (p, i) => {
    const { S, eu } = p.ses, g = S.gente[i], meu = i === eu;
    if (!g) return `<div class="on-time papel on-livre"><b>Esperando gente</b><p>O jogo começa quando os dois estiverem prontos.</p></div>`;
    const rival = S.juntos && i === 1, T = rival ? rivalDe(S) : clubeDe(g), kits = uniformes(S), kit = kits[S.juntos ? (rival ? 1 : 0) : i], trocou = kit !== (g.uniforme === 'alt' && T.alt ? T.alt : T.kit) && !rival;
    const linha = (id, label, value) => (meu ? selector({ id, label, value, first: id === 'time' || id === 'rival' }) : `<div class="on-lido"><span>${label}</span><b>${esc(value)}</b></div>`);
    const quem = g.craque ? shirtName(g.craque) : 'A estrela do time', solo = modoDe(S.modo).lados === 1;
    return `<div class="on-time papel on-time-${i}${g.pronto ? ' certo' : ''}" data-group="time" data-geo><header>${crest(T, 62)}<span class="on-cabe"><b class="caber" data-fit="3.4" data-fit-max="3.4">${esc(T.name)}</b></span>${kitArt(kit, { h: 4.4 })}</header>
      ${rival ? linha('rival', 'Adversário', T.name) : linha('time', S.juntos ? 'Nosso time' : 'Time', T.name) + linha('uniforme', 'Uniforme', kit === T.alt ? 'Reserva' : 'Principal')}
      ${linha('quem', solo ? 'Quem joga' : 'Meu jogador', quem)}
      ${trocou ? '<p class="on-nota">As camisas eram parecidas: este lado vai com a outra.</p>' : ''}
      ${meu ? button({ id: 'pronto', act: 'pronto', label: g.pronto ? 'Pronto' : 'Estou pronto', sub: g.pronto ? (S.gente[1 - i] ? `Falta ${S.gente[1 - i].nome}` : 'Falta alguém entrar') : '', strong: !g.pronto, ok: g.pronto ? 'Desmarcar' : 'Pronto' }) : `<p class="on-espera">${g.pronto ? 'Pronto' : 'Escolhendo'}</p>`}</div>`;
  };
  const combinado = (p) => {
    const { S } = p.ses;
    return `<div class="on-combinado papel"><b class="caber" data-fit="3.6" data-fit-max="3.6">${esc(modoDe(S.modo).nome)}</b><p>${esc(ondeE(S.lugar, S.hora))}</p><p><b>${esc(fimDe(S.regra))}</b></p><p>${S.regra.moral ? 'Bola quente ligada' : 'Sem bola quente'}${S.juntos ? `, máquina no ${NIVEIS[S.nivel].toLowerCase()}` : ''}</p></div>`;
  };
  const times = (p) => `<div class="on-meio"><!--abas--></div><div class="on-times">${fichaDoTime(p, 0)}${combinado(p)}${fichaDoTime(p, 1)}</div>`;

  // O cartaz do confronto, com a contagem que qualquer um dos dois segura.
  const confronto = (p) => {
    const { S } = p.ses, kits = uniformes(S);
    const lado = (i) => { const T = S.juntos ? (i ? rivalDe(S) : clubeDe(S.gente[0])) : clubeDe(S.gente[i]), th = themeOf({ ...T, kit: kits[i] }), nome = S.juntos ? (i ? T.name : `${nomeDe(S, 0)} e ${nomeDe(S, 1)}`) : nomeDe(S, i);
      return `<div class="on-abre-lado on-abre-${i ? 'b' : 'a'}" style="--lado:${hex(th.main)};--lado-letra:${hex(th.onMain)}">${crest(T, 100)}<span class="on-cabe"><b class="caber" data-fit="5.4" data-fit-max="5.4">${esc(nome)}</b></span>${nome === T.name ? '' : `<small>${esc(T.name)}</small>`}</div>`; };
    return `<div class="on-contagem num" data-conta aria-live="assertive">${S.conta}</div><div class="on-confronto"><div class="on-abre-nomes">${lado(0)}<i class="on-abre-x">×</i>${lado(1)}</div>
      <div class="on-confronto-pe papel"><b>${esc(modoDe(S.modo).nome)}</b><span>${esc(ondeE(S.lugar, S.hora))}</span><b>${esc(fimDe(S.regra))}</b>${button({ id: 'segura', act: 'segura', label: 'Segura aí', small: true, first: true, ok: 'Segurar' })}</div></div>`;
  };

  // ---------- eventos da sessão ----------

  function liga(p) {
    const { ses } = p;
    ses.onmuda = (o) => {
      if (!DA_SALA.includes(flow.cur) || flow.params !== p) { deLonge(p, o); return; }
      const { S } = ses, D = S.decisao, dois = !!S.gente[1];
      if (dois !== p.dois) { p.dois = dois; flow.play(dois ? 'stamp' : 'back'); }
      if (o.has('votos')) { const outro = S.gente[1 - ses.eu]; if (outro && outro.voto && outro.voto !== p.votoDele) flow.play('stamp'); p.votoDele = outro && outro.voto; }
      if (o.has('prontos')) { const outro = S.gente[1 - ses.eu]; if (outro && outro.pronto && !p.prontoDele && S.fase !== 'carreira') flow.play('ok'); p.prontoDele = outro && outro.pronto; }
      if (o.has('decisao') && D) { p.dec = { t: 0, tipo: D.tipo, passo: -1 }; if (D.tipo !== 'par') flow.play('stamp'); }
      if (o.has('fala')) for (const f of S.conversa) if (f.n > p.ouvida) { if (f.de < 0) { if (!f.texto.startsWith(`${ses.meu.nome} `)) flow.toast(f.texto); } else { p.balao[f.de] = { texto: f.texto, t: BALAO }; if (f.de !== ses.eu) flow.play('voz', 190); } }
      if (S.conversa.length) p.ouvida = Math.max(p.ouvida, S.conversa[S.conversa.length - 1].n);
      if (o.has('gesto')) S.gente.forEach((g, i) => { if (g && g.gesto && g.gesto.n !== p.gesto[i]) { p.gesto[i] = g.gesto.n; p.pose[i] = { id: g.gesto.id, t: GESTO }; } });
      if (o.has('fase')) { if (!D) p.dec = null; muda(p); return; }
      p.suja = true;
    };
    // Fechou enquanto a pessoa cria o personagem: ela termina antes, e a volta para a mesa avisa.
    ses.onligacao = (e) => { p.ligada = performance.now(); if (e !== 'fechada') p.suja = true; else if (!p.longe && ses.S.fase !== 'mundo') acabou(p); };
    ses.onvolta = (m) => { if (ses.retoma(m.sala || m.S)) (ses.S.fase === 'mundo' ? mundo : joga)(p, m); };
    ses.onversao = () => versao(p);
  }

  // Fora da mesa por um instante (criando o personagem): o que o outro disser chega como aviso.
  function deLonge(p, o) {
    const { S, eu } = p.ses, f = S.conversa[S.conversa.length - 1];
    if (!p.longe || !o.has('fala') || !f || f.n <= p.ouvida) return;
    p.ouvida = f.n; if (f.de !== eu) flow.toast(f.texto, { title: f.de < 0 ? '' : nomeDe(S, f.de) });
  }

  // Uma versão de cada lado não joga junto. A sala guarda os dois lugares enquanto eles recarregam.
  async function versao(p) {
    if (!p.ses.velha) { if (p.avisado) flow.done(null); return; }
    if (p.avisado) return;
    p.avisado = true;
    const r = await flow.confirm({ title: 'Atualizem a página', text: `Você e ${p.ses.sala.outro ? p.ses.sala.outro.nome : 'quem está na sala'} abriram versões diferentes do jogo, e assim a partida não começa. Atualizem os dois: a sala continua guardada.`, ok: 'Atualizar a página', cancel: 'Sair da sala' });
    p.avisado = false;
    if (r) location.reload(); else if (r === false) sai(p);
  }

  // Trocou de fase: a tinta passa e a tela nova entra.
  function muda(p) {
    const { S } = p.ses;
    if (S.fase === 'partida') { joga(p); return; }
    if (S.fase === 'mundo') { mundo(p); return; }
    if (S.fase === 'pronto') { p.conta = S.conta; flow.play('start'); }
    p.foco = ''; flow.replace(telaDe(S), p);
  }

  // Os dois assinaram: até `entra` devolver, o elo e os avisos da sessão são de app.dupla. Quem volta
  // para a mesa conta de novo as carreiras que tem, já com a semana em que parou.
  async function mundo(p, recado = null) {
    const { ses } = p, r = await app.dupla.entra(ses, recado);
    if (r !== 'sala' || ses.sala.estado === 'fechada') { if (ses.sala.estado !== 'fechada') ses.sai(); acabou(p); return; }
    liga(p); ses.prende();
    ses.pede('guardadas', minhasGuardadas(p.chama));
    if (ses.S.fase === 'mundo') ses.pede('mesa', padrao(app)); else if (ses.meu.longe) ses.pede('longe', null);
    if (app.inMatch()) app.toMenu();
    flow.reset(telaDe(ses.S), p, ['main', p.casa]);
  }

  // recado: o que o outro mandou para eu voltar à partida que já corria.
  async function joga(p, recado = null) {
    const { ses } = p;
    ses.solta();
    const r = await (recado ? app.online.volta(ses.sala, recado) : app.online.comeca(ses.sala, ses.S));
    ses.resultado(r, r.report && r.motivo === 'fim' ? goalList(app).map((g) => ({ ...g, min: String(g.min) })) : []);
    if (ses.sala.estado === 'fechada') { acabou(p); return; }
    app.toMenu(); flow.reset(telaDe(ses.S), p, ['main', p.casa]);
  }

  // A sala fechou. Se fui eu (saí pela pausa da partida), não há o que avisar.
  function acabou(p) {
    const { ses } = p, dono = ses.sala.motivo === 'dono';
    ses.solta(); atual = null; if (app.inMatch()) app.toMenu();
    flow.reset(p.casa, {}, ['main']);
    if (ses.sala.motivo === 'sai') return;
    flow.toast(dono ? `${nomeDe(ses.S, 0)} fechou a sala. Crie a sua ou entre em outra.` : 'A sala ficou sem sinal e fechou. Crie outra e mande o código de novo.', { type: 'erro', title: 'Sala fechada', seconds: 7 });
  }
  const sai = (p) => { p.ses.sai(); atual = null; flow.reset(p.casa, {}, ['main']); };
  const pergunta = (p) => perguntaSaida(flow, p.ses.sala, () => sai(p));

  // ---------- conversa e regras ----------

  const conversa = (p) => { abreConversa(flow, p.ses); };
  function regras(p) {
    const { ses } = p, le = () => ({ regra: ses.S.regra, nivel: ses.S.nivel });
    const poe = (mais, nivel) => { const r = { ...le().regra, ...mais }; if (!r.gols && !r.tempo) { if ('gols' in mais) r.tempo = TEMPOS[2]; else r.gols = GOLS[2]; } ses.pede('regra', { regra: r, nivel: nivel || ses.S.nivel }); };
    flow.modal({
      render: () => {
        const { regra: r, nivel } = le();
        return `<div class="dialogo dialogo-largo on-dialogo" role="dialog" aria-modal="true"><h2>Regras</h2><div data-group="regras">
          ${selector({ id: 'gols', label: 'Ganha quem fizer primeiro', value: r.gols ? `${r.gols} gols` : 'Sem limite de gols', at: GOLS.indexOf(r.gols), count: GOLS.length, first: true })}
          ${selector({ id: 'tempo', label: 'Tempo de jogo', value: r.tempo ? `${r.tempo / 60} minutos` : 'Sem relógio', at: TEMPOS.indexOf(r.tempo), count: TEMPOS.length })}
          ${selector({ id: 'moral', label: 'Bola quente', value: r.moral ? 'Ligada' : 'Desligada', desc: 'Drible, caneta e tabela enchem. Cheia, o próximo gol vale 2.', at: r.moral ? 1 : 0, count: 2 })}
          ${ses.S.juntos ? selector({ id: 'nivel', label: 'Força da máquina', value: NIVEIS[nivel], at: ['easy', 'normal', 'hard'].indexOf(nivel), count: 3 }) : ''}</div>
          <div class="dialogo-botoes" data-group="dialogo">${button({ id: 'fecha', act: 'fecha', label: 'Combinado', strong: true, ok: 'Fechar' })}</div></div>`;
      },
      adjust: (k, dir) => { const { regra: r, nivel } = le(); if (k === 'gols') poe({ gols: step(GOLS, r.gols, dir) }); else if (k === 'tempo') poe({ tempo: step(TEMPOS, r.tempo, dir) }); else if (k === 'moral') poe({ moral: !r.moral }); else poe({}, step(['easy', 'normal', 'hard'], nivel, dir)); },
      act: { fecha: () => flow.done(null) }, back: () => flow.done(null),
    });
  }

  // ---------- a tela ----------

  const ids = TEAM_DB.map((t) => t.id);
  const mudaTime = (p, mais) => { const g = p.ses.meu, v = { time: g.time, uniforme: g.uniforme, craque: g.craque, coracao: g.coracao, ...mais }; p.ses.pede('time', v); guardaPessoa({ time: v.time, uniforme: v.uniforme, craque: v.craque ? v.craque.id : null }); };
  const poseDe = (p, i) => {
    const { S } = p.ses, g = S.gente[i];
    if (p.pose[i]) return p.pose[i].id;
    if (S.fase === 'pronto') return i ? 'maos_cintura' : 'bola_no_braco';
    if (S.decisao) return S.decisao.tipo === 'par' ? 'conversa' : 'comemora';
    return g.voto || g.pronto ? 'bracos_cruzados' : i ? 'maos_cintura' : 'espera';
  };
  const cena = (p) => {
    const { S } = p.ses, [lugar, hora] = lugarDeFundo(p), veste = ['times', 'pronto'].includes(S.fase), kits = veste && uniformes(S);
    return dupla(lugar, hora, S.gente.map((g, i) => g && boneco(g, { pose: poseDe(p, i) }, veste ? kits[S.juntos ? 0 : i] : null)));
  };

  flow.add('sala', {
    music: 'cheio',
    enter: (p) => { if (!p.preso) { p.preso = true; liga(p); } },
    render: (p) => {
      const { S } = p.ses, corpo = S.fase === 'times' ? times(p) : S.fase === 'pronto' ? confronto(p) : escolha(p);
      return `<section class="tela on-sala on-fase-${S.fase}">${topo(p)}<div class="on-palco">${baloes()}${S.fase === 'pronto' ? '' : `${placa(p, 0)}${placa(p, 1)}`}</div>${corpo}</section>`;
    },
    mount: (p, el) => {
      pintaCartazes(el); p.pinos.liga(el);
      const { ses } = p;
      // O mouse anda com o pino: ele é o meu cursor na parede.
      const w = p.pinos.parede;
      if (w) w.onpointermove = (e) => { if (!e.movementX && !e.movementY) return; const r = w.getBoundingClientRect(), k = p.pinos.W / r.width; p.mouse = { x: ((e.clientX - r.left) * k) / p.pinos.W, y: ((e.clientY - r.top) * k) / p.pinos.H }; p.pinos.alvo(ses.eu, p.mouse.x, p.mouse.y, true); };
      apontaTudo(p, el); falas(p, el); queda(p, el);
      if (p.dec) impar(p, el);
    },
    tick: (dt, p) => {
      const { ses } = p, { eu, S } = ses, box = flow.box;
      if (p.pinos.parede && S.fase !== 'pronto') {
        if (ses.pino && !(S.gente[1 - eu] || {}).voto) p.pinos.alvo(1 - eu, ses.pino.x, ses.pino.y);
        p.pinos.passo(dt);
        const m = p.pinos.p[eu]; if (ses.meu.voto) ses.mandaCursor(); else ses.cursor(m.tx, m.ty, p.foco);
      }
      if (p.dec) { p.dec.t += dt; impar(p, box); }
      if (S.fase === 'pronto') conta(p, box, dt);
      passo(dt, p);
    },
    focus: (id, p, el, by) => {
      p.foco = id || ''; if (by === 'move') p.mouse = null;
      const c = id && id.startsWith('c:') ? id.slice(2) : '';
      if (c) {
        const f = flow.box.querySelector('[data-ficha]'), a = p.pinos.doCartaz(c, p.ses.eu);
        if (f) { f.innerHTML = ficha(p); fitAll(f); }
        if (a && !p.mouse) p.pinos.alvo(p.ses.eu, a.x, a.y);
      }
    },
    act: {
      voto: (el, p) => {
        const { S } = p.ses, v = el.dataset.v;
        if (S.decisao) return;
        p.ses.pede('voto', v); const a = p.pinos.doCartaz(v, p.ses.eu); if (a) p.pinos.alvo(p.ses.eu, a.x, a.y);
      },
      convite: (el, p) => copiaConvite(flow, p.ses.sala),
      pronto: (el, p) => p.ses.pede('pronto', !p.ses.meu.pronto),
      segura: (el, p) => p.ses.pede('pronto', false),
      time: () => {}, uniforme: () => {}, quem: () => {},
    },
    sons: { voto: 'stamp' },
    adjust: (k, dir, p) => {
      const { S } = p.ses, g = p.ses.meu, livre = (id) => id === S.gente[0].time;
      if (k === 'time') mudaTime(p, { time: step(ids, g.time, dir), uniforme: 'auto' });
      else if (k === 'uniforme') mudaTime(p, { uniforme: uniformes(S)[S.juntos ? 0 : p.ses.eu] === clubeDe(g).alt ? 'kit' : 'alt' });
      else if (k === 'rival') { let id = step(ids, S.rival, dir); if (livre(id)) id = step(ids, id, dir); p.ses.pede('rival', id); }
      else if (k === 'quem') { const L = [null, ...listCraques().filter((c) => c.kind !== 'tecnico').map((c) => c.id)], at = g.craque ? L.indexOf(g.craque.id) : 0, id = L[(Math.max(0, at) + dir + L.length) % L.length]; mudaTime(p, { craque: id ? craqueById(id) : null }); }
    },
    tabs: abas, tab: trocaAba,
    extra: (p) => {
      const { S } = p.ses;
      return {
        west: { label: 'Conversar', run: () => conversa(p) },
        ...(S.fase === 'times' && lugarDe(S.lugar).horas.length > 1 ? { zoom: { label: `Jogar ${horaDe(lugarDe(S.lugar).horas.find((h) => h !== S.hora))}`, run: () => p.ses.pede('hora', lugarDe(S.lugar).horas.find((h) => h !== S.hora)) } } : S.fase === 'pronto' ? {} : { zoom: { label: 'Sala e convite', run: () => painel(p) } }),
        ...(S.fase === 'pronto' ? {} : { north: { label: 'Regras', run: () => regras(p) } }),
      };
    },
    back: (p) => {
      const { S } = p.ses;
      if (S.fase === 'pronto') p.ses.pede('pronto', false);
      else if (S.fase !== 'jogo') { if (!S.decisao) p.ses.pede('volta'); } else pergunta(p);
    },
    backLabel: (p) => ({ jogo: 'Sair da sala', quadra: 'Voltar ao jogo', times: 'Voltar à quadra', pronto: 'Segura aí' }[p.ses.S.fase] || 'Voltar'),
    turn: false,
    theme: (p) => temaDoLugar(...lugarDeFundo(p)),
    scene: cena,
  });
  // Recarreguei a página: a partida ainda corre, ou o outro está na sala e lembra dela. Sem
  // ninguém lá, a sala recomeça comigo.
  flow.add('sala-volta', {
    music: 'leitura',
    enter: (p) => { p.preso = true; liga(p); p.t = 0; },
    render: (p) => `<section class="tela on-voltando"><div class="papel"><h1 class="titulo">Voltando à sala</h1>${codigo(p.ses.sala.codigo)}<p>${p.ses.semMim ? `${esc(p.ses.sala.outro ? p.ses.sala.outro.nome : 'Quem ficou')} segue na partida sem você. A sala abre quando ela acabar.` : `Procurando a ligação com ${esc(p.ses.sala.outro ? p.ses.sala.outro.nome : 'quem estava com você')}.`}</p><i class="on-quica" aria-hidden="true"></i></div></section>`,
    tick: (dt, p) => { p.t += dt; const { ses } = p; if (p.suja) { p.suja = false; flow.refresh(); } if (!ses.vazia || (ses.sala.estado === 'esperando' && p.t > 2.5)) { ses.vazia = false; p.dois = !!ses.S.gente[1]; muda(p); } },
    back: (p) => pergunta(p), backLabel: 'Sair da sala',
    theme: () => temaDoLugar(LUGAR0, null), scene: () => ({ print: { kind: 'quadra', id: LUGAR0, hora: 'tarde' } }),
  });
  const painel = (p) => { abrePainel(flow, p.ses.sala, { S: () => p.ses.S, aoSair: () => sai(p) }); };

  // As duas paredes e a mesa. A carreira só aparece com o motor dela presente (app.dupla).
  function abas(p) {
    const { S } = p.ses, mesa = S.fase === 'carreira';
    if (mesa ? S.conta : !['jogo', 'quadra', 'times'].includes(S.fase) || S.decisao) return null;
    return { items: [{ id: 'contra', label: 'Um contra o outro' }, { id: 'juntos', label: app.dupla ? 'Contra a máquina' : 'Juntos contra a máquina' }, ...(app.dupla ? [{ id: 'carreira', label: 'Carreira' }] : [])], current: mesa ? 'carreira' : S.juntos ? 'juntos' : 'contra' };
  }
  function trocaAba(id, p) {
    const { ses } = p;
    if (id === 'carreira') { ses.pede('mesa', padrao(app)); return; }
    if (id === 'juntos' && ses.S.modo === 'mano' && ['quadra', 'times'].includes(ses.S.fase)) { flow.toast('No mano a mano é um só de cada lado. Volte e escolha outro jogo.', { type: 'erro' }); return; }
    if (ses.S.fase === 'carreira') ses.pede('mesa', null);
    ses.pede('juntos', id === 'juntos');
  }

  // Depois de redesenhar, cada pino volta ao seu cartaz (ou segue onde o mouse o deixou).
  function apontaTudo(p) {
    const { S, eu } = p.ses;
    if (!p.pinos.parede) return;
    S.gente.forEach((g, i) => {
      if (!g) return;
      const v = g.voto || (i === eu && !p.mouse && p.foco.startsWith('c:') ? p.foco.slice(2) : '') || (i === eu && !p.foco ? S[S.fase === 'jogo' ? 'modo' : 'lugar'] || opcoes(S)[0] : ''), a = v && p.pinos.doCartaz(v, i);
      if (a) p.pinos.alvo(i, a.x, a.y);
    });
    const marca = (id, c) => { const el = p.pinos.parede.querySelector(`[data-nav="${CSS.escape(`c:${id}`)}"]`); if (el) el.classList.add(c); };
    S.gente.forEach((g, i) => { if (g && g.voto) marca(g.voto, `votou-${i}`); });
    if (S.decisao && S.decisao.tipo !== 'par') marca(S.decisao.id, 'on-vale');
  }

  function falas(p, el) { for (const i of [0, 1]) { const b = el.querySelector(`[data-balao="${i}"]`), f = p.balao[i]; if (!b) continue; if (b.hidden !== !f) b.hidden = !f; if (f && b.textContent !== f.texto) b.textContent = f.texto; } }

  // A ligação do outro, dita na placa dele: chegando, sem abrir, caída.
  function queda(p, el) {
    const q = el.querySelector('[data-queda]'), { ses } = p, e = ses.sala.estado;
    if (!q) return;
    const t = (performance.now() - p.ligada) / 1000, nome = nomeDe(ses.S, 1 - ses.eu);
    const texto = e === 'ligando' ? (t < ABRE_MAL ? `Ligando com ${nome}…` : 'A ligação direta não abriu. Rede de escola ou empresa costuma barrar: troquem de Wi-Fi ou usem a internet do celular.')
      : e === 'caiu' ? (t < GUARDA ? `${nome} caiu. O lugar fica guardado por ${Math.ceil(GUARDA - t)} s.` : `${nome} não voltou. Espere mais um pouco ou saia da sala.`) : '';
    q.hidden = !texto; if (texto && q.textContent !== texto) q.textContent = texto;
  }

  // O que toda tela da sala faz por quadro: redesenhar o que mudou, frases e gestos que passam, a
  // ligação ao vivo.
  function passo(dt, p) {
    let muda = false;
    if (p.suja) {
      // Com as abas indo e vindo o painel acha que é outra tela: o foco fica onde a pessoa o deixou.
      const { foco } = p; p.suja = false; flow.refresh();
      if (foco && p.foco !== foco && !flow.modals.length) flow.panel.focusId(foco);
    }
    for (const i of [0, 1]) {
      if (p.pose[i] && (p.pose[i].t -= dt) <= 0) { p.pose[i] = null; muda = true; }
      if (p.balao[i] && (p.balao[i].t -= dt) <= 0) { p.balao[i] = null; falas(p, flow.box); }
    }
    if (muda) flow.dress();
    if ((p.lento += dt) > 0.5) { p.lento = 0; poeSinal(flow.box, p.ses.sala); queda(p, flow.box); if (flow.modals.length) poeSinal(flow.panel.layer, p.ses.sala); }
  }
  function conta(p, el, dt) {
    const antes = Math.ceil(p.conta), n = Math.ceil(p.conta = Math.max(0, p.conta - dt)), e = el.querySelector('[data-conta]');
    if (n === antes) return;
    flow.play(n ? 'tab' : 'match');
    if (e) { e.textContent = n || 'Já!'; e.classList.remove('bate'); void e.offsetWidth; e.classList.add('bate'); }
  }

  // O par ou ímpar no tempo: três batidas de punho, as mãos abrem, a conta, quem ganhou.
  function impar(p, el) {
    const d = p.dec, c = el.querySelector('[data-impar]');
    if (!c || d.tipo !== 'par') return;
    const t = calmo.matches ? d.t + 1.9 : d.t, passo = t < 0.45 ? 0 : t < 0.9 ? 1 : t < 1.35 ? 2 : t < 1.8 ? 3 : t < 2.6 ? 4 : 5;
    if (passo !== d.passo) {
      if (passo > d.passo && d.passo >= 0) flow.play(passo < 4 ? 'change' : 'stamp', passo % 2 ? 1 : -1);
      d.passo = passo; c.className = `on-impar m${passo}`;
    }
    if (passo >= 4) { const D = p.ses.S.decisao; if (D) { c.classList.toggle('ganha-0', passo > 4 && D.vence === 0); c.classList.toggle('ganha-1', passo > 4 && D.vence === 1); if (passo > 4 && p.pinos.parede) { const v = p.pinos.parede.querySelector(`[data-nav="${CSS.escape(`c:${D.id}`)}"]`); if (v) v.classList.add('on-vale'); } } }
  }

  registerPlacar(flow, { topo, placa, baloes, falas, queda, conversa, pergunta, liga, passo, painel });
  registerMesa(flow, app, { topo, placa, baloes, falas, queda, conversa, pergunta, liga, passo, painel, abas, trocaAba, mudaTime, muda, acabou });
}
