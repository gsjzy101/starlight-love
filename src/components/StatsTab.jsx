import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Moon,
  Heart,
  PhoneCall,
  Feather,
  X,
} from 'lucide-react';
import '../styles/diary.css';
import { formatDuration, formatDurationCompact } from '../utils/time';

const PAGES = [
  { num: '01', short: '扉页', title: '声音把千余公里折成 0 厘米' },
  { num: '02', short: '月光刻度', title: '每日连麦波形与深夜星轨' },
  { num: '03', short: '心动剪贴', title: '爱你与想你' },
  { num: '04', short: '通话日记', title: '每一通挂在耳边的星光' },
  { num: '05', short: '星夜拾光', title: '我们的字里行间' },
];

const FLIP_DURATION_MS = 540;

function buildSmoothWavePath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const midX = ((p0.x + p1.x) / 2).toFixed(1);
    const midY = ((p0.y + p1.y) / 2).toFixed(1);
    if (i === 0) {
      d += ` Q ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} ${midX} ${midY}`;
    } else {
      d += ` T ${midX} ${midY}`;
    }
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

export default function StatsTab({ profile, stats, onTriggerStarRain }) {
  const safeCalls = stats?.calls || {};
  const safeOverview = stats?.overview || {};
  const safeSentiment = stats?.sentiment || {};
  const safeHourly = stats?.hourly || { messages: [], callMinutes: [] };

  const heName = profile?.couple?.he?.storyName || '何树';
  const sheName = profile?.couple?.she?.storyName || '杨桐';
  const heAvatar = profile?.avatars?.he || '';
  const sheAvatar = profile?.avatars?.she || '';

  const dailySeries = Array.isArray(safeCalls.dailySeries) ? safeCalls.dailySeries : [];
  const callRecords = Array.isArray(safeCalls.records) ? safeCalls.records : [];
  const hourlyMsgs = Array.isArray(safeHourly.messages) && safeHourly.messages.length === 24
    ? safeHourly.messages
    : new Array(24).fill(0);
  const hourlyCalls = Array.isArray(safeHourly.callMinutes) && safeHourly.callMinutes.length === 24
    ? safeHourly.callMinutes
    : new Array(24).fill(0);
  const sweetQuotes = useMemo(
    () => (Array.isArray(safeSentiment.sweetQuotes) ? safeSentiment.sweetQuotes.filter((q) => q && q.text) : []),
    [safeSentiment.sweetQuotes]
  );

  // Page navigation & 60fps flip state (rapid-click safe)
  const [pageIndex, setPageIndex] = useState(0);
  const [flipState, setFlipState] = useState(null); // { from, to, dir: 'next' | 'prev', key }
  const flipTimerRef = useRef(null);
  const flipKeyRef = useRef(0);
  const touchStartRef = useRef(null);
  const lastStarRainRef = useRef(0);

  // Interactive page states
  const [modalCat, setModalCat] = useState(null); // 'love' | 'miss' | 'like' | null
  const pushedHistoryRef = useRef(false);
  const [callFilter, setCallFilter] = useState('all'); // 'all' | 'overnight' | 'he' | 'she'
  const [selectedDayDate, setSelectedDayDate] = useState(() => safeCalls.longestDay?.date || dailySeries[dailySeries.length - 1]?.date || '');
  const [selectedHour, setSelectedHour] = useState(() => {
    let bestHr = 23;
    let bestScore = -1;
    for (let hr = 0; hr < 24; hr += 1) {
      const sc = (hourlyMsgs[hr] || 0) + (hourlyCalls[hr] || 0) * 0.35;
      if (sc > bestScore) {
        bestScore = sc;
        bestHr = hr;
      }
    }
    return bestHr;
  });

  // Page 5 tear-off starlight slip state
  const [slipIdx, setSlipIdx] = useState(0);
  const [slipNonce, setSlipNonce] = useState(0);
  const [drawCount, setDrawCount] = useState(1);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
    };
  }, []);

  const triggerGentleStars = () => {
    const now = Date.now();
    if (now - lastStarRainRef.current > 850) {
      lastStarRainRef.current = now;
      onTriggerStarRain?.();
    }
  };

  const goToPage = (targetIdx) => {
    const clamped = Math.max(0, Math.min(PAGES.length - 1, targetIdx));
    const currentEffective = flipState ? flipState.to : pageIndex;
    if (clamped === currentEffective) return;

    const dir = clamped > currentEffective ? 'next' : 'prev';
    if (flipTimerRef.current) {
      clearTimeout(flipTimerRef.current);
      flipTimerRef.current = null;
    }

    flipKeyRef.current += 1;
    setPageIndex(clamped);
    setFlipState({
      from: currentEffective,
      to: clamped,
      dir,
      key: flipKeyRef.current,
    });

    flipTimerRef.current = setTimeout(() => {
      setFlipState(null);
      flipTimerRef.current = null;
    }, FLIP_DURATION_MS);
  };

  const closeSentimentModal = useCallback(() => {
    setModalCat(null);
    if (pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      try {
        if (window.history.state?.diaryModal) {
          window.history.back();
        }
      } catch {
        // ignore history error
      }
    }
  }, []);

  // Lock body scroll & bind browser/phone Back button while full-screen quote reader is open
  useEffect(() => {
    if (!modalCat) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onPopState = () => {
      pushedHistoryRef.current = false;
      setModalCat(null);
    };
    window.addEventListener('popstate', onPopState);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('popstate', onPopState);
    };
  }, [modalCat]);

  // Keyboard navigation on PC (Left/Right arrows + Escape closes modal)
  const navRef = useRef({ modalCat, pageIndex, flipState, goToPage, closeSentimentModal });
  navRef.current = { modalCat, pageIndex, flipState, goToPage, closeSentimentModal };

  useEffect(() => {
    const onKeyDown = (e) => {
      const cur = navRef.current;
      if (cur.modalCat) {
        if (e.key === 'Escape') cur.closeSentimentModal();
        return;
      }
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      const baseIdx = cur.flipState ? cur.flipState.to : cur.pageIndex;
      if (e.key === 'ArrowRight') {
        cur.goToPage(baseIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        cur.goToPage(baseIdx - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Mobile horizontal swipe gesture (does not hijack vertical scrolling!)
  const handleTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
  };

  const handleTouchEnd = (e) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    const dt = Date.now() - touchStartRef.current.time;
    touchStartRef.current = null;

    if (dt < 700 && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      if (dx < 0) {
        goToPage(pageIndex + 1);
      } else {
        goToPage(pageIndex - 1);
      }
    }
  };

  // Computed metrics (all dynamic)
  const totalCallSec = safeCalls.totalSeconds || 0;
  const heCallerSec = safeCalls.byCaller?.he?.durationSec || 0;
  const sheCallerSec = safeCalls.byCaller?.she?.durationSec || 0;
  const heCallPct = totalCallSec > 0 ? Math.round((heCallerSec / totalCallSec) * 100) : 50;
  const sheCallPct = 100 - heCallPct;

  const firstDateLabel = (safeOverview.firstTime || '').slice(0, 10) || '星夜起点';
  const lastDateLabel = (safeOverview.lastTime || '').slice(0, 10) || '此刻';

  // Page 2 SVG constellation wave points
  const chartData = useMemo(() => {
    const svgW = 420;
    const svgH = 176;
    const padL = 24;
    const padR = 24;
    const padT = 30;
    const padB = 34;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const maxSec = Math.max(1, ...dailySeries.map((d) => d.durationSec || 0));

    const pts = dailySeries.map((d, i) => {
      const ratioX = dailySeries.length <= 1 ? 0.5 : i / (dailySeries.length - 1);
      const x = padL + ratioX * plotW;
      const ratioY = (d.durationSec || 0) / maxSec;
      const y = padT + plotH - ratioY * (plotH - 8);
      const isPeak = d.date === safeCalls.longestDay?.date || (d.durationSec === maxSec && maxSec > 1);
      return { ...d, x, y, isPeak, hrs: ((d.durationSec || 0) / 3600).toFixed(1) };
    });

    const linePath = buildSmoothWavePath(pts);
    const baselineY = padT + plotH;
    const areaPath = pts.length
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${baselineY} L ${pts[0].x.toFixed(1)} ${baselineY} Z`
      : '';

    return { svgW, svgH, baselineY, pts, linePath, areaPath };
  }, [dailySeries, safeCalls.longestDay?.date]);

  const activeDayPoint =
    chartData.pts.find((p) => p.date === selectedDayDate) ||
    chartData.pts.find((p) => p.isPeak) ||
    chartData.pts[chartData.pts.length - 1] ||
    null;

  // Page 2 hourly calculations
  const hourlyStats = useMemo(() => {
    const scores = hourlyMsgs.map((m, hr) => m + (hourlyCalls[hr] || 0) * 0.3);
    const maxScore = Math.max(1, ...scores);
    const totalCallMin = hourlyCalls.reduce((acc, v) => acc + (v || 0), 0);
    const nightCallMin = hourlyCalls.reduce(
      (acc, v, hr) => (hr >= 21 || hr <= 7 ? acc + (v || 0) : acc),
      0
    );
    const nightCallPct = totalCallMin > 0 ? Math.round((nightCallMin / totalCallMin) * 100) : 0;
    return { scores, maxScore, nightCallPct };
  }, [hourlyMsgs, hourlyCalls]);

  // Page 3 sentiment data & modal config (ZERO developer jargon!)
  const loveData = safeSentiment.love || { total: 0, byHe: 0, byShe: 0, items: [] };
  const missData = safeSentiment.miss || { total: 0, byHe: 0, byShe: 0, items: [] };
  const likeData = safeSentiment.like || { total: 0, byHe: 0, byShe: 0, items: [] };
  const baobaoData = safeSentiment.baobao || { total: 0, byHe: 0, byShe: 0 };

  const openSentimentModal = (key) => {
    if (!modalCat && !pushedHistoryRef.current) {
      try {
        window.history.pushState({ ...(window.history.state || {}), diaryModal: true }, '');
        pushedHistoryRef.current = true;
      } catch {
        // ignore history error
      }
    }
    setModalCat(key);
    if (key === 'love' || key === 'miss') {
      triggerGentleStars();
    }
  };

  const modalMeta = {
    love: {
      shortTitle: '💗 「爱你」原话清单',
      title: '💗 每一句说给彼此的「爱你」',
      sub: '只收藏说给彼此听的真心话，每一句都闪着光 ✨',
      data: loveData,
    },
    miss: {
      shortTitle: '✨ 「想你」原话清单',
      title: '✨ 每一句漫出来的「想你」',
      sub: '只收藏说给彼此听的真心话，把跨过山海的思念夹进日记里 🌙',
      data: missData,
    },
    like: {
      shortTitle: '🌸 「喜欢你」原话清单',
      title: '🌸 每一声心动的「喜欢你」',
      sub: '只收藏说给彼此听的真心话，重温每次心跳加速的瞬间 💌',
      data: likeData,
    },
  };

  // Page 4 filtered calls & top overnight highlights
  const reversedCalls = useMemo(() => [...callRecords].reverse(), [callRecords]);
  const filteredCalls = useMemo(() => {
    if (callFilter === 'overnight') return reversedCalls.filter((r) => r.isOvernight);
    if (callFilter === 'he') return reversedCalls.filter((r) => r.caller === 'he');
    if (callFilter === 'she') return reversedCalls.filter((r) => r.caller === 'she');
    return reversedCalls;
  }, [reversedCalls, callFilter]);

  const topLongestCalls = useMemo(
    () => [...callRecords].sort((a, b) => (b.durationSec || 0) - (a.durationSec || 0)).slice(0, 3),
    [callRecords]
  );

  // Page 5 message & char comparison + tear-off slip
  const totalMsgs = safeOverview.totalMessages || 0;
  const byHeMsgs = safeOverview.byHe || 0;
  const bySheMsgs = safeOverview.byShe || 0;
  const heMsgPct = byHeMsgs + bySheMsgs > 0 ? Math.round((byHeMsgs / (byHeMsgs + bySheMsgs)) * 100) : 50;
  const sheMsgPct = 100 - heMsgPct;

  const totalChars = safeOverview.totalChars || 0;
  const heChars = safeOverview.charsByHe || 0;
  const sheChars = safeOverview.charsByShe || 0;
  const maxSenderChars = Math.max(1, heChars, sheChars);

  const currentSlip = sweetQuotes.length
    ? sweetQuotes[slipIdx % sweetQuotes.length]
    : {
        sender: 'he',
        timeStr: `${lastDateLabel} 星夜`,
        text: '今晚的星星也很亮，像听筒里传来的声音 ✨',
      };

  const handleTearSlip = () => {
    if (sweetQuotes.length > 1) {
      let next = Math.floor(Math.random() * sweetQuotes.length);
      if (next === slipIdx % sweetQuotes.length) {
        next = (next + 1) % sweetQuotes.length;
      }
      setSlipIdx(next);
    }
    setSlipNonce((n) => n + 1);
    setDrawCount((c) => c + 1);
    triggerGentleStars();
  };

  // ---------- Render Helpers for Each Page's Left & Right Halves ----------
  const renderPageHalf = (idx, side, uid = 'main') => {
    const waveFillId = `diaryWaveFill-${uid}`;
    const waveStrokeId = `diaryWaveStroke-${uid}`;

    if (idx === 0 && side === 'left') {
      return (
        <div className="diary-page-body">
          <div className="diary-kicker">
            <Sparkles size={13} color="#b46ee6" />
            <span>{firstDateLabel} ~ {lastDateLabel} · 星夜扉页</span>
          </div>
          <h2 className="diary-p1-title">
            声音把千余公里
            <br />
            <span className="diary-p1-accent">折成 0 厘米</span>
          </h2>

          {/* Hand-drawn starry arc uniting two distant stars */}
          <svg className="diary-distance-arc" viewBox="0 0 300 40" aria-hidden="true">
            <path
              d="M 18 32 Q 150 -4 282 32"
              fill="none"
              stroke="#d95c9c"
              strokeWidth="1.8"
              strokeDasharray="4 5"
              strokeLinecap="round"
            />
            <circle cx="18" cy="32" r="4.5" fill="#7c4dff" />
            <circle cx="282" cy="32" r="4.5" fill="#ff7eb3" />
            <rect x="108" y="4" width="84" height="20" rx="10" fill="#f3ebf9" stroke="rgba(217,92,156,0.28)" strokeWidth="1" />
            <text x="150" y="18" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#c93679">
              ♥ 0 cm ♥
            </text>
          </svg>

          <div className="diary-hero-callout">
            <div className="diary-hero-label">
              <PhoneCall size={13} color="#ffe27a" />
              <span>累计连麦陪伴总时长</span>
            </div>
            <div className="diary-hero-duration">{formatDuration(totalCallSec)}</div>
            <div className="diary-hero-sub">
              平均每次挂在耳边 {formatDuration(safeCalls.avgSeconds || 0)} · 把整片夜空聊成温柔的歌
            </div>
          </div>

          <div className="diary-seal-row">
            <span className="diary-wax-seal">📞 接通 {safeCalls.connectedCount || 0} 通</span>
            <span className="diary-moon-stamp">🌙 通宵连麦 {safeCalls.overnightCount || 0} 次</span>
          </div>

          <div className="diary-ribbon-scale">
            <div className="diary-ribbon-labels">
              <span>
                {heName}发起 {safeCalls.byCaller?.he?.count || 0} 次（{formatDurationCompact(heCallerSec)}）
              </span>
              <span>
                {sheName}发起 {safeCalls.byCaller?.she?.count || 0} 次（{formatDurationCompact(sheCallerSec)}）
              </span>
            </div>
            <div className="diary-ribbon-track">
              <div className="diary-ribbon-he" style={{ width: `${heCallPct}%` }} />
              <div className="diary-ribbon-she" style={{ width: `${sheCallPct}%` }} />
              <span className="diary-ribbon-heart" style={{ left: `${heCallPct}%` }}>
                💗
              </span>
            </div>
          </div>
        </div>
      );
    }

    if (idx === 0 && side === 'right') {
      const lc = safeCalls.longestCall;
      const mostDates = Array.isArray(safeCalls.mostCallsDay?.dates)
        ? safeCalls.mostCallsDay.dates.map((d) => d.slice(5)).join(' & ')
        : '—';
      const longestDate = safeCalls.longestDay?.date ? safeCalls.longestDay.date.slice(5) : '—';

      return (
        <div className="diary-page-body">
          <div className="diary-kicker">
            <Feather size={13} color="#c93e82" />
            <span>夹在扉页里的两张星光车票</span>
          </div>

          {/* Ticket Stub: Longest Call */}
          <div className="diary-ticket">
            <span className="diary-washi diary-washi-lavender" aria-hidden="true" />
            <div className="diary-ticket-head">
              <span>✦ 单次最长连麦 · 舍不得说再见</span>
              <span>NO.01</span>
            </div>
            <div className="diary-ticket-val">
              {lc ? formatDuration(lc.durationSec) : '等待点亮'}
            </div>
            <div className="diary-ticket-meta">
              {lc ? (
                <>
                  <span>
                    {lc.startStr.slice(5, 16)} → {lc.endStr.slice(5, 16)}
                  </span>
                  {lc.isOvernight && <span className="diary-ticket-badge">🌙 跨过零点</span>}
                  <span className="diary-ticket-badge">
                    {lc.caller === 'he' ? `${heName}拨出` : `${sheName}拨出`}
                  </span>
                </>
              ) : (
                <span>这一页留给我们下一通长长的晚安电话</span>
              )}
            </div>
          </div>

          {/* Torn Memo: Most Calls Day & Longest Day */}
          <div className="diary-memo-scrap">
            <span className="diary-washi diary-washi-pink" aria-hidden="true" />
            <div className="diary-kicker" style={{ marginBottom: 0 }}>
              📅 通话最多的天数记录
            </div>
            <div className="diary-memo-big">
              最高 {safeCalls.mostCallsDay?.count || 0} 通 / 天
            </div>
            <div className="diary-memo-row">
              <span>📞</span>
              <span>
                次数最多日：<strong>{mostDates}</strong>（一天拨通 {safeCalls.mostCallsDay?.count || 0} 次）
              </span>
            </div>
            <div className="diary-memo-row">
              <span>🌟</span>
              <span>
                单日最久日：<strong>{longestDate}</strong>（累计连麦{' '}
                <strong>{formatDuration(safeCalls.longestDay?.durationSec || 0)}</strong>）
              </span>
            </div>
          </div>

          <div className="diary-ink-note">
            <span>✦</span>
            <span>
              手账批注：距离虽有千余公里，可耳边响起彼此呼吸声的那一秒，我们就住在同一片紫色星空下。
            </span>
          </div>
        </div>
      );
    }

    if (idx === 1 && side === 'left') {
      const { svgW, svgH, baselineY, pts, linePath, areaPath } = chartData;
      const peakIdx = pts.findIndex((p) => p.isPeak);
      const peakX = peakIdx >= 0 ? pts[peakIdx].x : -999;
      const minLabelGap = 44;
      const visibleLabelIndices = new Set();
      if (peakIdx >= 0) visibleLabelIndices.add(peakIdx);

      let lastShownX = -999;
      pts.forEach((p, i) => {
        if (i === peakIdx) return;
        if (peakIdx >= 0 && (Math.abs(i - peakIdx) <= 1 || Math.abs(p.x - peakX) < minLabelGap)) {
          return;
        }
        const isEdge = i === 0 || i === pts.length - 1;
        if (isEdge || p.x - lastShownX >= minLabelGap) {
          // Avoid colliding with the previous non-peak label if edge is too close
          if (p.x - lastShownX >= minLabelGap || lastShownX < 0) {
            visibleLabelIndices.add(i);
            lastShownX = p.x;
          }
        }
      });

      return (
        <div className="diary-page-body">
          <div className="diary-kicker">
            <Moon size={13} color="#8c54db" />
            <span>月光刻度 · 每日连麦曲线</span>
          </div>
          <h3 className="diary-title">每一颗星，都是一天的声音长度</h3>
          <p className="diary-subtitle">
            轻点星点可以查看那天的陪伴时长，最高的那一天点亮了一颗暖黄大星星 ★
          </p>

          <div className="diary-sky-polaroid">
            <span className="diary-washi diary-washi-gold" aria-hidden="true" />
            <div className="diary-sky-frame">
              {pts.length === 0 ? (
                <div style={{ padding: '44px 12px', textAlign: 'center', color: '#d7c3f4', fontSize: 13 }}>
                  等待第一通连麦点亮每日星轨 ✨
                </div>
              ) : (
                <svg
                  className="diary-sky-svg"
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  role="img"
                  aria-label="每日连麦时长星光波形图"
                >
                  <defs>
                    <linearGradient id={waveFillId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ff8ec0" stopOpacity="0.46" />
                      <stop offset="60%" stopColor="#9a64ff" stopOpacity="0.2" />
                      <stop offset="100%" stopColor="#24124d" stopOpacity="0.02" />
                    </linearGradient>
                    <linearGradient id={waveStrokeId} x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#c7a9ff" />
                      <stop offset="50%" stopColor="#ffe27a" />
                      <stop offset="100%" stopColor="#ff8ec0" />
                    </linearGradient>
                  </defs>

                  {/* Tiny ambient stars */}
                  <circle cx="48" cy="24" r="1.2" fill="#ffe27a" opacity="0.65" />
                  <circle cx="132" cy="18" r="1" fill="#fff" opacity="0.5" />
                  <circle cx="240" cy="22" r="1.3" fill="#ffb5d5" opacity="0.6" />
                  <circle cx="352" cy="19" r="1.1" fill="#ffe27a" opacity="0.55" />

                  {/* Baseline */}
                  <line
                    x1="18"
                    y1={baselineY}
                    x2={svgW - 18}
                    y2={baselineY}
                    stroke="rgba(199, 169, 255, 0.25)"
                    strokeDasharray="3 4"
                  />

                  {/* Wave Area & Stroke */}
                  <path d={areaPath} fill={`url(#${waveFillId})`} />
                  <path
                    d={linePath}
                    fill="none"
                    stroke={`url(#${waveStrokeId})`}
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />

                  {/* Daily Star Points */}
                  {pts.map((p, i) => {
                    const isSelected = activeDayPoint && activeDayPoint.date === p.date;
                    const showXLabel = visibleLabelIndices.has(i);
                    const anchor = p.x < 64 ? 'start' : p.x > svgW - 64 ? 'end' : 'middle';
                    return (
                      <g
                        key={p.date}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setSelectedDayDate(p.date)}
                      >
                        {/* Invisible wide hit target */}
                        <circle cx={p.x} cy={p.y} r="13" fill="transparent" />

                        {p.isPeak ? (
                          <>
                            <circle cx={p.x} cy={p.y} r="10.5" fill="rgba(255, 226, 122, 0.24)" />
                            <path
                              d={`M ${p.x} ${p.y - 8} L ${p.x + 2.4} ${p.y - 2.4} L ${p.x + 8} ${p.y} L ${p.x + 2.4} ${p.y + 2.4} L ${p.x} ${p.y + 8} L ${p.x - 2.4} ${p.y + 2.4} L ${p.x - 8} ${p.y} L ${p.x - 2.4} ${p.y - 2.4} Z`}
                              fill="#ffe27a"
                              stroke="#fff8dc"
                              strokeWidth="0.9"
                            />
                            <text
                              x={p.x}
                              y={Math.max(14, p.y - 12)}
                              textAnchor={anchor}
                              fontSize="11"
                              fontWeight="700"
                              fill="#ffe27a"
                            >
                              ★ {p.hrs}h
                            </text>
                          </>
                        ) : (
                          <>
                            {isSelected && (
                              <circle cx={p.x} cy={p.y} r="7.5" fill="rgba(255, 126, 179, 0.34)" />
                            )}
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r={isSelected ? 4.4 : 3.2}
                              fill={isSelected ? '#ff8ec0' : '#ffe27a'}
                              stroke="#210f45"
                              strokeWidth="1.2"
                            />
                          </>
                        )}

                        {showXLabel && (
                          <text
                            x={p.x}
                            y={svgH - 11}
                            textAnchor={anchor}
                            fontSize="9.8"
                            fill={p.isPeak ? '#ffe27a' : '#bba7df'}
                          >
                            {p.date.slice(5)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>

            <div className="diary-sky-caption">
              <span>🌙 每日连麦星点波形</span>
              {activeDayPoint && (
                <span className="diary-sky-detail-pill">
                  {activeDayPoint.date.slice(5)} · {formatDuration(activeDayPoint.durationSec)}（{activeDayPoint.callCount} 通）
                </span>
              )}
            </div>
          </div>

          <div className="diary-ink-note">
            <span>★</span>
            <span>
              最亮的一天是 {safeCalls.longestDay?.date?.slice(5) || '—'}，整整陪伴了{' '}
              {formatDuration(safeCalls.longestDay?.durationSec || 0)}。
            </span>
          </div>
        </div>
      );
    }

    if (idx === 1 && side === 'right') {
      const selHrStr = `${String(selectedHour).padStart(2, '0')}:00`;
      const selMsgs = hourlyMsgs[selectedHour] || 0;
      const selCallMin = Math.round(hourlyCalls[selectedHour] || 0);

      return (
        <div className="diary-page-body">
          <div className="diary-kicker">
            <Sparkles size={13} color="#d64286" />
            <span>24 小时陪伴曲线 · 深夜月相热力带</span>
          </div>
          <h3 className="diary-title">夜越深，星轨越亮</h3>
          <p className="diary-subtitle">
            粉色星柱属于 21:00–07:00 的深夜陪伴时段，点按任意一根查看整点星光
          </p>

          <div className="diary-moon-band">
            <div className="diary-moon-phases">
              <span>🌑 🌒 🌓 🌔 🌕 🌖 🌗</span>
              <span className="diary-night-zone-tag">🌙 21:00–07:00 深夜高能</span>
            </div>

            <div className="diary-hour-bars" role="group" aria-label="24小时陪伴热度">
              {hourlyStats.scores.map((score, hr) => {
                const pct = Math.max(9, Math.round((score / hourlyStats.maxScore) * 100));
                const isNight = hr >= 21 || hr <= 7;
                const isActive = hr === selectedHour;
                return (
                  <button
                    key={hr}
                    type="button"
                    className="diary-hour-col"
                    onClick={() => setSelectedHour(hr)}
                    title={`${String(hr).padStart(2, '0')}:00 · 消息 ${hourlyMsgs[hr] || 0} 条 · 通话 ${Math.round(hourlyCalls[hr] || 0)} 分钟`}
                    aria-label={`${hr}点`}
                  >
                    <span
                      className={`diary-hour-bar ${isNight ? 'is-night' : ''} ${isActive ? 'is-active' : ''}`}
                      style={{ height: `${pct}%` }}
                    />
                  </button>
                );
              })}
            </div>

            <div className="diary-hour-axis">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>23:00</span>
            </div>

            <div className="diary-hour-detail">
              ✦ {selHrStr} 时刻 · 悄悄话 {selMsgs} 条 · 连麦陪伴 {selCallMin} 分钟
            </div>
          </div>

          <div className="diary-night-note">
            🌙 在 <strong>21:00 – 07:00</strong> 的月光频道里，藏着我们全部连麦时长的{' '}
            <strong>{hourlyStats.nightCallPct}%</strong>。别人都睡着的时候，我们的声音正陪彼此走进梦乡。
          </div>

          <div className="diary-ink-note">
            <span>✦</span>
            <span>晚安从来不是挂掉电话，而是听着彼此呼吸一起睡着。</span>
          </div>
        </div>
      );
    }

    if (idx === 2 && side === 'left') {
      return (
        <div className="diary-page-body">
          <div className="diary-kicker">
            <Heart size={13} color="#d63c7e" fill="#d63c7e" />
            <span>心动剪贴簿 · 真心话收藏页</span>
          </div>
          <h3 className="diary-title">每一句「爱你」与「想你」</h3>
          <p className="diary-subtitle">
            只收藏说给彼此听的真心话 ✨ 点开便签就能重温每一句原话
          </p>

          <div className="diary-scrap-col">
            <button
              type="button"
              className="diary-sticky diary-sticky-rose"
              onClick={() => openSentimentModal('love')}
            >
              <span className="diary-washi diary-washi-pink" aria-hidden="true" />
              <div className="diary-sticky-top">
                <span>💗 说出「爱你」</span>
                <span style={{ fontSize: 12, opacity: 0.78 }}>♥ 真心话便签</span>
              </div>
              <div className="diary-sticky-num">{loveData.total} 次</div>
              <div className="diary-sticky-split">
                {heName} {loveData.byHe} 次 · {sheName} {loveData.byShe} 次
              </div>
              <span className="diary-sticky-cta">点开查看全部原话清单 ↗</span>
            </button>

            <button
              type="button"
              className="diary-sticky diary-sticky-butter"
              onClick={() => openSentimentModal('miss')}
            >
              <span className="diary-washi diary-washi-lavender" aria-hidden="true" />
              <div className="diary-sticky-top">
                <span>✨ 说出「想你」</span>
                <span style={{ fontSize: 12, opacity: 0.78 }}>🌙 思念小贴纸</span>
              </div>
              <div className="diary-sticky-num">{missData.total} 次</div>
              <div className="diary-sticky-split">
                {heName} {missData.byHe} 次 · {sheName} {missData.byShe} 次
              </div>
              <span className="diary-sticky-cta">点开查看全部原话清单 ↗</span>
            </button>
          </div>
        </div>
      );
    }

    if (idx === 2 && side === 'right') {
      return (
        <div className="diary-page-body">
          <div className="diary-kicker">
            <Sparkles size={13} color="#9058de" />
            <span>心意邮票 · 甜蜜称呼</span>
          </div>
          <h3 className="diary-title">喜欢你，也偏爱喊「宝宝」</h3>
          <p className="diary-subtitle">
            把所有带着偏爱和温柔的词，都贴成不会褪色的星夜邮票
          </p>

          <div className="diary-scrap-col">
            <button
              type="button"
              className="diary-stamp-card"
              onClick={() => openSentimentModal('like')}
            >
              <div className="diary-sticky-top">
                <span>🌸 说出「喜欢你」</span>
                <span style={{ fontSize: 11, color: '#8d57cb' }}>STAR POST · ✦</span>
              </div>
              <div className="diary-sticky-num">{likeData.total} 次</div>
              <div className="diary-sticky-split">
                {heName} {likeData.byHe} 次 · {sheName} {likeData.byShe} 次
              </div>
              <span className="diary-sticky-cta">点开查看全部原话清单 ↗</span>
            </button>

            <div className="diary-sticky-lilac">
              <span className="diary-washi diary-washi-gold" aria-hidden="true" />
              <div className="diary-sticky-top">
                <span>🐰 亲昵喊「宝宝」</span>
                <span className="diary-rabbit-badge">🐰 小美认证</span>
              </div>
              <div className="diary-sticky-num">{baobaoData.total} 次</div>
              <div className="diary-sticky-split">
                {heName} {baobaoData.byHe} 次 · {sheName} {baobaoData.byShe} 次
              </div>
              <div style={{ marginTop: 8, fontSize: 12.2, color: '#6b4c9a' }}>
                连抱着兔子小美 🐰 睡着的时候，梦里也是甜甜的称呼
              </div>
            </div>
          </div>

          <div className="diary-ink-note">
            <span>💌</span>
            <span>字句会随时间越积越厚，每一句都是偏爱落地的声音。</span>
          </div>
        </div>
      );
    }

    if (idx === 3 && side === 'left') {
      return (
        <div className="diary-page-body">
          <div className="diary-kicker">
            <PhoneCall size={13} color="#8a52da" />
            <span>通话日记 · 听筒里的手写时间表</span>
          </div>
          <h3 className="diary-title">每一通挂在耳边的星光</h3>
          <p className="diary-subtitle">
            一共珍藏了 {callRecords.length} 通语音通话，其中 {safeCalls.overnightCount || 0} 次一起跨过了零点月亮 🌙
          </p>

          <div className="diary-filter-row" role="group" aria-label="筛选通话记录">
            <button
              type="button"
              className={`diary-filter-stamp ${callFilter === 'all' ? 'is-active' : ''}`}
              onClick={() => setCallFilter('all')}
            >
              全部 {callRecords.length} 通
            </button>
            <button
              type="button"
              className={`diary-filter-stamp ${callFilter === 'overnight' ? 'is-active' : ''}`}
              onClick={() => setCallFilter(callFilter === 'overnight' ? 'all' : 'overnight')}
            >
              🌙 通宵 {safeCalls.overnightCount || 0} 次
            </button>
            <button
              type="button"
              className={`diary-filter-stamp ${callFilter === 'he' ? 'is-active' : ''}`}
              onClick={() => setCallFilter(callFilter === 'he' ? 'all' : 'he')}
            >
              {heName}拨出 ({safeCalls.byCaller?.he?.count || 0})
            </button>
            <button
              type="button"
              className={`diary-filter-stamp ${callFilter === 'she' ? 'is-active' : ''}`}
              onClick={() => setCallFilter(callFilter === 'she' ? 'all' : 'she')}
            >
              {sheName}拨出 ({safeCalls.byCaller?.she?.count || 0})
            </button>
          </div>

          <div className="diary-highlights-box">
            <div className="diary-highlights-title">🌟 聊得最久的三次难忘连麦</div>
            <div className="diary-highlights-list">
              {topLongestCalls.length === 0 ? (
                <div style={{ fontSize: 12.5, color: '#6b5294' }}>等待记录我们的第一通语音 ✨</div>
              ) : (
                topLongestCalls.map((c, i) => (
                  <div key={c.id || i} className="diary-highlight-item">
                    <span>
                      {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'} {c.startStr.slice(5, 16)}{' '}
                      {c.isOvernight ? '🌙' : ''}
                    </span>
                    <strong style={{ color: '#c73377' }}>{formatDuration(c.durationSec)}</strong>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="diary-ink-note">
            <span>🌙</span>
            <span>
              右侧时间表可以轻滑滚动，每一通电话的起止时刻与发起人都好好存着。
            </span>
          </div>
        </div>
      );
    }

    if (idx === 3 && side === 'right') {
      return (
        <div className="diary-page-body">
          <div className="diary-kicker" style={{ justifyContent: 'space-between', width: '100%' }}>
            <span>📖 完整通话时间表（{filteredCalls.length} 通）</span>
            <span style={{ fontWeight: 500, opacity: 0.78 }}>可上下柔和滑动</span>
          </div>

          <div className="diary-call-ledger">
            {filteredCalls.length === 0 ? (
              <div style={{ padding: '32px 10px', textAlign: 'center', fontSize: 13, color: '#7a5ea4' }}>
                当前筛选下还没有通话记录，点左边「全部」看看吧 ✨
              </div>
            ) : (
              filteredCalls.map((r, i) => (
                <div
                  key={r.id || i}
                  className={`diary-call-row ${r.isOvernight ? 'is-overnight' : ''}`}
                >
                  <div className="diary-call-main">
                    <div className="diary-call-dur">
                      <span>{formatDuration(r.durationSec)}</span>
                      {r.isOvernight && <span className="diary-overnight-tag">🌙 通宵</span>}
                    </div>
                    <div className="diary-call-time">
                      {r.startStr.slice(5, 16)} → {r.endStr.slice(5, 16)}
                    </div>
                  </div>
                  <span className={`diary-caller-tag ${r.caller === 'she' ? 'is-she' : ''}`}>
                    {r.caller === 'he' ? `${heName}拨出` : `${sheName}拨出`}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    if (idx === 4 && side === 'left') {
      return (
        <div className="diary-page-body">
          <div className="diary-kicker">
            <Feather size={13} color="#8a52da" />
            <span>星夜拾光 · 我们的字里行间</span>
          </div>
          <h3 className="diary-title">从最右初遇到微信日常</h3>
          <p className="diary-subtitle">
            一路聊下来，已经共同写下了 {totalMsgs.toLocaleString()} 条消息、{totalChars.toLocaleString()} 个字
          </p>

          {/* Journey Strip */}
          <div className="diary-journey-strip">
            <div className="diary-journey-node">
              <div className="diary-journey-label">最右初遇</div>
              <div className="diary-journey-val">
                {(safeOverview.zuiyouMessages || 0).toLocaleString()}
              </div>
            </div>
            <div className="diary-journey-line">
              <span>共 {totalMsgs.toLocaleString()} 条</span>
              <div className="diary-journey-dashes" />
              <span>✦ 星光汇聚 ✦</span>
            </div>
            <div className="diary-journey-node">
              <div className="diary-journey-label">微信日常</div>
              <div className="diary-journey-val">
                {(safeOverview.wechatMessages || 0).toLocaleString()}
              </div>
            </div>
          </div>

          {/* Gentle Side-by-Side Comparison */}
          <div className="diary-compare-list">
            <div className="diary-compare-item">
              <div className="diary-compare-head">
                <span className="diary-compare-who">
                  {heAvatar && (
                    <img src={heAvatar} alt={heName} className="diary-mini-avatar" draggable={false} />
                  )}
                  <span>{heName}</span>
                </span>
                <span>
                  {byHeMsgs.toLocaleString()} 条 · {heChars.toLocaleString()} 字
                </span>
              </div>
              <div className="diary-ink-bar-track">
                <div
                  className="diary-ink-bar-fill"
                  style={{ width: `${Math.max(8, Math.round((heChars / maxSenderChars) * 100))}%` }}
                />
              </div>
            </div>

            <div className="diary-compare-item">
              <div className="diary-compare-head">
                <span className="diary-compare-who">
                  {sheAvatar && (
                    <img src={sheAvatar} alt={sheName} className="diary-mini-avatar" draggable={false} />
                  )}
                  <span>{sheName}</span>
                </span>
                <span>
                  {bySheMsgs.toLocaleString()} 条 · {sheChars.toLocaleString()} 字
                </span>
              </div>
              <div className="diary-ink-bar-track">
                <div
                  className="diary-ink-bar-fill is-she"
                  style={{ width: `${Math.max(8, Math.round((sheChars / maxSenderChars) * 100))}%` }}
                />
              </div>
            </div>

            <div className="diary-compare-item" style={{ marginTop: 2 }}>
              <div className="diary-compare-head" style={{ fontSize: 11.8, color: '#6b4e96' }}>
                <span>消息条数默契度</span>
                <span>
                  {heName} {heMsgPct}% vs {sheName} {sheMsgPct}%
                </span>
              </div>
              <div className="diary-ink-bar-track" style={{ display: 'flex', height: 8, gap: 2 }}>
                <div className="diary-ink-bar-fill" style={{ width: `${heMsgPct}%` }} />
                <div className="diary-ink-bar-fill is-she" style={{ width: `${sheMsgPct}%` }} />
              </div>
            </div>
          </div>

          <div className="diary-keepsake-row">
            <span className="diary-keepsake-pill">🖼️ 珍藏图片 {safeOverview.images || 0} 张</span>
            <span className="diary-keepsake-pill">🎙️ 心动语音 {safeOverview.voices || 0} 条</span>
          </div>
        </div>
      );
    }

    // idx === 4 && side === 'right'
    return (
      <div className="diary-page-body">
        <div className="diary-kicker">
          <Sparkles size={13} color="#d63c7e" />
          <span>撕一张星光小纸签 · 今晚的甜话</span>
        </div>
        <h3 className="diary-title">抽一句我们的星夜甜话</h3>
        <p className="diary-subtitle">
          每一张纸签都藏着我们聊天记录里真实说过的温柔瞬间
        </p>

        <div className="diary-slip-pad">
          <div className="diary-slip-perforation" aria-hidden="true" />
          <div key={slipNonce} className={`diary-slip-card ${slipNonce > 0 ? 'is-fresh' : ''}`}>
            <div className="diary-slip-quote">“{currentSlip.text}”</div>
            <div className="diary-slip-meta">
              <strong>
                — {currentSlip.sender === 'he' ? heName : sheName}
              </strong>
              <span>{(currentSlip.timeStr || '').slice(0, 16)}</span>
            </div>
          </div>

          <div className="diary-slip-actions">
            <button type="button" className="diary-slip-btn" onClick={handleTearSlip}>
              <Sparkles size={15} />
              <span>撕一张星光小纸签</span>
            </button>
            <span className="diary-slip-count">
              第 {drawCount} 张 · 收录 {sweetQuotes.length || 1} 句
            </span>
          </div>
        </div>

        <div className="diary-ink-note">
          <span>🐰</span>
          <span>
            这一本星夜手账会陪着我们一直往后写，把之后的每一场晚安与奔赴都收进下一页。
          </span>
        </div>
      </div>
    );
  };

  // Determine what sits on static left/right pages & turning leaf during desktop 3D flip
  const activeSpreadIdx = pageIndex;
  const staticLeftIdx = flipState
    ? flipState.dir === 'next'
      ? flipState.from
      : flipState.to
    : activeSpreadIdx;
  const staticRightIdx = flipState
    ? flipState.dir === 'next'
      ? flipState.to
      : flipState.from
    : activeSpreadIdx;

  const isDottedPage = (idx) => idx === 1 || idx === 2;
  const mobileBaseIdx = flipState
    ? flipState.dir === 'next'
      ? flipState.to
      : flipState.from
    : pageIndex;
  const mobileOverlayIdx = flipState
    ? flipState.dir === 'next'
      ? flipState.from
      : flipState.to
    : pageIndex;

  return (
    <section className="diary-root" aria-label="星夜手账日记本">
      {/* Top Book Title & Quick Bookmark Tabs */}
      <div className="diary-header-bar">
        <div className="diary-book-banner">
          <Sparkles size={16} color="#ffe27a" />
          <span>{heName} &amp; {sheName} · 星夜手账日记本</span>
          <Sparkles size={16} color="#ff8ec0" />
        </div>

        <div className="diary-index-tabs" role="tablist" aria-label="日记本目录">
          {PAGES.map((p, idx) => (
            <button
              key={p.num}
              type="button"
              role="tab"
              aria-selected={pageIndex === idx}
              className={`diary-index-tab ${pageIndex === idx ? 'is-active' : ''}`}
              onClick={() => goToPage(idx)}
            >
              <span className="diary-index-num">{p.num}</span>
              <span className="diary-index-name">{p.short}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Hardcover 3D Book Stage */}
      <div
        className="diary-stage"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="diary-cover">
          {/* Ornate Gold Corner Clasps */}
          <span className="diary-corner diary-corner-tl" aria-hidden="true" />
          <span className="diary-corner diary-corner-tr" aria-hidden="true" />
          <span className="diary-corner diary-corner-bl" aria-hidden="true" />
          <span className="diary-corner diary-corner-br" aria-hidden="true" />

          {/* Hanging Pink Silk Ribbon Bookmark */}
          <div className="diary-ribbon" aria-hidden="true">
            ★
          </div>

          {/* ===== DESKTOP / TABLET (>= 768px): Two-Page Open Spread ===== */}
          <div className="diary-desktop-spread">
            <div
              className={`diary-half diary-half-left diary-paper-surface ${
                isDottedPage(staticLeftIdx) ? 'is-dotted' : ''
              }`}
            >
              {renderPageHalf(staticLeftIdx, 'left', 'dl')}
              <div className="diary-page-footer">
                <span>✦ 第 {PAGES[staticLeftIdx].num} 页 · {PAGES[staticLeftIdx].short}</span>
                <span>{heName} ♥ {sheName}</span>
              </div>
            </div>

            <div
              className={`diary-half diary-half-right diary-paper-surface ${
                isDottedPage(staticRightIdx) ? 'is-dotted' : ''
              }`}
            >
              {renderPageHalf(staticRightIdx, 'right', 'dr')}
              <div className="diary-page-footer">
                <span>{PAGES[staticRightIdx].title}</span>
                <span>{PAGES[staticRightIdx].num} / 05 ✦</span>
              </div>
            </div>

            {/* Center Sewn Spine Shadow */}
            <div className="diary-spine-groove" aria-hidden="true" />

            {/* Pure GPU 3D Flipping Leaf */}
            {flipState && (
              <div
                key={flipState.key}
                className={`diary-flip-leaf ${flipState.dir === 'next' ? 'is-next' : 'is-prev'}`}
                aria-hidden="true"
              >
                <div
                  className={`diary-flip-face diary-flip-front diary-paper-surface ${
                    isDottedPage(flipState.from) ? 'is-dotted' : ''
                  }`}
                >
                  {renderPageHalf(flipState.from, flipState.dir === 'next' ? 'right' : 'left', 'ff')}
                  <div className="diary-page-footer">
                    <span>✦ 第 {PAGES[flipState.from].num} 页</span>
                    <span>{PAGES[flipState.from].short}</span>
                  </div>
                  <div className="diary-flip-sheen" />
                </div>

                <div
                  className={`diary-flip-face diary-flip-back diary-paper-surface ${
                    isDottedPage(flipState.to) ? 'is-dotted' : ''
                  }`}
                >
                  {renderPageHalf(flipState.to, flipState.dir === 'next' ? 'left' : 'right', 'fb')}
                  <div className="diary-page-footer">
                    <span>✦ 第 {PAGES[flipState.to].num} 页</span>
                    <span>{PAGES[flipState.to].short}</span>
                  </div>
                  <div className="diary-flip-sheen" />
                </div>
              </div>
            )}
          </div>

          {/* ===== MOBILE (< 768px): Single-Page Swipeable Notebook ===== */}
          <div className="diary-mobile-book">
            <div className="diary-mobile-page-stack">
              <div
                key={`mobile-base-${mobileBaseIdx}`}
                className={`diary-mobile-sheet diary-paper-surface ${
                  isDottedPage(mobileBaseIdx) ? 'is-dotted' : ''
                } ${
                  flipState
                    ? flipState.dir === 'next'
                      ? 'is-enter-next'
                      : 'is-enter-prev'
                    : ''
                }`}
              >
                <div>
                  {renderPageHalf(mobileBaseIdx, 'left', 'ml')}
                  <div className="diary-mobile-divider" aria-hidden="true">
                    <span>✦</span>
                  </div>
                  {renderPageHalf(mobileBaseIdx, 'right', 'mr')}
                </div>
                <div className="diary-page-footer">
                  <span>✦ {PAGES[mobileBaseIdx].short}</span>
                  <span>{PAGES[mobileBaseIdx].num} / 05</span>
                </div>
              </div>

              {flipState && (
                <div
                  key={`mobile-flip-${flipState.key}`}
                  className={`diary-mobile-overlay-leaf diary-paper-surface ${
                    isDottedPage(mobileOverlayIdx) ? 'is-dotted' : ''
                  } ${flipState.dir === 'next' ? 'is-next' : 'is-prev'}`}
                  aria-hidden="true"
                >
                  <div>
                    {renderPageHalf(mobileOverlayIdx, 'left', 'mol')}
                    <div className="diary-mobile-divider">
                      <span>✦</span>
                    </div>
                    {renderPageHalf(mobileOverlayIdx, 'right', 'mor')}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Prev / Page Indicator / Next Controls */}
      <div className="diary-controls">
        <button
          type="button"
          className="diary-nav-btn"
          disabled={pageIndex === 0}
          onClick={() => goToPage(pageIndex - 1)}
        >
          <ChevronLeft size={17} />
          <span>上一页</span>
        </button>

        <div className="diary-page-indicator">
          第 {pageIndex + 1} / {PAGES.length} 页 · {PAGES[pageIndex].short}
        </div>

        <button
          type="button"
          className="diary-nav-btn"
          disabled={pageIndex === PAGES.length - 1}
          onClick={() => goToPage(pageIndex + 1)}
        >
          <span>下一页</span>
          <ChevronRight size={17} />
        </button>

        <div className="diary-swipe-hint">← 手指左右滑动或轻点上方书签即可翻页 →</div>
      </div>

      {/* Full-Screen Starlight Sentiment Reader Drawer (Portal to body for guaranteed smooth mobile scroll & exit) */}
      {modalCat &&
        modalMeta[modalCat] &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="diary-reader-screen"
            role="dialog"
            aria-modal="true"
            aria-label={modalMeta[modalCat].title}
          >
            {/* Subtle hand-drawn starlight night backdrop */}
            <div className="diary-reader-bg" aria-hidden="true" />
            <div className="diary-reader-scrim" aria-hidden="true" />

            {/* Fixed Top Navigation Bar */}
            <header className="diary-reader-topbar">
              <button
                type="button"
                className="diary-reader-back-btn"
                onClick={closeSentimentModal}
              >
                <ArrowLeft size={16} />
                <span>返回日记本</span>
              </button>

              <div className="diary-reader-top-title">
                {modalMeta[modalCat].shortTitle}
              </div>

              <button
                type="button"
                className="diary-reader-close-btn"
                onClick={closeSentimentModal}
                aria-label="关闭原话清单"
              >
                <X size={18} />
              </button>
            </header>

            {/* Independent Smooth-Scrolling Body */}
            <div className="diary-reader-body">
              <div className="diary-reader-inner">
                <div className="diary-reader-hero">
                  <h3 className="diary-reader-h3">{modalMeta[modalCat].title}</h3>
                  <p className="diary-reader-sub">{modalMeta[modalCat].sub}</p>
                  <div className="diary-reader-stats">
                    <span className="diary-reader-stat-pill">
                      共 {modalMeta[modalCat].data?.total || 0} 次
                    </span>
                    <span className="diary-reader-stat-pill is-he">
                      {heName} {modalMeta[modalCat].data?.byHe || 0} 次
                    </span>
                    <span className="diary-reader-stat-pill is-she">
                      {sheName} {modalMeta[modalCat].data?.byShe || 0} 次
                    </span>
                  </div>
                </div>

                <div className="diary-reader-list">
                  {(modalMeta[modalCat].data?.items || []).length === 0 ? (
                    <div className="diary-reader-empty">
                      这一页还在等我们写下第一句悄悄话 ✨
                    </div>
                  ) : (
                    modalMeta[modalCat].data.items.map((it, idx) => (
                      <article
                        key={it.id || idx}
                        className={`diary-reader-quote ${it.sender === 'she' ? 'is-she' : 'is-he'}`}
                      >
                        <div className="diary-reader-qmeta">
                          <strong>{it.sender === 'he' ? heName : sheName}</strong>
                          <span>· {it.timeStr}</span>
                          {it.count > 1 && (
                            <span className="diary-reader-qcount">本句 ×{it.count}</span>
                          )}
                        </div>
                        <div className="diary-reader-qtext">{it.text}</div>
                      </article>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Fixed Bottom Action Bar */}
            <footer className="diary-reader-bottombar">
              <button
                type="button"
                className="diary-reader-bottom-btn"
                onClick={closeSentimentModal}
              >
                <ArrowLeft size={17} />
                <span>返回星光日记本</span>
              </button>
            </footer>
          </div>,
          document.body
        )}
    </section>
  );
}
