// Aba Celular: o aparelho que ele tem, com os aplicativos dentro, e ao lado a folha com o
// detalhe do item em foco. Todo aparelho tem mensagens, notícias e história; Resenha e banco,
// só os que passam do Tijolão.
//
// Estado: p.app (null é a tela inicial), p.de (a conversa aberta), p.posta (escolhendo o post)
// e p.item (o item em foco, que manda na folha).
import { esc, nav, selector } from '../../../kit.js';
import { hex } from '../../../theme.js';
import { temaDaHora } from '../../../palco.js';
import { custas, gauge, money, narrow, plural, upper } from '../pecas.js';
import { COR, eu, foto } from './elenco.js';
import { aviso } from './comum.js';
import { horaDaSemana } from './cidade.js';

const APPS = {
  mensagens: ['Mensagens', '<path d="M4 5h24v17H15l-7 6v-6H4z"/>'],
  resenha: ['Resenha', '<path d="M4 12h6l14-8v24l-14-8H4zM12 20l2 8h4l-2-7"/>'],
  banco: ['Cofrinho', '<path d="M6 17c0-6 5-9 11-9 2 0 3-2 6-3l-1 5c2 1 3 3 4 5h3v6h-4c-1 2-2 3-4 4v4h-5v-3h-4v3H9v-5c-2-2-3-4-3-7zM13 11h6"/>'],
  noticias: ['Gazeta', '<path d="M3 6h21v19a3 3 0 003 3H6a3 3 0 01-3-3zM24 12h5v13a3 3 0 01-3 3M7 11h13M7 16h6M7 21h6M16 16h4v5h-4z"/>'],
  historia: ['História', '<path d="M6 4h20v25l-10-7-10 7zM11 11h10M11 16h7"/>'],
};
const FIXOS = ['mensagens', 'noticias', 'historia'];
const RELOGIO = { manha: '9:12', tarde: '14:36', noite: '20:05' };
const LONGE = 'Contato distante', LACO = (n) => (n >= 75 ? 'Laço forte' : n >= 50 ? 'Perto' : n >= 25 ? 'Conhecidos' : LONGE);

// O aparelho: moldura, barra de cima e o miolo.
export function aparelho(q, miolo, { hora = '', cls = '' } = {}) {
  return `<div class="fone fone-${q.id} ${cls}" style="--casco:${hex(q.cor)}"><div class="fone-tela"><p class="fone-barra"><b class="num">${hora}</b><span>Alô Alô</span><i class="fone-sinal"></i><i class="fone-pilha"></i></p>${miolo}</div>${q.id === 'tijolao' ? `<div class="fone-teclas">${[...'123456789*0#'].map((t) => `<i>${t}</i>`).join('')}</div>` : ''}</div>`;
}
const icone = (id) => `<svg viewBox="0 0 32 32" aria-hidden="true">${APPS[id][1]}</svg>`;
const appsDe = (q) => [...FIXOS.slice(0, 1), ...q.apps, ...FIXOS.slice(1)];
// Ligado na vitrine da loja: a tela inicial, sem nada que se possa abrir.
export const vitrineDoFone = (q) => `<div class="fone-casa"><p class="fone-relogio"><b class="num">${RELOGIO.tarde}</b><span>${esc(q.nome)}</span></p><div class="fone-avisos"></div><div class="fone-apps">${appsDe(q).map((id) => `<div class="app app-${id}"><span>${icone(id)}</span><small>${APPS[id][0]}</small></div>`).join('')}</div></div>`;

export const phoneTab = ({ flow, run, K }) => {
  const abre = (p, app, mais = {}, foco = null) => { Object.assign(p, { app, de: null, posta: false, item: null }, mais); flow.draw(foco); flow.dress(); };
  const lista = (html, id) => `<div class="app-corpo" data-group="${id}" data-scroll="${id}">${html}</div>`;
  const cabeca = (titulo, lado = '') => `<header class="app-topo"><b>${esc(titulo)}</b><span>${lado}</span></header>`;
  // Linha só de leitura: confirmar desce para a próxima.
  const ler = (id, cls, html, first = false) => `<button type="button" class="${cls}"${nav({ id, act: 'desce', ok: 'Descer', first })}>${html}</button>`;

  // ---------- aplicativos ----------

  const telas = {
    inicio(p, v) {
      const apps = appsDe(v), conta = { mensagens: v.unread }, novas = v.people.filter((q) => q.unread).slice(0, 3), d = K.hub(run.c).date;
      return `<div class="fone-casa"><p class="fone-relogio"><b class="num">${RELOGIO[p.hora]}</b><span>${esc(d.label)}</span></p>
        <div class="fone-avisos" data-group="avisos">${novas.map((q) => `<button type="button" class="fone-aviso"${nav({ id: `novo:${q.id}`, act: 'conversa', ok: 'Ler', data: { de: q.id } })}>${foto(q.id)}<span><b>${esc(q.nome)}</b><small>${esc(q.last.t)}</small></span></button>`).join('') || '<p class="fone-calmo">Nada novo. O silêncio também é notícia.</p>'}</div>
        <div class="fone-apps" data-group="apps" data-geo>${apps.map((id, i) => `<button type="button" class="app app-${id}"${nav({ id: `app:${id}`, act: 'app', ok: 'Abrir', first: !i, data: { app: id } })}><span>${icone(id)}${conta[id] ? `<em class="num">${conta[id]}</em>` : ''}</span><small>${APPS[id][0]}</small></button>`).join('')}</div></div>`;
    },
    mensagens(p, v) {
      if (p.de) return conversa(p);
      return cabeca('Mensagens', v.unread ? plural(v.unread, 'nova', 'novas') : '') + lista(v.people.map((q, i) => `<button type="button" class="conversa${q.unread ? ' nova' : ''}"${nav({ id: `de:${q.id}`, act: 'conversa', ok: 'Abrir', first: !i, data: { de: q.id } })}>${foto(q.id)}<span><b>${esc(q.nome)}</b><small>${esc(q.last ? q.last.t : q.sub)}</small></span><i class="num">${q.last ? esc(q.last.date) : ''}${q.unread ? `<em>${q.unread}</em>` : ''}</i></button>`).join(''), 'conversas');
    },
    resenha(p) {
      const f = (p.feed = K.feedView(run.c)), eu_ = upper(run.c.players[run.c.me.id].name);
      if (p.posta) return cabeca('O que postar?') + lista(f.options.map((o, i) => `<button type="button" class="posta"${nav({ id: `posta:${o.id}`, act: 'publica', ok: 'Postar', first: !i, data: { id: o.id } })}><b>${esc(o.t)}</b><small>${esc(o.d)}</small></button>`).join(''), 'opcoes');
      const post = (q, i) => ler(`post:${i}`, 'post meu', `<b>${esc(eu_)}</b><p>${esc(q.t)}</p><small>${esc(q.date)} · <b class="num">${esc(q.likes)}</b> curtidas</small>${q.coms.map(([de, t]) => `<small class="coment"><b>${esc(de)}</b> ${esc(t)}</small>`).join('')}`);
      return cabeca('Resenha', `<b class="num">${esc(f.fol)}</b> seguidores`) + lista(`<button type="button" class="postar"${nav({ id: 'postar', act: 'postar', off: f.why, ok: 'Escolher', first: true })}>Postar</button>${f.posts.slice(0, 1).map(post).join('')}${f.others.map((q, i) => ler(`outro:${i}`, 'post', `<b>${esc(q.de)}</b><p>${esc(q.t)}</p>`)).join('')}${f.posts.slice(1).map((q, i) => post(q, i + 1)).join('')}`, 'feed');
    },
    banco(p) {
      const b = (p.conta = K.bankView(run.c));
      return cabeca('Banco Cofrinho') + `<p class="saldo"><small>Saldo</small><b class="num">${money(b.cash)}</b></p><p class="app-secao">Extrato</p>` + lista(b.lines.map((q, i) => ler(`linha:${i}`, 'extrato-linha', `<small class="num">${esc(q.date)}</small><span>${esc(q.label)}</span><b class="num ${q.v > 0 ? 'sobe' : ''}">${q.v > 0 ? '+' : '−'}${money(Math.abs(q.v))}</b>`, !i)).join('') || '<p class="fone-calmo">Nenhum movimento ainda.</p>', 'extrato');
    },
    noticias() {
      return cabeca('Gazeta do Alambrado') + lista(K.news(run.c, 12).map((n, i) => `<button type="button" class="nota"${nav({ id: `nota:${i}`, act: 'gazeta', ok: 'Abrir o jornal', first: !i, data: { at: i } })}><small class="num">${esc(n.date)}</small><b>${esc(n.title)}</b></button>`).join('') || '<p class="fone-calmo">A primeira edição sai na semana que vem.</p>', 'notas');
    },
    historia(p) {
      const s = (p.linha = K.storyView(run.c)), abertos = s.chapters.filter((q) => q.open).reverse(), curto = run.c.options.scenes === 'resumo';
      return cabeca('História') + lista(`${selector({ id: 'cenas', label: 'Cenas', value: curto ? 'Só o resumo' : 'Completas', at: curto ? 1 : 0, count: 2, first: false })}
        ${s.threads.map((q) => ler(`fio:${q.id}`, `fio-linha${q.call ? ' chama' : ''}`, `${foto(q.com)}<span><b>${esc(q.nome)}</b><small>${esc(q.call ? `Espera você: ${q.call.onde}` : q.titulo)}</small></span><i class="passos">${Array.from({ length: q.total }, (_, i) => `<i class="${i < q.step ? 'on' : ''}"></i>`).join('')}</i>`)).join('')}
        ${abertos.map((q, i) => ler(`cap:${q.n}`, 'capitulo', `<small>${esc(q.rotulo)}</small><b>${esc(q.titulo)}</b>`, !i)).join('')}`, 'historia');
    },
  };
  function conversa(p) {
    const q = (p.papo = K.chatView(run.c, p.de)), falta = q.msgs.filter((m) => m.re && m.esc == null), ultima = falta[falta.length - 1];
    const balao = (m, i) => {
      const fim = i === q.msgs.length - 1, r = m === ultima;
      return `${ler(`msg:${m.n}`, 'balao', `${esc(m.t)}<small class="num">${esc(m.date)}</small>`, fim && !r && !m.lugar)}
        ${m.esc != null ? `<p class="balao meu">${esc(m.re[m.esc])}</p>${m.r ? `<p class="balao">${esc(m.r)}</p>` : ''}` : ''}
        ${m.lugar ? `<button type="button" class="encontro"${nav({ id: `vai:${m.n}`, act: 'encontra', ok: 'Ir para lá', first: fim, data: { id: m.lugar } })}>Ir ao encontro</button>` : ''}
        ${m.re && m.esc == null ? `<div class="respostas-fone" data-group="re${m.n}">${m.re.map((t, k) => `<button type="button" class="responde"${nav({ id: `re:${m.n}:${k}`, act: 'responde', ok: 'Responder', first: r && !k, data: { n: m.n, i: k } })}>${esc(t)}</button>`).join('')}</div>` : ''}`;
    };
    return `<header class="app-topo papo">${foto(q.id)}<b>${esc(q.nome)}</b></header>` + lista(q.msgs.map(balao).join('') || `<p class="fone-calmo">Nenhuma conversa ainda. ${esc(q.sub)}</p>`, 'papo');
  }

  // ---------- folha ao lado ----------

  function contato(id, v) {
    const q = v.people.find((x) => x.id === id); if (!q) return '';
    return `<header><h2>${esc(q.nome)}</h2>${q.bond == null ? '' : `<span>${LACO(q.bond)}</span>`}</header><div class="quem-e">${foto(id)}<p class="aparte">${esc(q.sub)}</p></div>
      ${q.bond == null ? '' : `<div class="estados">${gauge({ label: 'Laço', value: q.bond, note: q.bond, low: q.bond < 25 })}</div>`}${q.vantagem ? `<p class="aparte vantagem">${q.forte ? '<b>Laço forte.</b> ' : '<b>Com laço 75:</b> '}${esc(q.vantagem)}.</p>` : ''}`;
  }
  const folhas = {
    inicio: (p, v) => `<header><h2>Quem é quem</h2><span>o laço de cada um</span></header><ul class="lacos">${v.people.filter((q) => q.bond != null).sort((a, b) => b.bond - a.bond).map((q) => `<li>${foto(q.id)}<span><b>${esc(q.nome)}</b><small>${esc(q.vantagem ? (q.forte ? q.vantagem : `Com 75: ${q.vantagem.toLowerCase()}`) : q.sub)}</small></span><i class="laco-barra${q.forte ? ' forte' : ''}" style="--k:${(q.bond / 100).toFixed(2)}"></i><b class="num">${q.bond}</b></li>`).join('')}</ul>`,
    mensagens: (p, v) => contato(p.de || (p.item || '').split(':')[1] || v.people[0].id, v),
    resenha(p) {
      const f = p.feed, L = K.lifeView(run.c), o = p.posta && f.options.find((x) => `posta:${x.id}` === p.item);
      if (p.posta) { const x = o || f.options[0]; return `<header><h2>${esc(x.t)}</h2></header><p class="fala">${esc(x.d)}</p><span class="efeitos">${custas(x.hints)}</span><p class="aparte">Um post por semana. Os comentários vêm junto, querendo ou não.</p>`; }
      return `<header><h2>${esc(f.fol)}</h2><span>seguidores</span></header><p class="fala">${f.delta ? `${f.delta > 0 ? 'Subiu' : 'Caiu'} <b class="${f.delta > 0 ? 'sobe' : 'cai'}">${esc(f.week)}</b> nesta semana.` : 'Parado nesta semana.'}</p>
        <div class="estados">${gauge({ label: 'Estilo', value: Math.min(100, L.estilo.value), note: L.estilo.label })}</div><p class="aparte">Gol, nota alta e jogo da seleção trazem gente. Estilo e celular bom fazem cada post andar mais longe, e as marcas pagam por seguidor.</p>`;
    },
    banco(p) {
      const b = p.conta, linha = (q) => `<div><dt>${esc(q.label)}</dt><dd class="num">${money(q.mes)}</dd></div>`;
      return `<header><h2>Todo mês</h2><span class="${b.income >= b.out ? 'sobe' : 'cai'}">${b.income >= b.out ? 'sobra' : 'falta'} ${money(Math.abs(b.income - b.out))}</span></header><dl class="por-mes"><div class="entra"><dt>Salário, já sem o imposto</dt><dd class="num">${money(b.income)}</dd></div>${b.bills.map(linha).join('') || '<div><dt>Nenhuma conta fixa</dt><dd>–</dd></div>'}<div class="soma"><dt>Sai por mês</dt><dd class="num">${money(b.out)}</dd></div></dl>`;
    },
    noticias(p) {
      const n = K.news(run.c, 12)[Number((p.item || '').split(':')[1]) || 0]; if (!n) return '<header><h2>Gazeta do Alambrado</h2></header>';
      return `<header><h2>${esc(n.title)}</h2></header><p class="fala">${esc(n.text)}</p><p class="aparte">${esc(n.date)}. A página inteira, com foto e classificados, está no jornal.</p>`;
    },
    historia(p) {
      const s = p.linha, [k, id] = (p.item || '').split(':'), fio = k === 'fio' && s.threads.find((q) => q.id === id), cap = s.chapters.find((q) => k === 'cap' && q.n === Number(id)) || s.chapters.filter((q) => q.open).pop();
      if (fio) return `<header><h2>${esc(fio.titulo)}</h2><span class="num">${fio.step} de ${fio.total}</span></header><p class="fala">${esc(fio.pergunta)}</p><p class="aparte">${fio.call ? `<b>${esc(fio.quem)}</b> espera você em: <b>${esc(fio.call.onde)}</b>. É só gastar uma folga.` : fio.step >= fio.total ? 'Esta história chegou ao fim.' : `O próximo passo vem sozinho: ${esc(fio.quem)} chama pelo celular.`}</p>`;
      return `<header><h2>${esc(cap.titulo)}</h2><span>${esc(cap.rotulo)}</span></header><p class="fala">${esc(cap.linha)}</p><ol class="vividas">${cap.scenes.map((x) => `<li><small class="num">${esc(x.date)}</small><b>${esc(x.titulo)}</b>${x.esc ? `<span>Você: ${esc(x.esc)}</span>` : ''}</li>`).join('') || '<li><span>Ainda não aconteceu nada aqui. Vai acontecer.</span></li>'}</ol>`;
    },
  };

  const mudar = { cenas: () => K.setOptions(run.c, { scenes: run.c.options.scenes === 'resumo' ? 'completas' : 'resumo' }) };
  return {
    html: (p) => {
      const v = (p.fone = K.phoneView(run.c)), k = p.app || 'inicio'; p.hora = horaDaSemana(K.lifeView(run.c).free);
      return `<div class="celular-lado">${aparelho(v, telas[k](p, v), { hora: RELOGIO[p.hora], cls: p.app ? 'app-aberto' : '' })}</div><aside class="folha papel celular-folha" data-scroll="folha">${folhas[k](p, v)}</aside>`;
    },
    adjust: (key) => { mudar[key](); run.save(); },
    // A folha ao lado mostra o detalhe do item em foco: só ela precisa mudar.
    focus: (id, p) => { if (id === p.item || !p.app) return; p.item = id; const el = flow.box.querySelector('.celular-folha'); if (el) el.innerHTML = folhas[p.app](p, p.fone); },
    act: {
      app: (el, p) => abre(p, el.dataset.app),
      conversa: (el, p) => { K.markRead(run.c, el.dataset.de); run.save(); abre(p, 'mensagens', { de: el.dataset.de, volta: p.app ? 'lista' : 'inicio' }); },
      responde: (el, p) => { const r = K.reply(run.c, Number(el.dataset.n), Number(el.dataset.i)); if (!r.ok) { flow.toast(r.message, { type: 'erro' }); return; } run.save(); if (r.changes.length) flow.toast(aviso(r.changes), { title: p.papo.nome }); abre(p, 'mensagens', { de: p.de, volta: p.volta }); },
      encontra: (el) => flow.go('car-lugar', { id: el.dataset.id }),
      desce: () => flow.panel.move(0, 1),
      postar: (_, p) => abre(p, 'resenha', { posta: true }),
      publica: (el, p) => { const r = K.post(run.c, el.dataset.id); if (!r.ok) { flow.toast(r.message, { type: 'erro' }); return; } run.save(); flow.play('stamp'); flow.toast(aviso(r.changes) || 'Está no ar.', { title: 'Postado' }); abre(p, 'resenha', {}, 'post:0'); },
      gazeta: (el) => flow.go('car-noticias', { at: Number(el.dataset.at) }),
    },
    back: (p) => {
      if (p.posta) { abre(p, 'resenha'); return true; }
      if (p.de && p.volta === 'lista') { abre(p, 'mensagens', {}, `de:${p.de}`); return true; }
      if (p.app) { abre(p, null, {}, `app:${p.app}`); return true; }
      return false;
    },
    voltar: (p) => (p.app ? 'Voltar' : null),
    theme: (p) => temaDaHora(p.hora || 'noite'),
    scene: (p) => ({ print: { kind: 'lugar', id: { fundos: 'quarto', pensao: 'pensao' }[K.lifeView(run.c).home.id] || 'laje', hora: p.hora || 'noite', paisagem: K.lifeView(run.c).paisagem }, ...(narrow() ? {} : { models: [eu(run, { pose: 'espera' })], view: 'corpo', side: -0.36, up: -0.05, zoom: 0.95, cut: false }) }),
  };
};
