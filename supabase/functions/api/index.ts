// 圣诞留言树 · Supabase Edge Function 版后端
// 与 server.js 的接口完全一致，数据存 Supabase 表 xmas_state 的单行 JSON。
// 部署：supabase functions deploy api --project-ref <ref> --no-verify-jwt

const SB_URL = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
  Deno.env.get('SUPABASE_SECRET_KEY') || '';
const SB_TABLE = Deno.env.get('SUPABASE_TABLE') || 'xmas_state';

const IDENTITIES = ['friend', 'close', 'bestie', 'bro', 'lover'];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function sbHeaders() {
  return {
    apikey: SB_KEY,
    Authorization: 'Bearer ' + SB_KEY,
    'Content-Type': 'application/json',
    'User-Agent': 'xmas-tree-server'
  };
}

type DB = { trees: Record<string, any> };

async function loadDB(): Promise<DB> {
  const url = SB_URL + '/rest/v1/' + SB_TABLE + '?id=eq.1&select=payload';
  const r = await fetch(url, { headers: sbHeaders() });
  if (!r.ok) throw new Error('云端读取失败 HTTP ' + r.status);
  const rows = await r.json();
  if (Array.isArray(rows) && rows.length && rows[0].payload) {
    const p = rows[0].payload;
    if (p && typeof p === 'object' && p.trees) return p as DB;
  }
  return { trees: {} };
}

async function saveDB(db: DB) {
  const url = SB_URL + '/rest/v1/' + SB_TABLE;
  const r = await fetch(url, {
    method: 'POST',
    headers: Object.assign(sbHeaders(), { Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify([{ id: 1, payload: db, updated_at: new Date().toISOString() }])
  });
  if (!r.ok) throw new Error('云端保存失败 HTTP ' + r.status + ' ' + (await r.text()).slice(0, 120));
}

function newId(len: number) {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const buf = new Uint8Array(len);
  crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[buf[i] % chars.length];
  return out;
}

function clean(v: unknown, max = 200) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function json(code: number, obj: unknown) {
  return new Response(JSON.stringify(obj), {
    status: code,
    headers: Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }, CORS)
  });
}

const rateMap = new Map<string, number[]>();
function rateOK(ip: string) {
  const now = Date.now();
  const arr = (rateMap.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (arr.length >= 60) { rateMap.set(ip, arr); return false; }
  arr.push(now);
  rateMap.set(ip, arr);
  if (rateMap.size > 5000) rateMap.clear();
  return true;
}

function publicView(t: any, isHost: boolean) {
  return {
    id: t.id,
    hostName: t.hostName,
    hostAvatar: t.hostAvatar,
    lit: !!t.lit,
    createdAt: t.createdAt,
    isHost: !!isHost,
    messages: (t.messages || []).map((m: any) => ({
      id: m.id, name: m.name, identity: m.identity, avatar: m.avatar,
      text: m.text, slot: m.slot, createdAt: m.createdAt
    }))
  };
}

function adminView(t: any) {
  return {
    id: t.id,
    hostName: t.hostName,
    hostAvatar: t.hostAvatar,
    lit: !!t.lit,
    createdAt: t.createdAt,
    isHost: true,
    messages: (t.messages || []).map((m: any) => ({
      id: m.id, name: m.name, identity: m.identity, avatar: m.avatar,
      text: m.text, slot: m.slot, createdAt: m.createdAt,
      clientId: m.clientId || '', ua: m.ua || ''
    }))
  };
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const method = req.method.toUpperCase();

  if (method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  // 路径 /functions/v1/api/trees/xxx -> trees/xxx
  const marker = '/api';
  const rawPath = url.pathname;
  const at = rawPath.indexOf(marker);
  const tail = at >= 0 ? rawPath.slice(at + marker.length) : '';
  const seg = tail.split('/').filter(Boolean);
  const key = url.searchParams.get('key') || '';

  try {
    if (seg[0] === 'health') {
      return json(200, { ok: true, time: Date.now(), store: SB_URL ? 'supabase' : 'none' });
    }

    let body: any = {};
    if (method === 'POST' || method === 'PUT' || method === 'DELETE') {
      const txt = await req.text();
      if (txt) { try { body = JSON.parse(txt); } catch { body = {}; } }
    }

    const db = await loadDB();

    /* 建树 */
    if (seg[0] === 'trees' && seg.length === 1 && method === 'POST') {
      const hostName = clean(body.hostName, 20);
      const hostAvatar = clean(body.hostAvatar, 40);
      if (!hostName) return json(400, { ok: false, error: '请填写名字' });

      let id = '';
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
      if (!tree) return json(404, { ok: false, error: '这棵树不存在' });

      if (seg.length === 2 && method === 'GET') {
        return json(200, Object.assign({ ok: true }, publicView(tree, !!key && key === tree.adminKey)));
      }

      if (seg.length === 3 && seg[2] === 'admin' && method === 'GET') {
        if (key !== tree.adminKey) return json(403, { ok: false, error: '需要树主链接' });
        return json(200, Object.assign({ ok: true }, adminView(tree)));
      }

      if (seg.length === 3 && seg[2] === 'messages' && method === 'POST') {
        const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
        if (!rateOK(ip)) return json(429, { ok: false, error: '挂球太频繁啦，歇一会儿再来' });

        const name = clean(body.name, 20);
        const text = clean(body.text, 200);
        const avatar = clean(body.avatar, 40) || 'santa';
        const identity = IDENTITIES.indexOf(body.identity) >= 0 ? body.identity : 'friend';
        if (!name) return json(400, { ok: false, error: '请填写名字' });
        if (!text) return json(400, { ok: false, error: '留言不能为空' });
        if (tree.messages.length >= 200) return json(400, { ok: false, error: '树上已经挂满了' });

        const used = new Set(tree.messages.map((m: any) => m.slot));
        let slot = 0;
        while (used.has(slot)) slot++;

        const msg = {
          id: newId(10), name, identity, avatar, text, slot,
          createdAt: Date.now(),
          clientId: clean(body.clientId, 40),
          ua: clean(req.headers.get('user-agent') || '', 120)
        };
        tree.messages.push(msg);
        await saveDB(db);
        return json(200, {
          ok: true,
          message: { id: msg.id, name, identity, avatar, text, slot, createdAt: msg.createdAt }
        });
      }

      if (seg.length === 3 && seg[2] === 'light' && method === 'POST') {
        if (body.adminKey !== tree.adminKey) return json(403, { ok: false, error: '只有树主能点灯' });
        tree.lit = true;
        tree.litAt = Date.now();
        await saveDB(db);
        return json(200, { ok: true, lit: true });
      }

      if (seg.length === 3 && seg[2] === 'messages.csv' && method === 'GET') {
        if (key !== tree.adminKey) return json(403, { ok: false, error: '需要树主链接' });
        const rows: any[][] = [['序号', '名字', '身份', '留言', '挂上时间', '位置编号']];
        const label: Record<string, string> = { friend: '朋友', close: '很好的朋友', bestie: '死党', bro: '兄弟', lover: '对象' };
        tree.messages.slice().sort((a: any, b: any) => a.slot - b.slot).forEach((m: any, i: number) => {
          rows.push([
            i + 1, m.name, label[m.identity] || '朋友', m.text,
            new Date(m.createdAt).toLocaleString('zh-CN', { hour12: false }), m.slot + 1
          ]);
        });
        const csv = '\ufeff' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
        return new Response(csv, {
          status: 200,
          headers: Object.assign({
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="xmas-messages.csv"',
            'Cache-Control': 'no-store'
          }, CORS)
        });
      }

      if (seg.length === 4 && seg[2] === 'messages' && method === 'DELETE') {
        if (key !== tree.adminKey) return json(403, { ok: false, error: '需要树主链接' });
        const before = tree.messages.length;
        tree.messages = tree.messages.filter((m: any) => m.id !== seg[3]);
        if (tree.messages.length === before) return json(404, { ok: false, error: '没有这条留言' });
        await saveDB(db);
        return json(200, { ok: true });
      }

      return json(404, { ok: false, error: '接口不存在' });
    }

    return json(404, { ok: false, error: '接口不存在' });
  } catch (e) {
    return json(500, { ok: false, error: (e as Error).message || '服务异常' });
  }
});