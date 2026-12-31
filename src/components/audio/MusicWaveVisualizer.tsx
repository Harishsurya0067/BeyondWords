"use client";

import React, { useEffect, useRef } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useAudio } from "@/hooks/useAudio";

interface RibbonSpec {
  freq: number;
  speedMul: number;
  phaseOffset: number;
  ampScale: number;
  yOffsetRatio: number;
  color: string;
  glowColor: string;
  glowBlur: number;
  lineWidth: number;
  waveInfluence: number;
}

const RIBBONS: RibbonSpec[] = [
  {
    freq: 1.85,
    speedMul: 0.72,
    phaseOffset: 0.4,
    ampScale: 0.75,
    yOffsetRatio: -0.06,
    color: "rgba(210, 65, 125, 0.28)",
    glowColor: "rgba(255, 79, 151, 0.25)",
    glowBlur: 8,
    lineWidth: 1.2,
    waveInfluence: 0.45,
  },
  {
    freq: 2.35,
    speedMul: 1.05,
    phaseOffset: 1.8,
    ampScale: 0.95,
    yOffsetRatio: 0.04,
    color: "rgba(255, 168, 130, 0.52)",
    glowColor: "rgba(255, 150, 120, 0.45)",
    glowBlur: 14,
    lineWidth: 1.6,
    waveInfluence: 0.75,
  },
  {
    freq: 2.9,
    speedMul: 0.88,
    phaseOffset: 3.1,
    ampScale: 0.85,
    yOffsetRatio: -0.02,
    color: "rgba(240, 234, 255, 0.48)",
    glowColor: "rgba(255, 255, 255, 0.4)",
    glowBlur: 12,
    lineWidth: 1.4,
    waveInfluence: 0.65,
  },
  {
    freq: 2.1,
    speedMul: 1.2,
    phaseOffset: 4.5,
    ampScale: 1.05,
    yOffsetRatio: 0.02,
    color: "rgba(255, 133, 179, 0.65)",
    glowColor: "rgba(255, 79, 151, 0.55)",
    glowBlur: 16,
    lineWidth: 1.85,
    waveInfluence: 0.85,
  },
  {
    freq: 1.6,
    speedMul: 0.95,
    phaseOffset: 2.3,
    ampScale: 1.15,
    yOffsetRatio: 0.0,
    color: "rgba(255, 79, 151, 0.72)",
    glowColor: "rgba(255, 79, 151, 0.65)",
    glowBlur: 18,
    lineWidth: 2.1,
    waveInfluence: 1.0,
  },
  {
    freq: 1.45,
    speedMul: 1.1,
    phaseOffset: 0.0,
    ampScale: 1.0,
    yOffsetRatio: 0.01,
    color: "rgba(255, 255, 255, 0.88)",
    glowColor: "rgba(255, 255, 255, 0.8)",
    glowBlur: 20,
    lineWidth: 2.25,
    waveInfluence: 1.1,
  },
];

export function MusicWaveVisualizer() {
  const { unlocked, muted, musicPaused } = useAudio();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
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

    const drawRibbon = (
      width: number,
      height: number,
      ribbon: RibbonSpec,
      baseAmp: number,
      active: boolean
    ) => {
      const centerY = height * (0.56 + ribbon.yOffsetRatio);
      const samples = 96;

      ctx.save();
      ctx.beginPath();
      ctx.shadowBlur = active ? ribbon.glowBlur + smoothBeat * 10 : ribbon.glowBlur * 0.5;
      ctx.shadowColor = ribbon.glowColor;
      ctx.strokeStyle = ribbon.color;
      ctx.lineWidth = ribbon.lineWidth + (active ? smoothBeat * 0.65 : 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const x = t * width;

        // Taper smoothly toward screen edges so ribbons emerge & exit cleanly
        const edgePinch = 0.16 + 0.84 * Math.pow(Math.sin(t * Math.PI), 0.75);

        let audioSample = 0;
        if (active && !prefersReducedMotion) {
          const idx = Math.min(
            timeData.length - 1,
            Math.floor(t * (timeData.length - 1))
          );
          audioSample = (timeData[idx] - 128) / 128;
        }

        const primaryWave = Math.sin(
          t * Math.PI * 2 * ribbon.freq + phase * ribbon.speedMul + ribbon.phaseOffset
        );
        const harmonicWave =
          0.42 *
          Math.sin(
            t * Math.PI * 2 * (ribbon.freq * 1.65) -
              phase * ribbon.speedMul * 0.7 +
              ribbon.phaseOffset * 1.3
          );

        const amp = baseAmp * ribbon.ampScale;
        const beatBoost = active ? smoothBeat * 34 * ribbon.waveInfluence : 0;
        const y =
          centerY +
          edgePinch *
            ((primaryWave + harmonicWave) * amp + audioSample * (amp * 0.85 + beatBoost));

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }

      ctx.stroke();
      ctx.restore();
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

        const targetEnergy = active ? Math.min(1, bass * 0.7 + mid * 0.5) : 0;
        smoothEnergy += (targetEnergy - smoothEnergy) * 0.18;
        smoothBeat += (beat - smoothBeat) * 0.28;

        if (!prefersReducedMotion) {
          phase += active ? 0.024 + smoothBeat * 0.045 : 0.009;
        }

        const baseAmp = prefersReducedMotion
          ? 6
          : active
            ? 14 + smoothEnergy * 34 + smoothBeat * 28
            : 8;

        for (let i = 0; i < RIBBONS.length; i++) {
          drawRibbon(width, height, RIBBONS[i], baseAmp, active);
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
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-x-0 bottom-0 h-[44vh] w-full z-10 pointer-events-none block"
    />
  );
}
