// The screenshot scenes behind ?shot=start|day|fire|night|over. Each one
// plays the real rules forward from a fresh world for a fixed stretch,
// steered by a simple autopilot (walk to the nearest thing worth gathering,
// gather it, build a campfire as soon as it can be afforded), so the frame
// is what a short game really looks like and the same seed always gives the
// same frame.
import { DAY_LENGTH, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const NIGHT_SECONDS = 84;
const END_LIMIT_SECONDS = 600;
const SAMPLE = STEP;

/** Steer toward the nearest gatherable thing, or stand still to gather it. */
function autopilot(world) {
  const state = world.state;
  const p = state.player;
  const target = state.gatherTarget;
  if (target && Math.hypot(target.x - p.x, target.y - p.y) < 70) return { x: 0, y: 0, gather: true };
  let best = null;
  let bestDist = Infinity;
  for (const r of state.resources) {
    if (r.amount <= 0) continue;
    if (r.kind !== 'tree' && r.kind !== 'rock' && r.kind !== 'bush') continue;
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < bestDist) { bestDist = d; best = r; }
  }
  if (!best) return { x: 0, y: 0, gather: false };
  const dx = best.x - p.x;
  const dy = best.y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len, gather: false };
}

/** At night, drift away from the fire so the wolves come into frame — but
 *  run back to the firelight when one gets close, as a live player would. */
function nightAutopilot(world) {
  const state = world.state;
  const p = state.player;
  const fire = state.structures.find((s) => s.kind === 'campfire');
  let nearest = null;
  let nearestDist = Infinity;
  for (const w of state.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < nearestDist) { nearestDist = d; nearest = w; }
  }
  if (nearest && nearestDist < 260 && fire) {
    const dx = fire.x - p.x;
    const dy = fire.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    if (len > 110) return { x: dx / len, y: dy / len, gather: false };
    return { x: 0, y: 0, gather: false };
  }
  if (fire && Math.hypot(fire.x - p.x, fire.y - p.y) < 260) {
    const dx = p.x - fire.x;
    const dy = p.y - fire.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len, gather: false };
  }
  return autopilot(world);
}

/** Walk to the campfire and stand beside it, so the frame holds both. */
function toCampfire(world) {
  const state = world.state;
  const p = state.player;
  const fire = state.structures.find((s) => s.kind === 'campfire');
  if (!fire) return autopilot(world);
  const dx = fire.x - p.x;
  const dy = fire.y - p.y;
  const len = Math.hypot(dx, dy);
  if (len < 110) return { x: 0, y: 0, gather: false };
  return { x: dx / len, y: dy / len, gather: false };
}

function runFor(world, seconds, pilot, buildFire) {
  let events = 0;
  for (let t = 0; t < seconds; t += SAMPLE) {
    if (buildFire && world.canAfford('campfire') && !world.state.structures.some((s) => s.kind === 'campfire')) {
      world.craft('campfire');
    }
    if (world.state.player.hunger < 45 && world.state.inventory.berry > 0) world.eat();
    const move = pilot(world);
    events = world.step(SAMPLE, { x: move.x, y: move.y }, move.gather);
    if (events & EVENT_OVER) break;
  }
  return events;
}

/**
 * Set `world` to the named scene (start, day, fire, night or over; any other
 * name is start) and return the screen to draw over it and the best score
 * to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'day') {
    runFor(world, 22, autopilot, true);
    runFor(world, 3, toCampfire, false);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'fire') {
    // End inside dusk (48–55.7 s): gather until 46 s, then walk to the fire.
    runFor(world, 46, autopilot, true);
    runFor(world, 8, toCampfire, false);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'night') {
    runFor(world, NIGHT_SECONDS, (w) => (w.isNight() ? nightAutopilot(w) : autopilot(w)), true);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'over') {
    // A careless forager: never eats, never builds, never runs.
    let events = 0;
    for (let t = 0; t < END_LIMIT_SECONDS; t += SAMPLE) {
      events = world.step(SAMPLE, { x: 0, y: 0 }, false);
      if (events & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: 0 };
  }
  runFor(world, START_SECONDS, () => ({ x: 0, y: 0, gather: false }), false);
  return { screen: SCREEN_TITLE, best: 0 };
}

export const SHOT_NAMES = ['start', 'day', 'fire', 'night', 'over'];
