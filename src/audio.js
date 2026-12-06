// Sounds made in code (no audio files yet): soft wind and a pick chime.
export class Sound {
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = this.volume ?? 0.8;
    this.master.connect(ctx.destination);

    // Wind: filtered noise whose volume slowly rises and falls.
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = last * 6; }
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 500; filter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.05;
    src.connect(filter).connect(this.windGain).connect(this.master);
    src.start();

    // Push mower: a soft whirr of the spinning blades, louder the faster you push.
    const whirr = ctx.createBufferSource();
    whirr.buffer = buf; whirr.loop = true; whirr.playbackRate.value = 1.7;
    const wf = ctx.createBiquadFilter();
    wf.type = 'bandpass'; wf.frequency.value = 1400; wf.Q.value = 3;
    // A flutter on the volume, like blades going round.
    const flutter = ctx.createOscillator(), depth = ctx.createGain();
    flutter.frequency.value = 14; depth.gain.value = 0.5;
    const swish = ctx.createGain(); swish.gain.value = 0.5;
    flutter.connect(depth).connect(swish.gain);
    this.mowerGain = ctx.createGain();
    this.mowerGain.gain.value = 0;
    whirr.connect(wf).connect(swish).connect(this.mowerGain).connect(this.master);
    whirr.start(); flutter.start();
    this.flutter = flutter;
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  // level 0 (mower still or put away) .. 1 (pushing at walking speed)
  setMower(level) {
    if (!this.mowerGain) return;
    this.mowerGain.gain.setTargetAtTime(level * 0.35, this.ctx.currentTime, 0.12);
    this.flutter.frequency.setTargetAtTime(8 + level * 10, this.ctx.currentTime, 0.2);
  }

  setWind(level) {
    if (this.windGain) this.windGain.gain.setTargetAtTime(0.03 + level * 0.06, this.ctx.currentTime, 0.5);
  }

  note(freq, when, dur, vol) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g).connect(this.master);
    o.start(when); o.stop(when + dur + 0.05);
  }

  chime(big = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = big ? [784, 988, 1175, 1568] : [880, 1109, 1319];
    notes.forEach((f, i) => this.note(f, t + i * 0.07, 0.6, 0.12));
  }

  // A soft leafy "pluck" when you gather clovers (fuller when you get lots).
  pluck(count = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.07);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 1800 + Math.random() * 600; f.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.value = Math.min(0.25, 0.1 + count * 0.01);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    this.note(500 + Math.random() * 120, t, 0.08, 0.04);
  }

  // A tiny high "tik-tik" when a ladybug lands.
  tink() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.note(2400, t, 0.06, 0.035);
    this.note(2900, t + 0.06, 0.06, 0.03);
  }

  thud() {
    if (!this.ctx) return;
    this.note(220, this.ctx.currentTime, 0.15, 0.06);
  }
}
