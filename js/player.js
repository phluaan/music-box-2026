/* Live sound. The audio device is only opened on the first gesture. The teeth are
 * computed before that, one at a time while the page is idle, so the first note
 * does not have to wait for thirty of them. */
(function (root) {
  'use strict';
  const MB = (root.MusicBox = root.MusicBox || {});

  const RATE = 44100;

  class Player {
    constructor() { this.ctx = null; this.raw = {}; this.combs = {}; this.voices = []; this.last = []; this.box = null; }

    tooth(box, i) {
      const row = (this.raw[box.id] = this.raw[box.id] || []);
      if (!row[i]) row[i] = MB.renderTooth(box.teeth[i] + box.transpose, i / (box.teeth.length - 1), RATE);
      return row[i];
    }

    prepare(box, i = 0) {
      if (i >= box.teeth.length || this.combs[box.id]) return;
      this.tooth(box, i);
      setTimeout(() => this.prepare(box, i + 1), 15);
    }

    /** Call from a click, key or pointer handler. */
    wake(box) {
      if (!this.ctx) {
        const Ctx = root.AudioContext || root.webkitAudioContext;
        if (!Ctx) throw new Error('This browser has no Web Audio.');
        const ctx = (this.ctx = new Ctx({ latencyHint: 'interactive' }));
        this.bus = ctx.createGain();
        const out = ctx.createGain();
        out.gain.value = MB.LIVE_GAIN;
        const room = ctx.createConvolver();
        room.normalize = false;
        room.buffer = this.toBuffer(MB.renderRoom(ctx.sampleRate), ctx.sampleRate);
        const guard = ctx.createDynamicsCompressor(); // only acts if something goes over
        guard.threshold.value = -1.5; guard.knee.value = 0; guard.ratio.value = 20; guard.attack.value = 0.001; guard.release.value = 0.1;
        this.bus.connect(out);
        this.bus.connect(room).connect(out);
        out.connect(guard).connect(ctx.destination);
        this.damper = this.toBuffer(MB.renderDamper(RATE));
        this.tickBuffer = this.toBuffer(MB.renderTick(RATE));
      }
      this.use(box);
      if (this.ctx.state !== 'running') this.ctx.resume();
    }

    use(box) {
      if (!this.ctx || this.box === box) return;
      if (!this.combs[box.id]) this.combs[box.id] = box.teeth.map((_, i) => this.toBuffer(this.tooth(box, i)));
      this.box = box;
      this.last = new Array(box.teeth.length).fill(null);
    }

    toBuffer(channels, rate = RATE) {
      const b = this.ctx.createBuffer(channels.length, channels[0].length, rate);
      channels.forEach((c, i) => b.copyToChannel(c, i));
      return b;
    }

    get now() { return this.ctx ? this.ctx.currentTime : 0; }

    start(buffer, when) {
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = buffer;
      src.connect(gain).connect(this.bus);
      src.start(when);
      const voice = { src, gain, when };
      this.voices.push(voice);
      src.onended = () => { gain.disconnect(); this.voices = this.voices.filter((v) => v !== voice); };
      return voice;
    }

    pluck(tooth, when = this.now) {
      when = Math.max(when, this.now);
      const before = this.last[tooth];
      if (before && when > before.when) {
        before.gain.gain.setValueAtTime(1, when);
        before.gain.gain.linearRampToValueAtTime(0, when + MB.DAMP);
        before.src.stop(when + MB.DAMP * 2);
        before.dampedAt = when;
        if (when - before.when < 2) this.start(this.damper, when);
      }
      this.last[tooth] = this.start(this.combs[this.box.id][tooth], when);
    }

    tick(when = this.now) { this.start(this.tickBuffer, Math.max(when, this.now)); }

    /** Takes back everything scheduled but not yet heard. What is ringing rings on. */
    cancel() {
      const now = this.now;
      for (const v of this.voices) {
        if (v.when > now) {
          v.gain.gain.cancelScheduledValues(0);
          v.gain.gain.value = 0;
          v.src.stop(now);
        } else if (v.dampedAt > now) {
          // it was due to be damped by a pluck that will no longer come
          v.gain.gain.cancelScheduledValues(now);
          v.src.stop(v.when + v.src.buffer.duration);
          v.dampedAt = undefined;
        }
      }
      this.last = this.last.map((v) => (v && v.when > now ? null : v));
    }
  }

  MB.Player = Player;
})(globalThis);
