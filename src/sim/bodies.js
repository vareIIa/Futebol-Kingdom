// Corpo com corpo. Ninguém atravessa ninguém, e ninguém pula para o lado: dois
// que se encontram trocam embalo (o mais forte cede menos), encostam, e se
// soltam andando. Quem vê que vai trombar desvia antes, um passo para o lado
// em que a passagem já está mais aberta.
import { Math } from '../core/mat.js';
import { PLAYER } from '../config.js';
import { clamp } from './util.js';
import { noChao } from './queda.js';

const OMBRO = PLAYER.radius * 2; // de um ombro ao outro (m): daí para dentro estão encostados
const DURO = 0.54;               // até aqui os corpos cedem; menos que isso não dá
const NO_ALTO = 0.26;            // dois subindo na mesma bola: quanto mais perto ficam um do outro (m)
const SOLTA = 1.3;               // com que pressa dois encostados se afastam (m/s)...
const SOLTA_DURO = 4;           // ...e dois que se afundaram um no outro
const BAQUE = 60;                // o baque não para ninguém de uma vez: tranco máximo (m/s²)
const VISTA = 0.6;               // com quanta antecedência ele vê a trombada (s)
const FOLGA = 0.95;              // passando a menos disso, desvia (m)
const DESVIO = 11;               // força do desvio (m/s²)

// Quanto ele segura o lugar numa trombada: força, base aberta (cercando ou protegendo), e, pelo
// alto, quem ganhou a frente vai nela (heading.js).
const firmeza = (m, p) => (0.7 + 0.6 * m.attr(p, 'strength')) * (p.shield ? 1.3 : p.jockey ? 1.2 : 1) * (p.role === 'GK' && p === m.owner ? 2 : 1) * (p.action === 'header' && p.acroOk >= 0 ? 3 : 1);

// Quem pode mudar o próprio caminho: não o humano (o caminho é dele), nem quem
// está no meio de um gesto ou parado na barreira.
const desvia = (m, p) => p.hum || p.busy || p.wall || p.sentOff ? 0 : 1;

// Os dois estão disputando algo? Aí não desviam um do outro. (Quem já ficou no
// lance, no chão ou se recuperando, é só um obstáculo.)
function disputa(m, a, c) {
  if (a.team === c.team || noChao(a) || noChao(c)) return false;
  const o = m.owner, b = m.ball;
  if (a === o || c === o || a.mark === c || c.mark === a) return true;
  return !o && Math.min(Math.hypot(b.x - a.x, b.z - a.z), Math.hypot(b.x - c.x, b.z - c.z)) < 3;
}

// O tranco que cada um levou neste passo, para o desenho e o som (a simulação não lê):
// com que velocidade se encontraram (m/s) e de onde veio, no corpo dele (direita e frente).
function tranco(p, v, nx, nz) {
  if (v <= p.baque) return;
  const c = Math.cos(p.facing), s = Math.sin(p.facing);
  p.baque = v; p.baqueS = nz * c - nx * s; p.baqueF = nx * c + nz * s;
}

export function corpos(m, dt) {
  const ps = m.players;
  for (const p of ps) p.baque = 0;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    for (let j = i + 1; j < ps.length; j++) {
      const c = ps[j];
      let dx = c.x - a.x, dz = c.z - a.z;
      if (dx > 6 || dx < -6 || dz > 6 || dz < -6) continue;
      let d = Math.hypot(dx, dz);
      const wx = c.vx - a.vx, wz = c.vz - a.vz, alto = a.action === 'header' && c.action === 'header' ? NO_ALTO : 0, ombro = OMBRO - alto, duro = DURO - alto;
      if (d >= ombro) {
        // Desvio: onde os dois estarão no ponto em que passam mais perto.
        const ww = wx * wx + wz * wz, t = ww > 1 ? -(dx * wx + dz * wz) / ww : -1;
        if (t <= 0 || t > VISTA) continue;
        let nx = dx + wx * t, nz = dz + wz * t;
        const perto = Math.hypot(nx, nz);
        if (perto > FOLGA) continue;
        const ka = desvia(m, a), kc = desvia(m, c);
        if (!(ka + kc) || disputa(m, a, c)) continue;
        if (perto > 0.06) { nx /= perto; nz /= perto; } else { nx = -dz / d; nz = dx / d; } // de frente: cada um para a sua direita
        const f = DESVIO * (1 - t / VISTA) * (1 - perto / FOLGA) * dt * 2 / (ka + kc);
        a.vx -= nx * f * ka; a.vz -= nz * f * ka; c.vx += nx * f * kc; c.vz += nz * f * kc;
        continue;
      }
      // No mesmo ponto não há direção entre eles: cada par sai para um lado, sempre o mesmo.
      if (d < 1e-4) { const w = (a.id * 11 + c.id) * 2.4; dx = Math.cos(w) * 1e-3; dz = Math.sin(w) * 1e-3; d = 1e-3; }
      // Drible de bola solta certo: quem dribla passa ao lado do marcador driblado.
      if ((a.sk && a.sk.livreNow && a.sk.immune === c && a.action === 'skill') || (c.sk && c.sk.livreNow && c.sk.immune === a && c.action === 'skill')) continue;
      const nx = dx / d, nz = dz / d, fa = firmeza(m, a), fc = firmeza(m, c), ka = fc / (fa + fc), kc = 1 - ka;
      const fundo = clamp((ombro - d) / (ombro - duro), 0, 1), vn = wx * nx + wz * nz;
      if (vn < 0) {
        // (Quem dá o bote ou o carrinho já vem embalado de propósito: empurra menos.)
        const bote = a.action === 'tackle' || c.action === 'tackle' || a.action === 'slide' || c.action === 'slide';
        const j = Math.min(-vn * (0.2 + 0.8 * fundo), BAQUE * dt) * (bote ? 0.3 : 1);
        a.vx -= nx * j * ka; a.vz -= nz * j * ka; c.vx += nx * j * kc; c.vz += nz * j * kc;
        tranco(a, -vn, nx, nz); tranco(c, -vn, -nx, -nz);
      }
      const r = Math.min(ombro - d, (d < duro ? SOLTA_DURO : SOLTA * (0.3 + 0.7 * fundo)) * dt);
      a.x -= nx * r * ka; a.z -= nz * r * ka; c.x += nx * r * kc; c.z += nz * r * kc;
    }
  }
}
