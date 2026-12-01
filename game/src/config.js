// Emberwood — every tuning number and colour in one place.
// The world is a fixed 2560x1440 clearing; the renderer shows a 1280x720
// window of it through a camera that follows the forager, so danger can be
// seen before it arrives. No rule below depends on the screen size.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1440, groundY: 1440 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day (dawn, day, dusk, night) in seconds of play. */
export const DAY_LENGTH = 96;
export const PHASES = {
  dawn: { from: 0.0, to: 0.08 },
  day: { from: 0.08, to: 0.5 },
  dusk: { from: 0.5, to: 0.58 },
  night: { from: 0.58, to: 1.0 },
};

export const PLAYER = {
  radius: 20,
  speed: 235,
  gatherRange: 78,
  gatherTime: 0.55,
  maxHealth: 100,
  maxHunger: 100,
  hungerDrain: 0.55, // hunger points per second (faster at night)
  hungerNightDrain: 0.8,
  starveDamage: 3, // health per second while hunger is empty
  touchDamage: 12, // health lost per wolf bite
  biteCooldown: 0.9,
  healNearFire: 2.4, // health per second beside a lit campfire (recorded
  // balance fix: fire rest was too slow to matter after a wolf bite)
};

export const COSTS = {
  campfire: { wood: 5, stone: 2 },
  shelter: { wood: 8, stone: 4 },
  torch: { wood: 2, berry: 1 },
};

export const WOLF = {
  radius: 22,
  speed: 148,
  nightSpeed: 178,
  spawnPerNight: 4,
  fireFearRadius: 190, // wolves will not step inside a campfire's glow
  attackRange: 46,
};

export const COUNTS = {
  trees: 26,
  rocks: 16,
  bushes: 14,
  mushrooms: 30,
  flowers: 40,
};

export const PALETTE = {
  skyDawn: ['#f7b267', '#e07a5f', '#7d5a80'],
  skyDay: ['#8ecae6', '#bde0fe', '#e8f6ff'],
  skyDusk: ['#ff9e5e', '#c65d7b', '#5b4a8a'],
  skyNight: ['#0b1026', '#1b2a4a', '#2c3e6b'],
  groundDay: '#5d8a4a',
  groundNight: '#1e3325',
  groundDawn: '#7a7a4a',
  treeTrunk: '#6b4226',
  treeLeafDay: '#2f6b2f',
  treeLeafNight: '#12351f',
  rock: '#8d99ae',
  berry: '#e63946',
  fireCore: '#ffd166',
  fireMid: '#ef8354',
  fireEdge: '#e36414',
  playerCloak: '#c05621',
  playerHood: '#7b2d12',
  wolf: '#23232e',
  wolfEye: '#ffd60a',
  hudPanel: 'rgba(12, 18, 24, 0.72)',
  hudText: '#f4f1de',
  hudMuted: '#b8c0b0',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score (days survived) is kept between visits (this browser only). */
export const BEST_KEY = 'emberwood.best-days';
