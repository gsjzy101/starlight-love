/**
 * 永不丢数据的双模安全合并持久化客户端：
 * - 固定 KV Key 与 localStorage 前缀，任何网站代码/样式发版都不会删除历史留言、信件或时间轴
 * - 即使云端 KV 刚开通为空或处于 60s 边缘同步缓存窗口，也绝不用空/旧列表覆盖本地已保存数据
 * - 离线/未绑 KV 期间在本地写下的内容，一旦云端连通会自动静默补传上云
 */

const LS_PREFIX = 'hy_love_v1_';
const DEL_PREFIX = 'hy_love_v1_del_';
const SYNCED_PREFIX = 'hy_love_v1_synced_';
const RECENT_TTL_MS = 180 * 1000;

function hasSyncedCloudBefore(key) {
  try {
    return localStorage.getItem(SYNCED_PREFIX + key) === '1';
  } catch {
    return false;
  }
}

function markSyncedCloud(key) {
  try {
    localStorage.setItem(SYNCED_PREFIX + key, '1');
  } catch {
    // ignore
  }
}

function readLocal(key, fallback = []) {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore quota error
  }
}

function readDeletedMap(key) {
  try {
    const raw = localStorage.getItem(DEL_PREFIX + key);
    const map = raw ? JSON.parse(raw) : {};
    const now = Date.now();
    const cleaned = {};
    for (const [id, ts] of Object.entries(map)) {
      if (now - Number(ts) < RECENT_TTL_MS) cleaned[id] = ts;
    }
    return cleaned;
  } catch {
    return {};
  }
}

function markDeleted(key, id) {
  try {
    const map = readDeletedMap(key);
    map[id] = Date.now();
    localStorage.setItem(DEL_PREFIX + key, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function fingerprint(item) {
  return [
    item?.title || '',
    item?.author || '',
    item?.content || '',
    item?.summary || '',
    item?.startDate || '',
  ].join('|');
}

function mergeItems(cloudItems, localItems, deletedMap, { force = false, syncedBefore = false } = {}) {
  const result = [];
  const seenIds = new Set();
  const seenFps = new Set();

  for (const it of cloudItems) {
    if (!it || !it.id || deletedMap[it.id]) continue;
    if (seenIds.has(it.id)) continue;
    seenIds.add(it.id);
    seenFps.add(fingerprint(it));
    result.push(it);
  }

  const now = Date.now();
  const pendingUpload = [];

  for (const it of localItems) {
    if (!it || !it.id || deletedMap[it.id]) continue;
    const fp = fingerprint(it);
    if (seenIds.has(it.id) || (fp && seenFps.has(fp))) continue;

    const createdMs = it.createdAt ? new Date(it.createdAt).getTime() : 0;
    const isFresh = createdMs > 0 && now - createdMs < RECENT_TTL_MS;
    const isLegacyPreCloud = !syncedBefore && cloudItems.length === 0;
    // 保留仅存在本地的离线内容（自动补传），以及首次接入云端前的历史本地数据；
    // 强制手动刷新时以云端强一致列表为准，确保对方删除的内容也能准确同步
    if (it._localOnly || isLegacyPreCloud || (!force && isFresh)) {
      seenIds.add(it.id);
      seenFps.add(fp);
      result.push(it);
      if (it._localOnly || isLegacyPreCloud) {
        pendingUpload.push(it);
      }
    }
  }

  result.sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tb - ta;
  });

  return { merged: result, pendingUpload };
}

async function apiFetch(path, { method = 'GET', token = '', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['X-Love-Token'] = token;
  const res = await fetch(path, {
    method,
    headers,
    cache: 'no-store',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok || !json || json.ok === false) {
    const err = new Error(json?.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.kvMissing = Boolean(json?.kvMissing);
    throw err;
  }
  return json;
}

export async function loadCloudCollection(name, token, { force = false } = {}) {
  const localItems = readLocal(name, []);
  const deletedMap = readDeletedMap(name);
  const syncedBefore = hasSyncedCloudBefore(name);
  try {
    const res = await apiFetch(`/api/${name}?_t=${Date.now()}`, { method: 'GET', token });
    const cloudItems = Array.isArray(res.items) ? res.items : [];
    const { merged, pendingUpload } = mergeItems(cloudItems, localItems, deletedMap, {
      force,
      syncedBefore,
    });
    markSyncedCloud(name);
    writeLocal(name, merged);

    // 若本地有在云端未开通前保存的内容，静默同步补传上云端
    if (pendingUpload.length > 0) {
      let latestCloud = cloudItems;
      for (const item of [...pendingUpload].reverse()) {
        try {
          const clean = { ...item };
          delete clean._localOnly;
          const up = await apiFetch(`/api/${name}`, {
            method: 'POST',
            token,
            body: clean,
          });
          if (Array.isArray(up.items)) latestCloud = up.items;
        } catch {
          // 补传失败则保留本地副本，绝不丢失
        }
      }
      const finalMerge = mergeItems(latestCloud, merged, readDeletedMap(name), {
        force,
        syncedBefore: true,
      });
      writeLocal(name, finalMerge.merged);
      return { items: finalMerge.merged, mode: 'cloud' };
    }

    return { items: merged, mode: 'cloud' };
  } catch {
    const filtered = localItems.filter((x) => x && !deletedMap[x.id]);
    return { items: filtered, mode: 'local' };
  }
}

export async function addCloudItem(name, item, token) {
  const cur = readLocal(name, []);
  try {
    const res = await apiFetch(`/api/${name}`, {
      method: 'POST',
      token,
      body: item,
    });
    const cloudItems = Array.isArray(res.items) ? res.items : null;
    if (cloudItems) {
      const { merged } = mergeItems(cloudItems, cur, readDeletedMap(name));
      writeLocal(name, merged);
      return { item: res.item || item, items: merged, mode: 'cloud' };
    }
    const created = res.item || item;
    const next = [created, ...cur.filter((x) => x.id !== created.id)];
    writeLocal(name, next);
    return { item: created, items: next, mode: 'cloud' };
  } catch {
    const created = {
      ...item,
      id: item.id || `${name}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: item.createdAt || new Date().toISOString(),
      _localOnly: true,
    };
    const next = [created, ...cur];
    writeLocal(name, next);
    return { item: created, items: next, mode: 'local' };
  }
}

export const DEFAULT_HIDDEN_PHOTO_IDS = [];

const DEFAULT_PHOTO_STATE = {
  hiddenIds: DEFAULT_HIDDEN_PHOTO_IDS,
  captions: {},
  customPhotos: [],
};

function normalizePhotoState(raw) {
  const hiddenIds = Array.isArray(raw?.hiddenIds)
    ? Array.from(new Set(raw.hiddenIds.map((x) => String(x || '').trim()).filter(Boolean)))
    : [...DEFAULT_HIDDEN_PHOTO_IDS];
  const captions =
    raw?.captions && typeof raw.captions === 'object' && !Array.isArray(raw.captions)
      ? raw.captions
      : {};
  const customPhotos = Array.isArray(raw?.customPhotos) ? raw.customPhotos : [];
  return { hiddenIds, captions, customPhotos };
}

export async function loadPhotoWallState(token, { force = false } = {}) {
  const localRaw = readLocal('photos', null);
  const localState = normalizePhotoState(localRaw);
  try {
    const res = await apiFetch(`/api/photos?_t=${Date.now()}`, { method: 'GET', token });
    const cloudState = normalizePhotoState(res?.data);
    // Merge any offline-only custom photos if present
    const cloudIds = new Set(cloudState.customPhotos.map((p) => p.id));
    const offlineOnly = localState.customPhotos.filter((p) => p?._localOnly && !cloudIds.has(p.id));
    const merged = {
      hiddenIds: force
        ? cloudState.hiddenIds
        : Array.from(new Set([...cloudState.hiddenIds, ...localState.hiddenIds])),
      captions: { ...localState.captions, ...cloudState.captions },
      customPhotos: [...offlineOnly, ...cloudState.customPhotos],
    };
    writeLocal('photos', merged);
    return { data: merged, mode: 'cloud' };
  } catch {
    return { data: localState, mode: 'local' };
  }
}

export async function addCustomPhoto(payload, token) {
  const cur = normalizePhotoState(readLocal('photos', null));
  try {
    const res = await apiFetch('/api/photos', {
      method: 'POST',
      token,
      body: { action: 'add', ...payload },
    });
    const next = normalizePhotoState(res?.data);
    writeLocal('photos', next);
    return { item: res.item, data: next, mode: 'cloud' };
  } catch {
    const item = {
      ...payload,
      id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      _localOnly: true,
    };
    const next = { ...cur, customPhotos: [item, ...cur.customPhotos] };
    writeLocal('photos', next);
    return { item, data: next, mode: 'local' };
  }
}

export async function batchDeletePhotos({ customIds = [], hideMediaIds = [] }, token) {
  const cur = normalizePhotoState(readLocal('photos', null));
  const cSet = new Set(customIds);
  const optimistic = {
    ...cur,
    customPhotos: cur.customPhotos.filter((p) => !cSet.has(p.id)),
    hiddenIds: Array.from(new Set([...cur.hiddenIds, ...hideMediaIds])),
  };
  writeLocal('photos', optimistic);
  try {
    const res = await apiFetch('/api/photos', {
      method: 'POST',
      token,
      body: { action: 'batchDelete', customIds, hideMediaIds },
    });
    const next = normalizePhotoState(res?.data);
    writeLocal('photos', next);
    return { data: next, mode: 'cloud' };
  } catch {
    return { data: optimistic, mode: 'local' };
  }
}

export async function updatePhotoCaption({ id, isCustom, caption }, token) {
  const cur = normalizePhotoState(readLocal('photos', null));
  const clean = String(caption || '').trim().slice(0, 300);
  const optimistic = {
    ...cur,
    customPhotos: isCustom ? cur.customPhotos.map((p) => (p.id === id ? { ...p, caption: clean } : p)) : cur.customPhotos,
    captions: isCustom
      ? cur.captions
      : (() => {
          const copy = { ...cur.captions };
          if (clean) copy[id] = clean;
          else delete copy[id];
          return copy;
        })(),
  };
  writeLocal('photos', optimistic);
  try {
    const res = await apiFetch('/api/photos', {
      method: 'POST',
      token,
      body: { action: 'caption', id, isCustom, caption: clean },
    });
    const next = normalizePhotoState(res?.data);
    writeLocal('photos', next);
    return { data: next, mode: 'cloud' };
  } catch {
    return { data: optimistic, mode: 'local' };
  }
}

export async function loadLettersAndReceipts(token, { force = false } = {}) {
  const localReceipts = readLocal('letter_receipts', {});
  const colRes = await loadCloudCollection('letters', token, { force });
  try {
    const res = await apiFetch(`/api/letters?_t=${Date.now()}`, { method: 'GET', token });
    const cloudReceipts =
      res?.receipts && typeof res.receipts === 'object' && !Array.isArray(res.receipts) ? res.receipts : {};
    const mergedReceipts = { ...localReceipts, ...cloudReceipts };
    writeLocal('letter_receipts', mergedReceipts);
    return { items: colRes.items, receipts: mergedReceipts, mode: colRes.mode };
  } catch {
    return { items: colRes.items, receipts: localReceipts, mode: colRes.mode };
  }
}

export async function signLetterReceipt({ letterId, signedByRole, signedByName, signedAt }, token) {
  const localReceipts = readLocal('letter_receipts', {});
  if (localReceipts[letterId]) {
    return { receipt: localReceipts[letterId], receipts: localReceipts, alreadySigned: true, mode: 'local' };
  }
  const optimistic = { signedAt, signedByRole, signedByName, createdAt: new Date().toISOString() };
  const nextLocal = { ...localReceipts, [letterId]: optimistic };
  writeLocal('letter_receipts', nextLocal);
  try {
    const res = await apiFetch('/api/letters', {
      method: 'POST',
      token,
      body: { action: 'sign', letterId, signedByRole, signedByName, signedAt },
    });
    const cloudReceipts =
      res?.receipts && typeof res.receipts === 'object' && !Array.isArray(res.receipts) ? res.receipts : nextLocal;
    const merged = { ...nextLocal, ...cloudReceipts };
    writeLocal('letter_receipts', merged);
    return {
      receipt: res?.receipt || merged[letterId],
      receipts: merged,
      alreadySigned: Boolean(res?.alreadySigned),
      mode: 'cloud',
    };
  } catch {
    return { receipt: optimistic, receipts: nextLocal, alreadySigned: false, mode: 'local' };
  }
}

export async function deleteCloudItem(name, id, token) {
  markDeleted(name, id);
  const cur = readLocal(name, []).filter((x) => x.id !== id);
  writeLocal(name, cur);
  try {
    const res = await apiFetch(`/api/${name}?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    });
    const cloudItems = Array.isArray(res.items) ? res.items : null;
    if (cloudItems) {
      const { merged } = mergeItems(cloudItems, cur, readDeletedMap(name));
      writeLocal(name, merged);
      return { items: merged, mode: 'cloud' };
    }
    return { items: cur, mode: 'cloud' };
  } catch {
    return { items: cur, mode: 'local' };
  }
}
