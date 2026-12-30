import React, { useEffect, useRef, useState } from 'react';
import { PhoneCall, Sparkles } from 'lucide-react';
import { formatDurationCompact } from '../utils/time';

/**
 * 深夜连麦手绘绘本画框舞台：
 * - 采用 CSS background-image 呈现 /images/couple-call.webp，彻底杜绝手机点击/长按弹出原生「查看图片」
 * - 极轻纯 CSS 闪烁暖黄小星星与微光点缀，60fps 零卡顿
 * - 维护洗牌索引池（遍历 sweetQuotes 不重复）：
 *   · 每次点击右下侧兔子「小美」热区，都随机叼来一句不同的历史真实情话；第 5 次同步触发嘉豪♥嘉欣隐藏徽章
 *   · 点击画面其他区域同样从洗牌池随机抽取历史真实甜话
 */
export default function CoupleCallStage({
  couple,
  role = 'he',
  totalCallSeconds,
  connectedCount,
  sweetQuotes = [],
  meowMode = false,
  onTriggerStarRain,
  onDollSecretUnlocked,
}) {
  const [bubble, setBubble] = useState(
    '戳戳右边的兔子小美 🐰，或轻点画面，随机抽一句我们的真实情话 ✨'
  );
  const [bubbleKey, setBubbleKey] = useState(0);
  const [dollClicks, setDollClicks] = useState(0);

  const poolRef = useRef([]);
  const lastIdxRef = useRef(-1);

  useEffect(() => {
    poolRef.current = [];
    lastIdxRef.current = -1;
  }, [sweetQuotes]);

  const drawNextQuote = () => {
    const len = sweetQuotes.length;
    if (!len) return null;
    if (!poolRef.current.length) {
      const indices = Array.from({ length: len }, (_, i) => i);
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = indices[i];
        indices[i] = indices[j];
        indices[j] = tmp;
      }
      if (len > 1 && indices[0] === lastIdxRef.current) {
        const swap = indices[indices.length - 1];
        indices[indices.length - 1] = indices[0];
        indices[0] = swap;
      }
      poolRef.current = indices;
    }
    const idx = poolRef.current.shift();
    lastIdxRef.current = idx;
    return sweetQuotes[idx];
  };

  const formatQuoteLine = (q) => {
    const who = q.sender === 'he' ? couple.he.storyName : couple.she.storyName;
    const tail = meowMode ? (q.sender === 'he' ? ' 汪' : ' 喵') : '';
    const timeLabel = (q.timeStr || '').slice(5, 16);
    return `「${q.text}」${tail} —— ${who} · ${timeLabel}`;
  };

  const updateBubble = (text) => {
    setBubble(text);
    setBubbleKey((k) => k + 1);
  };

  const pickSweetQuote = () => {
    onTriggerStarRain?.();
    const q = drawNextQuote();
    if (!q) {
      updateBubble(
        meowMode ? '今晚也要挂着电话一起睡着呀 汪喵~' : '今晚也要挂着电话一起睡着呀 ✨'
      );
      return;
    }
    updateBubble(`✨ ${formatQuoteLine(q)}`);
  };

  const handleDollTap = (e) => {
    e.stopPropagation();
    const next = dollClicks + 1;
    setDollClicks(next);
    const q = drawNextQuote();

    if (next === 5) {
      onDollSecretUnlocked?.();
      if (q) {
        updateBubble(
          `🎉 嘉豪 ♥ 嘉欣 隐藏徽章已解锁！🐰 小美叼来一句真实情话：${formatQuoteLine(q)}`
        );
      } else {
        updateBubble('🎉 解锁隐藏彩蛋：嘉豪 ♥ 嘉欣 专属限定勋章！');
      }
    } else if (q) {
      const countdown = next < 5 ? `（再戳小美 ${5 - next} 次有惊喜）` : '';
      updateBubble(`🐰 小美叼来一句真实情话：${formatQuoteLine(q)}${countdown}`);
    } else {
      const partner = role === 'she' ? couple.he.storyName : couple.she.storyName;
      updateBubble(`🐰 小美晃了晃垂耳：今晚也在被窝旁听你和${partner}连麦睡觉 💗`);
    }
    onTriggerStarRain?.();
  };

  return (
    <section className="call-stage-section" aria-label="深夜连麦手绘舞台">
      {/* Open-air starry meta ribbon above the polaroid print */}
      <div className="call-stage-meta">
        <span className="call-meta-pill gold">
          <PhoneCall size={13} />
          <span>
            深夜连麦 · 累计 {formatDurationCompact(totalCallSeconds)}（{connectedCount} 通）
          </span>
        </span>
        <span className="call-meta-pill pink">
          <Sparkles size={13} />
          <span>{couple.distanceKm} km → 0 cm</span>
        </span>
      </div>

      {/* Hand-crafted Starry Polaroid / Storybook Illustration Frame */}
      <div className="call-polaroid">
        <span className="washi-tape washi-left" aria-hidden="true" />
        <span className="washi-tape washi-right" aria-hidden="true" />

        <div
          className="call-artwork-wrap"
          onClick={pickSweetQuote}
          onContextMenu={(e) => e.preventDefault()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              pickSweetQuote();
            }
          }}
          aria-label="点击深夜连麦手绘插画随机抽一句甜话"
        >
          {/* Rendered via CSS background-image so mobile browsers never open native image viewer */}
          <div
            role="img"
            aria-label="何树与杨桐在紫色星云被窝里捧着手机深夜连麦，身旁是兔子小美"
            className="call-artwork-img"
            style={{ backgroundImage: "url('/images/couple-call.webp')" }}
          />

          {/* Subtle warm vignette seam so illustration melts into the storybook mount */}
          <div className="call-artwork-vignette" aria-hidden="true" />

          {/* Ultra-light GPU-only CSS twinkling stars & center heart glow */}
          <span className="call-sparkle sp-1" aria-hidden="true">✦</span>
          <span className="call-sparkle sp-2" aria-hidden="true">✧</span>
          <span className="call-sparkle sp-3" aria-hidden="true">✦</span>
          <span className="call-sparkle sp-4" aria-hidden="true">✧</span>
          <span className="call-heart-pulse" aria-hidden="true">💗</span>

          {/* Transparent Interactive Hotspot over Gothic Bunny "小美" (bottom-right of artwork) */}
          <button
            type="button"
            className="bunny-hotspot"
            onClick={handleDollTap}
            onContextMenu={(e) => e.preventDefault()}
            aria-label="戳戳兔子小美随机抽一句真实情话并触发隐藏彩蛋"
          >
            <span className="bunny-aura" aria-hidden="true" />
            <span className="bunny-hint-tag">
              {dollClicks > 0 && dollClicks < 5
                ? `戳戳兔子小美 🐰 (${dollClicks}/5)`
                : '戳戳兔子小美 🐰'}
            </span>
          </button>
        </div>

        {/* Classic wider polaroid bottom caption area */}
        <div className="call-polaroid-footer">
          <span className="call-loc he">
            {couple.he.storyName} · {couple.he.city}
          </span>
          <span className="call-tap-hint">✦ 戳小美或画面随机抽情话 ✦</span>
          <span className="call-loc she">
            {couple.she.storyName} · {couple.she.city}
          </span>
        </div>
      </div>

      {/* Handwritten Quote Ribbon below the polaroid */}
      <div key={bubbleKey} className="call-quote-ribbon" role="status" aria-live="polite">
        <span className="call-quote-mark" aria-hidden="true">“</span>
        <span className="call-quote-text">{bubble}</span>
        <span className="call-quote-mark" aria-hidden="true">”</span>
      </div>
    </section>
  );
}
