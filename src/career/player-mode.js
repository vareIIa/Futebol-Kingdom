// Carreira de jogador: criação do personagem, peneira, treino da semana, confiança,
// torcida, equipe pessoal, características e o balanço do fim do ano.
import { POS, FIELD_POS, ATTR_KEYS, ATTR_LABELS, overallExact } from './positions.js';
import { rngOf, clamp, round, pick, int, ease, hash } from './rng.js';
import { rollAttrs, fitOverall, emptyStat, playerView, statView, avgOf, nice, money, TRAITS, starsFor, ageOf, cent, refresh } from './players.js';
import { rollStaff, isBlocked } from './names.js';
import { newId } from './world.js';
import { addFixture } from './calendar.js';
import { FOCUS, INTENSITY, DEFAULT_FOCUS, focusFor, trainWeek, deedsOf, trainRisk, recovery, injure, rollTrainInjury } from './growth.js';
import { makeOffer } from './deals.js';
import { checkObjectives, seasonGoals, seasonGoalViews, agentGoal, agentGoalViews } from './objectives.js';
import { derbyOf, hurtCap } from './match.js';
import { tell } from './news.js';
import { lanca } from './conta.js';
import { createLife, perk, crowd } from './vida.js';

export const mine = (c) => c.players[c.me.id];

// ---------- criação ----------

// Estilo inicial por posição: soma nos atributos, sem mudar a nota geral.
export const PLAY_STYLES = {
  ZAG: [
    { id: 'xerife', label: 'Xerife', desc: 'Ganha pelo alto, ganha no corpo e organiza a área no grito.', add: { heading: 7, strength: 7, tackling: 3, pace: -6, accel: -5, passing: -5 } },
    { id: 'saida', label: 'Zagueiro de saída', desc: 'Desarma e já levanta a cabeça.', add: { passing: 9, vision: 8, composure: 5, firstTouch: 5, heading: -5, strength: -5 } },
    { id: 'cobertura', label: 'Cobertura rápida', desc: 'Corrige o erro dos outros na corrida.', add: { pace: 9, accel: 8, stamina: 4, heading: -5, strength: -4 } }],

  LAT: [
    { id: 'ala', label: 'Ala de apoio', desc: 'Passa mais tempo no ataque do que na defesa.', add: { dribbling: 7, passing: 6, pace: 4, tackling: -7, strength: -3 } },
    { id: 'marcador', label: 'Lateral marcador', desc: 'O ponta dele some do jogo.', add: { tackling: 8, strength: 6, composure: 3, dribbling: -6, vision: -4 } },
    { id: 'pulmao', label: 'Três pulmões', desc: 'Vai e volta até o adversário desistir.', add: { stamina: 10, pace: 4, accel: 3, passing: -4, firstTouch: -4 } }],
  VOL: [
    { id: 'cao', label: 'Cão de guarda', desc: 'Onde tem bola solta, tem ele.', add: { tackling: 8, strength: 6, stamina: 4, vision: -5, passing: -5 } },
    { id: 'saida', label: 'Primeiro passe', desc: 'A jogada começa no pé dele.', add: { passing: 8, vision: 8, composure: 4, tackling: -6, strength: -5 } },
    { id: 'areaarea', label: 'Área a área', desc: 'Desarma aqui, finaliza lá.', add: { stamina: 8, shooting: 9, pace: 4, vision: -3, heading: 3, tackling: -3 } }],
  MC: [
    { id: 'armador', label: 'Armador', desc: 'Joga olhando para onde a bola vai estar.', add: { vision: 8, passing: 6, pace: -5, stamina: -4, tackling: -3 } },
    { id: 'motor', label: 'Motor do meio', desc: 'Corre por dois e aparece por três.', add: { stamina: 10, tackling: 8, strength: 5, vision: -5, dribbling: -4 } },
    { id: 'chegada', label: 'Meia de chegada', desc: 'Entra na área sem ninguém ver.', add: { shooting: 9, composure: 5, accel: 4, tackling: -5, passing: -3 } }],
  MEI: [
    { id: 'camisa10', label: 'Camisa 10', desc: 'O passe que ninguém viu, no tempo certo.', add: { vision: 8, passing: 6, pace: -5, accel: -4, shooting: -2 } },
    { id: 'driblador', label: 'Driblador', desc: 'Recebe de costas e resolve com o corpo.', add: { dribbling: 8, accel: 6, firstTouch: 4, passing: -5, vision: -4 } },
    { id: 'batedor', label: 'Chute de fora', desc: 'Deu espaço na entrada da área, é gol ou susto.', add: { shooting: 10, composure: 5, strength: 4, dribbling: -4, vision: -3 } }],
  PON: [
    { id: 'velocista', label: 'Velocista', desc: 'Bola na frente e boa sorte ao lateral.', add: { pace: 8, accel: 7, stamina: 3, passing: -6, vision: -5, shooting: -3 } },
    { id: 'driblador', label: 'Driblador', desc: 'Um contra um é convite.', add: { dribbling: 8, firstTouch: 6, composure: 3, pace: -4, shooting: -4 } },
    { id: 'cortapradentro', label: 'Corta para dentro', desc: 'Puxa para o pé bom e bate no canto.', add: { shooting: 10, composure: 6, vision: -3, stamina: -4, pace: -3 } }],
  ATA: [
    { id: 'matador', label: 'Matador', desc: 'Some do jogo e aparece no placar.', add: { shooting: 6, composure: 6, firstTouch: -2, strength: -5, passing: -4, pace: -3 } },
    { id: 'pivo', label: 'Pivô', desc: 'Segura a bola, chama a zaga e ganha pelo alto.', add: { strength: 10, heading: 9, firstTouch: 4, pace: -8, accel: -7 } },
    { id: 'profundidade', label: 'Ataca o espaço', desc: 'Um passe nas costas da zaga e pronto.', add: { pace: 9, accel: 8, dribbling: 3, heading: -8, strength: -5 } }],
};
export const stylesFor = (pos) => (pos === 'LD' || pos === 'LE' ? PLAY_STYLES.LAT : pos === 'PD' || pos === 'PE' ? PLAY_STYLES.PON : PLAY_STYLES[pos]) || [];
// comeco: 'peneira' (vai direto ao teste) ou 'rua' (passa antes pelo bairro, rua.js).
const START_OVR = { peneira: 58, rua: 50 };

// Tudo que a tela de criação oferece.
export const creationOptions = () => ({
  positions: FIELD_POS.map((id) => ({ id, label: POS[id].label, height: POS[id].h.slice(), foot: POS[id].side < 0 ? 'L' : 'R', styles: stylesFor(id).map(({ id: s, label, desc }) => ({ id: s, label, desc })) })),
  feet: [{ id: 'R', label: 'Destro' }, { id: 'L', label: 'Canhoto' }], numbers: [2, 99], nameMax: 16,
});
// Atributos iniciais: sem sorteio, para a tela mostrar antes de confirmar.
function startAttrs({ pos, style, height, comeco }) {
  const ovr = START_OVR[comeco], flat = () => 0.5, a = rollAttrs(flat, pos, ovr), s = stylesFor(pos).find((x) => x.id === style) || stylesFor(pos)[0];
  for (const k in s.add) a[k] = clamp(a[k] + s.add[k], 5, 90);
  // O alto ganha no corpo e perde na arrancada.
  const mid = (POS[pos].h[0] + POS[pos].h[1]) / 2, tall = (height - mid) / 0.1;
  a.strength += tall * 2.5; a.heading += tall * 3; a.accel -= tall * 2; a.dribbling -= tall * 1.2;
  for (const k in a) a[k] = cent(clamp(a[k], 5, 90));
  return fitOverall(a, pos, ovr);
}
const cleanChar = (o) => {
  const pos = FIELD_POS.includes(o.pos) ? o.pos : 'ATA', h = POS[pos].h;
  return { ...o, pos, style: o.style || stylesFor(pos)[0].id, height: round(clamp(+o.height || (h[0] + h[1]) / 2, h[0], h[1]), 2), foot: o.foot === 'L' ? 'L' : 'R', number: clamp(Math.round(o.number || 10), 2, 99), comeco: o.comeco === 'rua' ? 'rua' : 'peneira' };
};
export function previewPlayer(o) {
  const q = cleanChar(o), a = startAttrs(q);
  return { pos: q.pos, posLabel: POS[q.pos].label, ovr: Math.round(overallExact(a, q.pos)), stars: starsFor(a.dribbling, q.pos), attrs: ATTR_KEYS.map((k) => ({ id: k, label: ATTR_LABELS[k], value: Math.floor(a[k]), main: !!POS[q.pos].w[k] })) };
}

// Sem time do coração, o olheiro do bairro trabalha para um dos quatro maiores.
const doOlheiro = (c) => Object.values(c.clubs).sort((a, b) => b.rep - a.rep || (a.id < b.id ? -1 : 1))[hash(c.seed, 'olheiro') % 4].id;

export function createMe(c, r, o0) {
  const o = cleanChar(o0), attrs = startAttrs(o);
  const first = (o.first || o.name || 'Novato').trim().slice(0, 24), last = (o.last || '').trim().slice(0, 24), nick = (o.nick || '').trim().slice(0, 16) || null;
  // Nome comprido demais para a camisa: fica o sobrenome, que é como o futebol resolve.
  const full = `${first} ${last}`.trim(), name = nick || (full.length <= 18 ? full : last || first);
  const p = {
    id: newId(c, 'eu'), first, last, nick, name, born: c.year - 17, pos: o.pos, alt: [], foot: o.foot, weak: 2, height: o.height,
    stars: starsFor(attrs.dribbling, o.pos), look: o.look ? JSON.parse(JSON.stringify(o.look)) : { seed: int(r, 1, 999999) }, celebration: o.celebration || null, per: 'profissional', traits: [], attrs, ovr: 0, pot: int(r, 89, 93),
    club: null, num: o.number, wage: 0, until: c.year, rel: 0, role: 'promessa', morale: 70, form: 6.5, energy: 100, inj: null, ban: 0, yel: 0, lg: emptyStat(), cp: emptyStat(), tot: [0, 0, 0],
  };
  refresh(p);
  c.players[p.id] = p; c.free.push(p.id);
  c.me = {
    id: p.id, style: o.style, wishNumber: o.number, trust: 45, fans: 40, cash: 500, plan: { focus: DEFAULT_FOCUS[p.pos], intensity: 'normal' },
    agent: { name: rollStaff(r), level: 1, xp: 0, goals: [] }, hires: {}, assets: [], persona: { humilde: 0, provocador: 0, trabalhador: 0, boleiro: 0 },
    min: 0, wait: 0, chance: false, deeds: null, report: null, last: null, goals: [], offers: [], said: [], wantOut: null, askedAt: 0, clubSince: c.year, contract: null, newClub: false,
    flags: {}, seen: {}, cats: [], count: { games: 0, goals: 0, assists: 0, dribbles: 0, recover: 0, mvp: 0, objectives: 0, deals: 0, marks: 0, weak: 0 },
    caps: [0, 0], past: [], titles: [], awards: [], curve: [[c.year, 0, p.ovr]], tryout: null, life: null,
    // Antes do contrato: a fase do bairro, o time do coração, o interesse que ficou guardado e o que se fez lá.
    rua: null, coracao: c.clubs[o.coracao] ? o.coracao : o.comeco === 'rua' ? doOlheiro(c) : null, volto: null, base: null,
  };
  createLife(c);
  if (!c.season.fx.some((f) => f.k === 'TRY')) addFixture(c, { k: 'TRY', rd: 1, w: 0, d: 5, h: 'coletes', a: 'aspirantes', n: 1 }); // a dupla faz a mesma peneira
  return p;
}
export const nameAllowed = (first, last, nick) => !isBlocked({ first: first || '', last: last || '', nick: nick || '', name: nick || `${first} ${last}` });

// ---------- peneira ----------

const GRADE = [
  { min: 0, label: 'Passou raspando', text: 'O olheiro fechou o caderno antes do fim, mas anotou seu telefone.' },
  { min: 58, label: 'Fez o seu', text: 'Nada de cinema. Três clubes viram potencial mesmo assim.' },
  { min: 72, label: 'Chamou atenção', text: 'Teve gente na beirada do campo perguntando de onde você saiu.' },
  { min: 88, label: 'Acabou com a peneira', text: 'O jogo ainda não tinha acabado, e o telefone do seu empresário já tocava.' },
];
export const CONVENCE = GRADE[2].min; // daqui para cima, o clube que está vendo quer você
// Pontos (0 a 100) e degrau (0 a 3) de uma partida de teste, na peneira ou no clube do olheiro.
// antes: o que ele já trouxe na conta (o caderno do olheiro).
export function notaDoTeste(q, objectives, antes = 0) {
  const points = Math.round(clamp(antes + (q.rating - 3.8) * 17.5 + q.full.goals * 7 + q.full.assists * 5 + objectives.filter((o) => o.done).length * 5, 0, 100));
  return { points, level: GRADE.reduce((a, g, i) => (points >= g.min ? i : a), 0) };
}
// Põe na mesa um primeiro contrato para cada [reputação, papel], de clubes diferentes entre si e de fora.
export function convida(c, r, lista, sweet, fora = []) {
  const usados = fora.slice();
  return lista.map(([rep, role]) => {
    const k = pick(r, Object.values(c.clubs).filter((q) => !usados.includes(q.id)).sort((a, b) => Math.abs(a.rep - rep) - Math.abs(b.rep - rep)).slice(0, 3)), o = makeOffer(c, r, k.id, 'primeiro', { role, sweet });
    usados.push(k.id); c.me.offers.push(o);
    return o;
  });
}
// Depois da partida de teste: nota da peneira e as três propostas.
export function finishTryout(c, q, objectives) {
  const r = rngOf(c), me = c.me, p = mine(c), { points: pts, level: lv } = notaDoTeste(q, objectives);
  me.tryout = { points: pts, level: lv, label: GRADE[lv].label, text: GRADE[lv].text, rating: q.rating, goals: q.goals, assists: q.assists };
  p.pot = Math.min(95, p.pot + (lv === 3 ? 1 : 0));
  // Um clube onde joga já, um do meio e um grande em que vai ter de esperar.
  const [casa] = convida(c, r, [[53 + lv * 2.5, 'titular'], [62 + lv * 2, lv >= 2 ? 'titular' : 'rodizio'], [71 + lv * 5, lv >= 2 ? 'rodizio' : 'promessa']], 1 + lv * 0.05);
  casa.years = casa.base.years = 2;
  p.energy = 100; p.inj = null; p.ban = 0; p.yel = 0;
  tell(c, 'voce', `Peneira: ${GRADE[lv].label.toLowerCase()}`, GRADE[lv].text);
  return me.tryout;
}

// ---------- semana ----------

export function setTraining(c, plan) {
  const p = mine(c);
  if (plan.focus && focusFor(p.pos).includes(plan.focus)) c.me.plan.focus = plan.focus;
  if (plan.intensity && INTENSITY[plan.intensity]) c.me.plan.intensity = plan.intensity;
  return { ...c.me.plan };
}
export const riskLabel = (v) => (v < 0.004 ? 'Quase nenhum' : v < 0.012 ? 'Baixo' : v < 0.03 ? 'Médio' : 'Alto');
// Opções de treino com o que cada uma custa e rende agora.
export function trainingOptions(c) {
  const p = mine(c), me = c.me, fis = me.hires.fisio ? 0.67 : 1;
  const cost = (f, i) => (FOCUS[f].rest ? 0 : Math.round(INTENSITY[i].energy * (FOCUS[f].half ? 0.45 : 1)));
  return {
    plan: { ...me.plan }, energy: Math.round(p.energy), recovery: Math.round(recovery(p) * 7 * recoveryK(c)),
    focus: focusFor(p.pos).map((id) => ({ id, label: FOCUS[id].label, desc: FOCUS[id].desc, rest: !!FOCUS[id].rest, attrs: FOCUS[id].attrs.map((k) => ({ id: k, label: ATTR_LABELS[k], value: Math.floor(p.attrs[k]), bar: round(p.attrs[k] % 1, 2), main: !!POS[p.pos].w[k] })) })),
    intensity: Object.keys(INTENSITY).map((id) => { const v = trainRisk(p, { focus: me.plan.focus, intensity: id }) * fis; return { id, label: INTENSITY[id].label, energy: cost(me.plan.focus, id), gain: INTENSITY[id].gain, risk: round(v, 4), riskLabel: riskLabel(v) }; }),
  };
}
// Treino da semana do personagem: gasta fôlego, enche as barras e pode machucar.
export function trainMe(c) {
  const r = rngOf(c), me = c.me, p = mine(c), plan = p.inj ? { focus: 'descanso', intensity: 'leve' } : me.plan, f = FOCUS[plan.focus], e0 = p.energy;
  const club = c.clubs[p.club], played = c.week > 4 || me.min > 0, share = played ? clamp(me.min / 90, 0, 1) : 0.7;
  // Ele começa muito longe do teto: sem este freio, que solta com a idade, estaria
  // pronto aos vinte.
  const brake = clamp(0.47 + (ageOf(p, c.year) - 17) * 0.075, 0.47, 0.95);
  const k = brake * (1 + perk(c, 'gain')) * (me.hires.preparador ? 1.12 : 1) * (1 + (club.rep - 65) / 400) * (me.persona.trabalhador >= 8 ? 1.05 : 1);
  const t = trainWeek(r, p, c.year, { plan, share, deeds: me.deeds, k });
  if (!f.rest) p.energy = clamp(p.energy - INTENSITY[plan.intensity].energy * (f.half ? 0.45 : 1), 5, 100);
  else p.energy = clamp(p.energy + 8, 5, 100);
  if (me.hires.cozinheira) { p.energy = clamp(p.energy + 3, 5, 100); p.morale = clamp(p.morale + 0.8, 5, 90); }
  me.fans += (48 - me.fans) * 0.012;
  if (me.hires.assessor && me.fans < 70) me.fans = clamp(me.fans + 0.6, 0, 100);
  if (p.morale < 60) p.morale = clamp(p.morale + perk(c, 'calm'), 5, 99);
  let hurt = null;
  if (!p.inj && !f.rest && rollTrainInjury(r, p, plan) && (!me.hires.fisio || r() < 0.67)) { hurt = { ...injure(r, p, hurtCap(c, p)) }; tell(c, 'voce', `${p.name} se machuca no treino`, `${hurt.name}. ${hurt.weeks === 1 ? 'Uma semana' : `${hurt.weeks} semanas`} fora.`); }
  if (f.weak && !p.inj) me.count.weak += plan.intensity === 'forte' ? 1.5 : plan.intensity === 'leve' ? 0.6 : 1;
  me.trust = clamp(me.trust + ((f.trust || 0) + (f.rest || p.inj ? 0 : plan.intensity === 'forte' ? 0.7 : 0)) * ease(me.trust) + (55 - me.trust) * 0.02, 0, 100);
  me.report = { year: c.year, week: c.week, focus: plan.focus, focusLabel: f.label, intensity: plan.intensity, changes: t.changes, ovrDelta: t.ovr, ovr: p.ovr, energy: [Math.round(e0), Math.round(p.energy)], hurt, note: noteOf(c, p, t, share, played, hurt) };
  me.min = 0; me.deeds = null; agentCheck(c);
  if (c.week % 4 === 0) me.curve.push([c.year, c.week, p.ovr]);
}
function noteOf(c, p, t, share, played, hurt) {
  const one = (...l) => l[c.week % l.length];
  if (hurt) return `Sentiu no treino: ${hurt.name.toLowerCase()}. ${hurt.weeks === 1 ? 'Uma semana' : `${hurt.weeks} semanas`} fora.`;
  if (p.inj) return one('Na maca não se evolui. Volte inteiro.', 'Gelo, elástico e paciência.', 'O fisioterapeuta já sabe o nome da sua tia.');
  if (p.energy < 45) return one('Perna pesada: o treino rendeu bem menos. Descanse.', 'Você treinou no automático. O corpo pediu folga.');
  if (played && share < 0.2 && !t.changes.some((x) => x.up > 0)) return one('Sem jogar, a evolução anda devagar.', 'Treino bom, minuto nenhum. Falta jogo.', 'Quem só treina melhora pela metade.');
  if (!t.changes.length) return 'Semana de manutenção.';
  const up = t.changes.find((x) => x.up > 0);
  return up ? `${up.label} subiu para ${Math.floor(up.to)}.` : 'As barras encheram mais um pouco.';
}

// Bater na porta do técnico e pedir para jogar. Só para quem está no banco, uma
// vez a cada seis semanas; a cobrança vem depois do jogo (afterMatch).
export function chanceView(c) {
  const me = c.me, p = mine(c), now = (c.year - c.startYear) * 28 + c.week, left = (me.askedCoach || -99) + 6 - now;
  const no = p.inj ? 'Primeiro sare.' : me.chance ? 'O técnico já prometeu a próxima.' : me.wait < 1 ? 'Você já está jogando.' : left > 0 ? `Você acabou de pedir. Espere ${left === 1 ? 'uma semana' : `${left} semanas`}.` : null;
  return { can: !no, why: no, odds: me.trust >= 55 ? 'Quase certo' : me.trust >= 42 ? 'Boa chance' : me.trust >= 30 ? 'Arriscado' : 'Loucura', desc: 'Se ele topar, você começa o próximo jogo. Rendeu, ganha confiança. Não rendeu, perde.' };
}
export function askChance(c) {
  const v = chanceView(c), me = c.me, coach = c.clubs[mine(c).club].coach.name;
  if (!v.can) return { ok: false, message: v.why };
  me.askedCoach = (c.year - c.startYear) * 28 + c.week;
  if (rngOf(c)() < clamp((me.trust - 18) / 42, 0.05, 0.95)) { me.chance = true; return { ok: true, message: `${coach} olhou para o quadro, olhou para você e escreveu seu nome entre os onze.` }; }
  me.trust = clamp(me.trust - 1.5, 0, 100);
  return { ok: false, message: `${coach} disse que chance se ganha no treino e voltou para a prancheta.` };
}

// ---------- equipe pessoal ----------

export const HIRES = {
  preparador: { label: 'Preparador particular', desc: 'O treino rende 12% mais.', base: 1200, cut: 0.09 },
  fisio: { label: 'Fisioterapeuta', desc: 'Recupera 15% mais fôlego e corta um terço do risco de lesão.', base: 1000, cut: 0.08 },
  cozinheira: { label: 'Cozinheira', desc: 'Um pouco mais de fôlego e de moral toda semana.', base: 700, cut: 0.05 },
  assessor: { label: 'Assessoria de imprensa', desc: 'A torcida esquece mais rápido os jogos ruins.', base: 900, cut: 0.06 },
};
export const hireCost = (c, id) => nice(Math.max(HIRES[id].base, mine(c).wage * HIRES[id].cut));
export const hiresView = (c) => Object.keys(HIRES).map((id) => ({ id, label: HIRES[id].label, desc: HIRES[id].desc, cost: hireCost(c, id), on: !!c.me.hires[id], afford: c.me.cash >= hireCost(c, id) }));
export function setHire(c, id, on) {
  if (!HIRES[id]) return { ok: false, message: 'Função desconhecida.' };
  if (on && c.me.cash < hireCost(c, id)) return { ok: false, message: `Falta dinheiro: custa ${money(hireCost(c, id))} por mês.` };
  if (on) c.me.hires[id] = true; else delete c.me.hires[id];
  return { ok: true, message: on ? `${HIRES[id].label}: contratação feita.` : `${HIRES[id].label}: contrato encerrado.` };
}
// ---------- projetos ----------

// O que se banca uma vez só. fx: efeito na hora · perk: vantagem que fica. Casa, carro,
// celular e roupa são de vida.js.
export const ASSETS = {
  casa: { label: 'Casa para a família', cost: 350e3, desc: 'Sua mãe escolheu o azulejo. O resto foi com o pedreiro.', effect: 'Moral agora, e fase ruim passa mais rápido', fx: { morale: 12 }, perk: { calm: 1 } },
  quadra: { label: 'Reforma da quadra do bairro', cost: 600e3, desc: 'Trave nova, alambrado novo e o seu nome só na placa dos fundos.', effect: 'Torcida, e conta como pé no chão', fx: { fans: 7, humilde: 3 } },
  academia: { label: 'Academia e banheira de gelo em casa', cost: 1.4e6, desc: 'A banheira virou piada no vestiário até todo mundo querer usar.', effect: 'Recupera 6% mais fôlego', perk: { rest: 0.06 } },
  video: { label: 'Sala de vídeo com analista', cost: 2.5e6, desc: 'Alguém para pausar o lance e perguntar por que você não viu o lateral.', effect: 'O treino rende 4% mais', perk: { gain: 0.04 } },
  varzea: { label: 'Time de várzea', cost: 5e6, desc: 'Você paga o uniforme e perde a discussão da escalação todo domingo.', effect: 'Moral, e conta como boleiro raiz', fx: { morale: 10, boleiro: 4 } },
  escolinha: { label: 'Escolinha com o seu nome', cost: 9e6, desc: 'Duzentas crianças e uma regra: boletim antes da bola.', effect: 'Torcida agora, e ela perdoa mais', fx: { fans: 10 }, perk: { love: 0.35 } },
};
export const recoveryK = (c) => (c.me.hires.fisio ? 1.15 : 1) + perk(c, 'rest');
export const assetsView = (c) => Object.keys(ASSETS).map((id) => ({ id, label: ASSETS[id].label, desc: ASSETS[id].desc, effect: ASSETS[id].effect, cost: ASSETS[id].cost, owned: c.me.assets.includes(id), afford: c.me.cash >= ASSETS[id].cost }));
export function buyAsset(c, id) {
  const a = ASSETS[id], me = c.me, p = mine(c), fx = a && a.fx;
  if (!a || me.assets.includes(id)) return { ok: false, message: a ? 'Isso já é seu.' : 'Compra desconhecida.' };
  if (me.cash < a.cost) return { ok: false, message: `Faltam ${money(a.cost - me.cash)}.` };
  lanca(c, a.label, -a.cost); me.assets.push(id);
  if (fx) {
    if (fx.morale) p.morale = clamp(p.morale + fx.morale, 5, 99);
    if (fx.fans) me.fans = clamp(me.fans + fx.fans, 0, 100);
    for (const k in me.persona) if (fx[k]) me.persona[k] += fx[k];
  }
  tell(c, 'voce', a.label, a.desc);
  return { ok: true, message: `${a.label}: comprado por ${money(a.cost)}.` };
}
// Salário, equipe pessoal e empresário, uma vez por semana.
export function payMe(c) {
  const me = c.me, p = mine(c);
  lanca(c, 'Salário', (p.wage / 4) * 0.9);
  for (const id of Object.keys(me.hires)) {
    const v = Math.round(hireCost(c, id) / 4);
    if (me.cash >= v) lanca(c, HIRES[id].label, -v); else { delete me.hires[id]; tell(c, 'voce', `${HIRES[id].label} foi embora`, 'Faltou dinheiro para pagar a semana.'); }
  }
}

// ---------- depois do jogo ----------

// Efeito da partida no personagem. q: linha dele no report (ou null). Devolve o
// bloco "você" da tela de pós-jogo.
export function afterMatch(c, day, rep, goals0) {
  const me = c.me, p = mine(c), f = day.f, i = day.mine, q = rep.players[i].find((x) => x.id === p.id) || null;
  const diff = rep.score[i] - rep.score[1 - i], result = diff > 0 ? 'V' : diff < 0 ? 'D' : 'E', derby = !!derbyOf(f), real_ = f.k !== 'FRI' && f.k !== 'TRY';
  const objectives = checkObjectives(goals0, q, { diff, conceded: rep.score[1 - i] });
  const from = { trust: me.trust, fans: me.fans, cash: me.cash, fol: me.life.fol }, w = f.k === 'NAT' ? 0.4 : real_ ? 1 : 0.6;
  if (q && q.minutes > 0) {
    const k = clamp(q.minutes / 70, 0.3, 1), ask = { estrela: 6.8, titular: 6.55, rodizio: 6.4, promessa: 6.2, reserva: 6.2 }[p.role];
    const nod = (clamp((q.rating - ask) * 2.6, -5, 6) * k + (result === 'V' ? 0.5 : 0) - q.red * 5) * w;
    me.trust += nod > 0 ? nod * ease(me.trust) : nod;
    const roar = ((q.full.goals * 2 + q.full.assists * 1.2 + (q.rating - 6.5) * 1.5 * k) * (derby ? 1.6 : 1) + (result === 'V' ? 0.4 : result === 'D' ? -0.5 : 0) - q.red * 3) * w;
    me.fans += roar < 0 ? roar * (1 - perk(c, 'love')) : roar * ease(me.fans);
    // Jogar mal pesa na cabeça; ficar sentado, também (mais abaixo).
    if (q.rating < 6.4) p.morale = clamp(p.morale - (6.4 - q.rating) * 5, 5, 99);
    for (const o of objectives) if (o.done) { me.trust += o.reward.trust * w * ease(me.trust); p.morale = clamp(p.morale + o.reward.morale, 5, 99); me.count.objectives++; }
    const n = me.count;
    n.games++; n.goals += q.goals; n.assists += q.assists; n.dribbles += q.full.dribbles; n.recover += q.full.tackles + q.full.interceptions;
    if (f.m === p.id) n.mvp++;
    me.min += q.minutes; const d = deedsOf(q);
    if (d) { me.deeds ||= {}; for (const key in d) me.deeds[key] = round((me.deeds[key] || 0) + d[key], 3); }
    if (me.contract && real_ && f.k !== 'NAT') lanca(c, 'Bônus de jogo', me.contract.bonus * (POS[p.pos].role === 'DF' ? (!q.conceded && q.minutes >= 60 ? 1 : 0) + q.goals : q.goals + q.assists) * 0.9);
    if (f.k === 'NAT') { me.caps[0]++; me.caps[1] += q.goals; me.fans += 1.5; lanca(c, 'Diária da seleção', nice(p.wage * 0.15)); }
    if (f.k !== 'TRY') crowd(c, q, f, derby);
    if (me.flags.promessa && real_) { if (q.goals) { me.fans += 5; tell(c, 'voce', 'Promessa paga', 'O torcedor do cartaz já está na estrada, de tênis novo.'); } delete me.flags.promessa; }
  } else if (f.k !== 'NAT' && f.k !== 'TRY') {
    me.trust += (50 - me.trust) * 0.012 - (day.role.status === 'fora' ? 0.4 : 0);
    if (!p.inj) p.morale = clamp(p.morale - 4, 5, 99);
  }
  if (derby && me.flags.pizza) { p.morale = clamp(p.morale + (diff > 0 ? 5 : diff < 0 ? -3 : 1), 5, 99); if (diff <= 0) lanca(c, 'Pizza da aposta', -90); delete me.flags.pizza; }
  if (f.k !== 'NAT' && f.k !== 'TRY' && (day.role.status === 'titular' || day.role.status === 'banco')) {
    me.wait = day.role.status === 'titular' ? 0 : me.wait + 1;
    // Pediu a chance: rendeu, cresce; não rendeu, o técnico lembra.
    if (me.chance && q && q.minutes) { me.trust += q.rating >= 6.8 ? 4 : q.rating < 6.2 ? -5 : 0; me.chance = false; }
  }
  me.trust = round(clamp(me.trust, 0, 100), 1); me.fans = round(clamp(me.fans, 0, 100), 1);
  me.last = { rating: q ? q.rating : 0, goals: q ? q.goals : 0, assists: q ? q.assists : 0, minutes: q ? q.minutes : 0, status: day.role.status, result, derby, k: f.k };
  if (f.k !== 'TRY') agentCheck(c);
  return {
    status: day.role.status, played: !!q && q.minutes > 0, line: q, objectives, best: f.m === p.id, result,
    trust: [Math.round(from.trust), Math.round(me.trust)], fans: [Math.round(from.fans), Math.round(me.fans)], cash: me.cash - from.cash, fol: me.life.fol - from.fol, morale: Math.round(p.morale), energy: Math.round(p.energy),
    headline: headline(p, q, result, day, objectives, rep.pens ? rep.pens[i] - rep.pens[1 - i] : 0), learned: q ? learnedOf(q) : [],
  };
}
// O que a partida vai render no treino, em rótulos: "Finalização", "Passe".
function learnedOf(q) {
  const d = deedsOf(q);
  return d ? Object.entries(d).sort((a, b) => b[1] - a[1]).slice(0, 3).filter((x) => x[1] > 0.06).map(([id, v]) => ({ id, label: ATTR_LABELS[id], amount: v > 0.5 ? 'muito' : v > 0.2 ? 'bem' : 'um pouco' })) : [];
}
function headline(p, q, res, day, obj, pens) {
  const one = (...l) => l[day.f.i % l.length];
  if (!q || !q.minutes) return day.role.status === 'banco' ? one('Você não saiu do banco.', 'Aqueceu três vezes. Sentou três vezes.', 'Noventa minutos de colete.') : one('Você viu o jogo de fora.', 'Você sofreu da tribuna, que é pior.');
  if (q.red) return one('Expulso. O vestiário ficou em silêncio.', 'Vermelho. O técnico nem olhou para você na saída.');
  if (q.goals >= 3) return 'Três gols e a bola do jogo debaixo do braço.';
  if (q.goals === 2) return one('Dois gols. Dormir hoje vai ser difícil.', 'Dois gols, e a torcida aprendeu a gritar seu nome.');
  if (pens) return pens > 0 ? one('Classificados nos pênaltis. Ninguém mais tem unha.', 'Passou nos pênaltis, com o coração na boca.') : one('Eliminados nos pênaltis. Silêncio no ônibus.', 'Caiu nos pênaltis, que é o jeito mais longo de perder.');
  if (q.goals) return res === 'V' ? one('Gol seu, vitória do time.', 'Você abriu o caminho, e o time foi atrás.', 'Seu gol, três pontos e abraço coletivo.') : one('Você fez a sua parte. O placar, não.', 'Gol seu, e nem assim deu.');
  if (q.assists && q.rating >= 6.8) return one('O gol foi do outro. A jogada foi sua.', 'Passe para gol e um dedo apontado para você na comemoração.');
  if (q.rating >= 7.8) return one('Atuação de gente grande.', 'Mandou no jogo. Sem gol e sem precisar.');
  if (q.rating >= 7) return one('Bom jogo. O técnico anotou.', 'Jogou bem e saiu aplaudido.', 'Partida segura, do começo ao fim.');
  if (q.rating < 5.4) return one('Dia para esquecer. Ou para rever com calma.', 'Nada deu certo. Nem o cadarço.', 'A bola parecia de sabão.');
  if (obj.every((o) => o.done) && obj.length) return 'Objetivos cumpridos, sem alarde.';
  if (q.minutes < 35) return res === 'V' ? one('Entrou, correu e viu o time ganhar.', 'Poucos minutos, três pontos.') : one('Pouco tempo para mudar o jogo.', 'Entrou frio e saiu do mesmo jeito.');
  if (res === 'V') return one('Vitória no bolso, atuação discreta.', 'O time ganhou. Você passou sem fazer barulho.', 'Três pontos, e ninguém vai lembrar da sua nota.', 'Ganhou jogando para o gasto.');
  if (res === 'D') return one('Derrota, e pouco a mostrar.', 'Correu muito e a bola quase não veio.', 'Noite apagada. O time inteiro foi junto.', 'Perdeu a disputa e a paciência.');
  return one('Um ponto e uma atuação morna.', 'Empate com cara de treino.', 'Jogo amarrado, e você amarrado nele.');
}

// ---------- empresário ----------

export function agentCheck(c) {
  const r = rngOf(c), A = c.me.agent;
  for (const g of agentGoalViews(c)) if (g.done) {
    const src = A.goals.find((x) => x.id === g.id);
    A.goals = A.goals.filter((x) => x !== src); A.xp += 1; lanca(c, 'Prêmio do empresário', src.pay);
    tell(c, 'voce', 'Objetivo do empresário cumprido', `${A.name} riscou da lista: ${g.label.toLowerCase()}. Rendeu ${money(src.pay)}.`);
  }
  while (A.xp >= 3 && A.level < 5) { A.xp -= 3; A.level++; tell(c, 'voce', `${A.name} abriu novas portas`, 'Mais clubes atendem o telefone dele agora, e pagando melhor.'); }
  while (A.goals.length < 3) A.goals.push(agentGoal(c, r));
}

// ---------- características ----------

const STAR_NEED = { 2: [50, 8], 3: [60, 35], 4: [72, 100], 5: [82, 200] };
const WEAK_NEED = { 3: 6, 4: 10, 5: 15 };
const TRAIT_NEED = {
  finalizador: [['shooting', 74], ['goals', 25]], garcom: [['vision', 74], ['assists', 20]], motorzinho: [['stamina', 78], ['games', 60]], altura: [['heading', 74], ['games', 50]],
  ladrao: [['tackling', 74], ['recover', 120]], foguete: [['pace', 80], ['games', 40]], gelado: [['composure', 76], ['objectives', 60]], grudada: [['firstTouch', 75], ['dribbles', 90]],
};
const COUNT_LABEL = { goals: 'Gols', assists: 'Passes para gol', games: 'Jogos', recover: 'Prática de marcação', objectives: 'Objetivos cumpridos', dribbles: 'Prática de drible', weak: 'Semanas de treino com o pé ruim' };
export const traitSlots = (p) => (p.ovr >= 80 ? 3 : p.ovr >= 70 ? 2 : 1);
// Marcos: o que falta para subir uma estrela de drible, o pé ruim ou ganhar uma especialidade.
export function marksView(c) {
  const p = mine(c), n = c.me.count, out = [];
  const need = (k, v) => (ATTR_LABELS[k] ? { label: ATTR_LABELS[k], have: Math.floor(p.attrs[k]), need: v } : { label: COUNT_LABEL[k], have: Math.floor(n[k]), need: v });
  const add = (id, kind, label, desc, req, full = null) => { const ready = req.every((q) => q.have >= q.need); out.push({ id, kind, label, desc, req, ready: ready && !full, blocked: full, progress: round(req.reduce((s, q) => s + clamp(q.have / q.need, 0, 1), 0) / req.length, 2) }); };
  if (p.stars < 5) { const [a, b] = STAR_NEED[p.stars + 1]; add('stars', 'drible', `Drible de ${p.stars + 1} estrelas`, 'Libera dribles mais difíceis em campo.', [need('dribbling', a), need('dribbles', b)]); }
  if (p.weak < 5) add('weak', 'pe', `Pé ruim de ${p.weak + 1} estrelas`, 'A bola sai melhor quando cai do lado errado.', [need('weak', WEAK_NEED[p.weak + 1] || 4)]);
  for (const id in TRAIT_NEED) {
    if (p.traits.includes(id)) continue;
    const slots = traitSlots(p);
    add(id, 'especialidade', TRAITS[id].label, `${TRAITS[id].desc} Em campo: ${Object.entries(TRAITS[id].bonus).map(([k, v]) => `+${v} ${ATTR_LABELS[k].toLowerCase()}`).join(', ')}.`, TRAIT_NEED[id].map(([k, v]) => need(k, v)), p.traits.length >= slots ? (slots === 3 ? 'As três vagas de especialidade já estão ocupadas.' : `A próxima vaga de especialidade abre com nota ${slots === 1 ? 70 : 80}.`) : null);
  }
  return out;
}
export function claimMark(c, id) {
  const p = mine(c), m = marksView(c).find((x) => x.id === id);
  if (!m) return { ok: false, message: 'Essa característica você já tem.' };
  if (!m.ready) return { ok: false, message: m.blocked || 'Ainda falta para liberar.' };
  if (id === 'stars') p.stars++;
  else if (id === 'weak') { p.weak++; c.me.count.weak = 0; }
  else p.traits.push(id);
  c.me.count.marks++; agentCheck(c);
  tell(c, 'voce', `Característica nova: ${m.label}`, m.desc);
  return { ok: true, message: `${m.label}: liberado.`, mark: m };
}
export const PERSONA = {
  humilde: { label: 'Pé no chão', desc: 'O técnico confia mais fácil em você.' }, provocador: { label: 'Provocador', desc: 'Com a torcida é tudo em dobro: amor e vaia.' },
  trabalhador: { label: 'Operário da bola', desc: 'O treino rende um pouco mais.' }, boleiro: { label: 'Boleiro raiz', desc: 'O vestiário é a sua casa.' },
};
export function personaView(c) {
  const list = Object.entries(c.me.persona).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), [id, v] = list[0];
  return { id: v >= 8 ? id : null, label: v >= 8 ? PERSONA[id].label : 'Ainda se mostrando', desc: v >= 8 ? PERSONA[id].desc : 'Suas escolhas vão dizer quem você é.', points: { ...c.me.persona } };
}

// ---------- fim do ano ----------

export function closeSeasonGoals(c) {
  const me = c.me, p = mine(c), list = seasonGoalViews(c);
  let pay = 0;
  for (const g of list) if (g.done) { me.trust = clamp(me.trust + 5, 0, 100); me.fans = clamp(me.fans + 2, 0, 100); pay += nice(p.wage * 0.5); }
  lanca(c, 'Metas da temporada', pay);
  return { list, pay };
}
export function startSeasonMe(c) {
  const me = c.me, r = rngOf(c);
  me.goals = seasonGoals(c, r); me.min = 0; me.deeds = null; me.askedAt = 0;
  delete me.flags.garoto;
  agentCheck(c);
}
// Linha do ano no histórico do personagem.
export function pastLine(c, titles, awards) {
  const p = mine(c), s = p.lg.map((v, i) => v + p.cp[i]);
  return { year: c.year, club: p.club, clubName: c.clubs[p.club].name, div: c.clubs[p.club].div, age: ageOf(p, c.year), ovr: p.ovr, apps: s[0], goals: s[3], assists: s[4], avg: avgOf(s), clean: s[8], titles, awards };
}

export function meView(c) {
  const p = mine(c), me = c.me;
  return {
    player: playerView(c, p), trust: Math.round(me.trust), trustLabel: me.trust >= 80 ? 'Homem de confiança' : me.trust >= 62 ? 'Em alta' : me.trust >= 45 ? 'Em observação' : me.trust >= 28 ? 'Pouco crédito' : 'Fora dos planos',
    fans: Math.round(me.fans), fansLabel: me.fans >= 82 ? 'Ídolo' : me.fans >= 65 ? 'Querido' : me.fans >= 45 ? 'Aceito' : me.fans >= 28 ? 'Contestado' : 'Vaiado',
    cash: me.cash, plan: { ...me.plan }, report: me.report, last: me.last, seasonGoals: seasonGoalViews(c), agent: { name: me.agent.name, level: me.agent.level, goals: agentGoalViews(c) },
    persona: personaView(c), wantOut: me.wantOut, offers: me.offers.length, contract: { wage: p.wage, until: p.until, release: p.rel, bonus: me.contract ? me.contract.bonus : 0, role: p.role }, tryout: me.tryout,
    caps: { apps: me.caps[0], goals: me.caps[1] }, past: me.past.slice(), base: me.base, titles: me.titles.slice(), awards: me.awards.slice(), curve: me.curve.slice(), season: statView(p.lg.map((v, i) => round(v + p.cp[i], 1))),
  };
}
