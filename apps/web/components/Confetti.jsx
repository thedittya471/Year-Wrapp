"use client";

import { useEffect, useRef } from "react";

// Lightweight canvas confetti (no dependencies).
// variant "burst": two cannons fire from the bottom corners.
// variant "rain":  pieces fall from the top for a short while.
// variant "both":  burst first, then rain.
const GRAVITY = 900;   // px / s²
const DRAG = 1.6;      // velocity damping per second
const RAIN_SECONDS = 1.6;

const rand = (min, max) => min + Math.random() * (max - min);

function piece(colors, x, y, vx, vy) {
  return {
    x, y, vx, vy,
    size: rand(6, 12),
    color: colors[Math.floor(Math.random() * colors.length)],
    round: Math.random() < .25,
    angle: rand(0, Math.PI * 2),
    spin: rand(-9, 9),
    wobble: rand(0, Math.PI * 2),
    wobbleSpeed: rand(5, 11),
    life: rand(2.4, 3.6),
    age: 0,
  };
}

export default function Confetti({ colors, delay = 0, variant = "burst" }) {
  const canvas = useRef(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = el.getBoundingClientRect();
    el.width = Math.round(width * dpr);
    el.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pieces = [];
    const burst = () => {
      const count = width < 600 ? 45 : 80;
      for (const side of [0, 1]) {
        for (let n = 0; n < count; n += 1) {
          const speed = rand(Math.min(height, 900) * .8, Math.min(height, 900) * 1.55);
          // ~55–85° above horizontal, aimed toward the middle of the screen
          const angle = (rand(55, 85) * Math.PI) / 180;
          const dir = side === 0 ? 1 : -1;
          pieces.push(piece(colors, side === 0 ? 0 : width, height + 6, Math.cos(angle) * speed * dir * .8, -Math.sin(angle) * speed));
        }
      }
    };
    const rain = (dt) => {
      const count = Math.round((width / 14) * dt * 5);
      for (let n = 0; n < count; n += 1) {
        pieces.push(piece(colors, rand(0, width), -12, rand(-60, 60), rand(60, 220)));
      }
    };

    let raf = 0;
    let last = 0;
    let elapsed = 0;
    const rainFrom = variant === "both" ? .5 : 0;
    if (variant !== "rain") burst();

    const frame = (now) => {
      const dt = Math.min((now - (last || now)) / 1000, .05);
      last = now;
      elapsed += dt;
      if (variant !== "burst" && elapsed >= rainFrom && elapsed < rainFrom + RAIN_SECONDS) rain(dt);

      ctx.clearRect(0, 0, width, height);
      for (let n = pieces.length - 1; n >= 0; n -= 1) {
        const p = pieces[n];
        p.age += dt;
        if (p.age > p.life || p.y > height + 30) { pieces.splice(n, 1); continue; }
        const damp = Math.exp(-DRAG * dt);
        p.vx *= damp;
        p.vy = p.vy * damp + GRAVITY * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        p.wobble += p.wobbleSpeed * dt;

        ctx.save();
        ctx.globalAlpha = Math.min(1, (p.life - p.age) * 2);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.scale(1, Math.cos(p.wobble)); // flipping paper look
        ctx.fillStyle = p.color;
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        }
        ctx.restore();
      }
      const spawning = variant !== "burst" && elapsed < rainFrom + RAIN_SECONDS;
      if (pieces.length || spawning) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, width, height);
    };

    const timer = window.setTimeout(() => { raf = requestAnimationFrame(frame); }, delay * 1000);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [colors, delay, variant]);

  return <canvas ref={canvas} aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 2 }} />;
}
