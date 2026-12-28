// Dribles que seguem enquanto o jogador quer: os rolinhos (analógico direito segurado) e a embaixadinha (parado,
// com a bola no alto). Cada volta é um drible curto do catálogo (segue, em skills-novos.js) que começa no último
// toque do anterior: a bola já está no pé, e é dele que ela sai.
//
// Na embaixadinha, o que vem a cada toque é o que ele está pedindo: um truque do analógico direito, o chapéu para
// onde segura o esquerdo, o voleio com o chute apertado; correndo ou passando, ela desce e ele sai com ela. Sem
// pedir nada, mais uma. Quem não tem nível para os truques só sai com a bola.
// Métodos da partida (entram em Match.prototype), por isso usam this.
import { Math } from '../core/mat.js';
import { BALL, PLAYER } from '../config.js';
import { HL, ALCANCE } from './campo.js';
import { angleDiff, clamp } from './util.js';
import { attackDir } from './sides.js';
import { SKILLS, toquesDe } from './skills.js';

const SEGURADO = 12; // passos com o analógico esquerdo fora do centro para valer como pedido
const VOLEIO = 34;   // até que distância do gol ele bate de voleio na que levantou (m)

export const embaixadaMethods = {
  // O último toque do drible S. true: já é o primeiro do que vem depois.
  segueDrible(p, S) {
    const d = S.def, u = p.hum;
    if (S.erro) return false;
    if (d.noAr === true || d.noAr === 'sai') {
      const L = toquesDe(d, S.opts), pe = L.length ? L[L.length - 1].pe : S.opts.espelho ? 'L' : 'R', id = this.proximoNoAr(p, u, pe);
      return this.emendaNo(p, id, SKILLS[id].comeca !== pe, S.h0);
    }
    if (!u || !S.holding) return false;
    // (Rolando, ele ainda se vira aos poucos para onde o analógico esquerdo aponta.)
    const a = Math.hypot(p.wishX, p.wishZ) > 0.3 ? angleDiff(S.h0, Math.atan2(p.wishZ, p.wishX)) : 0;
    return this.emendaNo(p, d.segue, S.opts.espelho, S.h0 + Math.max(-0.35, Math.min(0.35, a)));
  },

  // Começa o drible id com o pé já na bola, virado (espelho) para o lado em que ela está.
  emendaNo(p, id, espelho, h0) {
    const d = SKILLS[id], pe = (d.pePrincipal === 'L') !== espelho ? 'L' : 'R';
    return this.beginSkill(p, { id, pedido: id, espelho, pe, fraco: false, alt: false, lado: espelho ? -1 : 1 }, { toca: true, segue: true, human: !!p.hum, h0 });
  },

  // Que drible sai do próximo toque da embaixadinha, com a bola no pé pe.
  proximoNoAr(p, u, pe) {
    if (!u) return 'embaixada_fim';
    const sabe = (id) => SKILLS[id].estrelas <= (p.stars || 3) + 1, quer = this.humanIntent(p), dele = pe === 'R' ? 1 : -1;
    if (quer === 'shoot' && Math.hypot(attackDir(p.team) * HL - p.x, p.z) < VOLEIO * ALCANCE) return 'levanta_voleio';
    if (quer || u.input.sprint) return 'embaixada_fim';
    const c = u.skillQueued > 0 ? u.skillCmd : null;
    if (c && SKILLS[c.id] && SKILLS[c.id].noAr && SKILLS[c.id].comeca && sabe(c.id)) {
      // (O elástico para o lado do pé que está na bola é o de dentro para fora.)
      const id = c.id === 'elastico_ar' || c.id === 'elastico_ar_invertido' ? (c.lado === dele ? 'elastico_ar_invertido' : 'elastico_ar') : c.id;
      u.skillQueued = 0; u.skillCmd = null;
      return id;
    }
    if (u.gesto.anda < SEGURADO) return 'embaixada';
    if (!sabe('chapeu_tras')) return 'embaixada_fim';
    const a = angleDiff(p.facing, Math.atan2(p.wishZ, p.wishX));
    if (Math.abs(a) < 0.8) return 'levanta_voleio';
    if (Math.abs(a) > 2.35) return 'chapeu_tras';
    return Math.sign(a) === dele ? 'embaixada' : 'chapeu_lado'; // (para o lado do pé que está nela: passa para o outro antes)
  },

  // Fim do que solta a bola no ar (larga): ela ainda é para ele, que bate de voleio ou a domina.
  largaNoAr(p) {
    this.owner = null; p.tp = null; this.passTarget = p; this.lastTouch = p; this.firstTouch = false; this.lastHow = 'other';
    this.noPickupId = p.id; this.noPickupT = PLAYER.sklLarga; p.largouEm = this.tick;
  },

  // A bola que ele mesmo levantou ainda está no alto? (Dela ele bate de voleio de mais longe: aerial.js.)
  levantou(p) { return this.tick - p.largouEm < 100 && !this.owner && this.lastTouch === p && this.passTarget === p; },

  // Espera por ela: anda junto, com ela um passo à frente do corpo, virando para onde vai bater. true: já andou.
  // (Quem aponta para outro lado desiste dela.)
  esperaLevantada(p, moving, ang, dt) {
    const b = this.ball, G = BALL.gravity;
    if (!this.levantou(p) || (b.y < 0.45 && b.vy < 0) || (moving && Math.abs(angleDiff(p.facing, ang)) > 1.3)) return false;
    const T = Math.max(0.08, (b.vy + Math.sqrt(b.vy * b.vy + 2 * G * Math.max(0, b.y - 0.5))) / G), a = p.facing + (moving ? clamp(angleDiff(p.facing, ang), -0.9, 0.9) : 0);
    const dx = b.x + b.vx * T - Math.cos(a) * 0.55 - p.x, dz = b.z + b.vz * T - Math.sin(a) * 0.55 - p.z, d = Math.hypot(dx, dz);
    this.anda(p, dx, dz, d < 0.05 ? 0 : Math.min(PLAYER.jogSpeed, d / T), dt);
    this.faceAng(p, a, dt, 0.8);
    return true;
  },
};
