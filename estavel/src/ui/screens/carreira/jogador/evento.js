// Acontecimento: quem fala aparece de perto, com o assunto em letra de cartaz atrás; ao
// lado, a conversa e as respostas com o que cada uma muda. Depois, a consequência.
import { esc, nav, button, nameLines } from '../../../kit.js';
import { doll, stranger, me, beats, custas, efeito } from '../pecas.js';
import { terno, povo, coletiva } from '../cenario.js';

const WHO = { coach: 'Técnico', mate: 'Companheiro de time', press: 'Imprensa', fans: 'Arquibancada', agent: 'Seu empresário', family: 'Em casa', sponsor: 'Patrocinador', doctor: 'Clube', board: 'Presidente', scout: 'Observação' };
// Para o técnico, a mesma gente é outra coisa.
const WHO_BOSS = { ...WHO, mate: 'Do elenco', agent: 'Empresário' };
const POSE = { coach: 'bracos_cruzados', press: 'espera', fans: 'maos_cintura', agent: 'maos_cintura', board: 'bracos_cruzados', doctor: 'espera', mate: 'maos_cintura', sponsor: 'apresenta', scout: 'bracos_cruzados', family: 'espera' };

export function registerEvent(flow, app, run) {
  const { K } = run;

  function speaker(s) {
    const pose = POSE[s.who] || 'espera';
    // playerId é o companheiro citado no texto: só fala quando a conversa é com ele.
    if (s.who === 'mate' && s.playerId) return doll(run, s.playerId, { pose });
    const team = run.team;
    // Quem manda e quem paga vem de terno; a torcida, com a cor do time; a imprensa e a família,
    // de roupa comum; gente do clube usa o agasalho dele.
    if (['board', 'agent', 'sponsor'].includes(s.who)) return terno(s.speaker, { pose });
    if (s.who === 'fans') return povo(`Torcida ${team.id} ${s.id}`, { pose, texto: s.text, cor: team.kit.shirt });
    if (s.who === 'press') return povo(`${s.speaker} ${s.id}`, { pose, texto: s.text });
    if (s.who === 'family') return povo(`${s.speaker} ${run.c.seed}`, { pose, texto: s.text });
    return stranger(s.speaker, { pose, kit: team.kit });
  }

  const answer = (x) => `<button type="button" class="resposta"${nav({ id: `r${x.index}`, act: 'say', ok: 'Escolher', first: !x.index, data: { i: x.index } })}><b>${esc(x.label)}</b>
    ${x.gamble ? `<span class="efeitos"><i class="aposta">${esc(x.odds)}</i> Se der certo ${custas(x.hints)}</span><span class="efeitos">Se der errado ${custas(x.badHints)}</span>` : `<span class="efeitos">${custas(x.hints)}</span>`}</button>`;

  run.stop('event', 'car-evento', {
    enter: (p) => { p.t = 0; },
    render: ({ s, out }) => `<section class="tela tela-evento"><div class="evento-lado"></div><article class="folha papel evento-folha">
      <header><b>${esc(s.speaker)}</b><span>${(run.mode === 'manager' ? WHO_BOSS : WHO)[s.who]}</span></header>
      ${out ? `<p class="fala">${esc(out.text)}</p>${out.good != null ? `<b class="aposta-fim ${out.good ? 'sobe' : 'cai'}">${out.good ? 'Deu certo' : 'Deu errado'}</b>` : ''}<ul class="consequencia">${out.changes.map(efeito).join('') || '<li class="ja">Nada mudou. Às vezes é isso.</li>'}</ul>
          ${button({ id: 'next', act: 'next', label: 'Seguir', strong: true, first: true, ok: 'Seguir' })}`
    : `<p class="fala">${esc(s.text)}</p><div class="respostas" data-group="respostas" data-wrap>${s.choices.map(answer).join('')}</div>`}</article></section>`,
    act: {
      say: (el, p) => { p.out = K.choose(run.c, Number(el.dataset.i)); p.t = 0; run.save(); if (p.out.good != null) flow.play(p.out.good ? 'stamp' : 'error'); flow.draw(null); flow.dress(); flow.arrive(); },
      next: () => run.step(),
    },
    mount: (p, el) => beats(p, 0, el),
    tick: (dt, p) => { if (p.out && p.t < 3) beats(p, dt, flow.box); },
    back: (p) => { if (p.out) run.step(); else run.leave(); },
    // A resposta à imprensa é na mesa de entrevista.
    scene: ({ s, out }) => ({
      print: { kind: 'letras', lines: nameLines(s.title), box: [0.042, 0.075, 0.44, 0.62] },
      ...(out && s.who === 'press' ? coletiva(run, { side: -0.245, up: -0.1, cut: true })
        : { models: [out ? me(run, { pose: out.good === false ? 'maos_cintura' : 'bracos_cruzados' }) : speaker(s)], view: 'busto', side: -0.245, up: -0.16, zoom: 0.86, cut: true }),
    }),
  });
}
