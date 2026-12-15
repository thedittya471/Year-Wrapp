"use client";

import { useEffect, useRef } from "react";
import { BrandMark } from "./Brand.jsx";
import LatticeLoader from "./reactbits/LatticeLoader.jsx";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

export default function PendingScreen({ title, detail, onCancel }) {
  const heading = useRef(null);
  const screen = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);
  useGSAP(() => {
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from(".loading-content", { y: 14, opacity: 0, duration: 0.34, ease: "power2.out" });
    });
    return () => media.revert();
  }, { scope: screen });

  return (
    <main ref={screen} className="loading-screen" aria-labelledby="loading-heading">
      <div className="loading-content">
        <span className="loading-lattice" aria-hidden="true">
          <LatticeLoader label="" pattern="ripple" color="#d9f875" showTimer={false} cellSize={9} gap={5} elapsed={0} />
        </span>
        <h1 ref={heading} id="loading-heading" tabIndex={-1}>{title}</h1>
        {detail && <p role="status">{detail}</p>}
      </div>
      {onCancel && <button type="button" className="loading-cancel" onClick={onCancel}>Cancel</button>}
      <p className="loading-brand"><BrandMark alt="" /> by DevClub</p>
    </main>
  );
}
