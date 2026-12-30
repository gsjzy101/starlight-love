import React, { useEffect, useRef, useState } from 'react';
import { Music, VolumeX } from 'lucide-react';

/**
 * 星夜背景音乐播放器（默认静音，轻点开启）：
 * - 优先播放配置的浪漫旋律
 * - 无音频文件时自动切为温柔治愈的星空八音盒
 */
export default function MusicPlayer({ bgm, onToast }) {
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState('idle'); // 'mp3' | 'musicbox' | 'idle'
  const audioRef = useRef(null);
  const synthRef = useRef({ ctx: null, timer: null });

  const stopMusicBox = () => {
    if (synthRef.current.timer) {
      clearInterval(synthRef.current.timer);
      synthRef.current.timer = null;
    }
    if (synthRef.current.ctx) {
      try {
        synthRef.current.ctx.close();
      } catch {
        // ignore
      }
      synthRef.current.ctx = null;
    }
  };

  const startMusicBox = () => {
    stopMusicBox();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    synthRef.current.ctx = ctx;

    // Gentle starry lullaby arpeggio (C major / Am / F major / G major)
    const notes = [
      523.25, 659.25, 783.99, 1046.5, 783.99, 659.25,
      440.0, 523.25, 659.25, 880.0, 659.25, 523.25,
      349.23, 440.0, 523.25, 698.46, 523.25, 440.0,
      392.0, 493.88, 587.33, 783.99, 587.33, 493.88,
    ];
    let step = 0;

    const playNote = () => {
      if (!synthRef.current.ctx) return;
      const now = ctx.currentTime;
      const freq = notes[step % notes.length];
      step += 1;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.052, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.82);
    };

    playNote();
    synthRef.current.timer = setInterval(playNote, 520);
    return true;
  };

  useEffect(() => {
    return () => {
      stopMusicBox();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const togglePlay = async () => {
    if (playing) {
      if (audioRef.current) audioRef.current.pause();
      stopMusicBox();
      setPlaying(false);
      setMode('idle');
      return;
    }

    const src = bgm?.src || '/audio/yao-tai-yang.mp3';
    try {
      if (!audioRef.current) {
        const audio = new Audio(src);
        audio.loop = true;
        audio.preload = 'auto';
        audio.volume = 0.65;
        audio.setAttribute('playsinline', 'true');
        audio.setAttribute('webkit-playsinline', 'true');
        audioRef.current = audio;
      }
      try {
        await audioRef.current.play();
      } catch (firstErr) {
        if (typeof window !== 'undefined' && window.WeixinJSBridge?.invoke) {
          await new Promise((resolve, reject) => {
            let settled = false;
            const timer = setTimeout(() => {
              if (!settled) {
                settled = true;
                reject(firstErr);
              }
            }, 1500);
            try {
              window.WeixinJSBridge.invoke('getNetworkType', {}, () => {
                audioRef.current
                  ?.play()
                  .then(() => {
                    if (!settled) {
                      settled = true;
                      clearTimeout(timer);
                      resolve();
                    }
                  })
                  .catch((e) => {
                    if (!settled) {
                      settled = true;
                      clearTimeout(timer);
                      reject(e);
                    }
                  });
              });
            } catch (e) {
              if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(e);
              }
            }
          });
        } else {
          throw firstErr;
        }
      }
      setPlaying(true);
      setMode('mp3');
      onToast?.(`🎵 正在播放《${bgm?.title || '摇太阳'}》· ${bgm?.artist || '彭昱畅 / 李庚希'}`);
    } catch {
      const ok = startMusicBox();
      if (ok) {
        setPlaying(true);
        setMode('musicbox');
        onToast?.('🎵 正在为你播放温柔星空八音盒');
      }
    }
  };

  return (
    <button
      type="button"
      className={`icon-pill-btn ${playing ? 'active' : ''}`}
      onClick={togglePlay}
      title={
        playing
          ? `轻点静音（${mode === 'mp3' ? `${bgm?.title || '摇太阳'} · ${bgm?.artist || ''}` : '温柔星空八音盒'}）`
          : `轻点开启星夜旋律：《${bgm?.title || '摇太阳'}》`
      }
    >
      {playing ? <Music size={15} className="music-playing-icon" /> : <VolumeX size={15} />}
      <span className="music-label">
        {playing ? (mode === 'mp3' ? bgm?.title || '摇太阳' : '星空八音盒') : bgm?.title || '摇太阳'}
      </span>
    </button>
  );
}
