// Roteiro de capturas: dirige o jogo por window.__game e monta tiras de quadros
// (várias capturas numa imagem só, com a medida de cada quadro escrita embaixo).
// Não altera nenhum arquivo do jogo. Uso no console da aba do jogo
// (http://localhost:5173/):
//
//   const C = await import('/docs/captura.js?v=' + Date.now());
//   await C.prepara();                       // sai do menu e começa uma partida
//   const r = C.tira('conducao_trote', { ... }); // ver exemplos em docs/auditoria.md
//   await C.salva(r);                        // grava em docs/capturas/ (precisa do servidor de gravação)
//
// Tudo o que importa (passos, desenho, captura de cada quadro) roda de forma
// síncrona dentro de tira(): o laço do navegador não avança o jogo no meio.
// Para gravar em disco é preciso um servidor local que aceite POST em
// http://127.0.0.1:5199/save?name=arquivo.jpg (ver docs/auditoria.md, "Roteiro").
// Sem ele, C.salva devolve o dataURL e a imagem pode ser vista na própria aba.

const G = () => window.__game;
const DT = 1 / 60;

export const IDLE = {
  moveX: 0, moveZ: 0, sprint: false,
  passPressed: false, lobPressed: false, throughPressed: false,
  shootHeld: false, shootPressed: false, shootReleased: false,
  skillPressed: false, closeHeld: false, switchPressed: false,
  flickX: 0, flickZ: 0, chipHeld: false, finesseHeld: false,
  startPressed: false, pausePressed: false,
};
export const inp = (o = {}) => ({ ...IDLE, ...o });

// Sai do menu e começa uma partida com a escolha salva (não muda a escolha).
export async function prepara() {
  const g = G();
  if (g.state !== 'play') g.startMatch();
  return g.state;
}

// Testes de mecânica: primeiro tempo (o humano ataca o gol de +x), relógio
// parado longe do intervalo. Chamar depois de prepara().
let sides = null;
export async function primeiroTempo() {
  const g = G(), m = g.match;
  if (g.state === 'halftime' || g.state === 'paused') g.resume();
  sides = sides || await import('/src/sim/sides.js');
  m.half = 1; m.time = 20; m.duration = 1e6;
  sides.setSidesSwapped(false);
  return m;
}

// A aba escondida pausa o jogo sozinha (visibilitychange), e gol vira
// repetição: antes de cada tira, volta ao jogo corrido.
export function garante() {
  const g = G();
  if (g.state === 'replay') g.endReplay();
  if (g.state === 'paused' || g.state === 'halftime') g.resume();
  return g.state;
}

// Põe o jogo corrido, sem saída de bola pendente.
export function jogoCorrido() {
  const m = G().match;
  m.phase = 'play'; m.phaseT = 0;
  return m;
}

// Coloca o jogador p com a bola nos pés em (x, z), virado para facing.
export function daBola(p, x, z, facing = 0, speed = 0) {
  const m = G().match;
  jogoCorrido();
  for (const q of m.players) { if (q.kick) q.kick = null; }
  p.resetState();
  p.x = x; p.z = z; p.facing = facing;
  p.vx = Math.cos(facing) * speed; p.vz = Math.sin(facing) * speed;
  p.savePrev();
  m.ball.place(x + Math.cos(facing) * 0.35, z + Math.sin(facing) * 0.35);
  m.setOwner(p);
  m.controlled = p;
  m.buf = null; m.charge = 0; m.protectT = 0; m.advantage = null; m.deadBall = null;
  return p;
}

// Afasta todo mundo (menos os da lista) para não atrapalhar um teste isolado.
export function limpa(exceto = []) {
  const m = G().match;
  for (const q of m.players) {
    if (exceto.includes(q) || q.role === 'GK') continue;
    q.resetState();
    // Fila junto à lateral do fundo: a IA leva uns 2 s para voltar ao lance.
    q.x = -45 + q.id * 4; q.z = -33; q.savePrev();
  }
}

// Pé (bota) mais perto da bola desenhada, em metros: horizontal e 3D.
const _v = { a: null, b: null };
export function peBola(view) {
  const g = G(), T = g.scene.position.constructor; // THREE.Vector3
  view.root.updateMatrixWorld(true);
  const bp = g.match && g.playerViews && ballMesh();
  if (!_v.a) { _v.a = new T(); _v.b = new T(); }
  let best = Infinity, bestH = Infinity;
  for (const leg of [view.legL, view.legR]) {
    const f = _v.a.set(0.07, 0, 0).applyMatrix4(leg.ankle.matrixWorld);
    const d = f.distanceTo(bp), h = Math.hypot(f.x - bp.x, f.z - bp.z);
    if (d < best) { best = d; bestH = h; }
  }
  return { d3: best, dh: bestH };
}

// Malha da bola desenhada (procura na cena a esfera com o raio da bola).
let _ball = null;
export function ballMesh() {
  if (_ball && _ball.parent) return _ball.position;
  // A bola é uma malha solta na cena (filha direta), esfera do raio da bola,
  // a mais perto da bola da simulação.
  const b = G().match.ball;
  let bd = Infinity;
  for (const o of G().scene.children) {
    if (!o.isMesh || !o.geometry || !o.geometry.parameters) continue;
    const r = o.geometry.parameters.radius;
    if (!r || Math.abs(r - 0.11) > 0.02) continue;
    const d = Math.hypot(o.position.x - b.x, o.position.z - b.z);
    if (d < bd) { bd = d; _ball = o; }
  }
  return _ball ? _ball.position : null;
}

// Câmera: 'jogo' (a da transmissão, como o dono vê) ou 'perto' (lateral baixa
// seguindo o alvo). Devolve uma função chamada a cada quadro antes do desenho.
export function camera(modo, alvo, opt = {}) {
  const g = G();
  if (modo === 'jogo') { g.cam.override = null; return () => {}; }
  const T = g.scene.position.constructor;
  const ov = { pos: new T(), look: new T() };
  g.cam.override = ov;
  const lado = opt.lado ?? 1, dist = opt.dist ?? 6.5, alt = opt.alt ?? 1.7, frente = opt.frente ?? 0;
  return () => {
    const m = g.match, a = typeof alvo === 'function' ? alvo(m) : alvo;
    if (!a) return;
    const x = a.x, z = a.z;
    ov.pos.set(x + frente, alt, z + lado * dist);
    ov.look.set(x + frente, 0.75, z);
  };
}

// Recorte do quadro em volta do ponto (x, z) do mundo, na câmera atual.
function recorte(x, z, w, h) {
  const g = G(), cv = g.renderer.domElement, T = g.scene.position.constructor;
  const v = new T(x, 0.6, z).project(g.camera);
  const cx = (v.x * 0.5 + 0.5) * cv.width, cy = (-v.y * 0.5 + 0.5) * cv.height;
  return [Math.max(0, Math.min(cv.width - w, cx - w / 2)), Math.max(0, Math.min(cv.height - h, cy - h / 2)), w, h];
}

// Monta uma tira. opt:
//  quadros: quantos quadros entram na imagem (padrão 8)
//  cada: passos de simulação entre um quadro e outro (padrão 3)
//  antes(m): monta a situação (chamado uma vez)
//  entrada(i, m): entrada do passo i (objeto parcial; vira inp(...))
//  cam: 'jogo' | 'perto' | 'cheio' (quadro inteiro da câmera de jogo)
//  alvo(m): ponto que a câmera/recorte segue (padrão: jogador controlado)
//  zoom: tamanho do recorte na câmera de jogo, em px do canvas (padrão 560x315)
//  medida(m, i): texto escrito embaixo de cada quadro
//  colunas: padrão 4
// Devolve { nome, canvas, log } (log: linhas de medida por passo).
export function tira(nome, opt = {}) {
  const g = G();
  const N = opt.quadros ?? 8, K = opt.cada ?? 3, cols = opt.colunas ?? 4;
  if (!opt.semGarantir) garante();
  if (opt.antes) opt.antes(g.match);
  const alvo = opt.alvo || ((m) => m.controlled || m.ball);
  const modo = opt.cam || 'jogo';
  const prep = camera(modo === 'cheio' ? 'jogo' : modo, alvo, opt.camOpt || {});
  const cv = g.renderer.domElement;
  const [zw, zh] = opt.zoom || [560, 315];
  const tw = 480, th = 270, lab = 34;
  const rows = Math.ceil(N / cols);
  const sheet = document.createElement('canvas');
  sheet.width = cols * tw; sheet.height = rows * (th + lab) + 30;
  const c2 = sheet.getContext('2d');
  c2.fillStyle = '#111'; c2.fillRect(0, 0, sheet.width, sheet.height);
  c2.fillStyle = '#fff'; c2.font = 'bold 18px sans-serif';
  c2.fillText(nome + '  ·  ' + new Date().toLocaleTimeString() + '  ·  ' + K + ' passos (' + Math.round(K * 1000 / 60) + ' ms) entre quadros', 8, 21);
  const log = [];
  let i = 0, alive = true;
  for (let f = 0; f < N; f++) {
    for (let k = 0; k < (f === 0 ? 1 : K); k++) {
      const o = opt.entrada ? opt.entrada(i, g.match) : {};
      if (g.state === 'play') alive = g.tick(inp(o)) && alive; else alive = false;
      prep();
      g.renderFrame(DT);
      if (opt.porPasso) log.push(opt.porPasso(g.match, i));
      i++;
    }
    const m = g.match, a = alvo(m);
    const src = modo === 'jogo' && a ? recorte(a.x, a.z, zw, zh) : [0, 0, cv.width, cv.height];
    const col = f % cols, row = Math.floor(f / cols);
    const X = col * tw, Y = 30 + row * (th + lab);
    c2.drawImage(cv, src[0], src[1], src[2], src[3], X, Y, tw, th);
    c2.fillStyle = '#000'; c2.fillRect(X, Y + th, tw, lab);
    c2.fillStyle = '#ffe14a'; c2.font = '15px monospace';
    const txt = '#' + f + ' t' + i + ' ' + (opt.medida ? opt.medida(m, i) : '');
    c2.fillText(txt.slice(0, 60), X + 4, Y + th + 15);
    if (txt.length > 60) c2.fillText(txt.slice(60, 120), X + 4, Y + th + 31);
    c2.strokeStyle = '#333'; c2.strokeRect(X, Y, tw, th);
  }
  g.cam.override = null;
  return { nome, canvas: sheet, log, alive };
}

// Grava a tira em docs/capturas/<nome>.jpg pelo servidor local de gravação.
export async function salva(r, q = 0.82) {
  const blob = await new Promise((ok) => r.canvas.toBlob(ok, 'image/jpeg', q));
  try {
    const res = await fetch('http://127.0.0.1:5199/save?name=' + r.nome + '.jpg', { method: 'POST', body: blob });
    return res.ok ? 'docs/capturas/' + r.nome + '.jpg' : 'erro ' + res.status;
  } catch (e) { return 'sem servidor de gravação: ' + e.message; }
}

// Grava texto (log de medidas) em docs/capturas/<nome>.txt.
export async function salvaTexto(nome, texto) {
  try {
    const res = await fetch('http://127.0.0.1:5199/save?name=' + nome + '.txt', { method: 'POST', body: texto });
    return res.ok ? 'docs/capturas/' + nome + '.txt' : 'erro ' + res.status;
  } catch (e) { return 'sem servidor: ' + e.message; }
}

// Medidas prontas.
export const med = {
  // distância da bola ao pé mais próximo (desenho) e ao centro do jogador (simulação)
  pe(m) {
    const p = m.controlled, v = G().playerViews[p.id], b = m.ball;
    const pb = peBola(v);
    return `pé ${pb.dh.toFixed(2)} corpo ${Math.hypot(b.x - p.x, b.z - p.z).toFixed(2)} v${p.speed.toFixed(1)} ${m.owner === p ? 'posse' : m.owner ? 'perdeu' : 'solta'}`;
  },
  bola(m) {
    const b = m.ball;
    return `bola ${b.x.toFixed(1)},${b.y.toFixed(2)},${b.z.toFixed(1)} v${Math.hypot(b.vx, b.vy, b.vz).toFixed(1)} ${m.owner ? 'dono ' + m.owner.id : 'solta'}`;
  },
};
