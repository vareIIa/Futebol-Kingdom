// Controle de volume e mudo no canto da tela, mais a tecla M.
// Mostra "clique para ativar o som" enquanto o navegador não liberou o áudio.

export class VolumeControl {
  constructor(sound) {
    this.s = sound;
    this.btn = document.getElementById('volBtn');
    this.range = document.getElementById('volRange');
    this.note = document.getElementById('volNote');
    // HTML antigo (sem o controle): só a tecla M funciona, sem derrubar a página.
    if (this.btn) {
      this.btn.addEventListener('click', () => { sound.toggleMute(); });
      this.btn.addEventListener('mousedown', (e) => e.preventDefault()); // sem foco: Enter/Espaço são do jogo
    }
    if (this.range) {
      this.range.value = String(Math.round(sound.volume * 100));
      this.range.addEventListener('input', () => sound.setVolume(Number(this.range.value) / 100));
      // Depois de mexer, o foco sai do controle para as setas voltarem a mover o jogador.
      this.range.addEventListener('change', () => this.range.blur());
    }
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM' && !e.repeat) sound.toggleMute();
    });
    sound.onChange = () => this.refresh();
    this.refresh();
  }

  refresh() {
    const s = this.s;
    if (!this.btn || !this.range) return;
    const off = s.muted || s.volume === 0;
    // Alto-falante em SVG: emoji muda de cara entre sistemas.
    const waves = off ? '<path d="M16 9l5 6M21 9l-5 6"/>'
      : s.volume < 0.4 ? '<path d="M15.5 9.5a3.5 3.5 0 0 1 0 5"/>'
        : '<path d="M15.5 9.5a3.5 3.5 0 0 1 0 5"/><path d="M18 7a7 7 0 0 1 0 10"/>';
    this.btn.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>${waves}</svg>`;
    this.btn.title = off ? 'Ligar o som (M)' : 'Desligar o som (M)';
    this.btn.setAttribute('aria-pressed', String(off));
    if (document.activeElement !== this.range) this.range.value = String(Math.round(s.volume * 100));
  }

  // Todo quadro (barato): avisa enquanto o áudio não foi liberado.
  update() {
    const locked = !this.s.ctx && !this.s.muted;
    if (locked !== this.locked) { this.locked = locked; if (this.note) this.note.classList.toggle('show', locked); }
  }
}
