/* ===================================================================
   圣诞留言树 · 树形几何 + 场景绘制
   —— 卡通版：曲线、渐变、雾雪光晕
   —— 像素版：全部按 4 单位网格拼接，模拟 8-bit 像素画
   =================================================================== */
(function (root) {
  'use strict';

  var App = root.App = root.App || {};

  var VB = { w: 420, h: 580 };
  var CX = 210;
  App.TREE_VB = VB;

  /* ==================== 树形：五层枝叶 ==================== */
  var TIERS = [
    { apexY: 50, baseY: 160, halfW: 52 },
    { apexY: 110, baseY: 232, halfW: 86 },
    { apexY: 184, baseY: 306, halfW: 112 },
    { apexY: 256, baseY: 380, halfW: 128 },
    { apexY: 330, baseY: 448, halfW: 142 }
  ];
  App.TIERS = TIERS;

  function halfWidthAt(y) {
    var w = 0;
    for (var i = 0; i < TIERS.length; i++) {
      var t = TIERS[i];
      if (y >= t.apexY && y <= t.baseY) {
        var v = t.halfW * (y - t.apexY) / (t.baseY - t.apexY);
        if (v > w) w = v;
      }
    }
    return w;
  }
  App.halfWidthAt = halfWidthAt;

  /* ==================== 挂球位（全局一致，绝不重叠） ==================== */
  var SLOTS = (function () {
    var out = [], rows = [];
    var rowsY = [158, 192, 226, 260, 294, 328, 362, 398, 432];

    for (var r = 0; r < rowsY.length; r++) {
      var y = rowsY[r];
      var hw = halfWidthAt(y) * 0.74;
      var n = Math.max(1, Math.round(hw / 22));
      if (r > 0 && n < rows[r - 1].n) n = rows[r - 1].n;
      n = Math.min(n, 5);
      rows.push({ y: y, n: n, hw: hw });
    }

    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var n2 = row.n;
      var spread = row.hw * 2;
      var step = n2 > 1 ? spread / (n2 - 1) : 0;
      var startX = CX - (n2 > 1 ? spread / 2 : 0);
      for (var k = 0; k < n2; k++) {
        var x = n2 > 1 ? startX + step * k : CX;
        var jitter = ((i * 7 + k * 13) % 5 - 2) * 1.2;
        x += jitter;
        var y2 = row.y + ((k % 2) ? 2 : -2);
        if (Math.abs(x - CX) > halfWidthAt(y2) * 0.8) continue;
        out.push({ x: Math.round(x * 10) / 10, y: y2, ring: 0 });
      }
    }
    return out;
  })();

  App.slotPosition = function (index) {
    if (index < SLOTS.length) return SLOTS[index];
    var base = SLOTS[index % SLOTS.length];
    var ring = Math.floor(index / SLOTS.length);
    var dx = base.x - CX, dy = base.y - 70;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var push = 15 * ring;
    return {
      x: base.x + dx / len * push,
      y: base.y + dy / len * push,
      ring: ring,
      scale: Math.max(0.58, 1 - ring * 0.1)
    };
  };
  App.SLOT_COUNT = SLOTS.length;

  /* ==================== 工具 ==================== */
  function n1(v) { return Math.round(v * 10) / 10; }

  function quadPoint(x1, y1, cx, cy, x2, y2, t) {
    var mt = 1 - t;
    return {
      x: mt * mt * x1 + 2 * mt * t * cx + t * t * x2,
      y: mt * mt * y1 + 2 * mt * t * cy + t * t * y2
    };
  }

  function sampleProfile(pts, x) {
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      if (x >= a[0] && x <= b[0]) {
        var t = (x - a[0]) / Math.max(1, b[0] - a[0]);
        return a[1] + (b[1] - a[1]) * t;
      }
    }
    return pts[pts.length - 1][1];
  }

  /* 伪随机（xorshift32，保证每次渲染完全一致） */
  function makeRnd(seed) {
    var s = (seed || 20251225) >>> 0;
    if (!s) s = 88172645;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  /* ==================== 装饰挂件（卡通） ==================== */
  var DECO_TYPES = ['candy', 'ginger', 'pinecone', 'holly', 'bell', 'bow', 'snowflake',
    'stocking', 'wreath', 'mistletoe', 'angel', 'candle', 'nutcracker', 'lolli',
    'giftmini', 'star', 'heart', 'drum', 'icicle', 'bauble',
    'acorn', 'berry', 'ribbon', 'sleigh'];

  function decoShape(type) {
    switch (type) {
      case 'candy':
        return '<g transform="rotate(18)"><path d="M0 -12 V4 Q0 9 -4.5 9 Q-8.5 9 -8.5 5" fill="none" stroke="#e8483f" stroke-width="5" stroke-linecap="round"/>' +
          '<path d="M0 -12 V4 Q0 9 -4.5 9 Q-8.5 9 -8.5 5" fill="none" stroke="#fff4f2" stroke-width="5" stroke-linecap="round" stroke-dasharray="1.6 6"/></g>';
      case 'ginger':
        return '<g stroke="#7a4a24" stroke-width="1.4" fill="#d18a48"><path d="M0 -6 V9 M-6 0 H6 M0 3 L-6 8 M0 3 L6 8 M0 9 L-4 15 M0 9 L4 15" stroke="#d18a48" stroke-width="4" stroke-linecap="round"/><circle cy="-7" r="5"/></g>' +
          '<circle cx="-1.6" cy="-8" r="1" fill="#5b3418"/><circle cx="1.6" cy="-8" r="1" fill="#5b3418"/>';
      case 'pinecone':
        return '<ellipse cy="2" rx="6" ry="9" fill="#8a5a34"/><g fill="#ab7448"><circle cy="-4" r="2.4"/><circle cx="-3" cy="0" r="2.4"/><circle cx="3" cy="0" r="2.4"/><circle cy="4" r="2.4"/><circle cx="-3" cy="8" r="2.2"/><circle cx="3" cy="8" r="2.2"/></g>';
      case 'holly':
        return '<g fill="#1f7a4d"><path d="M0 4 Q-12 -2 -9 -10 Q-3 -8 0 4 Z"/><path d="M0 4 Q12 -2 9 -10 Q3 -8 0 4 Z"/></g><circle cx="-2" cy="6" r="3" fill="#e8483f"/><circle cx="3" cy="7" r="2.6" fill="#e8483f"/>';
      case 'bell':
        return '<path d="M-7 6 Q-7 -8 0 -8 Q7 -8 7 6 Z" fill="#ffd35c"/><rect x="-8" y="5" width="16" height="3" rx="1.5" fill="#e0a832"/><circle cy="11" r="2.4" fill="#c99a3a"/>';
      case 'bow':
        return '<g fill="#e8483f"><path d="M0 0 Q-12 -8 -14 0 Q-12 8 0 0 Z"/><path d="M0 0 Q12 -8 14 0 Q12 8 0 0 Z"/></g><circle r="3" fill="#ff7a72"/>';
      case 'snowflake':
        return '<g stroke="#e8f6ff" stroke-width="2" stroke-linecap="round"><path d="M0 -10 V10 M-8.6 -5 L8.6 5 M-8.6 5 L8.6 -5"/><path d="M0 -10 L-3 -6 M0 -10 L3 -6 M0 10 L-3 6 M0 10 L3 6" stroke-width="1.6"/></g>';
      case 'stocking':
        return '<path d="M-4 -10 H6 V4 Q6 11 0 11 Q-6 11 -6 5 Q-6 1 -2 1 H-4 Z" fill="#e8483f"/><rect x="-5" y="-11" width="12" height="5" rx="2" fill="#fdfdfd"/>';
      case 'wreath':
        return '<circle r="9" fill="none" stroke="#1f7a4d" stroke-width="5"/><circle cx="-6" cy="-6" r="2.4" fill="#e8483f"/><circle cx="6" cy="-6" r="2.2" fill="#e8483f"/><circle cx="0" cy="9" r="2" fill="#e8483f"/><path d="M-4 10 L0 6 L4 10" fill="none" stroke="#e8483f" stroke-width="2"/>';
      case 'mistletoe':
        return '<g fill="#2e9d63"><ellipse cx="-5" cy="-2" rx="6" ry="3.4" transform="rotate(-24 -5 -2)"/><ellipse cx="5" cy="-2" rx="6" ry="3.4" transform="rotate(24 5 -2)"/></g><circle cx="0" cy="4" r="2.6" fill="#fdfdfd"/><circle cx="-2.6" cy="7" r="2.2" fill="#fdfdfd"/>';
      case 'angel':
        return '<ellipse cy="-10.5" rx="5" ry="1.5" fill="none" stroke="#ffd35c" stroke-width="1.4"/>' +
          '<circle cy="-6.5" r="4" fill="#ffe3c8"/>' +
          '<path d="M-4 -2.5 Q0 -4.5 4 -2.5 L5 7 Q0 10.5 -5 7 Z" fill="#f7f9ff"/>' +
          '<path d="M-4.5 -1.5 L-10.5 2 L-5 5.5 Z" fill="#ffffff" opacity=".92"/>' +
          '<path d="M4.5 -1.5 L10.5 2 L5 5.5 Z" fill="#ffffff" opacity=".92"/>';
      case 'candle':
        return '<rect x="-3" y="-2" width="6" height="12" rx="1.6" fill="#fff3d6"/><path d="M0 -3 Q3 -7 0 -11 Q-3 -7 0 -3 Z" fill="#ffcf6b"/><ellipse cy="10" rx="6" ry="2" fill="#c99a3a"/>';
      case 'nutcracker':
        return '<rect x="-5" y="-9" width="10" height="18" rx="3" fill="#2b3b52"/><rect x="-5" y="-4" width="10" height="3" fill="#ffd35c"/><circle cy="-11" r="4" fill="#ffd9bd"/><rect x="-5" y="-15" width="10" height="5" rx="1" fill="#2b3b52"/>';
      case 'lolli':
        return '<circle cy="-3" r="7" fill="#ffe0ea"/><path d="M0 -3 m-7 0 a7 7 0 1 1 7 7" fill="none" stroke="#e8483f" stroke-width="2.4"/><rect x="-1" y="4" width="2" height="9" fill="#e8dcc8"/>';
      case 'giftmini':
        return '<rect x="-7" y="-4" width="14" height="12" rx="2" fill="#e8483f"/><rect x="-7" y="-4" width="14" height="3" fill="#ffd35c"/><rect x="-1.5" y="-4" width="3" height="12" fill="#ffd35c"/><path d="M0 -4 Q-7 -12 -2 -12 Q0 -9 0 -4 Z" fill="#ffd35c"/><path d="M0 -4 Q7 -12 2 -12 Q0 -9 0 -4 Z" fill="#ffd35c"/>';
      case 'star':
        return '<path d="M0 -10 L3 -3 L10 -3 L4.5 1.5 L6.5 8.5 L0 4.5 L-6.5 8.5 L-4.5 1.5 L-10 -3 L-3 -3 Z" fill="#ffd35c" stroke="#e8b23c" stroke-width="1"/>';
      case 'heart':
        return '<path d="M0 8 Q-11 0 -7 -5 Q-3 -9 0 -4 Q3 -9 7 -5 Q11 0 0 8 Z" fill="#ff6f8b"/>';
      case 'drum':
        return '<rect x="-8" y="-5" width="16" height="10" fill="#e8483f" stroke="#ffd35c" stroke-width="1.6"/><ellipse cy="-5" rx="8" ry="2.6" fill="#fff3d6"/><ellipse cy="5" rx="8" ry="2.6" fill="#fff3d6"/>';
      case 'icicle':
        return '<path d="M-4 -10 H4 L1 12 L-1 12 Z" fill="#cfe9ff" opacity=".85"/>';
      case 'acorn':
        return '<path d="M0 -4 Q8 -4 8 3 Q8 10 0 11 Q-8 10 -8 3 Q-8 -4 0 -4 Z" fill="#b07a45"/><path d="M-9 -3 Q0 -10 9 -3 Q0 0 -9 -3 Z" fill="#7c5330"/><rect x="-1" y="-11" width="2" height="4" fill="#5c3b1f"/>';
      case 'berry':
        return '<g fill="#e8483f"><circle cx="-3" cy="2" r="4"/><circle cx="4" cy="3" r="3.6"/><circle cx="0" cy="-3" r="3.4"/></g><path d="M0 -6 Q-6 -12 -2 -13 Q0 -9 0 -6 Z" fill="#2e9d63"/>';
      case 'ribbon':
        return '<path d="M-9 -6 Q0 -10 9 -6 L9 -2 Q0 2 -9 -2 Z" fill="#5aa9ff"/><path d="M-9 2 Q0 -2 9 2 L9 6 Q0 10 -9 6 Z" fill="#5aa9ff"/><circle r="2.4" fill="#8fd0ff"/>';
      case 'sleigh':
        return '<path d="M-11 4 Q-11 -4 -4 -4 H7 Q11 -4 11 2 H9 Q9 -2 6 -2 H-2 Q-7 -2 -7 4 Z" fill="#e8483f"/><circle cx="-6" cy="7" r="3" fill="#2b3b52"/><circle cx="6" cy="7" r="3" fill="#2b3b52"/>';
      default:
        return '<circle r="8" fill="#e8483f"/><ellipse cx="-2.6" cy="-2.6" rx="3" ry="2.4" fill="#fff" opacity=".55"/><rect x="-3" y="-11" width="6" height="4" rx="1.5" fill="#ffd35c"/>';
    }
  }

  /* ==================== 树顶星 ==================== */
  function starShape(px, R) {
    var r = R * 0.44;
    if (px) {
      var g = [];
      g.push('<rect x="' + (-R * 0.5) + '" y="' + (-R * 0.5) + '" width="' + R + '" height="' + R + '" fill="#ffd35c"/>');
      g.push('<rect x="' + (-R * 0.22) + '" y="' + (-R) + '" width="' + (R * 0.44) + '" height="' + (R * 2) + '" fill="#ffd35c"/>');
      g.push('<rect x="' + (-R) + '" y="' + (-R * 0.22) + '" width="' + (R * 2) + '" height="' + (R * 0.44) + '" fill="#ffd35c"/>');
      g.push('<rect x="' + (-R * 0.86) + '" y="' + (-R * 0.86) + '" width="' + (R * 0.34) + '" height="' + (R * 0.34) + '" fill="#ffd35c"/>');
      g.push('<rect x="' + (R * 0.52) + '" y="' + (-R * 0.86) + '" width="' + (R * 0.34) + '" height="' + (R * 0.34) + '" fill="#ffd35c"/>');
      g.push('<rect x="' + (-R * 0.86) + '" y="' + (R * 0.52) + '" width="' + (R * 0.34) + '" height="' + (R * 0.34) + '" fill="#ffd35c"/>');
      g.push('<rect x="' + (R * 0.52) + '" y="' + (R * 0.52) + '" width="' + (R * 0.34) + '" height="' + (R * 0.34) + '" fill="#ffd35c"/>');
      g.push('<rect x="' + (-R * 0.22) + '" y="' + (-R * 0.5) + '" width="' + (R * 0.2) + '" height="' + (R * 0.3) + '" fill="#fff3c4" opacity=".8"/>');
      return g.join('') + '<rect x="' + (-R * 0.78) + '" y="' + (-R * 0.78) + '" width="' + (R * 1.56) + '" height="' + (R * 1.56) + '" fill="none" stroke="#e8a92c" stroke-width="4"/>';
    }
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var ang = -Math.PI / 2 + i * Math.PI / 5;
      var rad = i % 2 === 0 ? R : r;
      pts.push((Math.cos(ang) * rad).toFixed(2) + ',' + (Math.sin(ang) * rad).toFixed(2));
    }
    return '<path d="M' + pts.join(' L') + ' Z" fill="#ffd35c" stroke="#f0a92c" stroke-width="2"/>' +
      '<path d="M' + pts.join(' L') + ' Z" fill="#ffe89a" opacity=".3" transform="scale(.62)"/>';
  }
  App.starShape = starShape;

  /* ==================== 卡通场景 ==================== */
  var FAR_PEAKS = [[0, 388], [30, 316], [58, 352], [98, 286], [136, 348], [176, 302], [214, 358], [252, 308], [292, 362], [330, 316], [370, 354], [420, 392]];
  var NEAR_PEAKS = [[0, 424], [46, 368], [90, 408], [146, 356], [204, 410], [260, 362], [318, 406], [374, 364], [420, 414]];

  function mountainsArt() {
    var s = '';
    var d1 = 'M0 470';
    for (var i = 0; i < FAR_PEAKS.length; i++) d1 += ' L' + FAR_PEAKS[i][0] + ' ' + FAR_PEAKS[i][1];
    d1 += ' L420 470 Z';
    s += '<path d="' + d1 + '" fill="#26507a" opacity=".9"/>';
    // 山脊受光
    var caps = [[30, 316], [98, 286], [176, 302], [252, 308], [330, 316]];
    for (var c = 0; c < caps.length; c++) {
      var px = caps[c][0], py = caps[c][1];
      s += '<path d="M' + px + ' ' + py + ' L' + (px - 18) + ' ' + (py + 30) + ' L' + (px - 7) + ' ' + (py + 20) +
        ' L' + px + ' ' + (py + 31) + ' L' + (px + 8) + ' ' + (py + 19) + ' L' + (px + 17) + ' ' + (py + 30) + ' Z" fill="#dceafa"/>';
      s += '<path d="M' + px + ' ' + py + ' L' + (px + 17) + ' ' + (py + 30) + ' L' + (px + 8) + ' ' + (py + 19) + ' L' + px + ' ' + (py + 31) + ' Z" fill="#a9c6e0" opacity=".55"/>';
    }
    var d2 = 'M0 470';
    for (var j = 0; j < NEAR_PEAKS.length; j++) d2 += ' L' + NEAR_PEAKS[j][0] + ' ' + NEAR_PEAKS[j][1];
    d2 += ' L420 470 Z';
    s += '<path d="' + d2 + '" fill="#163854"/>';
    var caps2 = [[46, 368], [146, 356], [260, 362], [374, 364]];
    for (var c2 = 0; c2 < caps2.length; c2++) {
      var qx = caps2[c2][0], qy = caps2[c2][1];
      s += '<path d="M' + qx + ' ' + qy + ' L' + (qx - 14) + ' ' + (qy + 22) + ' L' + (qx - 5) + ' ' + (qy + 15) +
        ' L' + qx + ' ' + (qy + 23) + ' L' + (qx + 6) + ' ' + (qy + 14) + ' L' + (qx + 14) + ' ' + (qy + 22) + ' Z" fill="#c6dbee" opacity=".75"/>';
    }
    return s;
  }

  function houseArt(x, baseY, w, h, roofH, wall, roof, lit, glow) {
    var s = '<g transform="translate(' + x + ',' + baseY + ')">';
    s += '<rect x="' + (-w / 2) + '" y="' + (-h) + '" width="' + w + '" height="' + (h + 4) + '" fill="' + wall + '"/>';
    s += '<path d="M' + (-w / 2 - 6) + ' ' + (-h) + ' L0 ' + (-h - roofH) + ' L' + (w / 2 + 6) + ' ' + (-h) + ' Z" fill="' + roof + '"/>';
    s += '<path d="M' + (-w / 2 - 6) + ' ' + (-h) + ' L0 ' + (-h - roofH) + ' L' + (w / 2 + 6) + ' ' + (-h) + ' L' + (w / 2) + ' ' + (-h + 2) +
      ' L0 ' + (-h - roofH + 7) + ' L' + (-w / 2) + ' ' + (-h + 2) + ' Z" fill="#eef7ff" opacity=".95"/>';
    var wn = w > 46 ? 2 : 1;
    for (var i = 0; i < wn; i++) {
      var wx = wn === 2 ? (-w * 0.26 + i * w * 0.52) : 0;
      if (glow && lit) s += '<circle cx="' + wx + '" cy="' + (-h * 0.62) + '" r="15" fill="url(#warmG)"/>';
      s += '<rect x="' + (wx - 5) + '" y="' + (-h * 0.72) + '" width="10" height="9" fill="#ffcf6b" opacity="' + (lit ? 0.98 : 0.55) + '"/>';
      s += '<path d="M' + (wx - 5) + ' ' + (-h * 0.72 + 4.5) + ' H' + (wx + 5) + ' M' + wx + ' ' + (-h * 0.72) + ' V' + (-h * 0.72 + 9) + '" stroke="' + wall + '" stroke-width="1.2"/>';
    }
    s += '<rect x="-4" y="-9" width="8" height="13" fill="#3a2a20" opacity=".85"/>';
    s += '</g>';
    return s;
  }

  function pineArt(x, baseY, h, w, col) {
    var s = '<g transform="translate(' + x + ',' + baseY + ')">';
    s += '<rect x="-2" y="-6" width="4" height="8" fill="#3f3228"/>';
    var layers = 4;
    for (var i = 0; i < layers; i++) {
      var t = i / layers;
      var ly = -6 - h * t * 0.76;
      var lw = w * (1 - t * 0.46);
      var lh = h * 0.36;
      s += '<path d="M' + (-lw / 2) + ' ' + ly + ' L0 ' + (ly - lh) + ' L' + (lw / 2) + ' ' + ly + ' Z" fill="' + col + '"/>';
      s += '<path d="M' + (-lw / 2) + ' ' + ly + ' L0 ' + (ly - lh) + ' L' + (lw / 2) + ' ' + ly + ' L' + (lw * 0.28) + ' ' + (ly - 2) +
        ' L0 ' + (ly - lh + 5) + ' L' + (-lw * 0.28) + ' ' + (ly - 2) + ' Z" fill="#eaf5ff" opacity=".45"/>';
    }
    s += '</g>';
    return s;
  }

  /* 树身装饰散点：六角错位网格铺满轮廓，避开挂球位 */
  function scatterDecos(rnd, keep) {
    var out = [], y, i, n, hw, x, ok, s, row = 0, gap = 19;
    var keepRate = keep || 0.8;
    for (y = 76; y <= 440; y += 16) {
      hw = halfWidthAt(y) * 0.87 - 5;
      if (hw < 5) { row++; continue; }
      n = Math.max(0, Math.floor(hw / gap));
      var off = (row % 2) ? 0.5 : 0;
      for (i = -n; i <= n; i++) {
        x = CX + (i + off) * gap + (rnd() - 0.5) * 5;
        if (Math.abs(x - CX) > hw) continue;
        if (rnd() > keepRate) continue;
        // 挂球位自带球体，挂饰压到球后面看不见，只需避开正中心
        ok = true;
        for (s = 0; s < SLOTS.length; s++) {
          if (Math.abs(SLOTS[s].x - x) < 9 && Math.abs(SLOTS[s].y - y) < 9) { ok = false; break; }
        }
        if (!ok) continue;
        out.push({ x: x, y: y + (rnd() - 0.5) * 9, s: 0.5 + rnd() * 0.4, r: rnd() });
      }
      row++;
    }
    return out;
  }

  function sceneArt(opts) {
    var lit = !!opts.lit;
    var rnd = makeRnd(73124);
    var S = '';

    var defs = '<defs>' +
      '<linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#061631"/><stop offset="30%" stop-color="#0a2246"/>' +
      '<stop offset="64%" stop-color="#0d2b4b"/><stop offset="100%" stop-color="#16405e"/></linearGradient>' +
      '<radialGradient id="auroraG" cx="46%" cy="4%" r="72%">' +
      '<stop offset="0" stop-color="#6fe3cf" stop-opacity=".3"/><stop offset="42%" stop-color="#3fa6d6" stop-opacity=".13"/>' +
      '<stop offset="100%" stop-color="#000000" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="moonG" cx="50%" cy="50%" r="50%">' +
      '<stop offset="45%" stop-color="#ffeec4" stop-opacity=".45"/><stop offset="100%" stop-color="#ffeec4" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="treeG" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#14573a"/><stop offset="34%" stop-color="#2b8f5f"/><stop offset="72%" stop-color="#1f7a4e"/><stop offset="100%" stop-color="#12513a"/></linearGradient>' +
      '<linearGradient id="treeG2" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#10492f"/><stop offset="38%" stop-color="#248a58"/><stop offset="74%" stop-color="#1a6d46"/><stop offset="100%" stop-color="#0e4430"/></linearGradient>' +
      '<linearGradient id="snowG" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#ffffff" stop-opacity=".42"/><stop offset="26%" stop-color="#ffffff" stop-opacity="0"/></linearGradient>' +
      '<radialGradient id="warmG"><stop offset="0" stop-color="#ffd88a" stop-opacity=".8"/><stop offset="100%" stop-color="#ffb347" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="groundG" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#e8f3fd"/><stop offset="30%" stop-color="#cfe2f4"/><stop offset="100%" stop-color="#96b7d3"/></linearGradient>' +
      '</defs>';

    S += '<rect width="420" height="580" fill="url(#skyG)"/>';
    S += '<ellipse cx="196" cy="18" rx="290" ry="160" fill="url(#auroraG)"/>';

    // 星星
    for (var i = 0; i < 74; i++) {
      var sx = (i * 89 + 17) % 420, sy = (i * 47 + 9) % 300;
      var rr = (i % 7 === 0) ? 1.5 : 0.8;
      S += '<circle cx="' + sx + '" cy="' + sy + '" r="' + rr + '" fill="#eaf4ff" opacity="' + (0.18 + (i % 4) * 0.18) + '"/>';
    }
    for (var k = 0; k < 5; k++) {
      var gx = [46, 132, 262, 352, 78][k], gy = [104, 42, 126, 70, 210][k];
      S += '<path d="M' + gx + ' ' + (gy - 7) + ' L' + (gx + 1.6) + ' ' + (gy - 1.6) + ' L' + (gx + 7) + ' ' + gy +
        ' L' + (gx + 1.6) + ' ' + (gy + 1.6) + ' L' + gx + ' ' + (gy + 7) + ' L' + (gx - 1.6) + ' ' + (gy + 1.6) +
        ' L' + (gx - 7) + ' ' + gy + ' L' + (gx - 1.6) + ' ' + (gy - 1.6) + ' Z" fill="#ffffff" opacity=".75"/>';
    }

    // 月亮
    S += '<circle cx="344" cy="62" r="46" fill="url(#moonG)"/>';
    S += '<circle cx="344" cy="62" r="19" fill="#ffeec4"/>';
    S += '<circle cx="338" cy="56" r="4.4" fill="#f3d8a2" opacity=".55"/>';
    S += '<circle cx="350" cy="68" r="3.2" fill="#f3d8a2" opacity=".45"/>';
    S += '<circle cx="352" cy="55" r="2" fill="#f3d8a2" opacity=".4"/>';

    // 山
    S += mountainsArt();

    // 村庄
    S += houseArt(34, 462, 56, 34, 26, '#3c312a', '#8a5c46', lit, true);
    S += houseArt(76, 452, 34, 24, 18, '#332a24', '#6d4839', lit, false);
    S += houseArt(386, 464, 58, 36, 28, '#3c312a', '#8a5c46', lit, true);
    S += houseArt(342, 452, 32, 22, 16, '#332a24', '#6d4839', lit, false);

    // 炊烟
    S += '<g opacity=".3" fill="#e2eef9"><circle cx="34" cy="416" r="5"/><circle cx="40" cy="405" r="6"/><circle cx="33" cy="392" r="7"/><circle cx="41" cy="378" r="8"/></g>';

    // 松林
    S += pineArt(10, 466, 58, 26, '#0f3a34');
    S += pineArt(410, 468, 54, 24, '#0f3a34');
    S += pineArt(58, 474, 30, 16, '#12453c');
    S += pineArt(366, 474, 28, 15, '#12453c');

    // 中景雪坡
    S += '<path d="M0 452 Q70 430 140 446 Q210 462 280 444 Q350 428 420 450 L420 500 L0 500 Z" fill="#1e4463" opacity=".92"/>';

    // 地面雪
    S += '<path d="M0 470 Q105 448 210 464 Q315 480 420 458 L420 580 L0 580 Z" fill="url(#groundG)"/>';
    S += '<path d="M0 470 Q105 448 210 464 Q315 480 420 458" fill="none" stroke="#ffffff" stroke-width="2.2" opacity=".9"/>';
    S += '<path d="M0 502 Q80 488 160 502 Q250 518 330 500 Q380 490 420 500" fill="none" stroke="#ffffff" stroke-width="2" opacity=".3"/>';
    S += '<path d="M0 538 Q90 526 170 538 Q260 552 340 536 Q384 528 420 536" fill="none" stroke="#a9c6e0" stroke-width="2" opacity=".45"/>';
    for (var d2 = 0; d2 < 24; d2++) {
      var dx2 = (d2 * 61 + 23) % 420, dy2 = 488 + (d2 * 37) % 78;
      S += '<circle cx="' + dx2 + '" cy="' + dy2 + '" r="' + (1 + (d2 % 3) * 0.45) + '" fill="#ffffff" opacity=".4"/>';
    }

    // 树影
    S += '<ellipse cx="210" cy="518" rx="132" ry="15" fill="#4a7196" opacity=".35"/>';

    // 树干
    S += '<rect x="195" y="430" width="30" height="84" rx="6" fill="#8a5a34"/>';
    S += '<rect x="195" y="430" width="8" height="84" rx="4" fill="#a8774c" opacity=".55"/>';
    S += '<rect x="219" y="430" width="6" height="84" rx="3" fill="#6d4527" opacity=".5"/>';

    // 五层枝叶
    for (var t = 0; t < TIERS.length; t++) {
      var tt = TIERS[t];
      var bumps = (t === 0) ? 5 : (t === 1 ? 6 : (t === 2 ? 7 : (t === 3 ? 8 : 9)));
      var d = tierPath(CX, tt.apexY, tt.baseY, tt.halfW, bumps);
      S += '<path d="' + d + '" fill="' + (t % 2 ? 'url(#treeG2)' : 'url(#treeG)') + '" stroke="#0a3a26" stroke-width="2.4"/>';
      // 枝层纹理
      for (var li = 1; li <= 2; li++) {
        var ly = tt.apexY + (tt.baseY - tt.apexY) * (0.32 + li * 0.26);
        var lw = halfWidthAt(ly) * 0.93;
        S += '<path d="M' + n1(CX - lw) + ' ' + n1(ly) + ' Q' + CX + ' ' + n1(ly + 14) + ' ' + n1(CX + lw) + ' ' + n1(ly) +
          '" fill="none" stroke="#0b3a26" stroke-width="3" opacity=".26"/>';
      }
      S += '<path d="' + d + '" fill="url(#snowG)"/>';
    }

    // 彩灯串：暖金线 + 灯珠 + 小珠
    var strands = [
      { x1: 152, y1: 150, cx: 210, cy: 202, x2: 268, y2: 150, n: 6 },
      { x1: 126, y1: 224, cx: 210, cy: 282, x2: 294, y2: 224, n: 8 },
      { x1: 100, y1: 298, cx: 210, cy: 362, x2: 320, y2: 298, n: 10 },
      { x1: 72, y1: 372, cx: 210, cy: 438, x2: 348, y2: 372, n: 12 }
    ];
    var bulbColors = ['#ffd35c', '#ff7a72', '#7bd4ff', '#8cf2b4', '#ffffff'];
    var bulbIdx = 0;
    for (var si = 0; si < strands.length; si++) {
      var sd = strands[si];
      S += '<path d="M' + sd.x1 + ' ' + sd.y1 + ' Q' + sd.cx + ' ' + sd.cy + ' ' + sd.x2 + ' ' + sd.y2 +
        '" fill="none" stroke="#d8b36a" stroke-width="2.1" opacity=".75"/>';
      for (var bg = 1; bg < sd.n * 2; bg++) {
        var bp = quadPoint(sd.x1, sd.y1, sd.cx, sd.cy, sd.x2, sd.y2, bg / (sd.n * 2));
        if (bg % 2) S += '<circle cx="' + n1(bp.x) + '" cy="' + n1(bp.y) + '" r="2" fill="#ffe6a8" opacity=".9"/>';
      }
      for (var bi = 0; bi <= sd.n; bi++) {
        var p = quadPoint(sd.x1, sd.y1, sd.cx, sd.cy, sd.x2, sd.y2, bi / sd.n);
        var col = bulbColors[bulbIdx % bulbColors.length];
        var delay = ((bulbIdx * 137) % 900) / 1000;
        S += '<line x1="' + n1(p.x) + '" y1="' + n1(p.y) + '" x2="' + n1(p.x) + '" y2="' + n1(p.y + 4) + '" stroke="#8a7038" stroke-width="1.2"/>';
        S += '<circle class="bulb" cx="' + n1(p.x) + '" cy="' + n1(p.y + 5) + '" r="3.9" style="--c:' + col + ';animation-delay:' + delay + 's"/>';
        bulbIdx++;
      }
    }

    // 树身挂饰：散点铺满
    var decos = scatterDecos(rnd);
    for (var dd = 0; dd < decos.length; dd++) {
      var dc = decos[dd];
      var type = DECO_TYPES[(dd * 5 + Math.floor(dc.r * 6)) % DECO_TYPES.length];
      S += '<g transform="translate(' + n1(dc.x) + ',' + n1(dc.y) + ') scale(' + dc.s.toFixed(2) + ')">' + decoShape(type) + '</g>';
    }
    // 每层边缘的重点挂饰
    for (var te = 0; te < TIERS.length; te++) {
      var t2 = TIERS[te];
      var ey = t2.baseY - 12;
      var ew = halfWidthAt(ey) * 0.84;
      S += '<g transform="translate(' + n1(CX - ew) + ',' + n1(ey) + ') scale(.85)">' + decoShape(DECO_TYPES[(te * 5) % DECO_TYPES.length]) + '</g>';
      S += '<g transform="translate(' + n1(CX + ew) + ',' + n1(ey) + ') scale(.85)">' + decoShape(DECO_TYPES[(te * 5 + 3) % DECO_TYPES.length]) + '</g>';
    }

    // 树下道具
    S += baseProps();

    // 树顶星
    S += '<g transform="translate(' + CX + ',50)">' + starShape(false, 32) + '</g>';

    return defs + S;
  }

  /* ==================== 像素场景（4 单位一格） ==================== */
  var U = 4;

  function scenePixel(opts) {
    var lit = !!opts.lit;
    var rnd = makeRnd(73124);
    var S = '';
    var p = function (v) { return Math.round(v / U) * U; };
    var R = function (x, y, w, h, fill, op) {
      var ww = Math.max(U, p(w)), hh = Math.max(U, p(h));
      return '<rect x="' + p(x) + '" y="' + p(y) + '" width="' + ww + '" height="' + hh + '" fill="' + fill + '"' +
        (op != null ? ' opacity="' + op + '"' : '') + '/>';
    };

    function stepped(pts, bottomY, fill, op) {
      var d = '', prev = null, x, y;
      for (x = 0; x <= 420; x += U) {
        y = p(sampleProfile(pts, x));
        if (prev === null) { d = 'M' + x + ' ' + y; prev = y; continue; }
        if (y !== prev) d += ' L' + x + ' ' + prev + ' L' + x + ' ' + y;
        prev = y;
      }
      d += ' L420 ' + bottomY + ' L0 ' + bottomY + ' Z';
      return '<path d="' + d + '" fill="' + fill + '"' + (op != null ? ' opacity="' + op + '"' : '') + '/>';
    }

    // 天空：8 段色带（过渡更细腻，接缝不明显）
    var bands = ['#061226', '#071429', '#071630', '#081831', '#091b36', '#0a1d3b', '#0b203f', '#0e2649'];
    for (var b = 0; b < bands.length; b++) S += R(-U, b * 72, 424, 74, bands[b]);
    // 极光带
    S += R(0, 26, 420, 6, '#2f8a7a', 0.14);
    S += R(0, 42, 420, 6, '#3fa6d6', 0.1);

    // 星星：方块 + 十字雪花（带花纹，不是白点）
    for (var i = 0; i < 54; i++) {
      var sx = p((i * 89 + 17) % 416), sy = p((i * 47 + 9) % 280);
      var big = (i % 6 === 0);
      if (i % 4 === 1) {
        S += R(sx - 4, sy, 4, 12, '#eaf4ff', 0.72);
        S += R(sx - 8, sy + 4, 16, 4, '#eaf4ff', 0.72);
      } else {
        S += R(sx, sy, big ? 8 : 4, big ? 8 : 4, '#eaf4ff', big ? 0.9 : (0.3 + (i % 3) * 0.22));
      }
    }

    // 方块月亮 + 陨石坑
    var mcx = 344, mcy = 62, mrows = [[-20, 8], [-16, 14], [-12, 17], [-8, 19], [-4, 20], [0, 20], [4, 20], [8, 19], [12, 17], [16, 14], [20, 8]];
    for (var mi = 0; mi < mrows.length; mi++) {
      var oy = mrows[mi][0], hw = mrows[mi][1];
      S += R(mcx - hw, mcy + oy - 2, hw * 2, 4, '#ffeec4', 0.97);
      if (oy !== 0) S += R(mcx - hw, mcy - oy - 2, hw * 2, 4, '#ffeec4', 0.97);
    }
    S += R(mcx - 8, mcy - 8, 8, 8, '#e9ce93', 0.85);
    S += R(mcx + 4, mcy, 4, 4, '#e9ce93', 0.8);
    S += R(mcx - 4, mcy + 8, 4, 4, '#e9ce93', 0.65);

    // 阶梯山脉
    S += stepped(FAR_PEAKS, 470, '#27567f');
    var caps = [[30, 316], [98, 286], [176, 302], [252, 308], [330, 316]];
    for (var c = 0; c < caps.length; c++) {
      var cx0 = p(caps[c][0]), cy0 = p(caps[c][1]);
      S += R(cx0 - 2, cy0 - 4, 4, 4, '#f4faff', 0.98);
      S += R(cx0 - 6, cy0, 12, 4, '#e4f0fb', 0.95);
      S += R(cx0 - 10, cy0 + 4, 20, 4, '#cfe2f4', 0.85);
    }
    S += stepped(NEAR_PEAKS, 470, '#16374f');
    var caps2 = [[46, 368], [146, 356], [260, 362], [374, 364]];
    for (var c2 = 0; c2 < caps2.length; c2++) {
      var qx = p(caps2[c2][0]), qy = p(caps2[c2][1]);
      S += R(qx - 2, qy - 4, 4, 4, '#e8f2fb', 0.9);
      S += R(qx - 6, qy, 12, 4, '#d3e3f2', 0.8);
      S += R(qx - 10, qy + 4, 20, 4, '#b9cfe3', 0.6);
    }

    function pixHouse(x, baseY, w, h, roofH, wall, roof) {
      var s2 = '';
      // 墙体 + 暗边（避免和夜空糊在一起）
      s2 += R(x, baseY - h, w, h, wall);
      s2 += R(x, baseY - h, w, 2, '#0d1622', 0.45);
      s2 += R(x, baseY - h, 2, h, '#0d1622', 0.35);
      // 阶梯屋顶：细阶（4 单位一级），只有坡顶压雪
      var stepH = 4, steps = Math.max(3, Math.round(roofH / stepH));
      var rw0 = p(w + 6);
      var lastRw = 8, lastRy = baseY - h - stepH;
      for (var r = 0; r < steps; r++) {
        var rw = p(rw0 * (1 - (r + 1) / (steps + 0.4) * 0.9));
        if (rw < 8) rw = 8;
        var rx = x + p((w - rw) / 2);
        var ry = baseY - h - stepH * (r + 1);
        s2 += R(rx, ry, rw, stepH, roof);
        lastRw = rw; lastRy = ry;
      }
      s2 += R(x + p((w - lastRw) / 2), lastRy, lastRw, 2, '#f4fbff', 0.95);
      // 窗（暖光）
      var wn = w > 40 ? 2 : 1;
      for (var k = 0; k < wn; k++) {
        var wx = wn === 2 ? x + p(w * 0.12) + k * p(w * 0.46) : x + p(w / 2) - 4;
        s2 += R(wx, baseY - h + 8, 12, 12, '#1d2733', 0.92);
        s2 += R(wx + 2, baseY - h + 10, 8, 8, '#ffd070', 1);
      }
      s2 += R(x + p(w / 2) - 4, baseY - 12, 8, 12, '#241a14', 0.9);
      return s2;
    }
    function pixPine(x, baseY, h, w, col) {
      var s3 = R(x - 2, baseY - 8, 4, 8, '#3a2b20');
      var layers = 4;
      for (var i2 = 0; i2 < layers; i2++) {
        var t = i2 / layers;
        var lw = Math.max(U * 2, p(w * (1 - t * 0.5)));
        var ly = baseY - 8 - p(h * t * 0.76);
        s3 += R(x - lw / 2, ly - p(h * 0.26), lw, p(h * 0.26), col);
      }
      s3 += R(x - 4, baseY - 8 - p(h * 0.76) - 4, 8, 4, '#eaf5ff', 0.85);
      return s3;
    }
    S += pixPine(6, 466, 54, 24, '#0f3a34');
    S += pixPine(412, 468, 50, 22, '#0f3a34');
    S += pixHouse(14, 470, 58, 40, 28, '#5b7089', '#2f4053');
    S += pixHouse(352, 470, 58, 42, 30, '#5b7089', '#2f4053');
    S += pixPine(252, 536, 40, 20, '#12453c');
    S += pixPine(238, 544, 26, 14, '#0f3a34');

    // 中景雪坡 + 地面
    S += R(0, 448, 420, 24, '#1e4463');
    S += R(0, 470, 420, 110, '#a6c6de');
    S += R(0, 470, 420, 4, '#f4fbff');
    S += R(0, 474, 420, 8, '#dceafa');
    S += R(0, 482, 420, 4, '#c9dcee', 0.8);
    // 雪堆
    S += R(150, 496, 120, 4, '#eaf4fd', 0.75);
    S += R(160, 492, 100, 4, '#f4fbff', 0.8);
    S += R(0, 512, 90, 4, '#dceafa', 0.6);
    S += R(330, 516, 90, 4, '#dceafa', 0.6);
    for (var tp = 0; tp < 30; tp++) {
      var tx = p((tp * 61 + 13) % 412), ty = 486 + p((tp * 37) % 86);
      S += R(tx, ty, 8, 4, '#ffffff', 0.24);
    }
    S += '<ellipse cx="210" cy="518" rx="132" ry="14" fill="#4a7196" opacity=".32"/>';

    // 树干（带树皮条纹）
    S += R(198, 430, 24, 92, '#5f3d22');
    S += R(198, 430, 8, 92, '#7d4f2b');
    S += R(214, 430, 4, 92, '#4a2f19', 0.7);
    S += R(202, 452, 4, 12, '#4a2f19', 0.55);
    S += R(206, 478, 4, 16, '#4a2f19', 0.5);
    S += R(210, 498, 4, 10, '#4a2f19', 0.45);

    // 五层枝叶（阶梯边缘 + 左亮右暗）
    for (var t2 = 0; t2 < TIERS.length; t2++) {
      var tt = TIERS[t2];
      S += '<path d="' + tierPathPx(tt.apexY, tt.baseY, tt.halfW) + '" fill="#1d7f50" stroke="#0a3324" stroke-width="2.4"/>';
      S += tierShadePx(tt.apexY, tt.baseY, tt.halfW);
      // 树枝纹理：两层锯齿横线
      for (var li2 = 1; li2 <= 2; li2++) {
        var ly2 = tt.apexY + (tt.baseY - tt.apexY) * (0.34 + li2 * 0.24);
        var lw2 = p(halfWidthAt(ly2) * 0.9);
        S += R(CX - lw2, ly2, lw2 * 2, U, '#14603b', 0.6);
        S += R(CX - lw2 + 8, ly2 - U, lw2 * 2 - 16, U, '#2f9a63', 0.5);
      }
    }

    // 彩灯串（阶梯折线 + 方块灯）
    var strands2 = [
      { x1: 152, y1: 152, cx: 210, cy: 196, x2: 268, y2: 152, n: 6 },
      { x1: 126, y1: 226, cx: 210, cy: 274, x2: 294, y2: 226, n: 8 },
      { x1: 100, y1: 300, cx: 210, cy: 352, x2: 320, y2: 300, n: 10 },
      { x1: 72, y1: 374, cx: 210, cy: 430, x2: 348, y2: 374, n: 12 }
    ];
    var bulbColors2 = ['#ffd35c', '#ff7a72', '#7bd4ff', '#8cf2b4', '#ffffff'];
    var bi2 = 0;
    for (var si2 = 0; si2 < strands2.length; si2++) {
      var sd2 = strands2[si2];
      var pts2 = '';
      for (var st2 = 0; st2 <= 16; st2++) {
        var pp = quadPoint(sd2.x1, sd2.y1, sd2.cx, sd2.cy, sd2.x2, sd2.y2, st2 / 16);
        pts2 += (st2 ? ' L' : 'M') + p(pp.x) + ' ' + p(pp.y);
      }
      S += '<path d="' + pts2 + '" fill="none" stroke="#9a7a34" stroke-width="3"/>';
      for (var bj = 0; bj <= sd2.n; bj++) {
        var pp2 = quadPoint(sd2.x1, sd2.y1, sd2.cx, sd2.cy, sd2.x2, sd2.y2, bj / sd2.n);
        var col2 = bulbColors2[bi2 % bulbColors2.length];
        var dl = ((bi2 * 137) % 900) / 1000;
        S += '<rect class="bulb" x="' + (p(pp2.x) - 3) + '" y="' + (p(pp2.y) + 3) + '" width="6" height="6" style="--c:' + col2 + ';animation-delay:' + dl + 's"/>';
        bi2++;
      }
    }

    // 树身挂饰（像素版：手工像素图标，尺寸够大才看得清）
    var decos2 = scatterDecosPx(rnd);
    for (var dd2 = 0; dd2 < decos2.length; dd2++) {
      var dc2 = decos2[dd2];
      var name2 = PX_ORDER[(dd2 * 7 + Math.floor(dc2.r * 5)) % PX_ORDER.length];
      S += decoPxIcon(name2, p(dc2.x), p(dc2.y), U);
    }
    for (var te2 = 0; te2 < TIERS.length; te2++) {
      var t3 = TIERS[te2];
      var ey2 = t3.baseY - 14;
      var ew2 = halfWidthAt(ey2) * 0.82;
      S += decoPxIcon(PX_ORDER[(te2 * 3) % PX_ORDER.length], p(CX - ew2), p(ey2), U);
      S += decoPxIcon(PX_ORDER[(te2 * 3 + 4) % PX_ORDER.length], p(CX + ew2), p(ey2), U);
    }

    S += basePropsPixel(R, U);
    S += '<g transform="translate(' + CX + ',50)">' + starShape(true, 30) + '</g>';

    return S;
  }

  /* 像素挂饰：手工像素图标（一格 = U 单位，整张 5×5 → 20 单位） */
  var PXC = {
    r: '#e8483f', w: '#f7fbff', g: '#1f7a4d', G: '#2e9d63', y: '#ffd35c',
    b: '#5aa9ff', k: '#2b3b52', o: '#c9803f', n: '#8a5a34', p: '#ff8fae',
    c: '#cfe9ff', e: '#fff3d6', m: '#7b4bd1'
  };
  var PX_ICONS = {
    candy: ['.rr.', '.ww.', '.rr.', '.ww.', 'rrrr'],
    star: ['..y..', '.yyy.', 'yyyyy', '.yyy.', 'y.y.y'],
    gift: ['..y..', 'yyyyy', 'rryrr', 'rryrr', 'rrrrr'],
    ball: ['.bb.', 'bbbb', 'bbbb', '.bb.'],
    bell: ['.yy.', 'yyyy', 'yyyy', '.yy.'],
    snow: ['..w..', '.w.w.', 'wwwww', '.w.w.', '..w..'],
    heart: ['.p.p.', 'ppppp', 'ppppp', '.ppp.', '..p..'],
    holly: ['gg.gg', 'ggggg', '.rrr.', '..r..'],
    candle: ['..y..', '.yyy.', '.eee.', '.eee.', '.kkk.'],
    sock: ['rrrr', 'rr..', 'rr..', 'rrr.', 'rrrr'],
    cone: ['.nn.', 'nnnn', 'nnnn', '.nn.'],
    lolli: ['.pp.', 'prrp', 'prrp', '.pp.', '..k.']
  };
  var PX_ORDER = ['candy', 'star', 'gift', 'ball', 'bell', 'snow', 'heart', 'candy', 'holly',
    'candle', 'sock', 'star', 'cone', 'lolli', 'gift', 'snow'];

  function decoPxIcon(name, cx, cy, cell) {
    var map = PX_ICONS[name] || PX_ICONS.ball;
    var h = map.length, w = map[0].length;
    var ox = cx - Math.round(w * cell / 2), oy = cy - Math.round(h * cell / 2);
    var out = '';
    for (var r2 = 0; r2 < h; r2++) {
      for (var c2 = 0; c2 < w; c2++) {
        var ch = map[r2].charAt(c2);
        if (ch === '.' || !PXC[ch]) continue;
        out += '<rect x="' + (ox + c2 * cell) + '" y="' + (oy + r2 * cell) + '" width="' + cell + '" height="' + cell + '" fill="' + PXC[ch] + '"/>';
      }
    }
    return out;
  }

  /* 像素挂饰排布：格距更大，避免小方块糊成一片 */
  function scatterDecosPx(rnd) {
    var out = [], y, i, n, hw, x, ok, s, row = 0, gap = 26;
    for (y = 80; y <= 436; y += 20) {
      hw = halfWidthAt(y) * 0.88 - 3;
      if (hw < 9) { row++; continue; }
      n = Math.max(0, Math.floor(hw / gap));
      var off = (row % 2) ? 0.5 : 0;
      for (i = -n; i <= n; i++) {
        x = CX + (i + off) * gap + (rnd() - 0.5) * 6;
        if (Math.abs(x - CX) > hw) continue;
        ok = true;
        for (s = 0; s < SLOTS.length; s++) {
          if (Math.abs(SLOTS[s].x - x) < 19 && Math.abs(SLOTS[s].y - y) < 17) { ok = false; break; }
        }
        if (!ok) continue;
        out.push({ x: x, y: y + (rnd() - 0.5) * 6, r: rnd() });
      }
      row++;
    }
    return out;
  }

  /* 像素装饰：全部用方块拼 */
  function decoPixel(type, s, R, U) {
    var h = s / 2, q = U;
    switch (type) {
      case 'candy':
        return R(-q, -h, q * 2, h * 2, '#e8483f') + R(-q, -h, q * 2, q, '#ffffff') + R(-q, -h + q * 2, q * 2, q, '#ffffff') + R(-q * 3, h - q, q * 2, q, '#e8483f');
      case 'ginger':
        return R(-q, -h, q * 2, q * 2, '#c9803f') + R(-q * 3, 0, q * 6, q, '#c9803f') +
          R(-q, h - q, q * 2, q, '#c9803f') + R(-q * 3, -q * 3, q * 2, q * 2, '#8a5424') + R(q, -q * 3, q * 2, q * 2, '#8a5424');
      case 'pinecone':
        return R(-q * 2, -h, q * 4, h * 2, '#8a5a34') + R(-q * 2, -h + q, q * 2, q, '#ab7448') + R(0, 0, q * 2, q, '#ab7448') + R(-q * 2, h - q * 2, q * 2, q, '#ab7448');
      case 'holly':
        return R(-q * 3, -h, q * 3, q * 2, '#1f7a4d') + R(0, -h, q * 3, q * 2, '#1f7a4d') + R(-q, 0, q, q, '#e8483f') + R(q, q, q, q, '#e8483f');
      case 'bell':
        return R(-q * 2, -h, q * 4, q * 3, '#ffd35c') + R(-q, -h - q, q * 2, q, '#ffd35c') + R(-q * 2, -h + q * 3, q * 4, q, '#e0a832') + R(-q / 2, -h + q * 4, q, q, '#c99a3a');
      case 'bow':
        return R(-q * 3, -q, q * 2, q * 2, '#e8483f') + R(q, -q, q * 2, q * 2, '#e8483f') + R(-q / 2, -q, q, q, '#ff7a72');
      case 'snowflake':
        return R(-q / 2, -h, q, h * 2, '#e8f6ff') + R(-h, -q / 2, h * 2, q, '#e8f6ff') +
          R(-q * 1.5, -q * 1.5, q, q, '#e8f6ff') + R(q / 2, q / 2, q, q, '#e8f6ff') +
          R(-q * 1.5, q / 2, q, q, '#e8f6ff') + R(q / 2, -q * 1.5, q, q, '#e8f6ff');
      case 'stocking':
        return R(-q, -h, q * 3, q * 3, '#e8483f') + R(-q, h - q, q * 2, q, '#e8483f') + R(-q, -h, q * 3, q, '#fdfdfd');
      case 'wreath':
        return R(-h, -h, h * 2, q, '#1f7a4d') + R(-h, h - q, h * 2, q, '#1f7a4d') + R(-h, -h, q, h * 2, '#1f7a4d') + R(h - q, -h, q, h * 2, '#1f7a4d') + R(-q, -h, q, q, '#e8483f');
      case 'mistletoe':
        return R(-q * 2, -q, q * 4, q * 2, '#2e9d63') + R(-q / 2, q, q, q, '#fdfdfd');
      case 'angel':
        return R(-q, -h, q * 2, q * 2, '#ffe8d2') + R(-q * 3, -q, q * 6, q * 2, '#fdfdfd') + R(-q, h - q, q * 2, q, '#e8f0ff');
      case 'candle':
        return R(-q, -q, q * 2, h, '#fff3d6') + R(-q / 2, -h, q, q, '#ffcf6b') + R(-q * 2, h - q, q * 4, q, '#c99a3a');
      case 'nutcracker':
        return R(-q, -h, q * 2, h * 2, '#2b3b52') + R(-q, 0, q * 2, q, '#ffd35c') + R(-q, -h - q, q * 2, q, '#2b3b52');
      case 'lolli':
        return R(-q * 2, -h, q * 4, q * 4, '#ffe0ea') + R(-q, -h + q, q * 2, q * 2, '#e8483f') + R(-q / 2, -h + q * 4, q, q * 2, '#e8dcc8');
      case 'giftmini':
        return R(-q * 2, -q, q * 4, q * 4, '#e8483f') + R(-q * 2, -q, q * 4, q, '#ffd35c') + R(-q / 2, -q, q, q * 4, '#ffd35c');
      case 'star':
        return R(-q / 2, -h, q, h * 2, '#ffd35c') + R(-h, -q / 2, h * 2, q, '#ffd35c') + R(-q * 1.5, -q * 1.5, q, q, '#ffd35c') + R(q / 2, q / 2, q, q, '#ffd35c') + R(-q * 1.5, q / 2, q, q, '#ffd35c') + R(q / 2, -q * 1.5, q, q, '#ffd35c');
      case 'heart':
        return R(-q * 2, -q * 2, q * 2, q * 2, '#ff6f8b') + R(0, -q * 2, q * 2, q * 2, '#ff6f8b') +
          R(-q * 2, -q, q * 4, q * 2, '#ff6f8b') + R(-q, q, q * 2, q, '#ff6f8b');
      case 'drum':
        return R(-q * 2, -q * 2, q * 4, q * 4, '#e8483f') + R(-q * 2, -q * 2, q * 4, q, '#fff3d6') + R(-q * 2, q, q * 4, q, '#fff3d6') + R(-q * 2, -q, q * 4, q, '#ffd35c');
      case 'icicle':
        return R(-q / 2, -h, q, h, '#cfe9ff') + R(-q * 1.5, -q, q, q * 2, '#cfe9ff') + R(q / 2, -q, q, q * 2, '#cfe9ff');
      case 'acorn':
        return R(-q, -q, q * 2, q * 4, '#b07a45') + R(-q * 1.5, -q * 2, q * 3, q, '#7c5330');
      case 'berry':
        return R(-q * 2, -q, q * 2, q * 2, '#e8483f') + R(0, 0, q * 2, q * 2, '#e8483f');
      case 'ribbon':
        return R(-q * 2, -q * 1.5, q * 4, q, '#5aa9ff') + R(-q * 2, q / 2, q * 4, q, '#5aa9ff');
      case 'sleigh':
        return R(-q * 3, -q, q * 5, q * 2, '#e8483f') + R(-q * 3, -q * 2, q * 2, q, '#e8483f') + R(-q * 2, q, q, q, '#2b3b52') + R(q * 2, q, q, q, '#2b3b52');
      default:
        return R(-h, -h, h * 2, h * 2, '#e8483f') + R(-h, -h - q, q * 2, q, '#ffd35c');
    }
  }

  /* ==================== 路径：卡通 / 像素 ==================== */
  function tierPath(cx, apexY, baseY, halfW, bumps) {
    var left = cx - halfW, right = cx + halfW;
    var h = baseY - apexY;
    var d2 = 'M' + cx + ' ' + apexY;
    d2 += ' Q' + (cx + halfW * 0.4) + ' ' + (apexY + h * 0.36) + ' ' + right + ' ' + baseY;
    var step2 = (right - left) / bumps;
    for (var k = bumps - 1; k >= 0; k--) {
      var x0 = left + step2 * (k + 1);
      var x1 = left + step2 * k;
      d2 += ' Q' + ((x0 + x1) / 2) + ' ' + (baseY + 14) + ' ' + x1 + ' ' + baseY;
    }
    d2 += ' Q' + (cx - halfW * 0.4) + ' ' + (apexY + h * 0.36) + ' ' + cx + ' ' + apexY + ' Z';
    return d2;
  }

  function tierPathPx(apexY, baseY, halfW) {
    var d = 'M' + CX + ' ' + n1(apexY);
    var y, hw;
    for (y = apexY + U; y <= baseY - U; y += U) {
      hw = Math.round(halfW * (y - apexY) / (baseY - apexY) / U) * U;
      d += ' L' + (CX + hw) + ' ' + y + ' L' + (CX + hw) + ' ' + (y + U);
    }
    var lastW = Math.round(halfW / U) * U;
    d += ' L' + (CX + lastW) + ' ' + baseY;
    var seg = Math.max(U, Math.round(lastW * 2 / 7 / U) * U);
    var x = CX + lastW;
    while (x > CX - lastW) {
      d += ' L' + x + ' ' + (baseY - U) + ' L' + (x - seg) + ' ' + baseY;
      x -= seg;
    }
    d += ' L' + (CX - lastW) + ' ' + baseY;
    for (y = baseY - U; y > apexY; y -= U) {
      hw = Math.round(halfW * (y - apexY) / (baseY - apexY) / U) * U;
      d += ' L' + (CX - hw) + ' ' + y + ' L' + (CX - hw) + ' ' + (y - U);
    }
    return d + ' Z';
  }

  /* 层级边缘积雪：沿每层上半个斜坡压 8 单位宽的白边 */
  function snowEdgePx(apexY, baseY, halfW) {
    var s = '', y, hw, k, w, top = apexY + Math.round((baseY - apexY) * 0.3 / U) * U;
    for (y = apexY + U; y <= top; y += U) {
      hw = Math.round(halfW * (y - apexY) / (baseY - apexY) / U) * U;
      if (hw < U) continue;
      k = Math.round((y - apexY) / U);
      if (k % 4 === 0) continue;
      w = (k % 3 === 0) ? U * 3 : U * 2;
      s += '<rect x="' + (CX - hw) + '" y="' + y + '" width="' + w + '" height="' + U + '" fill="#eef8ff" opacity=".72"/>';
      s += '<rect x="' + (CX + hw - w) + '" y="' + y + '" width="' + w + '" height="' + U + '" fill="#d5e6f5" opacity=".5"/>';
    }
    return s;
  }

  function tierShadePx(apexY, baseY, halfW) {
    var s = '', y, hw, inner, mid;
    for (y = apexY + U; y < baseY - U; y += U) {
      hw = Math.round(halfW * (y - apexY) / (baseY - apexY) / U) * U;
      inner = Math.round(hw * 0.3 / U) * U;
      mid = Math.round(hw * 0.62 / U) * U;
      s += '<rect x="' + (CX - hw) + '" y="' + y + '" width="' + inner + '" height="' + U + '" fill="#3cb37a" opacity=".45"/>';
      s += '<rect x="' + (CX + mid) + '" y="' + y + '" width="' + (hw - mid) + '" height="' + U + '" fill="#0f5a3a" opacity=".4"/>';
    }
    return s;
  }

  /* ==================== 树下道具 ==================== */
  function baseProps() {
    var s = '';
    // 礼物堆（左）
    s += '<g transform="translate(96,522)">'
      + '<rect x="-28" y="-22" width="56" height="40" rx="3" fill="#e8483f"/>'
      + '<rect x="-28" y="-22" width="56" height="9" fill="#ffd35c"/>'
      + '<rect x="-5" y="-22" width="10" height="40" fill="#ffd35c"/>'
      + '<path d="M0 -22 Q-15 -42 -5 -44 Q0 -38 0 -22 Z" fill="#ffd35c"/>'
      + '<path d="M0 -22 Q15 -42 5 -44 Q0 -38 0 -22 Z" fill="#ffd35c"/>'
      + '<rect x="-28" y="-22" width="56" height="5" fill="#ffffff" opacity=".5"/>'
      + '</g>';
    // 礼物堆（右）
    s += '<g transform="translate(320,526)">'
      + '<rect x="-22" y="-18" width="44" height="32" rx="3" fill="#2f7fd0"/>'
      + '<rect x="-22" y="-18" width="44" height="7" fill="#8cf2b4"/>'
      + '<rect x="-4" y="-18" width="8" height="32" fill="#8cf2b4"/>'
      + '<path d="M0 -18 Q-11 -34 -4 -36 Q0 -30 0 -18 Z" fill="#8cf2b4"/>'
      + '<path d="M0 -18 Q11 -34 4 -36 Q0 -30 0 -18 Z" fill="#8cf2b4"/>'
      + '<rect x="-22" y="-18" width="44" height="4" fill="#ffffff" opacity=".45"/>'
      + '</g>';
    // 小礼物（中）
    s += '<g transform="translate(210,532)">'
      + '<rect x="-14" y="-12" width="28" height="22" rx="2" fill="#7b4bd1"/>'
      + '<rect x="-14" y="-12" width="28" height="4" fill="#ffd35c"/>'
      + '<rect x="-3" y="-12" width="6" height="22" fill="#ffd35c"/>'
      + '</g>';
    // 雪人
    s += '<g transform="translate(46,470)">'
      + '<ellipse cx="0" cy="16" rx="15" ry="15" fill="#fbfdff" stroke="#cfe0f2" stroke-width="1"/>'
      + '<circle cx="0" cy="-6" r="11" fill="#fbfdff" stroke="#cfe0f2" stroke-width="1"/>'
      + '<path d="M-11 -2 L-17 -8 M11 -2 L17 -8" stroke="#8a5a34" stroke-width="2.2" stroke-linecap="round"/>'
      + '<circle cx="-3.6" cy="-8" r="1.6" fill="#2b3242"/><circle cx="3.6" cy="-8" r="1.6" fill="#2b3242"/>'
      + '<path d="M0 -5 L6.5 -3.4 L0 -2 Z" fill="#ef8b3c"/>'
      + '<circle cx="-6" cy="-2" r="1.6" fill="#ff9db1" opacity=".8"/><circle cx="6" cy="-2" r="1.6" fill="#ff9db1" opacity=".8"/>'
      + '<path d="M-9 -16 A9 9 0 0 1 9 -16 Z" fill="#e8483f"/>'
      + '<rect x="-11" y="-18" width="22" height="4" rx="2" fill="#fdfdfd"/>'
      + '<circle cx="0" cy="-24" r="2.6" fill="#fdfdfd"/>'
      + '<path d="M0 -16 Q-4 -24 0 -26 Q4 -24 0 -16 Z" fill="#ffd35c" opacity="0"/>'
      + '<rect x="-9" y="-2" width="18" height="4" rx="2" fill="#2f9d5f"/>'
      + '<path d="M2 -1 L6 4 L-2 4 Z" fill="#e8483f" opacity=".9"/>'
      + '</g>';
    // 驯鹿
    s += '<g transform="translate(372,484)">'
      + '<ellipse cx="0" cy="6" rx="18" ry="10.5" fill="#a8763f"/>'
      + '<ellipse cx="1" cy="9" rx="12" ry="5.5" fill="#c79a63" opacity=".55"/>'
      + '<rect x="7" y="13" width="4.5" height="13" rx="2.2" fill="#7c5430"/>'
      + '<rect x="-6" y="13" width="4.5" height="13" rx="2.2" fill="#7c5430"/>'
      + '<rect x="-15" y="11" width="4.5" height="15" rx="2.2" fill="#8d6238"/>'
      + '<rect x="15" y="11" width="4.5" height="15" rx="2.2" fill="#8d6238"/>'
      + '<ellipse cx="-15" cy="-3" rx="8.5" ry="7.5" fill="#b07a4f"/>'
      + '<ellipse cx="-20" cy="2" rx="5" ry="4" fill="#c79a63" opacity=".8"/>'
      + '<circle cx="-18" cy="-5" r="1.8" fill="#2b3242"/>'
      + '<circle cx="-23.5" cy="-1" r="2.4" fill="#e8483f"/>'
      + '<ellipse cx="-9" cy="-8" rx="3" ry="4.4" transform="rotate(24 -9 -8)" fill="#b07a4f"/>'
      + '<path d="M-16 -9 L-19 -19 M-19 -19 L-23 -18 M-19 -19 L-15 -21 M-13 -9 L-11 -18 M-11 -18 L-15 -20 M-11 -18 L-7 -19"'
      + ' stroke="#8d6238" stroke-width="2" fill="none" stroke-linecap="round"/>'
      + '<path d="M16 4 L21 -3 L24 -4" stroke="#8d6238" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
      + '<rect x="-4" y="-6" width="17" height="4" rx="2" fill="#e8483f"/>'
      + '<circle cx="4" cy="-4" r="2.4" fill="#ffd35c"/>'
      + '</g>';
    return s;
  }

  function basePropsPixel(R, U) {
    var s = '';
    s += R(126, 500, 56, 40, '#e8483f') + R(126, 500, 56, 8, '#ffd35c') + R(148, 500, 12, 40, '#ffd35c') + R(126, 500, 56, 4, '#ffffff', 0.45);
    s += R(298, 508, 44, 32, '#2f7fd0') + R(298, 508, 44, 8, '#8cf2b4') + R(318, 508, 8, 32, '#8cf2b4');
    s += R(232, 522, 24, 18, '#7b4bd1') + R(232, 522, 24, 4, '#ffd35c') + R(242, 522, 4, 18, '#ffd35c');
    // 像素雪人（从地面往上堆：底座 / 身 / 头 / 帽子）
    s += R(72, 508, 32, 30, '#fbfdff');
    s += R(76, 508, 24, 4, '#dbe8f6', 0.5);
    s += R(78, 490, 24, 20, '#fbfdff');
    s += R(82, 474, 16, 18, '#fbfdff');
    s += R(86, 482, 4, 4, '#2b3242') + R(94, 482, 4, 4, '#2b3242');
    s += R(94, 488, 8, 4, '#ef8b3c');
    s += R(80, 494, 20, 4, '#2f9d5f');
    s += R(80, 470, 24, 6, '#2b3242') + R(84, 464, 16, 6, '#2b3242') + R(102, 470, 8, 2, '#2b3242');
    s += R(74, 488, 4, 12, '#8a5a34') + R(102, 488, 4, 12, '#8a5a34');
    // 像素驯鹿
    s += R(346, 500, 44, 20, '#a8763f');
    s += R(346, 512, 44, 8, '#c79a63', 0.5);
    s += R(330, 478, 22, 22, '#a8763f');
    s += R(326, 474, 6, 6, '#7c5430') + R(348, 474, 6, 6, '#7c5430');
    s += R(330, 458, 4, 18, '#7c5430') + R(334, 458, 8, 4, '#7c5430');
    s += R(346, 458, 4, 18, '#7c5430') + R(342, 458, 8, 4, '#7c5430');
    s += R(334, 486, 4, 4, '#2b3242');
    s += R(322, 488, 8, 6, '#e8483f');
    s += R(342, 520, 6, 18, '#8d6238') + R(356, 520, 6, 18, '#8d6238') + R(374, 520, 6, 18, '#8d6238') + R(384, 520, 6, 18, '#8d6238');
    s += R(388, 496, 8, 6, '#a8763f');
    return s;
  }

  App.buildScene = function (opts) {
    return opts && opts.pixel ? scenePixel(opts) : sceneArt(opts);
  };
  App.decoTypes = DECO_TYPES;

})(window);

