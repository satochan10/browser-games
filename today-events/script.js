(function () {
  'use strict';

  var WEEK = ['日', '月', '火', '水', '木', '金', '土'];
  var PREVIEW_COUNT = 5;       // 最初に表示する件数
  var TIMEOUT_MS = 12000;      // 通信のタイムアウト
  var WIKI_BASE = 'https://ja.wikipedia.org/wiki/';

  // 表示するカテゴリと、日本語版ウィキペディアの節名の対応
  var CATEGORIES = [
    { key: 'holidays', section: '記念日・年中行事', title: '今日は何の日（記念日・祝日）', noYear: true },
    { key: 'events', section: 'できごと', title: '歴史の出来事' },
    { key: 'births', section: '誕生日', title: '誕生日', sortNewestFirst: true },
    { key: 'deaths', section: '忌日', title: '命日', sortNewestFirst: true }
  ];

  var cache = new Map();   // 日付（月日）ごとの取得結果
  var current = null;      // 表示中の日付（ローカル時刻の0時）
  var todayKey = ymd(new Date());
  var requestSeq = 0;      // 古い通信の結果を捨てるための番号
  var post = null;         // 投稿文ダイアログで開いている項目
  var lists = [];          // 「もっと見る」付きの一覧（閉じて戻る用）
  var floatTarget = null;  // 「閉じて上に戻る」ボタンの対象

  var el = {
    prev: document.getElementById('prev-btn'),
    next: document.getElementById('next-btn'),
    dateInput: document.getElementById('date-input'),
    heading: document.getElementById('date-heading'),
    status: document.getElementById('status'),
    sections: document.getElementById('sections'),
    sourceLink: document.getElementById('source-link'),
    dialog: document.getElementById('post-dialog'),
    postItem: document.getElementById('post-item'),
    postText: document.getElementById('post-text'),
    tabs: Array.prototype.slice.call(document.querySelectorAll('.tab')),
    copyBtn: document.getElementById('copy-btn'),
    closeBtn: document.getElementById('close-btn'),
    copyMsg: document.getElementById('copy-msg')
  };

  // ---------- 日付まわり ----------

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function ymd(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseYmd(s) {
    var p = s.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  function addDays(d, n) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }

  // ウィキペディアのページ名（例：12月4日）
  function pageTitle(d) {
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function dateLabel(d) {
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日（' + WEEK[d.getDay()] + '）';
  }

  // ---------- 取得 ----------

  function fetchDay(d) {
    var title = pageTitle(d);
    if (cache.has(title)) return Promise.resolve(cache.get(title));

    var url = 'https://ja.wikipedia.org/w/api.php?' + new URLSearchParams({
      action: 'parse',
      page: title,
      prop: 'wikitext',
      format: 'json',
      formatversion: '2',
      origin: '*'   // ブラウザからのアクセスを許可してもらう指定
    }).toString();

    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);

    return fetch(url, { signal: controller.signal })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        if (json.error) {
          var e = new Error(json.error.info || 'APIエラー');
          e.code = json.error.code;
          throw e;
        }
        var text = json.parse && json.parse.wikitext;
        if (typeof text !== 'string') throw new Error('本文を取得できませんでした');
        var data = parseWikitext(text);
        cache.set(title, data);
        return data;
      })
      .finally(function () { clearTimeout(timer); });
  }

  // ---------- ウィキテキストの解析 ----------

  // 「== 節名 ==」ごとに行を分ける（2段階の見出しだけを対象にする）
  function splitSections(text) {
    var map = {};
    var name = null;
    text.split('\n').forEach(function (line) {
      var h = line.match(/^==([^=].*?)==\s*$/);
      if (h) {
        name = h[1].trim();
        map[name] = [];
        return;
      }
      if (name !== null) map[name].push(line);
    });
    return map;
  }

  // リンクや装飾などの記号を取り除き、プレーンテキストにする
  function cleanWiki(s) {
    s = s.replace(/<ref[^>]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '');
    s = s.replace(/<[^>]+>/g, '');
    // 仮リンクは表示用の文字（label）を使う
    s = s.replace(/\{\{仮リンク\|([^{}]*)\}\}/g, function (_, args) {
      var parts = args.split('|');
      var label = parts.filter(function (p) { return p.indexOf('label=') === 0; })[0];
      return label ? label.slice(6) : parts[0];
    });
    // 残りのテンプレート（{{IND}} など）は中身ごと消す（入れ子に対応するため繰り返す）
    while (/\{\{[^{}]*\}\}/.test(s)) s = s.replace(/\{\{[^{}]*\}\}/g, '');
    // [[リンク|表示名]] → 表示名、[[リンク]] → リンク
    s = s.replace(/\[\[(?:[^\[\]|]*\|)?([^\[\]]*)\]\]/g, '$1');
    s = s.replace(/\[https?:\/\/\S+\s?([^\]]*)\]/g, '$1');
    s = s.replace(/'{2,}/g, '');
    // 年などの補足カッコ：（+ 1657年）（* 751年）（天正8年10月28日）（旧暦）など
    s = s.replace(/（[+*][^（）]*）/g, '');
    s = s.replace(/（[^（）]*\d+月\d+日[^（）]*）/g, '');
    s = s.replace(/（\s*）/g, '');
    return s.replace(/\s+/g, ' ').trim();
  }

  function parseItems(lines, noYear) {
    var items = [];
    (lines || []).forEach(function (raw) {
      // 「*」で始まる通常の項目だけ（「*:」は説明の補足行なので除く）
      if (!/^\*(?![:*])/.test(raw)) return;
      var body = cleanWiki(raw.replace(/^\*\s*/, ''));
      if (!body) return;

      if (noYear) {
        // 「名前 - 補足」の補足部分は使わない（ハイフン前後の空白は任意）
        var name = body.split(/\s*[-－–]\s*/)[0].trim();
        if (name) items.push({ year: null, text: name });
        return;
      }
      var m = body.match(/^(\d{1,4})年\s*[-－–]\s*(.+)$/);
      if (m) {
        items.push({ year: m[1], text: m[2].trim() });
      } else {
        items.push({ year: null, text: body });
      }
    });
    return items;
  }

  // 年の新しい順（年がない項目は最後）
  function byYearDesc(a, b) {
    if (!a.year && !b.year) return 0;
    if (!a.year) return 1;
    if (!b.year) return -1;
    return Number(b.year) - Number(a.year);
  }

  function parseWikitext(text) {
    var sections = splitSections(text);
    var data = {};
    CATEGORIES.forEach(function (cat) {
      data[cat.key] = parseItems(sections[cat.section], cat.noYear);
      if (cat.sortNewestFirst) data[cat.key].sort(byYearDesc);
    });
    return data;
  }

  function countAll(data) {
    return CATEGORIES.reduce(function (n, cat) {
      return n + (data[cat.key] ? data[cat.key].length : 0);
    }, 0);
  }

  // ---------- 状態表示 ----------

  function setStatus(kind, message) {
    el.status.className = 'status' + (kind === 'error' ? ' error' : '');
    el.status.textContent = '';
    if (!kind) return;

    if (kind === 'loading') {
      var spin = document.createElement('span');
      spin.className = 'spinner';
      el.status.appendChild(spin);
      el.status.appendChild(document.createTextNode('読み込み中…'));
      return;
    }

    el.status.appendChild(document.createTextNode(message));
    if (kind === 'error') {
      var retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'retry';
      retry.textContent = 'もう一度読み込む';
      retry.addEventListener('click', load);
      el.status.appendChild(retry);
    }
  }

  function errorMessage(err) {
    if (err && err.name === 'AbortError') {
      return '通信がタイムアウトしました。時間をおいてもう一度お試しください。';
    }
    if (err && err.code === 'missingtitle') {
      return 'この日のページが見つかりませんでした。';
    }
    return 'データを取得できませんでした（' + (err && err.message ? err.message : '通信エラー') + '）。';
  }

  // ---------- 一覧の描画 ----------

  function makeItemButton(day, cat, item) {
    var li = document.createElement('li');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'item';

    if (!cat.noYear) {
      var year = document.createElement('span');
      year.className = 'item-year';
      year.textContent = item.year ? item.year + '年' : '';
      btn.appendChild(year);
    }

    var text = document.createElement('span');
    text.className = 'item-text';
    text.textContent = item.text;
    btn.appendChild(text);

    btn.addEventListener('click', function () { openPost(day, cat, item); });
    li.appendChild(btn);
    return li;
  }

  function renderSections(day, data) {
    el.sections.textContent = '';
    lists = [];

    CATEGORIES.forEach(function (cat) {
      var items = data[cat.key] || [];
      var card = document.createElement('section');
      card.className = 'card';

      var h = document.createElement('h2');
      h.textContent = cat.title + '（' + items.length + '件）';
      card.appendChild(h);

      if (items.length === 0) {
        var none = document.createElement('p');
        none.className = 'empty';
        none.textContent = 'この日のデータはありません';
        card.appendChild(none);
        el.sections.appendChild(card);
        return;
      }

      var list = document.createElement('ul');
      list.className = 'list';
      card.appendChild(list);

      var more = null;
      var topClose = null;
      var expanded = false;

      function draw() {
        list.textContent = '';
        var visible = expanded ? items : items.slice(0, PREVIEW_COUNT);
        visible.forEach(function (item) {
          list.appendChild(makeItemButton(day, cat, item));
        });
      }

      function setExpanded(value) {
        expanded = value;
        if (more) {
          more.textContent = expanded ? '閉じる' : 'もっと見る（残り' + (items.length - PREVIEW_COUNT) + '件）';
        }
        if (topClose) topClose.hidden = !expanded;
        draw();
      }

      if (items.length > PREVIEW_COUNT) {
        // 見出しの下の「閉じる」（展開中のみ表示）
        topClose = document.createElement('button');
        topClose.type = 'button';
        topClose.className = 'more close-top';
        topClose.textContent = '閉じる';
        topClose.hidden = true;
        topClose.addEventListener('click', function () {
          setExpanded(false);
          card.scrollIntoView({ block: 'start' });
        });
        card.insertBefore(topClose, list);
        lists.push({
          card: card,
          topClose: topClose,
          isExpanded: function () { return expanded; },
          collapse: function () { setExpanded(false); }
        });

        more = document.createElement('button');
        more.type = 'button';
        more.className = 'more';
        more.addEventListener('click', function () { setExpanded(!expanded); });
        more.textContent = 'もっと見る（残り' + (items.length - PREVIEW_COUNT) + '件）';
        card.appendChild(more);
      }

      draw();
      el.sections.appendChild(card);
    });
  }

  // ---------- 閉じて上に戻るボタン ----------

  var floatBtn = document.getElementById('float-back');
  var scrollTicking = false;

  function updateFloatBack() {
    scrollTicking = false;
    floatTarget = null;
    lists.forEach(function (l) {
      // 展開中で、一覧の上端（閉じるボタン）が画面の上に出ているもの
      if (l.isExpanded() && l.topClose.getBoundingClientRect().bottom < 0) floatTarget = l;
    });
    floatBtn.hidden = !floatTarget;
  }

  window.addEventListener('scroll', function () {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(updateFloatBack);
  }, { passive: true });

  floatBtn.addEventListener('click', function () {
    var target = floatTarget;
    if (!target) return;
    target.collapse();
    target.card.scrollIntoView({ block: 'start', behavior: 'smooth' });
    updateFloatBack();
  });

  // ---------- 読み込みと画面更新 ----------

  function load() {
    var seq = ++requestSeq;
    var day = current;

    el.heading.textContent = '';
    el.heading.appendChild(document.createTextNode(dateLabel(day)));
    if (ymd(day) === todayKey) {
      var badge = document.createElement('span');
      badge.className = 'today-badge';
      badge.textContent = '今日';
      el.heading.appendChild(badge);
    }
    el.dateInput.value = ymd(day);
    el.sourceLink.href = WIKI_BASE + encodeURIComponent(pageTitle(day));

    el.sections.textContent = '';
    lists = [];
    updateFloatBack();
    setStatus('loading');

    fetchDay(day).then(function (data) {
      if (seq !== requestSeq) return;
      if (countAll(data) === 0) {
        setStatus('empty', 'この日の情報は見つかりませんでした。（ウィキペディアに項目がない日の可能性があります）');
        return;
      }
      setStatus(null);
      renderSections(day, data);
      updateFloatBack();
    }).catch(function (err) {
      if (seq !== requestSeq) return;
      setStatus('error', errorMessage(err));
    });
  }

  function go(day) {
    current = day;
    load();
  }

  // ---------- 投稿文テンプレート ----------

  function ensurePeriod(s) {
    return /[。！？!?]$/.test(s) ? s : s + '。';
  }

  // 項目と種類から投稿文を作る
  function buildPost(day, cat, item, kind) {
    var md = (day.getMonth() + 1) + '月' + day.getDate() + '日';
    var lead;

    if (cat.key === 'holidays') {
      lead = '今日（' + md + '）は' + item.text + 'らしい。';
    } else if (cat.key === 'events') {
      var prefix = item.year ? item.year + '年の今日（' + md + '）、' : '今日（' + md + '）、';
      lead = prefix + ensurePeriod(item.text);
    } else if (cat.key === 'births') {
      var born = item.year ? '（' + item.year + '年生まれ）' : '';
      lead = '今日（' + md + '）は、' + item.text + born + 'の誕生日らしい。';
    } else {
      var died = item.year ? '（' + item.year + '年没）' : '';
      lead = '今日（' + md + '）は、' + item.text + died + 'の命日らしい。';
    }

    if (kind === 'question') return lead + '\nみなさんは知ってました？';
    if (kind === 'opinion') return lead + '\n\n（ここに自分の感想を書く）';
    return lead;
  }

  function setKind(kind) {
    post.kind = kind;
    el.tabs.forEach(function (t) {
      t.setAttribute('aria-pressed', String(t.getAttribute('data-kind') === kind));
    });
    el.postText.value = buildPost(post.day, post.cat, post.item, kind);
    el.copyMsg.textContent = '';
    el.copyMsg.classList.remove('error');
  }

  function openPost(day, cat, item) {
    post = { day: day, cat: cat, item: item, kind: 'fact' };
    el.postItem.textContent = cat.title + '：' + (item.year ? item.year + '年 ' : '') + item.text;
    setKind('fact');
    if (typeof el.dialog.showModal === 'function') {
      el.dialog.showModal();
    } else {
      el.dialog.setAttribute('open', '');
    }
  }

  function closePost() {
    if (typeof el.dialog.close === 'function') {
      el.dialog.close();
    } else {
      el.dialog.removeAttribute('open');
    }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () {
        return fallbackCopy();
      });
    }
    return Promise.resolve(fallbackCopy());
  }

  // クリップボードAPIが使えない環境向けの予備
  function fallbackCopy() {
    el.postText.focus();
    el.postText.select();
    try {
      return document.execCommand('copy');
    } catch (e) {
      return false;
    }
  }

  el.copyBtn.addEventListener('click', function () {
    copyText(el.postText.value).then(function (ok) {
      el.copyMsg.classList.toggle('error', !ok);
      el.copyMsg.textContent = ok ? 'コピーしました' : 'コピーできませんでした。文を選んで手動でコピーしてください。';
    });
  });

  el.tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      setKind(t.getAttribute('data-kind'));
    });
  });

  el.closeBtn.addEventListener('click', closePost);

  // ---------- 起動 ----------

  el.prev.addEventListener('click', function () { go(addDays(current, -1)); });
  el.next.addEventListener('click', function () { go(addDays(current, 1)); });
  el.dateInput.addEventListener('change', function () {
    if (el.dateInput.value) go(parseYmd(el.dateInput.value));
  });

  var now = new Date();
  go(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
})();
