"use client";

import React, { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { audioManager } from "@/lib/audio/AudioManager";
import { useAudio } from "@/hooks/useAudio";

export function MusicWaveVisualizer() {
  const { unlocked, muted, musicPaused } = useAudio();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dotRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!unlocked) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const freqData = new Uint8Array(new ArrayBuffer(128));
    const timeData = new Uint8Array(new ArrayBuffer(128));

    let rafId = 0;
    let phase = 0;
    let smoothBeat = 0;
    let smoothEnergy = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const drawLayer = (
      width: number,
      height: number,
      centerY: number,
      amp: number,
      freq: number,
      phaseOffset: number,
      color: string,
      lineWidth: number,
      active: boolean
    ) => {
      ctx.beginPath();
      const samples = 48;
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const x = t * width;

        // Taper smoothly at both edges so the wave starts/ends cleanly inside the pill
        const envelope = Math.sin(t * Math.PI);

        // Blend live Web Audio time-domain waveform with smooth harmonic wave
        let waveSample = 0;
        if (active) {
          const idx = Math.min(
            timeData.length - 1,
            Math.floor(t * (timeData.length - 1))
          );
          waveSample = (timeData[idx] - 128) / 128;
        }

        const sine = Math.sin(t * Math.PI * freq + phase + phaseOffset);
        const y =
          centerY +
          envelope * (sine * amp + waveSample * (amp * 0.95 + smoothBeat * 7));

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    };

    const render = () => {
      if (document.hidden) {
        rafId = 0;
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      if (width > 0 && height > 0) {
        ctx.clearRect(0, 0, width, height);

        const { bass, mid, beat, active } = audioManager.getBeatMetrics(
          freqData,
          timeData
        );

        const targetEnergy = active ? Math.min(1, bass * 0.65 + mid * 0.55) : 0;
        smoothEnergy += (targetEnergy - smoothEnergy) * 0.22;
        smoothBeat += (beat - smoothBeat) * 0.3;

        if (!prefersReducedMotion) {
          phase += active ? 0.055 + smoothBeat * 0.09 : 0.015;
        }

        const centerY = height / 2;
        const baseAmp = prefersReducedMotion
          ? 2
          : active
            ? 3.2 + smoothEnergy * 7.5 + smoothBeat * 6.5
            : 1.5;

        // Subtle mirror/ink harmonic
        drawLayer(
          width,
          height,
          centerY,
          baseAmp * 0.55,
          3.2,
          2.1,
          "rgba(11, 14, 20, 0.22)",
          1.35,
          active && !prefersReducedMotion
        );

        // Soft blush harmonic
        drawLayer(
          width,
          height,
          centerY,
          baseAmp * 0.82,
          4.4,
          1.05,
          "rgba(255, 133, 179, 0.72)",
          1.75,
          active && !prefersReducedMotion
        );

        // Primary beat-reactive pink wave
        drawLayer(
          width,
          height,
          centerY,
          baseAmp,
          3.6,
          0,
          "#ff4f97",
          2.2,
          active && !prefersReducedMotion
        );

        if (dotRef.current) {
          const scale = prefersReducedMotion
            ? 1
            : active
              ? 1 + smoothBeat * 0.55
              : 0.85;
          dotRef.current.style.transform = `scale(${scale.toFixed(3)})`;
          dotRef.current.style.opacity = active ? "1" : "0.45";
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    const handleVisibility = () => {
      if (!document.hidden && rafId === 0) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    rafId = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [unlocked, muted, musicPaused]);

  return (
    <AnimatePresence>
      {unlocked && (
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.95 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          aria-hidden="true"
          className="fixed bottom-4 left-4 sm:bottom-6 sm:left-7 z-30 pointer-events-none sky-glass inline-flex items-center gap-2.5 rounded-full px-3.5 py-1.5 shadow-sm"
        >
          <span
            ref={dotRef}
            className="h-2 w-2 rounded-full bg-[#ff4f97] transition-transform duration-75"
          />
          <canvas
            ref={canvasRef}
            className="h-7 w-[140px] sm:w-[176px] block"
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
