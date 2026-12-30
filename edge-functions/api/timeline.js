// 请在 EdgeOne Pages 环境变量中设置 LOVE_AUTH_HASHES（由 sync_love_data.py 输出，逗号分隔）
const DEFAULT_AUTH_HASHES = [];
const KV_KEY = 'love_timeline_nodes_v1';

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
    const raw = await storage.read(KV_KEY);
    let items = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) items = parsed;
    }

    if (method === 'GET') {
      return jsonRes({ ok: true, items, backend: storage.backend });
    }

    if (method === 'POST') {
      const body = await request.json();
      const title = String(body?.title || '').trim().slice(0, 120);
      const startDate = String(body?.startDate || '').trim().slice(0, 20);
      if (!title || !startDate) {
        return jsonRes({ ok: false, error: '缺少标题或日期' }, 400);
      }
      const dateMode = body?.dateMode === 'range' ? 'range' : 'single';
      const endDate =
        dateMode === 'range' && body?.endDate ? String(body.endDate).trim().slice(0, 20) : startDate;

      const item = {
        id: `tl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        dateMode,
        startDate,
        endDate,
        timeTag: String(body?.timeTag || '').trim().slice(0, 40),
        title,
        tag: String(body?.tag || '星光记录').trim().slice(0, 24),
        icon: String(body?.icon || '✨').trim().slice(0, 8),
        summary: String(body?.summary || '').trim().slice(0, 2000),
        timeStr: beijingNowStr(),
        createdAt: new Date().toISOString(),
      };
      items = [item, ...items].slice(0, 500);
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
