// Bola que bate nas coisas: corpo dos jogadores, trave, quique com efeito e
// dividida. Tudo aqui muda a velocidade da bola a partir do ponto de contato no
// próprio caminho dela; nada a reposiciona fora desse caminho.
//
// Funções puras em relação à partida: recebem a bola, os jogadores e um gerador
// de números (rng) e devolvem o que aconteceu. Quem chama decide o que fazer
// com isso (último toque, evento, som).
import { PITCH, BALL } from '../config.js';

const HL = PITCH.halfLength, GHW = PITCH.goalHalfWidth, GH = PITCH.goalHeight;
export const POST_RADIUS = 0.06;

// Número com distribuição em sino, média 0 e desvio ~1, limitado a ±3.
export function gauss(rng) { return (rng() + rng() + rng() - 1.5) * 2; }

// Parte do corpo na altura y (y já descontado o salto). Cada parte tem um raio
// e devolve a bola de um jeito: perna rebate, peito amortece, cabeça rebate mais.
export function bodyAt(height, y) {
  const h = height || 1.8;
  if (y < 0 || y > h + 0.03) return null;
  if (y < h * 0.52) return { part: 'legs', radius: 0.19, bounce: 0.42 };
  if (y < h * 0.82) return { part: 'body', radius: 0.23, bounce: 0.26 };
  return { part: 'head', radius: 0.11, bounce: 0.55 };
}

// Primeiro instante t (0 a 1) em que o segmento a→b entra no círculo de raio R
// centrado na origem; -1 se não entra. Varredura: a 30 m/s a bola anda meio
// metro por passo e atravessaria um corpo se só olhássemos a posição final.
function sweep(ax, az, bx, bz, R) {
  const dx = bx - ax, dz = bz - az;
  const c = ax * ax + az * az - R * R;
  const b = ax * dx + az * dz;
  if (c <= 0) return b < 0 ? 0 : -1; // já dentro: só conta se está entrando mais
  const a = dx * dx + dz * dz;
  if (a < 1e-10 || b >= 0) return -1;
  const disc = b * b - a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / a;
  return t >= 0 && t <= 1 ? t : -1;
}

// Bola contra o corpo dos jogadores, neste passo.
//   opts.skip(p)    — jogadores que não contam (quem acabou de chutar, quem vai dominar)
//   opts.jumpOf(p)  — altura do salto do jogador, se houver
//   opts.rng        — gerador de números da partida
//   opts.dt         — duração do passo
// Devolve null ou { player, part, speed } e já deixa a bola com a nova velocidade.
export function collideBall(ball, players, opts) {
  const { rng, dt } = opts;
  let hit = null, ht = 2;
  for (const p of players) {
    if (opts.skip && opts.skip(p)) continue;
    // No referencial do jogador: ele também se move durante o passo.
    const ax = ball.px - p.px, az = ball.pz - p.pz;
    const bx = ball.x - p.x, bz = ball.z - p.z;
    if (Math.min(Math.hypot(ax, az), Math.hypot(bx, bz)) > 1.2 + Math.hypot(bx - ax, bz - az)) continue;
    // Bola rasteira passando perto: quem está livre estica a perna para bloquear.
    const stretch = opts.legReach ? opts.legReach(p) : 0;
    // Raio maior primeiro; a parte do corpo certa sai da altura no contato.
    const wide = Math.max(0.23, 0.19 + stretch);
    const t0 = sweep(ax, az, bx, bz, wide + BALL.radius);
    if (t0 < 0 || t0 >= ht) continue;
    const y = ball.py + (ball.y - ball.py) * t0 - (opts.jumpOf ? opts.jumpOf(p) : 0);
    const found = bodyAt(p.height, y);
    if (!found) continue;
    const body = found.part === 'legs' && stretch > 0 ? { ...found, radius: found.radius + stretch } : found;
    const t = body.radius === wide ? t0 : sweep(ax, az, bx, bz, body.radius + BALL.radius);
    if (t < 0 || t >= ht) continue;
    // Caneta: bola rasteira, vindo de frente e no meio das pernas, às vezes passa.
    if (body.part === 'legs' && y < 0.3) {
      const cx = ax + (bx - ax) * t, cz = az + (bz - az) * t;
      const off = Math.abs(-Math.sin(p.facing) * cx + Math.cos(p.facing) * cz);
      if (off < 0.07 && rng() < 0.3) continue;
    }
    hit = { p, body, t, y: ball.py + (ball.y - ball.py) * t }; ht = t;
  }
  if (!hit) return null;

  const { p, body, t } = hit;
  // Ponto de contato e normal (do jogador para a bola).
  const cx = ball.px + (ball.x - ball.px) * t, cz = ball.pz + (ball.z - ball.pz) * t;
  const qx = p.px + (p.x - p.px) * t, qz = p.pz + (p.z - p.pz) * t;
  let nx = cx - qx, nz = cz - qz;
  const nl = Math.hypot(nx, nz) || 1;
  nx /= nl; nz /= nl;
  // Corpo não é cilindro: a normal varia um pouco, e é daí que vem o imprevisto.
  const wob = gauss(rng) * (body.part === 'legs' ? 0.3 : 0.18);
  const cw = Math.cos(wob), sw = Math.sin(wob);
  let mx = nx * cw - nz * sw, mz = nx * sw + nz * cw;

  let rvx = ball.vx - p.vx, rvz = ball.vz - p.vz;
  let vn = rvx * mx + rvz * mz;
  if (vn >= 0) { mx = nx; mz = nz; vn = rvx * mx + rvz * mz; }
  if (vn >= 0) return null; // já está se afastando
  const speed = -vn;
  // Rebate na normal, perde um pouco no atrito lateral.
  const tx = rvx - vn * mx, tz = rvz - vn * mz;
  rvx = tx * 0.78 - vn * body.bounce * mx;
  rvz = tz * 0.78 - vn * body.bounce * mz;
  ball.vx = rvx + p.vx; ball.vz = rvz + p.vz;
  if (body.part === 'legs') ball.vy = ball.vy * 0.4 + speed * 0.14 * rng(); // espirra para cima
  else if (body.part === 'body') ball.vy = ball.vy * 0.35 - 0.5;             // peito: a bola morre e cai
  else ball.vy = ball.vy * 0.5 + speed * 0.2 * rng();
  // O desvio dá efeito à bola.
  ball.spinY = (ball.spinY || 0) * 0.3 + (mx * tz - mz * tx) * 1.5;

  // A bola segue do ponto de contato com a velocidade nova pelo resto do passo.
  const rest = (1 - t) * dt;
  ball.x = cx + ball.vx * rest; ball.z = cz + ball.vz * rest;
  ball.y = Math.max(BALL.radius, hit.y + ball.vy * rest);
  return { player: p, part: body.part, speed };
}

// Trave e travessão de verdade: cilindros. O resultado (entra, sai, volta para a
// área) depende de onde a bola pega, e não de sorteio.
// Devolve null ou { hit: 'post' | 'bar', side, speed }.
export function collideGoalFrame(ball, dt, rng) {
  const R = POST_RADIUS + BALL.radius;
  let best = null, bt = 2;
  for (const s of [-1, 1]) {
    if (Math.abs(ball.x - s * HL) > 1.5 && Math.abs(ball.px - s * HL) > 1.5) continue;
    for (const c of [-1, 1]) {
      // Poste: círculo no plano do chão.
      const t = sweep(ball.px - s * HL, ball.pz - c * GHW, ball.x - s * HL, ball.z - c * GHW, R);
      if (t >= 0 && t < bt && ball.py + (ball.y - ball.py) * t < GH + POST_RADIUS) { bt = t; best = { hit: 'post', s, c }; }
    }
    // Travessão: círculo no plano vertical que corta o gol.
    const t = sweep(ball.px - s * HL, ball.py - GH, ball.x - s * HL, ball.y - GH, R);
    if (t >= 0 && t < bt && Math.abs(ball.pz + (ball.z - ball.pz) * t) < GHW + POST_RADIUS) { bt = t; best = { hit: 'bar', s }; }
  }
  if (!best) return null;

  const t = bt, e = 0.62;
  const cx = ball.px + (ball.x - ball.px) * t, cy = ball.py + (ball.y - ball.py) * t, cz = ball.pz + (ball.z - ball.pz) * t;
  let speed;
  if (best.hit === 'post') {
    let nx = cx - best.s * HL, nz = cz - best.c * GHW;
    const nl = Math.hypot(nx, nz) || 1;
    nx /= nl; nz /= nl;
    const vn = ball.vx * nx + ball.vz * nz;
    if (vn >= 0) return null;
    ball.vx -= (1 + e) * vn * nx; ball.vz -= (1 + e) * vn * nz;
    ball.vy *= 0.9;
    speed = -vn;
  } else {
    let nx = cx - best.s * HL, ny = cy - GH;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl; ny /= nl;
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn >= 0) return null;
    ball.vx -= (1 + e) * vn * nx; ball.vy -= (1 + e) * vn * ny;
    ball.vz *= 0.92;
    speed = -vn;
  }
  // Um nada de irregularidade (solda, tinta); a geometria já varia o bastante.
  const w = gauss(rng) * 0.03, cw = Math.cos(w), sw = Math.sin(w);
  const vx = ball.vx * cw - ball.vz * sw, vz = ball.vx * sw + ball.vz * cw;
  ball.vx = vx; ball.vz = vz;
  const rest = (1 - t) * dt;
  ball.x = cx + ball.vx * rest; ball.y = Math.max(BALL.radius, cy + ball.vy * rest); ball.z = cz + ball.vz * rest;
  return { hit: best.hit, side: best.s, speed };
}

// Quique com efeito. Chamar quando a bola acabou de bater no chão (vy virou
// para cima). Efeito lateral desvia a bola; efeito para a frente (ball.topSpin
// > 0) faz ela correr, para trás (< 0) faz ela "morder" e frear; o gramado
// acrescenta uma irregularidade pequena, maior quanto mais forte o quique.
export function onBounce(ball, rng) {
  const hs = Math.hypot(ball.vx, ball.vz);
  if (hs < 0.5) return;
  const top = ball.topSpin || 0;
  const keep = Math.max(0.6, Math.min(1.12, 1 + 0.02 * top));
  const turn = 0.002 * (ball.spinY || 0) + gauss(rng) * 0.012 * Math.min(1, hs / 10);
  const c = Math.cos(turn), s = Math.sin(turn);
  const vx = (ball.vx * c - ball.vz * s) * keep, vz = (ball.vx * s + ball.vz * c) * keep;
  ball.vx = vx; ball.vz = vz;
  ball.vy *= 1 + gauss(rng) * 0.05;
  ball.spinY = (ball.spinY || 0) * 0.6;
  ball.topSpin = top * 0.45;
}

// Dividida: dois adversários chegam juntos na bola. Ela espirra de lado, e para
// que lado depende de quem chega com mais força e embalo.
// sa, sb: força de cada um (0 a 1). Devolve { favor: a | b | null, speed }.
export function resolveChallenge(ball, a, b, rng, sa = 0.5, sb = 0.5) {
  let dx = b.x - a.x, dz = b.z - a.z;
  const d = Math.hypot(dx, dz) || 1;
  dx /= d; dz /= d;
  // Embalo de cada um na direção do outro.
  const ma = Math.max(0, a.vx * dx + a.vz * dz), mb = Math.max(0, -(b.vx * dx + b.vz * dz));
  const pa = sa * (1 + ma * 0.12), pb = sb * (1 + mb * 0.12);
  // > 0: a leva vantagem. A força pesa, mas não decide sozinha: o mais fraco
  // ainda ganha uma em cada dez ou quinze, senão a dividida vira conta de somar.
  const edge = (pa - pb) / (pa + pb || 1) * 0.7 + gauss(rng) * 0.3;
  const speed = 3.5 + (ma + mb) * 0.45 + rng() * 2;
  // Sai para um dos lados da disputa, empurrada para as costas de quem perdeu.
  const sideSign = rng() < 0.5 ? -1 : 1;
  const along = Math.max(-0.8, Math.min(0.8, edge * 1.6));
  let vx = -dz * sideSign * (1 - Math.abs(along) * 0.5) + dx * along;
  let vz = dx * sideSign * (1 - Math.abs(along) * 0.5) + dz * along;
  const l = Math.hypot(vx, vz) || 1;
  ball.vx = vx / l * speed; ball.vz = vz / l * speed;
  ball.vy = 1 + rng() * 2.5;
  ball.spinY = gauss(rng) * 12;
  return { favor: Math.abs(edge) < 0.12 ? null : edge > 0 ? a : b, speed };
}
