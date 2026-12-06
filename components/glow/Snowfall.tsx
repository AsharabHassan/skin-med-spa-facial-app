"use client";

import { useEffect, useRef } from "react";

// Gentle snowfall over the top of the app. Purely decorative: it never takes
// clicks, fades out towards the bottom so the plan and booking bar stay clear,
// and is switched off for people who ask their device for reduced motion.

type Flake = { x: number; y: number; r: number; vy: number; sway: number; phase: number; a: number };

export default function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0, h = 0, raf = 0, last = performance.now();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let flakes: Flake[] = [];

    const make = (anyY: boolean): Flake => {
      const r = 1.8 + Math.random() * 3.2;
      return {
        x: Math.random() * w,
        y: anyY ? Math.random() * h * 0.7 : -10,
        r,
        vy: 14 + r * 9 + Math.random() * 10,
        sway: 8 + Math.random() * 18,
        phase: Math.random() * Math.PI * 2,
        a: 0.55 + Math.random() * 0.45,
      };
    };

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(70, (w * h) / 9000));
      flakes = Array.from({ length: count }, () => make(true));
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.phase += dt * 0.9;
        const x = f.x + Math.sin(f.phase) * f.sway;
        // Full strength in the top third, gone by 75% of the screen height.
        const fade = Math.max(0, Math.min(1, (0.75 - f.y / h) / 0.4));
        if (f.y > h * 0.78) Object.assign(f, make(false));
        if (fade <= 0) continue;
        const g = ctx.createRadialGradient(x, f.y, 0, x, f.y, f.r);
        g.addColorStop(0, `rgba(255,255,255,${f.a * fade})`);
        g.addColorStop(0.5, `rgba(240,244,250,${f.a * fade})`);
        g.addColorStop(1, `rgba(140,158,184,${0.7 * f.a * fade})`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(draw);
      }
    };

    resize();
    raf = requestAnimationFrame(draw);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 h-full w-full print:hidden"
    />
  );
}
