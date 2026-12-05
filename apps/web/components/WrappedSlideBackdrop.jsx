"use client";

import { useEffect, useRef } from "react";
import Heatwave from "./reactbits/Heatwave";
import Wrapped3DOrb from "./Wrapped3DOrb";
import styles from "./WrappedSlideBackdrop.module.css";

const THERMAL_STOPS = {
  opening: ["#2f3694", "#5aa6e8", "#9ce0d8", "#d9f875", "#ff9d6e"],
  ending: ["#3d2f99", "#69a6ef", "#b7e4df", "#d9f875", "#ff785c"],
  activity: ["#233229", "#5c8c38", "#b2de76", "#d9f875", "#ff8d63"],
  launches: ["#2e3088", "#6d67e4", "#a1a2f7", "#d9f875", "#ff785c"],
  default: ["#1f2e3a", "#5f8c46", "#b2de76", "#d9f875", "#ff8d63"],
};

const MOSAIC_CELLS = Array.from({ length: 24 }, (_, i) => i);

function WarpStreaks({ pop, flare, reduced }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let raf = 0;
    let width = 0;
    let height = 0;
    const start = performance.now();

    const rays = Array.from({ length: 56 }, (_, i) => {
      const seed = Math.sin(i * 78.233 + 13.7) * 43758.5453;
      const frac = seed - Math.floor(seed);
      return {
        angle: (i / 56) * Math.PI * 2 + (frac - 0.5) * 0.08,
        speed: 0.22 + frac * 0.45,
        offset: frac,
        length: 0.14 + (i % 5) * 0.055,
        width: i % 4 === 0 ? 2.1 : 1.15,
        tone: i % 3 === 0 ? "pop" : i % 3 === 1 ? "flare" : "white",
      };
    });

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now) => {
      const elapsed = reduced ? 0.42 : (now - start) / 1000;
      ctx.clearRect(0, 0, width, height);
      const cx = width * 0.5;
      const cy = height * 0.5;
      const maxR = Math.hypot(cx, cy) * 1.05;
      const minR = Math.min(width, height) * 0.16;

      for (const ray of rays) {
        const progress = (ray.offset + elapsed * ray.speed) % 1;
        const r0 = minR + progress * (maxR - minR);
        const r1 = r0 + maxR * ray.length * (0.4 + progress * 0.9);
        const x0 = cx + Math.cos(ray.angle) * r0;
        const y0 = cy + Math.sin(ray.angle) * r0;
        const x1 = cx + Math.cos(ray.angle) * r1;
        const y1 = cy + Math.sin(ray.angle) * r1;
        const alpha = Math.sin(progress * Math.PI) * (reduced ? 0.36 : 0.52);

        ctx.strokeStyle =
          ray.tone === "pop"
            ? pop || "#d9f875"
            : ray.tone === "flare"
              ? flare || "#ff785c"
              : "#ffffff";
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.lineWidth = ray.width;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      if (!reduced) raf = window.requestAnimationFrame(draw);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    draw(performance.now());

    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [pop, flare, reduced]);

  return <canvas ref={canvasRef} className={styles.streaksCanvas} aria-hidden="true" />;
}

export default function WrappedSlideBackdrop({ chapter, pop, flare, reduced, art, hidePortal }) {
  const colors = THERMAL_STOPS[chapter] ?? THERMAL_STOPS.default;
  const dualCornerHeatwave = chapter === "opening" || chapter === "ending";
  const angledPlume = chapter === "activity" || chapter === "launches";
  const stadiumPortal = !hidePortal && (chapter === "milestone" || chapter === "care");
  const streakField = chapter === "cadence" || chapter === "season" || chapter === "october";
  const mosaicField = chapter === "achievements" || chapter === "languages" || chapter === "base";
  const globeOrb = chapter === "projects" || chapter === "crossing";

  return (
    <div className={styles.root} data-chapter-mode={chapter} aria-hidden="true">
      {!art && dualCornerHeatwave && (
        <>
          <div className={styles.cornerTop}>
            <Heatwave
              colors={colors}
              source="top"
              spacing={1.05}
              spread={1.25}
              stretch={1.0}
              sharpness={1.45}
              heat={1.0}
              fill={0.28}
              haze={0.22}
              shimmer={reduced ? 0 : 0.28}
              speed={reduced ? 0 : 0.5}
              grain={0.26}
              fade={0.32}
              opacity={0.86}
              mouseInteraction={!reduced}
              clickWave={!reduced}
              paused={reduced}
            />
          </div>
          <div className={styles.cornerBottom}>
            <Heatwave
              colors={colors}
              source="bottom"
              spacing={1.05}
              spread={1.25}
              stretch={1.0}
              sharpness={1.45}
              heat={1.0}
              fill={0.28}
              haze={0.22}
              shimmer={reduced ? 0 : 0.28}
              speed={reduced ? 0 : 0.45}
              grain={0.26}
              fade={0.32}
              opacity={0.88}
              mouseInteraction={!reduced}
              clickWave={!reduced}
              paused={reduced}
            />
          </div>
        </>
      )}

      {!art && angledPlume && (
        <div className={styles.angledPlume}>
          <Heatwave
            colors={colors}
            source="bottom"
            tilt={-26}
            spacing={1.1}
            spread={1.05}
            stretch={1.15}
            sharpness={1.35}
            heat={0.95}
            fill={0.24}
            haze={0.2}
            shimmer={reduced ? 0 : 0.24}
            speed={reduced ? 0 : 0.45}
            grain={0.25}
            fade={0.36}
            opacity={0.82}
            mouseInteraction={!reduced}
            clickWave={!reduced}
            paused={reduced}
          />
        </div>
      )}

      {!art && stadiumPortal && (
        <div className={styles.portalWrap}>
          <div className={styles.portalHalo} />
          <div className={styles.portalCore} />
        </div>
      )}

      {!art && streakField && (
        <div className={styles.streaksWrap}>
          <WarpStreaks pop={pop} flare={flare} reduced={reduced} />
        </div>
      )}

      {!art && mosaicField && (
        <div className={styles.mosaicWrap}>
          <div className={styles.mosaicGrid}>
            {MOSAIC_CELLS.map((cell) => (
              <span key={cell} data-lit={cell % 5 === 0 || cell % 7 === 0} />
            ))}
          </div>
          <div className={styles.mosaicGlow} />
        </div>
      )}

      {!art && (globeOrb || chapter === "ending") && (
        <Wrapped3DOrb
          variant={globeOrb ? "globe" : "relics"}
          accent={pop || "#d9f875"}
          secondary={flare || "#ff785c"}
          reduced={reduced}
          className={styles.orbWrap}
        />
      )}

      <div className={styles.grain} />
      <div className={styles.vignette} />
    </div>
  );
}
