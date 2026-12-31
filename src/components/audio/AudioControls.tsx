"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Volume2,
  SlidersHorizontal,
  MousePointerClick,
  Music2,
  Sparkles,
} from "lucide-react";
import { useAudio } from "@/hooks/useAudio";

export function AudioControls() {
  const {
    unlocked,
    musicVolume,
    sfxVolume,
    cursorSfxEnabled,
    currentTrackLabel,
    unlock,
    playSfx,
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
            className="fixed top-4 right-4 sm:top-6 sm:right-7 z-40 inline-flex items-center gap-2 rounded-full bg-white/65 hover:bg-white/88 backdrop-blur-md border border-white/80 px-4 py-2 text-xs font-semibold text-[#0b0e14] hover:scale-[1.03] active:scale-[0.98] transition-all duration-200 cursor-pointer shadow-[0_6px_22px_rgba(11,14,20,0.08)]"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#ff4f97]" aria-hidden="true" />
            <span>Tap to Enable Sound</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Minimal Floating Top-Right Volume Control Pill & Expandable Panel (no mute/pause) */}
      {unlocked && (
        <div className="fixed top-4 right-4 sm:top-6 sm:right-7 z-40 flex flex-col items-end gap-2">
          <button
            type="button"
            onMouseEnter={() => void playSfx("button_hover")}
            onClick={() => {
              void playSfx("button_hover");
              setExpanded((v) => !v);
            }}
            aria-expanded={expanded}
            aria-label="Volume settings"
            title="Volume settings"
            className="bg-white/65 hover:bg-white/88 backdrop-blur-md border border-white/80 shadow-[0_6px_22px_rgba(11,14,20,0.08)] inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[#0b0e14] hover:scale-[1.02] transition-all duration-200 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#ff4f97]" aria-hidden="true" />
            <span className="hidden sm:inline-block text-[11px] font-medium text-[#0b0e14]/75 max-w-[150px] truncate">
              {currentTrackLabel}
            </span>
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#0b0e14]/70" aria-hidden="true" />
          </button>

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
                    Playing
                  </span>
                </div>

                {/* Music Volume (40% minimum) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#0b0e14]/75">
                    <label htmlFor="music-vol">Music Volume</label>
                    <span>{Math.round(musicVolume * 100)}%</span>
                  </div>
                  <input
                    id="music-vol"
                    type="range"
                    min={0.4}
                    max={1}
                    step={0.02}
                    value={Math.max(0.4, musicVolume)}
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
