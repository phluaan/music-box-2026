/* Writers for the two sound files: 16-bit WAV and a type 0 MIDI file. */
(function (root) {
  'use strict';
  const MB = (root.MusicBox = root.MusicBox || {});

  function writeWav(channels, rate) {
    const n = channels[0].length;
    const count = channels.length;
    const bytes = n * count * 2;
    const buffer = new ArrayBuffer(44 + bytes);
    const v = new DataView(buffer);
    const text = (at, s) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
    text(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); text(8, 'WAVE');
    text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, count, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * count * 2, true);
    v.setUint16(32, count * 2, true); v.setUint16(34, 16, true);
    text(36, 'data'); v.setUint32(40, bytes, true);
    let at = 44;
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < count; c++) {
        const s = Math.max(-1, Math.min(1, channels[c][i]));
        v.setInt16(at, Math.round(s * 32767), true);
        at += 2;
      }
    }
    return new Uint8Array(buffer);
  }

  /** MIDI variable-length quantity. */
  function vlq(n) {
    const out = [n & 127];
    while ((n >>= 7)) out.unshift((n & 127) | 128);
    return out;
  }

  const TICKS_PER_SQUARE = 240; // a day is an eighth note, so 480 ticks to the quarter

  /** One track in 7/8, one bar for a plain week, General MIDI music box. */
  function writeMidi(strip, speed, title) {
    const secondsPerDay = MB.SQUARE / speed;
    const tempo = Math.round(secondsPerDay * 2 * 1e6);
    const toTick = (mm) => Math.round((mm / MB.SQUARE) * TICKS_PER_SQUARE);
    const events = [];
    strip.notes.forEach((n, i) => {
      const on = toTick(n.mm);
      // Let the tooth ring for four days, or until it is plucked again.
      let off = on + TICKS_PER_SQUARE * 4;
      for (let j = i + 1; j < strip.notes.length; j++) {
        const o = strip.notes[j];
        if (toTick(o.mm) >= off) break;
        if (o.tooth === n.tooth) { off = toTick(o.mm); break; }
      }
      events.push([on, 1, [0x90, n.midi, 88]], [off, 0, [0x80, n.midi, 0]]);
    });
    strip.days.forEach((d) => {
      if (d.date.endsWith('-01')) events.push([toTick(d.start), -1, [0xff, 0x06, 7, ...bytes(d.date.slice(0, 7))]]);
    });
    events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

    const name = bytes(title).slice(0, 127);
    const track = [
      0, 0xff, 0x03, name.length, ...name,
      0, 0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255,
      0, 0xff, 0x58, 4, 7, 3, 24, 8,
      0, 0xc0, 10,
    ];
    let now = 0;
    for (const [tick, , data] of events) { track.push(...vlq(tick - now), ...data); now = tick; }
    track.push(...vlq(Math.max(0, toTick(strip.length) - now)), 0xff, 0x2f, 0);

    const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    return Uint8Array.from([
      ...bytes('MThd'), ...u32(6), 0, 0, 0, 1, (TICKS_PER_SQUARE * 2) >> 8, (TICKS_PER_SQUARE * 2) & 255,
      ...bytes('MTrk'), ...u32(track.length), ...track,
    ]);
  }

  /** ASCII only; anything else becomes a question mark. */
  function bytes(s) { return [...s].map((c) => (c.charCodeAt(0) < 127 ? c.charCodeAt(0) : 63)); }

  Object.assign(MB, { writeWav, writeMidi, vlq, TICKS_PER_SQUARE });
})(globalThis);
