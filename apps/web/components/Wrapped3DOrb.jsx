"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export default function Wrapped3DOrb({
  variant = "relics",
  accent = "#d9f875",
  secondary = "#ff785c",
  reduced = false,
  className = "",
}) {
  const hostRef = useRef(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      return undefined;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    camera.position.set(0, 0, 5.4);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.appendChild(renderer.domElement);

    const group = new THREE.Group();
    scene.add(group);

    const keyLight = new THREE.DirectionalLight(accent, 4.5);
    keyLight.position.set(3.5, 4, 4);
    const rimLight = new THREE.DirectionalLight(secondary, 3.8);
    rimLight.position.set(-4, -2.5, 2.5);
    const fillLight = new THREE.PointLight("#a1a2f7", 7.5, 16);
    fillLight.position.set(0, 2.6, 3.2);
    const ambient = new THREE.AmbientLight("#ffffff", 1.1);
    scene.add(keyLight, rimLight, fillLight, ambient);

    const disposables = [];
    const chromeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#6b6e88"),
      emissive: new THREE.Color(accent),
      emissiveIntensity: 0.34,
      metalness: 0.55,
      roughness: 0.16,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      iridescence: 1,
      iridescenceIOR: 1.5,
      iridescenceThicknessRange: [200, 700],
    });
    const wireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accent),
      wireframe: true,
      transparent: true,
      opacity: 0.52,
    });
    const glowMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(secondary),
      emissive: new THREE.Color(secondary),
      emissiveIntensity: 0.4,
      metalness: 0.45,
      roughness: 0.18,
      iridescence: 1,
      clearcoat: 1,
    });
    disposables.push(chromeMat, wireMat, glowMat);

    if (variant === "globe") {
      const coreGeo = new THREE.IcosahedronGeometry(1.18, 3);
      const wireGeo = new THREE.IcosahedronGeometry(1.24, 2);
      const ringGeo = new THREE.TorusGeometry(1.56, 0.055, 18, 72);
      disposables.push(coreGeo, wireGeo, ringGeo);

      const core = new THREE.Mesh(coreGeo, chromeMat);
      const cage = new THREE.Mesh(wireGeo, wireMat);
      const ring = new THREE.Mesh(ringGeo, glowMat);
      ring.rotation.x = Math.PI * 0.36;
      ring.rotation.y = Math.PI * 0.14;
      group.add(core, cage, ring);
    } else {
      const knotGeo = new THREE.TorusKnotGeometry(0.86, 0.24, 140, 24);
      const gemGeo = new THREE.OctahedronGeometry(0.42, 0);
      const orbGeo = new THREE.SphereGeometry(0.26, 24, 24);
      disposables.push(knotGeo, gemGeo, orbGeo);

      const knot = new THREE.Mesh(knotGeo, chromeMat);
      const gem = new THREE.Mesh(gemGeo, glowMat);
      gem.position.set(1.38, 0.86, -0.35);
      const orb = new THREE.Mesh(orbGeo, chromeMat);
      orb.position.set(-1.32, -0.92, 0.3);
      group.add(knot, gem, orb);
    }

    let raf = 0;
    let pointerX = 0;
    let pointerY = 0;
    const clock = new THREE.Clock();

    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };

    const onPointerMove = (event) => {
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 0.7;
      pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 0.55;
    };

    const draw = () => {
      const t = reduced ? 0.5 : clock.getElapsedTime();
      group.rotation.y = t * 0.38 + pointerX * 0.65;
      group.rotation.x = Math.sin(t * 0.55) * 0.22 + pointerY * 0.5;
      group.position.y = reduced ? 0 : Math.sin(t * 1.1) * 0.08;
      renderer.render(scene, camera);
      if (!reduced) raf = window.requestAnimationFrame(draw);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    if (!reduced) window.addEventListener("pointermove", onPointerMove, { passive: true });
    draw();

    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      for (const item of disposables) item.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [variant, accent, secondary, reduced]);

  return <div ref={hostRef} className={className} aria-hidden="true" />;
}
