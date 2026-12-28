// Decisão automática para cada parada: o "simular até" das telas e o robô dos testes.
import { Math } from '../core/mat.js'; // (a conta é igual em qualquer navegador: a carreira em dupla precisa)
import { now, advance, choose, playScene, playGame, simulateMatch, signOffer, takeJob, answerRetire, marcaNoMural, sugereNoMural, tocaSemana, resolveSemana, viraSemana, esperaProposta } from './flow.js';
import { gastaPonto, melhorGrupo } from './rua.js';
import { offerView } from './deals.js';
import { eVista } from './duo.js';

const RANK = { reserva: 0, promessa: 1, rodizio: 2, titular: 3, estrela: 4 };
// Melhor proposta para quem quer jogar e ganhar bem, nessa ordem.
const taste = (o) => RANK[o.role] * 14 + o.club.rep * 0.9 + Math.log(Math.max(1, o.wage)) * 6;

// Resolve a parada atual com uma escolha sensata. pick(n): sorteio de quem quer
// decisões ao acaso (testes). Devolve o tipo da parada resolvida.
export function autoStep(c, pick = null) {
  const s = now(c);
  switch (s.type) {
    case 'espera': case 'sozinho': break;
    case 'tryout': case 'match': case 'rua-jogo': simulateMatch(c); break;
    case 'mural':
      if (s.dele === 'toca' || s.dele === 'resolve') { (s.dele === 'toca' ? tocaSemana : resolveSemana)(c); break; } // em dupla: o outro já fechou este plano
      if (pick) for (const t of [0, 1, 2]) { const k = s.cartazes.filter((q) => q.aberto && q.dias.includes(t)); if (pick(5)) marcaNoMural(c, k[pick(k.length)].id, { t, foco: s.grupos[pick(s.grupos.length)].id }); } else sugereNoMural(c);
      tocaSemana(c); break;
    case 'placar': while (c.me.rua.pontos) gastaPonto(c, melhorGrupo(c.players[c.me.id]).id); viraSemana(c); break;
    case 'event': {
      const safe = s.choices.map((x) => (x.gamble ? -0.5 : 0) + x.hints.reduce((v, h) => v + h.dir * h.size * (h.key === 'cash' || h.key === 'wage' ? 0.6 : h.key === 'hurt' ? -2 : 1), 0));
      choose(c, pick ? pick(s.choices.length) : safe.indexOf(Math.max(...safe))); break;
    }
    case 'scene': {
      const open = s.opcoes.filter((x) => x.can), sum = open.map((x) => x.hints.reduce((v, h) => v + h.dir * h.size, 0));
      playScene(c, (pick ? open[pick(open.length)] : open[sum.indexOf(Math.max(...sum))]).index); break;
    }
    case 'jogo': playGame(c); break;
    case 'offers': { const par = s.offers.find((o) => o.dele); if (par) { signOffer(c, par.id); break; } if (s.espera && (pick ? pick(3) === 0 : s.reason === 'cedo')) { esperaProposta(c); break; } const o = pick ? s.offers[pick(s.offers.length)] : s.offers.slice().sort((a, b) => taste(b) - taste(a))[0]; signOffer(c, o.id); break; }
    case 'offer': {
      const par = s.offers.find((o) => o.dele);
      if (par || s.dele) { if (par) signOffer(c, par.id); else advance(c); break; }
      const p = c.players[c.me.id], best = c.me.offers.filter((o) => o.kind === 'compra').map((o) => offerView(c, o)).sort((a, b) => taste(b) - taste(a))[0];
      const here = RANK[p.role] * 14 + c.clubs[p.club].rep * 0.9 + Math.log(Math.max(1, p.wage)) * 6;
      if (best && (pick ? pick(4) === 0 : taste(best) > here + 14)) signOffer(c, best.id);
      if (now(c).type === 'offer') advance(c);
      break;
    }
    case 'jobs': if (s.must || (pick && pick(3) === 0)) takeJob(c, s.jobs[pick ? pick(s.jobs.length) : 0].id); else advance(c); break;
    case 'retire': answerRetire(c, s.forced || (pick ? pick(4) === 0 : s.age >= 36)); break;
    case 'over': break;
    default: advance(c);
  }
  return s.type;
}
// Anda sozinho até uma parada interessante. until: 'jogo' (próxima partida),
// 'semana' (próxima central) ou 'temporada' (resumo do ano). Para sempre antes de
// uma escolha de contrato, demissão, convite ou aposentadoria. Cena da história só é
// resolvida sozinha no caminho longo, e fica guardada na linha do tempo.
const STOP = new Set(['offers', 'fired', 'jobs', 'retire', 'over', 'season', 'espera', 'sozinho']);
// Em dupla ninguém pula uma parada dos dois.
const DOS_DOIS = new Set(['tryout', 'match', 'rua-jogo', 'mural', 'placar', 'offer']), para = (c, s) => STOP.has(s.type) || (eVista(c) && DOS_DOIS.has(s.type));
export function skipTo(c, until) {
  const log = [];
  let s = now(c);
  if (para(c, s)) return { stop: s, log };
  for (let i = 0; i < 400; i++) {
    log.push(autoStep(c)); s = now(c);
    if (para(c, s) || (until !== 'temporada' && s.type === 'scene') || (until === 'jogo' && (s.type === 'match' || s.type === 'rua-jogo')) || (until === 'semana' && (s.type === 'week' || s.type === 'mural'))) break;
  }
  return { stop: s, log };
}
