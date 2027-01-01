/* The sound of one steel tooth, the wooden box around it, and a mixer.
 *
 * A comb tooth is a bar fixed at one end. Its overtones sit at 6.27 and 17.55
 * times the fundamental, not at whole multiples, which is where the glassy edge
 * of a music box comes from. Each tooth is computed once; the browser then plays
 * it through Web Audio, and the WAV export mixes the same arrays in JavaScript,
 * so both are the same instrument. Nothing here is a recording. */
(function (root) {
  'use strict';
  const MB = (root.MusicBox = root.MusicBox || {});
  const TAU = Math.PI * 2;

  /** Small seeded generator, so the same tooth always sounds the same. */
  function noise(seed) {
    let s = (seed * 2654435761) >>> 0 || 1;
    return () => {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return s / 2147483648 - 1;
    };
  }

  /** Adds a decaying sine to out, using a two-term recurrence instead of Math.sin. */
  function addPartial(out, rate, freq, amp, decay, phase) {
    if (freq > rate * 0.45) return;
    const w = (TAU * freq) / rate;
    const r = Math.exp(-1 / (decay * rate));
    const k = 2 * r * Math.cos(w);
    let y1 = amp * Math.sin(phase - w) / r;
    let y2 = amp * Math.sin(phase - 2 * w) / (r * r);
    const n = Math.min(out.length, Math.ceil(decay * rate * 9));
    for (let i = 0; i < n; i++) {
      const y = k * y1 - r * r * y2;
      out[i] += y;
      y2 = y1; y1 = y;
    }
  }

  /** One pluck of one tooth, in stereo. Low teeth sit left, high teeth right. */
  function renderTooth(midi, position, rate) {
    const rnd = noise(midi + 7);
    const cents = rnd() * 4; // no comb is filed perfectly
    const f = 440 * Math.pow(2, (midi - 69 + cents / 100) / 12);
    const ring = 0.72 * Math.pow(2, (72 - midi) / 24); // seconds to fall by 1/e
    const length = Math.ceil(rate * Math.min(5, ring * 6.9 + 0.05));
    const pan = (position - 0.5) * 0.6;
    // A case this small cannot carry low notes, so the bass is softer and leans on its octave.
    const below = Math.max(0, 72 - midi);
    const strength = 0.3 * Math.pow(2, -below / 24);
    const octave = 0.14 + below * 0.018;
    const channels = [0, 1].map((side) => {
      const out = new Float32Array(length);
      const g = Math.cos((Math.PI / 4) * (1 + (side ? -pan : pan)));
      const level = g * strength;
      const ph = side * 0.25;
      addPartial(out, rate, f, level, ring, ph);
      addPartial(out, rate, f * 1.0011, level * 0.3, ring * 1.25, ph + 0.4); // slow beat
      addPartial(out, rate, f * 2.003, level * octave, ring * 0.45, ph); // the case answers an octave up
      addPartial(out, rate, f * 6.27, level * 0.22, ring * 0.13, ph + 0.2);
      addPartial(out, rate, f * 17.55, level * 0.07, ring * 0.035, ph);
      return out;
    });
    // The pin letting go: a few milliseconds of filtered noise, same on both sides.
    let low = 0;
    const click = Math.ceil(rate * 0.012);
    for (let i = 0; i < click; i++) {
      low += 0.45 * (rnd() - low);
      const v = low * 0.05 * Math.exp(-i / (rate * 0.0022));
      channels[0][i] += v; channels[1][i] += v;
    }
    const attack = Math.ceil(rate * 0.0012);
    const fade = Math.ceil(rate * 0.06);
    for (const out of channels) {
      for (let i = 0; i < attack; i++) out[i] *= i / attack;
      for (let i = 0; i < fade; i++) out[length - 1 - i] *= i / fade;
    }
    return channels;
  }

  /** The felt damper touching a tooth that is still ringing. */
  function renderDamper(rate) {
    const rnd = noise(99);
    const out = new Float32Array(Math.ceil(rate * 0.03));
    let low = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      low += 0.22 * (rnd() - low);
      out[i] = low * 0.07 * Math.min(1, t / 0.002) * Math.exp(-t / 0.007);
    }
    return [out, out];
  }

  /** One click of the gears. It marks each day, so a quiet stretch can be heard passing. */
  function renderTick(rate) {
    const rnd = noise(5);
    const out = new Float32Array(Math.ceil(rate * 0.04));
    let low = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      low += 0.3 * (rnd() - low);
      out[i] = (low * 0.24 * Math.exp(-t / 0.003) + 0.035 * Math.sin(TAU * 410 * t) * Math.exp(-t / 0.008)) * Math.min(1, t / 0.0005);
    }
    return [out, out];
  }

  /** Impulse response of the box and a small room. The direct sound is not in it. */
  function renderRoom(rate) {
    const n = Math.ceil(rate * 1.3);
    const body = [[212, 0.05], [347, 0.04], [523, 0.035], [791, 0.025], [1174, 0.02]];
    return [0, 1].map((side) => {
      const rnd = noise(31 + side);
      const out = new Float32Array(n);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const t = i / rate;
        low += (0.5 - 0.3 * Math.min(1, t)) * (rnd() - low);
        if (t > 0.011) out[i] += low * 0.03 * Math.exp(-(t - 0.011) / 0.24) * Math.min(1, (t - 0.011) / 0.01);
      }
      body.forEach(([f, d], i) => addPartial(out, rate, f * (1 + side * 0.013), 0.0042, d, i));
      const fade = Math.ceil(rate * 0.1);
      for (let i = 0; i < fade; i++) out[n - 1 - i] *= i / fade;
      return out;
    });
  }

  /** In-place radix-2 FFT. */
  function fft(re, im, inverse) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1;
      const cos = new Float64Array(half); const sin = new Float64Array(half);
      for (let k = 0; k < half; k++) {
        const a = (TAU * k) / len * (inverse ? 1 : -1);
        cos[k] = Math.cos(a); sin[k] = Math.sin(a);
      }
      for (let i = 0; i < n; i += len) {
        for (let k = 0; k < half; k++) {
          const a = i + k; const b = a + half;
          const xr = re[b] * cos[k] - im[b] * sin[k];
          const xi = re[b] * sin[k] + im[b] * cos[k];
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
    if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }

  /** dry + dry * room, for both channels at once (left as real part, right as imaginary). */
  async function addRoom(left, right, room, breathe) {
    const size = 131072;
    const block = size - room[0].length + 1;
    const spec = room.map((h) => {
      const re = new Float64Array(size); const im = new Float64Array(size);
      re.set(h); fft(re, im, false);
      return [re, im];
    });
    const dry = [left.slice(), right.slice()];
    const outs = [left, right];
    for (let at = 0; at < left.length; at += block) {
      for (let c = 0; c < 2; c++) {
        const re = new Float64Array(size); const im = new Float64Array(size);
        re.set(dry[c].subarray(at, at + block));
        fft(re, im, false);
        const [hr, hi] = spec[c];
        for (let i = 0; i < size; i++) {
          const r = re[i] * hr[i] - im[i] * hi[i];
          im[i] = re[i] * hi[i] + im[i] * hr[i];
          re[i] = r;
        }
        fft(re, im, true);
        const end = Math.min(size, outs[c].length - at);
        for (let i = 0; i < end; i++) outs[c][at + i] += re[i];
      }
      if (breathe) await breathe(at / left.length);
    }
  }

  const DAMP = 0.012; // seconds for a damper to stop a tooth
  const LEAD = 0.4; // seconds before the first day
  // Level for live playback. A square never holds more than four holes and a bass note, so
  // density has a ceiling and one fixed level suits every year. Measured with renderStrip.
  const LIVE_GAIN = 0.36;

  /**
   * Turns a strip into timed events. Live playback, WAV and MIDI all use this.
   * @returns {{time:number, tooth:number, midi:number, day:number, damps:boolean}[]}
   */
  function schedule(strip, speed) {
    const last = new Array(strip.box.teeth.length).fill(-Infinity);
    return strip.notes.map((n) => {
      const time = n.mm / speed;
      const damps = time - last[n.tooth] < 2;
      last[n.tooth] = time;
      return { time, tooth: n.tooth, midi: n.midi, day: n.day, damps };
    });
  }

  function renderComb(box, rate) {
    return box.teeth.map((m, i) => renderTooth(m + box.transpose, i / (box.teeth.length - 1), rate));
  }

  /** Mixes the whole strip to stereo. `ticks` adds the gear click for each square. */
  async function renderStrip(strip, { speed = 18, rate = 44100, ticks = true, breathe = null } = {}) {
    const comb = renderComb(strip.box, rate);
    const damper = renderDamper(rate);
    const tick = renderTick(rate);
    const length = Math.ceil((LEAD + strip.length / speed + 4) * rate);
    const out = [new Float32Array(length), new Float32Array(length)];
    const mix = (src, at, stop) => {
      const n = Math.min(src[0].length, length - at, stop);
      const fade = Math.round(DAMP * rate);
      for (let c = 0; c < 2; c++) {
        const s = src[c]; const o = out[c];
        for (let i = 0; i < n; i++) o[at + i] += s[i];
        if (stop < src[0].length) for (let i = 0; i < fade && n + i < s.length && at + n + i < length; i++) o[at + n + i] += s[n + i] * (1 - i / fade);
      }
    };
    const events = schedule(strip, speed);
    const next = new Array(strip.box.teeth.length).fill(Infinity);
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      const at = Math.round((LEAD + e.time) * rate);
      mix(comb[e.tooth], at, next[e.tooth] - at);
      if (e.damps) mix(damper, at, Infinity);
      next[e.tooth] = at;
    }
    if (ticks) for (let mm = 0; mm < strip.length; mm += MB.SQUARE) mix(tick, Math.round((LEAD + mm / speed) * rate), Infinity);
    if (breathe) await breathe(0);
    await addRoom(out[0], out[1], renderRoom(rate), breathe);

    let peak = 0;
    for (const ch of out) for (let i = 0; i < length; i++) { const a = Math.abs(ch[i]); if (a > peak) peak = a; }
    const gain = peak ? 0.89 / peak : 1; // leave 1 dB
    for (const ch of out) for (let i = 0; i < length; i++) ch[i] *= gain;
    return { rate, channels: out, peakBeforeGain: peak, gain };
  }

  Object.assign(MB, { DAMP, LEAD, LIVE_GAIN, renderTooth, renderDamper, renderTick, renderRoom, renderComb, renderStrip, schedule });
})(globalThis);
