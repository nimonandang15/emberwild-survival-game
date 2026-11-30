// Emberwild — the island itself: terrain, gatherable nodes, water, and the
// structures the player builds. The world is generated once from a seed;
// gathering depletes nodes, building adds structures, and nothing else here
// moves — the wolves and the player live in their own modules.

import { WORLD } from './config.js';
import { clamp, distance, floatBetween, intBetween, mulberry32, pick } from './random.js';

export const NODE_TREE = 'tree';
export const NODE_ROCK = 'rock';
export const NODE_BUSH = 'bush';
export const NODE_GRASS = 'grass';

export const STRUCTURE_CAMPFIRE = 'campfire';
export const STRUCTURE_SHELTER = 'shelter';

/** What one finished gather gives, and how many hits the node survives. */
const NODE_DEFS = {
  [NODE_TREE]: { hits: 3, yields: { wood: 2 }, radius: 22, gatherTime: 1.1 },
  [NODE_ROCK]: { hits: 3, yields: { stone: 2 }, radius: 24, gatherTime: 1.4 },
  [NODE_BUSH]: { hits: 2, yields: { berry: 3, fibre: 1 }, radius: 18, gatherTime: 0.7 },
  [NODE_GRASS]: { hits: 1, yields: { fibre: 2 }, radius: 14, gatherTime: 0.5 },
};

/** A pond the player cannot walk through (and cannot gather from). */
export function makePond(rng) {
  return {
    x: floatBetween(rng, WORLD.width * 0.55, WORLD.width * 0.8),
    y: floatBetween(rng, WORLD.height * 0.55, WORLD.height * 0.8),
    rx: floatBetween(rng, 150, 210),
    ry: floatBetween(rng, 100, 140),
  };
}

function scatterNodes(rng, pond) {
  const nodes = [];
  const kinds = [
    [NODE_TREE, 64],
    [NODE_ROCK, 30],
    [NODE_BUSH, 26],
    [NODE_GRASS, 60],
  ];
  for (const [kind, count] of kinds) {
    for (let i = 0; i < count; i += 1) {
      const x = floatBetween(rng, 70, WORLD.width - 70);
      const y = floatBetween(rng, 70, WORLD.height - 70);
      // Keep the spawn clearing open and the pond clear of nodes.
      if (distance(x, y, WORLD.width / 2, WORLD.height / 2) < 130) continue;
      const pondDx = (x - pond.x) / pond.rx;
      const pondDy = (y - pond.y) / pond.ry;
      if (pondDx * pondDx + pondDy * pondDy < 1.25) continue;
      const def = NODE_DEFS[kind];
      nodes.push({
        id: nodes.length,
        kind,
        x,
        y,
        radius: def.radius,
        hitsLeft: def.hits,
        maxHits: def.hits,
        yields: { ...def.yields },
        gatherTime: def.gatherTime,
        // A little per-node variation so no two trees look stamped out.
        sway: rng() * Math.PI * 2,
        tint: floatBetween(rng, -8, 8),
      });
    }
  }
  return nodes;
}

function scatterDecor(rng, pond) {
  // Flowers, pebbles and tufts: pure decoration, drawn under everything.
  const decor = [];
  for (let i = 0; i < 260; i += 1) {
    const x = floatBetween(rng, 30, WORLD.width - 30);
    const y = floatBetween(rng, 30, WORLD.height - 30);
    const pondDx = (x - pond.x) / pond.rx;
    const pondDy = (y - pond.y) / pond.ry;
    if (pondDx * pondDx + pondDy * pondDy < 1.1) continue;
    decor.push({ x, y, kind: pick(rng, ['flower', 'pebble', 'tuft', 'tuft', 'mushroom']), hue: rng() });
  }
  return decor;
}

export function createWorld(seed = WORLD.seed) {
  const rng = mulberry32(seed);
  const pond = makePond(rng);
  const world = {
    seed,
    pond,
    nodes: scatterNodes(rng, pond),
    decor: scatterDecor(rng, pond),
    structures: [],
    // Day clock: 0 is dawn of day 1; 1.0 is the next dawn.
    timeOfDay: 0.12,
    day: 1,
    elapsed: 0,
  };
  return world;
}

/** True while the point is inside the pond (impassable water). */
export function inPond(world, x, y) {
  const dx = (x - world.pond.x) / world.pond.rx;
  const dy = (y - world.pond.y) / world.pond.ry;
  return dx * dx + dy * dy < 1;
}

/** True while the point is inside a solid node or structure. */
export function blockedAt(world, x, y, margin = 0) {
  if (x < 24 || y < 24 || x > WORLD.width - 24 || y > WORLD.height - 24) return true;
  if (inPond(world, x, y)) return true;
  for (const node of world.nodes) {
    if (node.hitsLeft <= 0) continue;
    if (distance(x, y, node.x, node.y) < node.radius * 0.55 + margin) return true;
  }
  for (const s of world.structures) {
    if (distance(x, y, s.x, s.y) < 26 + margin) return true;
  }
  return false;
}

/** The nearest living node of any kind within `range` of a point. */
export function nearestNode(world, x, y, range) {
  let best = null;
  let bestDist = range;
  for (const node of world.nodes) {
    if (node.hitsLeft <= 0) continue;
    const d = distance(x, y, node.x, node.y) - node.radius;
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

/** Take one hit off a node; returns its yields once it breaks, else null. */
export function hitNode(world, node) {
  node.hitsLeft -= 1;
  if (node.hitsLeft > 0) return null;
  const yields = { ...node.yields };
  return yields;
}

/** Add a built structure; returns the structure or null when blocked. */
export function placeStructure(world, kind, x, y) {
  if (blockedAt(world, x, y, 10)) return null;
  if (inPond(world, x, y)) return null;
  const structure = { kind, x, y, lit: kind === STRUCTURE_CAMPFIRE, builtAt: world.elapsed };
  world.structures.push(structure);
  return structure;
}

/** The nearest lit campfire within `range`, for warmth and wolf fear. */
export function nearestCampfire(world, x, y, range) {
  let best = null;
  let bestDist = range;
  for (const s of world.structures) {
    if (s.kind !== STRUCTURE_CAMPFIRE || !s.lit) continue;
    const d = distance(x, y, s.x, s.y);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

/** The nearest shelter within `range`, for resting. */
export function nearestShelter(world, x, y, range) {
  let best = null;
  let bestDist = range;
  for (const s of world.structures) {
    if (s.kind !== STRUCTURE_SHELTER) continue;
    const d = distance(x, y, s.x, s.y);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

/** Advance the clock; returns true when a new dawn breaks. */
export function advanceTime(world, dt) {
  world.elapsed += dt;
  const before = world.timeOfDay;
  world.timeOfDay += dt / WORLD.dayLength;
  if (world.timeOfDay >= 1) {
    world.timeOfDay -= 1;
    world.day += 1;
    return true;
  }
  return before < 0.5 && world.timeOfDay >= 0.5;
}

/** 0..1 daylight: 1 at noon, 0 in the deep night. */
export function daylight(world) {
  const t = world.timeOfDay;
  if (t < 0.08) return 0.25 + (t / 0.08) * 0.75;
  if (t < 0.55) return 1;
  if (t < 0.66) return 1 - ((t - 0.55) / 0.11) * 0.9;
  if (t < 0.92) return 0.1;
  return 0.1 + ((t - 0.92) / 0.08) * 0.9;
}

export function isNight(world) {
  return daylight(world) < 0.45;
}

/** Clamp a point inside the world bounds. */
export function clampToWorld(x, y) {
  return {
    x: clamp(x, 24, WORLD.width - 24),
    y: clamp(y, 24, WORLD.height - 24),
  };
}

export { intBetween };
