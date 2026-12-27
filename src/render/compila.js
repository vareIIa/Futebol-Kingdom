// Compila sem travar a tela e espera ficar pronto. O compileAsync do three 0.170 faz o mesmo, mas quebra
// e nunca responde se um material é descartado no meio da espera (o jogador saiu da tela).
export async function compila(renderer, coisa, camera, cena = null) {
  const mats = renderer.compile(coisa, camera, cena), falta = (m) => { const p = renderer.properties.get(m).currentProgram; return p && !p.isReady(); };
  while ([...mats].some(falta)) await new Promise((r) => { setTimeout(r, 10); });
}
