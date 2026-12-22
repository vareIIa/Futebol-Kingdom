// Bateria de validação por capturas e medidas (usa docs/captura.js).
// Cada função monta uma situação de jogo com o jogador humano, grava uma tira
// em docs/capturas/<nome>.jpg e devolve as medidas. Uso na aba do jogo:
//
//   const B = await import('/docs/bateria.js?v=' + Date.now());
//   await B.inicia();
//   await B.tudo();              // ou uma por uma: await B.conducao(), B.passe(), ...
//
// Os critérios de pronto estão em docs/auditoria.md (seção "Roteiro de validação").

let C = null;
const G = () => window.__game;
const EV = [];
const ms = (t) => Math.round(t * 1000 / 60);

export async function inicia() {
  C = await import('/docs/captura.js?v=' + Date.now());
  await C.prepara();
  if (G().state === 'intro') G().menuInput({ startPressed: true }); // pula a entrada dos times, que só anda com o desenho
  C.garante(); await C.primeiroTempo();
  const m = G().match;
  if (!m.events.__aud) {
    m.events.push = function (e) { EV.push(e); return Array.prototype.push.call(this, e); };
    m.events.__aud = true;
  }
  return C;
}
const pronto = async () => { if (!C) await inicia(); C.garante(); await C.primeiroTempo(); const m = G().match; if (!m.events.__aud) await inicia(); };

const resumo = (a) => {
  const s = [...a].sort((x, y) => x - y), n = s.length;
  if (!n) return null;
  return { n, media: +(s.reduce((x, y) => x + y, 0) / n).toFixed(2), p50: +s[n >> 1].toFixed(2), p90: +s[Math.floor(n * 0.9)].toFixed(2), max: +s[n - 1].toFixed(2) };
};

// 1. Condução: trote, pique, virada de 90°, meia-volta, analógico girando, parar e arrancar.
// Mede a bola ao pé desenhado (m) e ao corpo, salto da bola por passo e perda de posse.
export async function conducao() {
  await pronto();
  const g = G(), out = {};
  const casos = [
    ['01_conducao_trote_perto', () => ({ moveX: 1 }), 'perto'],
    ['02_conducao_pique_perto', () => ({ moveX: 1, sprint: true }), 'perto'],
    ['03_virada_90_jogo', (i) => (i < 6 ? { moveX: 1 } : { moveZ: -1 }), 'jogo'],
    ['04_meia_volta_180_perto', (i) => (i < 6 ? { moveX: 1 } : { moveX: -1 }), 'perto'],
    ['05_analogico_girando_perto', (i) => { const a = i * 2 * Math.PI / 50; return { moveX: Math.cos(a), moveZ: Math.sin(a) }; }, 'perto'],
    ['06_parar_e_arrancar_perto', (i) => (i < 12 ? {} : { moveX: 1, sprint: true }), 'perto'],
  ];
  for (const [nome, ent, cam] of casos) {
    let prev = null; const pe = [], corpo = [], salto = []; let semPosse = 0;
    const r = C.tira(nome, {
      cam, quadros: 12, cada: 3, zoom: [420, 236], camOpt: { dist: 6, alt: 1.5 },
      antes: (m) => { const p = m.players[9]; C.limpa([p]); C.daBola(p, -25, 0, 0, 0); for (let k = 0; k < 40; k++) g.tick(C.inp({ moveX: 1 })); },
      entrada: ent, medida: C.med.pe,
      porPasso: (m) => {
        const p = m.controlled, b = m.ball, v = g.playerViews[p.id];
        pe.push(C.peBola(v).dh); corpo.push(Math.hypot(b.x - p.x, b.z - p.z));
        if (prev) salto.push(Math.hypot(b.x - prev[0], b.z - prev[1])); prev = [b.x, b.z];
        if (m.owner !== p) semPosse++;
        return {};
      },
    });
    out[nome] = { arquivo: await C.salva(r), bolaAoPe: resumo(pe), bolaAoCorpo: resumo(corpo), saltoMaxPorPasso: +Math.max(...salto).toFixed(3), passosSemPosse: semPosse };
  }
  return out;
}

// 2. Passe com o jogador humano: curto para trás, de lado e lançamento, com o
// direcional segurado na direção do passe (como quem mira) e solto logo depois.
// Mede atraso botão → bola sair, velocidade de saída e de chegada, se o alvo
// chegou na bola e quanto ele andou (se fugiu da bola, andou muito).
export async function passe() {
  await pronto();
  const g = G(), out = {};
  const casos = [
    ['10_passe_curto_direcional_segurado', 'pass', [-1, 0.55], true],
    ['10b_passe_curto_direcional_solto', 'pass', [-1, 0.55], false],
    ['11_passe_lado_direcional_segurado', 'pass', [-0.35, 1], true],
    ['12_lancamento_direcional_segurado', 'lob', [-0.3, -1], true],
  ];
  for (const [nome, kind, st, segura] of casos) {
    const press = 3; let rel = -1, arr = -1, v0 = 0, v1 = 0, alvo = null, dAlvo = 0, ini = null, andou = 0, quem = null, hMax = 0;
    const r = C.tira(nome, {
      cam: 'cheio', quadros: 8, cada: 20,
      antes: (m) => { m.kickoff(0); C.jogoCorrido(); const p = m.players[9]; C.daBola(p, p.x, p.z, 0, 0); for (let k = 0; k < 20; k++) g.tick(C.inp({ moveX: 1 })); },
      entrada: (i) => { const o = { moveX: st[0], moveZ: st[1] }; if (i === press) o[kind + 'Pressed'] = true; if (!segura && i > press) { o.moveX = 0; o.moveZ = 0; } return o; },
      porPasso: (m, i) => {
        const b = m.ball; hMax = Math.max(hMax, b.y);
        if (rel < 0 && !m.owner) { rel = i; v0 = Math.hypot(b.vx, b.vy, b.vz); alvo = m.passTarget; if (alvo) { dAlvo = Math.hypot(alvo.x - b.x, alvo.z - b.z); ini = [alvo.x, alvo.z]; } }
        if (rel >= 0 && arr < 0 && alvo) andou = Math.hypot(alvo.x - ini[0], alvo.z - ini[1]);
        if (rel >= 0 && arr < 0 && m.owner) { arr = i; v1 = Math.hypot(b.vx, b.vz); quem = m.owner.id; }
        return {};
      },
      medida: (m) => C.med.bola(m),
    });
    out[nome] = {
      arquivo: await C.salva(r), atrasoMs: ms(rel - press), vSaida: +v0.toFixed(1), alvo: alvo && alvo.id, distAlvo: +dAlvo.toFixed(1),
      chegadaMs: arr >= 0 ? ms(arr - rel) : 'não chegou em ' + ms(140 - rel) + ' ms', vChegada: +v1.toFixed(1), quemPegou: quem, alvoAndou_m: +andou.toFixed(1), alturaMax: +hMax.toFixed(2),
    };
  }
  return out;
}

// 3. Bote com A: o humano corre até a IA com a bola e aperta a uma distância.
// Mede contato com a bola, vitória e a distância bola–dono no contato (dO)
// contra a janela do bote (W).
export async function bote(n = 25) {
  await pronto();
  const g = G(), m = g.match, out = {};
  for (const pd of [1.0, 1.4, 2.0]) {
    const rs = [];
    for (let k = 0; k < n; k++) {
      C.jogoCorrido(); m.tackleLog = [];
      const o = m.players[20], d = m.players[2];
      C.limpa([o, d]); C.daBola(o, 5, (k % 5 - 2) * 0.4, Math.PI, 4);
      m.controlled = d; m.autoSwitchPending = false; d.resetState(); d.x = 0; d.z = 0; d.facing = 0; d.savePrev();
      for (let i = 0; i < 12; i++) g.tick(C.inp({ moveX: 1 }));
      EV.length = 0; let pressed = -1;
      for (let i = 0; i < 150; i++) {
        const dx = o.x - d.x, dz = o.z - d.z, l = Math.hypot(dx, dz) || 1;
        const inp = { moveX: dx / l, moveZ: dz / l };
        if (pressed < 0 && l < pd) { inp.passPressed = true; pressed = i; }
        g.tick(C.inp(inp));
        if (pressed >= 0 && i > pressed + 40) break;
      }
      const tl = m.tackleLog[0];
      rs.push({ apertou: pressed >= 0, contato: !!tl, ganhou: !!(tl && tl.won), dO: tl ? tl.dO : null, W: tl ? tl.W : null, falta: EV.some((e) => e.type === 'foul'), ctl: m.controlled === d });
    }
    const c = rs.filter((r) => r.contato);
    out['aperta_a_' + pd + 'm'] = {
      tentativas: n, apertou: rs.filter((r) => r.apertou).length, contatoComBola: c.length, ganhou: c.filter((r) => r.ganhou).length,
      faltas: rs.filter((r) => r.falta).length, dO: resumo(c.map((r) => r.dO)), W: resumo(c.map((r) => r.W)),
    };
  }
  m.tackleLog = null;
  return out;
}

// 4. Chute: normal, colocado (RB/O), cavadinha (LB/P) e forte, de 25 m, sem
// marcador. Mede atraso soltar → contato, velocidade, curva lateral e desfecho.
export async function chute() {
  await pronto();
  const g = G(), out = {};
  const casos = [
    ['20_chute_normal_medio', {}, 12, -0.6],
    ['21_chute_colocado_rb', { finesseHeld: true }, 12, -0.6],
    ['22_cavadinha_lb', { chipHeld: true }, 14, 0],
    ['23_chute_forte_maximo', {}, 30, 0.6],
  ];
  for (const [nome, mods, hold, az] of casos) {
    const press = 3, solta = press + hold; let rel = -1, v0 = 0, d0 = null, pts = [], fim = '', hMax = 0, mergulho = null;
    const r = C.tira(nome, {
      cam: 'jogo', quadros: 12, cada: 9, zoom: [700, 394],
      antes: (m) => { m.kickoff(0); C.jogoCorrido(); const p = m.players[9]; C.limpa([p]); C.daBola(p, 26, 4, 0, 0); for (let k = 0; k < 15; k++) g.tick(C.inp({ moveX: 1 })); },
      alvo: (m) => (rel >= 0 ? m.ball : m.controlled),
      entrada: (i) => { const o = { moveX: 1, moveZ: az, ...mods }; if (i >= press && i < solta) o.shootHeld = true; if (i === press) o.shootPressed = true; if (i === solta) o.shootReleased = true; return o; },
      porPasso: (m, i) => {
        const b = m.ball; hMax = Math.max(hMax, b.y);
        const k = m.keeper(1); if (k.action === 'dive' && !mergulho) mergulho = ms(i - rel);
        if (rel < 0 && !m.owner && m.lastTouch && m.lastTouch.id === 9) { rel = i; v0 = Math.hypot(b.vx, b.vy, b.vz); d0 = [b.x, b.z, b.vx, b.vz]; }
        if (rel >= 0 && !m.owner && !fim) pts.push([b.x, b.z]);
        if (rel >= 0 && !fim && m.owner) fim = 'dono ' + m.owner.id + (m.owner.role === 'GK' ? ' (goleiro)' : '');
        if (m.phase === 'goal' && !fim) fim = 'GOL';
        if (m.phase === 'restart' && !fim && rel >= 0) fim = 'saiu (' + (m.deadBall || '') + ')';
        return {};
      },
      medida: (m) => C.med.bola(m),
    });
    // curva: maior afastamento lateral da trajetória em relação à reta inicial
    let curva = 0;
    if (d0) { const l = Math.hypot(d0[2], d0[3]) || 1, ux = d0[2] / l, uz = d0[3] / l; for (const [x, z] of pts) curva = Math.max(curva, Math.abs((x - d0[0]) * uz - (z - d0[1]) * ux)); }
    out[nome] = { arquivo: await C.salva(r), atrasoSoltarMs: ms(rel - solta), vSaida: +v0.toFixed(1), curvaMax_m: +curva.toFixed(2), alturaMax: +hMax.toFixed(2), goleiroMergulhouMs: mergulho, desfecho: fim || 'em voo' };
  }
  return out;
}

// 5. Gestos de perto: chute e passe, quadro a cada 2 passos (33 ms).
export async function gestos() {
  await pronto();
  const g = G(), out = {};
  const pk = (m) => { const p = m.players[9]; return `kickT ${p.kickT.toFixed(2)} ${p.kickKind || ''} bola ${Math.hypot(m.ball.x - p.x, m.ball.z - p.z).toFixed(2)} v${Math.hypot(m.ball.vx, m.ball.vy, m.ball.vz).toFixed(0)}`; };
  const chuteIn = (hold) => (i) => { const o = { moveX: 1 }; if (i < hold) o.shootHeld = true; if (i === 0) o.shootPressed = true; if (i === hold) o.shootReleased = true; return o; };
  for (const [nome, ent, pre] of [
    ['24_gesto_chute_perto', chuteIn(12), 6],
    ['14_gesto_passe_perto', (i) => ({ moveX: 1, moveZ: 0.35, passPressed: i === 0 }), 0],
  ]) {
    const r = C.tira(nome, {
      cam: 'perto', quadros: 12, cada: 2, camOpt: { dist: 4.5, alt: 1.3, frente: 0.5 },
      antes: (m) => { m.kickoff(0); C.jogoCorrido(); const p = m.players[9], q = m.players[10]; C.limpa([p, q]); q.x = 10; q.z = 8; q.savePrev(); C.daBola(p, 0, 0, 0, 0); for (let k = 0; k < 30; k++) g.tick(C.inp({ moveX: 1 })); for (let k = 0; k < pre; k++) g.tick(C.inp(ent(k))); },
      alvo: (m) => m.players[9], entrada: (i) => ent(i + pre), medida: pk,
    });
    out[nome] = await C.salva(r);
  }
  return out;
}

// 6. Dribles de perto: corte, pedalada, giro (tecla de drible) e corte pelo
// analógico direito. Mede altura do quadril (afundar) e bola ao pé.
export async function dribles() {
  await pronto();
  const g = G(), out = {};
  const casos = [
    ['30_drible_corte', (i) => (i < 2 ? { moveX: 1 } : { moveX: 0.2, moveZ: 1, skillPressed: i === 2 })],
    ['31_drible_pedalada', (i) => ({ moveX: 1, skillPressed: i === 2 })],
    ['32_drible_giro', (i) => (i < 2 ? { moveX: 1 } : { moveX: -1, skillPressed: i === 2 })],
    ['33_drible_analogico_direito_corte', (i) => ({ moveX: 1, flickZ: i === 2 ? -1 : 0 })],
  ];
  for (const [nome, ent] of casos) {
    const quadril = [], pe = [];
    const md = (m) => { const p = m.players[9], v = g.playerViews[9]; return `pé ${C.peBola(v).dh.toFixed(2)} quadril ${v.body.position.y.toFixed(2)} ${p.action}${p.feintT > 0 ? ' finta' : ''} v${p.speed.toFixed(1)}${m.owner === p ? '' : ' SEM POSSE'}`; };
    const r = C.tira(nome, {
      cam: 'perto', quadros: 12, cada: 3, camOpt: { dist: 5.5, alt: 1.4 },
      antes: (m) => { C.jogoCorrido(); const p = m.players[9]; C.limpa([p]); C.daBola(p, -10, 0, 0, 0); for (let k = 0; k < 30; k++) g.tick(C.inp({ moveX: 1 })); },
      alvo: (m) => m.players[9], entrada: ent, medida: md,
      porPasso: () => { const v = g.playerViews[9]; quadril.push(v.body.position.y); pe.push(C.peBola(v).dh); return {}; },
    });
    out[nome] = { arquivo: await C.salva(r), quadrilMin: +Math.min(...quadril).toFixed(3), quadrilMax: +Math.max(...quadril).toFixed(3), bolaAoPe: resumo(pe) };
  }
  return out;
}

// 7. Troca de jogador (LB) numa defesa real: 6 apertos a cada 0,3 s.
export async function troca() {
  await pronto();
  const g = G(), m = g.match;
  m.kickoff(1);
  for (let i = 0; i < 300; i++) g.tick(C.inp({}));
  const seq = [];
  for (let n = 0; n < 6; n++) {
    g.tick(C.inp({ lobPressed: true, switchPressed: true }));
    const c = m.controlled; seq.push(`${c.id} a ${Math.hypot(c.x - m.ball.x, c.z - m.ball.z).toFixed(1)} m`);
    for (let k = 0; k < 18; k++) g.tick(C.inp({}));
  }
  const rank = m.switchRanking().slice(0, 4).map((e) => `${e.p.id} (${Math.hypot(e.p.x - m.ball.x, e.p.z - m.ball.z).toFixed(1)} m)`);
  return { sequencia: seq, rankingNoFim: rank };
}

// 8. Bola parada do humano: escanteio, falta, pênalti, lateral. Diz se a bola
// saiu do lugar antes da cobrança (toque direcionado) e como foi cobrada.
export async function bolaParada() {
  await pronto();
  const g = G(), m = g.match, out = {};
  const casos = [
    ['50_escanteio_humano_cruza', () => m.restart(0, 52.1, -33.6, 'corner'), (i) => (i === 70 ? { lobPressed: true } : {}), 'cheio'],
    ['51_falta_frontal_humano_chuta', () => m.restart(0, 30, 3, 'freekick'), (i) => { const o = { moveZ: -0.5, finesseHeld: true }; if (i >= 70 && i < 86) o.shootHeld = true; if (i === 70) o.shootPressed = true; if (i === 86) o.shootReleased = true; return o; }, 'cheio'],
    ['52_penalti_humano_chuta', () => m.restart(0, 41.5, 0, 'penalty'), (i) => { const o = { moveX: 1, moveZ: 0.7 }; if (i >= 90 && i < 104) o.shootHeld = true; if (i === 90) o.shootPressed = true; if (i === 104) o.shootReleased = true; return o; }, 'jogo'],
    ['53_lateral_humano', () => m.restart(0, 10, -33.7, 'throwin'), (i) => (i === 70 ? { passPressed: true, moveX: 0.3, moveZ: 1 } : {}), 'perto'],
  ];
  for (const [nome, setup, ent, cam] of casos) {
    EV.length = 0; let spot = null, moved = 0, vMax = 0;
    const r = C.tira(nome, {
      cam, quadros: 8, cada: 18, camOpt: { dist: 7, alt: 2.2 }, // (o pênalti sai no passo 110)
      antes: () => { C.jogoCorrido(); setup(); spot = [m.ball.x, m.ball.z]; },
      alvo: (mm) => (cam === 'perto' ? (mm.owner || mm.ball) : mm.ball),
      entrada: ent,
      porPasso: (mm) => { if (mm.owner && mm.deadBall) moved = Math.max(moved, Math.hypot(mm.ball.x - spot[0], mm.ball.z - spot[1])); if (!mm.owner) vMax = Math.max(vMax, Math.hypot(mm.ball.vx, mm.ball.vy, mm.ball.vz)); return {}; },
      medida: (mm) => `${mm.phase} ${mm.deadBall || ''} ${C.med.bola(mm)}`,
    });
    out[nome] = { arquivo: await C.salva(r), bolaSaiuDoLugarAntesDaCobranca_m: +moved.toFixed(2), vMaxBola: +vMax.toFixed(1), eventos: [...new Set(EV.map((e) => e.type))].filter((t) => !['press', 'run', 'switch'].includes(t)).join(',') };
  }
  return out;
}

// 9. Partidas inteiras de IA contra IA, sem desenho (a mesma simulação da
// demo): gols, finalizações, passes recebidos pelo alvo (cruzamento e
// profundidade à parte, como em tools/validate.html), bola parada (quem cobrou,
// quanto a bola andou antes) e acréscimos. Não precisa de inicia().
// raiz: outra cópia do src para comparar (ex.: '/.base/src'), com o mesmo laço.
export async function partidas(n = 6, seed0 = 1, raiz = '/src') {
  const { Match } = await import(raiz + '/sim/match.js');
  const out = { partidas: 0, passos: 0, gols: 0, finalizacoes: 0, passes: 0, recebidos: 0, nan: 0, erros: [],
    cobrancas: {}, bolaAndouAntes_max: 0, acrescimo_s: [], cobradorZagueiro: 0, cobrancasComBatedor: 0,
    golsDeCabeca: 0, cruzamentos: 0, cruzViraramFinalizacao: 0, profundidade: 0, profundidadeRecebidos: 0, profundidadeViraramFinalizacao: 0 };
  for (let s = seed0; s < seed0 + n; s++) {
    const m = new Match({ seed: s, demo: true });
    let target = null, dead = null, cross = null, thr = null;
    try {
      for (let i = 0; i < 60 * 520 && m.phase !== 'fulltime'; i++) {
        const pt0 = m.passTarget;
        m.step(1 / 60);
        out.passos++;
        const b = m.ball;
        if (!Number.isFinite(b.x + b.y + b.z + b.vx + b.vy + b.vz)) { out.nan++; break; }
        const risky = m.events.some((e) => e.type === 'cross' || e.type === 'throughball');
        if (!pt0 && m.passTarget && !risky) { out.passes++; target = m.passTarget; }
        if (target && m.owner) { if (m.owner === target) out.recebidos++; target = null; }
        if (cross && (cross.t += 1 / 60) > 3) cross = null;
        if (thr && (thr.t += 1 / 60) > 4) thr = null;
        if (thr && m.owner && m.owner.id === thr.to && !thr.got) { thr.got = true; out.profundidadeRecebidos++; }
        for (const e of m.events) {
          if (e.type === 'goal') { out.gols++; if (e.how === 'header') out.golsDeCabeca++; }
          if (e.type === 'shot') {
            out.finalizacoes++;
            if (cross && e.team === cross.team && !cross.shot) { cross.shot = true; out.cruzViraramFinalizacao++; }
            if (thr && thr.got && e.team === thr.team && !thr.shot) { thr.shot = true; out.profundidadeViraramFinalizacao++; }
          }
          if (e.type === 'header' && target && e.id === target.id) { out.recebidos++; target = null; }
          if (e.type === 'cross') { out.cruzamentos++; cross = { team: e.team, t: 0 }; }
          if (e.type === 'throughball') { out.profundidade++; thr = { team: e.team, to: e.to, t: 0 }; }
        }
        // Bola parada: de onde saiu, quem cobra e quanto andou até a cobrança.
        if (m.deadBall && m.owner && (!dead || dead.kind !== m.deadBall || dead.taker !== m.owner)) {
          dead = { kind: m.deadBall, taker: m.owner, x: b.x, z: b.z, moved: 0 };
        }
        if (dead && m.deadBall === dead.kind && m.owner === dead.taker) dead.moved = Math.max(dead.moved, Math.hypot(b.x - dead.x, b.z - dead.z));
        else if (dead) {
          const c = out.cobrancas[dead.kind] ||= { n: 0, lancamentos: 0, andouMax: 0 };
          c.n++; c.andouMax = Math.max(c.andouMax, +dead.moved.toFixed(2));
          if (!m.owner && m.lastTouch === dead.taker) c.lancamentos++;
          if (dead.kind === 'corner' || dead.kind === 'freekick') { out.cobrancasComBatedor++; if (dead.taker.role === 'DF') out.cobradorZagueiro++; }
          out.bolaAndouAntes_max = Math.max(out.bolaAndouAntes_max, +dead.moved.toFixed(2));
          dead = null;
        }
        m.events.length = 0;
      }
    } catch (err) { out.erros.push(String(err && err.stack || err).slice(0, 300)); }
    if (m.added) out.acrescimo_s.push(m.added.map((a) => +a.toFixed(1)).join('/'));
    out.partidas++;
  }
  out.golsPorPartida = +(out.gols / out.partidas).toFixed(2);
  out.finalizacoesPorPartida = +(out.finalizacoes / out.partidas).toFixed(1);
  out.passesRecebidos = +(out.recebidos / Math.max(1, out.passes)).toFixed(3);
  return out;
}

// ---- Medidas do passe segurado, mira livre, cruzamento e bola parada (sem tira:
// só a simulação, pelos passos do jogo em window.__game).

// Roda n passos com a entrada de cada passo; porPasso(m, i) devolve true para parar.
const roda = (n, entrada, porPasso) => {
  const g = G();
  for (let i = 0; i < n; i++) {
    if (g.state === 'replay') g.endReplay();
    g.tick(C.inp(entrada(i)));
    if (porPasso(g.match, i)) break;
  }
};
// Botão: apertado no passo press e segurado por 'passos' passos (0 = toque que
// começa e termina entre duas leituras).
const botao = (kind, press, passos, extra = {}) => (i) => {
  const o = { ...extra };
  if (i === press) o[kind + 'Pressed'] = true;
  if (i >= press && i < press + passos) o[kind + 'Held'] = true;
  return o;
};
// Põe o humano (id 9) com a bola em (x, z) virado para +x e os companheiros
// pedidos nas posições dadas; o resto do campo longe.
const monta = (x, z, mates = []) => {
  const m = G().match, p = m.players[9];
  C.jogoCorrido();
  const qs = mates.map((pos, k) => [m.players.filter((q) => q.team === 0 && q.role !== 'GK' && q !== p)[k], pos]);
  C.limpa([p, ...qs.map((a) => a[0])]);
  for (const [q, [qx, qz]] of qs) { q.resetState(); q.x = qx; q.z = qz; q.facing = Math.PI; q.savePrev(); }
  C.daBola(p, x, z, 0, 0);
  return { m, p, qs: qs.map((a) => a[0]) };
};
// Segue um passe: atraso botão → saída, velocidade de saída, alvo, chegada.
const segue = (press) => {
  const o = { rel: -1, arr: -1, v0: 0, v1: 0, vAntes: 0, alvo: null, quem: null, h: 0 };
  return [o, (m, i) => {
    const b = m.ball, v = Math.hypot(b.vx, b.vz);
    o.h = Math.max(o.h, b.y);
    if (o.rel < 0 && !m.owner) { o.rel = i; o.v0 = Math.hypot(b.vx, b.vy, b.vz); o.alvo = m.passTarget; }
    else if (o.rel >= 0 && o.arr < 0 && m.owner) { o.arr = i; o.v1 = o.vAntes; o.quem = m.owner.id; return true; }
    o.vAntes = v;
    return false;
  }];
};

// 10. Força do passe pelo tempo do botão: um companheiro à frente a d metros;
// toque e botão segurado. E dois na mesma direção (8 m e 26 m): o toque vai no
// perto, segurar leva no longe.
export async function passeForca() {
  await pronto();
  const out = { umAlvo: [], doisAlvos: [] };
  const holds = [[0, 'toque'], [9, '0,15 s'], [21, '0,35 s'], [36, '0,6 s']];
  for (const d of [8, 15, 25, 35]) {
    for (const [t, nome] of holds) {
      const { qs } = monta(-25, 0, [[-25 + d, 0.5]]);
      const press = 2, [o, pp] = segue(press);
      roda(260, botao('pass', press, t), pp);
      out.umAlvo.push({ dist: d, botao: nome, atrasoMs: o.rel >= 0 ? ms(o.rel - press) : '-', vSaida: +o.v0.toFixed(1), vChegada: +o.v1.toFixed(1),
        chegadaMs: o.arr >= 0 ? ms(o.arr - o.rel) : '-', recebeu: o.quem === qs[0].id });
    }
  }
  for (const [t, nome] of holds) {
    const { qs } = monta(-25, 0, [[-17, 1.5], [1, -1.5]]);
    const press = 2, [o, pp] = segue(press);
    roda(260, botao('pass', press, t), pp);
    out.doisAlvos.push({ botao: nome, alvo: o.alvo ? (o.alvo === qs[0] ? 'perto (8 m)' : o.alvo === qs[1] ? 'longe (26 m)' : o.alvo.id) : '-', vSaida: +o.v0.toFixed(1), recebeu: o.quem != null && o.alvo && o.quem === o.alvo.id });
  }
  return out;
}

// 11. Mira livre (LT + passe / lançamento, sem ninguém na direção): erro entre o
// ponto mirado e onde a bola passou (rasteiro: menor distância da bola ao
// ponto; lançamento: primeiro quique).
export async function miraLivre() {
  await pronto();
  const out = [];
  for (const kind of ['pass', 'lob']) {
    for (const [ang, t] of [[0, 0], [0.5, 15], [-0.6, 30], [0.25, 40]]) {
      const { m } = monta(-25, 0, []);
      const press = 2, dir = { moveX: Math.cos(ang), moveZ: Math.sin(ang), closeHeld: true };
      let alvo = null, best = Infinity, quique = null, subiu = false, sai = -1, vyAnt = 0;
      roda(300, (i) => ({ ...botao(kind, press, t)(i), ...(i <= press + t ? dir : {}) }), (mm, i) => {
        const b = mm.ball;
        if (mm.aimPoint) alvo = { ...mm.aimPoint };
        if (sai < 0 && !mm.owner && i >= press) sai = i;
        if (sai < 0 || !alvo) return false;
        // Medida só da mira: ninguém no caminho (nem quem passou, que iria atrás).
        for (const q of mm.players) if (q.role !== 'GK') { q.x = -50 + (q.id % 4); q.z = -20 + q.id * 2; q.vx = q.vz = 0; q.savePrev(); }
        const dd = Math.hypot(b.x - alvo.x, b.z - alvo.z);
        if (kind === 'pass') { best = Math.min(best, dd); return (mm.owner && i > sai + 2) || Math.hypot(b.vx, b.vz) < 0.2; }
        if (b.y > 1) subiu = true;
        // Quique: a velocidade vertical vira de sinal perto do chão (ou já rasteira).
        if (subiu && quique == null && b.y < 0.5 && (b.vy >= 0 || b.y < 0.15) && vyAnt < 0) { quique = dd; return true; }
        vyAnt = b.vy;
        return !!mm.owner && i > sai + 2;
      });
      out.push({ tipo: kind === 'pass' ? 'rasteiro' : 'lançamento', seguradoMs: ms(t), alvoDist: alvo ? +Math.hypot(alvo.x + 25, alvo.z).toFixed(1) : '-',
        erro_m: kind === 'pass' ? +best.toFixed(2) : quique != null ? +quique.toFixed(2) : '-' });
    }
  }
  return out;
}

// 12. Cruzamento sem ninguém por perto e sem erro de execução: onde a bola
// cruza a altura do alvo (cabeça) na descida, contra o ponto pedido; e a mesma
// conta com o crossTo antigo (raiz '/.base_jv/src', se existir a cópia).
export async function cruzamento(raiz = '/src') {
  const { Match } = await import(raiz + '/sim/match.js');
  const out = [];
  const casos = [
    [[40, -30], [45, 2], 'high'], [[44, -27], [46, -1], 'high'], [[35, -32], [42, 4], 'high'],
    [[44, 28], [45, -3], 'high'], [[42, -30], [47, -3], 'near'], [[38, 30], [47, 3], 'near'],
  ];
  for (const [[ox, oz], [tx, tz], type] of casos) {
    const m = new Match({ seed: 7, demo: true });
    m.phase = 'play'; m.phaseT = 0; m.deadBall = null;
    const p = m.players.find((q) => q.team === 0 && q.role === 'MF');
    for (const q of m.players) if (q !== p) { q.resetState(); q.x = -40 + (q.id % 6); q.z = -30 + q.id * 2.5; }
    p.resetState(); p.x = ox; p.z = oz; p.facing = Math.atan2(tz - oz, tx - ox);
    m.ball.place(ox + Math.cos(p.facing) * 0.35, oz + Math.sin(p.facing) * 0.35); m.setOwner(p);
    if (m.crossError) m.crossError = () => ({ a: 0, r: 0 });
    if (m.crossToPoint) m.crossToPoint(p, tx, tz, type);
    else { const q = m.players.find((r) => r.team === 0 && r.role === 'FW'); q.x = tx; q.z = tz; q.vx = q.vz = 0; m.crossTo(p, q); }
    const ty = type === 'near' ? 1.15 : 1.7;
    let sai = false, desce = null, quique = null, vmax = 0, hmax = 0;
    const fixo = m.crossToPoint ? null : m.players.find((r) => r.team === 0 && r.role === 'FW');
    for (let i = 0; i < 400; i++) {
      for (const q of m.players) if (q !== p && q !== fixo) { q.x = -40 + (q.id % 6); q.z = -30 + q.id * 2.5; q.vx = q.vz = 0; }
      if (fixo) { fixo.x = tx; fixo.z = tz; fixo.vx = fixo.vz = 0; }
      m.step(1 / 60);
      const b = m.ball;
      if (!sai && !m.owner) sai = true;
      if (!sai) continue;
      vmax = Math.max(vmax, Math.hypot(b.vx, b.vy, b.vz)); hmax = Math.max(hmax, b.y);
      if (!desce && b.vy < 0 && b.y <= ty) desce = Math.hypot(b.x - tx, b.z - tz);
      if (!quique && b.vy < 0 && b.y < 0.2) { quique = { d: Math.hypot(b.x - tx, b.z - tz), curto: Math.hypot(tx - ox, tz - oz) - Math.hypot(b.x - ox, b.z - oz) }; break; }
    }
    out.push({ de: [ox, oz], para: [tx, tz], tipo: type, vSaida: +vmax.toFixed(1), alturaMax: +hmax.toFixed(1),
      erroNaCabeca_m: desce != null ? +desce.toFixed(2) : '-', quiqueDoAlvo_m: quique ? +quique.d.toFixed(1) : '-', quiqueCurto_m: quique ? +quique.curto.toFixed(1) : '-' });
  }
  return out;
}

// 13. Bola parada do humano (sem tira): falta com mira e força, pênalti,
// escanteio, lateral curto e longo com as mãos. Quanto a bola andou antes da
// cobrança, quem cobrou, velocidade, o que deu e o alcance do lateral.
export async function bolaParadaHumano() {
  await pronto();
  const g = G(), m = g.match, out = [];
  const chute = (press, t, extra) => (i) => { const o = { ...extra }; if (i >= press && i < press + t) o.shootHeld = true; if (i === press) o.shootPressed = true; if (i === press + t) o.shootReleased = true; return o; };
  const casos = [
    ['falta frontal, mira canto esq., RB, força 0,3 s', () => m.restart(0, 30, 3, 'freekick'), chute(60, 18, { moveZ: -1, moveX: 0.2, finesseHeld: true })],
    ['falta frontal, mira canto dir., força 0,5 s', () => m.restart(0, 29, -4, 'freekick'), chute(60, 30, { moveZ: 1, moveX: 0.2 })],
    ['pênalti, canto dir., força 0,35 s', () => m.restart(0, 41.5, 0, 'penalty'), chute(90, 21, { moveX: 0.3, moveZ: 0.8 })],
    ['escanteio, lançamento (toque)', () => m.restart(0, 52.1, -33.6, 'corner'), botao('lob', 60, 0)],
    ['escanteio, LB + lançamento (1º pau)', () => m.restart(0, 52.1, -33.6, 'corner'), botao('lob', 60, 0, { chipHeld: true })],
    ['lateral, passe (toque)', () => m.restart(0, 10, -33.7, 'throwin'), botao('pass', 60, 0, { moveX: 0.3, moveZ: 1 })],
    ['lateral, lançamento segurado 0,6 s', () => m.restart(0, 10, -33.7, 'throwin'), botao('lob', 60, 36, { moveX: 0.5, moveZ: 1 })],
    ['lateral, LT + lançamento 0,6 s (alcance)', () => m.restart(0, 10, -33.7, 'throwin'), botao('lob', 60, 36, { moveX: 0.5, moveZ: 1, closeHeld: true })],
    ['lateral, LT + passe (toque, mínimo)', () => m.restart(0, 10, -33.7, 'throwin'), botao('pass', 60, 0, { moveX: 0.5, moveZ: 1, closeHeld: true })],
  ];
  for (const [nome, setup, ent] of casos) {
    garante(); C.jogoCorrido(); EV.length = 0;
    setup();
    const spot = [m.ball.x, m.ball.z], taker = m.owner;
    let moved = 0, sai = -1, v0 = 0, quique = null, subiu = false, vyAnt = 0;
    // Os eventos são consumidos a cada passo (placar): anota na entrada.
    const tipos = new Set(), ev = m.events, push0 = ev.push;
    ev.push = function (...es) { for (const e of es) tipos.add(e.type); return push0.apply(this, es); };
    roda(320, ent, (mm, i) => {
      const b = mm.ball;
      if (sai < 0 && mm.owner && mm.deadBall) moved = Math.max(moved, Math.hypot(b.x - spot[0], b.z - spot[1]));
      if (sai < 0 && !mm.owner) { sai = i; v0 = Math.hypot(b.vx, b.vy, b.vz); }
      if (sai >= 0) {
        if (b.y > 0.6) subiu = true;
        if (subiu && quique == null && b.y < 0.5 && (b.vy >= 0 || b.y < 0.15) && vyAnt < 0) quique = Math.hypot(b.x - spot[0], b.z - spot[1]);
        vyAnt = b.vy;
      }
      return sai >= 0 && (i > sai + 150 || g.state !== 'play');
    });
    ev.push = push0;
    out.push({ caso: nome, cobrador: taker ? `${taker.id} ${taker.role}` : '-', bolaAndouAntes_m: +moved.toFixed(2), vSaida: +v0.toFixed(1),
      primeiroQuique_m: quique != null ? +quique.toFixed(1) : '-',
      eventos: [...tipos].filter((t) => !['press', 'run', 'switch', 'firstTouch', 'mark'].includes(t)).join(',') });
  }
  return out;
}
const garante = () => C.garante();

export async function tudo() {
  const r = {};
  for (const f of [conducao, passe, chute, gestos, dribles, bote, troca, bolaParada, passeForca, miraLivre, bolaParadaHumano]) r[f.name] = await f();
  r.cruzamento = await cruzamento();
  return r;
}
