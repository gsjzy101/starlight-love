import React, { useEffect, useRef } from 'react';

function createStarSprite(size, coreColor, glowColor) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  // Soft watercolor radial aura (pre-rendered once, zero per-frame blur cost)
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.48);
  g.addColorStop(0, coreColor);
  g.addColorStop(0.28, glowColor);
  g.addColorStop(1, 'rgba(255, 226, 122, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
  ctx.fill();

  // Crisp hand-drawn 4-point sparkle star core
  const outer = size * 0.34;
  const inner = size * 0.11;
  ctx.fillStyle = coreColor;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / 4;
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  return c;
}

function createDotSprite(size, innerColor, outerGlow) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.48);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.36, outerGlow);
  g.addColorStop(1, 'rgba(255, 232, 160, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

function createHeartSprite(size, fillColor, glowColor) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.46);
  g.addColorStop(0, glowColor);
  g.addColorStop(0.55, 'rgba(255, 138, 185, 0.16)');
  g.addColorStop(1, 'rgba(255, 138, 185, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.46, 0, Math.PI * 2);
  ctx.fill();

  const s = size * 0.28;
  ctx.save();
  ctx.translate(cx, cy + s * 0.18);
  ctx.fillStyle = fillColor;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.45);
  ctx.bezierCurveTo(-s * 0.95, -s * 0.3, -s * 0.56, -s * 1.08, 0, -s * 0.42);
  ctx.bezierCurveTo(s * 0.56, -s * 1.08, s * 0.95, -s * 0.3, 0, s * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  return c;
}

/**
 * 60fps 离屏精灵星夜引擎：
 * - 启动时一次性预渲染暖黄星、柔光星点、粉红爱心离屏精灵
 * - 主循环仅做轻量 drawImage，严格限制粒子上限，点击彩蛋丝滑零掉帧
 */
export default function StarCanvas({ burstNonce = 0 }) {
  const canvasRef = useRef(null);
  const particlesRef = useRef([]);

  useEffect(() => {
    if (!burstNonce) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const w = window.innerWidth;
    const isMobile = w < 768;
    const spawnCount = isMobile ? 14 : 18;
    const maxDynamic = isMobile ? 22 : 28;
    const parts = particlesRef.current;

    if (parts.length + spawnCount > maxDynamic) {
      parts.splice(0, Math.max(0, parts.length + spawnCount - maxDynamic));
    }

    for (let i = 0; i < spawnCount; i++) {
      const isHeart = i % 3 === 0;
      parts.push({
        spriteIdx: isHeart ? 2 : i % 2 === 0 ? 0 : 1,
        x: Math.random() * w,
        y: -16 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 1.1,
        vy: 1.7 + Math.random() * 2.4,
        size: isHeart ? 20 + Math.random() * 12 : 18 + Math.random() * 14,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.045,
        alpha: 0.92,
        life: 120 + Math.random() * 65,
      });
    }
  }, [burstNonce]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let isMobile = width < 768;
    let paused = document.hidden;

    // Pre-render 3 lightweight offscreen glow sprites once at boot
    const sprites = [
      createStarSprite(48, '#fff7cc', 'rgba(255, 226, 122, 0.42)'), // 0: warm gold sparkle star
      createDotSprite(28, '#fff9de', 'rgba(232, 205, 255, 0.36)'),  // 1: soft glowing starlight dot
      createHeartSprite(48, '#ff8fbe', 'rgba(255, 143, 190, 0.42)'), // 2: pastel pink heart
    ];

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      isMobile = width < 768;
      const maxDpr = isMobile ? 1.5 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Strict ambient particle budgets: mobile <= 36 (28+6=34), PC <= 64 (52+10=62)
    const starCount = isMobile ? 28 : 52;
    const stars = Array.from({ length: starCount }, (_, idx) => {
      const isSparkle = idx % 4 === 0;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        size: isSparkle ? 14 + Math.random() * 14 : 6 + Math.random() * 9,
        spriteIdx: isSparkle ? 0 : 1,
        phase: Math.random() * Math.PI * 2,
        speed: 0.012 + Math.random() * 0.022,
      };
    });

    const heartsCount = isMobile ? 6 : 10;
    const hearts = Array.from({ length: heartsCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: 16 + Math.random() * 11,
      vy: -(0.16 + Math.random() * 0.24),
      sway: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.3,
    }));

    let lastTrail = 0;
    const onPointerMove = (e) => {
      if (reducedMotion || isMobile || e.pointerType === 'touch') return;
      const now = performance.now();
      if (now - lastTrail < 95) return;
      const parts = particlesRef.current;
      if (parts.length >= 24) return;
      lastTrail = now;
      const isHeart = Math.random() > 0.76;
      parts.push({
        spriteIdx: isHeart ? 2 : 0,
        x: e.clientX,
        y: e.clientY,
        vx: (Math.random() - 0.5) * 0.6,
        vy: -0.45 - Math.random() * 0.65,
        size: isHeart ? 15 + Math.random() * 7 : 13 + Math.random() * 8,
        rot: Math.random() * Math.PI,
        vrot: 0.03,
        alpha: 0.78,
        life: 30,
      });
    };

    const drawFrame = (animate) => {
      ctx.clearRect(0, 0, width, height);

      // Ambient twinkling stars (axis-aligned drawImage, no save/restore)
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (animate) s.phase += s.speed;
        const a = 0.28 + 0.68 * ((Math.sin(s.phase) + 1) * 0.5);
        const half = s.size * 0.5;
        ctx.globalAlpha = a;
        ctx.drawImage(sprites[s.spriteIdx], s.x - half, s.y - half, s.size, s.size);
      }

      // Gently drifting pink hearts
      const heartSprite = sprites[2];
      for (let i = 0; i < hearts.length; i++) {
        const h = hearts[i];
        if (animate) {
          h.y += h.vy;
          h.sway += 0.014;
          if (h.y < -24) {
            h.y = height + 24;
            h.x = Math.random() * width;
          }
        }
        const hx = h.x + Math.sin(h.sway) * 12;
        const half = h.size * 0.5;
        ctx.globalAlpha = h.alpha;
        ctx.drawImage(heartSprite, hx - half, h.y - half, h.size, h.size);
      }

      // Dynamic easter-egg burst & subtle desktop pointer sparkles
      const parts = particlesRef.current;
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        p.life -= 1;
        if (p.life <= 0 || p.y > height + 36) {
          parts.splice(i, 1);
          continue;
        }
        const fade = p.life < 26 ? p.life / 26 : 1;
        const half = p.size * 0.5;
        ctx.save();
        ctx.globalAlpha = p.alpha * fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.drawImage(sprites[p.spriteIdx], -half, -half, p.size, p.size);
        ctx.restore();
      }

      ctx.globalAlpha = 1;
    };

    const render = () => {
      if (paused) {
        rafId = 0;
        return;
      }
      drawFrame(true);
      rafId = requestAnimationFrame(render);
    };

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused && !reducedMotion && !rafId) {
        rafId = requestAnimationFrame(render);
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    if (reducedMotion) {
      drawFrame(false);
    } else if (!paused) {
      rafId = requestAnimationFrame(render);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} className="star-canvas" aria-hidden="true" />;
}
