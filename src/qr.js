/* ============================================================
   QR 编码器（精简版 · 字节模式 · 纠错等级 M · 版本 1-10）
   仅用于生成分享链接二维码，无外部依赖
   ============================================================ */
(function (root) {
  'use strict';

  // 版本 -> [每块纠错码数, 组1块数, 组1数据码数, 组2块数, 组2数据码数]
  var EC_M = {
    1: [10, 1, 16, 0, 0],
    2: [16, 1, 28, 0, 0],
    3: [26, 1, 44, 0, 0],
    4: [18, 2, 32, 0, 0],
    5: [24, 2, 43, 0, 0],
    6: [16, 4, 27, 0, 0],
    7: [18, 4, 31, 0, 0],
    8: [22, 2, 38, 2, 39],
    9: [22, 3, 36, 2, 37],
    10: [26, 4, 43, 1, 44]
  };

  var ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
  };

  // ---- GF(256) ----
  var EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gmul(a, b) { return (!a || !b) ? 0 : EXP[LOG[a] + LOG[b]]; }

  function polyMul(a, b) {
    var r = new Array(a.length + b.length - 1).fill(0);
    for (var i = 0; i < a.length; i++)
      for (var j = 0; j < b.length; j++) r[i + j] ^= gmul(a[i], b[j]);
    return r;
  }

  function genPoly(n) {
    var g = [1];
    for (var i = 0; i < n; i++) g = polyMul(g, [1, EXP[i]]);
    return g;
  }

  function rsEncode(data, eccLen) {
    var g = genPoly(eccLen);
    var res = new Array(data.length + eccLen).fill(0);
    for (var i = 0; i < data.length; i++) res[i] = data[i];
    for (var k = 0; k < data.length; k++) {
      var coef = res[k];
      if (!coef) continue;
      for (var j = 0; j < g.length; j++) res[k + j] ^= gmul(g[j], coef);
    }
    return res.slice(data.length);
  }

  // ---- 位工具 ----
  function utf8(str) {
    var out = [], s = unescape(encodeURIComponent(str));
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  function fmtBits(ecBits, mask) {
    var d = (ecBits << 3) | mask;
    var rem = d << 10;
    for (var i = 14; i >= 10; i--) if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
    return ((d << 10) | (rem & 0x3ff)) ^ 0x5412;
  }

  function verBits(v) {
    var rem = v << 12;
    for (var i = 17; i >= 12; i--) if ((rem >> i) & 1) rem ^= 0x1f25 << (i - 12);
    return (v << 12) | (rem & 0xfff);
  }

  // ---- 主流程 ----
  function build(text) {
    var bytes = utf8(text);
    var version = 0, cfg = null;
    for (var v = 1; v <= 10; v++) {
      var c = EC_M[v];
      var totalData = c[1] * c[2] + c[3] * c[4];
      var cci = v < 10 ? 8 : 16;
      if (4 + cci + bytes.length * 8 <= totalData * 8) { version = v; cfg = c; break; }
    }
    if (!version) throw new Error('QR: 内容过长');

    var eccLen = cfg[0], b1 = cfg[1], d1 = cfg[2], b2 = cfg[3], d2 = cfg[4];
    var totalData = b1 * d1 + b2 * d2;
    var capBits = totalData * 8;

    var bits = [];
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4);
    put(bytes.length, version < 10 ? 8 : 16);
    for (var i = 0; i < bytes.length; i++) put(bytes[i], 8);
    for (var t = 0; t < 4 && bits.length < capBits; t++) bits.push(0);
    while (bits.length % 8) bits.push(0);

    var dc = [];
    for (var p = 0; p < bits.length; p += 8) {
      var b = 0;
      for (var q = 0; q < 8; q++) b = (b << 1) | bits[p + q];
      dc.push(b);
    }
    var pad = [0xec, 0x11], pi = 0;
    while (dc.length < totalData) dc.push(pad[pi++ % 2]);

    // 分块 + 纠错
    var blocks = [], off = 0;
    function take(n, d) { for (var i = 0; i < n; i++) { blocks.push(dc.slice(off, off + d)); off += d; } }
    take(b1, d1); take(b2, d2);
    var eccs = blocks.map(function (blk) { return rsEncode(blk, eccLen); });

    var maxD = Math.max(d1, d2), final = [];
    for (var m = 0; m < maxD; m++)
      for (var bi = 0; bi < blocks.length; bi++) if (m < blocks[bi].length) final.push(blocks[bi][m]);
    for (var e = 0; e < eccLen; e++)
      for (var bj = 0; bj < eccs.length; bj++) final.push(eccs[bj][e]);

    // ---- 矩阵 ----
    var size = 17 + 4 * version;
    var mat = [], rsv = [];
    for (var r = 0; r < size; r++) { mat.push(new Array(size).fill(false)); rsv.push(new Array(size).fill(false)); }

    function placeFinder(r0, c0) {
      for (var dr = -1; dr <= 7; dr++) {
        for (var dcv = -1; dcv <= 7; dcv++) {
          var rr = r0 + dr, cc = c0 + dcv;
          if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
          rsv[rr][cc] = true;
          var on = false;
          if (dr >= 0 && dr <= 6 && dcv >= 0 && dcv <= 6) {
            on = (dr === 0 || dr === 6 || dcv === 0 || dcv === 6) ||
              (dr >= 2 && dr <= 4 && dcv >= 2 && dcv <= 4);
          }
          mat[rr][cc] = on;
        }
      }
    }
    placeFinder(0, 0); placeFinder(0, size - 7); placeFinder(size - 7, 0);

    for (var ti = 8; ti < size - 8; ti++) {
      if (!rsv[6][ti]) { mat[6][ti] = (ti % 2 === 0); rsv[6][ti] = true; }
      if (!rsv[ti][6]) { mat[ti][6] = (ti % 2 === 0); rsv[ti][6] = true; }
    }

    var ap = ALIGN[version] || [];
    for (var ai = 0; ai < ap.length; ai++) {
      for (var aj = 0; aj < ap.length; aj++) {
        var ar = ap[ai], ac = ap[aj];
        if ((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) continue;
        for (var xr = -2; xr <= 2; xr++) {
          for (var xc = -2; xc <= 2; xc++) {
            var pr = ar + xr, pc = ac + xc;
            if (pr < 0 || pr >= size || pc < 0 || pc >= size) continue;
            if (rsv[pr][pc]) continue;
            mat[pr][pc] = Math.max(Math.abs(xr), Math.abs(xc)) !== 1;
            rsv[pr][pc] = true;
          }
        }
      }
    }

    // 预留格式信息区
    for (var fi = 0; fi <= 8; fi++) { rsv[8][fi] = true; rsv[fi][8] = true; }
    for (var fj = 0; fj < 8; fj++) { rsv[8][size - 1 - fj] = true; rsv[size - 1 - fj][8] = true; }
    // 预留版本信息区
    if (version >= 7) {
      for (var vi = 0; vi < 6; vi++) for (var vj = 0; vj < 3; vj++) {
        rsv[vi][size - 11 + vj] = true;
        rsv[size - 11 + vj][vi] = true;
      }
    }

    // 数据填充（之字形）
    var bitIdx = 0, totalBits = final.length * 8;
    var dir = -1, row = size - 1, col = size - 1;
    while (col > 0) {
      if (col === 6) col--;
      while (true) {
        for (var s = 0; s < 2; s++) {
          var cc2 = col - s;
          if (!rsv[row][cc2]) {
            var bit = 0;
            if (bitIdx < totalBits) {
              bit = (final[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            mat[row][cc2] = bit === 1;
          }
        }
        row += dir;
        if (row < 0 || row >= size) { row -= dir; dir = -dir; break; }
      }
      col -= 2;
    }

    // ---- 掩码选择 ----
    var MASKS = [
      function (r2, c2) { return (r2 + c2) % 2 === 0; },
      function (r2) { return r2 % 2 === 0; },
      function (r2, c2) { return c2 % 3 === 0; },
      function (r2, c2) { return (r2 + c2) % 3 === 0; },
      function (r2, c2) { return (Math.floor(r2 / 2) + Math.floor(c2 / 3)) % 2 === 0; },
      function (r2, c2) { return (r2 * c2) % 2 + (r2 * c2) % 3 === 0; },
      function (r2, c2) { return ((r2 * c2) % 2 + (r2 * c2) % 3) % 2 === 0; },
      function (r2, c2) { return ((r2 + c2) % 2 + (r2 * c2) % 3) % 2 === 0; }
    ];

    function clone(m) { return m.map(function (row2) { return row2.slice(); }); }

    function applyMask(m, mask) {
      var out = clone(m), fn = MASKS[mask];
      for (var r3 = 0; r3 < size; r3++)
        for (var c3 = 0; c3 < size; c3++)
          if (!rsv[r3][c3] && fn(r3, c3)) out[r3][c3] = !out[r3][c3];
      return out;
    }

    function putFormat(m, mask) {
      var f = fmtBits(0, mask); // 纠错等级 M => 00
      for (var i2 = 0; i2 < 15; i2++) {
        var bit2 = ((f >> i2) & 1) === 1;
        if (i2 < 6) m[i2][8] = bit2;
        else if (i2 < 8) m[i2 + 1][8] = bit2;
        else m[size - 15 + i2][8] = bit2;
      }
      for (var j2 = 0; j2 < 15; j2++) {
        var bit3 = ((f >> j2) & 1) === 1;
        if (j2 < 8) m[8][size - 1 - j2] = bit3;
        else if (j2 < 9) m[8][7] = bit3;
        else m[8][14 - j2] = bit3;
      }
      m[size - 8][8] = true; // 固定暗模块
      return m;
    }

    function penalty(m) {
      var score = 0, r4, c4, i4;
      // 规则1：连续同色
      for (r4 = 0; r4 < size; r4++) {
        var run = 1;
        for (c4 = 1; c4 < size; c4++) {
          if (m[r4][c4] === m[r4][c4 - 1]) run++;
          else { if (run >= 5) score += 3 + (run - 5); run = 1; }
        }
        if (run >= 5) score += 3 + (run - 5);
      }
      for (c4 = 0; c4 < size; c4++) {
        var run2 = 1;
        for (r4 = 1; r4 < size; r4++) {
          if (m[r4][c4] === m[r4 - 1][c4]) run2++;
          else { if (run2 >= 5) score += 3 + (run2 - 5); run2 = 1; }
        }
        if (run2 >= 5) score += 3 + (run2 - 5);
      }
      // 规则2：2x2 同色块
      for (r4 = 0; r4 < size - 1; r4++) {
        for (c4 = 0; c4 < size - 1; c4++) {
          var v0 = m[r4][c4];
          if (v0 === m[r4][c4 + 1] && v0 === m[r4 + 1][c4] && v0 === m[r4 + 1][c4 + 1]) score += 3;
        }
      }
      // 规则3：类定位图形
      var pat1 = [true, false, true, true, true, false, true, false, false, false, false];
      var pat2 = [false, false, false, false, true, false, true, true, true, false, true];
      function match(arr, start, pat) {
        for (var k = 0; k < 11; k++) if (arr[start + k] !== pat[k]) return false;
        return true;
      }
      for (r4 = 0; r4 < size; r4++) {
        var rowArr = m[r4];
        for (i4 = 0; i4 + 11 <= size; i4++) {
          if (match(rowArr, i4, pat1) || match(rowArr, i4, pat2)) score += 40;
        }
      }
      for (c4 = 0; c4 < size; c4++) {
        var colArr = [];
        for (r4 = 0; r4 < size; r4++) colArr.push(m[r4][c4]);
        for (i4 = 0; i4 + 11 <= size; i4++) {
          if (match(colArr, i4, pat1) || match(colArr, i4, pat2)) score += 40;
        }
      }
      // 规则4：黑白比例
      var dark = 0;
      for (r4 = 0; r4 < size; r4++) for (c4 = 0; c4 < size; c4++) if (m[r4][c4]) dark++;
      var pct = dark * 100 / (size * size);
      score += Math.floor(Math.abs(pct - 50) / 5) * 10;
      return score;
    }

    var best = null, bestScore = Infinity;
    for (var mk = 0; mk < 8; mk++) {
      var cand = putFormat(applyMask(mat, mk), mk);
      if (version >= 7) {
        var vb = verBits(version);
        for (var vi2 = 0; vi2 < 18; vi2++) {
          var bvit = ((vb >> vi2) & 1) === 1;
          cand[Math.floor(vi2 / 3)][vi2 % 3 + size - 11] = bvit;
          cand[vi2 % 3 + size - 11][Math.floor(vi2 / 3)] = bvit;
        }
      }
      var sc = penalty(cand);
      if (sc < bestScore) { bestScore = sc; best = cand; }
    }

    return { size: size, modules: best, version: version };
  }

  function matrix(text) { return build(text).modules; }

  function svg(text, opt) {
    opt = opt || {};
    var quiet = opt.quiet == null ? 4 : opt.quiet;
    var m = build(text);
    var n = m.size, total = n + quiet * 2;
    var d = '';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (m.modules[r][c]) d += 'M' + (c + quiet) + ' ' + (r + quiet) + 'h1v1h-1z';
      }
    }
    var color = opt.color || '#0b1a2b';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total +
      '" shape-rendering="crispEdges" width="' + (opt.width || 200) + '" height="' + (opt.width || 200) + '">' +
      '<rect width="' + total + '" height="' + total + '" fill="' + (opt.bg || '#ffffff') + '"/>' +
      '<path d="' + d + '" fill="' + color + '"/></svg>';
  }

  root.QRX = { matrix: matrix, svg: svg, build: build };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.QRX;
})(typeof window !== 'undefined' ? window : globalThis);