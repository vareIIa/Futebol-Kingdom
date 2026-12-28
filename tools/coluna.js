// A coluna do corpo dobra em dois lugares (render/anim/rig.js: v.lomb e v.torax). Para medir, o giro do
// peito em relação ao quadril como se fosse uma junta só: costas(v) tem quaternion e rotation.
import * as THREE from 'three';

export function costas(v) {
  if (!v.torax) return v.spine;
  return {
    get quaternion() { return new THREE.Quaternion().multiplyQuaternions(v.lomb.quaternion, v.torax.quaternion); },
    get rotation() { return new THREE.Euler().setFromQuaternion(this.quaternion); },
  };
}
