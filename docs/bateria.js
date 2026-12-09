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
  await C.prepara(); C.garante(); await C.primeiroTempo();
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
      cam, quadros: 8, cada: 15, camOpt: { dist: 7, alt: 2.2 },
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

export async function tudo() {
  const r = {};
  for (const f of [conducao, passe, chute, gestos, dribles, bote, troca, bolaParada]) r[f.name] = await f();
  return r;
}
