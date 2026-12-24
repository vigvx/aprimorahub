// Som (Web Audio) e vibração, sem arquivos de áudio
let context = null;

function soundEnabled() {
  try { return JSON.parse(localStorage.getItem('aprimora_prefs'))?.sound !== false; }
  catch { return true; }
}

// O navegador só libera áudio depois de um toque ou tecla
export function primeAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  context ||= new Audio();
  if (context.state !== 'running') context.resume().catch(() => {});
}

export function playDoneSound() {
  if (!soundEnabled()) return;
  primeAudio();
  if (!context) return;
  [660, 880].forEach((frequency, i) => {
    const start = context.currentTime + i * 0.22;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(0.15, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.4);
    tone.connect(volume).connect(context.destination);
    tone.start(start);
    tone.stop(start + 0.42);
  });
}

export const tapFeedback = () => navigator.vibrate?.(40);
export const timerVibration = () => navigator.vibrate?.([120, 60, 120]);

// cobre o caso de um timer que já estava rodando quando o app abriu
document.addEventListener('pointerdown', primeAudio, { once: true });
