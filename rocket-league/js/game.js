// ===== اللعبة الرئيسية =====
(function () {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  const W = canvas.width;   // 960
  const H = canvas.height;  // 600
  const STAND_H = 70;       // ارتفاع المدرجات

  // منطقة اللعب (الملعب داخل المدرجات)
  const field = {
    x: 28,
    y: STAND_H,
    w: W - 56,
    h: H - STAND_H * 2,
    goalHeight: 150,
  };

  // ===== الإعدادات =====
  const MATCH_TIME = 120; // ثانية — وقت أطول للمباراة (دقيقتان)

  // ===== الكائنات =====
  const crowd = new Crowd(W, H, STAND_H);
  const ball = new Ball(field);
  const player = new Car(field, field.x + field.w * 0.25, field.y + field.h / 2, "#2d8cff", false);
  const ai = new Car(field, field.x + field.w * 0.75, field.y + field.h / 2, "#ff8c1a", true);

  // نقاط البوست على الأرض
  const boostPads = [
    { x: field.x + field.w * 0.5, y: field.y + field.h * 0.25 },
    { x: field.x + field.w * 0.5, y: field.y + field.h * 0.75 },
    { x: field.x + field.w * 0.2, y: field.y + field.h * 0.5 },
    { x: field.x + field.w * 0.8, y: field.y + field.h * 0.5 },
    { x: field.x + field.w * 0.5, y: field.y + field.h * 0.5 },
  ].map((p) => ({ ...p, active: true, cooldown: 0, radius: 16 }));

  // ===== الحالة =====
  const state = {
    running: false,
    scoreBlue: 0,
    scoreOrange: 0,
    timeLeft: MATCH_TIME,
    goalFlash: 0,
    goalText: "",
    lastTime: 0,
  };

  // ===== الإدخال =====
  const keys = {};
  const input = { up: false, down: false, left: false, right: false, boost: false };

  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    Sound.init();
  });
  window.addEventListener("keyup", (e) => (keys[e.code] = false));

  function readInput() {
    input.up = keys["ArrowUp"] || keys["KeyW"];
    input.down = keys["ArrowDown"] || keys["KeyS"];
    input.left = keys["ArrowLeft"] || keys["KeyA"];
    input.right = keys["ArrowRight"] || keys["KeyD"];
    input.boost = keys["Space"] || keys["ShiftLeft"] || keys["ShiftRight"];
  }

  // ===== عناصر الواجهة =====
  const el = {
    scoreBlue: document.getElementById("scoreBlue"),
    scoreOrange: document.getElementById("scoreOrange"),
    timer: document.getElementById("timer"),
    boostBar: document.getElementById("boostBar"),
    boostValue: document.getElementById("boostValue"),
    startScreen: document.getElementById("startScreen"),
    endScreen: document.getElementById("endScreen"),
    endTitle: document.getElementById("endTitle"),
    finalScore: document.getElementById("finalScore"),
  };

  document.getElementById("startBtn").addEventListener("click", startGame);
  document.getElementById("restartBtn").addEventListener("click", startGame);

  function startGame() {
    Sound.init();
    Sound.whistle();
    state.running = true;
    state.scoreBlue = 0;
    state.scoreOrange = 0;
    state.timeLeft = MATCH_TIME;
    state.goalFlash = 0;
    ball.reset();
    player.reset();
    ai.reset();
    boostPads.forEach((p) => { p.active = true; p.cooldown = 0; });
    el.startScreen.classList.add("hidden");
    el.endScreen.classList.add("hidden");
    updateHUD();
  }

  function endGame() {
    state.running = false;
    Sound.whistle();
    let title;
    if (state.scoreBlue > state.scoreOrange) title = "🎉 فزت! أحسنت";
    else if (state.scoreBlue < state.scoreOrange) title = "😞 خسرت.. حاول مرة ثانية";
    else title = "🤝 تعادل!";
    el.endTitle.textContent = title;
    el.finalScore.textContent = `${state.scoreBlue} - ${state.scoreOrange}`;
    el.endScreen.classList.remove("hidden");
  }

  // ===== الفيزياء والاصطدامات =====
  function collideCarBall(car) {
    const d = Utils.dist(car.x, car.y, ball.x, ball.y);
    const minDist = ball.radius + car.w * 0.42;
    if (d < minDist) {
      const nx = (ball.x - car.x) / (d || 1);
      const ny = (ball.y - car.y) / (d || 1);

      // إبعاد الكرة خارج السيارة
      const overlap = minDist - d;
      ball.x += nx * overlap;
      ball.y += ny * overlap;

      // قوة الضربة تعتمد على سرعة السيارة + دفعة أساسية
      const carSpeed = Math.hypot(car.vx, car.vy);
      const power = 180 + carSpeed * 1.15 + (car.boosting ? 140 : 0);
      ball.vx = nx * power + car.vx * 0.35;
      ball.vy = ny * power + car.vy * 0.35;

      Sound.hit();
    }
  }

  function collideCars(a, b) {
    const d = Utils.dist(a.x, a.y, b.x, b.y);
    const minDist = (a.w + b.w) * 0.42;
    if (d < minDist) {
      const nx = (b.x - a.x) / (d || 1);
      const ny = (b.y - a.y) / (d || 1);
      const overlap = (minDist - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      // تبادل بسيط للدفع
      const push = 120;
      a.vx -= nx * push * 0.5; a.vy -= ny * push * 0.5;
      b.vx += nx * push * 0.5; b.vy += ny * push * 0.5;
    }
  }

  function checkGoals() {
    const goalTop = field.y + field.h / 2 - field.goalHeight / 2;
    const goalBottom = field.y + field.h / 2 + field.goalHeight / 2;
    const inY = ball.y > goalTop && ball.y < goalBottom;

    // مرمى اليسار = هدف للخصم (البرتقالي)
    if (ball.x - ball.radius < field.x - 6 && inY) {
      scoreGoal("orange");
    }
    // مرمى اليمين = هدف للاعب (الأزرق)
    else if (ball.x + ball.radius > field.x + field.w + 6 && inY) {
      scoreGoal("blue");
    }
  }

  function scoreGoal(team) {
    if (team === "blue") {
      state.scoreBlue++;
      state.goalText = "⚽ هدف رائع!";
    } else {
      state.scoreOrange++;
      state.goalText = "😟 دخل عليك هدف!";
    }
    state.goalFlash = 1.5;
    crowd.celebrate();
    Sound.goal();
    updateHUD();

    // إعادة تمركز بعد لحظة
    ball.reset();
    player.reset();
    ai.reset();
  }

  function updateBoostPads(dt) {
    for (const p of boostPads) {
      if (!p.active) {
        p.cooldown -= dt;
        if (p.cooldown <= 0) p.active = true;
        continue;
      }
      // اللاعب والخصم يلتقطان البوست
      [player, ai].forEach((car) => {
        if (p.active && Utils.dist(p.x, p.y, car.x, car.y) < p.radius + car.w * 0.4) {
          car.boost = Math.min(car.maxBoost, car.boost + 40);
          p.active = false;
          p.cooldown = 5; // يعود بعد 5 ثوانٍ
          if (car === player) Sound.pickup();
        }
      });
    }
  }

  // ===== الرسم =====
  function drawField() {
    const f = field;
    // أرضية
    ctx.fillStyle = "#1c7a34";
    ctx.fillRect(f.x, f.y, f.w, f.h);

    // شرائط العشب
    ctx.fillStyle = "#1a7030";
    for (let i = 0; i < f.w; i += 60) {
      if ((i / 60) % 2 === 0) ctx.fillRect(f.x + i, f.y, 30, f.h);
    }

    // خطوط الملعب
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 3;
    ctx.strokeRect(f.x, f.y, f.w, f.h);

    // خط المنتصف
    ctx.beginPath();
    ctx.moveTo(f.x + f.w / 2, f.y);
    ctx.lineTo(f.x + f.w / 2, f.y + f.h);
    ctx.stroke();

    // دائرة المنتصف
    ctx.beginPath();
    ctx.arc(f.x + f.w / 2, f.y + f.h / 2, 55, 0, Math.PI * 2);
    ctx.stroke();

    // المرميان
    drawGoal(f.x, true);
    drawGoal(f.x + f.w, false);
  }

  function drawGoal(x, left) {
    const f = field;
    const gTop = f.y + f.h / 2 - f.goalHeight / 2;
    const depth = 22;
    ctx.fillStyle = left ? "rgba(255,140,26,0.35)" : "rgba(45,140,255,0.35)";
    ctx.fillRect(left ? x - depth : x, gTop, depth, f.goalHeight);
    ctx.strokeStyle = left ? "#ff8c1a" : "#2d8cff";
    ctx.lineWidth = 4;
    ctx.strokeRect(left ? x - depth : x, gTop, depth, f.goalHeight);
  }

  function drawBoostPads() {
    for (const p of boostPads) {
      if (p.active) {
        const pulse = 0.6 + Math.sin(Date.now() * 0.006) * 0.4;
        ctx.fillStyle = `rgba(255,210,77,${0.4 + pulse * 0.4})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "16px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("⚡", p.x, p.y + 1);
      } else {
        ctx.strokeStyle = "rgba(255,210,77,0.25)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoalFlash() {
    if (state.goalFlash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${state.goalFlash * 0.25})`;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(255,255,255,${Utils.clamp(state.goalFlash, 0, 1)})`;
      ctx.font = "bold 52px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.goalText, W / 2, H / 2);
    }
  }

  // ===== واجهة المستخدم =====
  function updateHUD() {
    el.scoreBlue.textContent = state.scoreBlue;
    el.scoreOrange.textContent = state.scoreOrange;
    el.timer.textContent = Utils.formatTime(state.timeLeft);
    el.timer.classList.toggle("low", state.timeLeft <= 15);

    const b = Math.round(player.boost);
    el.boostBar.style.width = b + "%";
    el.boostValue.textContent = b;
    el.boostBar.classList.toggle("empty", b <= 0);
  }

  // ===== الحلقة الرئيسية =====
  function loop(now) {
    const dt = Math.min(0.033, (now - state.lastTime) / 1000 || 0);
    state.lastTime = now;

    // تحديث
    crowd.update(dt);

    if (state.running) {
      readInput();
      player.applyInput(input, dt);
      ai.aiControl(ball, dt);
      ball.update(dt);

      collideCarBall(player);
      collideCarBall(ai);
      collideCars(player, ai);
      updateBoostPads(dt);
      checkGoals();

      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        endGame();
      }
      if (state.goalFlash > 0) state.goalFlash -= dt;

      updateHUD();
    }

    // رسم
    ctx.clearRect(0, 0, W, H);
    drawField();
    crowd.draw(ctx);
    drawBoostPads();
    ball.draw(ctx);
    player.draw(ctx);
    ai.draw(ctx);
    drawGoalFlash();

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
