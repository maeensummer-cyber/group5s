/* ===================================================
   main.js — نقطة الدخول: يربط القوائم بالمحرّك
   =================================================== */

(function () {
  const screens = {
    menu: document.getElementById('menu'),
    game: document.getElementById('game'),
    over: document.getElementById('over'),
  };

  const el = {
    startBtn: document.getElementById('startBtn'),
    againBtn: document.getElementById('againBtn'),
    menuBtn: document.getElementById('menuBtn'),
    matchTime: document.getElementById('matchTime'),
    difficulty: document.getElementById('difficulty'),
    canvas: document.getElementById('canvas'),
    scoreHome: document.getElementById('scoreHome'),
    scoreAway: document.getElementById('scoreAway'),
    timer: document.getElementById('timer'),
    announce: document.getElementById('announce'),
    resultTitle: document.getElementById('resultTitle'),
    resultScore: document.getElementById('resultScore'),
  };

  let game = null;
  let lastOpts = null;
  const input = new InputManager();   // مرة واحدة لكل الجلسة

  function show(name) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[name].classList.add('active');
  }

  function announce(text, color) {
    el.announce.textContent = text;
    el.announce.style.color = color || '#ffffff';
    el.announce.classList.remove('show');
    void el.announce.offsetWidth;   // إعادة تشغيل الأنيميشن
    el.announce.classList.add('show');
  }

  function startGame(opts) {
    lastOpts = opts;
    if (game) game.stop();

    el.scoreHome.textContent = '0';
    el.scoreAway.textContent = '0';
    el.timer.textContent = Utils.formatTime(opts.matchTime);
    el.timer.classList.remove('warning');

    game = new Game(el.canvas, {
      matchTime: opts.matchTime,
      difficulty: opts.difficulty,
      input: input,
      onGoal: (h, a) => {
        el.scoreHome.textContent = h;
        el.scoreAway.textContent = a;
      },
      onTimer: (sec) => {
        el.timer.textContent = Utils.formatTime(sec);
        if (sec <= 10) el.timer.classList.add('warning');
      },
      onAnnounce: (text, color) => announce(text, color),
      onEnd: (result, h, a) => endGame(result, h, a),
    });

    show('game');
    game.start();
    announce('ابدأ! 🚗💨', '#ffd23f');
  }

  function endGame(result, h, a) {
    const titles = {
      win:  { t: '🏆 فزت!', c: '#2ea8ff' },
      lose: { t: '😔 خسرت', c: '#ff5a5a' },
      draw: { t: '🤝 تعادل', c: '#ffd23f' },
    };
    const info = titles[result];
    el.resultTitle.textContent = info.t;
    el.resultTitle.style.color = info.c;
    el.resultTitle.style.webkitTextFillColor = info.c;
    el.resultScore.textContent = `النتيجة النهائية:  أنت ${h}  —  ${a} الخصم`;
    show('over');
  }

  // -------- ربط الأزرار --------
  el.startBtn.addEventListener('click', () => {
    startGame({
      matchTime: parseInt(el.matchTime.value, 10),
      difficulty: el.difficulty.value,
    });
  });

  el.againBtn.addEventListener('click', () => startGame(lastOpts));
  el.menuBtn.addEventListener('click', () => {
    if (game) game.stop();
    show('menu');
  });

  // ابدأ من القائمة
  show('menu');
})();
