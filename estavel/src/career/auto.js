// Decisão automática para cada parada: o "simular até" das telas e o robô dos testes.
import { now, advance, choose, playScene, playGame, simulateMatch, signOffer, takeJob, answerRetire } from './flow.js';
import { offerView } from './deals.js';

const RANK = { reserva: 0, promessa: 1, rodizio: 2, titular: 3, estrela: 4 };
// Melhor proposta para quem quer jogar e ganhar bem, nessa ordem.
const taste = (o) => RANK[o.role] * 14 + o.club.rep * 0.9 + Math.log(Math.max(1, o.wage)) * 6;

// Resolve a parada atual com uma escolha sensata. pick(n): sorteio de quem quer
// decisões ao acaso (testes). Devolve o tipo da parada resolvida.
export function autoStep(c, pick = null) {
  const s = now(c);
  switch (s.type) {
    case 'tryout': case 'match': simulateMatch(c); break;
    case 'event': {
      const safe = s.choices.map((x) => (x.gamble ? -0.5 : 0) + x.hints.reduce((v, h) => v + h.dir * h.size * (h.key === 'cash' || h.key === 'wage' ? 0.6 : h.key === 'hurt' ? -2 : 1), 0));
      choose(c, pick ? pick(s.choices.length) : safe.indexOf(Math.max(...safe))); break;
    }
    case 'scene': {
      const open = s.opcoes.filter((x) => x.can), sum = open.map((x) => x.hints.reduce((v, h) => v + h.dir * h.size, 0));
      playScene(c, (pick ? open[pick(open.length)] : open[sum.indexOf(Math.max(...sum))]).index); break;
    }
    case 'jogo': playGame(c); break;
    case 'offers': { const o = pick ? s.offers[pick(s.offers.length)] : s.offers.slice().sort((a, b) => taste(b) - taste(a))[0]; signOffer(c, o.id); break; }
    case 'offer': {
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
const STOP = new Set(['offers', 'fired', 'jobs', 'retire', 'over', 'season']);
export function skipTo(c, until) {
  const log = [];
  let s = now(c);
  if (STOP.has(s.type)) return { stop: s, log };
  for (let i = 0; i < 400; i++) {
    log.push(autoStep(c)); s = now(c);
    if (STOP.has(s.type) || (until !== 'temporada' && s.type === 'scene') || (until === 'jogo' && s.type === 'match') || (until === 'semana' && s.type === 'week')) break;
  }
  return { stop: s, log };
}
