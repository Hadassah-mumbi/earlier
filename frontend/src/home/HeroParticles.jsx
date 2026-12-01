import { useEffect, useRef } from 'react';
import { readTheme } from '../theme/theme.js';
import { useReducedMotion } from './useReducedMotion.js';

// Port of the supplied "particle loop" hero (Attachment A): particles fly in from the left edge and fill the crowd image
// from left to right, hold 10 s, then leave to the right, blank for 200 ms, repeat. Timings and easing match particle-loop.js.
const FILL_SWEEP = 4500, TRAVEL = 1200, HOLD = 10000, EXIT_SWEEP = 4500, BLANK = 200;
const FILL_END = FILL_SWEEP + TRAVEL, HOLD_END = FILL_END + HOLD, EXIT_END = HOLD_END + EXIT_SWEEP + TRAVEL, CYCLE = EXIT_END + BLANK;
const DENSITY = 450, ASPECT = 1376 / 768;
const easeIn = (p) => p * p * p;
const easeOut = (p) => 1 - (1 - p) ** 3;

export default function HeroParticles({ maskSrc }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const color = readTheme().bgDeep;
    let alive = true, raf = 0, resizeTimer = 0;
    let pts = null, w = 0, h = 0, dpr = 1, radius = 1;
    let elapsed = 0, last = 0, visible = true, running = false, staticDrawn = false;
    const mask = new Image();

    function build() {
      const rect = wrap.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.width / ASPECT));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      radius = Math.max(1, w / 1376);
      const off = document.createElement('canvas');
      off.width = w; off.height = h;
      const octx = off.getContext('2d', { willReadFrequently: true });
      octx.drawImage(mask, 0, 0, w, h);
      const data = octx.getImageData(0, 0, w, h).data;
      const step = Math.max(1, Math.round(w / DENSITY));
      const list = [];
      let minX = w, maxX = 0;
      for (let x = 0; x < w; x += step) for (let y = 0; y < h; y += step) {
        if (data[(x + y * w) * 4 + 3] > 128) { list.push(x, y); minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
      }
      const n = list.length / 2, span = Math.max(1, maxX - minX);
      pts = { n, x: new Float32Array(n), y: new Float32Array(n), startY: new Float32Array(n), fill: new Float32Array(n), exit: new Float32Array(n) };
      for (let i = 0; i < n; i++) {
        const px = list[i * 2], p = (px - minX) / span;
        pts.x[i] = px; pts.y[i] = list[i * 2 + 1]; pts.startY[i] = Math.random() * h;
        pts.fill[i] = p * FILL_SWEEP; pts.exit[i] = (1 - p) * EXIT_SWEEP;
      }
      staticDrawn = false;
    }

    function paint(age) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!pts || age >= EXIT_END) return;
      ctx.fillStyle = color;
      const s = radius * 2, startX = -s;
      for (let i = 0; i < pts.n; i++) {
        let x, y;
        if (age < FILL_END) {
          const t = age - pts.fill[i];
          if (t < 0) continue;
          if (t < TRAVEL) { const k = easeOut(t / TRAVEL); x = startX + (pts.x[i] - startX) * k; y = pts.startY[i] + (pts.y[i] - pts.startY[i]) * k; }
          else { x = pts.x[i]; y = pts.y[i]; }
        } else if (age < HOLD_END) { x = pts.x[i]; y = pts.y[i]; }
        else {
          const t = age - HOLD_END - pts.exit[i];
          if (t < 0) { x = pts.x[i]; y = pts.y[i]; }
          else if (t < TRAVEL) { x = pts.x[i] + (w + radius - pts.x[i]) * easeIn(t / TRAVEL); y = pts.y[i]; }
          else continue;
        }
        ctx.fillRect(x - radius, y - radius, s, s);
      }
    }

    function frame(now) {
      raf = 0;
      if (!alive || !running) return;
      if (!last) last = now;
      elapsed += Math.min(now - last, 100);   // never jump after a pause
      last = now;
      const age = elapsed % CYCLE;
      const holding = age >= FILL_END && age < HOLD_END;
      if (!(holding && staticDrawn)) { paint(age); staticDrawn = holding; }
      raf = requestAnimationFrame(frame);
    }

    function sync() {   // run only while the tab is visible, the hero is on screen, and motion is allowed
      const should = alive && pts && visible && !document.hidden && !reduced;
      if (should && !running) { running = true; last = 0; raf = requestAnimationFrame(frame); }
      if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    }

    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: 0.01 });
    const onVisibility = () => sync();
    const ro = new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { if (mask.complete && alive) { build(); if (reduced) paint(FILL_END + 1); sync(); } }, 150);
    });

    mask.onload = () => {
      if (!alive) return;
      build();
      if (reduced) paint(FILL_END + 1);   // reduced motion: one static, filled frame
      sync();
      io.observe(wrap); ro.observe(wrap);
      document.addEventListener('visibilitychange', onVisibility);
    };
    mask.src = maskSrc;

    return () => {
      alive = false; running = false;
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(resizeTimer);
      io.disconnect(); ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [maskSrc, reduced]);

  return (
    <div className="hero__art" ref={wrapRef} aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
}
