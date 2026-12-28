// Medidas do cruzamento e da finalização de primeira. Só simulação.
//
//   const C = await import('/tools/cruzamento.js');
//   await C.emJogo('/src', { seeds: [1, 2, 3, 4] })   partidas IA x IA
//   await C.humano('/src', { n: 60 })                 quem joga leva a bola pela ponta, cruza e chuta de primeira
//
// Por cruzamento: quem toca primeiro (ataque, defesa, goleiro, ninguém), com o quê, a que
// altura a bola chega, quantos atacantes estão na área na hora em que ela chega e a que
// distância do caminho dela passou o atacante mais perto (só o trecho jogável, 0,3 a 2,5 m).
const tipoDeToque = (m, evs, antes) => {
  const e = evs.find((q) => q.type === 'header' || q.type === 'volley');
  if (e) return { p: m.players[e.id], como: e.type === 'header' ? (m.players[e.id].headKind === 'peixinho' ? 'peixinho' : 'cabeça') : (e.style || 'voleio'), alvo: e.type === 'volley' ? !e.clear : e.aim === 'goal' };
  if (m.owner && m.owner !== antes) return { p: m.owner, como: m.owner.role === 'GK' ? 'mãos' : 'domínio', alvo: false };
  const d = evs.find((q) => q.type === 'deflect' || q.type === 'save' || q.type === 'punch');
  if (d) return { p: d.id != null ? m.players[d.id] : m.lastTouch, como: d.type === 'deflect' ? 'corpo' : 'soco', alvo: false };
  return null;
};

function acompanha(m, C, evs, PITCH, attackDir) {
  // C: { team, by, t, min, pico, ... }: um cruzamento em curso.
  const HL = PITCH.halfLength, dir = attackDir(C.team), b = m.ball;
  C.t += 1 / 60;
  // Finalização no ar (acrobatics.js): que jeito tentou e se acertou a bola.
  const voa = evs.find((e) => e.type === 'acro' && e.team === C.team), arma = !C.noAr && m.players.find((p) => p.team === C.team && p.volleyQ);
  if (!C.noAr && voa) { C.noAr = voa.style; C.em = C.t; } else if (arma) { C.noAr = arma.volleyLado ? 'voleiolado' : 'voleio'; C.em = C.t; }
  if (C.noAr && !C.bateu && evs.some((e) => e.type === 'shot' && e.team === C.team && e.style === C.noAr)) C.bateu = true;
  if (!C.primeiro) {
    if (b.y > 0.3 && b.y < 2.5 && C.t > 0.25) for (const p of m.players) {
      if (p.team !== C.team || p === C.by || p.sentOff) continue;
      const d = Math.hypot(p.x - b.x, p.z - b.z);
      if (d < C.min) { C.min = d; C.minY = b.y; }
    }
    const T = tipoDeToque(m, evs, C.by);
    if (T) {
      C.primeiro = T; C.time = T.p.team === C.team ? 'ataque' : T.p.role === 'GK' ? 'goleiro' : 'defesa';
      C.y = b.py; C.naArea = m.players.filter((p) => p.team === C.team && p !== C.by && p.x * dir > HL - 16.5 && Math.abs(p.z) < 20).length;
      C.gol16 = Math.hypot(dir * HL - b.x, b.z); C.tv = C.t; C.vq = T.p.speed;
      const H = evs.find((q) => q.type === 'header'); C.duelo = !!(H && H.duel);
      C.toque = { x: +(b.x * dir).toFixed(1), z: +(b.z * dir).toFixed(1), y: +b.py.toFixed(2) };
      if (T.p.team === C.team && T.alvo) C.finalizou = true;
    }
  }
  if (evs.some((e) => e.type === 'shot' && e.team === C.team)) C.finalizou = true;
  if (evs.some((e) => e.type === 'save' && e.team !== C.team)) C.noAlvo = true;
  if (evs.some((e) => e.type === 'goal' && e.team === C.team)) { C.gol = true; C.noAlvo = true; }
  const fim = evs.find((e) => e.type === 'out' || e.type === 'foul' || e.type === 'whistle');
  if (fim && !C.fim) C.fim = fim.kind || fim.type;
}

function resumo(L, extra = {}) {
  const n = L.length || 1, pc = (f) => Math.round(100 * L.filter(f).length / n), med = (f, q = L) => (q.length ? +(q.reduce((a, c) => a + f(c), 0) / q.length).toFixed(2) : null);
  const conta = (f, q = L) => { const o = {}; for (const c of q) { const k = f(c); o[k] = (o[k] || 0) + 1; } return Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1])); };
  const at = L.filter((c) => c.time === 'ataque');
  return { n: L.length, ataque: pc((c) => c.time === 'ataque'), defesa: pc((c) => c.time === 'defesa'), goleiro: pc((c) => c.time === 'goleiro'), ninguem: pc((c) => !c.primeiro),
    finalizou: pc((c) => c.finalizou), noAlvo: pc((c) => c.noAlvo), gol: pc((c) => c.gol), naArea: med((c) => c.naArea || 0, L.filter((c) => c.primeiro)), naSaida: med((c) => c.naSaida),
    disputado: at.length ? Math.round(100 * at.filter((c) => c.duelo).length / at.length) : 0, golLivre: conta((c) => (c.gol ? 'gol' : c.noAlvo ? 'alvo' : 'fora'), at.filter((c) => !c.duelo && c.finalizou)), golDisputa: conta((c) => (c.gol ? 'gol' : c.noAlvo ? 'alvo' : 'fora'), at.filter((c) => c.duelo && c.finalizou)),
    passouPerto: pc((c) => c.min < 0.9), distMedia: med((c) => Math.min(c.min, 9)), altura: med((c) => c.y, at), distGol: med((c) => c.gol16, at), voo: med((c) => c.tv, L.filter((c) => c.primeiro)),
    noAr: noAr(L), como: conta((c) => c.primeiro.como, at), tipo: conta((c) => c.tipo || '?'), gesto: conta((c) => c.gesto || '-'), ...extra };
}

// Por jeito de finalizar no ar: tentou, acertou a bola, no alvo, gol.
function noAr(L) {
  const o = {};
  for (const c of L) if (c.noAr) { const q = o[c.noAr] ||= { n: 0, bateu: 0, alvo: 0, gol: 0 }; q.n++; if (c.bateu) { q.bateu++; if (c.noAlvo) q.alvo++; if (c.gol) q.gol++; } }
  return o;
}

const lugar = (dir, o) => (o ? { x: +(o.x * dir).toFixed(1), z: +(o.z * dir).toFixed(1) } : null);
const novo = (m, e, PITCH, attackDir) => ({ de: lugar(attackDir(e.team), m.ball), mira: lugar(attackDir(e.team), m.crossAim), linha: +m.offLine[e.team].toFixed(1),
  gente: m.players.filter((p) => p.id !== e.id && p.x * attackDir(e.team) > PITCH.halfLength - 26).map((p) => ({ t: p.team === e.team ? 'a' : p.role === 'GK' ? 'g' : 'd', id: p.id, ...lugar(attackDir(e.team), p), v: +p.speed.toFixed(1) })),
  team: e.team, by: m.players[e.id], para: e.to, tipo: e.variant, gesto: m.players[e.id].kickFam, t: 0, min: 99, minY: 0, primeiro: null, finalizou: false, gol: false, noAlvo: false,
  naSaida: m.players.filter((p) => p.team === e.team && p.id !== e.id && p.x * attackDir(p.team) > PITCH.halfLength - 16.5 && Math.abs(p.z) < 20).length });

// (bruto: devolve também os lances, para desenhar: desenha. cada(m, evs, k): chamado a cada passo da partida k.)
export async function emJogo(raiz = '/src', { seeds = [1, 2, 3, 4], dur = 0, bruto = false, cada = null } = {}) {
  const { Match, attackDir } = await import(`${raiz}/sim/match.js`), { PITCH } = await import(`${raiz}/config.js`);
  const L = [], porPartida = [], gols = [];
  for (const seed of seeds) {
    const m = new Match({ seed, demo: true, duration: dur });
    let C = null, n0 = L.length;
    for (let i = 0; i < 60 * 900 && m.phase !== 'fulltime'; i++) {
      m.step(1 / 60); const evs = m.events; m.events = [];
      if (cada) cada(m, evs, seed);
      if (C) { acompanha(m, C, evs, PITCH, attackDir); if (C.t > 3.2 || m.phase !== 'play') C = null; }
      const e = evs.find((q) => q.type === 'cross');
      if (e) { C = novo(m, e, PITCH, attackDir); L.push(C); }
      if (i % 4000 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    porPartida.push(L.length - n0); gols.push(m.score[0] + m.score[1]);
  }
  return bruto ? { r: resumo(L, { porPartida, gols }), L } : resumo(L, { porPartida, gols });
}

// Vista de cima da área, um quadro por lance: de onde saiu (quadrado), o ponto mirado (x), o
// primeiro toque (bola; laranja: ataque, azul: defesa, verde: goleiro) e todos na hora da saída.
export function desenha(cv, L, colunas = 5) {
  const W = 230, H = 190, g = cv.getContext('2d'), linhas = Math.ceil(L.length / colunas), k = 5.2;
  cv.width = W * colunas; cv.height = H * linhas; g.fillStyle = '#1f3a26'; g.fillRect(0, 0, cv.width, cv.height); g.font = '10px sans-serif';
  L.forEach((C, i) => {
    const X = (i % colunas) * W, Y = Math.floor(i / colunas) * H, px = (z) => X + W / 2 + z * k * 0.62, py = (x) => Y + 10 + (52.5 - x) * k;
    g.save(); g.beginPath(); g.rect(X + 1, Y + 1, W - 2, H - 2); g.clip(); g.strokeStyle = '#ffffff66'; g.lineWidth = 1;
    g.strokeRect(px(-20.16), py(52.5), px(20.16) - px(-20.16), 16.5 * k); g.strokeRect(px(-9.16), py(52.5), px(9.16) - px(-9.16), 5.5 * k); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(px(-3.66), py(52.5)); g.lineTo(px(3.66), py(52.5)); g.stroke();
    g.setLineDash([3, 3]); g.lineWidth = 1; g.strokeStyle = '#ffffff55'; g.beginPath(); g.moveTo(X, py(C.linha)); g.lineTo(X + W, py(C.linha)); g.stroke(); g.setLineDash([]);
    for (const q of C.gente) { g.fillStyle = q.t === 'a' ? '#ffb02e' : q.t === 'g' ? '#5ef08a' : '#6fb4ff'; g.beginPath(); g.arc(px(q.z), py(q.x), q.id === C.para ? 5 : 3, 0, 7); g.fill(); }
    const P = C.toque; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(px(C.de.z), py(C.de.x)); g.lineTo(px((P || C.mira || C.de).z), py((P || C.mira || C.de).x)); g.stroke();
    g.strokeRect(px(C.de.z) - 3, py(C.de.x) - 3, 6, 6);
    if (C.mira) { const a = px(C.mira.z), b = py(C.mira.x); g.lineWidth = 2; g.beginPath(); g.moveTo(a - 4, b - 4); g.lineTo(a + 4, b + 4); g.moveTo(a + 4, b - 4); g.lineTo(a - 4, b + 4); g.stroke(); }
    if (P) { g.fillStyle = C.time === 'ataque' ? '#ff7a00' : C.time === 'goleiro' ? '#00d060' : '#1e7bff'; g.beginPath(); g.arc(px(P.z), py(P.x), 4.5, 0, 7); g.fill(); g.strokeStyle = '#000'; g.stroke(); }
    g.fillStyle = '#fff'; g.fillText(`${i} ${C.tipo} ${C.primeiro ? C.primeiro.como : `ninguém ${C.fim || ''}`} t${(C.tv || 0).toFixed(2)} y${P ? P.y : '-'} v${(C.vq || 0).toFixed(1)}${C.gol ? ' GOL' : C.noAlvo ? ' alvo' : ''}`, X + 5, Y + H - 6); g.restore();
  });
}

// Quem joga: recebe na ponta com os dois times postados, conduz até o fundo (ou cruza
// antes), solta o cruzamento e segura o botão pedido até a bola chegar.
//   botao: 'shoot' | 'pass' | 'lob' · lt: segura LT · hold: [mín, máx] do botão do cruzamento (s) ·
//   loft: segura LB (tenso, no primeiro pau) · driven: segura RB · rasteiro: cruza com o passe ·
//   k0: começa no lance k0 (para repetir um só)
export async function humano(raiz = '/src', { n = 60, k0 = 0, seed0 = 900, bruto = false, lt = false, botao = 'shoot', hold = [0.06, 0.45], loft = false, driven = false, rasteiro = false, cada = null } = {}) {
  const { Match, attackDir, IDLE_INPUT } = await import(`${raiz}/sim/match.js`), { PITCH } = await import(`${raiz}/config.js`), { makeRng } = await import(`${raiz}/sim/util.js`);
  const HL = PITCH.halfLength, L = [];
  let semCruzar = 0, perdeu = 0;
  for (let k = k0; k < n; k++) {
    // Os times jogam sozinhos até alguém do time 0 ter a bola na ponta, no campo de ataque:
    // dali quem joga assume, com os 22 onde estão. (O marcador dele abre o caminho.)
    const m = new Match({ seed: seed0 + k, demo: true }), rng = makeRng(77 + k);
    let W = null;
    for (let i = 0; i < 60 * 180 && !W; i++) {
      m.step(1 / 60); m.events.length = 0;
      const o = m.owner;
      if (o && o.team === 0 && o.role !== 'GK' && m.phase === 'play' && !m.deadBall && !o.kick && !o.busy && o.x > HL - 34 && o.x < HL - 20 && Math.abs(o.z) > 14 && m.time > 20) W = o;
    }
    if (!W) continue;
    const lado = Math.sign(W.z);
    if (m.chegam) m.chegam([{ team: W.team }]); else m.demo = false; m.controlled = W;
    for (const q of m.players) if (q.team === 1 && q.role !== 'GK' && Math.hypot(q.x - W.x, q.z - W.z) < 6) { q.z -= lado * 6; q.x -= 3; q.savePrev(); }
    const fim = HL - (4 + 14 * rng()), H = hold[0] + (hold[1] - hold[0]) * rng();
    let C = null, press = -1, seguro = 0;
    for (let i = 0; i < 60 * 11; i++) {
      const inp = { ...IDLE_INPUT, moveX: 1, sprint: W.x < fim - 6 };
      if (!C && m.owner === W && m.controlled === W) {
        if (press < 0 && W.x > fim) press = i;
        if (press >= 0) {
          const s = (i - press) / 60; inp.moveX = 0.35; inp.moveZ = -lado; inp.sprint = false;
          const b = rasteiro ? 'pass' : 'lob';
          inp[b + 'Pressed'] = i === press; inp[b + 'Held'] = s < H; inp.chipHeld = loft; inp.finesseHeld = driven;
        }
      } else if (C && !C.primeiro) {
        // Depois do cruzamento: sem direcional, botão de primeira.
        inp.moveX = 0; inp.sprint = false; inp.closeHeld = lt; seguro++;
        if (botao === 'shoot') { inp.shootPressed = seguro === 12; inp.shootHeld = seguro >= 12 && seguro < 32; inp.shootReleased = seguro === 32; }
        else inp[botao + 'Pressed'] = seguro === 12;
      }
      m.step(1 / 60, inp); const evs = m.events; m.events = [];
      if (cada) cada(m, evs, k);
      if (C) { acompanha(m, C, evs, PITCH, attackDir); if (C.t > 3.2 || m.phase !== 'play') break; continue; }
      const e = evs.find((q) => q.type === 'cross');
      if (e) { C = novo(m, e, PITCH, attackDir); C.dono = m.controlled && m.controlled.id === e.to; L.push(C); } else if (m.owner && m.owner !== W) { perdeu++; break; }
      else if (press >= 0 && i - press > 70) { semCruzar++; break; }
    }
    if (k % 10 === 9) await new Promise((r) => setTimeout(r, 0));
  }
  return bruto ? { r: resumo(L, { semCruzar, perdeu }), L } : resumo(L, { semCruzar, perdeu });
}
