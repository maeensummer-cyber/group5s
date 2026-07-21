/* ===================================================
   crowd.js — الجمهور في المدرجات
   يرسم صفوف من المشجّعين ويتحمّسون عند الأهداف
   =================================================== */

class Crowd {
  constructor() {
    this.fans = [];
    this.hype = 0;          // مستوى الحماس (0..1) — يرتفع عند الهدف
    this.buildFans();
  }

  buildFans() {
    const colors = ['#2ea8ff', '#ff5a5a', '#ffd23f', '#7af0ff', '#b28dff', '#ff8c1a', '#4bd8a0'];
    const rows = CONFIG.CROWD_ROWS;
    const per = CONFIG.CROWD_PER_ROW;

    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < per; i++) {
        this.fans.push({
          col: colors[Utils.randInt(0, colors.length - 1)],
          row: r,
          i: i,
          // كل مشجّع له طور مختلف حتى تكون الحركة غير متزامنة
          phase: Math.random() * Math.PI * 2,
          bounce: Utils.rand(0.6, 1.4),
        });
      }
    }
  }

  // استدعِها عند تسجيل هدف لإشعال الحماس
  cheer() { this.hype = 1; }

  update() {
    if (this.hype > 0) this.hype = Math.max(0, this.hype - 0.008);
  }

  draw(ctx, t) {
    const W = CONFIG.WIDTH;
    const standTop = 8;
    const standH = 92;                 // ارتفاع منطقة المدرجات
    const rowGap = standH / CONFIG.CROWD_ROWS;

    // خلفية المدرجات
    const grad = ctx.createLinearGradient(0, standTop, 0, standTop + standH);
    grad.addColorStop(0, '#0b1336');
    grad.addColorStop(1, '#060a18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, standTop, W, standH);

    const per = CONFIG.CROWD_PER_ROW;
    const spacing = W / (per + 1);
    const baseBounce = this.hype * 8;  // ارتفاع القفز الجماعي عند الهدف

    for (const f of this.fans) {
      const x = spacing * (f.i + 1) + (f.row % 2) * spacing * 0.5 * 0.3;
      const rowY = standTop + standH - f.row * rowGap - 6;

      // حركة تمايل دائمة + قفزة حماس
      const idle = Math.sin(t * 0.004 * f.bounce + f.phase) * 1.6;
      const hypeJump = Math.abs(Math.sin(t * 0.02 + f.phase)) * baseBounce;
      const y = rowY - idle - hypeJump;

      // الجسم
      ctx.fillStyle = f.col;
      ctx.beginPath();
      ctx.arc(x, y, 3.4, 0, Math.PI * 2);   // الرأس
      ctx.fill();
      ctx.fillRect(x - 2.6, y + 2, 5.2, 7); // الجذع

      // أذرع مرفوعة عند الحماس
      if (this.hype > 0.3) {
        ctx.strokeStyle = f.col;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x - 2.6, y + 3);
        ctx.lineTo(x - 5, y - 2);
        ctx.moveTo(x + 2.6, y + 3);
        ctx.lineTo(x + 5, y - 2);
        ctx.stroke();
      }
    }

    // حاجز أمام المدرجات
    ctx.fillStyle = 'rgba(25,211,255,0.15)';
    ctx.fillRect(0, standTop + standH, W, 4);
  }
}
