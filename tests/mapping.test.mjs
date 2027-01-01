import test from 'node:test';
import assert from 'node:assert/strict';
import { MB, strips, madeUp } from './helpers.mjs';

const busy = madeUp((i) => (i * 37) % 420, 2024);
const cases = [
  ['30 notes', strips[30]], ['15 notes', strips[15]],
  ['30 notes, crowded leap year', MB.punch(busy, MB.BOXES[30])], ['15 notes, crowded leap year', MB.punch(busy, MB.BOXES[15])],
];

test('the boxes are described consistently', () => {
  for (const b of Object.values(MB.BOXES)) {
    assert.equal(b.teeth.length, b.id);
    assert.ok(b.teeth.every((m, i) => i === 0 || m > b.teeth[i - 1]));
    assert.equal(b.edge * 2 + (b.id - 1) * b.pitch, b.id === 30 ? 70 : 40); // 15-note strips are sold as 41 mm
    assert.ok(MB.rowMm(b, b.id - 1) + b.hole / 2 < b.width);
  }
});

for (const [name, strip] of cases) {
  test(`${name}: every day keeps its place and blank days keep their length`, () => {
    let at = 0;
    for (const d of strip.days) {
      assert.equal(d.start, at);
      assert.equal(d.length, MB.squaresFor(MB.holesFor(d.count)) * MB.SQUARE);
      if (!d.count) assert.equal(d.length, 6);
      at += d.length;
    }
    assert.equal(strip.length, at);
  });

  test(`${name}: holes per day are the square root of the count, rounded up`, () => {
    for (const d of strip.days) {
      const notes = strip.notes.filter((n) => n.day === d.index);
      assert.equal(notes.length, Math.ceil(Math.sqrt(d.count)), d.date);
      assert.ok(notes.every((n) => n.mm >= d.start && n.mm < d.start + d.length), d.date);
    }
  });

  test(`${name}: every hole has a tooth, and no tooth is asked to repeat too soon`, () => {
    const last = new Map();
    for (const n of strip.notes) {
      assert.equal(n.midi, strip.box.teeth[n.tooth] + strip.box.transpose);
      if (last.has(n.tooth)) assert.ok(n.mm - last.get(n.tooth) >= strip.box.repeat - 1e-9, `tooth ${n.tooth} at ${n.mm}`);
      last.set(n.tooth, n.mm);
    }
  });
}

test('notes belong to the chord of their week', () => {
  for (const strip of [strips[30], strips[15]]) {
    for (const n of strip.notes) {
      const pc = strip.box.teeth[n.tooth] % 12;
      assert.ok(MB.CHORDS[strip.days[n.day].chord].includes(pc), `${strip.days[n.day].date}: ${MB.noteName(n.midi)}`);
    }
  }
});

test('chords only change on a Monday or the first of a month', () => {
  const days = strips[30].days;
  for (let i = 1; i < days.length; i++) {
    if (MB.chordFor(days[i].date) !== MB.chordFor(days[i - 1].date)) assert.ok(days[i].weekday === 0 || days[i].date.endsWith('-01'), days[i].date);
  }
});

test('the last active day lands on C', () => {
  for (const [, strip] of cases) assert.equal(strip.box.teeth[strip.notes.at(-1).tooth] % 12, 0);
});

test('the same year always gives the same strip', () => {
  assert.deepEqual(MB.punch(strips[30].year, MB.BOXES[30]).notes, strips[30].notes);
});

test('dayAt finds the day under the comb', () => {
  for (const d of strips[30].days) {
    assert.equal(MB.dayAt(strips[30], d.start), d.index);
    assert.equal(MB.dayAt(strips[30], d.start + d.length - 0.01), d.index);
  }
});

test('the whole year lasts between 90 and 150 seconds at the default speed', () => {
  for (const s of [strips[30], strips[15]]) assert.ok(s.length / 18 > 90 && s.length / 18 < 150);
});
