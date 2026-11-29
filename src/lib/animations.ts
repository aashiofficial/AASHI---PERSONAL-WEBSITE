import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";

/* ============================================================
   Journey geometry
   ------------------------------------------------------------
   Garden:   1600x900 reference, glowing tree doorway at 33.2% / 49%
   Shaft:    1600x900 reference, the vortex sits at 50% / 64%
   Shelf:    1600x900 reference, three books across the middle
   ============================================================ */

export const GARDEN = { x: 0.332, y: 0.49, aspect: 1600 / 900 };
export const SHAFT = { x: 0.5, y: 0.64 };

/** Scene marks used by the progress rail and the caption. */
export const SCENE_MARKS = [
  { id: "garden", label: "The Garden", caption: "I · The Garden" },
  { id: "shaft", label: "The Descent", caption: "II · The Descent" },
  { id: "door", label: "The Door", caption: "III · The Chamber Door" },
  { id: "library", label: "The Library", caption: "IV · The Library" },
  { id: "shelf", label: "The Bookshelf", caption: "V · Projects & Creations" },
] as const;

export type Journey = {
  trigger: ScrollTrigger;
  kill: () => void;
};

export type JourneyOptions = {
  onProgress?: (progress: number) => void;
  onSceneChange?: (index: number) => void;
  onDoorZoneChange?: (inZone: boolean) => void;
  onDoorAutoOpen?: (open: boolean) => void;
  onShelfReady?: (ready: boolean) => void;
};

const isMobile = () => window.innerWidth <= 720;

export function buildJourney(
  stage: HTMLElement,
  /** The tall container the sticky stage travels through. */
  scroller: HTMLElement,
  options: JourneyOptions
): Journey | null {
  gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);
  // Mobile browsers resize the viewport when the URL bar slides away; without
  // this the whole timeline refreshes mid-scroll and the frame jumps.
  ScrollTrigger.config({ ignoreMobileResize: true });

  const el = (name: string) =>
    stage.querySelector<HTMLElement>(`[data-el="${name}"]`);
  const layer = (name: string) =>
    stage.querySelector<HTMLElement>(`[data-layer="${name}"]`);

  const garden = layer("garden");
  const gardenFrame = el("gardenFrame");
  const portal = el("portal");
  const intro = el("intro");
  const hint = el("hint");
  const shaft = layer("shaft");
  const shaftFrame = el("shaftFrame");
  const shaftShade = el("shaftShade");
  const door = layer("door");
  const doorFrame = el("doorFrame");
  const library = layer("library");
  const libraryFrame = el("libraryFrame");
  const shelf = layer("shelf");
  const shelfFrame = el("shelfFrame");
  const shelfBackdrop = el("shelfBackdrop");
  const blackout = el("blackout");
  const flash = el("flash");

  if (
    !garden ||
    !gardenFrame ||
    !portal ||
    !shaft ||
    !shaftFrame ||
    !door ||
    !doorFrame ||
    !library ||
    !libraryFrame ||
    !shelf ||
    !shelfFrame ||
    !blackout ||
    !flash
  ) {
    return null;
  }

  /** Garden framing: mobile shifts the composition right to keep the door visible. */
  const gardenMetrics = () => {
    const width = gardenFrame.offsetWidth;
    const height = gardenFrame.offsetHeight;
    const mobile = isMobile();
    const preX = mobile ? width * 0.13 : 0;
    return {
      preX,
      preY: 0,
      x: -preX + (0.5 - GARDEN.x) * width,
      y: (0.5 - GARDEN.y) * height,
      scale: mobile ? 3 : 3.6,
    };
  };

  /**
   * The door artwork is wider than a narrow window, so the frame is panned to
   * keep the doorway and the brass plaque together instead of cropping the
   * right-hand side away.
   */
  const doorPan = () => {
    const artWidth = doorFrame.offsetWidth;
    const viewportWidth = window.innerWidth;
    if (artWidth <= viewportWidth + 1) return 0;
    return Math.min(viewportWidth / 2 - 0.4 * artWidth, 0);
  };

  let sceneIndex = -1;
  let inDoorZone = false;
  let autoOpen = false;
  let shelfReady = false;
  let scrollTrigger: ScrollTrigger | undefined;

  const ctx = gsap.context(() => {
    const mobile = isMobile();
    const initial = gardenMetrics();

    gsap.set([shaft, door, library, shelf], { autoAlpha: 0 });
    gsap.set(gardenFrame, {
      transformOrigin: `${GARDEN.x * 100}% ${GARDEN.y * 100}%`,
      x: initial.preX,
      y: initial.preY,
    });
    gsap.set(shaftFrame, {
      transformOrigin: `${SHAFT.x * 100}% ${SHAFT.y * 100}%`,
    });
    gsap.set(portal, { autoAlpha: 0, scale: 0.45 });
    gsap.set(blackout, { autoAlpha: 0 });

    const timeline = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: scroller,
        start: 0,
        end: () => Math.max(1, scroller.offsetHeight - window.innerHeight),
        scrub: 0.75,
        invalidateOnRefresh: true,
        onRefresh: () => {
          gsap.set(doorFrame, { x: doorPan() });
        },
        onUpdate: (self) => {
          const progress = self.progress;
          options.onProgress?.(progress);

          const nextScene =
            progress < 0.41
              ? 0
              : progress < 0.68
                ? 1
                : progress < 0.82
                  ? 2
                  : progress < 0.955
                    ? 3
                    : 4;
          if (nextScene !== sceneIndex) {
            sceneIndex = nextScene;
            options.onSceneChange?.(nextScene);
          }

          const nextZone = progress > 0.695 && progress < 0.845;
          if (nextZone !== inDoorZone) {
            inDoorZone = nextZone;
            options.onDoorZoneChange?.(nextZone);
          }

          const nextAuto = progress > 0.775;
          if (nextAuto !== autoOpen) {
            autoOpen = nextAuto;
            options.onDoorAutoOpen?.(nextAuto);
          }

          const nextShelf = progress > 0.975;
          if (nextShelf !== shelfReady) {
            shelfReady = nextShelf;
            options.onShelfReady?.(nextShelf);
          }
        },
      },
    });

    scrollTrigger = timeline.scrollTrigger;

    /* ---------- I. The garden ---------- */
    if (hint) {
      timeline.to(hint, { autoAlpha: 0, duration: 4 }, 0.5);
    }
    if (intro) {
      timeline.to(
        intro,
        { autoAlpha: 0, y: -26, duration: 7, ease: "power1.out" },
        2.5
      );
    }

    // Camera approaches the tree without ever fully stopping, so the hand-off
    // into the light happens while the frame is still drifting forward.
    timeline.to(
      gardenFrame,
      {
        scale: () => gardenMetrics().scale,
        x: () => gardenMetrics().x,
        y: () => gardenMetrics().y,
        duration: 33,
        ease: "power1.in",
      },
      8
    );

    // Warm spill from the doorway, then the light swallows the frame.
    timeline.to(
      portal,
      { autoAlpha: 1, scale: 1, duration: 12, ease: "power2.in" },
      26
    );
    timeline.to(portal, { scale: 2.4, duration: 6, ease: "power2.in" }, 33);
    timeline.to(garden, { autoAlpha: 0, duration: 4, ease: "power1.inOut" }, 40);

    /* ---------- II. The descent ---------- */
    // The doorway's own light carries the hand-off: the frame blooms white while
    // the shaft surfaces underneath, so there is no black hole between shots.
    timeline.to(flash, { autoAlpha: 0.92, duration: 3, ease: "power2.in" }, 38.5);
    timeline.to(flash, { autoAlpha: 0, duration: 5.5, ease: "power2.out" }, 42);
    timeline.fromTo(
      shaft,
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: 7, ease: "power1.inOut" },
      40.5
    );

    // Fall into the shaft: scale into the vortex with a slow spiral. An ease-in
    // start is what makes the fall read as weight rather than a linear zoom.
    timeline.fromTo(
      shaftFrame,
      { scale: 1 },
      { scale: () => (mobile ? 2.2 : 2.7), duration: 23, ease: "power1.in" },
      43
    );
    timeline.fromTo(
      shaftFrame,
      { rotate: 0 },
      { rotate: mobile ? -4 : -7, duration: 23, ease: "sine.inOut" },
      43
    );
    timeline.to(shaftShade, { opacity: 1, duration: 23 }, 43);

    /* ---------- III. The chamber door ---------- */
    // A soft dip through black here: the shaft and the door are visually
    // unrelated shots, so a hard cross-dissolve reads as a double exposure.
    timeline.to(shaft, { autoAlpha: 0, duration: 7, ease: "power1.inOut" }, 64);
    // Never full black, and the dip is over before the door is fully lit: the
    // frame brightens in one direction only, so there is no brightness wobble.
    timeline.to(blackout, { autoAlpha: 0.6, duration: 4, ease: "power2.in" }, 65.5);
    timeline.to(blackout, { autoAlpha: 0, duration: 6, ease: "power2.out" }, 69.5);
    // The door starts surfacing while the shaft is still leaving, so the dip
    // between the two shots is a slow emergence rather than a black gap.
    timeline.fromTo(
      door,
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: 9, ease: "power1.inOut" },
      64.5
    );
    // A slow walk-up that keeps the whole composition — plaque included — in
    // shot, then one committed push once the leaves are open.
    gsap.set(doorFrame, {
      transformOrigin: "50.9% 52%",
      scale: 1,
      x: doorPan(),
    });
    timeline.to(
      doorFrame,
      { scale: () => (mobile ? 1.16 : 1.28), duration: 13.5, ease: "power1.in" },
      66.5
    );
    timeline.to(
      doorFrame,
      { scale: () => (mobile ? 1.72 : 2), duration: 9, ease: "power2.in" },
      80
    );
    // The camera keeps rising as the leaves swing, so the doorway grows past
    // the viewer instead of sliding flat into it.
    timeline.fromTo(
      doorFrame,
      { y: 0 },
      {
        y: () => -Math.min(window.innerHeight * 0.028, 34),
        duration: 22,
        ease: "power1.in",
      },
      66.5
    );


    /* ---------- IV. The library ---------- */
    // Passing through the doorway: warm light floods the frame, and the hall is
    // already there when the glare clears. No double exposure, no hard cut.
    timeline.to(flash, { autoAlpha: 0.85, duration: 3, ease: "power2.in" }, 82.5);
    // The door clears first, while the glare is at its brightest, so the two
    // shots never sit half-transparent on top of each other.
    timeline.to(door, { autoAlpha: 0, duration: 3.5, ease: "power2.in" }, 84);
    timeline.fromTo(
      library,
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: 3.5, ease: "power2.out" },
      86.5
    );
    timeline.fromTo(
      libraryFrame,
      { scale: 1.18, y: 26 },
      { scale: 1, y: 0, duration: 5.5, ease: "power2.out" },
      86.5
    );
    timeline.to(flash, { autoAlpha: 0, duration: 4.5, ease: "power2.out" }, 87);

    // ...and the walk continues, straight into the shelving at the heart of the
    // hall. Everything below happens inside that one continuous push.
    gsap.set(libraryFrame, { transformOrigin: "50% 46%" });
    timeline.to(
      libraryFrame,
      { scale: () => (mobile ? 1.72 : 1.95), duration: 9, ease: "power1.in" },
      91.5
    );
    timeline.to(
      libraryFrame,
      { y: () => -Math.min(window.innerHeight * 0.03, 38), duration: 9, ease: "power1.in" },
      91.5
    );

    /* ---------- V. The bookshelf ---------- */
    // The shelf is not a new shot: it arrives inside the same forward motion,
    // already close, and settles as the camera comes to rest in front of it.
    timeline.fromTo(
      shelf,
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: 2.2, ease: "power2.out" },
      95.4
    );
    // Short, decisive dissolve: the two rooms are framed differently, so a long
    // cross-fade would read as a double exposure.
    timeline.to(library, { autoAlpha: 0, duration: 2.2, ease: "power2.in" }, 95.4);
    gsap.set(shelfFrame, { transformOrigin: "50% 50%" });
    // Scale only: animating a blur filter on a full-screen image forces a
    // repaint of the whole layer on every frame of the scrub.
    timeline.fromTo(
      shelfFrame,
      { scale: 1.14, y: 14 },
      { scale: 1, y: 0, duration: 4.1, ease: "power2.out" },
      95.4
    );
    // The blurred room behind drifts in more slowly than the shelf itself, so
    // the two layers separate in depth while the camera is still moving.
    if (shelfBackdrop) {
      timeline.fromTo(
        shelfBackdrop,
        { scale: 1.26 },
        { scale: 1, duration: 4.1, ease: "power2.out" },
        95.4
      );
    }
  }, stage);

  if (!scrollTrigger) {
    ctx.revert();
    return null;
  }

  return { trigger: scrollTrigger, kill: () => ctx.revert() };
}
