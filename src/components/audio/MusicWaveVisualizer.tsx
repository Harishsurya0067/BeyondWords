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

// 3 subtle, slow-moving liquid-glass wave ribbons (15-25% opacity) anchored in the lower horizon
const LIQUID_WAVES: LiquidGlassWave[] = [
  {
    freq: 1.45,
    speedMul: 0.55,
    phaseOffset: 0.5,
    ampScale: 0.85,
    yOffsetRatio: 0.02,
    fillTop: "rgba(255, 255, 255, 0.09)",
    fillBottom: "rgba(144, 213, 255, 0.0)",
    rimColor: "rgba(220, 246, 255, 0.22)",
    rimGlow: "rgba(210, 244, 255, 0.25)",
    rimWidth: 1.3,
    glowBlur: 10,
    waveInfluence: 0.65,
  },
  {
    freq: 1.9,
    speedMul: 0.72,
    phaseOffset: 2.3,
    ampScale: 1.0,
    yOffsetRatio: 0.1,
    fillTop: "rgba(215, 243, 255, 0.11)",
    fillBottom: "rgba(255, 255, 255, 0.0)",
    rimColor: "rgba(255, 255, 255, 0.24)",
    rimGlow: "rgba(225, 248, 255, 0.28)",
    rimWidth: 1.5,
    glowBlur: 12,
    waveInfluence: 0.85,
  },
  {
    freq: 1.25,
    speedMul: 0.62,
    phaseOffset: 4.1,
    ampScale: 0.92,
    yOffsetRatio: 0.18,
    fillTop: "rgba(255, 255, 255, 0.12)",
    fillBottom: "rgba(144, 213, 255, 0.0)",
    rimColor: "rgba(240, 250, 255, 0.2)",
    rimGlow: "rgba(255, 255, 255, 0.22)",
    rimWidth: 1.4,
    glowBlur: 10,
    waveInfluence: 1.0,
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
        const edgePinch = 0.2 + 0.8 * Math.pow(Math.sin(t * Math.PI), 0.7);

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
          0.36 *
          Math.sin(
            t * Math.PI * 2 * (wave.freq * 1.55) -
              phase * wave.speedMul * 0.6 +
              wave.phaseOffset * 1.2
          );

        const amp = baseAmp * wave.ampScale;
        const beatBoost = active ? smoothBeat * 22 * wave.waveInfluence : 0;
        const y =
          centerY +
          edgePinch *
            ((primaryWave + harmonicWave) * amp +
              audioSample * (amp * 0.6 + beatBoost));

        points.push({ x, y });
      }

      // 1. Subtle Translucent Liquid Glass Fill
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

      // 2. Soft Cyan-White Illuminated Rim
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.shadowBlur = active
        ? wave.glowBlur + smoothBeat * 6
        : wave.glowBlur * 0.5;
      ctx.shadowColor = wave.rimGlow;
      ctx.strokeStyle = wave.rimColor;
      ctx.lineWidth = wave.rimWidth + (active ? smoothBeat * 0.35 : 0);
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

        const targetEnergy = active ? Math.min(1, bass * 0.65 + mid * 0.45) : 0;
        smoothEnergy += (targetEnergy - smoothEnergy) * 0.16;
        smoothBeat += (beat - smoothBeat) * 0.24;

        if (!prefersReducedMotion) {
          phase += active ? 0.015 + smoothBeat * 0.028 : 0.006;
        }

        const baseAmp = prefersReducedMotion
          ? 5
          : active
            ? 10 + smoothEnergy * 24 + smoothBeat * 18
            : 6;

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
      className="fixed inset-x-0 bottom-0 h-[34vh] w-full z-[5] pointer-events-none block"
    />
  );
}
