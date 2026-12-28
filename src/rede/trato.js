// O que dois jogos ligados combinam fora da conta: o que só acontece quando os dois querem, e
// quanto cada um espera pelo outro. Serve à partida (app/online.js) e aos jogos da cidade
// (jogos/dupla.js).
//
//   const T = new Trato();
//   T.quero(k, agora) · T.eleQuer(k, agora)   um dos dois quer seguir da parada k
//   T.juntos(k, so)   os dois quiseram (so: basta eu) · T.meu(k), T.dele(k): quando cada um quis, ou 0
//   T.esquece(k)
// k é um texto igual nas duas máquinas: o recado do outro pode chegar antes de eu parar.
export const PRAZO = {
  conta: 3,          // s de contagem até o jogo voltar a andar
  logo: 350,         // ms parado até dizer que está esperando
  tela: 1800,        // e até a espera virar tela
  paciencia: 20000,  // sem o outro: a partir daqui dá para seguir sem ele
  distraido: 30000,  // um quer voltar da pausa e o outro não responde: volta assim mesmo
  resto: 4000,       // depois do fim: ainda confirma os últimos comandos
  juntas: 15,        // passos: se os dois pediram pausa quase juntos, a segunda não vale
};

export class Trato {
  constructor() { this.q = new Map(); }
  marca(k, i, agora) { const q = this.q.get(k) || [0, 0]; if (q[i]) return false; q[i] = agora || 1; this.q.set(k, q); return true; }
  quero(k, agora) { return this.marca(k, 0, agora); }
  eleQuer(k, agora) { return this.marca(k, 1, agora); }
  meu(k) { const q = this.q.get(k); return q ? q[0] : 0; }
  dele(k) { const q = this.q.get(k); return q ? q[1] : 0; }
  juntos(k, so = false) { return !!this.meu(k) && (so || !!this.dele(k)); }
  esquece(k) { this.q.delete(k); }
}
