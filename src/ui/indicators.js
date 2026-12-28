// Indicadores de leitura de jogo, discretos:
// - seta no chão do jogador controlado, na direção do direcional (ou do corpo);
//   carregando o chute ela cresce e esquenta de cor, e depois do segundo aperto diz se foi na hora;
// - marcador sobre o companheiro que vai receber o passe (prévia fraca antes do
//   toque, cheia depois);
// - número e posição acima do jogador controlado (rótulo em HTML); fora do
//   quadro, o rótulo encosta na borda da tela e aponta para ele;
// - bola fora do quadro: seta na borda, do lado em que ela está.
// - o outro humano (dois na partida): anel no pé e nome em cima, na cor dele;
// - na quadra sem goleiro, armando o chute de longe demais: "De longe não vale".
// Na carreira de jogador (match.lock), mais três:
// - zona da função no chão, que só aparece quando ele se afasta dela;
// - linha de impedimento, quando ele está à frente dela com o time em posse;
// - pedido de bola: onda no chão ao pedir, verde se atendido; recusado, o rótulo
//   diz o motivo.
import * as THREE from 'three';
import { attackDir } from '../sim/sides.js';
import { angleDiff } from '../sim/util.js';

const ROLE = { GK: 'GOL', DF: 'DEF', MF: 'MEI', FW: 'ATA' };
const WHY = { marcado: 'Marcado', longe: 'Longe demais', perto: 'Perto demais', impedido: 'Impedido', girando: 'Sem ângulo', '': 'Não deu' };
const NO_TEMPO = [0, 0.13, 0.36]; // matiz da seta depois do chute no tempo: cedo ou tarde, quase, na hora
const _p = new THREE.Vector3();

export class Indicators {
  constructor(scene, camera) {
    this.camera = camera;
    // Seta: triângulo + haste num só formato plano.
    const sh = new THREE.Shape();
    sh.moveTo(0.95, 0); sh.lineTo(0.62, 0.24); sh.lineTo(0.62, 0.08); sh.lineTo(0.0, 0.08);
    sh.lineTo(0.0, -0.08); sh.lineTo(0.62, -0.08); sh.lineTo(0.62, -0.24); sh.closePath();
    const geo = new THREE.ShapeGeometry(sh);
    geo.rotateX(-Math.PI / 2); // deitada no chão, apontando para +x
    geo.translate(0.75, 0, 0);
    this.arrowMat = new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.75, depthWrite: false });
    this.arrow = new THREE.Mesh(geo, this.arrowMat);
    this.arrow.renderOrder = 2;
    this.arrow.visible = false;
    scene.add(this.arrow);

    // Marcador do receptor: losango que flutua acima da cabeça.
    this.markMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.9, depthTest: false });
    this.mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), this.markMat);
    this.mark.scale.set(1, 1.6, 1);
    this.mark.renderOrder = 3;
    this.mark.visible = false;
    scene.add(this.mark);
    // Anel no chão do receptor, mais fácil de ver de longe.
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.5, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 28), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 2;
    this.ring.visible = false;
    scene.add(this.ring);

    // Ponto mirado (mira livre e bola parada).
    this.aimMat = new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.4, depthWrite: false });
    this.aim = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 28), this.aimMat);
    this.aim.rotation.x = -Math.PI / 2;
    this.aim.renderOrder = 2;
    this.aim.visible = false;
    scene.add(this.aim);

    // Companheiro acionado com LB (corrida: seta pequena no chão para onde ele
    // corre, laranja) ou RB (vem buscar: anel pequeno, verde). Some quando o
    // comando acaba.
    this.cueMat = new THREE.MeshBasicMaterial({ color: 0xffa64a, transparent: true, opacity: 0.55, depthWrite: false });
    const cueGeo = new THREE.ShapeGeometry(sh);
    cueGeo.rotateX(-Math.PI / 2);
    cueGeo.translate(0.55, 0, 0);
    this.cueArrow = new THREE.Mesh(cueGeo, this.cueMat);
    this.cueArrow.scale.set(0.8, 1, 0.8);
    this.cueArrow.renderOrder = 2;
    this.cueArrow.visible = false;
    scene.add(this.cueArrow);
    this.cueRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 24), this.cueMat);
    this.cueRing.rotation.x = -Math.PI / 2;
    this.cueRing.renderOrder = 2;
    this.cueRing.visible = false;
    scene.add(this.cueRing);

    this.flat = (geo, color, order = 1) => {
      const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }));
      m.renderOrder = order; m.visible = false; m.position.y = 0.03;
      scene.add(m);
      return m;
    };
    this.zone = this.flat(new THREE.RingGeometry(3.7, 4, 48), 0xffffff);
    this.offside = this.flat(new THREE.PlaneGeometry(0.14, 16), 0xff6a5a);
    this.wave = this.flat(new THREE.RingGeometry(0.9, 1, 40), 0xffe14a, 2);
    this.waveT = 9; this.note = ''; this.noteT = 0; this.asked = null;

    this.label = document.getElementById('plabel');
    this.labelText = '';
    // O outro humano da partida.
    this.par = this.flat(new THREE.RingGeometry(0.46, 0.6, 32), 0xffffff, 2);
    this.parNome = document.createElement('div');
    this.parNome.className = 'par-nome';
    if (this.label && this.label.parentNode) this.label.parentNode.appendChild(this.parNome);
    this.gente = []; // [{ nome, cor }] na ordem de match.users (session.js, spec.gente)
    this.matiz = 0.15; // da seta: a cor de quem joga aqui
    // Seta da bola fora do quadro.
    this.ballTip = document.createElement('div');
    this.ballTip.setAttribute('aria-hidden', 'true');
    this.ballTip.style.cssText = 'position:fixed;left:0;top:0;width:34px;height:34px;pointer-events:none;opacity:0;transition:opacity .15s;will-change:transform;z-index:4';
    this.ballTip.innerHTML = '<svg viewBox="-17 -17 34 34" width="34" height="34"><circle r="7" fill="#fff" stroke="#15181c" stroke-width="2"/><path d="M10 -6 L16 0 L10 6 Z" fill="#fff" stroke="#15181c" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    if (this.label && this.label.parentNode) this.label.parentNode.appendChild(this.ballTip);
    this.t = 0;
    this.dirX = 1; this.dirZ = 0; this.dirA = 0;
  }

  // Eventos da partida (session.js): resposta ao pedido de bola.
  onEvent(e) {
    if (e.type !== 'ask') return;
    this.asked = null;
    if (e.ok) { this.waveT = 0; this.wave.material.color.setHex(0x7dffa0); } else { this.note = WHY[e.why] || WHY['']; this.noteT = 1.4; }
  }

  // Ponto do mundo na tela. Fora do quadro, encostado na borda (out = true) e com
  // o ângulo da borda até ele.
  onScreen(x, y, z, pad) {
    _p.set(x, y, z).project(this.camera);
    const W = window.innerWidth, H = window.innerHeight, behind = _p.z > 1;
    let nx = behind ? -_p.x : _p.x, ny = behind ? -_p.y : _p.y;
    const kx = 1 - 2 * pad / W, ky = 1 - 2 * pad / H, over = Math.max(Math.abs(nx) / kx, Math.abs(ny) / ky);
    const out = behind || over > 1;
    if (out) { const k = 1 / Math.max(over, 1e-3); nx *= k; ny *= k; }
    return { x: (nx * 0.5 + 0.5) * W, y: (-ny * 0.5 + 0.5) * H, out, a: Math.atan2(-ny * H, nx * W) };
  }

  poeCor(cor) {
    const h = {}; this.aimMat.color.set(cor).getHSL(h); this.matiz = h.h;
  }

  hide() { this.semMeu(); this.par.visible = false; this.parNome.classList.remove('show'); }
  // Só o que é de quem joga aqui.
  semMeu() {
    this.arrow.visible = this.mark.visible = this.ring.visible = this.aim.visible = false;
    this.cueArrow.visible = this.cueRing.visible = false;
    this.zone.visible = this.offside.visible = this.wave.visible = false;
    this.ballTip.style.opacity = '0';
    if (this.label) this.label.classList.remove('show');
  }

  // Quem mais joga, e com quem está agora.
  outro(match, alpha) {
    const u = match.users.length > 1 ? match.users.find((q) => q !== match.U) : null, p = u && u.controlled, G = u && this.gente[u.n];
    const on = !!(p && G) && match.phase !== 'goal' && match.phase !== 'fulltime';
    this.par.visible = on; this.parNome.classList.toggle('show', on);
    if (!on) return;
    const x = p.px + (p.x - p.px) * alpha, z = p.pz + (p.z - p.pz) * alpha, s = this.onScreen(x, 2.2, z, 26);
    this.par.position.set(x, 0.035, z); this.par.material.color.set(G.cor); this.par.material.opacity = 0.85;
    if (this.parNome.textContent !== G.nome) { this.parNome.textContent = G.nome; this.parNome.style.setProperty('--cor', G.cor); }
    this.parNome.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, ${s.out ? -50 : -100}%)`;
  }

  // Orientação de quem controla um jogador só. (x, z): onde ele está desenhado.
  solo(match, x, z, dt) {
    const S = match.soloSpot, on = !!match.lock && match.phase === 'play' && !match.saida && match.owner !== match.controlled;
    const away = on && S ? Math.hypot(S.x - x, S.z - z) : 0;
    const zm = this.zone.material, want = on && !match.spState ? Math.min(0.34, Math.max(0, away - 5) * 0.045) : 0;
    zm.opacity += (want - zm.opacity) * (1 - Math.exp(-4 * dt));
    this.zone.visible = zm.opacity > 0.01 && !!S;
    if (S) {
      const k = this.zone.userData.on ? 1 - Math.exp(-5 * dt) : 1;
      this.zone.position.x += (S.x - this.zone.position.x) * k; this.zone.position.z += (S.z - this.zone.position.z) * k;
      this.zone.userData.on = this.zone.visible;
    }
    const off = !!match.lock && match.soloOffside(), om = this.offside.material;
    om.opacity += ((off ? 0.75 : 0) - om.opacity) * (1 - Math.exp(-8 * dt));
    this.offside.visible = om.opacity > 0.02;
    if (off) this.offside.position.set(match.offLine[match.controlled.team] * attackDir(match.controlled.team), 0.03, z);
    // Onda do pedido: sai no aperto do botão e de novo, verde, quando a bola vem.
    if (match.ask && match.ask !== this.asked) { this.asked = match.ask; this.waveT = 0; this.wave.material.color.setHex(0xffe14a); }
    this.waveT += dt;
    const u = this.waveT / 0.45;
    this.wave.visible = u < 1;
    if (u < 1) { this.wave.position.set(x, 0.03, z); this.wave.scale.setScalar(0.6 + 1.9 * u); this.wave.material.opacity = 0.7 * (1 - u); }
    this.noteT -= dt;
    return off ? 'Impedido' : this.noteT > 0 ? this.note : match.ask ? 'Pedindo' : '';
  }

  // move: [x, z] do direcional no último tick (pode ser zero).
  update(match, alpha, dt, move, enabled) {
    this.t += dt;
    const c = match.controlled;
    if (!enabled || match.phase === 'goal' || match.phase === 'fulltime') { this.hide(); return; }
    this.outro(match, alpha);
    if (!c) { this.semMeu(); return; } // quem assiste ainda vê onde o outro está
    const x = c.px + (c.x - c.px) * alpha, z = c.pz + (c.z - c.pz) * alpha;

    // Direção: direcional se estiver sendo usado; senão, para onde o corpo olha.
    let dx = move[0], dz = move[1];
    if (Math.hypot(dx, dz) < 0.2) { dx = Math.cos(c.facing); dz = Math.sin(c.facing); }
    // Gira até o rumo novo (no teclado são oito, de 45 em 45 graus), sem passar pelo meio.
    this.dirA += angleDiff(this.dirA, Math.atan2(dz, dx)) * (1 - Math.exp(-20 * dt));
    this.dirX = Math.cos(this.dirA); this.dirZ = Math.sin(this.dirA);
    // Carga do chute (amarelo → vermelho) ou do passe segurado (amarelo → azul).
    const shot = match.charge || 0, pas = shot > 0 ? 0 : match.passCharge || 0;
    const charge = Math.max(shot, pas);
    this.arrow.visible = true;
    this.arrow.position.set(x, 0.04, z);
    this.arrow.rotation.y = -Math.atan2(this.dirZ, this.dirX);
    const len = 1 + charge * 1.2;
    this.arrow.scale.set(len, 1, 1 + charge * 0.3);
    const h = this.matiz;
    if (pas > 0) this.arrowMat.color.setHSL(h + (0.58 - h) * pas, 1, 0.62);
    else this.arrowMat.color.setHSL(h - h * charge, 1, 0.6);
    this.arrowMat.opacity = match.owner === c ? 0.85 : 0.45;
    // Chute no tempo (tempo.js): verde na hora, amarelo quase, vermelho cedo ou tarde.
    if (match.time < c.tempoAte) { this.arrowMat.color.setHSL(NO_TEMPO[c.tempoG + 1], 1, 0.55); this.arrowMat.opacity = 1; this.arrow.scale.set(1.9, 1, 1.9); }

    // Receptor: passe já em viagem, chute armado com alvo, ou prévia pela mira
    // (a mesma do toque curto: o mais perto na direção).
    let target = match.passTarget, firm = !!target;
    for (const p of match.players) if (p.kick && p.kick.mate && p.team === c.team) { target = p.kick.mate; firm = true; }
    if (!target && match.owner === c && typeof match.pickPassTarget === 'function') {
      try { target = match.pickPassTarget(c, this.dirX, this.dirZ, 3, 45, match.prefDist(0)); } catch { target = null; }
    }
    if (target && target.team === c.team) {
      const tx = target.px + (target.x - target.px) * alpha, tz = target.pz + (target.z - target.pz) * alpha;
      this.mark.visible = this.ring.visible = true;
      this.mark.position.set(tx, 2.35 + Math.sin(this.t * 5) * 0.08, tz);
      this.mark.rotation.y = this.t * 2;
      this.ring.position.set(tx, 0.035, tz);
      this.markMat.opacity = firm ? 0.95 : 0.45;
      this.ringMat.opacity = firm ? 0.6 : 0.22;
    } else {
      this.mark.visible = this.ring.visible = false;
    }
    // Ponto mirado (mira livre segurando o passe, ou a mira da cobrança): anel
    // fraco no chão, sem marcador em cima.
    const ap = match.aimPoint;
    if (ap && Number.isFinite(ap.x) && Number.isFinite(ap.z)) {
      this.aim.visible = true;
      this.aim.position.set(ap.x, 0.035, ap.z);
      this.aim.scale.setScalar(1 + 0.15 * Math.sin(this.t * 6));
    } else this.aim.visible = false;

    // Companheiro acionado pelo humano (LB corrida / RB vem buscar).
    let cq = null;
    for (const p of match.players) if (p.team === c.team && p !== c && p.cueHuman && (p.runCue || p.callShort)) { cq = p; break; }
    this.cueArrow.visible = this.cueRing.visible = false;
    if (cq) {
      const qx = cq.px + (cq.x - cq.px) * alpha, qz = cq.pz + (cq.z - cq.pz) * alpha;
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 7);
      if (cq.runCue) {
        this.cueMat.color.setHex(0xffa64a);
        this.cueArrow.visible = true;
        this.cueArrow.position.set(qx, 0.04, qz);
        this.cueArrow.rotation.y = -Math.atan2(cq.runZ - qz, cq.runX - qx);
      } else {
        this.cueMat.color.setHex(0x7dffa0);
        this.cueRing.visible = true;
        this.cueRing.position.set(qx, 0.035, qz);
        this.cueRing.scale.setScalar(1 + 0.12 * pulse);
      }
      this.cueMat.opacity = 0.4 + 0.2 * pulse;
    }

    // Rótulo acima do controlado: número e posição (ou o que o pedido deu).
    const longe = match.rua && match.charge > 0 && match.owner === c && !match.naZona(c);
    const say = longe ? 'De longe não vale' : this.solo(match, x, z, dt);
    if (this.label) {
      const s = this.onScreen(x, 2.25, z, 26);
      let text = say || (match.lock ? `${c.number ?? c.slot + 1} · ${match.posOf(c)}` : `${c.number ?? c.slot + 1} · ${ROLE[c.role] || ''}`);
      if (s.out) text = Math.abs(Math.cos(s.a)) > 0.7 ? (Math.cos(s.a) > 0 ? `${text} ›` : `‹ ${text}`) : text;
      if (text !== this.labelText) { this.labelText = text; this.label.textContent = text; }
      this.label.classList.add('show');
      const ax = s.out ? (s.x < 90 ? 0 : s.x > window.innerWidth - 90 ? -100 : -50) : -50;
      this.label.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(${ax}%, ${s.out ? -50 : -100}%)`;
    }
    const b = match.ball, s = this.onScreen(b.px + (b.x - b.px) * alpha, b.y, b.pz + (b.z - b.pz) * alpha, 30);
    this.ballTip.style.opacity = s.out ? '0.95' : '0';
    if (s.out) this.ballTip.style.transform = `translate(${(s.x - 17).toFixed(1)}px, ${(s.y - 17).toFixed(1)}px) rotate(${s.a.toFixed(3)}rad)`;
  }
}
