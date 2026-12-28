// Dinheiro dos clubes: bilheteria, cotas, salários, prêmios e o acerto de fim de ano.
import { Math } from '../core/mat.js'; // (a conta é igual em qualquer navegador: a carreira em dupla precisa)
import { teamById } from '../data/teams.js';
import { clamp, hash } from './rng.js';
import { COMPS } from './calendar.js';

export const LEDGER = {
  cotas: 'Cotas de transmissão', bilheteria: 'Bilheteria', patrocinio: 'Patrocínio', premios: 'Premiação', vendas: 'Venda de jogadores',
  salarios: 'Salários', compras: 'Compra de jogadores', luvas: 'Luvas e comissões', base: 'Categorias de base', estrutura: 'Estrutura e dívida',
};
export function book(c, clubId, kind, v) {
  const k = c.clubs[clubId];
  k.money = Math.round(k.money + v); k.led[kind] = Math.round((k.led[kind] || 0) + v);
}

// Receita fixa do ano, paga em 28 parcelas semanais.
export const tvOf = (div) => (div === 1 ? 14e6 : 3.6e6);
export const sponsorOf = (club) => Math.round((club.div === 1 ? 3.4e6 : 1.1e6) * Math.exp((club.rep - (club.div === 1 ? 75 : 60)) * 0.055));
// Prêmio pela posição na liga, e por fase alcançada na copa.
export const leaguePrize = (div, pos) => (div === 1 ? [9, 6.5, 5, 4, 3.3, 2.7, 2.2, 1.7, 1, 0.8] : [3, 2.4, 1.6, 1.2, 1, 0.8, 0.7, 0.6, 0.5, 0.4])[pos - 1] * 1e6;
export const cupPrize = (stage, won) => [0, 0.25, 0.6, 1.2, 2.2, won ? 6 : 3][stage] * 1e6;

// Público e renda de um jogo.
export function gateOf(c, f) {
  if (f.k === 'NAT' || f.k === 'TRY') return { people: 0, money: 0 };
  const H = c.clubs[f.h], A = c.clubs[f.a], T = teamById(f.h);
  const derby = T.rival === f.a;
  const wave = (hash(c.seed, c.year, f.i, 'publico') % 100) / 100;
  const base = 0.34 + (H.rep - 50) / 130 + (H.fans - 50) / 160 + (A.rep - 60) / 260 + (derby ? 0.22 : 0) + (f.k === 'CUP' ? 0.04 + f.rd * 0.05 : 0) - (f.k === 'FRI' ? 0.3 : 0) + (wave - 0.5) * 0.12;
  const people = Math.round(T.stadium.capacity * clamp(base, 0.08, 1));
  return { people, money: Math.round(people * (H.div === 1 ? 36 : 21) * (derby || f.k === 'CUP' ? 1.2 : 1) * (f.k === 'FRI' ? 0.5 : 1)) };
}

export const payroll = (c, clubId) => c.clubs[clubId].squad.reduce((s, id) => s + c.players[id].wage, 0);
// Conta da semana: um quarto de mês de salário. Os cinco meses que faltam saem no acerto do ano.
export function weekMoney(c) {
  for (const k of Object.values(c.clubs)) {
    book(c, k.id, 'cotas', tvOf(k.div) / 28); book(c, k.id, 'patrocinio', sponsorOf(k) / 28);
    book(c, k.id, 'salarios', -payroll(c, k.id) / 4);
  }
}
export function yearEndMoney(c) {
  for (const k of Object.values(c.clubs)) {
    book(c, k.id, 'salarios', -payroll(c, k.id) * 5);
    book(c, k.id, 'base', -(k.div === 1 ? 1.1e6 : 0.35e6));
    // Caixa gordo vira obra; caixa no vermelho vira empréstimo de diretor. É o que
    // impede o dinheiro de crescer sem fim em trinta temporadas.
    const roof = (k.div === 1 ? 26e6 : 7e6) * Math.exp((k.rep - (k.div === 1 ? 75 : 60)) * 0.03);
    if (k.money > roof) book(c, k.id, 'estrutura', -(k.money - roof) * 0.6);
    if (k.money < 0) book(c, k.id, 'estrutura', -k.money * 0.8);
  }
}

// Folha por mês que a receita do clube aguenta: cotas, patrocínio e o que campo e campanha
// costumam render, mais uma parte do dinheiro guardado.
function sustain(k) {
  const pitch = k.div === 1 ? 10e6 * Math.exp((k.rep - 75) * 0.062) : 3.2e6 * Math.exp((k.rep - 60) * 0.045);
  return ((tvOf(k.div) + sponsorOf(k) + pitch) * 0.8 + Math.max(0, k.money) * 0.25) / 12;
}
// O teto da folha, que a diretoria fixa no primeiro dia e a cada virada de ano, já com o
// elenco pronto. Anda metade do caminho até o que a receita aguenta, sem pular: no máximo 25%
// para cima e 10% para baixo. E nunca nasce menor que a folha que já existe.
export function setCaps(c) {
  for (const k of Object.values(c.clubs)) {
    const pay = payroll(c, k.id), was = k.cap || pay;
    k.cap = Math.round(Math.max(clamp(was + (sustain(k) - was) * 0.5, was * 0.9, was * 1.25), pay * (k.money > 0 ? 1.04 : 1)));
  }
}

// O que o clube pode gastar em passe e o salário que ainda cabe na folha.
export function budgetOf(c, clubId) {
  const k = c.clubs[clubId], pay = payroll(c, clubId);
  return { money: k.money, transfer: Math.max(0, Math.round(k.money * 0.62)), payroll: pay, payrollCap: k.cap, wageRoom: Math.max(0, k.cap - pay) };
}
// O maior salário que o clube do usuário pode oferecer hoje. É a única conta: a mesa mostra e
// a recusa usa. id de quem já é da casa: o salário atual volta para a sobra, e a diretoria
// deixa passar 4% do teto para não perder ninguém. Arredonda para baixo no passo em que
// money() escreve: quem oferece o valor que leu na tela não pode ouvir não.
export function wageRoom(c, id = null) {
  const p = id && c.players[id], { payroll: pay, payrollCap: top, wageRoom: room } = budgetOf(c, c.clubId);
  const own = p && p.club === c.clubId ? p.wage : 0, v = own ? Math.max(0, top * 1.04 - pay) + own : room, step = v >= 1e6 ? 1e4 : v >= 1e4 ? 1e3 : 100;
  return Math.max(own, Math.floor(v / step) * step);
}
export const ledgerView = (c, clubId) => {
  const led = c.clubs[clubId].led;
  const rows = Object.keys(LEDGER).map((id) => ({ id, label: LEDGER[id], value: led[id] || 0 }));
  return { rows, total: rows.reduce((s, x) => s + x.value, 0), ...budgetOf(c, clubId), prizes: { liga: leaguePrize(c.clubs[clubId].div, 1), copa: cupPrize(5, true), copaNome: COMPS.CUP.name } };
};
