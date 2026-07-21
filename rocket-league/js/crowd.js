// ===== الجمهور في المدرجات =====
// مدرجات فوق وتحت الملعب، كل متفرج رأس صغير يتحرك ويهتف عند الأهداف.
class Crowd {
  constructor(fieldWidth, fieldHeight, standHeight) {
    this.fieldWidth = fieldWidth;
    this.fieldHeight = fieldHeight;
    this.standHeight = standHeight;
    this.excitement = 0; // 0..1 يرتفع عند الأهداف
    this.time = 0;
    this.spectators = [];
    this._build();
  }

  _build() {
    const colors = [
      "#ff5252", "#ffca28", "#42a5f5", "#66bb6a",
      "#ab47bc", "#ff7043", "#26c6da", "#ec407a",
      "#fff", "#78909c",
    ];
    const spacing = 18;
    const rows = Math.floor((this.standHeight - 10) / 16);

    // المدرج العلوي والسفلي
    ["top", "bottom"].forEach((side) => {
      for (let r = 0; r < rows; r++) {
        for (let x = 12; x < this.fieldWidth - 8; x += spacing) {
          const jitter = Utils.rand(-4, 4);
          const px = x + jitter;
          let py;
          if (side === "top") {
            py = 8 + r * 16;
          } else {
            py = this.fieldHeight - this.standHeight + 8 + r * 16;
          }
          this.spectators.push({
            x: px,
            baseY: py,
            color: colors[Math.floor(Math.random() * colors.length)],
            phase: Math.random() * Math.PI * 2,
            speed: Utils.rand(2, 4),
            size: Utils.rand(3.5, 5),
          });
        }
      }
    });
  }

  // نداء عند تسجيل هدف => هتاف قوي
  celebrate() {
    this.excitement = 1;
  }

  update(dt) {
    this.time += dt;
    this.excitement = Math.max(0, this.excitement - dt * 0.4);
  }

  draw(ctx) {
    // خلفية المدرجات
    ctx.fillStyle = "#0e1526";
    ctx.fillRect(0, 0, this.fieldWidth, this.standHeight);
    ctx.fillRect(0, this.fieldHeight - this.standHeight, this.fieldWidth, this.standHeight);

    // خطوط الدرجات
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    for (let r = 16; r < this.standHeight; r += 16) {
      ctx.beginPath();
      ctx.moveTo(0, r);
      ctx.lineTo(this.fieldWidth, r);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, this.fieldHeight - r);
      ctx.lineTo(this.fieldWidth, this.fieldHeight - r);
      ctx.stroke();
    }

    // المتفرجون
    for (const s of this.spectators) {
      const bounce =
        Math.sin(this.time * s.speed + s.phase) * (1.5 + this.excitement * 6);
      const y = s.baseY - Math.max(0, bounce);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
