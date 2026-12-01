"use client";

import {
  DEFAULT_TRACK_ID,
  MUSIC_DEFAULT_VOLUME,
  MUSIC_STORAGE_KEY,
  TRACKS,
  getTrack,
  type MusicTrack,
} from "@/data/music";

/**
 * ============================================================
 * AudioController
 * ------------------------------------------------------------
 * One module-level singleton owning exactly one <audio> element,
 * so a new station can never overlap the old one, and music keeps
 * playing while the scroll journey re-renders around it.
 *
 * Music lives here only. Future environmental sounds (garden,
 * water, door, page turns) should get their own controller so the
 * visitor's soundtrack is never hijacked by a scene.
 * ============================================================
 */

export type PlaybackStatus =
  | "idle"
  | "loading"
  | "playing"
  | "paused"
  | "unavailable";

export type RadioState = {
  trackId: string;
  status: PlaybackStatus;
  /** 0–1, remembered independently of mute. */
  volume: number;
  muted: boolean;
  /** Friendly explanation when a recording is missing. */
  message: string | null;
};

export const UNAVAILABLE_MESSAGE =
  "This recording isn't in the archive yet.";

const SERVER_STATE: RadioState = {
  trackId: DEFAULT_TRACK_ID,
  status: "idle",
  volume: MUSIC_DEFAULT_VOLUME,
  muted: false,
  message: null,
};

let state: RadioState = SERVER_STATE;
const listeners = new Set<() => void>();

let element: HTMLAudioElement | null = null;
let initialised = false;
let fadeFrame: number | null = null;
let switchToken = 0;

function emit() {
  listeners.forEach((listener) => listener());
}

function patch(next: Partial<RadioState>) {
  state = { ...state, ...next };
  emit();
}

function clampVolume(value: number) {
  if (!Number.isFinite(value)) return MUSIC_DEFAULT_VOLUME;
  return Math.min(1, Math.max(0, value));
}

function currentTrack(): MusicTrack {
  return getTrack(state.trackId) ?? TRACKS[0];
}

function persist() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      MUSIC_STORAGE_KEY,
      JSON.stringify({
        trackId: state.trackId,
        volume: state.volume,
        muted: state.muted,
      })
    );
  } catch {
    /* storage blocked (private mode) — the radio still works */
  }
}

function applyOutput() {
  if (!element) return;
  element.muted = state.muted;
  element.volume = state.volume;
}

function ensureElement(): HTMLAudioElement {
  if (element) return element;

  const audio = new Audio();
  audio.preload = "none"; // never fetch a recording until it is asked for
  audio.volume = state.volume;
  audio.muted = state.muted;

  audio.addEventListener("playing", () => patch({ status: "playing", message: null }));
  audio.addEventListener("pause", () => {
    if (state.status === "playing" || state.status === "loading") {
      patch({ status: "paused" });
    }
  });
  audio.addEventListener("waiting", () => {
    if (state.status === "playing") patch({ status: "loading" });
  });
  audio.addEventListener("ended", () => patch({ status: "paused" }));
  audio.addEventListener("error", () => {
    if (!audio.getAttribute("src")) return;
    patch({ status: "unavailable", message: UNAVAILABLE_MESSAGE });
  });

  element = audio;
  return audio;
}

/** Short volume ramp — used as a gentle hand-off between stations. */
function fadeTo(target: number, duration: number, done?: () => void) {
  if (!element) {
    done?.();
    return;
  }
  if (fadeFrame !== null) cancelAnimationFrame(fadeFrame);

  const audio = element;
  const from = audio.volume;
  const started = performance.now();

  const step = (now: number) => {
    const t = Math.min(1, (now - started) / duration);
    audio.volume = from + (target - from) * t;
    if (t < 1) {
      fadeFrame = requestAnimationFrame(step);
    } else {
      fadeFrame = null;
      done?.();
    }
  };

  fadeFrame = requestAnimationFrame(step);
}

function loadTrackSource(track: MusicTrack) {
  const audio = ensureElement();
  audio.src = track.audioSrc;
  audio.load();
}

async function play() {
  const track = currentTrack();
  const audio = ensureElement();

  if (audio.getAttribute("src") !== track.audioSrc) {
    audio.src = track.audioSrc;
  }

  applyOutput();
  patch({ status: "loading", message: null });

  try {
    await audio.play();
  } catch (error) {
    const name = error instanceof DOMException ? error.name : "";
    if (name === "NotAllowedError") {
      patch({ status: "paused", message: "Press play to begin." });
    } else {
      patch({ status: "unavailable", message: UNAVAILABLE_MESSAGE });
    }
  }
}

function pause() {
  element?.pause();
  patch({ status: "paused" });
}

function toggle() {
  if (state.status === "playing" || state.status === "loading") {
    pause();
  } else {
    void play();
  }
}

function selectTrack(id: string) {
  const next = getTrack(id);
  if (!next) return;
  if (id === state.trackId && state.status !== "unavailable") return;

  const wasAudible = state.status === "playing" || state.status === "loading";
  const audio = ensureElement();
  const token = ++switchToken;

  patch({
    trackId: id,
    message: null,
    status: wasAudible ? "loading" : "paused",
  });
  persist();

  if (!wasAudible) {
    // Paused or idle: load the new station but never start it on its own.
    audio.pause();
    loadTrackSource(next);
    return;
  }

  // Playing: duck the old station, swap, then bring the new one up.
  fadeTo(0, 240, () => {
    if (token !== switchToken) return;
    audio.pause();
    loadTrackSource(next);
    void play();
  });
}

function setVolume(value: number) {
  const volume = clampVolume(value);
  patch({ volume, muted: volume > 0 ? false : state.muted });
  applyOutput();
  persist();
}

function toggleMute() {
  patch({ muted: !state.muted });
  applyOutput();
  persist();
}

function init() {
  if (initialised || typeof window === "undefined") return;
  initialised = true;

  try {
    const raw = window.localStorage.getItem(MUSIC_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as Partial<RadioState>;
    patch({
      trackId:
        typeof saved.trackId === "string" && getTrack(saved.trackId)
          ? saved.trackId
          : state.trackId,
      volume:
        typeof saved.volume === "number" ? clampVolume(saved.volume) : state.volume,
      muted: typeof saved.muted === "boolean" ? saved.muted : state.muted,
    });
  } catch {
    /* ignore malformed or blocked storage */
  }
}

export const audioController = {
  init,
  play,
  pause,
  toggle,
  selectTrack,
  setVolume,
  toggleMute,
  /** One action silences the whole site. */
  muteAll() {
    if (state.muted) return;
    toggleMute();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot() {
    return state;
  },
  getServerSnapshot() {
    return SERVER_STATE;
  },
};
