// Aba Você: o dossiê do personagem. À esquerda o índice; o foco nele já vira a página.
import { esc, nav, carteirinha, radar, trend, item, fact, crest } from '../../../kit.js';
import { themeOf, hex } from '../../../theme.js';
import { miniatura } from '../../../arte/objetos.js';
import { me, teamOf, money, comma, plural, upper, narrow, longName } from '../pecas.js';
import { PORTA } from '../vida/comum.js';

const PAGES = [['ficha', 'Ficha'], ['evolucao', 'Evolução'], ['metas', 'Objetivos'], ['marcas', 'Características'], ['equipe', 'Equipe pessoal'], ['vida', 'Vida']];
const stars = (n, of = 5) => `<span class="estrelas" aria-label="${n} de ${of}">${'★'.repeat(n)}<i>${'★'.repeat(of - n)}</i></span>`;
const meters = (h) => `${comma(h, 2)} m`;

export const selfTab = ({ flow, run, K }) => {
  const say = (r) => { flow.toast(r.message, { type: r.ok ? 'ok' : 'erro' }); if (r.ok) flow.play('stamp'); run.save(); flow.refresh(); };
  const progress = (k) => `<i class="progresso" style="--k:${Math.min(1, k).toFixed(3)}"></i>`;

  const pages = {
    ficha(m) {
      const p = m.player, t = run.team, main = p.attrs.filter((a) => a.main).slice(0, 8), nat = K.playerCard(run.c, p.id);
      return `<div class="dossie-ficha"><div>${carteirinha({ player: { look: p.look, number: p.number }, team: t, name: p.name, cls: longName(p.name), sign: p.fullName || p.name, number: p.number, w: 29, fields: [['Posição', p.posLabel], ['Idade', `${p.age} anos`], ['Pé', p.footLabel || (p.foot === 'L' ? 'Canhoto' : 'Destro')], ['Altura', meters(p.height)]] })}
        </div>${radar({ values: main.map((a) => ({ label: a.label, value: a.value })), size: 330 })}
        <div class="atributos">${p.attrs.map((a) => `<span class="atributo${a.main ? ' principal' : ''}"><span>${esc(a.label)}</span><i style="--k:${a.bar}"></i><b class="num">${a.value}</b></span>`).join('')}</div>
        <dl class="pares"><div><dt>Drible</dt><dd>${stars(p.stars)}</dd></div><div><dt>Pé ruim</dt><dd>${stars(p.weakFoot)}</dd></div><div><dt>Valor</dt><dd class="num">${money(p.value)}</dd></div><div><dt>Futuro</dt><dd>${esc(nat.promise)}</dd></div>
            <div><dt>Seleção</dt><dd>${m.caps.apps ? plural(m.caps.apps, 'jogo', 'jogos') : nat.national ? `${nat.national.place}º na fila, ${nat.national.spots} vagas` : 'Fora do radar'}</dd></div><div><dt>Jeito</dt><dd>${esc(m.persona.label)}</dd></div></dl></div>`;
    },
    evolucao(m) {
      const pts = m.curve.map((x) => x[2]), s = m.season, first = m.curve[0], b = m.past.length < 6 ? m.base : null; // o que fez no bairro, enquanto couber
      const rows = m.past.slice().reverse().slice(0, 6).map((l) => `<tr><td>${l.year}</td><td class="t-clube">${crest(teamOf(l.club), 24)}<span>${esc(l.clubName)}</span></td><td>${l.age}</td><td>${l.apps}</td><td>${l.goals}</td><td>${l.assists}</td><td>${l.apps ? comma(l.avg, 2) : '–'}</td><td><b>${l.ovr}</b></td></tr>`).join('');
      const wins = [...m.titles.map((x) => `${x.label}, ${x.year}`), ...m.awards.map((x) => `${x.label}, ${x.year}`)];
      return `<div class="dossie-evolucao"><div class="linha-fatos">${fact('nota agora', m.player.ovr)}${fact('jogos no ano', s.apps)}${fact('gols', s.goals)}${fact('passes para gol', s.assists)}${fact('média', s.apps ? comma(s.avg, 2) : '–')}</div>
        ${trend({ points: pts, from: first ? String(first[0]) : '', to: 'hoje', height: 8 })}
        <table class="anos"><thead><tr><th>Ano</th><th>Clube</th><th>Idade</th><th>Jogos</th><th>Gols</th><th>Passes</th><th>Média</th><th>Nota</th></tr></thead><tbody>
          <tr class="agora"><td>${run.c.year}</td><td class="t-clube">${crest(run.team, 24)}<span>${esc(run.team.name)}</span></td><td>${m.player.age}</td><td>${s.apps}</td><td>${s.goals}</td><td>${s.assists}</td><td>${s.apps ? comma(s.avg, 2) : '–'}</td><td><b>${m.player.ovr}</b></td></tr>${rows}
          ${b ? `<tr><td>${b.year}</td><td class="t-clube">${crest(teamOf('unidos'), 24)}<span>Bairro Novo</span></td><td>${b.age}</td><td>${b.apps}</td><td>${b.goals}</td><td>${b.assists}</td><td>${b.apps ? comma(b.avg, 2) : '–'}</td><td><b>${b.ovr}</b></td></tr>` : ''}</tbody></table>
        <p class="aparte">${wins.length ? esc(wins.slice(-4).join(' · ')) : 'O armário de taças ainda está vazio.'}</p></div>`;
    },
    metas(m) {
      const goal = (g, reward = '') => `<li class="${g.done ? 'feito' : ''}"><span class="caixa"></span><p><b>${esc(g.label)}</b>${reward ? `<small>${esc(reward)}</small>` : ''}${progress(g.progress ?? g.have / g.need)}</p><b class="num">${Number.isInteger(g.need) ? `${g.have} de ${g.need}` : `${comma(g.have, 2)} de ${comma(g.need, 1)}`}</b></li>`;
      return `<div class="dossie-metas"><section><h3 class="secao">Da temporada</h3><ul class="metas">${m.seasonGoals.map((g) => goal(g)).join('') || '<li><p>Saem no começo do ano.</p></li>'}</ul></section>
        <section><h3 class="secao">De ${esc(m.agent.name)}, seu empresário <span>prestígio ${m.agent.level} de 5</span></h3><ul class="metas">${m.agent.goals.map((g) => goal(g, g.reward)).join('')}</ul></section>
        <section><h3 class="secao">Seu jeito <span>${esc(m.persona.label)}</span></h3><p class="aparte">${esc(m.persona.desc)} O jeito vem das suas respostas nos acontecimentos.</p></section></div>`;
    },
    marcas() {
      const list = K.marksView(run.c).sort((a, b) => b.ready - a.ready || !!a.blocked - !!b.blocked || b.progress - a.progress);
      return `<div class="dossie-marcas" data-group="marcas" data-geo data-scroll="marcas">${list.map((x) => `<button type="button" class="marco${x.ready ? ' pronto' : ''}"${nav({ id: `marca:${x.id}`, act: 'claim', off: x.ready ? null : x.blocked || 'Ainda falta: cumpra o que está na ficha.', ok: 'Liberar', data: { mark: x.id } })}><span><b>${esc(x.label)}</b><small>${esc(x.desc)}</small></span>
        <span class="marco-falta">${x.req.map((q) => `<span>${esc(q.label)} <b class="num">${q.have >= q.need ? 'feito' : `${q.have} de ${q.need}`}</b></span>`).join('')}${progress(x.progress)}</span></button>`).join('')}</div>`;
    },
    equipe() {
      return `<div class="dossie-lista" data-group="equipe"><p class="aparte">Pagos do seu bolso, todo mês. Cancele quando quiser.</p>${K.hiresView(run.c).map((h) => item({ id: `equipe:${h.id}`, act: 'hire', data: { hire: h.id }, title: h.label, sub: h.desc, end: `${h.on ? '<em class="selo-on">Contratado</em>' : ''}<span class="num">${money(h.cost)}</span>`, ok: h.on ? 'Dispensar' : 'Contratar', off: h.on || h.afford ? null : `Custa ${money(h.cost)} por mês e você tem ${money(run.c.me.cash)}.` })).join('')}</div>`;
    },
    // O que é dele fora do campo; cada linha abre a tela daquilo.
    vida() {
      const L = K.lifeView(run.c), b = K.bankView(run.c), R = K.closetView(run.c), A = K.assetsView(run.c), meus = A.filter((a) => a.owned), sobra = b.income - b.out, veste = R.partes.filter((x) => x.now), top = R.partes[0].items.find((x) => x.id === R.partes[0].now.id), [, a1, a2] = top.cores[R.partes[0].now.color];
      const linha = (porta, media, title, sub, end) => item({ id: `vida:${porta}`, act: 'porta', data: { porta }, media, title, sub, end, ok: 'Abrir' });
      return `<div class="dossie-vida"><div class="linha-fatos">${fact('na conta', money(b.cash))}${fact('sobra por mês', money(sobra))}${fact('seguidores', L.fol)}${fact('estilo', esc(L.estilo.label))}</div><div class="dossie-lista" data-group="vida" data-scroll="vida">
        ${linha('loja:casa', miniatura('casa', L.home.id), L.home.nome, L.home.desc, L.home.mes ? `<span class="num">${money(L.home.mes)}</span><small>por mês</small>` : '')}
        ${linha('garagem', L.car ? miniatura('carro', L.car.id, { cor: L.car.color }) : miniatura('onibus'), L.car ? L.car.nome : 'A pé e de ônibus', L.car ? L.car.desc : 'Sem carro, ir ao Bairro Novo cansa e custa passagem.', L.cars.length ? `<span>${plural(L.cars.length, 'carro', 'carros')}</span>` : '')}
        ${linha('guarda-roupa', miniatura('roupa', top.id, { tipo: top.tipo, cor: a1, cor2: a2, arte: top.arte }), 'Guarda-roupa', veste.map((x) => x.now.nome).join(', '), `<span>${plural(R.partes.reduce((s, x) => s + x.items.length, 0), 'peça', 'peças')}</span>`)}
        ${linha('loja:celular', `<i class="mini-fone" style="--casco:${hex(L.phone.cor)}"></i>`, L.phone.nome, L.phone.desc, L.phone.mes ? `<span class="num">${money(L.phone.mes)}</span><small>por mês</small>` : '')}
        ${linha('loja:projeto', miniatura('planta'), 'Projetos', meus.length ? meus.map((x) => x.label).join(', ') : 'Dinheiro parado não joga. O empresário tem ideias.', `<span>${meus.length} de ${A.length}</span>`)}</div></div>`;
    },
  };

  return {
    html: (p) => {
      p.page = p.page || 'ficha';
      const m = K.meView(run.c), ready = K.marksView(run.c).some((x) => x.ready), T = themeOf(run.team);
      return `<div class="dossie" style="--clube:${hex(T.main)}"><nav class="dossie-indice" data-group="indice">${PAGES.map(([id, label]) => `<button type="button" class="indice${id === p.page ? ' aberta' : ''}"${nav({ id: `pag:${id}`, first: id === p.page })}><span>${label}${id === 'marcas' && ready ? ' <em>nova</em>' : ''}</span></button>`).join('')}</nav>
        <div class="dossie-pagina papel conteudo">${pages[p.page](m)}</div></div>`;
    },
    focus: (id, p) => { const [k, v] = id.split(':'); if (k === 'pag' && v !== p.page) { p.page = v; flow.refresh(); } },
    act: {
      claim: (el) => say(K.claimMark(run.c, el.dataset.mark)),
      hire: (el) => { const h = K.hiresView(run.c).find((x) => x.id === el.dataset.hire); say(K.setHire(run.c, h.id, !h.on)); },
      porta: (el) => { const [tela, o] = PORTA[el.dataset.porta]; flow.go(tela, { ...o }); },
    },
    scene: () => (narrow() ? null : { print: { kind: 'letras', lines: [upper(run.c.players[run.c.me.id].name)], box: [0.042, 0.115, 0.27, 0.24] }, models: [me(run, { pose: 'maos_cintura' })], view: 'corpo', side: -0.36, up: -0.05, zoom: 0.95, cut: false }),
  };
};
