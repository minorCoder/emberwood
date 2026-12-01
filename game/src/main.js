// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over.
//
// ?seed=N fixes the clearing. ?shot=start|day|fire|night|over (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_DAWN, EVENT_GATHER, EVENT_HIT, EVENT_OVER, EVENT_WOLF, runSummary } from './world.js';
import {
  ACTION_CONFIRM, ACTION_CRAFT_FIRE, ACTION_CRAFT_SHELTER, ACTION_CRAFT_TORCH,
  ACTION_EAT, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** The view the renderer reads: world state plus the derived values it shows. */
function view() {
  return {
    ...world.state,
    daylight: world.daylight(),
    phaseName: world.phase(),
    dayProgress: world.dayProgress(),
    canAffordCampfire: world.canAfford('campfire'),
    canAffordShelter: world.canAfford('shelter'),
    canAffordTorch: world.canAfford('torch'),
    runSummary: runSummary(world.state),
  };
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(view(), scene.screen, scene.best, audio.muted);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // For automated checks: the live world, screen and seed.
  window.__emberwood = { world, seed, get screen() { return screen; }, get best() { return best; } };

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood and stone, build a campfire before night.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    audio.over();
    announce(`Game over. ${runSummary(world.state)}. Best ${best} days.`);
  }

  function doCraft(kind) {
    const result = world.craft(kind);
    if (result === 'ok') {
      if (kind === 'campfire') audio.fire();
      else audio.craft();
    }
    return result === 'ok';
  }

  function doEat() {
    if (world.eat()) audio.eat();
  }

  function handleClick(click) {
    if (!click) return;
    if (screen === SCREEN_TITLE) { audio.unlock(); startGame(); return; }
    if (screen === SCREEN_OVER) { audio.unlock(); startGame(); return; }
    if (screen !== SCREEN_PLAY) return;
    const zones = renderer.hudZones();
    for (const z of zones.crafts) {
      if (click.x >= z.x && click.x <= z.x + z.w && click.y >= z.y && click.y <= z.y + z.h) {
        audio.unlock();
        doCraft(z.kind);
        return;
      }
    }
    const b = zones.berrySlot;
    if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
      audio.unlock();
      doEat();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.unlock();
      startGame();
    } else if (actions & ACTION_RESTART && screen === SCREEN_OVER) {
      audio.unlock();
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_CRAFT_FIRE) doCraft('campfire');
      if (actions & ACTION_CRAFT_SHELTER) doCraft('shelter');
      if (actions & ACTION_CRAFT_TORCH) doCraft('torch');
      if (actions & ACTION_EAT) doEat();
    }
    handleClick(input.takeClick());
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 }, false);
      return;
    }
    const gather = input.heldKey('KeyE') || input.pointerDown;
    const events = world.step(STEP, input.direction(), gather);
    if (events & EVENT_GATHER) audio.chop();
    if (events & EVENT_HIT) {
      audio.hurt();
      announce(world.state.player.health <= 25 ? 'A wolf bit you! Get to the firelight!' : 'A wolf bit you!');
    }
    if (events & EVENT_WOLF) audio.wolf();
    if (events & EVENT_DAWN) {
      audio.dawn();
      announce(`Day ${world.state.day} dawns. The wolves are gone — for now.`);
    }
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(view(), screen, best, audio.muted);
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwood. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
