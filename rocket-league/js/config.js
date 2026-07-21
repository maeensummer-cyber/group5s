/* ===================================================
   config.js — كل ثوابت اللعبة في مكان واحد
   =================================================== */

const CONFIG = {
  // أبعاد الملعب (الكانفس)
  WIDTH: 960,
  HEIGHT: 540,

  // الأرضية والجاذبية
  GROUND_H: 70,          // ارتفاع الأرض من الأسفل
  GRAVITY: 0.55,

  // السيارة
  CAR: {
    W: 62,
    H: 30,
    ACCEL: 0.9,          // تسارع القيادة
    MAX_SPEED: 8.5,
    FRICTION: 0.86,      // احتكاك أرضي
    AIR_FRICTION: 0.99,
    JUMP: 11,
    DOUBLE_JUMP: 9.5,
    AIR_CONTROL: 0.45,
    BOOST_FORCE: 0.9,    // قوة دفع البوست
    BOOST_MAX: 100,
    BOOST_USE: 1.1,      // استهلاك البوست في الفريم
    BOOST_REGEN: 0.06,   // تجدد بطيء تلقائي
  },

  // الكرة
  BALL: {
    R: 26,
    RESTITUTION: 0.72,   // ارتداد
    FRICTION: 0.992,
    AIR: 0.995,
    MAX_SPEED: 22,
  },

  // المرمى
  GOAL: {
    W: 24,
    H: 190,              // ارتفاع فتحة المرمى
  },

  // بادات البوست في الأرض
  BOOST_PADS: [
    { x: 0.22, big: false },
    { x: 0.5,  big: true  },
    { x: 0.78, big: false },
  ],
  BOOST_PAD_COOLDOWN: 240, // فريم لإعادة ظهور الباد

  // مستويات الصعوبة (تؤثر على سرعة رد فعل الخصم ودقته)
  DIFFICULTY: {
    easy:   { react: 0.05, accuracy: 0.55, boostSkill: 0.2, aggression: 0.6 },
    normal: { react: 0.09, accuracy: 0.75, boostSkill: 0.5, aggression: 0.85 },
    hard:   { react: 0.14, accuracy: 0.92, boostSkill: 0.85, aggression: 1.0 },
  },

  // الجمهور
  CROWD_ROWS: 4,
  CROWD_PER_ROW: 42,

  // بعد التسجيل: تجميد قصير ثم إعادة الوضع
  RESET_DELAY: 90,       // فريم (~1.5 ثانية)
};
