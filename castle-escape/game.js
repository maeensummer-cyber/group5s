/* ============================================================
   CASTLE ESCAPE — a co-op horror / puzzle escape game
   Vanilla JS + Canvas. No dependencies.
   ============================================================ */

(() => {
  "use strict";

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const menu = $("menu");
  const gameScreen = $("game");
  const endScreen = $("end");
  const canvas = $("canvas");
  const ctx = canvas.getContext("2d");
  const shakeEl = $("shake");
  const bloodLayer = $("blood-layer");
  const bloodDrips = $("blood-drips");
  const proximityEl = $("proximity");
  const jumpscareEl = $("jumpscare");
  const jsFace = $("js-face");

  // ---------- CONFIG ----------
  const TILE = 32;
  const COLS = 29;               // odd for maze generation
  const ROWS = 19;               // odd for maze generation
  const W = COLS * TILE;
  const H = ROWS * TILE;
  canvas.width = W;
  canvas.height = H;

  const DIFF = {
    //  monster = chase speed, sight = player light radius,
    //  repath = frames between path updates, sense = how many tiles away
    //  the monster can spot a player (only with direct line of sight).
    slow:   { monster: 1.35, sight: 4.2, repath: 34, sense: 2.5 },
    normal: { monster: 1.75, sight: 5.2, repath: 26, sense: 3.5 },
    fast:   { monster: 2.15, sight: 7.0, repath: 18, sense: 4.5 },
  };

  const PLAYER_SPEED = 2.35;
  const KEYS_NEEDED = 4;

  // Two-player control schemes. Some keyboards physically can't register
  // one player's keys while another player holds keys down ("ghosting"),
  // so we offer alternatives the player can switch between.
  const SCHEMES = [
    {
      p1: { up: "w", down: "s", left: "a", right: "d" },
      p2: { up: "arrowup", down: "arrowdown", left: "arrowleft", right: "arrowright" },
      p1label: "W A S D", p2label: "↑ ↓ ← →",
    },
    {
      p1: { up: "w", down: "s", left: "a", right: "d" },
      p2: { up: "i", down: "k", left: "j", right: "l" },
      p1label: "W A S D", p2label: "I J K L",
    },
    {
      p1: { up: "e", down: "d", left: "s", right: "f" },
      p2: { up: "i", down: "k", left: "j", right: "l" },
      p1label: "E S D F", p2label: "I J K L",
    },
  ];

  // ---------- STATE ----------
  let state = {
    mode: 1,
    diff: "normal",
    scheme: 0,
    grid: null,          // 1 = wall, 0 = floor
    players: [],
    monster: null,
    keys: [],
    exit: null,
    keysCollected: 0,
    running: false,
    won: false,
    frame: 0,
    heartLevel: 0,
  };

  // offscreen darkness mask for fog-of-war lighting
  const dark = document.createElement("canvas");
  dark.width = W; dark.height = H;
  const darkCtx = dark.getContext("2d");

  // canvas blood stains (persist across frames)
  const stains = document.createElement("canvas");
  stains.width = W; stains.height = H;
  const stainsCtx = stains.getContext("2d");

  // ---------- INPUT ----------
  const keysDown = {};
  window.addEventListener("keydown", (e) => {
    keysDown[e.key.toLowerCase()] = true;
    if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(e.key.toLowerCase())) {
      if (state.running) e.preventDefault();
    }
  });
  window.addEventListener("keyup", (e) => { keysDown[e.key.toLowerCase()] = false; });

  // ============================================================
  //  MAZE GENERATION  (recursive backtracker)
  // ============================================================
  function generateMaze() {
    const g = [];
    for (let y = 0; y < ROWS; y++) {
      g.push(new Array(COLS).fill(1));
    }
    const stack = [];
    const sx = 1, sy = 1;
    g[sy][sx] = 0;
    stack.push([sx, sy]);
    const dirs = [[0, -2], [0, 2], [-2, 0], [2, 0]];

    while (stack.length) {
      const [cx, cy] = stack[stack.length - 1];
      const options = [];
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        if (nx > 0 && nx < COLS - 1 && ny > 0 && ny < ROWS - 1 && g[ny][nx] === 1) {
          options.push([nx, ny, dx, dy]);
        }
      }
      if (options.length) {
        const [nx, ny, dx, dy] = options[(Math.random() * options.length) | 0];
        g[cy + dy / 2][cx + dx / 2] = 0;
        g[ny][nx] = 0;
        stack.push([nx, ny]);
      } else {
        stack.pop();
      }
    }

    // knock out some extra walls so it's less of a perfect maze
    // (more loops = more escape routes = tense but fair)
    let extra = 34;
    while (extra > 0) {
      const x = 1 + ((Math.random() * (COLS - 2)) | 0);
      const y = 1 + ((Math.random() * (ROWS - 2)) | 0);
      if (g[y][x] === 1) {
        // only remove if it connects two floors (avoid opening the border)
        const floors = [[0,1],[0,-1],[1,0],[-1,0]].filter(([dx,dy]) => g[y+dy] && g[y+dy][x+dx] === 0).length;
        if (floors >= 2) { g[y][x] = 0; extra--; }
        else extra--;
      }
    }
    return g;
  }

  function isFloor(cx, cy) {
    return state.grid[cy] && state.grid[cy][cx] === 0;
  }

  function randomFloorCell() {
    for (let i = 0; i < 800; i++) {
      const x = 1 + ((Math.random() * (COLS - 2)) | 0);
      const y = 1 + ((Math.random() * (ROWS - 2)) | 0);
      if (isFloor(x, y)) return { x, y };
    }
    return { x: 1, y: 1 };
  }

  function cellDist(ax, ay, bx, by) {
    return Math.abs(ax - bx) + Math.abs(ay - by);
  }

  // ============================================================
  //  SETUP LEVEL
  // ============================================================
  function setupLevel() {
    state.grid = generateMaze();
    stainsCtx.clearRect(0, 0, W, H);
    bloodLayer.innerHTML = "";

    // players spawn top-left area
    state.players = [];
    const scheme = SCHEMES[state.scheme] || SCHEMES[0];
    // Solo always uses WASD for P1; the alternate schemes only matter in co-op.
    const p1controls = state.mode === 2 ? scheme.p1 : SCHEMES[0].p1;
    const p1cell = { x: 1, y: 1 };
    state.players.push(makePlayer(0, p1cell, "#4fc3f7", "P1", p1controls));
    if (state.mode === 2) {
      const p2cell = { x: 1, y: 3 };
      const c2 = isFloor(p2cell.x, p2cell.y) ? p2cell : { x: 3, y: 1 };
      state.players.push(makePlayer(1, c2, "#ffd54f", "P2", scheme.p2));
    }

    // exit gate: far corner from spawn
    state.exit = { x: COLS - 2, y: ROWS - 2 };
    if (!isFloor(state.exit.x, state.exit.y)) {
      const c = nearestFloor(COLS - 2, ROWS - 2);
      state.exit = c;
    }

    // keys: spread far from spawn and from each other
    state.keys = [];
    let attempts = 0;
    while (state.keys.length < KEYS_NEEDED && attempts < 4000) {
      attempts++;
      const c = randomFloorCell();
      if (cellDist(c.x, c.y, 1, 1) < 6) continue;
      if (cellDist(c.x, c.y, state.exit.x, state.exit.y) < 3) continue;
      if (state.keys.some((k) => cellDist(k.x, k.y, c.x, c.y) < 4)) continue;
      state.keys.push({ x: c.x, y: c.y, taken: false });
    }

    // monster spawns far from players
    let mcell = randomFloorCell();
    for (let i = 0; i < 200; i++) {
      const c = randomFloorCell();
      if (cellDist(c.x, c.y, 1, 1) > 14) { mcell = c; break; }
    }
    state.monster = {
      x: mcell.x * TILE + TILE / 2,
      y: mcell.y * TILE + TILE / 2,
      r: TILE * 0.42,
      path: [],
      repath: 0,
      wobble: 0,
      mode: "wander",     // "wander" | "chase"
      wanderTarget: null, // random cell it's shuffling toward
      lastSeen: null,     // last cell it actually saw a player in
      lostTimer: 0,       // frames it keeps chasing after losing sight
    };

    state.keysCollected = 0;
    state.won = false;
    state.frame = 0;
    state.heartLevel = 0;

    $("keys-total").textContent = KEYS_NEEDED;
    $("keys-collected").textContent = 0;
    $("hud-status").textContent = "FIND THE KEYS";
    updateLifePills();
  }

  function nearestFloor(cx, cy) {
    let best = null, bd = 1e9;
    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLS - 1; x++) {
        if (isFloor(x, y)) {
          const d = cellDist(x, y, cx, cy);
          if (d < bd) { bd = d; best = { x, y }; }
        }
      }
    }
    return best || { x: 1, y: 1 };
  }

  function makePlayer(id, cell, color, label, controls) {
    return {
      id, color, label, controls,
      x: cell.x * TILE + TILE / 2,
      y: cell.y * TILE + TILE / 2,
      r: TILE * 0.30,
      alive: true,
      hasKey: false,
      facing: 1,
      step: 0,
    };
  }

  // ============================================================
  //  COLLISION
  // ============================================================
  function canBeAt(x, y, r) {
    // check bounding box corners against wall cells
    const pts = [
      [x - r, y - r], [x + r, y - r],
      [x - r, y + r], [x + r, y + r],
      [x, y - r], [x, y + r], [x - r, y], [x + r, y],
    ];
    for (const [px, py] of pts) {
      const cx = Math.floor(px / TILE);
      const cy = Math.floor(py / TILE);
      if (!isFloor(cx, cy)) return false;
    }
    return true;
  }

  function moveEntity(ent, dx, dy, speed) {
    if (dx === 0 && dy === 0) return false;
    const len = Math.hypot(dx, dy) || 1;
    const vx = (dx / len) * speed;
    const vy = (dy / len) * speed;
    let moved = false;
    if (canBeAt(ent.x + vx, ent.y, ent.r)) { ent.x += vx; moved = true; }
    if (canBeAt(ent.x, ent.y + vy, ent.r)) { ent.y += vy; moved = true; }
    return moved;
  }

  // ============================================================
  //  MONSTER PATHFINDING (BFS on grid)
  // ============================================================
  function bfsNextStep(fromCell, toCell) {
    const key = (x, y) => y * COLS + x;
    const visited = new Uint8Array(COLS * ROWS);
    const prev = new Int32Array(COLS * ROWS).fill(-1);
    const q = [fromCell];
    visited[key(fromCell.x, fromCell.y)] = 1;
    const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    let found = false;
    while (q.length) {
      const cur = q.shift();
      if (cur.x === toCell.x && cur.y === toCell.y) { found = true; break; }
      for (const [dx, dy] of dirs) {
        const nx = cur.x + dx, ny = cur.y + dy;
        if (isFloor(nx, ny) && !visited[key(nx, ny)]) {
          visited[key(nx, ny)] = 1;
          prev[key(nx, ny)] = key(cur.x, cur.y);
          q.push({ x: nx, y: ny });
        }
      }
    }
    if (!found) return null;
    // walk back from target to the first step after start
    let cur = key(toCell.x, toCell.y);
    const startKey = key(fromCell.x, fromCell.y);
    const path = [];
    while (cur !== startKey && cur !== -1) {
      path.push({ x: cur % COLS, y: (cur / COLS) | 0 });
      cur = prev[cur];
    }
    path.reverse();
    return path;
  }

  // clear line of sight between two cells? (Bresenham — blocked by any wall)
  function losClear(a, b) {
    let x = a.x, y = a.y;
    const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
    const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
    let err = dx - dy;
    for (let i = 0; i < 200; i++) {
      if (!isFloor(x, y)) return false;
      if (x === b.x && y === b.y) return true;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
    return false;
  }

  function updateMonster() {
    const m = state.monster;
    const alive = state.players.filter((p) => p.alive);
    if (!alive.length) return;
    const conf = DIFF[state.diff];
    const mCell = { x: Math.floor(m.x / TILE), y: Math.floor(m.y / TILE) };

    // Can the beast actually SEE anyone? It only reacts to a player that is
    // both close (within its short sense range) AND in direct line of sight.
    // The rest of the time it has no idea where you are.
    let seen = null, sd = 1e9;
    for (const p of alive) {
      const d = Math.hypot(p.x - m.x, p.y - m.y);
      if (d / TILE <= conf.sense) {
        const pc = { x: Math.floor(p.x / TILE), y: Math.floor(p.y / TILE) };
        if (losClear(mCell, pc) && d < sd) { sd = d; seen = p; }
      }
    }

    if (seen) {
      m.mode = "chase";
      m.lastSeen = { x: Math.floor(seen.x / TILE), y: Math.floor(seen.y / TILE) };
      m.lostTimer = 40;            // brief pursuit toward where it last saw you
    } else if (m.mode === "chase") {
      if (--m.lostTimer <= 0) {    // then it loses interest and wanders off
        m.mode = "wander";
        m.wanderTarget = null;
        m.path = [];
      }
    }

    // pick a route
    m.repath--;
    if (m.repath <= 0 || !m.path || !m.path.length) {
      let to;
      if (m.mode === "chase" && m.lastSeen) {
        to = m.lastSeen;
      } else {
        // aimless wandering: shuffle toward a random spot, repick on arrival
        if (!m.wanderTarget ||
            (mCell.x === m.wanderTarget.x && mCell.y === m.wanderTarget.y)) {
          m.wanderTarget = randomFloorCell();
        }
        to = m.wanderTarget;
      }
      m.path = bfsNextStep(mCell, to) || [];
      m.repath = conf.repath;
      if (!m.path.length) m.wanderTarget = null; // stuck — repick next tick
    }

    // follow path — a slow oblivious shuffle when wandering, a lunge when chasing
    const speed = m.mode === "chase" ? conf.monster : conf.monster * 0.55;
    if (m.path.length) {
      const next = m.path[0];
      const tx = next.x * TILE + TILE / 2;
      const ty = next.y * TILE + TILE / 2;
      moveEntity(m, tx - m.x, ty - m.y, speed);
      if (Math.hypot(tx - m.x, ty - m.y) < 4) m.path.shift();
    }
    m.wobble += m.mode === "chase" ? 0.25 : 0.09;

    // catch players
    for (const p of alive) {
      if (Math.hypot(p.x - m.x, p.y - m.y) < p.r + m.r * 0.7) {
        killPlayer(p);
      }
    }
  }

  // ============================================================
  //  UPDATE PLAYERS
  // ============================================================
  function updatePlayers() {
    for (const p of state.players) {
      if (!p.alive) continue;
      let dx = 0, dy = 0;
      if (keysDown[p.controls.up]) dy -= 1;
      if (keysDown[p.controls.down]) dy += 1;
      if (keysDown[p.controls.left]) { dx -= 1; p.facing = -1; }
      if (keysDown[p.controls.right]) { dx += 1; p.facing = 1; }
      const moved = moveEntity(p, dx, dy, PLAYER_SPEED);
      if (moved) p.step += 0.3;

      // key pickup
      for (const k of state.keys) {
        if (!k.taken) {
          const kx = k.x * TILE + TILE / 2, ky = k.y * TILE + TILE / 2;
          if (Math.hypot(p.x - kx, p.y - ky) < p.r + TILE * 0.4) {
            k.taken = true;
            state.keysCollected++;
            $("keys-collected").textContent = state.keysCollected;
            sfxPickup();
            if (state.keysCollected >= KEYS_NEEDED) {
              $("hud-status").textContent = "REACH THE GATE — RUN!";
            }
          }
        }
      }

      // exit
      if (state.keysCollected >= KEYS_NEEDED) {
        const ex = state.exit.x * TILE + TILE / 2, ey = state.exit.y * TILE + TILE / 2;
        if (Math.hypot(p.x - ex, p.y - ey) < p.r + TILE * 0.5) {
          winGame();
        }
      }
    }
  }

  // ============================================================
  //  DEATH + JUMPSCARE
  // ============================================================
  let jumpscareActive = false;

  function killPlayer(p) {
    if (!p.alive) return;
    p.alive = false;
    updateLifePills();
    spawnBloodAt(p.x, p.y);
    triggerJumpscare();

    const anyAlive = state.players.some((pp) => pp.alive);
    if (!anyAlive) {
      setTimeout(() => endGame(false), 1150);
    }
  }

  function triggerJumpscare() {
    if (jumpscareActive) return;
    jumpscareActive = true;
    jsFace.innerHTML = MONSTER_FACE_SVG;
    jumpscareEl.classList.remove("hidden");
    hardShake();
    screenBlood();
    sfxScream();
    setTimeout(() => {
      jumpscareEl.classList.add("hidden");
      jumpscareActive = false;
    }, 1100);
  }

  // ============================================================
  //  EFFECTS: shake, blood
  // ============================================================
  function shake() {
    shakeEl.classList.remove("shaking");
    void shakeEl.offsetWidth;
    shakeEl.classList.add("shaking");
  }
  function hardShake() {
    shakeEl.classList.remove("shaking-hard");
    void shakeEl.offsetWidth;
    shakeEl.classList.add("shaking-hard");
    setTimeout(() => shakeEl.classList.remove("shaking-hard"), 600);
  }

  function spawnBloodAt(px, py) {
    // permanent stains on the canvas floor
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = Math.random() * TILE * 1.6;
      const rx = px + Math.cos(a) * dist;
      const ry = py + Math.sin(a) * dist;
      const rad = 2 + Math.random() * 7;
      stainsCtx.fillStyle = `rgba(${120 + (Math.random() * 60 | 0)},0,0,${0.5 + Math.random() * 0.4})`;
      stainsCtx.beginPath();
      stainsCtx.arc(rx, ry, rad, 0, Math.PI * 2);
      stainsCtx.fill();
    }
    // DOM splatters over the canvas for extra punch
    const wrapRect = canvas.getBoundingClientRect();
    const scale = wrapRect.width / W;
    for (let i = 0; i < 14; i++) {
      const s = document.createElement("div");
      s.className = "splat";
      const size = (8 + Math.random() * 40);
      s.style.width = s.style.height = size + "px";
      s.style.left = (px * scale + (Math.random() - 0.5) * 120) + "px";
      s.style.top = (py * scale + (Math.random() - 0.5) * 120) + "px";
      s.style.animationDelay = (Math.random() * 0.15) + "s";
      bloodLayer.appendChild(s);
    }
  }

  function screenBlood() {
    const sb = document.createElement("div");
    sb.className = "screen-blood show";
    document.body.appendChild(sb);
    setTimeout(() => sb.remove(), 2500);
    // dripping blood from top
    for (let i = 0; i < 12; i++) {
      const d = document.createElement("div");
      d.className = "drip";
      d.style.left = (Math.random() * 100) + "vw";
      d.style.height = (40 + Math.random() * 160) + "px";
      d.style.width = (4 + Math.random() * 8) + "px";
      d.style.animationDuration = (1.2 + Math.random() * 1.8) + "s";
      d.style.animationDelay = (Math.random() * 0.4) + "s";
      bloodDrips.appendChild(d);
      setTimeout(() => d.remove(), 3600);
    }
  }

  // ============================================================
  //  AUDIO  (procedural — no files)
  // ============================================================
  let audioCtx = null;
  let droneNodes = null;
  function initAudio() {
    if (audioCtx) return;
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { audioCtx = null; }
  }

  function startDrone() {
    if (!audioCtx) return;
    stopDrone();
    const gain = audioCtx.createGain();
    gain.gain.value = 0.05;
    gain.connect(audioCtx.destination);
    const o1 = audioCtx.createOscillator();
    o1.type = "sine"; o1.frequency.value = 55;
    const o2 = audioCtx.createOscillator();
    o2.type = "sine"; o2.frequency.value = 58.7; // slow beat
    o1.connect(gain); o2.connect(gain);
    o1.start(); o2.start();
    droneNodes = { gain, o1, o2 };
  }
  function stopDrone() {
    if (droneNodes) {
      try { droneNodes.o1.stop(); droneNodes.o2.stop(); } catch (e) {}
      droneNodes = null;
    }
  }

  function sfxPickup() {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(880, t);
    o.frequency.exponentialRampToValueAtTime(1320, t + 0.12);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t); o.stop(t + 0.26);
  }

  let lastHeart = 0;
  function heartbeat(intensity) {
    if (!audioCtx) return;
    const now = performance.now();
    const interval = 900 - intensity * 520; // faster when closer
    if (now - lastHeart < interval) return;
    lastHeart = now;
    const t = audioCtx.currentTime;
    const thump = (delay) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(70, t + delay);
      o.frequency.exponentialRampToValueAtTime(35, t + delay + 0.14);
      g.gain.setValueAtTime(0.0001, t + delay);
      g.gain.linearRampToValueAtTime(0.14 + intensity * 0.14, t + delay + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.18);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t + delay); o.stop(t + delay + 0.2);
    };
    thump(0); thump(0.18);
  }

  function sfxScream() {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    // noise burst
    const dur = 0.9;
    const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * dur, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    const nf = audioCtx.createBiquadFilter();
    nf.type = "bandpass"; nf.frequency.value = 1200; nf.Q.value = 0.7;
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(0.5, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + dur);
    noise.connect(nf); nf.connect(ng); ng.connect(audioCtx.destination);
    noise.start(t);

    // dissonant shriek
    [520, 660, 990].forEach((f, i) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(f * 1.5, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.8);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + 0.85);
    });
  }

  // ============================================================
  //  RENDER
  // ============================================================
  function render() {
    // floor + walls
    ctx.fillStyle = "#0a0708";
    ctx.fillRect(0, 0, W, H);

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const px = x * TILE, py = y * TILE;
        if (state.grid[y][x] === 1) {
          // wall — stone block
          ctx.fillStyle = "#191316";
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = "#221a1e";
          ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 3);
          ctx.strokeStyle = "#0c0709";
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        } else {
          // floor — cracked flagstones
          ctx.fillStyle = ((x + y) & 1) ? "#141013" : "#171215";
          ctx.fillRect(px, py, TILE, TILE);
        }
      }
    }

    // blood stains layer
    ctx.drawImage(stains, 0, 0);

    // exit gate
    drawExit();

    // keys
    for (const k of state.keys) {
      if (!k.taken) drawKey(k.x * TILE + TILE / 2, k.y * TILE + TILE / 2);
    }

    // monster
    drawMonster();

    // players
    for (const p of state.players) drawPlayer(p);

    // ---- fog of war lighting ----
    darkCtx.clearRect(0, 0, W, H);
    darkCtx.fillStyle = "rgba(0,0,0,0.94)";
    darkCtx.fillRect(0, 0, W, H);
    darkCtx.globalCompositeOperation = "destination-out";
    const sight = DIFF[state.diff].sight * TILE;
    for (const p of state.players) {
      if (!p.alive) continue;
      const grad = darkCtx.createRadialGradient(p.x, p.y, TILE * 0.4, p.x, p.y, sight);
      grad.addColorStop(0, "rgba(0,0,0,1)");
      grad.addColorStop(0.65, "rgba(0,0,0,0.85)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      darkCtx.fillStyle = grad;
      darkCtx.beginPath();
      darkCtx.arc(p.x, p.y, sight, 0, Math.PI * 2);
      darkCtx.fill();
    }
    darkCtx.globalCompositeOperation = "source-over";
    ctx.drawImage(dark, 0, 0);

    // exit beacon shows faintly through the dark
    drawExitBeacon();
  }

  function drawExit() {
    const ex = state.exit.x * TILE, ey = state.exit.y * TILE;
    const locked = state.keysCollected < KEYS_NEEDED;
    ctx.save();
    ctx.translate(ex + TILE / 2, ey + TILE / 2);
    // arch
    ctx.fillStyle = locked ? "#2a2024" : "#3a2a10";
    ctx.fillRect(-TILE * 0.5, -TILE * 0.5, TILE, TILE);
    ctx.fillStyle = locked ? "#120a0c" : "#5a3a10";
    ctx.beginPath();
    ctx.moveTo(-TILE * 0.36, TILE * 0.5);
    ctx.lineTo(-TILE * 0.36, -TILE * 0.15);
    ctx.arc(0, -TILE * 0.15, TILE * 0.36, Math.PI, 0);
    ctx.lineTo(TILE * 0.36, TILE * 0.5);
    ctx.closePath();
    ctx.fill();
    if (locked) {
      // lock symbol
      ctx.fillStyle = "#c81212";
      ctx.font = `${TILE * 0.5}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("🔒", 0, 0);
    }
    ctx.restore();
  }

  function drawExitBeacon() {
    const ex = state.exit.x * TILE + TILE / 2, ey = state.exit.y * TILE + TILE / 2;
    const unlocked = state.keysCollected >= KEYS_NEEDED;
    const pulse = 0.5 + 0.5 * Math.sin(state.frame * 0.08);
    const col = unlocked ? `rgba(120,255,150,${0.28 + pulse * 0.3})`
                         : `rgba(200,18,18,${0.12 + pulse * 0.12})`;
    const grad = ctx.createRadialGradient(ex, ey, 2, ex, ey, TILE * (unlocked ? 3.4 : 2.2));
    grad.addColorStop(0, col);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(ex - TILE * 4, ey - TILE * 4, TILE * 8, TILE * 8);
    if (unlocked) {
      ctx.fillStyle = `rgba(160,255,180,${0.6 + pulse * 0.4})`;
      ctx.font = `bold ${TILE * 0.5}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("EXIT", ex, ey - TILE * 0.7);
    }
  }

  function drawKey(x, y) {
    const bob = Math.sin(state.frame * 0.1 + x) * 2;
    ctx.save();
    ctx.translate(x, y + bob);
    // glow
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, TILE * 0.7);
    g.addColorStop(0, "rgba(255,213,79,0.5)");
    g.addColorStop(1, "rgba(255,213,79,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-TILE * 0.7, -TILE * 0.7, TILE * 1.4, TILE * 1.4);
    // key
    ctx.fillStyle = "#ffd54f";
    ctx.strokeStyle = "#a8791f";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -TILE * 0.14, TILE * 0.16, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -TILE * 0.14, TILE * 0.07, 0, Math.PI * 2);
    ctx.fillStyle = "#7a5a10";
    ctx.fill();
    ctx.fillStyle = "#ffd54f";
    ctx.fillRect(-TILE * 0.04, -TILE * 0.02, TILE * 0.08, TILE * 0.4);
    ctx.fillRect(-TILE * 0.04, TILE * 0.30, TILE * 0.14, TILE * 0.06);
    ctx.fillRect(-TILE * 0.04, TILE * 0.20, TILE * 0.12, TILE * 0.06);
    ctx.restore();
  }

  function drawPlayer(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    if (!p.alive) {
      // corpse — dark slumped shape with blood
      ctx.fillStyle = "#2a1a1a";
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 1.2, p.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    // little lantern-lit explorer
    const walk = Math.sin(p.step) * 2;
    // body
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(0, 0, p.r, 0, Math.PI * 2);
    ctx.fill();
    // hood/darker top
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.arc(0, -p.r * 0.3, p.r * 0.9, Math.PI, 0);
    ctx.fill();
    // eyes
    ctx.fillStyle = "#fff";
    ctx.fillRect(p.facing * 2 - 4, -2, 2.4, 3);
    ctx.fillRect(p.facing * 2 + 1, -2, 2.4, 3);
    // label
    ctx.fillStyle = p.color;
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "center";
    ctx.fillText(p.label, 0, -p.r - 4 + walk * 0.2);
    // key indicator
    if (state.keysCollected > 0) { /* handled by HUD */ }
    ctx.restore();
  }

  function drawMonster() {
    const m = state.monster;
    ctx.save();
    ctx.translate(m.x, m.y);
    const sway = Math.sin(m.wobble) * 3;
    // shadow aura
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, m.r * 2.4);
    g.addColorStop(0, "rgba(120,0,0,0.5)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-m.r * 2.4, -m.r * 2.4, m.r * 4.8, m.r * 4.8);
    // body — tall gaunt figure
    ctx.fillStyle = "#0d0a0b";
    ctx.beginPath();
    ctx.moveTo(-m.r * 0.8, m.r * 1.4);
    ctx.quadraticCurveTo(-m.r * 1.1 + sway, -m.r * 0.6, 0, -m.r * 1.5);
    ctx.quadraticCurveTo(m.r * 1.1 + sway, -m.r * 0.6, m.r * 0.8, m.r * 1.4);
    ctx.closePath();
    ctx.fill();
    // pale head
    ctx.fillStyle = "#c9bfae";
    ctx.beginPath();
    ctx.ellipse(sway * 0.5, -m.r * 0.8, m.r * 0.6, m.r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    // hollow eyes — blaze red only when it has actually spotted a player,
    // dull and grey while it wanders around cluelessly
    const hunting = m.mode === "chase";
    ctx.fillStyle = hunting ? "#c81212" : "#4a4038";
    ctx.shadowColor = hunting ? "#ff2020" : "transparent";
    ctx.shadowBlur = hunting ? 10 : 0;
    ctx.beginPath();
    ctx.arc(sway * 0.5 - m.r * 0.24, -m.r * 0.9, m.r * 0.13, 0, Math.PI * 2);
    ctx.arc(sway * 0.5 + m.r * 0.24, -m.r * 0.9, m.r * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // grim mouth
    ctx.fillStyle = "#1a0000";
    ctx.beginPath();
    ctx.ellipse(sway * 0.5, -m.r * 0.5, m.r * 0.22, m.r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    // claws
    ctx.strokeStyle = "#c9bfae";
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(m.r * 0.7, m.r * 0.6 + i * 4);
      ctx.lineTo(m.r * 1.15, m.r * 0.6 + i * 4 + 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ============================================================
  //  MONSTER FACE (jumpscare) — detailed SVG, not an emoji
  // ============================================================
  const MONSTER_FACE_SVG = `
<svg viewBox="0 0 400 400" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
  <defs>
    <radialGradient id="skin" cx="50%" cy="42%" r="62%">
      <stop offset="0%" stop-color="#e9e0cf"/>
      <stop offset="55%" stop-color="#b7a98f"/>
      <stop offset="100%" stop-color="#5c4f3d"/>
    </radialGradient>
    <radialGradient id="socket" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#000"/>
      <stop offset="70%" stop-color="#1a0000"/>
      <stop offset="100%" stop-color="#3a0808"/>
    </radialGradient>
    <radialGradient id="eye" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fff6b0"/>
      <stop offset="40%" stop-color="#ff3b1d"/>
      <stop offset="100%" stop-color="#6b0000"/>
    </radialGradient>
    <radialGradient id="mouth" cx="50%" cy="30%" r="80%">
      <stop offset="0%" stop-color="#5a0000"/>
      <stop offset="100%" stop-color="#0a0000"/>
    </radialGradient>
    <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="6"/></filter>
  </defs>

  <!-- gaunt skull-like head -->
  <path d="M200 20
           C 300 20 340 110 335 200
           C 332 270 300 330 260 360
           C 235 378 165 378 140 360
           C 100 330 68 270 65 200
           C 60 110 100 20 200 20 Z"
        fill="url(#skin)" filter="url(#rough)"/>

  <!-- cheek hollows / shading -->
  <path d="M120 210 C 110 260 130 300 160 320 C 130 300 118 250 120 210Z" fill="#00000055"/>
  <path d="M280 210 C 290 260 270 300 240 320 C 270 300 282 250 280 210Z" fill="#00000055"/>

  <!-- brow ridges -->
  <path d="M95 150 C 130 120 180 128 190 150 C 165 140 125 142 95 150Z" fill="#00000066"/>
  <path d="M305 150 C 270 120 220 128 210 150 C 245 140 285 142 305 150Z" fill="#00000066"/>

  <!-- eye sockets -->
  <ellipse cx="140" cy="175" rx="52" ry="46" fill="url(#socket)"/>
  <ellipse cx="260" cy="175" rx="52" ry="46" fill="url(#socket)"/>

  <!-- glowing eyes -->
  <circle cx="140" cy="180" r="20" fill="url(#eye)"/>
  <circle cx="260" cy="180" r="20" fill="url(#eye)"/>
  <circle cx="140" cy="180" r="7" fill="#100"/>
  <circle cx="260" cy="180" r="7" fill="#100"/>

  <!-- cracked nose cavity -->
  <path d="M200 190 L182 250 L200 262 L218 250 Z" fill="#1a0000"/>

  <!-- gaping screaming mouth -->
  <path d="M150 285
           C 175 275 225 275 250 285
           C 262 305 250 350 200 360
           C 150 350 138 305 150 285 Z"
        fill="url(#mouth)"/>

  <!-- upper fangs -->
  <g fill="#e9e0cf" stroke="#7a6a4a" stroke-width="1.5">
    <path d="M158 286 L166 312 L174 286 Z"/>
    <path d="M178 288 L186 320 L194 288 Z"/>
    <path d="M206 288 L214 320 L222 288 Z"/>
    <path d="M226 286 L234 312 L242 286 Z"/>
  </g>
  <!-- lower fangs -->
  <g fill="#d8cdb2" stroke="#7a6a4a" stroke-width="1.5">
    <path d="M170 356 L178 332 L186 356 Z"/>
    <path d="M198 360 L206 330 L214 360 Z"/>
    <path d="M224 354 L232 332 L240 354 Z"/>
  </g>

  <!-- blood drips from mouth -->
  <path d="M186 356 q -4 30 2 46 q 6 -14 -2 -46" fill="#9b0000"/>
  <path d="M214 360 q 3 40 -1 58 q -6 -18 1 -58" fill="#b30000"/>
  <path d="M198 360 q 0 24 4 40 q 2 -18 -4 -40" fill="#c81212"/>

  <!-- forehead crack -->
  <path d="M200 30 L188 70 L206 96 L192 130" fill="none" stroke="#00000088" stroke-width="3"/>
  <!-- blood streaks from eyes -->
  <path d="M140 205 q -3 40 2 70" stroke="#8b0000" stroke-width="5" fill="none"/>
  <path d="M260 205 q 4 46 -2 78" stroke="#8b0000" stroke-width="5" fill="none"/>
</svg>`;

  // ============================================================
  //  GAME LOOP
  // ============================================================
  function loop() {
    if (!state.running) return;
    state.frame++;

    updatePlayers();
    updateMonster();
    render();

    // heartbeat + proximity glow based on nearest player→monster distance
    const alive = state.players.filter((p) => p.alive);
    if (alive.length && state.monster) {
      let nd = 1e9;
      for (const p of alive) nd = Math.min(nd, Math.hypot(p.x - state.monster.x, p.y - state.monster.y));
      const range = TILE * 6;
      const intensity = Math.max(0, 1 - nd / range);
      state.heartLevel = intensity;
      if (intensity > 0.05) heartbeat(intensity);
      const glow = intensity * 90;
      proximityEl.style.boxShadow = `inset 0 0 ${glow}px ${glow * 0.5}px rgba(200,18,18,${intensity * 0.6})`;
      if (intensity > 0.75 && state.frame % 20 === 0) shake();
    }

    requestAnimationFrame(loop);
  }

  // ============================================================
  //  FLOW: menu / start / end
  // ============================================================
  function updateLifePills() {
    const p1 = state.players[0];
    const p1el = $("p1-life");
    p1el.textContent = p1 && p1.alive ? "P1 ALIVE" : "P1 DEAD";
    p1el.classList.toggle("dead", !(p1 && p1.alive));

    const p2el = $("p2-life");
    if (state.mode === 2) {
      p2el.classList.remove("hidden");
      const p2 = state.players[1];
      p2el.textContent = p2 && p2.alive ? "P2 ALIVE" : "P2 DEAD";
      p2el.classList.toggle("dead", !(p2 && p2.alive));
    } else {
      p2el.classList.add("hidden");
    }
  }

  function startGame() {
    initAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    setupLevel();
    menu.classList.add("hidden");
    endScreen.classList.add("hidden");
    gameScreen.classList.remove("hidden");
    startDrone();
    state.running = true;
    requestAnimationFrame(loop);
  }

  function winGame() {
    if (state.won) return;
    state.won = true;
    endGame(true);
  }

  function endGame(won) {
    state.running = false;
    stopDrone();
    proximityEl.style.boxShadow = "none";
    gameScreen.classList.add("hidden");
    endScreen.classList.remove("hidden");
    const title = $("end-title");
    const msg = $("end-msg");
    if (won) {
      title.textContent = "YOU ESCAPED";
      title.classList.add("win");
      const survivors = state.players.filter((p) => p.alive).length;
      if (state.mode === 2) {
        msg.textContent = survivors === 2
          ? "Both survivors made it through the gate. The castle screams behind you."
          : "You escaped — but you left someone behind in the dark.";
      } else {
        msg.textContent = "You slipped through the gate as the beast howled. You are free... for now.";
      }
    } else {
      title.textContent = "YOU DIED";
      title.classList.remove("win");
      msg.textContent = state.mode === 2
        ? "The castle claimed you both. Your keys rust where you fell."
        : "The beast feasts tonight. The castle keeps you forever.";
    }
  }

  // ---------- menu wiring ----------
  function applySchemeLabels() {
    const s = SCHEMES[state.scheme] || SCHEMES[0];
    const p1k = $("p1-keys"), p2k = $("p2-keys");
    if (p1k) p1k.textContent = s.p1label;
    if (p2k) p2k.textContent = s.p2label;
  }

  function refreshModeUI() {
    const two = state.mode === 2;
    document.querySelector(".p2-hint").style.opacity = two ? "1" : "0.35";
    $("ctrl-select").classList.toggle("hidden", !two);
    // solo always uses WASD regardless of the 2P scheme
    applySchemeLabels();
    if (!two) { const p1k = $("p1-keys"); if (p1k) p1k.textContent = "W A S D"; }
  }

  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".mode-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.mode = parseInt(btn.dataset.mode, 10);
      refreshModeUI();
    });
  });

  document.querySelectorAll(".ctrl-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".ctrl-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.scheme = parseInt(btn.dataset.scheme, 10);
      applySchemeLabels();
    });
  });
  document.querySelectorAll(".diff-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".diff-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.diff = btn.dataset.diff;
    });
  });

  $("start-btn").addEventListener("click", startGame);
  $("restart-btn").addEventListener("click", startGame);
  $("menu-btn").addEventListener("click", () => {
    endScreen.classList.add("hidden");
    menu.classList.remove("hidden");
  });

  // init p2 hint dim
  document.querySelector(".p2-hint").style.opacity = "0.35";
})();
