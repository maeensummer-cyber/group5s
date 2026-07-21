# 🩸 Castle Escape — Horror Puzzle Game

You are trapped in a cursed castle with a monster that hunts you in the dark.
Explore the maze, **collect all the keys**, then reach the glowing gate to
escape — before the beast catches you.

## How to play

Open `index.html` in any modern browser. No build step, no dependencies.

### Goal
1. Search the pitch-black castle for **4 keys** (they glow faintly in the dark).
2. Once all keys are found, the exit **gate unlocks** and glows green.
3. Reach the gate to **escape**.

### Controls
| | Move |
|---|---|
| **Player 1** | `W` `A` `S` `D` |
| **Player 2** *(Party mode)* | `↑` `↓` `←` `→` |

### Modes
- **Solo** — one survivor.
- **Party · 2 Players** — co-op on the same keyboard. If one player dies, the
  other can still finish the escape.

### The Beast
Choose how aggressively the monster hunts: **Lurking**, **Hunting**, or **Relentless**.
It chases the nearest living player through the maze. If it touches you...

## Horror features
- 🎭 **Jumpscares** — a hand-drawn monster face slams the screen when you die
  (SVG art, not an emoji).
- 🩸 **Blood** — splatters on death, screen-wide blood, and dripping blood overlays.
- 📳 **Screen shake** — the whole screen shakes on death and when the beast is close.
- 🔦 **Fog of war** — you only see a small circle of light around you.
- 🔊 **Procedural audio** — ambient drone, a heartbeat that races as the monster
  nears, and a scream on the jumpscare (Web Audio — no files needed).

## Files
- `index.html` — markup & screens
- `style.css` — atmosphere, shake, blood, jumpscare styling
- `game.js` — maze generation, monster AI, movement, effects, audio
