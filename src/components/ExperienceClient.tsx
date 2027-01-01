"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { DatabaseZap, ArrowRight } from "lucide-react";
import type {
  AnswerDTO,
  ClosingConfigDTO,
  PhotoDTO,
  QuestionDTO,
  VisitorSessionPayload,
} from "@/lib/types";
import type { ExperienceStage, PandaReaction } from "./three/ExperienceCanvas";
import { NewYearFireworksIntro } from "./three/NewYearFireworksIntro";
import { QuestionOverlay } from "./ui/QuestionOverlay";
import { FlowerGardenOverlay } from "./ui/FlowerGardenOverlay";
import { AudioControls } from "./audio/AudioControls";
import { audioManager } from "@/lib/audio/AudioManager";

const ExperienceCanvas = dynamic(() => import("./three/ExperienceCanvas"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 bg-[#90D5FF]" aria-hidden="true" />
  ),
});

export function ExperienceClient() {
  const [mounted, setMounted] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuestionDTO[]>([]);
  const [answers, setAnswers] = useState<AnswerDTO[]>([]);
  const [closing, setClosing] = useState<ClosingConfigDTO | null>(null);
  const [photos, setPhotos] = useState<PhotoDTO[]>([]);
  const [isCompleted, setIsCompleted] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const [stage, setStage] = useState<ExperienceStage>("intro");
  const [isRestoredPartial, setIsRestoredPartial] = useState(false);
  const [skipSignal, setSkipSignal] = useState(0);
  const [replaySignal, setReplaySignal] = useState(0);
  const [sessionLoaded, setSessionLoaded] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pandaReaction, setPandaReaction] = useState<PandaReaction>("hopeful");
  const [viewedQuestionIds, setViewedQuestionIds] = useState<Set<string>>(() => new Set());
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [flowerPhotoIndex, setFlowerPhotoIndex] = useState(0);
  const [flowerPaused, setFlowerPaused] = useState(false);
  const [flowerWishOpen, setFlowerWishOpen] = useState(false);

  const happyPulseRef = useRef(0);

  // Attempt to start audio immediately when the website loads, and also unlock on first gesture if browser blocks autoplay
  useEffect(() => {
    void audioManager.unlock();
    const handleFirstGesture = () => {
      void audioManager.unlock();
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
    };
    window.addEventListener("pointerdown", handleFirstGesture, { passive: true });
    window.addEventListener("keydown", handleFirstGesture, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
    };
  }, []);

  // Mount full responsive WebGL & Audio experience across desktop, laptop, tablet, and mobile
  useEffect(() => {
    setMounted(true);
  }, []);

  // Load or restore real PostgreSQL session via GET /api/session (supports ?fresh=1 to test from Q1)
  useEffect(() => {
    let active = true;
    async function loadSession() {
      try {
        const params = new URLSearchParams(window.location.search);
        const startFresh = params.get("fresh") === "1" || params.get("reset") === "1";
        if (startFresh) {
          window.history.replaceState({}, "", window.location.pathname);
        }

        let res = await fetch("/api/session", {
          method: startFresh ? "POST" : "GET",
          cache: "no-store",
        });
        if (!res.ok && res.status === 503 && active) {
          await new Promise((r) => setTimeout(r, 1200));
          res = await fetch("/api/session", {
            method: startFresh ? "POST" : "GET",
            cache: "no-store",
          });
        }
        const data = await res.json();
        if (!active) return;

        if (!res.ok) {
          setDbError(
            data?.error ||
              "Could not connect to PostgreSQL database. Check DATABASE_URL and run Prisma migrations."
          );
          setSessionLoaded(true);
          return;
        }

        const payload = data as VisitorSessionPayload & { restored?: boolean };
        if (payload.musicMap) {
          audioManager.setCustomMusicMap(payload.musicMap);
        }
        setSessionId(payload.session.id);
        setQuestions(payload.questions);
        setAnswers(payload.answers);
        setClosing(payload.closing);
        setPhotos(payload.photos || []);
        setIsCompleted(payload.session.isCompleted);

        const initialAnsweredIds = new Set(payload.answers.map((a) => a.questionId));
        let lastAnsweredIdx = -1;
        payload.questions.forEach((q, idx) => {
          if (initialAnsweredIds.has(q.id)) lastAnsweredIdx = idx;
        });

        const restoredViewed = new Set<string>();
        if (lastAnsweredIdx >= 0) {
          payload.questions.forEach((q, idx) => {
            if (q.type === "VIEW_ONLY" && idx < lastAnsweredIdx) {
              restoredViewed.add(q.id);
            }
          });
          setViewedQuestionIds(restoredViewed);
        }

        const firstRemainingIdx = payload.questions.findIndex(
          (q) => !initialAnsweredIds.has(q.id) && !restoredViewed.has(q.id)
        );
        setActiveQuestionIndex(firstRemainingIdx === -1 ? 0 : firstRemainingIdx);

        if (!payload.session.isCompleted && payload.answers.length > 0 && payload.questions.length > 0) {
          // Remember partial progress so once the New Year intro completes/is skipped, we resume cleanly
          setIsRestoredPartial(true);
        }

        setSessionLoaded(true);
      } catch {
        if (!active) return;
        setDbError(
          "Unable to reach the server. Please verify the backend is running."
        );
        setSessionLoaded(true);
      }
    }

    loadSession();
    return () => {
      active = false;
    };
  }, []);

  const answeredQuestionIds = useMemo(
    () => new Set(answers.map((a) => a.questionId)),
    [answers]
  );

  const currentQuestionIndex = useMemo(() => {
    if (questions.length === 0) return -1;
    return Math.min(Math.max(0, activeQuestionIndex), questions.length - 1);
  }, [questions, activeQuestionIndex]);

  const allQuestionsCompleted = useMemo(
    () =>
      questions.length > 0 &&
      questions.every(
        (q) => answeredQuestionIds.has(q.id) || viewedQuestionIds.has(q.id)
      ),
    [questions, answeredQuestionIds, viewedQuestionIds]
  );

  const currentQuestion =
    currentQuestionIndex >= 0 && currentQuestionIndex < questions.length
      ? questions[currentQuestionIndex]
      : null;

  const handleOrbitComplete = useCallback(() => {
    if (isCompleted) {
      setFlowerPhotoIndex(0);
      setFlowerPaused(false);
      setStage("final_surprise");
    } else {
      setStage("questions");
    }
  }, [isCompleted]);

  const handleSorryFinaleComplete = useCallback(() => {
    setFlowerPhotoIndex(0);
    setFlowerPaused(false);
    setFlowerWishOpen(false);
    setStage("flower_garden");
  }, []);

  const handleIntroComplete = useCallback(
    (skipped?: boolean) => {
      if (skipped) {
        handleOrbitComplete();
      } else {
        setStage("garden_orbit");
      }
    },
    [handleOrbitComplete]
  );

  const handleSkip = () => {
    if (stage === "intro") {
      setSkipSignal((n) => n + 1);
    } else if (stage === "garden_orbit") {
      handleOrbitComplete();
    }
  };

  const handleSubmitAnswer = async (
    payload: { yesNoAnswer?: "YES" | "NO"; textAnswer?: string }
  ) => {
    if (!currentQuestion || !sessionId || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch("/api/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          questionId: currentQuestion.id,
          yesNoAnswer: payload.yesNoAnswer ?? null,
          textAnswer: payload.textAnswer ?? null,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setSubmitError(
          data?.error || "Your response could not be saved. Please try again."
        );
        setSubmitting(false);
        return;
      }

      const savedAnswer = data.answer as AnswerDTO;
      const updatedCompleted = Boolean(data.session?.isCompleted);

      // Happy gentle red panda reaction pulse!
      happyPulseRef.current = 1.0;

      // Short emotional pause so the panda's happy bounce registers
      await new Promise((r) => setTimeout(r, payload.yesNoAnswer ? 420 : 260));

      setAnswers((prev) => {
        const filtered = prev.filter((a) => a.questionId !== savedAnswer.questionId);
        return [...filtered, savedAnswer];
      });

      const nextAnsweredIds = new Set(answeredQuestionIds);
      nextAnsweredIds.add(savedAnswer.questionId);
      const nextRemainingIdx = questions.findIndex(
        (q, i) => i > currentQuestionIndex && !nextAnsweredIds.has(q.id) && !viewedQuestionIds.has(q.id)
      );
      const firstRemainingIdx = questions.findIndex(
        (q) => !nextAnsweredIds.has(q.id) && !viewedQuestionIds.has(q.id)
      );

      if (nextRemainingIdx !== -1) {
        setActiveQuestionIndex(nextRemainingIdx);
      } else if (firstRemainingIdx !== -1) {
        setActiveQuestionIndex(firstRemainingIdx);
      } else if (currentQuestionIndex < questions.length - 1) {
        setActiveQuestionIndex(currentQuestionIndex + 1);
      }

      if (updatedCompleted && firstRemainingIdx === -1) {
        setIsCompleted(true);
      }
    } catch {
      setSubmitError("Network error while saving your answer. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewOnlyNext = () => {
    if (!currentQuestion || submitting) return;
    happyPulseRef.current = 0.65;
    const nextViewed = new Set(viewedQuestionIds);
    nextViewed.add(currentQuestion.id);
    setViewedQuestionIds(nextViewed);

    if (currentQuestionIndex < questions.length - 1) {
      setActiveQuestionIndex(currentQuestionIndex + 1);
    }
  };

  const handleFinishQuestions = useCallback(() => {
    setIsCompleted(true);
    setStage("final_surprise");
  }, []);

  const handleReplay = () => {
    setSkipSignal(0);
    setFlowerPhotoIndex(0);
    setFlowerPaused(false);
    setViewedQuestionIds(new Set());
    setStage("intro");
    setReplaySignal((n) => n + 1);
  };

  const handleStartFresh = async () => {
    try {
      const res = await fetch("/api/session", { method: "POST", cache: "no-store" });
      const data = await res.json();
      if (res.ok && data?.session?.id) {
        const payload = data as VisitorSessionPayload;
        if (payload.musicMap) {
          audioManager.setCustomMusicMap(payload.musicMap);
        }
        setSessionId(payload.session.id);
        setQuestions(payload.questions);
        setAnswers([]);
        setClosing(payload.closing);
        setPhotos(payload.photos || []);
        setIsCompleted(false);
        setIsRestoredPartial(false);
        setActiveQuestionIndex(0);
        setFlowerPhotoIndex(0);
        setFlowerPaused(false);
        setViewedQuestionIds(new Set());
        setSkipSignal(0);
        setStage("intro");
        setReplaySignal((n) => n + 1);
      }
    } catch {
      // Fallback: reload with ?fresh=1
      window.location.href = "/?fresh=1";
    }
  };

  return (
    <main
      className={[
        "relative w-full h-[100dvh] overflow-hidden transition-colors duration-1000",
        stage === "flower_garden" ? "bg-[#02030a]" : "bg-[#90D5FF]",
      ].join(" ")}
    >
      {/* Dreamy Sky Atmospheric Layers (hidden during dark starry Flower Garden finale) */}
      {stage !== "flower_garden" && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[1]"
            style={{
              background:
                "radial-gradient(ellipse 85% 65% at 50% 42%, rgba(232, 247, 255, 0.34) 0%, rgba(168, 224, 255, 0.16) 45%, rgba(116, 194, 248, 0.22) 100%)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[2] opacity-55"
            style={{
              background:
                "conic-gradient(from 195deg at 50% 18%, transparent 0deg, rgba(255, 255, 255, 0.18) 18deg, transparent 42deg, rgba(218, 244, 255, 0.15) 68deg, transparent 96deg, rgba(255, 255, 255, 0.14) 132deg, transparent 175deg)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 top-0 h-[42vh] z-[2]"
            style={{
              background:
                "radial-gradient(ellipse 70% 80% at 22% 18%, rgba(255, 255, 255, 0.14) 0%, transparent 70%), radial-gradient(ellipse 65% 75% at 78% 24%, rgba(235, 249, 255, 0.14) 0%, transparent 70%)",
            }}
          />
        </>
      )}

      {/* Seamless Full-Screen 3D WebGL World */}
      {mounted && (
        <ExperienceCanvas
          stage={stage}
          currentQuestionIndex={currentQuestionIndex}
          pandaReaction={pandaReaction}
          isRestoredPartial={isRestoredPartial}
          happyPulseRef={happyPulseRef}
          skipSignal={skipSignal}
          replaySignal={replaySignal}
          onIntroComplete={() => handleIntroComplete(true)}
          onOrbitComplete={handleOrbitComplete}
          onSorryFinaleComplete={handleSorryFinaleComplete}
          photos={photos}
          flowerPhotoIndex={flowerPhotoIndex}
          flowerPaused={flowerPaused}
          onFlowerPhotoIndexChange={setFlowerPhotoIndex}
          onAllFlowerPhotosViewed={() => {
            setFlowerPaused(true);
            setFlowerWishOpen(true);
          }}
          onFlowerUserInteract={() => setFlowerPaused(true)}
        />
      )}

      {/* Minimal Floating Top-Right Audio Control & Enable Sound */}
      {mounted && <AudioControls />}

      {/* Opening: Full-Screen ASCII Fireworks New Year 2027 */}
      <AnimatePresence>
        {mounted && stage === "intro" && (
          <NewYearFireworksIntro
            key={replaySignal}
            skipSignal={skipSignal}
            onComplete={handleIntroComplete}
          />
        )}
      </AnimatePresence>

      {/* Subtle Skip affordance during intro and 360° 3D reveal orbit (keeps screen minimal & clutter-free) */}
      <AnimatePresence>
        {(stage === "intro" || stage === "garden_orbit") && (
          <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.7 }}
            exit={{ opacity: 0 }}
            whileHover={{ opacity: 1 }}
            transition={{ delay: 1.5, duration: 0.6 }}
            onClick={handleSkip}
            className="fixed bottom-4 right-4 sm:bottom-6 sm:right-7 z-30 group inline-flex items-center gap-1.5 rounded-full bg-white/62 hover:bg-white/88 px-4 py-2 text-[11px] font-semibold tracking-wider uppercase text-[#0b0e14]/85 hover:text-[#0b0e14] backdrop-blur-md border border-white/80 shadow-[0_6px_20px_rgba(11,14,20,0.08)] transition-all duration-200 cursor-pointer"
          >
            <span>Skip</span>
            <ArrowRight className="w-3 h-3 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Database Unavailable Honest Notice (never fakes backend saves!) */}
      <AnimatePresence>
        {sessionLoaded && dbError && stage !== "intro" && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed inset-x-0 bottom-[7vh] z-30 flex justify-center px-6"
          >
            <div
              role="alert"
              className="sky-glass max-w-lg rounded-3xl px-7 py-6 text-center"
            >
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-[#b81d60]/12 text-[#b81d60]">
                <DatabaseZap className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="font-display text-lg font-semibold text-[#0b0e14]">
                Backend Not Connected
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#0b0e14]/75">
                {dbError}
              </p>
              <p className="mt-3 rounded-xl bg-[#0b0e14]/6 px-3 py-2 font-mono text-xs text-[#0b0e14]/80">
                npx prisma db push && npm run db:seed
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Question Stage (one question at a time, centered below red panda, with exam-style Preview & Edit) */}
      <AnimatePresence>
        {stage === "questions" &&
          sessionLoaded &&
          !dbError &&
          currentQuestion && (
            <QuestionOverlay
              question={currentQuestion}
              questions={questions}
              answers={answers}
              viewedQuestionIds={viewedQuestionIds}
              currentIndex={currentQuestionIndex}
              totalQuestions={questions.length}
              allCompleted={allQuestionsCompleted}
              submitting={submitting}
              errorMessage={submitError}
              onReactionChange={setPandaReaction}
              onSubmitYesNo={(choice, comment) =>
                handleSubmitAnswer({ yesNoAnswer: choice, textAnswer: comment })
              }
              onSubmitOpenEnded={(text) =>
                handleSubmitAnswer({ textAnswer: text })
              }
              onViewOnlyNext={handleViewOnlyNext}
              onNavigateQuestion={(idx) => setActiveQuestionIndex(idx)}
              onFinishQuestions={handleFinishQuestions}
            />
          )}
      </AnimatePresence>

      {/* 3D Floating Flower Garden Final Photo Experience */}
      <AnimatePresence>
        {stage === "flower_garden" && closing && (
          <FlowerGardenOverlay
            photos={photos}
            activePhotoIndex={flowerPhotoIndex}
            paused={flowerPaused}
            noteOpen={flowerWishOpen}
            onToggleNote={() => setFlowerWishOpen((o) => !o)}
            closing={closing}
            onSelectPhoto={(idx) => {
              setFlowerPaused(true);
              setFlowerWishOpen(false);
              setFlowerPhotoIndex(idx);
            }}
            onTogglePause={() => {
              setFlowerPaused((p) => !p);
              setFlowerWishOpen(false);
            }}
            onReplay={handleReplay}
            onStartFresh={handleStartFresh}
          />
        )}
      </AnimatePresence>
    </main>
  );
}
