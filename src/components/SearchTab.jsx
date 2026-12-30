import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Images,
  Camera,
  PhoneCall,
  Volume2,
  Image as ImageIcon,
  X,
  Sparkles,
  Calendar,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ArrowUpDown,
  Plus,
  Trash2,
  Check,
  CheckSquare,
  Pencil,
  Upload,
} from 'lucide-react';
import { decryptMediaUrl } from '../utils/crypto';
import {
  DEFAULT_HIDDEN_PHOTO_IDS,
  addCustomPhoto,
  batchDeletePhotos,
  updatePhotoCaption,
} from '../utils/api';
import { formatDateTimeFull, formatDuration, nowFullTimestamp } from '../utils/time';

const QUICK_TAGS = ['好想你', '我爱你', '杨桐', '小美', '树懒', '宝宝', '王者', '人参', '小星星', '最右'];

const PLATFORM_OPTIONS = [
  ['zuiyou', '最右初遇'],
  ['wechat', '微信'],
];

const KIND_OPTIONS = [
  ['text', '文字'],
  ['voip', '📞 语音通话'],
  ['voice', '🎙️ 语音条'],
  ['image', '🖼️ 图片'],
];

const WALL_TILTS = ['-1.3deg', '1.1deg', '-0.7deg', '1.3deg', '-1.0deg', '0.8deg'];
const WALL_TAPES = ['is-pink', 'is-gold', 'is-lavender'];

function formatShortDate(dateStr) {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length === 3) {
    return `${Number(parts[1])}月${Number(parts[2])}日`;
  }
  return dateStr;
}

function highlightText(text, query) {
  if (!query || !text) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = String(text).split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((p, idx) =>
    p.toLowerCase() === query.toLowerCase() ? (
      <mark key={idx} className="hl">
        {p}
      </mark>
    ) : (
      p
    )
  );
}

/**
 * 客户端 Canvas 智能压缩上传照片（兼容苹果微信 / 安卓微信 / PC）
 * 最长边 1080px，优先 WebP，不支持时自动降级 JPEG，确保单张 < 500KB 流畅上云
 */
function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片格式暂不支持'));
      img.onload = () => {
        const maxSide = 1080;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (Math.max(w, h) > maxSide) {
          const scale = maxSide / Math.max(w, h);
          w = Math.max(1, Math.round(w * scale));
          h = Math.max(1, Math.round(h * scale));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        let out = canvas.toDataURL('image/webp', 0.8);
        if (!out.startsWith('data:image/webp')) {
          out = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (out.length > 520000) {
          out = canvas.toDataURL('image/jpeg', 0.68);
        }
        if (out.length > 680000) {
          const s2 = 760 / Math.max(w, h);
          if (s2 < 1) {
            canvas.width = Math.max(1, Math.round(w * s2));
            canvas.height = Math.max(1, Math.round(h * s2));
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            out = canvas.toDataURL('image/jpeg', 0.65);
          }
        }
        resolve(out);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function PhotoWallTile({
  item,
  idx,
  senderName,
  isHe,
  dekKey,
  selectMode,
  selected,
  onToggleSelect,
  onOpen,
}) {
  const [url, setUrl] = useState(item.isCustom ? item.dataUrl : null);
  const [failed, setFailed] = useState(false);
  const [inView, setInView] = useState(idx < 6 || item.isCustom);
  const cardRef = useRef(null);

  useEffect(() => {
    if (item.isCustom) {
      setUrl(item.dataUrl);
      return;
    }
    if (inView || !cardRef.current) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: '180px' }
    );
    io.observe(cardRef.current);
    return () => io.disconnect();
  }, [inView, item.isCustom, item.dataUrl]);

  useEffect(() => {
    if (item.isCustom || !inView || url || failed || !dekKey) return;
    let alive = true;
    decryptMediaUrl(item.mediaId, item.mediaMime, dekKey)
      .then((u) => {
        if (alive && u) setUrl(u);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [item.isCustom, inView, url, failed, item.mediaId, item.mediaMime, dekKey]);

  const fullTime = formatDateTimeFull(item.timeStr || item.createdAt);

  return (
    <button
      ref={cardRef}
      type="button"
      className={`photo-wall-card ${isHe ? 'is-he' : 'is-she'} ${selectMode ? 'is-select-mode' : ''} ${
        selected ? 'is-selected' : ''
      }`}
      style={{ '--pw-tilt': selectMode ? '0deg' : WALL_TILTS[idx % WALL_TILTS.length] }}
      onClick={() => {
        if (selectMode) onToggleSelect(item.wallKey);
        else onOpen(idx, url);
      }}
      onContextMenu={(e) => e.preventDefault()}
      aria-pressed={selectMode ? selected : undefined}
      aria-label={
        selectMode
          ? `${selected ? '取消选中' : '选中'} ${senderName} 于 ${fullTime} 的照片`
          : `查看 ${senderName} 于 ${fullTime} 分享的照片`
      }
    >
      <span className={`photo-wall-tape ${WALL_TAPES[idx % WALL_TAPES.length]}`} aria-hidden="true" />
      {selectMode && (
        <span className={`photo-wall-check ${selected ? 'is-checked' : ''}`} aria-hidden="true">
          {selected && <Check size={13} strokeWidth={3} />}
        </span>
      )}
      <div className="photo-wall-frame">
        {url ? (
          <span
            role="img"
            aria-label={`${senderName} 的回忆照片`}
            className="photo-wall-img"
            style={{ backgroundImage: `url("${url}")` }}
          />
        ) : (
          <div className="photo-wall-skeleton">
            <Camera size={18} />
            <span>{failed ? '轻点重试' : '显影中…'}</span>
          </div>
        )}
      </div>
      <div className="photo-wall-caption">
        <span className={`photo-wall-sender ${isHe ? 'is-he' : 'is-she'}`}>{senderName}</span>
        <span className="photo-wall-time">{fullTime}</span>
        {item.caption && <div className="photo-wall-desc">{item.caption}</div>}
      </div>
    </button>
  );
}

function EncryptedMediaView({ item, dekKey, onPreviewImage }) {
  const [url, setUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const load = async () => {
    if (url || loading) return;
    setLoading(true);
    setErr('');
    try {
      const u = await decryptMediaUrl(item.mediaId, item.mediaMime, dekKey);
      setUrl(u);
      if (item.kind === 'image' && u) {
        onPreviewImage?.({ item, url: u });
      }
    } catch {
      setErr('暂时没打开，点一下试试');
    } finally {
      setLoading(false);
    }
  };

  if (item.kind === 'voice') {
    return (
      <div style={{ marginTop: 4 }}>
        {!url ? (
          <button
            type="button"
            className="btn-ghost"
            style={{ minHeight: 34, fontSize: 12.5, whiteSpace: 'nowrap' }}
            onClick={load}
          >
            <Volume2 size={14} />
            <span>{loading ? '正在打开语音…' : `听一条语音 ${item.voiceSec ? `${Math.round(item.voiceSec)}"` : ''}`}</span>
          </button>
        ) : (
          <audio controls playsInline preload="auto" src={url} style={{ width: 224, maxWidth: '100%', height: 42 }} />
        )}
        {err && <div style={{ fontSize: 11, color: '#ff9eb5', marginTop: 4 }}>{err}</div>}
      </div>
    );
  }

  if (item.kind === 'image') {
    return (
      <div style={{ marginTop: 4 }}>
        {!url ? (
          <button type="button" className="btn-ghost" style={{ minHeight: 34, fontSize: 12.5 }} onClick={load}>
            <ImageIcon size={14} />
            <span>{loading ? '正在展开图片…' : '查看回忆图片'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onPreviewImage?.({ item, url })}
            aria-label="放大查看回忆图片"
            style={{
              padding: 0,
              border: 'none',
              background: 'transparent',
              cursor: 'zoom-in',
              display: 'block',
              maxWidth: '100%',
            }}
          >
            <img
              src={url}
              alt="回忆图片"
              draggable={false}
              style={{
                maxWidth: '100%',
                maxHeight: 240,
                borderRadius: 12,
                display: 'block',
                pointerEvents: 'none',
                WebkitTouchCallout: 'none',
                userSelect: 'none',
              }}
            />
          </button>
        )}
        {err && <div style={{ fontSize: 11, color: '#ff9eb5', marginTop: 4 }}>{err}</div>}
      </div>
    );
  }

  return null;
}

export default function SearchTab({
  messages = [],
  profile,
  role = 'he',
  dekKey,
  apiToken,
  photoWall = { hiddenIds: DEFAULT_HIDDEN_PHOTO_IDS, captions: {}, customPhotos: [] },
  setPhotoWall,
  focusTrigger,
  onTriggerStarRain,
  onToast,
}) {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [senderFilter, setSenderFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [showDateDrawer, setShowDateDrawer] = useState(false);
  const [limit, setLimit] = useState(60);

  // Photo Wall state
  const [wallExpanded, setWallExpanded] = useState(false);
  const [wallReverse, setWallReverse] = useState(true);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [confirmBatchDel, setConfirmBatchDel] = useState(false);
  const [deletingBatch, setDeletingBatch] = useState(false);

  // Upload Photo Modal state
  const [showAddPhoto, setShowAddPhoto] = useState(false);
  const [uploadDataUrl, setUploadDataUrl] = useState('');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadCompressing, setUploadCompressing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  // Lightbox + inline caption edit state
  const [lightbox, setLightbox] = useState(null);
  const [editingCaption, setEditingCaption] = useState(false);
  const [captionDraft, setCaptionDraft] = useState('');
  const [savingCaption, setSavingCaption] = useState(false);

  const inputRef = useRef(null);
  const lastStarQueryRef = useRef('');
  const lbHistoryPushedRef = useRef(false);
  const lbTouchStartXRef = useRef(null);

  const { couple, avatars } = profile;
  const senderRole = role === 'she' ? 'she' : 'he';
  const myStoryName = senderRole === 'she' ? couple.she.storyName : couple.he.storyName;

  // Build unified Photo Wall items (custom uploaded + retained non-hidden chat photos)
  const photoItems = useMemo(() => {
    const hiddenSet = new Set(
      Array.isArray(photoWall?.hiddenIds) ? photoWall.hiddenIds : DEFAULT_HIDDEN_PHOTO_IDS
    );
    const captionMap = photoWall?.captions || {};
    const customList = (Array.isArray(photoWall?.customPhotos) ? photoWall.customPhotos : []).map((p) => ({
      id: p.id,
      wallKey: `custom:${p.id}`,
      isCustom: true,
      dataUrl: p.dataUrl,
      caption: p.caption || '',
      sender: p.senderRole === 'she' ? 'she' : 'he',
      author: p.author || (p.senderRole === 'she' ? couple.she.storyName : couple.he.storyName),
      timeStr: p.timeStr || formatDateTimeFull(p.createdAt),
      ts: p.createdAt ? Math.floor(new Date(p.createdAt).getTime() / 1000) : Math.floor(Date.now() / 1000),
      createdAt: p.createdAt,
    }));

    const chatList = messages
      .filter((m) => m.kind === 'image' && m.mediaId && !hiddenSet.has(m.mediaId))
      .map((m) => ({
        ...m,
        wallKey: `media:${m.mediaId}`,
        isCustom: false,
        caption: captionMap[m.mediaId] || '',
      }));

    const combined = [...customList, ...chatList];
    combined.sort((a, b) => {
      const ta = Number(a.ts) || 0;
      const tb = Number(b.ts) || 0;
      if (ta !== tb) return wallReverse ? tb - ta : ta - tb;
      return String(b.timeStr || '').localeCompare(String(a.timeStr || ''));
    });
    return combined;
  }, [messages, photoWall, wallReverse, couple.he.storyName, couple.she.storyName]);

  const openLightboxAt = useCallback(
    async (idx, preloadedUrl = null) => {
      if (!photoItems.length) return;
      const safeIdx = ((idx % photoItems.length) + photoItems.length) % photoItems.length;
      const target = photoItems[safeIdx];
      const initialUrl = target.isCustom ? target.dataUrl : preloadedUrl || '';
      if (!lbHistoryPushedRef.current) {
        try {
          window.history.pushState({ photoLightboxOpen: true }, '', window.location.href);
          lbHistoryPushedRef.current = true;
        } catch {
          // ignore
        }
      }
      setEditingCaption(false);
      setCaptionDraft(target.caption || '');
      setLightbox({ index: safeIdx, item: target, url: initialUrl, loading: !initialUrl });
      if (!initialUrl && target?.mediaId && dekKey) {
        try {
          const u = await decryptMediaUrl(target.mediaId, target.mediaMime, dekKey);
          setLightbox((prev) =>
            prev && prev.item?.wallKey === target.wallKey ? { ...prev, url: u, loading: false } : prev
          );
        } catch {
          setLightbox((prev) =>
            prev && prev.item?.wallKey === target.wallKey ? { ...prev, loading: false } : prev
          );
        }
      }
    },
    [photoItems, dekKey]
  );

  const handleChatPreviewImage = useCallback(
    ({ item, url }) => {
      const idx = photoItems.findIndex((p) => !p.isCustom && (p.id === item?.id || p.mediaId === item?.mediaId));
      if (idx >= 0) {
        openLightboxAt(idx, url);
      } else if (url) {
        if (!lbHistoryPushedRef.current) {
          try {
            window.history.pushState({ photoLightboxOpen: true }, '', window.location.href);
            lbHistoryPushedRef.current = true;
          } catch {
            // ignore
          }
        }
        setEditingCaption(false);
        setCaptionDraft('');
        setLightbox({ index: -1, item, url, loading: false });
      }
    },
    [photoItems, openLightboxAt]
  );

  const closeLightbox = useCallback(() => {
    setLightbox(null);
    setEditingCaption(false);
    if (lbHistoryPushedRef.current) {
      lbHistoryPushedRef.current = false;
      try {
        window.history.back();
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    if (focusTrigger && inputRef.current) {
      inputRef.current.focus();
    }
  }, [focusTrigger]);

  useEffect(() => {
    if (!lightbox && !showAddPhoto) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (lightbox) closeLightbox();
        else if (showAddPhoto) setShowAddPhoto(false);
      } else if (lightbox && !editingCaption && e.key === 'ArrowLeft' && lightbox.index >= 0) {
        openLightboxAt(lightbox.index - 1);
      } else if (lightbox && !editingCaption && e.key === 'ArrowRight' && lightbox.index >= 0) {
        openLightboxAt(lightbox.index + 1);
      }
    };
    const onPop = () => {
      lbHistoryPushedRef.current = false;
      setLightbox(null);
      setEditingCaption(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onPop);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', onPop);
    };
  }, [lightbox, showAddPhoto, editingCaption, closeLightbox, openLightboxAt]);

  // Easter egg: Searching "好想你" or "我爱你" triggers star rain!
  useEffect(() => {
    const q = query.trim();
    if ((q.includes('好想你') || q.includes('我爱你')) && lastStarQueryRef.current !== q) {
      lastStarQueryRef.current = q;
      onTriggerStarRain?.();
      onToast?.('✨ 你有没有发现，搜「好想你」的时候，紫色星空会下起小星星雨～');
    }
  }, [query]);

  // Photo Wall Multi-Select & Batch Delete handlers
  const enterSelectMode = () => {
    setSelectMode(true);
    setWallExpanded(true);
    setSelectedKeys(new Set());
    setConfirmBatchDel(false);
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedKeys(new Set());
    setConfirmBatchDel(false);
  };

  const toggleSelectKey = (key) => {
    setConfirmBatchDel(false);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const allSelected = photoItems.length > 0 && selectedKeys.size === photoItems.length;

  const toggleSelectAll = () => {
    setConfirmBatchDel(false);
    if (allSelected) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(photoItems.map((p) => p.wallKey)));
    }
  };

  const handleConfirmBatchDelete = async () => {
    if (selectedKeys.size === 0 || deletingBatch) return;
    setDeletingBatch(true);
    try {
      const customIds = [];
      const hideMediaIds = [];
      for (const k of selectedKeys) {
        if (k.startsWith('custom:')) customIds.push(k.slice(7));
        else if (k.startsWith('media:')) hideMediaIds.push(k.slice(6));
      }
      const res = await batchDeletePhotos({ customIds, hideMediaIds }, apiToken);
      setPhotoWall?.(res.data);
      const count = selectedKeys.size;
      exitSelectMode();
      onToast?.(`✨ 已从照片墙移除选中的 ${count} 张照片`);
    } finally {
      setDeletingBatch(false);
    }
  };

  // Upload Photo handlers
  const handlePickPhotoFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadCompressing(true);
    try {
      const compressed = await compressImageFile(file);
      setUploadDataUrl(compressed);
    } catch (err) {
      onToast?.(err?.message || '这张照片暂时读取失败，换一张试试吧');
    } finally {
      setUploadCompressing(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleSubmitPhoto = async (e) => {
    e.preventDefault();
    if (!uploadDataUrl || uploading) return;
    setUploading(true);
    try {
      const res = await addCustomPhoto(
        {
          dataUrl: uploadDataUrl,
          caption: uploadCaption.trim(),
          author: myStoryName,
          senderRole,
          timeStr: nowFullTimestamp(),
        },
        apiToken
      );
      setPhotoWall?.(res.data);
      setShowAddPhoto(false);
      setUploadDataUrl('');
      setUploadCaption('');
      onTriggerStarRain?.();
      onToast?.('📸 新照片已贴上我们的星光照片墙 ✨');
    } catch {
      onToast?.('🌙 上传有点波动，稍后再试一下～');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveLightboxCaption = async (e) => {
    e.preventDefault();
    if (!lightbox?.item || savingCaption) return;
    setSavingCaption(true);
    try {
      const target = lightbox.item;
      const clean = captionDraft.trim();
      const res = await updatePhotoCaption(
        {
          id: target.isCustom ? target.id : target.mediaId,
          isCustom: Boolean(target.isCustom),
          caption: clean,
        },
        apiToken
      );
      setPhotoWall?.(res.data);
      setLightbox((prev) => (prev ? { ...prev, item: { ...prev.item, caption: clean } } : prev));
      setEditingCaption(false);
      onToast?.(clean ? '✨ 照片配文已保存' : '已收起这条配文');
    } finally {
      setSavingCaption(false);
    }
  };

  // Build available dates with message counts
  const dateSummaries = useMemo(() => {
    const map = new Map();
    for (const m of messages) {
      if (m.date) {
        map.set(m.date, (map.get(m.date) || 0) + 1);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, count]) => ({ date, count }));
  }, [messages]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return messages.filter((m) => {
      if (sourceFilter !== 'all' && m.source !== sourceFilter) return false;
      if (senderFilter !== 'all' && m.sender !== senderFilter) return false;
      if (dateFilter && m.date !== dateFilter) return false;
      if (kindFilter === 'text' && m.kind !== 'text' && m.kind !== 'quote') return false;
      if (kindFilter === 'voip' && m.kind !== 'voip' && m.kind !== 'call_invite') return false;
      if (kindFilter === 'voice' && m.kind !== 'voice') return false;
      if (kindFilter === 'image' && m.kind !== 'image') return false;
      if (q) {
        const hay = `${m.text || ''} ${m.quote || ''} ${m.timeStr || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [messages, query, sourceFilter, senderFilter, kindFilter, dateFilter]);

  const visible = filtered.slice(0, limit);
  const hasActiveFilters = Boolean(
    query.trim() || dateFilter || sourceFilter !== 'all' || senderFilter !== 'all' || kindFilter !== 'all'
  );

  const resetFilters = () => {
    setQuery('');
    setSourceFilter('all');
    setSenderFilter('all');
    setKindFilter('all');
    setDateFilter('');
    setShowDateDrawer(false);
    setLimit(60);
  };

  const toggleSource = (val) => {
    setSourceFilter((prev) => (prev === val ? 'all' : val));
    setLimit(60);
  };
  const toggleSender = (val) => {
    setSenderFilter((prev) => (prev === val ? 'all' : val));
    setLimit(60);
  };
  const toggleKind = (val) => {
    setKindFilter((prev) => (prev === val ? 'all' : val));
    setLimit(60);
  };
  const toggleDate = (date) => {
    setDateFilter((prev) => (prev === date ? '' : date));
    setLimit(60);
  };

  const visiblePhotos = wallExpanded || selectMode ? photoItems : photoItems.slice(0, 6);

  return (
    <div className="page-wrap">
      {/* Starlight Polaroid Photo Wall (Add + Description + Multi-select / Select All / Batch Delete) */}
      <section className="page-hero page-hero-pink photo-wall-section">
        <div className="page-hero-row">
          <div>
            <h2 className="page-heading">
              <Images size={19} color="#ff8fbe" />
              <span>星海拾光 · 我们的星光照片墙</span>
            </h2>
            <p className="page-sub">
              珍藏了 {photoItems.length} 张生活瞬间，随时添加新照片或为每张拍立得写一句心情 ✨
            </p>
          </div>
          <div className="page-actions">
            {!selectMode ? (
              <>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ minHeight: 36, fontSize: 12.5, padding: '0 13px' }}
                  onClick={() => {
                    setUploadDataUrl('');
                    setUploadCaption('');
                    setShowAddPhoto(true);
                  }}
                >
                  <Plus size={14} />
                  <span>添加照片</span>
                </button>
                {photoItems.length > 0 && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ minHeight: 36, fontSize: 12.5 }}
                    onClick={enterSelectMode}
                  >
                    <CheckSquare size={13} />
                    <span>多选管理</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ minHeight: 36, fontSize: 12.5 }}
                  onClick={() => setWallReverse((v) => !v)}
                >
                  <ArrowUpDown size={13} />
                  <span>{wallReverse ? '最新在前' : '从早看起'}</span>
                </button>
                {photoItems.length > 6 && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ minHeight: 36, fontSize: 12.5 }}
                    onClick={() => setWallExpanded((v) => !v)}
                  >
                    <Camera size={13} />
                    <span>{wallExpanded ? '收起' : `全部 ${photoItems.length} 张`}</span>
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                className="btn-ghost"
                style={{ minHeight: 36, fontSize: 12.5 }}
                onClick={exitSelectMode}
              >
                <X size={14} />
                <span>完成</span>
              </button>
            )}
          </div>
        </div>

        {/* Multi-Select Batch Toolbar */}
        {selectMode && (
          <div className="photo-batch-bar">
            <div className="photo-batch-left">
              <button
                type="button"
                className={`filter-pill ${allSelected ? 'is-active' : ''}`}
                onClick={toggleSelectAll}
              >
                <CheckSquare size={13} />
                <span>{allSelected ? '取消全选' : '全选'}</span>
              </button>
              <span className="photo-batch-count">
                已选 <strong>{selectedKeys.size}</strong> / {photoItems.length} 张
              </span>
            </div>

            {!confirmBatchDel ? (
              <button
                type="button"
                className="photo-batch-del-btn"
                disabled={selectedKeys.size === 0 || deletingBatch}
                onClick={() => setConfirmBatchDel(true)}
              >
                <Trash2 size={14} />
                <span>批量删除{selectedKeys.size > 0 ? ` (${selectedKeys.size})` : ''}</span>
              </button>
            ) : (
              <div className="photo-batch-confirm">
                <span>确认移除这 {selectedKeys.size} 张？</span>
                <button
                  type="button"
                  className="photo-batch-del-btn is-danger"
                  disabled={deletingBatch}
                  onClick={handleConfirmBatchDelete}
                >
                  {deletingBatch ? '移除中…' : '确认删除'}
                </button>
                <button
                  type="button"
                  className="filter-pill"
                  onClick={() => setConfirmBatchDel(false)}
                >
                  取消
                </button>
              </div>
            )}
          </div>
        )}

        {photoItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--ink-muted)', fontSize: 13.5 }}>
            照片墙还是空的，点右上角「添加照片」贴上第一张拍立得吧 📸
          </div>
        ) : (
          <div className="photo-wall-grid">
            {visiblePhotos.map((item, idx) => {
              const isHe = item.sender === 'he';
              const senderName = item.author || (isHe ? couple.he.storyName : couple.she.storyName);
              return (
                <PhotoWallTile
                  key={item.wallKey}
                  item={item}
                  idx={idx}
                  senderName={senderName}
                  isHe={isHe}
                  dekKey={dekKey}
                  selectMode={selectMode}
                  selected={selectedKeys.has(item.wallKey)}
                  onToggleSelect={toggleSelectKey}
                  onOpen={(i, preUrl) => openLightboxAt(i, preUrl)}
                />
              );
            })}
          </div>
        )}

        {photoItems.length > 6 && !wallExpanded && !selectMode && (
          <div style={{ textAlign: 'center', marginTop: 14 }}>
            <button type="button" className="btn-ghost" onClick={() => setWallExpanded(true)}>
              <Sparkles size={14} />
              <span>展开全部 {photoItems.length} 张星光拍立得</span>
            </button>
          </div>
        )}
      </section>

      {/* Search & Chat Book */}
      <section className="page-hero">
        <h2 className="page-heading">
          <Search size={19} color="#ffe27a" />
          <span>星海拾光 · 聊天绘本</span>
        </h2>
        <p className="page-sub">
          收藏了我们从最右初遇到微信的 {messages.length} 条星光回忆（精确记录至年月日时分秒）
        </p>

        {/* Floating Search Pill */}
        <div className="page-search-input-wrap">
          <div className="page-search-field">
            <Search size={16} className="page-search-icon" />
            <input
              ref={inputRef}
              type="search"
              className="page-search-input"
              placeholder="搜一句回忆，如：好想你、小美、树懒、杨桐、人参…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(60);
              }}
            />
            {query && (
              <button
                type="button"
                className="page-search-clear"
                onClick={() => {
                  setQuery('');
                  setLimit(60);
                }}
                aria-label="清空搜索词"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Quick Memory Tags */}
        <div className="chip-row" style={{ marginTop: 11 }}>
          {QUICK_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              className={`filter-pill filter-pill-tag ${query === tag ? 'is-active' : ''}`}
              onClick={() => {
                setQuery((prev) => (prev === tag ? '' : tag));
                setLimit(60);
              }}
            >
              #{tag}
            </button>
          ))}
        </div>

        {/* Starlight Filter Bar */}
        <div className="filter-dock">
          <div className="filter-row">
            <span className="filter-label">平台</span>
            {PLATFORM_OPTIONS.map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`filter-pill ${sourceFilter === val ? 'is-active' : ''}`}
                aria-pressed={sourceFilter === val}
                onClick={() => toggleSource(val)}
              >
                {label}
              </button>
            ))}

            <span className="filter-group-sep" aria-hidden="true" />

            <span className="filter-label">人物</span>
            {[
              ['he', couple.he.storyName],
              ['she', couple.she.storyName],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`filter-pill ${senderFilter === val ? 'is-active' : ''}`}
                aria-pressed={senderFilter === val}
                onClick={() => toggleSender(val)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="filter-row">
            <span className="filter-label">类型</span>
            {KIND_OPTIONS.map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`filter-pill ${kindFilter === val ? 'is-active' : ''}`}
                aria-pressed={kindFilter === val}
                onClick={() => toggleKind(val)}
              >
                {label}
              </button>
            ))}

            <span className="filter-group-sep" aria-hidden="true" />

            <div className="filter-date-group">
              <button
                type="button"
                className={`filter-date-toggle ${showDateDrawer ? 'is-open' : ''} ${dateFilter ? 'is-active' : ''}`}
                aria-expanded={showDateDrawer}
                onClick={() => setShowDateDrawer((v) => !v)}
              >
                <Calendar size={14} />
                <span>
                  {dateFilter ? formatShortDate(dateFilter) : `按日期漫游 (${dateSummaries.length}天)`}
                </span>
                {showDateDrawer ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {dateFilter && (
                <button
                  type="button"
                  className="filter-date-clear-btn"
                  aria-label="取消日期筛选"
                  title="取消日期筛选"
                  onClick={() => {
                    setDateFilter('');
                    setLimit(60);
                  }}
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          {showDateDrawer && (
            <div className="filter-date-drawer">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 8,
                  fontSize: 12,
                  color: 'var(--ink-muted)',
                }}
              >
                <span>点选日期翻阅当天回忆，再点一次取消筛选</span>
                {dateFilter && (
                  <button
                    type="button"
                    className="filter-reset-btn"
                    onClick={() => {
                      setDateFilter('');
                      setLimit(60);
                    }}
                  >
                    看全部日期
                  </button>
                )}
              </div>
              <div className="filter-date-grid">
                {dateSummaries.map(({ date, count }) => (
                  <button
                    key={date}
                    type="button"
                    className={`filter-date-chip ${dateFilter === date ? 'is-active' : ''}`}
                    aria-pressed={dateFilter === date}
                    onClick={() => toggleDate(date)}
                  >
                    <span>{formatShortDate(date)}</span>
                    <span className="filter-date-count">{count}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Status Bar */}
        <div className="filter-status-bar">
          <div>
            <Sparkles size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            找到 <strong>{filtered.length}</strong> 条星光回忆
            {filtered.length > visible.length ? `（已展开前 ${visible.length} 条）` : ''}
          </div>
          {hasActiveFilters && (
            <button type="button" className="filter-reset-btn" onClick={resetFilters}>
              <X size={12} />
              <span>清空筛选</span>
            </button>
          )}
        </div>
      </section>

      {/* Illustrated Notebook Dialogue Stream */}
      <section className="page-chat-book">
        {visible.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--ink-muted)', fontSize: 14 }}>
            这片星海里还没找到匹配的句子，换个关键词或轻点上方筛选试试吧 ✨
          </div>
        ) : (
          <div className="page-chat-stream">
            {visible.map((m, idx) => {
              const prevDate = idx > 0 ? visible[idx - 1].date : '';
              const showDaySep = m.date && m.date !== prevDate;
              const daySep = showDaySep ? (
                <div className="page-chat-day-sep">
                  <span>✦ {m.date} ✦</span>
                </div>
              ) : null;

              if (m.sender === 'sys') {
                return (
                  <React.Fragment key={m.id}>
                    {daySep}
                    <div className="chat-row sys">
                      <span className="ribbon-soft">
                        {formatDateTimeFull(m.timeStr)} · {m.text}
                      </span>
                    </div>
                  </React.Fragment>
                );
              }

              const isHe = m.sender === 'he';
              const avatar = isHe ? avatars?.he : avatars?.she;
              const name = isHe ? couple.he.storyName : couple.she.storyName;
              const callDur = m.call?.durationSec || 0;

              return (
                <React.Fragment key={m.id}>
                  {daySep}
                  <div className={`chat-row ${isHe ? 'he' : 'she'}`}>
                    {avatar && <img src={avatar} alt={name} className="chat-avatar-mini" draggable={false} />}
                    <div
                      style={{
                        maxWidth: 'calc(100% - 44px)',
                        minWidth: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: isHe ? 'flex-end' : 'flex-start',
                      }}
                    >
                      <div className="chat-meta">
                        <span>{name}</span>
                        <span>{formatDateTimeFull(m.timeStr)}</span>
                        <span style={{ opacity: 0.72 }}>{m.source === 'zuiyou' ? '最右' : '微信'}</span>
                      </div>
                      <div className="chat-bubble">
                        {m.quote && <div className="chat-quote">引用：{highlightText(m.quote, query.trim())}</div>}

                        {m.kind === 'voip' ? (
                          <div className="call-bubble-pill">
                            <PhoneCall size={15} />
                            <span>
                              {m.call?.bubbleText || m.text}
                              {callDur > 0 ? `（${formatDuration(callDur)}）` : ''}
                            </span>
                          </div>
                        ) : m.mediaId ? (
                          <EncryptedMediaView item={m} dekKey={dekKey} onPreviewImage={handleChatPreviewImage} />
                        ) : (
                          highlightText(m.text, query.trim())
                        )}
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        )}

        {filtered.length > visible.length && (
          <div style={{ textAlign: 'center', marginTop: 20 }}>
            <button type="button" className="btn-ghost" onClick={() => setLimit((n) => n + 80)}>
              再翻阅 80 条回忆（还有 {filtered.length - visible.length} 条）
            </button>
          </div>
        )}
      </section>

      {/* Add Photo Modal */}
      {showAddPhoto &&
        createPortal(
          <div className="modal-backdrop" onClick={() => !uploading && setShowAddPhoto(false)}>
            <div className="page-modal-panel" onClick={(e) => e.stopPropagation()}>
              <div className="page-modal-head">
                <button
                  type="button"
                  className="page-modal-back-btn"
                  disabled={uploading}
                  onClick={() => setShowAddPhoto(false)}
                >
                  <ArrowLeft size={15} />
                  <span>返回</span>
                </button>
                <h3 className="page-heading" style={{ fontSize: 17 }}>
                  📸 贴一张新照片到照片墙
                </h3>
                <button
                  type="button"
                  className="icon-pill-btn"
                  disabled={uploading}
                  onClick={() => setShowAddPhoto(false)}
                  aria-label="关闭"
                >
                  <X size={16} />
                </button>
              </div>

              <form
                onSubmit={handleSubmitPhoto}
                style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}
              >
                <div className="page-modal-body">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handlePickPhotoFile}
                  />

                  <button
                    type="button"
                    className={`photo-upload-zone ${uploadDataUrl ? 'has-preview' : ''}`}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploadDataUrl ? (
                      <>
                        <span
                          role="img"
                          aria-label="已选照片预览"
                          className="photo-upload-preview"
                          style={{ backgroundImage: `url("${uploadDataUrl}")` }}
                        />
                        <span className="photo-upload-rechoose">轻点更换照片</span>
                      </>
                    ) : (
                      <div className="photo-upload-placeholder">
                        <Upload size={22} color="#ffe27a" />
                        <span>{uploadCompressing ? '正在温柔处理图片…' : '点这里从相册选择照片'}</span>
                        <small>支持手机相册任意图片，自动压缩秒传上云</small>
                      </div>
                    )}
                  </button>

                  <div>
                    <textarea
                      className="field-textarea"
                      style={{ minHeight: 88, padding: '10px 12px' }}
                      maxLength={300}
                      placeholder="写下这张照片背后的小故事或心情（选填，将直接展示在照片下方）…"
                      value={uploadCaption}
                      onChange={(e) => setUploadCaption(e.target.value)}
                    />
                  </div>
                </div>

                <div className="page-modal-foot">
                  <button
                    type="button"
                    className="btn-ghost"
                    disabled={uploading}
                    onClick={() => setShowAddPhoto(false)}
                  >
                    ← 返回
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={!uploadDataUrl || uploadCompressing || uploading}
                  >
                    {uploading ? '正在贴上照片墙…' : '贴上照片墙 ✨'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Full-Screen Starlight Photo Gallery Lightbox */}
      {lightbox &&
        createPortal(
          <div
            className="photo-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label="星光照片查看"
            onClick={closeLightbox}
            onTouchStart={(e) => {
              if (editingCaption) return;
              lbTouchStartXRef.current = e.touches?.[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (editingCaption) return;
              const sx = lbTouchStartXRef.current;
              const ex = e.changedTouches?.[0]?.clientX ?? null;
              lbTouchStartXRef.current = null;
              if (sx == null || ex == null || lightbox.index < 0 || photoItems.length <= 1) return;
              const dx = ex - sx;
              if (dx > 48) openLightboxAt(lightbox.index - 1);
              else if (dx < -48) openLightboxAt(lightbox.index + 1);
            }}
          >
            <header className="photo-lightbox-bar" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="page-reader-back" onClick={closeLightbox}>
                <ArrowLeft size={15} />
                <span>返回照片墙</span>
              </button>
              <span className="photo-lightbox-count">
                {lightbox.index >= 0 ? `${lightbox.index + 1} / ${photoItems.length}` : '回忆照片'}
              </span>
              <button type="button" className="page-reader-close" onClick={closeLightbox} aria-label="关闭照片">
                <X size={18} />
              </button>
            </header>

            <div className="photo-lightbox-stage" onClick={(e) => e.stopPropagation()}>
              {lightbox.loading ? (
                <div className="photo-lightbox-loading">✨ 正在点亮这张回忆照片…</div>
              ) : lightbox.url ? (
                <img src={lightbox.url} alt="星光回忆照片" draggable={false} className="photo-lightbox-img" />
              ) : (
                <div className="photo-lightbox-loading">这张照片暂时没有显影成功</div>
              )}
            </div>

            <footer className="photo-lightbox-foot" onClick={(e) => e.stopPropagation()}>
              {!editingCaption ? (
                <>
                  {lightbox.item?.caption && (
                    <div className="photo-lightbox-desc">{lightbox.item.caption}</div>
                  )}
                  <div className="photo-lightbox-meta">
                    <span>
                      {lightbox.item?.author ||
                        (lightbox.item?.sender === 'he' ? couple.he.storyName : couple.she.storyName)}{' '}
                      分享
                    </span>
                    <span>·</span>
                    <span>{formatDateTimeFull(lightbox.item?.timeStr || lightbox.item?.createdAt)}</span>
                    {lightbox.index >= 0 && (
                      <button
                        type="button"
                        className="photo-lightbox-edit-btn"
                        onClick={() => {
                          setCaptionDraft(lightbox.item?.caption || '');
                          setEditingCaption(true);
                        }}
                      >
                        <Pencil size={12} />
                        <span>{lightbox.item?.caption ? '改配文' : '写配文'}</span>
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <form onSubmit={handleSaveLightboxCaption} className="photo-lightbox-edit-form">
                  <input
                    type="text"
                    className="field-input page-compact-input"
                    maxLength={300}
                    placeholder="输入展示在照片下方的话（留空则清空）…"
                    value={captionDraft}
                    onChange={(e) => setCaptionDraft(e.target.value)}
                    autoFocus
                  />
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ minHeight: 36, fontSize: 12.5 }}
                      onClick={() => setEditingCaption(false)}
                    >
                      取消
                    </button>
                    <button
                      type="submit"
                      className="btn-primary"
                      style={{ minHeight: 36, fontSize: 12.5 }}
                      disabled={savingCaption}
                    >
                      {savingCaption ? '保存中…' : '保存'}
                    </button>
                  </div>
                </form>
              )}

              {lightbox.index >= 0 && photoItems.length > 1 && !editingCaption && (
                <div className="photo-lightbox-nav">
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ minHeight: 38, fontSize: 13 }}
                    onClick={() => openLightboxAt(lightbox.index - 1)}
                  >
                    <ChevronLeft size={16} />
                    <span>上一张</span>
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ minHeight: 38, fontSize: 13 }}
                    onClick={() => openLightboxAt(lightbox.index + 1)}
                  >
                    <span>下一张</span>
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </footer>
          </div>,
          document.body
        )}
    </div>
  );
}
