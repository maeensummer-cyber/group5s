# Park & Evade

A browser-based top-down car game: sneak your car into the parking spot while the police patrol and chase you down.

## How to play

Open `index.html` in a browser (no build step, no dependencies).

- **Drive:** Arrow keys or WASD
- **Brake / Reverse:** Down / S
- **Handbrake:** Space
- **Pause:** P or Esc

Get your car fully inside the dashed **P** zone, line it up straight, and hold still for about a second to park. Avoid the police detection radius (their patrol circle) — if they spot you they'll give chase, and touching your car ends the attempt. Crashing into parked cars/obstacles also costs you a life.

You have 3 lives and a countdown timer per level. Every level shrinks the time limit and the parking spot, adds more/faster police, and adds more obstacles — so it gets harder as you go.

## Files

- `index.html` — page structure and menu overlays
- `style.css` — styling
- `game.js` — all game logic (physics, AI, rendering, levels)
