// Conta do personagem: todo dinheiro que entra ou sai passa por aqui, muda o saldo e
// deixa uma linha no extrato. O saldo nunca fica negativo: quem cobra confere antes.
import { weekOf } from './calendar.js';

const KEEP = 60;

export function lanca(c, label, v) {
  const me = c.me, real = Math.round(Math.max(v, -me.cash));
  if (!real) return 0;
  me.cash += real;
  const B = me.life.bank, top = B.find((x) => x.label === label && x.y === c.year && x.w === weekOf(c));
  if (top) top.v += real; else B.unshift({ y: c.year, w: weekOf(c), label, v: real });
  if (B.length > KEEP) B.length = KEEP;
  return real;
}
