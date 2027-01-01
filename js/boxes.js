/* Physical description of the two DIY paper-strip movements this project targets.
 * Numbers come from simon-budig/lamusica ("china15", "china30") and were checked
 * against SabinT/musicbox-svg. See README, "Strip measurements".
 *
 * Every script here is a plain script, not a module, so that index.html also
 * works when it is opened from disk. Each one adds to a single global. */
(function (root) {
  'use strict';
  const MB = (root.MusicBox = root.MusicBox || {});

  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  const BOXES = {
    30: {
      id: 30,
      label: '30 notes',
      width: 70, // mm, across the strip
      edge: 6, // mm from the edge to the first row of holes
      pitch: 2, // mm between neighbouring rows
      hole: 1.8, // mm, diameter
      repeat: 7.25, // mm, the star wheel needs this much before the same tooth can sound again
      mmPerTurn: 300 / 45.5, // mm of paper per turn of the real crank
      transpose: 0, // sounding pitch minus written pitch
      // F3 G3 C4 D4 E4 F4 G4 A4 A#4 B4, C5 to E6 chromatic, F6 G6 A6
      teeth: [53, 55, 60, 62, 64, 65, 67, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80,
        81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 93],
    },
    15: {
      id: 15,
      label: '15 notes',
      width: 41,
      edge: 6,
      pitch: 2,
      hole: 1.8,
      repeat: 8,
      mmPerTurn: 300 / 49,
      transpose: 8, // white keys on paper, tuned to A flat major in the movement
      teeth: [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84],
    },
  };

  MB.BOXES = BOXES;
  MB.noteName = (midi) => NAMES[midi % 12] + (Math.floor(midi / 12) - 1);
  /** Distance of a tooth's row from the low edge of the strip, in mm. */
  MB.rowMm = (box, tooth) => box.edge + tooth * box.pitch;
})(globalThis);
