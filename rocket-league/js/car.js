// ===== السيارة (لاعب أو خصم ذكي) =====
class Car {
  constructor(field, x, y, color, isAI = false) {
    this.field = field;
    this.color = color;
    this.isAI = isAI;

    this.startX = x;
    this.startY = y;

    this.w = 42;
    this.h = 24;

    this.reset();

    // خصائص القيادة
    this.maxSpeed = 260;
    this.boostSpeed = 460;
    this.accel = 620;
    this.turnSpeed = 3.4;

    // البوست
    this.boost = 100;
    this.maxBoost = 100;
    this.boostDrain = 40;   // في الثانية عند الاستخدام
    this.boostRegen = 8;    // تعبئة تلقائية بطيئة
    this.boosting = false;

    this.flames = []; // جزيئات لهب البوست
  }

  reset() {
    this.x = this.startX;
    this.y = this.startY;
    this.angle = this.isAI ? Math.PI : 0; // الخصم يواجه لليسار
    this.vx = 0;
    this.vy = 0;
    this.boost = 100;
    this.flames = [];
  }

  // إدخال اللاعب: {up,down,left,right,boost}
  applyInput(input, dt) {
    let throttle = 0;
    if (input.up) throttle += 1;
    if (input.down) throttle -= 1;

    let steer = 0;
    if (input.left) steer -= 1;
    if (input.right) steer += 1;

    this._drive(throttle, steer, input.boost, dt);
  }

  _drive(throttle, steer, wantBoost, dt) {
    // الدوران (فقط عند الحركة)
    const speed = Math.hypot(this.vx, this.vy);
    const steerFactor = Utils.clamp(speed / 120, 0, 1);
    this.angle += steer * this.turnSpeed * steerFactor * dt * (throttle >= 0 ? 1 : -1);

    // البوست
    this.boosting = false;
    let targetMax = this.maxSpeed;
    if (wantBoost && this.boost > 0) {
      this.boosting = true;
      targetMax = this.boostSpeed;
      this.boost = Math.max(0, this.boost - this.boostDrain * dt);
      this._emitFlames();
    } else {
      // تعبئة تلقائية بطيئة
      this.boost = Math.min(this.maxBoost, this.boost + this.boostRegen * dt);
    }

    // التسارع باتجاه السيارة
    const ax = Math.cos(this.angle) * throttle * this.accel;
    const ay = Math.sin(this.angle) * throttle * this.accel;
    this.vx += ax * dt;
    this.vy += ay * dt;

    // حد السرعة
    const curSpeed = Math.hypot(this.vx, this.vy);
    if (curSpeed > targetMax) {
      const s = targetMax / curSpeed;
      this.vx *= s;
      this.vy *= s;
    }

    // احتكاك
    const drag = throttle === 0 ? 2.2 : 0.9;
    this.vx *= 1 - drag * dt;
    this.vy *= 1 - drag * dt;

    // تحديث الموضع
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // حدود الملعب
    const f = this.field;
    const pad = this.w / 2;
    if (this.x < f.x + pad) { this.x = f.x + pad; this.vx *= -0.3; }
    if (this.x > f.x + f.w - pad) { this.x = f.x + f.w - pad; this.vx *= -0.3; }
    if (this.y < f.y + pad) { this.y = f.y + pad; this.vy *= -0.3; }
    if (this.y > f.y + f.h - pad) { this.y = f.y + f.h - pad; this.vy *= -0.3; }

    this._updateFlames(dt);
  }

  // ذكاء الخصم: يلاحق الكرة ويحاول ضربها نحو مرمى اللاعب
  aiControl(ball, dt) {
    const f = this.field;
    // الهدف: نقطة خلف الكرة بالنسبة لمرمى اللاعب (يسار)
    const targetGoalX = f.x; // مرمى اللاعب على اليسار
    const goalY = f.y + f.h / 2;

    const dx = ball.x - targetGoalX;
    const dy = ball.y - goalY;
    const len = Math.hypot(dx, dy) || 1;
    const behindX = ball.x + (dx / len) * 55;
    const behindY = ball.y + (dy / len) * 55;

    const toX = behindX - this.x;
    const toY = behindY - this.y;
    const desired = Math.atan2(toY, toX);

    // فرق الزاوية
    let diff = desired - this.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const steer = Utils.clamp(diff * 2, -1, 1);
    const throttle = Math.abs(diff) < 1.2 ? 1 : 0.4;

    // يستخدم البوست عندما يكون موجهًا صح والكرة بعيدة
    const distToBall = Utils.dist(this.x, this.y, ball.x, ball.y);
    const useBoost = Math.abs(diff) < 0.4 && distToBall > 160 && this.boost > 20;

    this._drive(throttle, steer, useBoost, dt);
  }

  _emitFlames() {
    const backX = this.x - Math.cos(this.angle) * this.w * 0.5;
    const backY = this.y - Math.sin(this.angle) * this.w * 0.5;
    for (let i = 0; i < 2; i++) {
      this.flames.push({
        x: backX + Utils.rand(-3, 3),
        y: backY + Utils.rand(-3, 3),
        vx: -Math.cos(this.angle) * Utils.rand(40, 90) + Utils.rand(-20, 20),
        vy: -Math.sin(this.angle) * Utils.rand(40, 90) + Utils.rand(-20, 20),
        life: 1,
        size: Utils.rand(4, 9),
      });
    }
  }

  _updateFlames(dt) {
    for (const p of this.flames) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 2.5;
    }
    this.flames = this.flames.filter((p) => p.life > 0);
  }

  draw(ctx) {
    // لهب البوست
    for (const p of this.flames) {
      const t = p.life;
      ctx.globalAlpha = t;
      ctx.fillStyle = t > 0.5 ? "#fff3b0" : t > 0.25 ? "#ff9d2e" : "#ff3d00";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * t, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(this.x, this.y);

    // ظل
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 6, this.w * 0.55, this.h * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(this.angle);

    const w = this.w, h = this.h;

    // جسم السيارة
    ctx.fillStyle = this.color;
    this._roundRect(ctx, -w / 2, -h / 2, w, h, 6);
    ctx.fill();

    // توهج البوست حول السيارة
    if (this.boosting) {
      ctx.strokeStyle = "rgba(255,210,77,0.9)";
      ctx.lineWidth = 2;
      this._roundRect(ctx, -w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 7);
      ctx.stroke();
    }

    // زجاج أمامي
    ctx.fillStyle = "rgba(180,225,255,0.85)";
    this._roundRect(ctx, w * 0.05, -h * 0.32, w * 0.28, h * 0.64, 3);
    ctx.fill();

    // خط علوي
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.fillRect(-w * 0.35, -h * 0.12, w * 0.35, h * 0.24);

    // عجلات
    ctx.fillStyle = "#111";
    ctx.fillRect(-w * 0.32, -h / 2 - 3, w * 0.22, 4);
    ctx.fillRect(-w * 0.32, h / 2 - 1, w * 0.22, 4);
    ctx.fillRect(w * 0.12, -h / 2 - 3, w * 0.22, 4);
    ctx.fillRect(w * 0.12, h / 2 - 1, w * 0.22, 4);

    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
