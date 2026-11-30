// Emberwild — everything the eye sees: the island, the survivor, the wolves,
// the campfire light, and the HUD. Drawing is split into small functions so
// a screenshot scene and the live game share exactly the same picture.

import { CRAFT, DAY_PHASE, FOOD, PLAYER, VIEW, WOLF, WORLD } from './config.js';
import { clamp, distance } from './random.js';
import { NODE_BUSH, NODE_GRASS, NODE_ROCK, NODE_TREE, daylight, isNight } from './world.js';

const GRASS_DAY = ['#6da34a', '#639a44', '#77ab52', '#5d9440'];
const GRASS_NIGHT_TINT = 'rgba(8, 14, 40, 0.55)';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, fraction, fill, label, text) {
  ctx.fillStyle = 'rgba(10, 14, 10, 0.72)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = fill;
  const inner = Math.max(0, Math.min(1, fraction)) * (w - 4);
  if (inner > 2) {
    roundRect(ctx, x + 2, y + 2, inner, h - 4, 4);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 6);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 8, y + h / 2 + 0.5);
}

/** Draw the grass, pond, flowers and every node in the camera's view. */
export function drawWorld(ctx, world, camera, time) {
  const { x: cx, y: cy } = camera;
  // Grass: one meadow base, then soft translucent patches so the ground
  // reads as uneven meadow, never as a checkerboard.
  ctx.fillStyle = '#67a047';
  ctx.fillRect(cx - 40, cy - 40, VIEW.width + 80, VIEW.height + 80);
  for (let gx = Math.floor(cx / 480) * 480; gx < cx + VIEW.width + 480; gx += 480) {
    for (let gy = Math.floor(cy / 480) * 480; gy < cy + VIEW.height + 480; gy += 480) {
      const pick = Math.abs(Math.sin(gx * 0.37 + gy * 0.73));
      ctx.fillStyle = pick > 0.5 ? 'rgba(255,255,220,0.07)' : 'rgba(20,60,20,0.08)';
      ctx.fillRect(gx - cx, gy - cy, 480, 480);
    }
  }
  // A darker meadow border: the island's edge.
  ctx.strokeStyle = 'rgba(46, 80, 32, 0.9)';
  ctx.lineWidth = 26;
  ctx.strokeRect(13 - cx, 13 - cy, WORLD.width - 26, WORLD.height - 26);

  // Pond: layered ellipses for a shoreline and a glint.
  const pond = world.pond;
  ctx.fillStyle = '#3f7d8c';
  ctx.beginPath();
  ctx.ellipse(pond.x - cx, pond.y - cy, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5aa3b5';
  ctx.beginPath();
  ctx.ellipse(pond.x - cx, pond.y - cy, pond.rx * 0.82, pond.ry * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(pond.x - cx - pond.rx * 0.25, pond.y - cy - pond.ry * 0.3, pond.rx * 0.3, pond.ry * 0.18, -0.4, 0, Math.PI * 2);
  ctx.stroke();

  // Decor: flowers, pebbles, tufts, mushrooms.
  for (const d of world.decor) {
    const sx = d.x - cx;
    const sy = d.y - cy;
    if (sx < -20 || sy < -20 || sx > VIEW.width + 20 || sy > VIEW.height + 20) continue;
    if (d.kind === 'flower') {
      ctx.fillStyle = d.hue > 0.5 ? '#e86a92' : '#f2d06b';
      for (let p = 0; p < 5; p += 1) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * 3.5, sy + Math.sin(a) * 3.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'pebble') {
      ctx.fillStyle = '#8d97a3';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 5, 3.5, d.hue * 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'mushroom') {
      ctx.fillStyle = '#e8e0d0';
      ctx.fillRect(sx - 1.5, sy, 3, 5);
      ctx.fillStyle = '#c65a4a';
      ctx.beginPath();
      ctx.arc(sx, sy, 5, Math.PI, 0);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#4e7d33';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx - 3, sy);
      ctx.lineTo(sx - 4, sy - 6);
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - 7);
      ctx.moveTo(sx + 3, sy);
      ctx.lineTo(sx + 4, sy - 6);
      ctx.stroke();
    }
  }

  // Structures first (under the trees): campfires and shelters.
  for (const s of world.structures) drawStructure(ctx, s, cx, cy, time);
  // Then the gatherable nodes, each with its own little drawing.
  for (const node of world.nodes) {
    if (node.hitsLeft <= 0) continue;
    const sx = node.x - cx;
    const sy = node.y - cy;
    if (sx < -60 || sy < -60 || sx > VIEW.width + 60 || sy > VIEW.height + 60) continue;
    if (node.kind === NODE_TREE) drawTree(ctx, node, sx, sy, time);
    else if (node.kind === NODE_ROCK) drawRock(ctx, node, sx, sy);
    else if (node.kind === NODE_BUSH) drawBush(ctx, node, sx, sy);
    else drawGrassNode(ctx, node, sx, sy);
  }
}

function drawTree(ctx, node, sx, sy, time) {
  const sway = Math.sin(time * 0.9 + node.sway) * 2;
  const worn = 1 - node.hitsLeft / node.maxHits;
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(sx - 4, sy - 6, 8, 22);
  const greens = ['#2f6b2f', '#357a35', '#2a5e2a'];
  const base = greens[Math.abs(Math.floor(node.tint)) % greens.length];
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.moveTo(sx + sway - 20, sy - 4);
  ctx.lineTo(sx + sway, sy - 44);
  ctx.lineTo(sx + sway + 20, sy - 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3f8a3f';
  ctx.beginPath();
  ctx.moveTo(sx + sway - 14, sy - 18);
  ctx.lineTo(sx + sway, sy - 56);
  ctx.lineTo(sx + sway + 14, sy - 18);
  ctx.closePath();
  ctx.fill();
  if (worn > 0) {
    // Chop marks show the tree is being worked on.
    ctx.strokeStyle = '#e8d8b0';
    ctx.lineWidth = 2;
    for (let i = 0; i < Math.round(worn * 3); i += 1) {
      ctx.beginPath();
      ctx.moveTo(sx - 5 + i * 3, sy + 2 + i * 2);
      ctx.lineTo(sx + 1 + i * 3, sy + 8 + i * 2);
      ctx.stroke();
    }
  }
}

function drawRock(ctx, node, sx, sy) {
  ctx.fillStyle = '#7d838d';
  ctx.beginPath();
  ctx.moveTo(sx - 20, sy + 10);
  ctx.lineTo(sx - 14, sy - 14);
  ctx.lineTo(sx + 4, sy - 20);
  ctx.lineTo(sx + 20, sy - 6);
  ctx.lineTo(sx + 18, sy + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#9aa1ab';
  ctx.beginPath();
  ctx.moveTo(sx - 12, sy - 12);
  ctx.lineTo(sx + 2, sy - 17);
  ctx.lineTo(sx + 12, sy - 6);
  ctx.lineTo(sx - 4, sy - 2);
  ctx.closePath();
  ctx.fill();
  // Sparkle: this rock still has stone worth taking.
  ctx.fillStyle = '#dfe6ee';
  ctx.beginPath();
  ctx.arc(sx + 6, sy - 8, 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawBush(ctx, node, sx, sy) {
  ctx.fillStyle = '#2c6b2c';
  ctx.beginPath();
  ctx.arc(sx - 9, sy, 10, 0, Math.PI * 2);
  ctx.arc(sx + 9, sy, 10, 0, Math.PI * 2);
  ctx.arc(sx, sy - 7, 11, 0, Math.PI * 2);
  ctx.fill();
  // Berries: bright dots the player learns to look for.
  ctx.fillStyle = '#d63a4f';
  const berrySpots = [[-8, -4], [6, -8], [10, 2], [-2, 4]];
  for (const [bx, by] of berrySpots) {
    ctx.beginPath();
    ctx.arc(sx + bx, sy + by, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.arc(sx - 8, sy - 5, 1.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawGrassNode(ctx, node, sx, sy) {
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(sx + i * 4, sy + 6);
    ctx.quadraticCurveTo(sx + i * 4 + 2, sy - 6, sx + i * 5, sy - 12);
    ctx.stroke();
  }
}

function drawStructure(ctx, s, cx, cy, time) {
  const sx = s.x - cx;
  const sy = s.y - cy;
  if (sx < -80 || sy < -80 || sx > VIEW.width + 80 || sy > VIEW.height + 80) return;
  if (s.kind === 'campfire') {
    // Stone ring.
    ctx.fillStyle = '#8d9299';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * 16, sy + Math.sin(a) * 10, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Logs and a flickering flame.
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx - 10, sy + 4);
    ctx.lineTo(sx + 10, sy - 2);
    ctx.moveTo(sx + 10, sy + 4);
    ctx.lineTo(sx - 10, sy - 2);
    ctx.stroke();
    const flicker = Math.sin(time * 9 + s.x) * 2.5 + Math.sin(time * 13.7) * 2;
    ctx.fillStyle = '#f08c1e';
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy + 2);
    ctx.quadraticCurveTo(sx - 8, sy - 20 - flicker, sx, sy - 28 - flicker);
    ctx.quadraticCurveTo(sx + 8, sy - 20 - flicker, sx + 12, sy + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy + 2);
    ctx.quadraticCurveTo(sx - 4, sy - 11, sx, sy - 17 - flicker * 0.5);
    ctx.quadraticCurveTo(sx + 4, sy - 11, sx + 6, sy + 2);
    ctx.closePath();
    ctx.fill();
  } else {
    // Shelter: a lean-to of poles and thatch.
    ctx.strokeStyle = '#7a5a35';
    ctx.lineWidth = 4;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 12, sy + 14);
      ctx.lineTo(sx + i * 9, sy - 18);
      ctx.stroke();
    }
    ctx.fillStyle = '#a8842f';
    ctx.beginPath();
    ctx.moveTo(sx - 30, sy - 16);
    ctx.lineTo(sx + 30, sy - 16);
    ctx.lineTo(sx + 22, sy + 12);
    ctx.lineTo(sx - 22, sy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(sx - 14, sy - 4, 28, 18);
  }
}

/** The survivor: a hooded traveller with a satchel, drawn facing left/right. */
export function drawPlayer(ctx, player, camera, time) {
  const sx = player.x - camera.x;
  const sy = player.y - camera.y;
  const bob = player.moving ? Math.sin(time * 11) * 2 : Math.sin(time * 2) * 0.8;
  const f = player.facing;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 14, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.strokeStyle = '#3a2f28';
  ctx.lineWidth = 5;
  const step = player.moving ? Math.sin(time * 11) * 5 : 0;
  ctx.beginPath();
  ctx.moveTo(sx - 4, sy + 2);
  ctx.lineTo(sx - 4 + step, sy + 14);
  ctx.moveTo(sx + 4, sy + 2);
  ctx.lineTo(sx + 4 - step, sy + 14);
  ctx.stroke();
  // Cloak body.
  ctx.fillStyle = '#7a5a35';
  ctx.beginPath();
  ctx.moveTo(sx - 10, sy + 12);
  ctx.quadraticCurveTo(sx - 12, sy - 6, sx - 6, sy - 10);
  ctx.lineTo(sx + 6, sy - 10);
  ctx.quadraticCurveTo(sx + 12, sy - 6, sx + 10, sy + 12);
  ctx.closePath();
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#8a6a42';
  ctx.beginPath();
  ctx.arc(sx, sy - 14, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(sx + f * 3, sy - 13, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath();
  ctx.arc(sx + f * 5, sy - 14, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // Spear or torch in hand.
  if (player.hasSpear) {
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx + f * 10, sy + 12);
    ctx.lineTo(sx + f * 16, sy - 26);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.moveTo(sx + f * 16, sy - 26);
    ctx.lineTo(sx + f * 12, sy - 16);
    ctx.lineTo(sx + f * 20, sy - 16);
    ctx.closePath();
    ctx.fill();
  } else if (player.hasTorch) {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx + f * 10, sy + 6);
    ctx.lineTo(sx + f * 14, sy - 12);
    ctx.stroke();
    ctx.fillStyle = '#ffb13e';
    ctx.beginPath();
    ctx.arc(sx + f * 14, sy - 14, 4 + Math.sin(time * 9) * 1, 0, Math.PI * 2);
    ctx.fill();
  }
  // Swing arc while attacking.
  if (player.swing > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const start = -0.6 + (1 - player.swing) * 1.6;
    ctx.arc(sx, sy, 44, f > 0 ? start : Math.PI - start - 1.2, f > 0 ? start + 1.2 : Math.PI - start);
    ctx.stroke();
  }
  // Gathering progress ring over the node being worked.
  if (player.gathering !== null) {
    const node = player.gathering.node;
    const nx = node.x - camera.x;
    const ny = node.y - camera.y;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(nx, ny, node.radius + 10, -Math.PI / 2, -Math.PI / 2 + player.gathering.progress * Math.PI * 2);
    ctx.stroke();
  }
  // Recently hurt: a red flash ring.
  const sinceHurt = time - (player.lastDamageAt ?? -99);
  if (sinceHurt < 0.35) {
    ctx.strokeStyle = `rgba(214, 58, 79, ${0.8 * (1 - sinceHurt / 0.35)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
  void bob;
}

/** A wolf: grey body, darker back, red eyes at night, tail and snarl. */
export function drawWolf(ctx, wolf, camera, time) {
  const sx = wolf.x - camera.x;
  const sy = wolf.y - camera.y;
  const run = Math.sin(time * 12 + wolf.id) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 12, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail.
  ctx.strokeStyle = '#5d636e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(sx - 14, sy - 2);
  ctx.quadraticCurveTo(sx - 24, sy - 6 + run, sx - 22, sy - 14);
  ctx.stroke();
  // Body and head.
  ctx.fillStyle = '#6e7683';
  ctx.beginPath();
  ctx.ellipse(sx, sy, 17, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#565e6a';
  ctx.beginPath();
  ctx.ellipse(sx, sy - 5, 14, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  const facing = wolf.x < 0 ? -1 : 1;
  const hx = sx + 14;
  ctx.fillStyle = '#6e7683';
  ctx.beginPath();
  ctx.arc(hx, sy - 6, 8, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.fillStyle = '#565e6a';
  ctx.beginPath();
  ctx.moveTo(hx - 5, sy - 12);
  ctx.lineTo(hx - 3, sy - 20);
  ctx.lineTo(hx + 1, sy - 12);
  ctx.closePath();
  ctx.fill();
  // Snout.
  ctx.fillStyle = '#8d959f';
  ctx.beginPath();
  ctx.ellipse(hx + 6, sy - 4, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Eyes: red glint, brighter when snarling.
  ctx.fillStyle = wolf.snarl > 0 ? '#ff3b30' : '#ffb13e';
  ctx.beginPath();
  ctx.arc(hx + 2, sy - 8, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // Health bar over a hurt wolf.
  if (wolf.health < wolf.maxHealth) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(sx - 16, sy - 26, 32, 5);
    ctx.fillStyle = '#d63a4f';
    ctx.fillRect(sx - 15, sy - 25, 30 * (wolf.health / wolf.maxHealth), 3);
  }
  void facing;
  void WOLF;
}

/** Night darkness with warm pools of light around fires and the torch. */
export function drawLighting(ctx, world, player, camera) {
  const light = daylight(world);
  if (light > 0.92) return;
  const darkness = clamp(0.62 - light * 0.55, 0.08, 0.62);
  ctx.save();
  ctx.fillStyle = `rgba(6, 10, 30, ${darkness})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Cut modest holes of sight where fires burn, so the flame itself shows.
  ctx.globalCompositeOperation = 'destination-out';
  const cutHole = (x, y, radius, strength) => {
    const gradient = ctx.createRadialGradient(x, y, 8, x, y, radius);
    gradient.addColorStop(0, `rgba(0,0,0,${strength})`);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const s of world.structures) {
    if (s.kind !== 'campfire' || !s.lit) continue;
    cutHole(s.x - camera.x, s.y - camera.y, 150, 0.95);
  }
  if (player.hasTorch) {
    cutHole(player.x - camera.x, player.y - camera.y, 110, 0.9);
  }
  cutHole(player.x - camera.x, player.y - camera.y, 80, 0.55);
  // Warm firelight on top: an orange glow that reads as flame, not a hole.
  ctx.globalCompositeOperation = 'lighter';
  const warmGlow = (x, y, radius, alpha) => {
    const gradient = ctx.createRadialGradient(x, y, 6, x, y, radius);
    gradient.addColorStop(0, `rgba(255, 150, 50, ${alpha})`);
    gradient.addColorStop(0.5, `rgba(255, 110, 30, ${alpha * 0.45})`);
    gradient.addColorStop(1, 'rgba(255, 110, 30, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const s of world.structures) {
    if (s.kind !== 'campfire' || !s.lit) continue;
    warmGlow(s.x - camera.x, s.y - camera.y, 170, 0.34);
  }
  if (player.hasTorch) {
    warmGlow(player.x - camera.x, player.y - camera.y, 120, 0.28);
  }
  ctx.restore();
}

/** The HUD: vitals, day and time, inventory, build menu and toasts. */
export function drawHud(ctx, game) {
  const { player, world, toasts } = game;
  const night = isNight(world);
  // Top-left vitals.
  bar(ctx, 16, 16, 250, 22, player.health / PLAYER.maxHealth, '#d63a4f', '♥ Health', `${Math.ceil(player.health)}`);
  bar(ctx, 16, 44, 250, 22, player.hunger / PLAYER.maxHunger, '#e8963c', '🍖 Hunger', `${Math.ceil(player.hunger)}`);
  // Top-right: day and the sun/moon arc.
  ctx.fillStyle = 'rgba(10, 14, 10, 0.72)';
  roundRect(ctx, VIEW.width - 236, 16, 220, 50, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`Day ${world.day} of ${WORLD.daysToWin}`, VIEW.width - 222, 32);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = night ? '#9db4e8' : '#ffd23e';
  const phase = world.timeOfDay < DAY_PHASE.dawnEnd ? 'Dawn' : world.timeOfDay < DAY_PHASE.duskStart ? 'Day' : world.timeOfDay < DAY_PHASE.nightStart ? 'Dusk' : 'Night';
  ctx.fillText(night ? `☾ ${phase} — wolves hunt` : `☀ ${phase}`, VIEW.width - 222, 53);
  // Sun/moon dial.
  const angle = world.timeOfDay * Math.PI * 2 - Math.PI / 2;
  const dialX = VIEW.width - 36;
  const dialY = 41;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(dialX, dialY, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = night ? '#cdd8f5' : '#ffd23e';
  ctx.beginPath();
  ctx.arc(dialX + Math.cos(angle) * 13, dialY + Math.sin(angle) * 13, 5, 0, Math.PI * 2);
  ctx.fill();

  // Objective line under the vitals.
  ctx.fillStyle = 'rgba(10, 14, 10, 0.6)';
  roundRect(ctx, 16, 74, 430, 26, 6);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  const objective =
    world.day >= WORLD.daysToWin && !night
      ? 'Survive this last day — dawn is coming'
      : player.inventory.wood < 5
        ? 'Gather wood & stone — build a campfire before dark'
        : 'Build a campfire (B), eat when hungry (Q), survive the night';
  ctx.fillText(`➤ ${objective}`, 26, 87);

  // Bottom inventory bar.
  const items = [
    ['wood', '🪵 Wood'],
    ['stone', '🪨 Stone'],
    ['berry', '🫐 Berry'],
    ['meat', '🥩 Meat'],
    ['cookedMeat', '🍖 Roast'],
    ['fibre', '🌿 Fibre'],
  ];
  const barWidth = 46 + items.length * 96;
  const barX = (VIEW.width - barWidth) / 2;
  const barY = VIEW.height - 52;
  ctx.fillStyle = 'rgba(10, 14, 10, 0.72)';
  roundRect(ctx, barX, barY, barWidth, 40, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'left';
  items.forEach(([key, label], i) => {
    const count = player.inventory[key] ?? 0;
    ctx.fillStyle = count > 0 ? '#fff' : 'rgba(255,255,255,0.45)';
    ctx.fillText(`${label} ${count}`, barX + 14 + i * 96, barY + 20);
  });
  ctx.fillStyle = player.hasSpear ? '#ffd23e' : 'rgba(255,255,255,0.45)';
  ctx.fillText(player.hasSpear ? '🔱 Spear' : '○ Spear', barX + 14 + items.length * 96, barY + 20);

  // Build menu.
  if (player.buildMode) {
    const menuW = 460;
    const menuH = 30 + Object.keys(CRAFT).length * 34;
    const menuX = (VIEW.width - menuW) / 2;
    const menuY = VIEW.height - 52 - menuH - 12;
    ctx.fillStyle = 'rgba(10, 14, 10, 0.88)';
    roundRect(ctx, menuX, menuY, menuW, menuH, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('Build & Craft  (B to close)', menuX + 16, menuY + 20);
    ctx.font = '13px sans-serif';
    Object.entries(CRAFT).forEach(([kind, cost], i) => {
      const y = menuY + 44 + i * 34;
      const affordable =
        Object.entries(cost).every(
          ([item, count]) => item === 'label' || item === 'key' || item === 'hint' || (player.inventory[item] ?? 0) >= count,
        ) && !(kind === 'spear' && player.hasSpear) && !(kind === 'torch' && player.hasTorch);
      const needs = Object.entries(cost)
        .filter(([item]) => item !== 'label' && item !== 'key' && item !== 'hint')
        .map(([item, count]) => `${count} ${item}`)
        .join(' + ');
      ctx.fillStyle = affordable ? '#fff' : 'rgba(255,255,255,0.45)';
      ctx.fillText(`[${cost.key}] ${cost.label} — ${needs}`, menuX + 16, y);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText(cost.hint, menuX + 250, y);
    });
  }
  // Controls hint: under the day panel, top-right, clear of the inventory.
  if (!player.buildMode) {
    ctx.fillStyle = 'rgba(10, 14, 10, 0.6)';
    roundRect(ctx, VIEW.width - 396, 74, 380, 26, 6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('WASD move · Click gather / fight · B build · Q eat · M mute', VIEW.width - 26, 87);
    ctx.textAlign = 'left';
  }

  // Toasts, newest on top, fading out.
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  toasts.forEach((toast, i) => {
    const age = toast.age ?? 0;
    const alpha = clamp(1.2 - age / 4, 0, 1);
    if (alpha <= 0) return;
    ctx.fillStyle = `rgba(10, 14, 10, ${0.72 * alpha})`;
    const width = ctx.measureText(toast.text).width + 24;
    roundRect(ctx, (VIEW.width - width) / 2, 108 + i * 30, width, 24, 6);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillText(toast.text, VIEW.width / 2, 120 + i * 30);
  });
  ctx.textAlign = 'left';
}

/** Full-screen overlays: title, game over, victory, and pause. */
export function drawOverlay(ctx, screen, game) {
  if (screen === 'play') return;
  ctx.fillStyle = 'rgba(6, 10, 20, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  if (screen === 'title') {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('EMBERWILD', VIEW.width / 2, 190);
    ctx.fillStyle = '#fff';
    ctx.font = '22px sans-serif';
    ctx.fillText('Survive five days on a wild island. Gather by day,', VIEW.width / 2, 250);
    ctx.fillText('build by dusk — and do not let the wolves find you at night.', VIEW.width / 2, 282);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#cdd8f5';
    ctx.fillText('WASD / arrows — move      Mouse — gather & fight', VIEW.width / 2, 350);
    ctx.fillText('B — build campfire, shelter, torch, spear      Q — eat      C — cook at fire', VIEW.width / 2, 378);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Click or press Enter to begin', VIEW.width / 2, 450);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '13px sans-serif';
    ctx.fillText('An original game — its own island, its own names, its own wolves.', VIEW.width / 2, 500);
  } else if (screen === 'over') {
    ctx.fillStyle = '#d63a4f';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText('THE WILD CLAIMS YOU', VIEW.width / 2, 240);
    ctx.fillStyle = '#fff';
    ctx.font = '20px sans-serif';
    ctx.fillText(`You survived ${game.world.day - 1} day${game.world.day - 1 === 1 ? '' : 's'} on Emberwild.`, VIEW.width / 2, 300);
    ctx.fillText(`Wood ${game.player.inventory.wood} · Stone ${game.player.inventory.stone} · Wolves driven off ${game.wolvesDrivenOff}`, VIEW.width / 2, 334);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Press R to try again', VIEW.width / 2, 400);
  } else if (screen === 'win') {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText('FIVE DAWNS — YOU ENDURED', VIEW.width / 2, 240);
    ctx.fillStyle = '#fff';
    ctx.font = '20px sans-serif';
    ctx.fillText('The island is yours now: fire lit, shelter raised, wolves kept at bay.', VIEW.width / 2, 300);
    ctx.fillText(`Wolves driven off ${game.wolvesDrivenOff} · Campfires ${game.world.structures.filter((s) => s.kind === 'campfire').length} · Shelters ${game.world.structures.filter((s) => s.kind === 'shelter').length}`, VIEW.width / 2, 334);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Press R to play again', VIEW.width / 2, 400);
  } else if (screen === 'pause') {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, 300);
    ctx.font = '18px sans-serif';
    ctx.fillText('Press P to carry on', VIEW.width / 2, 350);
  }
  ctx.textAlign = 'left';
}

export { FOOD };
