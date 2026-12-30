import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  BarChart3,
  Milestone,
  Images,
  Mail,
  Lock,
  RefreshCw,
  X,
} from 'lucide-react';
import './styles/pages.css';
import StarCanvas from './components/StarCanvas';
import LockScreen from './components/LockScreen';
import MusicPlayer from './components/MusicPlayer';
import HomeTab from './components/HomeTab';
import StatsTab from './components/StatsTab';
import TimelineTab from './components/TimelineTab';
import SearchTab from './components/SearchTab';
import MailboxTab from './components/MailboxTab';
import { unlockVaultWithPin } from './utils/crypto';
import {
  DEFAULT_HIDDEN_PHOTO_IDS,
  loadCloudCollection,
  loadLettersAndReceipts,
  loadPhotoWallState,
} from './utils/api';

const TABS = [
  { id: 'home', label: '星空主页', icon: Sparkles },
  { id: 'stats', label: '星光统计', icon: BarChart3 },
  { id: 'timeline', label: '相遇星轨', icon: Milestone },
  { id: 'search', label: '星海拾光', icon: Images },
  { id: 'mailbox', label: '星夜信箱', icon: Mail },
];

const VALID_TAB_IDS = new Set(TABS.map((t) => t.id));

function parseHashTab() {
  const raw = (window.location.hash || '').replace(/^#\/?/, '').trim();
  return VALID_TAB_IDS.has(raw) ? raw : 'home';
}

function scrollPageToTop() {
  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  } catch {
    window.scrollTo(0, 0);
  }
  if (document.documentElement) document.documentElement.scrollTop = 0;
  if (document.body) document.body.scrollTop = 0;
}

export default function App() {
  const [vaultDoc, setVaultDoc] = useState(null);
  const [vaultErr, setVaultErr] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [unlockErr, setUnlockErr] = useState('');
  const [session, setSession] = useState(null);

  const [tab, setTab] = useState(() => parseHashTab());
  const [autoOpenLetterTick, setAutoOpenLetterTick] = useState(0);
  const [meowMode, setMeowMode] = useState(false);
  const [burstNonce, setBurstNonce] = useState(0);
  const [toast, setToast] = useState('');
  const [searchFocusTick, setSearchFocusTick] = useState(0);

  // Custom sleeping hug background image auto-detection (mobile 9:16 vs desktop/tablet 16:9)
  const [bgUrl, setBgUrl] = useState('');
  const [syncing, setSyncing] = useState(false);

  // In-memory refs for instant manual/visibility refresh without persisting PIN
  const pinRef = useRef('');
  const vaultDocRef = useRef(null);
  const syncingRef = useRef(false);
  const lastAutoSyncRef = useRef(0);
  const collectionsRef = useRef({ timeline: [], guestbook: [], letters: [], customPhotos: [] });

  // Hidden easter egg modal: 嘉豪 ♥ 嘉欣 (unlocked via tapping rabbit 小美 5 times)
  const [showDollSecret, setShowDollSecret] = useState(false);

  // Persistent collections
  const [customTimeline, setCustomTimeline] = useState([]);
  const [cloudLetters, setCloudLetters] = useState([]);
  const [letterReceipts, setLetterReceipts] = useState({});
  const [guestbook, setGuestbook] = useState([]);
  const [photoWall, setPhotoWall] = useState({
    hiddenIds: DEFAULT_HIDDEN_PHOTO_IDS,
    captions: {},
    customPhotos: [],
  });

  useEffect(() => {
    collectionsRef.current = {
      timeline: customTimeline,
      guestbook,
      letters: cloudLetters,
      customPhotos: photoWall.customPhotos || [],
    };
  }, [customTimeline, guestbook, cloudLetters, photoWall]);

  const showToast = (msg) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3400);
    return () => clearTimeout(t);
  }, [toast]);

  // Unified hash router + guaranteed scroll-to-top on every tab switch
  const navigateToTab = useCallback((nextTab, opts = {}) => {
    const safeTab = VALID_TAB_IDS.has(nextTab) ? nextTab : 'home';
    setTab(safeTab);
    if (safeTab === 'mailbox' && opts?.openFirstLetter) {
      setAutoOpenLetterTick((n) => n + 1);
    }
    const targetHash = `#${safeTab}`;
    if (window.location.hash !== targetHash) {
      window.history.pushState({ tab: safeTab }, '', targetHash);
    }
    scrollPageToTop();
    requestAnimationFrame(scrollPageToTop);
  }, []);

  // Listen to browser hashchange & phone back-button tab transitions
  useEffect(() => {
    const syncFromHash = () => {
      const hashTab = parseHashTab();
      setTab((prev) => {
        if (prev !== hashTab) {
          scrollPageToTop();
          requestAnimationFrame(scrollPageToTop);
        }
        return hashTab;
      });
    };
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
    };
  }, []);

  // Always start at top after tab changes or unlocking
  useEffect(() => {
    if (!session) return;
    scrollPageToTop();
    const raf = requestAnimationFrame(scrollPageToTop);
    return () => cancelAnimationFrame(raf);
  }, [tab, session]);

  // Lock body scroll when doll secret modal is open
  useEffect(() => {
    if (!showDollSecret) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showDollSecret]);

  // Load vault metadata on boot
  useEffect(() => {
    fetch(`/vault/vault.enc.json?_t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error('星夜花园暂时打不开，刷新一下试试吧');
        return r.json();
      })
      .then((doc) => {
        vaultDocRef.current = doc;
        setVaultDoc(doc);
      })
      .catch((e) => setVaultErr(e.message || '星夜花园加载失败'));
  }, []);

  // Auto-detect background illustration via /images/bg-manifest.json
  useEffect(() => {
    let active = true;
    let manifest = null;
    const pick = () => {
      if (!active || !manifest) return;
      const isPortrait = window.innerWidth < 768;
      const chosen = isPortrait
        ? manifest.mobile || manifest.desktop || ''
        : manifest.desktop || manifest.mobile || '';
      setBgUrl(chosen);
    };
    fetch('/images/bg-manifest.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => {
        manifest = m;
        pick();
      })
      .catch(() => {});
    window.addEventListener('resize', pick);
    return () => {
      active = false;
      window.removeEventListener('resize', pick);
    };
  }, []);

  // Keyboard shortcut: '/' -> jump to search
  useEffect(() => {
    const onKey = (e) => {
      if (!session) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (e.key === '/' && tag !== 'input' && tag !== 'textarea') {
        e.preventDefault();
        navigateToTab('search');
        setSearchFocusTick((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, navigateToTab]);

  // Immediately sync all cloud messages, letters, custom timeline nodes, and latest archive
  const handleSyncAll = useCallback(
    async ({ silent = false } = {}) => {
      if (!session || syncingRef.current) return;
      syncingRef.current = true;
      setSyncing(true);
      lastAutoSyncRef.current = Date.now();

      const prevGbIds = new Set((collectionsRef.current.guestbook || []).map((x) => x?.id).filter(Boolean));
      const prevLtIds = new Set((collectionsRef.current.letters || []).map((x) => x?.id).filter(Boolean));
      const prevTlIds = new Set((collectionsRef.current.timeline || []).map((x) => x?.id).filter(Boolean));
      const prevPhIds = new Set((collectionsRef.current.customPhotos || []).map((x) => x?.id).filter(Boolean));

      try {
        const vaultPromise = fetch(`/vault/vault.enc.json?_t=${Date.now()}`, { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);

        const [tl, gb, lt, ph, freshVault] = await Promise.all([
          loadCloudCollection('timeline', session.apiToken, { force: true }),
          loadCloudCollection('guestbook', session.apiToken, { force: true }),
          loadLettersAndReceipts(session.apiToken, { force: true }),
          loadPhotoWallState(session.apiToken, { force: true }),
          vaultPromise,
        ]);

        setCustomTimeline(tl.items);
        setGuestbook(gb.items);
        setCloudLetters(lt.items);
        setLetterReceipts(lt.receipts || {});
        setPhotoWall(ph.data);

        let vaultUpdated = false;
        const curVault = vaultDocRef.current;
        if (
          freshVault &&
          pinRef.current &&
          (freshVault.iv !== curVault?.iv ||
            freshVault.updatedAt !== curVault?.updatedAt ||
            freshVault.generatedAt !== curVault?.generatedAt)
        ) {
          try {
            const refreshedSession = await unlockVaultWithPin(freshVault, pinRef.current);
            vaultDocRef.current = freshVault;
            setVaultDoc(freshVault);
            setSession(refreshedSession);
            vaultUpdated = true;
          } catch {
            // Keep current unlocked session if re-decrypt fails
          }
        }

        const newGbCount = gb.items.filter((x) => x?.id && !prevGbIds.has(x.id)).length;
        const newLtCount = lt.items.filter((x) => x?.id && !prevLtIds.has(x.id)).length;
        const newTlCount = tl.items.filter((x) => x?.id && !prevTlIds.has(x.id)).length;
        const newPhCount = (ph.data?.customPhotos || []).filter((x) => x?.id && !prevPhIds.has(x.id)).length;
        const cloudOk = tl.mode === 'cloud' || gb.mode === 'cloud' || lt.mode === 'cloud' || ph.mode === 'cloud';

        const updates = [];
        if (newGbCount > 0) updates.push(`${newGbCount} 条新留言`);
        if (newLtCount > 0) updates.push(`${newLtCount} 封新信件`);
        if (newPhCount > 0) updates.push(`${newPhCount} 张新照片`);
        if (newTlCount > 0) updates.push(`${newTlCount} 颗新星轨`);
        if (vaultUpdated) updates.push('最新回忆与统计');

        if (updates.length > 0) {
          setBurstNonce((n) => n + 1);
          showToast(`✨ 已同步：收到 ${updates.join('、')}`);
        } else if (!silent) {
          showToast(
            cloudOk
              ? '✨ 已同步全部消息，当前已是最新啦'
              : '🌙 暂时没连上星海，稍后再点一下刷新试试～'
          );
        }
      } catch {
        if (!silent) {
          showToast('🌙 暂时没连上星海，稍后再点一下刷新试试～');
        }
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }
    },
    [session]
  );

  // Quietly refresh when returning to the WeChat/browser tab (throttled to 15s)
  useEffect(() => {
    if (!session) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastAutoSyncRef.current > 15000) {
        handleSyncAll({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [session, handleSyncAll]);

  const handleUnlock = async (pin) => {
    if (!vaultDoc) return;
    setUnlocking(true);
    setUnlockErr('');
    try {
      const unlocked = await unlockVaultWithPin(vaultDoc, pin);
      pinRef.current = String(pin || '').trim();
      setSession(unlocked);
      setTab('home');
      setAutoOpenLetterTick(0);
      setShowDollSecret(false);
      window.history.replaceState({ tab: 'home' }, '', '#home');
      setBurstNonce((n) => n + 1);
      showToast(unlocked.welcome);
      scrollPageToTop();
      requestAnimationFrame(scrollPageToTop);

      // Load saved stories, whispers, letters+receipts, and photo wall state in parallel
      const [tl, gb, lt, ph] = await Promise.all([
        loadCloudCollection('timeline', unlocked.apiToken),
        loadCloudCollection('guestbook', unlocked.apiToken),
        loadLettersAndReceipts(unlocked.apiToken),
        loadPhotoWallState(unlocked.apiToken),
      ]);
      setCustomTimeline(tl.items);
      setGuestbook(gb.items);
      setCloudLetters(lt.items);
      setLetterReceipts(lt.receipts || {});
      setPhotoWall(ph.data);
      lastAutoSyncRef.current = Date.now();
    } catch (e) {
      setUnlockErr(e.message || '解锁失败');
    } finally {
      setUnlocking(false);
    }
  };

  const triggerStarRain = () => setBurstNonce((n) => n + 1);

  const toggleMeow = () => {
    setMeowMode((prev) => {
      const next = !prev;
      showToast(
        next
          ? '🐱🐶 已切换「喵 / 汪」模式：“这样说话，根本让我吵不起来 喵”'
          : '✨ 已切回普通模式（随时可再点小猫小狗哦）'
      );
      return next;
    });
  };

  const handleHomeJumpToTab = useCallback(
    (nextTab, opts) => {
      if (nextTab === 'mailbox') {
        const shouldOpen = opts?.openFirstLetter !== false;
        navigateToTab('mailbox', { openFirstLetter: shouldOpen });
      } else {
        navigateToTab(nextTab, opts);
      }
    },
    [navigateToTab]
  );

  const consumeAutoOpenLetter = useCallback(() => {
    setAutoOpenLetterTick(0);
  }, []);

  const isShe = session?.role === 'she';
  const heName = session?.data?.profile?.couple?.he?.storyName || '何树';
  const sheName = session?.data?.profile?.couple?.she?.storyName || '杨桐';
  const dollName = session?.data?.profile?.couple?.doll?.name || '小美';

  return (
    <>
      {bgUrl && (
        <>
          <div
            className="custom-bg-layer"
            style={{ backgroundImage: `url(${bgUrl})` }}
            aria-hidden="true"
          />
          <div className="custom-bg-scrim" aria-hidden="true" />
        </>
      )}

      <StarCanvas burstNonce={burstNonce} />

      {toast && <div className="toast-banner">{toast}</div>}

      {!session ? (
        <LockScreen
          question={vaultErr ? `加载失败：${vaultErr}` : vaultDoc?.lockQuestion}
          onUnlock={handleUnlock}
          unlocking={unlocking || !vaultDoc}
          error={unlockErr}
        />
      ) : (
        <div className="app-shell">
          {/* Top Sticky Navigation */}
          <header className="top-bar">
            <div className="brand-pill" onClick={() => navigateToTab('home')} style={{ cursor: 'pointer' }}>
              <span>{heName}</span>
              <span className="brand-heart">♥</span>
              <span>{sheName}</span>
            </div>

            {/* PC Wide Nav */}
            <nav className="desktop-nav-links" aria-label="主导航">
              {TABS.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`desktop-nav-btn ${tab === t.id ? 'active' : ''}`}
                    onClick={() => navigateToTab(t.id)}
                  >
                    <Icon size={15} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="top-actions">
              <button
                type="button"
                className={`icon-pill-btn ${meowMode ? 'active' : ''}`}
                onClick={toggleMeow}
                title="切换「你用喵，我用汪」专属彩蛋模式"
              >
                <span>{meowMode ? '🐱汪' : '🐱'}</span>
              </button>

              <button
                type="button"
                className={`icon-pill-btn ${syncing ? 'active' : ''}`}
                onClick={() => handleSyncAll({ silent: false })}
                disabled={syncing}
                aria-label="刷新并立刻同步所有消息"
                title={syncing ? '正在同步星海消息…' : '刷新并立刻同步最新留言、信件与星轨'}
              >
                <RefreshCw size={15} className={syncing ? 'refresh-spin' : ''} />
              </button>

              <MusicPlayer bgm={session.data.profile.bgm} onToast={showToast} />

              <button
                type="button"
                className="icon-pill-btn"
                onClick={() => {
                  pinRef.current = '';
                  setSession(null);
                  setTab('home');
                  setShowDollSecret(false);
                  setAutoOpenLetterTick(0);
                  window.history.replaceState({ tab: 'home' }, '', '#home');
                  scrollPageToTop();
                }}
                title="锁定返回密码页"
              >
                <Lock size={14} />
              </button>
            </div>
          </header>

          {/* Main Tab Content */}
          <main className="main-content">
            {tab === 'home' && (
              <HomeTab
                profile={session.data.profile}
                stats={session.data.stats}
                role={session.role}
                meowMode={meowMode}
                onTriggerStarRain={triggerStarRain}
                onToast={showToast}
                onOpenDollSecret={() => setShowDollSecret(true)}
                onJumpToTab={handleHomeJumpToTab}
              />
            )}

            {tab === 'stats' && (
              <StatsTab
                profile={session.data.profile}
                stats={session.data.stats}
                role={session.role}
                onTriggerStarRain={triggerStarRain}
              />
            )}

            {tab === 'timeline' && (
              <TimelineTab
                profile={session.data.profile}
                role={session.role}
                initialTimeline={session.data.initialTimeline}
                customNodes={customTimeline}
                setCustomNodes={setCustomTimeline}
                apiToken={session.apiToken}
                onTriggerStarRain={triggerStarRain}
                onToast={showToast}
              />
            )}

            {tab === 'search' && (
              <SearchTab
                messages={session.data.messages}
                profile={session.data.profile}
                role={session.role}
                dekKey={session.dekKey}
                apiToken={session.apiToken}
                photoWall={photoWall}
                setPhotoWall={setPhotoWall}
                focusTrigger={searchFocusTick}
                onTriggerStarRain={triggerStarRain}
                onToast={showToast}
              />
            )}

            {tab === 'mailbox' && (
              <MailboxTab
                profile={session.data.profile}
                role={session.role}
                initialLetters={session.data.initialLetters}
                cloudLetters={cloudLetters}
                setCloudLetters={setCloudLetters}
                letterReceipts={letterReceipts}
                setLetterReceipts={setLetterReceipts}
                guestbook={guestbook}
                setGuestbook={setGuestbook}
                apiToken={session.apiToken}
                meowMode={meowMode}
                autoOpenLetterTick={autoOpenLetterTick}
                onConsumeAutoOpenLetter={consumeAutoOpenLetter}
                onTriggerStarRain={triggerStarRain}
                onToast={showToast}
              />
            )}
          </main>

          {/* Floating Mobile & Tablet Bottom Navigation */}
          <nav className="bottom-nav" aria-label="底部导航">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`nav-item ${tab === t.id ? 'active' : ''}`}
                  onClick={() => navigateToTab(t.id)}
                >
                  <Icon size={18} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}

      {/* Hidden Easter Egg Modal: 嘉豪 ♥ 嘉欣 (Unlocked via tapping rabbit 小美 5 times) */}
      {showDollSecret && (
        <div className="modal-backdrop" onClick={() => setShowDollSecret(false)}>
          <div className="modal-panel" style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="icon-pill-btn"
                onClick={() => setShowDollSecret(false)}
                aria-label="关闭隐藏勋章弹窗"
              >
                <X size={16} />
              </button>
            </div>
            <div className="page-doll-medal">🐰✨💗</div>
            <div>
              <span className="page-doll-tip">🐰 小兔子「{dollName}」悄悄递来了一枚隐藏徽章</span>
            </div>
            <h3 className="section-title" style={{ justifyContent: 'center', marginBottom: 10 }}>
              限定隐藏勋章解锁：嘉豪 ♥ 嘉欣
            </h3>
            <p style={{ fontSize: 14.5, color: 'var(--ink-soft)', lineHeight: 1.85, margin: '0 0 18px' }}>
              恭喜发现兔子玩偶「{dollName} 🐰」藏起来的神秘暗号！
              <br />
              {isShe ? (
                <>
                  如果他是<strong style={{ color: 'var(--star-yellow)' }}>嘉豪</strong>，那你就是独一无二的
                  <strong style={{ color: 'var(--heart-pink)' }}>嘉欣</strong>；
                  <br />
                  你是<strong style={{ color: 'var(--heart-pink)' }}>{sheName}</strong>，他是永远挂在你身上的小树懒
                  <strong style={{ color: 'var(--star-yellow)' }}>{heName}</strong>。
                  <br />
                  晚安的时候，你抱着小兔子{dollName} 🐰，他抱着你 🌙
                </>
              ) : (
                <>
                  如果我是<strong style={{ color: 'var(--star-yellow)' }}>嘉豪</strong>，那你就是独一无二的
                  <strong style={{ color: 'var(--heart-pink)' }}>嘉欣</strong>；
                  <br />
                  你是<strong style={{ color: 'var(--heart-pink)' }}>{sheName}</strong>，我是永远挂在你身上的小树懒
                  <strong style={{ color: 'var(--star-yellow)' }}>{heName}</strong>。
                  <br />
                  晚安的时候，你抱着小兔子{dollName} 🐰，我抱着你 🌙
                </>
              )}
            </p>
            <button type="button" className="btn-primary" onClick={() => setShowDollSecret(false)}>
              收进心底 💖
            </button>
          </div>
        </div>
      )}
    </>
  );
}
