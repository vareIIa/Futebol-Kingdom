// Guarda na memória: o servidor deste PC e os testes. Guarda texto, não o objeto: quem leu
// não muda o que está gravado.
export function guardaMemoria({ agora = Date.now } = {}) {
  const M = new Map();
  let v = 0;
  const vale = (k) => { const g = M.get(k); if (g && g.ate <= agora()) { M.delete(k); return null; } return g || null; };
  return {
    async le(k) { const g = vale(k); return g ? { valor: JSON.parse(g.texto), versao: g.versao } : null; },
    async poe(k, valor, { versao, vence }) {
      const g = vale(k);
      if ((g ? g.versao : null) !== versao) return false;
      M.set(k, { texto: JSON.stringify(valor), versao: String(++v), ate: agora() + vence * 1000 });
      return true;
    },
    async apaga(k) { M.delete(k); },
  };
}
