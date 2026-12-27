// A carreira em andamento, do lado das telas. O motor (src/career) anda de parada em
// parada; aqui se guarda a carreira aberta e se abre a tela de cada parada. Há uma só
// `run`, criada em index.js e entregue a todas as telas da carreira.
//
//   run.c, run.slot, run.mode      a carreira aberta, a vaga dela e 'player' | 'manager'
//   run.s                          a parada atual (K.now no último step)
//   run.open(c, slot)              abre uma carreira e mostra onde ela parou
//   run.step()                     salva e abre a tela da parada atual: chame depois de
//                                  resolver uma parada (advance, choose, signOffer...)
//   run.save() · run.leave()       salvar · salvar e voltar ao menu principal
//   run.play()                     joga a partida da vez no campo
//   run.result(out)                mostra o pós-jogo (retorno de simulateMatch/closeLive)
//   run.skip(until)                pula com K.skipTo ('jogo' | 'semana' | 'temporada')
//
// Registro das telas (def é o mesmo de flow.add):
//   run.stop(tipo, nome, def, modo)  a tela que resolve uma parada. p = { s }, s = K.now(c).
//                                    modo: 'player' | 'manager'; sem ele, vale para os dois
//   run.screen(nome, def)            tela aberta por outra com flow.go (consultas, fichas)
// As duas já vêm com as tintas do clube do usuário (theme) e, na parada, com o "voltar"
// que salva e sai; def pode trocar qualquer um.
import * as K from '../../../career/index.js';
import { teamById } from '../../../data/teams.js';
import { store } from '../../../core/store.js';
import { phaseOf } from './pecas.js';
import { preparaCena } from './cenario.js';

const TIPS = 'carreira.dicas';

export function createRun(flow, app) {
  const run = {
    K, flow, app, c: null, slot: null, s: null,
    stops: {}, // tipo da parada → nome da tela, ou { player, manager }
    get mode() { return run.c ? run.c.mode : null; },
    // Clube do usuário como time de data/teams.js (cores, escudo); null se está sem um.
    get team() { return run.c && run.c.clubId ? teamById(run.c.clubId) : null; },

    stop(type, name, def, mode = null) {
      if (mode) run.stops[type] = { ...(typeof run.stops[type] === 'object' ? run.stops[type] : {}), [mode]: name };
      else run.stops[type] = name;
      flow.add(name, { theme: () => run.team, back: () => { run.leave(); }, ...def });
    },
    screen(name, def) { flow.add(name, { theme: () => run.team, ...def }); },
    stopScreen(type) { const t = run.stops[type]; return t && typeof t === 'object' ? t[run.mode] : t; },

    open(c, slot) { run.c = c; run.slot = slot; run.step(); if (flow.palco) preparaCena(flow.palco.showcase); },
    save() {
      if (!run.c || !run.slot) return true;
      const r = K.saveCareer(run.c, run.slot);
      if (!r.ok) flow.toast(r.message, { type: 'erro', title: 'Carreira não salva', seconds: 6 });
      return r.ok;
    },
    step() {
      run.save();
      run.s = K.now(run.c);
      const name = run.stopScreen(run.s.type);
      if (!name || !flow.has(name)) { console.error(`carreira: sem tela para a parada "${run.s.type}"`); run.leave(); return; }
      flow.reset(name, { s: run.s });
    },
    leave() { run.save(); run.c = null; run.slot = null; run.s = null; flow.reset('main'); },

    skip(until) { const r = K.skipTo(run.c, until); run.step(); return r; },

    // Partida no campo. No fim, na troca ou ao sair, o que aconteceu volta para a carreira
    // (o que faltava jogar é simulado) e o pós-jogo abre.
    play() {
      const spec = K.matchSpec(run.c), f = run.s.fixture;
      if (!spec) { flow.toast('Você não entra em campo hoje: simule a partida.', { type: 'erro' }); return; }
      app.startMatch({
        ...spec, endScreen: 'car-fim-partida',
        poster: { title: f.derby || f.comp.name, info: [phaseOf(f), f.venue].filter(Boolean).join(' · ') },
        quit: { label: 'Sair e simular o resto', title: 'Sair da partida?', text: 'O que já aconteceu vale. O resto do jogo é simulado, e o resultado entra na carreira.', ok: 'Sair', run: () => run.finish() },
      });
    },
    finish() {
      const out = K.applyMatch(run.c, app.session.report());
      app.toMenu();
      if (!out.ok) { flow.toast(out.message, { type: 'erro' }); run.step(); return; }
      run.result(out);
    },
    // A carreira já andou: salva antes de mostrar, para quem fechar o jogo aqui.
    result(out) { run.save(); flow.reset('car-pos-jogo', { out }); },

    // Explicação de primeira vez: true uma vez só por assunto, neste navegador.
    firstTime(id) { const seen = store.get(TIPS, {}); if (seen[id]) return false; seen[id] = 1; store.set(TIPS, seen); return true; },
  };

  // Fim da partida (tempo esgotado, ou ele saiu e o resto correu): entrega e segue.
  flow.add('car-fim-partida', { render: () => '', enter: () => run.finish() });
  return run;
}
