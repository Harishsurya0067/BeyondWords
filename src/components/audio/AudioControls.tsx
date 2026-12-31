"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Volume2,
  VolumeX,
  Play,
  Pause,
  SlidersHorizontal,
  MousePointerClick,
  Music2,
  Sparkles,
} from "lucide-react";
import { useAudio } from "@/hooks/useAudio";

export function AudioControls() {
  const {
    unlocked,
    muted,
    musicPaused,
    musicVolume,
    sfxVolume,
    cursorSfxEnabled,
    currentTrackLabel,
    unlock,
    playSfx,
    toggleMute,
    toggleMusic,
    setMusicVolume,
    setSfxVolume,
    toggleCursorSfx,
  } = useAudio();

  const [expanded, setExpanded] = useState(false);

  const handleEnableSound = async () => {
    await unlock();
    void playSfx("floating_words");
  };

  return (
    <>
      {/* Subtle non-intrusive Enable Sound prompt if browser hasn't unlocked audio yet */}
      <AnimatePresence>
        {!unlocked && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10, scale: 0.94 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            onClick={handleEnableSound}
            className="fixed top-4 right-4 sm:top-6 sm:right-7 z-40 inline-flex items-center gap-2 rounded-full sky-glass px-3.5 py-2 text-xs font-semibold text-[#1a1220] hover:scale-[1.03] active:scale-[0.98] transition cursor-pointer shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#ff4f97]" aria-hidden="true" />
            <span>Tap to Enable Sound</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Minimal Floating Top-Right Audio Control Pill & Expandable Panel */}
      {unlocked && (
        <div className="fixed top-4 right-4 sm:top-6 sm:right-7 z-40 flex flex-col items-end gap-2">
          <div className="sky-glass inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[#0b0e14]">
            <button
              type="button"
              onMouseEnter={() => void playSfx("button_hover")}
              onClick={() => {
                void playSfx("button_hover");
                toggleMusic();
              }}
              aria-label={musicPaused ? "Play background music" : "Pause background music"}
              title={musicPaused ? "Play music" : "Pause music"}
              className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#0b0e14]/8 transition cursor-pointer"
            >
              {musicPaused ? (
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Pause className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onMouseEnter={() => void playSfx("button_hover")}
              onClick={() => {
                toggleMute();
              }}
              aria-label={muted ? "Unmute audio" : "Mute audio"}
              title={muted ? "Unmute" : "Mute"}
              className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#0b0e14]/8 transition cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-3.5 h-3.5 text-[#b81d60]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>

            <span className="hidden sm:inline-block px-1.5 text-[11px] font-medium text-[#0b0e14]/70 max-w-[140px] truncate">
              {muted ? "Muted" : musicPaused ? "Paused" : currentTrackLabel}
            </span>

            <button
              type="button"
              onMouseEnter={() => void playSfx("button_hover")}
              onClick={() => {
                void playSfx("button_hover");
                setExpanded((v) => !v);
              }}
              aria-expanded={expanded}
              aria-label="Audio settings"
              title="Audio settings"
              className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#0b0e14]/8 transition cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <AnimatePresence>
            {expanded && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="sky-glass w-64 rounded-2xl p-4 text-xs text-[#0b0e14] space-y-3.5"
              >
                <div className="flex items-center justify-between border-b border-[#0b0e14]/8 pb-2">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Music2 className="w-3.5 h-3.5 text-[#ff4f97]" aria-hidden="true" />
                    <span>Sound & Music</span>
                  </div>
                  <span className="text-[10px] font-medium text-[#0b0e14]/55">
                    {muted ? "Muted" : musicPaused ? "Paused" : "Playing"}
                  </span>
                </div>

                {/* Music Volume */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#0b0e14]/75">
                    <label htmlFor="music-vol">Music Volume</label>
                    <span>{Math.round(musicVolume * 100)}%</span>
                  </div>
                  <input
                    id="music-vol"
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={musicVolume}
                    onChange={(e) => setMusicVolume(Number(e.target.value))}
                    className="w-full accent-[#ff4f97] cursor-pointer"
                  />
                </div>

                {/* SFX Volume */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#0b0e14]/75">
                    <label htmlFor="sfx-vol">Sound Effects</label>
                    <span>{Math.round(sfxVolume * 100)}%</span>
                  </div>
                  <input
                    id="sfx-vol"
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={sfxVolume}
                    onChange={(e) => setSfxVolume(Number(e.target.value))}
                    onPointerUp={() => void playSfx("button_hover")}
                    className="w-full accent-[#ff4f97] cursor-pointer"
                  />
                </div>

                {/* Cursor Sounds Toggle */}
                <div className="flex items-center justify-between pt-1 border-t border-[#0b0e14]/8">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0b0e14]/80">
                    <MousePointerClick className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Cursor Sounds</span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={cursorSfxEnabled}
                    onClick={() => {
                      toggleCursorSfx();
                      if (!cursorSfxEnabled) void playSfx("button_hover");
                    }}
                    className={[
                      "rounded-full px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer",
                      cursorSfxEnabled
                        ? "bg-[#ff4f97] text-white"
                        : "bg-[#0b0e14]/10 text-[#0b0e14]/60",
                    ].join(" ")}
                  >
                    {cursorSfxEnabled ? "ON" : "OFF"}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </>
  );
}
