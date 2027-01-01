"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Send,
  Loader2,
  RotateCcw,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  MessageCircle,
  ListChecks,
  Check,
  X,
} from "lucide-react";
import type {
  AnswerDTO,
  ClosingConfigDTO,
  PhotoDTO,
  QuestionDTO,
} from "@/lib/types";
import { HappyFaceIcon, HappyReactionCat, SadReactionCat } from "./FaceBadges";
import { EscapingNoButton } from "./EscapingNoButton";
import type { PandaReaction } from "../three/ExperienceCanvas";
import { audioManager } from "@/lib/audio/AudioManager";

interface QuestionOverlayProps {
  question: QuestionDTO;
  questions: QuestionDTO[];
  answers: AnswerDTO[];
  viewedQuestionIds: Set<string>;
  currentIndex: number;
  totalQuestions: number;
  allCompleted: boolean;
  submitting: boolean;
  errorMessage: string | null;
  onReactionChange?: (reaction: PandaReaction) => void;
  onSubmitYesNo: (choice: "YES" | "NO", comment?: string) => void;
  onSubmitOpenEnded: (text: string) => void;
  onViewOnlyNext: () => void;
  onNavigateQuestion: (index: number) => void;
  onFinishQuestions: () => void;
}

function splitAnswerAndComment(rawText: string | null | undefined): {
  main: string;
  comment: string;
} {
  if (!rawText) return { main: "", comment: "" };
  const match = rawText.match(/\n\n\[Comment:\s*([\s\S]*)\]$/);
  if (!match) return { main: rawText, comment: "" };
  return {
    main: rawText.slice(0, match.index ?? rawText.length),
    comment: match[1] ?? "",
  };
}

export function QuestionOverlay({
  question,
  questions,
  answers,
  viewedQuestionIds,
  currentIndex,
  totalQuestions,
  allCompleted,
  submitting,
  errorMessage,
  onReactionChange,
  onSubmitYesNo,
  onSubmitOpenEnded,
  onViewOnlyNext,
  onNavigateQuestion,
  onFinishQuestions,
}: QuestionOverlayProps) {
  const [draft, setDraft] = useState("");
  const [commonComment, setCommonComment] = useState("");
  const [commentOpen, setCommentOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [yesHovered, setYesHovered] = useState(false);
  const [noDodging, setNoDodging] = useState(false);

  const cardRef = useRef<HTMLDivElement>(null);
  const yesBtnRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const answersByQuestionId = useMemo(
    () => new Map(answers.map((a) => [a.questionId, a])),
    [answers]
  );

  const existingAnswer = answersByQuestionId.get(question.id);
  const isAnsweredOrViewed =
    Boolean(existingAnswer) || viewedQuestionIds.has(question.id);

  // Pre-fill existing answer/comment when previewing or editing any question
  useEffect(() => {
    const saved = answersByQuestionId.get(question.id);
    if (question.type === "OPEN_ENDED") {
      const { main, comment } = splitAnswerAndComment(saved?.textAnswer);
      setDraft(main);
      setCommonComment(comment);
      setCommentOpen(comment.trim().length > 0);
    } else if (question.type === "YES_NO") {
      setDraft("");
      const cmt = saved?.textAnswer ?? "";
      setCommonComment(cmt);
      setCommentOpen(cmt.trim().length > 0);
    } else {
      setDraft("");
      setCommonComment("");
      setCommentOpen(false);
    }
    setLocalError(null);
    if (currentIndex > 0) {
      void audioManager.playSfx("question_transition");
    }

    const timer = window.setTimeout(() => {
      if (reviewOpen) return;
      if (question.type === "OPEN_ENDED") {
        textareaRef.current?.focus();
      } else {
        headingRef.current?.focus();
      }
    }, 320);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id, question.type]);

  // Open exam review sheet automatically once the last remaining question completes
  const prevCompletedRef = useRef(allCompleted);
  useEffect(() => {
    if (!prevCompletedRef.current && allCompleted) {
      setReviewOpen(true);
    }
    prevCompletedRef.current = allCompleted;
  }, [allCompleted]);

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

  const submitOpenEndedDraft = () => {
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

  const handleOpenEndedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitOpenEndedDraft();
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      if (draft.trim().length > 0 && !submitting) {
        submitOpenEndedDraft();
      }
    }
  };

  const activeError = localError || errorMessage;
  const completedCount = questions.filter(
    (q) => answersByQuestionId.has(q.id) || viewedQuestionIds.has(q.id)
  ).length;

  return (
    <div className="fixed inset-x-0 bottom-[3vh] sm:bottom-[5vh] z-20 flex flex-col items-center justify-end px-4 sm:px-6 pointer-events-none">
      <AnimatePresence mode="wait">
        <motion.div
          key={reviewOpen ? "exam-review" : question.id}
          ref={cardRef}
          initial={{ opacity: 0, y: 24, scale: 0.96, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -16, scale: 0.97, filter: "blur(5px)" }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="sky-glass pointer-events-auto w-full max-w-[680px] rounded-[24px] sm:rounded-[28px] px-5 py-5 sm:px-8 sm:py-6 text-center overflow-visible"
        >
          {/* Exam-style Header Bar: Prev | Question Palette / Preview Toggle | Next + Comment */}
          <div className="mb-3.5 relative flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={currentIndex === 0 || submitting}
              onClick={() => {
                setReviewOpen(false);
                onNavigateQuestion(Math.max(0, currentIndex - 1));
              }}
              aria-label="Previous question"
              className="inline-flex items-center gap-1 rounded-full bg-white/65 hover:bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[#0b0e14]/75 hover:text-[#0b0e14] border border-white/85 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <ArrowLeft className="w-3 h-3" aria-hidden="true" />
              <span>Prev</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void audioManager.playSfx("button_hover");
                  setReviewOpen((r) => !r);
                }}
                className={[
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-wider uppercase border transition cursor-pointer",
                  reviewOpen
                    ? "bg-[#ff4f97] text-white border-[#ff4f97]"
                    : "bg-white/70 hover:bg-white/95 text-[#0b0e14]/80 border-white/85",
                ].join(" ")}
                title="Preview & edit all questions"
              >
                <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {reviewOpen
                    ? "Back to Question"
                    : `${currentIndex + 1} / ${totalQuestions} · Preview`}
                </span>
              </button>

              {!reviewOpen && existingAnswer && (
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-900 border border-emerald-500/25">
                  <Check className="w-3 h-3" aria-hidden="true" />
                  <span>
                    {question.type === "YES_NO"
                      ? `Saved: ${existingAnswer.yesNoAnswer}`
                      : "Saved · Editable"}
                  </span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {!reviewOpen &&
                isAnsweredOrViewed &&
                currentIndex < totalQuestions - 1 && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => onNavigateQuestion(currentIndex + 1)}
                    aria-label="Next question"
                    className="inline-flex items-center gap-1 rounded-full bg-white/65 hover:bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[#0b0e14]/75 hover:text-[#0b0e14] border border-white/85 disabled:opacity-40 transition cursor-pointer"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}

              {!reviewOpen && question.type !== "VIEW_ONLY" && (
                <button
                  type="button"
                  onMouseEnter={() => void audioManager.playSfx("button_hover")}
                  onClick={() => {
                    void audioManager.playSfx("button_hover");
                    setCommentOpen((v) => !v);
                  }}
                  title={commentOpen ? "Close comment" : "Add or edit a comment"}
                  aria-label={commentOpen ? "Close comment" : "Add or edit a comment"}
                  aria-expanded={commentOpen}
                  className={[
                    "relative flex h-8 w-8 items-center justify-center rounded-full border transition cursor-pointer",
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
          </div>

          {reviewOpen ? (
            /* Exam Question Palette & Saved-Answer Preview Drawer */
            <div className="text-left">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#0b0e14]">
                    {allCompleted
                      ? "All Questions Reviewed — Ready to Continue"
                      : "Question Navigator — Preview & Edit"}
                  </h2>
                  <p className="text-xs text-[#0b0e14]/65">
                    Completed {completedCount} of {totalQuestions}. Click any question to preview or edit your answer.
                  </p>
                </div>
                {allCompleted && (
                  <button
                    type="button"
                    onClick={onFinishQuestions}
                    className="yes-capsule inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Continue to Surprise</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="max-h-[34vh] overflow-y-auto space-y-2 pr-1">
                {questions.map((q, idx) => {
                  const ans = answersByQuestionId.get(q.id);
                  const isViewed = viewedQuestionIds.has(q.id);
                  const isCurrent = idx === currentIndex;
                  const ansPreview = ans
                    ? q.type === "YES_NO"
                      ? `${ans.yesNoAnswer}${ans.textAnswer ? ` — "${ans.textAnswer}"` : ""}`
                      : ans.textAnswer || ""
                    : isViewed
                      ? "Viewed"
                      : "Not answered yet";

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setReviewOpen(false);
                        onNavigateQuestion(idx);
                      }}
                      className={[
                        "w-full text-left rounded-2xl px-3.5 py-2.5 border transition flex items-start justify-between gap-3 cursor-pointer",
                        isCurrent
                          ? "bg-[#ff4f97]/12 border-[#ff4f97]/55"
                          : ans || isViewed
                            ? "bg-white/75 hover:bg-white border-white"
                            : "bg-white/45 hover:bg-white/75 border-white/60",
                      ].join(" ")}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-[#b81d60]">
                            Q{idx + 1}
                          </span>
                          <span
                            className={[
                              "text-[10px] font-semibold px-2 py-0.5 rounded-full",
                              ans
                                ? "bg-emerald-500/15 text-emerald-900"
                                : isViewed
                                  ? "bg-sky-500/15 text-sky-900"
                                  : "bg-[#0b0e14]/8 text-[#0b0e14]/55",
                            ].join(" ")}
                          >
                            {ans ? "Answered" : isViewed ? "Viewed" : "Pending"}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-medium text-[#0b0e14] line-clamp-1">
                          {q.text}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#0b0e14]/65 line-clamp-1">
                          {ansPreview}
                        </p>
                      </div>
                      <span className="shrink-0 self-center text-[11px] font-semibold text-[#b81d60]">
                        {ans ? "Edit →" : "Open →"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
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
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onMouseEnter={() => void audioManager.playSfx("button_hover")}
                    onClick={() => {
                      void audioManager.playSfx("question_transition");
                      onViewOnlyNext();
                    }}
                    className="yes-capsule inline-flex items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold cursor-pointer"
                  >
                    <span>
                      {currentIndex === totalQuestions - 1 ? "Continue" : "Next"}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  {allCompleted && (
                    <button
                      type="button"
                      onClick={onFinishQuestions}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/75 hover:bg-white px-4 py-2 text-xs font-semibold text-[#b81d60] border border-[#ff4f97]/30 transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Finish & See Surprise</span>
                    </button>
                  )}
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

                  <div className="flex flex-wrap items-center justify-center gap-4">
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
                      <span>
                        {submitting
                          ? "Saving..."
                          : existingAnswer
                            ? "Update YES"
                            : "YES"}
                      </span>
                    </button>

                    <EscapingNoButton
                      protectedRefs={[cardRef, yesBtnRef]}
                      resetKey={question.id}
                      disabled={submitting}
                      onDodgingChange={setNoDodging}
                      onSelectNo={() => {
                        onSubmitYesNo(
                          "NO",
                          commonComment.trim().length > 0 ? commonComment : undefined
                        );
                      }}
                    />
                  </div>

                  {allCompleted && (
                    <button
                      type="button"
                      onClick={onFinishQuestions}
                      className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-white/75 hover:bg-white px-4 py-1.5 text-xs font-semibold text-[#b81d60] border border-[#ff4f97]/30 transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Finish & See Surprise</span>
                    </button>
                  )}

                  {activeError && (
                    <p role="alert" className="text-xs font-medium text-[#b81d60] mt-1">
                      {activeError}
                    </p>
                  )}
                </div>
              ) : (
                <form onSubmit={handleOpenEndedSubmit} className="mt-5 text-left">
                  <label htmlFor={`open-${question.id}`} className="sr-only">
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
                    aria-describedby={
                      activeError ? `err-${question.id}` : `hint-${question.id}`
                    }
                    className="w-full min-h-[120px] max-h-[260px] resize-y rounded-2xl bg-white/80 px-4 py-3.5 text-[0.98rem] leading-[1.6] text-[#0b0e14] placeholder:text-[#0b0e14]/40 border border-[#0b0e14]/12 shadow-inner focus:outline-none focus:ring-2 focus:ring-[#ff4f97]/65 focus:border-[#ff4f97] transition"
                  />

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <span
                      id={`hint-${question.id}`}
                      className="text-[11px] text-[#0b0e14]/48"
                    >
                      {draft.length > 0
                        ? `${draft.length.toLocaleString()} characters · Ctrl+Enter to save`
                        : "Take your time. Line breaks are preserved."}
                    </span>

                    <div className="flex items-center gap-2">
                      {allCompleted && (
                        <button
                          type="button"
                          onClick={onFinishQuestions}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/75 hover:bg-white px-4 py-2 text-xs font-semibold text-[#b81d60] border border-[#ff4f97]/30 transition cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Finish & See Surprise</span>
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={submitting}
                        onMouseEnter={() => void audioManager.playSfx("button_hover")}
                        className="yes-capsule inline-flex items-center justify-center gap-2 rounded-full px-5 py-2 text-sm font-semibold cursor-pointer disabled:opacity-65 disabled:cursor-wait shrink-0"
                      >
                        {submitting ? (
                          <>
                            <Loader2
                              className="w-4 h-4 animate-spin"
                              aria-hidden="true"
                            />
                            <span>Saving...</span>
                          </>
                        ) : (
                          <>
                            <span>
                              {existingAnswer
                                ? "Update Answer"
                                : currentIndex === totalQuestions - 1
                                  ? "Send My Heart"
                                  : "Submit"}
                            </span>
                            <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          </>
                        )}
                      </button>
                    </div>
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
            </>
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

export function FinaleOverlay({ closing, onReplay, onStartFresh }: FinaleOverlayProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: 5.0, duration: 1.0, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-20 flex flex-col items-center justify-center px-4 py-6 sm:px-10 sm:py-8 pointer-events-none"
    >
      <div className="sky-glass pointer-events-auto max-w-[980px] w-full rounded-[28px] sm:rounded-[34px] px-5 py-6 sm:px-10 sm:py-8 text-center flex flex-col items-center justify-center">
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
