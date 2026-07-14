const TIME_PER_QUESTION = 10; // seconds

const startScreen = document.getElementById("start-screen");
const gameScreen = document.getElementById("game-screen");
const endScreen = document.getElementById("end-screen");
const startBtn = document.getElementById("start-btn");
const lengthSelect = document.getElementById("length-select");
const playAgainBtn = document.getElementById("play-again");

const scoreEl = document.getElementById("score");
const streakEl = document.getElementById("streak");
const bestEl = document.getElementById("best");
const questionCountEl = document.getElementById("question-count");
const progressFillEl = document.getElementById("progress-fill");
const timerFillEl = document.getElementById("timer-fill");
const flagDisplayEl = document.getElementById("flag-display");
const optionsEl = document.getElementById("options");
const feedbackEl = document.getElementById("feedback");
const finalScoreEl = document.getElementById("final-score");
const finalMessageEl = document.getElementById("final-message");

let quizLength = 10;
let questions = [];
let currentIndex = 0;
let score = 0;
let streak = 0;
let best = Number(localStorage.getItem("flagQuizBest") || 0);
let timer = null;
let timeLeft = TIME_PER_QUESTION;
let answered = false;

bestEl.textContent = best;

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuestions(count) {
  const pool = shuffle(COUNTRIES).slice(0, count);
  return pool.map((correct) => {
    const distractors = shuffle(COUNTRIES.filter((c) => c.name !== correct.name)).slice(0, 3);
    const options = shuffle([correct, ...distractors]);
    return { correct, options };
  });
}

function startQuiz() {
  quizLength = Number(lengthSelect.value);
  questions = buildQuestions(quizLength);
  currentIndex = 0;
  score = 0;
  streak = 0;
  scoreEl.textContent = "0";
  streakEl.textContent = "0";
  startScreen.classList.add("hidden");
  endScreen.classList.add("hidden");
  gameScreen.style.display = "block";
  showQuestion();
}

function showQuestion() {
  answered = false;
  feedbackEl.textContent = "";
  const q = questions[currentIndex];
  flagDisplayEl.textContent = q.correct.flag;
  questionCountEl.textContent = `Question ${currentIndex + 1} / ${questions.length}`;
  progressFillEl.style.width = `${(currentIndex / questions.length) * 100}%`;

  optionsEl.innerHTML = "";
  q.options.forEach((opt) => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    btn.textContent = opt.name;
    btn.addEventListener("click", () => selectAnswer(btn, opt));
    optionsEl.appendChild(btn);
  });

  startTimer();
}

function startTimer() {
  clearInterval(timer);
  timeLeft = TIME_PER_QUESTION;
  timerFillEl.style.width = "100%";
  timerFillEl.style.background = "var(--good)";
  timer = setInterval(() => {
    timeLeft -= 1;
    const pct = (timeLeft / TIME_PER_QUESTION) * 100;
    timerFillEl.style.width = `${Math.max(pct, 0)}%`;
    if (pct < 30) timerFillEl.style.background = "var(--bad)";
    else if (pct < 60) timerFillEl.style.background = "#e0b23a";
    if (timeLeft <= 0) {
      clearInterval(timer);
      selectAnswer(null, null);
    }
  }, 1000);
}

function selectAnswer(btn, opt) {
  if (answered) return;
  answered = true;
  clearInterval(timer);

  const q = questions[currentIndex];
  const buttons = [...optionsEl.children];
  const correctBtn = buttons.find((b) => b.textContent === q.correct.name);

  buttons.forEach((b) => (b.disabled = true));

  if (opt && opt.name === q.correct.name) {
    const timeBonus = Math.max(timeLeft, 0);
    score += 10 + timeBonus;
    streak += 1;
    btn.classList.add("correct");
    feedbackEl.textContent = `Correct! +${10 + timeBonus} points`;
    feedbackEl.style.color = "var(--good)";
  } else {
    streak = 0;
    if (btn) btn.classList.add("incorrect");
    if (correctBtn) correctBtn.classList.add("correct");
    feedbackEl.textContent = opt
      ? `Wrong — that's ${q.correct.name}`
      : `Time's up! That's ${q.correct.name}`;
    feedbackEl.style.color = "var(--bad)";
  }

  scoreEl.textContent = score;
  streakEl.textContent = streak;

  setTimeout(() => {
    currentIndex += 1;
    if (currentIndex >= questions.length) {
      endQuiz();
    } else {
      showQuestion();
    }
  }, 1200);
}

function endQuiz() {
  gameScreen.style.display = "none";
  endScreen.classList.remove("hidden");
  progressFillEl.style.width = "100%";

  if (score > best) {
    best = score;
    localStorage.setItem("flagQuizBest", String(best));
    bestEl.textContent = best;
  }

  finalScoreEl.textContent = `${score} points`;
  const pct = Math.round((score / (questions.length * (10 + TIME_PER_QUESTION))) * 100);
  let message;
  if (pct >= 90) message = "Flag master! Incredible knowledge.";
  else if (pct >= 70) message = "Great job! You know your flags well.";
  else if (pct >= 50) message = "Not bad — a bit more practice and you'll ace it.";
  else message = "Keep practicing, the world has a lot of flags!";
  finalMessageEl.textContent = message;
}

startBtn.addEventListener("click", startQuiz);
playAgainBtn.addEventListener("click", () => {
  endScreen.classList.add("hidden");
  startScreen.classList.remove("hidden");
});
