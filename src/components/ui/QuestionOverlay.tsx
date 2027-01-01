"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Send,
  Loader2,
  RotateCcw,
  Sparkles,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  X,
} from "lucide-react";
import type { ClosingConfigDTO, PhotoDTO, QuestionDTO } from "@/lib/types";
import { HappyFaceIcon, HappyReactionCat, SadReactionCat } from "./FaceBadges";
import { EscapingNoButton } from "./EscapingNoButton";
import type { PandaReaction } from "../three/ExperienceCanvas";
import { audioManager } from "@/lib/audio/AudioManager";

interface QuestionOverlayProps {
  question: QuestionDTO;
  currentIndex: number;
  totalQuestions: number;
  submitting: boolean;
  errorMessage: string | null;
  onReactionChange?: (reaction: PandaReaction) => void;
  onSubmitYesNo: (choice: "YES", comment?: string) => void;
  onSubmitOpenEnded: (text: string) => void;
  onViewOnlyNext: () => void;
}

export function QuestionOverlay({
  question,
  currentIndex,
  totalQuestions,
  submitting,
  errorMessage,
  onReactionChange,
  onSubmitYesNo,
  onSubmitOpenEnded,
  onViewOnlyNext,
}: QuestionOverlayProps) {
  const [draft, setDraft] = useState("");
  const [commonComment, setCommonComment] = useState("");
  const [commentOpen, setCommentOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [yesHovered, setYesHovered] = useState(false);
  const [noDodging, setNoDodging] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const yesBtnRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    setDraft("");
    setCommonComment("");
    setCommentOpen(false);
    setLocalError(null);
    if (currentIndex > 0) {
      void audioManager.playSfx("question_transition");
    }
    // Accessibility: move focus gently to new question heading or textarea
    const timer = window.setTimeout(() => {
      if (question.type === "OPEN_ENDED") {
        textareaRef.current?.focus();
      } else {
        headingRef.current?.focus();
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [question.id, question.type, currentIndex]);

  useEffect(() => {
    if (!onReactionChange) return;
    if (yesHovered || submitting) {
      onReactionChange("happy");
    } else if (noDodging) {
      onReactionChange("sad");
    } else if (question.type === "OPEN_ENDED") {
      onReactionChange("listening");
    } else if (question.type === "VIEW_ONLY") {
      onReactionChange("warm");
    } else {
      onReactionChange("hopeful");
    }
  }, [question.id, question.type, yesHovered, noDodging, submitting, onReactionChange]);

  const handleOpenEndedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (draft.trim().length === 0) {
      setLocalError("Please write whatever is in your heart before sending.");
      textareaRef.current?.focus();
      return;
    }
    setLocalError(null);
    const combinedText =
      commonComment.trim().length > 0
        ? `${draft}\n\n[Comment: ${commonComment.trim()}]`
        : draft;
    onSubmitOpenEnded(combinedText);
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // IME-safe Ctrl/Cmd+Enter submit while preserving plain Enter for paragraph line breaks
    if (e.nativeEvent.isComposing) return;
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      if (draft.trim().length > 0 && !submitting) {
        setLocalError(null);
        onSubmitOpenEnded(draft);
      }
    }
  };

  const activeError = localError || errorMessage;

  return (
    <div className="fixed inset-x-0 bottom-[3vh] sm:bottom-[6vh] z-20 flex flex-col items-center justify-end px-4 sm:px-6 pointer-events-none">
      <AnimatePresence mode="wait">
        <motion.div
          key={question.id}
          ref={cardRef}
          initial={{ opacity: 0, y: 26, scale: 0.96, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -18, scale: 0.97, filter: "blur(5px)" }}
          transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
          className="sky-glass pointer-events-auto w-full max-w-[660px] rounded-[24px] sm:rounded-[28px] px-5 py-5 sm:px-8 sm:py-7 text-center overflow-visible"
        >
          {/* Minimal step whisper + common small comment icon for all questions */}
          <div className="mb-3 relative flex items-center justify-center">
            <div className="flex items-center gap-2">
              <span className="h-1 w-1 rounded-full bg-[#ff4f97]" aria-hidden="true" />
              <span className="font-display text-[11px] font-medium tracking-[0.2em] uppercase text-[#0b0e14]/55">
                {currentIndex + 1} / {totalQuestions}
              </span>
            </div>

            {question.type !== "VIEW_ONLY" && (
              <button
                type="button"
                onMouseEnter={() => void audioManager.playSfx("button_hover")}
                onClick={() => {
                  void audioManager.playSfx("button_hover");
                  setCommentOpen((v) => !v);
                }}
                title={commentOpen ? "Close comment" : "Add a comment"}
                aria-label={commentOpen ? "Close comment" : "Add a comment"}
                aria-expanded={commentOpen}
                className={[
                  "absolute right-0 flex h-8 w-8 items-center justify-center rounded-full border transition cursor-pointer",
                  commentOpen || commonComment.trim().length > 0
                    ? "bg-[#ff4f97]/14 border-[#ff4f97]/50 text-[#b81d60]"
                    : "bg-white/65 border-white/85 text-[#0b0e14]/65 hover:text-[#0b0e14] hover:bg-white/90",
                ].join(" ")}
              >
                {commentOpen ? (
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {!commentOpen && commonComment.trim().length > 0 && (
                  <span
                    className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#ff4f97]"
                    aria-hidden="true"
                  />
                )}
              </button>
            )}
          </div>

          <h2
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-[1.08rem] sm:text-[1.42rem] font-semibold leading-[1.42] tracking-[-0.015em] text-[#1a1220] outline-none"
          >
            {question.text}
          </h2>

          {/* Common toggleable comment box opened via the small comment icon */}
          <AnimatePresence>
            {commentOpen && question.type !== "VIEW_ONLY" && (
              <motion.div
                initial={{ opacity: 0, height: 0, marginTop: 0 }}
                animate={{ opacity: 1, height: "auto", marginTop: 12 }}
                exit={{ opacity: 0, height: 0, marginTop: 0 }}
                transition={{ duration: 0.22 }}
                className="overflow-hidden text-left"
              >
                <label htmlFor={`common-comment-${question.id}`} className="sr-only">
                  Optional comment
                </label>
                <textarea
                  id={`common-comment-${question.id}`}
                  rows={2}
                  maxLength={5000}
                  value={commonComment}
                  onFocus={() => void audioManager.playSfx("textarea_focus")}
                  onChange={(e) => setCommonComment(e.target.value)}
                  placeholder="Write a note or comment..."
                  className="w-full min-h-[56px] max-h-[120px] resize-y rounded-2xl bg-white/82 px-3.5 py-2 text-[0.9rem] leading-[1.45] text-[#0b0e14] placeholder:text-[#0b0e14]/45 border border-[#0b0e14]/12 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#ff4f97]/60 focus:border-[#ff4f97] transition"
                />
              </motion.div>
            )}
          </AnimatePresence>

          {question.type === "VIEW_ONLY" ? (
            <div className="mt-6 flex flex-col items-center gap-3">
              <button
                type="button"
                onMouseEnter={() => void audioManager.playSfx("button_hover")}
                onClick={() => {
                  void audioManager.playSfx("question_transition");
                  onViewOnlyNext();
                }}
                className="yes-capsule inline-flex items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold cursor-pointer"
              >
                <span>{currentIndex === totalQuestions - 1 ? "Continue" : "Next"}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : question.type === "YES_NO" ? (
            <div className="mt-4 flex flex-col items-center gap-3">
              {/* Cute reaction cats directly above YES & NO buttons */}
              <div className="flex items-end justify-center gap-10">
                <div className="flex flex-col items-center">
                  <HappyReactionCat active={yesHovered || submitting} />
                </div>
                <div className="flex flex-col items-center">
                  <SadReactionCat active={noDodging} />
                </div>
              </div>

              <div className="flex items-center justify-center gap-4">
                <button
                  ref={yesBtnRef}
                  type="button"
                  disabled={submitting}
                  onMouseEnter={() => {
                    setYesHovered(true);
                    void audioManager.playSfx("button_hover");
                  }}
                  onMouseLeave={() => setYesHovered(false)}
                  onClick={() => {
                    void audioManager.playSfx("button_yes");
                    onSubmitYesNo(
                      "YES",
                      commonComment.trim().length > 0 ? commonComment : undefined
                    );
                  }}
                  className="yes-capsule inline-flex items-center justify-center gap-1.5 rounded-full px-5 py-2 text-sm font-semibold tracking-wide cursor-pointer disabled:opacity-65 disabled:cursor-wait"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <HappyFaceIcon className="w-4 h-4 shrink-0" />
                  )}
                  <span>{submitting ? "Saving..." : "YES"}</span>
                </button>

                <EscapingNoButton
                  protectedRefs={[cardRef, yesBtnRef]}
                  resetKey={question.id}
                  onDodgingChange={setNoDodging}
                />
              </div>

              {activeError && (
                <p role="alert" className="text-xs font-medium text-[#b81d60] mt-1">
                  {activeError}
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={handleOpenEndedSubmit} className="mt-5 text-left">
              <label
                htmlFor={`open-${question.id}`}
                className="sr-only"
              >
                {question.text}
              </label>
              <textarea
                id={`open-${question.id}`}
                ref={textareaRef}
                name="textAnswer"
                rows={4}
                maxLength={10000}
                value={draft}
                onFocus={() => void audioManager.playSfx("textarea_focus")}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (localError) setLocalError(null);
                }}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Write whatever is in your heart..."
                aria-invalid={Boolean(activeError)}
                aria-describedby={activeError ? `err-${question.id}` : `hint-${question.id}`}
                className="w-full min-h-[120px] max-h-[260px] resize-y rounded-2xl bg-white/80 px-4 py-3.5 text-[0.98rem] leading-[1.6] text-[#0b0e14] placeholder:text-[#0b0e14]/40 border border-[#0b0e14]/12 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#ff4f97]/65 focus:border-[#ff4f97] transition"
              />

              <div className="mt-3 flex items-center justify-between gap-4">
                <span
                  id={`hint-${question.id}`}
                  className="text-[11px] text-[#0b0e14]/48"
                >
                  {draft.length > 0 ? `${draft.length.toLocaleString()} characters · Ctrl+Enter to send` : "Take your time. Line breaks are preserved."}
                </span>

                <button
                  type="submit"
                  disabled={submitting}
                  onMouseEnter={() => void audioManager.playSfx("button_hover")}
                  className="yes-capsule inline-flex items-center justify-center gap-2 rounded-full px-5 py-2 text-sm font-semibold cursor-pointer disabled:opacity-65 disabled:cursor-wait shrink-0"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <span>{currentIndex === totalQuestions - 1 ? "Send My Heart" : "Submit"}</span>
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>

              {activeError && (
                <p
                  id={`err-${question.id}`}
                  role="alert"
                  className="mt-2 text-xs font-medium text-[#b81d60]"
                >
                  {activeError}
                </p>
              )}
            </form>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

interface FinaleOverlayProps {
  closing: ClosingConfigDTO;
  photos?: PhotoDTO[];
  onReplay: () => void;
  onStartFresh?: () => void;
}

export function FinaleOverlay({ closing, photos = [], onReplay, onStartFresh }: FinaleOverlayProps) {
  const [photoIdx, setPhotoIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (photos.length <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setPhotoIdx((i) => (i + 1) % photos.length);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [photos.length, paused]);

  const count = photos.length;
  const activeIdx = count > 0 ? ((photoIdx % count) + count) % count : 0;
  const prevIdx = count > 1 ? (activeIdx - 1 + count) % count : -1;
  const nextIdx = count > 1 ? (activeIdx + 1) % count : -1;

  const activePhoto = count > 0 ? photos[activeIdx] : null;
  const prevPhoto = prevIdx >= 0 ? photos[prevIdx] : null;
  const nextPhoto = nextIdx >= 0 ? photos[nextIdx] : null;

  const goPrev = () => {
    if (count <= 1) return;
    setDirection(-1);
    setPhotoIdx((i) => (i - 1 + count) % count);
  };

  const goNext = () => {
    if (count <= 1) return;
    setDirection(1);
    setPhotoIdx((i) => (i + 1) % count);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: 5.0, duration: 1.0, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-20 flex flex-col items-center justify-center px-4 py-6 sm:px-10 sm:py-8 pointer-events-none"
    >
      <div className="sky-glass pointer-events-auto max-w-[980px] w-full max-h-[92vh] overflow-y-auto rounded-[28px] sm:rounded-[34px] px-5 py-6 sm:px-10 sm:py-8 text-center flex flex-col items-center justify-center">
        {activePhoto && (
          <div
            className="mb-5 relative mx-auto w-full max-w-[820px]"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            <div className="relative flex items-center justify-center gap-3 sm:gap-5">
              {/* Previous photo peek */}
              {prevPhoto && (
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="View previous photo"
                  className="hidden sm:block w-[150px] md:w-[175px] shrink-0 overflow-hidden rounded-2xl border border-white/75 bg-white/50 opacity-65 hover:opacity-95 scale-90 hover:scale-95 transition-all duration-300 shadow-md cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={prevPhoto.url}
                    alt={prevPhoto.caption || "Previous memory"}
                    className="h-[190px] md:h-[220px] w-full object-cover object-top"
                  />
                </button>
              )}

              {/* Active center sliding photo (fullscreen-sized, uncropped portrait-safe framing) */}
              <div className="relative w-full max-w-[340px] sm:max-w-[420px] shrink-0 overflow-hidden rounded-2xl border-2 border-white/90 bg-white/80 shadow-[0_16px_42px_rgba(11,14,20,0.18)]">
                <AnimatePresence mode="wait" initial={false} custom={direction}>
                  <motion.div
                    key={activePhoto.id}
                    custom={direction}
                    initial={{ opacity: 0, x: direction > 0 ? 54 : -54, scale: 0.96 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: direction > 0 ? -54 : 54, scale: 0.96 }}
                    transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activePhoto.url}
                      alt={activePhoto.caption || "Memory"}
                      className="max-h-[42vh] min-h-[240px] w-full object-contain bg-[#f7f2f8]/60"
                    />
                    {activePhoto.caption && (
                      <p className="px-4 py-2 text-xs sm:text-sm font-medium text-[#0b0e14]/85 bg-white/85">
                        {activePhoto.caption}
                      </p>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Afterward (next) photo peek */}
              {nextPhoto && (
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="View next photo"
                  className="hidden sm:block w-[150px] md:w-[175px] shrink-0 overflow-hidden rounded-2xl border border-white/75 bg-white/50 opacity-65 hover:opacity-95 scale-90 hover:scale-95 transition-all duration-300 shadow-md cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={nextPhoto.url}
                    alt={nextPhoto.caption || "Next memory"}
                    className="h-[190px] md:h-[220px] w-full object-cover object-top"
                  />
                </button>
              )}
            </div>

            {count > 1 && (
              <div className="mt-2.5 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous photo"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white/75 hover:bg-white text-[#0b0e14] shadow-sm transition cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <div className="flex items-center gap-1.5">
                  {photos.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setDirection(idx >= activeIdx ? 1 : -1);
                        setPhotoIdx(idx);
                      }}
                      aria-label={`Go to photo ${idx + 1}`}
                      className={[
                        "h-1.5 rounded-full transition-all cursor-pointer",
                        idx === activeIdx
                          ? "w-4 bg-[#ff4f97]"
                          : "w-1.5 bg-[#0b0e14]/25 hover:bg-[#0b0e14]/45",
                      ].join(" ")}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next photo"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white/75 hover:bg-white text-[#0b0e14] shadow-sm transition cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#ff4f97]/12 px-3 py-1 text-[11px] font-semibold tracking-[0.16em] uppercase text-[#b81d60]">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New Year Wish</span>
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0b0e14]">
          {closing.title}
        </h2>
        <p className="mt-3.5 text-[1rem] leading-[1.7] text-[#0b0e14]/82 whitespace-pre-wrap">
          {closing.message}
        </p>
        <p className="font-serif-accent italic mt-4 text-[1.08rem] text-[#b81d60]">
          — {closing.signature}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onReplay}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0b0e14]/15 bg-white/60 px-4 py-1.5 text-xs font-medium text-[#0b0e14]/75 hover:bg-white/90 hover:text-[#0b0e14] transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Replay Animation</span>
          </button>
          {onStartFresh && (
            <button
              type="button"
              onClick={onStartFresh}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#ff4f97]/30 bg-[#ff4f97]/12 px-4 py-1.5 text-xs font-semibold text-[#b81d60] hover:bg-[#ff4f97]/20 transition cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Start Fresh (Test from Q1)</span>
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
