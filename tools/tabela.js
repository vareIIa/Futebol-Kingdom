// Tabelas em partidas inteiras (src/sim/tabela.js). Só simulação.
//
//   const T = await import('/tools/tabela.js');
//   await T.jogos('/src', { seeds: [1, 2, 3] })              // IA contra IA
//   await T.humano('/src', { n: 40, volta: 'primeira' })     // quem joga aperta LB + A
//   T.desenha(canvas, (await T.humano('/src', { bruto: true })).slice(0, 12))   // vistas de cima
//
// chegou: % dos passes que chegaram a um companheiro (nas outras não há tabela). livre, dessas: em
// algum momento (de 0,5 s depois do toque em diante) teve ≥ 3 m até o adversário mais perto, ou
// passou da linha deles depois de a bola sair. volta (humano): 'primeira' (devolve de
// primeira), 'domina' (domina e devolve com A), 'enfia' (domina e devolve com Y), '' (não devolve).
const DT = 1 / 60;
const media = (a) => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : 0);
const pct = (a, f) => (a.length ? Math.round(100 * a.filter(f).length / a.length) : 0);
const conta = (a, f) => a.reduce((o, r) => { const k = f(r); o[k] = (o[k] || 0) + 1; return o; }, {});

// (dir: para onde o time dele ataca neste tempo.)
function abre(m, p, dir) {
  const foto = m.players.filter((q) => !q.sentOff).map((q) => [q.x * dir, q.z * dir, q.team === p.team ? (q.id === p.tabCom ? 2 : 1) : 0]);
  return { p, com: m.players[p.tabCom], dir, t: 0, x0: p.x, z0: p.z, j0: p.tabJ, js: { lado: 0, pique: 0 }, v0: p.depV0, V: p.depV, livreEm: -1, folga: 0, foto, pts: [], alvo: [p.runX * dir, p.runZ * dir], trocas: 0, em: m.time, seq: m.kickSeq, fim: '', nota: 0 };
}

// Um passo do registro. Devolve true quando a jogada acabou.
function anda(m, R) {
  const p = R.p, d = R.dir;
  R.t += DT; R.pts.push(p.x * d, p.z * d);
  let ele = 99;
  for (const q of m.players) if (q.team !== p.team && q.role !== 'GK' && !q.sentOff) ele = Math.min(ele, Math.hypot(q.x - p.x, q.z - p.z));
  for (const e of m.events) if (e.type === 'out' && e.kind === 'offside' && e.team !== p.team && R.ele !== undefined && Math.hypot(m.ball.x - p.x, m.ball.z - p.z) < 4) R.fim = 'impedido';
  if (p.runT > 0) {
    R.js[p.tabJ]++;
    if (Math.hypot(p.runX * d - R.alvo[0], p.runZ * d - R.alvo[1]) > 0.5) { R.trocas++; R.alvo = [p.runX * d, p.runZ * d]; }
    if (R.t > 0.5) { R.folga = Math.max(R.folga, ele); if (R.livreEm < 0 && (ele >= 3 || p.x * d > m.offLine[p.team] + 0.3)) R.livreEm = R.t; }
  }
  R.ele = ele;
  if (m.phase !== 'play' && !R.fim) R.fim = 'parou';
  if (m.lastTouch && m.lastTouch !== p && m.lastTouch.team === p.team) R.chegou = true;
  if (!R.fim && m.owner === p) R.fim = 'recebeu';
  if (!R.fim && m.owner && m.owner.team !== p.team) R.fim = 'perdeu';
  if (!R.fim && R.t > 3.6) R.fim = 'seguiu';
  if (R.fim) R.ganho = (p.x - R.x0) * d;
  return !!R.fim;
}

function resumo(T, n) {
  const L = T.filter((r) => r.chegou);
  return {
    n: T.length, chegou: pct(T, (r) => r.chegou), livre: pct(L, (r) => r.livreEm > 0), livreEm: media(L.filter((r) => r.livreEm > 0).map((r) => r.livreEm)), folga: media(L.map((r) => r.folga)),
    fim: conta(L, (r) => r.fim), ganho: media(L.map((r) => r.ganho)), saiDe: conta(L, (r) => r.j0), lado: pct(L, (r) => r.js.lado > r.js.pique), trocas: media(L.map((r) => r.trocas)),
    recua: pct(L, (r) => r.ganho < -3), porJogo: n ? +(T.length / n).toFixed(1) : undefined,
  };
}

export async function jogos(raiz = '/src', { seeds = [1, 2, 3], dur = 0, bruto = false } = {}) {
  const { Match } = await import(`${raiz}/sim/match.js`), { attackDir } = await import(`${raiz}/sim/sides.js`);
  const L = [];
  let gols = 0, salto = 0, impedidos = 0;
  for (const seed of seeds) {
    const m = new Match({ seed, demo: true, duration: dur }), A = [];
    for (let i = 0; i < 60 * 900 && m.phase !== 'fulltime'; i++) {
      const b = m.ball, bx = b.x, bz = b.z, fase = m.phase, sp = b.speed;
      m.step(DT);
      let v = sp;
      for (const e of m.events) {
        if (e.type === 'goal') gols++;
        if (e.type === 'out' && e.kind === 'offside') impedidos++;
        if (e.type === 'deflect') v = Math.max(v, e.speed);
        if (e.type === 'run' && e.giveAndGo) A.push(abre(m, m.players[e.id], attackDir(e.team)));
      }
      if (fase === 'play' && m.phase === 'play' && !m.deadBall && Math.hypot(b.x - bx, b.z - bz) > Math.max(v, b.speed) * DT + 0.05) salto++;
      for (let k = A.length - 1; k >= 0; k--) if (anda(m, A[k])) { L.push(A[k]); A.splice(k, 1); }
      m.events = [];
      if (i % 4000 === 0) await new Promise((r) => setTimeout(r, 0));
    }
  }
  return bruto ? L : { ...resumo(L, seeds.length), gols: +(gols / seeds.length).toFixed(2), impedidos: +(impedidos / seeds.length).toFixed(1), salto };
}

export async function humano(raiz = '/src', { n = 40, seed0 = 300, volta = 'primeira', bruto = false, frente = true } = {}) {
  const { Match, IDLE_INPUT } = await import(`${raiz}/sim/match.js`), { makeRng } = await import(`${raiz}/sim/util.js`);
  const L = [];
  let semTabela = 0;
  for (let k = 0; k < n; k++) {
    const m = new Match({ seed: seed0 + k, demo: true }), rng = makeRng(77 + k), ate = 15 + 30 * rng();
    let W = null;
    for (let i = 0; i < 60 * 150 && !W; i++) {
      m.step(DT); m.events.length = 0;
      const o = m.owner;
      if (o && o.team === 0 && o.role !== 'GK' && m.phase === 'play' && !m.deadBall && !o.kick && !o.busy && m.time > ate && m.time - m.ownSince > 0.35 && (!frente || o.x > -12)) W = o;
    }
    if (!W) continue;
    if (m.chegam) m.chegam([{ team: W.team }]); else m.demo = false; m.controlled = W;
    const Q = m.players.filter((q) => q.team === 0 && q !== W && q.role !== 'GK' && !q.sentOff && Math.hypot(q.x - W.x, q.z - W.z) > 4 && Math.hypot(q.x - W.x, q.z - W.z) < 20);
    if (!Q.length) continue;
    const M = Q[Math.floor(rng() * Q.length)], espera = 0.35 + 0.7 * rng();
    let R = null, aperto = -1, segunda = -1, dono = 0;
    for (let i = 0; i < 420; i++) {
      const inp = { ...IDLE_INPUT, sprint: i % 60 < 30 }, c = m.controlled, alvo = c === W ? M : W, dx = alvo.x - c.x, dz = alvo.z - c.z, d = Math.hypot(dx, dz) || 1;
      if (!R && m.owner === W) {
        if (aperto < 0) aperto = i;
        inp.moveX = dx / d; inp.moveZ = dz / d; inp.passPressed = i === aperto; inp.passHeld = i - aperto < 5; inp.chipHeld = true;
      } else if (R && volta && c !== W && c.team === 0) {
        dono = m.owner === c ? dono + DT : 0;
        if (segunda < 0 && (volta === 'primeira' ? !m.owner && R.t > 0.1 : dono > espera)) segunda = i;
        if (segunda >= 0 || volta === 'primeira') { inp.moveX = dx / d; inp.moveZ = dz / d; } else { inp.moveX = 0.6; inp.sprint = false; }
        const B = volta === 'enfia' ? 'through' : 'pass';
        inp[B + 'Pressed'] = i === segunda; inp[B + 'Held'] = segunda >= 0 && i - segunda < 5;
      }
      m.step(DT, inp);
      if (!R) for (const e of m.events) if (e.type === 'run' && e.giveAndGo && e.human) { R = abre(m, W, 1); L.push(R); }
      if (R && anda(m, R)) break;
      m.events = [];
      if (!R && (i > 90 || m.owner !== W && !m.passTarget && !W.kick)) { semTabela++; break; }
    }
    if (k % 8 === 7) await new Promise((r) => setTimeout(r, 0));
  }
  return bruto ? L : { ...resumo(L), semTabela };
}

// Vistas de cima, uma por jogada: azul o time (cheio: quem recebeu), vermelho o outro, a corrida
// em amarelo (de lado: ciano no começo), o lugar que ele queria no fim com um x. Ataque para a direita.
export function desenha(cv, L, cols = 4, w = 320, h = 230) {
  const g = cv.getContext('2d');
  cv.width = w * cols; cv.height = h * Math.ceil(L.length / cols);
  L.forEach((r, i) => {
    const ox = (i % cols) * w, oy = Math.floor(i / cols) * h, k = 6.4, X = (x) => ox + w * 0.36 + (x - r.x0 * r.dir) * k, Z = (z) => oy + h / 2 + (z - r.z0 * r.dir) * k;
    g.save(); g.beginPath(); g.rect(ox + 1, oy + 1, w - 2, h - 2); g.clip();
    g.fillStyle = '#2c5a34'; g.fillRect(ox, oy, w, h);
    for (const [x, z, t] of r.foto) { g.beginPath(); g.arc(X(x), Z(z), 4, 0, 7); g.fillStyle = t ? '#5aa7ff' : '#ff5b4d'; g.fill(); if (t === 2) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); } }
    g.strokeStyle = r.j0 === 'lado' ? '#5ff' : '#ffe14d'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(r.x0 * r.dir), Z(r.z0 * r.dir));
    for (let j = 0; j < r.pts.length; j += 2) g.lineTo(X(r.pts[j]), Z(r.pts[j + 1]));
    g.stroke(); g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText('×', X(r.alvo[0]) - 4, Z(r.alvo[1]) + 5);
    g.font = '11px sans-serif'; g.fillText(`${r.fim} folga ${r.folga.toFixed(1)} ${r.livreEm > 0 ? 'livre ' + r.livreEm.toFixed(1) : 'NÃO'} +${(r.ganho || 0).toFixed(0)}m`, ox + 6, oy + 14);
    g.restore();
  });
}
