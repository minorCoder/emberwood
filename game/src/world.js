// Emberwood's world: a seeded forest clearing, the forager, what can be
// gathered, what can be built, and what hunts at night. The simulation runs
// in fixed steps and knows nothing about drawing or input devices.
import { COUNTS, COSTS, DAY_LENGTH, PHASES, PLAYER, STEP, WOLF, WORLD } from './config.js';
import { randomInt } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_GATHER = 4;
export const EVENT_CRAFT = 8;
export const EVENT_EAT = 16;
export const EVENT_WOLF = 32;
export const EVENT_DAWN = 64;
export const EVENT_FIRE = 128;

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createWorld(random) {
  const state = {
    time: 0,
    day: 1,
    player: { x: WORLD.width / 2, y: WORLD.height / 2, health: PLAYER.maxHealth, hunger: PLAYER.maxHunger, facing: 1, moving: false, invulnerable: 0 },
    inventory: { wood: 0, stone: 0, berry: 2, torch: 0 },
    resources: [],
    structures: [],
    wolves: [],
    particles: [],
    floaters: [],
    gathered: 0,
    built: 0,
    wolvesSpawnedTonight: 0,
    wasNight: false,
    gatherTarget: null,
    gatherProgress: 0,
    message: '',
    messageTimer: 0,
  };

  function scatter(count, minCenter, make) {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < count * 40) {
      guard += 1;
      const x = 90 + random() * (WORLD.width - 180);
      const y = 90 + random() * (WORLD.height - 180);
      if (Math.hypot(x - WORLD.width / 2, y - WORLD.height / 2) < minCenter) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < 70)) continue;
      const item = make(x, y);
      placed.push(item);
      state.resources.push(item);
    }
    return placed;
  }

  function growClearing() {
    state.resources = [];
    scatter(COUNTS.trees, 170, (x, y) => ({ kind: KIND_TREE, x, y, amount: 3, max: 3, size: 26 + random() * 14 }));
    scatter(COUNTS.rocks, 150, (x, y) => ({ kind: KIND_ROCK, x, y, amount: 3, max: 3, size: 20 + random() * 12 }));
    scatter(COUNTS.bushes, 150, (x, y) => ({ kind: KIND_BUSH, x, y, amount: 3, max: 3, size: 22 + random() * 8 }));
    for (let i = 0; i < COUNTS.mushrooms; i += 1) {
      state.resources.push({ kind: 'mushroom', x: 80 + random() * (WORLD.width - 160), y: 80 + random() * (WORLD.height - 160), amount: 0, max: 0, size: 8 + random() * 6 });
    }
    for (let i = 0; i < COUNTS.flowers; i += 1) {
      state.resources.push({ kind: 'flower', x: 80 + random() * (WORLD.width - 160), y: 80 + random() * (WORLD.height - 160), amount: 0, max: 0, size: 6 + random() * 5 });
    }
  }

  function phaseAt(t) {
    const p = (t % DAY_LENGTH) / DAY_LENGTH;
    if (p < PHASES.dawn.to) return 'dawn';
    if (p < PHASES.day.to) return 'day';
    if (p < PHASES.dusk.to) return 'dusk';
    return 'night';
  }

  function daylightAt(t) {
    const p = (t % DAY_LENGTH) / DAY_LENGTH;
    if (p < 0.04) return 0.25 + (p / 0.04) * 0.55;
    if (p < 0.08) return 0.8 + ((p - 0.04) / 0.04) * 0.2;
    if (p < 0.46) return 1;
    if (p < 0.5) return 1 - ((p - 0.46) / 0.04) * 0.35;
    if (p < 0.58) return 0.65 - ((p - 0.5) / 0.08) * 0.5;
    if (p < 0.96) return 0.15;
    return 0.15 + ((p - 0.96) / 0.04) * 0.1;
  }

  function nearestGatherable() {
    let best = null;
    let bestDist = PLAYER.gatherRange;
    for (const r of state.resources) {
      if (r.amount <= 0) continue;
      if (r.kind !== KIND_TREE && r.kind !== KIND_ROCK && r.kind !== KIND_BUSH) continue;
      const d = distance(state.player, r);
      if (d < bestDist) { bestDist = d; best = r; }
    }
    return best;
  }

  function addFloater(x, y, text, colour) {
    state.floaters.push({ x, y, text, colour, life: 1.1 });
  }

  function burst(x, y, colour, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const speed = 30 + random() * 90;
      state.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 30, life: 0.5 + random() * 0.5, max: 1, colour, size: 2 + random() * 3 });
    }
  }

  function spawnWolf() {
    const angle = random() * Math.PI * 2;
    const dist = 620 + random() * 200;
    const x = clamp(state.player.x + Math.cos(angle) * dist, 60, WORLD.width - 60);
    const y = clamp(state.player.y + Math.sin(angle) * dist, 60, WORLD.height - 60);
    state.wolves.push({ x, y, biteTimer: 0, fleeing: false, phase: random() * Math.PI * 2 });
    state.wolvesSpawnedTonight += 1;
  }

  function nearFire(x, y) {
    for (const s of state.structures) {
      if (s.kind === 'campfire' && distance({ x, y }, s) < WOLF.fireFearRadius) return s;
    }
    return null;
  }

  function nearShelter(x, y) {
    for (const s of state.structures) {
      if (s.kind === 'shelter' && distance({ x, y }, s) < 130) return s;
    }
    return null;
  }

  function say(text) {
    state.message = text;
    state.messageTimer = 2.6;
  }

  const world = {
    state,

    phase() { return phaseAt(state.time); },
    daylight() { return daylightAt(state.time); },
    isNight() { return phaseAt(state.time) === 'night'; },
    dayProgress() { return (state.time % DAY_LENGTH) / DAY_LENGTH; },

    reset() {
      state.time = 0;
      state.day = 1;
      state.player = { x: WORLD.width / 2, y: WORLD.height / 2, health: PLAYER.maxHealth, hunger: PLAYER.maxHunger, facing: 1, moving: false, invulnerable: 0 };
      state.inventory = { wood: 0, stone: 0, berry: 2, torch: 0 };
      state.structures = [];
      state.wolves = [];
      state.particles = [];
      state.floaters = [];
      state.gathered = 0;
      state.built = 0;
      state.wolvesSpawnedTonight = 0;
      state.wasNight = false;
      state.gatherTarget = null;
      state.gatherProgress = 0;
      state.message = '';
      state.messageTimer = 0;
      growClearing();
    },

    /** Eat a berry: +18 hunger. Returns true when one was eaten. */
    eat() {
      if (state.inventory.berry <= 0) { say('No berries — gather from a bush (E).'); return false; }
      if (state.player.hunger >= PLAYER.maxHunger) { say('Already full.'); return false; }
      state.inventory.berry -= 1;
      state.player.hunger = Math.min(PLAYER.maxHunger, state.player.hunger + 18);
      burst(state.player.x, state.player.y - 20, '#e63946', 8);
      return true;
    },

    /** Build at the forager's feet. Returns 'ok', 'poor' or 'blocked'. */
    craft(kind) {
      const cost = COSTS[kind];
      if (!cost) return 'blocked';
      for (const [item, n] of Object.entries(cost)) {
        if ((state.inventory[item] ?? 0) < n) { say(`Need ${cost.wood ?? 0} wood, ${cost.stone ?? 0} stone${kind === 'torch' ? ' and berries' : ''} — gather more.`); return 'poor'; }
      }
      for (const [item, n] of Object.entries(cost)) state.inventory[item] -= n;
      if (kind === 'torch') {
        state.inventory.torch += 1;
        say('Torch lit — its light keeps wolves at bay.');
        return 'ok';
      }
      const x = clamp(state.player.x + state.player.facing * 64, 70, WORLD.width - 70);
      const y = clamp(state.player.y + 26, 70, WORLD.height - 70);
      if (kind === 'campfire') state.structures.push({ kind: 'campfire', x, y, flicker: random() * 10 });
      if (kind === 'shelter') state.structures.push({ kind: 'shelter', x, y, flicker: 0 });
      state.built += 1;
      burst(x, y - 10, '#ffd166', 14);
      return 'ok';
    },

    canAfford(kind) {
      const cost = COSTS[kind];
      return Object.entries(cost).every(([item, n]) => (state.inventory[item] ?? 0) >= n);
    },

    /** Advance the world one fixed step. `move` is {x, y}; `gather` is held. Returns EVENT_* flags. */
    step(dt, move, gather) {
      let events = EVENT_NONE;
      const p = state.player;
      state.time += dt;
      const phase = phaseAt(state.time);
      const night = phase === 'night';

      // Dawn: a new day begins, the clearing regrows, wolves flee.
      if (phase === 'dawn' && state.wasNight) {
        state.day += 1;
        state.wolvesSpawnedTonight = 0;
        for (const w of state.wolves) w.fleeing = true;
        for (const r of state.resources) {
          if ((r.kind === KIND_TREE || r.kind === KIND_ROCK || r.kind === KIND_BUSH) && r.amount < r.max) r.amount = r.max;
        }
        p.health = Math.min(PLAYER.maxHealth, p.health + 12);
        events |= EVENT_DAWN;
      }
      state.wasNight = night;

      // Movement.
      const speed = PLAYER.speed * (night ? 0.94 : 1);
      p.x = clamp(p.x + move.x * speed * dt, 40, WORLD.width - 40);
      p.y = clamp(p.y + move.y * speed * dt, 40, WORLD.height - 40);
      p.moving = move.x !== 0 || move.y !== 0;
      if (move.x !== 0) p.facing = move.x > 0 ? 1 : -1;
      if (p.invulnerable > 0) p.invulnerable -= dt;

      // Hunger drains; an empty belly eats health.
      const drain = night ? PLAYER.hungerNightDrain : PLAYER.hungerDrain;
      p.hunger = Math.max(0, p.hunger - drain * dt);
      if (p.hunger <= 0) {
        p.health -= PLAYER.starveDamage * dt;
        if (Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) say('Starving! Eat berries (Q).');
      }

      // Gathering: hold E (or click) beside a tree, rock or bush.
      const target = nearestGatherable();
      state.gatherTarget = target;
      if (gather && target) {
        state.gatherProgress += dt / PLAYER.gatherTime;
        if (Math.floor(state.gatherProgress * 6) !== Math.floor((state.gatherProgress - dt / PLAYER.gatherTime) * 6)) {
          burst(target.x, target.y - target.size, '#f4f1de', 2);
        }
        if (state.gatherProgress >= 1) {
          state.gatherProgress = 0;
          target.amount -= 1;
          const yieldFor = { [KIND_TREE]: ['wood', 2, 'Wood'], [KIND_ROCK]: ['stone', 2, 'Stone'], [KIND_BUSH]: ['berry', 3, 'Berries'] }[target.kind];
          state.inventory[yieldFor[0]] += yieldFor[1];
          state.gathered += yieldFor[1];
          addFloater(target.x, target.y - target.size - 12, `+${yieldFor[1]} ${yieldFor[2]}`, '#ffd166');
          burst(target.x, target.y - target.size / 2, '#ffd166', 10);
          events |= EVENT_GATHER;
        }
      } else {
        state.gatherProgress = 0;
      }

      // Campfire warmth and shelter rest slowly mend the forager.
      if (nearFire(p.x, p.y) || nearShelter(p.x, p.y)) {
        p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.healNearFire * dt);
      }

      // Wolves: more arrive through the night, chase the forager, and shy
      // away from campfire glow, torchlight and shelter.
      if (night && state.wolvesSpawnedTonight < WOLF.spawnPerNight + state.day && state.wolves.length < 3 + state.day) {
        if (random() < dt * 0.25) {
          spawnWolf();
          // Recorded fix: first wolf of the night now warns the player, so
          // the threat reads in play, not just in the screenshots.
          if (state.wolvesSpawnedTonight === 1) say('Wolves! Stay in the firelight.');
        }
      }
      for (const w of state.wolves) {
        w.phase += dt * 6;
        if (w.biteTimer > 0) w.biteTimer -= dt;
        const fire = nearFire(w.x, w.y);
        const shelter = nearShelter(w.x, w.y);
        const torchLight = state.inventory.torch > 0 ? 150 + state.inventory.torch * 40 : 0;
        const scared = fire || shelter || distance(w, p) < torchLight * 0.55;
        if (phase === 'dawn' || scared) {
          w.fleeing = true;
          const away = Math.atan2(w.y - p.y, w.x - p.x);
          w.x = clamp(w.x + Math.cos(away) * WOLF.speed * dt, 40, WORLD.width - 40);
          w.y = clamp(w.y + Math.sin(away) * WOLF.speed * dt, 40, WORLD.height - 40);
          continue;
        }
        if (w.fleeing) {
          // A wolf that fled far enough from the forager regroups and hunts
          // again while it is still night: the threat never just vanishes.
          if (distance(w, p) > 340) w.fleeing = false;
          else {
            const away = Math.atan2(w.y - p.y, w.x - p.x);
            w.x = clamp(w.x + Math.cos(away) * WOLF.speed * dt, 40, WORLD.width - 40);
            w.y = clamp(w.y + Math.sin(away) * WOLF.speed * dt, 40, WORLD.height - 40);
            continue;
          }
        }
        const d = distance(w, p);
        const dir = Math.atan2(p.y - w.y, p.x - w.x);
        const speed = night ? WOLF.nightSpeed : WOLF.speed;
        w.x = clamp(w.x + Math.cos(dir) * speed * dt, 40, WORLD.width - 40);
        w.y = clamp(w.y + Math.sin(dir) * speed * dt, 40, WORLD.height - 40);
        if (d < WOLF.attackRange && w.biteTimer <= 0 && p.invulnerable <= 0) {
          w.biteTimer = PLAYER.biteCooldown;
          p.health -= PLAYER.touchDamage;
          p.invulnerable = PLAYER.biteCooldown;
          const knock = Math.atan2(p.y - w.y, p.x - w.x);
          p.x = clamp(p.x + Math.cos(knock) * 26, 40, WORLD.width - 40);
          p.y = clamp(p.y + Math.sin(knock) * 26, 40, WORLD.height - 40);
          burst(p.x, p.y - 16, '#e63946', 12);
          events |= EVENT_HIT;
        }
      }
      state.wolves = state.wolves.filter((w) => {
        if (!w.fleeing) return true;
        return distance(w, p) < 900;
      });
      if (state.wolves.length > 0 && night && random() < dt * 0.05) events |= EVENT_WOLF;

      // Fireflies drift at night; embers rise from campfires; leaves fall by day.
      if (random() < dt * (night ? 6 : 1.5)) {
        state.particles.push({
          x: p.x + (random() - 0.5) * 1100, y: p.y + (random() - 0.5) * 700,
          vx: (random() - 0.5) * 20, vy: (random() - 0.5) * 14 - 6,
          life: 1.5 + random() * 2, max: 3.5,
          colour: night ? '#9bf6ff' : '#d8f3dc', size: 2 + random() * 2,
        });
      }
      for (const s of state.structures) {
        if (s.kind === 'campfire' && random() < dt * 22) {
          state.particles.push({ x: s.x + (random() - 0.5) * 22, y: s.y - 8, vx: (random() - 0.5) * 12, vy: -34 - random() * 30, life: 0.7 + random() * 0.6, max: 1.3, colour: random() < 0.5 ? '#ffd166' : '#ef8354', size: 2 + random() * 2 });
        }
      }
      for (let i = state.particles.length - 1; i >= 0; i -= 1) {
        const pt = state.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) state.particles.splice(i, 1);
      }
      for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
        const f = state.floaters[i];
        f.y -= 26 * dt;
        f.life -= dt;
        if (f.life <= 0) state.floaters.splice(i, 1);
      }
      if (state.messageTimer > 0) {
        state.messageTimer -= dt;
        if (state.messageTimer <= 0) state.message = '';
      }
      if (p.health <= 0) {
        p.health = 0;
        events |= EVENT_OVER;
      }
      return events;
    },
  };

  world.reset();
  return world;
}

/** Days survived so far (completed days plus the current one). */
export function daysSurvived(state) {
  return state.day;
}

/** One-line summary of the run, for the game-over screen. */
export function runSummary(state) {
  return `Survived ${state.day} day${state.day === 1 ? '' : 's'} · gathered ${state.gathered} · built ${state.built}`;
}
