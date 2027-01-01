import { readFileSync } from 'node:fs';
import '../js/boxes.js';
import '../js/year.js';
import '../js/github.js';
import '../js/mapping.js';
import '../js/synth.js';
import '../js/files.js';
import '../js/print.js';

export const MB = globalThis.MusicBox;
export const raw = readFileSync(new URL('../data/phluaan-2026.json', import.meta.url), 'utf8');
export const year = MB.readYear(raw);
export const strips = { 30: MB.punch(year, MB.BOXES[30]), 15: MB.punch(year, MB.BOXES[15]) };

/** A made-up year where every day is as busy as `count(i)` says. */
export function madeUp(count, y = 2025) {
  const days = {};
  for (let t = Date.UTC(y, 0, 1), i = 0; t <= Date.UTC(y, 11, 31); t += 86400000, i++) days[new Date(t).toISOString().slice(0, 10)] = count(i);
  return MB.readYear({ user: 'test', days });
}
