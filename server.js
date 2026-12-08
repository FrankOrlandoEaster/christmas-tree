/* ===================================================================
   圣诞留言树 · 后端服务
   零依赖：只需要 Node.js 18+，直接 node server.js 即可
   =================================================================== */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 3210);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'trees.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

/* ---------------- 云端存储（可选，部署到免费托管时必须开） ---------------- */
/* 方式 A：Supabase（PostgREST） */
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_KEY = process.env.SUPABASE_KEY || '';
const SUPABASE_TABLE = process.env.SUPABASE_TABLE || 'xmas_state';
const SUPABASE_MODE = !!(SUPABASE_URL && SUPABASE_KEY);

/* 方式 B：GitHub 仓库（不需要新平台，数据即 git 历史，永久免费） */
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const GITHUB_REPO = process.env.GITHUB_REPO || '';            // 形如 owner/repo
const GITHUB_PATH = process.env.GITHUB_PATH || 'trees.json';
const GITHUB_BRANCH = process.env.GITHUB_BRANCH || 'main';
const GITHUB_API = (process.env.GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');
const GITHUB_MODE = !!(GITHUB_TOKEN && GITHUB_REPO);

const REMOTE = SUPABASE_MODE || GITHUB_MODE;

/* ---------------- 数据层 ---------------- */
let db = { trees: {} };

function loadLocal() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const obj = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (obj && typeof obj === 'object' && obj.trees) db = obj;
    }
  } catch (e) {
    console.error('[警告] 本地数据读取失败：', e.message);
  }
}

function authHeaders() {
  return {
    apikey: SUPABASE_KEY,
    Authorization: 'Bearer ' + SUPABASE_KEY,
    'Content-Type': 'application/json'
  };
}

/* --- GitHub 仓库存储：数据文件即为仓库中的 trees.json，天然版本化、永不丢失 --- */
let ghSha = null;
function ghHeaders() {
  return {
    Authorization: 'Bearer ' + GITHUB_TOKEN,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'xmas-tree-server'
  };
}
async function ghLoad() {
  const url = GITHUB_API + '/repos/' + GITHUB_REPO + '/contents/' + GITHUB_PATH +
    '?ref=' + encodeURIComponent(GITHUB_BRANCH) + '&t=' + Date.now();
  const r = await fetch(url, { headers: ghHeaders() });
  if (r.status === 404) { ghSha = null; return null; }
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 160));
  const j = await r.json();
  ghSha = j.sha;
  const txt = Buffer.from(String(j.content || '').replace(/\s/g, ''), 'base64').toString('utf8');
  if (!txt.trim()) return null;
  return JSON.parse(txt);
}
async function ghSave(payload, depth) {
  depth = depth || 0;
  const url = GITHUB_API + '/repos/' + GITHUB_REPO + '/contents/' + GITHUB_PATH;
  const body = {
    message: 'update ' + new Date().toISOString(),
    content: Buffer.from(JSON.stringify(payload), 'utf8').toString('base64'),
    branch: GITHUB_BRANCH
  };
  if (ghSha) body.sha = ghSha;
  const r = await fetch(url, { method: 'PUT', headers: ghHeaders(), body: JSON.stringify(body) });
  if (r.status === 409 || (r.status === 422 && depth < 2)) {
    await ghLoad();
    return ghSave(payload, depth + 1);
  }
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 160));
  const j = await r.json();
  if (j && j.content && j.content.sha) ghSha = j.content.sha;
}

async function loadRemote() {
  if (GITHUB_MODE) return ghLoad();
  const url = SUPABASE_URL + '/rest/v1/' + SUPABASE_TABLE + '?id=eq.1&select=payload';
  const r = await fetch(url, { headers: authHeaders() });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 160));
  const rows = await r.json();
  if (Array.isArray(rows) && rows.length && rows[0].payload) return rows[0].payload;
  return null;
}

async function saveRemote(payload) {
  if (GITHUB_MODE) return ghSave(payload);
  const url = SUPABASE_URL + '/rest/v1/' + SUPABASE_TABLE;
  const r = await fetch(url, {
    method: 'POST',
    headers: Object.assign(authHeaders(), {
      Prefer: 'resolution=merge-duplicates,return=minimal'
    }),
    body: JSON.stringify([{ id: 1, payload: payload, updated_at: new Date().toISOString() }])
  });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 160));
}

let remoteBusy = false;
let remotePending = null;
function pushRemote(payload) {
  if (!REMOTE) return;
  remotePending = payload;
  if (!remoteBusy) flushRemote();
}
async function flushRemote() {
  if (!remotePending) return;
  remoteBusy = true;
  const data = remotePending;
  remotePending = null;
  try {
    await saveRemote(data);
  } catch (e) {
    console.error('[警告] 云端保存失败，5 秒后重试：', e.message);
    setTimeout(() => {
      if (!remotePending) remotePending = data;
      remoteBusy = false;
      flushRemote();
    }, 5000);
    return;
  }
  remoteBusy = false;
  if (remotePending) flushRemote();
}

let saveTimer = null;

/* 自动快照：每 2 分钟最多留一份，最多留 80 份，防止误删/文件损坏把留言弄丢 */
const KEEP_BACKUPS = 80;
let lastBackupAt = 0;
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function snapshot() {
  const now = Date.now();
  if (now - lastBackupAt < 120000) return;
  lastBackupAt = now;
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const d = new Date();
    const stamp = '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) +
      '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
    fs.writeFileSync(path.join(BACKUP_DIR, 'trees-' + stamp + '.json'), JSON.stringify(db), 'utf8');
    const files = fs.readdirSync(BACKUP_DIR).filter((f) => /^trees-.*\.json$/.test(f)).sort();
    while (files.length > KEEP_BACKUPS) {
      try { fs.unlinkSync(path.join(BACKUP_DIR, files.shift())); } catch (e) {}
    }
  } catch (e) {
    console.error('[警告] 快照失败：', e.message);
  }
}

function persist() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const data = JSON.stringify(db);
    /* 云端优先：部署到免费托管时，容器随时可能被销毁，只有云端才是真存储 */
    if (REMOTE) pushRemote(JSON.parse(data));
    const tmp = DATA_FILE + '.tmp';
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(tmp, data, 'utf8');
    } catch (e) {
      /* 只读文件系统（如免费托管容器）属正常情况，不报错 */
      if (!REMOTE) console.error('[错误] 写临时文件失败：', e.message);
      return;
    }
    /* Windows 上目标文件偶尔被杀毒/索引占用，rename 会 EPERM，这里重试并退化为直接覆盖 */
    let ok = false;
    for (let i = 0; i < 4 && !ok; i++) {
      try {
        fs.renameSync(tmp, DATA_FILE);
        ok = true;
      } catch (e) {
        if (i === 3) {
          try {
            fs.writeFileSync(DATA_FILE, data, 'utf8');
            try { fs.unlinkSync(tmp); } catch (e2) {}
            ok = true;
          } catch (e3) {
            if (!REMOTE) console.error('[错误] 数据保存失败：', e3.message);
          }
        }
      }
    }
    if (ok) snapshot();
  }, 120);
}

function newId(len) {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const buf = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[buf[i] % chars.length];
  return out;
}

/* ---------------- 工具 ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8'
};

function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function sendText(res, code, text, type) {
  res.writeHead(code, {
    'Content-Type': type || 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 64 * 1024) { reject(new Error('请求体过大')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (e) { reject(new Error('数据格式不对')); }
    });
    req.on('error', reject);
  });
}

function clean(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200);
}

function clientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  if (xf) return String(xf).split(',')[0].trim();
  return req.socket.remoteAddress || '';
}

// 简易限流：同一 IP 10 分钟内最多 60 条留言（同一网络下多人一起挂球也不会被卡）
const rateMap = new Map();
function rateOK(ip) {
  const now = Date.now();
  const arr = (rateMap.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (arr.length >= 60) { rateMap.set(ip, arr); return false; }
  arr.push(now);
  rateMap.set(ip, arr);
  if (rateMap.size > 5000) rateMap.clear();
  return true;
}

const IDENTITIES = ['friend', 'close', 'bestie', 'bro', 'lover'];

/* 揭晓时间：2026-12-25 00:00（北京时间）。此前任何人（含树主）都看不到正文 */
const REVEAL_AT = Date.parse(process.env.REVEAL_AT || '2026-12-25T00:00:00+08:00');
function revealed() { return Date.now() >= REVEAL_AT; }

const locCache = new Map();
function maskIp(ip) {
  if (!ip) return '';
  if (ip.indexOf(':') >= 0) return ip.split(':').slice(0, 3).join(':') + ':…';
  const p = ip.split('.');
  return p.length === 4 ? p[0] + '.' + p[1] + '.*.*' : ip;
}
async function lookupLoc(ip) {
  if (!ip || ip === 'unknown' || ip === '::1') return '';
  if (/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) return '内网';
  if (locCache.has(ip)) return locCache.get(ip);
  try {
    const r = await fetch('http://ip-api.com/json/' + encodeURIComponent(ip) +
      '?fields=status,country,regionName,city&lang=zh-CN', { signal: AbortSignal.timeout(2500) });
    const j = await r.json();
    let s = '';
    if (j && j.status === 'success') s = [j.country, j.regionName, j.city].filter(Boolean).join(' ');
    locCache.set(ip, s);
    return s;
  } catch (e) {
    locCache.set(ip, '');
    return '';
  }
}

function publicView(t, isHost) {
  const open = revealed();
  return {
    id: t.id,
    hostName: t.hostName,
    hostAvatar: t.hostAvatar,
    lit: !!t.lit,
    createdAt: t.createdAt,
    isHost: !!isHost,
    revealed: open,
    revealAt: REVEAL_AT,
    messages: (t.messages || []).map((m) => open ? {
      id: m.id, name: m.name, identity: m.identity, avatar: m.avatar,
      text: m.text, slot: m.slot, createdAt: m.createdAt, chars: (m.text || '').length
    } : {
      id: m.id, name: m.name, identity: m.identity, avatar: m.avatar,
      slot: m.slot, createdAt: m.createdAt, chars: (m.text || '').length, locked: true
    })
  };
}

function adminView(t) {
  const open = revealed();
  return {
    id: t.id,
    hostName: t.hostName,
    hostAvatar: t.hostAvatar,
    lit: !!t.lit,
    createdAt: t.createdAt,
    isHost: true,
    revealed: open,
    revealAt: REVEAL_AT,
    messages: (t.messages || []).map((m) => ({
      id: m.id, name: m.name, identity: m.identity, avatar: m.avatar,
      slot: m.slot, createdAt: m.createdAt,
      chars: (m.text || '').length,
      loc: m.loc || '',
      ip: m.ip || '',
      text: open ? m.text : '',
      locked: !open,
      clientId: m.clientId || '',
      ua: m.ua || ''
    }))
  };
}

/* ---------------- 静态文件 ---------------- */
function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    return sendText(res, 403, 'forbidden');
  }
  fs.readFile(filePath, (err, buf) => {
    if (err) {
      // 单页应用兜底
      if (!path.extname(rel)) {
        return fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, b2) => {
          if (e2) return sendText(res, 404, 'not found');
          sendText(res, 200, b2.toString('utf8'), MIME['.html']);
        });
      }
      return sendText(res, 404, 'not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': buf.length,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(buf);
  });
}

/* ---------------- 路由 ---------------- */
async function handleApi(req, res, url) {
  const seg = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const method = req.method.toUpperCase();

  if (seg[0] === 'health') return sendJSON(res, 200, { ok: true, time: Date.now() });

  if (seg[0] === 'trees' && seg.length === 1 && method === 'POST') {
    const body = await readBody(req);
    const hostName = clean(body.hostName, 20);
    const hostAvatar = clean(body.hostAvatar, 40);
    if (!hostName) return sendJSON(res, 400, { ok: false, error: '请填写名字' });

    let id;
    do { id = newId(8); } while (db.trees[id]);

    const tree = {
      id,
      hostName,
      hostAvatar: hostAvatar || 'santa',
      adminKey: newId(20),
      lit: false,
      createdAt: Date.now(),
      messages: []
    };
    db.trees[id] = tree;
    persist();
    return sendJSON(res, 200, { ok: true, id, adminKey: tree.adminKey });
  }

  if (seg[0] === 'trees' && seg[1]) {
    const tree = db.trees[seg[1]];
    const key = url.searchParams.get('key') || '';

    if (!tree) return sendJSON(res, 404, { ok: false, error: '这棵树不存在' });

    // GET /api/trees/:id
    if (seg.length === 2 && method === 'GET') {
      return sendJSON(res, 200, Object.assign({ ok: true }, publicView(tree, key && key === tree.adminKey)));
    }

    // POST /api/trees/:id/messages
    if (seg.length === 3 && seg[2] === 'messages' && method === 'POST') {
      const ip = clientIp(req);
      if (!rateOK(ip)) return sendJSON(res, 429, { ok: false, error: '挂球太频繁啦，歇一会儿再来' });

      const body = await readBody(req);
      const name = clean(body.name, 20);
      const text = clean(body.text, 200);
      const avatar = clean(body.avatar, 40) || 'santa';
      const identity = IDENTITIES.indexOf(body.identity) >= 0 ? body.identity : 'friend';
      if (!name) return sendJSON(res, 400, { ok: false, error: '请填写名字' });
      if (!text) return sendJSON(res, 400, { ok: false, error: '留言不能为空' });
      if (tree.messages.length >= 200) return sendJSON(res, 400, { ok: false, error: '树上已经挂满了' });

      const used = new Set(tree.messages.map((m) => m.slot));
      let slot = 0;
      while (used.has(slot)) slot++;

      const loc = await lookupLoc(ip);
      const msg = {
        id: newId(10),
        name,
        identity,
        avatar,
        text,
        slot,
        createdAt: Date.now(),
        ip: maskIp(ip),
        loc: loc,
        clientId: clean(body.clientId, 40),
        ua: clean(req.headers['user-agent'] || '', 120)
      };
      tree.messages.push(msg);
      persist();
      return sendJSON(res, 200, {
        ok: true,
        message: { id: msg.id, name, identity, avatar, text, slot, createdAt: msg.createdAt }
      });
    }

    // POST /api/trees/:id/light
    if (seg.length === 3 && seg[2] === 'light' && method === 'POST') {
      const body = await readBody(req);
      if (body.adminKey !== tree.adminKey) return sendJSON(res, 403, { ok: false, error: '只有树主能点灯' });
      tree.lit = true;
      tree.litAt = Date.now();
      persist();
      return sendJSON(res, 200, { ok: true, lit: true });
    }

    // GET /api/trees/:id/admin
    if (seg.length === 3 && seg[2] === 'admin' && method === 'GET') {
      if (key !== tree.adminKey) return sendJSON(res, 403, { ok: false, error: '需要树主链接' });
      return sendJSON(res, 200, Object.assign({ ok: true }, adminView(tree)));
    }

    // GET /api/trees/:id/messages.csv
    if (seg.length === 3 && seg[2] === 'messages.csv' && method === 'GET') {
      if (key !== tree.adminKey) return sendJSON(res, 403, { ok: false, error: '需要树主链接' });
      if (!revealed()) return sendJSON(res, 403, { ok: false, error: '留言要到 12 月 25 日 00:00 才揭晓，届时才能导出' });
      const rows = [['序号', '名字', '身份', '留言', '挂上时间', '位置编号']];
      const label = { friend: '朋友', close: '很好的朋友', bestie: '死党', bro: '兄弟', lover: '对象' };
      tree.messages.slice().sort((a, b) => a.slot - b.slot).forEach((m, i) => {
        rows.push([
          i + 1, m.name, label[m.identity] || '朋友', m.text,
          new Date(m.createdAt).toLocaleString('zh-CN', { hour12: false }), m.slot + 1
        ]);
      });
      const csv = '\ufeff' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="xmas-messages.csv"',
        'Cache-Control': 'no-store'
      });
      return res.end(csv);
    }

    // DELETE /api/trees/:id/messages/:mid
    if (seg.length === 4 && seg[2] === 'messages' && method === 'DELETE') {
      if (key !== tree.adminKey) return sendJSON(res, 403, { ok: false, error: '需要树主链接' });
      const before = tree.messages.length;
      tree.messages = tree.messages.filter((m) => m.id !== seg[3]);
      if (tree.messages.length === before) return sendJSON(res, 404, { ok: false, error: '没有这条留言' });
      persist();
      return sendJSON(res, 200, { ok: true });
    }

    return sendJSON(res, 404, { ok: false, error: '接口不存在' });
  }

  return sendJSON(res, 404, { ok: false, error: '接口不存在' });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));

  res.setHeader('Referrer-Policy', 'no-referrer');
  // 允许把静态页面放到别处（甚至双击打开）后指向这台后端
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch((e) => {
      if (!res.headersSent) sendJSON(res, 500, { ok: false, error: e.message || '服务异常' });
    });
    return;
  }

  serveStatic(req, res, decodeURIComponent(url.pathname));
});

/* 先载入数据（云端优先），再开始监听 */
(async function boot() {
  loadLocal();
  if (REMOTE) {
    try {
      const remote = await loadRemote();
      if (remote && remote.trees) {
        db = remote;
        console.log('[数据] 已从云端载入 ' + Object.keys(db.trees).length + ' 棵树');
      } else {
        console.log('[数据] 云端还没有数据，把当前本地数据推上去');
        pushRemote(db);
      }
    } catch (e) {
      console.error('[警告] 云端读取失败，暂用本地数据：', e.message);
    }
  }

  server.listen(PORT, HOST, () => {
    console.log('');
    console.log('  🎄  圣诞留言树已启动');
    console.log('  --------------------------------------------------');
    console.log('  本机访问：  http://localhost:' + PORT);
    console.log('  数据来源：  ' + (GITHUB_MODE ? 'GitHub 仓库（' + GITHUB_REPO + '/' + GITHUB_PATH + '）'
      : SUPABASE_MODE ? '云端数据库（' + SUPABASE_URL + '）' : '本地文件'));
    console.log('  本地缓存：  ' + DATA_FILE);
    console.log('  停止服务：  Ctrl + C');
    console.log('  --------------------------------------------------');
    console.log('');
  });
})();

process.on('SIGINT', () => {
  console.log('\n正在保存数据…');
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(db), 'utf8');
  } catch (e) { }
  process.exit(0);
});