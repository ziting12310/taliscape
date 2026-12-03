/* main.js —— Phase 5：真实题库 + 10 秒倒计时答题面板
 * 结算与结局判定在 Phase 6 接入。
 */
import { GameState, StateMachine } from './GameState.js';
import { BeatClock } from './BeatClock.js';
import { CellType } from './MapData.js';
import { MapManager } from './MapManager.js';
import { Player } from './Player.js';
import { TeacherAI } from './TeacherAI.js';
import { ShameTracker, FLASHBACK_MIN_SHAME } from './ShameTracker.js';
import { ResultManager, STAGE_LABEL } from './ResultManager.js';
import { QuizManager } from './QuizManager.js';
import { PaperRenderer } from './PaperRenderer.js';
import { decideTurnEntry, decideTurnMove, TURN_OUTCOME } from './TurnJudge.js';

/* ---------- 可调参数 ---------- */
const BEAT_MS = 400;        // 1 拍时长
const CREAK_CHANCE = 0.5;   // 破损座椅异响概率
const MAX_FRAME_MS = 250;   // 单帧最大步进（切后台回来时防止拍数瞬跳）

/* ---------- 实例化 ---------- */
const sm = new StateMachine();
const beat = new BeatClock(BEAT_MS);
const map = new MapManager();
const player = new Player(map);
const shame = new ShameTracker();
const result = new ResultManager();

const canvas = document.getElementById('gameCanvas');

const teacher = new TeacherAI({
  onTurn: handleTurn,
  onPhaseChange: null
});

beat.onBeat = () => {
  if (sm.isFrozen() || sm.state !== GameState.PLAYING) return;
  teacher.tickBeat();
};

/* ---------- DOM ---------- */
const stageWrap = document.getElementById('stageWrap');
const phaseText = document.getElementById('phaseText');
const statusText = document.getElementById('statusText');
const shameFill = document.getElementById('shameFill');
const shameText = document.getElementById('shameText');

const startScreen = document.getElementById('startScreen');
const stayScreen = document.getElementById('stayScreen');
const resultScreen = document.getElementById('resultScreen');
const startBtn = document.getElementById('startBtn');
const stayBtn = document.getElementById('stayBtn');
const stayRetryBtn = document.getElementById('stayRetryBtn');
const resultAgainBtn = document.getElementById('resultAgainBtn');
const resultTitle = document.getElementById('resultTitle');
const resultDesc = document.getElementById('resultDesc');
const resultStats = document.getElementById('resultStats');
const resultWrongList = document.getElementById('resultWrongList');

const introScreen = document.getElementById('introScreen');
const introBeat = document.getElementById('introBeat');
const introProgress = document.getElementById('introProgress');
const introNextBtn = document.getElementById('introNextBtn');
const introSkipBtn = document.getElementById('introSkipBtn');

const quizModal = document.getElementById('quizModal');
const quizStageTag = document.getElementById('quizStageTag');
const quizQuestion = document.getElementById('quizQuestion');
const quizOptions = document.getElementById('quizOptions');
const quizFeedback = document.getElementById('quizFeedback');
const quizTimerFill = document.getElementById('quizTimerFill');
const quizNextBtn = document.getElementById('quizNextBtn');
const quizLeftImg = document.getElementById('quizLeftImg');
const quizRightImg = document.getElementById('quizRightImg');
const quizTimerText = document.getElementById('quizTimerText');
const quizNote = document.getElementById('quizNote');
const quizLeftTag = document.getElementById('quizLeftTag');
const quizRightTag = document.getElementById('quizRightTag');

let flashHintShown = false;

const renderer = new PaperRenderer(canvas, { stageWrap, phaseText, statusText, shameFill, shameText });

/* ---------- 键盘输入 ---------- */
const KEY_DIRS = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 }
};

const BLOCK_HINT = {
  [CellType.WALL]: '前面是墙',
  [CellType.DESK]: '课桌挡路',
  [CellType.CLUTTER]: '书本挡路，绕一下吧',
  [CellType.SEAT_OCCUPIED]: '座位上有人'
};

window.addEventListener('keydown', (e) => {
  const dir = KEY_DIRS[e.code];
  if (!dir) return;
  e.preventDefault();

  if (sm.isFrozen() || sm.state !== GameState.PLAYING) return;
  if (player.isBusy()) return;

  const tx = player.x + dir.x;
  const ty = player.y + dir.y;
  if (!map.isInBounds(tx, ty)) return;

  const cell = map.getCell(tx, ty);

  // 回头窗口内：只要会真正产生移动或拉椅动作就被抓
  if (teacher.phase === 'turn') {
    const verdict = decideTurnMove({ passable: map.isPassable(tx, ty), pullable: map.isPullable(tx, ty) });
    if (verdict === TURN_OUTCOME.CET) {
      quiz.open('cet');
    } else {
      renderer.setHint(BLOCK_HINT[cell.type] || '走不过去', 1200);
    }
    return;
  }

  if (cell.type === CellType.SEAT_CLOSED) {
    const r = player.startPull(tx, ty);
    if (r.started) renderer.setHint('拉开座椅…', 1000);
    return;
  }

  if (map.isPassable(tx, ty)) {
    player.startMove(tx, ty);
    return;
  }

  renderer.setHint(BLOCK_HINT[cell.type] || '走不过去', 1200);
});

/* ---------- 动作落地 ---------- */
function onActionDone(ev) {
  if (ev.type === 'pullDone') {
    renderer.setHint('座椅拉开了', 900);
    return;
  }

  if (ev.type !== 'moveDone') return;

  if (ev.cellType === CellType.EXIT) {
    finishByExit();
    return;
  }

  // 破损座椅异响：仅板书阶段、50% 概率、老师强制切踱步
  if (ev.cellType === CellType.SEAT_BROKEN
      && teacher.phase === 'board'
      && Math.random() < CREAK_CHANCE) {
    teacher.forcePace();
    renderer.setHint('座椅发出刺耳的异响！老师停下了脚步……', 1800);
  }
}

/* ---------- 回头判定 ---------- */
function handleTurn() {
  if (sm.state !== GameState.PLAYING) return;

  const verdict = decideTurnEntry({
    atExit: map.isExit(player.x, player.y),
    overload: shame.isOverload(),
    midAction: player.isMidAction(),
    onBrokenSeat: player.isOnBrokenSeat(),
    shame: shame.value,
    flashbackMinShame: FLASHBACK_MIN_SHAME
  });

  if (verdict === TURN_OUTCOME.EXIT) { finishByExit(); return; }
  if (verdict === TURN_OUTCOME.OVERLOAD) { finishByOverload(); return; }
  if (verdict === TURN_OUTCOME.CET) { quiz.open('cet'); return; }
  if (verdict === TURN_OUTCOME.FLASHBACK) { quiz.open('flashback', shame.getFlashbackStage()); return; }

  // 其余情况保持回头窗口，玩家一旦移动才会被抓
}

/* ---------- 答题面板 ---------- */
const quiz = new QuizManager(
  sm,
  {
    modal: quizModal,
    stageTag: quizStageTag,
    question: quizQuestion,
    options: quizOptions,
    feedback: quizFeedback,
    timerFill: quizTimerFill,
    nextBtn: quizNextBtn,
    leftImg: quizLeftImg,
    rightImg: quizRightImg,
    leftTag: quizLeftTag,
    rightTag: quizRightTag,
    timerText: quizTimerText,
    note: quizNote
  },
  {
    onFinish: ({ kind, correct, stage, question }) => {
      if (kind === 'flashback') shame.applyFlashback(correct);
      else shame.applyCET(correct);

      result.record(kind, correct, question);

      if (shame.isOverload()) {
        finishByOverload();
        return;
      }
      teacher.enterPaceAfterQuiz();
    }
  }
);

/* ---------- 结局结算 ---------- */
function renderResultStats() {
  resultStats.innerHTML = result.statsItems()
    .map(([label, value]) => `<div class="result-stat">${label}<b>${value}</b></div>`)
    .join('');
}

function renderWrongList() {
  if (result.wrongList.length === 0) {
    resultWrongList.innerHTML = '<div class="result-wrong-item">本局没有答错的题目。</div>';
    return;
  }

  resultWrongList.innerHTML = result.wrongList.map((w) => {
    const stage = w.stage ? `（${STAGE_LABEL[w.stage] || w.stage}）` : '';
    const point = w.point ? ` · ${w.point}` : '';
    return `<div class="result-wrong-item">${w.question}${stage}${point}</div>`;
  }).join('');
}

function showResult(title, desc) {
  resultTitle.textContent = title;
  resultDesc.textContent = desc;
  renderResultStats();
  renderWrongList();
  resultScreen.classList.remove('hidden');
}

function finishByExit() {
  if (sm.state !== GameState.PLAYING) return;
  sm.transition(GameState.RESULT);

  const ending = result.computeEnding('exit');
  showResult(ending.name, ending.desc);
}

function finishByOverload() {
  if (sm.state !== GameState.PLAYING) return;
  sm.transition(GameState.RESULT);

  const ending = result.computeEnding('overload');
  showResult(ending.name, ending.desc);
}

/* ---------- 主循环 ---------- */
let lastTs = 0;

function loop(ts) {
  const delta = lastTs ? Math.min(ts - lastTs, MAX_FRAME_MS) : 0;
  lastTs = ts;

  try {
    if (!sm.isFrozen() && sm.state === GameState.PLAYING) {
      beat.tick(delta);
      const ev = player.tick(delta, beat.beatMs);
      if (ev) onActionDone(ev);
    }
    renderer.updateHud({ sm, teacher, player, shame });

    // 羞愧跨过 30 时提示一次：破椅 + 静止 = 回忆入口，让闪回玩法可被发现
    if (!flashHintShown && shame.value >= FLASHBACK_MIN_SHAME) {
      flashHintShown = true;
      renderer.setHint('羞愧到 30 了：站上破损的椅子别动，老师回头时你会回到小时候', 2800);
    }
    renderer.draw(map, player, sm, teacher, ts, shame, beat.beatIndex);
  } catch (err) {
    console.error('[loop]', err);
  } finally {
    requestAnimationFrame(loop);
  }
}

/* ---------- 开场过场（剧情介绍 + 进入游戏缓冲） ---------- */
const INTRO_SCENES = [
  '下午第二节课，英语。',
  '讲台上，老师又在念那些你永远听不懂的单词。',
  '黑板、听力，还有随时会涨的羞愧值……你一个字都听不进去。',
  '<span class="intro-strong">后门</span>就在身后。趁老师转身——<span class="intro-strong">溜出去</span>。'
];
const INTRO_BEAT_MS = 3400;   // 每段自动推进间隔
let introIndex = 0;
let introTimer = null;
let introPlaying = false;

function renderIntroDots() {
  introProgress.innerHTML = INTRO_SCENES.map((_, i) =>
    `<span class="intro-dot ${i < introIndex ? 'done' : ''} ${i === introIndex ? 'active' : ''}"></span>`
  ).join('');
}

function showIntroBeat() {
  introBeat.classList.remove('intro-anim');
  void introBeat.offsetWidth; // 重启动画
  introBeat.innerHTML = INTRO_SCENES[introIndex];
  introBeat.classList.add('intro-anim');
  renderIntroDots();
  introNextBtn.textContent = introIndex === INTRO_SCENES.length - 1 ? '进入教室 →' : '下一页 →';
}

function scheduleIntroBeat() {
  clearTimeout(introTimer);
  introTimer = setTimeout(nextIntroBeat, INTRO_BEAT_MS);
}

function nextIntroBeat() {
  if (!introPlaying) return;
  if (introIndex < INTRO_SCENES.length - 1) {
    introIndex++;
    showIntroBeat();
    scheduleIntroBeat();
  } else {
    endIntro();
  }
}

function startIntro() {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  startScreen.classList.add('hidden');
  stayScreen.classList.add('hidden');
  resultScreen.classList.add('hidden');
  introScreen.classList.remove('hidden');
  introScreen.classList.remove('intro-out');
  introIndex = 0;
  introPlaying = true;
  showIntroBeat();
  scheduleIntroBeat();
}

// 最后一段淡出 0.6s 溶解进游戏，形成进入缓冲
function endIntro() {
  if (!introPlaying) return;
  introPlaying = false;
  clearTimeout(introTimer);
  introScreen.classList.add('intro-out');
  setTimeout(() => {
    introScreen.classList.add('hidden');
    introScreen.classList.remove('intro-out');
    begin();
  }, 600);
}

/* ---------- 开始 / 重置 ---------- */
function begin() {
  // 避免隐藏后的按钮仍持有焦点，被空格/回车再次触发重置
  if (document.activeElement && document.activeElement.blur) {
    document.activeElement.blur();
  }
  // 安全清理开场过场（被跳过 / 自动开局时）
  introPlaying = false;
  clearTimeout(introTimer);
  introScreen.classList.add('hidden');
  introScreen.classList.remove('intro-out');

  startScreen.classList.add('hidden');
  stayScreen.classList.add('hidden');
  resultScreen.classList.add('hidden');
  quiz.cancel();

  map.reset();
  player.reset();
  shame.reset();
  result.reset();
  teacher.reset();
  renderer.lighting.reset();

  if (sm.state === GameState.RESULT) sm.transition(GameState.IDLE);
  if (sm.state === GameState.IDLE) sm.transition(GameState.PLAYING);

  beat.reset();
  lastTs = 0;
  flashHintShown = false;
  renderer.setHint('老师板书时可以放心行动，回头瞬间别还在移动', 2600);
}

// 点击「开始逃课」→ 先播开场过场，结束后再进入游戏
startBtn.addEventListener('click', startIntro);
introNextBtn.addEventListener('click', nextIntroBeat);
introSkipBtn.addEventListener('click', endIntro);
// 点击过场空白处（非按钮）也可推进
introScreen.addEventListener('click', (e) => {
  if (e.target.closest('button')) return;
  nextIntroBeat();
});
// 键盘：空格 / 回车 / → 推进，Esc 跳过
window.addEventListener('keydown', (e) => {
  if (!introPlaying) return;
  if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') {
    e.preventDefault();
    nextIntroBeat();
  } else if (e.code === 'Escape') {
    e.preventDefault();
    endIntro();
  }
});

// 开发便利：?auto=1 直接开局（截图 / 自动化验收用，跳过过场）
// ?quiz=flashback&stage=middle / ?quiz=cet 直接打开答题面板（视觉验收用）
if (typeof location !== 'undefined') {
  const q = new URLSearchParams(location.search);
  if (q.get('auto') === '1') begin();
  const quizKind = q.get('quiz');
  if (quizKind === 'flashback') {
    begin();
    quiz.open('flashback', q.get('stage') || 'primary');
  } else if (quizKind === 'cet') {
    begin();
    quiz.open('cet');
  }
}

stayBtn.addEventListener('click', () => {
  startScreen.classList.add('hidden');
  stayScreen.classList.remove('hidden');
});

stayRetryBtn.addEventListener('click', begin);

resultAgainBtn.addEventListener('click', () => {
  resultScreen.classList.add('hidden');
  if (sm.state === GameState.RESULT) sm.transition(GameState.IDLE);
  startScreen.classList.remove('hidden');
  beat.reset();
  lastTs = 0;
});

/* 启动 */
renderer.updateHud({ sm, teacher, player, shame });
renderer.setHint('点击「开始逃课」进入教室', 4000);
requestAnimationFrame(loop);
