(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const DEG = Math.PI / 180;

  // ---------- Input ----------
  const keys = {};
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  function bindHold(id, code) {
    const el = document.getElementById(id);
    const on = (ev) => { ev.preventDefault(); keys[code] = true; };
    const off = (ev) => { ev.preventDefault(); keys[code] = false; };
    el.addEventListener('touchstart', on, { passive: false });
    el.addEventListener('touchend', off, { passive: false });
    el.addEventListener('touchcancel', off, { passive: false });
    el.addEventListener('mousedown', on);
    el.addEventListener('mouseup', off);
    el.addEventListener('mouseleave', off);
  }
  bindHold('tc-left', 'ArrowLeft');
  bindHold('tc-right', 'ArrowRight');
  bindHold('tc-gas', 'ArrowUp');
  bindHold('tc-brake', 'ArrowDown');

  function isDown(...codes) { return codes.some((c) => keys[c]); }

  // ---------- Audio (simple WebAudio beeps, no assets) ----------
  let actx = null;
  function ensureAudio() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
  }
  function beep(freq, duration, type = 'sine', vol = 0.15, delay = 0) {
    if (!actx) return;
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = vol;
    osc.connect(gain).connect(actx.destination);
    const t0 = actx.currentTime + delay;
    osc.start(t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.stop(t0 + duration + 0.02);
  }
  function sfxSuccess() { beep(523, 0.12, 'triangle', 0.18, 0); beep(659, 0.12, 'triangle', 0.18, 0.12); beep(784, 0.2, 'triangle', 0.18, 0.24); }
  function sfxBusted() { beep(180, 0.35, 'sawtooth', 0.2, 0); beep(120, 0.4, 'sawtooth', 0.18, 0.1); }
  function sfxTick() { beep(880, 0.05, 'square', 0.06, 0); }
  function sfxStart() { beep(440, 0.1, 'triangle', 0.15, 0); beep(660, 0.15, 'triangle', 0.15, 0.1); }

  // ---------- Geometry helpers ----------
  function getCorners(cx, cy, angle, w, h) {
    const hw = w / 2, hh = h / 2;
    const c = Math.cos(angle), s = Math.sin(angle);
    const pts = [
      [-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh],
    ];
    return pts.map(([x, y]) => ({ x: cx + x * c - y * s, y: cy + x * s + y * c }));
  }

  function axesOf(corners) {
    const axes = [];
    for (let i = 0; i < 2; i++) {
      const p1 = corners[i], p2 = corners[i + 1];
      let ax = -(p2.y - p1.y), ay = p2.x - p1.x;
      const len = Math.hypot(ax, ay) || 1;
      axes.push({ x: ax / len, y: ay / len });
    }
    return axes;
  }

  function project(corners, axis) {
    let min = Infinity, max = -Infinity;
    for (const p of corners) {
      const d = p.x * axis.x + p.y * axis.y;
      min = Math.min(min, d);
      max = Math.max(max, d);
    }
    return [min, max];
  }

  function obbIntersect(cornersA, cornersB) {
    const axes = [...axesOf(cornersA), ...axesOf(cornersB)];
    for (const axis of axes) {
      const [minA, maxA] = project(cornersA, axis);
      const [minB, maxB] = project(cornersB, axis);
      if (maxA < minB || maxB < minA) return false;
    }
    return true;
  }

  function rectCorners(car) {
    return getCorners(car.x, car.y, car.angle, car.w, car.h);
  }

  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // ---------- Level configuration ----------
  function getLevelConfig(level) {
    const timeLimit = Math.max(18, 55 - (level - 1) * 4);
    const policeCount = Math.min(6, 1 + Math.floor((level - 1) / 1.2));
    const policeMaxSpeed = 2.0 + (level - 1) * 0.18;
    const detectionRadius = Math.max(120, 250 - (level - 1) * 12);
    const spotW = Math.max(60, 118 - (level - 1) * 6);
    const spotH = 56;
    const obstacleCount = Math.min(11, 1 + level);
    const angleToleranceDeg = Math.max(9, 26 - (level - 1) * 1.6);
    return { timeLimit, policeCount, policeMaxSpeed, detectionRadius, spotW, spotH, obstacleCount, angleToleranceDeg };
  }

  // ---------- Entities ----------
  const CAR_W = 40, CAR_H = 22;

  class Car {
    constructor(x, y, angle) {
      this.x = x; this.y = y; this.angle = angle;
      this.speed = 0;
      this.w = CAR_W; this.h = CAR_H;
    }
    corners() { return rectCorners(this); }
  }

  class PlayerCar extends Car {
    constructor(x, y, angle) {
      super(x, y, angle);
      this.maxSpeed = 4.6;
      this.maxReverse = -2.4;
      this.accel = 0.14;
      this.brakePower = 0.28;
      this.friction = 0.045;
      this.turnRate = 3.0 * DEG;
    }
    update(dt) {
      const gas = isDown('ArrowUp', 'KeyW');
      const brake = isDown('ArrowDown', 'KeyS');
      const left = isDown('ArrowLeft', 'KeyA');
      const right = isDown('ArrowRight', 'KeyD');
      const handbrake = isDown('Space');

      if (gas) {
        this.speed += this.accel * dt;
      } else if (brake) {
        this.speed -= this.brakePower * dt;
      } else {
        const f = this.friction * dt;
        if (this.speed > 0) this.speed = Math.max(0, this.speed - f);
        else if (this.speed < 0) this.speed = Math.min(0, this.speed + f);
      }
      if (handbrake) {
        const f = this.friction * 3 * dt;
        if (this.speed > 0) this.speed = Math.max(0, this.speed - f);
        else if (this.speed < 0) this.speed = Math.min(0, this.speed + f);
      }

      this.speed = Math.max(this.maxReverse, Math.min(this.maxSpeed, this.speed));

      const steerFactor = Math.min(1, Math.abs(this.speed) / 2.2);
      const dir = this.speed >= 0 ? 1 : -1;
      if (left) this.angle -= this.turnRate * dt * steerFactor * dir;
      if (right) this.angle += this.turnRate * dt * steerFactor * dir;

      this.x += Math.cos(this.angle) * this.speed * dt;
      this.y += Math.sin(this.angle) * this.speed * dt;

      const hw = this.w / 2, hh = this.h / 2;
      const margin = Math.max(hw, hh);
      let hitWall = false;
      if (this.x < margin) { this.x = margin; hitWall = true; }
      if (this.x > W - margin) { this.x = W - margin; hitWall = true; }
      if (this.y < margin) { this.y = margin; hitWall = true; }
      if (this.y > H - margin) { this.y = H - margin; hitWall = true; }
      if (hitWall) this.speed *= 0.3;
    }
  }

  class PoliceCar extends Car {
    constructor(x, y, angle, maxSpeed) {
      super(x, y, angle);
      this.maxSpeed = maxSpeed;
      this.turnRate = 2.4 * DEG;
      this.accel = 0.09;
      this.chasing = false;
      this.patrolTarget = null;
      this.sirenPhase = Math.random() * Math.PI * 2;
    }
    pickPatrolTarget() {
      this.patrolTarget = { x: 60 + Math.random() * (W - 120), y: 60 + Math.random() * (H - 120) };
    }
    update(dt, player, detectionRadius) {
      const dx = player.x - this.x, dy = player.y - this.y;
      const dist = Math.hypot(dx, dy);
      const wasChasing = this.chasing;
      if (dist < detectionRadius) this.chasing = true;
      else if (dist > detectionRadius * 1.4) this.chasing = false;

      let targetX, targetY;
      if (this.chasing) {
        targetX = player.x; targetY = player.y;
      } else {
        if (!this.patrolTarget || Math.hypot(this.patrolTarget.x - this.x, this.patrolTarget.y - this.y) < 30) {
          this.pickPatrolTarget();
        }
        targetX = this.patrolTarget.x; targetY = this.patrolTarget.y;
      }

      const targetAngle = Math.atan2(targetY - this.y, targetX - this.x);
      let diff = normAngle(targetAngle - this.angle);
      const maxTurn = this.turnRate * dt * (0.6 + 0.4 * Math.min(1, Math.abs(this.speed) / this.maxSpeed));
      this.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));

      const topSpeed = this.chasing ? this.maxSpeed : this.maxSpeed * 0.55;
      this.speed += this.accel * dt;
      this.speed = Math.min(topSpeed, this.speed);
      if (Math.abs(diff) > 1.3) this.speed *= 0.96;

      this.x += Math.cos(this.angle) * this.speed * dt;
      this.y += Math.sin(this.angle) * this.speed * dt;

      const hw = this.w / 2, hh = this.h / 2;
      const margin = Math.max(hw, hh) + 4;
      if (this.x < margin || this.x > W - margin || this.y < margin || this.y > H - margin) {
        this.x = Math.max(margin, Math.min(W - margin, this.x));
        this.y = Math.max(margin, Math.min(H - margin, this.y));
        this.patrolTarget = null;
      }

      return !wasChasing && this.chasing;
    }
  }

  // ---------- Game ----------
  const State = { START: 'start', PLAYING: 'playing', PAUSED: 'paused', LEVEL_COMPLETE: 'level_complete', BUSTED: 'busted', GAME_OVER: 'game_over' };

  const game = {
    state: State.START,
    level: 1,
    lives: 3,
    score: 0,
    timeLeft: 0,
    parkProgress: 0,
    player: null,
    police: [],
    obstacles: [],
    spot: null,
    config: null,
    shake: 0,
    flash: 0,
    lastTs: 0,
    justSpotted: 0,
  };

  function rectsOverlapAABB(a, b, pad = 0) {
    return !(a.x + a.w / 2 + pad < b.x - b.w / 2 ||
             b.x + b.w / 2 + pad < a.x - a.w / 2 ||
             a.y + a.h / 2 + pad < b.y - b.h / 2 ||
             b.y + b.h / 2 + pad < a.y - a.h / 2);
  }

  function buildLevel(level) {
    const cfg = getLevelConfig(level);
    game.config = cfg;
    game.timeLeft = cfg.timeLimit;
    game.parkProgress = 0;

    const startCorner = level % 2 === 0 ? { x: 70, y: H - 70 } : { x: 70, y: 70 };
    game.player = new PlayerCar(startCorner.x, startCorner.y, 0);

    const spotAngleOptions = [0, Math.PI / 2];
    const spotAngle = spotAngleOptions[Math.floor(Math.random() * spotAngleOptions.length)];
    let spot;
    for (let tries = 0; tries < 200; tries++) {
      const sx = 150 + Math.random() * (W - 300);
      const sy = 150 + Math.random() * (H - 300);
      if (Math.hypot(sx - game.player.x, sy - game.player.y) < 260) continue;
      spot = { x: sx, y: sy, w: cfg.spotW, h: cfg.spotH, angle: spotAngle };
      break;
    }
    if (!spot) spot = { x: W / 2, y: H / 2, w: cfg.spotW, h: cfg.spotH, angle: spotAngle };
    game.spot = spot;

    game.obstacles = [];
    for (let i = 0; i < cfg.obstacleCount; i++) {
      let placed = false;
      for (let tries = 0; tries < 100 && !placed; tries++) {
        const ow = CAR_W, oh = CAR_H;
        const ox = 50 + Math.random() * (W - 100);
        const oy = 50 + Math.random() * (H - 100);
        const cand = { x: ox, y: oy, w: ow + 20, h: oh + 20 };
        const spotBox = { x: spot.x, y: spot.y, w: spot.w + 40, h: spot.h + 40 };
        const startBox = { x: game.player.x, y: game.player.y, w: 100, h: 100 };
        if (rectsOverlapAABB(cand, spotBox) || rectsOverlapAABB(cand, startBox)) continue;
        let overlapsOther = false;
        for (const o of game.obstacles) {
          if (rectsOverlapAABB(cand, { x: o.x, y: o.y, w: o.w + 10, h: o.h + 10 })) { overlapsOther = true; break; }
        }
        if (overlapsOther) continue;
        game.obstacles.push({ x: ox, y: oy, w: ow, h: oh, angle: Math.random() < 0.5 ? 0 : Math.PI / 2 });
        placed = true;
      }
    }

    game.police = [];
    for (let i = 0; i < cfg.policeCount; i++) {
      let px, py;
      let tries = 0;
      do {
        px = 40 + Math.random() * (W - 80);
        py = 40 + Math.random() * (H - 80);
        tries++;
      } while (Math.hypot(px - game.player.x, py - game.player.y) < 180 && tries < 50);
      const p = new PoliceCar(px, py, Math.random() * Math.PI * 2, cfg.policeMaxSpeed);
      game.police.push(p);
    }

    game.shake = 0;
    game.flash = 0;
  }

  function startGame() {
    ensureAudio();
    sfxStart();
    game.level = 1;
    game.lives = 3;
    game.score = 0;
    buildLevel(game.level);
    game.state = State.PLAYING;
    hideAllOverlays();
  }

  function retryLevel() {
    buildLevel(game.level);
    game.state = State.PLAYING;
    hideAllOverlays();
  }

  function nextLevel() {
    game.level += 1;
    buildLevel(game.level);
    game.state = State.PLAYING;
    hideAllOverlays();
  }

  function loseLife(reason) {
    game.lives -= 1;
    game.shake = 18;
    game.flash = 12;
    sfxBusted();
    if (game.lives <= 0) {
      game.state = State.GAME_OVER;
      document.getElementById('finalStats').textContent =
        `You reached level ${game.level} with a score of ${game.score}.`;
      show('gameOverOverlay');
    } else {
      game.state = State.BUSTED;
      document.getElementById('bustedTitle').textContent = reason === 'time' ? "TIME'S UP!" : 'BUSTED!';
      document.getElementById('bustedStats').textContent =
        `${reason === 'time' ? 'You ran out of time.' : 'The police caught you.'} Lives left: ${game.lives}`;
      show('bustedOverlay');
    }
  }

  function completeLevel() {
    const bonus = Math.round(game.timeLeft * 10) + game.level * 50;
    game.score += bonus;
    sfxSuccess();
    game.state = State.LEVEL_COMPLETE;
    document.getElementById('levelCompleteStats').textContent =
      `Level ${game.level} parked! +${bonus} points. Total score: ${game.score}`;
    show('levelCompleteOverlay');
  }

  function togglePause() {
    if (game.state === State.PLAYING) {
      game.state = State.PAUSED;
      show('pauseOverlay');
    } else if (game.state === State.PAUSED) {
      game.state = State.PLAYING;
      hide('pauseOverlay');
    }
  }

  function hideAllOverlays() {
    ['overlay', 'pauseOverlay', 'levelCompleteOverlay', 'bustedOverlay', 'gameOverOverlay'].forEach(hide);
  }
  function show(id) { document.getElementById(id).classList.remove('hidden'); }
  function hide(id) { document.getElementById(id).classList.add('hidden'); }

  document.getElementById('startBtn').addEventListener('click', startGame);
  document.getElementById('resumeBtn').addEventListener('click', togglePause);
  document.getElementById('nextLevelBtn').addEventListener('click', nextLevel);
  document.getElementById('retryBtn').addEventListener('click', retryLevel);
  document.getElementById('restartBtn').addEventListener('click', startGame);

  // ---------- Parking check ----------
  function checkParked(player, spot, toleranceDeg) {
    const c = Math.cos(-spot.angle), s = Math.sin(-spot.angle);
    const dx = player.x - spot.x, dy = player.y - spot.y;
    const lx = dx * c - dy * s;
    const ly = dx * s + dy * c;
    const withinX = Math.abs(lx) < (spot.w - player.w * 0.6) / 2;
    const withinY = Math.abs(ly) < (spot.h - player.h * 0.6) / 2;
    let angleDiff = normAngle(player.angle - spot.angle);
    angleDiff = Math.min(Math.abs(angleDiff), Math.abs(normAngle(angleDiff - Math.PI)));
    const aligned = angleDiff < toleranceDeg * DEG;
    const slow = Math.abs(player.speed) < 0.35;
    return withinX && withinY && aligned && slow;
  }

  // ---------- Update ----------
  function update(dt) {
    if (game.state !== State.PLAYING) return;

    game.timeLeft -= dt / 60;
    if (game.timeLeft <= 5 && game.timeLeft > 0 && Math.floor(game.timeLeft * 2) !== Math.floor((game.timeLeft + dt / 60) * 2)) {
      sfxTick();
    }
    if (game.timeLeft <= 0) {
      game.timeLeft = 0;
      loseLife('time');
      return;
    }

    game.player.update(dt);

    const pCorners = game.player.corners();
    for (const o of game.obstacles) {
      const oCorners = getCorners(o.x, o.y, o.angle, o.w, o.h);
      if (obbIntersect(pCorners, oCorners)) {
        loseLife('crash');
        return;
      }
    }

    let spotted = false;
    for (const p of game.police) {
      const becameChasing = p.update(dt, game.player, game.config.detectionRadius);
      if (becameChasing) spotted = true;
      const polCorners = p.corners();
      if (obbIntersect(pCorners, polCorners)) {
        loseLife('caught');
        return;
      }
    }
    if (spotted && game.justSpotted <= 0) {
      game.justSpotted = 40;
      beep(700, 0.15, 'sawtooth', 0.12, 0);
    }
    if (game.justSpotted > 0) game.justSpotted -= dt;

    if (checkParked(game.player, game.spot, game.config.angleToleranceDeg)) {
      game.parkProgress += dt / 60;
      if (game.parkProgress >= 1.0) {
        completeLevel();
        return;
      }
    } else {
      game.parkProgress = Math.max(0, game.parkProgress - dt / 30);
    }

    if (game.shake > 0) game.shake = Math.max(0, game.shake - dt);
    if (game.flash > 0) game.flash = Math.max(0, game.flash - dt);
  }

  // ---------- Rendering ----------
  function drawCar(car, bodyColor, isPolice, siren) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(-car.w / 2 + 2, -car.h / 2 + 3, car.w, car.h);

    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, -car.w / 2, -car.h / 2, car.w, car.h, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(20,30,45,0.85)';
    roundRect(ctx, car.w / 2 - 14, -car.h / 2 + 3, 10, car.h - 6, 2);
    ctx.fill();

    ctx.fillStyle = '#fff59a';
    ctx.beginPath();
    ctx.arc(car.w / 2 - 2, -car.h / 2 + 3, 2, 0, Math.PI * 2);
    ctx.arc(car.w / 2 - 2, car.h / 2 - 3, 2, 0, Math.PI * 2);
    ctx.fill();

    if (isPolice) {
      ctx.fillStyle = siren ? '#ff3b3b' : '#3b82ff';
      ctx.fillRect(-6, -car.h / 2 - 3, 12, 4);
    }

    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawBackground() {
    ctx.fillStyle = '#2b2f36';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, W - 8, H - 8);
  }

  function drawSpot(spot, progress) {
    ctx.save();
    ctx.translate(spot.x, spot.y);
    ctx.rotate(spot.angle);
    ctx.strokeStyle = progress > 0 ? `rgba(80,220,120,${0.6 + progress * 0.4})` : 'rgba(240,183,59,0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(-spot.w / 2, -spot.h / 2, spot.w, spot.h);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', 0, 0);
    ctx.restore();

    if (progress > 0 && progress < 1) {
      ctx.save();
      const barW = spot.w;
      ctx.translate(spot.x - barW / 2, spot.y - spot.h / 2 - 14);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(0, 0, barW, 6);
      ctx.fillStyle = '#50dc78';
      ctx.fillRect(0, 0, barW * progress, 6);
      ctx.restore();
    }
  }

  function drawObstacle(o) {
    drawCar({ x: o.x, y: o.y, angle: o.angle, w: o.w, h: o.h }, '#5b6472', false, false);
  }

  function drawDetectionRadius() {
    if (!game.config) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,80,80,0.12)';
    for (const p of game.police) {
      if (p.chasing) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, game.config.detectionRadius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHUD() {
    ctx.save();
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#e6edf3';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Level ${game.level}`, 14, 12);
    ctx.fillText(`Score ${game.score}`, 14, 34);

    ctx.textAlign = 'right';
    const timeColor = game.timeLeft <= 5 ? '#ff5555' : '#e6edf3';
    ctx.fillStyle = timeColor;
    ctx.fillText(`Time ${game.timeLeft.toFixed(1)}s`, W - 14, 12);

    ctx.fillStyle = '#e6edf3';
    ctx.fillText(`Lives ${'♥'.repeat(Math.max(0, game.lives))}${'♡'.repeat(Math.max(0, 3 - game.lives))}`, W - 14, 34);

    const anyChasing = game.police.some((p) => p.chasing);
    if (anyChasing) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff5555';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('SPOTTED!', W / 2, 12);
    }
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (game.shake > 0) {
      const s = game.shake;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    drawBackground();
    if (game.spot) drawSpot(game.spot, game.parkProgress);
    drawDetectionRadius();
    for (const o of game.obstacles) drawObstacle(o);
    const sirenOn = Math.floor(performance.now() / 200) % 2 === 0;
    for (const p of game.police) drawCar(p, p.chasing ? '#2f3b52' : '#26314a', true, sirenOn);
    if (game.player) drawCar(game.player, '#f0b73b', false, false);
    ctx.restore();

    drawHUD();

    if (game.flash > 0) {
      ctx.fillStyle = `rgba(255,0,0,${game.flash / 40})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ---------- Main loop ----------
  function loop(ts) {
    if (!game.lastTs) game.lastTs = ts;
    const dtMs = ts - game.lastTs;
    game.lastTs = ts;
    const dt = Math.min(2.5, dtMs / (1000 / 60));

    update(dt);
    render();

    requestAnimationFrame(loop);
  }

  buildLevel(1);
  render();
  requestAnimationFrame(loop);
})();
