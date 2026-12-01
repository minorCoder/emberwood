// Dev tooling only (not part of the submitted entry): retakes the four
// screenshots from shots.json and verifies the live game end to end with
// Playwright. Usage: node take-shots.mjs  (from the repository root)
// It serves game/ on localhost, opens it in headless Chromium, and writes
// screenshots/*.jpg plus verification.json.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const PORT = 8123;
const BASE = `http://localhost:${PORT}`;
const shots = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));
const results = { checks: {}, screenshots: [], consoleErrors: [], failedRequests: [], requests: [] };

function check(name, ok, detail = '') {
  results.checks[name] = { ok, detail };
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForPort() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`${BASE}/index.html`);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await sleep(500);
  }
  throw new Error('server did not start');
}

const server = spawn(process.execPath, ['serve.ts', '--port', String(PORT)], { stdio: 'pipe' });
server.stdout.on('data', (d) => process.stdout.write(`[serve] ${d}`));
server.stderr.on('data', (d) => process.stderr.write(`[serve:err] ${d}`));

let browser;
try {
  await waitForPort();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (msg) => {
    if (msg.type() === 'error') results.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => results.consoleErrors.push(String(err)));
  page.on('requestfailed', (req) => results.failedRequests.push(req.url()));
  page.on('request', (req) => results.requests.push(req.url()));

  // --- Staged screenshots from the game's own ?shot= scenes ---
  for (const shot of shots) {
    await page.goto(`${BASE}/index.html${shot.query}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
    await page.screenshot({ path: `screenshots/${shot.name}`, type: 'jpeg', quality: 82 });
    results.screenshots.push(shot.name);
    console.log(`shot  ${shot.name}  (${shot.query})`);
  }

  // --- Live play verification ---
  await page.goto(`${BASE}/index.html?seed=7`, { waitUntil: 'domcontentloaded' });
  await sleep(800);
  const titleShown = await page.evaluate(() => window.__emberwood?.screen === 'title');
  check('title screen shows', titleShown);

  await page.keyboard.press('Space');
  await sleep(400);
  const playing = await page.evaluate(() => window.__emberwood?.screen === 'play');
  check('Space starts the game', playing);

  // WASD moves the forager.
  const before = await page.evaluate(() => ({ ...window.__emberwood.world.state.player }));
  await page.keyboard.down('KeyD');
  await sleep(900);
  await page.keyboard.up('KeyD');
  const after = await page.evaluate(() => ({ ...window.__emberwood.world.state.player }));
  check('WASD moves the player', after.x > before.x + 50, `x ${Math.round(before.x)} -> ${Math.round(after.x)}`);

  // Gathering: teleport beside a tree, hold E, wood must increase.
  const gathered = await page.evaluate(() => {
    const w = window.__emberwood.world;
    const tree = w.state.resources.find((r) => r.kind === 'tree' && r.amount > 0);
    w.state.player.x = tree.x + 40;
    w.state.player.y = tree.y;
    return { woodBefore: w.state.inventory.wood };
  });
  await page.keyboard.down('KeyE');
  await sleep(1500);
  await page.keyboard.up('KeyE');
  const woodAfter = await page.evaluate(() => window.__emberwood.world.state.inventory.wood);
  check('gathering works (hold E by a tree)', woodAfter > gathered.woodBefore, `wood ${gathered.woodBefore} -> ${woodAfter}`);

  // Building: grant resources, press 1, a campfire must appear.
  const built = await page.evaluate(() => {
    const w = window.__emberwood.world;
    w.state.inventory.wood = 10;
    w.state.inventory.stone = 10;
    return w.state.structures.length;
  });
  await page.keyboard.press('Digit1');
  await sleep(300);
  const builtAfter = await page.evaluate(() => window.__emberwood.world.state.structures.length);
  check('building works (key 1 builds a campfire)', builtAfter === built + 1, `structures ${built} -> ${builtAfter}`);

  // Eating: berry count must drop and hunger rise.
  const ate = await page.evaluate(() => {
    const w = window.__emberwood.world;
    w.state.player.hunger = 40;
    w.state.inventory.berry = 2;
    return { berry: 2, hunger: 40 };
  });
  await page.keyboard.press('KeyQ');
  await sleep(200);
  const ateAfter = await page.evaluate(() => ({ berry: window.__emberwood.world.state.inventory.berry, hunger: window.__emberwood.world.state.player.hunger }));
  check('eating a berry works (Q)', ateAfter.berry === ate.berry - 1 && ateAfter.hunger > ate.hunger, `berry ${ate.berry}->${ateAfter.berry}, hunger ${ate.hunger}->${Math.round(ateAfter.hunger)}`);

  // Day/night: jump to night, wolves must arrive.
  await page.evaluate(() => {
    const w = window.__emberwood.world;
    w.state.time = 0.62 * 96; // night
    w.state.wolvesSpawnedTonight = 0;
  });
  await sleep(6000);
  const night = await page.evaluate(() => ({
    phase: window.__emberwood.world.phase(),
    wolves: window.__emberwood.world.state.wolves.length,
    daylight: window.__emberwood.world.daylight(),
  }));
  check('night falls and wolves spawn', night.phase === 'night' && night.wolves > 0, `phase=${night.phase}, wolves=${night.wolves}, daylight=${night.daylight.toFixed(2)}`);

  // Threat damages health: move the forager away from the campfire's glow
  // (wolves will not step into firelight), put a wolf on the player, health must fall.
  const hpBefore = await page.evaluate(() => {
    const w = window.__emberwood.world;
    w.state.player.invulnerable = 0;
    // Step well clear of any campfire so the wolf does not shy away.
    w.state.player.x = 400;
    w.state.player.y = 400;
    if (w.state.wolves.length === 0) return w.state.player.health;
    const wolf = w.state.wolves[0];
    wolf.x = w.state.player.x + 10;
    wolf.y = w.state.player.y;
    wolf.biteTimer = 0;
    wolf.fleeing = false;
    return w.state.player.health;
  });
  await sleep(1200);
  const hpAfter = await page.evaluate(() => window.__emberwood.world.state.player.health);
  check('wolf bite damages health', hpAfter < hpBefore, `health ${Math.round(hpBefore)} -> ${Math.round(hpAfter)}`);

  // Hunger drains and starvation hurts: empty hunger, health must fall.
  await page.evaluate(() => {
    const w = window.__emberwood.world;
    w.state.player.hunger = 0;
    w.state.player.health = 50;
  });
  await sleep(2000);
  const starved = await page.evaluate(() => window.__emberwood.world.state.player.health);
  check('hunger drains / starvation damages health', starved < 50, `health 50 -> ${starved.toFixed(1)}`);

  // Game over and restart.
  await page.evaluate(() => { window.__emberwood.world.state.player.health = 1; window.__emberwood.world.state.player.hunger = 0; });
  await sleep(1500);
  const over = await page.evaluate(() => window.__emberwood.screen);
  check('game over on health 0', over === 'over', `screen=${over}`);
  await page.keyboard.press('KeyR');
  await sleep(400);
  const restarted = await page.evaluate(() => window.__emberwood.screen === 'play' && window.__emberwood.world.state.player.health === 100);
  check('restart works (R)', restarted);

  // Pause.
  await page.keyboard.press('KeyP');
  await sleep(300);
  const paused = await page.evaluate(() => window.__emberwood.screen === 'paused');
  check('pause works (P)', paused);
  await page.keyboard.press('KeyP');
  await sleep(200);

  // No console errors, no failed requests, no off-origin requests.
  check('no console errors', results.consoleErrors.length === 0, results.consoleErrors.join(' | ') || 'clean');
  check('no failed requests', results.failedRequests.length === 0, results.failedRequests.join(' | ') || 'clean');
  const external = results.requests.filter((u) => !u.startsWith(BASE));
  check('no network requests outside localhost', external.length === 0, external.join(' | ') || `${results.requests.length} local requests only`);
} finally {
  if (browser) await browser.close();
  server.kill();
}

writeFileSync('verification.json', JSON.stringify(results, null, 2));
const failed = Object.values(results.checks).filter((c) => !c.ok).length;
console.log(`\n${Object.keys(results.checks).length - failed}/${Object.keys(results.checks).length} checks passed. See verification.json.`);
process.exitCode = failed === 0 ? 0 : 1;
