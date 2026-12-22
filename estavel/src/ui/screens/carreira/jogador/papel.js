// O contrato como papel: timbre do clube, cláusulas numeradas, assinaturas e carimbo. O
// mesmo desenho serve ao contrato em vigor, à proposta lado a lado e à negociação.
import { esc, crest, signature, stamp } from '../../../kit.js';
import { themeOf, themeVars } from '../../../theme.js';
import { teamOf, money, plural } from '../pecas.js';

// Cláusulas de uma proposta (ou do contrato em vigor), na ordem do papel.
// [chave, nome, valor escrito, complemento]
export function clauses(o, K) {
  const loan = o.kind === 'emprestimo';
  return [
    ['wage', 'Salário', money(o.wage), 'por mês'],
    ['years', 'Duração', loan ? 'Até o fim do ano' : plural(o.years, 'ano', 'anos'), loan ? '' : `até ${o.until}`],
    ['role', 'Papel no elenco', K.ROLES[o.role].label, ''],
    ['luvas', 'Luvas na assinatura', o.luvas ? money(o.luvas) : 'Sem luvas', ''],
    ['bonus', 'Bônus', o.bonus ? money(o.bonus) : 'Sem bônus', o.bonus ? o.bonusLabel || '' : ''],
    ['release', 'Multa de rescisão', o.release ? money(o.release) : 'A do seu clube', ''],
  ];
}

// body: HTML das cláusulas (paradas ou ajustáveis). sign: nome de quem assina, ou '' se
// ainda falta; seal: o carimbo já bateu (ou vai bater, quando Signing cuida dele).
export function contractPaper({ clubId, kind, body, sign = '', seal = false, boss = '', cls = '', foot = '' }) {
  const t = teamOf(clubId);
  return `<article class="contrato ${cls}" style="${themeVars(themeOf(t))}">
    <header>${crest(t, 58)}<p><b>${esc(t.name)}</b><span>${esc(kind)}</span></p></header>
    ${body}
    <footer><span class="cart-assina">${signature(boss || `${t.name} Diretoria`, { h: 2.4 }).replace('class="assinatura"', 'class="assinatura-clube"')}<i>Pelo clube</i></span>
      <span class="cart-assina assina-atleta">${sign ? signature(sign, { h: 2.7 }) : ''}<i>Atleta</i></span></footer>${foot}
    ${seal ? stamp({ around: 'FEDERAÇÃO DE FUTEBOL ARCADE · ', center: 'ASSINADO', r: 4.4, tilt: -14 }) : ''}</article>`;
}
export const clauseList = (list) => `<dl class="clausulas">${list.map(([, k, v, extra]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}${extra ? ` <small>${esc(extra)}</small>` : ''}</dd></div>`).join('')}</dl>`;
