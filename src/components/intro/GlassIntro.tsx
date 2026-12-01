"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import i from "@/styles/intro.module.css";
import { lockScroll } from "@/lib/smoothScroll";

const GARDEN_SRC = "/images/garden.webp";

/* Coverage grid: how much fog the visitor has actually wiped away. */
const COLS = 40;
const ROWS = 24;

const BRUSH_MOUSE = 92;
const BRUSH_TOUCH = 58;

const CONTINUE_AT = 0.45;
const AUTO_AT = 0.92;

/** Small deterministic PRNG so condensation looks the same every load. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type GlassIntroProps = {
  reduced: boolean;
  onDone: () => void;
};

/**
 * The fogged pane. The sharp garden sits underneath; a single canvas
 * holding a blurred copy of it is erased with soft radial stamps, so the
 * only work per pointer frame is a handful of alpha stamps — no React
 * re-render of the scene, no filter repaints.
 */
export default function GlassIntro({ reduced, onDone }: GlassIntroProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const doneRef = useRef(false);
  const doneCallback = useRef(onDone);
  doneCallback.current = onDone;

  const [progress, setProgress] = useState(0);
  const [painted, setPainted] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [touchDevice, setTouchDevice] = useState(false);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setLeaving(true);
    window.setTimeout(() => doneCallback.current(), 950);
  }, []);

  useEffect(() => {
    setTouchDevice(
      window.matchMedia("(hover: none), (pointer: coarse)").matches
    );
  }, []);

  /* Hold the page still behind the glass. */
  useEffect(() => {
    document.documentElement.classList.add("introLocked");
    lockScroll(true);
    return () => {
      document.documentElement.classList.remove("introLocked");
      lockScroll(false);
    };
  }, []);

  /* Keyboard: the pane is never a trap. */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === "Escape") {
        event.preventDefault();
        finish();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finish]);

  /* ---------- canvas fog + wipe ---------- */
  useEffect(() => {
    if (reduced) return;

    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grid = new Uint8Array(COLS * ROWS);
    let cleared = 0;
    let reported = 0;
    let last: { x: number; y: number } | null = null;
    let pressed = false;
    let queued: { x: number; y: number; radius: number } | null = null;
    let frame = 0;
    let resizeTimer = 0;
    let disposed = false;
    let photo: HTMLImageElement | null = null;
    let grain: CanvasPattern | null = null;

    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
    };

    const makeGrain = () => {
      const tile = document.createElement("canvas");
      tile.width = 160;
      tile.height = 160;
      const tileCtx = tile.getContext("2d");
      if (!tileCtx) return null;
      const data = tileCtx.createImageData(tile.width, tile.height);
      for (let p = 0; p < data.data.length; p += 4) {
        const value = 180 + Math.random() * 70;
        data.data[p] = value;
        data.data[p + 1] = value;
        data.data[p + 2] = value;
        data.data[p + 3] = 24;
      }
      tileCtx.putImageData(data, 0, 0);
      return ctx.createPattern(tile, "repeat");
    };

    const paintFog = () => {
      if (disposed || !photo || !photo.naturalWidth) return;

      const w = canvas.width;
      const h = canvas.height;
      if (!grain) grain = makeGrain();

      /* Blur without a blur filter: downscale hard, then upscale. */
      const soft = document.createElement("canvas");
      soft.width = Math.max(8, Math.round(w / 22));
      soft.height = Math.max(8, Math.round(h / 22));
      const softCtx = soft.getContext("2d");
      if (!softCtx) return;

      const cover = Math.max(
        soft.width / photo.naturalWidth,
        soft.height / photo.naturalHeight
      );
      const dw = photo.naturalWidth * cover;
      const dh = photo.naturalHeight * cover;
      softCtx.imageSmoothingEnabled = true;
      softCtx.imageSmoothingQuality = "high";
      softCtx.drawImage(
        photo,
        (soft.width - dw) / 2,
        (soft.height - dh) / 2,
        dw,
        dh
      );

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      try {
        ctx.filter = "blur(12px)";
      } catch {
        /* older engines: the downscale already softens it */
      }
      // Oversized by a hair so the blurred edge never exposes the sharp photo.
      ctx.drawImage(soft, -w * 0.02, -h * 0.02, w * 1.04, h * 1.04);
      ctx.filter = "none";

      /* Cold glass tint. */
      ctx.fillStyle = "rgba(222, 230, 226, 0.13)";
      ctx.fillRect(0, 0, w, h);

      /* Warm afternoon light from the upper left, stone shadow lower right. */
      const warm = ctx.createRadialGradient(
        w * 0.2,
        h * 0.08,
        0,
        w * 0.2,
        h * 0.08,
        Math.max(w, h) * 0.9
      );
      warm.addColorStop(0, "rgba(255, 242, 214, 0.34)");
      warm.addColorStop(0.42, "rgba(255, 228, 182, 0.12)");
      warm.addColorStop(1, "rgba(46, 62, 68, 0.14)");
      ctx.fillStyle = warm;
      ctx.fillRect(0, 0, w, h);

      /* Uneven condensation: broad soft patches of fog. */
      const rnd = seeded(20261130);
      const patches = 14;
      for (let n = 0; n < patches; n++) {
        const cx = rnd() * w;
        const cy = rnd() * h;
        const radius = (0.12 + rnd() * 0.34) * Math.max(w, h);
        const fog = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        fog.addColorStop(0, `rgba(248, 250, 246, ${0.07 + rnd() * 0.1})`);
        fog.addColorStop(0.6, "rgba(246, 248, 244, 0.045)");
        fog.addColorStop(1, "rgba(246, 248, 244, 0)");
        ctx.fillStyle = fog;
        ctx.fillRect(0, 0, w, h);
      }

      /* Droplets, with a dark rim under each bead. */
      const drops = Math.round((w * h) / 22000);
      for (let n = 0; n < drops; n++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const radius = (1.6 + rnd() * 6.5) * (w / Math.max(1, window.innerWidth));
        const bead = ctx.createRadialGradient(
          x - radius * 0.35,
          y - radius * 0.4,
          radius * 0.08,
          x,
          y,
          radius
        );
        bead.addColorStop(0, "rgba(255, 255, 255, 0.55)");
        bead.addColorStop(0.55, "rgba(255, 255, 255, 0.16)");
        bead.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = bead;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "rgba(58, 66, 64, 0.12)";
        ctx.lineWidth = Math.max(1, radius * 0.18);
        ctx.beginPath();
        ctx.arc(x, y + radius * 0.16, radius * 0.92, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }

      /* A few slow streaks where condensation has run. */
      ctx.strokeStyle = "rgba(255, 255, 255, 0.055)";
      ctx.lineWidth = Math.max(1, w / 1400);
      for (let n = 0; n < 26; n++) {
        const x = rnd() * w;
        const y = rnd() * h * 0.7;
        const length = (0.02 + rnd() * 0.12) * h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rnd() - 0.5) * 6, y + length);
        ctx.stroke();
      }

      /* Film grain keeps the glass from looking like a gradient. */
      if (grain) {
        ctx.fillStyle = grain;
        ctx.fillRect(0, 0, w, h);
      }

      /* Vignette: the room behind the pane is darker at its edges. */
      const vignette = ctx.createRadialGradient(
        w / 2,
        h / 2,
        Math.min(w, h) * 0.28,
        w / 2,
        h / 2,
        Math.max(w, h) * 0.8
      );
      vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
      vignette.addColorStop(1, "rgba(6, 4, 3, 0.46)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);
    };

    const mark = (x: number, y: number, radius: number) => {
      const cellW = window.innerWidth / COLS;
      const cellH = window.innerHeight / ROWS;
      const c0 = Math.max(0, Math.floor((x - radius) / cellW));
      const c1 = Math.min(COLS - 1, Math.floor((x + radius) / cellW));
      const r0 = Math.max(0, Math.floor((y - radius) / cellH));
      const r1 = Math.min(ROWS - 1, Math.floor((y + radius) / cellH));

      let added = 0;
      for (let row = r0; row <= r1; row++) {
        for (let col = c0; col <= c1; col++) {
          const index = row * COLS + col;
          if (grid[index]) continue;
          const dx = (col + 0.5) * cellW - x;
          const dy = (row + 0.5) * cellH - y;
          if (dx * dx + dy * dy <= radius * radius) {
            grid[index] = 1;
            added += 1;
          }
        }
      }

      if (!added) return;
      cleared += added;
      const fraction = cleared / grid.length;
      if (fraction - reported < 0.02) return;
      reported = fraction;
      setProgress(fraction);
      if (fraction >= AUTO_AT) finish();
    };

    const stamp = (x: number, y: number, radius: number) => {
      const scale = canvas.width / Math.max(1, window.innerWidth);
      const px = x * scale;
      const py = y * scale;
      const pr = radius * scale;

      const wash = ctx.createRadialGradient(px, py, pr * 0.12, px, py, pr);
      wash.addColorStop(0, "rgba(0, 0, 0, 1)");
      wash.addColorStop(0.42, "rgba(0, 0, 0, 0.95)");
      wash.addColorStop(0.72, "rgba(0, 0, 0, 0.5)");
      wash.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = wash;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();

      mark(x, y, radius);
    };

    const stroke = (x: number, y: number, radius: number) => {
      if (!last) {
        stamp(x, y, radius);
        last = { x, y };
        return;
      }
      const dx = x - last.x;
      const dy = y - last.y;
      const distance = Math.hypot(dx, dy);
      const step = Math.max(3, radius * 0.26);
      const count = Math.min(28, Math.max(1, Math.ceil(distance / step)));
      for (let n = 1; n <= count; n++) {
        stamp(last.x + (dx * n) / count, last.y + (dy * n) / count, radius);
      }
      last = { x, y };
    };

    const flush = () => {
      frame = 0;
      const next = queued;
      queued = null;
      if (next) stroke(next.x, next.y, next.radius);
    };

    const queue = (x: number, y: number, radius: number) => {
      queued = { x, y, radius };
      if (!frame) frame = requestAnimationFrame(flush);
    };

    const pointOf = (event: PointerEvent) => {
      const rect = wrap.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      pressed = true;
      last = null;
      try {
        wrap.setPointerCapture(event.pointerId);
      } catch {
        /* capture is a nicety, not a requirement */
      }
      const point = pointOf(event);
      queue(
        point.x,
        point.y,
        event.pointerType === "touch" ? BRUSH_TOUCH : BRUSH_MOUSE
      );
    };

    const onPointerMove = (event: PointerEvent) => {
      // Mouse reveals on hover; touch only while a finger is down.
      if (event.pointerType !== "mouse" && !pressed) return;
      const point = pointOf(event);
      queue(
        point.x,
        point.y,
        event.pointerType === "touch" ? BRUSH_TOUCH : BRUSH_MOUSE
      );
    };

    const onPointerUp = () => {
      pressed = false;
      last = null;
    };

    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (disposed) return;
        grid.fill(0);
        cleared = 0;
        reported = 0;
        setProgress(0);
        fit();
        paintFog();
      }, 220);
    };

    const start = () => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => {
        if (disposed) return;
        photo = image;
        fit();
        paintFog();
        setPainted(true);
      };
      image.src = GARDEN_SRC;
    };

    wrap.addEventListener("pointerdown", onPointerDown);
    wrap.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("resize", onResize);
    start();

    return () => {
      disposed = true;
      window.clearTimeout(resizeTimer);
      if (frame) cancelAnimationFrame(frame);
      wrap.removeEventListener("pointerdown", onPointerDown);
      wrap.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("resize", onResize);
    };
  }, [reduced, finish]);

  const canContinue = reduced || progress >= CONTINUE_AT;
  const copyOpacity = reduced ? 1 : Math.max(0, 1 - progress * 2.1);

  return (
    <div
      ref={wrapRef}
      className={`${i.wrap} ${leaving ? i.wrapLeaving : ""}`.trim()}
      role="region"
      aria-label="Blurred glass introduction"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={i.garden}
        src={GARDEN_SRC}
        alt=""
        aria-hidden="true"
        draggable={false}
      />

      {reduced ? null : (
        <>
          {/* Blurred stand-in until the fog canvas has drawn its first frame. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={`${i.fallback} ${painted ? i.fallbackGone : ""}`.trim()}
            src={GARDEN_SRC}
            alt=""
            aria-hidden="true"
            draggable={false}
          />
          <canvas ref={canvasRef} className={i.canvas} aria-hidden="true" />
        </>
      )}

      {reduced ? <div className={i.frost} aria-hidden="true" /> : null}

      <div className={i.copy}>
        <div className={i.copyText} style={{ opacity: copyOpacity }}>
          <p className={i.eyebrow}>A private archive</p>
          <h1 className={i.title}>
            A little world of ideas, waiting to be discovered.
          </h1>
          <p className={i.instruction}>
            {reduced
              ? "Select continue when you are ready to step inside"
              : touchDevice
                ? "Drag your finger to clear the glass"
                : "Move your cursor to clear the glass"}
          </p>

          {!reduced ? (
            <div className={i.meter} aria-hidden="true">
              <span
                className={i.meterFill}
                style={{ "--p": progress } as CSSProperties}
              />
            </div>
          ) : null}
        </div>

        <button
          type="button"
          className={`${i.continue} ${canContinue ? "" : i.continueHidden}`.trim()}
          onClick={finish}
          tabIndex={canContinue ? 0 : -1}
          aria-hidden={!canContinue}
        >
          Continue
        </button>
      </div>

      <button type="button" className={i.skip} onClick={finish}>
        Skip intro
      </button>

      <p className={i.srOnly} aria-live="polite">
        {progress >= CONTINUE_AT
          ? "The garden is revealed. Continue when you are ready."
          : ""}
      </p>
    </div>
  );
}
