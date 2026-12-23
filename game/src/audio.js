// All sound is synthesised with WebAudio — no audio files to ship. A puttering
// engine tracks the player's speed, short jingles mark items and laps, and a
// light marimba loop keeps the meadow cheerful. M mutes; nothing plays until
// the first key or click, as browsers require.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.musicTimer = 0;
    this.beat = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 620;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain = 0.12, freq = 900) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(t0);
  }

  play(event, race) {
    if (!this.ctx) return;
    const mine = event.kart && event.kart.def.player;
    switch (event.type) {
      case 'countBeep': this.tone(440, 0.16, 'square', 0.12); break;
      case 'go': this.tone(880, 0.42, 'square', 0.16); break;
      case 'itemBox': if (mine) { this.tone(660, 0.09, 'triangle', 0.14); this.tone(990, 0.12, 'triangle', 0.14, null, 0.08); } break;
      case 'itemDrawn': if (mine) [523, 659, 784].forEach((f, i) => this.tone(f, 0.11, 'triangle', 0.15, null, i * 0.07)); break;
      case 'coin': if (mine) this.tone(1320, 0.09, 'sine', 0.1, 1760); break;
      case 'boost': case 'boostPad': case 'miniturbo':
        if (mine) { this.noise(0.4, 0.14, 1400); this.tone(300, 0.35, 'sawtooth', 0.06, 720); } break;
      case 'acornLaunch': this.tone(900, 0.22, 'sine', 0.1, 380); break;
      case 'peelDrop': if (mine) this.tone(500, 0.12, 'sine', 0.1, 240); break;
      case 'shieldUp': if (mine) this.tone(740, 0.25, 'sine', 0.12, 1180); break;
      case 'comet': if (mine) [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.14, null, i * 0.06)); break;
      case 'spin': this.tone(620, 0.4, 'square', 0.1, 140); this.noise(0.25, 0.1, 500); break;
      case 'shieldPop': this.tone(1040, 0.2, 'sine', 0.13, 520); break;
      case 'bump': this.noise(0.08, 0.06, 300); break;
      case 'lap': if (mine) [659, 784, 988].forEach((f, i) => this.tone(f, 0.13, 'triangle', 0.14, null, i * 0.08)); break;
      case 'playerFinished':
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.16, null, i * 0.14));
        break;
    }
  }

  update(dt, race) {
    if (!this.ctx) return;
    const racing = race.phase === 'racing' || race.phase === 'countdown' || race.phase === 'finished';
    const speedRatio = Math.min(1, race.player.speed / 460);
    const targetGain = racing && !this.muted ? 0.028 + speedRatio * 0.05 : 0;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(targetGain, t, 0.08);
    const base = 62 + speedRatio * 165 + (race.player.boostTime > 0 ? 34 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(base * 1.5 + 3, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(480 + speedRatio * 900, t, 0.1);

    // Marimba loop: a sunny I-V-vi-IV arpeggio, quiet under the engine.
    if (racing && !this.muted) {
      this.musicTimer -= dt;
      if (this.musicTimer <= 0) {
        this.musicTimer = 0.24;
        const chords = [[262, 330, 392], [196, 247, 294], [220, 262, 330], [175, 220, 262]];
        const chord = chords[Math.floor(this.beat / 8) % 4];
        const note = chord[this.beat % 3] * (this.beat % 8 >= 6 ? 2 : 1);
        this.tone(note, 0.22, 'triangle', 0.045);
        if (this.beat % 8 === 0) this.tone(chord[0] / 2, 0.5, 'sine', 0.07);
        this.beat += 1;
      }
    }
  }
}
