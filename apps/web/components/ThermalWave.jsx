"use client";

import { useEffect, useRef } from "react";

const ARCS = [
  { rx: 0.48, ry: 0.25, y: 0.04, thick: 0.21, warm: 1 },
  { rx: 0.34, ry: 0.18, y: 0.29, thick: 0.16, warm: 0.65 },
  { rx: 0.24, ry: 0.14, y: 0.49, thick: 0.13, warm: 0.3 },
  { rx: 0.17, ry: 0.10, y: 0.66, thick: 0.10, warm: 0 },
  { rx: 0.12, ry: 0.075, y: 0.80, thick: 0.08, warm: 0 },
  { rx: 0.08, ry: 0.05, y: 0.91, thick: 0.06, warm: 0 },
];

export default function ThermalWave({ className = "" }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let rafId = 0;
    let width = 0;
    let height = 0;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(320, Math.round(rect.width));
      height = Math.max(180, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawFrame(phase) {
      ctx.clearRect(0, 0, width, height);
      const cx = width * 0.5;
      ctx.save();
      ctx.filter = "blur(10px)";

      ARCS.forEach((arc, index) => {
        const pulse = Math.sin(phase - index * 0.72) * 0.025;
        const rx = width * (arc.rx + pulse * 0.35);
        const ry = height * (arc.ry + pulse * 0.2);
        const cy = height * (arc.y + pulse * 0.12);

        const grad = ctx.createRadialGradient(cx, cy - ry * 0.12, rx * 0.06, cx, cy, rx);
        if (arc.warm > 0.7) {
          grad.addColorStop(0, "rgba(255, 198, 122, 0.92)");
          grad.addColorStop(0.28, "rgba(217, 248, 117, 0.82)");
          grad.addColorStop(0.54, "rgba(182, 224, 242, 0.62)");
          grad.addColorStop(0.76, "rgba(122, 108, 232, 0.42)");
          grad.addColorStop(1, "rgba(27, 27, 27, 0)");
        } else if (arc.warm > 0.2) {
          grad.addColorStop(0, "rgba(255, 226, 168, 0.82)");
          grad.addColorStop(0.3, "rgba(166, 206, 86, 0.78)");
          grad.addColorStop(0.58, "rgba(180, 218, 244, 0.56)");
          grad.addColorStop(0.8, "rgba(116, 102, 228, 0.38)");
          grad.addColorStop(1, "rgba(27, 27, 27, 0)");
        } else {
          grad.addColorStop(0, "rgba(162, 196, 84, 0.76)");
          grad.addColorStop(0.36, "rgba(176, 214, 244, 0.55)");
          grad.addColorStop(0.68, "rgba(118, 104, 228, 0.42)");
          grad.addColorStop(1, "rgba(27, 27, 27, 0)");
        }

        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.06, Math.PI * 1.94, true);
        ctx.ellipse(cx, cy + height * arc.thick * 0.42, rx * 0.9, ry * 0.78, 0, Math.PI * 1.94, Math.PI * 1.06, false);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      });

      ctx.restore();
    }

    resize();
    drawFrame(0);

    let start = performance.now();
    function tick(now) {
      if (motionQuery.matches) return;
      const elapsed = (now - start) / 1000;
      drawFrame(elapsed * 0.9);
      rafId = requestAnimationFrame(tick);
    }

    if (!motionQuery.matches) {
      rafId = requestAnimationFrame(tick);
    }

    const onMotionChange = () => {
      cancelAnimationFrame(rafId);
      drawFrame(0);
      if (!motionQuery.matches) {
        start = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    window.addEventListener("resize", resize);
    motionQuery.addEventListener("change", onMotionChange);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
