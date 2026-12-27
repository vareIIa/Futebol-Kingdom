// Repetição do gol sem rodar a simulação de novo: a cada tick guardamos os
// campos simples (números, textos, booleanos) de cada jogador e da bola, que é
// tudo o que o desenho lê. Na repetição esses valores são escritos de volta nos
// objetos da partida (com a simulação parada) e, no fim, o estado ao vivo é
// restaurado. Assim as poses dos bonecos saem iguais sem mexer em actors.js.
//
// Gravamos genericamente (todas as chaves simples) para continuar funcionando
// quando a animação ou a simulação ganharem campos novos.

const primitive = (v) => v === null || (typeof v !== 'object' && typeof v !== 'function');
// Planos do jogador que o desenho também lê (sem eles, na repetição o pé não se
// prepara para o toque e o drible sai sem o seu caminho): o próximo toque da
// condução, que a simulação vai mudando (cópia por tick), o drible em curso, o
// pedido à espera da bola e quem ele marca (a referência basta).
const PLANOS = { tp: (v) => ({ ...v }), sk: (v) => v, sklEsp: (v) => v, mark: (v) => v };

class Track {
  // keepAll: guarda também objetos (cópia do estado ao vivo, para restaurar tudo).
  constructor(obj, size, keepAll = false) {
    this.obj = obj;
    this.keepAll = keepAll;
    this.keys = Object.keys(obj).filter((k) => keepAll || primitive(obj[k]) || PLANOS[k]);
    this.copia = this.keys.map((k) => PLANOS[k] || null);
    this.ring = Array.from({ length: size }, () => new Array(this.keys.length));
  }

  save(slot) {
    const row = this.ring[slot], o = this.obj, K = this.keys;
    // Campo que virou objeto (ex.: chute armado) não é gravado: fica o valor ao vivo.
    for (let i = 0; i < K.length; i++) { const v = o[K[i]]; row[i] = this.keepAll || primitive(v) ? v : this.copia[i] ? this.copia[i](v) : undefined; }
  }

  load(slot) {
    const row = this.ring[slot], o = this.obj, K = this.keys;
    for (let i = 0; i < K.length; i++) if (row[i] !== undefined) o[K[i]] = row[i];
  }
}

export class Recorder {
  constructor(match, seconds = 7, tickRate = 60) {
    this.match = match;
    this.size = Math.round(seconds * tickRate);
    this.tracks = null;
    this.refs = new Array(this.size); // [ownerId, controlledId, passTargetId]
    this.count = 0;                   // ticks gravados desde o começo
    this.live = null;
  }

  init() {
    const m = this.match;
    this.tracks = [...m.players.map((p) => new Track(p, this.size)), new Track(m.ball, this.size)];
    this.liveTracks = [...m.players.map((p) => new Track(p, 1, true)), new Track(m.ball, 1, true)];
    for (let i = 0; i < this.size; i++) this.refs[i] = [-1, -1, -1];
  }

  clear() { this.count = 0; }

  record() {
    if (!this.tracks) this.init();
    const slot = this.count % this.size;
    for (const t of this.tracks) t.save(slot);
    const m = this.match, r = this.refs[slot];
    r[0] = m.owner ? m.owner.id : -1;
    r[1] = m.controlled ? m.controlled.id : -1;
    r[2] = m.passTarget ? m.passTarget.id : -1;
    this.count++;
  }

  // Primeiro tick ainda disponível no anel.
  get oldest() { return Math.max(0, this.count - this.size); }

  // Escreve o tick absoluto n nos objetos da partida.
  apply(n) {
    n = Math.max(this.oldest, Math.min(this.count - 1, n));
    const slot = n % this.size;
    for (const t of this.tracks) t.load(slot);
    const m = this.match, r = this.refs[slot];
    m.owner = r[0] >= 0 ? m.players[r[0]] : null;
    m.controlled = r[1] >= 0 ? m.players[r[1]] : null;
    m.passTarget = r[2] >= 0 ? m.players[r[2]] : null;
  }

  saveLive() {
    if (!this.tracks) this.init();
    for (const t of this.liveTracks) t.save(0);
    const m = this.match;
    this.live = { owner: m.owner, controlled: m.controlled, passTarget: m.passTarget };
  }

  restoreLive() {
    if (!this.live) return;
    for (const t of this.liveTracks) t.load(0);
    Object.assign(this.match, this.live);
    this.live = null;
  }
}

// Toca um trecho gravado em câmera lenta. update() devolve o alpha de
// interpolação do quadro, ou -1 quando acabou.
export class ReplayPlayer {
  constructor(rec) {
    this.rec = rec;
    this.active = false;
  }

  start(from, to, speed = 0.5) {
    this.rec.saveLive();
    this.from = Math.max(this.rec.oldest + 1, from);
    this.to = Math.min(this.rec.count - 1, to);
    this.cursor = this.from;
    this.speed = speed; this.rate = speed;
    this.active = true;
    this.elapsed = 0;
  }

  // dt real do quadro; tickDt = duração de um tick da simulação.
  update(dt, tickDt) {
    if (!this.active) return -1;
    this.elapsed += dt;
    // Câmera lenta com "rampa": começa um pouco mais rápido e desacelera no lance.
    this.rate = this.speed * (1 + 0.7 * Math.max(0, 1 - this.elapsed / 0.9) ** 2);
    this.cursor += (dt * this.rate) / tickDt;
    if (this.cursor >= this.to) { this.stop(); return -1; }
    const n = Math.floor(this.cursor);
    this.rec.apply(n);
    return this.cursor - n;
  }

  // Fração do trecho já mostrada (0..1).
  get progress() { return this.active ? (this.cursor - this.from) / Math.max(1, this.to - this.from) : 1; }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.rec.restoreLive();
  }
}
