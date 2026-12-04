"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Minus, Plus, RotateCcw } from "lucide-react";
import styles from "./ProfileActivity.module.css";

const PERIODS = [
  { key: "today", name: "Today", caption: "today (UTC)" },
  { key: "last7Days", name: "7 days", caption: "in the last 7 days" },
  { key: "last30Days", name: "30 days", caption: "in the last 30 days" },
  { key: "total", name: "All time" },
];
const INITIAL_VIEW = { phi: -2.15, theta: 0.18, scale: 0.98 };
const GL_CONTEXT = { alpha: true, antialias: true, depth: false, powerPreference: "low-power" };
const format = new Intl.NumberFormat("en-US");
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const EMPTY_LOCATIONS = [];

function ActivityGlobe({ cities }) {
  const canvasRef = useRef(null);
  const view = useRef({ ...INITIAL_VIEW });
  const drag = useRef(null);
  const render = useRef(null);
  const markers = useRef([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    markers.current = cities.filter(({ latitude, longitude }) => Number.isFinite(latitude) && Number.isFinite(longitude))
      .map(({ latitude, longitude, count }) => ({
        location: [latitude, longitude], size: Math.min(0.09, 0.025 + Math.log2(count) * 0.009),
      }));
    render.current?.();
  }, [cities]);

  useEffect(() => {
    const canvas = canvasRef.current;
    let disposed = false;
    let globe;
    let resize;
    let frame = 0;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      import("cobe").then(({ default: createGlobe }) => {
        if (disposed || !(canvas.getContext("webgl2", GL_CONTEXT) || canvas.getContext("webgl", GL_CONTEXT))) return;
        const devicePixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
        const dimensions = () => ({
          width: Math.max(1, canvas.clientWidth),
          height: Math.max(1, canvas.clientHeight),
        });
        let size = dimensions();
        globe = createGlobe(canvas, {
          ...size, ...view.current, devicePixelRatio, context: GL_CONTEXT,
          dark: 1, diffuse: 1.25, mapSamples: 14000, mapBrightness: 4,
          baseColor: [0.64, 0.64, 0.96], glowColor: [0.38, 0.30, 0.8],
          markerColor: [0.84, 1, 0.35], markers: markers.current,
        });
        render.current = () => {
          if (frame) return;
          frame = requestAnimationFrame(() => {
            frame = 0;
            const nextSize = dimensions();
            const resized = nextSize.width !== size.width || nextSize.height !== size.height;
            globe.update({ ...(resized && nextSize), ...view.current, markers: markers.current });
            size = nextSize;
          });
        };
        resize = new ResizeObserver(render.current);
        resize.observe(canvas);
        render.current();
        setReady(true);
      }).catch(() => {}); // The static globe remains available without WebGL.
    }, { rootMargin: "180px" });

    function contextLost() {
      cancelAnimationFrame(frame);
      resize?.disconnect();
      render.current = null;
      setReady(false);
    }

    observer.observe(canvas);
    canvas.addEventListener("webglcontextlost", contextLost);
    return () => {
      disposed = true;
      observer.disconnect();
      resize?.disconnect();
      cancelAnimationFrame(frame);
      canvas.removeEventListener("webglcontextlost", contextLost);
      globe?.destroy();
      render.current = null;
    };
  }, []);

  function move(change) {
    view.current = { ...view.current, ...change };
    render.current?.();
  }

  function zoom(delta) {
    move({ scale: Math.max(0.76, Math.min(1.3, view.current.scale + delta)) });
  }

  return (
    <div className={styles.visual}>
      <div className={styles.globeViewport} data-ready={ready} aria-hidden="true">
        <div className={styles.globeFallback} />
        <canvas ref={canvasRef}
          onPointerDown={(event) => {
            if (!ready || event.button !== 0) return;
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            if (start?.id !== event.pointerId) return;
            move({
              phi: view.current.phi + (event.clientX - start.x) * 0.009,
              theta: Math.max(-0.95, Math.min(0.95, view.current.theta + (event.clientY - start.y) * 0.009)),
            });
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          }}
          onLostPointerCapture={() => { drag.current = null; }}
        />
      </div>
      {ready && (
        <div className={styles.globeControls} role="group" aria-label="Globe controls">
          <button type="button" aria-label="Rotate globe left" onClick={() => move({ phi: view.current.phi - 0.35 })}><ArrowLeft aria-hidden="true" /></button>
          <button type="button" aria-label="Rotate globe right" onClick={() => move({ phi: view.current.phi + 0.35 })}><ArrowRight aria-hidden="true" /></button>
          <button type="button" aria-label="Zoom out" onClick={() => zoom(-0.12)}><Minus aria-hidden="true" /></button>
          <button type="button" aria-label="Zoom in" onClick={() => zoom(0.12)}><Plus aria-hidden="true" /></button>
          <button type="button" aria-label="Reset globe" onClick={() => move(INITIAL_VIEW)}><RotateCcw aria-hidden="true" /></button>
        </div>
      )}
    </div>
  );
}

export default function ProfileActivity({ apiBaseUrl, demo }) {
  const [period, setPeriod] = useState(PERIODS[3]);
  const [stats, setStats] = useState(undefined);

  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    fetch(`${apiBaseUrl}/api/stats`, { signal: controller.signal, cache: "no-store" })
      .then((response) => response.status === 200 ? response.json() : null)
      .then((data) => {
        if (!controller.signal.aborted) setStats(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStats(null);
      });
    return () => controller.abort();
  }, [apiBaseUrl, demo]);

  const count = stats?.[period.key];
  const hasCount = Number.isSafeInteger(count) && count >= 0;
  const profile = count === 1 ? "profile" : "profiles";
  const locations = stats?.locations?.[period.key];
  const countries = locations?.countries ?? EMPTY_LOCATIONS;
  const cities = locations?.cities ?? EMPTY_LOCATIONS;

  return (
    <section id="profile-activity" className={`launch-section ${styles.section}`} aria-labelledby="profile-activity-heading">
      <div className="launch-container">
        <div className={styles.panel}>
          <div className={styles.content}>
            <h2 id="profile-activity-heading">Profile activity</h2>
            <div className={styles.periods} role="group" aria-label="Activity period">
              {PERIODS.map((option) => (
                <button key={option.key} type="button" aria-pressed={option.key === period.key} onClick={() => setPeriod(option)}>
                  {option.name}
                </button>
              ))}
            </div>
            <div className={styles.readout} role="status" aria-atomic="true">
              {hasCount ? (
                <p><strong>{format.format(count)}</strong>{" "}
                  <span>{period.caption ? `new ${profile} ${period.caption}` : `unique GitHub ${profile} wrapped`}</span>
                </p>
              ) : <p className={styles.empty}>{stats === undefined && !demo ? "Loading activity totals…" : "Activity totals are unavailable."}</p>}
            </div>
            {locations && (
              <div className={styles.locations}>
                <h3>Countries</h3>
                {countries.length ? (
                  <ul aria-label="Countries by profiles wrapped">
                    {countries.map(({ country, count }) => (
                      <li key={country}>{countryNames.of(country)} <span>{format.format(count)}</span></li>
                    ))}
                  </ul>
                ) : <p>No country data for this period.</p>}
                <h3>Cities</h3>
                {cities.length ? (
                  <ul aria-label="Cities by profiles wrapped">
                    {cities.map(({ city, country, count }) => (
                      <li key={`${country}-${city}`}>{city}, {countryNames.of(country)} <span>{format.format(count)}</span></li>
                    ))}
                  </ul>
                ) : <p>Cities appear after at least three profiles are wrapped there in this period.</p>}
              </div>
            )}
          </div>
          <ActivityGlobe cities={cities} />
        </div>
      </div>
    </section>
  );
}
