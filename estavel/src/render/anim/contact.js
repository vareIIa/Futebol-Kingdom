// Pés na bola e altura do quadril, por cima da pose já misturada.
// A perna da vez é levada até a bola (toque da condução, corte, giro, pedalada,
// chute): é isso que faz o pé encostar na bola em vez de só balançar perto dela.
// Depois vem a altura do quadril, a perna de apoio plantada e a garantia de que
// nenhum tornozelo fica abaixo do gramado.
import { PLAYER } from '../../config.js';
import { clamp, lerpAngle } from '../../sim/util.js';
import { ANK, FOOT, IKO, LMAX, LegKin, footDrop, lerp, smooth } from './rig.js';
import { KICKS } from './gestures/volley.js';
import { ankleIK, supportAt } from './gestures/kick.js';
import { skillFeet, skillOverlay } from './gestures/skill.js';

const SUP = { f: 0, s: 0, y: 0, pitch: 0, w: 0, H: 0 };

export function feetAndHeight(v, alpha, dt, hasBall, ball) {
  const p = v.p, c = v.cur, t = v.target, L = v.loco;
  const K = v.kin || (v.kin = new LegKin());
  K.set(c);
  const rw = v.reachW; rw[0] = rw[1] = 0;
  // Drible do catálogo em modo cheio: pés e quadril vêm do plano (skill.js).
  if (!(p.kickT > 0) && skillFeet(v, K, c, dt, ball)) { v.touching = false; v.kickAfter = (v.kickAfter ?? 1) + dt; return K; }
  const hipH = v.body.position.y;
  // Leva o pé da perna i (0 esquerda, 1 direita) a um ponto no referencial do
  // corpo: fwd à frente, side à direita, height acima do chão. w = quanto vale.
  const reachLeg = (i, fwd, side, height, w) => {
    if (!(w > 0)) return;
    const sg = i === 1 ? 1 : -1;
    K.plantIK(i, c.fwdS + clamp(fwd - c.fwdS, -0.45, 0.8), c.shift + sg * clamp(sg * (side - c.shift), -0.2, 0.55), Math.min(height, hipH - 0.2), hipH);
    K.take(i, w);
    rw[i] = Math.max(rw[i], w);
  };

  let touching = false;
  // Bola no referencial do corpo, já contando a volta do giro.
  const yaw = lerpAngle(p.pFacing, p.facing, alpha) + v.spinYaw;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const bx = ball.px + (ball.x - ball.px) * alpha - v.root.position.x;
  const bz = ball.pz + (ball.z - ball.pz) * alpha - v.root.position.z;
  const fwd = bx * cy + bz * sy, side = cy * bz - sy * bx;
  const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
  const ph = p.pStride + (p.stride - p.pStride) * alpha;
  // Peso do arrasto entra e sai aos poucos, para a perna não saltar.
  v.dragW = (v.dragW || 0) + ((p.drag && hasBall ? 0.9 : 0) - (v.dragW || 0)) * (1 - Math.exp(-16 * dt));

  // Chute gerado (kick.js): o pé vai à bola pela própria cinemática do gesto; aqui
  // só entram o apoio, a altura do quadril e o ajuste fino no contato.
  const KK = p.kickT > 0 && v.kickOn && v.kk && v.kk.on ? v.kk : null;
  // Tempo desde o fim do chute: o apoio da regra geral (abaixo) entra aos poucos,
  // senão a perna saltava para ele no quadro em que o chute acaba.
  v.kickAfter = KK ? 0 : (v.kickAfter ?? 1) + dt;
  if (p.kickT > 0) {
    if (p.role !== 'GK' && v.kickLegacy) volleyReach();
  } else if (v.sk && v.sk.on && (!v.sk.cheio || v.sk.wOut >= 0.999)) {
    // Drible do catálogo sobre a corrida (condução, arrasto...), ou já de volta à
    // corrida com um toque ainda por vir (a bola que cai do chapéu): só o pé do toque vai à bola.
    skillOverlay(v, K, c, hipH);
  } else if (p.action === 'tackle' && v.tk && Math.hypot(fwd, side) < 1.4 && ball.y < 0.5) {
    // Bote: a ponta do pé (cutucada) ou a parte de dentro (bloqueio) vai na bola,
    // perto do contato da linha do tempo.
    const w = Math.exp(-((v.tk.tr / 0.06) ** 2));
    reachLeg(v.tackleLeg, fwd - 0.08, side - v.tk.dir * 0.05, 0.1, w);
  } else if (hasBall && p.role !== 'GK') {
    hasBallReach();
  }
  function volleyReach() {
    // Voleio: no contato o pé está na bola. Antes dele a bola ainda está
    // com o jogador; depois, vale a posição em que ela estava ao sair.
    const u = 1 - p.kickT / p.kickDur, c0 = p.kickWind / p.kickDur;
    if (hasBall) { v.kickFwd = fwd; v.kickSide = side; }
    // Antes do contato a perna vai chegando na bola; depois solta logo (o corpo já passou e
    // segurar o pé onde a bola estava puxava a perna para trás).
    const wK = clamp(1 - (u < c0 ? (c0 - u) / 0.2 : (u - c0) / 0.05), 0, 1);
    // Altura do contato: rente ao chão; por baixo da bola na cavadinha; no voleio, onde a bola estava.
    const hK = p.kickStyle === 'volley' ? v.kickY : p.kickKind === 'chip' ? 0.07 : 0.11;
    reachLeg(p.kickFoot, v.kickFwd === undefined ? 0.45 : v.kickFwd, v.kickSide || 0, hK, wK * wK * (3 - 2 * wK));
  }
  function hasBallReach() {
    if (p.action === 'skill' && p.skill !== 'cut' && p.skill !== 'spin') {
      // Drible novo sem plano (ou já devolvido à corrida): nada a levar à bola aqui.
    } else if (p.action === 'skill') {
      const k2 = 1 - Math.max(0, p.actionT) / p.skillDur;
      if (p.skill === 'cut') {
        // Corte: por dentro, o pé de trás cruza o corpo; por fora, o pé do lado do
        // corte. Os dois empurram a bola pelo lado de dentro (o pé encosta nela).
        const near = !!(v.drib && v.drib.G.foot === 'near'), dir = p.skillDir > 0 ? 1 : -1;
        reachLeg((dir > 0) === near ? 1 : 0, fwd, side - dir * 0.07, 0.1, bell(k2 / 0.65));
      } else {
        // Giro: um pé puxa a bola com a sola na primeira metade, o outro na segunda.
        const a = p.skillDir > 0 ? 1 : 0;
        reachLeg(a, fwd, side, 0.2, bell(k2 / 0.5));
        reachLeg(1 - a, fwd, side, 0.2, bell((k2 - 0.5) / 0.5));
      }
    } else if (p.feintT > 0 && (!v.drib || v.drib.G.circle)) {
      // Pedalada: o pé contorna a bola por cima, de dentro para fora, sem tocar.
      const k2 = 1 - p.feintT / p.feintDur;
      const i = p.skillDir > 0 ? 1 : 0, outward = i === 1 ? 1 : -1;
      // Arco largo pela frente da bola, subindo no meio e plantando o pé por fora.
      const ang = (k2 - 0.5) * Math.PI;
      const wF = smooth(0, 0.2, k2) * (1 - smooth(0.85, 1, k2));
      reachLeg(i, fwd + Math.cos(ang) * 0.26, side + outward * Math.sin(ang) * 0.34, 0.1 + 0.2 * Math.sin(Math.PI * k2), wF);
    } else if (v.dragW > 0.03) {
      // Virada: o pé de dentro fica na bola e a traz junto com o corpo.
      reachLeg(p.dragSide, fwd, side, 0.14, v.dragW);
    } else if (p.touchT > 0) {
      // Toque da condução: o pé vai até onde a bola estava no contato e volta.
      if (!v.touching) {
        const fx = Math.cos(p.facing), fz = Math.sin(p.facing);
        const dx = ball.px - p.px, dz = ball.pz - p.pz;
        v.reachFwd = dx * fx + dz * fz; v.reachSide = fx * dz - fz * dx;
      }
      touching = true;
      reachLeg(p.touchSide, v.reachFwd, v.reachSide, 0.1, smooth(0, 1, p.touchT / PLAYER.touchAnim));
    } else if (p.action === 'none' && fwd > 0.1 && fwd < 0.85 && Math.abs(side) < 0.4) {
      // Antecipação: o pé que vem para a frente já procura a bola antes do toque,
      // então não há salto na perna quando ele acontece.
      const s = (ph - 0.7) / Math.PI, frac = s - Math.floor(s);
      const next = (Math.floor(s) + 1) & 1;
      reachLeg(next, fwd, side, 0.1, 0.85 * smooth(0.45, 1, frac) * smooth(0.85, 0.6, fwd));
    }
  }
  v.touching = touching;

  // Altura do quadril. Na locomoção ela sai dos pés (quem está no chão
  // sustenta o corpo, e na fase aérea ele sobe). Os gestos mudam essa altura
  // pela diferença que causam no alcance da perna de apoio — sempre a partir
  // da pose de base, antes de levar um pé até a bola: a perna que vai na bola
  // não é a de apoio, e contá-la fazia o corpo afundar a cada toque.
  // O alcance conta a perna aberta, o corpo deitado de lado e o pé inclinado
  // (ponta ou calcanhar mais baixos): sem isso, no corte e no giro um pé
  // atravessava o chão.
  // No chute, a perna que chuta está no ar: só a de apoio sustenta o corpo
  // (com a ponta do pé para baixo ela "esticava" e o corpo flutuava).
  const kx = p.kickT > 0 && v.kickOn ? p.kickFoot : -1;
  const reachOf = (o, skip = -1) => Math.max(skip === 0 ? 0 : footDrop(o, 0), skip === 1 ? 0 : footDrop(o, 1));
  const base = reachOf(L);
  let ground = Math.max(0.28, reachOf(c, kx) - c.drop + (v.locoH - base) * (1 - v.actW));
  v.hRef += (v.locoH - v.hRef) * (1 - Math.exp(-6 * dt));
  // Plantas a fazer depois de saber a altura final do quadril: [perna, frente, fora, peso].
  const plants = v.plants || (v.plants = []);
  plants.length = 0;
  if (t.fly < 0 && v.actW > 0.01 && p.action !== 'slide' && p.action !== 'stun' && !(v.lockW > 0) && !KK) {
    // Gesto em pé (drible, chute, bote) por cima de uma passada que pode estar
    // no ar: o quadril não desce abaixo da altura de corrida (menos o
    // agachamento do gesto) e a perna de apoio estica até o chão. É o que
    // impede o corpo de afundar no meio do drible.
    const floor = v.hRef - c.drop - 0.04;
    if (ground < floor) {
      const w = (kx >= 0 ? 1 : v.actW) * smooth(0, 0.18, v.kickAfter); // no chute a perna de apoio entra na hora
      const d0 = rw[0] > 0.3 || kx === 0 ? -1 : footDrop(c, 0), d1 = rw[1] > 0.3 || kx === 1 ? -1 : footDrop(c, 1);
      const sup = d0 >= d1 ? 0 : 1;
      ground += (floor - ground) * w;
      if (Math.max(d0, d1) > 0) {
        const a = K.ankleAt(sup, ANK);
        plants.push([sup, clamp(a.f, -0.5, 0.6), a.s, w]);
      }
    }
  }
  if (kx >= 0 && p.role !== 'GK' && t.fly < 0 && !KK) {
    // Último passo do voleio: o pé de apoio vai plantar ao lado da bola (passo
    // mais longo, quadril mais baixo) e fica parado no chão enquanto o corpo
    // passa por cima dele; logo depois do contato ele solta e a corrida volta.
    const G = v.kickG || KICKS[p.kickKind] || KICKS.shot;
    if (v.kickNew) {
      v.kickNew = false;
      // Onde a bola vai estar no contato (ela rola junto com o jogador).
      const lead = Math.max(0, p.kickWind - (p.kickDur - p.kickT));
      const sgK = kx === 1 ? 1 : -1, wx = bx + v.root.position.x + ball.vx * lead, wz = bz + v.root.position.z + ball.vz * lead;
      v.supX = wx - cy * G.plantBack + sy * sgK * G.plantSide;
      v.supZ = wz - sy * G.plantBack - cy * sgK * G.plantSide;
    }
    const tc = Math.max(0.03, p.kickWind), el = p.kickDur - p.kickT;
    const sup = 1 - kx, sgS = sup ? 1 : -1;
    const wS = G.plant * smooth(0, tc * 0.75, el) * (1 - smooth(tc + 0.05, tc + 0.16, el));
    if (wS > 0) {
      const dx = v.supX - v.root.position.x, dz = v.supZ - v.root.position.z;
      const f = clamp(dx * cy + dz * sy, c.fwdS - 0.6, c.fwdS + 0.7);
      const s = c.shift + sgS * clamp(sgS * ((cy * dz - sy * dx) - c.shift), 0, 0.5);
      const out = sgS * (s - c.shift) - 0.1, ff = f - c.fwdS;
      const need = Math.sqrt(Math.max(0, LMAX * LMAX - ff * ff - out * out)) + FOOT;
      // O passo longo baixa o quadril, mas só até certo ponto (senão vira afundo).
      const lowest = v.hRef - 0.1 - c.drop;
      if (need < ground) ground -= (ground - Math.max(need, lowest)) * wS;
      plants.push([sup, f, s, wS]);
    }
  }

  // Pés travados: gestos que mexem o quadril (finta, corte, disputa, proteção)
  // não arrastam os pés. Os pés ficam na trajetória da locomoção e o quadril
  // desce o que o gesto pede, mas só até onde as pernas alcançam o chão.
  const lw = t.fly < 0 && !KK ? clamp(v.lockW || 0, 0, 1) : 0;
  if (lw > 0) {
    const F = v.feet, sr = Math.sin(c.roll);
    let H = v.locoH - c.drop;
    for (let i = 0; i < 2; i++) {
      if (rw[i] > 0.3 || i === kx) continue;
      const sg = i ? 1 : -1;
      const out = sg * (F[i].s - (sg * 0.1 + c.shift)), ff = F[i].f - c.fwdS;
      const need = Math.sqrt(Math.max(0, LMAX * LMAX - ff * ff - out * out)) + F[i].y + sg * 0.1 * sr;
      if (need < H) H -= (H - need) * F[i].wc;
    }
    ground += (Math.max(0.3, H) - ground) * lw;
  }

  // Altura final do quadril.
  const body = v.body.position;
  if (t.fly >= 0) {
    // No ar (mergulho, salto) ou levantando: a altura vem da pose, suavizada.
    const r = p.action === 'header' ? 40 : 22;
    body.y += (t.fly - body.y) * (1 - Math.exp(-r * dt));
    v.airborne = true;
  } else if (v.airborne && Math.abs(body.y - ground) > 0.03) {
    body.y += (ground - body.y) * (1 - Math.exp(-22 * dt));
  } else if (v.actW > 0.02) {
    // Entrando e saindo de um gesto, a altura muda de regra: um instante de
    // suavização evita o degrau.
    body.y += (ground - body.y) * (1 - Math.exp(-40 * dt));
  } else {
    body.y = ground;
    v.airborne = false;
  }
  // Chute: a altura sai da perna de apoio (o passo longo baixa o quadril, o
  // joelho cede no contato, o corpo sobe quando passa por cima do pé).
  const rx = v.root.position.x, rz = v.root.position.z;
  if (KK && t.fly < 0) {
    supportAt(KK, KK.el, rx, rz, cy, sy, c, v.hRef - 0.01, SUP);
    const wH = smooth(0, 0.05, KK.el) * (1 - smooth(KK.tRel0, KK.D, KK.el));
    // (a regra geral, sem o piso do gesto, deixava o corpo afundar)
    body.y = lerp(Math.max(body.y, v.hRef - 0.05), SUP.H, wH);
  }
  // Pé de apoio resolvido com a altura real (com a suavização acima, resolver
  // com a altura pedida deixava o pé atravessar o chão).
  const hipY = body.y;
  if (KK && t.fly < 0) {
    // Pé de apoio plantado ao lado da bola (o corpo passa por cima dele).
    const s = KK.sup, S = s ? 'R' : 'L';
    if (SUP.w > 0) {
      K.plantIK(s, SUP.f, SUP.s, SUP.y, hipY);
      K.take(s, SUP.w);
      c['an' + S] += (SUP.pitch - c['an' + S]) * SUP.w;
      c['am' + S] *= 1 - SUP.w;
    }
    if (KK.Lx !== undefined && KK.el > KK.T + 0.03) {
      // A perna do chute desce e pousa como o passo seguinte (pé parado no chão
      // até a corrida assumir): sem isso ela voltava para a corrida pelo ar.
      const K2 = KK.i ? 'R' : 'L', a = smooth(KK.tLandK - 0.09, KK.tLandK, KK.el);
      const wL = a * (1 - smooth(KK.tRel0 + 0.04, KK.D, KK.el));
      if (wL > 0) {
        const dx = KK.Lx - rx, dz = KK.Lz - rz;
        K.plantIK(KK.i, dx * cy + dz * sy, cy * dz - sy * dx, FOOT + 0.07 * (1 - a), hipY);
        K.take(KK.i, wL);
        c['an' + K2] += (0.08 * (1 - a) - c['an' + K2]) * wL;
        c['am' + K2] *= 1 - wL;
      }
    }
    if (p.role !== 'GK' && KK.Ax !== undefined && KK.el < KK.T + 0.1) {
      // Ajuste fino no contato: a diferença entre a perna prevista e a que alcança
      // a bola com a pose real, somada com peso em volta do contato (pequena:
      // não muda a velocidade do chicote).
      const w = Math.exp(-(((KK.el - KK.T) / 0.035) ** 2));
      if (w > 0.01) {
        const L = ankleIK(c, hipY, KK.i, KK.Ax, KK.Ay, KK.Az);
        K.th[KK.i] += (L.th - KK.thC) * w; K.kn[KK.i] += (L.kn - KK.knC) * w; K.hx[KK.i] += (L.hx - KK.hxC) * w;
      }
    }
  }
  if (lw > 0) {
    for (let i = 0; i < 2; i++) {
      if (i === kx) continue;
      const w = lw * (1 - rw[i]);
      if (w <= 0) continue;
      const F = v.feet[i];
      K.plantIK(i, F.f, F.s, F.y, hipY);
      K.take(i, w);
    }
  }
  for (const [i, f, s, w] of plants) {
    K.plantIK(i, f, s, FOOT, hipY);
    K.take(i, w);
  }
  // Último cuidado: nenhum tornozelo abaixo do chão. A perna que passa por
  // baixo do corpo (chute com o quadril baixo, giro) dobra o joelho em vez de
  // atravessar o gramado. (No cabeceio também: ele sai e volta do chão.)
  if (t.fly < 0 || p.action === 'header') {
    for (let i = 0; i < 2; i++) {
      // A cinemática inversa não conta o giro da perna (hy): mira, confere com a
      // direta e corrige o alvo pela diferença (duas voltas bastam).
      let a = K.ankleAt(i, ANK);
      if (hipY + a.y >= FOOT - 0.005) continue;
      let f0 = a.f, aim = FOOT;
      const s0 = a.s;
      // (No chute gerado só na subida da continuação: perto do pouso o pé já
      // desce para o chão de propósito, e o arco ali dava um salto na perna.)
      if (i === kx && p.kickT > 0 && (KK ? KK.el > KK.T + 0.03 && KK.el < KK.tLandK - 0.1 : p.kickDur - p.kickT > p.kickWind)) {
        aim = FOOT + 0.06;
        // Perna do chute na continuação, raspando o chão: em vez de pisar ali
        // (pareciam as duas pernas juntas), ela segue o arco para a frente, com o
        // mesmo comprimento, passando rente à grama.
        const sg = i ? 1 : -1, out = sg * (s0 - (sg * 0.1 + c.shift));
        const L2 = (a.f - c.fwdS) ** 2 + a.y * a.y + out * out, dy = hipY - aim;
        f0 = c.fwdS + Math.sqrt(Math.max(0, L2 - dy * dy - out * out));
      }
      for (let it = 0; it < 3; it++) {
        K.plantIK(i, f0, s0, aim, hipY);
        K.th[i] = IKO.th; K.kn[i] = IKO.kn; K.hx[i] = IKO.hx;
        a = K.ankleAt(i, ANK);
        const err = FOOT - (hipY + a.y);
        if (err < 0.002) break;
        aim += err;
      }
    }
  }
  // Tornozelos no mundo e a velocidade deles: o próximo gesto parte daqui.
  const aw = v.ankW || (v.ankW = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]);
  const av = v.ankV || (v.ankV = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]);
  for (let i = 0; i < 2; i++) {
    const a = K.ankleAt(i, ANK);
    const x = rx + a.f * cy - a.s * sy, z = rz + a.f * sy + a.s * cy, y = hipY + a.y;
    if (dt > 0 && v.ankInit) { const k = 0.5; av[i].x += ((x - aw[i].x) / dt - av[i].x) * k; av[i].z += ((z - aw[i].z) / dt - av[i].z) * k; av[i].y += ((y - aw[i].y) / dt - av[i].y) * k; }
    aw[i].x = x; aw[i].y = y; aw[i].z = z;
  }
  v.ankInit = true;
  return K;
}
