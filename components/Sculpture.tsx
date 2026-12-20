"use client";
import { useEffect, useRef, useState } from "react";

export function Sculpture() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const toggle = useRef<() => void>(() => {});
  useEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext("2d");
    if (!canvas || !c) return;
    const quiet = matchMedia("(prefers-reduced-motion: reduce)");
    let x = 0,
      y = 0,
      tx = 0,
      ty = 0,
      id = 0,
      stopped = false,
      visible = false,
      phase = 0,
      last = 0;
    const { sin, cos, PI } = Math;
    function draw(now: number) {
      if (!canvas || !c) return;
      if (!quiet.matches && visible && !stopped)
        id = requestAnimationFrame(draw);
      if (now - last < 32 && now > 0) return;
      last = now;
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      const a = 0.38 + x + 0.14 * sin(phase),
        b = -0.32 + y + 0.13 * cos(phase);
      const n = canvas.width;
      c.setTransform(n / 7, 0, 0, n / 7, n * 0.5, n * 0.5);
      c.clearRect(-4, -4, 8, 8);
      const rings: number[][][] = [];
      for (let i = 0; i < 280; i++) {
        const t = (i * PI) / 140,
          u = 2 * t + 0.35,
          v = 3 * t + phase * 0.32;
        const r = 1.68 + 0.77 * cos(v),
          z = 0.93 * sin(v);
        const points = [];
        for (let j = 0; j < 80; j++) {
          const h = (j * PI) / 40 + t * 2 + phase;
          const radius = r + 0.66 * cos(h),
            X = radius * cos(u),
            Y = radius * sin(u),
            Z = z + 0.66 * sin(h);
          const d = Y * cos(a) - Z * sin(a),
            e = Y * sin(a) + Z * cos(a);
          points.push([X * cos(b) + e * sin(b), d, e * cos(b) - X * sin(b)]);
        }
        rings.push(points);
      }
      const strips = rings.map((p, i) => ({
        p,
        q: rings[(i + 1) % rings.length],
        depth: p[0][2] + p[40][2],
        i,
      }));
      for (const { p, q, depth, i } of strips.sort(
        (l, r) => l.depth - r.depth,
      )) {
        const hue =
          216 + 29 * sin((i * PI) / 70 + phase) + 12 * cos((i * PI) / 140);
        const light = 54 + depth * 6 + 10 * cos((i * PI) / 35);
        c.beginPath();
        for (const [xx, yy] of p) c.lineTo(xx, yy);
        c.closePath();
        c.fillStyle = "rgba(6,12,31,.055)";
        c.fill();
        c.strokeStyle = `hsla(${hue},100%,${light}%,.76)`;
        c.lineWidth = 0.009;
        c.stroke();
        c.beginPath();
        for (let j = 0; j < 80; j += 4) {
          c.moveTo(p[j][0], p[j][1]);
          c.lineTo(q[j][0], q[j][1]);
        }
        c.strokeStyle = "rgba(190,230,255,.35)";
        c.lineWidth = 0.006;
        c.stroke();
      }
      phase += 0.012;
    }
    function restart() {
      cancelAnimationFrame(id);
      draw(0);
    }
    toggle.current = () => {
      stopped = !stopped;
      setPaused(stopped);
      if (stopped) cancelAnimationFrame(id);
      else restart();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!stopped) restart();
    });
    observer.observe(canvas);
    function move(e: PointerEvent) {
      if (quiet.matches || !canvas) return;
      const rect = canvas.getBoundingClientRect();
      tx = (e.clientY - rect.top) / rect.height - 0.5;
      ty = (e.clientX - rect.left) / rect.width - 0.5;
    }
    function reset() {
      tx = ty = 0;
    }
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", reset);
    quiet.addEventListener("change", restart);
    return () => {
      cancelAnimationFrame(id);
      observer.disconnect();
      quiet.removeEventListener("change", restart);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", reset);
    };
  }, []);
  return (
    <>
      <canvas ref={ref} width="1050" height="1050" />
      <button
        className="motion"
        type="button"
        onClick={() => toggle.current()}
        aria-label={paused ? "Play animation" : "Pause animation"}
      >
        {paused ? "▶" : "Ⅱ"}
      </button>
    </>
  );
}
