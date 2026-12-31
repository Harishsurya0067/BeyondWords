"use client";

import { useCallback, useEffect, useState } from "react";
import { audioManager, type AudioSnapshot } from "@/lib/audio/AudioManager";
import type { MusicStage, SfxId } from "@/lib/audio/audioConfig";

export function useAudio() {
  const [snapshot, setSnapshot] = useState<AudioSnapshot>(() =>
    audioManager.getSnapshot()
  );

  useEffect(() => {
    const unsub = audioManager.subscribe(setSnapshot);
    return () => {
      unsub();
    };
  }, []);

  const unlock = useCallback(() => audioManager.unlock(), []);
  const setMusicStage = useCallback(
    (stage: MusicStage) => audioManager.setMusicStage(stage),
    []
  );
  const playSfx = useCallback((id: SfxId) => audioManager.playSfx(id), []);
  const toggleMute = useCallback(() => audioManager.toggleMute(), []);
  const toggleMusic = useCallback(() => audioManager.toggleMusic(), []);
  const setMusicVolume = useCallback(
    (v: number) => audioManager.setMusicVolume(v),
    []
  );
  const setSfxVolume = useCallback(
    (v: number) => audioManager.setSfxVolume(v),
    []
  );
  const toggleCursorSfx = useCallback(() => audioManager.toggleCursorSfx(), []);

  return {
    ...snapshot,
    unlock,
    setMusicStage,
    playSfx,
    toggleMute,
    toggleMusic,
    setMusicVolume,
    setSfxVolume,
    toggleCursorSfx,
  };
}
