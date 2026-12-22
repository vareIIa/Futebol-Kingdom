// Aba Treino: o cartaz diz o foco; a folha compara todos (o que enche e quanto falta) e
// mostra o que a semana passada rendeu, com as barras enchendo.
import { esc, nav, selector } from '../../../kit.js';
import { me, beats, tip, narrow } from '../pecas.js';

const POSE = { finalizacao: 'pe_na_bola', criacao: 'pe_na_bola', drible: 'embaixadinha', pernaruim: 'embaixadinha', descanso: 'espera', velocidade: 'maos_cintura', fisico: 'maos_cintura', marcacao: 'bracos_cruzados', tatico: 'bracos_cruzados' };
const FILL = 1.1; // s que as barras da semana passada levam para encher

export const trainTab = ({ flow, run, K }) => {
  const ease = (k) => 1 - (1 - k) ** 3;

  // Um atributo: a parte inteira é a nota e a fração é a barra até o próximo ponto.
  const attr = (a) => `<span class="atributo${a.main ? ' principal' : ''}"><span>${esc(a.label)}</span><i style="--k:${a.bar}"></i><b class="num">${a.value}</b></span>`;

  function row(f, plan) {
    const on = f.id === plan.focus;
    return `<button type="button" class="foco-linha${on ? ' escolhido' : ''}"${nav({ id: `foco:${f.id}`, act: 'focus', ok: on ? 'Já é este' : 'Treinar isto', first: on, data: { focus: f.id } })}>
      <span class="marca-x"></span><b>${esc(f.label)}</b><span class="foco-atributos">${f.attrs.length ? f.attrs.map(attr).join('') : '<em>Recupera o fôlego. Não evolui nada.</em>'}</span></button>`;
  }

  function lastWeek(r) {
    if (!r) return `<section class="treino-passado"><h3 class="secao">Semana passada</h3><p>Ainda não houve treino. O resultado aparece aqui toda semana: a barra enche e, no fim dela, o atributo sobe um ponto.</p></section>`;
    return `<section class="treino-passado"><h3 class="secao">Semana passada <span>${esc(r.focusLabel)}</span></h3>
      <div class="ganhos">${r.changes.slice(0, 5).map((x, i) => `<div class="ganho" data-ganho="${i}"><span>${esc(x.label)}</span><i><u></u></i><b class="num">${Math.floor(x.from)}</b><em class="sobe"></em></div>`).join('')}</div>
      <p class="aparte">${esc(r.note)}</p></section>`;
  }

  // Barras no instante k (0 a 1): passam do cheio para o ponto seguinte.
  function pour(p, root) {
    const r = p.report, k = ease(Math.min(1, Math.max(0, (p.t - 0.25) / FILL)));
    if (!r) return;
    for (const el of root.querySelectorAll('[data-ganho]')) {
      const x = r.changes[Number(el.dataset.ganho)], v = x.from + (x.to - x.from) * k, n = Math.floor(v + 1e-6), up = n - Math.floor(x.from);
      el.querySelector('u').style.width = `${((v - n) * 100).toFixed(1)}%`;
      el.querySelector('b').textContent = n;
      el.querySelector('em').textContent = up > 0 ? `▲ ${up}` : '';
      if (up > 0 && !el.classList.contains('virou')) { el.classList.add('virou'); if (k < 1) flow.play('stamp'); }
    }
  }

  return {
    html: (p) => {
      const o = K.trainingOptions(run.c), i = o.intensity.findIndex((x) => x.id === o.plan.intensity), it = o.intensity[i], hurt = run.c.players[run.c.me.id].inj;
      p.report = K.meView(run.c).report;
      const after = Math.max(5, Math.min(100, o.energy - it.energy + o.recovery));
      return `<div class="treino-folha papel">
        <section class="treino-focos" data-group="focos"><h2 class="secao">Foco da semana <span>vale até você trocar</span></h2>${o.focus.map((f) => row(f, o.plan)).join('')}</section>
        <section class="treino-lado">${lastWeek(p.report)}
          <div class="treino-carga">${selector({ id: 'intensity', label: 'Intensidade', value: it.label, at: i, count: o.intensity.length })}
            <dl><div><dt>Evolução</dt><dd>${o.focus.find((f) => f.id === o.plan.focus).rest ? 'Nenhuma' : it.gain > 1.05 ? 'Mais rápida' : it.gain < 0.95 ? 'Mais lenta' : 'Normal'}</dd></div>
              <div><dt>Risco de lesão</dt><dd class="${it.risk >= 0.012 ? 'cai' : ''}">${esc(it.riskLabel)}</dd></div>
              <div><dt>Fôlego no fim da semana</dt><dd class="num">${o.energy}% → ${after}%</dd></div></dl>
            ${hurt ? '<p class="alerta">Machucado: esta semana é de fisioterapia, qualquer que seja o foco.</p>' : tip(run, 'treino', 'Barra cheia vira um ponto no atributo. Os que contam mais na sua posição estão em negrito.')}</div></section></div>`;
    },
    act: {
      focus: (el) => { K.setTraining(run.c, { focus: el.dataset.focus }); run.save(); flow.refresh(); },
    },
    adjust: (key, dir) => {
      const ids = Object.keys(K.INTENSITY), i = ids.indexOf(run.c.me.plan.intensity);
      K.setTraining(run.c, { intensity: ids[Math.min(ids.length - 1, Math.max(0, i + dir))] }); run.save();
    },
    mount: (p, el) => { pour(p, el); beats(p, 0, el); },
    tick: (dt, p) => { if (p.t > FILL + 0.5) return; beats(p, dt, flow.box); pour(p, flow.box); },
    scene: () => {
      if (narrow()) return null; // a folha ocupa a largura toda
      const f = run.c.me.plan.focus, words = K.FOCUS[f].label.split(' ');
      const lines = words.length > 2 ? [words[0], words.slice(1).join(' ')] : words;
      return { print: { kind: 'letras', lines: lines.map((s) => s.toLocaleUpperCase('pt-BR')), box: [0.042, 0.13, 0.335, 0.5] }, models: [me(run, { pose: POSE[f] || 'maos_cintura' })], view: 'corpo', side: -0.31, up: lines.length > 1 ? -0.02 : -0.07, zoom: lines.length > 1 ? 1 : 0.86, cut: false }; // palavra só: a cabeça fica embaixo dela
    },
  };
};
