/*
 * モンスターたおし（スマホ向けタップゲーム）
 *
 * 構成
 *  1. 設定（モンスターの定義はここにまとめる）
 *  2. 得点・コンボ・ランクの計算
 *  3. ゲーム進行・画面表示
 */

'use strict';

/* ------------------------------------------------------------------
 * 1. 設定
 * ------------------------------------------------------------------ */

const GAME_TIME = 30;        // 制限時間（秒）
const SPAWN_INTERVAL = 900;  // モンスターが出てくる間隔（ミリ秒）
const MAX_ACTIVE = 6;        // 画面にいられる最大数
const COMBO_WINDOW = 1500;   // この時間内に連続で倒すとコンボが続く（ミリ秒）

/*
 * モンスターの定義（見た目・体力・得点・寿命・出やすさ）
 *  - emojis: 見た目。あとで画像に差し替えるときは、ここを画像の指定に変えればよい
 *  - hp: タップで倒すまでの回数
 *  - points: 倒したときの得点（天使はマイナス）
 *  - life: 画面にいる時間（ミリ秒）。過ぎると消える
 *  - weight: 出やすさ（合計100）
 */
const MONSTER_TYPES = {
  normal: { emojis: ['👾', '🐸', '🦖', '👻', '🐙'], hp: 1, points: 10,  life: 2200, weight: 73 },
  big:    { emojis: ['🐲', '👹'],                   hp: 3, points: 50,  life: 3500, weight: 15 },
  angel:  { emojis: ['👼'],                         hp: 1, points: -30, life: 2500, weight: 12 },
};

/* ------------------------------------------------------------------
 * 2. 得点・コンボ・ランク
 * ------------------------------------------------------------------ */

/** 乱数の値（0〜100）から、出てくるモンスターの種類を決める */
function pickTypeName(roll) {
  let acc = 0;
  for (const [name, type] of Object.entries(MONSTER_TYPES)) {
    acc += type.weight;
    if (roll < acc) return name;
  }
  return 'normal';
}

/** コンボ数から得点倍率を決める（5連続ごとに +1倍、上限4倍） */
function multiplier(combo) {
  return Math.min(4, 1 + Math.floor(combo / 5));
}

/** 得点からランクを決める（数値は調整可） */
function rankOf(score) {
  if (score >= 1200) return 'S';
  if (score >= 800) return 'A';
  if (score >= 500) return 'B';
  if (score >= 250) return 'C';
  return 'D';
}

/* ------------------------------------------------------------------
 * 3. ゲーム進行・画面表示
 * ------------------------------------------------------------------ */

const $ = (id) => document.getElementById(id);

const els = {
  start: $('screen-start'),
  play: $('screen-play'),
  result: $('screen-result'),
  field: $('field'),
  time: $('time'),
  score: $('score'),
  combo: $('combo'),
  mult: $('mult'),
  resScore: $('res-score'),
  resDefeats: $('res-defeats'),
  resCombo: $('res-combo'),
  resRank: $('res-rank'),
  share: $('share-btn'),
  quit: $('quit-btn'),
  resultTitle: $('result-title'),
  startBtn: $('start-btn'),
  retryBtn: $('retry-btn'),
};

const game = {
  screen: 'start',
  running: false,
  startAt: 0,
  timerId: 0,
  nextSpawnAt: 0,
  score: 0,
  defeats: 0,
  combo: 0,
  maxCombo: 0,
  lastKillAt: -Infinity,
  monsters: [], // { type, hp, alive, el, expiresAt }
};

function showScreen(name) {
  game.screen = name;
  els.start.classList.toggle('active', name === 'start');
  els.play.classList.toggle('active', name === 'play');
  els.result.classList.toggle('active', name === 'result');
}

/** 同じアニメーションを再生し直す。終わったらクラスを外す */
function playAnim(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
}

/** 画面上のモンスターを消す。cls は消え方のアニメーション */
function removeMonster(m, cls) {
  m.alive = false;
  game.monsters = game.monsters.filter((x) => x !== m);
  m.el.classList.add(cls);
  setTimeout(() => m.el.remove(), 300);
}

/** 他のモンスターと重ならない位置に置く（重なったら数回やり直す） */
function placeMonster(m) {
  for (let tries = 0; tries < 15; tries++) {
    m.el.style.left = `${10 + Math.random() * 80}%`;
    m.el.style.top = `${14 + Math.random() * 72}%`;
    if (!overlapsAny(m.el)) return;
  }
}

function overlapsAny(el) {
  const r = el.getBoundingClientRect();
  return game.monsters.some((o) => {
    if (!o.alive) return false;
    const q = o.el.getBoundingClientRect();
    return r.left < q.right + 10 && r.right + 10 > q.left
        && r.top < q.bottom + 10 && r.bottom + 10 > q.top;
  });
}

function createMonster(typeName) {
  const type = MONSTER_TYPES[typeName];
  const el = document.createElement('div');
  el.className = typeName === 'big' ? 'monster big' : `monster ${typeName}`;
  el.textContent = type.emojis[Math.floor(Math.random() * type.emojis.length)];
  if (type.hp > 1) el.dataset.hp = type.hp;

  const m = {
    type: typeName,
    hp: type.hp,
    alive: true,
    el,
    expiresAt: performance.now() + type.life,
  };

  els.field.appendChild(el);
  placeMonster(m);
  game.monsters.push(m);
}

function spawnBatch() {
  const n = 1 + Math.floor(Math.random() * 3); // 1〜3匹ずつ
  for (let i = 0; i < n; i++) {
    if (game.monsters.length >= MAX_ACTIVE) break;
    createMonster(pickTypeName(Math.random() * 100));
  }
}

/** 得点や減点のポップアップを、モンスターのいた場所に出す */
function floatText(m, text, cls) {
  const s = document.createElement('span');
  s.className = `float ${cls}`;
  s.textContent = text;
  s.style.left = m.el.style.left;
  s.style.top = m.el.style.top;
  els.field.appendChild(s);
  setTimeout(() => s.remove(), 900);
}

function updateHud() {
  const now = performance.now();
  const comboActive = now - game.lastKillAt <= COMBO_WINDOW ? game.combo : 0;
  els.score.textContent = game.score;
  els.combo.textContent = comboActive;
  els.mult.textContent = `x${multiplier(comboActive)}`;
}

/** タップされたモンスターの処理 */
function onFieldPointerDown(e) {
  if (!game.running) return;
  const el = e.target.closest('.monster');
  if (!el) return;
  e.preventDefault();

  const m = game.monsters.find((x) => x.el === el && x.alive);
  if (!m) return;

  if (m.type === 'angel') {
    hitAngel(m);
    return;
  }

  m.hp -= 1;
  if (m.hp > 0) {
    el.dataset.hp = m.hp;
    playAnim(el, 'hit');
  } else {
    defeat(m);
  }
}

/** 倒したときの得点とコンボ */
function defeat(m) {
  const now = performance.now();
  game.combo = now - game.lastKillAt <= COMBO_WINDOW ? game.combo + 1 : 1;
  game.lastKillAt = now;
  game.maxCombo = Math.max(game.maxCombo, game.combo);

  const pts = MONSTER_TYPES[m.type].points * multiplier(game.combo);
  game.score += pts;
  game.defeats += 1;

  floatText(m, `+${pts}`, 'plus');
  removeMonster(m, 'pop');
  updateHud();
}

/** 天使をタップ：減点してコンボをリセット */
function hitAngel(m) {
  const pts = MONSTER_TYPES.angel.points;
  game.score = Math.max(0, game.score + pts);
  game.combo = 0;
  game.lastKillAt = -Infinity;

  floatText(m, `${pts}`, 'minus');
  removeMonster(m, 'vanish');
  updateHud();
}

function tick() {
  const now = performance.now();
  const remain = Math.max(0, GAME_TIME - (now - game.startAt) / 1000);
  els.time.textContent = Math.ceil(remain);
  if (remain <= 0) {
    endGame();
    return;
  }

  if (now >= game.nextSpawnAt) {
    spawnBatch();
    game.nextSpawnAt = now + SPAWN_INTERVAL;
  }

  // 寿命が過ぎたモンスターは消える
  for (const m of [...game.monsters]) {
    if (now > m.expiresAt) removeMonster(m, 'vanish');
  }

  // コンボの表示は、時間が過ぎると0に戻る
  updateHud();
}

function startGame() {
  if (game.running) return;
  game.running = true;
  game.score = 0;
  game.defeats = 0;
  game.combo = 0;
  game.maxCombo = 0;
  game.lastKillAt = -Infinity;
  game.monsters = [];
  els.field.innerHTML = '';

  game.startAt = performance.now();
  game.nextSpawnAt = game.startAt;

  showScreen('play');
  updateHud();
  els.time.textContent = GAME_TIME;

  clearInterval(game.timerId);
  game.timerId = setInterval(tick, 100);
  tick();
}

/** 制限時間切れ・途中終了のどちらからも呼ばれる。二重に呼ばれても一度だけ動く。 */
function endGame(quitEarly = false) {
  if (!game.running) return;
  game.running = false;
  clearInterval(game.timerId);
  els.field.innerHTML = '';
  game.monsters = [];
  els.resultTitle.textContent = quitEarly ? 'けっか（途中でやめました）' : 'けっか';

  const rank = rankOf(game.score);
  els.resScore.textContent = game.score;
  els.resDefeats.textContent = game.defeats;
  els.resCombo.textContent = game.maxCombo;
  els.resRank.textContent = rank;

  // Xの投稿画面を開くリンク（ページのURLが分かるときだけURLを付ける）
  const params = new URLSearchParams({
    text: `モンスターたおしで${game.score}点とりました！（ランク${rank}）`,
  });
  if (/^https?:/.test(location.href)) params.set('url', location.href);
  els.share.href = `https://x.com/intent/post?${params.toString()}`;

  showScreen('result');
}

/* ------------------------------------------------------------------
 * イベント
 * ------------------------------------------------------------------ */

// iPhone Safari のピンチ操作による拡大を止める
['gesturestart', 'gesturechange', 'gestureend'].forEach((type) => {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
});

// 連続タップによる拡大を止める（タップが終わった時点で既定の動きを止める）
// リンクやボタンは止めない（押せなくなるため）
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => {
  const now = Date.now();
  const isControl = e.target.closest && e.target.closest('a, button');
  const quickRepeat = now - lastTouchEnd < 350;
  const inPlay = game.screen === 'play';
  lastTouchEnd = now;
  if (!isControl && (quickRepeat || inPlay)) e.preventDefault();
}, { passive: false });

// スマホでもPCでも、タップ（クリック）で反応するように pointerdown を使う
els.field.addEventListener('pointerdown', onFieldPointerDown);
els.quit.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  endGame(true);
});

// スタート画面はどこをタップしてもスタート（ただしリンクは除く）
els.start.addEventListener('pointerdown', (e) => {
  if (e.target.closest('a')) return;
  startGame();
});
els.retryBtn.addEventListener('pointerdown', startGame);
els.retryBtn.addEventListener('click', startGame); // キーボードでの操作用

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && game.running) {
    endGame(true);
    return;
  }
  if (e.key !== 'Enter' || e.repeat) return;
  if (e.target.closest && e.target.closest('a')) return;
  if (game.screen === 'start' || game.screen === 'result') startGame();
});

// テスト用に判定の関数を公開（ブラウザの動作には影響しない）
if (typeof window !== 'undefined') {
  window.TapEngine = { MONSTER_TYPES, pickTypeName, multiplier, rankOf };
}
