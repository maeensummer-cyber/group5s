/* ===================================================
   input.js — التقاط لوحة المفاتيح للاعب
   يحوّل الضغطات إلى كائن input يقرأه اللاعب كل فريم
   =================================================== */

class InputManager {
  constructor() {
    this.keys = {};
    this.jumpEdge = false;     // لالتقاط ضغطة القفز مرة واحدة لكل ضغط

    window.addEventListener('keydown', (e) => {
      // منع تمرير الصفحة بمفتاح المسافة/الأسهم
      if ([' ', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
      }
      const k = e.key.toLowerCase();
      if (!this.keys[k]) {
        // بداية ضغطة جديدة على القفز
        if (k === 'w' || k === ' ' || k === 'arrowup') this.jumpQueued = true;
      }
      this.keys[k] = true;
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });
  }

  // تُستدعى مرة كل فريم؛ jump = true فقط في فريم بداية الضغط
  read() {
    const k = this.keys;
    const jump = this.jumpQueued === true;
    this.jumpQueued = false;

    return {
      left:  k['a'] || k['arrowleft'] || false,
      right: k['d'] || k['arrowright'] || false,
      jump:  jump,
      boost: k['shift'] || false,
    };
  }
}
