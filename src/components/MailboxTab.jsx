import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mail, Send, Plus, Trash2, Heart, X, Sparkles, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { addCloudItem, deleteCloudItem, signLetterReceipt } from '../utils/api';
import { formatDateTimeFull, nowFullTimestamp } from '../utils/time';

const MOODS = ['💗 想你了', '🌙 等今晚连麦', '✨ 超开心', '🐰 抱抱小美', '🎮 来一把王者', '💤 晚安好梦'];
const ROLE_CACHE_KEY = 'hy_love_v1_sender_roles';
const LEGACY_BEAR_CP = 0x1f9f8;

function sanitizeMood(mood) {
  if (!mood) return '';
  const bear = String.fromCodePoint(LEGACY_BEAR_CP);
  return String(mood).replaceAll(bear, '🐰');
}

function readRoleCache() {
  try {
    const raw = localStorage.getItem(ROLE_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function rememberSenderRole(id, senderRole) {
  if (!id || (senderRole !== 'he' && senderRole !== 'she')) return;
  try {
    const map = readRoleCache();
    map[id] = senderRole;
    localStorage.setItem(ROLE_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function resolveSenderRole(item, couple, roleCache) {
  if (item?.senderRole === 'he' || item?.senderRole === 'she') {
    return item.senderRole;
  }
  if (item?.id && (roleCache[item.id] === 'he' || roleCache[item.id] === 'she')) {
    return roleCache[item.id];
  }
  const author = String(item?.author || '').trim().toLowerCase();
  if (author) {
    const shePool = [
      couple?.she?.storyName,
      couple?.she?.realName,
      ...(couple?.she?.nicknames || []),
    ]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase());
    if (shePool.some((n) => author === n || author.includes(n))) return 'she';

    const hePool = [
      couple?.he?.storyName,
      couple?.he?.realName,
      ...(couple?.he?.nicknames || []),
    ]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase());
    if (hePool.some((n) => author === n || author.includes(n))) return 'he';
  }
  return 'he';
}

export default function MailboxTab({
  profile,
  role,
  initialLetters = [],
  cloudLetters = [],
  setCloudLetters,
  letterReceipts = {},
  setLetterReceipts,
  guestbook = [],
  setGuestbook,
  apiToken,
  meowMode,
  autoOpenLetterTick = 0,
  onConsumeAutoOpenLetter,
  onTriggerStarRain,
  onToast,
}) {
  const { couple, avatars } = profile;
  const senderRole = role === 'she' ? 'she' : 'he';
  const isShe = senderRole === 'she';
  const me = isShe ? couple.she : couple.he;
  const partner = isShe ? couple.he : couple.she;
  const myAvatar = isShe ? avatars?.she : avatars?.he;
  const defaultAuthor = me.storyName;

  // 3~4 cute quick signature paper-tags from current role's nicknames
  const quickSignTags = useMemo(() => {
    const list = Array.isArray(me.nicknames) ? me.nicknames : [defaultAuthor];
    const unique = [];
    for (const n of list) {
      const clean = String(n || '').trim();
      if (clean && !unique.includes(clean)) unique.push(clean);
      if (unique.length >= 4) break;
    }
    return unique;
  }, [me.nicknames, defaultAuthor]);

  const [roleCache, setRoleCache] = useState(() => readRoleCache());
  const [openLetter, setOpenLetter] = useState(null);
  const [unsealingLetter, setUnsealingLetter] = useState(null); // plays wax-seal opening animation
  const [showWriteLetter, setShowWriteLetter] = useState(false);
  const [letterForm, setLetterForm] = useState({
    title: '',
    author: defaultAuthor,
    recipient: partner.storyName,
    content: '',
  });
  const [noteAuthor, setNoteAuthor] = useState(defaultAuthor);
  const [noteMood, setNoteMood] = useState(MOODS[0]);
  const [noteText, setNoteText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const letterHistoryPushedRef = useRef(false);
  const writeHistoryPushedRef = useRef(false);
  const readerScrollRef = useRef(null);
  const unsealTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (unsealTimerRef.current) clearTimeout(unsealTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setNoteAuthor(defaultAuthor);
    setLetterForm((prev) => ({
      ...prev,
      author: defaultAuthor,
      recipient: partner.storyName,
    }));
  }, [defaultAuthor, partner.storyName]);

  const allLetters = useMemo(
    () => [
      ...cloudLetters.map((l) => ({ ...l, isCustom: true })),
      ...initialLetters.map((l) => ({ ...l, isCustom: false })),
    ],
    [cloudLetters, initialLetters]
  );

  const openLetterReader = useCallback(
    (letter, { skipAnimation = false } = {}) => {
      if (!letter) return;

      // Determine whether opening this letter permanently signs/stamps it:
      // Any recipient opening a letter written by the partner permanently marks it 已签收!
      const letterSender = resolveSenderRole(letter, couple, roleCache);
      const isRecipientOpening = letterSender !== senderRole;
      const existingReceipt = letterReceipts?.[letter.id] || null;
      const willNewlySign = isRecipientOpening && !existingReceipt;

      if (willNewlySign) {
        const signedAt = nowFullTimestamp();
        const optimisticReceipt = {
          signedAt,
          signedByRole: senderRole,
          signedByName: me.storyName,
          createdAt: new Date().toISOString(),
        };
        setLetterReceipts?.((prev) => ({ ...(prev || {}), [letter.id]: optimisticReceipt }));
        signLetterReceipt(
          {
            letterId: letter.id,
            signedByRole: senderRole,
            signedByName: me.storyName,
            signedAt,
          },
          apiToken
        ).then((res) => {
          if (res?.receipts) setLetterReceipts?.(res.receipts);
        });
      }

      const finishOpen = () => {
        setUnsealingLetter(null);
        setOpenLetter(letter);
        onTriggerStarRain?.();
        if (willNewlySign) {
          onToast?.(`💌 已拆封签收 · ${me.storyName}已永久珍藏这封星夜长信 ✨`);
        }
        if (!letterHistoryPushedRef.current) {
          try {
            window.history.pushState({ letterOpen: true }, '', window.location.href);
            letterHistoryPushedRef.current = true;
          } catch {
            // ignore history errors
          }
        }
        requestAnimationFrame(() => {
          if (readerScrollRef.current) readerScrollRef.current.scrollTop = 0;
        });
      };

      const prefersReduce =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (skipAnimation || prefersReduce) {
        finishOpen();
        return;
      }

      if (unsealTimerRef.current) clearTimeout(unsealTimerRef.current);
      setUnsealingLetter({ letter, isFirstSign: willNewlySign });
      onTriggerStarRain?.();
      unsealTimerRef.current = setTimeout(finishOpen, willNewlySign ? 720 : 480);
    },
    [couple, roleCache, senderRole, letterReceipts, me.storyName, setLetterReceipts, apiToken, onTriggerStarRain, onToast]
  );

  const closeLetterReader = useCallback(() => {
    setOpenLetter(null);
    if (letterHistoryPushedRef.current) {
      letterHistoryPushedRef.current = false;
      try {
        window.history.back();
      } catch {
        // ignore
      }
    }
  }, []);

  const openWriteModal = useCallback(() => {
    setShowWriteLetter(true);
    if (!writeHistoryPushedRef.current) {
      try {
        window.history.pushState({ writeLetterOpen: true }, '', window.location.href);
        writeHistoryPushedRef.current = true;
      } catch {
        // ignore
      }
    }
  }, []);

  const closeWriteModal = useCallback(() => {
    setShowWriteLetter(false);
    if (writeHistoryPushedRef.current) {
      writeHistoryPushedRef.current = false;
      try {
        window.history.back();
      } catch {
        // ignore
      }
    }
  }, []);

  // Support deep-link auto-open from HomeTab ("拆开第一封星夜长信")
  useEffect(() => {
    if (autoOpenLetterTick > 0) {
      const target = initialLetters[0] || allLetters[0];
      if (target) {
        openLetterReader({ ...target, isCustom: !initialLetters[0] });
      }
      onConsumeAutoOpenLetter?.();
    }
  }, [autoOpenLetterTick, initialLetters, allLetters, openLetterReader, onConsumeAutoOpenLetter]);

  // Listen to browser/phone Back button & Escape key to exit full-screen reader or write modal
  useEffect(() => {
    const onPopState = () => {
      if (letterHistoryPushedRef.current || openLetter) {
        letterHistoryPushedRef.current = false;
        setOpenLetter(null);
      }
      if (writeHistoryPushedRef.current || showWriteLetter) {
        writeHistoryPushedRef.current = false;
        setShowWriteLetter(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (openLetter) closeLetterReader();
        else if (showWriteLetter) closeWriteModal();
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openLetter, showWriteLetter, closeLetterReader, closeWriteModal]);

  // Lock background page scroll while full-screen letter reader or write modal is open
  useEffect(() => {
    if (!openLetter && !showWriteLetter) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [openLetter, showWriteLetter]);

  const handleSaveLetter = async (e) => {
    e.preventDefault();
    if (!letterForm.title.trim() || !letterForm.content.trim()) {
      onToast?.('给信起个标题、写几句想说的话吧 💌');
      return;
    }
    setSubmitting(true);
    try {
      const nowStr = nowFullTimestamp();
      const payload = {
        title: letterForm.title.trim(),
        author: letterForm.author.trim() || defaultAuthor,
        senderRole,
        recipient: letterForm.recipient.trim() || partner.storyName,
        date: nowStr,
        timeStr: nowStr,
        stamp: `${couple.he.storyName} ♥ ${couple.she.storyName}`,
        content: letterForm.content.trim(),
      };
      const res = await addCloudItem('letters', payload, apiToken);
      const savedId = res.item?.id;
      if (savedId) {
        rememberSenderRole(savedId, senderRole);
        setRoleCache((prev) => ({ ...prev, [savedId]: senderRole }));
      }
      if (res.items) {
        setCloudLetters(
          res.items.map((it) => (it.id === savedId ? { ...it, senderRole: it.senderRole || senderRole } : it))
        );
      } else {
        setCloudLetters((prev) => [{ ...res.item, senderRole }, ...prev]);
      }

      closeWriteModal();
      setLetterForm({
        title: '',
        author: defaultAuthor,
        recipient: partner.storyName,
        content: '',
      });
      onTriggerStarRain?.();
      onToast?.('💌 新信已贴好邮票封存');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteLetter = async (id) => {
    const res = await deleteCloudItem('letters', id, apiToken);
    if (res.items) setCloudLetters(res.items);
    else setCloudLetters((prev) => prev.filter((x) => x.id !== id));
    closeLetterReader();
    onToast?.('已轻轻收起这封信');
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    const content = noteText.trim();
    if (!content) return;
    setSubmitting(true);
    try {
      const payload = {
        author: noteAuthor.trim() || defaultAuthor,
        senderRole,
        mood: noteMood,
        content,
        timeStr: nowFullTimestamp(),
      };
      const res = await addCloudItem('guestbook', payload, apiToken);
      const savedId = res.item?.id;
      if (savedId) {
        rememberSenderRole(savedId, senderRole);
        setRoleCache((prev) => ({ ...prev, [savedId]: senderRole }));
      }
      if (res.items) {
        setGuestbook(
          res.items.map((it) => (it.id === savedId ? { ...it, senderRole: it.senderRole || senderRole } : it))
        );
      } else {
        setGuestbook((prev) => [{ ...res.item, senderRole }, ...prev]);
      }
      setNoteText('');

      if (content.includes('好想你') || content.includes('我爱你') || content.includes('想你') || content.includes('爱你')) {
        onTriggerStarRain?.();
        onToast?.('✨ 下起小星星雨啦，悄悄话已刻进星空 💗');
      } else {
        onToast?.('✨ 悄悄话已放进紫色星空');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteNote = async (id) => {
    const res = await deleteCloudItem('guestbook', id, apiToken);
    if (res.items) setGuestbook(res.items);
    else setGuestbook((prev) => prev.filter((x) => x.id !== id));
    onToast?.('已轻轻抹去这条悄悄话');
  };

  const letterParagraphs = useMemo(() => {
    if (!openLetter?.content) return [];
    return String(openLetter.content)
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }, [openLetter]);

  return (
    <div className="page-wrap">
      {/* Section 1: Hand-drawn Wax-Sealed Love Letters */}
      <section className="page-hero page-hero-pink">
        <div className="page-hero-row">
          <div>
            <h2 className="page-heading">
              <Mail size={19} color="#ff7eb3" />
              <span>星夜情书箱</span>
            </h2>
            <p className="page-sub">
              {isShe
                ? `点开信封拆阅${couple.he.storyName}写给你的星夜长信，也可以随时封存写给他的心事 ✨`
                : `点开信封拆阅写给${couple.she.storyName}的星夜长信，也可以随时封存新的心事 ✨`}
            </p>
          </div>
          <button type="button" className="btn-primary" onClick={openWriteModal}>
            <Plus size={16} />
            <span>写一封新信</span>
          </button>
        </div>

        <div className="note-envelope-grid">
          {allLetters.map((letter) => {
            const receipt = letterReceipts?.[letter.id] || null;
            const letterSender = resolveSenderRole(letter, couple, roleCache);
            const isSentByMe = letterSender === senderRole;
            return (
              <div
                key={letter.id}
                className={`note-envelope ${receipt ? 'is-signed' : ''}`}
                onClick={() => openLetterReader(letter)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openLetterReader(letter);
                  }
                }}
              >
                <div className="note-envelope-top">
                  <span className="ribbon-date">
                    {formatDateTimeFull(letter.timeStr || letter.createdAt || letter.date)}
                  </span>
                  {receipt ? (
                    <span className="note-wax-seal is-signed">
                      <CheckCircle2 size={12} />
                      <span>已签收</span>
                    </span>
                  ) : isSentByMe ? (
                    <span className="note-wax-seal is-waiting">📮 待{partner.storyName}签收</span>
                  ) : (
                    <span className="note-wax-seal is-unread">💌 点击拆封</span>
                  )}
                </div>
                <h3 className="note-envelope-title">{letter.title}</h3>
                <div className="note-envelope-meta" style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 8px' }}>
                  <span>寄件人：{letter.author}</span>
                  <span>→ 收件人：{letter.recipient}</span>
                </div>
                {receipt && (
                  <div className="note-envelope-receipt">
                    ✓ {receipt.signedByName || partner.storyName}已于 {formatDateTimeFull(receipt.signedAt)} 签收
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Starry Night Whispers Guestbook (Auto Role + Free Signature!) */}
      <section className="page-hero">
        <h2 className="page-heading">
          <Sparkles size={19} color="#ffe27a" />
          <span>星空悄悄话留言板</span>
        </h2>
        <p className="page-sub">
          随时留下想对彼此说的话（带上「好想你」或「我爱你」会下起小星星雨 ✨）
        </p>

        <form
          onSubmit={handleAddNote}
          style={{ display: 'flex', flexDirection: 'column', gap: 11, marginTop: 14, marginBottom: 18 }}
        >
          {/* Free Signature Panel — auto-bound to login role, zero He/She radio buttons */}
          <div className="note-sign-panel">
            <div className="note-sign-top">
              {myAvatar && (
                <img src={myAvatar} alt={defaultAuthor} className="note-sign-avatar" draggable={false} />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <label htmlFor="guestbook-sign-input" className="note-sign-label">
                  署名（可随便起可爱的名字）
                </label>
                <div className="note-sign-row">
                  <input
                    id="guestbook-sign-input"
                    type="text"
                    className="note-sign-input"
                    maxLength={24}
                    placeholder="比如：大猪蹄子、小帅、树懒、小猪…"
                    value={noteAuthor}
                    onChange={(e) => setNoteAuthor(e.target.value)}
                  />
                  <div className="note-nick-list" aria-label="快捷可爱署名">
                    {quickSignTags.map((nick) => (
                      <button
                        key={nick}
                        type="button"
                        className={`note-nick-tag ${noteAuthor.trim() === nick ? 'is-picked' : ''}`}
                        onClick={() => setNoteAuthor(nick)}
                      >
                        {nick}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Mood Stickers */}
          <div className="chip-row">
            {MOODS.map((m) => (
              <button
                key={m}
                type="button"
                className={`filter-pill ${noteMood === m ? 'is-active' : ''}`}
                onClick={() => setNoteMood(m)}
              >
                {m}
              </button>
            ))}
          </div>

          <textarea
            className="field-textarea"
            placeholder={
              meowMode
                ? `写一句留在紫色星空里的悄悄话吧（写长信请点上方「写一封新信」）${me.petSuffix || '喵'}~`
                : '写一句留在紫色星空里的悄悄话（写长信请点上方「写一封新信」哦）'
            }
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn-primary" disabled={submitting || !noteText.trim()}>
              <Send size={15} />
              <span>{submitting ? '放进星空中…' : '贴到星空留言板'}</span>
            </button>
          </div>
        </form>

        <div className="page-divider">
          <span>✦ 星空悄悄话 ({guestbook.length}) ✦</span>
        </div>

        {/* Saved Guestbook Whispers */}
        {guestbook.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '22px 10px',
              color: 'var(--ink-muted)',
              fontSize: 13.5,
            }}
          >
            还没有留言呢，来写下第一条留在紫色星空里的悄悄话吧 ✨
          </div>
        ) : (
          <div className="note-whisper-list">
            {guestbook.map((item) => {
              const itemRole = resolveSenderRole(item, couple, roleCache);
              const itemAvatar = itemRole === 'she' ? avatars?.she : avatars?.he;
              return (
                <div key={item.id} className={`note-whisper ${itemRole === 'he' ? 'is-he' : 'is-she'}`}>
                  {itemAvatar && (
                    <img
                      src={itemAvatar}
                      alt={item.author}
                      className="note-whisper-avatar"
                      draggable={false}
                    />
                  )}
                  <div className="note-whisper-card">
                    <div className="note-whisper-head">
                      <div className="chip-row" style={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
                        <span className="note-whisper-author">{item.author}</span>
                        {item.mood && <span className="ribbon-tag">{sanitizeMood(item.mood)}</span>}
                        <span className="note-whisper-time">
                          {formatDateTimeFull(item.createdAt || item.timeStr)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="icon-pill-btn"
                        style={{ minHeight: 28, minWidth: 28, padding: '0 6px', flexShrink: 0 }}
                        onClick={() => handleDeleteNote(item.id)}
                        title="删除留言"
                      >
                        <Trash2 size={12} color="#ff9eb5" />
                      </button>
                    </div>
                    <div className="note-whisper-text">{item.content}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Wax-Seal Envelope Opening Animation Overlay */}
      {unsealingLetter &&
        createPortal(
          <div className="envelope-unseal-overlay" aria-live="polite">
            <div className="envelope-unseal-stage">
              <div className="envelope-unseal-body">
                <div className="envelope-unseal-paper">
                  <div className="envelope-unseal-paper-title">{unsealingLetter.letter.title}</div>
                  <div className="envelope-unseal-paper-lines">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
                <div className="envelope-unseal-pocket" />
                <div className="envelope-unseal-flap" />
                <div className="envelope-unseal-seal">
                  <Heart size={20} fill="#fff" color="#fff" />
                </div>
              </div>
              <div className="envelope-unseal-hint">
                {unsealingLetter.isFirstSign ? '✨ 正在揭开火漆印，签收这封星夜长信…' : '💌 正在展开星夜信笺…'}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Full-Screen Starry Stationery Letter Reader (Portaled to body for pure mobile scroll & Back support) */}
      {openLetter &&
        createPortal(
          <div className="page-reader" role="dialog" aria-modal="true" aria-label={openLetter.title}>
            <div className="page-reader-bg" aria-hidden="true" />
            <div className="page-reader-scrim" aria-hidden="true" />

            <header className="page-reader-header">
              <button type="button" className="page-reader-back" onClick={closeLetterReader}>
                <ArrowLeft size={16} />
                <span>返回信箱</span>
              </button>
              <span className="page-reader-header-title">💌 星夜长信</span>
              <button
                type="button"
                className="page-reader-close"
                onClick={closeLetterReader}
                aria-label="关闭信件"
              >
                <X size={18} />
              </button>
            </header>

            <div className="page-reader-scroll" ref={readerScrollRef}>
              <article className="page-reader-sheet">
                <span className="page-reader-tape" aria-hidden="true" />

                <div className="page-reader-stamp-row">
                  <div className="page-reader-wax">
                    <Heart size={13} fill="#fff" />
                    <span>{openLetter.stamp || `${couple.he.storyName} ♥ ${couple.she.storyName}`}</span>
                  </div>
                  <span className="ribbon-date">
                    {formatDateTimeFull(openLetter.timeStr || openLetter.createdAt || openLetter.date)}
                  </span>
                </div>

                <h2 className="page-reader-title">{openLetter.title}</h2>

                <div className="page-reader-meta">
                  <span>寄件人：{openLetter.author}</span>
                  <span aria-hidden="true">·</span>
                  <span>收件人：{openLetter.recipient}</span>
                </div>

                {letterReceipts?.[openLetter.id] && (
                  <div className="page-reader-signed-banner">
                    <CheckCircle2 size={14} />
                    <span>
                      {letterReceipts[openLetter.id].signedByName}已签收 ·{' '}
                      {formatDateTimeFull(letterReceipts[openLetter.id].signedAt)}
                    </span>
                  </div>
                )}

                <div className="page-reader-divider" aria-hidden="true">
                  ✦ ──── ☾ ♥ ☽ ──── ✦
                </div>

                <div className="page-reader-content">
                  {letterParagraphs.map((para, idx) => (
                    <p
                      key={idx}
                      className={idx === letterParagraphs.length - 1 && para.startsWith('——') ? 'is-signoff' : ''}
                    >
                      {para}
                    </p>
                  ))}
                </div>
              </article>
            </div>

            <footer className="page-reader-footer">
              <button type="button" className="page-reader-back-wide" onClick={closeLetterReader}>
                <ArrowLeft size={16} />
                <span>返回星夜信箱</span>
              </button>
              {openLetter.isCustom && (
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ minHeight: 42, fontSize: 13, flexShrink: 0 }}
                  onClick={() => handleDeleteLetter(openLetter.id)}
                >
                  <Trash2 size={14} /> 收起
                </button>
              )}
            </footer>
          </div>,
          document.body
        )}

      {/* Write New Letter Modal (Smooth touch scroll + prominent Back/Cancel + Free Signature) */}
      {showWriteLetter && (
        <div className="modal-backdrop" onClick={closeWriteModal}>
          <div className="page-modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="page-modal-head">
              <button type="button" className="page-modal-back-btn" onClick={closeWriteModal}>
                <ArrowLeft size={15} />
                <span>返回</span>
              </button>
              <h3 className="page-heading" style={{ fontSize: 17 }}>
                💌 封存一封星夜长信
              </h3>
              <button type="button" className="icon-pill-btn" onClick={closeWriteModal} aria-label="关闭">
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={handleSaveLetter}
              style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}
            >
              <div className="page-modal-body">
                <div>
                  <label className="page-field-label">信件标题</label>
                  <input
                    type="text"
                    className="field-input page-compact-input"
                    placeholder={
                      isShe
                        ? `例如：写给${couple.he.storyName}的回信 / 我们的第一个纪念日`
                        : `例如：写给${couple.she.storyName}的新信 / 我们的第一个纪念日`
                    }
                    value={letterForm.title}
                    onChange={(e) => setLetterForm((f) => ({ ...f, title: e.target.value }))}
                    required
                  />
                </div>

                <div className="page-modal-grid">
                  <div>
                    <label className="page-field-label">署名（可随便起可爱的名字）</label>
                    <input
                      type="text"
                      className="field-input page-compact-input"
                      maxLength={30}
                      placeholder="比如：大猪蹄子、树懒、小猪…"
                      value={letterForm.author}
                      onChange={(e) => setLetterForm((f) => ({ ...f, author: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="page-field-label">写给谁</label>
                    <input
                      type="text"
                      className="field-input page-compact-input"
                      maxLength={30}
                      value={letterForm.recipient}
                      onChange={(e) => setLetterForm((f) => ({ ...f, recipient: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="note-nick-list">
                  <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>小纸签署名：</span>
                  {quickSignTags.map((nick) => (
                    <button
                      key={nick}
                      type="button"
                      className={`note-nick-tag ${letterForm.author.trim() === nick ? 'is-picked' : ''}`}
                      onClick={() => setLetterForm((f) => ({ ...f, author: nick }))}
                    >
                      {nick}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="page-field-label">正文</label>
                  <textarea
                    className="field-textarea"
                    style={{ minHeight: 130, padding: '10px 12px' }}
                    placeholder={`把此刻最想对${partner.storyName}说的话慢慢写下来吧…`}
                    value={letterForm.content}
                    onChange={(e) => setLetterForm((f) => ({ ...f, content: e.target.value }))}
                    required
                  />
                </div>
              </div>

              <div className="page-modal-foot">
                <button type="button" className="btn-ghost" onClick={closeWriteModal}>
                  ← 返回
                </button>
                <button type="submit" className="btn-primary" disabled={submitting}>
                  {submitting ? '封存中…' : '贴上邮票封存 💌'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
