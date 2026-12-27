// Medidas do time com a posse, para posicao.html (pos.ataque). Só simulação: lê a
// partida e não muda nada nela. Tudo por time e por partida, salvo o que diz %.
//
//   await pos.ataque({ seeds: [2100], n: 2, dur, levels, teams })
//     Com a bola no campo de ataque (% das amostras):
//       doisLados   alguém aberto (|z| > 18 m) dos dois lados, não mais de 12 m atrás da bola
//       linhaPresa  alguém sem a bola a até 4 m da última linha, em condição de jogo
//       (os mesmos dois com 6 = só depois de 6 s de posse, com a transição já feita)
//       ate3Perto   no máximo três companheiros a menos de 12 m de quem tem a bola
//       entreLinhas alguém livre (2,5 m) entre o meio e a zaga deles, por dentro
//     perto12 e corredor: média de companheiros a menos de 12 m; pares no mesmo corredor
//       (de cinco) e na mesma altura (< 7 m)
//     inversoes: passe que cruza 25 m de largura e chega; costas: corrida em pique na
//       última linha, em profundidade ou em curva segurando a linha (cada jogador conta uma vez a cada 3 s)
//     passes por tipo (e quantos ficam com o time), finalizações por origem (o último passe antes dela) e por distância
//     folego: média do fôlego dos dez de linha; pique: % do tempo de posse acima de 6 m/s, sem a bola
//     curvasSecas: viradas de mais de 35° no rumo pedido de quem conduz, por minuto de condução
export function medidorDeAtaque({ Match, attackDir, PITCH }) {
  const HL = PITCH.halfLength;
  const COR = [-20.16, -9.16, 9.16, 20.16], corredor = (z) => COR.filter((c) => z > c).length;
  return async ({ seeds = [2100], n = 2, dur = 0, levels = null, teams = null } = {}) => {
    const A = { am: 0, dois: 0, linha: 0, ate3: 0, entre: 0, perto: 0, cor: 0, inv: 0, costas: 0, passes: 0, certos: 0, gols: 0, fin: 0, ms: 0, passos: 0, N: 0,
      curvas: 0, cond: 0, tipo: {}, chega: {}, origem: {}, golDe: {}, dist: { dentro: 0, meia: 0, fora: 0 }, placares: [], porTime: [0, 0], seq: {}, am6: 0, dois6: 0, linha6: 0, fol: 0, folN: 0, piq: 0, piqN: 0 };
    const soma = (o, k) => { o[k] = (o[k] || 0) + 1; };
    for (const s0 of seeds) for (let s = s0; s < s0 + n; s++) {
      const m = new Match({ seed: s, demo: true, duration: dur, levels, teams });
      await new Promise((r) => setTimeout(r, 0)); // (deixa a página respirar entre as partidas)
      let posse = -1, desde = 0;
      const visto = new Float64Array(22).fill(-9);
      let seq = m.kickSeq || 0, passe = null, ult = null, rumo = null, fila = [0, 0];
      for (let i = 0; i < 60 * 900 && m.phase !== 'fulltime'; i++) {
        const t0 = performance.now(); m.step(1 / 60); A.ms += performance.now() - t0; A.passos++;
        const evs = m.events; m.events = [];
        if ((m.kickSeq || 0) !== seq) {
          seq = m.kickSeq || 0;
          const p = m.lastTouch, q = m.passTarget;
          if (p && q && q.team === p.team && p.role !== 'GK') {
            const cz = evs.find((e) => e.type === 'cross'), th = evs.some((e) => e.type === 'throughball'), v = p.kickVariant;
            let tipo = m.lastHow === 'header' ? 'cabeça' : cz ? 'cruz ' + (cz.variant || 'high') : th ? 'enfiada' : p.kickKind === 'lob' ? 'lançamento' : p.kickKind === 'throw' ? 'lateral'
              : v === 'driven' ? 'forte' : 'curto';
            // (Da linha de fundo para quem chega de frente: o passe para trás.)
            const dp = attackDir(p.team), atras = !cz && p.x * dp > HL - 18 && Math.abs(p.z) > 9 && (p.x - q.x) * dp > 2 && q.x * dp > HL - 21 && Math.abs(q.z) < 14;
            if (atras && m.lastHow !== 'header') tipo = 'para trás';
            soma(A.tipo, tipo); A.passes++;
            passe = { team: p.team, z: p.z, para: q, tipo, t: m.time }; ult = passe;
          } else passe = null;
        }
        if (passe && m.owner) {
          if (m.owner.team === passe.team) soma(A.chega, passe.tipo);
          if (m.owner === passe.para) { A.certos++; fila[passe.team]++; if (Math.abs(m.owner.z - passe.z) > 25) A.inv++; }
          passe = null;
        }
        if (m.owner && m.owner.team === 0 ? fila[1] : fila[0]) { const t = m.owner ? 1 - m.owner.team : -1; if (t >= 0 && fila[t]) { soma(A.seq, fila[t] > 9 ? '10+' : fila[t] > 5 ? '6-9' : fila[t] > 2 ? '3-5' : '1-2'); fila[t] = 0; } }
        for (const e of evs) {
          if (e.type === 'goal') { A.gols++; A.porTime[e.team]++; if (m.__o) soma(A.golDe, m.__o); }
          if (e.type === 'shot') {
            const p = m.players[e.id], d = Math.hypot(attackDir(p.team) * HL - p.x, p.z);
            A.fin++; A.dist[d < 11 ? 'dentro' : d < 18 ? 'meia' : 'fora']++;
            const u = ult && ult.team === p.team && m.time - ult.t < 4 ? ult.tipo : 'jogada própria';
            m.__o = u; soma(A.origem, u);
          }
        }
        if (m.phase !== 'play') { rumo = null; continue; }
        const o = m.owner, T = o ? o.team : m.passTarget ? m.passTarget.team : -1;
        if (T >= 0 && T !== posse) { posse = T; desde = m.time; }
        if (i % 30 === 0) for (const p of m.players) if (p.role !== 'GK') { A.fol += p.stamina; A.folN++; if (p.team === T && p !== o) { A.piqN++; if (p.speed > 6) A.piq++; } }
        if (o && !m.deadBall && o.role !== 'GK' && !o.busy && !o.kick) {
          A.cond++;
          const v = Math.hypot(o.aiDx, o.aiDz) > 0.1 ? Math.atan2(o.aiDz, o.aiDx) : null;
          if (rumo && rumo.o === o && v !== null && rumo.v !== null && Math.abs(Math.atan2(Math.sin(v - rumo.v), Math.cos(v - rumo.v))) > 0.6) A.curvas++;
          rumo = { o, v };
        } else rumo = null;
        if (i % 6 === 0 && T >= 0 && !m.deadBall) {
          const dir = attackDir(T), line = m.offLine[T];
          for (const p of m.players) if (p.team === T && p !== o && p.role !== 'GK' && (p.vx * dir > 4.5 || p.runT > 0) && p.speed > 6 && p.x * dir > line - 3 && p.x * dir > 5 && p.x * dir > m.ball.x * dir + 2) {
            if (m.time - visto[p.id] > 3) A.costas++;
            visto[p.id] = m.time;
          }
        }
        if (i % 10 || m.deadBall || !o || o.role === 'GK') continue;
        const dir = attackDir(T), bx = o.x * dir, line = m.offLine[T];
        if (bx < 0) continue;
        const M = m.players.filter((p) => p.team === T && p !== o && p.role !== 'GK' && !p.sentOff), F = m.players.filter((p) => p.team !== T && p.role !== 'GK' && !p.sentOff);
        const aberto = (lado) => [...M, o].some((p) => p.z * lado > 18 && p.x * dir > bx - 12), perto = M.filter((p) => Math.hypot(p.x - o.x, p.z - o.z) < 12).length;
        A.am++; A.perto += perto;
        const dois = aberto(1) && aberto(-1), presa = M.some((p) => p.x * dir > line - 4 && p.x * dir <= line + 0.5), velha = m.time - desde > 6;
        if (velha) A.am6++;
        if (dois) { A.dois++; if (velha) A.dois6++; }
        if (presa) { A.linha++; if (velha) A.linha6++; }
        if (perto <= 3) A.ate3++;
        if (M.some((p) => { const x = p.x * dir; return x < line - 3.5 && x > line - 15 && Math.abs(p.z) < 20 && x > bx - 3 && F.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 2.5); })) A.entre++;
        for (let a = 0; a < M.length; a++) for (let b = a + 1; b < M.length; b++) if (corredor(M[a].z) === corredor(M[b].z) && Math.abs(M[a].x - M[b].x) < 7) A.cor++;
      }
      A.N++; A.placares.push(m.score.join('-'));
    }
    const K = A.am || 1, TM = A.N * 2, r = (x, k = 2) => +x.toFixed(k), pc = (x) => Math.round(100 * x / K);
    const porTime = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, r(v / TM, 2)]));
    return { partidas: A.N, doisLados: pc(A.dois), linhaPresa: pc(A.linha), doisLados6: Math.round(100 * A.dois6 / (A.am6 || 1)), linhaPresa6: Math.round(100 * A.linha6 / (A.am6 || 1)), ate3Perto: pc(A.ate3), entreLinhas: pc(A.entre), perto12: r(A.perto / K), corredor: r(A.cor / K),
      inversoes: r(A.inv / TM, 1), costas: r(A.costas / TM, 1), golsPartida: r(A.gols / A.N), finPartida: r(A.fin / A.N, 1), passesTime: r(A.passes / TM, 0), certos: r(A.certos / Math.max(1, A.passes)),
      tempoNoAtaque: r(A.am / 6 / TM, 0), curvasSecas: r(A.curvas / (A.cond / 3600), 1), tipo: Object.fromEntries(Object.entries(A.tipo).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, `${r(v / TM, 1)} (${Math.round(100 * (A.chega[k] || 0) / v)}%)`])), origem: porTime(A.origem), golDe: A.golDe, dist: porTime(A.dist), seq: porTime(A.seq),
      folego: r(A.fol / A.folN), pique: Math.round(100 * A.piq / A.piqN), gols: A.porTime, placares: A.placares.join(' '), ms: r(A.ms / A.passos, 4) };
  };
}
