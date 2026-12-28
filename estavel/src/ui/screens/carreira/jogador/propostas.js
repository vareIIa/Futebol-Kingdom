// Propostas sobre a mesa (lado a lado, linha por linha) e a negociação: o contrato
// aberto, o diretor do outro lado reagindo ao que se mexe, a caneta e o carimbo.
import { esc, nav, button, selector, crest, photo, nameLines } from '../../../kit.js';
import { themeOf, themeVars } from '../../../theme.js';
import { Signing } from '../../../assinar.js';
import { teamOf, me, stranger, money, plural, narrow, the } from '../pecas.js';
import { clauses, contractPaper } from './papel.js';
import { rosto } from '../dupla/pecas.js';

const NUMBER = { 1: 'Um clube quer', 2: 'Dois clubes querem', 3: 'Três clubes querem', 4: 'Quatro clubes querem' };
const RANK = ['reserva', 'promessa', 'rodizio', 'titular', 'estrela'];
const SIGN = [0.25, 1.35], HIT = 1.7, DONE = 2.3; // s: assinatura, carimbo e fim da cena
// Passos de cada valor, em fração do que o clube ofereceu.
const STEP = { wage: 0.05, luvas: 0.1, bonus: 0.1, release: 0.1 };
const neat = (v) => { if (v <= 0) return 0; const k = 10 ** Math.max(1, Math.floor(Math.log10(v)) - 1); return Math.round(v / k) * k; };

export function registerOffers(flow, app, run) {
  const { K } = run;
  const name = () => { const p = run.c.players[run.c.me.id]; return [p.first, p.last].filter(Boolean).join(' ') || p.name; };
  const alvo = () => (run.dupla ? 'vocês dois' : 'você');
  // Em dupla o clube leva os dois: a assinatura do outro aparece no pé do papel dele.
  const assinou = (o) => (run.dupla && o.dele ? `<span class="dupla-assinou">${rosto(run, true, 2.2)}<b>${esc(run.dupla.nome)} já assinou</b></span>` : '');

  // ---------- a mesa ----------

  // O melhor valor de cada linha ganha um círculo de caneta: comparar é bater o olho.
  function best(list) {
    if (list.length < 2) return {};
    const top = (f) => { const v = list.map(f), m = Math.max(...v); return v.filter((x) => x === m).length === 1 ? v.indexOf(m) : -1; };
    return { wage: top((o) => o.wage), role: top((o) => RANK.indexOf(o.role)), luvas: top((o) => o.luvas), bonus: top((o) => o.bonus) };
  }
  // O contrato em vigor na mesma folha das propostas: é contra ele que se compara.
  function current() {
    const c = run.c, m = K.meView(c), k = m.contract;
    return { today: true, club: { id: c.clubId, div: c.clubs[c.clubId].div }, kindLabel: 'Seu contrato hoje', ...k, years: k.until - c.year + 1, luvas: 0, pitch: `${plural(m.season.apps, 'jogo', 'jogos')} no ano. Para o técnico: ${m.trustLabel.toLowerCase()}. Para a torcida: ${m.fansLabel.toLowerCase()}.` };
  }
  function sheet(o, i, B, first) {
    const t = teamOf(o.club.id), rows = clauses(o, K), style = themeVars(themeOf(t));
    const amor = run.c.me.coracao === o.club.id && !o.today; // o time para o qual ele torce desde sempre
    const body = `<span class="oferta-papel-topo">${crest(t, 60)}<span><b>${esc(t.name)}</b><small>${amor ? '<em class="oferta-amor">Seu time do coração</em>' : esc(o.kindLabel)}, ${o.club.div === 1 ? 'Liga Pindorama' : 'Liga do Acesso'}</small></span></span>
      <span class="oferta-papel-fala">${esc(o.pitch)}</span>
      <span class="oferta-papel-linhas">${rows.map(([key, k, v, x]) => `<span class="${B[key] === i ? 'melhor' : ''}"><small>${esc(k)}</small><b>${o.today && key === 'luvas' ? '–' : esc(v)}</b>${key === 'wage' || key === 'years' ? `<small>${esc(x)}</small>` : ''}</span>`).join('')}</span>`;
    if (o.today) return `<div class="oferta-papel oferta-papel-minha" style="${style}">${body}</div>`;
    return `<button type="button" class="oferta-papel papel" style="${style}"${nav({ id: `of:${o.id}`, act: 'open', ok: 'Ler e negociar', first, data: { offer: o.id } })}>${body}${assinou(o)}
      <span class="oferta-papel-pe">${o.rivals.length ? `Na sua posição: ${o.rivals.slice(0, 2).map((q) => `${esc(q.name)} ${q.ovr}`).join(', ')}` : 'Ninguém na sua posição'}</span></button>`;
  }
  // Por que estes papéis estão na mesa.
  const RECADO = {
    livre: () => 'Seu contrato acabou. Escolha onde jogar o próximo ano.',
    cedo: () => 'Veio antes da hora. Dá para assinar ou esperar.',
    teste: (list) => (list.some((o) => o.club.id === run.c.me.coracao) ? 'O homem do boné cumpriu a palavra.' : `Ainda não foi com ${the(run.c.me.coracao)}. Outros viram.`),
  };
  // Quem veio da rua pode agradecer e voltar para o mural.
  async function esperar() {
    if (!(await flow.confirm({ title: 'Esperar no bairro?', text: 'O que está na mesa sai da mesa. O mural e o caderno do olheiro continuam lá.', ok: 'Esperar', cancel: 'Voltar' }))) return false;
    const r = K.esperaProposta(run.c);
    flow.toast(r.message, { type: r.ok ? 'ok' : 'erro' }); if (r.ok) run.step();
    return r.ok;
  }
  const def = (must) => ({
    music: 'meio', releia: () => {},
    enter: (p) => { p.at = p.at || null; },
    render: (p) => {
      const list = K.myOffers(run.c), recado = RECADO[p.s.reason], mesa = must || !list.length ? list : [current(), ...list], B = best(mesa);
      p.list = list;
      if (!list.length) return `<section class="tela tela-propostas vazia"><div></div><div class="folha papel"><h2 class="secao">Nenhuma proposta na mesa</h2><p>A janela ainda está aberta: se alguém ligar, você fica sabendo.</p>${button({ id: 'go', act: 'go', label: 'Seguir', strong: true, first: true })}</div></section>`;
      return `<section class="tela tela-propostas"><header class="mesa-topo"><p class="tira papel"><b>${NUMBER[list.length] || `${list.length} clubes querem`} ${alvo()}</b> ${must ? (recado ? esc(recado(list)) : 'O círculo marca a melhor condição. Quase tudo se negocia.') : 'Você pode ouvir, recusar ou deixar para lá.'}</p>${p.s.espera ? `<div class="papel" data-group="espera">${button({ id: 'espera', act: 'espera', label: 'Esperar no bairro', small: true, ok: 'Esperar' })}</div>` : ''}</header>
        <div class="mesa mesa-${mesa.length}" data-group="mesa" data-geo>${mesa.map((o, i) => sheet(o, i, B, p.at ? p.at === o.id : o === list[0])).join('')}</div></section>`;
    },
    focus: (id, p) => { p.at = id.startsWith('of:') ? id.slice(3) : p.at; },
    act: { open: (el) => flow.go('car-negocio', { id: el.dataset.offer }), espera: esperar, go: () => { K.advance(run.c); run.step(); } },
    extra: (p, el) => ({
      ...(el && el.dataset.offer ? { west: { label: 'Recusar', run: () => refuse(el.dataset.offer) } } : {}),
      ...(must || !p.list.length ? {} : { north: { label: 'Seguir sem assinar', run: () => { K.advance(run.c); run.step(); } } }),
    }),
    theme: (p) => { const o = p.list && (p.list.find((x) => x.id === p.at) || p.list[0]); return o ? teamOf(o.club.id) : run.team; },
    scene: (p) => {
      if (narrow()) return null;
      const o = p.list && (p.list.find((x) => x.id === p.at) || p.list[0]);
      return { models: [me(run, { club: o ? o.club.id : undefined, pose: 'maos_cintura' })], view: 'corpo', side: -0.36, cut: false };
    },
  });
  run.stop('offers', 'car-propostas', def(true));
  run.stop('offer', 'car-proposta', def(false));

  async function refuse(id) {
    const L = K.myOffers(run.c), o = L.find((x) => x.id === id);
    if (o && L.length === 1 && K.now(run.c).espera) return esperar(); // recusar a última é voltar para o bairro
    if (!o || !(await flow.confirm({ title: `Recusar ${o.club.name}?`, text: 'A proposta sai da mesa e não volta nesta janela.', ok: 'Recusar', danger: true }))) return false;
    const r = K.declineOffer(run.c, id);
    flow.toast(r.message, { type: r.ok ? 'ok' : 'erro' });
    run.save();
    if (r.ok && flow.cur === 'car-negocio') flow.pop(); else if (r.ok && !K.myOffers(run.c).length) run.step(); else flow.refresh();
    return r.ok;
  }

  // ---------- a negociação ----------

  const open = (p) => K.myOffers(run.c).find((o) => o.id === p.id);
  const changed = (p) => Object.keys(p.ask).filter((k) => p.ask[k] !== p.offer[k]);
  // O que o diretor faz com a cara enquanto o pedido muda, antes de responder.
  const MOODS = [[0.97, 'Ele já está com a caneta na mão.'], [1.005, 'Está como o clube escreveu.'], [1.08, 'Ele ajeitou o paletó e seguiu lendo.'], [1.18, 'Ele tirou os óculos para ler de novo.'], [1.32, 'Ele olhou para a porta.'], [9, 'Ele riu. Não foi de alegria.']];
  const mood = (w) => MOODS.find(([m]) => w <= m)[1];

  function clause(p, [key, label, , extra]) {
    const o = p.offer, v = p.ask[key], lock = !o.canTalk || !!p.signed, was = clauses(o, K).find((c) => c[0] === key)[2];
    const text = clauses({ ...o, ...p.ask, until: run.c.year + p.ask.years }, K).find((c) => c[0] === key)[2];
    if (lock) return `<div class="clausula-fixa"><span>${esc(label)}</span><b>${esc(was)}</b></div>`;
    const html = v !== o[key] ? `<s>${esc(was)}</s> <span class="caneta">${esc(text)}</span>` : esc(text);
    return selector({ id: key, label, html, desc: extra });
  }
  const tokens = (n) => `<span class="paciencia" aria-label="Paciência: ${n} de 3">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

  function table(p) {
    const o = p.offer, ask = changed(p), w = ask.length ? K.askWeight(run.c, o.id, p.ask) : 1, d = stranger(`Diretor ${o.club.name}`);
    if (p.signed) return `<aside class="diretor papel"><h2>${!p.signed.done ? 'Assinando' : p.signed.espera ? 'Falta uma assinatura' : 'Negócio fechado'}</h2><p class="fala">${p.signed.done ? esc(p.signed.message) : 'Letra firme, sem pressa.'}</p></aside>`;
    return `<aside class="diretor papel"><header>${photo({ look: d.look, kit: teamOf(o.club.id).kit }, { w: 8.4 })}<div><b>O diretor</b>${o.canTalk ? `<span>Paciência ${tokens(o.patience)}</span>` : `<span>${o.final ? 'Última palavra' : 'Pegar ou largar'}</span>`}</div></header>
      <p class="fala">${esc(ask.length ? mood(w) : p.say || o.pitch)}</p>
      ${o.now ? `<p class="aparte">Hoje você ganha ${money(o.now.wage)} por mês, até ${o.now.until}.</p>` : ''}${assinou(o)}</aside>`;
  }

  // Embaixo do papel, para a seta descer da última cláusula direto na caneta.
  function pen(p) {
    const o = p.offer, n = changed(p).length;
    if (p.signed) return p.signed.done ? button({ id: 'next', act: 'next', label: 'Seguir', strong: true, first: true, cls: 'botao-cheio' }) : '';
    return n ? button({ id: 'ask', act: 'ask', label: 'Fazer o pedido', sub: plural(n, 'cláusula mudada', 'cláusulas mudadas'), strong: true, ok: 'Pedir' }) + button({ id: 'undo', act: 'undo', label: 'Desfazer', ok: 'Desfazer' })
      : button({ id: 'sign', act: 'sign', label: 'Assinar', strong: true, first: !o.canTalk || p.agreed, ok: 'Assinar' }) + button({ id: 'no', act: 'no', label: 'Recusar', ok: 'Recusar' });
  }

  const pull = (p) => { p.offer = open(p); if (p.offer) p.ask = { wage: p.offer.wage, years: p.offer.years, role: p.offer.role, luvas: p.offer.luvas, bonus: p.offer.bonus, release: p.offer.release }; };
  flow.add('car-negocio', {
    enter: (p) => { if (!p.offer) pull(p); if (!p.offer) flow.pop(); },
    leave: (p) => { if (p.paper) p.paper.rest(); },
    // Em dupla, o outro assinou ou recusou: o que eu já tinha pedido continua no papel.
    releia: (p) => { if (p.signed) return false; const o = open(p); if (!o) { flow.pop(); return false; } p.offer = o; return true; },
    // Enquanto a caneta escreve, qualquer botão adianta para o carimbo.
    get any() { const p = flow.params; return flow.cur === 'car-negocio' && p.signed && !p.signed.done ? (q) => finish(q) : undefined; },
    render: (p) => {
      const o = p.offer, list = clauses(o, K), t = teamOf(o.club.id);
      const body = `<p class="contrato-texto">Pelo presente, ${esc(t.name)} contrata o atleta ${esc(name())}, camisa e chuteira por conta do clube, nas condições abaixo.</p><div class="clausulas-vivas" data-group="clausulas">${list.map((c) => clause(p, c)).join('')}</div>`;
      return `<section class="tela tela-negocio"><div class="negocio-papel">${contractPaper({ clubId: o.club.id, kind: o.kindLabel, body, sign: p.signed ? name() : '', seal: !!p.signed })}<div class="negocio-acoes" data-group="acoes" data-geo>${pen(p)}</div></div>${table(p)}</section>`;
    },
    adjust: (key, dir, p) => {
      const o = p.offer, A = p.ask;
      if (key === 'years') A.years = Math.max(1, Math.min(5, A.years + dir));
      else if (key === 'role') A.role = RANK[Math.max(0, Math.min(RANK.length - 1, RANK.indexOf(A.role) + dir))];
      else {
        const base = o[key] || o.wage * (key === 'luvas' ? 2 : 0.05), n = Math.round((A[key] - o[key]) / (base * STEP[key])) + dir, v = n === 0 ? o[key] : neat(o[key] + base * STEP[key] * n);
        A[key] = Math.max(key === 'wage' ? 1000 : key === 'release' ? 10000 : 0, v);
      }
    },
    extra: (p, el) => (!p.signed && changed(p).length && !(el && el.dataset.act === 'ask') ? { north: { label: 'Fazer o pedido', run: () => demand(p) } } : {}),
    act: {
      ask: (_, p) => demand(p),
      undo: (_, p) => { pull(p); flow.draw('wage'); },
      sign: (_, p) => {
        const r = K.signOffer(run.c, p.id);
        if (!r.ok) { flow.toast(r.message, { type: 'erro', seconds: 5 }); return; }
        run.save(); // já assinado: a cena que segue é só festa
        p.t = 0; p.signed = { message: r.message, done: false, espera: !!r.espera };
        p.paper = new Signing({ sign: SIGN, hit: HIT, flow, shake: [flow.box], onHit: () => { p.stamped = true; app.input.rumble(180, 0.9, 0.4); flow.dress(); } });
        flow.draw(null);
      },
      no: (_, p) => refuse(p.id),
      next: () => run.step(),
    },
    mount: (p, el) => { if (p.paper) p.paper.bind(el); },
    tick: (dt, p) => { if (!p.signed || p.signed.done) return; p.paper.at(p.t += Math.min(dt, 0.05)); if (p.t >= DONE) finish(p); },
    back: (p) => { if (p.signed) { run.step(); return undefined; } return true; },
    theme: (p) => teamOf(p.offer.club.id),
    scene: (p) => ({
      print: { kind: 'letras', lines: nameLines(p.offer.club.name), box: [0.042, 0.06, 0.318, 0.9] },
      models: [me(run, { club: p.offer.club.id, pose: p.stamped ? 'apresenta' : 'bracos_cruzados' })], view: 'corpo', side: -0.31, cut: false,
    }),
  });
  function demand(p) {
    const terms = Object.fromEntries(changed(p).map((k) => [k, p.ask[k]])), r = K.negotiate(run.c, p.id, terms);
    run.save();
    if (r.status === 'retirada') { flow.toast(r.message, { type: 'erro', title: 'Proposta retirada', seconds: 5 }); if (!K.myOffers(run.c).length && run.s.type !== 'week') run.step(); else flow.pop(); return; }
    p.say = r.message; p.agreed = r.status === 'aceito'; pull(p); flow.play(p.agreed ? 'stamp' : 'error'); flow.draw(p.agreed || !p.offer.canTalk ? 'sign' : 'wage'); flow.dress();
  }
  function finish(p) { p.t = DONE; p.paper.at(DONE); p.signed.done = true; flow.draw('next'); flow.dress(); }
}
