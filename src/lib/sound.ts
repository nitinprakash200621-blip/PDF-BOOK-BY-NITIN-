let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Synthesizes a soft, authentic paper-page-turn rustle via Web Audio API.
 * Requires zero external audio assets and works fully offline.
 */
export function playPageFlipSound(direction: 'next' | 'prev' = 'next'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const duration = 0.24;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Soft pink-ish filtered noise burst shaped like a flicking paper sheet
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.08 * white) / 1.08;
      // Smooth bell envelope peaking slightly early
      const env = Math.pow(Math.sin(t * Math.PI), 1.35) * (1 - 0.3 * t);
      data[i] = lastOut * env * 2.2;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.Q.value = 0.9;
    const startFreq = direction === 'next' ? 1400 : 1150;
    const endFreq = direction === 'next' ? 2800 : 2300;
    bandpass.frequency.setValueAtTime(startFreq, ctx.currentTime);
    bandpass.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + duration);

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 420;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    source.connect(highpass);
    highpass.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(ctx.destination);

    source.start();
    source.stop(ctx.currentTime + duration + 0.02);
  } catch {
    // Ignore audio errors if browser blocks autoplay
  }
}
