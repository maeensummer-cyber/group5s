/* ===================================================
   game.js — محرك اللعبة الرئيسي
   يدير الحلقة، الفيزياء، التصادمات، الأهداف، الوقت والرسم
   =================================================== */

class Game {
  constructor(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    canvas.width = CONFIG.WIDTH;
    canvas.height = CONFIG.HEIGHT;

    this.matchTime = opts.matchTime;      // بالثواني
    this.difficulty = opts.difficulty;
    this.onGoal = opts.onGoal || (() => {});
    this.onEnd = opts.onEnd || (() => {});
    this.onTimer = opts.onTimer || (() => {});
    this.onAnnounce = opts.onAnnounce || (() => {});

    // مدير الإدخال يُنشأ مرة واحدة خارجيًا ويُمرّر هنا (تفاديًا لتكرار المستمعين)
    this.input = opts.input || new InputManager();
    this.reset();
  }

  reset() {
    // اللاعب (يسار، يهاجم يمين) والخصم (يمين، يهاجم يسار)
    this.player = new Car(160, '#2ea8ff', 1);
    this.opponent = new Car(CONFIG.WIDTH - 160, '#ff5a5a', -1);
    this.ai = new AI(this.opponent, this.difficulty);

    this.ball = new Ball();
    this.crowd = new Crowd();
    this.particles = new ParticleSystem();

    this.scoreHome = 0;
    this.scoreAway = 0;
    this.timeLeft = this.matchTime;
    this.frame = 0;
    this.resetTimer = 0;       // تجميد قصير بعد الهدف
    this.running = false;
    this.lastSecond = Math.ceil(this.timeLeft);

    this.initBoostPads();
  }

  initBoostPads() {
    const groundY = CONFIG.HEIGHT - CONFIG.GROUND_H;
    this.boostPads = CONFIG.BOOST_PADS.map(p => ({
      x: p.x * CONFIG.WIDTH,
      y: groundY - 10,
      big: p.big,
      active: true,
      cooldown: 0,
      amount: p.big ? 100 : 34,
    }));
  }

  start() {
    this.running = true;
    this.startTime = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  stop() { this.running = false; }

  loop(now) {
    if (!this.running) return;
    this.update();
    this.draw();
    requestAnimationFrame(this.loop);
  }

  // -------------------- التحديث --------------------
  update() {
    this.frame++;

    // تجميد بعد الهدف
    if (this.resetTimer > 0) {
      this.resetTimer--;
      this.crowd.update();
      this.particles.update();
      if (this.resetTimer === 0) this.kickoff();
      return;
    }

    // مؤقّت المباراة
    this.timeLeft -= 1 / 60;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.endMatch();
      return;
    }
    const sec = Math.ceil(this.timeLeft);
    if (sec !== this.lastSecond) {
      this.lastSecond = sec;
      this.onTimer(sec);
    }

    // إدخال اللاعب والخصم
    const pIn = this.input.read();
    const aIn = this.ai.think(this.ball);

    this.player.update(pIn, this.particles);
    this.opponent.update(aIn, this.particles);
    this.ball.update(this.particles);

    // تصادمات
    this.collideCarBall(this.player);
    this.collideCarBall(this.opponent);
    this.collideCars();
    this.checkBoostPads();
    this.checkGoal();

    this.crowd.update();
    this.particles.update();
  }

  // تصادم سيارة مع الكرة (دفع الكرة حسب زخم السيارة)
  collideCarBall(car) {
    const C = CONFIG.CAR;
    // أقرب نقطة على مستطيل السيارة للكرة
    const halfW = C.W / 2, halfH = C.H / 2;
    const cx = Utils.clamp(this.ball.x, car.x - halfW, car.x + halfW);
    const cy = Utils.clamp(this.ball.y, car.y - halfH, car.y + halfH);
    const dx = this.ball.x - cx;
    const dy = this.ball.y - cy;
    const d = Math.hypot(dx, dy);

    if (d < this.ball.r && d > 0) {
      const nx = dx / d, ny = dy / d;
      // ادفع الكرة خارج السيارة
      const overlap = this.ball.r - d;
      this.ball.x += nx * overlap;
      this.ball.y += ny * overlap;

      // انقل زخم السيارة + دفعة أساسية
      const power = 6 + Math.hypot(car.vx, car.vy) * 0.9 + (car.boosting ? 6 : 0);
      this.ball.vx = nx * power + car.vx * 0.6;
      this.ball.vy = ny * power + car.vy * 0.6 - 1.5;

      this.particles.impact(this.ball.x, this.ball.y, car.teamColor, 10);
    }
  }

  // تصادم السيارتين مع بعض (دفع بسيط)
  collideCars() {
    const a = this.player, b = this.opponent;
    const dx = b.x - a.x, dy = b.y - a.y;
    const minX = CONFIG.CAR.W * 0.8;
    if (Math.abs(dx) < minX && Math.abs(dy) < CONFIG.CAR.H) {
      const push = (minX - Math.abs(dx)) / 2 * Math.sign(dx || 1);
      a.x -= push; b.x += push;
      const tmp = a.vx; a.vx = b.vx * 0.5; b.vx = tmp * 0.5;
    }
  }

  // بادات البوست
  checkBoostPads() {
    for (const pad of this.boostPads) {
      if (!pad.active) {
        pad.cooldown--;
        if (pad.cooldown <= 0) pad.active = true;
        continue;
      }
      for (const car of [this.player, this.opponent]) {
        if (Utils.dist(car.x, car.y, pad.x, pad.y) < 34) {
          car.addBoost(pad.amount);
          pad.active = false;
          pad.cooldown = CONFIG.BOOST_PAD_COOLDOWN;
          this.particles.impact(pad.x, pad.y, '#ffd23f', 14);
          break;
        }
      }
    }
  }

  // فحص دخول الكرة للمرمى
  checkGoal() {
    const groundY = CONFIG.HEIGHT - CONFIG.GROUND_H;
    const goalTop = groundY - CONFIG.GOAL.H;
    // مرمى اليسار = هدف للخصم؛ مرمى اليمين = هدف للاعب
    if (this.ball.x - this.ball.r < 4 && this.ball.y > goalTop) {
      this.goal('away');
    } else if (this.ball.x + this.ball.r > CONFIG.WIDTH - 4 && this.ball.y > goalTop) {
      this.goal('home');
    }
  }

  goal(team) {
    if (team === 'home') { this.scoreHome++; this.lastScorer = 1; }
    else { this.scoreAway++; this.lastScorer = -1; }

    this.crowd.cheer();
    this.particles.confetti(team === 'home' ? '#2ea8ff' : '#ff5a5a');
    this.resetTimer = CONFIG.RESET_DELAY;
    this.onGoal(this.scoreHome, this.scoreAway, team);
    this.onAnnounce('⚽ هدف!', team === 'home' ? '#2ea8ff' : '#ff5a5a');
  }

  kickoff() {
    this.player.reset();
    this.opponent.reset();
    // الكرة تنطلق باتجاه من استقبل الهدف
    this.ball.reset(this.lastScorer ? this.lastScorer : 0);
  }

  endMatch() {
    this.running = false;
    let result;
    if (this.scoreHome > this.scoreAway) result = 'win';
    else if (this.scoreHome < this.scoreAway) result = 'lose';
    else result = 'draw';
    this.onEnd(result, this.scoreHome, this.scoreAway);
  }

  // -------------------- الرسم --------------------
  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    this.drawArena(ctx);
    this.crowd.draw(ctx, this.frame * 16);
    this.drawGoals(ctx);
    this.drawBoostPads(ctx);

    this.ball.draw(ctx);
    this.player.draw(ctx);
    this.opponent.draw(ctx);
    this.particles.draw(ctx);

    if (this.resetTimer > 0) this.drawGoalFlash(ctx);
  }

  drawArena(ctx) {
    const W = CONFIG.WIDTH, H = CONFIG.HEIGHT;
    const groundY = H - CONFIG.GROUND_H;

    // أرضية الملعب
    const g = ctx.createLinearGradient(0, groundY, 0, H);
    g.addColorStop(0, '#123a24');
    g.addColorStop(1, '#0a2417');
    ctx.fillStyle = g;
    ctx.fillRect(0, groundY, W, CONFIG.GROUND_H);

    // خط المنتصف
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W / 2, 108);
    ctx.lineTo(W / 2, groundY);
    ctx.stroke();

    // دائرة المنتصف
    ctx.beginPath();
    ctx.arc(W / 2, groundY, 60, Math.PI, Math.PI * 2);
    ctx.stroke();

    // خط الأرض
    ctx.strokeStyle = 'rgba(25,211,255,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(W, groundY);
    ctx.stroke();
  }

  drawGoals(ctx) {
    const H = CONFIG.HEIGHT, W = CONFIG.WIDTH;
    const groundY = H - CONFIG.GROUND_H;
    const gTop = groundY - CONFIG.GOAL.H;

    const drawNet = (x, color, dir) => {
      ctx.save();
      // إطار المرمى
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.shadowColor = color;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(x, groundY);
      ctx.lineTo(x, gTop);
      ctx.lineTo(x + dir * CONFIG.GOAL.W, gTop);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // الشبكة
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      for (let yy = gTop; yy < groundY; yy += 12) {
        ctx.beginPath();
        ctx.moveTo(x, yy);
        ctx.lineTo(x + dir * CONFIG.GOAL.W, yy);
        ctx.stroke();
      }
      for (let i = 0; i <= CONFIG.GOAL.W; i += 8) {
        ctx.beginPath();
        ctx.moveTo(x + dir * i, gTop);
        ctx.lineTo(x + dir * i, groundY);
        ctx.stroke();
      }
      ctx.restore();
    };

    drawNet(0, '#2ea8ff', 1);            // مرمى اللاعب (يسار)
    drawNet(W, '#ff5a5a', -1);           // مرمى الخصم (يمين)
  }

  drawBoostPads(ctx) {
    for (const pad of this.boostPads) {
      if (!pad.active) {
        // مكان الباد وهو غير نشط (باهت)
        ctx.strokeStyle = 'rgba(255,210,63,0.2)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pad.x, pad.y, pad.big ? 14 : 9, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      const pulse = 1 + Math.sin(this.frame * 0.1) * 0.15;
      const r = (pad.big ? 14 : 9) * pulse;
      ctx.save();
      ctx.shadowColor = '#ffd23f';
      ctx.shadowBlur = 14;
      const grad = ctx.createRadialGradient(pad.x, pad.y, 1, pad.x, pad.y, r);
      grad.addColorStop(0, '#fff6c9');
      grad.addColorStop(1, pad.big ? '#ff8c1a' : '#ffd23f');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(pad.x, pad.y - r);
      ctx.lineTo(pad.x + r * 0.6, pad.y);
      ctx.lineTo(pad.x, pad.y + r);
      ctx.lineTo(pad.x - r * 0.6, pad.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawGoalFlash(ctx) {
    const a = (this.resetTimer / CONFIG.RESET_DELAY) * 0.25;
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
  }
}
