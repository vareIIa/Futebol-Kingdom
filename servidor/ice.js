// Endereços que ajudam os dois navegadores a se acharem. STUN só conta a cada um qual é o seu
// endereço na internet; TURN repassa a partida quando a rede não deixa a ligação direta.
//
//   TURN_URLS                    'turn:exemplo:3478,turns:exemplo:5349'
//   TURN_SEGREDO                 credencial por tempo (o jeito do coturn: use-auth-secret), ou
//   TURN_USUARIO e TURN_SENHA    credencial fixa
const STUN = ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'];
const VALE = 4 * 3600; // s

export function iceDoAmbiente(env, agora = Date.now) {
  const urls = (env.TURN_URLS || '').split(',').map((u) => u.trim()).filter((u) => /^turns?:/.test(u));
  return async () => {
    const lista = [{ urls: STUN }];
    if (!urls.length) return lista;
    if (env.TURN_SEGREDO) {
      const username = `${Math.floor(agora() / 1000) + VALE}:futebol`, bytes = (s) => new TextEncoder().encode(s);
      const k = await crypto.subtle.importKey('raw', bytes(env.TURN_SEGREDO), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
      const credential = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', k, bytes(username)))));
      lista.push({ urls, username, credential });
    } else if (env.TURN_USUARIO && env.TURN_SENHA) lista.push({ urls, username: env.TURN_USUARIO, credential: env.TURN_SENHA });
    return lista;
  };
}
