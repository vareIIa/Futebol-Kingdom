// Sem a bola: o que o corpo faz quando o lance é dos outros. Por camadas, da mais
// constante à mais rara:
//   jeito de cada um andar, trotar e cansar · ombros virados para o jogo · olhar que
//   varre o campo · base baixa de quem marca · mão no adversário · pedir e apontar ·
//   reações ao lance (react.js) · esperas (mãos na cintura, nos joelhos, palmas...).
//
// Nada aqui mexe nos pés: a passada é da locomoção (e o rumo do corpo, de lado ou
// de costas para onde ele anda, vem da simulação: sim/offball.js).
import { clamp } from '../../../sim/util.js';
import { lerp, smooth } from '../rig.js';
import { PlayerView } from '../view.js';
import { REG, touchBody } from './outros.js';
import { aim } from './reach.js';
import { clapHands, combHair, onFace, onHip, onSleeve, onThigh, pointTo, raised } from './hands.js';
import { bend, reactPose } from './react.js';

const TAU = Math.PI * 2;
const bell = (x) => Math.sin(Math.PI * clamp(x, 0, 1));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const SG = (i) => (i ? 1 : -1);

// Adversário mais perto (até r metros).
function nearOpp(p, r) {
  let best = null, bd = r;
  for (const q of REG.values()) {
    if (q.team === p.team || q.sentOff) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}
const arm = (t, i, w, sh, el, tw = 0.35) => {
  const S = i ? 'R' : 'L';
  t['sh' + S] = lerp(t['sh' + S], sh, w); t['el' + S] = lerp(t['el' + S], el, w); t['tw' + S] = lerp(t['tw' + S], tw, w);
};

// ---------- esperas ----------
// d: duração (s); walk: dá para fazer andando; f(v, t, w, T, D, i): w com entrada e
// saída, i = a mão que trabalha (sorteada). Pés plantados: lock.
const IDLES = {
  cintura: { d: 4.2, walk: true, f(v, t, w, T, D, i) {
    // As duas; ou uma só, a outra solta.
    const two = v.idleVar > 0.45, br = Math.sin(v.clock * 1.7);
    for (let j = 0; j < 2; j++) if (two || j === i) { arm(t, j, w, -0.3, 1.3, 1); onHip(v, j, w, br); }
    t.abd = lerp(t.abd, two ? 0.6 : 0.35, w); t.abA = lerp(t.abA, two ? 0 : -SG(i) * 0.25, w); t.nod += 0.03 * w;
  } },
  joelhos: { d: 3.6, f(v, t, w, T) { bend(v, t, w, Math.sin(v.clock * 3.1)); t.nod += 0.12 * Math.sin(T * 1.3) * w; } },
  palmas: { d: 1.5, walk: true, f(v, t, w, T) {
    arm(t, 0, w, 0.9, 1.1); arm(t, 1, w, 0.9, 1.1); clapHands(v, w, 0.5 - 0.5 * Math.cos(T * 11.5), 0.2, 0.35); t.nod += 0.06 * w;
  } },
  aponta: { d: 1.7, walk: true, f(v, t, w, T, D, i) {
    // Organiza: aponta o adversário mais perto, ou o espaço à frente.
    const q = v.idleQ, a = q ? Math.atan2(q.z - v.p.z, q.x - v.p.x) : v.p.facing + SG(i) * 0.6;
    const r = clamp(wrap(a - v.p.facing), -1.5, 1.5), j = r >= 0 ? 1 : 0, b = v.p.facing + r;
    arm(t, j, w, 1.2, 0.5); pointTo(v, j, w, Math.cos(b), -0.12 + 0.1 * Math.max(0, Math.sin(T * 8)), Math.sin(b), -1, 0, 0.51);
    t.head = lerp(t.head, r * 0.9, w); t.twist -= r * 0.16 * w;
  } },
  rosto: { d: 1.5, walk: true, f(v, t, w, T, D, i) {
    const x = lerp(0.04, -0.05, smooth(0.25, 0.8, T / D));
    arm(t, i, w, 1.2, 1.9); onFace(v, i, w, v.idleVar < 0.6 ? -0.025 : -0.12, x, 0.45); t.nod -= 0.12 * w;
  } },
  cabelo: { d: 1.6, walk: true, f(v, t, w, T, D, i) { arm(t, i, w, 1.6, 1.7); combHair(v, i, w, lerp(0.15, 1.4, smooth(0.25, 0.8, T / D))); t.nod += 0.1 * w; } },
  manga: { d: 1.6, walk: true, f(v, t, w, T, D, i) {
    const o = 1 - i; arm(t, o, w, 0.25, 0.6, 0.5); arm(t, i, w, 0.8, 1.6, 0.9); onSleeve(v, i, w, 0.012 * Math.sin(T * 11) * bell(T / D));
    t.head += SG(o) * 0.5 * w; t.nod -= 0.28 * w;
  } },
  calcao: { d: 1.6, walk: true, f(v, t, w, T) {
    const y = -0.03 * (0.5 - 0.5 * Math.cos(T * 9)); arm(t, 0, w, 0.05, 0.5); arm(t, 1, w, 0.05, 0.5); onThigh(v, 0, w, y); onThigh(v, 1, w, y); t.nod -= 0.15 * w;
  } },
  // Curva o tronco e puxa o meião.
  meiao: { d: 2.4, f(v, t, w, T, D, i) {
    const leg = i ? v.legR : v.legL, pull = 0.05 * smooth(0.35, 0.6, T / D);
    t.lean -= 1.3 * w; t.fwdS -= 0.16 * w; t.drop += 0.17 * w; t.nod += 0.2 * w; t.twist *= 1 - w;
    for (let j = 0; j < 2; j++) { const sg = SG(j); arm(t, j, w, 1.1, 0.3); aim(v, j, w, leg.knee, [0.012, -0.09 + pull, sg * 0.058], [0.25, -1, -sg * 0.1], [0, 0, -sg], [-0.2, 0.1, sg], 0.7, 0.6); }
  } },
  // Solta o corpo: quica na ponta dos pés, braços balançando.
  quica: { d: 1.8, f(v, t, w, T) {
    const b = Math.sin(T * 12); t.drop += (0.012 + 0.014 * b) * w; t.abd += 0.1 * w;
    t.shL += 0.14 * Math.sin(T * 12 + 1) * w; t.shR -= 0.14 * Math.sin(T * 12 + 1) * w;
  } },
  // Sacode uma perna solta no ar.
  sacode: { d: 1.4, free: true, f(v, t, w, T, D, i) {
    const S = i ? 'R' : 'L', q = Math.sin(T * 15) * bell(T / D);
    t['th' + S] += (0.3 + 0.1 * q) * w; t['kn' + S] -= (0.6 - 0.25 * q) * w; t.shift -= SG(i) * 0.045 * w; t.abd += 0.12 * w;
  } },
  // Gira os ombros e alonga o pescoço.
  ombros: { d: 2.4, walk: true, f(v, t, w, T, D, i) {
    const a = T * 5.2, u = T / D; t.shL += 0.2 * Math.sin(a) * w; t.shR += 0.2 * Math.sin(a + 0.4) * w; t.abd += 0.09 * (0.5 + 0.5 * Math.cos(a)) * w;
    t.sway += SG(i) * 0.08 * Math.sin(u * TAU) * w; t.head += SG(i) * 0.5 * Math.sin(u * TAU) * w; t.nod += 0.08 * w;
  } },
};
const FIELD = ['cintura', 'palmas', 'aponta', 'rosto', 'cabelo', 'manga', 'calcao', 'meiao', 'quica', 'sacode', 'ombros'];
const KEEPER = ['palmas', 'quica', 'cintura', 'aponta', 'ombros'];

function idles(v, t, dt, calm, stopped, opp) {
  const p = v.p, k = (r) => 1 - Math.exp(-r * dt);
  v.calmT = calm ? (v.calmT || 0) + dt : 0;
  if (!v.idleG && v.calmT > (stopped ? 0.4 : 0.9) && (v.idleCd = (v.idleCd ?? v.rand() * 3) - dt) <= 0) {
    // Cansado: cintura e joelhos. Senão, a mania de cada um com um pouco de acaso.
    const list = p.role === 'GK' ? KEEPER : FIELD, tired = v.tiredW || 0;
    let name = v.rand() < tired * 0.85 ? (v.rand() < 0.55 || v.sp > 0.5 ? 'cintura' : 'joelhos')
      : list[v.rand() < 0.5 ? v.style.idleBias % list.length : Math.floor(v.rand() * list.length)];
    if (name === v.idleName0) name = list[Math.floor(v.rand() * list.length)];
    if (v.sp < 0.5 || IDLES[name].walk) {
      v.idleG = IDLES[name]; v.idleName = v.idleName0 = name; v.idleClock = 0; v.idleVar = v.rand(); v.idleI = v.rand() < v.style.idleHand ? 1 : 0;
      v.idleEnd = v.idleG.d * (0.8 + 0.5 * v.rand()); v.idleQ = opp;
    }
    v.idleCd = (0.8 + v.rand() * 3.2) * (1 - 0.5 * tired);
  }
  const G = v.idleG;
  // (O que se faz parado acaba na hora em que ele resolve correr, não quando já está correndo.)
  const fica = calm && G && (G.walk || (v.sp < 0.9 && Math.hypot(p.tvx, p.tvz) < 1.2));
  v.idleW += ((fica ? 1 : 0) - v.idleW) * k(fica ? 6 : 14);
  if (!G) return 0;
  v.idleClock += dt;
  if (v.idleClock > v.idleEnd || (v.idleW < 0.01 && v.idleClock > 0.2)) { v.idleG = null; v.idleName = ''; return 0; }
  const w = v.idleW * smooth(0, 0.42, v.idleClock) * smooth(v.idleEnd, v.idleEnd - 0.45, v.idleClock);
  G.f(v, t, w, v.idleClock, v.idleEnd, v.idleI);
  return G.free || v.sp > 0.6 ? 0 : w; // pés travados (a perna sacudida fica livre)
}

export function offBallPose(v, t, dt, hasBall, ball, stopped) {
  const p = v.p, k = (r) => 1 - Math.exp(-r * dt), st = v.style;
  const free = p.action === 'none' && !(p.kickT > 0) && !hasBall && !(v.goalT > 0);
  const M = PlayerView.match, clear = free ? 1 : 0;
  const bd = Math.hypot(ball.x - p.x, ball.z - p.z);
  v.offW = (v.offW ?? clear) + (clear - (v.offW ?? clear)) * k(free ? 5 : 16);
  const off = v.offW;

  // ---- o jeito de cada um: andar gingado, duro ou largado; e o cansaço ----
  // (Fora do pique: do minuto 60 em diante pesa em quem tem menos fôlego; na carreira
  // vale também o desgaste, p.fit. Só o desenho: a simulação não muda.)
  const late = !M || p.role === 'GK' ? 0 : Math.max(smooth(60, 92, M.clock()) * clamp(1.15 - M.attr(p, 'stamina'), 0.2, 0.8), 0.8 * smooth(0.85, 0.5, p.fit)) * smooth(5, 2.6, v.sp);
  const tired = free ? Math.max(smooth(0.55, 0.15, p.stamina) * (0.6 + 0.4 * smooth(6, 2.6, v.sp)), late) : 0;
  v.tiredW = (v.tiredW ?? tired) + (tired - (v.tiredW ?? tired)) * k(1.5);
  const step = Math.sin(v.gait ? v.gait.lp : 0), walk = smooth(0.4, 1.1, v.sp) * (1 - smooth(2.1, 3, v.sp)) * off;
  if (walk > 0.01) {
    const G = st.walk, w = walk;
    t.sway += 0.035 * G.roll * step * w; t.twist += 0.07 * G.roll * step * w;
    t.lean += G.lean * w; t.nod += (G.nod + 0.02 * Math.cos(2 * (v.gait ? v.gait.lp : 0))) * w;
    t.shL *= 1 + (G.arms - 1) * w; t.shR *= 1 + (G.arms - 1) * w; t.abd += G.abd * w; t.elL += G.el * w; t.elR += G.el * w;
  }
  if (v.tiredW > 0.02) {
    // Tronco à frente, ombros caídos, cabeça baixa entre um olhar e outro, passo pesado.
    const w = v.tiredW * off, br = Math.sin(v.clock * 4.2);
    t.lean -= (0.13 + 0.02 * br) * w; t.nod -= (0.1 - 0.16 * Math.max(0, Math.sin(v.clock * 0.7 + p.id))) * w; t.sway += 0.05 * step * w;
    t.shL = lerp(t.shL, t.shL * 0.65 + 0.12, w); t.shR = lerp(t.shR, t.shR * 0.65 + 0.12, w); t.elL -= 0.2 * w; t.elR -= 0.2 * w; t.drop += (0.014 + 0.012 * Math.abs(step)) * w;
  }

  // ---- ombros virados para a bola (o quadril já vem aberto da simulação) ----
  const tb = free && v.toBall !== undefined ? clamp(v.toBall, -1.7, 1.7) : 0;
  const want = clamp(tb * 0.3, -0.38, 0.38) * smooth(0.6, 2, v.sp) * (1 - 0.6 * smooth(5, 7.5, v.sp)) * (1 - smooth(0.3, 0.8, Math.abs(v.up.q)));
  v.trkY = (v.trkY || 0) + (want - (v.trkY || 0)) * k(3.5);
  // (Só os ombros: o quadril e a cabeça ficam onde estão.)
  t.twist -= v.trkY; t.yawP -= 0.5 * v.trkY; t.head -= 0.5 * v.trkY;

  // ---- olhar: a bola; de vez em quando, rápido, o adversário, o espaço, o gol ----
  const opp = nearOpp(p, 9);
  scan(v, dt, free, bd, opp);

  // ---- pronto: com a bola viva por perto ninguém espera em pé como numa fila ----
  // Joelhos soltos, tronco à frente, cotovelos dobrados, olho no jogo (o quadril baixo e o peso passando de
  // uma perna para a outra são da locomoção, v.pronto).
  const vivo = free && !p.mood && !stopped && p.role !== 'GK' && (!M || M.phase === 'play');
  const pr = vivo ? smooth(32, 15, bd) : 0;
  v.pronto = (v.pronto || 0) + (pr - (v.pronto || 0)) * k(pr > (v.pronto || 0) ? 4 : 1.1);
  if (v.pronto > 0.01) {
    const w = v.pronto * off * (1 - smooth(2, 3.4, v.sp)), q = 1 - 0.4 * v.wg;
    t.lean -= 0.1 * q * w; t.nod += 0.08 * q * w; t.arco -= 0.04 * w; t.abd += 0.025 * q * w;
    for (const S of ['L', 'R']) { t['el' + S] = lerp(t['el' + S], Math.max(t['el' + S], 0.7 + 0.6 * st.elbow), 0.9 * q * w); t['sh' + S] -= 0.04 * w; t['tw' + S] = lerp(t['tw' + S], 0.3, w); }
  }

  // ---- marcando: base baixa, tronco à frente, braços prontos, pés vivos ----
  const poss = M ? M.possessionTeam() : -1;
  const def = free && poss >= 0 && poss !== p.team && p.role !== 'GK' && !stopped && !p.mood ? smooth(26, 13, bd) * smooth(6, 4, v.sp) : 0;
  v.defW = (v.defW || 0) + (def - (v.defW || 0)) * k(4);
  if (v.defW > 0.01) {
    const w = v.defW, still = 1 - smooth(0.4, 1.4, v.sp);
    t.drop += (0.035 + 0.02 * smooth(3.2, 1.9, v.sp) + 0.006 * Math.sin(v.clock * 9 + p.id) * still) * w; t.lean -= 0.1 * w; t.nod += 0.07 * w;
    t.abd += 0.05 * w; t.elL = lerp(t.elL, Math.max(t.elL, 0.8), w); t.elR = lerp(t.elR, Math.max(t.elR, 0.8), w);
  }

  // ---- marcação colada: a mão encosta no atacante ----
  const mk = p.mark && free && !(M && M.owner === p.mark) ? p.mark : null;
  if (mk) v.mkQ = mk;
  const q = v.mkQ, dm = q ? Math.hypot(q.x - p.x, q.z - p.z) : 9;
  // (Só bem perto, com o cotovelo dobrado: de mais longe era um braço esticado atrás do outro.)
  // (E só em quem está na frente ou ao lado, com o braço desse lado: para trás das costas ele atravessava o corpo.)
  const MA = v.markA || (v.markA = [0, 0]);
  if (q && (mk || v.markW > 0.01)) {
    const cf = Math.cos(p.facing), sf = Math.sin(p.facing), ux = (q.x - p.x) / (dm || 1), uz = (q.z - p.z) / (dm || 1), fr = smooth(-0.3, 0.1, cf * ux + sf * uz), s = cf * uz - sf * ux;
    for (let i = 0; i < 2; i++) {
      MA[i] += ((mk && dm < 1.05 ? fr * smooth(-0.1, 0.25, i ? s : -s) : 0) - MA[i]) * k(7);
      const w = MA[i] * smooth(1.15, 0.8, dm);
      if (!(w > 0.01)) continue;
      arm(t, i, w, 0.5, 1.0);
      touchBody(v, i, w, q, 1.08, Math.atan2(-uz, -ux) - q.facing); // no lado do corpo dele que está virado para cá
      t.drop += 0.02 * w;
    }
  }
  v.markW = Math.max(MA[0], MA[1]);

  // ---- ajeitando-se para receber: corpo baixo e aberto, olho na bola ----
  const recv = free && M && M.passTarget === p && bd < 14;
  v.recvW = (v.recvW || 0) + ((recv ? 1 : 0) - (v.recvW || 0)) * k(5);
  if (v.recvW > 0.01) {
    const w = v.recvW;
    t.drop += 0.03 * w; t.abd += 0.07 * w; t.lean -= 0.05 * w; t.nod += 0.05 * w;
  }

  // ---- pedir a bola: braço para cima, ou apontando onde quer (desmarque) ----
  // (No desmarque é uma vez só, na saída, e nem toda vez: quem corre precisa do braço, e no pique
  // não sobra nenhum. Quem acabou de tocar já mostrou onde quer: after.js.)
  const run = p.runT > 0 || p.runCue, rt = p.runDur - p.runT + 0.13 * (p.id % 5);
  // Parado ou no trote, um instante só: braço no alto, a mão baixa mostrando o pé, ou nem isso, só o olhar.
  // (O companheiro que o jogador mandou pedir levanta o braço sempre.)
  if (run && !v.runOn) { v.pede = v.rand() < 0.4; v.pedeK = Math.floor(v.rand() * 4); }
  v.runOn = run;
  const pede = !run && !!(p.call || p.callShort);
  if (pede && !v.pedeOn) { const r = v.rand(); v.pedeT = 0; v.pedeP = p.cueHuman || r < 0.4 ? 3 : r < 0.75 ? 2 : -1; }
  v.pedeOn = pede; v.pedeT = (v.pedeT || 0) + dt;
  const asks = run ? v.pede && !(p.depT >= 0) && rt < 0.7 && v.sp < 5.8 : pede && v.pedeP > 0 && v.pedeT < 0.8;
  if (asks && v.callW < 0.05) v.callK = !run ? v.pedeP : v.sp > 3 ? v.pedeK : 3;
  v.callW += ((free && asks && !p.mood ? 1 : 0) - v.callW) * k(9);
  if (v.callW > 0.01) {
    const w = v.callW, i = st.hand > 0 ? 1 : 0;
    if (v.callK < 3) {
      const a = Math.atan2(p.vz, p.vx), baixo = v.callK === 1, mao = v.callK === 2;
      // (Cotovelo dobrado: correndo ninguém estica o braço inteiro.)
      arm(t, i, w, baixo ? 0.8 : 1.0, 0.8);
      pointTo(v, i, w, Math.cos(a), (baixo ? -0.7 : mao ? -0.45 : -0.2) + 0.08 * Math.sin(v.clock * 9), Math.sin(a), mao ? 1 : -1, 0, 0.47);
    } else { const wv = Math.sin(v.clock * 7) * 0.05; arm(t, i, w, 2.3, 0.6); raised(v, i, w, 0.93, 0.16 + wv, 0.33 + wv); }
    t.nod += 0.08 * w;
  }

  // ---- reações e esperas ----
  const rw = reactPose(v, t, dt, free);
  // (Antes de a bola sair, quem manda no corpo é o aquecimento: aquece.js.)
  const calm = free && !p.mood && !(M && M.saida) && rw < 0.05 && !asks && !p.jockey && v.defW < 0.2 && v.sp < (stopped ? 3 : 2.3) && (stopped || bd > 14);
  return Math.max(idles(v, t, dt, calm, stopped, opp), v.sp < 0.6 ? rw * 0.8 : 0);
}

// Para onde olhar agora (v.lookYaw, rumo no mundo; null = a bola). view.js leva a
// cabeça até lá pela mesma mola; os olhos chegam antes (v.lookAt).
const LOOK = { x: 0, y: 0, z: 0 };
function scan(v, dt, free, bd, opp) {
  const p = v.p;
  v.scanT = (v.scanT ?? 0.6 + (p.id % 7) * 0.35) - dt;
  if (v.scanT <= 0) {
    // Quanto mais longe a bola, mais ele olha em volta.
    const far = smooth(8, 35, bd), r = v.rand();
    v.scanD = 0.42 + 0.5 * v.rand() * (0.4 + far); v.scanOn = free ? v.scanD : 0;
    v.scanT = v.scanD + 1.1 + (2.6 - 1.4 * far) * v.rand();
    v.scanQ = opp && r < 0.55 ? opp : null;
    v.scanA = r < 0.8 ? p.facing + (v.rand() < 0.5 ? -1 : 1) * (0.7 + 0.8 * v.rand()) : Math.atan2(p.vz, p.vx);
  }
  v.scanOn = Math.max(0, (v.scanOn || 0) - dt);
  if (!free || !(v.scanOn > 0) || p.mood) return;
  const q = v.scanQ, a = q ? Math.atan2(q.z - p.z, q.x - p.x) : v.scanA;
  if (Math.abs(wrap(a - p.facing)) > 1.9) return;
  v.lookYaw = a;
  LOOK.x = p.x + Math.cos(a) * 8; LOOK.z = p.z + Math.sin(a) * 8; LOOK.y = 1.5; // (um só por vez: lido em seguida por updateBody)
  v.lookAt = v.lookPt || (v.lookPt = { x: 0, y: 0, z: 0 }); Object.assign(v.lookPt, LOOK);
}
