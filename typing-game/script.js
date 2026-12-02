/*
 * タイピングゲーム「日常の言葉」
 *
 * 構成
 *  1. お題データ（WORDS）
 *  2. ローマ字判定エンジン（buildUnits / closure / feed）
 *  3. ゲーム進行・画面表示
 */

'use strict';

const GAME_TIME = 60; // 制限時間（秒）
const MONSTER_MAX_HP = 40; // モンスターの体力（正しく打つたびに1減る。調整はここ）
const MONSTERS = ['👾', '👹', '🐲', '🦖', '👻', '🐙', '🧟', '👽'];

/* ------------------------------------------------------------------
 * 1. お題データ  [表示（漢字かな交じり）, 読み（ひらがな）]
 * ------------------------------------------------------------------ */
const WORDS = [
  ['今日は暑い', 'きょうはあつい'],
  ['傘を持っていく', 'かさをもっていく'],
  ['電車が遅れる', 'でんしゃがおくれる'],
  ['買い物に行く', 'かいものにいく'],
  ['洗濯物を干す', 'せんたくものをほす'],
  ['ご飯ができたよ', 'ごはんができたよ'],
  ['おはようございます', 'おはようございます'],
  ['いただきます', 'いただきます'],
  ['ただいま', 'ただいま'],
  ['お帰りなさい', 'おかえりなさい'],
  ['行ってきます', 'いってきます'],
  ['おやすみなさい', 'おやすみなさい'],
  ['寒いですね', 'さむいですね'],
  ['雨が降る', 'あめがふる'],
  ['晴れ', 'はれ'],
  ['曇りの日', 'くもりのひ'],
  ['牛乳を買う', 'ぎゅうにゅうをかう'],
  ['野菜を切る', 'やさいをきる'],
  ['お風呂に入る', 'おふろにはいる'],
  ['歯を磨く', 'はをみがく'],
  ['布団を敷く', 'ふとんをしく'],
  ['窓を開ける', 'まどをあける'],
  ['部屋を掃除する', 'へやをそうじする'],
  ['鍵をかける', 'かぎをかける'],
  ['玄関で靴を脱ぐ', 'げんかんでくつをぬぐ'],
  ['冷蔵庫を開ける', 'れいぞうこをあける'],
  ['醤油を取って', 'しょうゆをとって'],
  ['卵を割る', 'たまごをわる'],
  ['味噌汁を作る', 'みそしるをつくる'],
  ['お茶を入れる', 'おちゃをいれる'],
  ['魚を焼く', 'さかなをやく'],
  ['朝ご飯を食べる', 'あさごはんをたべる'],
  ['夜更かしをしない', 'よふかしをしない'],
  ['早く寝る', 'はやくねる'],
  ['明日は休み', 'あしたはやすみ'],
  ['週末に映画を見る', 'しゅうまつにえいがをみる'],
  ['駅まで歩く', 'えきまであるく'],
  ['自転車で行く', 'じてんしゃでいく'],
  ['バスに乗る', 'ばすにのる'],
  ['切符を買う', 'きっぷをかう'],
  ['財布を忘れた', 'さいふをわすれた'],
  ['切手を貼る', 'きってをはる'],
  ['手紙を書く', 'てがみをかく'],
  ['荷物を運ぶ', 'にもつをはこぶ'],
  ['お金が足りない', 'おかねがたりない'],
  ['値段が高い', 'ねだんがたかい'],
  ['安いお店', 'やすいおみせ'],
  ['袋はいりますか', 'ふくろはいりますか'],
  ['天気予報を見る', 'てんきよほうをみる'],
  ['風が強い', 'かぜがつよい'],
  ['台風が来る', 'たいふうがくる'],
  ['雪が積もる', 'ゆきがつもる'],
  ['暖かい春', 'あたたかいはる'],
  ['涼しい秋', 'すずしいあき'],
  ['夏休みが楽しみ', 'なつやすみがたのしみ'],
  ['学校に行く', 'がっこうにいく'],
  ['結構です', 'けっこうです'],
  ['大丈夫です', 'だいじょうぶです'],
  ['ありがとうございます', 'ありがとうございます'],
  ['すみません', 'すみません'],
  ['お疲れさま', 'おつかれさま'],
  ['はじめまして', 'はじめまして'],
  ['よろしくお願いします', 'よろしくおねがいします'],
  ['久しぶり', 'ひさしぶり'],
  ['元気ですか', 'げんきですか'],
  ['散歩に行く', 'さんぽにいく'],
  ['写真を撮る', 'しゃしんをとる'],
  ['猫にご飯をあげる', 'ねこにごはんをあげる'],
  ['犬を散歩させる', 'いぬをさんぽさせる'],
  ['植木に水をやる', 'うえきにみずをやる'],
  ['花が咲いた', 'はながさいた'],
  ['手を洗う', 'てをあらう'],
  ['傘立て', 'かさたて'],
  ['ゴミを出す', 'ごみをだす'],
  ['電気を消す', 'でんきをけす'],
  ['テレビをつける', 'てれびをつける'],
  ['洗い物をする', 'あらいものをする'],
  ['宿題を終わらせる', 'しゅくだいをおわらせる'],
  ['学校の準備', 'がっこうのじゅんび'],
  ['お弁当を作る', 'おべんとうをつくる'],
  ['一緒に食べよう', 'いっしょにたべよう'],
  ['お皿を並べる', 'おさらをならべる'],
];

/* ------------------------------------------------------------------
 * 2. ローマ字判定エンジン
 *
 * 考え方
 *  - お題の読みを「かな1単位（unit）」の列にする。
 *    例：「きょう」→ [きょ(kyo), う(u)]
 *  - 各 unit には許容するローマ字候補（opts）がある。
 *    例：し → ["shi", "si"]
 *  - 入力中は「今いる可能性のある位置」を state の集合として持つ。
 *    state = { u: unit番号, o: 候補番号, p: 候補の何文字目まで打ったか }
 *    候補が複数残っている限り、どれか1つでも成立すればミスにしない。
 *  - unit を打ち終えた state は closure() で次の unit の開始 state に展開する。
 * ------------------------------------------------------------------ */

const YOON_SMALL = 'ゃゅょ';

const KANA_ROMAJI = {
  あ: ['a'], い: ['i'], う: ['u'], え: ['e'], お: ['o'],
  か: ['ka'], き: ['ki'], く: ['ku'], け: ['ke'], こ: ['ko'],
  さ: ['sa'], し: ['shi', 'si'], す: ['su'], せ: ['se'], そ: ['so'],
  た: ['ta'], ち: ['chi', 'ti'], つ: ['tsu', 'tu'], て: ['te'], と: ['to'],
  な: ['na'], に: ['ni'], ぬ: ['nu'], ね: ['ne'], の: ['no'],
  は: ['ha'], ひ: ['hi'], ふ: ['fu', 'hu'], へ: ['he'], ほ: ['ho'],
  ま: ['ma'], み: ['mi'], む: ['mu'], め: ['me'], も: ['mo'],
  や: ['ya'], ゆ: ['yu'], よ: ['yo'],
  ら: ['ra'], り: ['ri'], る: ['ru'], れ: ['re'], ろ: ['ro'],
  わ: ['wa'], を: ['wo'],
  が: ['ga'], ぎ: ['gi'], ぐ: ['gu'], げ: ['ge'], ご: ['go'],
  ざ: ['za'], じ: ['ji', 'zi'], ず: ['zu'], ぜ: ['ze'], ぞ: ['zo'],
  だ: ['da'], ぢ: ['di'], づ: ['du'], で: ['de'], ど: ['do'],
  ば: ['ba'], び: ['bi'], ぶ: ['bu'], べ: ['be'], ぼ: ['bo'],
  ぱ: ['pa'], ぴ: ['pi'], ぷ: ['pu'], ぺ: ['pe'], ぽ: ['po'],
  // 拗音（小書きの ゃゅょ を含む2文字）
  きゃ: ['kya'], きゅ: ['kyu'], きょ: ['kyo'],
  しゃ: ['sha', 'sya'], しゅ: ['shu', 'syu'], しょ: ['sho', 'syo'],
  ちゃ: ['cha', 'tya', 'cya'], ちゅ: ['chu', 'tyu', 'cyu'], ちょ: ['cho', 'tyo', 'cyo'],
  にゃ: ['nya'], にゅ: ['nyu'], にょ: ['nyo'],
  ひゃ: ['hya'], ひゅ: ['hyu'], ひょ: ['hyo'],
  みゃ: ['mya'], みゅ: ['myu'], みょ: ['myo'],
  りゃ: ['rya'], りゅ: ['ryu'], りょ: ['ryo'],
  ぎゃ: ['gya'], ぎゅ: ['gyu'], ぎょ: ['gyo'],
  じゃ: ['ja', 'jya', 'zya'], じゅ: ['ju', 'jyu', 'zyu'], じょ: ['jo', 'jyo', 'zyo'],
  びゃ: ['bya'], びゅ: ['byu'], びょ: ['byo'],
  ぴゃ: ['pya'], ぴゅ: ['pyu'], ぴょ: ['pyo'],
};

/**
 * ひらがな文字列を unit の配列に分解し、候補を決める。
 * 「ん」「っ」は次の unit を見て候補を決めるので、後段で処理する。
 */
function buildUnits(kana) {
  const units = [];
  let i = 0;
  while (i < kana.length) {
    const two = kana.slice(i, i + 2);
    const one = kana[i];
    let key;
    if (two.length === 2 && YOON_SMALL.includes(two[1]) && KANA_ROMAJI[two]) {
      key = two;
    } else if (KANA_ROMAJI[one] || one === 'ん' || one === 'っ') {
      key = one;
    } else {
      throw new Error(`未対応の文字「${one}」: ${kana}`);
    }
    units.push({ kana: key, opts: KANA_ROMAJI[key] ? [...KANA_ROMAJI[key]] : null });
    i += key.length;
  }

  // 「ん」：次が母音・y なら nn を要求、それ以外は n / nn のどちらでも可
  units.forEach((u, idx) => {
    if (u.kana !== 'ん') return;
    const next = units[idx + 1];
    const needNN = next && next.opts && /^[aiueoy]/.test(next.opts[0]);
    u.opts = needNN ? ['nn'] : ['n', 'nn'];
  });

  // 「っ」：次の unit の子音を重ねる（chi は tchi も可）
  units.forEach((u, idx) => {
    if (u.kana !== 'っ') return;
    const next = units[idx + 1];
    if (!next || !next.opts) {
      u.opts = ['xtu', 'ltu'];
      return;
    }
    // っ自体は次の子音1文字だけを打つ（例：っ + ka → k + ka = kka）
    const set = new Set();
    next.opts.forEach((o) => {
      set.add(o[0]);
      if (o.startsWith('ch')) set.add('t');
    });
    u.opts = [...set];
  });

  return units;
}

/**
 * 「1つ前の unit を打ち終えた」state を、次の unit の開始 state に展開する。
 * 打ち終えた state（p === 候補の長さ）は残さず、次の unit の開始 state に置き換える。
 * 文末を超えたら u === units.length の「完了」state にする。
 */
function closure(list, units) {
  const N = units.length;
  const map = new Map();
  const add = (s) => map.set(`${s.u}:${s.o}:${s.p}`, s);

  for (const s of list) {
    if (s.u === N) {
      add(s);
      continue;
    }
    const len = units[s.u].opts[s.o].length;
    if (s.p < len) {
      add(s);
    } else if (s.u + 1 === N) {
      add({ u: N, o: 0, p: 0 });
    } else {
      units[s.u + 1].opts.forEach((_, k) => add({ u: s.u + 1, o: k, p: 0 }));
    }
  }
  return [...map.values()];
}

/** 1文字入力を判定する。成立すれば state を更新して true、ミスなら false。 */
function feed(q, ch) {
  const N = q.units.length;
  const next = [];
  for (const s of q.states) {
    if (s.u === N) continue;
    const expected = q.units[s.u].opts[s.o][s.p];
    if (expected === ch) next.push({ u: s.u, o: s.o, p: s.p + 1 });
  }
  if (next.length === 0) return false;
  q.states = closure(next, q.units);
  return true;
}

/** 完了しているか */
function isComplete(q) {
  return q.states.some((s) => s.u === q.units.length);
}

/** 打ち終わった unit の番号（これより前は確定） */
function committedCount(q) {
  return Math.min(...q.states.map((s) => s.u));
}

/** お題から判定用の問題オブジェクトを作る */
function makeQuestion(word) {
  const units = buildUnits(word[1]);
  const states = units[0].opts.map((_, k) => ({ u: 0, o: k, p: 0 }));
  const totalLen = units.reduce((sum, u) => sum + u.kana.length, 0);
  return { display: word[0], units, states, totalLen, typed: '' };
}

/* ------------------------------------------------------------------
 * 3. ゲーム進行・画面表示
 * ------------------------------------------------------------------ */

const $ = (id) => document.getElementById(id);

const els = {
  screens: {
    start: $('screen-start'),
    play: $('screen-play'),
    result: $('screen-result'),
  },
  time: $('time'),
  correct: $('correct'),
  combo: $('combo'),
  defeats: $('defeats'),
  monster: $('monster'),
  hpFill: $('hp-fill'),
  hpText: $('hp-text'),
  resDefeats: $('res-defeats'),
  card: $('card'),
  display: $('display'),
  kana: $('kana'),
  romaji: $('romaji'),
  typed: $('typed'),
  resultTitle: document.querySelector('.result-title'),
  resChars: $('res-chars'),
  resAcc: $('res-acc'),
  resCombo: $('res-combo'),
  resRank: $('res-rank'),
};

const game = {
  screen: 'start',
  running: false,
  startAt: 0,
  timerId: 0,
  correct: 0,
  miss: 0,
  combo: 0,
  maxCombo: 0,
  lastIdx: -1,
  q: null,
  defeats: 0,
  monsterHp: MONSTER_MAX_HP,
};

function playAnim(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth; // 同じアニメーションを再生し直す
  el.classList.add(cls);
}

function renderMonster() {
  const hp = Math.max(0, game.monsterHp);
  const pct = (hp / MONSTER_MAX_HP) * 100;
  els.hpFill.style.width = `${pct}%`;
  els.hpFill.classList.toggle('low', pct <= 30);
  els.hpText.textContent = `HP ${hp} / ${MONSTER_MAX_HP}`;
  els.monster.textContent = MONSTERS[game.defeats % MONSTERS.length];
}

/** 正しく打った1文字ぶんのダメージ。体力が0になったら倒して次を出す */
function damageMonster() {
  game.monsterHp -= 1;
  if (game.monsterHp <= 0) {
    game.defeats++;
    game.monsterHp = MONSTER_MAX_HP;
    els.defeats.textContent = game.defeats;
    renderMonster();
    playAnim(els.monster, 'pop');
  } else {
    renderMonster();
    playAnim(els.monster, 'hit');
  }
}

function showScreen(name) {
  game.screen = name;
  for (const key of Object.keys(els.screens)) {
    els.screens[key].classList.toggle('active', key === name);
  }
}

/** 直前と同じお題が連続しないように選ぶ */
function pickNextWord() {
  let idx;
  do {
    idx = Math.floor(Math.random() * WORDS.length);
  } while (WORDS.length > 1 && idx === game.lastIdx);
  game.lastIdx = idx;
  return WORDS[idx];
}

function nextQuestion() {
  game.q = makeQuestion(pickNextWord());
  renderQuestion();
}

function renderQuestion() {
  const q = game.q;
  const done = committedCount(q);

  // 漢字かな交じり表示：打ち終わった割合まで色を付ける
  let doneLen = 0;
  for (let i = 0; i < done; i++) doneLen += q.units[i].kana.length;
  const pct = (doneLen / q.totalLen) * 100;
  els.display.textContent = q.display;
  els.display.style.setProperty('--p', `${pct}%`);

  // ひらがな表示：打ち終わり／今打つかな／未入力 の3段階で色分け
  renderUnits(els.kana, q.units, done, (u) => u.kana);

  // ローマ字の手がかり：各かなの代表的な綴り（別表記も可）
  renderUnits(els.romaji, q.units, done, (u) => u.opts[0]);

  // 入力中の文字
  els.typed.textContent = q.typed;
}

function renderUnits(container, units, done, textOf) {
  container.textContent = '';
  units.forEach((u, idx) => {
    const span = document.createElement('span');
    if (idx < done) span.className = 'done';
    else if (idx === done) span.className = 'current';
    else span.className = 'todo';
    span.textContent = textOf(u);
    container.appendChild(span);
  });
}

function updateHud() {
  els.correct.textContent = game.correct;
  els.combo.textContent = game.combo;
  els.defeats.textContent = game.defeats;
}

function flashMiss() {
  els.card.classList.remove('flash');
  void els.card.offsetWidth; // アニメーションを再トリガーする
  els.card.classList.add('flash');
}

function startGame() {
  if (game.running) return;
  game.running = true;
  game.correct = 0;
  game.miss = 0;
  game.combo = 0;
  game.maxCombo = 0;
  game.lastIdx = -1;
  game.defeats = 0;
  game.monsterHp = MONSTER_MAX_HP;
  game.startAt = performance.now();

  showScreen('play');
  updateHud();
  renderMonster();
  els.time.textContent = GAME_TIME;
  nextQuestion();

  clearInterval(game.timerId);
  game.timerId = setInterval(tick, 100);
}

function tick() {
  const remain = Math.max(0, GAME_TIME - (performance.now() - game.startAt) / 1000);
  els.time.textContent = Math.ceil(remain);
  if (remain <= 0) endGame();
}

/** ランク：打てた文字数と正解率で決める（数値は調整可） */
function rankOf(chars, acc) {
  if (chars >= 200 && acc >= 95) return 'S';
  if (chars >= 150 && acc >= 90) return 'A';
  if (chars >= 100 && acc >= 80) return 'B';
  if (chars >= 50) return 'C';
  return 'D';
}

/** 制限時間切れ・途中終了のどちらからも呼ばれる。二重に呼ばれても一度だけ動く。 */
function endGame(quitEarly = false) {
  if (!game.running) return;
  game.running = false;
  clearInterval(game.timerId);
  els.resultTitle.textContent = quitEarly ? 'けっか（途中でやめました）' : 'けっか';

  const total = game.correct + game.miss;
  const acc = total > 0 ? Math.round((game.correct / total) * 100) : 0;

  els.resChars.textContent = game.correct;
  els.resAcc.textContent = `${acc}%`;
  els.resCombo.textContent = game.maxCombo;
  els.resDefeats.textContent = game.defeats;
  els.resRank.textContent = rankOf(game.correct, acc);
  showScreen('result');
}

function handleKey(ch) {
  const q = game.q;
  if (!feed(q, ch)) {
    game.miss++;
    game.combo = 0;
    flashMiss();
  } else {
    q.typed += ch;
    game.correct++;
    game.combo++;
    game.maxCombo = Math.max(game.maxCombo, game.combo);
    damageMonster();
    if (isComplete(q)) {
      nextQuestion();
    } else {
      renderQuestion();
    }
  }
  updateHud();
}

/* ------------------------------------------------------------------
 * イベント
 * ------------------------------------------------------------------ */

els.screens.start.addEventListener('click', startGame);
$('retry-btn').addEventListener('click', startGame);
$('quit-btn').addEventListener('click', () => endGame(true));

document.addEventListener('keydown', (e) => {
  if (e.isComposing) return;

  if (game.screen !== 'play') {
    if (e.key === 'Enter' && !e.repeat) startGame();
    return;
  }

  if (!game.running) return;
  if (e.key === 'Escape') {
    endGame(true);
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.length !== 1) return;

  const ch = e.key.toLowerCase();
  if (!/^[a-z]$/.test(ch)) return;
  handleKey(ch);
});

// お題データの読みが判定できるか起動時に確認（不正な文字があれば早めに分かる）
WORDS.forEach((w) => buildUnits(w[1]));

// テスト用に判定エンジンを公開（ブラウザでは何もしない動作には影響しない）
if (typeof window !== 'undefined') {
  window.TypingEngine = { WORDS, buildUnits, closure, feed, isComplete, committedCount, makeQuestion, rankOf };
}
