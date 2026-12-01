// Emberwood's renderer: every pixel is drawn in code — sky, forest, the
// forager, wolves, campfire light and the HUD share one palette, so the
// interface reads as part of the world. The camera follows the forager.
import { COSTS, PALETTE, PLAYER, VIEW, WORLD } from './config.js';
import { FONT } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Deterministic pseudo-random from an integer, for speckles and stars. */
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function lerp(a, b, t) { return a + (b - a) * t; }

function mixColour(c1, c2, t) {
  const p = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const a = p(c1); const b = p(c2);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

/** The camera's top-left corner in world space, following the forager. */
export function cameraFor(state) {
  return {
    x: Math.max(0, Math.min(WORLD.width - VIEW.width, state.player.x - VIEW.width / 2)),
    y: Math.max(0, Math.min(WORLD.height - VIEW.height, state.player.y - VIEW.height / 2)),
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  function skyGradient(daylight, phase) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    let top; let mid; let bot;
    if (phase === 'night') { [top, mid, bot] = PALETTE.skyNight; }
    else if (phase === 'dusk') { [top, mid, bot] = PALETTE.skyDusk; }
    else if (phase === 'dawn') { [top, mid, bot] = PALETTE.skyDawn; }
    else { [top, mid, bot] = PALETTE.skyDay; }
    const nightMix = 1 - daylight;
    top = mixColour(top, PALETTE.skyNight[0], nightMix * 0.55);
    g.addColorStop(0, top);
    g.addColorStop(0.55, mid);
    g.addColorStop(1, bot);
    return g;
  }

  function drawStars(daylight, time) {
    if (daylight > 0.45) return;
    const alpha = Math.min(1, (0.45 - daylight) * 3);
    for (let i = 0; i < 90; i += 1) {
      const x = hash(i * 3 + 1) * VIEW.width;
      const y = hash(i * 3 + 2) * VIEW.height * 0.55;
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
      ctx.globalAlpha = alpha * (0.35 + 0.65 * tw);
      ctx.fillStyle = '#e8f6ff';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawSunMoon(progress, phase, daylight) {
    const angle = Math.PI * (0.08 + progress * 0.84);
    const cx = VIEW.width / 2 + Math.cos(Math.PI - angle) * VIEW.width * 0.42;
    const cy = VIEW.height * 0.62 - Math.sin(angle) * VIEW.height * 0.5;
    if (phase === 'night') {
      ctx.fillStyle = '#f4f1de';
      ctx.beginPath(); ctx.arc(cx, Math.min(cy, 120), 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d9d4b8';
      ctx.beginPath(); ctx.arc(cx - 8, 112, 6, 0, Math.PI * 2); ctx.arc(cx + 7, 126, 4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(cx, Math.max(cy, 60), 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
      ctx.beginPath(); ctx.arc(cx, Math.max(cy, 60), 46, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawGround(cam, daylight) {
    const ground = mixColour(PALETTE.groundDay, PALETTE.groundNight, 1 - daylight);
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Grass speckles and fallen leaves, placed deterministically per tile.
    const tile = 64;
    const x0 = Math.floor(cam.x / tile);
    const y0 = Math.floor(cam.y / tile);
    for (let ty = y0; ty <= y0 + VIEW.height / tile + 1; ty += 1) {
      for (let tx = x0; tx <= x0 + VIEW.width / tile + 1; tx += 1) {
        for (let k = 0; k < 3; k += 1) {
          const h = hash(tx * 131 + ty * 197 + k * 17);
          const sx = tx * tile + h * tile - cam.x;
          const sy = ty * tile + hash(tx * 57 + ty * 91 + k * 31) * tile - cam.y;
          ctx.fillStyle = h > 0.66 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.10)';
          ctx.beginPath(); ctx.ellipse(sx, sy, 7 + h * 8, 3 + h * 2, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  function drawTree(r, daylight, time) {
    const leaf = mixColour(PALETTE.treeLeafDay, PALETTE.treeLeafNight, 1 - daylight);
    ctx.fillStyle = PALETTE.treeTrunk;
    ctx.fillRect(r.x - 6, r.y - r.size * 1.1, 12, r.size * 1.1);
    ctx.fillStyle = leaf;
    const sway = Math.sin(time * 0.8 + r.x * 0.01) * 3;
    ctx.beginPath(); ctx.arc(r.x + sway, r.y - r.size * 1.5, r.size, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r.x - r.size * 0.55 + sway, r.y - r.size * 0.9, r.size * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r.x + r.size * 0.55 + sway, r.y - r.size * 0.9, r.size * 0.62, 0, Math.PI * 2); ctx.fill();
    if (r.amount <= 0) {
      ctx.fillStyle = '#8a6b4a';
      ctx.fillRect(r.x - 10, r.y - 8, 20, 8);
    }
  }

  function drawRock(r, daylight) {
    ctx.fillStyle = mixColour(PALETTE.rock, '#3a4152', (1 - daylight) * 0.6);
    ctx.beginPath(); ctx.ellipse(r.x, r.y - r.size * 0.4, r.size, r.size * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.ellipse(r.x - r.size * 0.3, r.y - r.size * 0.65, r.size * 0.4, r.size * 0.22, -0.4, 0, Math.PI * 2); ctx.fill();
    if (r.amount <= 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(r.x, r.y - r.size * 0.2, r.size * 0.6, r.size * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawBush(r, daylight, time) {
    const leaf = mixColour('#3f7d3a', PALETTE.treeLeafNight, 1 - daylight);
    ctx.fillStyle = leaf;
    ctx.beginPath(); ctx.arc(r.x, r.y - 12, r.size * 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r.x - r.size * 0.5, r.y - 6, r.size * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r.x + r.size * 0.5, r.y - 6, r.size * 0.5, 0, Math.PI * 2); ctx.fill();
    if (r.amount > 0) {
      for (let i = 0; i < r.amount; i += 1) {
        const bx = r.x - 12 + i * 12;
        const by = r.y - 18 + Math.sin(time * 2 + i) * 1.5;
        ctx.fillStyle = PALETTE.berry;
        ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(bx - 1.5, by - 1.5, 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawGlow(x, y, radius, colour, alpha) {
    const g = ctx.createRadialGradient(x, y, 4, x, y, radius);
    g.addColorStop(0, colour);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawCampfire(s, time, daylight) {
    const flick = 1 + Math.sin(time * 9 + s.flicker) * 0.12 + Math.sin(time * 23 + s.flicker * 2) * 0.06;
    drawGlow(s.x, s.y - 14, 150 * flick, 'rgba(255, 166, 48, 0.55)', 0.5 + (1 - daylight) * 0.4);
    ctx.fillStyle = '#5a4632';
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a3520';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(s.x - 20, s.y - 4); ctx.lineTo(s.x + 20, s.y - 10); ctx.moveTo(s.x + 20, s.y - 4); ctx.lineTo(s.x - 20, s.y - 10); ctx.stroke();
    const h = 34 * flick;
    ctx.fillStyle = PALETTE.fireEdge;
    ctx.beginPath(); ctx.moveTo(s.x - 16, s.y - 6); ctx.quadraticCurveTo(s.x - 10, s.y - h, s.x, s.y - h - 8); ctx.quadraticCurveTo(s.x + 10, s.y - h, s.x + 16, s.y - 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath(); ctx.moveTo(s.x - 10, s.y - 6); ctx.quadraticCurveTo(s.x - 6, s.y - h * 0.7, s.x, s.y - h * 0.7 - 4); ctx.quadraticCurveTo(s.x + 6, s.y - h * 0.7, s.x + 10, s.y - 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath(); ctx.ellipse(s.x, s.y - 10, 6, 12 * flick, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawShelter(s, daylight) {
    const wood = mixColour('#8a5a2b', '#4a3220', (1 - daylight) * 0.6);
    ctx.fillStyle = wood;
    ctx.beginPath(); ctx.moveTo(s.x - 52, s.y); ctx.lineTo(s.x - 34, s.y - 52); ctx.lineTo(s.x + 34, s.y - 52); ctx.lineTo(s.x + 52, s.y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = mixColour('#6b4226', '#33241a', (1 - daylight) * 0.6);
    ctx.beginPath(); ctx.moveTo(s.x - 58, s.y - 2); ctx.lineTo(s.x, s.y - 66); ctx.lineTo(s.x + 58, s.y - 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2b1d12';
    ctx.fillRect(s.x - 12, s.y - 26, 24, 26);
    drawGlow(s.x, s.y - 14, 60, 'rgba(255, 209, 102, 0.5)', 0.35);
  }

  function drawWolf(w, daylight, time) {
    const bob = Math.sin(w.phase) * 2;
    const dir = w.fleeing ? -1 : 1;
    ctx.fillStyle = PALETTE.wolf;
    ctx.beginPath(); ctx.ellipse(w.x, w.y - 14 + bob, 30, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w.x + dir * 28, w.y - 26 + bob, 12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w.x + dir * 22, w.y - 34 + bob); ctx.lineTo(w.x + dir * 26, w.y - 46 + bob); ctx.lineTo(w.x + dir * 32, w.y - 34 + bob); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w.x - 28, w.y - 20 + bob); ctx.quadraticCurveTo(w.x - 52, w.y - 34 + bob, w.x - 46, w.y - 8 + bob); ctx.quadraticCurveTo(w.x - 36, w.y - 16 + bob, w.x - 28, w.y - 12 + bob); ctx.fill();
    ctx.strokeStyle = PALETTE.wolf;
    ctx.lineWidth = 6;
    const legSwing = Math.sin(time * 10 + w.phase) * 5;
    ctx.beginPath();
    ctx.moveTo(w.x - 16, w.y - 4); ctx.lineTo(w.x - 16 + legSwing, w.y + 8);
    ctx.moveTo(w.x + 16, w.y - 4); ctx.lineTo(w.x + 16 - legSwing, w.y + 8);
    ctx.stroke();
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath(); ctx.arc(w.x + dir * 32, w.y - 28 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 3 + w.phase);
    ctx.beginPath(); ctx.arc(w.x + dir * 32, w.y - 28 + bob, 5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawPlayer(p, state, time, daylight) {
    const blink = p.invulnerable > 0 && Math.floor(time * 12) % 2 === 0;
    if (blink) ctx.globalAlpha = 0.45;
    const walk = p.moving ? Math.sin(time * 11) * 4 : 0;
    const torchRadius = state.inventory.torch > 0 ? 130 + state.inventory.torch * 45 : 0;
    if (torchRadius > 0) drawGlow(p.x, p.y - 18, torchRadius, 'rgba(255, 209, 102, 0.4)', 0.55);
    drawGlow(p.x, p.y - 18, 90, 'rgba(255, 220, 130, 0.35)', 0.4 + (1 - daylight) * 0.3);
    // Legs and cloak.
    ctx.fillStyle = '#2d1a12';
    ctx.fillRect(p.x - 10 + walk, p.y - 2, 8, 14);
    ctx.fillRect(p.x + 2 - walk, p.y - 2, 8, 14);
    ctx.fillStyle = PALETTE.playerCloak;
    ctx.beginPath(); ctx.moveTo(p.x - 16, p.y + 8); ctx.quadraticCurveTo(p.x - 18, p.y - 22, p.x, p.y - 26); ctx.quadraticCurveTo(p.x + 18, p.y - 22, p.x + 16, p.y + 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.playerHood;
    ctx.beginPath(); ctx.arc(p.x, p.y - 30, 13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(p.x - 13, p.y - 30); ctx.quadraticCurveTo(p.x, p.y - 52, p.x + 13, p.y - 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4d1a0';
    ctx.beginPath(); ctx.arc(p.x + p.facing * 4, p.y - 28, 6.5, 0, Math.PI * 2); ctx.fill();
    // Lantern in hand.
    ctx.strokeStyle = '#3a2a18';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(p.x + p.facing * 12, p.y - 14); ctx.lineTo(p.x + p.facing * 24, p.y - 6); ctx.stroke();
    drawGlow(p.x + p.facing * 26, p.y - 4, 26, 'rgba(255, 209, 102, 0.8)', 0.9);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(p.x + p.facing * 26, p.y - 4, 5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    // Gather progress ring.
    if (state.gatherTarget && state.gatherProgress > 0) {
      ctx.strokeStyle = 'rgba(244,241,222,0.35)';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(p.x, p.y - 34, 22, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(p.x, p.y - 34, 22, -Math.PI / 2, -Math.PI / 2 + state.gatherProgress * Math.PI * 2); ctx.stroke();
    }
  }

  /** Small vector icons for the HUD (drawn, never emoji: headless browsers
   *  often have no emoji font, and tofu boxes would read as broken art). */
  function drawIcon(kind, x, y, s) {
    if (kind === 'wood') {
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath(); ctx.roundRect(x - s, y - s * 0.45, s * 2, s * 0.9, s * 0.4); ctx.fill();
      ctx.fillStyle = '#c89b6a';
      ctx.beginPath(); ctx.arc(x + s, y, s * 0.45, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6b4226';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x + s, y, s * 0.25, 0, Math.PI * 2); ctx.stroke();
    } else if (kind === 'stone') {
      ctx.fillStyle = '#8d99ae';
      ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.ellipse(x - s * 0.3, y - s * 0.3, s * 0.4, s * 0.2, -0.4, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'berry') {
      ctx.fillStyle = PALETTE.berry;
      ctx.beginPath(); ctx.arc(x - s * 0.5, y + s * 0.2, s * 0.45, 0, Math.PI * 2); ctx.arc(x + s * 0.5, y + s * 0.2, s * 0.45, 0, Math.PI * 2); ctx.arc(x, y - s * 0.4, s * 0.5, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'torch') {
      ctx.fillStyle = PALETTE.fireMid;
      ctx.beginPath(); ctx.moveTo(x - s * 0.5, y + s * 0.2); ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.9, x, y - s * 1.1); ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.9, x + s * 0.5, y + s * 0.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(x - s * 0.18, y + s * 0.2, s * 0.36, s * 0.7);
    }
  }

  function bar(x, y, w, h, frac, fill, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.roundRect(x - 4, y - 4, w + 8, h + 8, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 5); ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w * Math.min(1, frac)), h, 5); ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  }

  function drawHud(state, screen, best, muted) {
    const p = state.player;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // Top-left: health and hunger.
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath(); ctx.roundRect(14, 12, 300, 86, 12); ctx.fill();
    bar(24, 22, 260, 20, p.health / PLAYER.maxHealth, p.health < 30 ? '#e63946' : '#70c24a', `HP  ${Math.ceil(p.health)} / 100`);
    bar(24, 54, 260, 20, p.hunger / PLAYER.maxHunger, p.hunger < 25 ? '#ef8354' : '#f4a259', `FOOD  ${Math.ceil(p.hunger)} / 100`);
    // Top-centre: day, phase and the hint line.
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath(); ctx.roundRect(VIEW.width / 2 - 160, 12, 320, 58, 12); ctx.fill();
    const phase = state.phaseName;
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`Day ${state.day} · ${phase}`, VIEW.width / 2, 38);
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(state.day === 1 && phase !== 'night' ? 'Build a fire before night' : phase === 'night' ? 'Wolves hunt — stay in the firelight' : `Days survived: ${state.day} · Best: ${best}`, VIEW.width / 2, 58);
    // Top-right: score.
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath(); ctx.roundRect(VIEW.width - 214, 12, 200, 58, 12); ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 16px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`Gathered ${state.gathered}`, VIEW.width - 28, 36);
    ctx.fillText(`Built ${state.built}`, VIEW.width - 28, 58);
    ctx.textAlign = 'left';
    // Bottom: inventory slots and crafting.
    const slots = [
      { key: 'wood', label: 'Wood', icon: 'wood', count: state.inventory.wood },
      { key: 'stone', label: 'Stone', icon: 'stone', count: state.inventory.stone },
      { key: 'berry', label: 'Berry', icon: 'berry', count: state.inventory.berry, hint: 'Q eat' },
      { key: 'torch', label: 'Torch', icon: 'torch', count: state.inventory.torch },
    ];
    const slotW = 92;
    const slotX = 14;
    const slotY = VIEW.height - 86;
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath(); ctx.roundRect(slotX - 6, slotY - 8, slots.length * (slotW + 8) + 6, 84, 12); ctx.fill();
    slots.forEach((s, i) => {
      const x = slotX + i * (slotW + 8);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.roundRect(x, slotY, slotW, 68, 8); ctx.fill();
      drawIcon(s.icon, x + slotW / 2, slotY + 22, 11);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `700 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${s.count}`, x + slotW / 2, slotY + 50);
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `500 11px ${FONT}`;
      ctx.fillText(s.hint ?? s.label, x + slotW / 2, slotY + 64);
      ctx.textAlign = 'left';
    });
    // Crafting buttons (mouse-clickable; keys 1-3 work too).
    const crafts = [
      { key: '1', name: 'Campfire', cost: `${COSTS.campfire.wood} wood · ${COSTS.campfire.stone} stone`, afford: state.canAffordCampfire },
      { key: '2', name: 'Shelter', cost: `${COSTS.shelter.wood} wood · ${COSTS.shelter.stone} stone`, afford: state.canAffordShelter },
      { key: '3', name: 'Torch', cost: `${COSTS.torch.wood} wood · ${COSTS.torch.berry} berry`, afford: state.canAffordTorch },
    ];
    const craftW = 132;
    const craftX = VIEW.width - 14 - crafts.length * (craftW + 8);
    const craftY = VIEW.height - 86;
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath(); ctx.roundRect(craftX - 6, craftY - 8, crafts.length * (craftW + 8) + 6, 84, 12); ctx.fill();
    crafts.forEach((c, i) => {
      const x = craftX + i * (craftW + 8);
      ctx.fillStyle = c.afford ? 'rgba(255, 209, 102, 0.22)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath(); ctx.roundRect(x, craftY, craftW, 68, 8); ctx.fill();
      ctx.strokeStyle = c.afford ? '#ffd166' : 'rgba(255,255,255,0.15)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(x, craftY, craftW, 68, 8); ctx.stroke();
      ctx.fillStyle = c.afford ? PALETTE.hudText : PALETTE.hudMuted;
      ctx.font = `700 14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`[${c.key}] ${c.name}`, x + craftW / 2, craftY + 26);
      ctx.font = `500 12px ${FONT}`;
      ctx.fillText(c.cost, x + craftW / 2, craftY + 48);
    });
    // Toast message.
    if (state.message) {
      ctx.font = `600 16px ${FONT}`;
      const w = ctx.measureText(state.message).width + 28;
      ctx.fillStyle = 'rgba(12,18,24,0.8)';
      ctx.beginPath(); ctx.roundRect(VIEW.width / 2 - w / 2, VIEW.height - 132, w, 34, 10); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.textAlign = 'center';
      ctx.fillText(state.message, VIEW.width / 2, VIEW.height - 109);
    }
    // Mute state, bottom-centre in its own pill, clear of both HUD panels.
    // (Recorded fix: the old bare text at the very bottom edge was clipped
    // in headless screenshots — the pill sits 30px up with an alphabetic
    // baseline, so it can never run off the canvas.)
    const muteLabel = muted ? 'M — sound off' : 'M — sound on';
    ctx.font = `500 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const muteW = ctx.measureText(muteLabel).width + 24;
    ctx.fillStyle = 'rgba(12, 18, 24, 0.72)';
    ctx.beginPath(); ctx.roundRect(VIEW.width / 2 - muteW / 2, VIEW.height - 42, muteW, 24, 8); ctx.fill();
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(muteLabel, VIEW.width / 2, VIEW.height - 25);
    ctx.textAlign = 'left';
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(8, 12, 18, 0.6)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `700 44px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('Paused', VIEW.width / 2, VIEW.height / 2 - 10);
      ctx.font = `500 18px ${FONT}`;
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.fillText('Press P or Space to keep surviving', VIEW.width / 2, VIEW.height / 2 + 28);
      ctx.textAlign = 'left';
    }
  }

  function drawTitle(state, best, daylight, phase) {
    ctx.fillStyle = 'rgba(8, 12, 18, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText('· A SURVIVAL GAME ·', VIEW.width / 2, 148);
    ctx.fillStyle = '#f4f1de';
    ctx.font = `700 84px ${FONT}`;
    ctx.fillText('EMBERWOOD', VIEW.width / 2, 232);
    ctx.font = `500 21px ${FONT}`;
    ctx.fillStyle = '#e8e0c8';
    ctx.fillText('One forager. One clearing. Night is coming.', VIEW.width / 2, 272);
    ctx.font = `500 17px ${FONT}`;
    ctx.fillStyle = '#cfd6c2';
    ctx.fillText('WASD / arrows — move      E / click — gather      1 / 2 / 3 — build fire, shelter, torch      Q — eat berries', VIEW.width / 2, 330);
    ctx.fillText('Gather wood, stone and berries by day. Light a campfire before dark — wolves hunt at night.', VIEW.width / 2, 360);
    ctx.fillStyle = '#ffd166';
    ctx.font = `700 22px ${FONT}`;
    const pulse = 0.75 + 0.25 * Math.sin(state.time * 3);
    ctx.globalAlpha = pulse;
    ctx.fillText('Press Space or click to start', VIEW.width / 2, 428);
    ctx.globalAlpha = 1;
    if (best > 0) {
      ctx.fillStyle = '#cfd6c2';
      ctx.font = `500 16px ${FONT}`;
      ctx.fillText(`Best run: ${best} day${best === 1 ? '' : 's'} survived`, VIEW.width / 2, 466);
    }
    ctx.textAlign = 'left';
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(8, 10, 16, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e63946';
    ctx.font = `700 64px ${FONT}`;
    ctx.fillText('The forest keeps you', VIEW.width / 2, 268);
    ctx.fillStyle = '#f4f1de';
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(state.runSummary, VIEW.width / 2, 322);
    ctx.fillStyle = '#cfd6c2';
    ctx.font = `500 17px ${FONT}`;
    ctx.fillText(`Best run: ${Math.max(best, state.day)} day${Math.max(best, state.day) === 1 ? '' : 's'} survived`, VIEW.width / 2, 360);
    ctx.fillStyle = '#ffd166';
    ctx.font = `700 20px ${FONT}`;
    const pulse = 0.75 + 0.25 * Math.sin(state.time * 3);
    ctx.globalAlpha = pulse;
    ctx.fillText('Press R or click to try again', VIEW.width / 2, 420);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  /** Clickable HUD zones, in canvas pixels: craft buttons and the berry slot. */
  function hudZones() {
    const craftW = 132;
    const craftX = VIEW.width - 14 - 3 * (craftW + 8);
    const craftY = VIEW.height - 86;
    return {
      crafts: [
        { kind: 'campfire', x: craftX, y: craftY, w: craftW, h: 68 },
        { kind: 'shelter', x: craftX + craftW + 8, y: craftY, w: craftW, h: 68 },
        { kind: 'torch', x: craftX + 2 * (craftW + 8), y: craftY, w: craftW, h: 68 },
      ],
      berrySlot: { x: 14 + 2 * (92 + 8), y: VIEW.height - 86, w: 92, h: 68 },
    };
  }

  return {
    hudZones,
    draw(worldState, screen, best, muted) {
      const state = worldState;
      const daylight = state.daylight;
      const phase = state.phaseName;
      const cam = cameraFor(state);
      // Sky and sun/moon are screen-space, behind the world.
      ctx.fillStyle = skyGradient(daylight, phase);
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawStars(daylight, state.time);
      drawSunMoon(state.dayProgress, phase, daylight);
      drawGround(cam, daylight);
      // World space.
      ctx.save();
      ctx.translate(-cam.x, -cam.y);
      const drawables = [];
      for (const r of state.resources) drawables.push({ y: r.y, draw: () => {
        if (r.kind === 'tree') drawTree(r, daylight, state.time);
        else if (r.kind === 'rock') drawRock(r, daylight);
        else if (r.kind === 'bush') drawBush(r, daylight, state.time);
        else if (r.kind === 'mushroom') {
          ctx.fillStyle = '#8ecae6';
          ctx.globalAlpha = 0.5 + 0.4 * Math.sin(state.time * 2 + r.x);
          ctx.beginPath(); ctx.arc(r.x, r.y - 6, r.size * 0.7, Math.PI, 0); ctx.fill();
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#e8f6ff';
          ctx.fillRect(r.x - 1.5, r.y - 6, 3, 7);
        } else if (r.kind === 'flower') {
          ctx.fillStyle = phase === 'night' ? '#9bf6ff' : '#ffafcc';
          ctx.globalAlpha = phase === 'night' ? 0.85 : 0.9;
          ctx.beginPath(); ctx.arc(r.x, r.y - 4, r.size * 0.55, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
        }
      } });
      for (const s of state.structures) drawables.push({ y: s.y, draw: () => {
        if (s.kind === 'campfire') drawCampfire(s, state.time, daylight);
        else drawShelter(s, daylight);
      } });
      for (const w of state.wolves) drawables.push({ y: w.y, draw: () => drawWolf(w, daylight, state.time) });
      drawables.push({ y: state.player.y, draw: () => drawPlayer(state.player, state, state.time, daylight) });
      drawables.sort((a, b) => a.y - b.y);
      for (const d of drawables) d.draw();
      // Particles and floating pickups.
      for (const pt of state.particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.max);
        ctx.fillStyle = pt.colour;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.font = `700 15px ${FONT}`;
      ctx.textAlign = 'center';
      for (const f of state.floaters) {
        ctx.globalAlpha = Math.min(1, f.life);
        ctx.fillStyle = f.colour;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
      ctx.restore();
      // Night darkness: a vignette that lifts around the player and fires.
      if (daylight < 0.85) {
        const dark = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.32, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.95);
        dark.addColorStop(0, 'rgba(6, 10, 26, 0)');
        dark.addColorStop(1, `rgba(6, 10, 26, ${(0.85 - daylight) * 0.55})`);
        ctx.fillStyle = dark;
        ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      }
      drawHud(state, screen, best, muted);
      if (screen === SCREEN_TITLE) drawTitle(state, best, daylight, phase);
      if (screen === SCREEN_OVER) drawOver(state, best);
    },
  };
}
