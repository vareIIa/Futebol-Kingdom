// Quanto cada nota pesa em campo: um jogador sozinho no gramado (ou com um companheiro, ou com um
// rival), com uma nota só mudada e as outras na média, fazendo a mesma coisa várias vezes.
//
//   const N = await import('/tools/notas.js');
//   await N.tabela('/src')                              // cada nota de ruim (0,25) a craque (0,85)
//   await N.tabela('/src', { testes: ['corre'], n: 8 }) // só um teste
//   await N.elencos('/src', { forte: 85, fraco: 65 })   // dois times de notas diferentes: placar e números
//
// corre: 10 m e 30 m saindo parado, e a velocidade máxima · vira: meia-volta e volta em L no pique ·
// conduz: a bola no pique (a que distância fica, quantos toques por segundo) e ziguezague (perde?) ·
// domina: bola forte no pé (a que distância ela fica 0,4 s depois) · passa: 15 e 30 m, erro de lado
// no alvo e de força · chuta: 20 m, espalhamento na linha do gol e velocidade · ombro: correndo lado
// a lado por uma bola, quantas ganha · folego: tempo de pique até cansar.
import { espalha } from './humano.js';

const NOTA = { corre: ['pace', 'accel'], vira: ['accel', 'dribbling'], conduz: ['dribbling'], domina: ['firstTouch'], passa: ['passing'], chuta: ['shooting', 'strength'], ombro: ['strength'], folego: ['stamina'] };

async function um({ raiz, teste, nota, v, n, humano, altura }) {
  const { Match, IDLE_INPUT, attackDir } = await import(`${raiz}/sim/match.js`), { ATTR_KEYS } = await import(`${raiz}/sim/attributes.js`);
  const DT = 1 / 60, H = Math.hypot, L = [];
  const zera = (p) => { p.attrs = Object.fromEntries(Object.keys(p.attrs).concat(ATTR_KEYS).map((k) => [k, 0.5])); p.stamina = 1; p.weakFoot = 0.7; };
  const poe = (p, x, z, f, s = 0) => { p.x = p.px = x; p.z = p.pz = z; p.facing = p.pFacing = f; p.vx = Math.cos(f) * s; p.vz = Math.sin(f) * s; p.ax = p.az = p.w = 0; };
  for (let k = 0; k < n; k++) {
    const m = new Match({ seed: 500 + k, demo: true });
    for (let i = 0; i < 60 * 40 && !(m.phase === 'play' && !m.deadBall && m.time > 2 && m.owner && m.owner.role !== 'GK' && !m.owner.busy && !m.owner.kick); i++) { m.step(DT); m.events.length = 0; }
    const p = m.players.find((q) => q.team === 0 && q.role === 'MF'), M = m.players.find((q) => q.team === 0 && q.role === 'MF' && q !== p), R = m.players.find((q) => q.team === 1 && q.role === 'MF'), b = m.ball, dir = attackDir(0);
    const ficam = new Set([p, teste === 'passa' ? M : null, teste === 'ombro' ? R : null]);
    for (const q of m.players) { zera(q); if (!ficam.has(q)) { q.sentOff = true; q.x = q.px = (q.team ? 1 : -1) * 51; q.z = q.pz = 33.5; q.vx = q.vz = 0; } }
    p.attrs[nota] = v; if (altura) p.height = altura;
    if (humano && m.chegam) m.chegam([{ team: p.team }]); m.demo = !humano; m.controlled = humano ? p : null; m.owner = null; m.passTarget = null; m.offside = null; b.x = -40 * dir; b.z = -30; b.y = 0.11; b.vx = b.vy = b.vz = 0;
    const st = (inp = {}) => { m.step(DT, { ...IDLE_INPUT, ...inp }); m.events.length = 0; if (!humano) m.controlled = null; };
    const dono = () => { b.x = p.x + Math.cos(p.facing) * 0.4; b.z = p.z + Math.sin(p.facing) * 0.4; b.vx = p.vx; b.vz = p.vz; m.setOwner(p); };
    const o = {};
    const z0 = -20 + 40 * ((k * 0.618) % 1);
    if (teste === 'corre') {
      poe(p, -30 * dir, z0 * 0.5, dir > 0 ? 0 : Math.PI); const x0 = p.x;
      for (let i = 0; i < 420; i++) { st({ moveX: dir, moveZ: 0, sprint: true }); const d = Math.abs(p.x - x0); if (!o.dez && d >= 10) o.dez = i * DT; if (!o.trinta && d >= 30) { o.trinta = i * DT; break; } o.max = Math.max(o.max || 0, p.speed); }
    } else if (teste === 'vira') {
      const f = dir > 0 ? 0 : Math.PI; poe(p, -20 * dir, 0, f, 0);
      for (let i = 0; i < 120; i++) st({ moveX: dir, moveZ: 0, sprint: true });
      let x = p.x; for (let i = 0; i < 180; i++) { st({ moveX: -dir, moveZ: 0, sprint: true }); if (p.vx * -dir > 4) { o.volta = i * DT; break; } o.passou = Math.max(o.passou || 0, (p.x - x) * dir); }
      poe(p, -20 * dir, 0, f, 0); for (let i = 0; i < 120; i++) st({ moveX: dir, moveZ: 0, sprint: true });
      x = p.x; for (let i = 0; i < 180; i++) { st({ moveX: 0, moveZ: 1, sprint: true }); if (Math.abs(p.vx) < 0.8 && p.vz > 3) { o.ele = i * DT; o.abre = (p.x - x) * dir; break; } }
    } else if (teste === 'conduz') {
      const f = dir > 0 ? 0 : Math.PI; poe(p, -30 * dir, z0 * 0.5, f, 3); dono();
      let s = 0, c = 0, t = 0, seq = p.touchT, mx = 0, vm = 0;
      for (let i = 0; i < 330 && m.owner === p; i++) { st({ moveX: dir, moveZ: 0, sprint: true }); if (i > 60) { const d = H(b.x - p.x, b.z - p.z); s += d; c++; mx = Math.max(mx, d); vm += p.speed; if (p.touchT > seq) t++; } seq = p.touchT; }
      o.longe = s / Math.max(1, c); o.pior = mx; o.toques = t / Math.max(1, c) * 60; o.v = vm / Math.max(1, c);
      poe(p, -30 * dir, 0, f, 3); dono(); let i = 0;
      for (; i < 480 && m.owner === p; i++) { const g = (Math.floor(i / 26) % 2 ? 1 : -1) * 1.05; st({ moveX: dir * Math.cos(g), moveZ: Math.sin(g), sprint: true }); }
      o.perde = m.owner === p ? 0 : 1; o.anda = Math.abs(p.x + 30 * dir);
    } else if (teste === 'domina') {
      const V = 11 + 9 * ((k * 0.382) % 1), f = ((k * 0.7) % 1 - 0.5) * 0.8; poe(p, 0, 0, 0); m.passTarget = p;
      b.x = 12; b.z = 0; b.vx = -V; b.vz = 0; b.vy = 0; b.y = 0.11; p.facing = p.pFacing = f; m.lastTouch = M; let i = 0;
      for (; i < 150 && m.owner !== p; i++) st({});
      if (m.owner === p) { for (let j = 0; j < 24; j++) st({}); o.fica = H(b.x - p.x, b.z - p.z); o.perto = o.fica < 0.75 ? 1 : 0; o.solta = m.owner === p ? 0 : 1; } else { o.fica = 2.5; o.perto = 0; o.solta = 1; }
    } else if (teste === 'passa') {
      for (const D of [15, 30]) {
        poe(p, -15 * dir, z0 * 0.3, dir > 0 ? 0 : Math.PI); poe(M, p.x + D * dir, p.z, dir > 0 ? Math.PI : 0); dono(); m.time += 2; m.ownSince = m.time - 1;
        let s0 = m.kickSeq, i = 0; const alvo = Math.atan2(M.z - p.z, M.x - p.x);
        const seg = D > 20 ? 24 : 5;
        for (; i < 90 && m.kickSeq === s0; i++) { M.vx = M.vz = 0; M.x = p.x + D * dir; M.z = z0 * 0.3; st({ moveX: dir, moveZ: 0, passPressed: i === 2, passHeld: i >= 2 && i < 2 + seg }); }
        if (m.kickSeq !== s0) { const e = Math.atan2(b.vz, b.vx) - alvo, a = Math.atan2(Math.sin(e), Math.cos(e)); o['lado' + D] = D * Math.tan(a); o['forca' + D] = H(b.vx, b.vz); }
        m.owner = null; m.passTarget = null;
      }
    } else if (teste === 'chuta') {
      poe(p, dir * (52.5 - 20), 0, dir > 0 ? 0 : Math.PI); dono(); m.time += 2; m.ownSince = m.time - 1;
      const s0 = m.kickSeq; let i = 0;
      for (; i < 90 && m.kickSeq === s0; i++) st({ moveX: dir, moveZ: 0, shootPressed: i === 2, shootHeld: i >= 2 && i < 18, shootReleased: i === 18 });
      if (m.kickSeq !== s0) { o.v = H(b.vx, b.vy, b.vz); let y = 0, z = 0, w = b.x; for (let j = 0; j < 120 && Math.abs(b.x) < 52.4; j++) { w = b.x; b.step(DT); y = b.y; z = b.z; } o.z = z; o.y = y; o.dentro = Math.abs(z) < 3.6 && y < 2.4 ? 1 : 0; o.w = w; }
    } else if (teste === 'ombro') {
      const f = dir > 0 ? 0 : Math.PI, s = k % 2 ? 1 : -1; poe(p, -20 * dir, 0, f, 5); poe(R, -20 * dir, 0.8 * s, f, 5); R.facing = R.pFacing = f;
      b.x = p.x + 9 * dir; b.z = 0.4 * s; b.vx = 5.2 * dir; m.lastTouch = null; let i = 0;
      for (; i < 240 && !(m.owner === p || m.owner === R); i++) st({ moveX: dir, moveZ: 0, sprint: true });
      o.ganha = m.owner === p ? 1 : 0; o.ninguem = m.owner ? 0 : 1;
    } else if (teste === 'folego') {
      poe(p, -45 * dir, 0, dir > 0 ? 0 : Math.PI); let i = 0; const z = [];
      for (; i < 60 * 40 && p.stamina > 0.3; i++) { const g = Math.floor(i / 300) % 2 ? -1 : 1; st({ moveX: dir * g, moveZ: 0.05, sprint: true }); }
      o.pique = i * DT; for (let j = 0; j < 60 * 8; j++) st({}); o.volta = p.stamina;
    }
    L.push(o);
  }
  return L;
}

export async function tabela(raiz = '/src', { testes = Object.keys(NOTA), notas = [0.25, 0.4, 0.5, 0.6, 0.85], n = 12, nw = 4, humano = true } = {}) {
  const base = new URL(raiz, location.href).href.replace(/\/$/, ''), jobs = [];
  for (const teste of testes) for (const nota of NOTA[teste]) for (const v of notas) jobs.push({ raiz: base, teste, nota, v, n: teste === 'corre' || teste === 'vira' || teste === 'folego' ? 2 : n, humano });
  const R = await espalha(um.toString(), jobs, nw), T = {};
  jobs.forEach((j, i) => {
    const L = R[i], ks = [...new Set(L.flatMap((o) => Object.keys(o)))], c = [];
    for (const k of ks) {
      const a = L.map((o) => o[k]).filter((x) => Number.isFinite(x)), md = a.reduce((s, x) => s + x, 0) / Math.max(1, a.length), dp = Math.sqrt(a.reduce((s, x) => s + (x - md) ** 2, 0) / Math.max(1, a.length));
      if (k === 'w') continue;
      c.push(/^(lado|z$|y$)/.test(k) ? `${k} ±${dp.toFixed(2)}` : /^forca/.test(k) ? `${k} ${md.toFixed(1)} ±${dp.toFixed(2)}` : `${k} ${md.toFixed(2)}`);
    }
    (T[`${j.teste} · ${j.nota}`] ||= []).push(`${j.v}: ${c.join(' · ')}`);
  });
  return Object.entries(T).map(([k, a]) => `${k}\n  ${a.join('\n  ')}`).join('\n');
}

// Dois times inteiros de notas diferentes (0 a 100): quem ganha e por quanto.
async function umJogo({ raiz, seed, notas }) {
  const { Match } = await import(`${raiz}/sim/match.js`), DT = 1 / 60;
  const T = notas.map((r, i) => ({ id: 't' + i, name: 'T' + i, short: 'T' + i, kit: { shirt: 0xffffff, shorts: 0, socks: 0, gk: 0 }, formation: '4-4-2', ratings: { attack: r, midfield: r, defense: r, pace: r } }));
  const m = new Match({ seed, demo: true, teams: T }), o = { chutes: [0, 0], posse: [0, 0], passes: [0, 0] };
  for (let i = 0; i < 60 * 900 && m.phase !== 'fulltime'; i++) { m.step(DT); for (const e of m.events) if (e.type === 'shot') o.chutes[e.team]++; m.events.length = 0; if (m.owner) o.posse[m.owner.team]++; }
  return { gols: m.score.slice(), ...o };
}
export async function elencos(raiz = '/src', { forte = 85, fraco = 65, jogos = 24, nw = 6 } = {}) {
  const base = new URL(raiz, location.href).href.replace(/\/$/, '');
  const R = await espalha(umJogo.toString(), Array.from({ length: jogos }, (_, k) => ({ raiz: base, seed: 700 + k, notas: k % 2 ? [fraco, forte] : [forte, fraco] })), nw);
  let v = 0, e = 0, g = [0, 0], c = [0, 0], p = [0, 0];
  R.forEach((r, k) => { const f = k % 2 ? 1 : 0, d = r.gols[f] - r.gols[1 - f]; if (d > 0) v++; else if (!d) e++; g[0] += r.gols[f]; g[1] += r.gols[1 - f]; c[0] += r.chutes[f]; c[1] += r.chutes[1 - f]; p[0] += r.posse[f]; p[1] += r.posse[1 - f]; });
  return `${forte} x ${fraco} (${jogos} jogos): o forte ganha ${v}, empata ${e}, perde ${jogos - v - e} · gols ${(g[0] / jogos).toFixed(2)} x ${(g[1] / jogos).toFixed(2)} · chutes ${(c[0] / jogos).toFixed(1)} x ${(c[1] / jogos).toFixed(1)} · posse ${Math.round(100 * p[0] / (p[0] + p[1]))}%`;
}
