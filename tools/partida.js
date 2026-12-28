// Medidores da partida na carreira (validate.html?only=carreira → window.car):
// elenco, formações, tática, um jogador só, trocas e relatório. Só simulação.
import { PITCH } from '../src/config.js';
import { Match, IDLE_INPUT, attackDir } from '../src/sim/match.js';
import { FORMATIONS, formationOf } from '../src/sim/squad.js';
import { rollPlayer } from '../src/sim/attributes.js';
import { fnOf } from '../src/sim/tactics.js';
import { makeRng } from '../src/sim/util.js';
import { TEAM_DB } from '../src/data/teams.js';

const HL = PITCH.halfLength, DT = 1 / 60;
const r2 = (v) => +v.toFixed(2);
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export const NAMES = Object.keys(FORMATIONS);
const EVEN = { attack: 72, midfield: 72, defense: 72, pace: 72 };

// Elenco de carreira para teste: 11 titulares pela formação e 7 reservas.
export function squadTeam(T, pre, { ratings = T.ratings, formation = T.formation, stamina = 0.95, tactics } = {}) {
  const rng = makeRng(pre.length * 977 + pre.charCodeAt(0));
  const one = (i, role, pos) => ({ id: `${pre}${i}`, name: `${pre}${i}`, number: i + 1, pos, stamina, ...rollPlayer(rng, role, 0, ratings), stars: 2 + (i % 3) });
  const slots = formationOf(formation), probe = new Match({ demo: true, teams: [{ ...T, formation, squad: null }, { ...T, squad: null }] });
  return {
    ...T, ratings, formation, tactics,
    squad: slots.map((s, i) => one(i, s.role, probe.posOf(probe.players[i]))),
    bench: [['GK', 'GOL'], ['DF', 'ZAG'], ['DF', 'LD'], ['MF', 'VOL'], ['MF', 'MC'], ['FW', 'PD'], ['FW', 'ATA']].map(([r, p], i) => one(i + 11, r, p)),
  };
}

const ok = (m) => Number.isFinite(m.ball.x + m.ball.z) && m.players.every((p) => Number.isFinite(p.x + p.z + p.vx + p.vz));

// Joga até o fim chamando each(m, eventos) a cada passo; input(m) opcional.
export function play(m, { input = null, each = null } = {}) {
  for (let i = 0; m.phase !== 'fulltime' && i < 60 * (m.duration + 200); i++) {
    m.step(DT, input ? input(m) : IDLE_INPUT);
    if (!ok(m)) throw new Error(`posição inválida no passo ${i}`);
    if (each) each(m, m.events);
    m.events.length = 0;
  }
  return m;
}

// Jogador automático da carreira: guarda o lugar da função, pede a bola quando
// está livre, marca quando é o mais perto e joga simples com ela. Na quadra (campos.js) as
// distâncias encolhem com ela, e sem goleiro só chuta de dentro da zona.
function soloBot(seed, { asks = true } = {}) {
  const rnd = makeRng(seed ^ 0x5bd1);
  let charge = 0, hold = 0, cd = 0, askCd = 60;
  return (m) => {
    const c = m.controlled, inp = { ...IDLE_INPUT };
    if (!c || m.phase !== 'play') return inp;
    const dir = attackDir(0), b = m.ball, { pequeno, halfLength: fundo } = m.campo, k = pequeno ? 0.42 : 1;
    if (cd > 0) cd--; if (askCd > 0) askCd--;
    const go = (x, z, sprint) => { const dx = x - c.x, dz = z - c.z, l = Math.hypot(dx, dz); if (l > 0.8) { inp.moveX = dx / l; inp.moveZ = dz / l; inp.sprint = sprint; } return l; };
    const near = (p, team) => { let d = 99; for (const q of m.players) if (q.team === team && q !== p && !q.sentOff) d = Math.min(d, Math.hypot(q.x - p.x, q.z - p.z)); return d; };
    if (m.owner === c) {
      hold++;
      const dGoal = Math.hypot(dir * fundo - c.x, c.z);
      if (charge > 0) { charge--; inp.shootHeld = charge > 0; inp.shootReleased = charge === 0; inp.moveX = dir * 0.6; inp.moveZ = c.z > 0 ? -0.8 : 0.8; return inp; }
      if (dGoal < 21 * k && Math.abs(c.z) < 15 * k && !c.kick && (!pequeno || m.naZona(c))) { charge = Math.round((12 + rnd() * 10) * (pequeno ? 0.6 : 1)); inp.shootPressed = inp.shootHeld = true; return inp; }
      if (near(c, 1) < (pequeno ? 1.7 : 2.6) && hold > 12 || hold > 90 + rnd() * 90) {
        let best = null, bs = -Infinity;
        for (const q of m.players) {
          if (q.team !== 0 || q === c || q.role === 'GK' || q.sentOff) continue;
          const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < 5 * k || d > 30 * k + (pequeno ? 4 : 0)) continue;
          const s = Math.min(8, near(q, 1)) + (q.x - c.x) * dir * 0.12 - d * 0.05; if (s > bs) { bs = s; best = q; }
        }
        if (best) { const l = Math.hypot(best.x - c.x, best.z - c.z); inp.moveX = (best.x - c.x) / l; inp.moveZ = (best.z - c.z) / l; inp.passPressed = true; hold = 0; return inp; }
      }
      const free = near(c, 1) > 4 * k;
      inp.moveX = dir; inp.moveZ = -c.z * 0.01; inp.sprint = free;
      return inp;
    }
    hold = 0; charge = 0;
    const foe = m.owner && m.owner.team === 1 && m.owner.role !== 'GK' ? m.owner : null, S = m.soloSpot || c;
    if (m.passTarget === c) return inp; // vai sozinho ao encontro
    const db = Math.hypot(b.x - c.x, b.z - c.z);
    let rank = 0; for (const q of m.players) if (q.team === 0 && q !== c && q.role !== 'GK' && !q.sentOff && Math.hypot(b.x - q.x, b.z - q.z) < db) rank++;
    if (foe && rank < (pequeno ? 1 : 2) && db < 18 * k) {
      go(foe.x + foe.vx * 0.3 - dir * 0.6, foe.z + foe.vz * 0.3, db > 3);
      if (db < 1.3 && cd <= 0) { inp.passPressed = true; cd = 45; }
      return inp;
    }
    if (!m.owner && rank < 1 && db < 15 * k) { const t = m.intercept(c); go(t.x, t.z, true); return inp; }
    go(S.x, S.z, Math.hypot(S.x - c.x, S.z - c.z) > 8 * k);
    if (asks && m.owner && m.owner.team === 0 && askCd <= 0 && !m.soloOffside()) {
      const o = m.owner, dO = Math.hypot(o.x - c.x, o.z - c.z), open = near(c, 1);
      if (open > 4 * k && dO < 28 * k) { askCd = 150 + rnd() * 200; inp[c.role === 'FW' && open > 5 && rnd() < 0.4 ? 'throughPressed' : 'passPressed'] = true; }
    }
    return inp;
  };
}

export { soloBot };

export const car = {
  // Saída de bola: menor distância entre dois jogadores em cada confronto.
  saida() {
    const out = {}; let min = 99;
    for (const a of NAMES) for (const b of NAMES) for (const k of [0, 1]) {
      const m = new Match({ demo: true, teams: [{ ...TEAM_DB[0], formation: a }, { ...TEAM_DB[1], formation: b }] });
      m.kickoff(k);
      for (let i = 0; i < 22; i++) for (let j = i + 1; j < 22; j++) {
        const d = Math.hypot(m.players[i].x - m.players[j].x, m.players[i].z - m.players[j].z);
        if (d < min) { min = d; out.pior = `${a} x ${b}, saída do ${k}: vagas ${i} e ${j}`; }
      }
    }
    return { ...out, menorDistancia: r2(min) };
  },

  // Uma partida inteira por formação (contra a seguinte da lista).
  formacoes(seed = 7100, n = 1, dur = 360) {
    const out = {};
    for (let i = 0; i < NAMES.length; i++) {
      const f = NAMES[i], g = NAMES[(i + 1) % NAMES.length];
      const T = (F, id) => ({ ...TEAM_DB[id], ratings: EVEN, formation: F });
      let gf = 0, ga = 0, ps = 0, po = 0, sh = 0;
      for (let s = 0; s < n; s++) {
        const m = play(new Match({ seed: seed + s * 31 + i, demo: true, duration: dur, teams: [T(f, 0), T(g, 1)] })), L = m.ledger;
        gf += m.score[0]; ga += m.score[1]; ps += L.total(0, 'passes'); po += L.total(0, 'passesOk'); sh += L.total(0, 'shots');
      }
      out[f] = { contra: g, gols: `${gf}-${ga}`, passes: `${po}/${ps}`, certos: r2(po / ps), chutes: sh };
    }
    return out;
  },

  // Efeito de um ajuste da tática no time 0, contra o mesmo time sem ajuste.
  tatica(key, values = [0, 0.5, 1], seeds = [8100], n = 4, dur = 240) {
    const out = {};
    for (const v of values) {
      const R = { gf: 0, ga: 0, bloco: [], linha: [], largura: [], roubo: [], posse: 0, tot: 0, pressao: 0 };
      for (const s0 of seeds) for (let s = 0; s < n; s++) {
        const T = { ...TEAM_DB[0], ratings: EVEN, formation: '4-3-3' };
        const m = new Match({ seed: s0 + s, demo: true, duration: dur, teams: [{ ...T, tactics: { [key]: v } }, { ...T, id: 'x' }] });
        let k = 0;
        play(m, { each: (mm, ev) => {
          for (const e of ev) {
            if (e.type === 'press' && e.team === 0) R.pressao++;
            if (e.type === 'tackle' && e.team === 0) R.roubo.push(mm.ball.x * attackDir(0));
          }
          if (mm.phase !== 'play' || k++ % 30) return;
          const f = mm.players.filter((p) => p.team === 0 && p.role !== 'GK' && !p.sentOff), d = attackDir(0);
          R.bloco.push(avg(f.map((p) => p.x * d)));
          R.linha.push(avg(f.filter((p) => fnOf(mm, p) === 'CB').map((p) => p.x * d)));
          const z = f.map((p) => p.z); R.largura.push(Math.max(...z) - Math.min(...z));
          if (mm.possessionTeam() === 0) R.posse++; R.tot++;
        } });
        R.gf += m.score[0]; R.ga += m.score[1];
      }
      const N = seeds.length * n;
      out[v] = { gols: `${r2(R.gf / N)}-${r2(R.ga / N)}`, bloco: r2(avg(R.bloco)), linha: r2(avg(R.linha)), largura: r2(avg(R.largura)), alturaDoRoubo: r2(avg(R.roubo)), pressoes: r2(R.pressao / N), posse: r2(R.posse / R.tot) };
    }
    return out;
  },

  // Um jogador só, do começo ao fim. slots: vagas no 4-3-3.
  solo(slots = [9], { level = 'normal', seeds = [9100], n = 2, formation = '4-3-3', asks = true, dur = 360 } = {}) {
    const out = {};
    for (const slot of slots) {
      const R = { nota: [], toques: 0, seg: 0, maiorEspera: 0, esperas: [], gf: 0, ga: 0, gols: 0, assist: 0, chutes: 0, passes: 0, certos: 0, desarmes: 0, ok: 0, nao: 0, porque: {}, trocou: 0, saiu: 0 };
      let fn = '';
      for (const s0 of seeds) for (let s = 0; s < n; s++) {
        const T = squadTeam(TEAM_DB[0], 'a', { ratings: EVEN, formation }), U = squadTeam(TEAM_DB[1], 'b', { ratings: EVEN });
        const m = new Match({ seed: s0 + s, teams: [T, U], lock: { slot }, difficulty: level, duration: dur });
        fn = m.posOf(m.players[slot]);
        const rec = m.ledger.now[slot];
        let last = 0, seen = 0;
        play(m, { input: soloBot(s0 + s, { asks }), each: (mm, ev) => {
          const c = mm.controlled;
          if (c && c.slot !== slot) R.trocou++;
          if (c) R.seg += mm.phase === 'play' ? DT : 0;
          if (rec.touches !== seen) { seen = rec.touches; const w = mm.time - last; if (w > 1) R.esperas.push(w); R.maiorEspera = Math.max(R.maiorEspera, w); last = mm.time; }
          else if (c && mm.time - last > R.maiorEspera) R.maiorEspera = mm.time - last;
          for (const e of ev) if (e.type === 'ask') { if (e.ok) R.ok++; else { R.nao++; R.porque[e.why] = (R.porque[e.why] || 0) + 1; } } else if (e.type === 'lockOut') R.saiu++;
        } });
        R.toques += seen; R.gf += m.score[0]; R.ga += m.score[1]; R.nota.push(m.ledger.ratingOf(rec));
        R.gols += rec.goals; R.assist += rec.assists; R.chutes += rec.shots; R.passes += rec.passes; R.certos += rec.passesOk; R.desarmes += rec.tackles;
      }
      out[`${slot} ${fn}`] = { nota: R.nota.join(' '), toquesPorMin: r2(R.toques / (R.seg / 60)), maiorEspera_s: r2(R.maiorEspera), esperaMedia_s: r2(avg(R.esperas)), placar: `${R.gf}-${R.ga}`,
        gols: R.gols, assist: R.assist, chutes: R.chutes, passes: `${R.certos}/${R.passes}`, desarmes: R.desarmes, pedidos: `${R.ok} sim ${R.nao} não`, porque: R.porque, trocouControle: R.trocou, saiu: R.saiu };
    }
    return out;
  },

  // Partidas com elenco: notas, trocas, lesões e se o relatório fecha com o placar.
  relatorio(seeds = [9500], n = 4, dur = 360) {
    const R = { notas: [[], [], [], []], time: [], max: 0, min: 10, acima8: 0, trocas: [], minTroca: [], lesoes: 0, erros: [], faltas: 0, fimFit: [] };
    for (const s0 of seeds) for (let s = 0; s < n; s++) {
      const m = new Match({ seed: s0 + s, demo: true, duration: dur, teams: [squadTeam(TEAM_DB[s % 8], 'a', { ratings: EVEN }), squadTeam(TEAM_DB[(s + 3) % 8], 'b', { ratings: EVEN })] });
      play(m);
      const L = m.ledger, sh = [L.sheet(0), L.sheet(1)], E = L.events;
      for (const T of [0, 1]) {
        const g = sh[T].reduce((a, p) => a + p.goals, 0), own = E.filter((e) => e.type === 'own' && e.team === T).length;
        if (g + own !== m.score[T]) R.erros.push(`${s0 + s}: gols ${g}+${own} e placar ${m.score[T]}`);
        const min = sh[T].reduce((a, p) => a + p.minutes, 0), red = sh[T].filter((p) => p.red).reduce((a, p) => a + (90 - p.minutes), 0);
        if (!sh[T].some((p) => p.red) && Math.abs(min - 990) > 6) R.erros.push(`${s0 + s}: minutos ${min} (expulso ${red})`);
        if (sh[T].some((p) => p.passesOk > p.passes || p.onTarget > p.shots)) R.erros.push(`${s0 + s}: conta furada`);
        const sv = sh[1 - T].reduce((a, p) => a + p.saves, 0), on = sh[T].reduce((a, p) => a + p.onTarget, 0);
        if (on !== sv + g) R.erros.push(`${s0 + s}: no gol ${on}, defesas ${sv}, gols ${g}`);
        const full = sh[T].filter((p) => p.minutes >= 30);
        R.time.push(avg(full.map((p) => p.rating)));
        for (const p of full) { const v = p.rating; R.max = Math.max(R.max, v); R.min = Math.min(R.min, v); if (v >= 8) R.acima8++; R.notas[{ GK: 0, DF: 1, MF: 2, FW: 3 }[m.players[T * 11 + p.slot].role]].push(v); }
        R.trocas.push(m.subsMade[T]); R.faltas += sh[T].reduce((a, p) => a + p.fouls, 0);
      }
      for (const e of E) { if (e.type === 'sub') R.minTroca.push(e.min); if (e.type === 'injury') R.lesoes++; }
      R.fimFit.push(r2(avg(m.players.filter((p) => p.role !== 'GK').map((p) => p.fit))));
    }
    return { mediaTime: r2(avg(R.time)), porFuncao: R.notas.map((a) => r2(avg(a))), max: R.max, min: R.min, acima8PorPartida: r2(R.acima8 / (seeds.length * n)), trocas: R.trocas.join(' '), minutosDasTrocas: R.minTroca.join(' '), lesoes: R.lesoes, faltasPorPartida: r2(R.faltas / (seeds.length * n)), folegoFinal: R.fimFit.join(' '), erros: R.erros };
  },
  // Bola que anda mais do que a velocidade permite num passo (> 10 cm), com um
  // humano que aperta de tudo. parada: com bola parada, em que ela é posta no lugar.
  salto(seeds = [6100, 6101, 6102, 6103], dur = 200) {
    const R = { passos: 0, jogo: 0, parada: 0, casos: [] };
    for (const seed of seeds) {
      const m = new Match({ seed, duration: dur }), rnd = makeRng(seed), b = m.ball;
      let a = 0, act = 1, run = true, pre = null, dead = false;
      const input = () => {
        const c = m.controlled, q = { ...IDLE_INPUT }, k = m.tick % 20;
        pre = { x: b.x, y: b.y, z: b.z, v: Math.hypot(b.vx, b.vy, b.vz), play: m.phase === 'play' }; dead = !!(m.deadBall || m.spState);
        if (!k) { a = rnd() * 6.28; run = rnd() < 0.6; act = rnd(); }
        if (!c) return q;
        const own = m.owner === c, dx = b.x - c.x, dz = b.z - c.z, l = Math.hypot(dx, dz) || 1, hit = k === 1;
        q.moveX = own ? attackDir(0) * 0.7 + Math.cos(a) * 0.6 : dx / l; q.moveZ = own ? Math.sin(a) * 0.8 : dz / l; q.sprint = run;
        if (!own) q.passPressed = hit && act < 0.4 && l < 1.6;
        else if (act < 0.1) q.passPressed = hit;
        else if (act < 0.16) q.lobPressed = hit;
        else if (act < 0.22) q.throughPressed = hit;
        else if (act < 0.34) { q.shootPressed = hit; q.shootHeld = k >= 1 && k < 12; q.shootReleased = k === 12; }
        else if (act < 0.55 && hit) { q.flickX = Math.cos(a); q.flickZ = Math.sin(a); }
        else if (act < 0.62) q.skillPressed = hit;
        return q;
      };
      play(m, { input, each: (mm, ev) => {
        R.passos++;
        if (!pre.play || mm.phase !== 'play') return;
        // Batida no meio do passo: até ela a bola andou com a velocidade de antes.
        const hit = ev.reduce((s, e) => (e.type === 'deflect' || e.type === 'post' ? Math.max(s, e.speed || 0) : s), 0);
        const extra = Math.hypot(b.x - pre.x, b.y - pre.y, b.z - pre.z) - Math.max(pre.v, hit, Math.hypot(b.vx, b.vy, b.vz)) * DT;
        if (extra < 0.1) return;
        const still = dead || mm.deadBall || mm.spState;
        if (still) R.parada++; else R.jogo++;
        if (R.casos.length < 12) R.casos.push(`${seed}:${mm.tick} ${r2(extra)} m ${still ? 'parada ' + (mm.deadBall || '') : 'em jogo'} ${ev.map((e) => e.type).join()} ${mm.owner ? mm.owner.role + ' ' + mm.owner.action : ''}`);
      } });
    }
    return R;
  },
};
