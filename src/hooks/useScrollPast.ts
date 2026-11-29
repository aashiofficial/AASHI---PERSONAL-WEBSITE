"use client";

import { useEffect, useState } from "react";

/**
 * True once the page has scrolled past a fraction of its scrollable height.
 *
 * The chrome only needs a yes/no answer, so this deliberately stores a boolean
 * instead of the raw progress: a per-frame number would re-render every scene
 * layer on every frame of the scrub and cost the animation its smoothness.
 */
export function useScrollPast(threshold = 0.008) {
  const [past, setPast] = useState(false);

  useEffect(() => {
    let frame = 0;

    const read = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? window.scrollY / max : 0;
      setPast(progress > threshold);
    };

    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(read);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [threshold]);

  return past;
}
