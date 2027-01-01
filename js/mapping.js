/* Turns a year of daily counts into holes on a strip.
 *
 * The rules, in the order they apply:
 *   1. A day is one square of paper, 6 mm long. A week is seven squares.
 *   2. A day gets as many holes as the square root of its count, rounded up.
 *   3. A square has room for four holes. A day that needs more takes more squares.
 *   4. The month and the week choose a chord. Chords change on Mondays and on the 1st.
 *   5. Monday to Sunday aim for C5 to B5, the seven white keys of one octave.
 *      The hole goes on the nearest note of the chord, leaning toward the last one played.
 *   6. Three holes or more put the chord's root or fifth in the bass. Five or more
 *      become a run that sweeps the comb, turning round if it is long enough.
 *   7. A tooth is never asked to sound again before its star wheel has reset.
 *   8. The last active day lands on C.
 */
(function (root) {
  'use strict';
  const MB = (root.MusicBox = root.MusicBox || {});

  const SQUARE = 6; // mm of paper per day
  const PER_SQUARE = 4; // holes that fit in one square
  const SLOT = SQUARE / PER_SQUARE; // 1.5 mm

  // First number is the bass. The fourth note of each chord is colour, used in runs.
  const CHORDS = {
    C: [0, 4, 7, 2],
    Dm: [2, 5, 9, 0],
    Em: [4, 7, 11, 2],
    F: [5, 9, 0, 7],
    G: [7, 11, 2, 9],
    Am: [9, 0, 4, 7],
  };

  // One chord for each Monday-to-Sunday week that touches the month.
  const CHART = [
    ['C', 'C', 'Am', 'F', 'G', 'G'],
    ['G', 'C', 'Am', 'F', 'G', 'G'],
    ['C', 'F', 'C', 'Am', 'F', 'G'],
    ['Am', 'F', 'C', 'G', 'Am', 'Am'],
    ['F', 'Dm', 'Am', 'F', 'G', 'G'],
    ['C', 'Am', 'F', 'G', 'C', 'C'],
    ['F', 'Am', 'Dm', 'F', 'G', 'G'],
    ['Am', 'Dm', 'F', 'G', 'C', 'F'],
    ['Am', 'F', 'Dm', 'C', 'G', 'G'],
    ['Am', 'F', 'C', 'G', 'Am', 'Am'],
    ['C', 'Am', 'F', 'C', 'Em', 'F'],
    ['Dm', 'Am', 'F', 'G', 'C', 'C'],
  ];

  const WEEKDAY_AIM = [72, 74, 76, 77, 79, 81, 83]; // Monday to Sunday

  const weekday = (date) => (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const holesFor = (count) => Math.ceil(Math.sqrt(count));
  const squaresFor = (holes) => Math.max(1, Math.ceil(holes / PER_SQUARE));

  function weekOfMonth(date) {
    const first = weekday(date.slice(0, 8) + '01');
    return Math.floor((+date.slice(8, 10) - 1 + first) / 7);
  }
  const chordFor = (date) => CHART[+date.slice(5, 7) - 1][weekOfMonth(date)];

  function punch(year, box) {
    const top = box.teeth.length - 1;
    const lastUsed = new Array(box.teeth.length).fill(-Infinity); // mm
    const notes = [];
    const days = [];
    let mm = 0;
    let previous = 76;
    let lastBass = -1;
    const lastActive = year.days.reduce((a, d, i) => (d.count ? i : a), -1);

    const pc = (tooth) => box.teeth[tooth] % 12;
    const free = (tooth, at) => at - lastUsed[tooth] >= box.repeat - 1e-9;

    function add(tooth, at, day) {
      lastUsed[tooth] = at;
      notes.push({ mm: at, tooth, midi: box.teeth[tooth] + box.transpose, day });
    }

    /** Cheapest free tooth whose pitch class is allowed. */
    function choose(allowed, at, cost) {
      let best = -1; let bestCost = Infinity;
      for (let t = 0; t <= top; t++) {
        if (!allowed.includes(pc(t)) || !free(t, at)) continue;
        const c = cost(box.teeth[t], t);
        if (c < bestCost) { bestCost = c; best = t; }
      }
      return best;
    }

    /** Lowest root, or the fifth when the root was the last bass note. */
    function addBass(chord, at, day) {
      const t = choose([chord[0], chord[2]], at, (p, tooth) => p + (p % 12 === chord[2] ? 6 : 0) + (tooth === lastBass ? 6 : 0));
      if (t < 0) return false;
      lastBass = t;
      add(t, at, day);
      return true;
    }

    year.days.forEach((d, index) => {
      const holes = holesFor(d.count);
      const squares = squaresFor(holes);
      const isLast = index === lastActive;
      const chordName = isLast ? 'C' : chordFor(d.date);
      const chord = CHORDS[chordName];
      const triad = chord.slice(0, 3);
      days.push({ ...d, index, weekday: weekday(d.date), holes, squares, start: mm, length: squares * SQUARE, chord: chordName });

      if (holes) {
        const aim = WEEKDAY_AIM[weekday(d.date)];
        const melodyCost = (p) => Math.abs(p - aim) + 0.55 * Math.abs(p - previous) + (p === previous ? 3 : 0) + (p < 69 ? 6 : 0);
        const melodyPcs = isLast ? [0] : triad;
        let melody = choose(melodyPcs, mm, melodyCost);
        if (melody < 0) melody = choose(chord, mm, melodyCost);

        if (holes < 5) {
          add(melody, mm, index);
          const m = box.teeth[melody];
          if (holes === 2) {
            // a third to a tenth underneath
            const low = choose(triad.filter((x) => x !== pc(melody)), mm, (p) => (p >= m ? 99 : Math.abs(m - p - 8)));
            if (low >= 0) add(low, mm, index);
          } else if (holes > 2) {
            addBass(chord, mm, index);
            const answer = choose(chord, mm + SLOT * 2, (p) => Math.abs(p - (m - 5)));
            if (answer >= 0) add(answer, mm + SLOT * 2, index);
            if (holes === 4) {
              const upper = choose(chord, mm + SLOT * 3, (p) => Math.abs(p - (m + 3)));
              if (upper >= 0) add(upper, mm + SLOT * 3, index);
            }
          }
          previous = m;
        } else {
          const run = holes - (addBass(chord, mm, index) ? 1 : 0);
          // Few holes stay around the melody; many use the whole comb.
          const reach = Math.min(1, (run - 3) / 12);
          const lo = Math.max(box.teeth[2], 72 - 12 * reach);
          const hi = Math.min(box.teeth[top], 81 + 12 * reach);
          const startsHigh = previous > (lo + hi) / 2 + 2;
          const sweeps = Math.max(1, Math.round(run / 7));
          for (let i = 0; i < run; i++) {
            const at = mm + i * SLOT;
            const turn = (1 - Math.cos((Math.PI * sweeps * i) / (run - 1))) / 2; // 0 to 1, once per sweep
            const goal = startsHigh ? hi - (hi - lo) * turn : lo + (hi - lo) * turn;
            let t = choose(isLast && i === run - 1 ? [0] : chord, at, (p) => Math.abs(p - goal));
            if (t < 0) t = choose([0, 2, 4, 5, 7, 9, 11], at, (p) => Math.abs(p - goal));
            add(t, at, index);
            previous = box.teeth[t];
          }
        }
      }
      mm += squares * SQUARE;
    });

    notes.sort((a, b) => a.mm - b.mm || a.tooth - b.tooth);
    return { box, year, days, notes, length: mm };
  }

  /** Index of the day under a position on the strip. */
  function dayAt(strip, mm) {
    let lo = 0; let hi = strip.days.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (strip.days[mid].start <= mm + 1e-6) lo = mid; else hi = mid - 1;
    }
    return lo;
  }

  Object.assign(MB, { SQUARE, SLOT, PER_SQUARE, CHORDS, CHART, punch, dayAt, holesFor, squaresFor, chordFor, weekday, weekOfMonth });
})(globalThis);
