/* ===================================================================
   圣诞留言树 · 交互逻辑
   =================================================================== */
(function (root) {
  'use strict';

  var App = root.App;
  var $ = App.$, $$ = App.$$, esc = App.esc;

  var state = {
    pixel: false,
    soundOn: true,
    musicOn: false,
    tree: null,
    adminKey: null,
    isHost: false,
    pickedCreate: null,
    pickedMsg: null,
    identity: 'friend',
    demo: false,
    pollTimer: null,
    lastCount: 0,
    welcomeShown: false
  };

  /* ==================== 存储层 ==================== */
  var LS_KEY = 'xmas_trees_v1';

  function lsAll() {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch (e) { return {}; }
  }
  function lsSave(o) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(o)); } catch (e) { }
  }

  function randId(n) {
    var chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    var out = '';
    var buf = new Uint8Array(n);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(buf);
    for (var i = 0; i < n; i++) out += chars[(buf[i] || Math.floor(Math.random() * 255)) % chars.length];
    return out;
  }

  /* 云端地址：?api=https://xxx.com 或 localStorage 里存过的地址。
     有了它，index.html 可以放在任何静态托管 / 直接双击打开，数据仍然共享。 */
  var API_BASE = (function () {
    var q = /[?&]api=([^&]*)/.exec(location.search || '');
    var v = q ? decodeURIComponent(q[1]) : '';
    if (q) { try { localStorage.setItem('xmas.apiBase', v); } catch (e) {} }
    else { try { v = localStorage.getItem('xmas.apiBase') || ''; } catch (e) { v = ''; } }
    if (!v) return '';
    v = v.replace(/\/+$/, '');
    if (!/\/api$/.test(v)) v += '/api';
    return v;
  })();

  function apiURL(p) {
    if (!API_BASE) return p;
    return API_BASE + String(p).replace(/^api/, '');
  }

  var Store = {
    api: false,

    detect: function () {
      var self = this;
      if (!API_BASE && !/^https?:$/.test(location.protocol)) { self.api = false; return Promise.resolve(); }
      return fetch(apiURL('api/health'), { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { self.api = !!(j && j.ok); })
        .catch(function () { self.api = false; });
    },

    createTree: function (payload) {
      if (this.api) {
        return fetch(apiURL('api/trees'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(handleRes);
      }
      var all = lsAll();
      var id = randId(8);
      var tree = {
        id: id,
        hostName: payload.hostName,
        hostAvatar: payload.hostAvatar,
        adminKey: randId(20),
        lit: false,
        createdAt: Date.now(),
        messages: []
      };
      all[id] = tree;
      lsSave(all);
      return Promise.resolve({ id: id, adminKey: tree.adminKey });
    },

    getTree: function (id, key) {
      if (this.api) {
        var url = apiURL('api/trees/' + encodeURIComponent(id)) + (key ? ('?key=' + encodeURIComponent(key)) : '');
        return fetch(url, { cache: 'no-store' }).then(handleRes);
      }
      var all = lsAll();
      var t = all[id];
      if (!t) return Promise.reject(new Error('notfound'));
      var copy = JSON.parse(JSON.stringify(t));
      var isHost = !!key && key === t.adminKey;
      delete copy.adminKey;
      copy.isHost = isHost;
      return Promise.resolve(copy);
    },

    addMessage: function (id, payload) {
      if (this.api) {
        return fetch(apiURL('api/trees/' + encodeURIComponent(id) + '/messages'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(handleRes);
      }
      var all = lsAll();
      var t = all[id];
      if (!t) return Promise.reject(new Error('这棵树不见了'));
      var used = {};
      t.messages.forEach(function (m) { used[m.slot] = 1; });
      var slot = 0;
      while (used[slot]) slot++;
      var msg = {
        id: randId(10),
        name: payload.name,
        identity: payload.identity,
        avatar: payload.avatar,
        text: payload.text,
        slot: slot,
        createdAt: Date.now()
      };
      t.messages.push(msg);
      lsSave(all);
      return Promise.resolve({ message: msg });
    },

    light: function (id, key) {
      if (this.api) {
        return fetch(apiURL('api/trees/' + encodeURIComponent(id) + '/light'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ adminKey: key })
        }).then(handleRes);
      }
      var all = lsAll();
      if (!all[id] || all[id].adminKey !== key) return Promise.reject(new Error('没有权限'));
      all[id].lit = true;
      lsSave(all);
      return Promise.resolve({ ok: true, lit: true });
    },

    adminGet: function (id, key) {
      if (this.api) {
        return fetch(apiURL('api/trees/' + encodeURIComponent(id) + '/admin?key=' + encodeURIComponent(key)), { cache: 'no-store' })
          .then(handleRes);
      }
      return this.getTree(id, key).then(function (t) {
        if (!t.isHost) throw new Error('没有权限');
        return t;
      });
    },

    delMessage: function (id, key, mid) {
      if (this.api) {
        return fetch(apiURL('api/trees/' + encodeURIComponent(id) + '/messages/' + encodeURIComponent(mid) + '?key=' + encodeURIComponent(key)), {
          method: 'DELETE'
        }).then(handleRes);
      }
      var all = lsAll();
      if (!all[id] || all[id].adminKey !== key) return Promise.reject(new Error('没有权限'));
      all[id].messages = all[id].messages.filter(function (m) { return m.id !== mid; });
      lsSave(all);
      return Promise.resolve({ ok: true });
    }
  };

  function handleRes(r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      if (!r.ok || j.ok === false) throw new Error(j.error || '网络开小差了');
      return j;
    });
  }

  /* ==================== 音效 ==================== */
  var Sound = {
    ctx: null,
    ensure: function () {
      if (!this.ctx) {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    tone: function (freq, at, dur, type, vol) {
      var ctx = this.ctx; if (!ctx) return;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(vol || 0.09, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(at); o.stop(at + dur + 0.03);
    },
    ding: function () {
      if (!state.soundOn) return;
      var ctx = this.ensure(); if (!ctx) return;
      var t = ctx.currentTime + 0.02;
      this.tone(1046.5, t, 0.5, 'sine', 0.1);
      this.tone(1568, t + 0.005, 0.42, 'sine', 0.055);
      this.tone(2093, t + 0.01, 0.3, 'sine', 0.03);
    },
    chime: function (notes) {
      if (!state.soundOn) return;
      var ctx = this.ensure(); if (!ctx) return;
      var t = ctx.currentTime + 0.02;
      notes.forEach(function (n, i) { Sound.tone(n, t + i * 0.13, 1.4, 'sine', 0.075); });
    },
    swish: function () {
      if (!state.soundOn) return;
      var ctx = this.ensure(); if (!ctx) return;
      this.tone(620, ctx.currentTime, 0.22, 'triangle', 0.03);
    }
  };

  var NOTE = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88, C5: 523.25 };
  var MELODY = [
    ['E4', 1], ['E4', 1], ['E4', 2], ['E4', 1], ['E4', 1], ['E4', 2],
    ['E4', 1], ['G4', 1], ['C4', 1], ['D4', 1], ['E4', 4],
    ['F4', 1], ['F4', 1], ['F4', 2], ['F4', 1], ['F4', 1], ['E4', 1], ['E4', 1],
    ['E4', 1], ['D4', 1], ['D4', 1], ['E4', 1], ['D4', 2], ['G4', 2],
    ['E4', 1], ['E4', 1], ['E4', 2], ['E4', 1], ['E4', 1], ['E4', 2],
    ['E4', 1], ['G4', 1], ['C4', 1], ['D4', 1], ['E4', 4],
    ['F4', 1], ['F4', 1], ['F4', 2], ['F4', 1], ['F4', 1], ['E4', 1], ['E4', 1],
    ['G4', 1], ['G4', 1], ['F4', 1], ['D4', 1], ['C4', 4]
  ];
  var musicTimer = null;

  function playMusicOnce() {
    var ctx = Sound.ensure(); if (!ctx) return;
    var bpm = 128, beat = 60 / bpm;
    var t = ctx.currentTime + 0.12;
    MELODY.forEach(function (n) {
      Sound.tone(NOTE[n[0]] || 262, t, n[1] * beat * 0.9, 'triangle', 0.035);
      t += n[1] * beat;
    });
    var total = (t - ctx.currentTime) * 1000;
    musicTimer = setTimeout(function () { if (state.musicOn) playMusicOnce(); }, Math.max(2000, total - 400));
  }

  function startMusic() {
    if (!state.musicOn) return;
    Sound.ensure();
    playMusicOnce();
  }
  function stopMusic() {
    state.musicOn = false;
    if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
  }

  /* ==================== 视图切换 ==================== */
  function showView(name) {
    $$('.view').forEach(function (v) { v.classList.remove('is-active'); });
    var el = $('#view' + name.charAt(0).toUpperCase() + name.slice(1));
    if (el) el.classList.add('is-active');
  }

  function parseHash() {
    var h = (location.hash || '').replace(/^#/, '');
    if (!h || h === '/') return { name: 'create' };
    var m = h.match(/^\/t\/([a-z0-9]+)(?:\/a\/([a-z0-9]+))?(\/list)?/i);
    if (m) return { name: m[3] ? 'list' : 'tree', id: m[1], key: m[2] || null };
    return { name: 'create' };
  }

  function toast(msg, ms) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('is-on'); }, ms || 2400);
  }

  /* ==================== 树场景 ==================== */
  var sceneSeq = 0;
  function mountScene(holder, opts) {
    var svg = holder.querySelector('svg.scene');
    if (!svg) {
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'scene');
      svg.setAttribute('viewBox', '0 0 420 580');
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      holder.insertBefore(svg, holder.firstChild);
    }
    // 同一页面里可能同时存在多份场景 SVG，渐变 id 必须唯一，
    // 否则 url(#xxx) 会指向被隐藏的那份，导致整棵树画不出来
    var uid = 'sc' + (++sceneSeq);
    var html = App.buildScene({ lit: opts.lit, pixel: state.pixel })
      .replace(/id="([a-zA-Z0-9_-]+)"/g, 'id="' + uid + '-$1"')
      .replace(/url\(#([a-zA-Z0-9_-]+)\)/g, 'url(#' + uid + '-$1)');
    svg.innerHTML = html;
    holder.classList.toggle('lit', !!opts.lit);
  }

  function renderCreatePreview() {
    var holder = $('#createTreeHolder');
    if (!holder) return;
    mountScene(holder, { lit: true });
    var av = state.pickedCreate || App.AVATARS[0].id;
    $('#createStarAvatar').innerHTML = App.avatarSVG(av, state.pixel);
    $('#createTitle').textContent = $('#hostName').value.trim()
      ? '给 ' + $('#hostName').value.trim() + ' 的圣诞树' : '你的圣诞树';
  }

  function ballHTML(m) {
    return '<span class="hook"></span><span class="cap"></span><span class="orb">' +
      App.avatarSVG(m.avatar, state.pixel) + '</span>';
  }

  function positionBall(el, pos) {
    el.style.left = (pos.x / 420 * 100).toFixed(2) + '%';
    el.style.top = (pos.y / 580 * 100).toFixed(2) + '%';
    if (pos.scale) el.style.setProperty('--s', pos.scale);
  }

  function renderBalls(tree) {
    var layer = $('#ballsLayer');
    if (!layer) return;
    layer.innerHTML = '';
    tree.messages.forEach(function (m) {
      layer.appendChild(makeBall(m));
    });
    // 空树提示
    var hint = layer.querySelector('.tree-hint');
    if (!tree.messages.length) {
      var d = document.createElement('div');
      d.className = 'tree-hint';
      d.style.cssText = 'position:absolute;left:50%;top:60%;transform:translate(-50%,-50%);text-align:center;font-size:13px;line-height:1.9;color:rgba(235,245,255,.8);text-shadow:0 2px 10px rgba(0,0,0,.7);pointer-events:none;width:70%';
      d.innerHTML = '树上还空着<br><b style="color:#ffcf6b">成为第一个挂球的人吧</b>';
      layer.appendChild(d);
    }
  }

  function makeBall(m) {
    var idt = App.identityOf(m.identity);
    var el = document.createElement('div');
    el.className = 'ball swinging';
    el.dataset.id = m.id;
    el.style.setProperty('--ring', idt.color);
    positionBall(el, App.slotPosition(m.slot));
    el.innerHTML = ballHTML(m);
    el.style.animationDelay = ((m.slot % 7) * 0.32) + 's';
    el.addEventListener('click', function () {
      el.classList.remove('is-hit');
      void el.offsetWidth;
      el.classList.add('is-hit');
      if (state.isHost && state.adminKey) {
        location.hash = '#/t/' + state.tree.id + '/a/' + state.adminKey + '/list';
        return;
      }
      openMsgModal(m);
    });
    return el;
  }

  function renderTree(tree) {
    state.tree = tree;
    state.lastCount = tree.messages.length;
    $('#treeTitle').textContent = '给 ' + tree.hostName + ' 的圣诞树';
    $('#treeCount').textContent = tree.messages.length;
    var holder = $('#treeHolder');
    mountScene(holder, { lit: tree.lit });
    $('#treeStarAvatar').innerHTML = App.avatarSVG(tree.hostAvatar, state.pixel);
    renderBalls(tree);
    updateLightBtn();
    document.title = '给 ' + tree.hostName + ' 的圣诞树 · Frank\'s Christmas Tree';
  }

  /* ==================== 揭晓倒计时 ==================== */
  var revealTimer = null;

  function countdownText(until) {
    var ms = until - Date.now();
    if (ms <= 0) return '已揭晓';
    var s = Math.floor(ms / 1000);
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    if (d > 0) return d + ' 天 ' + h + ' 小时';
    if (h > 0) return h + ' 小时 ' + m + ' 分';
    if (m > 0) return m + ' 分 ' + s + ' 秒';
    return s + ' 秒';
  }

  function applyRevealUI(tree) {
    var host = !!state.isHost;
    $('#msgPanel').classList.toggle('hidden', host);
    $('#hostPanel').classList.toggle('hidden', !host);
    if (host) {
      $('#hostCount').textContent = tree.messages.length;
      $('#hostTitle').textContent = tree.hostName + ' 的圣诞树';
      $('#treeTitle').textContent = tree.hostName + ' 的圣诞树';
      $('#hostOpenList').textContent = '查看全部留言（' + tree.messages.length + '）';
      $('#hostLock').classList.toggle('hidden', !!tree.revealed);
    }
    tickReveal();
  }

  function tickReveal() {
    if (revealTimer) { clearInterval(revealTimer); revealTimer = null; }
    var t = state.tree;
    if (!t || !t.revealAt) return;
    function upd() {
      var line = $('#lockLine');
      var days = $('#hostDays');
      if (!state.isHost) {
        // 客人：正文永远看不到，只说明归属和树主读到的时间
        line.classList.remove('hidden');
        line.innerHTML = '🔒 留言正文只有树主能看到' +
          (t.revealed ? '' : ' · <b>12 月 25 日 00:00</b> 他才读到');
        return;
      }
      if (t.revealed) {
        line.classList.add('hidden');
        $('#hostLock').classList.add('hidden');
        if (days) days.textContent = '已揭晓';
        if (revealTimer) { clearInterval(revealTimer); revealTimer = null; }
        return;
      }
      var txt = countdownText(t.revealAt);
      line.classList.remove('hidden');
      line.innerHTML = '🔒 留言正文将在 <b>' + txt + '</b> 后揭晓（只有你能看到）';
      if (days) days.textContent = txt;
    }
    upd();
    if (!t.revealed) revealTimer = setInterval(upd, 1000);
  }

  function updateLightBtn() {
    var btn = $('#lightBtn');
    var t = state.tree;
    if (!t) return;
    btn.classList.remove('hidden');
    if (t.lit) {
      btn.classList.add('hidden');
    } else if (state.isHost) {
      btn.disabled = false;
      btn.textContent = '✦ 点亮圣诞树';
      btn.classList.remove('btn-ghost');
      btn.classList.add('btn-gold');
    } else {
      btn.disabled = true;
      btn.textContent = '等树主点亮这棵树';
      btn.classList.remove('btn-gold');
      btn.classList.add('btn-ghost');
    }
  }

  /* ==================== 挂球动画 ==================== */
  function hangBall(msg) {
    var holder = $('#treeHolder');
    var rect = holder.getBoundingClientRect();
    var pos = App.slotPosition(msg.slot);
    var tx = rect.left + pos.x / 420 * rect.width;
    var ty = rect.top + pos.y / 580 * rect.height;

    var btn = $('#sendBtn').getBoundingClientRect();
    var sx = btn.left + btn.width / 2;
    var sy = btn.top + btn.height / 2;

    var fly = document.createElement('div');
    fly.className = 'fly-ball';
    fly.style.setProperty('--ring', App.identityOf(msg.identity).color);
    fly.style.left = (sx - 22) + 'px';
    fly.style.top = (sy - 22) + 'px';
    fly.innerHTML = '<span class="orb">' + App.avatarSVG(msg.avatar, state.pixel) + '</span>';
    document.body.appendChild(fly);
    Sound.swish();

    var dx = tx - sx, dy = ty - sy;
    var anim = fly.animate([
      { transform: 'translate(0,0) scale(1) rotate(0deg)' },
      { transform: 'translate(' + (dx * 0.45) + 'px,' + (dy * 0.45 - 90) + 'px) scale(1.18) rotate(-18deg)', offset: 0.55 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + ((pos.scale || 1) * 0.92) + ') rotate(0deg)', offset: 1 }
    ], { duration: 1080, easing: 'cubic-bezier(.42,.02,.58,1)' });

    var landed = false;
    function land() {
      // 有些手机浏览器在切后台/省电模式下会把动画挂起导致 onfinish 不触发，
      // 这里再兜一手，保证球一定挂上去、计数一定更新
      if (landed) return;
      landed = true;
      if (fly.parentNode) fly.remove();
      Sound.ding();
      burst(tx, ty);
      var layer = $('#ballsLayer');
      if (!layer) return;
      var hint = layer.querySelector('.tree-hint');
      if (hint) hint.remove();
      var el = makeBall(msg);
      el.classList.add('is-new');
      el.classList.remove('swinging');
      layer.appendChild(el);
      setTimeout(function () { el.classList.add('swinging'); }, 600);
      if (!state.tree.messages.some(function (x) { return x.id === msg.id; })) {
        state.tree.messages.push(msg);
      }
      $('#treeCount').textContent = state.tree.messages.length;
    }
    anim.onfinish = land;
    setTimeout(land, 1500);
  }

  /* ==================== 留言详情 ==================== */
  function openMsgModal(m) {
    var idt = App.identityOf(m.identity);
    $('#mdSlot').textContent = (m.slot + 1);
    $('#mdName').textContent = m.name;
    var badge = $('#mdBadge');
    badge.textContent = idt.label;
    badge.style.setProperty('--c', idt.color);
    $('#mdText').innerHTML = m.locked
      ? '<span style="color:var(--ink-3)">🔒 这条留言只有树主能看到 · 写了 ' + (m.chars || 0) +
        ' 个字' + (state.tree && !state.tree.revealed ? ' · 12 月 25 日 00:00 他才读到' : '') + '</span>'
      : esc(m.text || '');
    $('#mdAvatar').innerHTML = App.avatarSVG(m.avatar, state.pixel);
    $('#mdMeta').textContent = fmtTime(m.createdAt);
    openModal('msgModal');
  }

  function fmtTime(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    var p = function (n) { return n < 10 ? '0' + n : n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /* ==================== 弹层 ==================== */
  function openModal(id) {
    $('#' + id).classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal(id) {
    $('#' + id).classList.remove('is-open');
    if (!$$('.modal.is-open').length) document.body.style.overflow = '';
  }
  $$('.modal').forEach(function (m) {
    m.addEventListener('click', function (e) { if (e.target === m) closeModal(m.id); });
  });
  $$('[data-close]').forEach(function (b) {
    b.addEventListener('click', function () { closeModal(b.dataset.close); });
  });

  /* ==================== 选择器 ==================== */
  function buildAvatarGrid(container, picked, onPick) {
    container.innerHTML = '';
    App.AVATARS.forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'avatar-opt' + (a.id === picked ? ' is-picked' : '');
      b.title = a.name;
      b.dataset.id = a.id;
      b.innerHTML = App.avatarSVG(a.id, state.pixel);
      b.addEventListener('click', function () { onPick(a.id); });
      container.appendChild(b);
    });
  }

  function markPicked(container, id) {
    $$('.avatar-opt', container).forEach(function (b) {
      b.classList.toggle('is-picked', b.dataset.id === id);
    });
  }

  function buildIdentityRow() {
    var row = $('#identityRow');
    row.innerHTML = '';
    App.IDENTITIES.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'id-chip' + (it.key === state.identity ? ' is-picked' : '');
      b.dataset.key = it.key;
      b.style.setProperty('--c', it.color);
      b.innerHTML = '<i></i><span>' + it.label + '</span>';
      b.addEventListener('click', function () {
        state.identity = it.key;
        $$('.id-chip', row).forEach(function (x) { x.classList.toggle('is-picked', x.dataset.key === it.key); });
        $('#idPickedName').textContent = it.label;
      });
      row.appendChild(b);
    });
    $('#idPickedName').textContent = App.identityOf(state.identity).label;
  }

  function refreshPickers() {
    var ca = $('#createAvatars'), ma = $('#msgAvatars');
    if (ca) buildAvatarGrid(ca, state.pickedCreate, function (id) {
      state.pickedCreate = id;
      markPicked(ca, id);
      $('#createPickedName').textContent = App.avatarById(id).name;
      renderCreatePreview();
    });
    if (ma) buildAvatarGrid(ma, state.pickedMsg, function (id) {
      state.pickedMsg = id;
      markPicked(ma, id);
      $('#msgPickedName').textContent = App.avatarById(id).name;
    });
  }

  /* ==================== 创建流程 ==================== */
  function onCreate() {
    var name = $('#hostName').value.trim();
    if (!state.pickedCreate) { toast('先挑一个形象吧'); flashEl($('#createAvatars')); return; }
    if (!name) { toast('还没写名字呢'); $('#hostName').focus(); flashEl($('#hostName')); return; }

    var btn = $('#createBtn');
    btn.disabled = true;
    btn.textContent = '正在种树…';

    Store.createTree({ hostName: name, hostAvatar: state.pickedCreate })
      .then(function (r) {
        try { sessionStorage.setItem('xmas_newHost', '1'); } catch (e) { }
        location.hash = '#/t/' + r.id + '/a/' + r.adminKey;
      })
      .catch(function (e) {
        toast(e.message || '创建失败，稍后再试');
      })
      .finally(function () {
        btn.disabled = false;
        btn.textContent = '生成我的圣诞树';
      });
  }

  function flashEl(el) {
    if (!el) return;
    el.style.transition = 'box-shadow .2s';
    el.style.boxShadow = '0 0 0 3px rgba(255,120,120,.55)';
    setTimeout(function () { el.style.boxShadow = ''; }, 700);
  }

  /* ==================== 发送留言 ==================== */
  var BLESSINGS = [
    '愿这一年的所有辛苦，都变成来年的好运。圣诞快乐！',
    '平安夜记得吃点好的，明年继续一起搞事情。',
    '希望你被这个冬天温柔以待，也被身边的人好好爱着。',
    '祝你新的一年顺顺利利，想做的事都能成。',
    '圣诞快乐！愿你永远有说走就走的勇气，也有随时能回的家。',
    '愿你的生活像圣诞树一样，挂满了小小的高兴事。',
    '谢谢你出现在我的这一年里，真的。',
    '祝你不加班、不失眠、不缺钱，天天开心。',
    '希望下次见面的时候，我们都有值得吹牛的好消息。',
    '愿你被偏爱，也懂得偏爱别人。圣诞快乐！',
    '这一颗球挂在这里，代表我一直都在。',
    '新年愿望：我们还能一起笑到肚子疼。'
  ];

  function onSend() {
    var t = state.tree;
    if (!t) return;
    var name = $('#msgName').value.trim();
    var text = $('#msgText').value.trim();
    if (!state.pickedMsg) { toast('选一个形象再挂球哦'); flashEl($('#msgAvatars')); return; }
    if (!name) { toast('还没写名字呢'); $('#msgName').focus(); flashEl($('#msgName')); return; }
    if (!text) { toast('留言还空着'); $('#msgText').focus(); flashEl($('#msgText')); return; }

    var btn = $('#sendBtn');
    btn.disabled = true;
    btn.textContent = '正在挂上…';

    Store.addMessage(t.id, {
      name: name, identity: state.identity, avatar: state.pickedMsg, text: text
    }).then(function (r) {
      var m = r.message;
      hangBall(m);
      $('#msgText').value = '';
      $('#charCount').textContent = '0';
      toast('挂上去啦，圣诞快乐');
      if (state.isHost && !state.tree.lit) toast('别忘了点亮这棵树', 2600);
    }).catch(function (e) {
      toast(e.message || '发送失败，稍后再试试');
    }).finally(function () {
      btn.disabled = false;
      btn.textContent = '挂到圣诞树上';
    });
  }

  /* ==================== 点亮仪式 ==================== */
  function onLight() {
    if (!state.isHost || !state.tree || state.tree.lit) return;
    var btn = $('#lightBtn');
    btn.disabled = true;
    Store.light(state.tree.id, state.adminKey).then(function () {
      state.tree.lit = true;
      $('#treeHolder').classList.add('lit');
      updateLightBtn();
      Sound.chime([523.25, 659.25, 783.99, 1046.5]);
      var r = $('#treeHolder').getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height * 0.09, 40);
      setTimeout(function () {
        burst(r.left + r.width / 2, r.top + r.height * 0.35, 26);
      }, 320);
      toast('圣诞树点亮了');
    }).catch(function (e) {
      toast(e.message || '点亮失败');
      btn.disabled = false;
    });
  }

  /* ==================== 分享 ==================== */
  function shareURL() {
    var t = state.tree;
    return location.origin + location.pathname + '#/t/' + t.id;
  }
  function adminURL() {
    var t = state.tree;
    return location.origin + location.pathname + '#/t/' + t.id + '/a/' + state.adminKey;
  }

  function openShare() {
    if (!state.tree) return;
    var sUrl = shareURL();
    var aUrl = state.adminKey ? adminURL() : '';

    var html = '<div class="link-card">' +
      '<div class="lc-title">▸ 分享链接 · 发给朋友来挂球</div>' +
      '<div class="lc-url" id="slShare">' + esc(sUrl) + '</div>' +
      '<div class="lc-actions"><button class="mini-btn primary" data-copy="' + esc(sUrl) + '">复制链接</button></div>' +
      '</div>';

    if (state.isHost && aUrl) {
      html += '<div class="link-card danger">' +
        '<div class="lc-title">▸ 树主链接 · 只有你能打开，可看全部留言</div>' +
        '<div class="lc-url">' + esc(aUrl) + '</div>' +
        '<div class="lc-actions"><button class="mini-btn" data-copy="' + esc(aUrl) + '">复制并保存好</button></div>' +
        '</div>';
    }
    $('#shareLinks').innerHTML = html;
    $$('#shareLinks [data-copy]').forEach(function (b) {
      b.addEventListener('click', function () {
        copyText(b.dataset.copy).then(function () { toast('已复制'); });
      });
    });

    $('#shareQr').innerHTML = root.QRX.svg(sUrl, { width: 108, quiet: 3 }) +
      '<div class="qr-text">扫码直接进入这棵树<small>' + esc(state.tree.hostName) + ' 邀请你来挂一颗圣诞球</small></div>';

    openModal('shareModal');
  }

  function copyText(txt) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(txt).catch(fallback);
    }
    return Promise.resolve(fallback());
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) { }
      ta.remove();
    }
  }

  function makeShareCard() {
    var t = state.tree;
    var W = 900, H = 1200;
    var canvas = $('#cardCanvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');

    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0f3352');
    g.addColorStop(0.5, '#0a1e34');
    g.addColorStop(1, '#050e1a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 星点
    ctx.fillStyle = 'rgba(235,245,255,.75)';
    for (var i = 0; i < 90; i++) {
      var x = (i * 137.7) % W, y = (i * 91.3) % (H * 0.55);
      ctx.globalAlpha = 0.2 + ((i * 7) % 10) / 14;
      ctx.beginPath();
      ctx.arc(x, y, (i % 3 === 0) ? 1.8 : 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 44px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText('给 ' + t.hostName + ' 的圣诞树', W / 2, 96);
    ctx.fillStyle = 'rgba(200,222,245,.85)';
    ctx.font = '400 24px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText('已经有 ' + t.messages.length + ' 颗祝福挂在这棵树上', W / 2, 140);

    var scene = App.buildScene({ lit: t.lit, pixel: state.pixel });
    // 卡片是离屏 SVG，拿不到页面 CSS：把灯泡的 --c 变量直接写成 fill，否则会变成黑点
    scene = scene.replace(/style="--c:([^;"]+);[^"]*"/g, 'fill="$1"');
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 580" width="' + W + '" height="' + H + '">' + scene + '</svg>';

    var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var img = new Image();
    img.onload = function () {
      var scale = Math.min(W / 420, (H * 0.66) / 580);
      var dw = 420 * scale, dh = 580 * scale;
      ctx.drawImage(img, (W - dw) / 2, 190, dw, dh);
      URL.revokeObjectURL(url);

      // 场景底部淡出，避免出现一条硬边
      var fade = ctx.createLinearGradient(0, 190 + dh - 96, 0, 190 + dh + 6);
      fade.addColorStop(0, 'rgba(5,14,26,0)');
      fade.addColorStop(1, 'rgba(5,14,26,1)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 190 + dh - 96, W, 104);

      // 二维码
      var qr = root.QRX.build(shareURL());
      var n = qr.size, cell = 6, quiet = 3, box = (n + quiet * 2) * cell;
      var qx = W - box - 48, qy = H - box - 48;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(qx, qy, box, box);
      ctx.fillStyle = '#0b1a2b';
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          if (qr.modules[r][c]) ctx.fillRect(qx + (c + quiet) * cell, qy + (r + quiet) * cell, cell, cell);
        }
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(220,236,252,.92)';
      ctx.font = '700 26px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText('扫码来挂一颗圣诞球', 48, H - 120);
      ctx.fillStyle = 'rgba(160,186,212,.8)';
      ctx.font = '400 20px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText('扫码或打开链接，写下你的祝福', 48, H - 82);

      canvas.toBlob(function (b) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = '给' + t.hostName + '的圣诞树.png';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
        toast('分享卡片已保存');
      }, 'image/png');
    };
    img.onerror = function () { toast('卡片生成失败，换个方式分享吧'); };
    img.src = url;
  }

  /* ==================== 树主后台 ==================== */
  var adminData = null;
  var adminFilter = 'all';
  var adminQuery = '';

  function openAdmin() {
    if (!state.isHost || !state.adminKey) return;
    $('#adminList').innerHTML = '<div class="empty">正在加载…</div>';
    $('#adminStats').innerHTML = '';
    openModal('adminModal');
    Store.adminGet(state.tree.id, state.adminKey).then(function (d) {
      adminData = d;
      var lockBtn = !d.revealed;
      $('#adminCopy').disabled = lockBtn;
      $('#adminCsv').disabled = lockBtn;
      $('#adminCopy').title = lockBtn ? '12 月 25 日 00:00 揭晓后可复制' : '';
      $('#adminCsv').title = lockBtn ? '12 月 25 日 00:00 揭晓后可导出' : '';
      $('#adminModal').querySelector('.modal-head p').textContent = d.revealed
        ? '只有树主链接能打开这里 · 点「定位」可以看它在树上哪一颗'
        : '只有树主链接能打开这里 · 留言正文将在 12 月 25 日 00:00 揭晓，现在只能看到谁来了、写了多少字';
      renderAdmin();
    }).catch(function (e) {
      $('#adminList').innerHTML = '<div class="empty">加载失败：' + esc(e.message) + '</div>';
    });
  }

  function renderAdmin() {
    if (!adminData) return;
    var msgs = adminData.messages.slice().sort(function (a, b) { return a.slot - b.slot; });

    var counts = {};
    msgs.forEach(function (m) { counts[m.identity] = (counts[m.identity] || 0) + 1; });
    var stats = '<div class="stat"><div class="n">' + msgs.length + '</div><div class="k">总留言</div></div>';
    if (!adminData.revealed) {
      stats += '<div class="stat"><div class="n" style="color:#ffcf6b">🔒</div><div class="k">未揭晓</div></div>';
    }
    App.IDENTITIES.forEach(function (it) {
      stats += '<div class="stat"><div class="n" style="color:' + it.color + '">' + (counts[it.key] || 0) + '</div><div class="k">' + it.label + '</div></div>';
    });
    $('#adminStats').innerHTML = stats;

    var list = msgs.filter(function (m) {
      if (adminFilter !== 'all' && m.identity !== adminFilter) return false;
      if (!adminQuery) return true;
      var q = adminQuery.toLowerCase();
      return (m.name || '').toLowerCase().indexOf(q) >= 0 || (m.text || '').toLowerCase().indexOf(q) >= 0;
    });

    if (!list.length) {
      $('#adminList').innerHTML = '<div class="empty">还没有符合条件的留言</div>';
      return;
    }

    $('#adminList').innerHTML = list.map(function (m) {
      var idt = App.identityOf(m.identity);
      return '<div class="admin-item" data-id="' + m.id + '">' +
        '<div class="av">' + App.avatarSVG(m.avatar, state.pixel) + '</div>' +
        '<div class="main">' +
        '<div class="row1"><span class="nm">' + esc(m.name) + '</span>' +
        '<span class="badge" style="--c:' + idt.color + '">' + idt.label + '</span></div>' +
        '<p class="tx">' + (m.locked
          ? '<span class="lock-tx">🔒 已封存 · 写了 ' + (m.chars || 0) + ' 个字</span>'
          : esc(m.text || '')) + '</p>' +
        '<div class="r2"><span>第 ' + (m.slot + 1) + ' 颗球</span>' +
        (m.loc ? '<span>📍 ' + esc(m.loc) + '</span>' : '') +
        (m.ip ? '<span class="mono">' + esc(m.ip) + '</span>' : '') +
        '<span>' + fmtTime(m.createdAt) + '</span></div>' +
        '</div>' +
        '<div class="acts">' +
        '<button class="icon-mini" data-locate="' + m.id + '" title="在树上定位">◉</button>' +
        '<button class="icon-mini" data-del="' + m.id + '" title="删除这颗球">✕</button>' +
        '</div></div>';
    }).join('');

    $$('#adminList [data-locate]').forEach(function (b) {
      b.addEventListener('click', function () { locateBall(b.dataset.locate); });
    });
    $$('#adminList [data-del]').forEach(function (b) {
      b.addEventListener('click', function () { delMsg(b.dataset.del); });
    });
  }

  function locateBall(id) {
    closeModal('adminModal');
    var el = $('.ball[data-id="' + id + '"]');
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('is-hit');
    burst2El(el);
    setTimeout(function () { el.classList.remove('is-hit'); }, 1600);
  }

  function delMsg(id) {
    if (!confirm('确定删掉这颗圣诞球吗？删了就找不回来了。')) return;
    Store.delMessage(state.tree.id, state.adminKey, id).then(function () {
      adminData.messages = adminData.messages.filter(function (m) { return m.id !== id; });
      state.tree.messages = state.tree.messages.filter(function (m) { return m.id !== id; });
      var el = $('.ball[data-id="' + id + '"]');
      if (el) {
        el.style.transition = 'transform .35s, opacity .35s';
        el.style.transform = 'translate(-50%,-50%) scale(0)';
        el.style.opacity = '0';
        setTimeout(function () { el.remove(); }, 360);
      }
      $('#treeCount').textContent = state.tree.messages.length;
      renderAdmin();
      toast('已删除');
    }).catch(function (e) { toast(e.message || '删除失败'); });
  }

  function adminCopyAll() {
    if (!adminData) return;
    if (!adminData.revealed) { toast('留言还没揭晓，12 月 25 日 00:00 之后再来复制'); return; }
    var lines = adminData.messages.slice().sort(function (a, b) { return a.slot - b.slot; }).map(function (m) {
      return '【' + App.identityOf(m.identity).label + '】' + m.name + '：' + m.text + '（' + fmtTime(m.createdAt) + '）';
    });
    copyText(lines.join('\n')).then(function () { toast('已复制全部留言'); });
  }

  function adminCSV() {
    if (!adminData) return;
    if (!adminData.revealed) { toast('留言还没揭晓，12 月 25 日 00:00 之后再来导出'); return; }
    var rows = [['序号', '名字', '身份', '留言', '挂上时间', '位置编号']];
    adminData.messages.slice().sort(function (a, b) { return a.slot - b.slot; }).forEach(function (m, i) {
      rows.push([i + 1, m.name, App.identityOf(m.identity).label, m.text, fmtTime(m.createdAt), m.slot + 1]);
    });
    var csv = '\ufeff' + rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (state.tree.hostName || '圣诞树') + '-留言.csv';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
  }

  /* ==================== 粒子 ==================== */
  var fx = { cv: null, ctx: null, parts: [] };

  function initFx() {
    fx.cv = $('#fx');
    fx.ctx = fx.cv.getContext('2d');
    resizeFx();
    root.addEventListener('resize', resizeFx);
    requestAnimationFrame(fxLoop);
  }
  function resizeFx() {
    var dpr = Math.min(2, root.devicePixelRatio || 1);
    fx.cv.width = innerWidth * dpr;
    fx.cv.height = innerHeight * dpr;
    fx.cv.style.width = innerWidth + 'px';
    fx.cv.style.height = innerHeight + 'px';
    fx.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function burst(x, y, n) {
    n = n || 22;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 1.2 + Math.random() * 3.4;
      fx.parts.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
        life: 1, size: 1.6 + Math.random() * 2.6,
        c: ['#ffd35c', '#ffffff', '#ff8f7a', '#8cf2b4'][i % 4]
      });
    }
  }
  function burst2El(el) {
    var r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, 26);
  }
  function fxLoop() {
    var ctx = fx.ctx;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (var i = fx.parts.length - 1; i >= 0; i--) {
      var p = fx.parts[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.vx *= 0.99; p.life -= 0.016;
      if (p.life <= 0) { fx.parts.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.c;
      if (state.pixel) ctx.fillRect(p.x, p.y, p.size * 2, p.size * 2);
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(fxLoop);
  }

  /* ==================== 飘雪 ==================== */
  // 卡通雪花：六角带分叉；像素雪花：7×7 方块拼花
  var PX_PATTERNS = [
    ['1001001', '0001000', '0001000', '1111111', '0001000', '0001000', '1001001'],
    ['0001000', '0101010', '0011100', '1111111', '0011100', '0101010', '0001000'],
    ['0010100', '0001000', '1101011', '0011100', '1101011', '0001000', '0010100']
  ];

  function flakeSpriteArt(seed) {
    var c = document.createElement('canvas');
    c.width = c.height = 72;
    var g = c.getContext('2d');
    g.translate(36, 36);
    g.strokeStyle = '#ffffff';
    g.lineCap = 'round';
    var len = 24 + seed * 3;
    for (var i = 0; i < 6; i++) {
      g.save();
      g.rotate(i * Math.PI / 3);
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len); g.stroke();
      g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(0, -len * 0.52); g.lineTo(-len * 0.3, -len * 0.76); g.stroke();
      g.beginPath(); g.moveTo(0, -len * 0.52); g.lineTo(len * 0.3, -len * 0.76); g.stroke();
      g.beginPath(); g.moveTo(0, -len * 0.78); g.lineTo(-len * 0.18, -len * 0.94); g.stroke();
      g.beginPath(); g.moveTo(0, -len * 0.78); g.lineTo(len * 0.18, -len * 0.94); g.stroke();
      g.restore();
    }
    g.beginPath(); g.arc(0, 0, 2.6, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
    return c;
  }

  function flakeSpritePx(pat, block) {
    var n = pat.length;
    var c = document.createElement('canvas');
    c.width = c.height = n * block;
    var g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        if (pat[y].charAt(x) === '1') g.fillRect(x * block, y * block, block, block);
      }
    }
    return c;
  }

  function initSnow() {
    var cv = $('#snow'), ctx = cv.getContext('2d');
    var flakes = [], W = 0, H = 0, dpr = Math.min(2, root.devicePixelRatio || 1);
    var artSpr = [flakeSpriteArt(0), flakeSpriteArt(1), flakeSpriteArt(2)];
    var pxSpr = [flakeSpritePx(PX_PATTERNS[0], 2), flakeSpritePx(PX_PATTERNS[1], 2), flakeSpritePx(PX_PATTERNS[2], 2)];

    function resize() {
      W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var target = Math.min(120, Math.round(W / 10));
      while (flakes.length < target) flakes.push(newFlake(true));
      while (flakes.length > target) flakes.pop();
    }
    function newFlake(rand) {
      var big = Math.random() < 0.34;
      return {
        x: Math.random() * W,
        y: rand ? Math.random() * H : -20,
        sz: big ? 15 + Math.random() * 9 : 7 + Math.random() * 5,
        vy: 0.22 + Math.random() * 0.75,
        vx: -0.3 + Math.random() * 0.6,
        rot: Math.random() * Math.PI * 2,
        vr: (-0.01 + Math.random() * 0.02),
        ph: Math.random() * Math.PI * 2,
        sp: 0.006 + Math.random() * 0.014,
        a: 0.45 + Math.random() * 0.5,
        k: Math.floor(Math.random() * 3)
      };
    }
    function loop() {
      ctx.clearRect(0, 0, W, H);
      var px = state.pixel;
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.ph += f.sp;
        f.x += f.vx + Math.sin(f.ph) * 0.4;
        f.y += f.vy;
        if (f.y > H + 24 || f.x < -30 || f.x > W + 30) { flakes[i] = newFlake(false); continue; }

        if (px) {
          // 像素雪花：贴齐 3px 网格，不旋转，纯方块
          var spr = pxSpr[f.k];
          var w = Math.round(f.sz / 3) * 3;
          var h = w;
          ctx.globalAlpha = f.a;
          ctx.drawImage(spr, Math.round(f.x / 3) * 3, Math.round(f.y / 3) * 3, w, h);
        } else {
          ctx.globalAlpha = f.a;
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.rot);
          f.rot += f.vr;
          ctx.drawImage(artSpr[f.k], -f.sz / 2, -f.sz / 2, f.sz, f.sz);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(loop);
    }
    resize();
    root.addEventListener('resize', resize);
    requestAnimationFrame(loop);
  }

  /* ==================== 画风切换 ==================== */
  function setStyle(pixel, silent) {
    state.pixel = !!pixel;
    document.documentElement.dataset.style = state.pixel ? 'pixel' : 'cartoon';
    $('#styleIco').textContent = state.pixel ? '🕹️' : '🎨';
    $('#styleText').textContent = state.pixel ? '像素画风' : '卡通画风';
    try { localStorage.setItem('xmas_style', state.pixel ? 'pixel' : 'cartoon'); } catch (e) { }

    refreshPickers();
    if (state.tree) {
      $("#treeTitle").textContent = '给 ' + state.tree.hostName + ' 的圣诞树';
      mountScene($('#treeHolder'), { lit: state.tree.lit });
      $('#treeStarAvatar').innerHTML = App.avatarSVG(state.tree.hostAvatar, state.pixel);
      renderBalls(state.tree);
    } else {
      renderCreatePreview();
    }
    if ($('#adminModal').classList.contains('is-open')) renderAdmin();
    if ($('#viewList').classList.contains('is-active') && listData) renderList();
    if (!silent) toast(state.pixel ? '像素模式 · 复古 8 位' : '卡通模式 · 手绘感');
  }

  /* ==================== 路由 ==================== */
  function route() {
    var r = parseHash();
    if (listTimer) { clearInterval(listTimer); listTimer = null; }
    listQuery = '';
    var ls = $('#listSearch'); if (ls) ls.value = '';
    window.scrollTo(0, 0);
    if (r.name === 'list') {
      loadList(r.id, r.key);
    } else if (r.name === 'tree') {
      loadTree(r.id, r.key);
    } else {
      state.tree = null;
      state.isHost = false;
      state.adminKey = null;
      $('#adminBtn').classList.add('hidden');
      $('#shareTopBtn').classList.add('hidden');
      document.title = 'Frank\'s Christmas Tree · 造一棵属于你的树';
      showView('create');
      renderCreatePreview();
      stopPolling();
    }
  }

  function loadTree(id, key) {
    showView('tree');
    Store.getTree(id, key).then(function (tree) {
      state.adminKey = key || null;
      state.isHost = !!tree.isHost;
      state.welcomeShown = false;
      renderTree(tree);
      $('#adminBtn').classList.toggle('hidden', !state.isHost);
      $('#shareTopBtn').classList.remove('hidden');
      applyRevealUI(tree);
      var isNewHost = false;
      try {
        isNewHost = sessionStorage.getItem('xmas_newHost') === '1';
        if (isNewHost) sessionStorage.removeItem('xmas_newHost');
      } catch (e) { }
      if (state.isHost && isNewHost) {
        toast('树已经种好：这个网址就是树主链接，先收藏或复制保存好', 6000);
      }
      $('#demoBanner').classList.toggle('hidden', !state.demo);
      startPolling();

      // 欢迎层
      var seenKey = 'xmas_seen_' + id;
      var seen = false;
      try { seen = sessionStorage.getItem(seenKey) === '1'; } catch (e) { }
      if (!state.isHost && !seen) {
        $('#welcomeAvatar').innerHTML = App.avatarSVG(tree.hostAvatar, state.pixel);
        $('#welcomeTitle').textContent = tree.hostName + ' 邀请你挂一颗圣诞球';
        $('#welcomeSub').textContent = tree.messages.length
          ? '树上已经有 ' + tree.messages.length + ' 颗祝福了' : '这棵树还在等第一个祝福';
        openModal('welcomeModal');
        try { sessionStorage.setItem(seenKey, '1'); } catch (e) { }
      }
    }).catch(function () {
      $('#errorText').textContent = '这棵树可能已经被删除，或者链接里的编号不对。';
      showView('error');
    });
  }

  /* ==================== 独立页面：全部留言 ==================== */
  var listData = null;
  var listQuery = '';
  var listTimer = null;

  function loadList(id, key) {
    stopPolling();
    if (listTimer) { clearInterval(listTimer); listTimer = null; }
    if (!key) {
      $('#errorText').textContent = '这个页面只有树主链接才能打开。';
      showView('error');
      return;
    }
    showView('list');
    $('#adminBtn').classList.add('hidden');
    $('#shareTopBtn').classList.add('hidden');
    state.adminKey = key;
    state.isHost = true;
    $('#listBack').setAttribute('href', '#/t/' + id + '/a/' + key);
    $('#listGrid').innerHTML = '<div class="empty">正在读取留言…</div>';

    Promise.all([Store.getTree(id, key), Store.adminGet(id, key)])
      .then(function (res) {
        var tree = res[0], data = res[1];
        if (!tree || !tree.isHost) throw new Error('noauth');
        state.tree = tree;
        listData = data;
        $('#listTitle').textContent = tree.hostName + ' 的圣诞树 · 全部留言';
        document.title = '全部留言 · ' + tree.hostName + ' 的圣诞树';
        renderList();
        if (listTimer) clearInterval(listTimer);
        listTimer = setInterval(function () {
          if (document.hidden) return;
          Store.adminGet(id, key).then(function (d) {
            if (!d) return;
            if (d.messages.length !== (listData.messages || []).length || !!d.revealed !== !!listData.revealed) {
              listData = d;
              renderList();
            }
          }).catch(function () { });
        }, 8000);
      })
      .catch(function () {
        $('#errorText').textContent = '这个页面只有树主链接才能打开，或者这棵树已经不在了。';
        showView('error');
      });
  }

  function renderList() {
    if (!listData || !state.tree) return;
    var open = !!listData.revealed;
    var msgs = (listData.messages || []).slice().sort(function (a, b) { return a.slot - b.slot; });
    var counts = {};
    msgs.forEach(function (m) { counts[m.identity] = (counts[m.identity] || 0) + 1; });

    var stats = '<div class="lst"><b>' + msgs.length + '</b><span>条留言</span></div>';
    stats += open
      ? '<div class="lst ok"><b>已揭晓</b><span>正文都能看了</span></div>'
      : '<div class="lst lock"><b>🔒 已封存</b><span>12 月 25 日 00:00 揭晓</span></div>';
    App.IDENTITIES.forEach(function (it) {
      if (!counts[it.key]) return;
      stats += '<div class="lst"><b style="color:' + it.color + '">' + counts[it.key] + '</b><span>' + it.label + '</span></div>';
    });
    $('#listStats').innerHTML = stats;

    $('#listSub').textContent = open
      ? '这里只有你能打开 · 全部 ' + msgs.length + ' 条留言正文都在下面'
      : '这里只有你能打开 · 12 月 25 日 00:00 前只能看到谁来了、写了多少字';

    $('#listCopy').disabled = !open;
    $('#listCsv').disabled = !open;
    $('#listCopy').title = open ? '' : '12 月 25 日 00:00 揭晓后可复制';
    $('#listCsv').title = open ? '' : '12 月 25 日 00:00 揭晓后可导出';

    var q = listQuery.trim().toLowerCase();
    var shown = msgs.filter(function (m) {
      if (!q) return true;
      return (m.name || '').toLowerCase().indexOf(q) >= 0 || (m.text || '').toLowerCase().indexOf(q) >= 0;
    });

    if (!msgs.length) {
      $('#listGrid').innerHTML = '<div class="empty">还没有人留言，把分享链接发出去吧</div>';
      return;
    }
    if (!shown.length) {
      $('#listGrid').innerHTML = '<div class="empty">没有匹配「' + esc(listQuery) + '」的留言</div>';
      return;
    }

    $('#listGrid').innerHTML = shown.map(function (m) {
      var idt = App.identityOf(m.identity);
      return '<article class="msg-card">' +
        '<header>' +
        '<div class="av">' + App.avatarSVG(m.avatar, state.pixel) + '</div>' +
        '<div class="who"><div class="nm">' + esc(m.name) +
        '<span class="badge" style="--c:' + idt.color + '">' + idt.label + '</span></div>' +
        '<div class="meta">第 ' + (m.slot + 1) + ' 颗球 · ' + fmtTime(m.createdAt) + '</div></div>' +
        '<div class="cc">' + (m.chars || 0) + ' 字</div>' +
        '</header>' +
        '<p class="body">' + (m.locked
          ? '<span class="lock-tx">🔒 已封存 · 写了 ' + (m.chars || 0) + ' 个字，12 月 25 日 00:00 揭晓</span>'
          : esc(m.text || '')) + '</p>' +
        '<footer>' +
        (m.loc ? '<span>📍 ' + esc(m.loc) + '</span>' : '') +
        (m.ip ? '<span class="mono">' + esc(m.ip) + '</span>' : '') +
        '<button class="mini-btn tiny" data-mcopy="' + m.id + '"' + (open ? '' : ' disabled') + '>复制这条</button>' +
        '</footer>' +
        '</article>';
    }).join('');

    $$('#listGrid [data-mcopy]').forEach(function (b) {
      b.addEventListener('click', function () {
        var mm = (listData.messages || []).filter(function (x) { return x.id === b.dataset.mcopy; })[0];
        if (!mm) return;
        copyText('【' + App.identityOf(mm.identity).label + '】' + mm.name + '：' + (mm.text || '')).then(function () {
          toast('已复制');
        });
      });
    });
  }

  function startPolling() {
    stopPolling();
    if (!Store.api) return;
    state.pollTimer = setInterval(function () {
      if (document.hidden || !state.tree) return;
      Store.getTree(state.tree.id, state.adminKey).then(function (t) {
        if (!t || !state.tree) return;
        if (t.messages.length !== state.tree.messages.length || !!t.revealed !== !!state.tree.revealed) {
          var added = t.messages.filter(function (m) {
            return !state.tree.messages.some(function (x) { return x.id === m.id; });
          });
          state.tree.messages = t.messages;
          state.tree.lit = t.lit;
          state.tree.revealed = t.revealed;
          renderBalls(state.tree);
          applyRevealUI(state.tree);
          $('#treeCount').textContent = t.messages.length;
          $('#treeHolder').classList.toggle('lit', t.lit);
          updateLightBtn();
          if (added.length) toast('有人挂上了一颗新球');
        } else if (t.lit !== state.tree.lit) {
          state.tree.lit = t.lit;
          $('#treeHolder').classList.toggle('lit', t.lit);
          updateLightBtn();
        }
      }).catch(function () { });
    }, 6000);
  }
  function stopPolling() {
    if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
  }

  /* ==================== 绑定 ==================== */
  function bind() {
    $('#styleToggle').addEventListener('click', function () { setStyle(!state.pixel); });
    $('#hostName').addEventListener('input', function () {
      $('#createTitle').textContent = this.value.trim() ? '给 ' + this.value.trim() + ' 的圣诞树' : '你的圣诞树';
    });
    $('#hostName').addEventListener('keydown', function (e) { if (e.key === 'Enter') onCreate(); });
    $('#createBtn').addEventListener('click', onCreate);

    $('#msgText').addEventListener('input', function () {
      $('#charCount').textContent = this.value.length;
    });
    $('#msgText').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onSend();
    });
    $('#diceBtn').addEventListener('click', function () {
      $('#msgText').value = BLESSINGS[Math.floor(Math.random() * BLESSINGS.length)];
      $('#charCount').textContent = $('#msgText').value.length;
    });
    $('#sendBtn').addEventListener('click', onSend);

    $('#lightBtn').addEventListener('click', onLight);
    $('#shareBtn').addEventListener('click', openShare);
    $('#shareTopBtn').addEventListener('click', openShare);
    $('#adminBtn').addEventListener('click', function () {
      if (!state.tree || !state.adminKey) return;
      location.hash = '#/t/' + state.tree.id + '/a/' + state.adminKey + '/list';
    });
    $('#hostOpenList').addEventListener('click', function () {
      if (!state.tree || !state.adminKey) return;
      location.hash = '#/t/' + state.tree.id + '/a/' + state.adminKey + '/list';
    });
    $('#listSearch').addEventListener('input', function () {
      listQuery = this.value;
      renderList();
    });
    $('#listCopy').addEventListener('click', function () {
      if (!listData || !listData.revealed) { toast('留言还没揭晓，12 月 25 日 00:00 之后再来复制'); return; }
      var lines = listData.messages.slice().sort(function (a, b) { return a.slot - b.slot; }).map(function (m) {
        return '【' + App.identityOf(m.identity).label + '】' + m.name + '：' + m.text + '（' + fmtTime(m.createdAt) + '）';
      });
      copyText(lines.join('\n')).then(function () { toast('已复制全部留言'); });
    });
    $('#listCsv').addEventListener('click', function () {
      if (!listData || !listData.revealed) { toast('留言还没揭晓，12 月 25 日 00:00 之后再来导出'); return; }
      var rows = [['序号', '名字', '身份', '留言', '挂上时间', '位置编号']];
      listData.messages.slice().sort(function (a, b) { return a.slot - b.slot; }).forEach(function (m, i) {
        rows.push([i + 1, m.name, App.identityOf(m.identity).label, m.text, fmtTime(m.createdAt), m.slot + 1]);
      });
      var csv = rows.map(function (r) {
        return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(',');
      }).join('\r\n');
      var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (state.tree ? state.tree.hostName : 'tree') + '-留言.csv';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    });
    $('#hostShareBtn').addEventListener('click', openShare);
    $('#welcomeGo').addEventListener('click', function () {
      closeModal('welcomeModal');
      $('#msgPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
      Sound.ensure();
    });

    $('#makeCardBtn').addEventListener('click', makeShareCard);
    $('#copyAllBtn').addEventListener('click', function () {
      var txt = '我在 ' + location.host + ' 给你留了一颗圣诞球，快来看看：' + shareURL();
      copyText(txt).then(function () { toast('邀请文案已复制'); });
    });

    $('#adminSearch').addEventListener('input', function () {
      adminQuery = this.value.trim();
      renderAdmin();
    });
    $('#adminFilterAll').addEventListener('click', function () {
      var keys = ['all'].concat(App.IDENTITIES.map(function (i) { return i.key; }));
      var idx = keys.indexOf(adminFilter);
      adminFilter = keys[(idx + 1) % keys.length];
      this.textContent = adminFilter === 'all' ? '全部' : App.identityOf(adminFilter).label;
      renderAdmin();
    });
    $('#adminCopy').addEventListener('click', adminCopyAll);
    $('#adminCsv').addEventListener('click', adminCSV);

    $('#musicBtn').addEventListener('click', function () {
      if (state.musicOn) {
        stopMusic();
        this.classList.remove('is-on');
        toast('背景音乐已关');
      } else {
        state.musicOn = true;
        startMusic();
        this.classList.add('is-on');
        toast('背景音乐：铃儿响叮当');
      }
    });
    $('#soundBtn').addEventListener('click', function () {
      state.soundOn = !state.soundOn;
      this.classList.toggle('is-on', state.soundOn);
      toast(state.soundOn ? '音效已开' : '音效已静音');
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        $$('.modal.is-open').forEach(function (m) { closeModal(m.id); });
      }
    });
    root.addEventListener('hashchange', route);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && state.musicOn) {
        if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
      } else if (!document.hidden && state.musicOn) {
        playMusicOnce();
      }
    });
  }

  /* ==================== 启动 ==================== */
  function boot() {
    try {
      var saved = localStorage.getItem('xmas_style');
      if (saved === 'pixel') state.pixel = true;
    } catch (e) { }
    document.documentElement.dataset.style = state.pixel ? 'pixel' : 'cartoon';
    $('#styleIco').textContent = state.pixel ? '🕹️' : '🎨';
    $('#styleText').textContent = state.pixel ? '像素画风' : '卡通画风';

    state.pickedCreate = null;
    state.pickedMsg = App.AVATARS[Math.floor(Math.random() * App.AVATARS.length)].id;

    bind();
    refreshPickers();
    buildIdentityRow();
    initSnow();
    initFx();

    Store.detect().then(function () {
      state.demo = !Store.api;
      $('#bootNote').remove();
      renderCreatePreview();
      route();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

})(window);