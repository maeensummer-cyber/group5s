/* ==========================================================================
   Escape the Whispering Castle — top-down horror engine
   Arrow keys / WASD to move · torchlight vision · ghost chase · jumpscares
   ========================================================================== */

const TILE = 34;
const el = (id) => document.getElementById(id);

const G = {
  diffMult: 1,          // difficulty multiplier (candle time & ghost speed)
  levelIndex: 0,
  grid: [],             // 2D array of chars
  rows: 0, cols: 0,
  player: { x: 1, y: 1 },
  keysTotal: 0, keysGot: 0,
  ghosts: [],           // {x,y}
  exit: { x: 0, y: 0 },
  candle: 100, candleMax: 100,
  running: false,
  ghostTimer: null, candleTimer: null, whisperTimer: null, scareTimer: null,
  ghostSpeed: 500,
  lightR: 4.3,          // vision radius in tiles
  audioCtx: null,
};

/* --------------------------------------------------------- difficulty pick */
document.querySelectorAll(".btn.diff").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll(".btn.diff").forEach((x) => x.classList.remove("selected"));
    b.classList.add("selected");
    G.diffMult = parseFloat(b.dataset.mult);
  });
});
el("begin-btn").addEventListener("click", () => { primeAudio(); startGame(); });

/* --------------------------------------------------------- start / levels */
function startGame() {
  G.levelIndex = 0;
  el("start-screen").classList.add("hidden");
  el("game-screen").classList.remove("hidden");
  loadLevel(0);
}

function loadLevel(i) {
  const lvl = LEVELS[i];
  G.grid = lvl.map.map((row) => row.split(""));
  G.rows = G.grid.length;
  G.cols = G.grid[0].length;
  G.ghosts = [];
  G.keysGot = 0;
  G.keysTotal = 0;
  G.ghostSpeed = Math.round(lvl.ghostSpeed * G.diffMult);
  G.candleMax = Math.round(lvl.candle * G.diffMult);
  G.candle = G.candleMax;

  // scan the map for entities
  for (let y = 0; y < G.rows; y++) {
    for (let x = 0; x < G.cols; x++) {
      const c = G.grid[y][x];
      if (c === "P") { G.player = { x, y }; G.grid[y][x] = "."; }
      else if (c === "E") { G.exit = { x, y }; }        // keep 'E' in grid
      else if (c === "K") { G.keysTotal++; }            // keep 'K' in grid
      else if (c === "G") { G.ghosts.push({ x, y, cd: 0 }); G.grid[y][x] = "."; }
    }
  }

  // size the canvas
  const cv = el("board");
  cv.width = G.cols * TILE;
  cv.height = G.rows * TILE;

  el("room-name").textContent = lvl.name;
  updateKeys();
  updateCandle();

  G.running = true;
  startTimers();
  flashWhisper(i === 0 ? "the door locks behind you..." : "deeper now. it knows your name.");
  requestAnimationFrame(render);
}

function startTimers() {
  clearInterval(G.ghostTimer);
  clearInterval(G.candleTimer);
  G.ghostTimer = setInterval(stepGhosts, G.ghostSpeed);
  G.candleTimer = setInterval(() => {
    if (!G.running) return;
    G.candle--;
    updateCandle();
    if (G.candle <= 0) lose(TIMEOUT_LINE);
    else if (G.candle <= 20 && G.candle % 7 === 0) flashWhisper("the torch is dying...");
    // rare random jumpscare to keep nerves raw
    else if (Math.random() < 0.04) randomScare();
  }, 1000);
}

function stopTimers() {
  clearInterval(G.ghostTimer);
  clearInterval(G.candleTimer);
  clearTimeout(G.whisperTimer);
}

/* --------------------------------------------------------- input */
const KEYMAP = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
};
window.addEventListener("keydown", (e) => {
  if (!G.running) return;
  const mv = KEYMAP[e.key];
  if (!mv) return;
  e.preventDefault();
  tryMove(mv[0], mv[1]);
});

function isWall(x, y) {
  if (x < 0 || y < 0 || x >= G.cols || y >= G.rows) return true;
  return G.grid[y][x] === "#";
}

function tryMove(dx, dy) {
  const nx = G.player.x + dx, ny = G.player.y + dy;
  if (isWall(nx, ny)) return;
  G.player.x = nx; G.player.y = ny;

  const cell = G.grid[ny][nx];
  if (cell === "K") {
    G.grid[ny][nx] = ".";
    G.keysGot++;
    updateKeys();
    flashWhisper(G.keysGot >= G.keysTotal ? "the last key. the gate will open now." : "a key... something noticed.");
  } else if (cell === "E") {
    if (G.keysGot >= G.keysTotal) nextLevel();
    else flashWhisper(`the gate is sealed — ${G.keysTotal - G.keysGot} key(s) still lost in the dark.`);
  }

  // stepping onto a ghost = caught
  if (G.ghosts.some((g) => g.x === nx && g.y === ny)) caught();
  render();
}

/* --------------------------------------------------------- ghosts */
function stepGhosts(){
  if (!G.running) return;
  for (const g of G.ghosts) {
    const opts = [[0,-1],[0,1],[-1,0],[1,0]].filter(([dx,dy]) => !isWall(g.x+dx, g.y+dy));
    if (!opts.length) continue;
    let choice;
    // 72% chase the player (reduce distance), else wander — keeps it beatable
    if (Math.random() < 0.72) {
      choice = opts.reduce((best, o) => {
        const d = Math.abs(g.x + o[0] - G.player.x) + Math.abs(g.y + o[1] - G.player.y);
        return d < best.d ? { o, d } : best;
      }, { o: opts[0], d: Infinity }).o;
    } else {
      choice = opts[Math.floor(Math.random() * opts.length)];
    }
    g.x += choice[0]; g.y += choice[1];
    if (g.x === G.player.x && g.y === G.player.y) { caught(); return; }
  }
  render();
}

/* --------------------------------------------------------- rendering */
const cv = el("board");
const ctx = cv.getContext("2d");
let flamePhase = 0;

function render() {
  if (!ctx) return;
  flamePhase += 0.15;
  const radius = G.lightR + Math.sin(flamePhase) * 0.25; // flickering torch reach

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, cv.width, cv.height);

  for (let y = 0; y < G.rows; y++) {
    for (let x = 0; x < G.cols; x++) {
      const dist = Math.hypot(x - G.player.x, y - G.player.y);
      if (dist > radius) continue;                    // beyond torchlight = black
      const b = Math.max(0.06, 1 - dist / radius);    // brightness falloff
      drawTile(x, y, b);
    }
  }

  // entities (only when lit)
  for (const g of G.ghosts) {
    const dist = Math.hypot(g.x - G.player.x, g.y - G.player.y);
    if (dist <= radius + 0.4) drawGhost(g.x, g.y, Math.max(0.2, 1 - dist / (radius + 0.4)));
  }
  drawPlayer(G.player.x, G.player.y);

  // warm torch glow over the player
  const px = G.player.x * TILE + TILE / 2, py = G.player.y * TILE + TILE / 2;
  const grd = ctx.createRadialGradient(px, py, TILE * 0.5, px, py, radius * TILE);
  grd.addColorStop(0, "rgba(224,160,74,0.12)");
  grd.addColorStop(1, "rgba(224,160,74,0)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, cv.width, cv.height);
}

function drawTile(x, y, b) {
  const c = G.grid[y][x];
  const px = x * TILE, py = y * TILE;
  if (c === "#") {
    ctx.fillStyle = shade(58, 43, 46, b);
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = shade(74, 56, 60, b);
    ctx.fillRect(px, py, TILE, 3);                    // stone highlight
    ctx.strokeStyle = shade(20, 14, 16, b);
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  } else {
    ctx.fillStyle = shade(26, 19, 21, b);
    ctx.fillRect(px, py, TILE, TILE);
    if (c === "K") drawGlyph(px, py, "🔑", b);
    else if (c === "E") {
      const open = G.keysGot >= G.keysTotal;
      drawGlyph(px, py, open ? "🚪" : "⛓️", b);
    }
  }
}

function drawGlyph(px, py, glyph, b) {
  ctx.globalAlpha = Math.min(1, b + 0.15);
  ctx.font = `${TILE - 8}px serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(glyph, px + TILE / 2, py + TILE / 2 + 1);
  ctx.globalAlpha = 1;
}

function drawPlayer(x, y) {
  const px = x * TILE + TILE / 2, py = y * TILE + TILE / 2;
  ctx.font = `${TILE - 6}px serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("🧍", px, py + 1);
}

function drawGhost(x, y, b) {
  const px = x * TILE + TILE / 2, py = y * TILE + TILE / 2;
  ctx.globalAlpha = Math.min(1, b + 0.2);
  ctx.font = `${TILE - 4}px serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("👻", px, py + 1);
  ctx.globalAlpha = 1;
}

function shade(r, g, b, m) {
  return `rgb(${Math.round(r * m)},${Math.round(g * m)},${Math.round(b * m)})`;
}

/* --------------------------------------------------------- HUD */
function updateKeys() {
  el("key-count").textContent = `🔑 ${G.keysGot} / ${G.keysTotal}`;
}
function updateCandle() {
  const pct = Math.max(0, (G.candle / G.candleMax) * 100);
  const fill = el("candle-fill");
  fill.style.width = pct + "%";
  fill.classList.toggle("low", G.candle <= 20);
}
function flashWhisper(text) {
  const w = el("whisper");
  w.textContent = text;
  w.classList.add("show");
  clearTimeout(G.whisperTimer);
  G.whisperTimer = setTimeout(() => w.classList.remove("show"), 3000);
}

/* --------------------------------------------------------- JUMPSCARES */
function primeAudio() {
  try {
    G.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (G.audioCtx.state === "suspended") G.audioCtx.resume();
  } catch (e) { G.audioCtx = null; }
}

function screech(intense = 1) {
  const ac = G.audioCtx;
  if (!ac) return;
  const now = ac.currentTime;
  const master = ac.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(0.5 * intense, now + 0.02);
  master.gain.exponentialRampToValueAtTime(0.0001, now + 0.7 * intense);
  master.connect(ac.destination);

  // dissonant detuned saws + noise burst = a nasty screech
  [220, 233, 466, 622].forEach((f, i) => {
    const o = ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(f * (1 + i * 0.01), now);
    o.frequency.linearRampToValueAtTime(f * 1.7, now + 0.6);
    o.connect(master); o.start(now); o.stop(now + 0.7 * intense);
  });
  const buf = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const noise = ac.createBufferSource();
  noise.buffer = buf; noise.connect(master); noise.start(now);
}

const SCARE_FACES = ["👹", "💀", "👺", "😈", "🎃", "👻"];
function jumpscare(face) {
  const js = el("jumpscare");
  js.querySelector(".scare-face").textContent = face || SCARE_FACES[Math.floor(Math.random() * SCARE_FACES.length)];
  js.classList.add("active");
  el("stage").classList.add("shake");
  screech(1);
  clearTimeout(G.scareTimer);
  G.scareTimer = setTimeout(() => {
    js.classList.remove("active");
    el("stage").classList.remove("shake");
  }, 850);
}

// quick, milder scare that fires at random while exploring
function randomScare() {
  if (!G.running) return;
  const js = el("jumpscare");
  js.querySelector(".scare-face").textContent = SCARE_FACES[Math.floor(Math.random() * SCARE_FACES.length)];
  js.classList.add("active");
  screech(0.6);
  clearTimeout(G.scareTimer);
  G.scareTimer = setTimeout(() => js.classList.remove("active"), 350);
  flashWhisper("...did you see that?");
}

/* --------------------------------------------------------- outcomes */
function caught() {
  if (!G.running) return;
  G.running = false;
  stopTimers();
  jumpscare("👹");                                     // the big one
  setTimeout(() => lose(CAUGHT_LINES[Math.floor(Math.random() * CAUGHT_LINES.length)]), 900);
}

function nextLevel() {
  G.running = false;
  stopTimers();
  if (G.levelIndex + 1 < LEVELS.length) {
    G.levelIndex++;
    flashWhisper("a stair leads up...");
    setTimeout(() => loadLevel(G.levelIndex), 700);
  } else {
    win();
  }
}

function win() {
  stopTimers();
  el("game-screen").classList.add("hidden");
  el("win-screen").classList.remove("hidden");
  el("win-text").textContent = ESCAPE_LINE;
}

function lose(text) {
  G.running = false;
  stopTimers();
  el("game-screen").classList.add("hidden");
  el("lose-screen").classList.remove("hidden");
  el("lose-text").textContent = text;
}
