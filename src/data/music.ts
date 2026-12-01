/**
 * ============================================================
 * The radio dial — one place to change every station
 * ------------------------------------------------------------
 * Drop the licensed recording in `public/audio/` using the file
 * name in `audioSrc` and the station starts playing; nothing else
 * needs to change.
 *
 * These are PLACEHOLDERS. No audio ships with the site: the paths
 * below point at files the owner has to supply with playback rights.
 * ============================================================
 */

export type MusicTrack = {
  /** Stable key, also used for the saved station preference. */
  id: string;
  /** Two-digit dial label shown on the tuning scale. */
  station: string;
  title: string;
  artist: string;
  /** Public path, relative to the site root. */
  audioSrc: string;
  /** Optional square artwork for the dial window. */
  coverArt?: string;
  /** Short mood note shown under the title. */
  description: string;
};

export const MUSIC_STORAGE_KEY = "aashi.radio.v1";

/** A comfortable default: audible, never startling. */
export const MUSIC_DEFAULT_VOLUME = 0.55;

export const TRACKS: MusicTrack[] = [
  {
    id: "merry-go-round-of-life",
    station: "01",
    title: "Merry-Go-Round of Life",
    artist: "Joe Hisaishi",
    audioSrc: "/audio/merry-go-round-of-life.mp3",
    description: "Whimsical, magical, orchestral.",
  },
  {
    id: "kiss-the-rain",
    station: "02",
    title: "Kiss the Rain",
    artist: "Yiruma",
    audioSrc: "/audio/kiss-the-rain.mp3",
    description: "Gentle, dreamy piano.",
  },
  {
    id: "edge-of-the-earth",
    station: "03",
    title: "Edge of the Earth",
    artist: "The Beaches",
    audioSrc: "/audio/edge-of-the-earth.mp3",
    description: "Indie rock, atmospheric and personal.",
  },
];

export const DEFAULT_TRACK_ID = TRACKS[0].id;

export function getTrack(id: string): MusicTrack | undefined {
  return TRACKS.find((track) => track.id === id);
}
