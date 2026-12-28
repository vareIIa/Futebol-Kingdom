// O resumo da semana no bairro: o que aconteceu em cada turno, o quanto ele cresceu e o ponto
// de nível para gastar. No fim, o que vem: outra semana, o telefone da padaria ou a peneira.
import { esc, button } from '../../../kit.js';
import { temaDaHora } from '../../../palco.js';
import { money, comma, plural, the } from '../pecas.js';
import { eu } from '../vida/elenco.js';
import { fama, medidas, nivel } from './pecas.js';
import { comVotos } from '../dupla/pecas.js';

const RES = { V: 'ganhou', E: 'empatou', D: 'perdeu' };
const DEPOIS = {
  mural: (s) => ['Voltar ao mural', `Faltam ${plural(s.semanas - s.semana, 'semana', 'semanas')}.`],
  teste: () => ['Atender o telefone', 'Tocou na padaria. O padeiro está com a mão no bocal, olhando para você.'],
  cedo: () => ['Ver quem é', 'Tem um homem de paletó no portão do terrão. Pergunta por você e pela sombra.'],
  peneira: () => ['Ir à peneira', 'Acabaram as semanas do mural. Segunda-feira tem peneira aberta no Bairro Novo.'],
};

export function registerPlacar(flow, app, run) {
  const { K } = run;

  // O que cada turno deixou, numa linha: título, o que rendeu e a frase dele.
  function linha(x) {
    const rende = [x.xp ? `+${x.xp} XP` : '', x.paga ? `+${money(x.paga)}` : '', x.folego ? `+${x.folego} de fôlego` : ''].filter(Boolean).join(' · ');
    const jogo = x.res ? `${RES[x.res]} ${x.placar[0]} a ${x.placar[1]}${x.pens ? ', nos pênaltis' : ''}, nota ${comma(x.nota)}` : '';
    const feitos = x.res ? [x.gols ? plural(x.gols, 'gol', 'gols') : '', x.passes ? plural(x.passes, 'passe para gol', 'passes para gol') : ''].filter(Boolean).join(' e ') : '';
    const texto = [x.res ? `Contra ${the(x.rival)}${feitos ? `, com ${feitos}` : ''}.` : '', x.frase].filter(Boolean).join(' '), olheiro = x.pede ? ` <b>${x.anotou ? 'O olheiro anotou.' : 'O olheiro fechou o caderno.'}</b>` : '';
    return `<li><small>${esc(x.dia)}</small><b>${esc(x.nome)}${x.foco ? `: <em>${esc(x.foco.toLowerCase())}</em>` : jogo ? `, <em>${esc(jogo)}</em>` : ''}</b><span class="ganhou num">${esc(rende)}</span><p>${esc(texto)}${olheiro}</p></li>`;
  }
  const pontos = (s) => (s.pontos ? `<div class="placar-pontos"><p><b>${s.subiu ? `Nível ${s.nivel}.` : 'Ponto guardado.'}</b> ${s.pontos === 1 ? 'Um ponto' : `${s.pontos} pontos`} para gastar: onde você quer crescer?</p>
    <div class="pontos" data-group="pontos" data-geo>${s.grupos.map((g, i) => button({ id: `p:${g.id}`, act: 'gasta', label: g.nome, small: true, first: !i, ok: 'Crescer aqui', data: { g: g.id } })).join('')}</div></div>` : '');
  const segue = () => { K.viraSemana(run.c); run.step(); };

  run.stop('placar', 'car-placar', {
    music: 'meio',
    enter: (p) => { p.s = run.s = K.now(run.c); }, releia: () => {},
    render: ({ s }) => {
      const [label, sub] = DEPOIS[s.adiante](s);
      return `<section class="tela tela-placar"><div></div><article class="folha papel"><header><h2>Semana ${s.semana}</h2><span>Geral ${s.ovr} · fôlego ${s.folego}% · ${money(s.cash)}</span></header>
        <ul class="placar-linhas">${s.linhas.map(linha).join('')}</ul>${nivel(s)}${fama(s)}${medidas(s, {}, true)}${pontos(s)}
        ${comVotos(run, 'vira', button({ id: 'segue', act: 'segue', label, sub, strong: true, first: !s.pontos, ok: 'Seguir', cls: 'botao-cheio' }))}</article></section>`;
    },
    act: {
      segue,
      gasta: (el, p) => { const r = K.gastaPonto(run.c, el.dataset.g); if (!r.ok) { flow.toast(r.message, { type: 'erro' }); return; } run.save(); p.s = run.s = K.now(run.c); flow.draw(p.s.pontos ? undefined : 'segue'); },
    },
    sons: { gasta: 'stamp' },
    start: segue, startLabel: ({ s }) => DEPOIS[s.adiante](s)[0], backLabel: 'Salvar e sair',
    theme: () => temaDaHora('tarde'),
    scene: () => ({ print: { kind: 'lugar', id: 'campinho', hora: 'tarde', paisagem: 'cidade', semente: 4 }, models: [eu(run, { pose: 'maos_cintura' })], view: 'corpo', side: -0.29, cut: false }),
  }, 'player');
}
