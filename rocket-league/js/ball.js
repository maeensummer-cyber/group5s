/* ===================================================
   ball.js — الكرة وفيزياؤها
   =================================================== */

class Ball {
  constructor() { this.reset(); }

  reset(dir = 0) {
    this.x = CONFIG.WIDTH / 2;
    this.y = CONFIG.HEIGHT / 2;
    this.vx = dir * Utils.rand(1, 2);
    this.vy = 0;
    this.r = CONFIG.BALL.R;
    this.rot = 0;
  }

  update(particles) {
    const B = CONFIG.BALL;
    const groundY = CONFIG.HEIGHT - CONFIG.GROUND_H;

    // جاذبية أخف على الكرة
    this.vy += CONFIG.GRAVITY * 0.6;

    // حد أقصى للسرعة
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > B.MAX_SPEED) {
      this.vx = (this.vx / sp) * B.MAX_SPEED;
      this.vy = (this.vy / sp) * B.MAX_SPEED;
    }

    this.x += this.vx;
    this.y += this.vy;
    this.rot += this.vx * 0.03;

    // الأرض
    if (this.y + this.r > groundY) {
      this.y = groundY - this.r;
      if (this.vy > 2) particles.impact(this.x, this.y + this.r, '#19d3ff', 6);
      this.vy *= -B.RESTITUTION;
      this.vx *= B.FRICTION;
    } else {
      this.vx *= B.AIR;
      this.vy *= B.AIR;
    }

    // السقف
    if (this.y - this.r < 108) {
      this.y = 108 + this.r;
      this.vy *= -B.RESTITUTION;
    }

    // الجدران الجانبية (مع مراعاة فتحة المرمى — تُدار في game.js)
    const goalTop = groundY - CONFIG.GOAL.H;
    // يرتد عن الجدار فقط إذا كان خارج فتحة المرمى
    if (this.x - this.r < 0) {
      if (this.y < goalTop) { this.x = this.r; this.vx *= -B.RESTITUTION; }
    }
    if (this.x + this.r > CONFIG.WIDTH) {
      if (this.y < goalTop) { this.x = CONFIG.WIDTH - this.r; this.vx *= -B.RESTITUTION; }
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);

    // ظل
    ctx.save();
    ctx.rotate(-this.rot);
    const groundY = CONFIG.HEIGHT - CONFIG.GROUND_H;
    const shadowScale = Utils.clamp(1 - (groundY - this.y) / 400, 0.3, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, groundY - this.y, this.r * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // جسم الكرة
    const grad = ctx.createRadialGradient(-8, -8, 4, 0, 0, this.r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#9fb4d6');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, this.r, 0, Math.PI * 2);
    ctx.fill();

    // نمط سداسي بسيط
    ctx.strokeStyle = 'rgba(30,50,90,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * this.r, Math.sin(a) * this.r);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, this.r * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(25,211,255,0.25)';
    ctx.fill();

    ctx.restore();
  }
}
