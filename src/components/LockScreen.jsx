import React, { useEffect, useState } from 'react';
import { Lock, Sparkles, Delete } from 'lucide-react';

export default function LockScreen({ question, onUnlock, unlocking, error }) {
  const [pin, setPin] = useState('');

  const pushDigit = (d) => {
    if (unlocking) return;
    setPin((prev) => {
      if (prev.length >= 4) return prev;
      const next = prev + d;
      if (next.length === 4) {
        setTimeout(() => onUnlock(next), 80);
      }
      return next;
    });
  };

  const popDigit = () => {
    if (unlocking) return;
    setPin((prev) => prev.slice(0, -1));
  };

  const clearPin = () => {
    if (unlocking) return;
    setPin('');
  };

  useEffect(() => {
    if (error) {
      const t = setTimeout(() => setPin(''), 420);
      return () => clearTimeout(t);
    }
  }, [error]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key >= '0' && e.key <= '9') {
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        popDigit();
      } else if (e.key === 'Escape') {
        clearPin();
      } else if (e.key === 'Enter' && pin.length === 4) {
        onUnlock(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pin, unlocking]);

  return (
    <div className="lock-screen">
      <div className="lock-card">
        <span className="washi-tape washi-lock-top" aria-hidden="true" />

        <div className="lock-badge">
          <Sparkles size={13} />
          <span>暗夜紫色星空 · 私人秘密花园</span>
        </div>

        {/* Minimal celestial crest: crescent, twinkling stars & hand-drawn heart */}
        <svg
          viewBox="0 0 180 72"
          width="156"
          height="62"
          style={{ display: 'block', margin: '0 auto 6px' }}
          aria-hidden="true"
        >
          <path
            d="M34 22 L37 29 L44 32 L37 35 L34 42 L31 35 L24 32 L31 29 Z"
            fill="#ffe588"
            className="twinkle-1"
          />
          <path
            d="M148 18 L150 24 L156 26 L150 28 L148 34 L146 28 L140 26 L146 24 Z"
            fill="#ffd166"
            className="twinkle-2"
          />
          <path
            d="M90 58 C72 45 62 34 62 23 C62 13 70 7 79 7 C84 7 88 10 90 14 C92 10 96 7 101 7 C110 7 118 13 118 23 C118 34 108 45 90 58 Z"
            fill="rgba(255,143,190,0.20)"
            stroke="#ff8fbe"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="float-heart"
          />
          <path
            d="M90 23 L92 29 L98 31 L92 33 L90 39 L88 33 L82 31 L88 29 Z"
            fill="#ffe588"
            className="twinkle-3"
          />
        </svg>

        <h1 className="lock-title">何树 &amp; 杨桐</h1>
        <p className="lock-question">
          <Lock size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
          {question || '男主 / 女主的生日？（4 位）'}
        </p>

        <div className="pin-dots" aria-label="4位密码">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`pin-dot ${pin.length > i ? 'filled' : ''}`}>
              {pin.length > i ? '★' : '·'}
            </div>
          ))}
        </div>

        <div className="pin-error">
          {unlocking
            ? '正在点亮我们的紫色星空… ✨'
            : error || '输入两位狮子座中任意一人的 4 位生日即可进入'}
        </div>

        <div className="pin-keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              className="pin-key"
              onClick={() => pushDigit(d)}
              disabled={unlocking}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            className="pin-key action"
            onClick={clearPin}
            disabled={unlocking}
          >
            清空
          </button>
          <button
            type="button"
            className="pin-key"
            onClick={() => pushDigit('0')}
            disabled={unlocking}
          >
            0
          </button>
          <button
            type="button"
            className="pin-key action"
            onClick={popDigit}
            disabled={unlocking}
            aria-label="删除"
          >
            <Delete size={18} style={{ verticalAlign: 'middle' }} />
          </button>
        </div>

        <p className="lock-footnote">仅属于何树与杨桐的星夜秘密花园 ✨</p>
      </div>
    </div>
  );
}
