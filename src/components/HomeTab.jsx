import React, { useEffect, useState } from 'react';
import { Heart, Sparkles, Trophy, TreePine } from 'lucide-react';
import CoupleCallStage from './CoupleCallStage';
import { formatElapsed, formatShortMonthDayTime, getTimeGreeting } from '../utils/time';

export default function HomeTab({
  profile,
  stats,
  role,
  meowMode,
  onTriggerStarRain,
  onToast,
  onOpenDollSecret,
  onJumpToTab,
}) {
  const isShe = role === 'she';
  const certStorageKey = isShe ? 'hy_cert_accepted_she' : 'hy_cert_accepted_he';

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [nameRevealed, setNameRevealed] = useState(false);
  const [certAccepted, setCertAccepted] = useState(() => {
    try {
      return localStorage.getItem(certStorageKey) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      setCertAccepted(localStorage.getItem(certStorageKey) === '1');
    } catch {
      setCertAccepted(false);
    }
  }, [certStorageKey]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const { couple, avatars, dates } = profile;
  const met = formatElapsed(dates.firstMet, nowMs);
  const bound = formatElapsed(dates.coupleBound, nowMs);
  const greeting = getTimeGreeting(meowMode);

  const acceptCert = () => {
    setCertAccepted(true);
    try {
      localStorage.setItem(certStorageKey, '1');
    } catch {
      // ignore
    }
    onTriggerStarRain?.();
    if (isShe) {
      onToast?.(
        meowMode
          ? '💖 签收成功啦！杨桐 ♥ 何树 永远不准分开 喵汪~'
          : '💖 签收成功啦！杨桐已签收何树的表白，我们的第一章正式开启！'
      );
    } else {
      onToast?.(
        meowMode
          ? '💖 承诺生效啦！何树 ♥ 杨桐 永远不准分开 汪喵~'
          : '💖 承诺生效啦！何树与杨桐的第一章正式开启！'
      );
    }
  };

  const handleSlothTap = () => {
    setNameRevealed(true);
    onTriggerStarRain?.();
    onToast?.(
      isShe
        ? '🦥 你曾说过：“杨桐是树，那你能不能做只树懒，一直挂在我身上” · 何树一直乖乖挂着呢 💗'
        : '🦥 杨桐曾说过：“杨桐是树，那你能不能做只树懒，一直挂在我身上” · 小树懒来报到啦 💗'
    );
  };

  return (
    <div className="sb-home-flow">
      {/* 1. Open-air Floating Starry Greeting Whisper (No rigid box) */}
      <div className="sb-whisper-bar">
        <Sparkles size={14} className="sb-whisper-icon" />
        <span className="sb-whisper-text">{greeting}</span>
      </div>

      {/* 2. Open Constellation Hero: Avatars + Starlight Ribbon Timers */}
      <section className="sb-hero-spread" aria-label="我们的星夜计时">
        <div className="couple-banner">
          <div className="avatar-wrap">
            <button
              type="button"
              className="avatar-ring"
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => {
                onTriggerStarRain?.();
                onToast?.(
                  `✨ ${couple.he.storyName}（${couple.he.realName}）· ${couple.he.birthday} ${couple.he.zodiac} · ${couple.he.city}`
                );
              }}
              aria-label={`查看${couple.he.storyName}的小卡片`}
            >
              <span
                role="img"
                aria-label={couple.he.storyName}
                className="avatar-img"
                style={avatars?.he ? { backgroundImage: `url("${avatars.he}")` } : undefined}
              />
            </button>
            <div className="avatar-name">
              {couple.he.storyName}
              {meowMode ? ' 🐶' : ''}
            </div>
            <div className="avatar-sub">
              {couple.he.realName} · {couple.he.birthday}
            </div>
          </div>

          <div className="couple-link-mid">
            <Heart size={24} fill="#ff8fbe" color="#ffe0ee" className="brand-heart" />
            <div className="couple-link-line" />
            <span className="sb-days-badge">相识第 {met.totalDays} 天</span>
          </div>

          <div className="avatar-wrap">
            <button
              type="button"
              className="avatar-ring pink"
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => {
                onTriggerStarRain?.();
                onToast?.(
                  `💗 ${couple.she.storyName}（${couple.she.realName}）· ${couple.she.birthday} ${couple.she.zodiac} · ${couple.she.city}`
                );
              }}
              aria-label={`查看${couple.she.storyName}的小卡片`}
            >
              <span
                role="img"
                aria-label={couple.she.storyName}
                className="avatar-img"
                style={avatars?.she ? { backgroundImage: `url("${avatars.she}")` } : undefined}
              />
            </button>
            <div className="avatar-name">
              {couple.she.storyName}
              {meowMode ? ' 🐱' : ''}
            </div>
            <div className="avatar-sub">
              {couple.she.realName} · {couple.she.birthday}
            </div>
          </div>
        </div>

        {/* Open-air dual constellation timers (no nested rectangle grid) */}
        <div className="sb-timer-spread">
          <div className="sb-timer-track gold">
            <div className="sb-timer-label">
              🌙 自 {dates.firstMetLabel}（{formatShortMonthDayTime(dates.firstMet) || '12-14 02:32'}）已相识
            </div>
            <div className="sb-timer-readout">
              <span className="sb-time-pair">
                <strong className="sb-time-val">{met.days}</strong>
                <small>天</small>
              </span>
              <span className="sb-time-sep" aria-hidden="true">·</span>
              <span className="sb-time-pair">
                <strong className="sb-time-val">{String(met.hours).padStart(2, '0')}</strong>
                <small>时</small>
              </span>
              <span className="sb-time-sep" aria-hidden="true">·</span>
              <span className="sb-time-pair">
                <strong className="sb-time-val">{String(met.minutes).padStart(2, '0')}</strong>
                <small>分</small>
              </span>
              <span className="sb-time-sep" aria-hidden="true">·</span>
              <span className="sb-time-pair">
                <strong className="sb-time-val">{String(met.seconds).padStart(2, '0')}</strong>
                <small>秒</small>
              </span>
            </div>
          </div>

          <div className="sb-timer-divider" aria-hidden="true">✦</div>

          <div className="sb-timer-track pink">
            <div className="sb-timer-label">
              💖 自 {dates.coupleBoundLabel}（{formatShortMonthDayTime(dates.coupleBound) || '12-28 23:00'}）已相恋
            </div>
            <div className="sb-timer-readout">
              <span className="sb-time-pair">
                <strong className="sb-time-val pink">{bound.days}</strong>
                <small>天</small>
              </span>
              <span className="sb-time-sep" aria-hidden="true">·</span>
              <span className="sb-time-pair">
                <strong className="sb-time-val pink">{String(bound.hours).padStart(2, '0')}</strong>
                <small>时</small>
              </span>
              <span className="sb-time-sep" aria-hidden="true">·</span>
              <span className="sb-time-pair">
                <strong className="sb-time-val pink">{String(bound.minutes).padStart(2, '0')}</strong>
                <small>分</small>
              </span>
              <span className="sb-time-sep" aria-hidden="true">·</span>
              <span className="sb-time-pair">
                <strong className="sb-time-val pink">{String(bound.seconds).padStart(2, '0')}</strong>
                <small>秒</small>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Illustrated Polaroid Late-Night Call Stage */}
      <CoupleCallStage
        couple={couple}
        role={role}
        totalCallSeconds={stats.calls.totalSeconds}
        connectedCount={stats.calls.connectedCount}
        sweetQuotes={stats.sentiment.sweetQuotes}
        meowMode={meowMode}
        onTriggerStarRain={onTriggerStarRain}
        onDollSecretUnlocked={onOpenDollSecret}
      />

      {/* Fine Hand-Drawn Celestial Divider */}
      <div className="sb-divider" aria-hidden="true">
        <span className="sb-divider-line" />
        <span className="sb-divider-glyph">✦ ☾ ✦</span>
        <span className="sb-divider-line" />
      </div>

      {/* 4. Asymmetric Illustrated Storybook Spread: "何树？杨桐。" + Sloth Tree Painting */}
      <section className="sb-story-spread" aria-label="名字里的专属密码">
        <div className="sb-story-copy">
          <div className="sb-chapter-kicker">
            <TreePine size={15} />
            <span>绘本小彩蛋 · 名字密码</span>
          </div>
          <h2 className="sb-hand-heading">「何树？杨桐。」</h2>

          <p className="sb-story-origin">
            最初我打算写一部小说，早就定好了男主的名字叫{' '}
            <strong className="accent-gold">「何树」</strong>
            ，可女主的名字一直没定下来。直到遇见{isShe ? '你' : couple.she.storyName}，顺着男主的名字给{isShe ? '你' : couple.she.storyName}起了{' '}
            <strong className="accent-pink">「{couple.she.storyName}」</strong>
            ——「杨」来自复姓（Ouyang）里的 <em>yang</em>，而杨桐正好是一种温暖常青的树，恰好对应男主的名字：
          </p>

          <p className="sb-poetic-qa">
            <strong className="accent-gold">问：何树？</strong>
            <span>（“是什么树啊？”）</span>
            <br />
            <strong className="accent-pink">答：是杨桐。</strong>
            <span>（杨桐正好是一种树，刚好接住了男主「何树」的发问。）</span>
          </p>

          {/* Folded-corner starry parchment snippet */}
          <div className="sb-memory-slip">
            <div className="sb-slip-line">
              <span className="sb-slip-date">12-14 最右</span>
              <span>「怎么我的只能是女二，女主是什么样名字？」「女主是有名有姓的。」</span>
            </div>
            <div className="sb-slip-line rose">
              <span className="sb-slip-date">12-25 圣诞</span>
              <span>「想到你了，就姓杨咯 —— hi，杨桐。」「你好，何树。」</span>
            </div>
          </div>

          <button
            type="button"
            className="btn-ghost sb-reveal-btn"
            onClick={() => {
              setNameRevealed((v) => !v);
              onTriggerStarRain?.();
            }}
          >
            {nameRevealed ? '收起小树懒悄悄话 🌙' : '戳戳小树懒看秘密 🌳'}
          </button>
        </div>

        {/* Illustrated Sloth-on-Tree Sticker Vignette (CSS background-image prevents native viewer) */}
        <div className="sb-sloth-stage">
          <button
            type="button"
            className="sloth-sticker-frame sloth-breathe"
            onClick={handleSlothTap}
            onContextMenu={(e) => e.preventDefault()}
            aria-label="点击挂在杨桐树上的小树懒插画"
          >
            <span className="washi-tape washi-top-center" aria-hidden="true" />
            <span className="sloth-art-mask">
              <span
                role="img"
                aria-label="挂在杨桐树枝上微笑打盹的小树懒手绘插画"
                className="sloth-art-img"
                style={{ backgroundImage: "url('/images/sloth-tree.webp')" }}
              />
            </span>
            <span className="sloth-caption">挂在杨桐树上的小树懒 · 何树</span>

            {nameRevealed && (
              <span className="sloth-secret-tag" role="status">
                {isShe ? '小树懒一直挂着你 💗' : '永远缠着你 💗'}
              </span>
            )}
          </button>
        </div>
      </section>

      {/* Fine Hand-Drawn Celestial Divider */}
      <div className="sb-divider" aria-hidden="true">
        <span className="sb-divider-line" />
        <span className="sb-divider-glyph">✧ ♥ ✧</span>
        <span className="sb-divider-line" />
      </div>

      {/* 5. Dual Asymmetric Tilted Scrapbook Stationery Profiles (No height/weight, Bunny 小美 🐰) */}
      <section className="sb-profile-spread" aria-label="双人星夜小档案">
        <article className="profile-note he">
          <span className="washi-tape washi-corner-gold" aria-hidden="true" />
          <h3 className="profile-note-title gold">
            <span>🦁 {couple.he.storyName}的小档案</span>
          </h3>
          <dl className="profile-note-list">
            <div className="profile-note-row">
              <dt>本名</dt>
              <dd>
                {couple.he.realName} · {couple.he.zodiac}（{couple.he.birthday}）
              </dd>
            </div>
            <div className="profile-note-row">
              <dt>坐标</dt>
              <dd>
                老家 {couple.he.hometown} · 现居 {couple.he.city}
              </dd>
            </div>
            <div className="profile-note-row">
              <dt>专属标签</dt>
              <dd>{couple.he.roleTag}</dd>
            </div>
          </dl>
          <div className="chip-row profile-chips">
            {couple.he.nicknames.map((n) => (
              <span key={n} className="chip gold">
                {n}
              </span>
            ))}
          </div>
        </article>

        <article className="profile-note she">
          <span className="washi-tape washi-corner-pink" aria-hidden="true" />
          <h3 className="profile-note-title pink">
            <span>🦁 {couple.she.storyName}的小档案</span>
          </h3>
          <dl className="profile-note-list">
            <div className="profile-note-row">
              <dt>本名</dt>
              <dd>
                {couple.she.realName} · {couple.she.zodiac}（{couple.she.birthday}）
              </dd>
            </div>
            <div className="profile-note-row">
              <dt>坐标</dt>
              <dd>{couple.she.hometown}</dd>
            </div>
            <div className="profile-note-row">
              <dt>睡觉搭档</dt>
              <dd>兔子「{couple.doll.name}」🐰</dd>
            </div>
          </dl>
          <div className="chip-row profile-chips">
            {couple.she.nicknames.map((n) => (
              <span key={n} className="chip pink">
                {n}
              </span>
            ))}
          </div>
        </article>
      </section>

      {/* 6. Wax-Sealed Keepsake Vow Letter (Strictly perspective-aware for role === 'she' vs 'he') */}
      <section className="sb-vow-letter" aria-label="星夜恋人契约">
        <div className="vow-ornament-top" aria-hidden="true">
          ✦ ──── ☾ ♥ ☽ ──── ✦
        </div>

        <div className="vow-badge-line">
          <Trophy size={13} />
          <span>2026-12-27 绑定王者恋人 · {couple.she.storyName}帅气六连胜 ✦</span>
        </div>

        <h2 className="vow-heading">
          {isShe
            ? `💌 致最可爱的你：${couple.she.realName}（${couple.she.storyName}）`
            : `💌 致我的唯一女主：${couple.she.realName}（${couple.she.storyName}）`}
        </h2>

        <p className="vow-body">
          从 12 月 14 日凌晨那通最右匿名来电，到跨过山海的{' '}
          {Math.floor(stats.calls.totalSeconds / 3600)} 个小时深夜连麦；
          从吃醋后的认真坦诚，到绑定王者恋人、说出那句最认真的表白——
          <strong className="accent-gold">
            我们正在写属于何树与杨桐的序章，第一章就是并肩奔赴的未来。
          </strong>
        </p>

        <div className="vow-actions">
          <button type="button" className="btn-primary" onClick={acceptCert}>
            <Heart size={16} fill="#fff" />
            <span>
              {isShe
                ? certAccepted
                  ? '已签收 · 永远做你的女朋友 💖'
                  : '点击签收 · 答应做你的女朋友 💖'
                : certAccepted
                  ? '已承诺 · 永远做你的男朋友 💖'
                  : '按下承诺 · 永远做你的男朋友 💖'}
            </span>
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => onJumpToTab?.('mailbox', { openFirstLetter: true })}
          >
            {isShe
              ? '拆开何树写给我的第一封星夜长信 💌'
              : '查看我写给她的第一封星夜长信 💌'}
          </button>
        </div>

        {certAccepted && (
          <div className="vow-seal-ribbon">
            {isShe
              ? `✦ 暗夜星海恋人凭证已生效 · ${couple.she.storyName}已签收${couple.he.storyName}的表白 · 有效期：一辈子 ✦`
              : `✦ 暗夜星海恋人凭证已盖章 · ${couple.he.storyName}承诺永远宠着${couple.she.storyName} · 有效期：一辈子 ✦`}
          </div>
        )}
      </section>
    </div>
  );
}
