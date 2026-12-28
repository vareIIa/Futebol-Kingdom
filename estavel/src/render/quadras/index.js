// As quadras do jogo de rua e de futsal: o que fica em volta da partida no lugar do estádio. A cena,
// os bonecos, a bola e as luzes são os mesmos; stage.usaCampo troca uma coisa pela outra.
//
//   const Q = await montaQuadra(stage, campo, hora, { vivo })   vivo(): false = desistiram, para no meio (devolve null)
//   Q = { campo, hora, horas, group, luz, area, nets, turf, crowd, placar(a, b, texto), poeHora(hora), setQuality(q), view(r, cam), dispose() }
//   Q.ouve = (nome, { x, forca }) => {}   se alguém quiser saber do que acontece em volta ('onibus': passando agora)
//
// Um lugar é um arquivo em lugares/, com o mesmo id de data/campos.js. Ele exporta:
//   horas: { tarde: luz, noite: luz }   ou função (C) => isso. No formato de env/times.js, mais o que é da
//                                       quadra: lampadas (luz.js), focos (riscam a sombra curta dos bonecos)
//   piso: receita (piso.js), ou função (K) => receita
//   muro: { fundo, frente, lado }       alturas do que é sólido nos modos de parede (beira.js)
//   tela: cor e malha da rede de proteção, ou função (C) · area(C): [x0, z0, x1, z1] do chão · sala(C): só onde o chão espelha
//   async monta(K)                      põe as coisas no lugar; entre uma parte e outra, await K.pausa()
//   cerca(C): as redes de proteção onde não há parede: [[a, b, altura do pé, normal, 1], ...] (beira.js)
//   e, se quiser: hora(hora, K), placar(a, b, texto, K), evento(e, K), anda(dt, K), ferro(K)
//
// K, o que o lugar recebe: { C, HL, HW, parede, o (Obra), gente, folhas, brilhos, R (sorteio), pausa,
//   brilhosDentro: os que só existem com a câmera debaixo do teto,
//   cartaz(nome, w, h, desenha, opções) → usa com K.o.tinta(0xffffff, '@' + nome); devolve { redesenha },
//   malha(nome): a malha pronta de uma parte ou de um '@cartaz', depois de montada,
//   piso: os uniformes do chão, para a hora trocar a cor da linha, e solo: a poeira (solo.js, sopra), depois de montada,
//   avisa(nome, dado): conta a quem escuta (Q.ouve) que algo passou em volta,
//   movel(faz): faz(obra, brilhos) monta o que anda (carro, ônibus); devolve o grupo, que anda(dt, K) leva de um lado a outro }
// Tudo do lugar sai de K.C: o mesmo lugar recebe modos de tamanhos diferentes.
import * as THREE from 'three';
import { rng, tagEnv } from '../env/common.js';
import { Nets } from '../env/nets.js';
import { compila, compilaEm } from '../compila.js';
import { materias } from './materia.js';
import { poe as poeLuz, uniformes } from './luz.js';
import { Obra, materialCartaz, materialObra } from './obra.js';
import { mede } from './ceu.js';
import { piso } from './piso.js';
import { Solo } from './solo.js';
import { Gente, PERTO } from './gente.js';
import { Beira } from './beira.js';
import { Brilhos, Folhas } from './enfeite.js';

// Cada lugar só é baixado quando alguém vai jogar nele. Sem arquivo próprio ainda: a rua faz as vezes.
const lugar = async (id) => { try { return (await import(`./lugares/${id}.js`)).default; } catch (e) { if (id === 'rua') throw e; console.warn(`quadra ${id}:`, e); return lugar('rua'); } };
const FATIA = 6;            // ms de trabalho antes de devolver a vez
const REDE = { low: 0.075, medium: 0.06, high: 0.055 }; // lado do hexágono: gol menor, malha menor

// Espera o próximo quadro. Com a aba escondida não há quadro: só devolve a vez; com a janela
// coberta eles vêm um por segundo: espera no máximo 40 ms.
const canal = new MessageChannel(), fila = []; canal.port1.onmessage = () => fila.shift()?.();
const quadro = () => new Promise((r) => { if (document.hidden) { fila.push(r); canal.port2.postMessage(0); } else { requestAnimationFrame(() => r()); setTimeout(r, 40); } });

export async function montaQuadra(stage, C, hora, { vivo = () => true } = {}) {
  const L = await lugar(C.lugar), { renderer, scene, camera } = stage, group = tagEnv(new THREE.Group()), U = uniformes(), lixo = [], medidas = { fatias: 0, pior: 0 };
  group.name = 'quadra-' + C.id; U.uNivel.value = nivelDe(stage.quality());
  // Trabalho em fatias: quem monta chama pausa() entre as partes; sempre: devolve a vez já.
  let t0 = performance.now();
  const respira = async (sempre = false) => { const d = performance.now() - t0; if (!sempre && d < FATIA) return; medidas.fatias++; medidas.pior = Math.max(medidas.pior, d); await quadro(); t0 = performance.now(); };
  respira.zera = () => { t0 = performance.now(); }; // depois de esperar a placa: aquilo não foi trabalho
  // O que é deste lugar para no meio se desistiram dele; o que fica guardado para os próximos (matérias, gente) vai até o fim.
  const pausa = async (sempre) => { await respira(sempre); if (!vivo()) throw DESISTIU; }; pausa.zera = respira.zera;
  const partes = [], malhas = [], moveis = [];
  const solta = () => { group.removeFromParent(); for (const p of partes) p.dispose(); for (const x of lixo) x.dispose(); };
  try {
    await quadro(); t0 = performance.now();
    const tMat = await materias(renderer, respira), o = new Obra(), gente = new Gente(U), folhas = new Folhas(), brilhos = new Brilhos(), brilhosDentro = new Brilhos(), cartazes = new Map(), HL = C.halfLength, HW = C.halfWidth;
    const K = { C, HL, HW, GHW: C.goalHalfWidth, GH: C.goalHeight, GD: C.goalDepth, parede: C.borda === 'parede', o, gente, folhas, brilhos, brilhosDentro, R: rng(1907), pausa, U, malha: (nome) => malhas.find((m) => m.name === nome),
      // Desenho num canvas, colado em alguma superfície (obra.js, materialCartaz).
      cartaz(nome, w, h, desenha, op = {}) {
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); desenha(g, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; lixo.push(t);
        const c = { t, op, redesenha(f) { g.clearRect(0, 0, w, h); f(g, w, h); t.needsUpdate = true; } }; cartazes.set(nome, c); return c;
      },
      movel(faz) { const g = tagEnv(new THREE.Group()), ob = new Obra(), br = new Brilhos(); faz(ob, br); moveis.push([g, ob, br]); group.add(g); return g; },
      avisa: (nome, dado) => Q.ouve?.(nome, dado) };
    const area = K.area = L.area(C), receita = typeof L.piso === 'function' ? L.piso(K) : L.piso, de = (v) => (typeof v === 'function' ? v(C) : v);
    await L.monta(K); await pausa(true);

    // Malhas: uma por parte do cenário.
    const mObra = materialObra(U, tMat); lixo.push(mObra);
    for (const [nome, b] of o.partes) {
      const c = nome[0] === '@' ? cartazes.get(nome.slice(1)) : null; if (nome[0] === '@' && !c) throw new Error('cartaz ' + nome); if (c && !c.subiu) { c.subiu = true; renderer.initTexture(c.t); await pausa(); }
      const geo = b.geometria(), mat = c ? materialCartaz(U, tMat, c.t, c.op) : mObra, m = tagEnv(new THREE.Mesh(geo, mat)); if (c) lixo.push(mat); lixo.push(geo);
      m.name = nome; m.receiveShadow = true; m.castShadow = nome === 'firme' || nome === 'casca' || !!c?.op.solida; if (nome === 'dentro') m.visible = false; if (c && !c.op.solida) m.renderOrder = 1; group.add(m); malhas.push(m); await pausa();
    }
    const P = piso(U, tMat, C, area, receita); K.piso = P.mat.uniforms; lixo.push(P.mat, P.malha.geometry); group.add(P.malha);
    P.malha.renderOrder = -1; // antes de tudo: o terreno que passa por baixo da quadra não é pintado à toa
    const la = brilhosDentro.malha(U); if (la) { la.name = 'dentro'; la.visible = false; }
    for (const x of [folhas.malha(U), brilhos.malha(U), la]) if (x) { lixo.push(x.geometry, x.material); if (x.customDepthMaterial) lixo.push(x.customDepthMaterial); group.add(x); malhas.push(x); }
    // O que anda não faz sombra nem escurece o que está perto: passa longe, em cima ou embaixo da quadra.
    for (const [g, ob, br] of moveis) { for (const b of ob.partes.values()) { const m = tagEnv(new THREE.Mesh(b.geometria(), mObra)); lixo.push(m.geometry); g.add(m); } const m = br.malha(U); if (m) { lixo.push(m.geometry, m.material); g.add(m); } }
    await pausa(true);
    await gente.monta(group, respira); partes.push(gente);

    // Rede do gol, chão que responde, beira.
    const ferro = L.ferro?.(K), grande = HL > 30, nets = new Nets(group, C, { ...(grande ? {} : { lado: REDE }), ferro, rente: 0.006 }); if (ferro) lixo.push(...new Set(Object.values(ferro))); partes.push(nets);
    const turf = K.solo = new Solo(group, C.piso, U, tMat); partes.push(turf); const beira = K.parede || L.cerca ? new Beira(group, U, tMat, C, turf, { muro: L.muro, tela: de(L.tela), marca: L.marcaBola, tiras: K.parede ? null : L.cerca(C) }) : null; if (beira) partes.push(beira);
    await pausa(true);

    // Quanto do céu cada ponto vê, com as pessoas já no lugar.
    const alvos = malhas.filter((m) => m.geometry.attributes.aMat && m.name !== 'folhas'), tapam = malhas.filter((m) => (m.castShadow && m.name !== 'casca') || m.name === 'raso').map((m) => ({ geo: m.geometry, material: m.customDepthMaterial })); for (const M of gente.malhas) tapam.push({ geo: M.malha.geometry, material: M.malha.customDepthMaterial });
    const ceu = await mede(renderer, { alvos: alvos.map((m) => m.geometry), tapam, area, fatia: pausa }); lixo.push(ceu); P.mat.uniforms.tCeu.value = ceu.texture;

    const crowd = {
      setTeams: (a, b) => gente.setTeams(a, b), celebrate: (t) => gente.festeja(t), setShade() {},
      event(e) { if (e.type === 'wall') { beira?.bate(e); if (e.speed > 14) gente.sente('palma', 0.12, 1.2); } else if (e.type === 'post') gente.sente('triste', 0.6, 1.4); else if (e.type === 'save') gente.sente('palma', 0.4, 1.6); else if (e.type === 'moral' || e.type === 'quente') gente.sente('palma', 0.5, 2.2); L.evento?.(e, K); },
      update(dt, nivel) { U.uT.value += dt; gente.update(dt, nivel, stage.ballShadow.mesh.position); L.anda?.(dt, K); },
    };
    // O reflexo do taco: a sala vista do meio, fotografada uma vez por hora do dia.
    const dentro = malhas.filter((m) => m.name === 'dentro'), sala = L.sala?.(C), foto = sala ? new Foto(renderer, [P.malha, turf.marcas, turf.po], dentro) : null;
    if (foto) { lixo.push(foto); const u = P.mat.uniforms; u.uSala0.value.set(...sala[0]); u.uSala1.value.set(...sala[1]); u.uOlho.value.copy(OLHO); u.tCubo.value = foto.cubo.texture; }
    const FOLGA = 6, horas = de(L.horas), chaves = Object.keys(horas);
    const Q = {
      campo: C, hora: '', horas: chaves, ouve: null, group, luz: null, nets, turf, crowd, medidas,
      // Até onde a sombra precisa ir (env/light.js, usaArea). No campo grande, a mesma do estádio.
      area: grande ? undefined : { x0: -HL - FOLGA, x1: HL + FOLGA, z0: -HW - FOLGA, z1: HW + FOLGA - 1, alto: 5.5, dist: 70, folga: 60 },
      placar: (a, b, texto) => L.placar?.(a, b, texto, K),
      // Troca a hora sem montar de novo: só os números da luz, e a foto que o taco reflete.
      poeHora(h) { const l = chaves.includes(h) ? h : chaves[0]; if (l === Q.hora) return; Q.hora = l; Q.luz = horas[l]; poeLuz(U, Q.luz); nets.setTime(Q.luz); turf.setTime(Q.luz); L.hora?.(l, K); foto?.tira(group, Q.luz); },
      setQuality(q) { U.uNivel.value = nivelDe(q); gente.perto = PERTO * U.uNivel.value / 2; const verde = K.malha('folhas'); if (verde) verde.castShadow = q !== 'low'; nets.setQuality(q); turf.setQuality(q); },
      // Forro, treliça e o lado de cá só com a câmera no meio deles: de fora, ficariam na frente do jogo.
      view(r, cam) { const e = cam.matrixWorld.elements, d = e[14] < (sala ? sala[1][2] : HW + 4.5) && e[13] < (sala ? sala[1][1] : 9); for (const m of dentro) m.visible = !!d; nets.view(r, cam); },
      dispose: solta,
    };
    Q.setQuality(stage.quality()); await pausa(true); await prepara(renderer, group, camera, scene, stage.quality() === 'low'); t0 = performance.now(); if (!vivo()) throw DESISTIU;
    Q.poeHora(hora); await pausa(true);
    return Q;
  } catch (e) { solta(); if (e === DESISTIU) return null; throw e; }
}
// Tudo compilado antes de aparecer, para o alvo dos efeitos (e da foto do taco) e, no nível baixo, também
// para a tela; e o que cada malha usa só na passada da sombra.
async function prepara(renderer, group, camera, scene, tela) {
  const sombras = new THREE.Group(), alvo = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); group.traverse((m) => { if (m.customDepthMaterial) sombras.add(new THREE.Mesh(m.geometry, m.customDepthMaterial)); }); group.add(sombras);
  const feito = [compilaEm(renderer, alvo, group, camera, scene)]; if (tela) feito.push(compila(renderer, group, camera, scene)); sombras.removeFromParent(); await Promise.all(feito); alvo.dispose();
}
// A foto em volta que o chão encerado reflete. Luzes próprias: a cena de verdade pode estar mostrando
// outro lugar enquanto este é montado.
const OLHO = new THREE.Vector3(0, 1.6, 0);
class Foto {
  constructor(renderer, some, mostra) { this.r = renderer; this.some = some; this.mostra = mostra; this.cubo = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); }
  tira(group, p) {
    const r = this.r, cena = new THREE.Scene(), cam = new THREE.CubeCamera(0.1, 200, this.cubo), pai = group.parent, vis = [...this.some, ...this.mostra].map((m) => [m, m.visible]), auto = r.shadowMap.autoUpdate;
    cena.fog = new THREE.Fog(p.fog.color, p.fog.near, p.fog.far); cena.background = new THREE.Color(p.fog.color); cam.position.copy(OLHO);
    const sol = new THREE.DirectionalLight(p.sun.color, p.sun.intensity), S = sol.shadow; sol.position.set(...p.sun.pos).normalize().multiplyScalar(70); sol.castShadow = true; S.mapSize.set(1024, 1024); S.bias = -0.0008; Object.assign(S.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 5, far: 140 }); S.camera.updateProjectionMatrix();
    cena.add(new THREE.HemisphereLight(p.hemi.sky, p.hemi.ground, p.hemi.intensity), sol, sol.target); for (const q of [p.fill, p.fill2]) { const l = new THREE.DirectionalLight(q.color, q.intensity); l.position.set(...q.pos); cena.add(l); }
    for (const [m] of vis) m.visible = this.mostra.includes(m); cena.add(group); r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true;
    cam.update(r, cena);
    r.shadowMap.autoUpdate = auto; for (const [m, v] of vis) m.visible = v; if (pai) pai.add(group); else group.removeFromParent(); S.dispose();
  }
  dispose() { this.cubo.dispose(); }
}
const DESISTIU = {}, nivelDe = (q) => (q === 'low' ? 0 : q === 'medium' ? 1 : 2);
