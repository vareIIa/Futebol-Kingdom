// Peças das telas da rua, a fase antes do contrato (docs/terra-batida.md).
//
//   palcoDe(k)                  onde e a que horas é o jogo de um cartaz: [lugar, hora]
//   tintas(q)                   as tintas de um cartaz (q: um de K.now(c).cartazes)
//   tela(lugar, hora)           o desenho dentro da página · pintaTelas(raiz): em mount
//   nivel(s) · fama(s)          as duas barras que sobem no bairro
//   medidas(s, setas, delta)    os seis grupos, em duas colunas
//   caderno(s)                  as três linhas do olheiro
import { esc } from '../../../kit.js';
import { themeOfInks } from '../../../theme.js';
import { HORAS } from '../../../arte/traco.js';
import { pintaLugar } from '../../../arte/lugares.js';
import { CARTAZES } from '../../../../data/bairro.js';
import { comma } from '../pecas.js';

export const palcoDe = (k) => CARTAZES[k].campo.slice(1);
export const tintas = (q) => themeOfInks(`rua-${q.id}`, HORAS[q.hora].ceu);

// ---------- o desenho dos cartazes ----------

export const tela = (lugar, hora) => `<canvas data-lugar="${lugar}" data-hora="${hora}"></canvas>`;
// Cada desenho sai do prelo uma vez por tamanho: marcar um cartaz redesenha a tela inteira.
const prontos = new Map();
function pinta(el) {
  const d = Math.min(2, window.devicePixelRatio || 1), { lugar, hora } = el.dataset, W = Math.round(el.clientWidth * d), H = Math.round(el.clientHeight * d), chave = `${lugar} ${hora} ${W} ${H}`;
  if (!W || !H || el.dataset.feito === chave) return;
  if (!prontos.has(chave)) {
    if (prontos.size > 20) prontos.clear();
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    pintaLugar(c.getContext('2d'), W, H, { id: lugar, hora, paisagem: 'cidade', semente: 4, jogo: true });
    prontos.set(chave, c);
  }
  el.dataset.feito = chave; el.width = W; el.height = H; el.getContext('2d').drawImage(prontos.get(chave), 0, 0);
}
// A janela muda de tamanho e a letra do cartaz pode chegar depois: o desenho acompanha a medida.
const vigia = new ResizeObserver((l) => { for (const x of l) pinta(x.target); });
export function pintaTelas(raiz) {
  vigia.disconnect();
  for (const el of raiz.querySelectorAll('canvas[data-lugar]')) { pinta(el); vigia.observe(el); }
}

// ---------- números ----------

const barra = (k, cls = '') => `<span class="medida-barra ${cls}" style="--k:${Math.min(1, Math.max(0, k)).toFixed(3)}"><i></i></span>`;
export const nivel = (s) => `<div class="rua-barra"><b>Nível ${s.nivel}</b>${barra(s.xp / s.custo)}<span class="num">${s.xp} de ${s.custo}</span></div>`;
export const fama = (s) => `<div class="rua-barra"><b>Fama ${s.fama}</b>${barra(s.fama / 100, 'rua-degraus')}<span>${esc(s.proximo ? `Com ${s.proximo.em}: ${s.proximo.nome[0].toLowerCase()}${s.proximo.nome.slice(1)}` : s.degrau)}</span></div>`;

// setas: { grupo: quanto o cartaz ensina } · delta: mostra o que mudou na semana.
const forca = (v) => (v >= 1.2 ? 3 : v >= 0.6 ? 2 : 1);
export function medidas(s, setas = {}, delta = false) {
  return `<div class="rua-medidas">${s.grupos.map((g) => {
    const d = Math.round((g.value - g.was) * 10) / 10, fim = delta ? (d >= 0.1 ? `<em class="sobe">▲${comma(d)}</em>` : '') : setas[g.id] ? `<em class="sobe">${'▲'.repeat(forca(setas[g.id]))}</em>` : '';
    return `<div class="medida"><span class="medida-nome">${esc(g.nome)}</span>${barra(g.value / 99)}<b class="medida-num">${Math.round(g.value)}</b>${fim}</div>`;
  }).join('')}</div>`;
}

const EM_BRANCO = 'Página em branco';
export function caderno(s) {
  const linhas = s.fama < 45 && !s.notas.length ? ['O homem do boné ainda não ouviu falar de você'] : [0, 1, 2].map((i) => (s.notas[i] ? null : EM_BRANCO));
  return `<ul class="caderneta">${linhas.map((t, i) => (t === null ? `<li><i>×</i><span class="caneta">${esc(s.notas[i].t)}</span><b class="num">${comma(s.notas[i].nota)}</b></li>` : `<li class="vazia"><i></i><span>${esc(t)}</span></li>`)).join('')}</ul>`;
}
