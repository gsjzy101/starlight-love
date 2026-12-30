// 请在 EdgeOne Pages 环境变量中设置 LOVE_AUTH_HASHES（由 sync_love_data.py 输出，逗号分隔）
const DEFAULT_AUTH_HASHES = [];
const KV_KEY = 'love_letters_v1';
const RECEIPTS_KEY = 'love_letter_receipts_v1';

function beijingNowStr() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}

function jsonRes(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyAuth(request, env) {
  const token = (request.headers.get('X-Love-Token') || '').trim();
  if (!token) return false;
  const hashed = await sha256Hex(token);
  const envHashes = (env?.LOVE_AUTH_HASHES || globalThis.LOVE_AUTH_HASHES || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowed = envHashes.length > 0 ? envHashes : DEFAULT_AUTH_HASHES;
  return allowed.includes(hashed);
}

function getEnv(context, key) {
  const v = context?.env?.[key] ?? globalThis?.[key] ?? '';
  return typeof v === 'string' ? v.trim() : '';
}

function getKv(context) {
  try {
    if (typeof LOVE_KV !== 'undefined' && LOVE_KV) return LOVE_KV;
  } catch {
    // ignore
  }
  return globalThis.LOVE_KV || context?.env?.LOVE_KV || null;
}

function resolveStorage(context) {
  const upstashUrl = getEnv(context, 'UPSTASH_REDIS_REST_URL').replace(/\/+$/, '');
  const upstashToken = getEnv(context, 'UPSTASH_REDIS_REST_TOKEN');
  if (upstashUrl && upstashToken) {
    return {
      backend: 'upstash',
      async read(key) {
        const res = await fetch(upstashUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${upstashToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(['GET', key]),
        });
        if (!res.ok) throw new Error(`Upstash GET ${res.status}`);
        const data = await res.json();
        return typeof data?.result === 'string' ? data.result : null;
      },
      async readMany(keys) {
        const out = {};
        for (const k of keys) {
          out[k] = await this.read(k);
        }
        return out;
      },
      async write(key, valueStr) {
        const res = await fetch(upstashUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${upstashToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(['SET', key, valueStr]),
        });
        if (!res.ok) throw new Error(`Upstash SET ${res.status}`);
      },
    };
  }

  const gistId = getEnv(context, 'LOVE_GIST_ID');
  const gistToken = getEnv(context, 'LOVE_GIST_TOKEN') || getEnv(context, 'GITHUB_TOKEN');
  if (gistId && gistToken) {
    const headers = {
      Authorization: `Bearer ${gistToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'heshu-yangtong-love-edgeone/1.0',
    };
    return {
      backend: 'gist',
      async read(key) {
        const fileName = `${key}.json`;
        const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}?_t=${Date.now()}`, {
          method: 'GET',
          headers,
        });
        if (!res.ok) throw new Error(`Gist GET ${res.status}`);
        const data = await res.json();
        const file = data?.files?.[fileName];
        if (!file) return null;
        if (file.truncated && file.raw_url) {
          const rawRes = await fetch(file.raw_url, { headers: { 'User-Agent': headers['User-Agent'] } });
          if (!rawRes.ok) throw new Error(`Gist raw GET ${rawRes.status}`);
          return await rawRes.text();
        }
        return typeof file.content === 'string' ? file.content : null;
      },
      async readMany(keys) {
        const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}?_t=${Date.now()}`, {
          method: 'GET',
          headers,
        });
        if (!res.ok) throw new Error(`Gist GET ${res.status}`);
        const data = await res.json();
        const out = {};
        for (const k of keys) {
          const file = data?.files?.[`${k}.json`];
          if (!file) {
            out[k] = null;
          } else if (file.truncated && file.raw_url) {
            const rawRes = await fetch(file.raw_url, { headers: { 'User-Agent': headers['User-Agent'] } });
            out[k] = rawRes.ok ? await rawRes.text() : null;
          } else {
            out[k] = typeof file.content === 'string' ? file.content : null;
          }
        }
        return out;
      },
      async write(key, valueStr) {
        const fileName = `${key}.json`;
        const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
          method: 'PATCH',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            files: {
              [fileName]: {
                content: valueStr || '[]',
              },
            },
          }),
        });
        if (!res.ok) throw new Error(`Gist PATCH ${res.status}`);
      },
    };
  }

  const kv = getKv(context);
  if (kv) {
    return {
      backend: 'kv',
      async read(key) {
        return await kv.get(key);
      },
      async readMany(keys) {
        const out = {};
        for (const k of keys) {
          out[k] = await kv.get(k);
        }
        return out;
      },
      async write(key, valueStr) {
        await kv.put(key, valueStr);
      },
    };
  }

  return null;
}

export async function onRequest(context) {
  const { request, env } = context;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  if (!(await verifyAuth(request, env))) {
    return jsonRes({ ok: false, error: 'Unauthorized' }, 401);
  }

  const storage = resolveStorage(context);
  if (!storage) {
    return jsonRes({ ok: false, kvMissing: true, error: 'Storage backend not configured' }, 503);
  }

  try {
    const rawMap = await storage.readMany([KV_KEY, RECEIPTS_KEY]);
    let items = [];
    if (rawMap[KV_KEY]) {
      const parsed = JSON.parse(rawMap[KV_KEY]);
      if (Array.isArray(parsed)) items = parsed;
    }
    let receipts = {};
    if (rawMap[RECEIPTS_KEY]) {
      try {
        const pr = JSON.parse(rawMap[RECEIPTS_KEY]);
        if (pr && typeof pr === 'object' && !Array.isArray(pr)) receipts = pr;
      } catch {
        receipts = {};
      }
    }

    if (method === 'GET') {
      return jsonRes({ ok: true, items, receipts, backend: storage.backend });
    }

    if (method === 'PATCH') {
      const body = await request.json();
      const letterId = String(body?.letterId || '').trim().slice(0, 80);
      if (!letterId) return jsonRes({ ok: false, error: '缺少 letterId' }, 400);
      if (receipts[letterId]) {
        return jsonRes({ ok: true, receipt: receipts[letterId], receipts, alreadySigned: true, backend: storage.backend });
      }
      const signedByRole = body?.signedByRole === 'she' ? 'she' : 'he';
      const signedByName = String(body?.signedByName || (signedByRole === 'she' ? '杨桐' : '何树')).trim().slice(0, 30);
      const rawTime = String(body?.signedAt || '').trim().slice(0, 32);
      const signedAt = /\d{2}:\d{2}:\d{2}/.test(rawTime) ? rawTime : beijingNowStr();
      const receipt = {
        signedAt,
        signedByRole,
        signedByName,
        createdAt: new Date().toISOString(),
      };
      receipts[letterId] = receipt;
      await storage.write(RECEIPTS_KEY, JSON.stringify(receipts));
      return jsonRes({ ok: true, receipt, receipts, alreadySigned: false, backend: storage.backend });
    }

    if (method === 'POST') {
      const body = await request.json();
      if (body?.action === 'sign') {
        const letterId = String(body?.letterId || '').trim().slice(0, 80);
        if (!letterId) return jsonRes({ ok: false, error: '缺少 letterId' }, 400);
        if (receipts[letterId]) {
          return jsonRes({ ok: true, receipt: receipts[letterId], receipts, alreadySigned: true, backend: storage.backend });
        }
        const signedByRole = body?.signedByRole === 'she' ? 'she' : 'he';
        const signedByName = String(body?.signedByName || (signedByRole === 'she' ? '杨桐' : '何树')).trim().slice(0, 30);
        const rawTime = String(body?.signedAt || '').trim().slice(0, 32);
        const signedAt = /\d{2}:\d{2}:\d{2}/.test(rawTime) ? rawTime : beijingNowStr();
        const receipt = {
          signedAt,
          signedByRole,
          signedByName,
          createdAt: new Date().toISOString(),
        };
        receipts[letterId] = receipt;
        await storage.write(RECEIPTS_KEY, JSON.stringify(receipts));
        return jsonRes({ ok: true, receipt, receipts, alreadySigned: false, backend: storage.backend });
      }
      const title = String(body?.title || '').trim().slice(0, 120);
      const content = String(body?.content || '').trim().slice(0, 50000);
      if (!title || !content) {
        return jsonRes({ ok: false, error: '标题和正文不能为空' }, 400);
      }
      const senderRole = body?.senderRole === 'he' || body?.senderRole === 'she' ? body.senderRole : '';
      const nowBj = beijingNowStr();
      const rawTime = String(body?.timeStr || body?.date || '').trim().slice(0, 32);
      const sentTime = /\d{2}:\d{2}:\d{2}/.test(rawTime) ? rawTime : nowBj;
      const item = {
        id: `lt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title,
        author: String(body?.author || '何树').trim().slice(0, 40),
        ...(senderRole ? { senderRole } : {}),
        recipient: String(body?.recipient || '杨桐').trim().slice(0, 40),
        date: sentTime,
        timeStr: sentTime,
        stamp: String(body?.stamp || '何树 ♥ 杨桐').slice(0, 40),
        content,
        createdAt: new Date().toISOString(),
      };
      items = [item, ...items].slice(0, 200);
      await storage.write(KV_KEY, JSON.stringify(items));
      return jsonRes({ ok: true, item, items, backend: storage.backend }, 201);
    }

    if (method === 'DELETE') {
      const url = new URL(request.url);
      const id = (url.searchParams.get('id') || '').trim();
      if (!id) return jsonRes({ ok: false, error: '缺少 id' }, 400);
      items = items.filter((x) => x.id !== id);
      await storage.write(KV_KEY, JSON.stringify(items));
      return jsonRes({ ok: true, items, backend: storage.backend });
    }

    return jsonRes({ ok: false, error: 'Method Not Allowed' }, 405);
  } catch (err) {
    return jsonRes({ ok: false, error: err?.message || 'Internal Error' }, 500);
  }
}
