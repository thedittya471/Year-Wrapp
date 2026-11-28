"use client";

import { useEffect, useRef } from "react";

export default function ExpeditionTerrain({ reduced = false }) {
  const host = useRef(null);

  useEffect(() => {
    const element = host.current;
    if (!element || reduced) return;
    const canvas = document.createElement("canvas");
    let context;
    try { context = canvas.getContext("webgl2", { alpha: true, antialias: true }); } catch { return; }
    if (!context) return;

    let disposed = false;
    let cleanup;
    import("three").then((THREE) => {
      if (disposed) {
        context.getExtension("WEBGL_lose_context")?.loseContext();
        return;
      }
      const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      element.append(canvas);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(32, 1, .1, 40);
      camera.position.set(0, 0, 8);
      const compass = new THREE.Group();
      scene.add(compass);

      const core = new THREE.IcosahedronGeometry(1.27, 1);
      const edges = new THREE.WireframeGeometry(core);
      const lines = new THREE.LineBasicMaterial({ color: 0xd7fb82, transparent: true, opacity: .48 });
      const surface = new THREE.MeshBasicMaterial({ color: 0x15372b, wireframe: false, transparent: true, opacity: .6 });
      compass.add(new THREE.Mesh(core, surface), new THREE.LineSegments(edges, lines));

      const orbit = new THREE.TorusGeometry(1.64, .009, 5, 96);
      const orbitMaterial = new THREE.MeshBasicMaterial({ color: 0xf4a265 });
      const rings = new THREE.Group();
      for (const [x, y] of [[.7, .3], [2.1, -.45]]) {
        const ring = new THREE.Mesh(orbit, orbitMaterial);
        ring.rotation.set(x, y, 0);
        rings.add(ring);
      }
      scene.add(rings);
      compass.rotation.set(.32, -.4, .16);
      const resize = () => {
        const width = element.clientWidth;
        const height = element.clientHeight;
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
      };
      const observer = new ResizeObserver(resize);
      observer.observe(element);
      resize();

      // A finite reveal leaves a stable card and stops drawing when it has settled.
      const started = performance.now();
      renderer.setAnimationLoop((time) => {
        const progress = Math.min((time - started) / 2400, 1);
        if (progress < 0) return;
        compass.rotation.y = -.4 + (1 - (1 - progress) ** 3) * .72;
        rings.rotation.z = progress * .3;
        renderer.render(scene, camera);
        if (progress >= 1) renderer.setAnimationLoop(null);
      });
      cleanup = () => {
        observer.disconnect();
        renderer.setAnimationLoop(null);
        core.dispose();
        edges.dispose();
        lines.dispose();
        surface.dispose();
        orbit.dispose();
        orbitMaterial.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.remove();
      };
    }).catch(() => {
      context.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    });
    return () => { disposed = true; cleanup?.(); };
  }, [reduced]);

  return <div ref={host} className="expedition-terrain" aria-hidden="true" />;
}
