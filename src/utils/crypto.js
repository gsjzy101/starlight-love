import { gunzipSync } from 'fflate';

function b64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function deriveKek(pin, saltBytes, iterations) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
}

/**
 * 尝试用 4 位口令解开 vault.enc.json 中的任意一个信封 slot（双口令均有效）
 * 解锁后返回 { data, role, apiToken, welcome, welcomeMeow, dekKey }
 */
export async function unlockVaultWithPin(vaultDoc, pin) {
  const cleanPin = String(pin || '').trim();
  if (!cleanPin) {
    throw new Error('请输入 4 位生日密码');
  }
  const iterations = vaultDoc.iterations || 120000;
  let slotSecret = null;

  for (const slot of vaultDoc.slots || []) {
    try {
      const salt = b64ToBytes(slot.salt);
      const iv = b64ToBytes(slot.iv);
      const wrapped = b64ToBytes(slot.wrapped);
      const kek = await deriveKek(cleanPin, salt, iterations);
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        kek,
        wrapped
      );
      slotSecret = JSON.parse(new TextDecoder().decode(plainBuf));
      break;
    } catch {
      // Try next slot
    }
  }

  if (!slotSecret || !slotSecret.dek) {
    throw new Error('密码不对哦，再想想男主或女主的 4 位生日～');
  }

  const dekBytes = b64ToBytes(slotSecret.dek);
  const dekKey = await crypto.subtle.importKey(
    'raw',
    dekBytes,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  const payloadIv = b64ToBytes(vaultDoc.iv);
  const payloadCt = b64ToBytes(vaultDoc.payload);
  const compressedBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: payloadIv },
    dekKey,
    payloadCt
  );

  const rawBytes =
    vaultDoc.compression === 'gzip'
      ? gunzipSync(new Uint8Array(compressedBuf))
      : new Uint8Array(compressedBuf);

  const data = JSON.parse(new TextDecoder().decode(rawBytes));

  return {
    data,
    role: slotSecret.role,
    apiToken: slotSecret.apiToken,
    welcome: slotSecret.welcome,
    welcomeMeow: slotSecret.welcomeMeow || slotSecret.welcome,
    dekKey,
  };
}

const mediaBlobCache = new Map();

function bytesToB64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

/**
 * 按需拉取并本地解密聊天图片或语音（格式: 12B IV + AES-GCM ciphertext）
 * 音频采用 Data URL（iOS Safari / 苹果微信 WKWebView 下比 blob: 更稳定兼容）
 */
export async function decryptMediaUrl(mediaId, mimeType, dekKey) {
  if (!mediaId || !dekKey) return null;
  if (mediaBlobCache.has(mediaId)) return mediaBlobCache.get(mediaId);

  const res = await fetch(`/vault/media/${mediaId}.enc`);
  if (!res.ok) throw new Error('媒体文件加载失败');
  const buf = new Uint8Array(await res.arrayBuffer());
  const iv = buf.slice(0, 12);
  const ct = buf.slice(12);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, dekKey, ct);
  const mime = mimeType || 'application/octet-stream';
  let url;
  if (mime.startsWith('audio/')) {
    url = `data:${mime};base64,${bytesToB64(new Uint8Array(plain))}`;
  } else {
    const blob = new Blob([plain], { type: mime });
    url = URL.createObjectURL(blob);
  }
  mediaBlobCache.set(mediaId, url);
  return url;
}
