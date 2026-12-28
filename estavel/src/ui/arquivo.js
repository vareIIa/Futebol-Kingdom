// Arquivos do computador de quem joga: pedir um e entregar outro.

// recebe(arquivo) só é chamada se a pessoa escolheu um. tipos: como em <input accept>.
export function pedeArquivo(flow, tipos, recebe) {
  // O navegador só abre os arquivos a pedido de tecla ou clique: botão de controle não conta.
  if (navigator.userActivation && !navigator.userActivation.isActive) { flow.play('error'); flow.toast('O navegador só abre seus arquivos pelo teclado ou pelo mouse. Aperte Enter ou clique neste botão.', { type: 'erro', seconds: 5 }); return; }
  const f = document.createElement('input');
  f.type = 'file'; f.accept = tipos;
  f.onchange = () => { if (f.files[0]) recebe(f.files[0]); };
  f.click();
}

// O texto vira um arquivo na pasta de downloads.
export function entregaArquivo(nome, texto) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
  a.href = url; a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000); // o navegador ainda pode estar lendo
}
