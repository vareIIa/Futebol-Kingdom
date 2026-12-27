// Porta de entrada da carreira. As telas importam só daqui; a descrição de cada
// função, com exemplos, está em docs/carreira.md.
import { newWorld, startPlayer, startManager } from './flow.js';
import { clubChoices } from './manager-mode.js';
import { rngOf } from './rng.js';
import { ovrAt } from './positions.js';
import { DIFFICULTY } from '../config.js';
import * as deals from './deals.js';

// ---------- começar ----------

export const newSeed = () => (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
// Clubes para o técnico escolher. A mesma semente em newCareer dá o mesmo mundo.
export const worldPreview = (seed) => ({ seed, clubs: clubChoices(newWorld(seed)) });
// { mode: 'player' | 'manager', seed, player | manager, clubId, options }
export function newCareer({ mode, seed = newSeed(), player = null, manager = null, clubId = 'mare', options = {} }) {
  return mode === 'manager' ? startManager(seed, manager || {}, clubId, options) : startPlayer(seed, player || {}, options);
}
export function setOptions(c, o) {
  if (o.difficulty && DIFFICULTY[o.difficulty]) c.options.difficulty = o.difficulty;
  if (o.duration) c.options.duration = Math.max(120, Math.min(1200, Math.round(o.duration)));
  if (o.control === 'jogador' || o.control === 'time') c.options.control = o.control;
  if (o.scenes === 'completas' || o.scenes === 'resumo') c.options.scenes = o.scenes;
  return { ...c.options };
}

// ---------- andamento ----------
export { now, advance, choose, playScene, playGame, matchSpec, applyMatch, simulateMatch, openLive, playLive, liveView, subLive, tacticsLive, closeLive, answerRetire, becomeManager, takeJob, retrospect, VERSION, DEFAULT_OPTIONS } from './flow.js';
export { skipTo, autoStep } from './auto.js';

// ---------- jogador ----------
export { creationOptions, previewPlayer, nameAllowed, setTraining, trainingOptions, chanceView, askChance, hiresView, setHire, assetsView, buyAsset, marksView, claimMark, meView } from './player-mode.js';
export { signOffer, declineOffer } from './flow.js';
export { negotiate, askWeight } from './deals.js';
// Propostas abertas, de qualquer tipo (a renovação pedida fica aqui até assinar ou recusar).
export const myOffers = (c) => c.me.offers.map((o) => deals.offerView(c, o));
export const askRenewal = (c) => deals.askRenewal(c, rngOf(c));
export const askOut = (c, kind) => deals.askOut(c, kind);

// ---------- vida fora de campo ----------
export {
  lifeView, cityView, placeView, doAct, visit, shopView, buy, use, sell, paintCost, closetView, wear, outfit, barberBill, barber, phoneView, chatView, markRead, reply, bankView, feedView, post, storyView,
} from './vida.js';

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
