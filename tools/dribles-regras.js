// As regras que o catálogo de dribles (src/sim/skills.js, skills-novos.js) e a tabela de comandos
// (comandos.js) têm de cumprir. Usado por tools/dribles.html e por tools/dribles.mjs (no terminal).
// Devolve { regra: { ok, falhas, ... } }.
import {
  SKILLS, BASE, PARTES, PONTO_CONDUCAO, PONTO_AR, ALCANCE_PERNA,
  bolaNoInstante, velocidadeDaBola, corpoNoInstante, corpoDoDrible, caminhoDoDrible, toquesDe, duracao, janelaEm, efeitoNoBote,
  estrelasDe, dribblesPara, podeVirar, podeEmendar, execucao, chanceFinta, nivelDe, escolherDribleIA, EFEITO_FINTA,
} from '../src/sim/skills.js';
import { resolverPorId } from '../src/sim/carry.js';
import { AVULSOS, PADROES, BOTOES, Gestos, leGesto } from '../src/sim/comandos.js';
import { IDLE_INPUT } from '../src/sim/humanos.js';

const r2 = (v) => +v.toFixed(2), r3 = (v) => +v.toFixed(3);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Desenha um golpe a golpe (texto de PADROES) no analógico direito, 60 quadros por segundo: [ângulo, raio].
const Q = Math.PI / 2, ANG = { f: 0, r: Q, b: 2 * Q, l: -Q, e: 1.5 * Q, q: -1.5 * Q };
export function desenho(txt) {
  const A = [];
  for (const g of txt.split(' ')) {
    if (g[0] === 'O') { for (let k = 0; k <= 26; k++) A.push([k / 26 * 4 * Q, Math.min(1, k / 2)]); A.push([0, 0], [0, 0], [0, 0]); continue; }
    const seg = g !== g.toLowerCase(), P = g.toLowerCase().split('>').map((c) => ANG[c]);
    A.push([P[0], 0.7], [P[0], 1]);
    if (P.length === 1) for (let k = 0; k < (seg ? 14 : 3); k++) A.push([P[0], 1]);
    for (let j = 1; j < P.length; j++) { const d = wrap(P[j] - P[j - 1]) || Math.PI; for (let k = 1; k <= 5; k++) A.push([P[j - 1] + d * k / 5, 1]); }
    A.push([P[P.length - 1], 0.4], [0, 0], [0, 0], [0, 0], [0, 0]);
  }
  for (let k = 0; k < 24; k++) A.push([0, 0]);
  return A;
}
// O que o leitor de gestos entende dele: a lista dos dribles pedidos.
export function lido(txt, mod, c = {}) {
  const G = new Gestos(), out = [], ref = 0.7;
  desenho(txt).forEach(([a, r], tick) => {
    const cc = { tick, ref, facing: ref, v: 3, estrelas: 5, peBom: 1, ar: false, le: 0, ...c };
    const cmd = leGesto(G, { ...IDLE_INPUT, aimX: Math.cos(ref + a) * r, aimZ: Math.sin(ref + a) * r, closeHeld: /LT/.test(mod), finesseHeld: /RB/.test(mod), chipHeld: /LB/.test(mod), moveX: c.anda != null ? Math.cos(ref + c.anda) : 0, moveZ: c.anda != null ? Math.sin(ref + c.anda) : 0 }, cc);
    if (cmd) out.push(cmd);
  });
  return out;
}

export function confere() {
  const R = {}, all = { ...SKILLS, ...BASE }, ids = Object.keys(all);
  const regra = (nome, fn) => {
    const falhas = [], r = R[nome] = { ok: true, falhas };
    try { fn((msg) => falhas.push(msg), r); } catch (e) { falhas.push('exceção: ' + (e.stack || e.message)); }
    r.ok = falhas.length === 0;
  };
  const fimDe = (sk) => { const f = sk.fases[sk.fases.length - 1].bola; return f[f.length - 1]; };

  // 1. Todo drible tem um comando (ou é só da IA e das combinações: livre; ou é um pedaço de outro: parteDe),
  // e todo comando chega a um drible que existe.
  regra('comandos', (f, r) => {
    const tem = new Set([...PADROES, ...BOTOES].map((p) => p.id));
    for (const [id, de] of [['elastico_invertido', 'elastico'], ['elastico_triplo', 'abracadabra'], ['elastico_ar_invertido', 'elastico_ar']]) if (tem.has(de)) tem.add(id);
    for (const sk of Object.values(SKILLS)) if (!tem.has(sk.id) && !sk.livre && !sk.parteDe) f(`${sk.id}: sem comando`);
    for (const id of tem) if (!SKILLS[id] && !AVULSOS[id]) f(`comando para ${id}, que não existe`);
    r.desenhos = PADROES.length; r.botoes = BOTOES.length;
  });

  // 2. Fases com duração positiva, pontos de 0 a 1 em ordem.
  regra('fases', (f) => {
    for (const id of ids) {
      const sk = all[id];
      if (sk.id !== id) f(`${id}: id trocado (${sk.id})`);
      if (!sk.fases || !sk.fases.length) { f(`${id}: sem fases`); continue; }
      sk.fases.forEach((fa) => {
        if (!(fa.dur > 0)) f(`${id}.${fa.nome}: duração ${fa.dur}`);
        if (fa.segura && !(fa.segura.min > 0 && fa.segura.max >= fa.segura.min)) f(`${id}.${fa.nome}: espera inválida`);
        const b = fa.bola;
        if (!b || b.length < 2) { f(`${id}.${fa.nome}: menos de 2 pontos`); return; }
        if (b[0][0] !== 0 || b[b.length - 1][0] !== 1) f(`${id}.${fa.nome}: pontos não vão de u=0 a u=1`);
        for (let k = 1; k < b.length; k++) if (!(b[k][0] > b[k - 1][0])) f(`${id}.${fa.nome}: u fora de ordem`);
        for (const p of b) if (p.length !== 4 || p.some((v) => !Number.isFinite(v))) f(`${id}.${fa.nome}: ponto inválido`);
        if (!fa.corpo || ![fa.corpo.v, fa.corpo.rumo, fa.corpo.giro].every(Number.isFinite)) f(`${id}.${fa.nome}: corpo inválido`);
        if (!fa.pose) f(`${id}.${fa.nome}: sem descrição do corpo`);
      });
    }
  });

  // 3. Caminho contínuo: fim de uma fase = começo da seguinte; começa no ponto de condução e termina a ~0,4 m
  // no rumo de saída; sem salto dentro da fase. (noAr: começa e termina com a bola no alto, na altura do pé.)
  regra('caminhoContinuo', (f, r) => {
    let mf = 0, mv = 0;
    for (const id of ids) {
      const sk = all[id], fs = sk.fases, ar0 = sk.noAr === true || sk.noAr === 'entra', ar1 = sk.noAr === true || sk.noAr === 'sai';
      for (let i = 1; i < fs.length; i++) {
        const a = fs[i - 1].bola[fs[i - 1].bola.length - 1], b = fs[i].bola[0], d = Math.hypot(a[1] - b[1], a[2] - b[2], a[3] - b[3]);
        mf = Math.max(mf, d);
        if (d > 0.01) f(`${id}: salto de ${r3(d)} m entre ${fs[i - 1].nome} e ${fs[i].nome}`);
      }
      const p0 = fs[0].bola[0], P = ar0 ? PONTO_AR : PONTO_CONDUCAO;
      if (Math.hypot(p0[1] - P[0], Math.abs(p0[2]) - Math.abs(P[1]), p0[3] - P[2]) > (sk.parteDe ? 0.25 : 0.03)) f(`${id}: não começa no ponto de condução`);
      const pl = fimDe(sk), d = Math.hypot(pl[1], pl[2]);
      if (!sk.larga) {
        if (d < 0.28 || d > 0.5) f(`${id}: termina a ${r2(d)} m do corpo`);
        if (ar1 ? Math.abs(pl[3] - PONTO_AR[2]) > 0.01 : Math.abs(pl[3] - 0.11) > 0.01) f(`${id}: termina com a bola a ${r2(pl[3])} m de altura`);
        if (!ar1 && Math.abs(wrap(Math.atan2(pl[2], pl[1]) - sk.saida.rumo)) > (sk.parteDe ? 0.9 : 0.2)) f(`${id}: bola termina fora do rumo de saída (${r2(Math.atan2(pl[2], pl[1]))})`);
      }
      if (Math.abs(wrap(fs[fs.length - 1].corpo.rumo - sk.saida.rumo)) > 0.25) f(`${id}: corpo termina fora do rumo de saída`);
      for (const fa of fs) {
        if (fa.livre) continue;
        for (let k = 1; k < fa.bola.length; k++) {
          const a = fa.bola[k - 1], b = fa.bola[k], v = Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) / ((b[0] - a[0]) * fa.dur);
          mv = Math.max(mv, v);
          if (v > 12) f(`${id}.${fa.nome}: bola a ${r2(v)} m/s em relação ao corpo (salto)`);
        }
      }
      const T = duracao(sk);
      let prev = bolaNoInstante(sk, 0);
      for (let t = 0.005; t <= T + 1e-9; t += 0.005) {
        const q = bolaNoInstante(sk, t);
        if (![q.f, q.s, q.h].every(Number.isFinite)) { f(`${id}: NaN em t=${r3(t)}`); break; }
        if (Math.hypot(q.f - prev.f, q.s - prev.s, q.h - prev.h) > 0.08) f(`${id}: bolaNoInstante salta em t=${r3(t)}`);
        prev = q;
      }
    }
    r.medidas = { maiorSaltoEntreFases: r3(mf), maiorVelocidadeRelativa: r2(mv) };
  });

  // 4. Dentro do alcance da perna nas fases conduzidas; cada toque ao alcance do pé que toca.
  regra('alcanceDaPerna', (f, r) => {
    let md = 0;
    for (const id of ids) {
      const sk = all[id], T = duracao(sk);
      for (let t = 0; t <= T + 1e-9; t += 0.005) {
        const q = bolaNoInstante(sk, t);
        if (q.livre) continue;
        const d = Math.hypot(q.f, q.s);
        md = Math.max(md, d);
        if (d > ALCANCE_PERNA) { f(`${id}: bola a ${r2(d)} m em t=${r3(t)} (${q.nome})`); break; }
      }
      for (const c of toquesDe(sk)) {
        if (!PARTES.includes(c.parte)) f(`${id}: parte do pé inválida ${c.parte}`);
        if (c.pe !== 'R' && c.pe !== 'L') f(`${id}: pé inválido ${c.pe}`);
        const q = bolaNoInstante(sk, c.t), d = Math.hypot(q.f, q.s - (c.pe === 'R' ? 0.1 : -0.1));
        if (d > ALCANCE_PERNA) f(`${id}: toque do pé ${c.pe} com a bola a ${r2(d)} m`);
        if (q.h > (c.parte === 'tronco' ? 1.35 : 1.0)) f(`${id}: toque com o pé na bola a ${r2(q.h)} m de altura`);
        // (Livre, a bola só é tocada quando sai do pé e quando chega nele.)
        if (bolaNoInstante(sk, c.t - 1e-4).livre && bolaNoInstante(sk, c.t + 1e-4).livre && c.t > 1e-3 && c.t < T - 1e-6 && bolaNoInstante(sk, c.t - 1e-4).fase === q.fase) f(`${id}: toque no meio da bola livre (${q.nome})`);
      }
    }
    r.medidas = { maiorDistanciaConduzida: r2(md) };
  });

  // 5. Estrelas de 1 a 5, pelo menos 4 dribles por nível.
  regra('estrelas', (f, r) => {
    const n = r.contagem = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const sk of Object.values(SKILLS)) {
      if (![1, 2, 3, 4, 5].includes(sk.estrelas)) f(`${sk.id}: estrelas ${sk.estrelas}`); else if (!sk.parteDe) n[sk.estrelas]++;
    }
    for (const k of [1, 2, 3, 4, 5]) if (n[k] < 4) f(`só ${n[k]} dribles de ${k} estrela(s)`);
    for (const sk of Object.values(BASE)) if (sk.estrelas !== 0 || !sk.base) f(`${sk.id}: movimento de base com estrelas`);
  });

  // 6. Encadeamentos apontam para dribles que existem, com janela no fim do drible.
  regra('encadeamentos', (f) => {
    for (const sk of Object.values(SKILLS)) {
      const T = duracao(sk);
      if (!sk.emendas.length && !sk.larga) f(`${sk.id}: sem encadeamento`);
      if (sk.segue && !SKILLS[sk.segue]) f(`${sk.id} segue em ${sk.segue}: não existe`);
      for (const e of sk.emendas) {
        if (e.para !== '*' && !SKILLS[e.para]) f(`${sk.id} → ${e.para}: não existe`);
        if (!(e.janela[0] < e.janela[1]) || e.janela[0] < 0 || e.janela[1] > T + 0.15) f(`${sk.id} → ${e.para}: janela ${e.janela}, dura ${r2(T)}`);
        if (e.para !== '*' && !podeEmendar(sk.id, e.para, (e.janela[0] + e.janela[1]) / 2)) f(`${sk.id} → ${e.para}: podeEmendar falhou`);
      }
      if (podeEmendar(sk.id, 'corte', 0)) f(`${sk.id}: emenda logo no começo`);
    }
  });

  // 7. Janelas de bote: dentro do drible, sem sobrepor; proteção no máximo metade do tempo e sempre uma janela
  // vulnerável (acertar o tempo dá chance).
  regra('janelasDeBote', (f) => {
    for (const id of ids) {
      const sk = all[id], T = duracao(sk), P = sk.protegido || [], V = sk.vulneravel || [];
      for (const [a, b] of [...P, ...V]) if (!(a >= 0 && b > a && b <= T + 1e-9)) f(`${id}: janela [${a}, ${b}] fora do drible (${r2(T)} s)`);
      const tp = P.reduce((s, [a, b]) => s + b - a, 0);
      if (tp > 0.5 * T + 1e-9) f(`${id}: protegido ${r2(tp)} s de ${r2(T)} s`);
      if (!V.some(([a, b]) => b - a >= 0.08 - 1e-9)) f(`${id}: sem janela vulnerável de 0,08 s`);
      for (const [a, b] of P) for (const [c, d] of V) if (a < d - 1e-9 && c < b - 1e-9) f(`${id}: protegido e vulnerável se sobrepõem`);
      for (const fi of sk.fintas || []) {
        if (!EFEITO_FINTA[fi.tipo]) f(`${id}: finta de tipo desconhecido ${fi.tipo}`);
        if (!(fi.janela[0] <= fi.t && fi.t <= fi.janela[1] && fi.janela[1] <= T)) f(`${id}: finta fora da janela`);
        if (!(fi.forca > 0 && fi.forca <= 1)) f(`${id}: força da finta ${fi.forca}`);
      }
    }
    const c = SKILLS.corte;
    if (janelaEm(c, 0.12) !== 'protegido' || efeitoNoBote(c, 0.12).estado !== 'passa') f('janelaEm/efeitoNoBote no protegido do corte');
    if (janelaEm(c, 0.07, { protecao: 0.5 }) === 'protegido') f('proteção não encolhe com o marcador cercando');
    if (efeitoNoBote(c, 0.4).bonus <= 0) f('vulnerável sem bônus no bote');
  });

  // 8. Compostos: o começo é igual ao do prefixo até o ponto de decisão.
  regra('compostos', (f) => {
    for (const sk of Object.values(SKILLS)) {
      if (!sk.prefixo) continue;
      const pre = SKILLS[sk.prefixo];
      if (!pre) { f(`${sk.id}: prefixo ${sk.prefixo} não existe`); continue; }
      if (!(sk.decisao > 0 && sk.decisao <= duracao(pre))) f(`${sk.id}: decisão ${sk.decisao}`);
      if ((sk.pePrincipal || 'R') !== (pre.pePrincipal || 'R')) f(`${sk.id}: pé principal diferente do prefixo (o lado do espelho mudaria)`);
      for (let t = 0; t <= sk.decisao + 1e-9; t += 0.005) {
        const a = bolaNoInstante(sk, t), b = bolaNoInstante(pre, t);
        if (Math.hypot(a.f - b.f, a.s - b.s, a.h - b.h) > 0.01) { f(`${sk.id}: difere de ${pre.id} em t=${r3(t)}`); break; }
      }
      // (Quando a sola larga a bola, fim, depende do toque seguinte, que já é outro.)
      const ate = (def) => JSON.stringify(toquesDe(def).filter((c) => c.t < sk.decisao - 1e-6).map((c) => ({ ...c, fim: 0 })));
      if (ate(sk) !== ate(pre)) f(`${sk.id}: toques antes da decisão diferem de ${pre.id}`);
      if (!podeVirar(pre.id, sk.id, sk.decisao - 0.01) || podeVirar(pre.id, sk.id, sk.decisao + 0.05)) f(`${sk.id}: podeVirar`);
    }
  });

  // 9. Reserva: aponta para um drible mais fácil (um pedaço de outro não precisa).
  regra('reserva', (f) => {
    for (const sk of Object.values(SKILLS)) {
      if (sk.parteDe) continue;
      if (sk.estrelas === 1) { if (sk.reserva) f(`${sk.id}: 1 estrela com reserva`); continue; }
      const r = SKILLS[sk.reserva];
      if (!r) { f(`${sk.id}: reserva ${sk.reserva} não existe`); continue; }
      if (r.estrelas >= sk.estrelas) f(`${sk.id}: reserva ${r.id} não é mais fácil`);
    }
  });

  // 10. Comando → drible: cada desenho da tabela, feito no analógico, dá o drible dela, para os dois lados; e ele
  // sai para o lado pedido, com os dois pés.
  regra('resolucao', (f, r) => {
    r.casos = 0;
    for (const P of PADROES) {
      if (!SKILLS[P.id] && !AVULSOS[P.id]) continue;
      const c = P.mod === 'AR' ? { ar: true } : P.quando ? [{ v: 6 }, { v: 0 }, { estrelas: 4 }, { anda: Q }, { anda: -Q }].find((k) => P.quando({ v: 3, estrelas: 5, le: 0, peBom: 1, ar: false, ...k, ...(k.anda ? { le: Math.sign(k.anda) } : {}) }, P.sg)) : { v: 3 };
      if (!c) { f(`${P.id} (${P.mod} ${P.txt}): nunca vale`); continue; }
      const L = lido(P.txt, P.mod === 'AR' ? '' : P.mod, c), u = L[L.length - 1];
      r.casos++;
      const outros = PADROES.filter((q) => q.mod === P.mod && q.txt === P.txt && SKILLS[q.id]).map((q) => q.id);
      const aceita = (id) => id === P.id || outros.includes(id) || (outros.includes('elastico') && id === 'elastico_invertido') || (outros.includes('abracadabra') && id === 'elastico_triplo') || (outros.includes('elastico_ar') && id === 'elastico_ar_invertido');
      if (!u || !aceita(u.id)) { f(`${P.id} (${P.mod} ${P.txt}): saiu ${L.map((x) => x.id).join(' + ') || 'nada'}`); continue; }
      if (u.id === P.id && P.lado && !P.finta && P.sg && Math.sign(u.lado) !== Math.sign(P.lado * P.sg)) f(`${P.id} (${P.txt}): lado ${u.lado}`);
    }
    for (const sk of Object.values(SKILLS)) for (const peBom of ['R', 'L']) for (const lado of [1, -1]) {
      const e = resolverPorId(sk.id, lado, 5, peBom), rumo = (e.espelho ? -1 : 1) * sk.saida.rumo;
      if (sk.saida.rumo && Math.sign(rumo) !== lado) f(`${sk.id} (pé ${peBom}, lado ${lado}): sai para o lado errado`);
      if (!sk.saida.rumo && e.fraco) f(`${sk.id}: reto, com o pé ruim`);
    }
    // Poucas estrelas: quem joga tenta uma acima (pior); duas ou mais acima, sai a reserva. A IA, só o que sabe.
    for (const sk of Object.values(SKILLS)) if (!sk.parteDe) for (let n = 1; n <= 5; n++) {
      const h = resolverPorId(sk.id, 1, n, 'R', true, 1), i = resolverPorId(sk.id, 1, n, 'R', true, 0, true);
      if (sk.estrelas <= n + 1 ? h.id !== sk.id : SKILLS[h.id].estrelas > n) f(`${n}★ pedindo ${sk.id}: saiu ${h.id}`);
      if (nivelDe(SKILLS[i.id], true) > n && i.id !== 'corte') f(`IA de ${n}★ com ${i.id}`);
    }
  });

  // 11. Estrelas pelo atributo; o que cada nível faz; execução e finta.
  regra('atributoEExecucao', (f, r) => {
    let prev = 1;
    const vistos = new Set();
    for (let d = 0; d <= 1.0001; d += 0.01) { const n = estrelasDe(d); if (n < prev) f('estrelasDe não é crescente'); prev = n; vistos.add(n); }
    if (vistos.size !== 5) f('estrelasDe não cobre de 1 a 5');
    for (let n = 1; n <= 5; n++) {
      const l = dribblesPara(n);
      if (l.some((id) => SKILLS[id].estrelas > n)) f(`dribblesPara(${n}) com drible acima`);
      if (n > 1 && l.length <= dribblesPara(n - 1).length) f(`dribblesPara(${n}) não cresce`);
    }
    const sk = SKILLS.elastico;
    const craque = execucao(sk, { estrelas: 5, dribbling: 0.85 }), medio = execucao(sk, { estrelas: 5, dribbling: 0.62 }),
      acima = execucao(sk, { estrelas: 4, dribbling: 0.55 }), peRuim = execucao(sk, { estrelas: 5, dribbling: 0.85, fraco: true, weakFoot: 0.4 }),
      cercado = execucao(sk, { estrelas: 5, dribbling: 0.85, cercado: true });
    if (!(craque.tempo < medio.tempo && medio.tempo < acima.tempo)) f('tempo não piora com menos qualidade');
    if (!(craque.chanceErro < medio.chanceErro && medio.chanceErro < acima.chanceErro)) f('erro não cresce com menos qualidade');
    if (!(acima.chanceErro > 0.25 && craque.chanceErro < 0.08)) f('erro fora da faixa esperada');
    if (!(peRuim.chanceErro > craque.chanceErro && peRuim.tempo > craque.tempo)) f('pé ruim não pesa');
    if (!(cercado.protecao < craque.protecao && cercado.engana < craque.engana)) f('cercado não reduz o drible');
    const fi = SKILLS.pedalada.fintas[0];
    const frente = chanceFinta(fi, { ang: 0, dist: 2 }), lado = chanceFinta(fi, { ang: 1.3, dist: 2 }), longe = chanceFinta(fi, { ang: 0, dist: 6 }),
      cerca = chanceFinta(fi, { ang: 0, dist: 2, cercando: true }), cedo = chanceFinta(fi, { ang: 0, dist: 2, t: 0.02 }), pico = chanceFinta(fi, { ang: 0, dist: 2, t: fi.t });
    if (!(frente > lado && frente > cerca && longe === 0 && cedo === 0 && pico >= frente - 1e-9 && frente > 0.2)) f('chanceFinta não segue ângulo, distância, cerco e tempo');
    r.exemplos = { elastico: { craque, medio, acima, peRuim, cercado }, fintaPedalada: { frente: r2(frente), lado: r2(lado), cercando: r2(cerca) } };
  });

  // 12. IA: só escolhe o que pode, respeita o teto do nível, varia.
  regra('ia', (f, r) => {
    let s = 7;
    const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const sits = [
      { marcador: 'frente', dist: 2, vel: 4 }, { marcador: 'colado', dist: 1, vel: 2 }, { marcador: 'costas', dist: 0.8, vel: 1 },
      { marcador: 'lado', dist: 1.5, vel: 6 }, { marcador: 'vindo', dist: 1.5, vel: 3, gol: true }, { marcador: 'frente', dist: 3, vel: 7 },
    ];
    const usados = {};
    for (const dif of ['easy', 'normal', 'hard']) for (let n = 1; n <= 5; n++) for (const sit of sits) for (let k = 0; k < 30; k++) {
      const e = escolherDribleIA(sit, n, dif, rng, null);
      if (!e) continue;
      const sk = SKILLS[e.id], nv = nivelDe(sk, true);
      usados[e.id] = (usados[e.id] || 0) + 1;
      if (nv > n) f(`IA ${dif} ${n}★ escolheu ${e.id}`);
      if (dif === 'easy' && nv > 2) f(`IA fácil escolheu ${e.id}`);
      if (!sk.ia.quando.includes(sit.marcador)) f(`IA escolheu ${e.id} para marcador ${sit.marcador}`);
    }
    r.dribblesUsados = Object.keys(usados).length;
    if (r.dribblesUsados < 18) f(`IA usa só ${r.dribblesUsados} dribles`);
  });

  // 13. Velocidade da bola: derivada coerente com o caminho (para dirigir só por velocidade).
  regra('velocidadeDaBola', (f) => {
    for (const sk of Object.values(SKILLS)) {
      const T = duracao(sk), dt = 1 / 60;
      let p = bolaNoInstante(sk, 0), maxErr = 0;
      for (let t = 0; t + dt <= T; t += dt) {
        const v = velocidadeDaBola(sk, t + dt / 2, {}, dt);
        p = { f: p.f + v.vf * dt, s: p.s + v.vs * dt };
        const q = bolaNoInstante(sk, t + dt);
        // Na bola livre quem manda é a física (o caminho é só previsão): recomeça dali.
        if (q.livre) { p = { f: q.f, s: q.s }; continue; }
        maxErr = Math.max(maxErr, Math.hypot(p.f - q.f, p.s - q.s));
      }
      if (maxErr > 0.05) f(`${sk.id}: integrando a velocidade erra ${r3(maxErr)} m`);
      const e = bolaNoInstante(sk, 0.1, { espelho: true }), n = bolaNoInstante(sk, 0.1);
      if (Math.abs(e.s + n.s) > 1e-9) f(`${sk.id}: espelho não inverte o lado`);
      if (Math.abs(wrap(corpoNoInstante(sk, T).rumo - sk.saida.rumo)) > 0.25) f(`${sk.id}: corpoNoInstante termina fora do rumo`);
    }
  });

  // 14. O corpo que obedece à ficha: chega ao rumo da saída dentro dos limites do gesto (docs/movimento.md),
  // entrando na velocidade de referência.
  regra('corpoSimulado', (f, r) => {
    r.medidas = {};
    for (const sk of Object.values(SKILLS)) {
      const C = caminhoDoDrible({ x: 0, z: 0, vx: sk.vRef, vz: 0, ax: 0, az: 0, facing: 0, w: 0 }, corpoDoDrible(sk, {}, 0, sk.vRef), 0);
      const n = Math.min(C.n, Math.round(duracao(sk) * 60)), volta = sk.fases.some((x) => Math.abs(x.corpo.giro) > 3.3);
      let am = 0, jm = 0, wm = 0, gm = 0;
      for (let i = 1; i <= n; i++) {
        am = Math.max(am, Math.hypot(C.ax[i], C.az[i])); jm = Math.max(jm, Math.hypot(C.ax[i] - C.ax[i - 1], C.az[i] - C.az[i - 1]));
        wm = Math.max(wm, Math.abs(C.w[i]) * 180 / Math.PI); gm = Math.max(gm, Math.abs(C.w[i] - C.w[i - 1]) * 180 / Math.PI);
      }
      const v = Math.hypot(C.vx[n], C.vz[n]), e = v < 0.6 ? 0 : Math.abs(wrap(Math.atan2(C.vz[n], C.vx[n]) - sk.saida.rumo)), g = Math.abs(wrap(C.facing[n] - sk.fases[sk.fases.length - 1].corpo.giro));
      r.medidas[sk.id] = { sai: r2(v), rumo: r2(e), giro: r2(g), acel: r2(am), graus: Math.round(wm) };
      // (Ainda virando: o rumo acaba de chegar na passada seguinte.)
      if (e > 0.45) f(`${sk.id}: o corpo sai ${r2(e)} rad fora do rumo (a ${r2(v)} m/s)`);
      if (g > 0.4) f(`${sk.id}: o tronco termina ${r2(g)} rad fora do giro`);
      if (am > 32) f(`${sk.id}: aceleração de ${r2(am)} m/s²`);
      if (jm > 12) f(`${sk.id}: a aceleração muda ${r2(jm)} m/s² num passo`);
      if (wm > (volta ? 750 : 550)) f(`${sk.id}: gira a ${r2(wm)} graus/s`);
      if (gm > 110) f(`${sk.id}: o giro muda ${r2(gm)} graus/s num passo`);
    }
  });
  return R;
}
