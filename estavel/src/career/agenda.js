// Consultas simples ao calendário do clube do usuário.
import { fixturesOf } from './calendar.js';

const has = (c, f) => f.h === c.clubId || f.a === c.clubId || (f.k === 'NAT' && c.season.nat && c.season.nat.me) || f.k === 'TRY';
export const myFixture = (c, week, d) => fixturesOf(c, week, d).find((f) => has(c, f)) || null;
export const nextFixture = (c) => c.season.fx.filter((f) => !f.s && has(c, f)).sort((a, b) => a.w - b.w || a.d - b.d)[0] || null;
export const lastFixture = (c) => c.season.fx.filter((f) => f.s && has(c, f)).sort((a, b) => b.w - a.w || b.d - a.d)[0] || null;
