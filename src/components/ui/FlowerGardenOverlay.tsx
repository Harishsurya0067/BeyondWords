"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  ArrowRight,
  Sparkles,
  MessageSquareHeart,
  X,
} from "lucide-react";
import type { ClosingConfigDTO, PhotoDTO } from "@/lib/types";

interface FlowerGardenOverlayProps {
  photos: PhotoDTO[];
  activePhotoIndex: number;
  paused: boolean;
  noteOpen: boolean;
  onToggleNote: () => void;
  closing: ClosingConfigDTO;
  onSelectPhoto: (index: number) => void;
  onTogglePause: () => void;
  onReplay: () => void;
  onStartFresh: () => void;
}

/**
 * Minimal, translucent night-sky HUD for the 3D Floating Flower Garden Finale.
 * Keeps the center viewport completely open for the 3D heart meadow and flower-formed photos.
 */
export function FlowerGardenOverlay({
  photos,
  activePhotoIndex,
  paused,
  noteOpen,
  onToggleNote,
  closing,
  onSelectPhoto,
  onTogglePause,
  onReplay,
  onStartFresh,
}: FlowerGardenOverlayProps) {

  const count = photos.length;
  const activePhoto = count > 0 ? photos[activePhotoIndex % count] : null;

  const goPrev = () => {
    if (count <= 1) return;
    onSelectPhoto((activePhotoIndex - 1 + count) % count);
  };

  const goNext = () => {
    if (count <= 1) return;
    onSelectPhoto((activePhotoIndex + 1) % count);
  };

  return (
    <>
      {/* Bottom Floating Navigation & Closing Controls */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.4, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        className="fixed inset-x-0 bottom-5 sm:bottom-7 z-20 flex flex-col items-center gap-2.5 px-4 pointer-events-none"
      >
        {activePhoto?.caption && (
          <div className="pointer-events-auto rounded-full bg-[#0b0a18]/65 px-4 py-1 text-xs font-medium text-[#ffe6f3] backdrop-blur-md border border-white/15 shadow-lg">
            {activePhoto.caption}
          </div>
        )}
        <p className="text-[10px] tracking-[0.16em] uppercase text-white/45 select-none">
          Drag to orbit 360° · Scroll to zoom
        </p>

        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-full bg-[#0d0b1a]/72 px-3.5 py-2 text-xs text-white/90 backdrop-blur-xl border border-white/15 shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
          {count > 0 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                disabled={count <= 1}
                aria-label="Previous photograph"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-1.5 px-1.5">
                {photos.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPhoto(idx)}
                    aria-label={`View memory ${idx + 1}`}
                    className={[
                      "h-1.5 rounded-full transition-all cursor-pointer",
                      idx === activePhotoIndex
                        ? "w-4 bg-[#ff7ad9]"
                        : "w-1.5 bg-white/30 hover:bg-white/60",
                    ].join(" ")}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={goNext}
                disabled={count <= 1}
                aria-label="Next photograph"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onTogglePause}
                aria-label={paused ? "Resume automatic playback" : "Pause automatic playback"}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-medium transition cursor-pointer"
              >
                {paused ? (
                  <>
                    <Play className="w-3 h-3 text-[#ff9ad6]" aria-hidden="true" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3 h-3 text-[#ff9ad6]" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                )}
              </button>

              <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />
            </>
          )}

          <button
            type="button"
            onClick={onToggleNote}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#ff4f97]/25 hover:bg-[#ff4f97]/40 border border-[#ff7ad9]/35 px-3 py-1 text-[11px] font-medium text-[#ffdbf0] transition cursor-pointer"
          >
            <MessageSquareHeart className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{noteOpen ? "Hide Wish" : "New Year Wish"}</span>
          </button>

          <button
            type="button"
            onClick={onReplay}
            className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-medium transition cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Replay</span>
          </button>

          <button
            type="button"
            onClick={onStartFresh}
            className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-medium transition cursor-pointer"
          >
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
            <span>Test from Q1</span>
          </button>
        </div>
      </motion.div>

      {/* Expandable Closing Wish Card (kept tucked away by default so the 3D garden stays unobstructed) */}
      <AnimatePresence>
        {noteOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-24 inset-x-0 z-25 flex justify-center px-4 pointer-events-none"
          >
            <div className="pointer-events-auto relative max-w-[540px] w-full rounded-[24px] bg-[#0e0c1d]/86 border border-white/15 px-6 py-5 text-center text-white backdrop-blur-xl shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
              <button
                type="button"
                onClick={onToggleNote}
                aria-label="Close note"
                className="absolute right-3.5 top-3.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white/75 transition cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#ff4f97]/20 px-3 py-1 text-[10px] font-semibold tracking-[0.16em] uppercase text-[#ffb4df]">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                <span>New Year Wish</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                {closing.title}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-white/85 whitespace-pre-wrap">
                {closing.message}
              </p>
              <p className="font-serif-accent italic mt-3 text-base text-[#ff9ad6]">
                — {closing.signature}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
