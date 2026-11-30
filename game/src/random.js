// Emberwild — small deterministic random helpers.
// The world generator and the screenshot scenes share one seeded generator,
// so the same seed always grows the same island, and a staged screenshot
// is the same picture every time it is taken.

/** mulberry32: a tiny seeded PRNG with a long, even period. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from a generator. */
export function intBetween(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Float in [min, max) from a generator. */
export function floatBetween(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one element of an array from a generator. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** Clamp a number into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Euclidean distance between two points. */
export function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}
