/* ===================================================
   particles.js — نظام جسيمات بسيط (بوست، ارتطام، احتفال)
   =================================================== */

class Particle {
  constructor(x, y, vx, vy, life, color, size) {
    this.x = x; this.y = y;
    this.vx = vx; this.vy = vy;
    this.life = life; this.maxLife = life;
    this.color = color; this.size = size;
    this.gravity = 0;
  }
  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vy += this.gravity;
    this.vx *= 0.96;
    this.life--;
  }
  draw(ctx) {
    const a = Math.max(0, this.life / this.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size * a, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

class ParticleSystem {
  constructor() { this.list = []; }

  // شعلة البوست خلف السيارة
  boostFlame(x, y, dir, boosting) {
    if (!boosting) return;
    const colors = ['#ff8c1a', '#ffd23f', '#19d3ff', '#ff4d6d'];
    for (let i = 0; i < 3; i++) {
      this.list.push(new Particle(
        x, y + Utils.rand(-6, 6),
        -dir * Utils.rand(2, 5) + Utils.rand(-1, 1),
        Utils.rand(-1.2, 1.2),
        Utils.randInt(14, 26),
        colors[Utils.randInt(0, colors.length - 1)],
        Utils.rand(3, 6)
      ));
    }
  }

  // انفجار صغير عند الارتطام
  impact(x, y, color = '#ffffff', count = 12) {
    for (let i = 0; i < count; i++) {
      const ang = Utils.rand(0, Math.PI * 2);
      const sp = Utils.rand(1, 5);
      const p = new Particle(
        x, y, Math.cos(ang) * sp, Math.sin(ang) * sp,
        Utils.randInt(16, 30), color, Utils.rand(2, 5)
      );
      p.gravity = 0.15;
      this.list.push(p);
    }
  }

  // احتفال أعلى الملعب عند الهدف
  confetti(color) {
    for (let i = 0; i < 80; i++) {
      const p = new Particle(
        Utils.rand(0, CONFIG.WIDTH), Utils.rand(-20, 60),
        Utils.rand(-2, 2), Utils.rand(1, 4),
        Utils.randInt(50, 90),
        Math.random() > 0.5 ? color : ['#ffd23f', '#7af0ff', '#ff8c1a'][Utils.randInt(0, 2)],
        Utils.rand(2, 5)
      );
      p.gravity = 0.08;
      this.list.push(p);
    }
  }

  update() {
    for (let i = this.list.length - 1; i >= 0; i--) {
      this.list[i].update();
      if (this.list[i].life <= 0) this.list.splice(i, 1);
    }
  }

  draw(ctx) {
    for (const p of this.list) p.draw(ctx);
  }
}
