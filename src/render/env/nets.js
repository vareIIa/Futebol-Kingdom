// Redes dos dois gols e a bola dentro delas.
//
// A simulação não conhece a rede: no gol ela freia a bola na linha e a segura antes do
// fundo, e isso só serve ao placar. Da linha do gol em diante (ou quando a bola chega na
// rede por fora) quem leva a bola desenhada é o cálculo daqui, com a velocidade de antes
// do freio: ela bate, afunda junto com o pano, escorrega, cai e para. Quando a bola da
// partida vai para outro lugar (saída de bola, cobrança, corte da repetição), o desenho
// volta para ela.
//
//   rede/malha.js   nós, fios e amarras      cloth.js       o cálculo do pano
//   rede/bola.js    a bola e o contato       rede/corpos.js jogadores contra a rede
//   rede/gol.js     armação, dormir/acordar  rede/fios.js   desenho e sombra
import * as THREE from 'three';
import { BALL } from '../../config.js';
import { ESTADIO } from '../../data/campos.js';
import { medidas, montaMalha, POSTE } from './rede/malha.js';
import { BolaNaRede } from './rede/bola.js';
import { Gol, PASSO, assenta } from './rede/gol.js';
import { Luz } from './rede/fios.js';

const LADO = { low: 0.0875, medium: 0.07, high: 0.07 }; // lado do hexágono (m) em cada nível
const MAX_DT = 0.1;        // tempo por quadro, no máximo (aba lenta)
const VOLTA = 0.2;         // s para o desenho voltar para a bola da simulação, sem estalo
const R = BALL.radius;
const _q = new THREE.Quaternion(), _eixo = new THREE.Vector3(), _p = new THREE.Vector3(), _t = new THREE.Vector2();

export class Nets {
  // campo (campos.js): o tamanho dos gols. lado: do hexágono em cada nível, quando não é o do
  // estádio · ferro: materiais da armação (gol.js) · rente: altura da sombra no chão.
  constructor(scene, campo = ESTADIO, { lado = LADO, ferro, rente } = {}) {
    const G = this.G = medidas(campo);
    this.luz = new Luz(rente); this.lado = lado;
    this.goals = [new Gol(scene, 1, this.luz, G, ferro), new Gol(scene, -1, this.luz, G, ferro)];
    this.nivel = 'high'; this.malhas = new Map();
    this.bola = new BolaNaRede(G);
    this.gol = null;          // gol que está com a bola, ou null: ela é a da simulação
    this.quat = new THREE.Quaternion();
    this.antes = { ok: false, x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion() };
    this.sai = { x: 0, y: 0, z: 0, t: 0 };
    this.cost = 0;            // ms por quadro (média móvel), para medir pelo console
    this.lastHit = null;      // última batida: { speed, depth, side, t, outside }
    this.vistos = 0;          // desenhos já feitos com tudo à mostra (compila os materiais)
  }

  setQuality(q) { this.nivel = q; }
  setTime(p) { this.luz.set(p); }
  dispose() { for (const g of this.goals) g.dispose(); this.malhas.clear(); }

  // Malha do nível atual. Fica pronta na abertura; se o nível muda no meio do jogo, a nova
  // assenta um pouco por quadro, com a antiga no lugar, e entra quando a rede está parada.
  veste() {
    const a = this.lado[this.nivel], r = this.goals[0].r;
    let M = this.malhas.get(a);
    if (r && (r.M === M || this.gol || this.goals.some((g) => g.acordado))) return;
    if (!M) this.malhas.set(a, M = montaMalha(a, this.G));
    if (!M.repouso && !assenta(M, r ? 10 : Infinity)) return;
    for (const g of this.goals) g.veste(M);
    this.bola.malha(a);
  }

  // Antes de cada desenho: tamanho do pixel e sombra pela distância.
  view(renderer, camera) {
    this.veste();
    const rt = renderer.getRenderTarget(), alto = rt ? rt.height : renderer.getDrawingBufferSize(_t).y;
    this.luz.u.uPx.value = 2 / (camera.projectionMatrix.elements[5] * alto);
    // Nos primeiros desenhos (direto e com pós-processamento) nada é cortado: o material
    // compila na abertura, e não quando o gol entrar no quadro no meio do lance.
    const aquece = this.vistos < 12 && ++this.vistos;
    _p.setFromMatrixPosition(camera.matrixWorld);
    for (const { grp, r } of this.goals) {
      const d = Math.hypot(_p.x - grp.position.x, _p.y, _p.z);
      r.forca.value = this.luz.escura * (1 - THREE.MathUtils.smoothstep(d, 24, 48));
      r.sombra.visible = !!aquece || (this.nivel !== 'low' && r.forca.value > 0.01);
      r.rede.frustumCulled = r.sombra.frustumCulled = !aquece;
    }
  }

  // N: posição desenhada e velocidade da simulação. malha: a bola na cena, em que se
  // escreve enquanto a rede está no comando. views: bonecos (só leitura).
  update(dt, N, malha, views) {
    const t0 = performance.now(), A = this.antes, { HL, Z } = this.G;
    this.veste();
    if (!(dt > 0)) { if (this.gol && malha) this.escreve(malha, 1); return; } // pausa
    const h = Math.min(dt, MAX_DT);
    this.luz.u.uT.value += h;
    const rap = Math.hypot(N.vx, N.vy, N.vz);
    const salto = A.ok && Math.hypot(N.x - A.x, N.y - A.y, N.z - A.z) > 2.5 + 2 * dt * Math.max(rap, Math.hypot(A.vx, A.vy, A.vz));
    if (salto) { // sempre junto de um corte de câmera: as redes já aparecem assentadas
      this.gol = null; this.sai.t = 0;
      for (const g of this.goals) if (g.acordado || g.usada) g.volta();
    } else if (A.ok && !this.gol) this.recebe(dt, N, malha);
    // A bola da partida saiu andando de dentro do gol: alguém a tem.
    if (this.gol && N.x * this.gol.lado < HL - 0.3) this.larga(N);

    for (const g of this.goals) {
      const s = g.lado, minha = this.gol === g, dx = Math.max(0, HL - N.x * s), dz = Math.max(0, Math.abs(N.z) - Z);
      const vindo = !salto && N.x * s > 0 && Math.hypot(dx, dz) < 0.5 + 0.35 * rap;
      g.corpos.reune(views, s);
      const f = g.anda(h, minha ? this.bola : null, vindo && !minha || minha && this.bola.rapidez > 0.05);
      if (g.acordado) g.usada = true;
      if (minha) { this.f = f; this.mede(g, h); }
    }
    if (this.gol && malha) { this.gira(h); this.escreve(malha, this.f); }
    else if (malha && this.sai.t > 0) {
      const k = (this.sai.t = Math.max(0, this.sai.t - h)) / VOLTA, w = k * k * (3 - 2 * k), S = this.sai;
      malha.position.set(malha.position.x + S.x * w, Math.max(R, malha.position.y + S.y * w), malha.position.z + S.z * w);
    }
    A.ok = true; A.x = N.x; A.y = N.y; A.z = N.z; A.vx = N.vx; A.vy = N.vy; A.vz = N.vz;
    if (malha) A.q.copy(malha.quaternion);
    this.cost += (performance.now() - t0 - this.cost) * 0.1;
  }

  // A bola entrou no gol, ou chegou na rede por fora? Parte da posição e da velocidade do
  // quadro anterior, antes do freio da simulação.
  recebe(dt, N, malha) {
    const { HL, GHW, GH, D } = this.G, A = this.antes, s = A.x + N.x > 0 ? 1 : -1, d0 = A.x * s - HL, d1 = N.x * s - HL;
    if (d1 < -0.5 && d0 + A.vx * s * dt < -0.5) return;
    let x = A.x, y = A.y, z = A.z, vx = A.vx, vy = A.vy, vz = A.vz;
    const t = d0 < 0 && d1 > 0 ? -d0 / (d1 - d0) : -1, zt = A.z + (N.z - A.z) * t, yt = A.y + (N.y - A.y) * t;
    let entra = t >= 0 && Math.abs(zt) < GHW && yt < GH;
    if (entra) {
      // Tocada no mesmo quadro (desvio, toque em cima da linha, trave): vale a velocidade de
      // agora, sem os passos de freio que ela já levou dentro do gol.
      const h0 = Math.hypot(vx, vz), h1 = Math.hypot(N.vx, N.vz), k = 0.9 ** (dt * 60 + 1.5);
      if (h0 < 0.5 || (vx * N.vx + vz * N.vz) < 0.97 * h0 * h1 || h1 > h0 * 1.05 || h1 < h0 * k) {
        const f = 1 / 0.9 ** Math.min(Math.round(dt * 60), Math.floor(d1 / Math.max(0.01, Math.abs(N.vx) / 60)));
        vx = N.vx * f; vy = N.vy; vz = N.vz * f;
        x = N.x - vx * dt; y = Math.max(R, N.y - vy * dt); z = N.z - vz * dt;
      }
    } else if (d1 > 0.05 && d1 < D && Math.abs(N.z) < GHW && N.y < GH - 0.1 && d0 > 0 && Math.hypot(N.vx, N.vy, N.vz) > 1.5) {
      entra = true; // já estava dentro e ainda corre
      if (Math.abs(A.z) > GHW || A.y > GH) return;
    } else if (!this.porFora(d0, A, s, dt)) return;
    this.toma(s, x, y, z, vx, vy, vz, dt, malha, !entra);
  }

  // O caminho deste quadro toca a caixa da rede vindo de cima, do lado ou de trás?
  porFora(d0, A, s, dt) {
    const { GH, Z, D } = this.G, m = R + 0.05, vx = A.vx * s;
    if (Math.hypot(A.vx, A.vy, A.vz) < 0.6) return false;
    let t0 = -1, t1 = dt * 1.05, face = -1;
    const eixo = (p, v, lo, hi, i) => {
      if (Math.abs(v) < 1e-6) return p > lo && p < hi;
      const a = ((v > 0 ? lo : hi) - p) / v, b = ((v > 0 ? hi : lo) - p) / v;
      if (a > t0) { t0 = a; face = i; }
      if (b < t1) t1 = b;
      return true;
    };
    if (!eixo(d0, vx, 0.02, D + m, 0) || !eixo(A.y, A.vy, -9, GH + m, 1) || !eixo(A.z, A.vz, -Z - m, Z + m, 2)) return false;
    if (t0 > t1 || t0 < -dt || face < 0) return false;
    // Pela frente é trave, travessão ou gol: isso é da simulação.
    const t = Math.max(0, t0), y = A.y + A.vy * t, z = Math.abs(A.z + A.vz * t), d = d0 + vx * t;
    return !(d < POSTE + R + 0.04 && y < GH + POSTE + R && z < Z + POSTE + R);
  }

  toma(s, x, y, z, vx, vy, vz, dt, malha, fora) {
    const g = this.goals[s > 0 ? 0 : 1], B = this.bola;
    this.gol = g; this.sai.t = 0;
    g.acorda();
    B.solta(x * s - this.G.HL, y, z, vx * s, vy, vz);
    if (g.falta < 0) B.avanca(-g.falta, PASSO);
    // Giro com que ela vinha, pelos dois últimos quadros desenhados.
    B.wx = B.wy = B.wz = 0;
    if (malha) {
      _q.copy(this.antes.q).invert().premultiply(malha.quaternion);
      if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
      const l = Math.hypot(_q.x, _q.y, _q.z), w = l > 1e-5 ? Math.min(90, 2 * Math.atan2(l, _q.w) / dt) / l : 0;
      B.wx = _q.x * w; B.wy = _q.y * w * s; B.wz = _q.z * w * s; // (giro espelha ao contrário)
      this.quat.copy(this.antes.q);
    }
    this.lastHit = { speed: Math.hypot(vx, vy, vz), depth: 0, side: s, t: 0, outside: fora, hit: false };
  }

  larga(N) {
    const { x, y, z } = this.onde(1), S = this.sai;
    S.x = x - N.x; S.y = y - N.y; S.z = z - N.z; S.t = VOLTA;
    this.gol = null;
  }

  mede(g, h) {
    const B = this.bola, H = this.lastHit;
    g.r.bola.set(B.x, B.y, B.z);
    if (!H) return;
    if (B.toca && !H.hit) { H.hit = true; H.t = 0; }
    H.t += h;
    if (H.hit && H.t < 1.5) H.depth = Math.max(H.depth, g.funda());
  }

  // Bola desenhada no mundo, no ponto f entre os dois últimos passos.
  onde(f) {
    const B = this.bola, s = this.gol.lado;
    return _p.set(s * (this.G.HL + B.px + (B.x - B.px) * f), B.py + (B.y - B.py) * f, B.pz + (B.z - B.pz) * f);
  }

  gira(h) {
    const B = this.bola, s = this.gol.lado, w = Math.hypot(B.wx, B.wy, B.wz);
    if (w > 1e-3) this.quat.premultiply(_q.setFromAxisAngle(_eixo.set(B.wx / w, B.wy * s / w, B.wz * s / w), w * h));
  }

  escreve(malha, f) { malha.position.copy(this.onde(f)); malha.quaternion.copy(this.quat); }
}
