/* 圣诞留言树 · Netlify Functions 版后端
 * 与 server.js 接口完全一致，数据存 Supabase（单行表存整份 JSON）。
 * 每个请求都从云端读最新数据、改完立即写回，因此函数实例被销毁也不会丢数据。
 */

const crypto = require('crypto');

const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SB_KEY = process.env.SUPABASE_KEY || '';
const SB_TABLE = process.env.SUPABASE_TABLE || 'xmas_state';

const IDENTITIES = ['friend', 'close', 'bestie', 'bro', 'lover'];

/* 揭晓时间：2026-12-25 00:00（北京时间）。在此之前任何人都看不到留言正文，
   包括树主。时间判断在服务端做，前端改本地时间也没用。 */
const REVEAL_AT = Date.parse(process.env.REVEAL_AT || '2026-12-25T00:00:00+08:00');
function revealed() { return Date.now() >= REVEAL_AT; }

/* IP 归属地：写入留言时解析一次并存在记录里 */
const locCache = new Map();
function maskIp(ip) {
  if (!ip) return '';
  if (ip.indexOf(':') >= 0) return ip.split(':').slice(0, 3).join(':') + ':…';
  const p = ip.split('.');
  return p.length === 4 ? p[0] + '.' + p[1] + '.*.*' : ip;
}
async function lookupLoc(ip) {
  if (!ip || ip === 'unknown') return '';
  if (/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) return '内网';
  if (locCache.has(ip)) return locCache.get(ip);
  try {
    const r = await fetch('http://ip-api.com/json/' + encodeURIComponent(ip) +
      '?fields=status,country,regionName,city&lang=zh-CN', { signal: AbortSignal.timeout(2500) });
    const j = await r.json();
    let s = '';
    if (j && j.status === 'success') {
      s = [j.country, j.regionName, j.city].filter(Boolean).join(' ');
    }
    locCache.set(ip, s);
    return s;
  } catch (e) {
    locCache.set(ip, '');
    return '';
  }
}

/* ---------------- 云端读写 ---------------- */
function sbHeaders() {
  return {
    apikey: SB_KEY,
    Authorization: 'Bearer ' + SB_KEY,
    'Content-Type': 'application/json',
    'User-Agent': 'xmas-tree-server'
  };
}

async function loadDB() {
  if (!SB_URL || !SB_KEY) return { trees: {} };
  const url = SB_URL + '/rest/v1/' + SB_TABLE + '?id=eq.1&select=payload';
  const r = await fetch(url, { headers: sbHeaders() });
  if (!r.ok) throw new Error('云端读取失败 HTTP ' + r.status);
  const rows = await r.json();
  if (Array.isArray(rows) && rows.length && rows[0].payload) {
    const p = rows[0].payload;
    if (p && typeof p === 'object' && p.trees) return p;
  }
  return { trees: {} };
}

async function saveDB(db) {
  if (!SB_URL || !SB_KEY) throw new Error('未配置云端数据库');
  const url = SB_URL + '/rest/v1/' + SB_TABLE;
  const r = await fetch(url, {
    method: 'POST',
    headers: Object.assign(sbHeaders(), { Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify([{ id: 1, payload: db, updated_at: new Date().toISOString() }])
  });
  if (!r.ok) throw new Error('云端保存失败 HTTP ' + r.status + ' ' + (await r.text()).slice(0, 120));
}

/* ---------------- 工具 ---------------- */
function newId(len) {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const buf = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[buf[i] % chars.length];
  return out;
}

function clean(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200);
}

function json(code, obj) {
  return {
    statusCode: code,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff'
    },
    body: JSON.stringify(obj)
  };
}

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
      clientId: m.clientId || '', ua: m.ua || ''
    }))
  };
}

/* ---------------- 路由 ---------------- */
exports.handler = async (event) => {
  const raw = event.path || event.rawUrl || '';
  const idx = raw.indexOf('/api/');
  const tail = idx >= 0 ? raw.slice(idx + 4) : '';
  const cleanTail = tail.split('?')[0];
  const seg = cleanTail.split('/').filter(Boolean);
  const qs = event.queryStringParameters || {};
  const method = (event.httpMethod || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      },
      body: ''
    };
  }

  try {
    if (seg[0] === 'health') {
      return json(200, { ok: true, time: Date.now(), store: SB_URL ? 'supabase' : 'none' });
    }

    const body = event.body
      ? (event.isBase64Encoded
        ? JSON.parse(Buffer.from(event.body, 'base64').toString('utf8'))
        : JSON.parse(event.body))
      : {};

    const db = await loadDB();

    /* 建树 */
    if (seg[0] === 'trees' && seg.length === 1 && method === 'POST') {
      const hostName = clean(body.hostName, 20);
      const hostAvatar = clean(body.hostAvatar, 40);
      if (!hostName) return json(400, { ok: false, error: '请填写名字' });

      let id;
      do { id = newId(8); } while (db.trees[id]);

      const tree = {
        id, hostName, hostAvatar: hostAvatar || 'santa',
        adminKey: newId(20), lit: false, createdAt: Date.now(), messages: []
      };
      db.trees[id] = tree;
      await saveDB(db);
      return json(200, { ok: true, id, adminKey: tree.adminKey });
    }

    if (seg[0] === 'trees' && seg[1]) {
      const tree = db.trees[seg[1]];
      const key = qs.key || '';

      if (!tree) return json(404, { ok: false, error: '这棵树不存在' });

      /* 取树 */
      if (seg.length === 2 && method === 'GET') {
        return json(200, Object.assign({ ok: true }, publicView(tree, key && key === tree.adminKey)));
      }

      /* 树主后台 */
      if (seg.length === 3 && seg[2] === 'admin' && method === 'GET') {
        if (key !== tree.adminKey) return json(403, { ok: false, error: '需要树主链接' });
        return json(200, Object.assign({ ok: true }, adminView(tree)));
      }

      /* 挂球 */
      if (seg.length === 3 && seg[2] === 'messages' && method === 'POST') {
        const ip = (event.headers['x-nf-client-connection-ip'] ||
          (event.headers['x-forwarded-for'] || '').split(',')[0] || '').trim() || 'unknown';
        if (!rateOK(ip)) return json(429, { ok: false, error: '挂球太频繁啦，歇一会儿再来' });

        const name = clean(body.name, 20);
        const text = clean(body.text, 200);
        const avatar = clean(body.avatar, 40) || 'santa';
        const identity = IDENTITIES.indexOf(body.identity) >= 0 ? body.identity : 'friend';
        if (!name) return json(400, { ok: false, error: '请填写名字' });
        if (!text) return json(400, { ok: false, error: '留言不能为空' });
        if (tree.messages.length >= 200) return json(400, { ok: false, error: '树上已经挂满了' });

        const used = new Set(tree.messages.map((m) => m.slot));
        let slot = 0;
        while (used.has(slot)) slot++;

        const loc = await lookupLoc(ip);

        const msg = {
          id: newId(10), name, identity, avatar, text, slot,
          createdAt: Date.now(),
          ip: maskIp(ip),
          loc: loc,
          clientId: clean(body.clientId, 40),
          ua: clean(event.headers['user-agent'] || '', 120)
        };
        tree.messages.push(msg);
        await saveDB(db);
        return json(200, {
          ok: true,
          message: { id: msg.id, name, identity, avatar, text, slot, createdAt: msg.createdAt }
        });
      }

      /* 点灯 */
      if (seg.length === 3 && seg[2] === 'light' && method === 'POST') {
        if (body.adminKey !== tree.adminKey) return json(403, { ok: false, error: '只有树主能点灯' });
        tree.lit = true;
        tree.litAt = Date.now();
        await saveDB(db);
        return json(200, { ok: true, lit: true });
      }

      /* 导出 CSV */
      if (seg.length === 3 && seg[2] === 'messages.csv' && method === 'GET') {
        if (key !== tree.adminKey) return json(403, { ok: false, error: '需要树主链接' });
        if (!revealed()) return json(403, { ok: false, error: '留言要到 12 月 25 日 00:00 才揭晓，届时才能导出' });
        const rows = [['序号', '名字', '身份', '留言', '挂上时间', '位置编号']];
        const label = { friend: '朋友', close: '很好的朋友', bestie: '死党', bro: '兄弟', lover: '对象' };
        tree.messages.slice().sort((a, b) => a.slot - b.slot).forEach((m, i) => {
          rows.push([
            i + 1, m.name, label[m.identity] || '朋友', m.text,
            new Date(m.createdAt).toLocaleString('zh-CN', { hour12: false }), m.slot + 1
          ]);
        });
        const csv = '\ufeff' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="xmas-messages.csv"',
            'Cache-Control': 'no-store'
          },
          body: csv
        };
      }

      /* 删留言 */
      if (seg.length === 4 && seg[2] === 'messages' && method === 'DELETE') {
        if (key !== tree.adminKey) return json(403, { ok: false, error: '需要树主链接' });
        const before = tree.messages.length;
        tree.messages = tree.messages.filter((m) => m.id !== seg[3]);
        if (tree.messages.length === before) return json(404, { ok: false, error: '没有这条留言' });
        await saveDB(db);
        return json(200, { ok: true });
      }

      return json(404, { ok: false, error: '接口不存在' });
    }

    return json(404, { ok: false, error: '接口不存在' });
  } catch (e) {
    return json(500, { ok: false, error: e.message || '服务异常' });
  }
};