/* =====================================================================
   Gravity Flight — procedural audio (no files)
   - ambient generative score (pads + organ shimmer + bells + pulse)
   - rocket / plasma thruster engine
   - spacey SFX through a shared reverb
   ===================================================================== */
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Original chord loop (D minor colour, suspended voicings) — 8 s per chord
const CHORDS = [
  { root: 38, tones: [62, 65, 69, 72, 76] }, // Dm9
  { root: 34, tones: [58, 62, 65, 69, 74] }, // Bbmaj7
  { root: 41, tones: [60, 65, 69, 72, 77] }, // F(add9)
  { root: 36, tones: [60, 62, 67, 72, 74] }, // Csus2
  { root: 38, tones: [62, 65, 69, 74, 76] }, // Dm(add9)
  { root: 31, tones: [58, 62, 67, 70, 74] }, // Gm9
  { root: 34, tones: [58, 65, 69, 72, 77] }, // Bb6/9
  { root: 33, tones: [57, 61, 64, 69, 73] }, // A (dominant lift)
];
const CHORDSETS = [
  CHORDS,
  [ // nebula: lydian, floating
    { root: 41, tones: [65, 69, 72, 76, 79] }, { root: 43, tones: [67, 71, 74, 79, 81] },
    { root: 40, tones: [64, 67, 71, 76, 78] }, { root: 45, tones: [69, 72, 76, 79, 83] },
  ],
  [ // solar system: warm major, hopeful
    { root: 36, tones: [60, 64, 67, 71, 74] }, { root: 41, tones: [60, 65, 69, 72, 76] },
    { root: 33, tones: [57, 60, 64, 67, 71] }, { root: 43, tones: [62, 67, 71, 74, 79] },
  ],
  [ // multiverse: whole-tone / augmented, uncanny
    { root: 38, tones: [62, 66, 70, 74, 78] }, { root: 40, tones: [64, 68, 72, 76, 80] },
    { root: 36, tones: [60, 64, 68, 72, 78] }, { root: 42, tones: [66, 70, 74, 78, 82] },
  ],
];
const BAR = 8, BEAT = 0.5;

function makeIR(c, dur, decay) {
  const len = Math.floor(c.sampleRate * dur), b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return b;
}
function noiseBuf(c, sec, brown) {
  const len = Math.floor(c.sampleRate * sec), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return b;
}

export function createAudio(store) {
  const A = {
    ctx: null,
    muted: store('gf_muted') === '1',
    musicOn: store('gf_music') !== '0',
    mode: 'menu',
    _nextBar: 0, _bar: 0, _timer: 0, _set: CHORDS,

    init(ctxOverride) {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      try { this.ctx = ctxOverride || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
      this.master.connect(comp); comp.connect(c.destination);
      // shared reverb
      this.verb = c.createConvolver(); this.verb.buffer = makeIR(c, 3.6, 2.4);
      this.verbIn = c.createGain(); this.verbIn.gain.value = 1;
      const verbOut = c.createGain(); verbOut.gain.value = 0.8;
      this.verbIn.connect(this.verb); this.verb.connect(verbOut); verbOut.connect(this.master);
      // buses
      this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
      this.sfxVerb = c.createGain(); this.sfxVerb.gain.value = 0.35; this.sfx.connect(this.sfxVerb); this.sfxVerb.connect(this.verbIn);
      this.music = c.createGain(); this.music.gain.value = this.musicOn ? 0.55 : 0; this.music.connect(this.master);
      const mv = c.createGain(); mv.gain.value = 0.7; this.music.connect(mv); mv.connect(this.verbIn);
      // music delay (dotted eighth) for bells
      this.delay = c.createDelay(2); this.delay.delayTime.value = 0.375;
      const fb = c.createGain(); fb.gain.value = 0.38; const dlp = c.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2600;
      this.delay.connect(dlp); dlp.connect(fb); fb.connect(this.delay);
      const dw = c.createGain(); dw.gain.value = 0.45; dlp.connect(dw); dw.connect(this.music);
      this.white = noiseBuf(c, 2, false); this.brown = noiseBuf(c, 4, true);

      /* ---- engine: brown-noise rocket roar + sub + beating hum + boost hiss ---- */
      const roar = c.createBufferSource(); roar.buffer = this.brown; roar.loop = true;
      this.eLP = c.createBiquadFilter(); this.eLP.type = 'lowpass'; this.eLP.frequency.value = 220; this.eLP.Q.value = 0.9;
      this.eRoar = c.createGain(); this.eRoar.gain.value = 0;
      roar.connect(this.eLP); this.eLP.connect(this.eRoar); this.eRoar.connect(this.sfx); roar.start();
      const lfo = c.createOscillator(); lfo.frequency.value = 0.23; const lfoG = c.createGain(); lfoG.gain.value = 45; lfo.connect(lfoG); lfoG.connect(this.eLP.frequency); lfo.start();
      this.sub = c.createOscillator(); this.sub.type = 'sine'; this.sub.frequency.value = 38;
      this.eSub = c.createGain(); this.eSub.gain.value = 0; this.sub.connect(this.eSub); this.eSub.connect(this.sfx); this.sub.start();
      this.h1 = c.createOscillator(); this.h1.type = 'sine'; this.h1.frequency.value = 96;
      this.h2 = c.createOscillator(); this.h2.type = 'sine'; this.h2.frequency.value = 96.9;
      this.h3 = c.createOscillator(); this.h3.type = 'triangle'; this.h3.frequency.value = 288;
      this.eHum = c.createGain(); this.eHum.gain.value = 0;
      const h3g = c.createGain(); h3g.gain.value = 0.18;
      this.h1.connect(this.eHum); this.h2.connect(this.eHum); this.h3.connect(h3g); h3g.connect(this.eHum); this.eHum.connect(this.sfx);
      this.h1.start(); this.h2.start(); this.h3.start();
      const hiss = c.createBufferSource(); hiss.buffer = this.white; hiss.loop = true;
      this.eBP = c.createBiquadFilter(); this.eBP.type = 'bandpass'; this.eBP.frequency.value = 2400; this.eBP.Q.value = 0.6;
      this.eHiss = c.createGain(); this.eHiss.gain.value = 0;
      hiss.connect(this.eBP); this.eBP.connect(this.eHiss); this.eHiss.connect(this.sfx); hiss.start();

      /* ---- gravity well drone ---- */
      this.gOsc = c.createOscillator(); this.gOsc.type = 'sine'; this.gOsc.frequency.value = 46;
      this.gOsc2 = c.createOscillator(); this.gOsc2.type = 'sine'; this.gOsc2.frequency.value = 69.3;
      this.gTrem = c.createGain(); this.gTrem.gain.value = 0;
      const trem = c.createOscillator(); trem.frequency.value = 3.2; const tremG = c.createGain(); tremG.gain.value = 0;
      trem.connect(tremG); tremG.connect(this.gTrem.gain); this.tremG = tremG;
      this.gOsc.connect(this.gTrem); this.gOsc2.connect(this.gTrem); this.gTrem.connect(this.sfx);
      this.gOsc.start(); this.gOsc2.start(); trem.start(); this.trem = trem;

      this._nextBar = c.currentTime + 0.1;
      if (!ctxOverride) this._timer = setInterval(() => this.schedule(this.ctx.currentTime + 0.4), 100);
    },

    /* ---------------- music ---------------- */
    schedule(until) {
      if (!this.ctx) return;
      while (this._nextBar < until) { this._playBar(this._nextBar, this._bar); this._nextBar += BAR; this._bar++; }
    },
    _pad(t, m, dur, g, cutoff) {
      const c = this.ctx, f = mtof(m);
      const env = c.createGain(); env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(g, t + 2.6); env.gain.setValueAtTime(g, t + dur - 0.2); env.gain.linearRampToValueAtTime(0.0001, t + dur + 3.2);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(cutoff * 0.6, t); lp.frequency.linearRampToValueAtTime(cutoff, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(cutoff * 0.7, t + dur + 3);
      lp.Q.value = 0.5; lp.connect(env); env.connect(this.music);
      [-7, 7].forEach((det) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur + 3.4); });
      const s = c.createOscillator(); s.type = 'sine'; s.frequency.value = f * 2; const sg = c.createGain(); sg.gain.value = 0.35;
      s.connect(sg); sg.connect(env); s.start(t); s.stop(t + dur + 3.4);
    },
    _bell(t, m, g, toDelay = true) {
      const c = this.ctx, f = mtof(m);
      const car = c.createOscillator(); car.frequency.value = f;
      const mod = c.createOscillator(); mod.frequency.value = f * 3.5;
      const mg = c.createGain(); mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 1.4);
      mod.connect(mg); mg.connect(car.frequency);
      const env = c.createGain(); env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(g, t + 0.008); env.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      car.connect(env); env.connect(this.music); if (toDelay) env.connect(this.delay);
      car.start(t); mod.start(t); car.stop(t + 2.5); mod.stop(t + 2.5);
    },
    _pulse(t, g) {
      const c = this.ctx; const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
      const e = c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(e); e.connect(this.music); o.start(t); o.stop(t + 0.5);
    },
    _playBar(t, n) {
      const ch = this._set[n % this._set.length], mode = this.mode;
      const tense = mode === 'tense', play = mode !== 'menu';
      const cutoff = tense ? 1400 : play ? 1100 : 800;
      // pads (4 voices) + low root drone
      ch.tones.slice(0, 4).forEach((m) => this._pad(t, m, BAR, 0.022, cutoff));
      this._pad(t, ch.root + 12, BAR, 0.03, 500);
      const bo = this.ctx.createOscillator(); bo.type = 'sine'; bo.frequency.value = mtof(ch.root);
      const be = this.ctx.createGain(); be.gain.setValueAtTime(0.0001, t); be.gain.linearRampToValueAtTime(0.09, t + 2); be.gain.setValueAtTime(0.09, t + BAR - 0.5); be.gain.linearRampToValueAtTime(0.0001, t + BAR + 1.5);
      bo.connect(be); be.connect(this.music); bo.start(t); bo.stop(t + BAR + 1.6);
      // bells / arpeggio
      const density = tense ? 0.75 : play ? 0.5 : 0.28;
      const steps = BAR / BEAT;
      for (let i = 0; i < steps; i++) {
        if (Math.random() > density) continue;
        const m = ch.tones[Math.floor(Math.random() * ch.tones.length)] + (Math.random() < 0.35 ? 12 : 0);
        this._bell(t + i * BEAT + (Math.random() - 0.5) * 0.02, m, 0.035 + Math.random() * 0.02);
      }
      // heartbeat pulse while flying
      if (play) {
        for (let i = 0; i < steps; i += tense ? 1 : 2) {
          this._pulse(t + i * BEAT, tense ? 0.12 : 0.08);
          if (tense) this._pulse(t + i * BEAT + 0.18, 0.05);
        }
      }
      // high shimmer in tense mode
      if (tense) this._pad(t, ch.tones[4] + 12, BAR, 0.008, 3000);
    },
    setChords(i) { this._set = CHORDSETS[i] || CHORDS; },
    musicMode(m) {
      if (this.mode === m) return; this.mode = m;
      // re-time so the change is heard on the next bar
    },
    setMusic(on) {
      this.musicOn = on; store('gf_music', on ? '1' : '0');
      if (this.music) this.music.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.3);
    },
    setMuted(m) {
      this.muted = m; store('gf_muted', m ? '1' : '0');
      if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
    },
    duck(amount, dur) {
      if (!this.ctx || !this.musicOn) return; const t = this.ctx.currentTime, g = this.music.gain;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.55 * amount, t + 0.05); g.linearRampToValueAtTime(0.55, t + dur);
    },

    /* ---------------- engine & drones ---------------- */
    engine(on, sp, boost) {
      if (!this.ctx) return; const t = this.ctx.currentTime, k = Math.min(1.6, sp / 80);
      this.eRoar.gain.setTargetAtTime(on ? 0.22 + k * 0.12 + (boost ? 0.18 : 0) : 0, t, 0.25);
      this.eLP.frequency.setTargetAtTime(160 + k * 260 + (boost ? 900 : 0), t, boost ? 0.15 : 0.4);
      this.eSub.gain.setTargetAtTime(on ? 0.1 + (boost ? 0.06 : 0) : 0, t, 0.3);
      this.sub.frequency.setTargetAtTime(34 + k * 8, t, 0.4);
      this.eHum.gain.setTargetAtTime(on ? 0.022 : 0, t, 0.4);
      this.h1.frequency.setTargetAtTime(90 + k * 30, t, 0.5); this.h2.frequency.setTargetAtTime(90.9 + k * 30.6, t, 0.5); this.h3.frequency.setTargetAtTime(270 + k * 90, t, 0.5);
      this.eHiss.gain.setTargetAtTime(on && boost ? 0.07 : 0, t, boost ? 0.08 : 0.3);
      this.eBP.frequency.setTargetAtTime(boost ? 3800 : 2000, t, 0.4);
    },
    gravity(level) {
      if (!this.ctx) return; const t = this.ctx.currentTime, l = Math.min(1, Math.max(0, level));
      const v = l < 0.12 ? 0 : (l - 0.12) * 0.16;
      this.gTrem.gain.setTargetAtTime(v, t, 0.2); this.tremG.gain.setTargetAtTime(v * 0.8, t, 0.2);
      this.trem.frequency.setTargetAtTime(2.5 + l * 6, t, 0.3);
    },

    /* ---------------- one-shots ---------------- */
    _env(t, g, a, d) { const e = this.ctx.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return e; },
    _noise(t, dur, g, type, f0, f1, q = 1, pan = 0, buf) {
      const c = this.ctx, s = c.createBufferSource(); s.buffer = buf || this.white;
      const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const e = this._env(t, g, Math.min(0.05, dur * 0.2), dur);
      let out = e; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; e.connect(p); out = p; }
      s.connect(f); f.connect(e); out.connect(this.sfx); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.1);
      return f;
    },
    _tone(t, f0, f1, dur, g, type = 'sine') {
      const c = this.ctx, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const e = this._env(t, g, 0.01, dur); o.connect(e); e.connect(this.sfx); o.start(t); o.stop(t + dur + 0.1);
    },
    _sbell(t, f, g, ratio = 3.5, dur = 1.6) {
      const c = this.ctx, car = c.createOscillator(); car.frequency.value = f;
      const mod = c.createOscillator(); mod.frequency.value = f * ratio;
      const mg = c.createGain(); mg.gain.setValueAtTime(f * 1.8, t); mg.gain.exponentialRampToValueAtTime(f * 0.02, t + dur * 0.7);
      mod.connect(mg); mg.connect(car.frequency);
      const e = this._env(t, g, 0.005, dur); car.connect(e); e.connect(this.sfx);
      car.start(t); mod.start(t); car.stop(t + dur + 0.1); mod.stop(t + dur + 0.1);
    },
    gate(mult) {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      const base = [74, 77, 79, 81, 84][Math.min(4, mult - 1)];
      this._sbell(t, mtof(base), 0.14); this._sbell(t + 0.07, mtof(base + 7), 0.09); this._sbell(t + 0.14, mtof(base + 12), 0.06, 2.0, 2.2);
      this._noise(t, 0.5, 0.05, 'bandpass', 900, 5000, 0.8);
    },
    crystal() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      this._sbell(t, 2093, 0.07, 1.41, 0.9); this._sbell(t + 0.05, 3136, 0.04, 1.41, 0.7);
      this._noise(t, 0.25, 0.02, 'highpass', 6000, null, 0.5);
    },
    repair() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      [69, 74, 78, 81].forEach((m, i) => this._sbell(t + i * 0.08, mtof(m), 0.07, 2.0, 1.4));
      this._tone(t, 220, 440, 0.8, 0.04, 'triangle');
    },
    hit() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      this._tone(t, 90, 28, 0.9, 0.45);
      this._noise(t, 0.6, 0.35, 'lowpass', 2400, 180, 0.7, 0, this.brown);
      this._noise(t, 0.25, 0.18, 'bandpass', 1600, 600, 2);
      this._sbell(t + 0.01, 180, 0.08, 1.37, 0.8); // metallic clank (inharmonic)
      this.duck(0.35, 1.2);
    },
    smash() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      this._noise(t, 0.4, 0.22, 'lowpass', 3500, 200, 0.8, (Math.random() - 0.5) * 0.6);
      this._tone(t, 120, 45, 0.3, 0.18);
    },
    roll() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      const f = this._noise(t, 0.6, 0.12, 'bandpass', 500, 2600, 1.5, -0.6);
      this._noise(t + 0.25, 0.45, 0.1, 'bandpass', 2600, 700, 1.5, 0.6);
    },
    sling() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      const s = this.ctx.createBufferSource(); s.buffer = this.white;
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
      f.frequency.setValueAtTime(250, t); f.frequency.exponentialRampToValueAtTime(3200, t + 0.7); f.frequency.exponentialRampToValueAtTime(500, t + 1.5);
      const e = this.ctx.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.22, t + 0.6); e.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      s.connect(f); f.connect(e); e.connect(this.sfx); s.start(t); s.stop(t + 1.7);
      this._tone(t, 110, 440, 1.2, 0.08, 'triangle');
      this._sbell(t + 0.55, mtof(86), 0.05, 2.0, 2.0);
    },
    warp() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      const s = this.ctx.createBufferSource(); s.buffer = this.white;
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(150, t); f.frequency.exponentialRampToValueAtTime(6000, t + 1.1); f.frequency.exponentialRampToValueAtTime(300, t + 2.6);
      const e = this.ctx.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.35, t + 1.0); e.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      s.connect(f); f.connect(e); e.connect(this.sfx); s.start(t); s.stop(t + 2.9);
      this._tone(t, 55, 27, 2.6, 0.3);
      [62, 69, 74, 81].forEach((m, i) => this._sbell(t + 0.9 + i * 0.12, mtof(m), 0.06, 2.0, 2.6));
      this.duck(0.2, 2.5);
    },
    miss() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      this._tone(t, 220, 165, 0.35, 0.06, 'triangle'); this._tone(t + 0.12, 165, 110, 0.4, 0.05, 'triangle');
    },
    count(go) {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      if (go) { [62, 69, 74].forEach((m) => this._sbell(t, mtof(m), 0.07, 2.0, 2.4)); this._noise(t, 1.2, 0.12, 'bandpass', 200, 3000, 1); }
      else this._sbell(t, 1318, 0.06, 1.0, 0.9);
    },
    win() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      [62, 66, 69, 74, 78, 81].forEach((m, i) => this._sbell(t + i * 0.14, mtof(m), 0.07, 2.0, 3));
      this.duck(0.4, 3);
    },
    lose() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      this._tone(t, 110, 30, 2.5, 0.25); this._noise(t, 2.2, 0.25, 'lowpass', 1500, 80, 0.7, 0, this.brown);
      [69, 65, 62, 57].forEach((m, i) => this._sbell(t + 0.4 + i * 0.3, mtof(m), 0.05, 1.41, 2));
      this.duck(0.15, 3);
    },
  };
  return A;
}
