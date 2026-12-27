// Peças da vida fora de campo que mais de uma tela usa. Devolvem HTML.
//   folgas(v)        os vales de folga da semana e de onde vieram (v: K.cityView)
//   vales(n)         só os vales, miúdos: o preço de um ato em folgas
//   chamado(x, o)    quem está chamando, com a foto. x: { quem, nome, titulo }; o: nav()
//   aviso(mudou)     o que mudou, numa linha só
//   PORTA[id]        a tela que cada porta abre, e com o quê
import { esc, nav } from '../../../kit.js';
import { plural, quanto } from '../pecas.js';
import { foto } from './elenco.js';

export const PORTA = {
  'guarda-roupa': ['car-armario', {}], garagem: ['car-loja', { kind: 'carro', meus: true }], barbearia: ['car-barbearia', {}],
  'loja:casa': ['car-loja', { kind: 'casa' }], 'loja:carro': ['car-loja', { kind: 'carro' }], 'loja:celular': ['car-loja', { kind: 'celular' }],
  'loja:roupa': ['car-armario', { loja: true }], 'loja:projeto': ['car-loja', { kind: 'projeto' }],
};
export const vales = (n, de = n) => `<span class="vales">${Array.from({ length: Math.max(n, de) }, (_, i) => `<i class="vale${i < n ? '' : ' gasto'}"></i>`).join('')}</span>`;
export function folgas(v) {
  const [base, ...resto] = v.why, total = Math.max(1, v.why.reduce((s, x) => s + x.n, 0));
  return `<div class="folgas">${vales(v.free, total)}<p><b>${v.free ? plural(v.free, 'folga', 'folgas') : 'Acabaram as folgas'}</b><small>${esc([base.label, ...resto.map((x) => `${x.label} (${x.n > 0 ? '+' : '−'}${Math.abs(x.n)})`)].join(' · '))}</small></p></div>`;
}
export const chamado = (x, o) => `<button type="button" class="chamado"${nav(o)}>${foto(x.quem)}<span><small>${esc(x.nome)} está esperando você</small><b>${esc(x.titulo)}</b></span></button>`;
export const aviso = (mudou) => mudou.map((x) => `${x.delta > 0 ? '▲' : '▼'} ${x.label}${x.text || Math.abs(x.delta) >= 1 ? ` ${quanto(x)}` : ''}`).join(' · ');
