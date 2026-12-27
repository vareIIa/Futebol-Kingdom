// Vagas de salvamento: seis carreiras inteiras e um índice leve para a lista.
import { store } from '../core/store.js';
import { VERSION } from './flow.js';
import { setCaps } from './finance.js';
import { adoptLife, lifeRecap } from './vida.js';
import { ageOf } from './players.js';
import { WEEKS, positionOf, roundsPlayed } from './calendar.js';

export const SLOTS = 6;
const INDEX = 'carreira.indice', key = (n) => `carreira.vaga.${n}`;
const valid = (n) => Number.isInteger(n) && n >= 1 && n <= SLOTS;

// Resumo de uma carreira, sem abrir o salvamento inteiro.
export function summaryOf(c) {
  const k = c.clubId ? c.clubs[c.clubId] : null, p = c.me ? c.players[c.me.id] : null;
  return {
    mode: c.mode, name: p ? p.name : c.boss.name, look: p ? p.look : c.boss.look, clubId: c.clubId, clubName: k ? k.name : null, div: k ? k.div : null, year: c.year, week: c.week, weekLabel: c.week ? WEEKS[c.week].label : 'Peneira',
    pos: p ? p.pos : null, number: p ? p.num : null, ovr: p ? p.ovr : null, age: p ? ageOf(p, c.year) : null, height: p ? p.height : null, foot: p ? p.foot : null, tablePos: k && roundsPlayed(c, k.id) ? positionOf(c, k.id) : null,
    seasons: c.history.length, titles: (c.me || c.boss).titles.length, over: !!c.over,
  };
}
// Lista fixa de seis: { slot, empty } ou { slot, savedAt, ...resumo }.
export function listSaves() {
  const idx = store.get(INDEX, {});
  return Array.from({ length: SLOTS }, (_, i) => (idx[i + 1] ? { slot: i + 1, empty: false, ...idx[i + 1] } : { slot: i + 1, empty: true }));
}
export const freeSlot = () => { const s = listSaves().find((x) => x.empty); return s ? s.slot : null; };

export function saveCareer(c, slot) {
  if (!valid(slot)) return { ok: false, message: 'Vaga de salvamento inválida.' };
  if (!store.set(key(slot), c)) return { ok: false, message: 'Não deu para salvar: o navegador está sem espaço. Apague uma carreira antiga.' };
  const idx = store.get(INDEX, {});
  idx[slot] = { savedAt: Date.now(), ...summaryOf(c) };
  if (!store.set(INDEX, idx)) return { ok: false, message: 'Não deu para salvar a lista de carreiras.' };
  return { ok: true, slot };
}
export function loadCareer(slot) {
  const raw = valid(slot) ? store.get(key(slot)) : null;
  return raw ? migrate(raw) : { ok: false, message: 'Essa vaga está vazia.' };
}
export function deleteSave(slot) {
  if (!valid(slot)) return { ok: false };
  store.remove(key(slot));
  const idx = store.get(INDEX, {}); delete idx[slot]; store.set(INDEX, idx);
  return { ok: true };
}

// Passo de cada versão para a seguinte. Mudou o formato do estado: suba VERSION em
// flow.js e escreva aqui como levar o salvamento anterior até ela.
const STEPS = {
  1: (c) => { setCaps(c); return c; }, // o teto da folha passou a ser guardado no clube (clubs[id].cap)
  2: (c) => { c.options.scenes = 'completas'; if (c.me) { adoptLife(c); if (c.over) c.over.life = lifeRecap(c); } return c; }, // a vida fora de campo (me.life)
  // Kart, baliza e altinha passaram a ser jogados: as voltas de antes eram sorteadas, não valem marca.
  3: (c) => { if (c.me) { Object.assign(c.me.life, { lap: 0, laps: 0, volta: null, placas: 0, grade: 4350, alta: 0 }); delete c.me.flags.recorde; } return c; },
};
export function migrate(raw) {
  if (!raw || typeof raw !== 'object' || !raw.v || !raw.clubs || !raw.players) return { ok: false, message: 'Esse arquivo não é uma carreira do Futebol Arcade.' };
  if (raw.v > VERSION) return { ok: false, message: 'Essa carreira foi salva numa versão mais nova do jogo. Atualize a página e tente de novo.' };
  const from = raw.v;
  let c = raw;
  while (c.v < VERSION) {
    const step = STEPS[c.v];
    if (!step) return { ok: false, message: 'Essa carreira é de uma versão antiga demais para abrir.' };
    c = step(c); c.v++;
  }
  return { ok: true, career: c, migrated: from !== VERSION };
}
export const exportCareer = (c) => JSON.stringify(c);
export function importCareer(text) {
  try { return migrate(JSON.parse(text)); } catch { return { ok: false, message: 'O arquivo está corrompido.' }; }
}
