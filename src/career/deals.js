// Negociações do usuário. Na carreira de jogador, os clubes mandam proposta e ele
// discute o contrato. Na de técnico, ele procura o clube, depois o jogador, renova,
// vende e empresta. Toda conversa tem limite e paciência, que não aparecem.
import { Math } from '../core/mat.js'; // (a conta é igual em qualquer navegador: a carreira em dupla precisa)
import { POS, ovrAt } from './positions.js';
import { clamp, chance, int, real, weighted, hash, rngOf, sq as quad } from './rng.js';
import { ageOf, valueOf, fairWage, nice, money, playerView } from './players.js';
import { squadOf, moveTo, setRoles } from './world.js';
import { transfer, askingPrice, appeal, canLose, rankIn, keepersOf, MIN_SQUAD, MAX_SQUAD, MIN_GK } from './market.js';
import { budgetOf, book, wageRoom } from './finance.js';
import { windowOf, LAST_WEEK } from './calendar.js';
import { ROLES } from './match.js';
import { tell } from './news.js';
import { lanca } from './conta.js';
import { ofThe, toThe, inThe, does, cap } from './text.js';
import { eVista, nomes, outro, quem, vistas } from './duo.js';

const RANK = { reserva: 0, promessa: 1, rodizio: 2, titular: 3, estrela: 4 };
const CRESCEU = 1; // quanto a nota geral sobe para o olheiro cumprir a promessa
const myPlayer = (c) => c.players[c.me.id];
const frac = (...k) => (hash(...k) % 1000) / 1000;

// ==================== carreira de jogador ====================

// Papel que o clube enxerga para ele, comparando com quem já está na posição.
export function fairRole(c, clubId, p) {
  const sq = squadOf(c, clubId).filter((q) => q !== p);
  const same = sq.map((q) => ovrAt(q, p.pos)).sort((a, b) => b - a);
  const two = p.pos === 'ZAG' || p.pos === 'ATA' || p.pos === 'MC' ? 1 : 0;
  const top = sq.filter((q) => q.ovr > p.ovr).length;
  if (top < 2 && p.ovr >= (same[0] || 0)) return 'estrela';
  if (p.ovr >= (same[two] || 0) - 0.5) return 'titular';
  if (p.ovr >= (same[two] || 0) - 4) return 'rodizio';
  return ageOf(p, c.year) <= 20 ? 'promessa' : 'reserva';
}

// Custo anual do contrato para o clube: tudo vira a mesma moeda e dá para trocar
// salário por luvas, multa baixa por salário menor, e assim por diante.
const expected = (p) => (POS[p.pos].role === 'DF' ? 9 : POS[p.pos].role === 'FW' ? 14 : 9);
function costOf(c, p, t, base) {
  const y = base.wage * 12, value = Math.max(1, valueOf(p, c.year));
  return t.wage * 12 + t.luvas / Math.max(1, t.years) + t.bonus * expected(p)
    + (RANK[t.role] - RANK[base.role]) * 0.11 * y + Math.max(0, 1.9 - t.release / value) * 0.3 * y + Math.max(0, base.years - t.years) * 0.05 * y;
}

// Proposta de um clube ao personagem. kind: 'primeiro' | 'compra' | 'emprestimo'
// | 'renovacao' | 'livre'.
export function makeOffer(c, r, clubId, kind, { role = null, sweet = 1 } = {}) {
  const p = myPlayer(c), k = c.clubs[clubId], fair = role || fairRole(c, clubId, p);
  const rich = 1 + (k.rep - 65) / 90, fame = 1 + (c.me.fans - 50) / 400 + c.me.agent.level * 0.02;
  const wage = kind === 'emprestimo' ? p.wage : nice(Math.max(1500, fairWage(p, c.year) * rich * fame * sweet * real(r, 0.92, 1.08) * (0.88 + RANK[fair] * 0.05)));
  const o = {
    id: `o${c.nextId++}`, kind, club: clubId, role: fair, wage, years: kind === 'emprestimo' ? 0 : ageOf(p, c.year) >= 32 ? 1 : int(r, 2, 4),
    luvas: kind === 'emprestimo' ? 0 : nice(wage * real(r, 1.5, 4.5)), bonus: kind === 'emprestimo' ? 0 : nice(wage * real(r, 0.03, 0.07)),
    release: kind === 'emprestimo' ? 0 : nice(valueOf(p, c.year) * real(r, 1.8, 2.8)), fee: kind === 'compra' ? askingPrice(c, p) : 0,
    patience: 3, week: c.week, year: c.year, done: false,
  };
  o.base = { wage: o.wage, role: o.role, years: o.years };
  o.limit = Math.round(costOf(c, p, o, o.base) * (1.1 + r() * 0.22 + (c.me.agent.level - 1) * 0.025 + (k.div === 1 ? 0.03 : 0)));
  return o;
}
export const OFFER_KIND = { primeiro: 'Primeiro contrato', compra: 'Transferência', emprestimo: 'Empréstimo', renovacao: 'Renovação', livre: 'Contrato' };
export function offerView(c, o) {
  const p = myPlayer(c), k = c.clubs[o.club], back = POS[p.pos].role === 'DF';
  const rivals = squadOf(c, o.club).filter((q) => q !== p && (q.pos === p.pos || q.alt.includes(p.pos))).sort((a, b) => b.ovr - a.ovr).slice(0, 3).map((q) => ({ id: q.id, name: q.name, ovr: q.ovr, age: ageOf(q, c.year) }));
  const now = p.club && o.kind !== 'primeiro' ? { club: p.club, wage: p.wage, until: p.until, role: p.role } : null;
  return {
    id: o.id, kind: o.kind, kindLabel: OFFER_KIND[o.kind], club: { id: k.id, name: k.name, short: k.short, div: k.div, rep: k.rep, coach: k.coach.name },
    role: o.role, roleLabel: ROLES[o.role].label, roleDesc: ROLES[o.role].desc, wage: o.wage, years: o.years, until: o.kind === 'emprestimo' ? c.year : c.year + o.years,
    luvas: o.luvas, bonus: o.bonus, bonusLabel: back ? 'por jogo sem sofrer gol' : 'por gol ou assistência', release: o.release, fee: o.fee,
    ...(eVista(c) ? { sim: !!o.sim, dele: !!(parDe(c, o) || {}).sim } : null), // quem já assinou este pacote
    rivals, now, canTalk: o.kind !== 'emprestimo' && !o.done && o.patience > 0, final: !!o.done, patience: o.patience, pitch: pitchOf(c, o, p, rivals),
  };
}
function pitchOf(c, o, p, rivals) {
  const k = c.clubs[o.club], v = rivals[0];
  if (o.volto) return '“Eu disse que voltava.” O homem do boné trouxe o caderno, e desta vez uma caneta.';
  if (o.kind === 'emprestimo') return `${cap(does(k.id, 'quer', 'querem'))} você até o fim da temporada, com promessa de minutos.`;
  if (o.kind === 'renovacao') return c.me.trust >= 65 ? 'O clube quer você por mais tempo e chamou para conversar.' : 'O clube topa continuar, sem festa.';
  if (o.role === 'estrela') return `${k.coach.name} quer montar o time em volta de você.`;
  if (o.role === 'titular') return v ? `A vaga de ${v.name} é sua, se você quiser.` : 'A posição está vazia. Chega e joga.';
  if (o.role === 'rodizio') return v ? `Você divide a posição com ${v.name}.` : 'Entra no rodízio do elenco.';
  return k.div === 1 ? 'Elenco forte, estrutura boa e fila grande na sua frente.' : 'Chega para compor o elenco e aprender.';
}
const findOffer = (c, id) => c.me.offers.find((o) => o.id === id);

// Pedido completo e dentro do que existe: o que a pessoa não mexeu fica como na proposta.
const termsOf = (o, terms) => ({
  wage: Math.max(1000, Math.round(terms.wage ?? o.wage)), years: clamp(Math.round(terms.years ?? o.years), 1, 5), luvas: Math.max(0, Math.round(terms.luvas ?? o.luvas)),
  bonus: Math.max(0, Math.round(terms.bonus ?? o.bonus)), role: ROLES[terms.role] ? terms.role : o.role, release: Math.max(1, Math.round(terms.release ?? o.release)),
});
// Peso do pedido perto da proposta na mesa (1 = igual), para o diretor reagir enquanto
// se mexe nas cláusulas. Não diz até onde o clube vai.
export function askWeight(c, id, terms) {
  const o = findOffer(c, id), p = myPlayer(c);
  return o ? Math.round((costOf(c, p, termsOf(o, terms), o.base) / costOf(c, p, o, o.base)) * 100) / 100 : 1;
}

// Contraproposta do usuário. terms: { wage, years, luvas, bonus, role, release }
// (o que faltar fica como está). status: 'aceito' (as condições valem, falta
// assinar) | 'contraproposta' | 'final' (última palavra) | 'retirada'.
export function negotiate(c, id, terms) {
  const o = findOffer(c, id), p = myPlayer(c);
  if (!o) return { status: 'erro', message: 'Essa proposta não existe mais.' };
  if (o.kind === 'emprestimo') return { status: 'final', message: 'Empréstimo é pegar ou largar: o contrato continua sendo o do seu clube.', offer: offerView(c, o) };
  if (o.done || o.patience <= 0) return { status: 'final', message: 'O clube já deu a última palavra.', offer: offerView(c, o) };
  const t = termsOf(o, terms), cost = costOf(c, p, t, o.base), over = cost / o.limit;
  delete o.sim; // voltou a conversar: a assinatura cai
  if (RANK[t.role] - RANK[o.base.role] > 1) {
    o.patience--;
    return { status: o.patience > 0 ? 'contraproposta' : closeTalk(c, o), message: `${ROLES[t.role].label}? ${c.clubs[o.club].coach.name} riu, mas foi um riso educado. Esse papel ainda não é seu.`, offer: offerView(c, o) };
  }
  if (over <= 1) { Object.assign(o, t); return { status: 'aceito', message: over < 0.88 ? 'O diretor aceitou rápido demais. Talvez desse para pedir mais.' : 'Fechado. É só assinar.', offer: offerView(c, o) }; }
  o.patience -= over > 1.45 ? 2 : 1;
  if (o.patience <= 0) { const st = closeTalk(c, o); return { status: st, message: st === 'final' ? 'O diretor fechou a pasta: a última proposta está na mesa, sem conversa.' : `${cap(does(o.club, 'desistiu', 'desistiram'))} da negociação.`, offer: st === 'final' ? offerView(c, o) : null }; }
  // Anda na direção do pedido até onde o cofre deixa.
  for (let q = 0.7; q > 0.04; q -= 0.08) {
    const n = { ...t };
    for (const key of ['wage', 'luvas', 'bonus', 'release']) n[key] = nice(o[key] + (t[key] - o[key]) * q);
    n.years = q > 0.4 ? t.years : o.years; n.role = q > 0.5 ? t.role : o.role;
    if (costOf(c, p, n, o.base) <= o.limit * 0.97) { Object.assign(o, n); break; }
  }
  return { status: 'contraproposta', message: over > 1.45 ? 'O diretor pediu água. Isso não cabe na folha, mas ele melhorou um pouco a proposta.' : over > 1.15 ? 'Está longe do que o clube pode pagar. Veio uma contraproposta.' : 'Quase. O clube chegou mais perto.', offer: offerView(c, o) };
}
function closeTalk(c, o) {
  o.patience = 0;
  if (o.kind === 'primeiro' || o.kind === 'renovacao' || o.kind === 'livre' || eVista(c)) { o.done = true; return 'final'; } // em dupla ninguém derruba o pacote do outro
  c.me.offers = c.me.offers.filter((x) => x !== o);
  return 'retirada';
}

// Assina. Devolve { ok, message }.
export function acceptOffer(c, id) {
  const o = findOffer(c, id), p = myPlayer(c);
  if (!o) return { ok: false, message: 'Essa proposta não existe mais.' };
  const from = p.club, me = c.me;
  if ((o.kind === 'compra' || o.kind === 'emprestimo') && !windowOf(c.week)) return { ok: false, message: 'A janela fechou. Esse negócio só na próxima.' };
  if (o.kind === 'renovacao') {
    Object.assign(p, { wage: o.wage, until: c.year + o.years, rel: o.release, role: o.role });
    me.trust = clamp(me.trust + 4, 0, 100);
    tell(c, 'voce', `${p.name} renova até ${p.until}`, `Acordo ${inThe(from)}: ${money(o.wage)} por mês.`);
  } else {
    transfer(c, p, o.club, { fee: o.fee, wage: o.wage, years: o.years, role: o.role, release: o.release, loan: o.kind === 'emprestimo', number: me.wishNumber, quiet: true });
    me.trust = { estrela: 64, titular: 57, rodizio: 48, promessa: 43, reserva: 38 }[o.role];
    me.fans = o.kind === 'primeiro' ? 42 : clamp(40 + (me.fans - 45) * 0.4 + (o.fee > 5e6 ? 6 : 0), 25, 75);
    p.morale = clamp(p.morale + 6, 0, 99); me.wait = 0; me.chance = false; me.wantOut = null; c.clubId = o.club; me.clubSince = c.year;
    tell(c, 'voce', o.kind === 'emprestimo' ? `${p.name} vai emprestado ${toThe(o.club)}` : `${p.name} é ${o.kind === 'primeiro' ? 'a nova aposta' : 'reforço'} ${ofThe(o.club)}`,
      o.kind === 'emprestimo' ? `Fica até o fim da temporada. O passe continua ${inThe(from)}.` : `Contrato até ${p.until}${o.fee ? `, num negócio de ${money(o.fee)}` : ''}. Vai vestir a ${p.num}.`);
    me.newClub = true;
  }
  me.contract = { bonus: o.kind === 'emprestimo' ? (me.contract ? me.contract.bonus : 0) : o.bonus };
  const cut = 0.1;
  if (o.luvas) lanca(c, 'Luvas do contrato', o.luvas * (1 - cut));
  if (o.luvas && c.clubs[o.club]) book(c, o.club, 'luvas', -o.luvas);
  me.offers = o.kind === 'renovacao' ? me.offers.filter((x) => x !== o && x.kind !== 'renovacao') : [];
  return { ok: true, message: o.kind === 'renovacao' ? `Contrato renovado até ${p.until}.` : `Você é ${o.kind === 'emprestimo' ? 'jogador emprestado' : 'jogador'} ${ofThe(o.club)}. Camisa ${p.num}.` };
}
export function refuseOffer(c, id) {
  const o = findOffer(c, id);
  if (!o) return { ok: false, message: 'Essa proposta não existe mais.' };
  if (o.kind === 'primeiro' && c.me.offers.length === 1) return { ok: false, message: 'É a única proposta que sobrou. Sem clube não tem carreira.' };
  c.me.offers = c.me.offers.filter((x) => x !== o);
  if (o.kind === 'compra' && c.clubId) c.me.fans = clamp(c.me.fans + 2, 0, 100);
  return { ok: true, message: o.kind === 'compra' ? 'Proposta recusada. A torcida soube e gostou.' : 'Proposta recusada.' };
}

// Propostas que chegam numa semana de janela. Devolve as novas.
// “Volto no meio do ano”: o homem do boné, que viu o teste e não chamou (rua.js), cumpre na
// primeira semana da segunda janela. Traz proposta se você cresceu desde aquele dia.
function promessa(c, r) {
  const me = c.me, v = me.volto, p = myPlayer(c);
  if (!v || windowOf(c.week) !== 2) return [];
  me.volto = null;
  if (p.club === v.club || p.loan) return [];
  if (p.ovr < v.ovr + CRESCEU) { tell(c, 'voce', 'O homem do boné voltou', `Viu o jogo ${ofThe(p.club)} em pé, atrás do gol. Foi embora sem abrir o caderno.`); return []; }
  return [{ ...makeOffer(c, r, v.club, 'compra', { sweet: 1.1 }), volto: true }];
}
// Em dupla, o clube quer os dois: cada proposta de um tem a irmã do outro, do mesmo clube.
export const parDe = (c, o) => outro(c).me.offers.find((x) => x.club === o.club && x.kind === o.kind) || null;
// Refaz a mesa do outro com os clubes da de quem trouxe as propostas. role: o papel dele (null: o que o clube enxerga).
export function emPacote(c, r, lista, role = null) {
  const ele = outro(c);
  for (const o of lista) {
    const k = makeOffer(ele, r, o.club, o.kind, { role: role && role(o), sweet: 1.06 });
    if (o.kind === 'primeiro') k.years = k.base.years = o.years; // o primeiro contrato dos dois acaba junto
    ele.me.offers.push(k);
  }
}
// Mesa de primeiro contrato: valem os clubes de quem trouxe as propostas, com o mesmo papel para o outro.
export function mesaDosDois(c) { const ele = outro(c); ele.me.offers = []; emPacote(c, rngOf(ele), c.me.offers, (o) => o.role); }
// A semana de janela da dupla: um chama a atenção por vez, e o clube leva os dois se couber no caixa.
export function propostasDaDupla(c) {
  for (const v of c.week % 2 ? vistas(c) : vistas(c).reverse()) {
    const ele = outro(v), p = myPlayer(v), q = myPlayer(ele), nova = offersWeek(v, rngOf(v)), cabe = nova.filter((o) => budgetOf(c, o.club).transfer * 1.4 > (askingPrice(c, p) + askingPrice(c, q)) * 0.6);
    if (nova.length) v.me.offers = v.me.offers.filter((o) => !nova.includes(o) || cabe.includes(o));
    if (!cabe.length) continue;
    emPacote(v, rngOf(ele), cabe);
    if (ele.me.volto && cabe.some((o) => o.club === ele.me.volto.club)) ele.me.volto = null;
    return vistas(c).flatMap((x) => x.me.offers.filter((o) => cabe.some((k) => k.club === o.club && k.kind === o.kind)));
  }
  return [];
}
export function offersWeek(c, r) {
  const p = myPlayer(c), me = c.me, out = me.volto ? promessa(c, r) : [];
  if (out.length) { me.offers.push(...out); return out; }
  if (!windowOf(c.week) || p.loan || !p.club || me.offers.filter((o) => o.kind !== 'renovacao').length >= 3 || me.clubSince === c.year && !me.wantOut && c.week < 14) return out;
  const cur = c.clubs[p.club], s = [p.lg, p.cp], mins = s[0][2] + s[1][2], games = c.season.fx.filter((f) => f.s && f.k !== 'FRI' && (f.h === p.club || f.a === p.club)).length;
  const share = games ? mins / (games * 90) : ROLES[p.role].share, age = ageOf(p, c.year);
  const heat = 0.1 + (p.form - 6.4) * 0.16 + (me.fans - 50) / 300 + me.agent.level * 0.035 + (me.wantOut === 'transferencia' ? 0.38 : 0) + (p.until <= c.year ? 0.15 : 0);
  if (chance(r, clamp(heat, 0.04, 0.8))) {
    const list = Object.values(c.clubs).filter((k) => k.id !== p.club && !me.offers.some((o) => o.club === k.id) && !(me.said || []).includes(`${c.year}-${windowOf(c.week)}-${k.id}`) && budgetOf(c, k.id).transfer * 1.4 > askingPrice(c, p) * 0.6);
    const fit = (k) => { const lvl = squadOf(c, k.id).reduce((q, x) => q + x.ovr, 0) / k.squad.length; const d = p.ovr + (age <= 22 ? (p.pot - p.ovr) * 0.22 : 0) - lvl; return d < -3 ? 0 : Math.exp(-quad((k.rep - cur.rep - 5) / 11)) + 0.03; };
    const k = weighted(r, list, fit);
    if (k) out.push(makeOffer(c, r, k.id, 'compra', { sweet: 1.08 }));
  }
  if (!out.length && !eVista(c) && age <= 23 && share < 0.35 && p.until > c.year && chance(r, me.wantOut === 'emprestimo' ? 0.7 : 0.25)) {
    const list = Object.values(c.clubs).filter((k) => k.id !== p.club && k.rep < cur.rep && k.squad.length < MAX_SQUAD && ['titular', 'estrela', 'rodizio'].includes(fairRole(c, k.id, p)));
    const k = weighted(r, list, (x) => quad(x.rep / 60));
    if (k) out.push(makeOffer(c, r, k.id, 'emprestimo'));
  }
  for (const o of out) { me.offers.push(o); (me.said ||= []).push(`${c.year}-${windowOf(c.week)}-${o.club}`); }
  return out;
}
// Pedidos do personagem à diretoria. Devolve { ok, message }.
export function askRenewal(c, r) {
  const me = c.me, p = myPlayer(c);
  if (!p.club || p.loan) return { ok: false, message: p.loan ? 'Você está emprestado: renovação é com o clube dono do passe.' : 'Você está sem clube.' };
  if (me.offers.some((o) => o.kind === 'renovacao')) return { ok: false, message: 'Já existe uma proposta de renovação na mesa.' };
  if (me.askedAt && me.askedAt + 7 > c.year * 100 + c.week) return { ok: false, message: 'A diretoria pediu um tempo. Tente daqui a algumas semanas.' };
  me.askedAt = c.year * 100 + c.week;
  if (p.until - c.year >= 3) return { ok: false, message: `Seu contrato vai até ${p.until}. O clube não vê pressa.` };
  if (me.trust < 34) { me.trust = clamp(me.trust - 2, 0, 100); return { ok: false, message: 'O técnico não deu o aval. Jogue mais e volte a pedir.' }; }
  me.offers.push(makeOffer(c, r, p.club, 'renovacao', { sweet: 0.95 + me.trust / 500 }));
  return { ok: true, message: 'A diretoria mandou uma proposta de renovação.' };
}
export function askOut(c, kind) {
  const me = c.me, p = myPlayer(c);
  if (!p.club) return { ok: false, message: 'Você está sem clube.' };
  if (kind && p.loan) return { ok: false, message: 'Você já está emprestado. Espere o fim da temporada.' };
  if (kind === me.wantOut) return { ok: false, message: 'Esse pedido já foi feito.' };
  if (kind === 'emprestimo' && eVista(c)) return { ok: false, message: `Empréstimo leva um só, e ${nomes(c)[1 - quem(c)]} ficaria. Em dupla não tem.` };
  me.wantOut = kind || null;
  if (kind === 'transferencia') { me.trust = clamp(me.trust - 12, 0, 100); me.fans = clamp(me.fans - 10, 0, 100); tell(c, 'voce', `${p.name} pede para sair`, `O pedido chegou à diretoria ${ofThe(p.club)}. A torcida não gostou.`); return { ok: true, message: 'Pedido feito. As propostas devem aparecer na próxima janela.' }; }
  if (kind === 'emprestimo') { me.trust = clamp(me.trust - 2, 0, 100); return { ok: true, message: 'O clube topa emprestar se aparecer interessado com lugar no time.' }; }
  me.trust = clamp(me.trust + 3, 0, 100);
  return { ok: true, message: 'Pedido retirado. O técnico disse que nem tinha ficado sabendo.' };
}

// ==================== carreira de técnico ====================

const boss = (c) => c.boss;
const club = (c) => c.clubs[c.clubId];

// ---------- observação ----------

export const KNOW = ['Só de nome', 'Relatório curto', 'Bem observado', 'Ficha completa'];
const SPREAD = [9, 5, 2, 0];
// Do craque todo mundo já ouviu falar; o resto depende de observação (0 a 3).
const knownOf = (c, p) => clamp(Math.max(boss(c).scout.know[p.id] || 0, p.ovr >= 82 ? 2 : p.ovr >= 76 ? 1 : 0), 0, 3);
// O que o clube sabe de um jogador: do próprio elenco, tudo; dos outros, faixas que
// apertam com a observação. A faixa é fixa por jogador: olhar de novo não ajuda.
export function knownView(c, p) {
  const v = playerView(c, p), own = p.club === c.clubId, lvl = own ? 3 : knownOf(c, p);
  const w = SPREAD[lvl], a = Math.round(w * frac(p.id, 'o')), b = Math.round((w + 3 * (w > 0)) * frac(p.id, 'q'));
  v.known = lvl; v.knownLabel = KNOW[lvl];
  v.ovrRange = [Math.max(1, p.ovr - a), Math.min(99, p.ovr - a + w)];
  v.potRange = [Math.max(v.ovrRange[0], p.pot - b), Math.min(99, p.pot - b + w + 3 * (w > 0))];
  if (lvl < 3) {
    v.ovr = null; v.pot = null;
    v.attrs = v.attrs.map((x) => ({ ...x, value: null, bar: 0, range: lvl === 0 ? null : [Math.max(1, x.value - Math.round(w * frac(p.id, x.id))), Math.min(99, x.value - Math.round(w * frac(p.id, x.id)) + w)] }));
    if (lvl === 0) { v.personality = null; v.traits = []; }
    const mid = (v.ovrRange[0] + v.ovrRange[1]) / 2;
    v.value = nice(v.value * (1 + (mid - p.ovr) * 0.06));
  }
  v.price = p.club && !own ? nice(askingPrice(c, p) * (lvl === 3 ? 1 : 0.85 + 0.3 * frac(p.id, 'preco'))) : 0;
  v.wish = boss(c).scout.wish.includes(p.id); v.watching = boss(c).scout.jobs.some((j) => j.id === p.id);
  return v;
}
// Busca com filtros: { text, pos, line, ageMin, ageMax, ovrMin, priceMax, div, status, sort, limit }.
// status: 'livre' | 'lista' (à venda) | 'emprestimo' | 'interesse'. A nota usada é a que o clube conhece.
export function searchMarket(c, q = {}) {
  const txt = q.text ? q.text.toLowerCase() : null, out = [];
  for (const p of Object.values(c.players)) {
    if (p.club === c.clubId || p.loan) continue;
    const age = ageOf(p, c.year);
    if (q.pos && p.pos !== q.pos && !p.alt.includes(q.pos)) continue;
    if (q.line && POS[p.pos].role !== q.line) continue;
    if ((q.ageMin && age < q.ageMin) || (q.ageMax && age > q.ageMax)) continue;
    if (txt && !`${p.name} ${p.first} ${p.last}`.toLowerCase().includes(txt)) continue;
    if (q.div && (!p.club || c.clubs[p.club].div !== q.div)) continue;
    if (q.status === 'livre' && p.club) continue;
    if (q.status === 'lista' && !p.listed) continue;
    if (q.status === 'emprestimo' && !loanable(c, p)) continue;
    if (q.status === 'interesse' && !boss(c).scout.wish.includes(p.id)) continue;
    const v = knownView(c, p);
    v.mid = (v.ovrRange[0] + v.ovrRange[1]) / 2; v.top = (v.potRange[0] + v.potRange[1]) / 2;
    if (q.ovrMin && v.ovrRange[1] < q.ovrMin) continue;
    if (q.priceMax && v.price > q.priceMax) continue;
    out.push(v);
  }
  const key = { nota: (v) => v.mid, potencial: (v) => v.top, preco: (v) => -v.price, idade: (v) => -v.age }[q.sort] || ((v) => v.mid);
  out.sort((a, b) => key(b) - key(a) || (a.id < b.id ? -1 : 1));
  return { total: out.length, list: out.slice(0, q.limit || 40) };
}
export const SCOUTS = 3;
export function scout(c, id) {
  const S = boss(c).scout;
  if (!c.players[id]) return { ok: false, message: 'Jogador não encontrado.' };
  if (S.jobs.some((j) => j.id === id)) return { ok: false, message: 'Já tem um observador nesse caso.' };
  if ((S.know[id] || 0) >= 3) return { ok: false, message: 'A ficha dele já está completa.' };
  if (S.jobs.length >= SCOUTS) return { ok: false, message: 'Os três observadores estão na estrada. Espere um voltar.' };
  S.jobs.push({ id, left: 3 });
  return { ok: true, message: `Observador a caminho. Um relatório por semana, por até três semanas.` };
}
export function scoutWeek(c) {
  const S = boss(c).scout;
  for (const j of S.jobs) { S.know[j.id] = Math.min(3, (S.know[j.id] || 0) + 1); j.left--; }
  S.jobs = S.jobs.filter((j) => c.players[j.id] && S.know[j.id] < 3 && j.left > 0);
}
// Quem está sendo observado e quantos observadores sobram.
export function scoutView(c) {
  const S = boss(c).scout, jobs = S.jobs.filter((j) => c.players[j.id]);
  return { free: SCOUTS - S.jobs.length, jobs: jobs.map((j) => { const p = c.players[j.id]; return { id: p.id, name: p.name, clubId: p.club, left: j.left, known: knownOf(c, p) }; }), wish: S.wish.filter((id) => c.players[id]) };
}
export function wish(c, id, on = true) {
  const S = boss(c).scout;
  S.wish = S.wish.filter((x) => x !== id); if (on && S.wish.length < 30) S.wish.push(id);
  return S.wish.slice();
}

// ---------- comprar ----------

export const loanable = (c, p) => !!p.club && p.club !== c.clubId && !p.loan && p.until > c.year && ageOf(p, c.year) <= 24 && rankIn(c, p) > 11 && canLose(c, p);
const newDeal = () => ({ stage: 'clube', kind: 'compra', patience: 3, ask: 0, floor: 0, fee: 0, talk: 3 });
const dealOf = (c, id) => (boss(c).deals[id] ||= newDeal());
const stale = (c, d) => d.coolUntil && d.coolUntil > c.year * 100 + c.week;

// Barreiras comuns a qualquer chegada; null se pode.
export function blockBuy(c, p, kind = 'compra') {
  if (p.club === c.clubId) return 'Ele já é seu.';
  if (p.club && !windowOf(c.week)) return 'A janela está fechada. Fora dela, só jogador sem clube.';
  if (club(c).squad.length >= MAX_SQUAD) return `O elenco está no limite de ${MAX_SQUAD}. Libere alguém antes.`;
  if (p.loan) return 'Ele está emprestado até o fim da temporada.';
  if (p.club && !canLose(c, p, MIN_SQUAD)) return `${cap(does(p.club, 'não pode', 'não podem'))} perder ninguém dessa posição agora.`;
  if (p.moved === c.year) return 'Ele acabou de trocar de clube e só pode sair na próxima temporada.';
  if (kind === 'emprestimo' && !loanable(c, p)) return p.club ? 'O clube não empresta esse jogador.' : 'Está sem clube: não há quem empreste. É só contratar.';
  return null;
}
const noRoom = (c) => (wageRoom(c) ? `A folha só comporta mais ${money(wageRoom(c))} por mês.` : 'A folha está no teto. Venda ou libere alguém antes.');
// O que convém saber antes de acertar com o clube dele: o salário não vai caber, ou ele não
// quer vir. null = nada a avisar.
function wageWarn(c, p, kind) {
  const room = wageRoom(c), tell = (w, verb) => (w > room ? `${verb} ${money(w)} por mês, e ${room ? `na folha só cabem ${money(room)}` : 'a folha está no teto'}.` : null);
  if (kind === 'emprestimo') return tell(p.wage, `${p.name} ganha`);
  const asks = ['estrela', 'titular', 'rodizio', 'reserva'].flatMap((role) => [1, 2, 3, 4, 5].map((years) => wageFor(c, p, role, years))).filter(Boolean);
  return asks.length ? tell(Math.min(...asks), `Sem luvas, ${p.name} não vem por menos de`) : `${p.name} não tem vontade de jogar ${inThe(c.clubId)} agora.`;
}
const TIRED = 'O outro clube não quer mais ouvir falar disso por enquanto.';
// Como está a conversa por um jogador e o que impede cada modalidade. Só leitura: não abre
// conversa nenhuma. O piso do clube (floor) fica de fora de propósito. warn e warnLoan são
// avisos, não proibições: dá para abrir espaço na folha antes de falar com o jogador.
export function dealView(c, id) {
  const p = c.players[id];
  if (!p) return null;
  const { stage, kind, fee, ask, patience, talk, coolUntil } = boss(c).deals[id] || newDeal(), tired = stale(c, { coolUntil }) ? TIRED : null;
  return { blocked: blockBuy(c, p, 'compra') || tired, blockedLoan: blockBuy(c, p, 'emprestimo') || tired, warn: wageWarn(c, p, 'compra'), warnLoan: wageWarn(c, p, 'emprestimo'), stage, kind, fee, ask, patience, talk };
}
// Primeiro passo: proposta ao clube. { kind, fee }. status: 'aceito' (falar com o
// jogador) | 'contraproposta' (ask) | 'recusado' | 'bloqueado'.
export function offerClub(c, id, { kind = 'compra', fee = 0 } = {}) {
  const p = c.players[id];
  if (!p) return { status: 'bloqueado', message: 'Jogador não encontrado.' };
  const no = blockBuy(c, p, kind);
  if (no) return { status: 'bloqueado', message: no };
  const d = dealOf(c, id);
  if (stale(c, d)) return { status: 'bloqueado', message: TIRED };
  d.coolUntil = 0; d.kind = kind;
  if (!p.club) { d.stage = 'jogador'; d.fee = 0; return { status: 'aceito', message: 'Está sem clube: é só acertar com ele.', demand: demandOf(c, id) }; }
  if (kind === 'emprestimo' && p.wage > wageRoom(c)) return { status: 'bloqueado', message: wageWarn(c, p, kind) };
  if (kind === 'emprestimo') { d.stage = 'jogador'; d.fee = 0; return { status: 'aceito', message: `${cap(does(p.club, 'libera', 'liberam'))} até o fim da temporada. Você paga o salário dele: ${money(p.wage)} por mês.`, demand: demandOf(c, id) }; }
  fee = Math.round(fee);
  if (fee > budgetOf(c, c.clubId).transfer) return { status: 'bloqueado', message: `A diretoria só libera ${money(budgetOf(c, c.clubId).transfer)} para contratações.` };
  const price = askingPrice(c, p);
  d.floor = Math.round(price * (0.84 + 0.12 * frac(c.seed, c.year, id, 'piso')));
  if (!d.ask) d.ask = nice(price * (1.08 + 0.16 * frac(c.seed, c.year, id, 'pedida')));
  if (fee >= d.floor || (p.rel && fee >= p.rel)) { d.stage = 'jogador'; d.fee = fee; return { status: 'aceito', message: fee >= d.ask ? `${cap(does(p.club, 'aceitou', 'aceitaram'))} na hora.` : `Depois de um cafezinho, ${does(p.club, 'aceitou', 'aceitaram')} ${money(fee)}.`, demand: demandOf(c, id) }; }
  const k = fee / d.floor;
  d.patience -= k < 0.55 ? 2 : 1;
  if (d.patience <= 0) { cool(c, id, d); return { status: 'recusado', message: k < 0.55 ? `${cap(does(p.club, 'achou', 'acharam'))} a proposta uma piada. Conversa encerrada.` : `${cap(does(p.club, 'encerrou', 'encerraram'))} a conversa. Dá para tentar de novo em algumas semanas.` }; }
  d.ask = nice(Math.max(d.floor, d.ask - (d.ask - Math.max(fee, d.floor * 0.8)) * 0.42));
  return { status: 'contraproposta', ask: d.ask, patience: d.patience, message: k < 0.55 ? `Bem longe. ${cap(does(p.club, 'pede', 'pedem'))} ${money(d.ask)}.` : k < 0.85 ? `${cap(does(p.club, 'quer', 'querem'))} ${money(d.ask)}.` : `Falta pouco: ${does(p.club, 'fecha', 'fecham')} por ${money(d.ask)}.` };
}
function cool(c, id, d) { Object.assign(d, { stage: 'clube', patience: 3, talk: 3, ask: 0, fee: 0, coolUntil: c.year * 100 + c.week + 6 }); }

// Salário que ele aceita para um papel e um tempo de contrato; null se não vem.
function wageFor(c, p, role, years, luvas = 0) {
  const fair = fairWage(p, c.year), dest = c.clubId, own = p.club === dest;
  const want = own ? 0.5 : 0.5 + (p.club ? 0.03 : -0.05), age = ageOf(p, c.year);
  const sweet = luvas / Math.max(1, fair * 12 * years) * 0.9 + (age >= 30 ? (years - 2) * 0.02 : age <= 23 ? (2 - years) * 0.015 : 0);
  for (let k = 0.7; k <= 2.05; k += 0.05) {
    const w = fair * k, pull = own ? 0.5 + (k - 1) * 0.9 + (p.morale - 55) / 220 + (p.per === 'fiel' ? 0.1 : p.per === 'ambicioso' ? -0.08 : 0) + (RANK[role] - RANK[p.role]) * 0.07 : appeal(c, p, dest, role, w);
    if (pull + sweet >= want) return nice(w);
  }
  return null;
}
// O que ele pede para cada papel (para a tela sugerir um ponto de partida).
export function demandOf(c, id) {
  const p = c.players[id], years = ageOf(p, c.year) >= 32 ? 1 : 3;
  const list = ['estrela', 'titular', 'rodizio', 'reserva'].map((role) => { const w = wageFor(c, p, role, years); return { role, label: ROLES[role].label, wage: w && nice(w * 1.12) }; });
  return { years, roles: list, fair: fairWage(p, c.year), willing: list.some((x) => x.wage) };
}
// Segundo passo: contrato com o jogador. { wage, years, role, luvas }.
export function offerPlayer(c, id, { wage, years = 3, role = 'rodizio', luvas = 0 }) {
  const p = c.players[id], d = boss(c).deals[id];
  if (!p || !d || d.stage !== 'jogador') return { status: 'bloqueado', message: 'Acerte primeiro com o clube dele.' };
  const no = blockBuy(c, p, d.kind);
  if (no) return { status: 'bloqueado', message: no };
  if (d.kind === 'emprestimo') {
    if (appeal(c, p, c.clubId, role) < 0.4) { cool(c, id, d); return { status: 'recusado', message: `${p.name} prefere brigar por espaço onde está.` }; }
    return close(c, p, d, { role });
  }
  years = clamp(Math.round(years), 1, 5); wage = Math.round(wage || 0); luvas = Math.max(0, Math.round(luvas));
  const B = budgetOf(c, c.clubId);
  if (d.fee + luvas > B.transfer) return { status: 'bloqueado', message: `Passe e luvas somam ${money(d.fee + luvas)}. A diretoria libera ${money(B.transfer)}.` };
  if (wage > wageRoom(c)) return { status: 'bloqueado', message: noRoom(c) };
  const need = wageFor(c, p, role, years, luvas);
  if (!need) { d.talk--; if (d.talk <= 0) cool(c, id, d); return { status: d.talk > 0 ? 'contraproposta' : 'recusado', message: `${p.name} não se vê ${inThe(c.clubId)} como ${ROLES[role].label.toLowerCase()}.` }; }
  if (wage >= need) return close(c, p, d, { wage, years, role, luvas });
  d.talk -= wage < need * 0.6 ? 2 : 1;
  if (d.talk <= 0) { cool(c, id, d); return { status: 'recusado', message: `${p.name} agradeceu e desligou o telefone.` }; }
  return { status: 'contraproposta', wage: nice(need * (1.02 + 0.06 * frac(id, d.talk))), patience: d.talk, message: wage < need * 0.75 ? `O empresário de ${p.name} perguntou se faltava um zero.` : `${p.name} gosta da ideia, mas quer um pouco mais.` };
}
function close(c, p, d, t) {
  const from = p.club, loan = d.kind === 'emprestimo';
  transfer(c, p, c.clubId, { fee: d.fee, wage: t.wage, years: t.years, role: t.role, loan });
  if (t.luvas) book(c, c.clubId, 'luvas', -t.luvas);
  p.moved = c.year; delete boss(c).deals[p.id];
  boss(c).signed.push({ id: p.id, name: p.name, from, fee: d.fee, year: c.year, loan });
  return { status: 'assinado', message: loan ? `${p.name} chega por empréstimo e veste a ${p.num}.` : `${p.name} assinou até ${p.until} e veste a ${p.num}.` };
}

// ---------- quem já está no clube ----------

export function renew(c, id, { wage, years = 3, role = null, luvas = 0 }) {
  const p = c.players[id];
  if (!p || p.club !== c.clubId) return { status: 'bloqueado', message: 'Ele não é do seu elenco.' };
  if (p.loan) return { status: 'bloqueado', message: 'Está emprestado: a renovação é com o dono do passe.' };
  if (p.noTalk && p.noTalk > c.year * 100 + c.week) return { status: 'bloqueado', message: `${p.name} pediu para falar de contrato mais para a frente.` };
  years = clamp(Math.round(years), 1, 5);
  const t = role || p.role, need = wageFor(c, p, t, years, luvas);
  if (wage > wageRoom(c, id)) return { status: 'bloqueado', message: `Esse aumento não cabe na folha. Dá para chegar a ${money(wageRoom(c, id))} por mês.` };
  if (!need) return { status: 'recusado', message: `${p.name} quer mudar de ares.` };
  if (wage < need) {
    if (wage < need * 0.7) { p.noTalk = c.year * 100 + c.week + 4; p.morale = clamp(p.morale - 5, 5, 99); return { status: 'recusado', message: `${p.name} se ofendeu com o valor e saiu da sala.` }; }
    return { status: 'contraproposta', wage: nice(need * 1.03), message: `${p.name} assina por ${money(nice(need * 1.03))}.` };
  }
  p.wage = Math.round(wage); p.until = c.year + years; p.role = t; p.rel = nice(valueOf(p, c.year) * 2.2); p.morale = clamp(p.morale + 6, 5, 99);
  if (luvas) book(c, c.clubId, 'luvas', -luvas);
  return { status: 'assinado', message: `${p.name} renovou até ${p.until}.` };
}
export const renewDemand = (c, id) => { const p = c.players[id], w = wageFor(c, p, p.role, 3); return { wage: w && nice(w * 1.06), fair: fairWage(p, c.year), now: p.wage, until: p.until }; };

export function setListed(c, id, opt) {
  const p = c.players[id];
  if (!p || p.club !== c.clubId) return { ok: false, message: 'Ele não é do seu elenco.' };
  if (p.loan) return { ok: false, message: 'Jogador emprestado não pode ser negociado.' };
  p.listed = opt ? { price: opt.price ? Math.round(opt.price) : 0, loan: !!opt.loan } : null;
  if (opt && p.role !== 'reserva') p.morale = clamp(p.morale - 6, 5, 99);
  return { ok: true, message: opt ? `${p.name} está ${opt.loan ? 'disponível para empréstimo' : 'à venda'}.` : `${p.name} saiu da lista.` };
}
const spare = (c, p) => (club(c).squad.length <= MIN_SQUAD ? `O elenco não pode ficar com menos de ${MIN_SQUAD}.` : p.pos === 'GOL' && keepersOf(c, c.clubId) <= MIN_GK ? 'Precisa de pelo menos dois goleiros.' : null);
export function release(c, id) {
  const p = c.players[id];
  if (!p || p.club !== c.clubId) return { ok: false, message: 'Ele não é do seu elenco.' };
  const no = p.loan ? 'Emprestado só sai no fim da temporada.' : spare(c, p);
  if (no) return { ok: false, message: no };
  const cost = releaseCost(c, p);
  book(c, c.clubId, 'luvas', -cost);
  moveTo(c, p, null); setRoles(c, c.clubId);
  tell(c, 'clube', `${p.name} rescinde`, `Acerto de ${money(cost)}.`);
  return { ok: true, message: `${p.name} foi liberado. A rescisão custou ${money(cost)}.` };
}
export const releaseCost = (c, p) => nice(p.wage * (((LAST_WEEK - c.week) / 4 + Math.max(0, p.until - c.year) * 12) * 0.4 + 1));

// Propostas dos outros clubes pelos jogadores do usuário, numa semana de janela.
export function bidsWeek(c, r) {
  const B = boss(c), out = [];
  if (!windowOf(c.week)) return out;
  for (const p of squadOf(c, c.clubId)) {
    if (p.loan || B.bids.some((b) => b.player === p.id) || spare(c, p) || out.length >= 2 || p.moved === c.year) continue;
    const L = p.listed, odds = L ? (L.loan ? 0.4 : 0.34) : 0.006 + Math.max(0, p.form - 7) * 0.02 + (p.until <= c.year ? 0.02 : 0);
    if (!chance(r, odds)) continue;
    if (L && L.loan) {
      if (p.until <= c.year) continue;
      const to = weighted(r, Object.values(c.clubs).filter((k) => k.id !== c.clubId && k.squad.length < MAX_SQUAD - 1 && k.rep <= club(c).rep + 4), (k) => k.rep / 60);
      if (to) out.push({ id: `b${c.nextId++}`, player: p.id, club: to.id, kind: 'emprestimo', fee: 0, max: 0, patience: 1, week: c.week });
      continue;
    }
    const value = valueOf(p, c.year), list = Object.values(c.clubs).filter((k) => k.id !== c.clubId && budgetOf(c, k.id).transfer >= value * 0.7 && k.squad.length < MAX_SQUAD && appeal(c, p, k.id, 'titular') > 0.4);
    const k = weighted(r, list, (q) => Math.exp(-quad((q.rep - club(c).rep) / 16)));
    if (!k) continue;
    const want = L ? (L.price || value * 0.9) : askingPrice(c, p);
    const max = Math.round(Math.min(budgetOf(c, k.id).transfer, value * real(r, 0.9, L ? 1.25 : 1.75)));
    if (L && L.price > max * 1.3) continue;
    out.push({ id: `b${c.nextId++}`, player: p.id, club: k.id, kind: 'compra', fee: nice(Math.min(max, want * real(r, 0.72, 0.98))), max, patience: 2, week: c.week });
  }
  B.bids.push(...out);
  return out;
}
// Propostas ainda de pé, a qualquer momento (elas valem duas semanas).
export const bidsView = (c) => boss(c).bids.filter((b) => c.players[b.player] && c.players[b.player].club === c.clubId).map((b) => bidView(c, b));
export function bidView(c, b) {
  const p = c.players[b.player];
  return { id: b.id, kind: b.kind, club: { id: b.club, name: c.clubs[b.club].name }, player: playerView(c, p), fee: b.fee, value: valueOf(p, c.year), patience: b.patience };
}
// answer: 'aceitar' | 'recusar' | número (contraproposta em R$).
export function answerBid(c, id, answer) {
  const B = boss(c), b = B.bids.find((x) => x.id === id);
  if (!b) return { status: 'erro', message: 'Essa proposta não existe mais.' };
  const p = c.players[b.player], end = () => { B.bids = B.bids.filter((x) => x !== b); };
  if (!p || p.club !== c.clubId) { end(); return { status: 'erro', message: 'Ele não é mais do seu elenco.' }; }
  if (answer === 'recusar') {
    end();
    if (b.kind === 'compra' && c.clubs[b.club].rep > club(c).rep + 6 && p.per !== 'fiel') { p.morale = clamp(p.morale - 8, 5, 99); return { status: 'recusado', message: `Proposta recusada. ${p.name} queria ter ido e ficou chateado.` }; }
    return { status: 'recusado', message: 'Proposta recusada.' };
  }
  if (typeof answer === 'number') {
    if (answer <= b.max) { b.fee = Math.round(answer); return sell(c, b, p, end); }
    if (--b.patience <= 0) { end(); return { status: 'retirada', message: `${cap(does(b.club, 'desistiu', 'desistiram'))}.` }; }
    b.fee = nice(b.fee + (b.max - b.fee) * 0.6);
    return { status: 'contraproposta', fee: b.fee, message: `${cap(does(b.club, 'sobe', 'sobem'))} para ${money(b.fee)}. É o que dá.` };
  }
  return sell(c, b, p, end);
}
function sell(c, b, p, end) {
  const no = spare(c, p);
  if (no) return { status: 'bloqueado', message: no };
  if (!windowOf(c.week)) { end(); return { status: 'erro', message: 'A janela fechou antes da assinatura.' }; }
  end();
  transfer(c, p, b.club, { fee: b.fee, loan: b.kind === 'emprestimo', role: 'titular', wage: nice(fairWage(p, c.year) * 1.08), years: 3 });
  p.moved = c.year;
  return { status: 'vendido', message: b.kind === 'emprestimo' ? `${p.name} vai jogar ${inThe(b.club)} até o fim da temporada.` : `${p.name} vendido por ${money(b.fee)}.` };
}

