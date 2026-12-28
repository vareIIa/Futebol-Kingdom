// Alguém toca na bola de costas? Em cada toque, passe e chute: onde a bola estava em relação ao
// corpo (graus a partir da frente) e para onde ela saiu. Só simulação, espalhada por workers (console):
//
//   const C = await import('/tools/costas.js');
//   await C.emJogo('/src', { seeds: [1, 2, 3, 4] })   // IA x IA
//   await C.naMao('/src', { n: 120, botao: 'pass' })  // quem joga aponta para qualquer lado e passa
//
// emJogo aceita muda: { 'NOTAS.escapa.1': 1 } para experimentar um número de config.js sem mexer nele.
//
// atras: % com a bola a mais de 100 graus da frente do corpo; sai: % em que ela sai a mais de 100
// graus (o calcanhar é o gesto certo para isso e fica fora da conta). piores: [graus, tipo, semente, jogador, passo].
import { espalha } from './humano.js';

async function jogo({ raiz, seed, de, seg, muda }) {
  const C = await import(`${raiz}/config.js`);
  for (const k in muda || {}) { const r = k.split('.'), u = r.pop(); r.reduce((o, q) => o[q], C)[u] = muda[k]; }
  const { Match } = await import(`${raiz}/sim/match.js`), m = new Match({ seed, demo: true }), DT = 1 / 60, L = [];
  const graus = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180 / Math.PI;
  for (let i = 0; i < 60 * (de + seg) && m.phase !== 'fulltime'; i++) {
    const b = m.ball, dono = m.owner, seq = m.kickSeq, t0 = m.players.map((p) => (p.touchT > 0 ? p.touchT - DT : 0)), bx = b.x, by = b.y, bz = b.z, morta = m.deadBall;
    m.step(DT);
    const ev = m.events.map((e) => e.type); m.events.length = 0;
    if (i < 60 * de || m.phase !== 'play' || morta) continue;
    for (const p of m.players) if (p.role !== 'GK' && p.touchT > t0[p.id] + 1e-6) {
      // (Conduzindo, o toque é antes de a bola andar neste passo; dominando, depois.)
      const dx = (dono === p ? bx : b.x) - p.x, dz = (dono === p ? bz : b.z) - p.z;
      L.push({ k: (dono === p ? 'conduz ' : 'domina ') + p.touchKind, a: graus(p.facing, Math.atan2(dz, dx)), s: graus(p.facing, p.touchAng), d: Math.hypot(dx, dz), v: p.speed, y: by, o: [seed, p.id, i] });
    }
    if (m.kickSeq !== seq && m.lastTouch && m.lastTouch.role !== 'GK') {
      const p = m.lastTouch, dx = bx - p.x, dz = bz - p.z, ar = ev.includes('header') ? 'cabeca' : ev.includes('volley') ? 'voleio' : '';
      L.push({ k: 'chute ' + (ar || `${p.kickKind}/${p.kickFam || p.kickStyle || '-'}`), a: graus(p.facing, Math.atan2(dz, dx)), s: graus(p.facing, Math.atan2(b.vz, b.vx)), d: Math.hypot(dx, dz), v: p.speed, y: by, o: [seed, p.id, i] });
    }
  }
  return L;
}

// Quem joga assume quem dominou, vira o direcional para um lado qualquer e aperta o botão.
async function mao({ raiz, de, n, botao, hold }) {
  const { Match, IDLE_INPUT } = await import(`${raiz}/sim/match.js`), { makeRng } = await import(`${raiz}/sim/util.js`), DT = 1 / 60, L = [];
  const graus = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180 / Math.PI;
  for (let k = de; k < de + n; k++) {
    const m = new Match({ seed: 500 + k, demo: true }), rng = makeRng(71 + k), ate = 12 + 20 * rng();
    let W = null;
    for (let i = 0; i < 60 * 120 && !W; i++) {
      m.step(DT); m.events.length = 0;
      const o = m.owner;
      if (o && o.team === 0 && o.role !== 'GK' && m.phase === 'play' && !m.deadBall && !o.kick && !o.busy && m.time > ate && m.time - m.ownSince > 0.3) W = o;
    }
    if (!W) continue;
    if (m.chegam) m.chegam([{ team: W.team }]); else m.demo = false; m.controlled = W;
    const vira = rng() * 2 * Math.PI, ang = W.facing + vira, H = hold[0] + (hold[1] - hold[0]) * rng(), pique = rng() < 0.5, antes = Math.floor(rng() * 12);
    for (let i = 0, ap = -1; i < 120; i++) {
      const inp = { ...IDLE_INPUT, sprint: pique, moveX: Math.cos(ang), moveZ: Math.sin(ang) }, b = m.ball, seq = m.kickSeq;
      if (i >= antes) { if (ap < 0) ap = i; inp[botao + 'Pressed'] = i === ap; inp[botao + 'Held'] = (i - ap) * DT < H; }
      const bx = b.x, bz = b.z, by = b.y;
      m.step(DT, inp); m.events.length = 0;
      if (m.kickSeq !== seq) {
        if (m.lastTouch !== W) break;
        const dx = bx - W.x, dz = bz - W.z, sai = Math.atan2(b.vz, b.vx);
        L.push({ k: `${W.kickKind}/${W.kickFam || W.kickStyle || '-'}`, a: graus(W.facing, Math.atan2(dz, dx)), s: graus(W.facing, sai), d: Math.hypot(dx, dz), v: W.speed, y: by, pediu: graus(0, vira), demora: (i - ap) * DT, erra: graus(ang, sai), o: [500 + k, W.id, i] });
        break;
      }
      if (m.owner !== W) { L.push({ k: 'perdeu', a: 0, s: 0, d: 0, v: 0, y: 0, pediu: graus(0, vira), demora: 0, erra: 0, o: [500 + k, W.id, i] }); break; }
    }
  }
  return L;
}

const pct = (a, f) => +(100 * a.filter(f).length / Math.max(1, a.length)).toFixed(1), med = (a, f) => +(a.reduce((s, r) => s + f(r), 0) / Math.max(1, a.length)).toFixed(2);
const resume = (a) => `n ${a.length} · atrás ${pct(a, (r) => r.a > 100)}% (>130: ${pct(a, (r) => r.a > 130)}%) · sai ${pct(a, (r) => r.s > 100)}% (>130: ${pct(a, (r) => r.s > 130)}%) · longe ${pct(a, (r) => r.d > 0.75)}% · v ${med(a, (r) => r.v)}`;
const piores = (a, q, n) => a.filter((r) => !/calcanhar/.test(r.k)).sort((x, y) => y[q] - x[q]).slice(0, n).map((r) => `${r[q].toFixed(0)} ${r.k} ${r.o.join(' ')}`).join(' | ');
function tabela(L, extra = () => '') {
  const T = {}; for (const r of L) (T[r.k] ||= []).push(r);
  return Object.fromEntries(Object.entries(T).sort((a, b) => b[1].length - a[1].length).map(([k, a]) => [k, resume(a) + extra(a)]));
}

export async function emJogo(raiz = '/src', { seeds = [1, 2, 3, 4], de = 15, seg = 120, nw = 4, bruto = false, muda = null } = {}) {
  const base = new URL(raiz, location.href).href.replace(/\/$/, ''), L = (await espalha(jogo.toString(), seeds.map((seed) => ({ raiz: base, seed, de, seg, muda })), nw)).flat();
  if (bruto) return L;
  const toque = L.filter((r) => !r.k.startsWith('chute')), chute = L.filter((r) => r.k.startsWith('chute') && !/calcanhar|cabeca|voleio/.test(r.k));
  return { toques: resume(toque), dominios: resume(L.filter((r) => r.k.startsWith('domina'))), chutes: resume(chute), ...tabela(L), 'piores atrás (toque)': piores(toque, 'a', 10), 'piores atrás (chute)': piores(chute, 'a', 8), 'piores sai (chute)': piores(chute, 's', 10) };
}

export async function naMao(raiz = '/src', { n = 120, botao = 'pass', hold = [0.03, 0.1], nw = 4, bruto = false } = {}) {
  const base = new URL(raiz, location.href).href.replace(/\/$/, ''), jobs = [];
  for (let de = 0; de < n; de += 15) jobs.push({ raiz: base, de, n: Math.min(15, n - de), botao, hold });
  const L = (await espalha(mao.toString(), jobs, nw)).flat();
  if (bruto) return L;
  const ex = (a) => ` · demora ${med(a, (r) => r.demora)} s · erra ${med(a, (r) => r.erra)}°`, faixa = (x, y) => L.filter((r) => r.k !== 'perdeu' && r.pediu >= x && r.pediu < y);
  return { todos: resume(L) + ex(L), 'pediu 0–60°': resume(faixa(0, 60)) + ex(faixa(0, 60)), '60–120°': resume(faixa(60, 120)) + ex(faixa(60, 120)), '120–180°': resume(faixa(120, 181)) + ex(faixa(120, 181)), ...tabela(L, ex), 'piores sai': piores(L, 's', 10) };
}
