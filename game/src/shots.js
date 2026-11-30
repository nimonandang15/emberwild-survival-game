// Emberwild — the staged scenes behind ?shot=day|night|craft|dawn.
// Each scene sets the real game state (player, inventory, structures, wolves,
// time of day) and lets the live render draw it, so a screenshot is a true
// frame of the game itself, the same every time it is taken.

import { WORLD } from './config.js';
import { createWolf } from './enemies.js';
import { createPlayer } from './player.js';
import { createWorld, placeStructure } from './world.js';

function baseGame(overrides = {}) {
  const world = createWorld(WORLD.seed);
  const player = createPlayer(world);
  const game = {
    world,
    player,
    wolves: [],
    toasts: [],
    screen: 'play',
    wolvesDrivenOff: 0,
    time: 0,
    ...overrides,
  };
  return game;
}

/** Put the player somewhere photogenic: near trees, rocks and a berry bush. */
function moveNearResources(game) {
  const { world, player } = game;
  const tree = world.nodes.find((n) => n.kind === 'tree' && n.x > 900 && n.x < 1500 && n.y > 700 && n.y < 1200);
  if (tree) {
    player.x = tree.x - 70;
    player.y = tree.y + 60;
  }
  return game;
}

function give(game, items) {
  for (const [item, count] of Object.entries(items)) {
    game.player.inventory[item] = (game.player.inventory[item] ?? 0) + count;
  }
  return game;
}

function addWolfNear(game, dx, dy, health = 70) {
  const wolf = createWolf(game.player.x + dx, game.player.y + dy);
  wolf.health = health;
  wolf.snarl = 0.5;
  game.wolves.push(wolf);
  return wolf;
}

/**
 * Stage a named scene and return the game to render.
 * day: midday, gathering a tree with a half-full pack.
 * night: deep night at a lit campfire, wolves closing in.
 * craft: dusk with the build menu open, shelter and fire already raised.
 * dawn: first light of the final morning, pack full, wolves fleeing.
 */
export function stageShot(name) {
  if (name === 'night') {
    const game = baseGame();
    game.world.timeOfDay = 0.78;
    game.world.day = 2;
    moveNearResources(game);
    give(game, { wood: 12, stone: 6, berry: 4, meat: 2, fibre: 3 });
    game.player.health = 82;
    game.player.hunger = 64;
    const fire = placeStructure(game.world, 'campfire', game.player.x + 120, game.player.y + 40);
    void fire;
    addWolfNear(game, -190, -70);
    addWolfNear(game, -150, 90, 46);
    addWolfNear(game, 230, -120);
    game.player.gathering = null;
    game.toasts = [{ text: 'Night falls — the wolves are hunting', age: 0.5 }];
    return game;
  }
  if (name === 'craft') {
    const game = baseGame();
    game.world.timeOfDay = 0.6;
    game.world.day = 3;
    moveNearResources(game);
    give(game, { wood: 14, stone: 9, berry: 6, meat: 1, fibre: 8 });
    game.player.health = 94;
    game.player.hunger = 78;
    game.player.hasSpear = true;
    placeStructure(game.world, 'campfire', game.player.x + 130, game.player.y - 30);
    placeStructure(game.world, 'shelter', game.player.x - 150, game.player.y + 70);
    game.player.buildMode = true;
    game.toasts = [{ text: 'Built a shelter — rest here to recover', age: 0.5 }];
    return game;
  }
  if (name === 'dawn') {
    const game = baseGame();
    game.world.timeOfDay = 0.03;
    game.world.day = 5;
    moveNearResources(game);
    give(game, { wood: 18, stone: 11, berry: 8, meat: 4, fibre: 6 });
    game.player.health = 100;
    game.player.hunger = 88;
    game.player.hasSpear = true;
    game.player.hasTorch = true;
    placeStructure(game.world, 'campfire', game.player.x + 130, game.player.y - 30);
    placeStructure(game.world, 'shelter', game.player.x - 160, game.player.y + 60);
    const wolf = addWolfNear(game, 260, -80, 30);
    wolf.fleeing = true;
    game.wolvesDrivenOff = 7;
    game.toasts = [{ text: 'Dawn of the final day — hold on', age: 0.5 }];
    return game;
  }
  // Default: 'day' — a bright midday gather, the cover shot.
  const game = baseGame();
  game.world.timeOfDay = 0.3;
  game.world.day = 1;
  moveNearResources(game);
  give(game, { wood: 6, stone: 4, berry: 5, fibre: 2 });
  game.player.health = 100;
  game.player.hunger = 92;
  const tree = game.world.nodes.find((n) => n.kind === 'tree' && n.hitsLeft > 0 && Math.abs(n.x - game.player.x) < 160 && Math.abs(n.y - game.player.y) < 160);
  if (tree) {
    tree.hitsLeft = 2;
    game.player.gathering = { node: tree, progress: 0.55 };
  }
  game.toasts = [{ text: 'Gathered +2 wood from the tree', age: 0.5 }];
  return game;
}
