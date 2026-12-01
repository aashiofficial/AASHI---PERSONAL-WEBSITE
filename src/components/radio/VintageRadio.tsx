"use client";

import { useEffect, useState, type CSSProperties } from "react";
import r from "@/styles/radio.module.css";
import { TRACKS } from "@/data/music";
import { useAudio } from "@/hooks/useAudio";
import { audioController } from "@/lib/audio/AudioController";

const PlayGlyph = () => (
  <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
    <path d="M4 2.2 11.4 7 4 11.8Z" fill="currentColor" />
  </svg>
);

const PauseGlyph = () => (
  <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
    <rect x="3.6" y="2.4" width="2.4" height="9.2" fill="currentColor" />
    <rect x="8" y="2.4" width="2.4" height="9.2" fill="currentColor" />
  </svg>
);

const SpeakerGlyph = ({ muted }: { muted: boolean }) => (
  <svg viewBox="0 0 18 14" width="15" height="13" aria-hidden="true">
    <path d="M2 5.1h3L9 2v10L5 8.9H2Z" fill="currentColor" />
    {muted ? (
      <path
        d="M11.6 5.1 15.9 9.4M15.9 5.1 11.6 9.4"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    ) : (
      <path
        d="M11.4 4.6a4.2 4.2 0 0 1 0 4.8M13.4 3a7 7 0 0 1 0 8"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
      />
    )}
  </svg>
);

/**
 * A small tabletop wireless that rides along the whole journey.
 * It is deliberately mounted beside the journey, never inside it, so
 * scrolling between scenes cannot remount or restart the audio.
 */
export default function VintageRadio() {
  const audio = useAudio();
  const [expanded, setExpanded] = useState(false);

  const track = TRACKS.find((item) => item.id === audio.trackId) ?? TRACKS[0];
  const stationIndex = Math.max(0, TRACKS.findIndex((item) => item.id === track.id));
  const active = audio.status === "playing" || audio.status === "loading";
  const touched = audio.status !== "idle";

  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  const status =
    audio.status === "unavailable"
      ? "Recording unavailable"
      : audio.status === "playing"
        ? "Now playing"
        : audio.status === "loading"
          ? "Tuning"
          : audio.status === "paused"
            ? "Paused"
            : "Standby";

  return (
    <div className={r.root} data-el="radio">
      <section
        className={`${r.panel} ${expanded ? "" : r.panelClosed}`.trim()}
        aria-label="Vintage radio"
        aria-hidden={!expanded}
        inert={!expanded}
      >
        <div className={r.header}>
          <p className={r.brand}>The Wireless · No. 03</p>
          <button
            type="button"
            className={r.collapse}
            onClick={() => setExpanded(false)}
            aria-label="Collapse the radio"
          >
            <span aria-hidden="true">&ndash;</span>
          </button>
        </div>

        <div className={r.display}>
          <span className={r.displayGlow} aria-hidden="true" />
          <p className={r.stationCode}>Station {track.station}</p>
          <p className={r.trackTitle}>{track.title}</p>
          <p className={r.trackArtist}>{track.artist}</p>
          <div
            className={r.scale}
            style={{ "--tune": stationIndex } as CSSProperties}
            aria-hidden="true"
          >
            <span className={r.needle} />
          </div>
          <p
            className={`${r.status} ${audio.status === "unavailable" ? r.statusAlert : ""}`.trim()}
            aria-live="polite"
          >
            {audio.message ?? status}
          </p>
        </div>

        <div className={r.speaker} aria-hidden="true">
          <span className={r.grille} />
        </div>

        <div className={r.stations} role="group" aria-label="Radio stations">
          {TRACKS.map((item) => {
            const selected = item.id === track.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`${r.station} ${selected ? r.stationActive : ""}`.trim()}
                aria-pressed={selected}
                onClick={() => audioController.selectTrack(item.id)}
                title={item.description}
              >
                <span className={r.stationNo}>{item.station}</span>
                <span className={r.stationText}>
                  <span className={r.stationTitle}>{item.title}</span>
                  <span className={r.stationArtist}>{item.artist}</span>
                </span>
                <span className={r.stationLed} aria-hidden="true" />
              </button>
            );
          })}
        </div>

        <div className={r.controls}>
          <button
            type="button"
            className={r.primary}
            onClick={() => audioController.toggle()}
            aria-label={active ? "Pause the music" : "Play the music"}
            aria-pressed={active}
          >
            {active ? <PauseGlyph /> : <PlayGlyph />}
          </button>

          <button
            type="button"
            className={r.iconButton}
            onClick={() => audioController.toggleMute()}
            aria-label={audio.muted ? "Unmute the site" : "Mute the site"}
            aria-pressed={audio.muted}
          >
            <SpeakerGlyph muted={audio.muted} />
          </button>

          <label className={r.volumeRow}>
            <span className={r.volumeLabel}>Volume</span>
            <input
              className={r.volume}
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(audio.volume * 100)}
              onChange={(event) =>
                audioController.setVolume(Number(event.target.value) / 100)
              }
              aria-label="Volume"
            />
          </label>

          <span
            className={`${r.powerLamp} ${active ? r.powerLampOn : ""}`.trim()}
            aria-hidden="true"
          />
        </div>
      </section>

      <div className={r.handleWrap}>
        <button
          type="button"
          className={r.handle}
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          aria-label={
            expanded
              ? "Collapse the vintage radio"
              : `Open the vintage radio — ${track.title} by ${track.artist}`
          }
        >
          <span className={r.handleCase}>
            <span className={r.handleGrille} aria-hidden="true" />
            <span className={r.handleDial} aria-hidden="true">
              <span className={r.handleLabel}>Radio</span>
              <span
                className={`${r.handleLed} ${active ? r.handleLedOn : ""}`.trim()}
              />
            </span>
          </span>
        </button>

        {touched ? (
          <button
            type="button"
            className={r.quickMute}
            onClick={() => audioController.toggleMute()}
            aria-label={audio.muted ? "Unmute the site" : "Mute the site"}
            aria-pressed={audio.muted}
          >
            <SpeakerGlyph muted={audio.muted} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
