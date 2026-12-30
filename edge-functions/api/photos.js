// 请在 EdgeOne Pages 环境变量中设置 LOVE_AUTH_HASHES（由 sync_love_data.py 输出，逗号分隔）
const DEFAULT_AUTH_HASHES = [];
const KV_KEY = 'love_photos_v1';
const DEFAULT_HIDDEN_IDS = [];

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
                content: valueStr || '{}',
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

function normalizeState(parsed) {
  const hiddenIds = Array.isArray(parsed?.hiddenIds)
    ? Array.from(new Set(parsed.hiddenIds.map((x) => String(x || '').trim()).filter(Boolean)))
    : [...DEFAULT_HIDDEN_IDS];
  const captions =
    parsed?.captions && typeof parsed.captions === 'object' && !Array.isArray(parsed.captions)
      ? parsed.captions
      : {};
  const customPhotos = Array.isArray(parsed?.customPhotos) ? parsed.customPhotos : [];
  return { hiddenIds, captions, customPhotos };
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
    let parsed = null;
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
    }
    const state = normalizeState(parsed);

    if (method === 'GET') {
      return jsonRes({ ok: true, data: state, backend: storage.backend });
    }

    if (method === 'POST') {
      const body = await request.json();
      const action = String(body?.action || 'add').trim();

      if (action === 'batchDelete') {
        const customIds = new Set(
          (Array.isArray(body?.customIds) ? body.customIds : []).map((x) => String(x || '').trim()).filter(Boolean)
        );
        const hideMediaIds = (Array.isArray(body?.hideMediaIds) ? body.hideMediaIds : [])
          .map((x) => String(x || '').trim())
          .filter(Boolean);

        state.customPhotos = state.customPhotos.filter((p) => !customIds.has(p.id));
        const nextHidden = new Set(state.hiddenIds);
        for (const mid of hideMediaIds) nextHidden.add(mid);
        state.hiddenIds = Array.from(nextHidden);

        await storage.write(KV_KEY, JSON.stringify(state));
        return jsonRes({ ok: true, data: state, backend: storage.backend });
      }

      if (action === 'caption') {
        const targetId = String(body?.id || '').trim();
        const isCustom = Boolean(body?.isCustom);
        const caption = String(body?.caption || '').trim().slice(0, 300);
        if (!targetId) return jsonRes({ ok: false, error: '缺少照片标识' }, 400);

        if (isCustom) {
          state.customPhotos = state.customPhotos.map((p) => (p.id === targetId ? { ...p, caption } : p));
        } else {
          if (caption) state.captions[targetId] = caption;
          else delete state.captions[targetId];
        }
        await storage.write(KV_KEY, JSON.stringify(state));
        return jsonRes({ ok: true, data: state, backend: storage.backend });
      }

      // Default: add custom uploaded photo
      const dataUrl = String(body?.dataUrl || '').trim();
      if (!dataUrl.startsWith('data:image/') || dataUrl.length > 750000) {
        return jsonRes({ ok: false, error: '图片格式无效或体积过大（请压缩后重试）' }, 400);
      }
      const caption = String(body?.caption || '').trim().slice(0, 300);
      const senderRole = body?.senderRole === 'he' || body?.senderRole === 'she' ? body.senderRole : 'he';
      const nowBj = beijingNowStr();
      const rawTime = String(body?.timeStr || '').trim().slice(0, 32);
      const timeStr = /\d{2}:\d{2}:\d{2}/.test(rawTime) ? rawTime : nowBj;

      const item = {
        id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        dataUrl,
        caption,
        author: String(body?.author || (senderRole === 'she' ? '杨桐' : '何树')).trim().slice(0, 30),
        senderRole,
        timeStr,
        createdAt: new Date().toISOString(),
      };
      state.customPhotos = [item, ...state.customPhotos].slice(0, 160);
      await storage.write(KV_KEY, JSON.stringify(state));
      return jsonRes({ ok: true, item, data: state, backend: storage.backend }, 201);
    }

    if (method === 'DELETE') {
      const url = new URL(request.url);
      const id = (url.searchParams.get('id') || '').trim();
      const isCustom = url.searchParams.get('custom') === '1';
      if (!id) return jsonRes({ ok: false, error: '缺少 id' }, 400);
      if (isCustom) {
        state.customPhotos = state.customPhotos.filter((p) => p.id !== id);
      } else {
        const nextHidden = new Set(state.hiddenIds);
        nextHidden.add(id);
        state.hiddenIds = Array.from(nextHidden);
      }
      await storage.write(KV_KEY, JSON.stringify(state));
      return jsonRes({ ok: true, data: state, backend: storage.backend });
    }

    return jsonRes({ ok: false, error: 'Method Not Allowed' }, 405);
  } catch (err) {
    return jsonRes({ ok: false, error: err?.message || 'Internal Error' }, 500);
  }
}
