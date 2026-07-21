/* ==========================================================================
   Escape the Whispering Castle — co-op top-down horror engine
   P1 = arrow keys · P2 = WASD · shared keys · revive your partner · blood
   ========================================================================== */

const TILE = 34;
const SCARE_DUR = 1300;              // jumpscare length (ms)
const el = (id) => document.getElementById(id);

const G = {
  diffMult: 1,
  levelIndex: 0,
  grid: [], rows: 0, cols: 0,
  players: [],          // [{id,x,y,color,alive,ready,controls}]
  keysTotal: 0, keysGot: 0,
  ghosts: [],
  blood: [],            // [{x,y,r,seed}] persistent floor pools
  exit: { x: 0, y: 0 },
  candle: 110, candleMax: 110,
  running: false,
  ghostTimer: null, candleTimer: null, whisperTimer: null,
  ghostSpeed: 500, lightR: 4.2,
  audioCtx: null, heartTimer: null, heartRate: 1100,
};

/* --------------------------------------------------------- difficulty */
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
  G.grid = lvl.map.map((r) => r.split(""));
  G.rows = G.grid.length; G.cols = G.grid[0].length;
  G.ghosts = []; G.blood = [];
  G.keysGot = 0; G.keysTotal = 0;
  G.ghostSpeed = Math.round(lvl.ghostSpeed * G.diffMult);
  G.candleMax = Math.round(lvl.candle * G.diffMult);
  G.candle = G.candleMax;

  let p1 = { x: 1, y: 1 }, p2 = { x: 1, y: 1 };
  for (let y = 0; y < G.rows; y++) {
    for (let x = 0; x < G.cols; x++) {
      const c = G.grid[y][x];
      if (c === "1") { p1 = { x, y }; G.grid[y][x] = "."; }
      else if (c === "2") { p2 = { x, y }; G.grid[y][x] = "."; }
      else if (c === "E") { G.exit = { x, y }; }
      else if (c === "K") { G.keysTotal++; }
      else if (c === "G") { G.ghosts.push({ x, y }); G.grid[y][x] = "."; }
    }
  }

  G.players = [
    { id: 1, x: p1.x, y: p1.y, color: "#e0a04a", alive: true, ready: false },
    { id: 2, x: p2.x, y: p2.y, color: "#6ec6d6", alive: true, ready: false },
  ];

  const cv = el("board");
  cv.width = G.cols * TILE; cv.height = G.rows * TILE;

  el("room-name").textContent = lvl.name;
  updateKeys(); updateCandle(); updateStatuses();

  G.running = true;
  startTimers();
  startHeartbeat();
  flashWhisper(i === 0 ? "the door locks behind you both..." : "deeper. it can smell two of you now.");
  requestAnimationFrame(render);
}

function startTimers() {
  clearInterval(G.ghostTimer); clearInterval(G.candleTimer);
  G.ghostTimer = setInterval(stepGhosts, G.ghostSpeed);
  G.candleTimer = setInterval(() => {
    if (!G.running) return;
    G.candle--;
    updateCandle();
    if (G.candle <= 0) return lose(TIMEOUT_LINE);
    if (G.candle <= 20 && G.candle % 6 === 0) flashWhisper("the torches are dying...");
    else if (Math.random() < 0.05) subliminal();   // rare split-second face flash
  }, 1000);
}
function stopTimers() {
  clearInterval(G.ghostTimer); clearInterval(G.candleTimer);
  clearTimeout(G.whisperTimer); clearTimeout(G.heartTimer);
}

/* --------------------------------------------------------- input */
const P1KEYS = { ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0] };
const P2KEYS = { w:[0,-1], s:[0,1], a:[-1,0], d:[1,0] };
window.addEventListener("keydown", (e) => {
  if (!G.running) return;
  let moved = false;
  if (P1KEYS[e.key]) { e.preventDefault(); tryMove(G.players[0], P1KEYS[e.key]); moved = true; }
  const lk = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (P2KEYS[lk]) { e.preventDefault(); tryMove(G.players[1], P2KEYS[lk]); moved = true; }
  if (moved) render();
});

function isWall(x, y) {
  if (x < 0 || y < 0 || x >= G.cols || y >= G.rows) return true;
  const c = G.grid[y][x];
  return c === "#" || c === "D";        // a closed door blocks ghosts too
}

function tryMove(p, mv) {
  if (!p.alive) return;                         // downed players can't move
  const nx = p.x + mv[0], ny = p.y + mv[1];
  if (nx < 0 || ny < 0 || nx >= G.cols || ny >= G.rows) return;
  const cell = G.grid[ny][nx];

  if (cell === "#") return;                      // solid wall

  if (cell === "D") {                            // locked door
    if (G.keysGot > 0) {
      G.keysGot--;                               // spend a key to open it
      G.grid[ny][nx] = ".";                      // stays open for BOTH players
      updateKeys();
      flashWhisper(DOOR_OPEN_LINES[Math.floor(Math.random() * DOOR_OPEN_LINES.length)]);
      // you still take the step through the doorway
    } else {
      flashWhisper(DOOR_LOCKED_LINES[Math.floor(Math.random() * DOOR_LOCKED_LINES.length)]);
      return;                                     // can't pass without a key
    }
  }

  p.x = nx; p.y = ny;

  // revive a downed partner by stepping onto them
  for (const other of G.players) {
    if (other !== p && !other.alive && other.x === nx && other.y === ny) revive(other);
  }

  const here = G.grid[ny][nx];
  if (here === "K") {
    G.grid[ny][nx] = ".";
    G.keysGot++; updateKeys();
    flashWhisper("a key — take it to a locked door.");
  } else if (here === "E") {
    p.ready = true;                              // reached the exit — stays ready
    flashWhisper(G.players.every((q) => q.alive && (q.ready || q === p))
      ? "both of you are out — go!" : `Player ${p.id} is at the exit — waiting for the other.`);
  }

  checkGhostHits();
  checkWin();
}

/* --------------------------------------------------------- ghosts */
function stepGhosts() {
  if (!G.running) return;
  for (const g of G.ghosts) {
    const target = nearestAlive(g);
    const opts = [[0,-1],[0,1],[-1,0],[1,0]].filter(([dx,dy]) => !isWall(g.x+dx, g.y+dy));
    if (!opts.length) continue;
    let choice;
    if (target && Math.random() < 0.74) {
      choice = opts.reduce((best, o) => {
        const d = Math.abs(g.x+o[0]-target.x) + Math.abs(g.y+o[1]-target.y);
        return d < best.d ? { o, d } : best;
      }, { o: opts[0], d: Infinity }).o;
    } else {
      choice = opts[Math.floor(Math.random() * opts.length)];
    }
    g.x += choice[0]; g.y += choice[1];
  }
  checkGhostHits();
  render();
}

function nearestAlive(g) {
  let best = null, bd = Infinity;
  for (const p of G.players) {
    if (!p.alive) continue;
    const d = Math.abs(p.x - g.x) + Math.abs(p.y - g.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function checkGhostHits() {
  for (const p of G.players) {
    if (!p.alive) continue;
    if (G.ghosts.some((g) => g.x === p.x && g.y === p.y)) downPlayer(p);
  }
}

/* --------------------------------------------------------- down / revive */
function downPlayer(p) {
  if (!p.alive) return;
  p.alive = false; p.ready = false;
  G.blood.push({ x: p.x, y: p.y, seed: Math.random() * 999 });
  updateStatuses();
  jumpscare();                                   // THE scare
  if (G.players.every((q) => !q.alive)) {
    setTimeout(() => lose(CAUGHT_LINES[Math.floor(Math.random() * CAUGHT_LINES.length)]), 950);
  } else {
    flashWhisper(`Player ${p.id} is down and bleeding — reach them to revive!`);
  }
}

function revive(p) {
  p.alive = true; p.ready = false;
  updateStatuses();
  flashWhisper(REVIVE_LINES[Math.floor(Math.random() * REVIVE_LINES.length)]);
}

/* --------------------------------------------------------- win */
function checkWin() {
  // escape when BOTH players are alive and have reached the exit
  if (G.players.every((p) => p.alive && p.ready)) nextLevel();
}
function nextLevel() {
  G.running = false; stopTimers();
  if (G.levelIndex + 1 < LEVELS.length) {
    G.levelIndex++;
    flashWhisper("a stair drops into darkness...");
    setTimeout(() => loadLevel(G.levelIndex), 800);
  } else win();
}

/* --------------------------------------------------------- rendering */
const cv = el("board");
const ctx = cv.getContext("2d");
let flamePhase = 0;

function render() {
  if (!ctx) return;
  flamePhase += 0.15;
  const radius = G.lightR + Math.sin(flamePhase) * 0.28;

  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, cv.width, cv.height);

  // vision is the union of both alive players' torches
  const lights = G.players.filter((p) => p.alive);
  const seenBy = (x, y) => {
    let bestB = 0;
    for (const p of lights) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d <= radius) bestB = Math.max(bestB, Math.max(0.06, 1 - d / radius));
    }
    // downed players still cast a faint dying glow so they can be found
    for (const p of G.players) {
      if (p.alive) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d <= 2.2) bestB = Math.max(bestB, Math.max(0.05, (1 - d / 2.2) * 0.5));
    }
    return bestB;
  };

  for (let y = 0; y < G.rows; y++) {
    for (let x = 0; x < G.cols; x++) {
      const b = seenBy(x, y);
      if (b > 0) drawTile(x, y, b);
    }
  }

  // blood pools
  for (const s of G.blood) if (seenBy(s.x, s.y) > 0) drawBlood(s, seenBy(s.x, s.y));

  // ghosts (only when lit)
  for (const g of G.ghosts) {
    const b = seenBy(g.x, g.y);
    if (b > 0.08) drawGhost(g.x, g.y, b);
  }
  // players
  for (const p of G.players) drawPlayer(p);

  // warm/cold torch glow
  for (const p of lights) {
    const px = p.x*TILE + TILE/2, py = p.y*TILE + TILE/2;
    const grd = ctx.createRadialGradient(px, py, TILE*0.4, px, py, radius*TILE);
    grd.addColorStop(0, p.id === 1 ? "rgba(224,160,74,0.13)" : "rgba(110,198,214,0.11)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grd; ctx.fillRect(0, 0, cv.width, cv.height);
  }

  updateDanger();
}

function drawTile(x, y, b) {
  const c = G.grid[y][x], px = x*TILE, py = y*TILE;
  if (c === "#") {
    ctx.fillStyle = shade(52, 30, 32, b); ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = shade(70, 44, 46, b); ctx.fillRect(px, py, TILE, 3);
    ctx.strokeStyle = shade(16, 8, 10, b); ctx.strokeRect(px+0.5, py+0.5, TILE-1, TILE-1);
  } else {
    ctx.fillStyle = shade(24, 15, 17, b); ctx.fillRect(px, py, TILE, TILE);
    if (c === "K") drawGlyph(px, py, "🔑", b);
    else if (c === "D") drawDoor(px, py, b);
    else if (c === "E") drawExit(px, py, b);
  }
}

function drawDoor(px, py, b) {
  const hasKey = G.keysGot > 0;
  ctx.save();
  // wooden door
  ctx.fillStyle = shade(96, 56, 30, b);
  ctx.fillRect(px + 3, py + 2, TILE - 6, TILE - 3);
  ctx.strokeStyle = shade(50, 28, 14, b); ctx.lineWidth = 1;
  for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(px + 3 + i*(TILE-6)/3, py+2); ctx.lineTo(px + 3 + i*(TILE-6)/3, py+TILE-1); ctx.stroke(); }
  // iron bands
  ctx.fillStyle = shade(70, 70, 76, b);
  ctx.fillRect(px + 3, py + 7, TILE - 6, 3);
  ctx.fillRect(px + 3, py + TILE - 10, TILE - 6, 3);
  // keyhole
  ctx.fillStyle = "#0a0605";
  ctx.beginPath(); ctx.arc(px + TILE/2, py + TILE/2, 2.4, 0, Math.PI*2); ctx.fill();
  ctx.fillRect(px + TILE/2 - 1, py + TILE/2, 2, 5);
  // if the team holds a key, glow to say "you can open this"
  if (hasKey) {
    ctx.strokeStyle = "rgba(224,160,74,0.9)"; ctx.lineWidth = 2;
    ctx.shadowColor = "#e0a04a"; ctx.shadowBlur = 10;
    ctx.strokeRect(px + 3, py + 2, TILE - 6, TILE - 3);
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function drawExit(px, py, b) {
  const cx = px + TILE/2, cy = py + TILE/2;
  const pulse = 0.55 + Math.abs(Math.sin(flamePhase)) * 0.45;
  ctx.save();
  // beckoning glow
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, TILE*0.9);
  g.addColorStop(0, `rgba(120,220,180,${0.5*pulse})`);
  g.addColorStop(1, "rgba(120,220,180,0)");
  ctx.fillStyle = g; ctx.fillRect(px - TILE*0.4, py - TILE*0.4, TILE*1.8, TILE*1.8);
  // stone archway
  ctx.fillStyle = shade(40, 46, 44, Math.max(b, 0.5));
  ctx.beginPath();
  ctx.moveTo(px+5, py+TILE-2); ctx.lineTo(px+5, py+TILE*0.42);
  ctx.quadraticCurveTo(cx, py+2, px+TILE-5, py+TILE*0.42);
  ctx.lineTo(px+TILE-5, py+TILE-2); ctx.closePath(); ctx.fill();
  // dark doorway with escaping light
  const dg = ctx.createLinearGradient(cx, py+4, cx, py+TILE);
  dg.addColorStop(0, "rgba(180,255,220,0.9)"); dg.addColorStop(1, "rgba(10,30,24,0.95)");
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.moveTo(px+9, py+TILE-2); ctx.lineTo(px+9, py+TILE*0.5);
  ctx.quadraticCurveTo(cx, py+7, px+TILE-9, py+TILE*0.5);
  ctx.lineTo(px+TILE-9, py+TILE-2); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawGlyph(px, py, glyph, b) {
  ctx.globalAlpha = Math.min(1, b + 0.15);
  ctx.font = `${TILE-8}px serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(glyph, px + TILE/2, py + TILE/2 + 1);
  ctx.globalAlpha = 1;
}

function drawBlood(s, b) {
  const cx = s.x*TILE + TILE/2, cy = s.y*TILE + TILE/2;
  ctx.save();
  ctx.globalAlpha = Math.min(0.9, b + 0.2);
  ctx.fillStyle = "#5a0206";
  // irregular pool
  let r = 0;
  for (let a = 0; a < Math.PI*2; a += Math.PI/6) {
    const rr = TILE*0.32 * (0.6 + ((Math.sin(s.seed + a*3)+1)/2)*0.6);
    const x = cx + Math.cos(a)*rr, y = cy + Math.sin(a)*rr;
    if (r++ === 0) { ctx.beginPath(); ctx.moveTo(x, y); } else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();
  // spatter
  ctx.fillStyle = "#7a0308";
  for (let i = 0; i < 5; i++) {
    const a = s.seed + i*1.7, rr = TILE*0.4 + (i*3);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a)*rr, cy + Math.sin(a)*rr, 1.6 + (i%3), 0, Math.PI*2); ctx.fill();
  }
  ctx.restore();
}

function drawPlayer(p) {
  const px = p.x*TILE + TILE/2, py = p.y*TILE + TILE/2;
  ctx.save();
  if (!p.alive) {
    // downed: crumpled bleeding body
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = "#5a0206";
    ctx.beginPath(); ctx.ellipse(px, py+4, TILE*0.34, TILE*0.2, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = shade(120, 110, 104, 0.8);
    ctx.beginPath(); ctx.arc(px, py, TILE*0.16, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = "#b81b1f"; ctx.font = `${TILE*0.5}px serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("✝", px, py+1);
    ctx.restore(); return;
  }
  // aura ring
  ctx.shadowColor = p.color; ctx.shadowBlur = 14;
  ctx.fillStyle = p.color;
  ctx.beginPath(); ctx.arc(px, py - 3, TILE*0.19, 0, Math.PI*2); ctx.fill();   // head
  ctx.shadowBlur = 0;
  ctx.fillRect(px - TILE*0.15, py, TILE*0.3, TILE*0.32);                        // body
  // number
  ctx.fillStyle = "#0a0506"; ctx.font = `bold ${TILE*0.24}px Georgia`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(p.id, px, py - 3);
  ctx.restore();
}

function drawGhost(x, y, b) {
  // A tall dark wraith. In the black you mostly see its burning red eyes
  // and a red glow closing in — far more frightening than a pale blob.
  const px = x*TILE + TILE/2, py = y*TILE + TILE/2;
  const t = flamePhase*1.7 + x*1.3;
  const writhe = Math.sin(flamePhase*3 + x) * TILE*0.06;
  const S = 1.5;                        // draw larger than one tile — it looms
  ctx.save();
  ctx.translate(px, py);
  ctx.globalAlpha = Math.min(1, b + 0.4);

  // blood-red glow bleeding out of it (this is what you see approaching)
  const glow = ctx.createRadialGradient(0, -TILE*0.1, 2, 0, -TILE*0.1, TILE*S);
  glow.addColorStop(0, "rgba(180,0,8,0.45)");
  glow.addColorStop(0.5, "rgba(120,0,6,0.18)");
  glow.addColorStop(1, "rgba(120,0,6,0)");
  ctx.fillStyle = glow; ctx.fillRect(-TILE*S, -TILE*S, TILE*S*2, TILE*S*2);

  // gaunt CHARCOAL body — a shadow, not a sheet
  const bg = ctx.createLinearGradient(0, -TILE*0.7*S, 0, TILE*0.6*S);
  bg.addColorStop(0, "rgba(28,24,26,0.98)");
  bg.addColorStop(0.55, "rgba(18,14,16,0.9)");
  bg.addColorStop(1, "rgba(8,6,8,0)");
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo((-TILE*0.34 + writhe)*S, TILE*0.6*S);
  ctx.quadraticCurveTo(-TILE*0.5*S, -TILE*0.1*S, -TILE*0.22*S, -TILE*0.55*S);
  ctx.quadraticCurveTo(-TILE*0.16*S, -TILE*0.78*S, 0, -TILE*0.82*S);   // hooded crown
  ctx.quadraticCurveTo(TILE*0.16*S, -TILE*0.78*S, TILE*0.22*S, -TILE*0.55*S);
  ctx.quadraticCurveTo(TILE*0.5*S, -TILE*0.1*S, (TILE*0.34 - writhe)*S, TILE*0.6*S);
  // ragged smoky hem
  ctx.lineTo(TILE*0.18*S, TILE*0.38*S); ctx.lineTo(TILE*0.06*S, TILE*0.6*S);
  ctx.lineTo(-TILE*0.05*S, TILE*0.36*S); ctx.lineTo(-TILE*0.16*S, TILE*0.6*S);
  ctx.closePath(); ctx.fill();

  // long clawed reaching arms
  ctx.strokeStyle = "rgba(30,26,28,0.95)"; ctx.lineWidth = TILE*0.07; ctx.lineCap = "round";
  const reach = (TILE*0.42 + Math.sin(flamePhase*2)*TILE*0.08)*S;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s*TILE*0.2*S, -TILE*0.05*S); ctx.lineTo(s*reach, TILE*0.15*S); ctx.stroke();
    ctx.lineWidth = TILE*0.028;
    for (let f = -1; f <= 1; f++) {
      ctx.beginPath(); ctx.moveTo(s*reach, TILE*0.15*S);
      ctx.lineTo(s*reach + s*TILE*0.1*S, TILE*0.15*S + f*TILE*0.1*S); ctx.stroke();
    }
    ctx.lineWidth = TILE*0.07;
  }

  // BURNING RED EYES — the main event, always lit, pulsing
  const eyePulse = 0.7 + Math.abs(Math.sin(t*2.3)) * 0.3;
  const ey = -TILE*0.28*S, ex = TILE*0.15*S, er = TILE*0.07*S * eyePulse;
  ctx.shadowColor = "#ff0a10"; ctx.shadowBlur = 22;
  const eg = ctx.createRadialGradient(0,0,0,0,0,er*2);
  eg.addColorStop(0, "#fff2f0"); eg.addColorStop(0.3, "#ff2a2a"); eg.addColorStop(1, "#7a0004");
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s*ex, ey);
    ctx.fillStyle = eg;
    ctx.beginPath(); ctx.ellipse(0, 0, er, er*1.3, s*0.3, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }
  ctx.shadowBlur = 0;

  // thin gaping black mouth with sharp teeth
  ctx.fillStyle = "#020000";
  ctx.beginPath(); ctx.ellipse(0, TILE*0.02*S, TILE*0.11*S, TILE*0.2*S, 0, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = "rgba(190,186,178,0.85)";
  for (let i = -2; i <= 2; i++) {
    const tx = i*TILE*0.045*S;
    ctx.beginPath(); ctx.moveTo(tx - TILE*0.022*S, -TILE*0.12*S); ctx.lineTo(tx + TILE*0.022*S, -TILE*0.12*S);
    ctx.lineTo(tx, -TILE*0.04*S); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(tx - TILE*0.022*S, TILE*0.18*S); ctx.lineTo(tx + TILE*0.022*S, TILE*0.18*S);
    ctx.lineTo(tx, TILE*0.1*S); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function shade(r, g, b, m) {
  return `rgb(${Math.round(r*m)},${Math.round(g*m)},${Math.round(b*m)})`;
}

/* --------------------------------------------------------- HUD / danger */
function doorsLeft() {
  let n = 0;
  for (let y = 0; y < G.rows; y++) for (let x = 0; x < G.cols; x++) if (G.grid[y][x] === "D") n++;
  return n;
}
function updateKeys() { el("key-count").textContent = `🔑 ${G.keysGot}   🚪 ${doorsLeft()} locked`; }
function updateCandle() {
  const pct = Math.max(0, (G.candle / G.candleMax) * 100);
  const f = el("candle-fill"); f.style.width = pct + "%"; f.classList.toggle("low", G.candle <= 20);
}
function updateStatuses() {
  G.players.forEach((p) => {
    const s = el(`p${p.id}-status`);
    s.textContent = p.alive ? `P${p.id} · alive` : `P${p.id} · BLEEDING`;
    s.classList.toggle("down", !p.alive);
  });
}
function updateDanger() {
  // nearest ghost to any alive player → red edge + heartbeat rate
  let nearest = Infinity;
  for (const g of G.ghosts) for (const p of G.players) {
    if (!p.alive) continue;
    nearest = Math.min(nearest, Math.hypot(g.x - p.x, g.y - p.y));
  }
  const danger = Math.max(0, Math.min(1, (6 - nearest) / 6));
  el("blood-edge").style.opacity = (danger * 0.85).toFixed(2);
  G.heartRate = Math.round(1150 - danger * 780);   // 1150ms far → ~370ms close
}
function flashWhisper(text) {
  const w = el("whisper"); w.textContent = text; w.classList.add("show");
  clearTimeout(G.whisperTimer);
  G.whisperTimer = setTimeout(() => w.classList.remove("show"), 3000);
}

/* --------------------------------------------------------- AUDIO */
function primeAudio() {
  try {
    G.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (G.audioCtx.state === "suspended") G.audioCtx.resume();
  } catch (e) { G.audioCtx = null; }
}

function startHeartbeat() {
  clearTimeout(G.heartTimer);
  const beat = () => {
    if (!G.running) return;
    thump();
    G.heartTimer = setTimeout(beat, G.heartRate);
  };
  G.heartTimer = setTimeout(beat, G.heartRate);
}
function thump() {
  const ac = G.audioCtx; if (!ac) return;
  const now = ac.currentTime;
  const doThump = (t, vol) => {
    const o = ac.createOscillator(), gn = ac.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(gn); gn.connect(ac.destination); o.start(t); o.stop(t + 0.2);
  };
  doThump(now, 0.32); doThump(now + 0.16, 0.22);   // lub-dub
}

function screech() {
  const ac = G.audioCtx; if (!ac) return;
  const now = ac.currentTime;
  const master = ac.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(0.6, now + 0.015);
  master.gain.setValueAtTime(0.6, now + 0.5);
  master.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
  master.connect(ac.destination);
  // dissonant detuned saws sliding downward = a violent shriek
  [180, 191, 372, 505, 760].forEach((f, i) => {
    const o = ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(f * (1 + i*0.008) * 2.2, now);
    o.frequency.exponentialRampToValueAtTime(f * 0.6, now + 1.0);
    const p = ac.createGain(); p.gain.value = 0.5 / (i+1);
    o.connect(p); p.connect(master); o.start(now); o.stop(now + 1.1);
  });
  // white-noise burst (the "hit")
  const buf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random()*2-1) * (1 - i/data.length);
  const noise = ac.createBufferSource(); noise.buffer = buf;
  const ng = ac.createGain(); ng.gain.value = 0.5;
  noise.connect(ng); ng.connect(master); noise.start(now);
}

/* --------------------------------------------------------- JUMPSCARE */
let scareRAF = null;
function jumpscare() {
  const js = el("jumpscare");
  js.classList.add("active");
  el("stage").classList.add("shake");
  screech();

  const canvas = el("scare-canvas");
  const c = canvas.getContext("2d");
  const start = performance.now();

  cancelAnimationFrame(scareRAF);
  const frame = (t) => {
    const e = t - start;
    canvas.width = window.innerWidth; canvas.height = window.innerHeight;
    drawScareFrame(c, canvas.width, canvas.height, e);
    if (e < SCARE_DUR) scareRAF = requestAnimationFrame(frame);
    else {
      js.classList.remove("active");
      el("stage").classList.remove("shake");
    }
  };
  scareRAF = requestAnimationFrame(frame);
}

function drawScareFrame(c, W, H, e) {
  // strobe: occasional pure red/black frames
  const strobe = Math.random();
  if (strobe < 0.12) { c.fillStyle = "#000"; c.fillRect(0,0,W,H); return; }
  if (strobe < 0.20) { c.fillStyle = "#4a0002"; c.fillRect(0,0,W,H); }
  else { c.fillStyle = "#000"; c.fillRect(0,0,W,H); }

  const cx = W/2 + (Math.random()-0.5)*22;        // violent jitter
  const cy = H/2 + (Math.random()-0.5)*22;
  const grow = 0.7 + Math.min(1, e/500) * 0.5;
  const fw = Math.min(W, H) * 0.42 * grow;

  // draw the face with an RGB split for a glitched look
  drawFace(c, cx - 6, cy, fw, "rgba(255,40,44,0.9)");   // red channel offset
  drawFace(c, cx + 6, cy, fw, "rgba(60,220,230,0.5)");  // cyan channel offset
  drawFace(c, cx, cy, fw, null);                        // main pale face

  // blood streaks pouring down
  c.save();
  c.strokeStyle = "#8f0206"; c.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    const x = (i/14)*W + (Math.random()-0.5)*30;
    const len = ((e/SCARE_DUR) * H) * (0.4 + Math.random()*0.9);
    c.globalAlpha = 0.5 + Math.random()*0.4;
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x + (Math.random()-0.5)*12, len); c.stroke();
    c.beginPath(); c.arc(x, len, 2 + Math.random()*3, 0, Math.PI*2); c.fillStyle = "#8f0206"; c.fill();
  }
  c.restore();
}

function drawFace(c, cx, cy, r, tint) {
  c.save();
  if (tint) c.globalCompositeOperation = "screen";
  // gaunt pale head
  const g = c.createRadialGradient(cx, cy, r*0.2, cx, cy, r*1.1);
  g.addColorStop(0, tint || "#d9d2c8");
  g.addColorStop(0.7, tint || "#8a8175");
  g.addColorStop(1, "rgba(10,8,8,0)");
  c.fillStyle = g;
  c.beginPath(); c.ellipse(cx, cy, r*0.8, r*1.05, 0, 0, Math.PI*2); c.fill();

  if (!tint) {
    // sunken cheek + temple hollows for a starved skull look
    c.fillStyle = "rgba(10,6,8,0.55)";
    c.beginPath(); c.ellipse(cx - r*0.5, cy + r*0.18, r*0.22, r*0.4, 0.3, 0, Math.PI*2); c.fill();
    c.beginPath(); c.ellipse(cx + r*0.5, cy + r*0.18, r*0.22, r*0.4, -0.3, 0, Math.PI*2); c.fill();
    // hollow black eye sockets
    c.fillStyle = "#000";
    c.beginPath(); c.ellipse(cx - r*0.34, cy - r*0.18, r*0.2, r*0.28, 0.2, 0, Math.PI*2); c.fill();
    c.beginPath(); c.ellipse(cx + r*0.34, cy - r*0.18, r*0.2, r*0.28, -0.2, 0, Math.PI*2); c.fill();
    // skeletal nose cavity
    c.fillStyle = "#040000";
    c.beginPath(); c.moveTo(cx, cy + r*0.02); c.lineTo(cx - r*0.07, cy + r*0.28);
    c.lineTo(cx + r*0.07, cy + r*0.28); c.closePath(); c.fill();
    // red glowing pupils, flickering
    if (Math.random() > 0.25) {
      c.fillStyle = "#ff2024"; c.shadowColor = "#ff2024"; c.shadowBlur = 30;
      c.beginPath(); c.arc(cx - r*0.34, cy - r*0.12, r*0.05, 0, Math.PI*2); c.fill();
      c.beginPath(); c.arc(cx + r*0.34, cy - r*0.12, r*0.05, 0, Math.PI*2); c.fill();
      c.shadowBlur = 0;
    }
    // blood from the eyes
    c.strokeStyle = "#8f0206"; c.lineWidth = r*0.05;
    c.beginPath(); c.moveTo(cx - r*0.34, cy + r*0.08); c.lineTo(cx - r*0.3, cy + r*0.7); c.stroke();
    c.beginPath(); c.moveTo(cx + r*0.34, cy + r*0.08); c.lineTo(cx + r*0.38, cy + r*0.75); c.stroke();
    // gaping screaming mouth
    c.fillStyle = "#050000";
    c.beginPath(); c.ellipse(cx, cy + r*0.55, r*0.26, r*0.4, 0, 0, Math.PI*2); c.fill();
    // jagged teeth
    c.fillStyle = "#cfc8ba";
    for (let i = -3; i <= 3; i++) {
      const tx = cx + i * r*0.075;
      c.beginPath(); c.moveTo(tx - r*0.035, cy + r*0.2); c.lineTo(tx + r*0.035, cy + r*0.2);
      c.lineTo(tx, cy + r*0.35); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(tx - r*0.035, cy + r*0.9); c.lineTo(tx + r*0.035, cy + r*0.9);
      c.lineTo(tx, cy + r*0.75); c.closePath(); c.fill();
    }
    // blood dripping from mouth
    c.strokeStyle = "#7a0104"; c.lineWidth = r*0.06;
    c.beginPath(); c.moveTo(cx - r*0.08, cy + r*0.9); c.lineTo(cx - r*0.05, cy + r*1.25); c.stroke();
    c.beginPath(); c.moveTo(cx + r*0.1, cy + r*0.92); c.lineTo(cx + r*0.14, cy + r*1.35); c.stroke();
  }
  c.restore();
}

// split-second subliminal flash while exploring
function subliminal() {
  if (!G.running) return;
  const js = el("jumpscare"); const canvas = el("scare-canvas");
  const c = canvas.getContext("2d");
  canvas.width = window.innerWidth; canvas.height = window.innerHeight;
  js.classList.add("active");
  drawScareFrame(c, canvas.width, canvas.height, 700);
  screechShort();
  flashWhisper("...did you see that?");
  setTimeout(() => js.classList.remove("active"), 110);
}
function screechShort() {
  const ac = G.audioCtx; if (!ac) return;
  const now = ac.currentTime;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = "sawtooth"; o.frequency.setValueAtTime(900, now); o.frequency.exponentialRampToValueAtTime(120, now + 0.15);
  g.gain.setValueAtTime(0.35, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
  o.connect(g); g.connect(ac.destination); o.start(now); o.stop(now + 0.2);
}

/* --------------------------------------------------------- outcomes */
function win() {
  stopTimers();
  el("game-screen").classList.add("hidden");
  el("win-screen").classList.remove("hidden");
  el("win-text").textContent = ESCAPE_LINE;
}
function lose(text) {
  G.running = false; stopTimers();
  el("blood-edge").style.opacity = 0;
  el("game-screen").classList.add("hidden");
  el("lose-screen").classList.remove("hidden");
  el("lose-text").textContent = text;
}
