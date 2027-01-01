import test from 'node:test';
import assert from 'node:assert/strict';
import { MB, strips } from './helpers.mjs';

const strip = strips[30];

test('the schedule is the position divided by the speed, exactly', () => {
  for (const speed of [12, 18, 26]) {
    MB.schedule(strip, speed).forEach((e, i) => assert.equal(e.time, strip.notes[i].mm / speed));
  }
});

test('a tooth sounds at its pitch and has the overtones of a clamped bar', () => {
  const rate = 44100;
  const energy = (x, f) => { // Goertzel over 0.2 s
    let a = 0; let b = 0; const k = 2 * Math.cos((2 * Math.PI * f) / rate);
    for (let i = 0; i < 8820; i++) { const y = x[i] + k * a - b; b = a; a = y; }
    return a * a + b * b - k * a * b;
  };
  for (const midi of [60, 72, 81]) {
    const [x] = MB.renderTooth(midi, 0.5, rate);
    const f = 440 * 2 ** ((midi - 69) / 12);
    assert.ok(energy(x, f) > 20 * energy(x, f * 2 ** (1 / 12)), `fundamental of ${midi}`);
    assert.ok(energy(x, f * 6.27) > 5 * energy(x, f * 5), `overtone of ${midi}`);
    assert.ok(Math.abs(x.at(-1)) < 1e-6);
  }
});

test('the whole year renders clean: no NaN, no clipping, notes where they belong', async () => {
  const speed = 18; const rate = 22050;
  const r = await MB.renderStrip(strip, { speed, rate, ticks: false });
  const [left, right] = r.channels;
  assert.equal(left.length, Math.ceil((MB.LEAD + strip.length / speed + 4) * rate));
  let peak = 0;
  for (const ch of [left, right]) for (const v of ch) { if (!Number.isFinite(v)) assert.fail('not a number'); peak = Math.max(peak, Math.abs(v)); }
  assert.ok(peak > 0.88 && peak < 0.8901, `peak ${peak}`);
  // silence up to the first hole, and sound within 5 ms after it
  const first = Math.round((MB.LEAD + strip.notes[0].mm / speed) * rate);
  assert.ok(left.subarray(0, first).every((v) => Math.abs(v) < 1e-6));
  assert.ok(left.subarray(first, first + Math.round(rate * 0.005)).some((v) => Math.abs(v) > 0.01));
  // the quiet stretch in July and August really is silent
  const day = (d) => strip.days.find((x) => x.date === d).start / speed + MB.LEAD;
  const hush = left.subarray(Math.round((day('2026-07-13') + 9) * rate), Math.round((day('2026-08-26') - 0.05) * rate));
  assert.ok(hush.length > rate * 5);
  assert.ok(hush.every((v) => Math.abs(v) < 1e-3));
  // and the live level would not clip either
  assert.ok(r.peakBeforeGain * MB.LIVE_GAIN < 1, `live peak ${r.peakBeforeGain * MB.LIVE_GAIN}`);
});

test('with the gear click on, the quiet stretch has one click per day', async () => {
  const rate = 11025; const speed = 18;
  const { channels: [x] } = await MB.renderStrip(strip, { speed, rate });
  const from = strip.days.find((d) => d.date === '2026-08-05').start / speed + MB.LEAD;
  let clicks = 0;
  for (let i = 0; i < 20; i++) {
    const at = Math.round((from + (i * 6) / speed) * rate);
    const near = Math.max(...x.subarray(at, at + 110).map(Math.abs));
    const between = Math.max(...x.subarray(at + 1800, at + 3200).map(Math.abs));
    if (near > between * 10) clicks++;
  }
  assert.equal(clicks, 20);
});

test('WAV header and samples', () => {
  const wav = MB.writeWav([Float32Array.of(0, 1, -1, 2), Float32Array.of(0.5, 0, 0, -2)], 44100);
  const v = new DataView(wav.buffer);
  const tag = (at) => String.fromCharCode(...wav.slice(at, at + 4));
  assert.deepEqual([tag(0), tag(8), tag(12), tag(36)], ['RIFF', 'WAVE', 'fmt ', 'data']);
  assert.equal(wav.length, 44 + 16);
  assert.equal(v.getUint32(4, true), wav.length - 8);
  assert.equal(v.getUint16(22, true), 2);
  assert.equal(v.getUint32(24, true), 44100);
  assert.equal(v.getUint32(28, true), 176400);
  assert.equal(v.getUint16(32, true), 4);
  assert.equal(v.getUint32(40, true), 16);
  assert.deepEqual(Array.from({ length: 8 }, (_, i) => v.getInt16(44 + i * 2, true)), [0, 16384, 32767, 0, -32767, 0, 32767, -32767]);
});

test('MIDI variable-length numbers match the examples in the MIDI file standard', () => {
  const want = [[0, [0]], [0x7f, [0x7f]], [0x80, [0x81, 0]], [0x2000, [0xc0, 0]], [0x3fff, [0xff, 0x7f]], [0x4000, [0x81, 0x80, 0]], [0xfffffff, [0xff, 0xff, 0xff, 0x7f]]];
  for (const [n, bytes] of want) assert.deepEqual(MB.vlq(n), bytes);
});

/** A small MIDI reader, written separately from the writer. */
function readMidi(b) {
  const u = (at, n) => b.slice(at, at + n).reduce((a, x) => a * 256 + x, 0);
  assert.equal(String.fromCharCode(...b.slice(0, 4)), 'MThd');
  assert.deepEqual([u(4, 4), u(8, 2), u(10, 2)], [6, 0, 1]);
  const ppq = u(12, 2);
  assert.equal(String.fromCharCode(...b.slice(14, 18)), 'MTrk');
  assert.equal(u(18, 4), b.length - 22);
  let at = 22; let tick = 0; let tempo = 0; let ended = false; const ons = []; const open = new Map();
  while (at < b.length) {
    let d = 0; do d = d * 128 + (b[at] & 127); while (b[at++] & 128);
    tick += d;
    const s = b[at++];
    if (s === 0xff) { const type = b[at++]; const n = b[at++]; if (type === 0x51) tempo = u(at, n); if (type === 0x2f) ended = true; at += n; } else if (s >> 4 === 0xc) at++;
    else {
      const note = b[at]; at += 2;
      if (s >> 4 === 9) { assert.ok(!open.get(note), 'note started twice'); open.set(note, true); ons.push([tick, note]); } else { assert.ok(open.get(note)); open.set(note, false); }
    }
  }
  assert.ok(ended);
  assert.ok([...open.values()].every((v) => !v), 'a note was left on');
  return { ppq, tempo, ons, seconds: (t) => (t / ppq) * (tempo / 1e6) };
}

test('the MIDI file holds the same notes at the same times', () => {
  for (const s of [strips[30], strips[15]]) {
    const m = readMidi(MB.writeMidi(s, 18, 'Test'));
    assert.equal(m.ons.length, s.notes.length);
    const sorted = (a) => a.map(([t, n]) => `${String(Math.round(t * 1000)).padStart(7)} ${n}`).sort();
    assert.deepEqual(sorted(m.ons.map(([t, n]) => [m.seconds(t), n])), sorted(s.notes.map((n) => [n.mm / 18, n.midi])));
  }
});
