/* ===================================================================
   圣诞留言树 · 角色与场景绘制
   =================================================================== */
(function (root) {
  'use strict';

  var App = root.App = root.App || {};

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  App.$ = $; App.$$ = $$;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  App.esc = esc;

  /* ==================== 身份 ==================== */
  App.IDENTITIES = [
    { key: 'friend', label: '朋友', color: '#c9d6e3' },
    { key: 'close', label: '很好的朋友', color: '#5aa9ff' },
    { key: 'bestie', label: '死党', color: '#ffcc4d' },
    { key: 'bro', label: '兄弟', color: '#4fd18b' },
    { key: 'lover', label: '对象', color: '#ff6f8b' }
  ];
  App.identityOf = function (key) {
    for (var i = 0; i < App.IDENTITIES.length; i++) if (App.IDENTITIES[i].key === key) return App.IDENTITIES[i];
    return App.IDENTITIES[0];
  };

  /* ==================== 头像（组合式） ==================== */
  // shape: round / ginger / star / bell / gift
  var CATALOG = [
    { id: 'santa', name: '圣诞老人', bg: '#fbe3e3', fur: '#ffd9bd', ear: 'none', hat: 'santa', hatC: '#e8483f', acc: 'beard' },
    { id: 'mrsanta', name: '圣诞奶奶', bg: '#f7e6ee', fur: '#ffd9bd', ear: 'none', hat: 'santa', hatC: '#e8483f', acc: 'glasses' },
    { id: 'rudolph', name: '驯鹿', bg: '#f0e2d2', fur: '#b58456', ear: 'deer', hat: 'none', acc: 'antler', nose: '#e8483f' },
    { id: 'snowman', name: '雪人', bg: '#e3f1ff', fur: '#f2f8ff', ear: 'none', hat: 'beanie', hatC: '#2f7fd0', acc: 'carrot', nose: '#ef8b3c' },
    { id: 'penguin', name: '企鹅', bg: '#e0ebf7', fur: '#2b3b52', ear: 'none', hat: 'beanie', hatC: '#e8483f', acc: 'belly' },
    { id: 'polar', name: '北极熊', bg: '#e6f2ff', fur: '#f5faff', ear: 'bear', hat: 'beanie', hatC: '#7b4bd1' },
    { id: 'ginger', name: '姜饼人', bg: '#faeada', fur: '#cf8a4d', ear: 'none', hat: 'none', acc: 'buttons', shape: 'ginger' },
    { id: 'elf', name: '小精灵', bg: '#e2f5e9', fur: '#ffd9bd', ear: 'elf', hat: 'elf', hatC: '#35a05f', acc: 'bell' },
    { id: 'angel', name: '小天使', bg: '#eef0ff', fur: '#ffe8d2', ear: 'none', hat: 'halo', acc: 'wings' },
    { id: 'catSanta', name: '圣诞猫', bg: '#ecebf2', fur: '#9a9dab', ear: 'cat', hat: 'santa', hatC: '#e8483f' },
    { id: 'catOrange', name: '橘猫', bg: '#fdeedd', fur: '#f0a04b', ear: 'cat', hat: 'beanie', hatC: '#2f7fd0' },
    { id: 'corgi', name: '柯基', bg: '#fdeedd', fur: '#f0a04b', ear: 'dog', hat: 'none', acc: 'belly' },
    { id: 'shiba', name: '柴犬', bg: '#f9ecdd', fur: '#e8b172', ear: 'dog', hat: 'beanie', hatC: '#35a05f' },
    { id: 'fox', name: '小狐狸', bg: '#fdeada', fur: '#ef8b3c', ear: 'fox', hat: 'none', acc: 'belly' },
    { id: 'rabbit', name: '兔子', bg: '#f0f2f8', fur: '#f8f8fc', ear: 'rabbit', hat: 'beanie', hatC: '#e8483f' },
    { id: 'bear', name: '小熊', bg: '#f2e7db', fur: '#a97247', ear: 'bear', hat: 'beanie', hatC: '#35a05f' },
    { id: 'panda', name: '熊猫', bg: '#eef2f7', fur: '#f5f7fa', ear: 'bear', hat: 'none', acc: 'panda' },
    { id: 'owl', name: '猫头鹰', bg: '#ece5f5', fur: '#8e6fb0', ear: 'owl', hat: 'none', acc: 'owleyes' },
    { id: 'sheep', name: '小羊', bg: '#fbf6ec', fur: '#f6f0e6', ear: 'sheep', hat: 'none', acc: 'wool' },
    { id: 'fawn', name: '小花鹿', bg: '#f7ecdf', fur: '#d7a06a', ear: 'deer', hat: 'none', acc: 'spots' },
    { id: 'mouse', name: '小老鼠', bg: '#e9edf4', fur: '#aab4c4', ear: 'mouse', hat: 'beanie', hatC: '#7b4bd1' },
    { id: 'squirrel', name: '小松鼠', bg: '#f6e8da', fur: '#c07a3e', ear: 'squirrel', hat: 'none', acc: 'belly' },
    { id: 'pig', name: '小猪', bg: '#fdecf0', fur: '#ffb9c8', ear: 'pig', hat: 'none', acc: 'snout' },
    { id: 'koala', name: '考拉', bg: '#eceff5', fur: '#b9c6d6', ear: 'koala', hat: 'none' },
    { id: 'tiger', name: '小老虎', bg: '#fdeedd', fur: '#f0a04b', ear: 'cat', hat: 'none', acc: 'stripes' },
    { id: 'starspirit', name: '星星精灵', bg: '#fff6d8', fur: '#ffd35c', ear: 'none', hat: 'none', acc: 'none', shape: 'star' },
    { id: 'bellspirit', name: '铃铛精灵', bg: '#fff3d6', fur: '#ffc94d', ear: 'none', hat: 'none', acc: 'none', shape: 'bell' },
    { id: 'giftspirit', name: '礼物精灵', bg: '#ffe6e6', fur: '#e8483f', ear: 'none', hat: 'none', acc: 'none', shape: 'gift' },
    { id: 'nutcracker', name: '胡桃夹子', bg: '#e6eaf5', fur: '#ffd9bd', ear: 'none', hat: 'soldier', hatC: '#2b3b52', acc: 'beard' },
    { id: 'gnome', name: '小矮人', bg: '#f3ebe0', fur: '#ffd9bd', ear: 'none', hat: 'gnome', hatC: '#e8483f', acc: 'beard' },
    { id: 'snowelf', name: '雪精灵', bg: '#e2f4ff', fur: '#dff0ff', ear: 'elf', hat: 'beanie', hatC: '#7bd4ff' },
    { id: 'reindeer2', name: '蓝围巾驯鹿', bg: '#e4edf8', fur: '#9a6b46', ear: 'deer', hat: 'none', acc: 'scarfBlue' },
    { id: 'dogSanta', name: '圣诞狗', bg: '#f8eee2', fur: '#d9b48a', ear: 'dog', hat: 'santa', hatC: '#e8483f' },
    { id: 'bearScarf', name: '红围巾熊', bg: '#f6e6e6', fur: '#8a5a3b', ear: 'bear', hat: 'none', acc: 'scarfRed' },
    { id: 'penguinBlue', name: '蓝帽企鹅', bg: '#e2ecf9', fur: '#2b3b52', ear: 'none', hat: 'beanie', hatC: '#2f7fd0', acc: 'belly' },
    { id: 'catBlack', name: '黑猫', bg: '#e7e9ef', fur: '#4a4f5e', ear: 'cat', hat: 'none', acc: 'yelloweyes' },
    { id: 'catWhite', name: '白猫', bg: '#f2f3f8', fur: '#f8f8fc', ear: 'cat', hat: 'santa', hatC: '#e8483f' },
    { id: 'wolf', name: '灰狼', bg: '#e8ecf2', fur: '#8f98a8', ear: 'fox', hat: 'beanie', hatC: '#2b3b52' },
    { id: 'snowAngel', name: '雪天使', bg: '#e9f4ff', fur: '#ffffff', ear: 'none', hat: 'halo', acc: 'wings' },
    { id: 'elfRed', name: '红外套精灵', bg: '#fbe6e6', fur: '#ffd9bd', ear: 'elf', hat: 'elf', hatC: '#e8483f', acc: 'bell' },
    { id: 'cookiebear', name: '姜饼熊', bg: '#faeada', fur: '#cf8a4d', ear: 'bear', hat: 'none', acc: 'buttons', shape: 'ginger' },
    { id: 'goldstar', name: '金星星', bg: '#fff1cc', fur: '#ffcf4d', ear: 'none', hat: 'none', acc: 'none', shape: 'star' }
  ];

  App.AVATARS = CATALOG;
  App.avatarById = function (id) {
    for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].id === id) return CATALOG[i];
    return CATALOG[0];
  };

  // ---- 绘图原语 ----
  function mk(px) {
    var q = function (v) { return px ? Math.round(v / 2) * 2 : v; };
    return {
      q: q,
      // 圆 / 像素方块
      C: function (cx, cy, r, fill, extra) {
        if (px) {
          var s = Math.max(2, q(r * 2));
          return '<rect x="' + (q(cx) - s / 2) + '" y="' + (q(cy) - s / 2) + '" width="' + s + '" height="' + s + '" fill="' + fill + '" ' + (extra || '') + '/>';
        }
        return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill + '" ' + (extra || '') + '/>';
      },
      E: function (cx, cy, rx, ry, fill, extra) {
        if (px) {
          var w = Math.max(2, q(rx * 2)), hh = Math.max(2, q(ry * 2));
          return '<rect x="' + (q(cx) - w / 2) + '" y="' + (q(cy) - hh / 2) + '" width="' + w + '" height="' + hh + '" fill="' + fill + '" ' + (extra || '') + '/>';
        }
        return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '" ' + (extra || '') + '/>';
      },
      R: function (x, y, w, hh, r, fill, extra) {
        if (px) return '<rect x="' + q(x) + '" y="' + q(y) + '" width="' + Math.max(2, q(w)) + '" height="' + Math.max(2, q(hh)) + '" fill="' + fill + '" ' + (extra || '') + '/>';
        return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + hh + '" rx="' + r + '" fill="' + fill + '" ' + (extra || '') + '/>';
      },
      P: function (d, fill, extra) {
        return '<path d="' + d + '" fill="' + fill + '" ' + (extra || '') + '/>';
      }
    };
  }

  // ---- 各个部件 ----
  function ears(g, c) {
    var fur = c.fur, fur2 = c.fur2 || shade(c.fur, -18);
    switch (c.ear) {
      case 'cat':
        return g.P('M17 26 L20 12 L30 22 Z', fur) + g.P('M47 26 L44 12 L34 22 Z', fur) +
          g.P('M19.5 24 L21 16 L26.5 22 Z', '#ffc3c9') + g.P('M44.5 24 L43 16 L37.5 22 Z', '#ffc3c9');
      case 'dog':
        return g.E(14, 34, 7, 12, fur2) + g.E(50, 34, 7, 12, fur2);
      case 'deer':
        return g.E(15, 26, 6.5, 5, fur2) + g.E(49, 26, 6.5, 5, fur2);
      case 'bear':
        return g.C(15.5, 23, 7.5, fur2) + g.C(48.5, 23, 7.5, fur2) +
          g.C(15.5, 23, 4, shade(fur2, 12)) + g.C(48.5, 23, 4, shade(fur2, 12));
      case 'rabbit':
        return g.E(23, 12, 6, 13, fur2) + g.E(41, 12, 6, 13, fur2) +
          g.E(23, 13, 3.4, 9, '#ffc9d2') + g.E(41, 13, 3.4, 9, '#ffc9d2');
      case 'sheep':
        return g.C(16, 24, 7, '#fdfbf6') + g.C(24, 18, 6, '#fdfbf6') + g.C(40, 18, 6, '#fdfbf6') + g.C(48, 24, 7, '#fdfbf6');
      case 'mouse':
        return g.C(13, 22, 9, fur2) + g.C(51, 22, 9, fur2) + g.C(13, 22, 5.5, '#ffc0cb') + g.C(51, 22, 5.5, '#ffc0cb');
      case 'owl':
        return g.P('M16 26 L18 14 L27 20 Z', fur2) + g.P('M48 26 L46 14 L37 20 Z', fur2);
      case 'pig':
        return g.P('M17 24 L19 13 L28 21 Z', fur2) + g.P('M47 24 L45 13 L36 21 Z', fur2);
      case 'koala':
        return g.C(13, 24, 10, fur2) + g.C(51, 24, 10, fur2) +
          g.C(13, 24, 6, '#e8eef6') + g.C(51, 24, 6, '#e8eef6');
      case 'fox':
        return g.P('M16 26 L17 10 L29 21 Z', fur) + g.P('M48 26 L47 10 L35 21 Z', fur) +
          g.P('M19 23 L19.5 14 L25.5 20 Z', fur2) + g.P('M45 23 L44.5 14 L38.5 20 Z', fur2);
      case 'squirrel':
        return g.P('M15 26 L17 13 L27 22 Z', fur) + g.P('M49 26 L47 13 L37 22 Z', fur);
      case 'elf':
        return g.P('M18 26 L10 16 L22 22 Z', fur) + g.P('M46 26 L54 16 L42 22 Z', fur);
      default:
        return '';
    }
  }

  function hats(g, c, px) {
    var hc = c.hatC || '#e8483f';
    switch (c.hat) {
      case 'santa': {
        var s = g.P('M20 20 Q30 2 48 14 Q52 17 50 21 Q36 10 24 22 Z', hc);
        s += g.R(14, 17, 37, 9, 4.5, '#fdfdfd');
        s += g.C(52, 12, 6, '#fdfdfd');
        if (px) s += g.R(14, 17, 37, 3, 0, shade(hc, 22));
        return s;
      }
      case 'beanie':
        return g.P('M15 22 A17 17 0 0 1 49 22 Z', hc) +
          g.R(14, 19, 36, 8, 4, shade(hc, -14)) +
          g.C(32, 6, 5, '#fdfdfd');
      case 'elf':
        return g.P('M16 22 Q22 -2 52 12 Q40 18 34 24 Z', hc) +
          g.R(14, 17, 36, 8, 4, shade(hc, 20)) +
          g.C(52, 10, 4.5, '#ffd35c');
      case 'halo':
        return '<ellipse cx="32" cy="8" rx="13" ry="4.2" fill="none" stroke="#ffd35c" stroke-width="' + (px ? 4 : 3) + '" opacity=".95"/>';
      case 'soldier':
        return g.R(18, 2, 28, 20, 3, hc) + g.R(18, 16, 28, 5, 0, '#ffd35c') +
          g.R(30, 2, 4, 15, 0, '#ffd35c') + g.C(32, 2, 4, '#fdfdfd');
      case 'gnome':
        return g.P('M8 22 Q32 -14 56 22 Z', hc);
      case 'crown':
        return g.P('M16 20 L16 8 L24 15 L32 5 L40 15 L48 8 L48 20 Z', '#ffd35c');
      default:
        return '';
    }
  }

  function face(g, c, px) {
    var out = '';
    var eyeC = c.acc === 'yelloweyes' ? '#ffd35c' : '#2b3242';
    var ex = 24, ey = 34, ex2 = 40;
    var r = 2.6;

    if (c.acc === 'owleyes') {
      out += g.C(24, 32, 8.5, '#f6f2ff') + g.C(40, 32, 8.5, '#f6f2ff');
      out += g.C(24, 32, 5, '#3a2f4d') + g.C(40, 32, 5, '#3a2f4d');
      out += g.C(25.6, 30.4, 1.8, '#fff') + g.C(41.6, 30.4, 1.8, '#fff');
      out += g.P('M32 34 L28.5 39 L35.5 39 Z', '#ffb347');
      return out;
    }
    if (c.acc === 'panda') {
      out += g.E(23, 33, 8, 8.6, '#2b3242') + g.E(41, 33, 8, 8.6, '#2b3242');
      out += g.C(23, 32, 3, '#fff') + g.C(41, 32, 3, '#fff');
      out += g.C(32, 40, 2.6, '#2b3242');
      out += '<path d="M27 45 Q32 49 37 45" fill="none" stroke="#2b3242" stroke-width="2" stroke-linecap="round"/>';
      return out;
    }

    out += g.C(ex, ey, r, eyeC) + g.C(ex2, ey, r, eyeC);
    if (!px) {
      out += g.C(ex - .9, ey - .9, .9, '#fff') + g.C(ex2 - .9, ey - .9, .9, '#fff');
    }
    // 腮红
    out += g.C(18.5, 40, 3.2, '#ff9aa8', 'opacity=".42"') + g.C(45.5, 40, 3.2, '#ff9aa8', 'opacity=".42"');
    // 嘴（部分形象用专属嘴）
    var noMouth = (c.acc === 'carrot' || c.acc === 'belly' || c.acc === 'buttons' || c.acc === 'wool' || c.acc === 'snout');
    if (!noMouth) {
      out += '<path d="M28 42 Q32 46 36 42" fill="none" stroke="#2b3242" stroke-width="2" stroke-linecap="round" opacity=".85"/>';
    }

    if (c.acc === 'snout') {
      out += g.E(32, 41, 7.5, 5.5, '#ff9fb4') + g.C(29.5, 41, 1.4, '#c95d76') + g.C(34.5, 41, 1.4, '#c95d76');
    }
    if (c.acc === 'carrot') {
      out += g.P('M32 37 L38 45 L32 47 Z', '#ef8b3c');
    }
    if (c.acc === 'belly') {
      out += g.E(32, 45, 10, 7, '#ffffff', 'opacity=".94"');
      out += g.P('M32 37 L30 41 L34 41 Z', '#2b3242');
    }
    if (c.acc === 'spots') {
      out += g.C(20, 28, 2.4, '#fff5e2', 'opacity=".9"') + g.C(44, 28, 2.4, '#fff5e2', 'opacity=".9"') + g.C(32, 24, 2, '#fff5e2', 'opacity=".9"');
    }
    if (c.acc === 'stripes') {
      out += g.R(15, 24, 3, 9, 1.5, '#8a5a2b') + g.R(46, 24, 3, 9, 1.5, '#8a5a2b') + g.R(30, 17, 3, 6, 1.5, '#8a5a2b');
    }
    if (c.acc === 'buttons') {
      out += g.C(32, 40, 2, '#8a4b22') + g.C(32, 47, 2, '#8a4b22');
      out += '<path d="M28 41 Q32 44 36 41" fill="none" stroke="#8a4b22" stroke-width="2" stroke-linecap="round"/>';
    }
    if (c.acc === 'wool') {
      out += g.C(26, 43, 3.2, '#fdfbf6') + g.C(38, 43, 3.2, '#fdfbf6') + g.C(32, 44, 3.6, '#fdfbf6');
    }
    return out;
  }

  function backAcc(g, c, px) {
    if (c.acc === 'wings') {
      return g.P('M9 46 Q0 30 13 25 Q15 37 21 41 Z', '#ffffff') +
        g.P('M55 46 Q64 30 51 25 Q49 37 43 41 Z', '#ffffff');
    }
    return '';
  }

  function accessories(g, c, px) {
    var out = '';

    if (c.acc === 'beard' || c.hat === 'gnome') {
      out += g.P('M16 40 Q18 58 32 58 Q46 58 48 40 Q40 46 32 46 Q24 46 16 40 Z', '#fdfdfd');
      out += g.C(32, 33, 3.2, '#f7c9b0');
    }
    if (c.acc === 'antler') {
      out += '<path d="M20 22 Q14 8 8 6 M20 16 Q12 14 10 8" fill="none" stroke="#a8763f" stroke-width="' + (px ? 4 : 3) + '" stroke-linecap="round"/>';
      out += '<path d="M44 22 Q50 8 56 6 M44 16 Q52 14 54 8" fill="none" stroke="#a8763f" stroke-width="' + (px ? 4 : 3) + '" stroke-linecap="round"/>';
      out += g.C(32, 39, 4.6, c.nose || '#e8483f');
    }
    if (c.acc === 'glasses') {
      out += '<circle cx="24" cy="34" r="8" fill="none" stroke="#6b7280" stroke-width="2"/>' +
        '<circle cx="40" cy="34" r="8" fill="none" stroke="#6b7280" stroke-width="2"/>' +
        '<rect x="31" y="33" width="3" height="2" fill="#6b7280"/>';
    }
    if (c.acc === 'bell') {
      out += g.C(32, 55, 3.4, '#ffd35c') + g.C(32, 56.6, 1.4, '#c99a3a');
    }
    if (c.acc === 'scarfBlue' || c.acc === 'scarfRed') {
      var sc = c.acc === 'scarfBlue' ? '#3f7fd6' : '#e8483f';
      out += g.R(15, 48, 34, 8, 4, sc) + g.R(40, 52, 9, 12, 3, shade(sc, -14));
    }
    return out;
  }

  function shade(hex, amt) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    var r = Math.min(255, Math.max(0, (n >> 16) + amt));
    var gg = Math.min(255, Math.max(0, ((n >> 8) & 255) + amt));
    var b = Math.min(255, Math.max(0, (n & 255) + amt));
    return '#' + ((1 << 24) + (r << 16) + (gg << 8) + b).toString(16).slice(1);
  }
  App.shade = shade;

  App.avatarSVG = function (id, pixel) {
    var c = App.avatarById(id);
    var g = mk(pixel);
    var s = '';

    // 背景
    s += '<rect x="0" y="0" width="64" height="64" fill="' + c.bg + '"/>';
    if (!pixel) s += '<circle cx="32" cy="72" r="44" fill="' + shade(c.bg, -16) + '" opacity=".55"/>';

    // 翅膀在最底层
    s += backAcc(g, c, pixel);
    // 耳朵
    s += ears(g, c);

    // 头/身体
    if (c.shape === 'ginger') {
      s += g.E(32, 34, 18, 16, c.fur);
      s += '<ellipse cx="32" cy="34" rx="18" ry="16" fill="none" stroke="' + shade(c.fur, -46) + '" stroke-width="' + (pixel ? 3 : 2) + '"/>';
    } else if (c.shape === 'star') {
      s += g.P('M32 6 L40 26 L60 26 L44 39 L50 58 L32 46 L14 58 L20 39 L4 26 L24 26 Z', c.fur);
      s += g.P('M32 14 L37 28 L52 28 L40 37 L44 50 L32 42 L20 50 L24 37 L12 28 L27 28 Z', 'rgba(255,255,255,.3)');
    } else if (c.shape === 'bell') {
      s += g.P('M32 8 Q50 10 50 34 L54 46 L10 46 L14 34 Q14 10 32 8 Z', c.fur);
      s += g.C(32, 50, 5, shade(c.fur, -50));
    } else if (c.shape === 'gift') {
      s += g.R(10, 22, 44, 32, 4, c.fur);
      s += g.R(28, 22, 8, 32, 0, '#ffd35c');
      s += g.R(10, 34, 44, 8, 0, '#ffd35c');
      s += g.P('M32 22 Q20 10 24 6 Q32 8 32 22 Z', '#ffd35c') + g.P('M32 22 Q44 10 40 6 Q32 8 32 22 Z', '#ffd35c');
    } else {
      s += g.E(32, 36, 18, 17, c.fur);
      if (!pixel) s += '<ellipse cx="24" cy="26" rx="7" ry="5" fill="#fff" opacity=".22"/>';
    }

    // 五官
    if (c.shape === 'gift') {
      s += g.C(24, 30, 2.6, '#2b3242') + g.C(40, 30, 2.6, '#2b3242');
      s += '<path d="M27 40 Q32 45 37 40" fill="none" stroke="#2b3242" stroke-width="2" stroke-linecap="round"/>';
    } else {
      s += face(g, c, pixel);
    }

    // 帽子 + 前景配件
    s += hats(g, c, pixel);
    s += accessories(g, c, pixel);

    return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="' +
      (pixel ? 'crispEdges' : 'geometricPrecision') + '">' + s + '</svg>';
  };
})(window);
