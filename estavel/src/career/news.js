// Notícias e recados da carreira, do mais novo para o mais velho.
import { fill } from './text.js';

const KEEP = 70;
// kind: 'jogo' | 'mercado' | 'clube' | 'voce' | 'premio' | 'selecao' | 'geral'
export function tell(c, kind, title, text = '', v = null, extra = {}) {
  const n = { y: c.year, w: c.week, kind, title: v ? fill(title, v) : title, text: v ? fill(text, v) : text, ...extra };
  c.news.unshift(n);
  if (c.news.length > KEEP) c.news.length = KEEP;
  return n;
}
