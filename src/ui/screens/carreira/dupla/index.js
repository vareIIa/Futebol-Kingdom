// A carreira em dupla nas telas. A sala (online/sala.js) chama app.dupla.entra(ses) quando os dois
// assinam a ficha, e recebe de volta 'sala' (voltar para a mesa) ou 'saiu'. Quem recarregou a página
// no meio de um jogo da carreira entra com o recado de quem ficou, e volta direto ao jogo.
//   ligacao.js  o outro: quem é, onde está, o que escolheu, a partida e os programas juntos
//   faixa.js    ele no pé da tela        pausa.js   a sala por cima da carreira, e o convite
//   espera.js   as paradas que só existem em dupla       pecas.js   rosto, votos e frases
import { button, esc, nameLines } from '../../../kit.js';
import { shirtName } from '../../../../data/craques.js';
import { abreConversa } from '../../online/painel.js';
import { teamOf } from '../pecas.js';
import { FaixaDupla } from './faixa.js';
import { Ligacao } from './ligacao.js';
import { criaPausa } from './pausa.js';
import { registerEspera } from './espera.js';

export function registerDupla(flow, app, run) {
  const { K } = run, faixa = new FaixaDupla(flow);
  // O kart, a altinha e a baliza que os dois foram jogar juntos (vida/jogo.js).
  run.jogoADois = (s) => { const D = run.dupla; return D && s.junto ? { elo: D.sala.elo, eu: D.eu, gente: D.gente, semente: s.semente } : null; };

  app.dupla = {
    ...criaPausa(flow, app, run),
    entra: (ses, recado = null) => new Promise((fim) => {
      const D = new Ligacao({ flow, app, run, ses, fim, recado });
      flow.reset('car-abrindo', { D });
      const nao = D.abre();
      if (nao) { flow.toast(nao, { type: 'erro', seconds: 6 }); D.sai('sala'); }
    }),
    liga: (D) => faixa.liga(D), solta: () => faixa.solta(),
    conversa: (D) => abreConversa(flow, D.ses, { gestos: false }),
    // Uma carreira só minha, tirada da dos dois. vaga: escreve por cima dela (o outro parou de jogar).
    async copia(D, vaga = null) {
      const slot = vaga || K.freeSlot();
      if (!slot) { flow.toast('As seis vagas estão cheias. Apague uma carreira antes.', { type: 'erro', seconds: 5 }); return; }
      if (!vaga && !(await flow.confirm({ title: 'Seguir sozinho?', text: `A carreira de vocês fica guardada como está. Na cópia, ${D.nome} vira um jogador como os outros.`, ok: 'Fazer a cópia', cancel: 'Esperar' }))) return;
      const c = K.separa(run.c, D.eu);
      D.sai('saiu');
      setTimeout(() => run.open(c, slot)); // depois que a sala acabar de se fechar
    },
  };

  // ---------- a abertura ----------

  // Os dois nomes no cartaz, enquanto as duas máquinas acertam a mesma carreira.
  const quem = ({ ses, C }) => {
    const G = C.qual === 'nova' ? null : C.guardadas.find((g) => g.id === C.qual);
    if (G) return ses.S.gente.map((_, i) => { const q = G.pessoa[i]; return { nome: G.nomes[q], look: G.looks[q], number: G.numeros[q], height: G.alturas[q], foot: G.pes[q], club: G.clubId }; });
    return ses.S.gente.map((g) => (g && g.craque ? { nome: shirtName(g.craque), look: g.craque.look, number: g.craque.number, height: g.craque.height, foot: g.craque.foot, club: null } : null));
  };
  flow.add('car-abrindo', {
    music: 'abertura',
    enter: (p) => { p.quem = quem(p.D); p.tarde = false; },
    render: ({ D, tarde }) => `<section class="tela dupla-abrindo"><div class="papel"><b>${D.C.qual === 'nova' ? 'Carreira nova' : 'De onde vocês pararam'}</b><p>${D.larguei ? `${esc(D.nome)} segue em campo. A carreira abre quando o jogo acabar.` : tarde ? `${esc(D.nome)} está demorando a abrir a carreira.` : 'Dois personagens, um mundo só.'}</p>${tarde ? button({ id: 'volta', act: 'volta', label: 'Voltar para a sala', first: true, ok: 'Voltar' }) : ''}</div><i class="carregando-barra"></i></section>`,
    act: { volta: (_, { D }) => D.sai('sala') },
    tick: (_, p) => { if (!p.tarde && p.D.demora) { p.tarde = true; flow.refresh(); } },
    back: ({ D }) => { D.sai('sala'); }, backLabel: 'Voltar para a sala',
    theme: (p) => { const g = p.quem.find(Boolean); return g && g.club ? teamOf(g.club) : null; },
    scene: (p) => {
      const L = p.quem.map((g, i) => g && { ...g, kit: teamOf(g.club || 'coletes').kit, gk: false, pose: i ? 'bracos_cruzados' : 'bola_no_braco', x: i ? 0.42 : -0.42, yaw: i ? -0.24 : 0.24 }).filter(Boolean), nomes = p.quem.filter(Boolean).flatMap((g) => nameLines(g.nome, 1));
      return { print: { kind: 'letras', lines: nomes, box: [0.042, 0.07, 0.958, 0.8] }, models: L, view: 'duelo', side: 'center', up: 0.02, zoom: 1.02, cut: false };
    },
  });
  registerEspera(flow, app, run);
}
