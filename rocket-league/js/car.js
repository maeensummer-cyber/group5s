/* ===================================================
   car.js — السيارة (اللاعب والخصم يشتركان بنفس الفيزياء)
   =================================================== */

class Car {
  constructor(x, teamColor, facing) {
    this.startX = x;
    this.teamColor = teamColor;   // لون الفريق
    this.facing = facing;         // 1 يمين، -1 يسار
    this.reset();
  }

  reset() {
    const groundY = CONFIG.HEIGHT - CONFIG.GROUND_H;
    this.x = this.startX;
    this.y = groundY - CONFIG.CAR.H / 2;
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this.jumps = 0;               // عدد القفزات المستخدمة (0..2)
    this.boost = 50;              // مخزون البوost
    this.boosting = false;
    this.angle = 0;               // ميلان بصري
    this.dir = this.facing;       // اتجاه الحركة الحالي
  }

  // input = { left, right, up(jumpPressed), boost }
  update(input, particles) {
    const C = CONFIG.CAR;
    const groundY = CONFIG.HEIGHT - CONFIG.GROUND_H;

    // --- الحركة الأفقية ---
    if (input.left)  { this.vx -= this.onGround ? C.ACCEL : C.ACCEL * C.AIR_CONTROL; this.dir = -1; }
    if (input.right) { this.vx += this.onGround ? C.ACCEL : C.ACCEL * C.AIR_CONTROL; this.dir = 1; }
    this.vx = Utils.clamp(this.vx, -C.MAX_SPEED, C.MAX_SPEED);

    // --- القفز / القفزة المزدوجة ---
    if (input.jump) {
      if (this.onGround) {
        this.vy = -C.JUMP; this.onGround = false; this.jumps = 1;
        particles.impact(this.x, this.y + C.H / 2, '#ffffff', 6);
      } else if (this.jumps < 2) {
        this.vy = -C.DOUBLE_JUMP; this.jumps = 2;
        particles.impact(this.x, this.y, this.teamColor, 8);
      }
    }

    // --- البوست ---
    this.boosting = false;
    if (input.boost && this.boost > 0) {
      this.boosting = true;
      this.boost = Math.max(0, this.boost - C.BOOST_USE);
      // البوست يدفع باتجاه القيادة الحالي، وإذا بالجو يعطي رفعة بسيطة
      this.vx += this.dir * C.BOOST_FORCE;
      this.vx = Utils.clamp(this.vx, -C.MAX_SPEED * 1.6, C.MAX_SPEED * 1.6);
      if (!this.onGround) this.vy -= C.BOOST_FORCE * 0.55;

      // شعلة خلف السيارة
      const bx = this.x - this.dir * (C.W / 2);
      particles.boostFlame(bx, this.y, this.dir, true);
    } else {
      // تجدّد بطيء
      this.boost = Math.min(C.BOOST_MAX, this.boost + C.BOOST_REGEN);
    }

    // --- الجاذبية والاحتكاك ---
    this.vy += CONFIG.GRAVITY;
    if (this.onGround) this.vx *= C.FRICTION;
    else this.vx *= C.AIR_FRICTION;

    this.x += this.vx;
    this.y += this.vy;

    // --- الأرض ---
    if (this.y + C.H / 2 >= groundY) {
      this.y = groundY - C.H / 2;
      this.vy = 0;
      this.onGround = true;
      this.jumps = 0;
    } else {
      this.onGround = false;
    }

    // --- حدود الملعب ---
    this.x = Utils.clamp(this.x, C.W / 2, CONFIG.WIDTH - C.W / 2);
    if (this.y - C.H / 2 < 108) { this.y = 108 + C.H / 2; this.vy = 0; }

    // --- الميلان البصري حسب الحركة الجوية ---
    const targetAngle = this.onGround ? 0 : Utils.clamp(this.vy * 0.03, -0.5, 0.5) * this.dir;
    this.angle = Utils.lerp(this.angle, targetAngle, 0.2);
  }

  // إعطاء دفعة عند لمس باد بوست
  addBoost(amount) {
    this.boost = Math.min(CONFIG.CAR.BOOST_MAX, this.boost + amount);
  }

  draw(ctx) {
    const C = CONFIG.CAR;
    const groundY = CONFIG.HEIGHT - CONFIG.GROUND_H;

    // ظل تحت السيارة
    const shadowScale = Utils.clamp(1 - (groundY - this.y) / 500, 0.4, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(this.x, groundY - 2, (C.W / 2) * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    ctx.scale(this.dir, 1);   // قلب حسب الاتجاه

    // جسم السيارة
    const grad = ctx.createLinearGradient(0, -C.H / 2, 0, C.H / 2);
    grad.addColorStop(0, this.teamColor);
    grad.addColorStop(1, this.shade(this.teamColor, -40));
    ctx.fillStyle = grad;
    Utils.roundRect(ctx, -C.W / 2, -C.H / 2, C.W, C.H, 8);
    ctx.fill();

    // قمرة القيادة
    ctx.fillStyle = 'rgba(10,20,40,0.8)';
    Utils.roundRect(ctx, -8, -C.H / 2 + 3, 26, C.H / 2, 5);
    ctx.fill();

    // خط نيون
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    Utils.roundRect(ctx, -C.W / 2, -C.H / 2, C.W, C.H, 8);
    ctx.stroke();

    // عجلات
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(-C.W / 2 + 14, C.H / 2, 8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(C.W / 2 - 14, C.H / 2, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#444';
    ctx.beginPath(); ctx.arc(-C.W / 2 + 14, C.H / 2, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(C.W / 2 - 14, C.H / 2, 3.5, 0, Math.PI * 2); ctx.fill();

    ctx.restore();

    // شريط البوست فوق السيارة
    this.drawBoostBar(ctx);
  }

  drawBoostBar(ctx) {
    const C = CONFIG.CAR;
    const w = 46, h = 5;
    const bx = this.x - w / 2;
    const by = this.y - C.H / 2 - 14;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    Utils.roundRect(ctx, bx, by, w, h, 3); ctx.fill();
    const pct = this.boost / C.BOOST_MAX;
    ctx.fillStyle = pct > 0.3 ? '#ffd23f' : '#ff5a5a';
    Utils.roundRect(ctx, bx, by, w * pct, h, 3); ctx.fill();
  }

  // تفتيح/تغميق لون hex
  shade(hex, amt) {
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const num = parseInt(c, 16);
    let r = Utils.clamp((num >> 16) + amt, 0, 255);
    let g = Utils.clamp(((num >> 8) & 0xff) + amt, 0, 255);
    let b = Utils.clamp((num & 0xff) + amt, 0, 255);
    return `rgb(${r},${g},${b})`;
  }
}
