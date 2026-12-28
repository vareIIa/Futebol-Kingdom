// Chão que responde ao jogo. Pisada lê os bonecos (onde o pé está: view.ankW) e a
// simulação (o peso: p.ax, p.az; o que cada um faz: p.action), percebe a passada, a
// freada, o corte, a arrancada, o carrinho, a queda e o chute, e conta a quem trata de
// cada consequência, o som e a vibração inclusive (heard). Turf é o gramado: a marca que fica
// (dano.js), a grama e a terra que voam (grama/pedacos.js). O chão da quadra é quadras/solo.js.
//
// A repetição não refaz nada disso: o chão volta ao que era na hora do lance.
import * as THREE from 'three';
import { MATCH } from '../../config.js';
import { BATE } from '../../sim/queda.js';
import { Dano, TIPO } from './dano.js';
import { Pedacos } from './grama/pedacos.js';
import { Volume } from './grama/volume.js';
import { RENTES } from './contact.js';

const { smoothstep, clamp } = THREE.MathUtils;
// Desgaste por passada: pequeno; o que aparece é a soma, onde mais se corre. E de cada
// tantos cortes e freadas fortes, um arranca grama; os outros só amassam. A partida curta
// tem menos passadas para os mesmos 90 minutos, então cada uma vale mais; na comprida, só
// parte delas conta. O campo chega ao fim usado, não arrasado: quem marca é o lance, não a
// corrida (com o dobro disto, 35 mil passadas enchem o campo de manchas de terra).
const GASTA = 0.04, ARRANCA = 0.10, REF = 360;
const TRECHO = 0.24; // o carrinho é carimbado a cada tanto que desliza (m)

// Quem estende diz o que acontece com o chão:
//   passo(x, z, rumo, rapidez)                             uma passada
//   marca(tipo, x, z, rumo, comp, larg, força, gasta)      um lance que marca (TIPO, dano.js)
//   arrasta(tipo, S, ate, e)                               mais um trecho do deslize S, de S.feito até `ate`
//   solta(x, z, ux, uz, quanto, rapidez, alto, mais)       o que voa do chão
//   mostra(T, aoVivo)                                      o chão como estava na hora T
export class Pisada {
  constructor() {
    this.t = 0;                            // relógio do chão: para na pausa e na repetição
    this.seen = new Map();                 // o que se lembra de cada jogador
    this.ball = { x: 0, z: 0, vx: 0, vy: 0, vz: 0, novo: true };
    this.volta = false;                    // mostrando uma repetição
    // (kind, p, x, z, força 0..1): quem quiser ouvir ou sentir o pé no chão. kind: 'step'
    // (passada; a força é o ritmo), 'cut', 'brake', 'go' (arranque), 'slide' ou 'fall'.
    this.heard = null;
  }

  // Partida nova: chão limpo.
  clear() { this.t = 0; this.volta = false; this.seen.clear(); this.ball.novo = true; }

  // Um quadro. views: bonecos já postos na pose deste quadro; dt: tempo do jogo (na
  // câmera lenta, menor; parado, zero); atras: quantos segundos antes de agora é o quadro
  // desenhado (repetição).
  update(dt, views, ball, atras = 0) {
    if (atras > 0) {
      this.volta = true;
      this.mostra(this.t - atras, false);
      return;
    }
    if (this.volta) { // de volta ao vivo: os bonecos pularam de lugar, nada disso é lance
      this.volta = false; this.ball.novo = true;
      for (const s of this.seen.values()) s.on = false;
      this.mostra(this.t, false);
    }
    if (!(dt > 0)) return;
    this.t += dt;
    for (const v of views) this.watch(v, dt, ball);
    this.kicked(ball);
    this.mostra(this.t, true);
  }

  watch(v, dt, ball) {
    const p = v.p, W = v.ankW;
    let s = this.seen.get(p.id);
    if (!s) this.seen.set(p.id, s = { on: false, x: [0, 0], z: [0, 0], down: [false, false], a: 0, ax: 0, az: 0, sx: 0, sz: 0, wait: 0, act: '', far: 0, mudo: false, foi: 0, pe: 1, S: { x: 0, z: 0, ux: 1, uz: 0, ang: 0, semente: 0, feito: 0, run: 0, e: 0, joelhos: false } });
    if (!W || p.menuPose || p.action === 'off') { s.on = false; return; }
    const sp = Math.hypot(p.vx, p.vz);
    // Fora do quadro a pose não é refeita todo quadro: vale o corpo (o desgaste e as marcas
    // continuam), sem som nem fiapo.
    if (v.off) {
      s.on = false; s.mudo = true;
      this.ground(p, s, sp);
      if (sp > 1.2 && (s.foi -= sp * dt) < 0) { s.foi += 0.5 + 0.09 * sp; s.pe = -s.pe; const k = 0.1 * s.pe / sp; this.passo(p.x - p.vz * k, p.z + p.vx * k, Math.atan2(p.vz, p.vx), sp); }
      return;
    }
    s.mudo = false;
    const jump = !s.on || Math.abs(W[0].x - s.x[0]) + Math.abs(W[0].z - s.z[0]) > 1.5;
    s.on = true; s.wait -= dt;
    s.far = smoothstep(Math.hypot(p.x - ball.x, p.z - ball.z), 10, 26); // longe do lance, só o que for forte
    // Peso no pé: a aceleração, sem os picos de um passo só, e lembrada por um instante
    // (o corpo começa a mudar antes de o pé pisar).
    const k = 1 - Math.exp(-30 * dt);
    s.sx += (p.ax - s.sx) * k; s.sz += (p.az - s.sz) * k;
    const a = Math.hypot(s.sx, s.sz);
    if (a >= s.a) { s.a = a; if (a > 1e-3) { s.ax = s.sx / a; s.az = s.sz / a; } } else s.a = Math.max(a, s.a - 45 * dt);
    if (!jump) this.ground(p, s, sp);
    // (No chão, no ar e no carrinho os pés não pisam.)
    const feet = !jump && p.action !== 'slide' && p.action !== 'dive' && !(p.action === 'queda' && p.quedaT < p.quedaS + 0.5) && !(p.downT > 0) && p.celebPhase !== 'slide';
    for (let i = 0; i < 2; i++) {
      const w = W[i], fs = Math.hypot(w.x - s.x[i], w.z - s.z[i]) / dt, was = s.down[i];
      s.x[i] = w.x; s.z[i] = w.z;
      s.down[i] = w.y < 0.115 && fs < (was ? 2.8 : 1.6);
      if (feet && s.down[i] !== was) this.step(p, s, w, sp, s.down[i]);
    }
  }

  // O pé pisou (down) ou saiu do chão. Freada e corte arrancam grama na pisada; o
  // arranque, na saída, quando a trava empurra.
  step(p, s, w, sp, down) {
    if (down && sp > 1.2) { this.say('step', p, w, smoothstep(sp, 1.5, 8)); this.passo(w.x, w.z, Math.atan2(p.vz, p.vx), sp); }
    const force = smoothstep(s.a, 8.5, 16), along = sp > 0.5 ? (s.ax * p.vx + s.az * p.vz) / sp : 1;
    if (force <= 0.05 || s.wait > 0) {
      // Pique: de vez em quando a trava leva um fiapo.
      if (!down && sp > 6.8 && Math.random() < 0.3) this.solta(w.x, w.z, -p.vx / sp, -p.vz / sp, 1, 1.4, 1.5);
      return;
    }
    const goes = along > 0.45;
    if (goes === down) return;
    // Parar de andar não levanta grama; parar de correr, sim.
    const f = force * (goes ? 0.6 : smoothstep(sp, 1.2, 5.5)), e = f * (1 - 0.55 * s.far);
    if (e < 0.2) return;
    s.wait = 0.09;
    this.solta(w.x, w.z, -s.ax, -s.az, 1.5 + 9 * e, 1.3 + 1.5 * e, 1.3 + 1.1 * e, { torroes: 1.4 * Math.max(0, e - 0.45) });
    // A freada do pique risca o chão no rumo da corrida; o corte, para fora.
    const brake = along < -0.6;
    this.say(goes ? 'go' : brake ? 'brake' : 'cut', p, w, e);
    if (f < 0.5) return; // (a marca fica: longe da bola ela conta igual)
    const ang = brake ? Math.atan2(p.vz, p.vx) : Math.atan2(-s.az, -s.ax), len = brake ? 0.3 + 0.35 * f : 0.24 + 0.16 * f;
    const k = REF / MATCH.duration, sai = Math.random() < k * ARRANCA * smoothstep(f, 0.5, 1);
    if (sai || Math.random() < k) this.marca(TIPO.travas, w.x + Math.cos(ang) * len * 0.35, w.z + Math.sin(ang) * len * 0.35, ang, len, 0.17, f, sai ? 1 : 0.32);
  }

  // Corpo no chão: carrinho (e o deslize da comemoração) e quedas (tombo: depois do chute, sim/queda.js).
  ground(p, s, sp) {
    const joelhos = p.celebPhase === 'slide', tombo = p.action === 'queda' && p.quedaT >= BATE && p.quedaT < p.quedaS, slide = p.action === 'slide' || joelhos || tombo, was = s.act, S = s.S, pesa = tombo ? 0.5 : 1;
    s.act = slide ? 'slide' : p.action;
    if (slide && sp > 1) {
      if (was !== 'slide') {
        S.x = p.x; S.z = p.z; S.ux = p.vx / sp; S.uz = p.vz / sp; S.ang = Math.atan2(p.vz, p.vx); S.semente = Math.random(); S.joelhos = joelhos; S.feito = S.run = 0; S.e = pesa * clamp(sp / 8.5, 0.3, 1);
        this.voa(s, p.x, p.z, S.ux, S.uz, 7, 2.6, 1.9, { spill: 0.2, torroes: pesa }); this.say(tombo ? 'fall' : 'slide', p, p, 1, s);
        if (tombo) this.marca(TIPO.corpo, p.x, p.z, S.ang, 1.7, 0.9, 0.5);
      }
      // O calcanhar vai à frente do corpo; a marca cresce com ele, um trecho por vez.
      const len = (p.x - S.x) * S.ux + (p.z - S.z) * S.uz, ate = len + (joelhos ? 0.15 : 0.5), e = pesa * clamp(sp / 8.5, 0.25, 1);
      if (ate - S.feito > TRECHO) {
        this.arrasta(joelhos ? TIPO.joelhos : TIPO.carrinho, S, ate, e);
        S.feito = ate; S.e = e;
      }
      // Grama levantada pelo caminho, dos dois lados.
      while (len - S.run > 0.32) {
        S.run += 0.32;
        const d = Math.random() < 0.5 ? 1 : -1, { ux, uz } = S;
        this.voa(s, p.x + ux * 0.55 - uz * 0.16 * d, p.z + uz * 0.55 + ux * 0.16 * d, ux - uz * 0.8 * d, uz + ux * 0.8 * d, 1 + sp * 0.22, 0.9 + sp * 0.16, 1.5, { spill: 0.12, torroes: joelhos ? 0.1 : 0.45 * e });
      }
    } else if (was === 'slide' && S.feito > 0.6 && !S.joelhos) {
      // Parou: a terra que veio junto fica amontoada na ponta.
      this.marca(TIPO.ponta, S.x + S.ux * (S.feito + 0.02), S.z + S.uz * (S.feito + 0.02), S.ang, 0.62, 0.62, 0.45 + 0.4 * S.e); S.feito = 0;
    } else if (was === 'dive' && p.action !== 'dive') {
      const e = p.diveDir || 1;
      this.voa(s, p.x, p.z + e * 0.7, 0, e, 7, 1.8, 1.7, { wide: 1.6, spill: 0.35, torroes: 0.8 });
      this.marca(TIPO.corpo, p.x, p.z + e * 0.5, Math.PI / 2 * e + Math.random() * 0.4 - 0.2, 2.1, 1, 0.8);
      this.say('fall', p, p, 0.6, s);
    }
  }

  voa(s, ...a) { if (!s.mudo) this.solta(...a); }
  say(kind, p, w, e, s = null) { if (this.heard && !(s && s.mudo)) this.heard(kind, p, w.x, w.z, e); }

  // Bola batida rente ao chão: a chuteira leva um pouco de grama junto; no chute forte,
  // na falta e no tiro de meta, um tufo inteiro. E o quique forte. (Pela mudança de
  // velocidade dela.)
  kicked(b) {
    const L = this.ball, dx = b.vx - L.vx, dz = b.vz - L.vz, sp = Math.hypot(b.vx, b.vz), hit = Math.hypot(dx, dz);
    const cut = L.novo || Math.abs(b.x - L.x) + Math.abs(b.z - L.z) > 4; // outro lance (bola parada, repetição)
    L.x = b.x; L.z = b.z; L.novo = false;
    if (cut) { L.vx = b.vx; L.vy = b.vy; L.vz = b.vz; return; }
    if (hit > 8 && sp > 13 && b.py < 0.3) { // (de onde ela saiu: no voleio o pé nem chega perto da grama)
      const e = smoothstep(sp, 12, 28), forte = sp > 18.5, ux = b.vx / sp, uz = b.vz / sp, ang = Math.atan2(uz, ux);
      this.solta(b.px, b.pz, ux, uz, 2 + 8 * e, 1.8 + 2.2 * e, 1.5 + 1.2 * e, { wide: 0.7, torroes: forte ? 0.8 + 2 * e : 0 });
      if (forte) this.marca(TIPO.chute, b.px, b.pz, ang, 0.66, 0.36, e);
      else this.marca(TIPO.travas, b.px, b.pz, ang, 0.24, 0.14, 0.3 + 0.4 * e);
    } else if (L.vy < -6 && b.vy > 1 && b.y < 0.5) this.solta(b.x, b.z, b.vx, b.vz, clamp(-L.vy * 0.3, 1, 4), 1, 1.3, { wide: 3 });
    L.vx = b.vx; L.vy = b.vy; L.vz = b.vz;
  }
}

export class Turf extends Pisada {
  // env: { renderer, pitch } (pitch.js)
  constructor(scene, { renderer, pitch }) {
    super();
    this.U = pitch.userData.grama;
    this.dano = new Dano(renderer, this.U);
    this.pedacos = new Pedacos(scene);
    this.volume = new Volume(scene, this.U);
    this.scene = scene;
  }

  setQuality(q) { this.dano.setQuality(q); this.pedacos.setQuality(q); this.volume.setQuality(q); this.U.uNivel.value = q === 'low' ? 0 : q === 'medium' ? 1 : 2; }

  // Horário (times.js): de que lado vem o sol e quanto a sombra se alonga.
  setTime(p) { const [x, y, z] = p.sun.pos, h = Math.hypot(x, z) || 1; this.U.uSol.value.set(x / h, z / h, h / y); }

  // Antes de cada desenho: a grama em volume vai para onde a câmera está, e as sombras
  // rentes ao chão (contact.js e a das chuteiras) sobem para cima dela.
  view(renderer, camera) {
    const y = this.volume.view(renderer, camera), pes = this.scene.userData.footShadows;
    for (const m of RENTES) m.matrixWorld.elements[13] = m.position.y + y;
    if (pes) pes.mesh.matrixWorld.elements[13] = pes.mesh.position.y + y;
  }

  clear() { super.clear(); this.dano.clear(); this.pedacos.clear(); this.pedacos.relogio(0, 0); }

  // ---------- o que cada lance deixa ----------

  marca(tipo, x, z, rumo, comp, larg, forca, gasta = 1) { this.dano.marca(tipo, x, z, rumo, comp, larg, forca, Math.random(), this.t, 0, forca, gasta); }

  passo(x, z, rumo, sp) {
    const k = REF / MATCH.duration;
    if (Math.random() > k) return;
    this.dano.marca(TIPO.passo, x, z, rumo, 0.9, 0.9, smoothstep(sp, 1, 7), Math.random(), this.t, 0, 0, GASTA * Math.max(1, k) * (0.6 + 0.6 * smoothstep(sp, 2, 8)));
  }

  // Um trecho do carrinho, com a força do começo (S.e) e a do fim (e).
  arrasta(tipo, S, ate, e) { this.dano.marca(tipo, S.x, S.z, S.ang, ate - S.feito, 0.66, S.e, S.semente, this.t, S.feito, e); }
  solta(...a) { this.pedacos.burst(...a); }
  mostra(T, aoVivo) { this.dano.ate(T, aoVivo); this.pedacos.relogio(this.t, T); }
}
