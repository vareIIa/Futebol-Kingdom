// O jogo no bairro. Antes: a papeleta do dia, com o que vale e o que o olheiro quer ver.
// Depois: a folha do resultado, com tudo que o jogo rendeu, e a taça para quem ganhou a Copa.
import { esc, button, fact } from '../../../kit.js';
import { glyph } from '../../../controls.js';
import { hex, themeOf } from '../../../theme.js';
import { temaDaHora } from '../../../palco.js';
import { teamOf, me, doll, beats, change, gauge, money, comma, the, narrow } from '../pecas.js';
import { comVotos, eleNaSumula, eleNoJogo, recado, semMim } from '../dupla/pecas.js';
import { placarDoJogo, sobeNota } from '../jogador/posjogo.js';
import { binho } from '../vida/elenco.js';
import { palcoDe } from './pecas.js';

const STATUS = { titular: 'Titular', banco: 'Banco' }, PALAVRA = { V: 'Vitória', E: 'Empate', D: 'Derrota' };
const NOTAS = ['O caderno dele está em branco.', 'Ele já tem uma anotação sua.', 'Ele já tem duas anotações suas.'];

export function registerDiaDeRua(flow, app, run) {
  const { K } = run;
  let jeito = 'jogar'; // o último escolhido abre com o foco

  // Ele e o Binho (ou o parceiro da dupla), com a camisa do time do bairro.
  const farda = (id, m) => ({ ...m, look: { ...m.look, outfit: 'uniforme', roupa: undefined }, kit: teamOf(id).kit });
  const dupla = (id, pose, dele = pose) => {
    const longe = narrow() ? 0.42 : 0.56, eu = me(run, { club: id, pose, x: -longe, yaw: 0.2 }), par = run.dupla ? doll(run, run.dupla.P.dele.me.id, { club: id }) : { ...farda(id, binho()), number: eu.number === 7 ? 10 : 7 };
    return [eu, { ...par, pose: dele, x: longe, z: -0.12, yaw: -0.2 }];
  };
  const lugar = (k, mais = {}) => { const [id, hora] = palcoDe(k); return { kind: 'lugar', id, hora, paisagem: 'cidade', semente: 4, ...mais }; };

  // ---------- antes ----------

  const conta = (s) => `<dl class="conta">${[['Experiência', `+${s.xp}`], ['Paga', s.paga[0] ? money(s.paga[0]) : '–'], ['Se ganhar', s.paga[1] ? `+${money(s.paga[1])}` : '–'], ['Fama', `+${s.fama}`]].map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${v}</dd></div>`).join('')}</dl>`;
  const pedido = (s) => (s.pede ? `<h3 class="secao">O olheiro está na beira</h3><ul class="metas"><li><span class="caixa"></span><p><b>${esc(s.pede.meta)}</b><small>Ele quer ${esc(s.pede.diz)}. ${NOTAS[s.notas]}</small></p></li></ul>${conta(s)}`
    : `<h3 class="secao">O que vale hoje</h3>${conta(s)}<p class="aparte">${esc(s.desc)}</p>`);
  // O que muda deste jogo para os outros, dito antes de entrar: com a bola rolando não há aviso de botão.
  const quente = () => `Drible, roubada e tabela enchem a barra do placar. Cheia, ${glyph('moral', flow.family)} esquenta a bola: gol vale dois.`;
  const REGRA = {
    futsal: () => `${quente()} Empate no fim: o próximo gol decide.`, golzinho: () => `Sem goleiro, só vale gol de perto. ${quente()}`,
    onze: () => 'Saiu no meio do jogo? O que você fez vale, e o resto sai na conta.',
  };
  function acoes(s) {
    const fora = semMim(run); if (fora) return `<section class="dia-acoes">${fora}</section>`;
    const D = run.dupla, at = (D && (D.votos()[0] || D.votos()[1])) || jeito, G = s.regra, quanto = G && G.gols ? `Até ${G.gols} gols` : s.role.minute ? 'A partir do segundo tempo' : `${Math.round((G ? G.tempo : run.c.options.duration) / 60)} minutos`;
    return `<section class="dia-acoes" data-group="acoes" data-wrap>${comVotos(run, 'jogar', button({ id: 'jogar', act: 'jogar', label: 'Jogar', sub: quanto, strong: at === 'jogar', first: at === 'jogar', ok: 'Jogar' }))}${comVotos(run, 'simular', button({ id: 'simular', act: 'simular', label: 'Só o resultado', sub: 'Na hora', strong: at === 'simular', first: at === 'simular', ok: 'Ver' }))}
      ${recado(run)}<p class="aparte">${REGRA[s.campo.modo]()}</p></section>`;
  }
  const resolve = (como) => () => { jeito = como; run.resolve(como); };

  run.stop('rua-jogo', 'car-rua-jogo', {
    music: 'meio',
    enter: (p) => { p.s = run.s = K.now(run.c); }, releia: () => {},
    render: ({ s }) => {
      const f = s.fixture, r = s.role;
      return `<section class="tela tela-dia rua-dia"><p class="tira papel dia-topo"><b>${esc(s.fase ? `${s.nome}: ${s.fase.toLowerCase()}` : s.nome)}</b> ${esc([`contra ${the(f.away.id)}`, s.quando, f.venue].join(' · '))}</p>
        <div class="dia-folha papel"><section class="dia-voce"><b class="dia-situacao">${STATUS[r.status]}</b><p>${esc(r.why)}</p>${gauge({ label: 'Fôlego', value: s.folego, note: `${s.folego}%`, low: s.folego < 50 })}${s.semPar ? `<p class="alerta"><b>Sem ${esc(s.semPar.nome.toLowerCase())}.</b> ${esc(s.semPar.efeito)}.</p>` : ''}${eleNoJogo(run, s)}</section>
        <section class="dia-metas">${pedido(s)}</section>${acoes(s)}</div></section>`;
    },
    act: { jogar: resolve('jogar'), simular: resolve('simular') },
    backLabel: 'Salvar e sair',
    theme: ({ s }) => temaDaHora(palcoDe(s.k)[1]),
    scene: ({ s }) => ({ print: lugar(s.k, { torcida: true }), models: dupla(s.fixture.home.id, s.k === 'pelada' ? 'maos_cintura' : 'perfilado', 'bracos_cruzados'), view: 'duelo', side: 'center', up: 0.075, zoom: 1.08, cut: false }),
  }, 'player');

  // ---------- depois ----------

  const verdade = (r) => (r.campeao ? 'Campeão da Copa do Bairro' : r.k !== 'copa' ? r.nome : r.res === 'V' ? `${r.fase}: passou` : `${r.fase}: eliminado`);
  // O olheiro escreveu ou fechou o caderno; e às vezes escreve outra coisa.
  function veredito(r) {
    if (!r.pede) return '';
    const p = r.pede.cumpriu ? 'Era o que ele tinha vindo ver.' : r.anotou ? 'Não foi o que ele pediu. Jogou tanto que ele escreveu assim mesmo.' : 'O homem do boné foi embora antes do apito.';
    return `<ul class="metas rua-veredito"><li class="${r.pede.cumpriu ? 'feito' : 'nao'}" data-em="1.2"${r.anotou ? ' data-som="stamp"' : ''}><span class="caixa"></span><p><b>${esc(r.pede.meta)}</b><small>${p}</small></p>${r.anotou ? `<em class="cumprido">Anotado, ${r.notas} de 3</em>` : '<em class="falhou">Fechou o caderno</em>'}</li></ul>`;
  }
  // Só o resultado: o gol dele (ou o passe) contado como foi.
  function lanceDele({ lances }) {
    const dele = (k) => lances.filter((q) => q.type === 'gol' && q[k] === run.c.me.id).pop(), q = dele('id') || dele('assist');
    return q ? `<p class="rua-linha" data-em="1"><b class="num">${q.min}’</b> ${esc(q.text)}</p>` : '';
  }
  function folha(out) {
    const r = out.rua, l = out.report.players[0].find((q) => q.id === run.c.me.id), nums = [[r.minutos, 'minutos'], [r.gols, r.gols === 1 ? 'gol' : 'gols'], [r.passes, r.passes === 1 ? 'passe para gol' : 'passes para gol'], [r.dribles, r.dribles === 1 ? 'drible' : 'dribles'], [l.tackles + l.interceptions, 'recuperadas']];
    const linhas = [r.sobe.length ? `Aprendeu ${r.sobe.slice(0, 3).map((x) => `<b>${esc(x.label.toLowerCase())}</b> (+${comma(x.delta)})`).join(', ')}.` : '', r.paga ? `Na mão: <b>${money(r.paga)}</b>.` : '', r.pancada ? `Levou uma pancada: <b>${r.pancada} de fôlego</b> a menos.` : ''].filter(Boolean).join(' ');
    return `${placarDoJogo(out.fixture)}<div class="pos-numeros">${nums.map(([v, k]) => fact(k, v)).join('')}</div>${lanceDele(out)}${veredito(r)}
      <div class="estados">${change({ label: 'Experiência', from: Math.max(0, r.xpAgora - r.xp), to: r.xpAgora, max: r.custo, at: 1.6 })}${change({ label: 'Fama', from: r.fama[0], to: r.fama[1], at: 1.75 })}</div>${eleNaSumula(run, out, 1.85)}${linhas ? `<p class="rua-linha" data-em="2">${linhas}</p>` : ''}`;
  }
  const segue = (p) => { if (p.out.rua.campeao) flow.replace('car-rua-taca', { out: p.out }); else run.step(); };

  run.screen('car-rua-fim', {
    enter: (p) => { p.t = 0; },
    render: ({ out }) => {
      const r = out.rua;
      return `<section class="tela tela-pos"><div class="pos-cartaz"><p class="tira papel"><b>${PALAVRA[r.res]}</b> ${esc(verdade(r))}</p><div class="pos-nota"><b class="num" data-nota="${r.nota}"></b><span>${out.best && out.best.id === run.c.me.id ? 'melhor em campo' : 'sua nota'}</span></div><p class="pos-frase">${esc(r.frase)}</p></div>
        <article class="folha papel pos-folha" style="--clube:${hex(themeOf(teamOf(out.fixture.home.id)).main)}">${folha(out)}${button({ id: 'next', act: 'next', label: 'Seguir', strong: true, first: true, ok: 'Seguir', cls: 'botao-cheio' })}</article></section>`;
    },
    mount: (p, el) => { beats(p, 0, el); sobeNota(p, el); },
    tick: (dt, p) => { if ((flow.wipe && !flow.wipe.done) || p.t > 3.5) return; beats(p, dt, flow.box, (s) => flow.play(s)); sobeNota(p, flow.box); },
    act: { next: (_, p) => segue(p) }, start: segue, startLabel: 'Seguir', back: (p) => segue(p), backLabel: 'Pular',
    theme: ({ out }) => temaDaHora(palcoDe(out.rua.k)[1]),
    scene: ({ out }) => ({ models: [me(run, { club: out.fixture.home.id, pose: out.rua.nota >= 7 || (out.rua.res === 'V' && out.rua.nota >= 6.3) ? 'comemora' : out.rua.res === 'D' ? 'maos_cintura' : 'bracos_cruzados' })], view: 'corpo', side: -0.375, cut: false }),
  });

  run.screen('car-rua-taca', {
    render: ({ out }) => `<section class="tela tela-taca"><div class="papel"><h1>Campeões do bairro</h1><p>${esc(`${out.fixture.home.name}, ${out.rua.placar[0]} a ${out.rua.placar[1]}${out.rua.pens ? ` (${out.rua.pens[0]} a ${out.rua.pens[1]} nos pênaltis)` : ''}. A taça não coube na estante: ficou em cima da geladeira. Quatro jogos de Copa, e você virou assunto de padaria.`)}</p>${button({ id: 'next', act: 'next', label: 'Voltar para casa a pé', strong: true, first: true, ok: 'Seguir' })}</div></section>`,
    act: { next: () => run.step() }, start: () => run.step(), startLabel: 'Seguir', back: () => run.step(), backLabel: 'Pular',
    theme: () => temaDaHora('manha'),
    scene: ({ out }) => ({ print: { kind: 'lugar', id: 'taca', hora: 'manha', paisagem: 'cidade', semente: 4 }, models: dupla(out.fixture.home.id, 'comemora'), view: 'duelo', side: 'center', up: 0.02, zoom: 0.95, cut: false }),
  });
}
