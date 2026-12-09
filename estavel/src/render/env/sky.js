// Céu procedural: degradê por altura, halo e disco do sol, estrelas à noite.
// Desenhado no plano de fundo (profundidade máxima) e por último entre os
// opacos, então só pinta os pixels onde não há estádio (custo mínimo).
import * as THREE from 'three';
import { tagEnv } from './common.js';

export class Sky {
  constructor(scene) {
    this.uniforms = {
      uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() },
      uSunSize: { value: 0 }, uHalo: { value: 0 }, uStars: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
          // Sempre no fundo, sem depender do plano distante (um fio antes de 1 para não ser recortado).
          gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uTop, uMid, uHorizon, uSunDir, uSunColor;
        uniform float uSunSize, uHalo, uStars;
        varying vec3 vDir;
        float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
          col = mix(col, uTop, smoothstep(0.18, 0.85, h));
          float sd = max(dot(d, uSunDir), 0.0);
          col += uSunColor * (pow(sd, 6.0) * uHalo + pow(sd, 900.0) * uSunSize);
          if (uStars > 0.0) {
            // Estrela = ponto pequeno no centro de uma célula sorteada (não a célula inteira).
            vec3 q = d * 420.0;
            vec3 c = floor(q);
            float n = hash(c);
            float r = length(fract(q) - 0.5);
            float tw = 0.5 + 0.5 * hash(c + 7.0);
            col += vec3(0.8, 0.85, 1.0) * step(0.996, n) * smoothstep(0.22, 0.0, r) * tw * uStars * smoothstep(0.08, 0.35, h);
          }
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = tagEnv(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1000; // depois dos opacos: o teste de profundidade descarta o que está atrás do estádio
    scene.add(this.mesh);
  }

  set(p, sunPos) {
    const u = this.uniforms;
    u.uTop.value.setHex(p.top); u.uMid.value.setHex(p.mid); u.uHorizon.value.setHex(p.horizon);
    u.uSunColor.value.setHex(p.sun);
    u.uSunSize.value = p.sunSize; u.uHalo.value = p.halo; u.uStars.value = p.stars;
    u.uSunDir.value.set(...sunPos).normalize();
  }
}
