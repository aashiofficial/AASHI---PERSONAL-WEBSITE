"use client";

import { useEffect, useSyncExternalStore } from "react";
import { audioController, type RadioState } from "@/lib/audio/AudioController";

/** Live radio state, shared by every component that asks for it. */
export function useAudio(): RadioState {
  useEffect(() => {
    audioController.init();
  }, []);

  return useSyncExternalStore(
    audioController.subscribe,
    audioController.getSnapshot,
    audioController.getServerSnapshot
  );
}
