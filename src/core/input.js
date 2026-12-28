// Teclado + controles (Gamepad API). sample() é chamado uma vez por tick de
// simulação e devolve os "apertos" acumulados desde a última chamada.
//
// Modelo: cada fonte (teclado, controle ativo) diz quais AÇÕES estão seguradas.
// O estado lógico de cada ação é o OU das fontes. Bordas ficam "travadas" até o
// próximo sample(): apertar vale quando uma fonte aperta; soltar vale quando o
// estado lógico cai. Assim um toque rápido entre dois ticks não se perde, vários
// sample() no mesmo quadro não repetem a borda, e trocar/desconectar o controle
// gera "soltou" em vez de deixar botão preso.
//
// O que é garantido x melhor esforço:
// - mapping === 'standard' (W3C): ordem de botões e eixos definida por POSIÇÃO
//   física (0 = botão de baixo, 1 = direita, 2 = esquerda, 3 = cima...). Isso
//   é garantido pela especificação; Chrome, Edge, Firefox e Safari recentes
//   entregam Xbox, DualShock 4, DualSense e Switch Pro assim na maioria dos casos.
// - mapping '' (sem padrão): a ordem depende de navegador, sistema e driver.
//   Os perfis abaixo (Sony por vendor/product, Xbox no Linux) e o perfil
//   genérico são MELHOR ESFORÇO, montados a partir de layouts conhecidos e não
//   testados em hardware. O direcional como eixo "hat" é detectado pelo valor
//   fora de [-1, 1] em repouso (convenção usada por Chrome e Firefox).
// - Rótulos na legenda (Xbox / PlayStation / Nintendo) saem do vendor do id ou
//   do nome; o padrão para controles desconhecidos é o rótulo Xbox.

const KEYS = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  pass: ['KeyJ', 'KeyX'], shoot: ['KeyK', 'Space'], lob: ['KeyL', 'KeyC'], through: ['KeyI', 'KeyV'],
  skill: ['KeyU', 'KeyQ'], close: ['KeyH', 'KeyE'],
  start: ['Enter'],
  pause: ['Escape'], // pausa (Start/Enter também pausam durante o jogo)
  // Modificadores de chute, segurados junto com o chute.
  chip: ['KeyP'], finesse: ['KeyO'],
  moral: ['KeyF'], // bola quente, nas quadras (sim/rua.js)
  // Menus: Enter confirma (além de ser o Start); Backspace volta (Esc já volta pela pausa).
  ok: ['Enter', 'NumpadEnter'], back: ['Backspace'],
  // Só dos menus: botões da esquerda e de cima, abas, página e chegar perto do boneco.
  menuWest: ['KeyF'], menuNorth: ['KeyR'], tabPrev: ['KeyQ'], tabNext: ['KeyE', 'Tab'], pagePrev: ['PageUp'], pageNext: ['PageDown'],
  menuZoom: ['KeyT'],
};
const SPIN_KEYS = [['KeyZ'], ['KeyX']]; // girar o boneco da vitrine no teclado
const MOVE_KEYS = new Set([...KEYS.left, ...KEYS.right, ...KEYS.up, ...KEYS.down]);

// Comando de companheiro no TOQUE (LB / P: corrida em profundidade; RB / O:
// vem buscar). Vale quando o botão é apertado e solto em até CUE_TAP s sem
// nenhum outro botão de jogo (passe, chute, lançamento, profundidade, drible)
// nem empurrão do analógico direito no meio: segurado junto com outro botão,
// LB e RB continuam sendo os modificadores de sempre (cavadinha, colocado,
// passe forte, dribles) e LB continua trocando de jogador sem a bola.
const CUE_TAP = 0.3;
const CUE_SPOIL = ['pass', 'shoot', 'lob', 'through', 'skill'];

// Ações lógicas. 'switch' existe só no controle (LB); no teclado L faz as duas coisas.
// 'ok' e 'back' só servem aos menus: no controle são o botão de baixo e o da direita.
const ACTIONS = ['pass', 'shoot', 'lob', 'through', 'skill', 'close', 'sprint', 'start', 'switch', 'pause', 'chip', 'finesse', 'moral', 'ok', 'back',
  'menuWest', 'menuNorth', 'tabPrev', 'tabNext', 'pagePrev', 'pageNext', 'menuZoom'];
// Uma tecla pode servir a mais de uma ação (Enter é Start no jogo e confirma no menu).
const KEY_ACTION = {};
for (const a of ACTIONS) for (const c of KEYS[a] || []) (KEY_ACTION[c] = KEY_ACTION[c] || []).push(a);

const NAV_DELAY = 0.38; // segurar a direção no menu: primeira repetição...
const NAV_RATE = 0.11;  // ...as seguintes (segundos)...
const NAV_FAST = 0.05;  // ...e depois de NAV_WARM delas, para atravessar listas longas
const NAV_WARM = 9;
// Direção de um conjunto de teclas. Dois lados opostos ao mesmo tempo (quem vira depressa aperta
// um antes de soltar o outro): vale o último. Anulando, a virada passava por um instante parado.
function rumoDasTeclas(codes) {
  let x = 0, z = 0;
  for (const c of codes) {
    if (KEYS.right.includes(c)) x = 1; else if (KEYS.left.includes(c)) x = -1;
    else if (KEYS.down.includes(c)) z = 1; else if (KEYS.up.includes(c)) z = -1;
  }
  return x && z ? [x * Math.SQRT1_2, z * Math.SQRT1_2] : [x, z]; // diagonal com módulo 1
}

// Direção de menu dominante de um vetor (só um eixo, para não andar na diagonal).
const navDir = (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 0.42 ? 0
  : Math.abs(x) > Math.abs(z) ? (x > 0 ? 2 : -2) : (z > 0 ? 1 : -1));

// Teclado sem segundo analógico: com U (drible) segurado, as direções apertadas a partir daí
// são o analógico direito (aimX/aimZ), e as que já estavam continuam levando o jogador. Soltou
// todas essas: ele mantém o último rumo por no máximo isto (s).
const KB_AIM_HOLD = 0.5;
const KB_JUNTO = 0.12; // direção apertada quase junto com U (até tanto antes dele) já é do drible (s)
const KB_SOLTA = 0.035; // na diagonal, um dedo sai um pouco antes do outro: espera isto antes de virar (s)

const DEAD_IN = 0.16;  // zona morta radial interna (absorve folga/drift do analógico)
const DEAD_OUT = 0.05; // zona externa: muitos analógicos não chegam a 1.0 exato
const DEAD_VOL = 0.1;  // zona morta do volante (analógico só na horizontal), mais fina que a de andar
const TRIG_ON = 0.35;  // gatilho analógico conta como apertado a partir daqui...
const TRIG_OFF = 0.25; // ...e só solta abaixo disto (histerese evita "tremer")

// Perfis: qual índice cada controle físico usa. Nomes por posição:
// south/east/west/north = botões frontais de baixo/direita/esquerda/cima.
// Gatilho: { b: botão } e/ou { a: eixo de -1 (solto) a 1 (fundo) }.
const PROFILES = {
  // Garantido pela especificação W3C.
  standard: {
    south: 0, east: 1, west: 2, north: 3, l1: 4, r1: 5, l2: { b: 6 }, r2: { b: 7 }, r3: 11,
    select: 8, start: 9, dpadButtons: [12, 13, 14, 15], lx: 0, ly: 1, rx: 2, ry: 3,
  },
  // DualShock 4 / DualSense em HID cru (Windows/macOS sem remapeamento). Melhor esforço.
  psHid: {
    south: 1, east: 2, west: 0, north: 3, l1: 4, r1: 5, l2: { a: 3, b: 6 }, r2: { a: 4, b: 7 }, r3: 11,
    select: 8, start: 9, hat: 9, lx: 0, ly: 1, rx: 2, ry: 5,
  },
  // DualShock 4 / DualSense no Linux (evdev, hid-playstation/hid-sony). Melhor esforço.
  psEvdev: {
    south: 0, east: 1, north: 2, west: 3, l1: 4, r1: 5, l2: { a: 2, b: 6 }, r2: { a: 5, b: 7 }, r3: 12,
    select: 8, start: 9, dpadAxes: [6, 7], lx: 0, ly: 1, rx: 3, ry: 4,
  },
  // Xbox no Linux (xpad) sem remapeamento. Melhor esforço.
  xboxEvdev: {
    south: 0, east: 1, west: 2, north: 3, l1: 4, r1: 5, l2: { a: 2 }, r2: { a: 5 }, r3: 10,
    select: 6, start: 7, dpadAxes: [6, 7], lx: 0, ly: 1, rx: 3, ry: 4,
  },
  // Fallback para o resto: ordem mais comum em DirectInput (inclui Switch Pro cru).
  generic: {
    south: 0, east: 1, west: 2, north: 3, l1: 4, r1: 5, l2: { b: 6 }, r2: { b: 7 }, r3: 11,
    select: 8, start: 9, dpadButtons: [12, 13, 14, 15], hatAuto: true, lx: 0, ly: 1, rx: 2, ry: 3,
  },
};
// Botão físico → ação do jogo (igual para todos os perfis). Um botão pode
// servir a duas ações: LB troca de jogador (borda) e é a cavadinha (segurado).
// RB é só o chute colocado: dribles no controle ficam no analógico direito,
// senão segurar RB para chutar dispararia uma pedalada antes.
const BIND = {
  pass: 'south', shoot: 'east', lob: 'west', through: 'north',
  switch: 'l1', chip: 'l1', finesse: 'r1', moral: 'r3', start: 'start', pause: 'select',
  ok: 'south', back: 'east',
  menuWest: 'west', menuNorth: 'north', tabPrev: 'l1', tabNext: 'r1', menuZoom: 'r3',
};
// Teclas que só o navegador ou o sistema usam: não contam como "qualquer botão".
const NOT_ANY = /^(F\d+|Tab|Alt|Control|Meta|Shift|CapsLock|NumLock|PrintScreen|AudioVolume|Media)/;
// Campo de texto do navegador em uso: as letras são dele, não do jogo.
const typing = (e) => e.target && e.target.tagName === 'INPUT' && e.target.type === 'text' && !['Enter', 'NumpadEnter', 'Escape'].includes(e.code);

const SONY_PADS = new Set(['05c4', '09cc', '0ba0', '0ce6', '0df2']); // DS4 v1/v2/dongle, DualSense, Edge
const IS_LINUX = typeof navigator !== 'undefined' && /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);

// Chrome: "Nome (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)"; Firefox: "54c-ce6-Nome".
function parseId(id) {
  const m = /vendor:\s*([0-9a-f]{1,4})\s*product:\s*([0-9a-f]{1,4})/i.exec(id) || /^([0-9a-f]{1,4})-([0-9a-f]{1,4})-/i.exec(id);
  const vendor = m ? m[1].toLowerCase().padStart(4, '0') : '';
  const product = m ? m[2].toLowerCase().padStart(4, '0') : '';
  const name = id.replace(/\s*\([^()]*(vendor|standard gamepad|xinput)[^()]*\)\s*$/i, '')
    .replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '').trim() || 'Controle';
  return { vendor, product, name };
}

function familyOf(id, vendor) {
  const s = id.toLowerCase();
  if (vendor === '045e' || /xbox|xinput/.test(s)) return 'xbox';
  if (vendor === '054c' || /dualsense|dualshock|playstation|^wireless controller/.test(s)) return 'ps';
  if (vendor === '057e' || /nintendo|pro controller|joy-?con/.test(s)) return 'nintendo';
  return 'xbox'; // desconhecido: rótulos Xbox são a convenção mais comum em PC
}

function profileOf(gp, vendor, product) {
  if (gp.mapping === 'standard') return { profile: PROFILES.standard, guessed: false };
  if (vendor === '054c' && SONY_PADS.has(product)) return { profile: IS_LINUX ? PROFILES.psEvdev : PROFILES.psHid, guessed: true };
  if (vendor === '045e' && IS_LINUX) return { profile: PROFILES.xboxEvdev, guessed: true };
  return { profile: PROFILES.generic, guessed: true };
}

// Descarta dispositivos HID que não parecem controle (fones, pedais, teclados especiais).
const usable = (gp) => gp.buttons && gp.axes && (gp.mapping === 'standard' || (gp.buttons.length >= 4 && gp.axes.length >= 2));

// Zona morta radial com reescala: o módulo vai de 0 a 1 continuamente a partir
// da borda da zona morta, e a direção é preservada (diagonal não passa de 1).
export function radial(x, y) {
  const m = Math.hypot(x, y);
  if (!(m > DEAD_IN)) return [0, 0]; // também pega NaN
  const s = Math.min(1, (m - DEAD_IN) / (1 - DEAD_IN - DEAD_OUT));
  return [(x / m) * s, (y / m) * s];
}

// Analógico de andar: a mesma direção, com a força nascendo macia na borda da zona
// morta (sem degrau nem quina) e chegando ao pique cheio no fim do curso. No meio
// dele cabe o andar e o trote.
const MOVE_POW = 1.45;
export function stick(x, y) {
  const [a, b] = radial(x, y), m = Math.hypot(a, b), k = m > 0 ? m ** (MOVE_POW - 1) : 0;
  return [a * k, b * k];
}

// Hat: valor = -1 + 2·dir/7 (dir 0 = cima, sentido horário); fora de [-1, 1] = solto.
const HAT_DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
function hat(v) {
  if (!(Math.abs(v) <= 1.05)) return [0, 0];
  return HAT_DIRS[Math.round((v + 1) * 3.5) & 7];
}

const blank = () => Object.fromEntries(ACTIONS.map((a) => [a, false]));

export class Input {
  constructor(target = window) {
    this.keys = new Set();   // teclas físicas seguradas
    this.kb = blank();       // ações seguradas pelo teclado
    this.pad = blank();      // ações seguradas pelo controle ativo
    this.held = blank();     // OU lógico das fontes
    this.pressed = blank();  // bordas travadas até o próximo sample()
    this.released = blank();
    this.padMove = [0, 0];
    this.padAim = [0, 0];   // analógico direito do controle ativo, a cada leitura
    this.padDrive = [0, 0, 0]; // volante, acelerador e freio do controle ativo
    this.flick = null;
    // Teclado: quando cada tecla foi apertada; os últimos rumos sem U (o mais antigo é o de antes de ele
    // apertar o drible); com U, as direções que ainda levam o jogador, até quando e o analógico direito.
    this.keyAt = {}; this.kbRumos = []; this.kbLeva = new Set(); this.kbLevaT = 0; this.kbAimWas = false;
    this.kbAim = [0, 0]; this.kbVira = 0;
    this.pads = new Map();  // gamepad.index → registro
    this.active = null;      // registro do controle que recebeu a última entrada
    this.preferIndex = -1;   // controle recém-conectado (o clique que o acordou é entrada)
    this.clock = 0;
    this.device = 'keyboard'; // 'keyboard' | 'pad' — última entrada, para a legenda
    this.onDeviceChange = null;
    this.lastInfo = '';
    this.vibrate = true;     // opção "Vibração do controle"
    this.buzz = { until: 0, amp: 0 }; // vibração em curso
    // Navegação de menu: toque travado até o sample() (some entre quadros lentos se
    // dependesse só da tecla segurada) e repetição ao segurar.
    this.navTap = 0; this.navHeld = 0; this.navNext = 0; this.navCount = 0;
    this.anyEdge = false; // qualquer tecla ou botão desde o último sample()
    // Toque de LB / RB em curso: { t0, spoiled } por ação (chip = LB, finesse = RB).
    this.cueTap = { chip: null, finesse: null };

    target.addEventListener('keydown', (e) => {
      if (typing(e)) return;
      // Tab também: com o foco do navegador num botão, Enter clicaria duas vezes.
      if (e.code.startsWith('Arrow') || e.code.startsWith('Page') || e.code === 'Space' || e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      if (!NOT_ANY.test(e.code)) this.anyEdge = true;
      const acts = KEY_ACTION[e.code];
      if (!acts && !MOVE_KEYS.has(e.code) && e.code !== 'KeyZ') return; // teclas que o jogo não usa não mudam a legenda
      this.keys.add(e.code); this.keyAt[e.code] = performance.now() / 1000;
      if (acts) for (const a of acts) this.pressed[a] = true;
      if (e.code === 'Tab' && e.shiftKey) { this.pressed.tabNext = false; this.pressed.tabPrev = true; }
      if (MOVE_KEYS.has(e.code)) {
        const k = e.code;
        this.navTap = KEYS.up.includes(k) ? -1 : KEYS.down.includes(k) ? 1 : KEYS.left.includes(k) ? -2 : 2;
      }
      this.refreshKeys();
      this.setDevice('keyboard');
    });
    target.addEventListener('keyup', (e) => { if (this.keys.delete(e.code)) this.refreshKeys(); });
    // Perdeu o foco: o keyup não chega, então solta tudo (gera "soltou" do chute).
    target.addEventListener('blur', () => { this.keys.clear(); this.refreshKeys(); });

    // Eventos de controle são sempre na janela.
    if (typeof window !== 'undefined') {
      window.addEventListener('gamepadconnected', (e) => { this.preferIndex = e.gamepad.index; this.poll(); });
      window.addEventListener('gamepaddisconnected', (e) => {
        const rec = this.pads.get(e.gamepad.index);
        if (rec && rec.id === e.gamepad.id) this.drop(rec);
        this.poll();
      });
    }
  }

  refreshKeys() {
    for (const a of ACTIONS) this.kb[a] = !!KEYS[a] && KEYS[a].some((c) => this.keys.has(c));
    this.combine();
  }

  // Recalcula o estado lógico e trava "soltou" quando nenhuma fonte segura mais.
  combine() {
    for (const a of ACTIONS) {
      const h = this.kb[a] || this.pad[a];
      if (this.held[a] && !h) this.released[a] = true;
      this.held[a] = h;
    }
  }

  drop(rec) {
    this.pads.delete(rec.index);
    if (this.active === rec) {
      // Passa para o controle restante com entrada mais recente (ou nenhum).
      let best = null;
      for (const r of this.pads.values()) if (!best || r.lastInput > best.lastInput) best = r;
      this.active = best;
      if (!best) this.setDevice('keyboard');
    }
  }

  // Lê o estado bruto de um controle, já traduzido para ações e movimento.
  read(gp, rec) {
    const P = rec.profile, B = gp.buttons, X = gp.axes;
    const btn = (i) => {
      const b = i == null ? null : B[i];
      if (!b) return false;
      if (typeof b === 'number') return b > 0.5; // implementações antigas
      return b.pressed || b.value >= 0.5;
    };
    const trigger = (spec, key) => {
      let v = null;
      if (spec.a != null && spec.a < X.length) {
        const raw = X[spec.a];
        // Alguns drivers mostram 0 até o gatilho ser tocado, o que daria 0.5:
        // só confia no eixo depois de ver um valor diferente de 0.
        if (raw !== 0 && Number.isFinite(raw)) rec.armed.add(spec.a);
        if (rec.armed.has(spec.a)) v = (raw + 1) / 2;
      }
      if (v === null && spec.b != null && B[spec.b]) {
        const b = B[spec.b];
        v = typeof b === 'number' ? b : (typeof b.value === 'number' ? b.value : 0);
        if (!(v > 0) && b.pressed) v = 1; // controle que só informa pressed
      }
      rec.forca[key] = Math.max(0, Math.min(1, ((v || 0) - 0.06) / 0.88));
      const on = rec.trig[key] ? v > TRIG_OFF : v >= TRIG_ON;
      rec.trig[key] = !!on;
      return !!on;
    };

    const st = {};
    for (const a in BIND) st[a] = btn(P[BIND[a]]);
    st.close = trigger(P.l2, 'l2');
    st.sprint = trigger(P.r2, 'r2');
    st.pagePrev = st.close; st.pageNext = st.sprint;
    // Volante e pedais, para o que se dirige: a força do gatilho e o analógico só na horizontal.
    const lx = X[P.lx] || 0, vira = Math.min(1, Math.max(0, Math.abs(lx) - DEAD_VOL) / (0.94 - DEAD_VOL)) ** 1.3;
    st.steer = vira ? Math.sign(lx) * vira : 0; st.gas = rec.forca.r2; st.brake = rec.forca.l2;

    let [mx, mz] = stick(X[P.lx] || 0, X[P.ly] || 0);
    if (!mx && !mz) {
      // Direcional digital: botões, eixo hat ou par de eixos, conforme o perfil.
      let dx = 0, dz = 0;
      if (P.dpadButtons && B.length > P.dpadButtons[3]) {
        const [u, d, l, r] = P.dpadButtons;
        dx = (btn(r) ? 1 : 0) - (btn(l) ? 1 : 0);
        dz = (btn(d) ? 1 : 0) - (btn(u) ? 1 : 0);
      }
      if (P.hatAuto && rec.hatAxis < 0) {
        for (let i = 2; i < X.length; i++) if (Math.abs(X[i]) > 1.05 && Math.abs(X[i]) < 4) { rec.hatAxis = i; break; }
      }
      const h = P.hat != null ? P.hat : rec.hatAxis;
      if (!dx && !dz && h >= 0 && h < X.length) [dx, dz] = hat(X[h]);
      if (!dx && !dz && P.dpadAxes && X.length > P.dpadAxes[1]) {
        dx = Math.round(X[P.dpadAxes[0]] || 0);
        dz = Math.round(X[P.dpadAxes[1]] || 0);
      }
      if (dx) st.steer = Math.sign(dx);
      const len = Math.hypot(dx, dz);
      if (len) { mx = dx / len; mz = dz / len; } // diagonal com módulo 1
    }
    st.mx = mx; st.mz = mz;
    // Analógico direito: dribles. Um eixo de gatilho em repouso (-1) confundido
    // com o analógico daria um drible fantasma, então o perfil precisa ter os dois eixos.
    const [sx, sz] = P.rx != null && X.length > Math.max(P.rx, P.ry) ? radial(X[P.rx] || 0, X[P.ry] || 0) : [0, 0];
    st.sx = sx; st.sz = sz;
    return st;
  }

  // Lê todos os controles. Pode ser chamado a cada quadro e a cada tick; as bordas
  // ficam guardadas até o sample(), então chamar mais vezes só ajuda.
  poll() {
    let list = [];
    try { list = navigator.getGamepads ? navigator.getGamepads() : []; } catch { list = []; }
    const seen = new Set();
    let preferred = null, byInput = null, byFresh = null;
    for (const gp of list || []) {
      if (!gp || gp.connected === false || !usable(gp)) continue;
      seen.add(gp.index);
      let rec = this.pads.get(gp.index);
      const fresh = !rec || rec.id !== gp.id;
      if (fresh) {
        if (rec) this.drop(rec); // outro controle reaproveitou o índice
        const { vendor, product, name } = parseId(gp.id);
        const { profile, guessed } = profileOf(gp, vendor, product);
        rec = {
          index: gp.index, id: gp.id, name, family: familyOf(gp.id, vendor), profile, guessed,
          prev: null, cur: null, edges: [], mask: null, moveMask: false,
          trig: { l2: false, r2: false }, forca: { l2: 0, r2: 0 }, armed: new Set(), hatAxis: -1, lastInput: 0,
          flickArmed: false, flick: null, // analógico direito: só dispara depois de voltar ao centro
        };
        this.pads.set(gp.index, rec);
      }
      const st = this.read(gp, rec);
      if (fresh) {
        // O que já está apertado ao aparecer (inclusive o botão que "acordou" o
        // controle, ou um eixo torto em repouso) fica ignorado até ser solto.
        rec.mask = new Set(ACTIONS.filter((a) => st[a]));
        rec.moveMask = !!(st.mx || st.mz);
        rec.prev = blank(); rec.prev.mx = 0; rec.prev.mz = 0;
        if (!this.active && !byFresh) byFresh = rec;
      }
      for (const a of rec.mask) { if (st[a]) st[a] = false; else rec.mask.delete(a); }
      if (rec.moveMask) { if (st.mx || st.mz) st.mx = st.mz = st.steer = 0; else rec.moveMask = false; }

      rec.edges = ACTIONS.filter((a) => st[a] && !rec.prev[a]);
      const startedMoving = !!(st.mx || st.mz) && !(rec.prev.mx || rec.prev.mz);
      // "Flick" do analógico direito: uma borda por empurrão, com a direção dele.
      const sm = Math.hypot(st.sx, st.sz);
      if (sm < 0.3) rec.flickArmed = true;
      else if (sm > 0.6 && rec.flickArmed) { rec.flickArmed = false; rec.flick = [st.sx / sm, st.sz / sm]; }
      if (rec.edges.length || startedMoving || rec.flick) {
        rec.lastInput = ++this.clock;
        rec.hadInput = true;
        // Vários controles com entrada na mesma leitura: o ativo continua.
        if (rec === this.active || !byInput) byInput = rec;
      }
      if (this.preferIndex === gp.index) { preferred = rec; rec.hadInput = true; this.preferIndex = -1; }
      // Direcional/analógico no menu: a borda de direção nova fica travada como toque.
      const nd = navDir(st.mx, st.mz);
      if (nd && nd !== rec.navDir && rec === (this.active || rec)) this.navTap = nd;
      rec.navDir = nd;
      rec.cur = st;
      rec.prev = st;
    }
    for (const rec of [...this.pads.values()]) if (!seen.has(rec.index)) this.drop(rec);

    const winner = preferred || byInput || byFresh;
    if (winner && this.pads.has(winner.index)) this.active = winner;
    const act = this.active;
    if (act && act.hadInput) this.setDevice('pad');
    for (const r of this.pads.values()) r.hadInput = false;

    if (act && act.cur) {
      for (const a of ACTIONS) this.pad[a] = !!act.cur[a]; // ação sem botão no controle (ex.: drible) = false
      for (const a of act.edges) { this.pressed[a] = true; this.anyEdge = true; }
      this.padMove = [act.cur.mx, act.cur.mz];
      this.padAim = [act.cur.sx, act.cur.sz];
      this.padDrive = [act.cur.steer, act.cur.gas, act.cur.brake];
      if (act.flick) this.flick = act.flick;
    } else {
      for (const a of ACTIONS) this.pad[a] = false;
      this.padMove = [0, 0];
      this.padAim = [0, 0];
      this.padDrive = [0, 0, 0];
    }
    for (const r of this.pads.values()) { r.edges = []; r.flick = null; } // borda já entregue (ou de controle inativo)
    this.combine();
    this.emitInfo();
  }

  sample() {
    this.poll();
    const k = this.keys;
    const has = (codes) => codes.some((c) => k.has(c));
    let [moveX, moveZ] = rumoDasTeclas(k);
    const kx = Math.sign(moveX), kz = Math.sign(moveZ);
    const now = performance.now() / 1000;
    let aimX = 0, aimZ = 0;
    if (this.kb.skill) [moveX, moveZ, aimX, aimZ] = this.teclasDoDrible(now);
    else { this.kbRumos.push([moveX, moveZ]); if (this.kbRumos.length > 8) this.kbRumos.shift(); }
    this.kbAimWas = this.kb.skill;
    const [px, pz] = this.padMove;
    if (px || pz) { moveX = px; moveZ = pz; } // controle tem prioridade quando está sendo usado
    const [sx, sz] = this.padAim;
    if (sx || sz) { aimX = sx; aimZ = sz; }

    const p = this.pressed, h = this.held, r = this.released, [volante, gas, freio] = this.padDrive;
    // Toque de LB / RB (CUE_TAP): sai na soltura, se nada estragou no meio.
    const busy = CUE_SPOIL.some((a) => p[a] || h[a]) || !!this.flick || Math.hypot(aimX, aimZ) > 0.5;
    const cue = { chip: false, finesse: false };
    for (const a of ['chip', 'finesse']) {
      if (p[a]) this.cueTap[a] = { t0: now, spoiled: false };
      const s = this.cueTap[a];
      if (!s) continue;
      if (busy) s.spoiled = true;
      if (!h[a]) { cue[a] = !s.spoiled && now - s.t0 <= CUE_TAP; this.cueTap[a] = null; }
    }
    const out = {
      moveX, moveZ,
      sprint: h.sprint,
      passPressed: p.pass,
      // LB (trocar jogador) continua entrando como lobPressed, como antes; com a
      // bola isso faz lançamento. switchPressed permite à simulação separar.
      lobPressed: p.lob || p.switch,
      throughPressed: p.through,
      // Botões de passe segurados (campos novos): a força do passe, da
      // profundidade e do lançamento vem do tempo segurado. Toque que começa e
      // termina entre duas leituras chega como apertado e já solto (passe curto).
      passHeld: h.pass, throughHeld: h.through, lobHeld: h.lob,
      shootHeld: h.shoot,
      shootPressed: p.shoot,
      shootReleased: r.shoot,
      skillPressed: p.skill,
      closeHeld: h.close,
      startPressed: p.start,
      switchPressed: p.switch,
      moralPressed: p.moral,
      pausePressed: p.pause, // Esc ou Select/View/Share: abre e fecha a pausa
      chipHeld: h.chip,       // cavadinha: P / LB segurado junto com o chute
      finesseHeld: h.finesse, // chute colocado: O / RB segurado junto com o chute
      // Drible no analógico direito: direção do empurrão, só no tick em que ele acontece.
      flickX: this.flick ? this.flick[0] : 0,
      flickZ: this.flick ? this.flick[1] : 0,
      // Dribles (campos novos): vetor do analógico direito a cada leitura (no
      // teclado, as direções apertadas com U segurado) e U segurado. A simulação lê
      // o desenho dele (sim/comandos.js): toque, toque segurado, giro. Modificadores:
      // closeHeld (LT/H), finesseHeld (RB/O), chipHeld (LB/P), moralPressed (R3/F).
      aimX, aimZ,
      skillHeld: h.skill,
      // Comandos de companheiro (campos novos), só no toque e só no tick da
      // soltura: LB / P pede a corrida em profundidade, RB / O chama para vir
      // buscar. A simulação só atende com a bola no pé e sem chute carregando.
      cueRun: cue.chip, cueShort: cue.finesse,
      // Dirigindo (programas da cidade): volante de -1 a 1, pedais de 0 a 1 e olhar para trás.
      // No controle, A e X valem pedal inteiro; no teclado, WASD ou setas, com Espaço no freio.
      steer: volante || kx,
      gas: Math.max(gas, this.pad.pass || kz < 0 ? 1 : 0), brake: Math.max(freio, this.pad.lob || kz > 0 || k.has('Space') ? 1 : 0),
      lookBack: this.pad.shoot || k.has('KeyC') || k.has('KeyL'),
      // Só para menus (campos novos; os de cima não mudam): direção com repetição
      // (-1/0/1 em cada eixo, um por vez), confirmar e voltar.
      navX: 0, navZ: 0,
      okPressed: p.ok,
      backPressed: p.back || p.pause,
      // Botões da esquerda e de cima, abas (-1/1), página (-1/1), analógico direito
      // (ou Z/X) para girar o boneco e rolar, e se algo foi apertado.
      westPressed: p.menuWest, northPressed: p.menuNorth, zoomPressed: p.menuZoom,
      tabDir: (p.tabNext ? 1 : 0) - (p.tabPrev ? 1 : 0),
      pageDir: (p.pageNext ? 1 : 0) - (p.pagePrev ? 1 : 0),
      spinX: sx || (has(SPIN_KEYS[1]) ? 0.7 : 0) - (has(SPIN_KEYS[0]) ? 0.7 : 0), spinZ: sz,
      anyPressed: this.anyEdge,
    };
    this.anyEdge = false;
    const held = navDir(moveX, moveZ);
    let nav = 0;
    if (this.navTap) { nav = this.navTap; this.navNext = now + NAV_DELAY; this.navCount = 0; }
    else if (held && held === this.navHeld && now >= this.navNext) { nav = held; this.navNext = now + (++this.navCount > NAV_WARM ? NAV_FAST : NAV_RATE); }
    else if (held !== this.navHeld) this.navNext = now + NAV_DELAY;
    this.navHeld = held;
    this.navTap = 0;
    if (nav === 2 || nav === -2) out.navX = nav / 2; else out.navZ = nav;
    this.flick = null;
    for (const a of ACTIONS) { p[a] = false; r[a] = false; }
    return out;
  }

  // Teclado com U segurado: [anda x, anda z, analógico direito x, z]. (U sozinho, sem direção nova, é o drible
  // para a frente: quem decide é a simulação, sim/comandos.js.)
  teclasDoDrible(now) {
    const k = this.keys, L = this.kbLeva;
    if (!this.kbAimWas) {
      L.clear(); this.kbAim = [0, 0]; this.kbVira = 0; this.kbLevaT = now;
      for (const c of k) if (MOVE_KEYS.has(c) && now - (this.keyAt[c] || 0) > KB_JUNTO) L.add(c);
    }
    for (const c of L) if (!k.has(c)) { L.delete(c); this.kbRumos = [rumoDasTeclas([...L, c])]; this.kbLevaT = now; }
    const novas = [...k].filter((c) => MOVE_KEYS.has(c) && !L.has(c)), [x, z] = rumoDasTeclas(novas), [ax, az] = this.kbAim;
    // (Saiu da diagonal para um dos lados dela porque um dedo soltou.)
    if (ax && az && !x !== !z && x * ax + z * az > 0) this.kbVira = this.kbVira || now; else this.kbVira = 0;
    if (!this.kbVira || now - this.kbVira >= KB_SOLTA) { this.kbAim = [x, z]; this.kbVira = 0; }
    const anda = L.size ? rumoDasTeclas(L) : now - this.kbLevaT < KB_AIM_HOLD && this.kbRumos[0] ? this.kbRumos[0] : [0, 0];
    return [...anda, ...this.kbAim];
  }

  setDevice(kind) {
    if (this.device === kind) return;
    this.device = kind;
    this.emitInfo();
  }

  // Resumo para a legenda/indicador: dispositivo da última entrada e controle conectado.
  deviceInfo() {
    const a = this.active;
    return {
      kind: this.device === 'pad' && a ? 'pad' : 'keyboard',
      family: a ? a.family : null,
      name: a ? a.name : null,
      guessed: a ? a.guessed : false,
      pads: this.pads.size,
    };
  }

  emitInfo() {
    const info = this.deviceInfo();
    const key = JSON.stringify(info);
    if (key === this.lastInfo) return;
    this.lastInfo = key;
    if (this.onDeviceChange) this.onDeviceChange(info);
  }

  // Vibração curta no controle ativo, só se ele é o dispositivo em uso.
  // Uma nova corta a anterior: a mais fraca espera a mais forte acabar (a freada não
  // apaga a do gol).
  // Melhor esforço: vibrationActuator existe no Chrome/Edge; Firefox e Safari ignoram.
  rumble(ms, strong, weak) {
    if (!this.vibrate || this.device !== 'pad' || !this.active) return false;
    const now = performance.now(), amp = Math.max(strong, weak);
    if (now < this.buzz.until && amp < this.buzz.amp) return false;
    this.buzz.until = now + ms; this.buzz.amp = amp;
    try {
      const gp = navigator.getGamepads()[this.active.index];
      const act = gp && gp.vibrationActuator;
      if (!act || typeof act.playEffect !== 'function') return false;
      const pr = act.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak });
      if (pr && pr.catch) pr.catch(() => {});
      return true;
    } catch { return false; }
  }
}
