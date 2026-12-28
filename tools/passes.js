// Passes em partidas inteiras (src/sim/passes.js, kicks.js). Só simulação.
//
//   const P = await import('/tools/passes.js');
//   await P.jogos('/src', { seeds: [1, 2, 3] })   // IA contra IA
//   await P.botao('/src', { rb: true, n: 40 })    // quem joga aperta A (rb, lb, lt; botao) no meio do jogo
//
// jogos: por família, quantos por partida, quantos chegam a um companheiro (%), distância,
// velocidade de saída e curva (quanto a bola se afasta da linha reta, m); quantos saem de
// primeira, para trás do corpo e quanto tempo ele se vira antes; e saltos da bola entre dois
// passos. bruto: a lista de passes, um a um.
const DT = 1 / 60;
const quant = (a, q) => (a.length ? +[...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(q * a.length))].toFixed(2) : 0);
const media = (a) => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : 0);

// Segue uma bola passada até alguém tocar nela. Devolve o registro pronto ou null.
function segue(m, R) {
  const b = m.ball;
  R.t += DT; R.pts.push(b.x, b.z); R.alto = Math.max(R.alto, b.y);
  if (m.kickSeq === R.seq && !m.owner && m.phase === 'play' && R.t < 5 && m.lastTouch === R.p) return null;
  const q = m.owner || (m.lastTouch !== R.p ? m.lastTouch : null);
  R.fim = m.phase !== 'play' && !q ? 'fora' : !q ? 'solta' : q.team !== R.p.team ? 'cortado' : q === R.mate ? 'alvo' : q === R.p ? 'solta' : 'outro';
  // Curva: o maior afastamento da reta entre a saída e a chegada.
  const n = R.pts.length, x0 = R.pts[0], z0 = R.pts[1], dx = R.pts[n - 2] - x0, dz = R.pts[n - 1] - z0, L = Math.hypot(dx, dz) || 1;
  let c = 0;
  for (let i = 0; i < n; i += 2) { const e = ((R.pts[i] - x0) * dz - (R.pts[i + 1] - z0) * dx) / L; if (Math.abs(e) > Math.abs(c)) c = e; }
  R.curva = c; R.dist = L; delete R.pts;
  return R;
}

export async function jogos(raiz = '/src', { seeds = [1, 2, 3], dur = 0, bruto = false } = {}) {
  const { Match } = await import(`${raiz}/sim/match.js`);
  const L = [];
  const giros = [];
  let salto = 0, erros = 0, gols = 0, chutes = 0;
  for (const seed of seeds) {
    const m = new Match({ seed, demo: true, duration: dur });
    let R = null, seq = m.kickSeq, prim = -1;
    const gira = new Map();
    for (let i = 0; i < 60 * 900 && m.phase !== 'fulltime'; i++) {
      const b = m.ball, bx = b.x, bz = b.z, fase = m.phase, sp = b.speed, own = m.owner;
      m.step(DT);
      const G = own && own.kick;
      if (G && G.gira > 0) gira.set(G, (gira.get(G) || 0) + DT);
      let v = sp; // (batida e desviada no mesmo passo: andou com a velocidade de antes do desvio)
      for (const e of m.events) { if (e.type === 'goal') gols++; if (e.type === 'shot') chutes++; if (e.type === 'deflect') v = Math.max(v, e.speed); }
      m.events = [];
      if (fase === 'play' && m.phase === 'play' && !m.deadBall && Math.hypot(b.x - bx, b.z - bz) > Math.max(v, b.speed) * DT + 0.05) salto++;
      if (!Number.isFinite(b.x + b.z)) { erros++; break; }
      if (R) { const r = segue(m, R); if (r) { L.push(r); R = null; } }
      const armado = m.players.find((q) => q.kickPrim);
      if (m.kickSeq !== seq) {
        seq = m.kickSeq;
        const p = m.players.find((q) => q.depT >= 0 && q.depT < 1e-6);
        if (p && ['pass', 'tabela', 'through', 'lob', 'cross'].includes(p.depK)) {
          const c = Math.cos(p.facing), s = Math.sin(p.facing), dx = bx - p.x, dz = bz - p.z;
          R = { p, seq, t: 0, alto: 0, pts: [bx, bz], kind: p.depK, variant: p.kickVariant || '', fam: p.kickFam || '', ang: p.kickAng, pe: p.kickFoot, v: p.depV0, f: dx * c + dz * s, s: dz * c - dx * s, desde: own === p ? m.time - (m.ownSince || 0) : 9, prim: prim === p.id, v0: b.speed, spin: b.spinY, mate: m.passTarget, sit: `${seed}:${i}:${p.id}` };
        }
      }
      prim = armado ? armado.id : -1;
      if (i % 4000 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    for (const t of gira.values()) giros.push(t);
  }
  if (bruto) return L;
  const G = {};
  for (const r of L) (G[r.fam || `${r.kind} ${r.variant}`.trim()] ||= []).push(r);
  const n = seeds.length, ok = (a) => +(100 * a.filter((r) => r.fim === 'alvo' || r.fim === 'outro').length / (a.length || 1)).toFixed(0);
  return {
    porJogo: +(L.length / n).toFixed(1), certos: ok(L), dePrimeira: +(L.filter((r) => r.prim).length / n).toFixed(1),
    // Correndo: % dos passes rasteiros que saem para trás do corpo (> 1,9 rad), sem contar o calcanhar.
    paraTras: +(100 * L.filter((r) => r.v > 4.5 && r.kind !== 'lob' && r.fam !== 'calcanhar' && Math.abs(r.ang) > 1.9).length / (L.filter((r) => r.v > 4.5 && r.kind !== 'lob').length || 1)).toFixed(0),
    virando: `${(giros.length / n).toFixed(1)}/j ${media(giros)} s`,
    gols: +(gols / n).toFixed(2), chutes: +(chutes / n).toFixed(1), salto, erros,
    familias: Object.fromEntries(Object.entries(G).sort((a, b) => b[1].length - a[1].length).map(([k, a]) => [k, `${(a.length / n).toFixed(1)}/j ${ok(a)}% ${media(a.map((r) => r.dist))}m v0 ${media(a.map((r) => r.v0))} curva ${media(a.map((r) => Math.abs(r.curva)))}/${quant(a.map((r) => Math.abs(r.curva)), 0.95)} alto ${quant(a.map((r) => r.alto), 0.9)}`])),
  };
}

// Quem joga: os times jogam sozinhos até alguém do time 0 ter a bola dominada; dali quem joga
// assume, aponta para um companheiro e aperta o botão. Mede a resposta (passos do aperto até a
// bola sair), a família, o ângulo do alvo no contato e o destino. devolve: a segunda bola é
// tocada de volta de primeira, com o botão apertado enquanto ela vem.
export async function botao(raiz = '/src', { n = 40, seed0 = 300, rb = false, lb = false, lt = false, botao: B = 'pass', hold = [0.05, 0.12], devolve = false, bruto = false } = {}) {
  const { Match, IDLE_INPUT } = await import(`${raiz}/sim/match.js`), { makeRng, angleDiff } = await import(`${raiz}/sim/util.js`);
  const L = [], V = [];
  let nada = 0, perdeu = 0;
  for (let k = 0; k < n; k++) {
    const m = new Match({ seed: seed0 + k, demo: true }), rng = makeRng(41 + k), ate = 15 + 30 * rng();
    let W = null;
    for (let i = 0; i < 60 * 150 && !W; i++) {
      m.step(DT); m.events.length = 0;
      const o = m.owner;
      if (o && o.team === 0 && o.role !== 'GK' && m.phase === 'play' && !m.deadBall && !o.kick && !o.busy && m.time > ate && m.time - m.ownSince > 0.35) W = o;
    }
    if (!W) continue;
    if (m.chegam) m.chegam([{ team: W.team }]); else m.demo = false; m.controlled = W;
    // Um companheiro qualquer a até 26 m, em qualquer direção.
    const Q = m.players.filter((q) => q.team === 0 && q !== W && q.role !== 'GK' && !q.sentOff && Math.hypot(q.x - W.x, q.z - W.z) > 5 && Math.hypot(q.x - W.x, q.z - W.z) < 26);
    if (!Q.length) continue;
    const M = Q[Math.floor(rng() * Q.length)], H = hold[0] + (hold[1] - hold[0]) * rng(), pique = rng() < 0.5, espera = Math.floor(rng() * 20);
    let R = null, seq = m.kickSeq, aperto = -1, ang0 = 0, segunda = -1;
    for (let i = 0; i < 300; i++) {
      const inp = { ...IDLE_INPUT, sprint: pique };
      const c = m.controlled, alvo = c === W ? M : W, dx = alvo.x - c.x, dz = alvo.z - c.z, d = Math.hypot(dx, dz) || 1;
      if (!R && m.owner === W) {
        if (i < espera) { inp.moveX = Math.cos(W.facing); inp.moveZ = Math.sin(W.facing); } else {
          if (aperto < 0) { aperto = i; ang0 = angleDiff(W.facing, Math.atan2(dz, dx)); }
          const s = (i - aperto) * DT;
          inp.moveX = dx / d; inp.moveZ = dz / d; inp[B + 'Pressed'] = i === aperto; inp[B + 'Held'] = s < H;
          inp.finesseHeld = rb; inp.chipHeld = lb; inp.closeHeld = lt;
        }
      } else if (R && devolve && c !== W && c.team === 0 && !m.owner) {
        if (segunda < 0 && i > R.i + 6) segunda = i;
        inp.moveX = dx / d; inp.moveZ = dz / d; inp.passPressed = i === segunda; inp.passHeld = segunda >= 0 && i - segunda < 5;
      }
      const b = m.ball, bx = b.x, bz = b.z, prim = m.controlled && m.controlled.kickPrim;
      m.step(DT, inp); m.events = [];
      if (R && !R.fim) { const r = segue(m, R); if (r) { r.fim ||= 'solta'; if (!devolve) break; } }
      if (m.kickSeq !== seq) {
        seq = m.kickSeq;
        const p = m.players.find((q) => q.depT >= 0 && q.depT < 1e-6);
        if (!p) break;
        const r = { p, i, seq, t: 0, alto: 0, pts: [bx, bz], fam: p.kickFam, ang0, ang: p.kickAng, v: p.depV0, v0: b.speed, mate: m.passTarget, lat: i - aperto, solta: i - aperto - Math.ceil(H / DT), prim, sit: seed0 + k };
        if (!R) { R = r; L.push(r); } else { V.push(r); break; }
      }
      if (!R && (m.owner !== W || m.phase !== 'play')) { perdeu++; break; }
      if (!R && aperto >= 0 && i - aperto > 70) { nada++; break; }
    }
    if (k % 8 === 7) await new Promise((r) => setTimeout(r, 0));
  }
  if (bruto) return { L, V };
  const G = {}, F = {};
  for (const r of L) { (G[r.fam] ||= []).push(r); F[r.fim || '?'] = (F[r.fim || '?'] || 0) + 1; }
  return { n: L.length, nada, perdeu, fim: F, doAperto: [quant(L.map((r) => r.lat), 0.1), quant(L.map((r) => r.lat), 0.5), quant(L.map((r) => r.lat), 0.9), quant(L.map((r) => r.lat), 1)],
    paraTras: L.filter((r) => r.fam !== 'calcanhar' && Math.abs(r.ang) > 1.9).length,
    familias: Object.fromEntries(Object.entries(G).map(([f, a]) => [f, `${a.length} v0 ${media(a.map((r) => r.v0))} curva ${media(a.map((r) => Math.abs(r.curva || 0)))} ang ${media(a.map((r) => Math.abs(r.ang)))} resp ${media(a.map((r) => r.lat))}`])),
    devolvidas: devolve ? { n: V.length, dePrimeira: V.filter((r) => r.prim).length, fams: V.reduce((o, r) => { o[r.fam] = (o[r.fam] || 0) + 1; return o; }, {}) } : undefined };
}
