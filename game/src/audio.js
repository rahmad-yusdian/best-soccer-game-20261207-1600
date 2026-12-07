// audio.js — every sound is synthesised with WebAudio: no audio files.
// One clear job: kick thumps, whistles, crowd cheers and UI clicks.

'use strict';

/** The sound board: created lazily on the first user gesture (browsers demand it). */
const SoundBoard = {
  ctx: null,
  muted: false,
  cheerLevel: 0, // 0..1, the crowd's background murmur follows this
  murmurTimer: 0,

  /** Create the AudioContext if the browser allows it yet. */
  ensureContext() {
    if (this.ctx) return;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
    } catch (err) {
      this.ctx = null;
    }
  },

  /** Resume a suspended context after a gesture. Call from any input handler. */
  unlock() {
    this.ensureContext();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  /** Flip mute and report the new state. */
  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  },

  /** A short oscillator blip with a pitch slide and a volume envelope. */
  blip(freqFrom, freqTo, duration, type, gain) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), now + duration);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  },

  /** A burst of filtered noise, used for kicks and the crowd. */
  noiseBurst(duration, filterFreq, gain) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter).connect(amp).connect(this.ctx.destination);
    src.start(now);
  },

  /** The thump of a boot on the ball. Harder kicks sound harder. */
  playKick(power) {
    this.blip(150, 55, 0.12, 'sine', 0.35 + 0.3 * power);
    this.noiseBurst(0.06, 900, 0.12 + 0.1 * power);
  },

  /** A soft pass: a lighter kick. */
  playPass() {
    this.blip(190, 90, 0.08, 'sine', 0.22);
  },

  /** A click for menus and the kick-off. */
  playClick() {
    this.blip(660, 520, 0.06, 'triangle', 0.15);
  },

  /** The referee's whistle: one blast, or two for full time. */
  playWhistle(doubleBlast) {
    this.blip(2350, 2150, 0.35, 'square', 0.1);
    if (doubleBlast) {
      const self = this;
      setTimeout(() => self.blip(2350, 2150, 0.5, 'square', 0.1), 380);
    }
  },

  /** The crowd erupts: a noise swell plus a rising cheer tone. */
  playGoalCheer() {
    this.noiseBurst(1.6, 1200, 0.5);
    this.blip(420, 840, 0.9, 'sawtooth', 0.05);
    this.blip(630, 1260, 0.9, 'triangle', 0.05);
    this.cheerLevel = 1;
  },

  /** A low groan when the away team scores. */
  playConcedeGroan() {
    this.noiseBurst(0.9, 500, 0.25);
    this.blip(220, 130, 0.8, 'sawtooth', 0.06);
  },

  /**
   * Called every frame: keeps a faint crowd murmur going while the match
   * is live, louder right after a goal.
   */
  updateMurmur(dt, matchLive) {
    if (!this.ctx || this.muted) return;
    this.cheerLevel = Math.max(matchLive ? 0.12 : 0, this.cheerLevel - dt * 0.25);
    this.murmurTimer -= dt;
    if (this.murmurTimer <= 0 && this.cheerLevel > 0.05) {
      this.murmurTimer = 0.4 + Math.random() * 0.5;
      this.noiseBurst(0.35, 700, 0.03 + 0.05 * this.cheerLevel);
    }
  },
};
