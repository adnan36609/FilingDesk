"use client";

import { useEffect, useRef } from "react";

/**
 * Subtle pointer-tracking ambient light wash for the landing page.
 * A large, very faint radial gradient eases toward the cursor with
 * spring-like lag (lerp in rAF). Rendered fixed behind content
 * (page wraps content in `relative z-10`); pointer-events disabled.
 *
 * Respects prefers-reduced-motion: when reduced motion is preferred the
 * aura stays hidden (no gradient is painted) and no loop runs.
 */
export function PointerAura() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    let targetX = -600;
    let targetY = -600;
    let x = -600;
    let y = -600;

    const onPointerMove = (event: PointerEvent) => {
      targetX = event.clientX;
      targetY = event.clientY;
    };

    const tick = () => {
      x += (targetX - x) * 0.11;
      y += (targetY - y) * 0.11;
      el.style.background = `radial-gradient(680px circle at ${x}px ${y}px, var(--aura-color), transparent 65%), radial-gradient(420px circle at ${x}px ${y}px, var(--aura-secondary-color), transparent 70%)`;
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    raf = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-aura pointer-events-none fixed inset-0 z-0 overflow-hidden"
    />
  );
}
