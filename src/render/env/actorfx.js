// Luz de contorno nos bonecos e na bola, aplicada pela cena: os módulos dos
// bonecos não precisam saber disso. Tudo que está na cena e não foi criado pelo
// ambiente (userData.env) é "ator"; seus materiais iluminados ganham o contorno.
import * as THREE from 'three';

const RIM_FRAG = /* glsl */`
  {
    // Fresnel: borda acesa destaca o boneco do gramado; mais forte em cima,
    // como luz vinda de trás e do alto (refletor ou céu).
    float fres = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
    float rim = pow(fres, 2.6) * (0.55 + 0.45 * saturate(normal.y + 0.3));
    #ifdef RIM_K // o material pode baixar o contorno em parte dele (o fio de cabelo, por exemplo)
      rim *= RIM_K;
    #endif
    outgoingLight += uRimColor * (uRimStrength * rim);
  }
  #include <opaque_fragment>`;

export class ActorFX {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = { uRimColor: { value: new THREE.Color(0xffffff) }, uRimStrength: { value: 0.3 } };
    this.players = [];   // raízes dos bonecos (para as sombras de contato)
    this.seen = 0;       // quantos filhos a cena tinha na última varredura
    this.frame = 0;
  }

  setRim(color, strength) { this.uniforms.uRimColor.value.setHex(color); this.uniforms.uRimStrength.value = strength; }

  patch(m) {
    if (m.userData.rim || !(m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial)) return;
    m.userData.rim = true;
    // Encadeia com um onBeforeCompile que já exista (outro módulo pode ter o seu).
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    const U = this.uniforms;
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.uRimColor = U.uRimColor; sh.uniforms.uRimStrength = U.uRimStrength;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor; uniform float uRimStrength;')
        .replace('#include <opaque_fragment>', RIM_FRAG);
    };
    m.customProgramCacheKey = function () { return 'rim|' + prevKey.call(this); };
    m.needsUpdate = true;
  }

  // Barata: só percorre a cena quando entra ou sai alguém, e de tempos em tempos
  // (troca de uniforme cria materiais novos).
  update() {
    const kids = this.scene.children;
    // Assinatura pelos ids: trocar os bonecos por outros (partida nova) mantém a
    // quantidade, mas muda os ids.
    let sig = kids.length;
    for (let i = 0; i < kids.length; i++) sig += kids[i].id * (i + 1);
    if (sig === this.seen && (++this.frame % 90) !== 0) return;
    this.seen = sig;
    this.players.length = 0;
    for (const o of kids) {
      if (o.userData.env || o.isLight || o.isCamera) continue;
      let casters = 0;
      o.traverse((c) => {
        if (!c.isMesh) return;
        if (c.castShadow) casters++;
        const mm = Array.isArray(c.material) ? c.material : [c.material];
        for (const m of mm) if (m) this.patch(m);
      });
      // Boneco: grupo com várias partes que projetam sombra (a bola é uma malha só).
      if (o.isGroup && casters >= 5) this.players.push(o);
    }
  }
}
