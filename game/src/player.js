// Emberwild — the survivor: movement, gathering, eating, crafting and
// fighting. The player owns its inventory and its vitals; the world owns the
// nodes it gathers from and the structures it builds.

import { CRAFT, FOOD, PLAYER, START_INVENTORY, WORLD } from './config.js';
import { clamp, distance } from './random.js';
import {
  NODE_BUSH,
  NODE_GRASS,
  NODE_ROCK,
  NODE_TREE,
  blockedAt,
  clampToWorld,
  hitNode,
  nearestCampfire,
  nearestNode,
  nearestShelter,
  placeStructure,
} from './world.js';

export function createPlayer(world) {
  return {
    x: WORLD_SPAWN_X,
    y: WORLD_SPAWN_Y,
    vx: 0,
    vy: 0,
    facing: 1, // 1 = right, -1 = left
    moving: false,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    inventory: { ...START_INVENTORY },
    hasSpear: false,
    hasTorch: false,
    attackCooldown: 0,
    swing: 0, // 0..1 swing animation progress
    swingTarget: null,
    gathering: null, // { node, progress }
    buildMode: false,
    buildChoice: 'campfire',
    lastDamageAt: -99,
    steps: 0,
  };
}

// The spawn clearing sits at the island's centre.
const WORLD_SPAWN_X = WORLD.width / 2;
const WORLD_SPAWN_Y = WORLD.height / 2;

/** Move the player by a normalised direction, sliding around obstacles. */
export function movePlayer(player, world, dx, dy, dt) {
  const len = Math.hypot(dx, dy);
  player.moving = len > 0.01;
  if (!player.moving) return;
  const nx = dx / len;
  const ny = dy / len;
  if (Math.abs(nx) > 0.2) player.facing = nx > 0 ? 1 : -1;
  const speed = PLAYER.speed;
  const nextX = player.x + nx * speed * dt;
  const nextY = player.y + ny * speed * dt;
  if (!blockedAt(world, nextX, player.y, PLAYER.radius * 0.5)) player.x = nextX;
  if (!blockedAt(world, player.x, nextY, PLAYER.radius * 0.5)) player.y = nextY;
  const clamped = clampToWorld(player.x, player.y);
  player.x = clamped.x;
  player.y = clamped.y;
  player.steps += speed * dt;
}

/**
 * Hold-to-gather: while the mouse is held over a nearby node, progress
 * builds; a finished node pays its yields into the inventory.
 * Returns a short event string for the toast line, or null.
 */
export function updateGather(player, world, mouseWorld, holding, dt) {
  const node = nearestNode(world, player.x, player.y, PLAYER.gatherRange + 30);
  const inReach =
    node !== null &&
    holding &&
    mouseWorld !== null &&
    distance(mouseWorld.x, mouseWorld.y, node.x, node.y) < node.radius + 34;
  if (!inReach) {
    player.gathering = null;
    return null;
  }
  if (player.gathering === null || player.gathering.node !== node) {
    player.gathering = { node, progress: 0 };
  }
  player.gathering.progress += dt / node.gatherTime;
  if (player.gathering.progress < 1) return null;
  const yields = hitNode(world, node);
  player.gathering = null;
  if (yields === null) return null;
  for (const [item, count] of Object.entries(yields)) {
    player.inventory[item] = (player.inventory[item] ?? 0) + count;
  }
  const names = Object.entries(yields)
    .map(([item, count]) => `+${count} ${item}`)
    .join(', ');
  const kindName = node.kind === NODE_TREE ? 'tree' : node.kind === NODE_ROCK ? 'rock' : node.kind === NODE_BUSH ? 'berry bush' : 'grass';
  return `Gathered ${names} from the ${kindName}`;
}

/** Swing at the nearest wolf in reach; returns the wolf hit, or null. */
export function attack(player, wolves) {
  if (player.attackCooldown > 0) return null;
  const range = player.hasSpear ? PLAYER.spearRange : PLAYER.attackRange;
  const damage = player.hasSpear ? PLAYER.spearDamage : PLAYER.attackDamage;
  let best = null;
  let bestDist = range + 30;
  for (const wolf of wolves) {
    if (wolf.health <= 0) continue;
    const d = distance(player.x, player.y, wolf.x, wolf.y);
    if (d < bestDist) {
      bestDist = d;
      best = wolf;
    }
  }
  player.attackCooldown = PLAYER.attackCooldown;
  player.swing = 1;
  player.swingTarget = best === null ? null : { x: best.x, y: best.y };
  if (best === null) return null;
  best.health -= damage;
  best.stagger = 0.35;
  best.fleeing = best.health < best.maxHealth * 0.35;
  return best;
}

/** Eat from the inventory; returns a toast string, or null when nothing to eat. */
export function eat(player, item) {
  const cooked = item === 'cookedMeat';
  const key = cooked ? 'meat' : item;
  if ((player.inventory[key] ?? 0) <= 0) return null;
  if (player.hunger >= PLAYER.maxHunger && player.health >= PLAYER.maxHealth) return 'Already full and healthy';
  player.inventory[key] -= 1;
  const food = cooked ? FOOD.cookedMeat : FOOD[item];
  if (!food) return null;
  player.hunger = clamp(player.hunger + food.hunger, 0, PLAYER.maxHunger);
  player.health = clamp(player.health + food.health, 0, PLAYER.maxHealth);
  return cooked ? 'Ate roast meat — warm and filling' : `Ate a ${item} (+${food.hunger} hunger)`;
}

/** Cook raw meat at a lit campfire: one raw meat becomes one roast. */
export function cookAtFire(player, world) {
  const fire = nearestCampfire(world, player.x, player.y, 120);
  if (fire === null) return 'No campfire close by to cook at';
  if ((player.inventory.meat ?? 0) <= 0) return 'No raw meat to cook';
  player.inventory.meat -= 1;
  player.inventory.cookedMeat = (player.inventory.cookedMeat ?? 0) + 1;
  return 'Cooked a roast over the fire';
}

/** What a craft costs, and whether the player can afford it right now. */
export function craftCost(kind) {
  return CRAFT[kind];
}

export function canCraft(player, kind) {
  const cost = CRAFT[kind];
  if (!cost) return false;
  if (kind === 'spear' && player.hasSpear) return false;
  if (kind === 'torch' && player.hasTorch) return false;
  return Object.entries(cost).every(
    ([item, count]) => item === 'label' || item === 'key' || item === 'hint' || (player.inventory[item] ?? 0) >= count,
  );
}

/**
 * Build or craft at the player's feet (campfire/shelter) or into the hands
 * (torch/spear). Returns a toast string.
 */
export function craft(player, world, kind) {
  if (!canCraft(player, kind)) return `Not enough materials for a ${CRAFT[kind]?.label ?? kind}`;
  const cost = CRAFT[kind];
  for (const [item, count] of Object.entries(cost)) {
    if (item === 'label' || item === 'key' || item === 'hint') continue;
    player.inventory[item] -= count;
  }
  if (kind === 'spear') {
    player.hasSpear = true;
    return 'Crafted a spear — longer reach, harder hits';
  }
  if (kind === 'torch') {
    player.hasTorch = true;
    return 'Crafted a torch — the dark is less dark now';
  }
  const angle = player.facing >= 0 ? 0.3 : Math.PI - 0.3;
  const x = player.x + Math.cos(angle) * 74;
  const y = player.y + Math.sin(angle) * 74;
  const structure = placeStructure(world, kind, x, y);
  if (structure === null) return 'No room to build there — step aside';
  return kind === 'campfire' ? 'Built a campfire — its light holds the night back' : 'Built a shelter — rest here to recover';
}

/** Drain hunger and health over time; returns true while starving. */
export function updateVitals(player, world, dt, night) {
  const drain = night ? PLAYER.hungerPerSecondNight : PLAYER.hungerPerSecondDay;
  player.hunger = clamp(player.hunger - drain * dt, 0, PLAYER.maxHunger);
  if (player.hunger <= 0) {
    player.health = clamp(player.health - PLAYER.starveDamagePerSecond * dt, 0, PLAYER.maxHealth);
  }
  // Warmth and rest: a lit campfire heals, a shelter doubles it.
  const fire = nearestCampfire(world, player.x, player.y, PLAYER.fireWarmRadius);
  const shelter = nearestShelter(world, player.x, player.y, 130);
  if (fire !== null) {
    const rate = PLAYER.fireHealPerSecond * (shelter !== null ? 2 : 1);
    player.health = clamp(player.health + rate * dt, 0, PLAYER.maxHealth);
  } else if (shelter !== null) {
    player.health = clamp(player.health + PLAYER.fireHealPerSecond * dt, 0, PLAYER.maxHealth);
  }
  if (player.attackCooldown > 0) player.attackCooldown -= dt;
  if (player.swing > 0) player.swing = Math.max(0, player.swing - dt * 3.2);
  return player.hunger <= 0;
}

export function isDead(player) {
  return player.health <= 0;
}
