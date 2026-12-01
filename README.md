# emberwood

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/minorCoder/emberwood/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/minorCoder/emberwood/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Emberwood is a complete original survival game: a lone forager in a glowing forest clearing gathers wood, stone and berries by day, builds a campfire, a shelter and torches, and keeps the wolves at bay through the night until dawn. Health and hunger, a four-slot inventory, crafting, a full day/night cycle and synthesised WebAudio sound — all drawn in code, no external assets.

## How to play

- **WASD / arrow keys** — move. **E** (hold) or **mouse click** — gather from a tree, rock or berry bush nearby.
- **1** — build a campfire (5 wood, 2 stone). **2** — build a shelter (8 wood, 4 stone). **3** — craft a torch (2 wood, 1 berry). Crafting buttons are clickable too.
- **Q** — eat a berry (+18 hunger). **P / Esc** — pause. **M** — mute. **R** — restart after game over.
- Hunger drains all day and faster at night; an empty belly eats your health. Wolves hunt at night and shy away from campfire glow, torchlight and shelter. Standing by a fire or in a shelter slowly heals you. Each dawn the clearing regrows and the wolves flee — survive as many days as you can.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests: `game/index.html` and its ES modules play offline from static files.

## Screenshots

`shots.json` lists the four staged scenes (`?shot=start|day|fire|night` with `&seed=7`); each is a real render of the game's own code, played forward by an autopilot under the real rules.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
