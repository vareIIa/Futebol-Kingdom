// Guarda no Netlify Blobs. abre() devolve a loja (getStore com consistency: 'strong'); é pedida
// a cada uso porque a chave de acesso dela vale só para o pedido em curso. O Blobs não vence
// nada sozinho: quem apaga a sala morta é a varredura do índice (salas.js).
export function guardaBlobs(abre) {
  return {
    async le(k) {
      const g = await abre().getWithMetadata(k, { type: 'json', consistency: 'strong' });
      return g ? { valor: g.data, versao: g.etag } : null;
    },
    async poe(k, valor, { versao }) {
      const r = await abre().setJSON(k, valor, versao === null ? { onlyIfNew: true } : { onlyIfMatch: versao });
      return r.modified;
    },
    async apaga(k) { await abre().delete(k); },
  };
}
