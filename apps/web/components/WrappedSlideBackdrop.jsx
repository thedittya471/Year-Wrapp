"use client";

import Antigravity from "./reactbits/Antigravity.jsx";
import FluxLines from "./reactbits/FluxLines.jsx";
import GhostFibers from "./reactbits/GhostFibers.jsx";
import GradientASCII from "./reactbits/GradientASCII.jsx";
import GridScan from "./reactbits/GridScan.jsx";
import HoloMosaic from "./reactbits/HoloMosaic.jsx";
import LaserFlow from "./reactbits/LaserFlow.jsx";
import LightTunnel from "./reactbits/LightTunnel.jsx";
import Lightfall from "./reactbits/Lightfall.jsx";
import LineSpiral from "./reactbits/LineSpiral.jsx";
import NeonGlyphs from "./reactbits/NeonGlyphs.jsx";
import PixelBlast from "./reactbits/PixelBlast.jsx";
import PrismaticBurst from "./reactbits/PrismaticBurst.jsx";
import styles from "./WrappedSlideBackdrop.module.css";

const SLIDE_BACKGROUNDS = {
  intro: "HoloMosaic",
  profile: "GhostFibers",
  streak: "FluxLines",
  contributions: "GradientASCII",
  languages: "NeonGlyphs",
  month: "Lightfall",
  weekday: "Antigravity",
  stars: "LightTunnel",
  "stats-repos": "PixelBlast",
  "stats-year-activity": "LineSpiral",
  "stats-collaboration": "LaserFlow",
  "first-commit-medal": "PrismaticBurst",
  "share-card": "GridScan",
  "stats-achievements": "GhostFibers",
  "stats-first-commit": "PrismaticBurst",
  "stats-first-release": "LightTunnel",
  "stats-projects-started": "PixelBlast",
  "stats-language-count": "GradientASCII",
  "stats-languages": "NeonGlyphs",
  "stats-prs-merged": "FluxLines",
};

const CHAPTER_FALLBACKS = {
  opening: "HoloMosaic",
  achievements: "GhostFibers",
  season: "Lightfall",
  activity: "GradientASCII",
  languages: "NeonGlyphs",
  care: "Antigravity",
  projects: "PixelBlast",
  launches: "LightTunnel",
  milestone: "PrismaticBurst",
  crossing: "LaserFlow",
  base: "FluxLines",
  ending: "GridScan",
};

export default function WrappedSlideBackdrop({ chapter, slideId, ground, pop, flare, reduced, feature }) {
  const primary = pop || "#d9f875";
  const secondary = flare || "#a1a2f7";
  const base = ground || "#121212";
  const kind = SLIDE_BACKGROUNDS[slideId] || CHAPTER_FALLBACKS[chapter] || "HoloMosaic";

  return (
    <div className={styles.root} data-feature={feature} data-backdrop-chapter={chapter} data-backdrop-kind={kind} aria-hidden="true">
      {reduced ? (
        <div
          className={styles.reduced}
          style={{ "--backdrop-pop": primary, "--backdrop-flare": secondary }}
        />
      ) : (
        <div className={styles.layer}>
          {kind === "HoloMosaic" && (
            <HoloMosaic color={base} metalColor={primary} spectrum="full" tileSize={1} speed={0.42} intensity={0.95} glitter={0.6} grain={0.07} intro={false} />
          )}
          {kind === "GhostFibers" && (
            <GhostFibers glowColor={primary} lineColor={secondary} secondaryColor="#ffffff" speed={0.42} threads={52} volume={0.7} foldGlow={0.85} intro={false} />
          )}
          {kind === "FluxLines" && (
            <FluxLines colors={[primary, secondary, "#ffffff"]} speed={0.45} scale={1.5} glow={1.6} opacity={0.62} mouseInteraction={false} />
          )}
          {kind === "GradientASCII" && (
            <GradientASCII colors={[base, primary, secondary]} speed={0.65} density={0.75} glyphOpacity={0.78} gradientOpacity={0.85} />
          )}
          {kind === "NeonGlyphs" && (
            <NeonGlyphs colors={[primary, secondary, "#ffffff"]} speed={0.16} density={0.12} glow={0.65} opacity={0.58} intro={false} />
          )}
          {kind === "Lightfall" && (
            <Lightfall colors={[primary, secondary]} backgroundColor={base} speed={0.3} glow={0.85} density={0.55} opacity={0.75} />
          )}
          {kind === "Antigravity" && (
            <Antigravity colors={[primary, secondary, "#ffffff"]} count={900} waveSpeed={0.38} particleSize={0.85} autoAnimate />
          )}
          {kind === "LightTunnel" && (
            <LightTunnel cableColor={secondary} pulseColor={primary} tunnelColor={base} speed={0.12} pulseSpeed={1.8} cableCount={48} />
          )}
          {kind === "PixelBlast" && (
            <PixelBlast variant="square" pixelSize={4} color={primary} accentColor={secondary} patternScale={2} enableRipples={false} />
          )}
          {kind === "LineSpiral" && (
            <LineSpiral colors={[primary, secondary, "#ffffff"]} lines={4} layers={3} speed={0.45} glow={0.55} opacity={0.65} intro={false} mouseInteraction={false} />
          )}
          {kind === "LaserFlow" && (
            <LaserFlow color={primary} intensity={1.25} beamWidth={1.3} fog={0.22} speed={0.8} mouseInteraction={false} intro={false} />
          )}
          {kind === "PrismaticBurst" && (
            <PrismaticBurst colors={[primary, secondary, "#ffffff"]} intensity={1.5} speed={0.45} mouseInteraction={false} />
          )}
          {kind === "GridScan" && (
            <GridScan linesColor={secondary} scanColor={primary} cells={8} shading={0.65} />
          )}
        </div>
      )}
      <div className={styles.scrim} />
    </div>
  );
}
