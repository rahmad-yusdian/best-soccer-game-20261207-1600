// random.js — a tiny seeded random generator (mulberry32) so staged
// screenshots and scripted playthroughs are reproducible from a seed.

'use strict';

/**
 * Build a seeded random function. Every call returns a float in [0, 1).
 * @param {number} seed any integer seed
 * @returns {() => number}
 */
function makeSeededRandom(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pick a value in [min, max) from a seeded random function.
 * @param {() => number} rng
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function randomRange(rng, min, max) {
  return min + rng() * (max - min);
}
