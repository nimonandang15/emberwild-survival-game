// Emberwild — the game loop: title, play, pause, game over and victory.
// It owns the clock, the day/night rhythm, the wolf packs and the toasts,
// and hands every pixel to render.js. Open with ?shot=day|night|craft|dawn
// to stage a screenshot scene instead of the title screen.

import { WORLD } from './config.js';
import { createAudio, sounds } from './audio.js';
import { collectDrops, createWolf, pruneWolves, spawnNightPack, updateWolf } from './enemies.js';
import { createInput, endFrame, moveVector, wasClicked, wasPressed } from './input.js';
import { attack, cookAtFire, craft, createPlayer, eat, isDead, movePlayer, updateGather, updateVitals } from './player.js';
import { mulberry32 } from './random.js';
import { drawHud, drawLighting, drawOverlay, drawPlayer, drawWolf, drawWorld } from './render.js';
import { stageShot } from './shots.js';
import { advanceTime, createWorld, daylight, isNight } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot') || '';

const audio = createAudio();
const input = createInput(canvas);
const rng = mulberry32(WORLD.seed + 7);

// A staged screenshot scene, or a fresh game at the title screen.
let game;
if (shotName !== '') {
  game = stageShot(shotName);
} else {
  game = newGame();
}
let camera = { x: 0, y: 0 };
let wasNight = isNight(game.world);
let lastTime = performance.now();

function newGame() {
  const world = createWorld(WORLD.seed);
  const player = createPlayer(world);
  return {
    world,
    player,
    wolves: [],
    toasts: [],
    screen: 'title',
    wolvesDrivenOff: 0,
    time: 0,
  };
}

function toast(text) {
  game.toasts.unshift({ text, age: 0 });
  if (game.toasts.length > 3) game.toasts.length = 3;
}

function updateCamera(dt) {
  const targetX = game.player.x - canvas.width / 2;
  const targetY = game.player.y - canvas.height / 2;
  const k = 1 - Math.pow(0.001, dt);
  camera.x += (targetX - camera.x) * k;
  camera.y += (targetY - camera.y) * k;
  camera.x = Math.max(-40, Math.min(WORLD.width - canvas.width + 40, camera.x));
  camera.y = Math.max(-40, Math.min(WORLD.height - canvas.height + 40, camera.y));
}

/** One frame of the live game; staged shots render but never advance. */
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  game.time += dt;

  if (shotName === '') {
    update(dt);
  } else {
    // A staged scene still breathes: the fire flickers, the wolves snarl.
    game.time += 0;
    updateCamera(0.016);
  }
  render();
  requestAnimationFrame(frame);
}

function update(dt) {
  for (const toastItem of game.toasts) toastItem.age += dt;
  game.toasts = game.toasts.filter((t) => t.age < 5);

  if (game.screen === 'title') {
    audio.unlock();
    if (wasClicked(input) || wasPressed(input, 'enter') || wasPressed(input, ' ')) {
      audio.unlock();
      game.screen = 'play';
      toast('Day 1 — gather wood and stone before dark');
      sounds.dawn(audio);
    }
    endFrame(input);
    return;
  }
  if (game.screen === 'pause') {
    if (wasPressed(input, 'p') || wasPressed(input, 'escape')) game.screen = 'play';
    endFrame(input);
    return;
  }
  if (game.screen === 'over' || game.screen === 'win') {
    if (wasPressed(input, 'r')) {
      game = newGame();
      camera = { x: 0, y: 0 };
      wasNight = false;
    }
    endFrame(input);
    return;
  }

  // --- playing ---
  audio.unlock();
  const { player, world } = game;
  const night = isNight(world);

  // Dusk howl: the pack arrives with the dark.
  if (night && !wasNight) {
    spawnNightPack(world, game.wolves, world.day, rng);
    toast('Night falls — the wolves are hunting');
    sounds.howl(audio);
  }
  wasNight = night;

  // Movement and gathering.
  const { dx, dy } = moveVector(input);
  movePlayer(player, world, dx, dy, dt);
  const mouseWorld = {
    x: input.mouse.x + camera.x,
    y: input.mouse.y + camera.y,
  };
  const gatherEvent = updateGather(player, world, mouseWorld, input.mouse.down, dt);
  if (gatherEvent !== null) {
    toast(gatherEvent);
    sounds.chop(audio);
  }

  // Click: fight when a wolf is near, gather otherwise (handled above).
  if (wasClicked(input)) {
    const hit = attack(player, game.wolves);
    if (hit !== null) {
      sounds.swing(audio);
      if (hit.health <= 0) {
        game.wolvesDrivenOff += 1;
        sounds.wolfDown(audio);
      }
    }
  }
  const dropEvent = collectDrops(game.wolves, player);
  if (dropEvent !== null) {
    toast(dropEvent);
    sounds.pickup(audio);
  }

  // Wolves step, bite, and are pruned when they flee away.
  for (const wolf of game.wolves) {
    const bite = updateWolf(wolf, player, world, dt, night);
    if (bite !== null) {
      player.health = Math.max(0, player.health - bite.damage);
      player.lastDamageAt = game.time;
      toast(`A wolf bites you — ${bite.damage} health lost`);
      sounds.hurt(audio);
    }
  }
  game.wolves = pruneWolves(game.wolves, player);

  // Build menu and crafting keys.
  if (wasPressed(input, 'b')) {
    player.buildMode = !player.buildMode;
  }
  if (player.buildMode) {
    for (const [kind, key] of [['campfire', '1'], ['shelter', '2'], ['torch', '3'], ['spear', '4']]) {
      if (wasPressed(input, key)) {
        const result = craft(player, world, kind);
        toast(result);
        sounds.craft(audio);
        if (kind === 'campfire' || kind === 'shelter') player.buildMode = false;
      }
    }
  }
  if (wasPressed(input, 'q')) {
    const result = eat(player, player.inventory.meat > 0 && player.hunger < 40 ? 'meat' : 'berry');
    if (result !== null) {
      toast(result);
      sounds.eat(audio);
    }
  }
  if (wasPressed(input, 'c')) {
    const result = cookAtFire(player, world);
    toast(result);
    if (result.startsWith('Cooked')) sounds.craft(audio);
  }
  if (wasPressed(input, 'm')) {
    const enabled = audio.toggle();
    toast(enabled ? 'Sound on' : 'Sound off');
  }
  if (wasPressed(input, 'p') || wasPressed(input, 'escape')) {
    game.screen = 'pause';
  }

  // Hunger, starvation, warmth — and the clock.
  updateVitals(player, world, dt, night);
  const dawnBroke = advanceTime(world, dt);
  if (dawnBroke) {
    if (world.day > WORLD.daysToWin) {
      game.screen = 'win';
      sounds.win(audio);
    } else {
      toast(`Dawn of day ${world.day} — you survived the night`);
      sounds.dawn(audio);
    }
  }
  if (isDead(player)) {
    game.screen = 'over';
    sounds.lose(audio);
  }

  updateCamera(dt);
  endFrame(input);
}

function render() {
  const { world, player } = game;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawWorld(ctx, world, camera, game.time);
  for (const wolf of game.wolves) {
    if (wolf.health > 0) drawWolf(ctx, wolf, camera, game.time);
  }
  drawPlayer(ctx, player, camera, game.time);
  drawLighting(ctx, world, player, camera);
  if (game.screen === 'play' || game.screen === 'pause') drawHud(ctx, game);
  drawOverlay(ctx, game.screen, game);
  // A faint vignette so the frame reads as one picture.
  const vignette = ctx.createRadialGradient(
    canvas.width / 2, canvas.height / 2, canvas.height * 0.45,
    canvas.width / 2, canvas.height / 2, canvas.height * 0.85,
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  void daylight;
}

requestAnimationFrame(frame);
