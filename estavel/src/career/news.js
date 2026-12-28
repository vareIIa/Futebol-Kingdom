// Notícias e recados da carreira, do mais novo para o mais velho.
import { fill } from './text.js';
import { weekOf } from './calendar.js';
import { mundo, quem } from './duo.js';

const KEEP = 70;
// kind: 'jogo' | 'mercado' | 'clube' | 'voce' | 'premio' | 'selecao' | 'geral'
export function tell(c, kind, title, text = '', v = null, extra = {}) {
  const n = { y: c.year, w: weekOf(c), kind, title: v ? fill(title, v) : title, text: v ? fill(text, v) : text, ...extra };
  const N = mundo(c).news;
  if (quem(c) >= 0 && (kind === 'voce' || kind === 'selecao')) n.de = quem(c); // em dupla, recado para um só
  N.unshift(n);
  if (N.length > KEEP) N.length = KEEP;
  return n;
}
