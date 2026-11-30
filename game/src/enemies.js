// Emberwild — the night's threat: grey wolves that hunt at dusk, circle
// the campfire's light, and run for the treeline at dawn. A wolf that is
// hurt badly enough breaks off and flees; a slain wolf leaves meat behind.

import { WOLF, WORLD } from './config.js';
import { clamp, distance, floatBetween } from './random.js';
import { blockedAt, clampToWorld, isNight, nearestCampfire } from './world.js';

let nextId = 1;

export function createWolf(x, y) {
  return {
    id: nextId,
    x,
    y,
    health: WOLF.maxHealth,
    maxHealth: WOLF.maxHealth,
    attackCooldown: 0,
    stagger: 0,
    fleeing: false,
    // Wolves circle a little before they commit, so the player sees them coming.
    circlePhase: floatBetween(Math.random, 0, Math.PI * 2),
    snarl: 0,
  };
}

/**
 * Spawn the night's pack at the world's edges, up to the night's cap.
 * `day` grows the pack; `rng` keeps the spawn deterministic per seed.
 */
export function spawnNightPack(world, wolves, day, rng) {
  const cap = Math.min(WOLF.basePack + Math.floor((day - 1) / 2), 6);
  const living = wolves.filter((w) => w.health > 0).length;
  const want = cap - living;
  for (let i = 0; i < want; i += 1) {
    const edge = Math.floor(rng() * 4);
    let x;
    let y;
    if (edge === 0) { x = rng() * WORLD.width; y = 60; }
    else if (edge === 1) { x = rng() * WORLD.width; y = WORLD.height - 60; }
    else if (edge === 2) { x = 60; y = rng() * WORLD.height; }
    else { x = WORLD.width - 60; y = rng() * WORLD.height; }
    // Spawn a little way from the player so the threat arrives, not ambushes.
    const px = WORLD.width / 2;
    const py = WORLD.height / 2;
    if (distance(x, y, px, py) < 500) {
      x = clamp(x + 500, 60, WORLD.width - 60);
    }
    wolves.push(createWolf(x, y));
  }
  return want;
}

/**
 * One wolf's step: chase the player, keep out of the campfire's light,
 * bite when close, flee when hurt or when dawn breaks.
 * Returns 'bite' with damage when the wolf lands a bite, else null.
 */
export function updateWolf(wolf, player, world, dt, night) {
  if (wolf.health <= 0) return null;
  if (wolf.stagger > 0) wolf.stagger -= dt;
  if (wolf.attackCooldown > 0) wolf.attackCooldown -= dt;
  if (wolf.snarl > 0) wolf.snarl -= dt;

  const d = distance(wolf.x, wolf.y, player.x, player.y);
  const fire = nearestCampfire(world, wolf.x, wolf.y, WOLF.fireFearRadius);

  // Dawn breaks the hunt: every wolf runs for the nearest edge.
  if (!night) {
    wolf.fleeing = true;
  }
  // A lit campfire holds the pack at bay unless the wolf is already close.
  const feared = fire !== null && d > 90;

  let tx;
  let ty;
  let speed;
  if (wolf.fleeing) {
    // Run away from the player, toward the closest edge.
    const awayX = wolf.x - player.x;
    const awayY = wolf.y - player.y;
    const len = Math.hypot(awayX, awayY) || 1;
    tx = wolf.x + (awayX / len) * 200;
    ty = wolf.y + (awayY / len) * 200;
    speed = WOLF.fleeSpeed;
  } else if (feared) {
    // Circle the firelight, snarling, waiting for an opening.
    wolf.circlePhase += dt * 1.4;
    wolf.snarl = 0.4;
    const fx = fire.x;
    const fy = fire.y;
    const angle = Math.atan2(wolf.y - fy, wolf.x - fx) + dt * 0.5;
    tx = fx + Math.cos(angle) * (WOLF.fireFearRadius + 12);
    ty = fy + Math.sin(angle) * (WOLF.fireFearRadius + 12);
    speed = WOLF.speedNight * 0.55;
  } else {
    tx = player.x;
    ty = player.y;
    speed = night ? WOLF.speedNight : WOLF.speedDay;
  }

  if (wolf.stagger <= 0) {
    const dx = tx - wolf.x;
    const dy = ty - wolf.y;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      const stepX = wolf.x + (dx / len) * speed * dt;
      const stepY = wolf.y + (dy / len) * speed * dt;
      if (!blockedAt(world, stepX, wolf.y, WOLF.radius * 0.5)) wolf.x = stepX;
      if (!blockedAt(world, wolf.x, stepY, WOLF.radius * 0.5)) wolf.y = stepY;
      const clamped = clampToWorld(wolf.x, wolf.y);
      wolf.x = clamped.x;
      wolf.y = clamped.y;
    }
  }

  // Bite when close enough and the cooldown has run out.
  if (!wolf.fleeing && d < WOLF.attackRange && wolf.attackCooldown <= 0 && wolf.stagger <= 0) {
    wolf.attackCooldown = WOLF.attackCooldown;
    wolf.snarl = 0.5;
    return { type: 'bite', damage: WOLF.damage, wolf };
  }
  return null;
}

/** Drop the dead wolves' meat into the player's pack (or the ground pile). */
export function collectDrops(wolves, player) {
  let meat = 0;
  for (const wolf of wolves) {
    if (wolf.health <= 0 && !wolf.looted) {
      wolf.looted = true;
      meat += 2;
    }
  }
  if (meat > 0) {
    player.inventory.meat = (player.inventory.meat ?? 0) + meat;
    return `The wolf falls — +${meat} raw meat`;
  }
  return null;
}

/** Remove wolves that fled off the map or were slain a while ago. */
export function pruneWolves(wolves, player) {
  return wolves.filter((w) => {
    if (w.health <= 0) return !w.looted;
    if (w.fleeing && distance(w.x, w.y, player.x, player.y) > 900) return false;
    return true;
  });
}

export { clamp, isNight };
