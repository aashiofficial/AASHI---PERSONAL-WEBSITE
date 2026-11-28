import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

/**
 * One inertial scroller for the whole journey.
 *
 * Lenis interpolates the native scroll position, so ScrollTrigger, the
 * progress rail and every `window.scrollY` reader keep working untouched —
 * the page just arrives a little later and more softly than the wheel did.
 */

let lenis: Lenis | null = null;
let ticker: ((time: number) => void) | null = null;

export function startSmoothScroll() {
  if (lenis) return lenis;

  lenis = new Lenis({
    duration: 1.05,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    wheelMultiplier: 0.92,
    touchMultiplier: 1.35,
    smoothWheel: true,
    autoRaf: false,
  });

  lenis.on("scroll", ScrollTrigger.update);

  ticker = (time: number) => lenis?.raf(time * 1000);
  gsap.ticker.add(ticker);
  gsap.ticker.lagSmoothing(0);

  return lenis;
}

export function stopSmoothScroll() {
  if (ticker) gsap.ticker.remove(ticker);
  ticker = null;
  lenis?.destroy();
  lenis = null;
}

/** True while the inertial scroller owns the page. */
export function hasSmoothScroll() {
  return lenis !== null;
}

/** Jump to a document position, honouring the inertial scroller when present. */
export function scrollToY(y: number, duration = 1.6) {
  if (lenis) {
    lenis.scrollTo(y, { duration, force: true });
    return;
  }

  gsap.to(window, { scrollTo: { y }, duration, ease: "power2.inOut" });
}

/** Freeze/unfreeze the page behind the project overlay. */
export function lockScroll(locked: boolean) {
  if (!lenis) return;
  if (locked) lenis.stop();
  else lenis.start();
}
