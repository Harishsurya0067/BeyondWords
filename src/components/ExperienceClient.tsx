"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { Monitor, DatabaseZap, ArrowRight } from "lucide-react";
import type {
  AnswerDTO,
  ClosingConfigDTO,
  QuestionDTO,
  VisitorSessionPayload,
} from "@/lib/types";
import type { ExperienceStage } from "./three/ExperienceCanvas";
import { FinaleOverlay, QuestionOverlay } from "./ui/QuestionOverlay";
import { AudioControls } from "./audio/AudioControls";
import { audioManager } from "@/lib/audio/AudioManager";

const ExperienceCanvas = dynamic(() => import("./three/ExperienceCanvas"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 bg-[#90D5FF]" aria-hidden="true" />
  ),
});

const DESKTOP_MIN_WIDTH = 900;

export function ExperienceClient() {
  const [deviceCheckDone, setDeviceCheckDone] = useState(false);
  const [isMobileOrSmall, setIsMobileOrSmall] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuestionDTO[]>([]);
  const [answers, setAnswers] = useState<AnswerDTO[]>([]);
  const [closing, setClosing] = useState<ClosingConfigDTO | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const [stage, setStage] = useState<ExperienceStage>("intro");
  const [isRestoredPartial, setIsRestoredPartial] = useState(false);
  const [skipSignal, setSkipSignal] = useState(0);
  const [replaySignal, setReplaySignal] = useState(0);
  const [sessionLoaded, setSessionLoaded] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const happyPulseRef = useRef(0);

  // Unlock Web Audio cleanly on the first valid user interaction (respecting browser autoplay policies)
  useEffect(() => {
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

  // Desktop & laptop only guard
  useEffect(() => {
    const checkViewport = () => {
      const narrow = window.innerWidth < DESKTOP_MIN_WIDTH;
      const mobileUA =
        /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
          navigator.userAgent
        );
      setIsMobileOrSmall(narrow || mobileUA);
      setDeviceCheckDone(true);
    };
    checkViewport();
    window.addEventListener("resize", checkViewport);
    return () => window.removeEventListener("resize", checkViewport);
  }, []);

  // Load or restore real PostgreSQL session via GET /api/session
  useEffect(() => {
    let active = true;
    async function loadSession() {
      try {
        const res = await fetch("/api/session", { cache: "no-store" });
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
        setIsCompleted(payload.session.isCompleted);

        if (payload.session.isCompleted) {
          setStage("final_surprise");
        } else if (payload.answers.length > 0 && payload.questions.length > 0) {
          // Returning visitor mid-flow: restore right to the next unanswered question
          setIsRestoredPartial(true);
          setStage("questions");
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
    const idx = questions.findIndex((q) => !answeredQuestionIds.has(q.id));
    return idx === -1 ? questions.length - 1 : idx;
  }, [questions, answeredQuestionIds]);

  const currentQuestion =
    currentQuestionIndex >= 0 && currentQuestionIndex < questions.length
      ? questions[currentQuestionIndex]
      : null;

  const handleIntroComplete = useCallback(() => {
    if (isCompleted) {
      setStage("final_surprise");
    } else {
      setStage("questions");
    }
  }, [isCompleted]);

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

      if (updatedCompleted) {
        setIsCompleted(true);
        setStage("final_surprise");
      }
    } catch {
      setSubmitError("Network error while saving your answer. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplay = () => {
    setStage("intro");
    setReplaySignal((n) => n + 1);
  };

  // Show minimal unsupported-device screen on phones / narrow viewports
  if (deviceCheckDone && isMobileOrSmall) {
    return (
      <main className="min-h-screen w-full bg-[#90D5FF] flex items-center justify-center p-8 text-center">
        <div className="sky-glass max-w-md rounded-3xl p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0b0e14]/8 text-[#0b0e14]">
            <Monitor className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-bold text-[#0b0e14]">
            Desktop Experience Only
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#0b0e14]/75">
            This interactive 3D New Year apology experience is crafted for desktop
            and laptop screens. Please open this link on a computer to view it as
            intended.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="relative w-full h-screen overflow-hidden bg-[#90D5FF]">
      {/* Seamless Full-Screen 3D WebGL World */}
      {deviceCheckDone && (
        <ExperienceCanvas
          stage={stage}
          isRestoredPartial={isRestoredPartial}
          happyPulseRef={happyPulseRef}
          skipSignal={skipSignal}
          replaySignal={replaySignal}
          onIntroComplete={handleIntroComplete}
        />
      )}

      {/* Minimal Floating Top-Right Audio Control & Enable Sound */}
      {deviceCheckDone && <AudioControls />}

      {/* Subtle Skip affordance only during intro (keeps screen minimal & clutter-free) */}
      <AnimatePresence>
        {stage === "intro" && (
          <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.6 }}
            exit={{ opacity: 0 }}
            whileHover={{ opacity: 1 }}
            transition={{ delay: 1.5, duration: 0.6 }}
            onClick={() => setSkipSignal((n) => n + 1)}
            className="fixed bottom-6 right-7 z-30 inline-flex items-center gap-1 rounded-full bg-white/45 hover:bg-white/75 px-3.5 py-1.5 text-[11px] font-medium tracking-wider uppercase text-[#0b0e14] backdrop-blur-md border border-white/60 transition cursor-pointer"
          >
            <span>Skip</span>
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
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

      {/* Question Stage (one question at a time, centered below red panda) */}
      <AnimatePresence>
        {stage === "questions" &&
          sessionLoaded &&
          !dbError &&
          currentQuestion &&
          !isCompleted && (
            <QuestionOverlay
              question={currentQuestion}
              currentIndex={currentQuestionIndex}
              totalQuestions={questions.length}
              submitting={submitting}
              errorMessage={submitError}
              onSubmitYesNo={(choice) =>
                handleSubmitAnswer({ yesNoAnswer: choice })
              }
              onSubmitOpenEnded={(text) =>
                handleSubmitAnswer({ textAnswer: text })
              }
            />
          )}
      </AnimatePresence>

      {/* Emotional Final Surprise Overlay */}
      <AnimatePresence>
        {stage === "final_surprise" && closing && (
          <FinaleOverlay closing={closing} onReplay={handleReplay} />
        )}
      </AnimatePresence>
    </main>
  );
}
