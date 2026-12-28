// Erro e pressão: passe, chute e domínio deixam de sair limpos. O erro cresce
// com marcador em cima, bola forte, pé ruim, corpo desequilibrado e cansaço, e
// diminui com a qualidade do jogador.
//
// A ideia central: a dificuldade do lance multiplica um erro de base, e a
// habilidade divide. Um bom jogador livre e equilibrado erra quase nada; o
// mesmo jogador de costas, apertado e com o pé ruim erra de verdade.
import { Math } from '../core/mat.js';
import { DOMINIO, PLAYER } from '../config.js';
import { gauss } from './collide.js';
import { attrOf } from './attributes.js';
import { noChao } from './queda.js';

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Pressão sobre o jogador, de 0 (livre) a 1 (sufocado). Conta cada adversário
// por perto: mais se está colado, mais ainda se vem correndo para cima, e um
// pouco menos se vem por trás e ele ainda não sentiu.
export function pressureOn(players, p) {
  let free = 1;
  const fx = Math.cos(p.facing), fz = Math.sin(p.facing);
  for (const q of players) {
    if (q.team === p.team) continue;
    const dx = q.x - p.x, dz = q.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > 5.5) continue;
    let c = 1 - smooth(0.9, 5, d);
    const closing = d > 0.05 ? -((q.vx - p.vx) * dx + (q.vz - p.vz) * dz) / d : 0;
    c *= 1 + Math.max(0, Math.min(1, closing / 6)) * 0.5;
    if (d > 0.05 && (dx * fx + dz * fz) / d < -0.3) c *= 0.75; // por trás
    if (noChao(q)) c *= 0.3; // caído não aperta
    free *= 1 - Math.min(0.9, c * 0.75);
  }
  return 1 - free;
}

// Equilíbrio do corpo para bater na bola, de 0 (torto) a 1 (plantado).
// kickAngle: ângulo do alvo em relação ao corpo, em radianos.
export function balanceOf(p, kickAngle = 0) {
  let b = 1;
  const sp = Math.hypot(p.vx, p.vz) / PLAYER.sprintSpeed;
  b -= 0.22 * sp * sp;                                   // no pique o corpo não assenta
  const a = Math.abs(kickAngle);
  b -= 0.3 * smooth(0.9, 2.0, a) + 0.3 * smooth(2.0, 3.0, a); // bater cruzado ou de costas
  if (noChao(p)) b -= 0.35;
  if (p.boostT > 0) b -= 0.06;                           // saindo de um drible
  return Math.max(0.1, b);
}

// Erro de base de cada gesto (desvio de direção em radianos, jogador mediano,
// livre e equilibrado). 0,02 rad é pouco mais de 1 grau: 35 cm a 20 metros.
const BASE = {
  pass: 0.018, through: 0.028, lob: 0.034, cross: 0.04,
  shot: 0.034, finesse: 0.02, chip: 0.036,
  header: 0.07, volley: 0.085, clear: 0.11,
};
const SKILL = {
  pass: 'passing', through: 'vision', lob: 'passing', cross: 'passing',
  shot: 'shooting', finesse: 'shooting', chip: 'composure',
  header: 'heading', volley: 'shooting', clear: 'tackling',
};

// Erro de um passe ou chute.
//   kind: 'pass' | 'through' | 'lob' | 'cross' | 'shot' | 'finesse' | 'chip' | 'header' | 'volley' | 'clear'
//   ctx: { pressure, balance, weak (pé ruim), firstTime (de primeira), ballSpeed (m/s, bola chegando), power (0 a 1),
//          gesto (quanto a parte do pé é mais difícil que a chapa: passes.js) }
// Devolve { angle: desvio em radianos (com sinal), power: multiplicador da força,
//           lift: elevação extra em radianos, difficulty } — difficulty serve para
//           o som, a torcida e a animação saberem que o lance era difícil.
export function kickError(p, kind, ctx, rng) {
  const skill = attrOf(p, SKILL[kind] || 'passing');
  const cool = attrOf(p, 'composure');
  const pressure = ctx.pressure || 0, balance = ctx.balance == null ? 1 : ctx.balance;
  let diff = 1;
  diff *= 1 + 1.5 * pressure * Math.max(0.1, 1.55 - 1.5 * cool);                 // sangue frio segura a pressão
  diff *= 1 + 1.3 * (1 - balance);
  if (ctx.weak) diff *= 1 + 1.6 * (1 - (p.weakFoot == null ? 0.6 : p.weakFoot));
  if (ctx.gesto) diff *= ctx.gesto;
  if (ctx.firstTime) diff *= 1.35 + Math.min(0.6, (ctx.ballSpeed || 0) / 30);
  if (ctx.power != null) diff *= 1 + 0.5 * Math.max(0, ctx.power - 0.6) / 0.4; // força demais custa
  diff *= 1 + 0.4 * (1 - (p.stamina == null ? 1 : p.stamina));

  // extraOnly: quem chama já tem o erro do lance limpo (mira, força); aqui entra
  // só o que a situação acrescenta. Livre, equilibrado e com o pé bom dá zero.
  const sigma = (BASE[kind] || 0.03) * (ctx.extraOnly ? diff - 1 : diff) * (1.3 - skill * 1.1);
  const g = gauss(rng);
  return {
    angle: g * sigma,
    power: 1 + gauss(rng) * Math.min(0.2, sigma * 2.2),
    lift: Math.abs(gauss(rng)) * sigma * (kind === 'shot' || kind === 'volley' ? 1.1 : 0.4),
    difficulty: diff,
  };
}

// Domínio de bola. Bola forte, alta, com marcador em cima ou no pé ruim pode
// escapar: em vez de morrer no pé, ela sai alguns palmos (ou metros).
//   ctx: { pressure, balance, relSpeed (velocidade da bola em relação ao jogador, m/s),
//          height (altura da bola, m), weak }
// Devolve { heavy: metros que a bola escapa além do normal (0 = dominou limpo),
//           angle: para que lado, em radianos em relação a de onde ela veio,
//           loose: se escapou a ponto de ficar em disputa }.
export function touchError(p, ctx, rng) {
  const skill = attrOf(p, 'firstTouch');
  const pressure = ctx.pressure || 0, balance = ctx.balance == null ? 1 : ctx.balance;
  // Até certa velocidade (passe firme, mesmo correndo ao encontro) ele domina sem pensar; daí para
  // cima fica difícil depressa. Quem tem o pé duro sofre bem antes do craque (DOMINIO.firme).
  let hard = Math.max(0, ((ctx.relSpeed || 0) - DOMINIO.firme[0] - DOMINIO.firme[1] * skill) / 14);
  hard += Math.max(0, (ctx.height || 0) - 0.4) * 0.35;
  hard *= 1 + 1.2 * pressure;
  hard *= 1 + 0.9 * (1 - balance);
  if (ctx.weak) hard *= 1 + 1.2 * (1 - (p.weakFoot == null ? 0.6 : p.weakFoot));
  hard += Math.max(0, pressure - 0.5) * 0.12; // sufocado, até bola fácil pode fugir um pouco

  const sigma = hard * (1.35 - skill * 1.2);
  const heavy = Math.max(0, Math.abs(gauss(rng)) * sigma * 1.6 - 0.2);
  return {
    heavy: Math.min(3, heavy),
    angle: gauss(rng) * (0.3 + sigma * 0.6),
    loose: heavy > 1.15,
  };
}
