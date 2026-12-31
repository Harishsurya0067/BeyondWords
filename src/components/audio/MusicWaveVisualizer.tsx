"use client";

import React, { useEffect, useRef } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useAudio } from "@/hooks/useAudio";

interface LiquidGlassWave {
  freq: number;
  speedMul: number;
  phaseOffset: number;
  ampScale: number;
  yOffsetRatio: number;
  fillTop: string;
  fillBottom: string;
  rimColor: string;
  rimGlow: string;
  rimWidth: number;
  glowBlur: number;
  waveInfluence: number;
}

const LIQUID_WAVES: LiquidGlassWave[] = [
  {
    freq: 1.55,
    speedMul: 0.68,
    phaseOffset: 0.4,
    ampScale: 0.85,
    yOffsetRatio: -0.1,
    fillTop: "rgba(255, 255, 255, 0.16)",
    fillBottom: "rgba(144, 213, 255, 0.0)",
    rimColor: "rgba(225, 245, 255, 0.62)",
    rimGlow: "rgba(255, 255, 255, 0.55)",
    rimWidth: 1.4,
    glowBlur: 12,
    waveInfluence: 0.55,
  },
  {
    freq: 2.05,
    speedMul: 0.92,
    phaseOffset: 1.9,
    ampScale: 1.0,
    yOffsetRatio: -0.02,
    fillTop: "rgba(220, 214, 255, 0.14)",
    fillBottom: "rgba(255, 255, 255, 0.0)",
    rimColor: "rgba(232, 224, 255, 0.7)",
    rimGlow: "rgba(215, 235, 255, 0.65)",
    rimWidth: 1.6,
    glowBlur: 15,
    waveInfluence: 0.75,
  },
  {
    freq: 1.75,
    speedMul: 1.12,
    phaseOffset: 3.4,
    ampScale: 1.08,
    yOffsetRatio: 0.05,
    fillTop: "rgba(255, 212, 232, 0.15)",
    fillBottom: "rgba(255, 255, 255, 0.0)",
    rimColor: "rgba(255, 216, 234, 0.72)",
    rimGlow: "rgba(255, 195, 225, 0.55)",
    rimWidth: 1.75,
    glowBlur: 16,
    waveInfluence: 0.9,
  },
  {
    freq: 2.45,
    speedMul: 0.84,
    phaseOffset: 4.8,
    ampScale: 0.92,
    yOffsetRatio: 0.11,
    fillTop: "rgba(255, 255, 255, 0.22)",
    fillBottom: "rgba(215, 243, 255, 0.02)",
    rimColor: "rgba(255, 255, 255, 0.88)",
    rimGlow: "rgba(255, 255, 255, 0.85)",
    rimWidth: 2.1,
    glowBlur: 18,
    waveInfluence: 1.05,
  },
  {
    freq: 1.35,
    speedMul: 1.04,
    phaseOffset: 2.6,
    ampScale: 1.14,
    yOffsetRatio: 0.17,
    fillTop: "rgba(195, 238, 255, 0.2)",
    fillBottom: "rgba(144, 213, 255, 0.0)",
    rimColor: "rgba(255, 255, 255, 0.92)",
    rimGlow: "rgba(210, 244, 255, 0.85)",
    rimWidth: 2.25,
    glowBlur: 20,
    waveInfluence: 1.15,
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

    const drawLiquidWave = (
      width: number,
      height: number,
      wave: LiquidGlassWave,
      baseAmp: number,
      active: boolean
    ) => {
      const centerY = height * (0.48 + wave.yOffsetRatio);
      const samples = 96;
      const points: Array<{ x: number; y: number }> = [];

      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const x = t * width;
        const edgePinch = 0.22 + 0.78 * Math.pow(Math.sin(t * Math.PI), 0.65);

        let audioSample = 0;
        if (active && !prefersReducedMotion) {
          const idx = Math.min(
            timeData.length - 1,
            Math.floor(t * (timeData.length - 1))
          );
          audioSample = (timeData[idx] - 128) / 128;
        }

        const primaryWave = Math.sin(
          t * Math.PI * 2 * wave.freq + phase * wave.speedMul + wave.phaseOffset
        );
        const harmonicWave =
          0.4 *
          Math.sin(
            t * Math.PI * 2 * (wave.freq * 1.6) -
              phase * wave.speedMul * 0.65 +
              wave.phaseOffset * 1.25
          );

        const amp = baseAmp * wave.ampScale;
        const beatBoost = active ? smoothBeat * 30 * wave.waveInfluence : 0;
        const y =
          centerY +
          edgePinch *
            ((primaryWave + harmonicWave) * amp +
              audioSample * (amp * 0.75 + beatBoost));

        points.push({ x, y });
      }

      // 1. Translucent Liquid Glass Sheet Fill
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, centerY - baseAmp, 0, height);
      grad.addColorStop(0, wave.fillTop);
      grad.addColorStop(1, wave.fillBottom);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      // 2. Crisp Luminous Specular Glass Rim
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.shadowBlur = active
        ? wave.glowBlur + smoothBeat * 10
        : wave.glowBlur * 0.55;
      ctx.shadowColor = wave.rimGlow;
      ctx.strokeStyle = wave.rimColor;
      ctx.lineWidth = wave.rimWidth + (active ? smoothBeat * 0.6 : 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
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
          phase += active ? 0.022 + smoothBeat * 0.042 : 0.008;
        }

        const baseAmp = prefersReducedMotion
          ? 6
          : active
            ? 14 + smoothEnergy * 32 + smoothBeat * 26
            : 8;

        for (let i = 0; i < LIQUID_WAVES.length; i++) {
          drawLiquidWave(width, height, LIQUID_WAVES[i], baseAmp, active);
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
      className="fixed inset-x-0 bottom-0 h-[54vh] w-full z-[5] pointer-events-none block"
    />
  );
}
