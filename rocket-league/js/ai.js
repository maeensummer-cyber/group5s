/* ===================================================
   ai.js — ذكاء الخصم (يتحكم بسيارة الخصم)
   يقرأ حالة الكرة ويقرر: يهاجم، يدافع، يقفز، يستخدم بوست
   =================================================== */

class AI {
  constructor(car, difficulty) {
    this.car = car;
    this.cfg = CONFIG.DIFFICULTY[difficulty] || CONFIG.DIFFICULTY.normal;
    this.decisionTimer = 0;
    this.target = { left: false, right: false, jump: false, boost: false };
    this.ownGoalX = CONFIG.WIDTH;   // الخصم يدافع عن المرمى الأيمن
  }

  // يعيد كائن input للسيارة
  think(ball) {
    const car = this.car;
    const input = { left: false, right: false, jump: false, boost: false };

    // نقطة الاعتراض: نتوقّع مكان الكرة قليلًا للأمام
    const predictX = ball.x + ball.vx * 8 * this.cfg.accuracy;
    const predictY = ball.y + ball.vy * 6 * this.cfg.accuracy;

    const dx = predictX - car.x;
    const dy = predictY - car.y;
    const distX = Math.abs(dx);

    // هل الكرة في نصف ملعبنا (يمين)؟ ندافع بشراسة
    const ballInOurHalf = ball.x > CONFIG.WIDTH * 0.5;

    // --- القرار الأفقي ---
    // الخصم يريد أن يكون بين الكرة ومرماه، ثم يضربها لليسار
    let goTo;
    if (ballInOurHalf) {
      // ادفع الكرة بعيدًا: قف يمين الكرة لتضربها لليسار
      goTo = ball.x + 30;
    } else {
      // هجوم: اقترب من الكرة من جهتها اليمنى
      goTo = ball.x + 20;
    }

    const err = (1 - this.cfg.accuracy) * 60;
    goTo += Utils.rand(-err, err);

    if (car.x < goTo - 8) input.right = true;
    else if (car.x > goTo + 8) input.left = true;

    // --- القفز نحو الكرة الجوية ---
    const closeEnough = distX < 90;
    const ballAbove = ball.y < car.y - 20;
    if (closeEnough && ballAbove && car.onGround && Math.random() < this.cfg.react * 3) {
      input.jump = true;
    }
    // قفزة ثانية للوصول لكرة عالية
    if (!car.onGround && car.jumps < 2 && ball.y < car.y - 40 && distX < 70
        && Math.random() < this.cfg.react * 2) {
      input.jump = true;
    }

    // --- البوost ---
    // استخدم البوست للوصول السريع أو للضرب القوي
    const needSpeed = distX > 160 && ballInOurHalf;
    const goingRightDir = (input.right && dx > 0) || (input.left && dx < 0);
    if (car.boost > 10 && (needSpeed || (closeEnough && ballAbove))
        && Math.random() < this.cfg.boostSkill) {
      input.boost = true;
    }

    // بعض الحماقة عند السهل: قرارات متقطّعة
    if (this.cfg.aggression < 0.7 && Math.random() > this.cfg.aggression) {
      input.boost = false;
    }

    return input;
  }
}
