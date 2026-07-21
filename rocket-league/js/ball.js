// ===== الكرة =====
class Ball {
  constructor(field) {
    this.field = field;
    this.radius = 16;
    this.reset();
  }

  reset() {
    this.x = this.field.x + this.field.w / 2;
    this.y = this.field.y + this.field.h / 2;
    this.vx = 0;
    this.vy = 0;
    this.rotation = 0;
  }

  update(dt) {
    const f = this.field;

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // احتكاك (تباطؤ تدريجي)
    const friction = 0.5;
    this.vx *= 1 - friction * dt;
    this.vy *= 1 - friction * dt;

    // دوران بصري حسب السرعة
    this.rotation += (this.vx * 0.002) * dt * 60;

    // الارتداد من الجدران العلوية/السفلية
    if (this.y - this.radius < f.y) {
      this.y = f.y + this.radius;
      this.vy = Math.abs(this.vy) * 0.85;
    }
    if (this.y + this.radius > f.y + f.h) {
      this.y = f.y + f.h - this.radius;
      this.vy = -Math.abs(this.vy) * 0.85;
    }

    // الجدران الجانبية (ما عدا فتحة المرمى)
    const goalTop = f.y + f.h / 2 - f.goalHeight / 2;
    const goalBottom = f.y + f.h / 2 + f.goalHeight / 2;

    const inGoalZone = this.y > goalTop && this.y < goalBottom;

    if (this.x - this.radius < f.x && !inGoalZone) {
      this.x = f.x + this.radius;
      this.vx = Math.abs(this.vx) * 0.85;
    }
    if (this.x + this.radius > f.x + f.w && !inGoalZone) {
      this.x = f.x + f.w - this.radius;
      this.vx = -Math.abs(this.vx) * 0.85;
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);

    // ظل
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(0, this.radius * 0.7, this.radius, this.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(this.rotation);

    // جسم الكرة
    ctx.fillStyle = "#f5f5f5";
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fill();

    // نقشة (بنتاغونات)
    ctx.fillStyle = "#222";
    ctx.beginPath();
    ctx.arc(0, 0, this.radius * 0.32, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(
        Math.cos(a) * this.radius * 0.62,
        Math.sin(a) * this.radius * 0.62,
        this.radius * 0.16,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // لمعان
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath();
    ctx.arc(-this.radius * 0.35, -this.radius * 0.35, this.radius * 0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
