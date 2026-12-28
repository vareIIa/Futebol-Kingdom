// O passe na mão de quem joga: o que acontece com quem recebe conforme o que o analógico faz
// depois do toque (console). Só simulação, espalhada por alguns workers para sair em segundos.
//
//   const H = await import('/tools/humano.js');
//   await H.analogico('/src', { n: 60 })             // tabela: um jeito de segurar o analógico por linha
//   await H.partidas('/src', { seeds: [1, 2, 3] })   // IA x IA: gols, chutes, passes, ritmo
//
// As duas aceitam muda: { 'AI_PLAY.carryTire': 1 } para experimentar um número de config.js sem mexer nele.
//
// analogico: os times jogam sozinhos até alguém do time 0 dominar; dali quem joga assume, aponta
// para um companheiro e passa. Depois do passe o analógico: 'solto' · 'segura' (continua na direção
// do passe) · 'ataque' (vira para o gol) · 'contra' (vira para longe da bola) · 'gira' (qualquer
// lado) · 'curto' (segura 0,25 s e solta). Colunas: certo % (chegou no alvo), nosso % (no time),
// cortado %, tempo até dominar (s), foge % (do tempo de espera, quanto ele se afasta da bola a mais
// de 1 m/s), pico (m/s, o mais depressa que ele correu), desvio (m que ele andou para longe do encontro), v (m/s dele quando ela chega), perde %
// (o alvo dominou e não tinha mais a bola 1 s depois).
export const MODOS = ['solto', 'segura', 'ataque', 'contra', 'gira', 'curto'];

// Roda fn(job) (função pura, em texto) em nw workers; cada um tem o seu módulo (o lado do campo é global).
export async function espalha(fn, jobs, nw = 4) {
  const code = `self.onmessage = async (e) => { try { postMessage({ i: e.data.i, r: await (${fn})(e.data.job) }); } catch (err) { postMessage({ i: e.data.i, e: String(err && err.stack || err) }); } };`;
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), out = new Array(jobs.length);
  let k = 0;
  await Promise.all(Array.from({ length: Math.min(nw, jobs.length) }, () => new Promise((ok, no) => {
    const w = new Worker(url, { type: 'module' });
    const vai = () => { if (k < jobs.length) { w.postMessage({ i: k, job: jobs[k++] }); } else { w.terminate(); ok(); } };
    w.onmessage = (e) => { if (e.data.e) { w.terminate(); no(new Error(e.data.e)); return; } out[e.data.i] = e.data.r; vai(); };
    w.onerror = (e) => { w.terminate(); no(new Error(e.message || 'worker')); };
    vai();
  })));
  URL.revokeObjectURL(url);
  return out;
}

async function umLote({ raiz, modo, de, n, botao, hold, frente, muda: novos, ruido }) {
  // (Antes do resto: há módulo que copia número da configuração quando carrega.)
  const cfg = await import(`${raiz}/config.js`);
  for (const k in novos) { const c = k.split('.'), u = c.pop(); c.reduce((o, x) => o[x], cfg)[u] = novos[k]; }
  const { Match, IDLE_INPUT, attackDir } = await import(`${raiz}/sim/match.js`), { makeRng } = await import(`${raiz}/sim/util.js`);
  const DT = 1 / 60, L = [];
  for (let k = de; k < de + n; k++) {
    const m = new Match({ seed: 300 + k, demo: true }), rng = makeRng(41 + k), ate = 12 + 22 * rng();
    let W = null;
    for (let i = 0; i < 60 * 150 && !W; i++) {
      m.step(DT); m.events.length = 0;
      const o = m.owner;
      if (o && o.team === 0 && o.role !== 'GK' && m.phase === 'play' && !m.deadBall && !o.kick && !o.busy && m.time > ate && m.time - m.ownSince > 0.35) W = o;
    }
    if (!W) continue;
    if (m.chegam) m.chegam([{ team: W.team }]); else m.demo = false; m.controlled = W;
    const dir = attackDir(0);
    const Q = m.players.filter((q) => { const d = Math.hypot(q.x - W.x, q.z - W.z); return q.team === 0 && q !== W && q.role !== 'GK' && !q.sentOff && d > 5 && d < 24 && (!frente || (q.x - W.x) * dir > -2); });
    if (!Q.length) continue;
    // Quem joga escolhe um companheiro que dá para ver livre: o mais aberto de três ao acaso,
    // contando quem está no caminho da bola.
    const aberto = (q) => {
      const lx = q.x - W.x, lz = q.z - W.z, l = Math.hypot(lx, lz); let d = 9;
      for (const o of m.players) {
        if (o.team !== 1 || o.sentOff) continue;
        const u = Math.max(0, Math.min(1, ((o.x - W.x) * lx + (o.z - W.z) * lz) / (l * l)));
        d = Math.min(d, Math.hypot(o.x - q.x, o.z - q.z), u > 0.1 ? 1.6 * Math.hypot(o.x - W.x - lx * u, o.z - W.z - lz * u) : 9);
      }
      return d;
    };
    let M = null;
    for (let j = 0; j < 3; j++) { const q = Q[Math.floor(rng() * Q.length)]; if (!M || aberto(q) > aberto(M)) M = q; }
    const H = hold[0] + (hold[1] - hold[0]) * rng(), pique = rng() < 0.5, espera = Math.floor(rng() * 15), giro = rng() * Math.PI * 2, muda = 6 + Math.floor(rng() * 14), torto = (rng() * 2 - 1) * ruido;
    let R = null, seq = m.kickSeq, aperto = -1, ux = 0, uz = 0;
    for (let i = 0; i < 420; i++) {
      const inp = { ...IDLE_INPUT, sprint: pique }, c = m.controlled, b = m.ball;
      if (!R && m.owner === W) {
        const mx = M.x - W.x, mz = M.z - W.z, ct = Math.cos(torto), st = Math.sin(torto), dx = mx * ct - mz * st, dz = mx * st + mz * ct, d = Math.hypot(dx, dz) || 1;
        if (i < espera) { inp.moveX = Math.cos(W.facing); inp.moveZ = Math.sin(W.facing); } else {
          if (aperto < 0) aperto = i;
          ux = dx / d; uz = dz / d;
          inp.moveX = ux; inp.moveZ = uz; inp[botao + 'Pressed'] = i === aperto; inp[botao + 'Held'] = (i - aperto) * DT < H;
        }
      } else if (R && !R.fim) {
        const t = i - R.i;
        let x = 0, z = 0;
        if (modo === 'segura' || (t < muda && modo !== 'solto') || (modo === 'curto' && t < 15)) { x = ux; z = uz; } else if (modo === 'ataque') { x = dir; z = 0; } else if (modo === 'contra') {
          const dx = c.x - b.x, dz = c.z - b.z, l = Math.hypot(dx, dz) || 1; x = dx / l; z = dz / l;
        } else if (modo === 'gira') { x = Math.cos(giro); z = Math.sin(giro); }
        inp.moveX = x; inp.moveZ = z;
      }
      m.step(DT, inp); m.events = [];
      if (R && !R.fim) {
        const p = R.mate, v = Math.hypot(b.vx, b.vz);
        R.t += DT;
        if (!m.owner && m.lastTouch === W && m.phase === 'play') {
          // Encontro ideal: o ponto da trajetória em que a bola passa mais perto dele agora.
          const P = m.ballPath(); let bd = 1e9, ex = b.x, ez = b.z;
          for (let j = 0; j < P.n; j++) { const e = Math.hypot(P.x[j] - p.x, P.z[j] - p.z) + j * 0.02; if (e < bd) { bd = e; ex = P.x[j]; ez = P.z[j]; } }
          const dx = ex - p.x, dz = ez - p.z, d = Math.hypot(dx, dz), bx = b.x - p.x, bz = b.z - p.z, bl = Math.hypot(bx, bz) || 1;
          const paraBola = (p.vx * bx + p.vz * bz) / bl, paraEnc = d > 0.8 ? (p.vx * dx + p.vz * dz) / d : 0;
          R.n++; if (paraBola < -1 && paraEnc < 0.3) R.foge++;
          if (paraEnc < 0) R.desvio -= paraEnc * DT;
          R.vb = v; R.pico = Math.max(R.pico, p.speed);
        } else {
          const q = m.owner || (m.lastTouch !== W ? m.lastTouch : null);
          R.fim = m.phase !== 'play' && !q ? 'fora' : !q ? 'solta' : q.team !== 0 ? 'cortado' : q === R.mate ? 'alvo' : 'outro';
          R.vq = q ? q.speed : 0; R.q = q; R.te = m.time;
          if (R.fim !== 'alvo') break;
        }
        if (R.t > 5) { R.fim = 'solta'; break; }
      } else if (R && R.fim) {
        if (m.time - R.te > 1) { R.perde = m.lastTouch && m.lastTouch.team === 1 && m.owner !== R.q ? 1 : 0; break; }
        if (m.phase !== 'play') { R.perde = m.lastTouch && m.lastTouch.team === 0 && m.owner && m.owner.team === 1 ? 1 : 0; break; }
      }
      if (m.kickSeq !== seq) {
        seq = m.kickSeq;
        if (!R) {
          if (m.lastTouch !== W) break;
          R = { k, i, t: 0, n: 0, foge: 0, desvio: 0, mate: m.passTarget || M, quis: m.passTarget === M, d: Math.hypot(M.x - W.x, M.z - W.z), v0: b.speed, fim: '', vq: 0, perde: 0, aberto: aberto(m.passTarget || M), pico: 0, demora: (i - aperto) * DT };
          R.quem = W.id;
          L.push(R);
          if (!m.passTarget) R.mate = M;
        }
      }
      if (!R && (m.owner !== W || m.phase !== 'play')) break;
      if (!R && aperto >= 0 && i - aperto > 70) break;
    }
  }
  return L.map((r) => ({ k: r.k, de: r.mate && r.quem, para: r.mate && r.mate.id, pegou: r.q ? r.q.id : -1, fim: r.fim, t: r.t, d: r.d, v0: r.v0, vb: r.vb || 0, foge: r.n ? r.foge / r.n : 0, desvio: r.desvio, vq: r.vq, perde: r.perde, quis: r.quis, pico: r.pico, demora: r.demora, aberto: r.aberto }));
}

export async function analogico(raiz = '/src', { n = 60, modos = MODOS, botao = 'pass', hold = [0.03, 0.1], frente = false, nw = 4, bruto = false, muda = null, ruido = 0.1, desde = 0 } = {}) {
  const base = new URL(raiz, location.href).href.replace(/\/$/, ''), jobs = [];
  for (const modo of modos) for (let de = 0; de < n; de += 15) jobs.push({ raiz: base, modo, de: desde + de, n: Math.min(15, n - de), botao, hold, frente, muda, ruido });
  const R = await espalha(umLote.toString(), jobs, nw), T = {};
  jobs.forEach((j, i) => (T[j.modo] ||= []).push(...R[i]));
  if (bruto) return T;
  const med = (a, f) => +(a.reduce((s, r) => s + f(r), 0) / Math.max(1, a.length)).toFixed(2), pct = (a, f) => Math.round(100 * a.filter(f).length / Math.max(1, a.length));
  const linha = (a) => {
    const ok = a.filter((r) => r.fim === 'alvo');
    return `n ${a.length} | quis ${pct(a, (r) => r.quis)}% demora ${med(a, (r) => r.demora)} | certo ${pct(a, (r) => r.fim === 'alvo')}% nosso ${pct(a, (r) => r.fim === 'alvo' || r.fim === 'outro')}% cortado ${pct(a, (r) => r.fim === 'cortado')}% | tempo ${med(ok, (r) => r.t)} s (${med(ok, (r) => r.d)} m, saiu ${med(a, (r) => r.v0)}, chegou ${med(ok, (r) => r.vb)}) | foge ${Math.round(100 * med(a, (r) => r.foge))}% desvio ${med(a, (r) => r.desvio)} m pico ${med(ok, (r) => r.pico)} | v ${med(ok, (r) => r.vq)} | perde ${pct(ok, (r) => r.perde)}%`;
  };
  return Object.fromEntries(Object.entries(T).map(([k, a]) => [k, linha(a)]).concat([['todos', linha(Object.values(T).flat())]]));
}

async function umaPartida({ raiz, seed, dur, muda }) {
  const cfg = await import(`${raiz}/config.js`), { PLAYER } = cfg;
  for (const k in muda) { const c = k.split('.'), u = c.pop(); c.reduce((o, x) => o[x], cfg)[u] = muda[k]; }
  const { Match } = await import(`${raiz}/sim/match.js`);
  const m = new Match({ seed, demo: true, duration: dur }), DT = 1 / 60;
  const o = { gols: 0, chutes: 0, passes: 0, certos: 0, botes: 0, faltas: 0, imped: 0, perdas: 0, toques: 0, dist: 0, pique: 0, trote: 0, parado: 0, n: 0, ac: 0, acMax: 0, passo: 0, nPasso: 0, erro: 0, cruz: 0, enf: 0, defesas: 0, escant: 0, posse: 0, com: 0, donos: 0 };
  let alvo = null, time = -1, dono = null;
  for (let i = 0; i < 60 * 900 && m.phase !== 'fulltime'; i++) {
    const pt = m.passTarget, st = m.players.map((p) => p.stride);
    m.step(DT);
    if (!Number.isFinite(m.ball.x + m.ball.z)) { o.erro++; break; }
    if (!pt && m.passTarget) { o.passes++; alvo = m.passTarget; }
    if (alvo && m.owner) { if (m.owner.team === alvo.team) o.certos++; alvo = null; }
    if (m.owner && m.owner !== dono && m.owner.role !== 'GK') o.donos++;
    dono = m.owner; if (dono && dono.role !== 'GK' && m.phase === 'play' && !m.deadBall) o.com += DT;
    if (m.owner && m.owner.team !== time) { if (time >= 0) o.perdas++; time = m.owner.team; }
    for (const e of m.events) {
      if (e.type === 'goal') o.gols++; else if (e.type === 'shot') o.chutes++; else if (e.type === 'tackle') o.botes++; else if (e.type === 'foul') o.faltas++;
      else if (e.type === 'cross') o.cruz++; else if (e.type === 'throughball') o.enf++; else if (e.type === 'save') o.defesas++;
      else if (e.type === 'out' && e.kind === 'offside') o.imped++; else if (e.type === 'out' && e.kind === 'corner') o.escant++;
    }
    m.events = [];
    if (m.phase === 'play' && !m.parada) for (const p of m.players) {
      if (p.role === 'GK' || p.sentOff) continue;
      const s = p.speed; o.n++; o.dist += s * DT;
      if (s > PLAYER.jogSpeed + 0.4) o.pique++; else if (s > 2) o.trote++; else if (s < 0.5) o.parado++;
      if (p.action === 'none') { const a = Math.hypot(p.ax, p.az); o.ac += a; if (a > 8) o.acMax++; }
      if (s > 4) { o.passo += (p.stride - st[p.id]) / Math.PI / DT; o.nPasso++; }
    }
  }
  return o;
}

export async function partidas(raiz = '/src', { seeds = [1, 2, 3, 4, 5, 6, 7, 8], dur = 0, nw = 4, muda = null } = {}) {
  const base = new URL(raiz, location.href).href.replace(/\/$/, '');
  const R = await espalha(umaPartida.toString(), seeds.map((seed) => ({ raiz: base, seed, dur, muda })), nw), S = {};
  for (const r of R) for (const k in r) S[k] = (S[k] || 0) + r[k];
  const n = seeds.length, pp = (k, c = 1) => +(S[k] / n).toFixed(c), por = (k) => +(100 * S[k] / S.n).toFixed(0);
  return { partidas: n, gols: pp('gols', 2), chutes: pp('chutes'), defesas: pp('defesas'), passes: pp('passes'), certos: +(100 * S.certos / S.passes).toFixed(0), trocasDePosse: pp('perdas'), comABola: +(S.com / S.donos).toFixed(2), botes: pp('botes'), faltas: pp('faltas'), impedimentos: pp('imped'), cruzamentos: pp('cruz'), enfiadas: pp('enf'), escanteios: pp('escant'),
    porJogador: { metros: Math.round(S.dist / n / 20), pique: por('pique'), trote: por('trote'), parado: por('parado'), aceleracao: +(S.ac / S.n).toFixed(2), forte: por('acMax'), passosPorSegundo: +(S.passo / S.nPasso).toFixed(2) }, erros: S.erro };
}
