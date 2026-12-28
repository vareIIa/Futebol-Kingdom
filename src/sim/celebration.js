// Fase de gol. Sem comemoração (o padrão), cada um solta o embalo e volta trotando, e a bola vai logo
// para o meio (celebSeca). Com ela (Match, comemora), a festa anda em campo, e quem marcou é de quem joga.
//
// Um ATOR (quem fez o gol; na carreira de jogador, também o personagem) obedece a comandos
// { mx, mz, len, corre, pede }. Eles vêm do controle, desde o apito (celebControle), ou de um
// roteiro (celebRoteiro): o da IA, e o de quem ainda não mexeu em nada. É uma máquina só: o que a
// IA faz, quem joga também pode fazer. Os gestos, os botões e o lado da câmera estão em festa.js;
// os companheiros e as comemorações em dupla e em grupo, em celebration-mates.js; o desenho, em
// render/anim/gestures/celebrate.js e juntos.js. Nada aqui usa o sorteio da partida.
//
// this.festa (só na fase de gol, com a comemoração ligada):
//   team, by (id de quem marcou), eu (id de quem a câmera segue e o controle comanda), lado (a
//   ponta do campo em que foi o gol), atraso (quem marcou caindo leva isso para levantar, s)
//   t (s desde o gol), fim (quando a festa ao vivo acaba), acabou, dono (o controle já mexeu)
//   nivel (que botão de cima está segurado) · atores · turma, modo, junto
//   (celebration-mates.js)
// Campos do jogador (player.js), que o desenho lê:
//   celeb      'scorer' (ator) | 'mate' | 'down' (do time que sofreu)
//   celebPhase do ator: 'levanta' (ainda caído do chute) | 'solto' (anda sob comando) | 'freia' |
//              'gesto' (parado, de joelhos ou sentado) | 'embalo' e 'slide' (deslize) | 'agacha',
//              'ar' e 'pousa' (salto) | 'sobe' (levantando do gramado) | 'junto'
//              (e 'sai': quem sofreu abrindo espaço)
//   celebF     s nessa fase · celebT s desde o gol
//   celebKind  gesto em curso ('' = nenhum) · celebN conta os gestos (mudou: o desenho troca de um
//              para o outro) · celebD quanto ele dura · celebS há quanto tempo (nos de dupla,
//              negativo: quanto falta para o encontro)
//   celebY     altura dos pés acima do gramado (m)
//   celebRole, celebQ: o jeito do companheiro e com quem ele está
import { Math } from '../core/mat.js';
import { FESTA as K, PLAYER } from '../config.js';
import { HL, HW, GHW, QUADRA } from './campo.js';
import { angleDiff, clamp } from './util.js';
import { ritmo } from './motion.js';
import { attackDir } from './sides.js';
import { updateQueda } from './queda.js';
import { atePe, updateAcro } from './acrobatics.js';
import { ANALOGICO, CAM_D, GESTOS, fase, gestoDoBotao, gesto, ladoDaCamera, marcaDe } from './festa.js';
import { celebrationMates } from './celebration-mates.js';

const G = 9.81;

const noAr = (p) => p.celebPhase === 'ar' || p.celebY > 0.01;
const VOLTA = 12; // sem comemoração: para onde quem marcou começa a voltar (m)

export const celebrationMethods = {
  ...celebrationMates,

  // Gol de `team`; lt: último a tocar na bola.
  startCelebration(team, lt) {
    let sc = lt && lt.team === team && lt.role !== 'GK' && !lt.sentOff ? lt : null;
    if (!sc) sc = this.nearestOutfield(team, this.ball.x, this.ball.z, null); // gol contra: o mais perto
    const F = this.festa = !this.comemora ? null : {
      team, by: sc ? sc.id : -1, eu: sc ? sc.id : -1, lado: Math.sign(this.ball.x) || 1, atraso: 0,
      t: 0, fim: K.vivo * (QUADRA ? K.quadra : 1), acabou: false, dono: false, nivel: 0, atores: [], turma: [], modo: '', modoT: 0, junto: null,
    };
    for (const p of this.players) {
      p.celeb = ''; p.celebKind = ''; p.celebPhase = ''; p.celebRole = ''; p.celebQ = -1;
      p.celebT = p.celebS = p.celebF = p.celebD = p.celebY = p.celebN = 0;
      if (p.sentOff) continue;
      p.celeb = p.team !== team ? 'down' : F ? 'mate' : '';
      // Quem vai andar: alguns passos de volta para o próprio campo.
      const dir = attackDir(p.team);
      p.celebX = clamp(p.x - dir * (p.celeb ? 4 : VOLTA), -HL + 1.5, HL - 1.5); p.celebZ = clamp(p.z * 0.92, -HW + 1.5, HW - 1.5);
    }
    if (!F) return;
    if (!sc) { this.phaseT = F.fim + K.resto; return; }
    // Quem o controle comanda: quem marcou; na carreira, o personagem, tenha ele marcado ou não.
    const h = this.hum[team][0] || null, solo = h && h.lock ? this.soloPlayer(h) : null, u = h && (!h.lock || solo) ? h : null;
    if (solo && !solo.sentOff) F.eu = solo.id;
    if (u) { u.controlled = this.players[F.eu]; F.fim = K.humano * (QUADRA ? K.quadra : 1); }
    this.celebAtorNovo(sc, F.eu === sc.id ? u : null);
    if (F.eu !== sc.id) this.celebAtorNovo(this.players[F.eu], u);
    if (sc.action === 'acro') F.atraso = atePe(sc); // ainda no ar
    else if (sc.action === 'queda') {
      if (sc.quedaT < sc.quedaS - 0.3) { sc.quedaF -= sc.quedaS - sc.quedaT - 0.3; sc.quedaS = sc.quedaT + 0.3; } // (viu entrar: levanta já)
      F.atraso = Math.max(0, sc.quedaF - sc.quedaT);
    }
    F.fim += F.atraso; this.phaseT = F.fim + K.resto;
    this.celebTurma(sc);
  },

  // Põe p sob comando. meu: o humano (humanos.js) que o comanda, ou null (até ele mexer, segue o roteiro).
  celebAtorNovo(p, meu) {
    p.celeb = 'scorer'; fase(p, p.busy && (p.action === 'acro' || p.action === 'queda') ? 'levanta' : 'solto');
    const A = { p, meu, C: { mx: 0, mz: 0, len: 0, corre: false, pede: '' }, quer: '', querT: 0, vai: '', depois: '', depoisT: 0, largou: false, rumo: 0, vy: 0, f0: 0, giro: 0, antes: [true, true, true, true], pux: true, plano: null };
    A.plano = this.celebPlano(p);
    this.festa.atores.push(A);
  },

  updateCelebration(dt) {
    const F = this.festa;
    if (!F) { this.celebSeca(dt); return; }
    F.t += dt;
    for (const A of F.atores) this.celebComando(A, A.meu ? A.meu.input : null, dt);
    // (Primeiro quem comanda: o companheiro chamado neste passo já anda com ele, em celebJunto.)
    for (const A of F.atores) if (this.celebCaido(A.p, dt)) this.celebAtor(A, dt);
    for (const p of this.players) if (p.celeb !== 'scorer' && !p.sentOff && this.celebCaido(p, dt)) { if (p.celeb === 'down') this.celebDown(p, dt); else this.celebMate(p, dt); }
    if (F.junto) this.celebJunto(dt);
    this.celebArruma(dt);
    this.celebApart();
    for (const p of this.players) {
      if (p.sentOff) continue;
      this.celebLimite(p);
      // Passada (o desenho mexe as pernas por ela); deslizando, no ar e nas costas de alguém não há passo.
      if (p.celebPhase !== 'slide' && !noAr(p)) p.stride += ritmo(p) * dt;
    }
    // A festa ao vivo acaba na hora marcada (ou quando quem joga pula); o corte vem K.resto depois.
    if (F.acabou) return;
    if (F.t >= F.fim) { F.acabou = true; this.phaseT = K.resto; } else this.phaseT = Math.max(this.phaseT, K.resto);
  },

  // Os relógios de p e o que ainda o prende: o chute no ar, a queda, o mergulho do goleiro. true: está livre para andar.
  celebCaido(p, dt) {
    const J = this.festa && this.festa.junto;
    p.celebT += dt; p.celebF += dt;
    if (p.action === 'acro') { updateAcro(p, dt); return false; }
    if (p.action === 'queda') { updateQueda(this, p, dt); if (p.action === 'queda') return false; }
    if (p.celebPhase === 'levanta') fase(p, 'solto');
    if (p.celeb === 'down' && p.role === 'GK' && this.celebBeaten(p, dt)) return false;
    p.action = 'none';
    return !(J && (J.a === p || J.b === p));
  },

  // Pula o que falta da comemoração (botão de Start; no gol do outro time, qualquer um).
  celebPula() { if (this.festa && !this.festa.acabou) this.festa.fim = Math.min(this.festa.fim, this.festa.t); },
  // Quem joga está comandando alguém nesta comemoração?
  celebMinha() { const F = this.festa; return !!F && F.atores.some((A) => A.meu); },

  // ---------- comandos ----------

  celebComando(A, input, dt) {
    const C = A.C, F = this.festa;
    C.mx = C.mz = C.len = 0; C.corre = false; C.pede = '';
    if (A.meu && input) this.celebControle(A, input);
    if (!A.meu || !F.dono) this.celebRoteiro(A, dt);
    if (C.pede) { A.quer = C.pede; A.querT = K.buffer; }
    if (A.quer && (A.querT -= dt) <= 0) A.quer = '';
    if (C.len < 0.3) A.largou = true;
  },

  // Direcional anda (na direção da tela: session.js gira para a câmera), corrida acelera, os quatro
  // botões e o analógico direito pedem gestos.
  celebControle(A, input) {
    const C = A.C, F = this.festa, p = A.p;
    const mx = input.moveX || 0, mz = input.moveZ || 0, len = Math.min(1, Math.hypot(mx, mz));
    const n = F.nivel = input.closeHeld ? 3 : input.finesseHeld ? 2 : input.chipHeld ? 1 : 0;
    const B = [input.passHeld, input.shootHeld, input.lobHeld, input.throughHeld], E = [input.passPressed, input.shootPressed, input.lobPressed && !input.switchPressed, input.throughPressed];
    // (Botão que já vinha apertado do chute não conta: só o aperto novo.)
    for (let i = 0; i < 4; i++) { if (E[i] || (B[i] && !A.antes[i])) C.pede = gestoDoBotao(p, n, i); A.antes[i] = !!B[i]; }
    const ax = input.aimX || 0, az = input.aimZ || 0, a = Math.hypot(ax, az);
    if (a > 0.7 && !A.pux) C.pede = ANALOGICO[Math.abs(ax) > Math.abs(az) ? (ax > 0 ? 'direita' : 'esquerda') : az > 0 ? 'baixo' : 'cima'];
    A.pux = a > (A.pux ? 0.35 : 0.7);
    if (len > 0.3 || C.pede) {
      F.dono = true; // dali em diante é tudo dele
      F.fim = Math.min(K.teto + F.atraso, Math.max(F.fim, F.t + (C.pede ? Math.min(6, GESTOS[C.pede].dura) + 1.2 : K.estica)));
    }
    if (!F.dono) return;
    if (len > 0.12) { C.mx = mx; C.mz = mz; C.len = len; }
    C.corre = !!input.sprint;
  },

  // Roteiro: corre para a torcida mais perto, faz a comemoração dele, faz outra se der tempo e
  // chama o abraço. Na carreira, o personagem que não marcou corre até quem marcou.
  celebPlano(p) {
    const F = this.festa, sc = this.players[F.by], marca = marcaDe(p), M = GESTOS[marca];
    if (p !== sc) return { segue: sc, passo: 0, marca: 'abraco', t: 0 };
    // Bandeira de escanteio mais perto (gol de perto) ou a lateral; quem vai parar para fazer o
    // gesto não vai tão longe.
    const sx = Math.sign(p.x) || 1, sz = Math.sign(p.z) || (p.id & 1 ? 1 : -1);
    const tx = Math.abs(p.x) > HL - 24 ? sx * (HL - 3) : p.x + sx * 6, tz = sz * (HW - 3), dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
    const L = Math.min(d, M.modo === 'solto' ? 16 : M.modo === 'desliza' ? 14 : 10);
    return { x: p.x + dx / d * L, z: p.z + dz / d * L, passo: 0, marca, outra: ['soco', 'abraco', 'ceu', 'ouvido', 'coracao'][p.id % 5], t: 0 };
  },
  celebRoteiro(A, dt) {
    const p = A.p, C = A.C, R = A.plano, M = GESTOS[R.marca].modo, F = this.festa;
    let tx = R.x, tz = R.z, perto = 0.9;
    if (R.segue) { const q = R.segue; tx = q.x; tz = q.z; perto = 1.6; }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1, anda = d > perto && (R.segue || p.celebT < 3.4 + F.atraso);
    if (anda) { C.mx = dx / d; C.mz = dz / d; C.len = clamp(0.3 + (d - perto) / 4, 0, 1); C.corre = d > 6; }
    if (p.celebPhase !== 'solto') return;
    const livre = p.celebKind === '' && p.celebF > 0.35;
    if (R.passo === 0) {
      const hora = R.segue ? d < 6 : M === 'solto' ? p.celebT > 0.55 + F.atraso : M === 'desliza' ? p.celebT > 0.7 + F.atraso && d < 8.5 : M === 'salta' ? d < 3.4 : !anda;
      if (hora || (!R.segue && p.celebT > 2.6 + F.atraso)) { C.pede = R.marca; R.passo = 1; }
    } else if (!R.segue && livre && !anda) {
      // Parou e a dele já acabou: chama o abraço de quem chegou; sozinho, outro gesto.
      const n = F.turma.filter((T) => Math.hypot(T.p.x - p.x, T.p.z - p.z) < 4).length;
      if (R.passo === 1 && n > 1 && F.t < F.fim - 1) { C.pede = 'grupo'; R.passo = 3; } else if (R.passo === 1) { C.pede = R.outra; R.passo = 2; } else if (R.passo === 2 && n > 1) { C.pede = 'grupo'; R.passo = 3; }
    }
  },

  // ---------- quem é comandado ----------

  celebAtor(A, dt) {
    const p = A.p, C = A.C, F = this.festa, k = p.celebKind, D = GESTOS[k], az = ladoDaCamera(p.x, p.z, F.lado);
    p.pressa = 1; p.celebS += dt;
    if (A.quer && this.celebPode(p)) { const q = A.quer; A.quer = ''; this.celebComeca(A, q); }
    else if (A.depois) this.celebChegaram(A, dt);
    if (p.celebPhase === 'junto') return; // (dali em diante é celebJunto)
    // O direcional interrompe um gesto parado; quem já vinha com ele empurrado precisa soltar antes
    // (ou insistir), senão nenhum gesto pedido na corrida chegaria a acontecer.
    const empurra = C.len > 0.5, sai = (t) => empurra && p.celebF > (A.largou ? t : t + 0.9);
    switch (p.celebPhase) {
      case 'solto':
        if (p.celebKind && p.celebS >= p.celebD) gesto(this, p, '');
        this.celebAnda(A, C.len * (C.corre ? K.corre : K.anda), dt);
        if (C.len < 0.12 && p.speed < 1) this.faceAng(p, az, dt, 0.6); // parado, vira para a câmera
        break;
      case 'freia':
        this.steer(p, 0, 0, 0, dt);
        if (p.speed < 2.6) this.faceAng(p, az, dt, 1);
        if (p.speed < 1.1 && Math.abs(angleDiff(p.facing, az)) < 1.3) { gesto(this, p, A.vai); fase(p, 'gesto'); }
        break;
      case 'gesto':
        this.steer(p, 0, 0, 0, dt);
        if (!D.chao) this.faceAng(p, az, dt, 0.8);
        if (p.celebS < p.celebD && !sai(D.solta)) break;
        if (D.chao) fase(p, 'sobe'); else { gesto(this, p, ''); fase(p, 'solto'); }
        break;
      case 'sobe':
        this.steer(p, 0, 0, 0, dt);
        if (p.celebF >= K.sobe[k]) { gesto(this, p, ''); fase(p, 'solto'); }
        break;
      case 'embalo':
        if (C.len > 0.3) A.rumo += clamp(angleDiff(A.rumo, Math.atan2(C.mz, C.mx)), -4 * dt, 4 * dt);
        C.mx = Math.cos(A.rumo); C.mz = Math.sin(A.rumo);
        this.celebAnda(A, K.corre + 0.6, dt);
        // Cai de joelhos embalado; sem campo para embalar, ali mesmo.
        if (p.celebF > 0.12 && (p.speed >= K.embalo[0] || p.celebF > K.embalo[1])) { gesto(this, p, 'joelho'); fase(p, 'slide'); this.events.push({ type: 'celebra', kind: 'joelho', fase: 'desliza', id: p.id, team: p.team }); }
        break;
      case 'slide': {
        const s = p.speed, a = Math.atan2(p.vz, p.vx), g = C.len > 0.3 ? clamp(angleDiff(a, Math.atan2(C.mz, C.mx)), -K.curva * dt, K.curva * dt) : 0;
        p.vx = Math.cos(a + g) * s; p.vz = Math.sin(a + g) * s;
        const ns = this.celebCoast(p, K.desliza, dt);
        if (s > 0.8) this.faceAng(p, a, dt, 0.8);
        if (ns < 0.12) { fase(p, 'gesto'); p.celebD = p.celebS + K.ajoelhado; }
        break;
      }
      case 'arma': // vem correndo: encurta a passada até dar para juntar os pés
        this.steer(p, p.vx, p.vz, K.arma[0] - 0.4, dt);
        if (p.speed <= K.arma[0] || p.celebF > K.arma[1]) fase(p, 'agacha');
        break;
      case 'agacha':
        this.celebCoast(p, 6, dt);
        if (p.celebF >= K.agacha) this.celebSalta(A, az);
        break;
      case 'ar': {
        const T = 2 * K.salto / G, u = clamp(p.celebF / (0.94 * T), 0, 1);
        this.celebCoast(p, 0.5, dt);
        A.vy -= G * dt; p.celebY = Math.max(0, p.celebY + A.vy * dt);
        p.facing = A.f0 + A.giro * (0.35 * u + 0.65 * u * u * (3 - 2 * u));
        if (p.celebY <= 0 && A.vy < 0) { p.celebY = 0; fase(p, 'pousa'); this.events.push({ type: 'celebra', kind: 'salto', fase: 'pousa', id: p.id, team: p.team }); }
        break;
      }
      case 'pousa':
        this.celebCoast(p, 15, dt);
        if (p.celebF >= K.pose || sai(D ? D.solta : 0.5)) { gesto(this, p, ''); fase(p, 'solto'); }
        break;
      default: fase(p, 'solto');
    }
  },

  // Dá para começar outro gesto agora? No gramado, o pedido faz ele levantar primeiro.
  celebPode(p) {
    switch (p.celebPhase) {
      case 'solto': return !p.celebKind || p.celebS > 0.18;
      case 'freia': case 'embalo': return true;
      case 'pousa': return p.celebF > 0.35;
      case 'gesto':
        if (GESTOS[p.celebKind] && GESTOS[p.celebKind].chao) { if (p.celebF > 0.4) fase(p, 'sobe'); return false; }
        return p.celebS > 0.25;
      default: return false;
    }
  },

  celebComeca(A, k) {
    const p = A.p;
    A.depois = '';
    // Ninguém por perto: chama a galera, e o gesto acontece quando ela chegar.
    if (GESTOS[k].modo === 'junto') { if (this.celebChama(A, k)) return; A.depois = k; A.depoisT = K.chamado; k = 'abraco'; }
    const modo = GESTOS[k].modo;
    A.largou = A.C.len < 0.3; A.vai = k;
    if (modo === 'solto') { gesto(this, p, k); if (p.celebPhase !== 'solto') fase(p, 'solto'); return; }
    if (modo === 'salta') { gesto(this, p, k); fase(p, p.speed > K.arma[0] ? 'arma' : 'agacha'); return; }
    if (p.celebKind) gesto(this, p, '');
    if (modo === 'desliza') { A.rumo = p.speed > 1 ? Math.atan2(p.vz, p.vx) : A.C.len > 0.3 ? Math.atan2(A.C.mz, A.C.mx) : p.facing; fase(p, 'embalo'); } else fase(p, 'freia');
  },

  // Os que ele chamou já estão por perto? (Correndo ele ainda não quis parar.)
  celebChegaram(A, dt) {
    const p = A.p, F = this.festa, k = A.depois;
    if ((A.depoisT -= dt) <= 0) { A.depois = ''; return; }
    if (F.acabou || p.celebPhase !== 'solto' || p.celebS < 0.7 || A.C.len > 0.5) return;
    const n = F.turma.filter((T) => Math.hypot(T.p.x - p.x, T.p.z - p.z) < (k === 'grupo' ? 4.5 : 9)).length;
    if (n >= (k === 'grupo' ? 2 : 1) && this.celebChama(A, k)) { A.depois = ''; F.fim = Math.min(K.teto + F.atraso, Math.max(F.fim, F.t + Math.min(6, GESTOS[k].dura) + 1.2)); }
  },

  // Sai do chão: a volta termina de frente para a câmera. Quem já está quase de frente dá a volta inteira.
  celebSalta(A, az) {
    const p = A.p;
    let g = angleDiff(p.facing, az);
    if (Math.abs(g) < 1.2) g += (g >= 0 ? -1 : 1) * 2 * Math.PI;
    A.vy = K.salto; A.f0 = p.facing; A.giro = g; p.celebY = 0;
    fase(p, 'ar');
  },

  // ---------- andar ----------

  // Anda no rumo do comando sem bater na beira do que é dele: chegando ao limite, perde só o que ia para fora.
  celebAnda(A, speed, dt) {
    const p = A.p, C = A.C, l = Math.hypot(C.mx, C.mz) || 1;
    let vx = C.mx / l * speed, vz = C.mz / l * speed;
    const freio = (d) => Math.sqrt(2 * 7 * Math.max(0, d - 0.1)), fora = QUADRA ? -0.5 : K.fora, lx = Math.abs(p.z) < GHW + 1.6 ? HL - 0.5 : HL + fora, lz = HW + fora;
    vx = clamp(vx, -freio(p.x + lx), freio(lx - p.x)); vz = clamp(vz, -freio(p.z + lz), freio(lz - p.z));
    this.steer(p, vx, vz, Math.hypot(vx, vz), dt);
  },

  // Quem comemora sai um pouco do campo, mas não entra no gol; os outros ficam nas linhas.
  // (Quem já estava além, na rede, não é empurrado.)
  celebLimite(p) {
    const fora = !QUADRA && (p.celeb === 'scorer' || p.celeb === 'mate') ? K.fora : -0.4, gol = Math.abs(p.z) < GHW + 1.2;
    const lx = Math.max(HL + fora, Math.abs(p.px)), lz = Math.max(HW + fora, Math.abs(p.pz));
    if (gol && Math.abs(p.x) > HL - 0.4 && Math.abs(p.px) > HL - 0.4 && Math.abs(p.pz) >= GHW + 1.2) p.z = Math.sign(p.pz) * (GHW + 1.2); // (vinha por trás: para na trave)
    else if (gol) p.x = clamp(p.x, -Math.max(HL - 0.4, Math.abs(p.px)), Math.max(HL - 0.4, Math.abs(p.px)));
    p.x = clamp(p.x, -lx, lx); p.z = clamp(p.z, -lz, lz);
  },

  // Freia suave até parar em (tx, tz): velocidade que ainda dá para frear a dec m/s².
  celebGo(p, tx, tz, top, dec, dt, tol = 0.25) {
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d < tol) { this.steer(p, 0, 0, 0, dt); return d; }
    this.steer(p, dx, dz, Math.min(top, Math.sqrt(2 * dec * Math.max(0, d - tol * 0.8))), dt);
    return d;
  },

  // Sem passos: a velocidade cai a dec m/s² (freada no fim da corrida, deslize, salto).
  celebCoast(p, dec, dt) {
    const s = p.speed, ns = Math.max(0, s - dec * dt);
    if (s > 1e-4) { p.vx *= ns / s; p.vz *= ns / s; }
    p.tvx = p.vx; p.tvz = p.vz;
    p.x += p.vx * dt; p.z += p.vz * dt;
    return ns;
  },

  // ---------- quem sofreu ----------

  // Goleiro vencido: o mergulho segue até o chão (e quem foi pego no contrapé cai
  // atrasado, com a bola já na rede); fica deitado e se levanta devagar.
  celebBeaten(p, dt) {
    if (p.celebT <= dt * 1.5 && !p.busy && Math.abs(this.ball.z - p.z) > 0.9) this.startDive(p, this.ball.z, 0.35, clamp(this.ball.y, 0.3, 1.6));
    if (p.action !== 'dive' && !(p.downT > 0)) return false;
    p.actionT -= dt;
    if (p.action === 'dive') { this.updateDive(p, dt); if (p.action !== 'dive') p.actionT = p.downT = p.downT0 = 2.3; }
    return true;
  },

  // Sem comemoração: cada um acaba o que fazia (o chute no ar, a queda, o mergulho), solta o embalo do
  // lance no seu tempo e volta trotando; quem sofreu, cabisbaixo.
  celebSeca(dt) {
    for (const p of this.players) if (!p.sentOff && this.celebCaido(p, dt)) { if (p.celeb) this.celebDown(p, dt); else this.celebVolta(p, dt); }
    this.celebApart();
    for (const p of this.players) { if (p.sentOff) continue; this.celebLimite(p); p.stride += ritmo(p) * dt; }
  },
  celebVolta(p, dt) {
    p.pressa = 0.25;
    if (p.role === 'GK') this.steer(p, 0, 0, 0, dt);
    else if (p.celebT < 0.4 + (p.id % 5) * 0.12) this.celebCoast(p, 4, dt);
    else this.celebGo(p, p.celebX, p.celebZ, PLAYER.jogSpeed * 0.75, 3, dt);
  },

  // Quem sofreu não fica no meio da festa nem na frente da câmera: sai de lado, sem pressa ('sai').
  celebAbre(p) {
    const L = this.festa && this.celebCentro();
    if (!L) return false;
    if (p.celebPhase === 'sai') { if (Math.hypot(p.celebX - p.x, p.celebZ - p.z) > 0.5 && p.celebF < 4) return true; fase(p, ''); }
    const az = ladoDaCamera(L.x, L.z, this.festa.lado), c = Math.cos(az), n = Math.sin(az), dx = p.x - L.x, dz = p.z - L.z;
    const f = dx * c + dz * n, l = dz * c - dx * n; // na direção da câmera, e de lado
    if (Math.hypot(dx, dz) > 4 && !(f > 0 && f < CAM_D + 1 && Math.abs(l) < 2)) return false;
    const tl = (l >= 0 ? 1 : -1) * 6, tf = clamp(f - 1, -4, 5);
    p.celebX = clamp(L.x + c * tf - n * tl, -HL + 1, HL - 1); p.celebZ = clamp(L.z + n * tf + c * tl, -HW + 1, HW - 1);
    fase(p, 'sai');
    return true;
  },

  // Time que sofreu: freia sem tranco; um em cada três ainda anda uns passos de volta, cabisbaixo;
  // os outros ficam. Se a festa do outro lado se estica, todos vão voltando para o próprio campo.
  celebDown(p, dt) {
    p.pressa = 0.25;
    if (p.celebT < 1.1 && p.speed > 0.15) { this.celebCoast(p, 6, dt); return; }
    if (p.role === 'GK') { this.steer(p, 0, 0, 0, dt); return; }
    if (this.celebAbre(p)) { this.celebGo(p, p.celebX, p.celebZ, 1.7, 2, dt, 0.4); return; }
    const dir = attackDir(p.team), volta = 3.8 + (p.id * 7 % 10) * 0.24;
    if (p.celebT > volta) { const x = clamp(p.homeX * HL * 0.8, -HL + 8, -3) * dir; this.celebGo(p, x, p.homeZ * HW * 0.8 * dir, 1.35 + 0.25 * (p.id % 3) / 2, 2, dt, 0.6); return; }
    if (p.id % 3 === 0 && p.celebT < 3.6) { this.celebGo(p, p.celebX, p.celebZ, 1.2, 2, dt); return; }
    this.steer(p, 0, 0, 0, dt);
  },
};
