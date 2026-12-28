// Uma partida inteira na página do jogo, com tudo desenhado, sem esperar o navegador: acha o erro
// que só aparece no meio do jogo, o salto da bola e o tempo por quadro. No console da página aberta
// com ?teste, a de trabalho ou a de /estavel/ (os módulos são os da própria página):
//
//   (await import('/tools/inteira.js')).joga(window.R = {}, { seed: 7, robo: true })
//
// R vai sendo preenchido; acabou quando R.fim existe. robo: um jogador automático no lugar de quem
// joga, que usa os botões todos (passes com LB, RB e LT, os quatro cruzamentos, LT no ar, chutes e
// dribles); sem ele, IA contra IA. cada: passos da simulação por quadro desenhado.
const DT = 1 / 60;
const VAZIA = {
  moveX: 0, moveZ: 0, sprint: false, passPressed: false, lobPressed: false, throughPressed: false, shootHeld: false, shootPressed: false,
  shootReleased: false, skillPressed: false, closeHeld: false, switchPressed: false, flickX: 0, flickZ: 0, chipHeld: false, finesseHeld: false,
  aimX: 0, aimZ: 0, skillHeld: false, passHeld: false, throughHeld: false, lobHeld: false, cueRun: false, cueShort: false,
};

function robo(m, r, ataca) {
  let gesto = null, espera = 60, onda = 0;
  const { halfLength: HL, halfWidth: HW, pequeno: Q } = m.campo; // (na quadra tudo é mais perto)
  const aperta = (b, H, mods = {}) => { gesto = { b, H, i: 0, mods }; };
  return () => {
    const inp = { ...VAZIA }, c = m.controlled, b = m.ball, dir = ataca(0);
    if (!c) return inp;
    const minha = m.owner === c, x = c.x * dir;
    onda += DT;
    // Com a bola vai para o gol, pela ponta quando já está aberto; sem ela, vai atrás dela.
    const ax = minha ? dir * (HL + 7.5) : b.x + b.vx * 0.3, az = minha ? (Math.abs(c.z) > HW * 0.41 ? Math.sign(c.z) * HW * 0.79 : Math.sin(onda) * HW * 0.35) : b.z + b.vz * 0.3;
    const dx = ax - c.x, dz = az - c.z, d = Math.hypot(dx, dz) || 1;
    if (minha || d > 0.6) { inp.moveX = dx / d; inp.moveZ = dz / d; }
    inp.sprint = !minha || r() < 0.98;
    if (gesto) {
      const s = gesto.i * DT, solta = s >= gesto.H;
      Object.assign(inp, gesto.mods);
      if (gesto.b === 'shoot') { inp.shootPressed = gesto.i === 0; inp.shootHeld = !solta; inp.shootReleased = solta; } else { inp[gesto.b + 'Pressed'] = gesto.i === 0; inp[gesto.b + 'Held'] = !solta; }
      if (gesto.b === 'skill') inp.skillPressed = gesto.i === 0;
      gesto.i++;
      if (solta) { gesto = null; espera = 20 + Math.floor(r() * 70); }
      return inp;
    }
    if (espera-- > 0) return inp;
    const H = 0.05 + r() * 0.4, k = r();
    if (minha) {
      const gol = Math.hypot(HL - x, c.z);
      if (!Q && x > 34 && Math.abs(c.z) > 16) aperta(k < 0.25 ? 'pass' : 'lob', H, k < 0.5 ? { finesseHeld: true } : k < 0.75 ? { chipHeld: true } : {});
      else if (gol < (Q ? 9 : 24)) aperta('shoot', H, k < 0.25 ? { finesseHeld: true } : k < 0.35 ? { chipHeld: true } : {});
      else if (k < 0.75) aperta('pass', H * 0.6, k < 0.2 ? { finesseHeld: true } : k < 0.45 ? { chipHeld: true } : k < 0.5 ? { closeHeld: true } : {});
      else aperta(k < 0.85 ? 'through' : k < 0.92 ? 'lob' : 'skill', H);
    } else if (b.y > 0.8 && !m.owner && x > HL * 0.48) aperta(k < 0.6 ? 'shoot' : 'pass', 0.12, { closeHeld: k < 0.8 });
    else if (k < 0.3) { inp.switchPressed = inp.lobPressed = true; espera = 40; } else espera = 15;
    return inp;
  };
}

// spec: o que mais a partida tiver ({ campo: 'golzinho@rua', comemora: true, regra }).
export async function joga(R = {}, { seed = 7, robo: comRobo = false, cada = 4, cam, spec = {} } = {}) {
  const g = window.__game, raiz = location.pathname.startsWith('/estavel') ? '/estavel/src' : '/src';
  const { attackDir } = await import(`${raiz}/sim/sides.js`), { makeRng } = await import(`${raiz}/sim/util.js`);
  Object.assign(R, { fim: null, erros: [], passos: 0, quadros: 0, saltos: 0, pior: 0, repeticoes: 0, eventos: {} });
  const reclama = console.error, avisa = (e) => R.erros.length < 20 && R.erros.push(String((e && (e.stack || e.reason || e.message)) || e).slice(0, 400));
  console.error = (...a) => { avisa(a.join(' ')); reclama(...a); };
  window.addEventListener('error', avisa); window.addEventListener('unhandledrejection', avisa);
  if (cam) g.cam.mode = cam;
  await g.startMatch({ seed, ...spec });
  const m = g.match, entrada = comRobo ? robo(m, makeRng(seed + 99), attackDir) : () => undefined, sim = [], des = [];
  let evs = 0;
  const conta = m.events.push.bind(m.events); // os eventos somem no fim de cada passo
  m.events.push = (...e) => { for (const x of e) { R.eventos[x.type] = (R.eventos[x.type] || 0) + 1; evs++; } return conta(...e); };
  try {
    for (let i = 0; m.phase !== 'fulltime' && i < 60 * 900; i++) {
      const s = g.state;
      if (s === 'halftime') g.resume(); else if (s === 'intro') g.setState('play');
      if (s === 'replay') { // alguns quadros da repetição, e segue
        for (let k = 0; k < 40 && g.state === 'replay'; k++) g.renderFrame(1 / 20);
        if (g.state === 'replay') g.endReplay();
        R.repeticoes++;
      }
      const b = m.ball, bx = b.x, bz = b.z, v = b.speed, fase = m.phase, a = performance.now();
      if (g.tick(entrada())) {
        sim.push(performance.now() - a); R.passos++;
        const sobra = Math.hypot(b.x - bx, b.z - bz) - Math.max(v, b.speed) * DT;
        if (fase === 'play' && m.phase === 'play' && !m.deadBall && sobra > 0.05) { R.saltos++; R.pior = Math.max(R.pior, sobra); }
      }
      if (i % cada === 0) { const q = performance.now(); g.renderFrame(DT * cada); des.push(performance.now() - q); R.quadros++; }
      if (i % 120 === 0) { R.tempo = m.time; R.placar = m.score.join('-'); await new Promise((r) => setTimeout(r, 0)); }
    }
  } catch (e) { avisa(e); }
  console.error = reclama; window.removeEventListener('error', avisa); window.removeEventListener('unhandledrejection', avisa);
  const q = (L, p) => +[...L].sort((x, y) => x - y)[Math.min(L.length - 1, Math.floor(L.length * p))].toFixed(2);
  Object.assign(R, { placar: m.score.join('-'), fase: m.phase, evs, simular: [q(sim, 0.5), q(sim, 0.99)], desenhar: [q(des, 0.5), q(des, 0.95), q(des, 0.99)], fim: true });
  return R;
}
