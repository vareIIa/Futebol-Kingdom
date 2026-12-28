// Porta de entrada da carreira. As telas importam só daqui; a descrição de cada
// função, com exemplos, está em docs/carreira.md.
import { newWorld, startPlayer, startManager, startDuo, chama as chamaAlguem } from './flow.js';
import { clubChoices } from './manager-mode.js';
import { ovrAt } from './positions.js';
import * as deals from './deals.js';
import { acoes, closeLive } from './parceria.js';

// ---------- começar ----------

export const newSeed = () => (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
// Clubes para o técnico escolher. A mesma semente em newCareer dá o mesmo mundo.
export const worldPreview = (seed) => ({ seed, clubs: clubChoices(newWorld(seed)) });
// { mode: 'player' | 'manager' | 'dupla', seed, player | manager | jogadores: [a, b], clubId, options }
// 'dupla' devolve o mundo dos dois: quem o abre é a Parceria, e a carreira das telas é P.c.
export function newCareer({ mode, seed = newSeed(), player = null, manager = null, jogadores = null, clubId = 'mare', options = {} }) {
  if (mode === 'dupla') return startDuo(seed, jogadores, options);
  return mode === 'manager' ? startManager(seed, manager || {}, clubId, options) : startPlayer(seed, player || {}, options);
}

// ---------- o que muda a carreira do jogador ----------
// Na carreira de um, a função de sempre; numa vista ligada a uma Parceria, a mesma chamada vira ordem.
export const {
  advance, naoTerminei, choose, playScene, playGame, applyMatch, simulateMatch, answerRetire, skipTo, autoStep, setOptions,
  setTraining, askChance, setHire, buyAsset, claimMark, signOffer, declineOffer, negotiate, askRenewal, askOut,
  doAct, junto, visit, buy, use, sell, wear, barber, markRead, reply, post,
  marcaNoMural, sugereNoMural, tocaSemana, resolveSemana, viraSemana, largaMural, esperaProposta, compraNaFeira, gastaPonto,
} = acoes;

// ---------- carreira em dupla ----------
export { Parceria } from './parceria.js';
export { separa, podeChamar } from './flow.js';
// Carreira de um que passa a ser de dois: devolve o mundo da dupla, e a de um fica como estava.
export const chama = (c, jogador, semente = newSeed()) => chamaAlguem(c, jogador, semente);
export { duplaView } from './duo.js';

// ---------- andamento ----------
export { closeLive };
export { now, matchSpec, openLive, playLive, liveView, subLive, tacticsLive, becomeManager, takeJob, retrospect, VERSION, DEFAULT_OPTIONS } from './flow.js';

// ---------- jogador ----------
export { creationOptions, previewPlayer, nameAllowed, trainingOptions, chanceView, hiresView, assetsView, marksView, meView } from './player-mode.js';
export { askWeight } from './deals.js';
// Propostas abertas, de qualquer tipo (a renovação pedida fica aqui até assinar ou recusar).
export const myOffers = (c) => c.me.offers.map((o) => deals.offerView(c, o));

// ---------- vida fora de campo ----------
export {
  lifeView, cityView, placeView, shopView, paintCost, closetView, outfit, barberBill, phoneView, chatView, bankView, feedView, storyView,
} from './vida.js';

// ---------- terra batida: o bairro antes do contrato ----------
export { feiraView } from './rua.js';

// ---------- técnico ----------
export { lineupView, setLineup, setTactics, squadTraining, setSquadTraining, academyView, promote, dropYouth, bossView } from './manager-mode.js';
export { searchMarket, scout, wish, dealView, offerClub, offerPlayer, demandOf, renew, renewDemand, setListed, release, answerBid, bidsView, scoutView, KNOW } from './deals.js';
export { STYLES } from './lineup.js';
export const releaseCost = (c, id) => deals.releaseCost(c, c.players[id]);

// ---------- consultas ----------
export { hub, table, cup, calendar, weekGames, roundGames, clubCard, squad, playerCard, goalScorers, news, history, finances, money } from './views.js';
export { wageRoom } from './finance.js';
export { COMPS, CUP_STAGES, WEEKS, dateOf } from './calendar.js';
export { POS, ATTR_LABELS, FORMATION_NAMES, toSim } from './positions.js';
export { TRAITS, PERSONALITIES } from './players.js';
export { AWARD_LABEL } from './awards.js';
export { ROLES, infoOf as teamOf } from './match.js'; // teamOf(id): cores e escudo de clube, seleção ou time da peneira
export { FOCUS, INTENSITY } from './growth.js';

// Nota de um jogador numa posição, já com o desconto de quem está improvisado.
export const ovrFor = (c, id, pos) => Math.round(ovrAt(c.players[id], pos));

// ---------- partida rápida ----------
export { clubSquad } from './squads.js';

// ---------- salvamento ----------
export { SLOTS, listSaves, freeSlot, saveCareer, loadCareer, deleteSave, exportCareer, importCareer } from './save.js';
