// Emberwild — every sound is synthesized with the Web Audio API, so the
// game ships no audio files and never fetches anything. Sounds are short
// blips and filtered noise: a chop, a pickup, a bite, a howl at dusk.

export function createAudio() {
  return {
    context: null,
    enabled: true,
    /** Create the context on the first user gesture (browsers require one). */
    unlock() {
      if (this.context !== null) return;
      try {
        const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
        if (!AudioContextClass) return;
        this.context = new AudioContextClass();
      } catch {
        this.context = null;
      }
    },
    toggle() {
      this.enabled = !this.enabled;
      return this.enabled;
    },
  };
}

function tone(audio, frequency, duration, type = 'sine', volume = 0.12, slideTo = null) {
  if (audio.context === null || !audio.enabled) return;
  try {
    const now = audio.context.currentTime;
    const oscillator = audio.context.createOscillator();
    const gain = audio.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo !== null) oscillator.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(audio.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  } catch {
    // Audio is decoration; a failure here never stops the game.
  }
}

function noise(audio, duration, volume = 0.1, lowpass = 1200) {
  if (audio.context === null || !audio.enabled) return;
  try {
    const now = audio.context.currentTime;
    const length = Math.max(1, Math.floor(audio.context.sampleRate * duration));
    const buffer = audio.context.createBuffer(1, length, audio.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = audio.context.createBufferSource();
    source.buffer = buffer;
    const filter = audio.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = audio.context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audio.context.destination);
    source.start(now);
  } catch {
    // Audio is decoration; a failure here never stops the game.
  }
}

export const sounds = {
  chop(audio) {
    noise(audio, 0.09, 0.16, 900);
    tone(audio, 180, 0.08, 'triangle', 0.1, 90);
  },
  pickup(audio) {
    tone(audio, 660, 0.09, 'sine', 0.1);
    tone(audio, 990, 0.12, 'sine', 0.08);
  },
  craft(audio) {
    tone(audio, 330, 0.1, 'triangle', 0.12);
    tone(audio, 495, 0.14, 'triangle', 0.1);
  },
  eat(audio) {
    tone(audio, 440, 0.08, 'sine', 0.09);
    tone(audio, 380, 0.1, 'sine', 0.08);
  },
  hurt(audio) {
    tone(audio, 160, 0.22, 'sawtooth', 0.14, 70);
    noise(audio, 0.15, 0.1, 500);
  },
  swing(audio) {
    noise(audio, 0.12, 0.07, 2400);
  },
  wolfDown(audio) {
    tone(audio, 220, 0.3, 'triangle', 0.12, 55);
  },
  howl(audio) {
    tone(audio, 520, 1.1, 'sine', 0.05, 760);
    tone(audio, 780, 0.9, 'sine', 0.03, 980);
  },
  dawn(audio) {
    tone(audio, 523, 0.25, 'sine', 0.09);
    tone(audio, 659, 0.25, 'sine', 0.09);
    tone(audio, 784, 0.4, 'sine', 0.1);
  },
  win(audio) {
    [523, 659, 784, 1047].forEach((frequency, i) => {
      setTimeout(() => tone(audio, frequency, 0.35, 'triangle', 0.11), i * 140);
    });
  },
  lose(audio) {
    [392, 330, 262, 196].forEach((frequency, i) => {
      setTimeout(() => tone(audio, frequency, 0.4, 'triangle', 0.1), i * 160);
    });
  },
};
