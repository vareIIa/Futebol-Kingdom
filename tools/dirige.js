// Dirige o jogo pelo console numa aba escondida, para ver os programas da cidade sem jogar:
//   const D = await (await import('/tools/dirige.js')).abre();     uma carreira na sexta semana
//   await D.vai('kart', 'recorde')    lugar, ato → o cartaz com o mundo pronto (D.J, D.p)
//   D.anda(3)                         três segundos de jogo, quadro a quadro
//   D.olha([dx, y, dz], [x, y, z], fov)    câmera presa num ponto a partir de quem joga; D.olha() devolve
//   D.abra('baliza', { modo: 0 })     um jogo direto, sem passar pela cidade
//   manobrista({ x, giro })           piloto automático da baliza: (prova) → { volante, gas, freio }
//   D.altinha(s, { sigma, falha, para })   s segundos de altinha com um jogador que erra o tempo (desvio em s)
//   controle()                        um controle de mentira: { aperta('A'), solta(), dirige({ volante, gas, freio }) }
//   D.para = true                     congela o jogo para a foto · D.fita([{ faz, de, para, fov, leg }])  quadros lado a lado
const src = new URLSearchParams(location.search).get('src') || (location.pathname.startsWith('/estavel') ? '/estavel/src' : '/src');
// x: onde ele para antes da ré (o para-choque de trás, a partir do cone da frente) · giro: graus em
// que troca o volante de lado.
export function manobrista({ x = 0, giro = 46 } = {}) {
  let fase = 0; return (P) => {
    const v = P.v, c = { volante: 0, gas: 0, freio: 0 }, f = 3.2 + x + 1.94 - v.x;
    if (fase === 0) { c.gas = f > 0.02 ? Math.min(1, 0.02 + Math.sqrt(1.8 * f) / 4) : 0; if (f < 0.03 && Math.abs(v.u) < 0.06) fase = 1; }
    else if (fase === 1) { c.volante = 1; c.freio = v.vol > 0.98 || v.u < -0.05 ? 0.8 : 0; if (v.yaw < -giro * Math.PI / 180) fase = 2; } else if (fase === 2) { c.volante = -1; c.freio = 0.8; if (v.yaw > -0.035) fase = 3; }
    if (P.dentro() && Math.abs(v.yaw) < 0.03) { c.freio = 0; c.volante = 0; } return c;
  };
}

const BOTAO = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, select: 8, start: 9, cima: 12, baixo: 13, esquerda: 14, direita: 15 };
export function controle({ id = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)' } = {}) {
  const pad = { index: 0, id, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  const poe = (b, v) => { pad.buttons[BOTAO[b]] = { pressed: v > 0.5, touched: v > 0, value: v }; pad.timestamp++; };
  navigator.getGamepads = () => [pad, null, null, null];
  return {
    pad, aperta: (...L) => L.forEach((b) => poe(b, 1)), solta: (...L) => (L.length ? L : Object.keys(BOTAO)).forEach((b) => poe(b, 0)), eixo: (i, v) => { pad.axes[i] = v; pad.timestamp++; },
    // O caminho inverso do volante de input.js: que inclinação do analógico dá esse volante.
    dirige({ volante = 0, gas = 0, freio = 0 }) { pad.axes[0] = volante ? Math.sign(volante) * (0.1 + 0.84 * Math.min(1, Math.abs(volante)) ** (1 / 1.3)) : 0; poe('RT', gas && 0.06 + 0.88 * gas); poe('LT', freio && 0.06 + 0.88 * freio); },
  };
}

export async function abre({ seed = 7, semana = 6, visual = 2, ano = 0 } = {}) {
  const g = window.__game, run = g.app.career, F = run.flow, K = run.K, LK = await import(`${src}/data/looks.js`);
  const c = K.newCareer({ mode: 'player', seed, player: { first: 'Caio', last: 'Bravo', nick: 'Bravo', number: 9, pos: 'ATA', style: '', foot: 'R', height: 1.83, look: LK.PRESETS[visual].look } });
  // Sem esperar a tinta atravessar a tela.
  const limpa = () => { const w = F.wipe; if (!w) return; if (!w.done) { if (w.old) w.old.remove(); w.old = null; F.wipe = null; F.dress(); F.wipe = w; } F.endWipe(); };
  run.open(c, 1); limpa(); let n = 0; const y0 = c.year; while (n++ < 4000 && !(K.now(run.c).type === 'week' && run.c.week >= semana && run.c.year >= y0 + ano)) K.autoStep(run.c); run.step(); limpa();
  const D = {
    g, run, F, K, limpa, get c() { return run.c; }, get p() { return F.params; }, get J() { return F.params.J; },
    anda(s, dt = 1 / 60) { const t0 = performance.now(); for (let i = 0; i < Math.round(s / dt); i++) g.loopFrame(dt); return Math.round(performance.now() - t0); },
    async pronto() { D.anda(0.6); for (let i = 0; i < 80 && !F.params.pronto && !F.params.falhou; i++) await new Promise((r) => { setTimeout(r, 200); }); limpa(); D.anda(0.2); return [F.cur, F.params.fase, F.params.pronto]; },
    async vai(lugar, ato) { F.setTab('cidade'); limpa(); F.go('car-lugar', { id: lugar }); limpa(); D.anda(0.1); F.panel.focusId(`ato:${ato}`); F.press('ok'); limpa(); return D.pronto(); },
    async abra(jogo, o) { const G = await import(`${src}/career/jogos.js`); run.c.queue.unshift(G.gameStop(run.c, jogo, o)); run.step(); limpa(); return D.pronto(); },
    olha(de, para, fov = 30) {
      const J = D.J; delete J.camera; if (!de) return;
      J.camera = () => { const k = J.eu(), c1 = Math.cos(k.yaw), s = Math.sin(k.yaw), cam = J.mundo.camera; cam.position.set(k.x + c1 * de[0] - s * de[2], de[1], k.z + s * de[0] + c1 * de[2]); cam.up.set(0, 1, 0); cam.lookAt(k.x + c1 * para[0] - s * para[2], para[1], k.z + s * para[0] + c1 * para[2]); cam.fov = fov; cam.view = null; cam.updateProjectionMatrix(); };
      D.anda(1 / 60);
    },
    get para() { return D.J.parado; }, set para(v) { D.J.parado = v; },
    // falha: chance de não apertar · para(J, R): interrompe quando devolve verdadeiro.
    altinha(s, { sigma = 0.02, falha = 0, para = null } = {}) {
      const J = D.J, R = J.roda, CAMPO = { pe: 'passPressed', coxa: 'lobPressed', peito: 'shootPressed', testa: 'throughPressed' }; let alvo = null, e = 0;
      for (let n = Math.round(s * 60); n > 0; n--) {
        const c = R.vez(); if (c && c !== alvo) { alvo = c; e = Math.random() < falha ? 9 : sigma * 1.6 * (Math.random() + Math.random() + Math.random() - 1.5); }
        const i = { moveZ: R.chama ? (R.chama.q === 1 ? -1 : 1) : 0 }; if (c && R.t >= R.hora(c) + e) i[CAMPO[c.parte]] = true; D.p.G.comando(D.entrada(i), J); D.anda(1 / 60); if (J.fase !== 'jogo' || (para && para(J, R))) break;
      }
      return { n: R.n, nivel: R.nivel, fase: R.fase, melhor: R.melhor, vies: +R.pessoas[0].vies.toFixed(3) };
    },
    fita(L, { col = 4, w = 380, h = 232 } = {}) {
      const J = D.J, c = document.createElement('canvas'), g2 = c.getContext('2d'), cam = J.mundo.camera, cv = g.stage.renderer.domElement; document.getElementById('fita')?.remove(); c.id = 'fita'; c.width = col * w; c.height = Math.ceil(L.length / col) * h; c.style.cssText = `position:fixed;left:0;top:0;z-index:99999;width:100vw;background:#000`; document.body.append(c);
      L.forEach((q, n) => { const { de, para, fov = 30, leg = '' } = { ...q, ...(q.faz ? q.faz() : {}) }, x = (n % col) * w, y = Math.floor(n / col) * h, k = Math.min(cv.width / w, cv.height / h); cam.position.set(...de); cam.up.set(0, 1, 0); cam.lookAt(...para); cam.fov = fov; cam.view = null; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); J.render(); g2.drawImage(cv, (cv.width - w * k) / 2, (cv.height - h * k) / 2, w * k, h * k, x, y, w, h); g2.fillStyle = '#fff'; g2.font = '700 14px sans-serif'; g2.fillText(leg, x + 6, y + 16); });
    },
    entrada(o = {}) { return { moveX: 0, moveZ: 0, steer: 0, gas: 0, brake: 0, ...o }; },
    get folha() { return F.box.style.display !== 'none'; }, set folha(v) { F.box.style.display = v ? '' : 'none'; },
  };
  window.D = D; return D;
}
