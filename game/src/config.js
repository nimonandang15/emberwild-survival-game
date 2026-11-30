// Emberwild — shared tuning constants for the survival game.
// One file, one job: every number the other modules agree on lives here,
// so balancing the game means editing this file, not hunting through code.

export const VIEW = { width: 1280, height: 720 };

export const WORLD = {
  width: 2400,
  height: 1800,
  // A day lasts this long in real seconds; night is the dangerous half.
  dayLength: 100,
  // Survive this many dawns and the game is won.
  daysToWin: 5,
  seed: 20261130,
};

export const PLAYER = {
  radius: 16,
  speed: 205,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger drains slowly in the day and faster at night.
  hungerPerSecondDay: 0.55,
  hungerPerSecondNight: 0.9,
  starveDamagePerSecond: 2.5,
  // Gathering: seconds of holding the mouse on a node to finish it.
  gatherTimeTree: 1.1,
  gatherTimeRock: 1.4,
  gatherTimeBush: 0.7,
  gatherRange: 96,
  // Melee swing: reach and damage; the spear improves both.
  attackRange: 62,
  attackDamage: 34,
  attackCooldown: 0.45,
  spearRange: 92,
  spearDamage: 60,
  // Standing by a lit campfire slowly warms you back up.
  fireHealPerSecond: 3,
  fireWarmRadius: 170,
};

export const WOLF = {
  radius: 15,
  // Night wolves are quick; they slow a little once the sun is up.
  speedNight: 168,
  speedDay: 118,
  maxHealth: 70,
  damage: 11,
  attackCooldown: 0.9,
  attackRange: 40,
  // How many wolves the night may hold at once (grows with the day count).
  basePack: 2,
  // Wolves keep their distance from a lit campfire.
  fireFearRadius: 150,
  // Daybreak sends the pack running for the treeline.
  fleeSpeed: 230,
};

export const CRAFT = {
  campfire: { wood: 5, stone: 3, label: 'Campfire', key: '1', hint: 'Light + warmth, wolves keep away' },
  shelter: { wood: 8, fibre: 4, label: 'Shelter', key: '2', hint: 'Rest here: health returns faster' },
  torch: { wood: 2, fibre: 1, label: 'Torch', key: '3', hint: 'Carry light into the dark' },
  spear: { wood: 3, stone: 2, label: 'Spear', key: '4', hint: 'Longer reach, harder hits' },
};

export const START_INVENTORY = { wood: 0, stone: 0, berry: 2, meat: 0, fibre: 0 };

// Points for eating: berries are quick, cooked meat (by the fire) is a feast.
export const FOOD = {
  berry: { hunger: 26, health: 4 },
  meat: { hunger: 34, health: 6 },
  cookedMeat: { hunger: 55, health: 16 },
};

export const DAY_PHASE = {
  // Fractions of a day: dawn, day, dusk, night.
  dawnEnd: 0.08,
  duskStart: 0.55,
  nightStart: 0.66,
};
