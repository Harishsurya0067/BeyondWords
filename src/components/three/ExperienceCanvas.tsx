"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, ContactShadows, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import gsap from "gsap";
import { audioManager } from "@/lib/audio/AudioManager";
import type { PhotoDTO } from "@/lib/types";
import { Atmosphere, FloatingHearts } from "./Atmosphere";
import { FloatingFlowerGarden3D } from "./FloatingFlowerGarden3D";

// ==================== ANIMATION CONFIG ====================

/**
 * Central Animation Control Configuration for Beyond Words
 * Adjust timings, counts, speeds, and Red Panda expressions in one place.
 */
export const ANIMATION_CONFIG = {
  timeline: {
    hnyAppearDuration: 1.6,
    hnyFormDelay: 0.35,
    hnyFormDuration: 3.2,
    hnyHoldDuration: 2.0,
    hnyDissolveDuration: 2.0,

    sorryAppearDuration: 2.0,
    sorryTextFormDuration: 2.5,
    sorryTextHoldDuration: 1.35,
    sorryTextDisperseDuration: 1.6,

    sorryPandaFormDuration: 3.0,
    sorryPandaHoldDuration: 1.0,
    sorryTintDuration: 1.35,
    pandaRevealDuration: 2.35,
    sorryAbsorbDuration: 2.1,
    pandaFinalHoldDuration: 2.0,

    questionsFramingDuration: 1.15,
    finaleFramingDuration: 1.8,
  },

  camera: {
    introDistance: 7.6,
    pandaDistance: 5.2,
    finaleDistance: 4.9,
    breatheAmpX: 0.14,
    breatheAmpY: 0.05,
    breatheAmpZ: 0.08,
    lerpSpeed: 0.04,
  },

  words: {
    hnyDesktopCount: 2600,
    hnyMobileCount: 1450,
    sorryDesktopCount: 3400,
    sorryMobileCount: 1850,
    hnyMinScale: 0.62,
    hnyScaleRange: 0.92,
    sorryMinScale: 0.58,
    sorryScaleRange: 0.72,
  },

  panda: {
    gazeFollowSpeed: 2.8,
    breathingSpeed: 1.75,
    breathingIntensity: 0.024,
    sadHeadTiltZ: -0.14,
    happyHeadTiltZ: 0.06,
    sadHeadPitchX: 0.11,
    happyHeadPitchX: -0.02,
    blinkDuration: 0.19,
    blinkMinInterval: 2.6,
    blinkIntervalRange: 2.6,
    doubleBlinkChance: 0.25,
    sadTailSwaySpeed: 1.1,
    happyTailSwaySpeed: 2.2,
    sadTailSwayAmp: 0.08,
    happyTailSwayAmp: 0.18,
  },

  sakura: {
    blossomCount: 5400,
    bedCount: 680,
    petalCount: 96,
    petalBaseSpeedY: 0.28,
    petalSpeedRangeY: 0.28,
    petalSwayAmp: 0.35,
    petalScale: 0.44,
  },

  sparkles: {
    count: 220,
    baseSpeed: 0.25,
    speedRange: 0.6,
    baseSize: 0.14,
    finaleSize: 0.24,
  },
} as const;

export type ExperienceStage = "intro" | "garden_orbit" | "questions" | "final_surprise" | "flower_garden";
export type PandaReaction = "hopeful" | "happy" | "sad" | "listening" | "warm";

export interface ChoreographyState {
  hnyAppear: number;          // 0..1 HAPPY NEW YEAR words appear across screen
  hnyForm: number;            // 0..1 words gather into readable HAPPY NEW YEAR
  hnyDissolve: number;        // 0..1 HAPPY NEW YEAR formation disperses
  sakuraProgress: number;     // 0 = #90D5FF sky, 0.48 = warm sunset + Sakura garden, 1.0 = lavender twilight
  night: number;              // 0..1 twilight turns into moonlit night
  journey: number;            // 0..1 slow walk forward along the garden pathway
  hearts: number;             // 0..1 floating hearts
  orbitAngle: number;         // 0..2π genuine 360° 3D camera orbit angle
  orbitBlend: number;         // 0..1 blend between settled front framing and 360° orbit
  orbitRadius: number;        // orbital camera distance from scene center
  orbitHeight: number;        // orbital camera vertical arc height
  sorryAppear: number;        // 0..1 SORRY words fall like rain at finale
  sorryTextForm: number;
  sorryTextDisperse: number;
  sorryForm: number;
  sorryTint: number;
  sorryAbsorb: number;
  pandaReveal: number;        // 0..1 realistic 3D red panda emerges
  pandaMood: number;          // 0 = sad apologetic, 1 = happy warm finale
  pandaOffsetY: number;       // vertical framing offset
  pandaScale: number;         // scale shift
  finaleProgress: number;     // 0..1 warm finale sparkles & celebration
}

interface ExperienceCanvasProps {
  stage: ExperienceStage;
  currentQuestionIndex?: number;
  pandaReaction?: PandaReaction;
  isRestoredPartial: boolean;
  happyPulseRef: React.MutableRefObject<number>;
  skipSignal: number;
  replaySignal: number;
  onIntroComplete: () => void;
  onOrbitComplete?: () => void;
  onSorryFinaleComplete?: () => void;
  photos?: PhotoDTO[];
  flowerPhotoIndex?: number;
  flowerPaused?: boolean;
  onFlowerPhotoIndexChange?: (idx: number) => void;
  onAllFlowerPhotosViewed?: () => void;
  onFlowerUserInteract?: () => void;
  onPhaseLabel?: (label: string) => void;
}

// ==================== SHARED HELPERS ====================

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function partReveal(globalProgress: number, delay: number, spread = 0.42): number {
  const t = THREE.MathUtils.clamp((globalProgress - delay) / spread, 0, 1);
  return t * t * (3 - 2 * t);
}

// ==================== PROCEDURAL TEXTURES ====================

interface FurPBRSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

function createWordTexture(
  phrase: string,
  options?: { width?: number; height?: number; fontSize?: number; color?: string }
): THREE.CanvasTexture {
  const width = options?.width ?? 512;
  const height = options?.height ?? 112;
  const fontSize = options?.fontSize ?? 58;
  const color = options?.color ?? "#ffffff";

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `500 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
  ctx.shadowColor = "rgba(18, 58, 96, 0.3)";
  ctx.shadowBlur = 7;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2;

  const metrics = ctx.measureText(phrase);
  const maxWidth = width * 0.9;
  if (metrics.width > maxWidth) {
    const scale = maxWidth / metrics.width;
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, 1);
    ctx.fillText(phrase, 0, 2);
    ctx.restore();
  } else {
    ctx.fillText(phrase, width / 2, height / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createFurPBRTextures(
  baseHex: string,
  highlightHex: string,
  shadowHex: string,
  seed: number,
  options?: { repeatX?: number; repeatY?: number }
): FurPBRSet {
  const size = 512;
  const rand = mulberry32(seed);
  const repeatX = options?.repeatX ?? 2;
  const repeatY = options?.repeatY ?? 2;

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d")!;

  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#6e6e6e";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#cfcfcf";
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 14 + rand() * 38;
    const g = aCtx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rand() > 0.5 ? highlightHex + "1f" : shadowHex + "24");
    g.addColorStop(1, "rgba(0,0,0,0)");
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(x, y, rad, 0, Math.PI * 2);
    aCtx.fill();
  }

  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 12 + rand() * 26;
    const sway = (rand() - 0.5) * 6;
    const lw = 0.7 + rand() * 1.45;
    const tone = rand();
    const color = tone < 0.3 ? shadowHex : tone < 0.76 ? baseHex : highlightHex;

    aCtx.strokeStyle = color;
    aCtx.globalAlpha = 0.35 + rand() * 0.48;
    aCtx.lineWidth = lw;
    aCtx.lineCap = "round";
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.quadraticCurveTo(x + sway * 0.5, y + len * 0.5, x + sway, y + len);
    aCtx.stroke();

    const bumpVal = Math.floor(110 + tone * 135);
    bCtx.strokeStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
    bCtx.globalAlpha = 0.45;
    bCtx.lineWidth = lw * 0.9;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + sway, y + len);
    bCtx.stroke();

    const roughVal = Math.floor(175 + (1 - tone) * 65);
    rCtx.strokeStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
    rCtx.globalAlpha = 0.38;
    rCtx.lineWidth = lw;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + sway, y + len);
    rCtx.stroke();
  }

  aCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  rCtx.globalAlpha = 1;

  const configure = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = 4;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  const map = configure(albedoCanvas, true);
  const bumpMap = configure(bumpCanvas, false);
  const roughnessMap = configure(roughCanvas, false);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

function createFurShellAlphaTexture(seed = 909): THREE.CanvasTexture {
  const size = 256;
  const rand = mulberry32(seed);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.0 + rand() * 2.2;
    const lum = Math.floor(205 + rand() * 50);
    ctx.fillStyle = `rgba(${lum},${lum},${lum},${0.45 + rand() * 0.5})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (1.2 + rand() * 1.1), (rand() - 0.5) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.needsUpdate = true;
  return tex;
}

function createFaceMaskTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const rand = mulberry32(4242);

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#9e3f18");
  grad.addColorStop(0.35, "#c55622");
  grad.addColorStop(0.7, "#b6491b");
  grad.addColorStop(1, "#7a2c11");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const drawSoftOval = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string,
    rot = 0,
    alpha = 1
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(0.72, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawSoftOval(214, 196, 26, 16, "#fbf1e3", -0.28, 0.96);
  drawSoftOval(298, 196, 26, 16, "#fbf1e3", 0.28, 0.96);
  drawSoftOval(190, 290, 58, 44, "#fff6eb", -0.22, 0.97);
  drawSoftOval(322, 290, 58, 44, "#fff6eb", 0.22, 0.97);
  drawSoftOval(256, 308, 44, 34, "#fff6eb", 0, 0.97);
  drawSoftOval(256, 342, 34, 24, "#f6e7d4", 0, 0.9);
  drawSoftOval(222, 286, 13, 46, "#6f250d", 0.18, 0.85);
  drawSoftOval(290, 286, 13, 46, "#6f250d", -0.18, 0.85);
  drawSoftOval(256, 152, 68, 36, "#8c3211", 0, 0.55);

  for (let i = 0; i < 4200; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const px = ctx.getImageData(Math.min(511, Math.floor(x)), Math.min(511, Math.floor(y)), 1, 1).data;
    const bright = rand() > 0.5 ? 16 : -16;
    const r = Math.min(255, Math.max(0, px[0] + bright));
    const g = Math.min(255, Math.max(0, px[1] + bright));
    const b = Math.min(255, Math.max(0, px[2] + bright));
    ctx.strokeStyle = `rgba(${r},${g},${b},0.42)`;
    ctx.lineWidth = 0.8 + rand() * 1.1;
    const ang = Math.atan2(y - 240, x - 256);
    const len = 6 + rand() * 10;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createEyeIrisTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const rand = mulberry32(777);

  ctx.fillStyle = "#160d09";
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const g = ctx.createRadialGradient(cx, cy, 18, cx, cy, 118);
  g.addColorStop(0, "#090504");
  g.addColorStop(0.45, "#23120b");
  g.addColorStop(0.75, "#4c2716");
  g.addColorStop(0.92, "#2a140a");
  g.addColorStop(1, "#0d0604");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 120, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2;
    ctx.strokeStyle = rand() > 0.5 ? "rgba(130, 72, 42, 0.25)" : "rgba(15, 7, 4, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
    ctx.lineTo(cx + Math.cos(a) * (88 + rand() * 24), cy + Math.sin(a) * (88 + rand() * 24));
    ctx.stroke();
  }

  ctx.fillStyle = "#040202";
  ctx.beginPath();
  ctx.arc(cx, cy, 46, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPlacardTexture(
  title: "HAPPY NEW YEAR" | "SORRY" | "THANK YOU",
  subtitle?: string
): THREE.CanvasTexture {
  const width = 1024;
  const height = 560;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const rand = mulberry32(title === "SORRY" ? 1313 : title === "HAPPY NEW YEAR" ? 2027 : 2424);

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#fffdf9");
  bg.addColorStop(0.5, "#fbf5ea");
  bg.addColorStop(1, "#f2e7d5");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < 1200; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const alpha = 0.02 + rand() * 0.035;
    ctx.fillStyle = rand() > 0.5 ? `rgba(120,86,56,${alpha})` : `rgba(255,255,255,${alpha * 2})`;
    ctx.fillRect(x, y, 2 + rand() * 6, 1 + rand() * 1.5);
  }

  ctx.save();
  ctx.strokeStyle = title === "SORRY" ? "rgba(181, 73, 27, 0.34)" : "rgba(232, 68, 134, 0.38)";
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 12]);
  ctx.strokeRect(38, 38, width - 76, height - 76);
  ctx.restore();

  ctx.strokeStyle = "rgba(72, 42, 24, 0.22)";
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  const pins = [[64, 64], [width - 64, 64], [64, height - 64], [width - 64, height - 64]];
  for (const [px, py] of pins) {
    ctx.fillStyle = "#c98b55";
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f2c99b";
    ctx.beginPath();
    ctx.arc(px - 2.5, py - 2.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#0b0e14";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (title === "HAPPY NEW YEAR") {
    ctx.font = `700 92px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.fillText("HAPPY", width / 2, height / 2 - 72, width - 150);
    ctx.fillText("NEW YEAR", width / 2, height / 2 + 26, width - 150);
    if (subtitle) {
      ctx.fillStyle = "#b81d60";
      ctx.font = `italic 500 40px "Playfair Display", Georgia, serif`;
      ctx.fillText(subtitle, width / 2, height / 2 + 128);
    }
  } else {
    const fontSize = title === "SORRY" ? 210 : 128;
    ctx.font = `700 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.fillText(title, width / 2, subtitle ? height / 2 - 22 : height / 2 + 8);

    if (subtitle) {
      ctx.fillStyle = title === "SORRY" ? "#7e3b20" : "#b81d60";
      ctx.font = `italic 500 44px "Playfair Display", Georgia, serif`;
      ctx.fillText(subtitle, width / 2, height / 2 + 114);
    }
  }

  const hx = width / 2;
  const hy = height - 88;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.fillStyle = title === "SORRY" ? "#e0587e" : "#ff4f97";
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.bezierCurveTo(-22, -4, -22, -22, 0, -10);
  ctx.bezierCurveTo(22, -22, 22, -4, 0, 12);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.4, "rgba(255,244,230,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// ==================== TARGET SAMPLERS ====================

interface TextFormationData {
  positions: Float32Array;
  count: number;
}

function sampleHappyNewYearTargets(count: number): TextFormationData {
  const width = 1280;
  const height = 560;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if ("letterSpacing" in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "10px";
  }
  ctx.font = `800 228px "Space Grotesk", "Inter", Arial Black, system-ui, sans-serif`;
  ctx.fillText("HAPPY", width / 2, height * 0.3);
  ctx.font = `800 192px "Space Grotesk", "Inter", Arial Black, system-ui, sans-serif`;
  ctx.fillText("NEW YEAR", width / 2, height * 0.72);

  const img = ctx.getImageData(0, 0, width, height).data;
  const pixels: Array<[number, number]> = [];
  // Stratified 4px grid prevents messy overlapping clusters while keeping crisp letter silhouettes
  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      if (img[(y * width + x) * 4 + 3] > 120) pixels.push([x, y]);
    }
  }

  const rand = mulberry32(2027);
  // Deterministic Fisher-Yates shuffle so words distribute evenly across all letters
  for (let i = pixels.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = pixels[i];
    pixels[i] = pixels[j];
    pixels[j] = tmp;
  }

  const positions = new Float32Array(count * 3);
  const worldWidth = 10.6;
  const worldHeight = worldWidth * (height / width);

  for (let i = 0; i < count; i++) {
    const pick =
      pixels.length > 0
        ? pixels[i % pixels.length]
        : [width / 2, height / 2];
    const nx = (pick[0] + (rand() - 0.5) * 1.4) / width - 0.5;
    const ny = 0.5 - (pick[1] + (rand() - 0.5) * 1.4) / height;
    positions[i * 3] = nx * worldWidth;
    positions[i * 3 + 1] = ny * worldHeight + 0.14;
    positions[i * 3 + 2] = (rand() - 0.5) * 0.36;
  }
  return { positions, count };
}

function sampleSorryTextTargets(count: number): TextFormationData {
  const width = 960;
  const height = 340;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 220px "Space Grotesk", "Inter", Arial Black, system-ui, sans-serif`;
  ctx.fillText("SORRY", width / 2, height / 2);

  const img = ctx.getImageData(0, 0, width, height).data;
  const pixels: Array<[number, number]> = [];
  for (let y = 0; y < height; y += 3) {
    for (let x = 0; x < width; x += 3) {
      if (img[(y * width + x) * 4 + 3] > 110) pixels.push([x, y]);
    }
  }

  const rand = mulberry32(3031);
  const positions = new Float32Array(count * 3);
  const worldWidth = 7.4;
  const worldHeight = worldWidth * (height / width);

  for (let i = 0; i < count; i++) {
    const pick = pixels.length > 0 ? pixels[Math.floor(rand() * pixels.length)] : [width / 2, height / 2];
    const nx = (pick[0] + (rand() - 0.5) * 2.2) / width - 0.5;
    const ny = 0.5 - (pick[1] + (rand() - 0.5) * 2.2) / height;
    positions[i * 3] = nx * worldWidth;
    positions[i * 3 + 1] = ny * worldHeight + 0.28;
    positions[i * 3 + 2] = (rand() - 0.5) * 0.35;
  }
  return { positions, count };
}

interface PandaFormationData {
  positions: Float32Array;
  colors: Float32Array;
  count: number;
}

function samplePandaSurfaceTargets(count: number): PandaFormationData {
  const rand = mulberry32(5150);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const RUST = [0.79, 0.34, 0.13];
  const RUST_DEEP = [0.58, 0.21, 0.08];
  const CREAM = [0.98, 0.94, 0.87];
  const ESPRESSO = [0.19, 0.11, 0.08];
  const PLACARD = [0.96, 0.92, 0.84];

  const writePoint = (i: number, x: number, y: number, z: number, rgb: number[]) => {
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    const v = (rand() - 0.5) * 0.08;
    colors[i * 3] = Math.min(1, Math.max(0, rgb[0] + v));
    colors[i * 3 + 1] = Math.min(1, Math.max(0, rgb[1] + v * 0.8));
    colors[i * 3 + 2] = Math.min(1, Math.max(0, rgb[2] + v * 0.6));
  };

  const sampleEllipsoid = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const shell = 0.86 + rand() * 0.22;
    const sp = Math.sin(phi);
    return [cx + rx * shell * sp * Math.cos(theta), cy + ry * shell * Math.cos(phi), cz + rz * shell * sp * Math.sin(theta)];
  };

  for (let i = 0; i < count; i++) {
    const r = rand();
    if (r < 0.29) {
      const [x, y, z] = sampleEllipsoid(0, 0.92, 0.12, 0.72, 0.61, 0.62);
      const isCheekCream = z > 0.36 && y > 0.66 && y < 1.0 && Math.abs(x) > 0.22;
      const isBrowCream = z > 0.52 && y > 1.08 && y < 1.24 && Math.abs(x) > 0.12 && Math.abs(x) < 0.36;
      const isMuzzle = z > 0.52 && y > 0.68 && y < 0.9 && Math.abs(x) < 0.26;
      writePoint(i, x, y, z, isCheekCream || isBrowCream || isMuzzle ? CREAM : RUST);
    } else if (r < 0.39) {
      const side = rand() > 0.5 ? 1 : -1;
      const [x, y, z] = sampleEllipsoid(side * 0.56, 1.46, 0.04, 0.22, 0.27, 0.12);
      const isInner = z > 0.08 && Math.abs(x - side * 0.54) < 0.13 && y < 1.56;
      writePoint(i, x, y, z, isInner ? CREAM : y > 1.58 ? ESPRESSO : RUST_DEEP);
    } else if (r < 0.66) {
      const [x, y, z] = sampleEllipsoid(0, -0.18, -0.05, 0.68, 0.84, 0.6);
      const isBelly = z > 0.28 && y < 0.25 && Math.abs(x) < 0.44;
      writePoint(i, x, y, z, isBelly ? ESPRESSO : RUST);
    } else if (r < 0.74) {
      const side = rand() > 0.5 ? 1 : -1;
      const [x, y, z] = sampleEllipsoid(side * 0.52, -0.06, 0.44, 0.21, 0.36, 0.26);
      writePoint(i, x, y, z, y < -0.16 ? ESPRESSO : RUST_DEEP);
    } else if (r < 0.81) {
      const side = rand() > 0.5 ? 1 : -1;
      const [x, y, z] = sampleEllipsoid(side * 0.46, -0.92, 0.24, 0.26, 0.22, 0.34);
      writePoint(i, x, y, z, ESPRESSO);
    } else if (r < 0.85) {
      const px = (rand() - 0.5) * 1.18;
      const py = -0.08 + (rand() - 0.5) * 0.62;
      const pz = 0.78 + (rand() - 0.5) * 0.04;
      writePoint(i, px, py, pz, PLACARD);
    } else {
      const t = rand();
      const angle = t * Math.PI * 0.82;
      const tx = 0.42 + Math.sin(angle) * 1.25;
      const ty = -0.78 + t * 0.68 - Math.cos(angle * 2) * 0.14;
      const tz = -0.58 - Math.sin(t * Math.PI) * 0.34;
      const radius = 0.2 + Math.sin(t * Math.PI * 0.88) * 0.18;
      const phi = rand() * Math.PI * 2;
      const off = radius * (0.75 + rand() * 0.32);
      const px = tx + Math.cos(phi) * off * 0.55;
      const py = ty + Math.sin(phi) * off;
      const pz = tz + Math.cos(phi) * off * 0.85;
      const ringIdx = Math.floor(t * 7);
      writePoint(i, px, py, pz, t > 0.88 || ringIdx % 2 === 1 ? ESPRESSO : RUST);
    }
  }
  return { positions, colors, count };
}

// ==================== WORD CLOUD ENGINE ====================

const HNY_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aStartPos;
  attribute vec3 aTargetPos;
  attribute vec3 aDissolveDir;
  attribute float aScale;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aDelay;

  uniform float uTime;
  uniform float uAppear;
  uniform float uForm;
  uniform float uDissolve;
  uniform float uFinaleOrbit;
  uniform vec2 uCursor;

  varying vec2 vUv;
  varying float vAlpha;
  varying float vHighlight;
  varying float vDepthShade;

  float easeInOutCubic(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
  }

  void main() {
    vUv = uv;
    float localForm = clamp((uForm - aDelay * 0.42) / max(0.001, 1.0 - aDelay * 0.42), 0.0, 1.0);
    float formEased = easeInOutCubic(localForm);
    float localDissolve = clamp((uDissolve - aDelay * 0.35) / max(0.001, 1.0 - aDelay * 0.35), 0.0, 1.0);
    float dissolveEased = easeInOutCubic(localDissolve);

    float driftAmp = mix(0.95, 0.06, formEased);
    vec3 drift = vec3(
      sin(uTime * aSpeed * 0.65 + aPhase) * 0.8 + cos(uTime * 0.3 + aPhase * 1.7) * 0.35,
      cos(uTime * aSpeed * 0.55 + aPhase * 1.3) * 0.55,
      sin(uTime * aSpeed * 0.4 + aPhase * 0.8) * 0.45
    ) * driftAmp;

    float arc = sin(formEased * 3.14159265) * 1.1;
    vec3 swirlOffset = vec3(
      sin(aPhase + formEased * 3.2) * arc,
      cos(aPhase * 1.3 + formEased * 2.4) * arc * 0.6,
      sin(aPhase * 2.1) * arc * 0.8
    );

    vec3 pos = mix(aStartPos, aTargetPos, formEased) + drift + swirlOffset;
    pos += aDissolveDir * dissolveEased * (5.2 + aSpeed * 2.2);

    // Fluid cursor-breeze interaction: nearby HAPPY NEW YEAR words flow gently around the cursor
    vec2 toWord = pos.xy - uCursor;
    float cDist = length(toWord);
    float cInfluence = smoothstep(2.4, 0.0, cDist);
    vec2 cDir = cDist > 0.001 ? toWord / cDist : vec2(0.0, 1.0);
    pos.xy += cDir * cInfluence * mix(1.05, 0.42, formEased);
    pos.z += cInfluence * 0.45;

    if (uFinaleOrbit > 0.001) {
      float ang = aPhase + uTime * (0.08 + aSpeed * 0.05);
      float rad = 4.6 + fract(aDelay * 7.1) * 3.4;
      vec3 orbitPos = vec3(cos(ang) * rad, sin(ang * 0.6 + aPhase) * 2.2 + 0.6, -3.2 - fract(aPhase) * 2.5);
      pos = mix(pos, orbitPos, smoothstep(0.0, 1.0, uFinaleOrbit));
    }

    float tilt = mix(sin(uTime * aSpeed + aPhase) * 0.44, sin(uTime * aSpeed * 1.2 + aPhase) * 0.085, formEased) + dissolveEased * aDelay * 1.2;
    float ct = cos(tilt);
    float st = sin(tilt);
    float flexBreath = 1.0 + 0.07 * sin(uTime * aSpeed * 1.4 + aPhase);
    vec2 localQuad = position.xy * aScale * mix(1.48, 0.66, formEased) * flexBreath * (1.0 - 0.15 * dissolveEased);
    if (uFinaleOrbit > 0.001) localQuad *= mix(1.0, 1.1, uFinaleOrbit);
    vec2 rotated = vec2(localQuad.x * ct - localQuad.y * st, localQuad.x * st + localQuad.y * ct);

    vec4 mvPos = viewMatrix * modelMatrix * vec4(pos, 1.0);
    mvPos.xy += rotated;
    gl_Position = projectionMatrix * mvPos;

    // Subtle light sweep across the formed HAPPY NEW YEAR letters + subtle icy-cyan/white edge highlights
    float sweepPos = mix(-7.5, 7.5, fract(uTime * 0.22));
    float sweep = exp(-pow((pos.x - sweepPos) * 0.72, 2.0)) * smoothstep(0.75, 1.0, formEased) * (1.0 - localDissolve);
    float rimHighlight = step(0.88, fract(aDelay * 13.7)) * 0.22;
    vHighlight = clamp(sweep * 0.55 + rimHighlight, 0.0, 0.65);
    vDepthShade = clamp((pos.z + 0.3) * 1.4, 0.0, 1.0);

    float baseFade = smoothstep(0.0, 1.0, clamp((uAppear - aDelay * 0.55) / 0.45, 0.0, 1.0));
    float dissolveFade = 1.0 - smoothstep(0.18, 0.96, localDissolve);
    float finaleFade = uFinaleOrbit * 0.28 * (0.65 + 0.35 * sin(uTime * 0.8 + aPhase));
    vAlpha = max(baseFade * dissolveFade * mix(0.84, 0.98, formEased), finaleFade);
  }
`;

const HNY_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vHighlight;
  varying float vDepthShade;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float alpha = tex.a * vAlpha;
    if (alpha < 0.03) discard;
    // Bold white (#FFFFFF) with subtle 3D depth shading and delicate icy-cyan highlights
    vec3 backWhite = vec3(0.86, 0.94, 1.0);
    vec3 pureWhite = vec3(1.0, 1.0, 1.0);
    vec3 icyCyan = vec3(0.82, 0.96, 1.0);
    vec3 baseCol = mix(backWhite, pureWhite, vDepthShade);
    vec3 col = mix(baseCol, icyCyan, vHighlight * 0.25);
    gl_FragColor = vec4(col, alpha);
  }
`;

const SORRY_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aStartPos;
  attribute vec3 aTextTargetPos;
  attribute vec3 aTargetPos;
  attribute vec3 aFurColor;
  attribute float aScale;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aDelay;

  uniform float uTime;
  uniform float uAppear;
  uniform float uTextForm;
  uniform float uTextDisperse;
  uniform float uForm;
  uniform float uTint;
  uniform float uAbsorb;
  uniform float uPandaOffsetY;
  uniform float uPandaScale;
  uniform vec2 uCursor;

  varying vec2 vUv;
  varying float vAlpha;
  varying vec3 vColor;

  float easeInOutQuart(float t) {
    return t < 0.5 ? 8.0 * t * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 4.0) / 2.0;
  }

  void main() {
    vUv = uv;
    float localAppear = smoothstep(0.0, 1.0, clamp((uAppear - aDelay * 0.45) / 0.55, 0.0, 1.0));

    // Gentle falling SORRY rain across the sky at the final stage (never combines into headline text)
    float spanY = 10.8;
    float rainSpeed = 0.62 + aSpeed * 0.52;
    float rainY = 5.4 - mod(uTime * rainSpeed + (aPhase + aDelay * 6.2831) * 1.9, spanY);
    float rainX = aStartPos.x * 0.72 + sin(uTime * (0.45 + aSpeed * 0.22) + aPhase) * 0.55;
    float rainZ = aStartPos.z * 0.65 - 0.6;

    vec3 pos = vec3(rainX, rainY, rainZ);

    // Subtle cursor-breeze parting as SORRY rain falls past the cursor
    vec2 toWordS = pos.xy - uCursor;
    float cDistS = length(toWordS);
    float cInfS = smoothstep(2.2, 0.0, cDistS);
    vec2 cDirS = cDistS > 0.001 ? toWordS / cDistS : vec2(0.0, 1.0);
    pos.xy += cDirS * cInfS * 0.75;
    pos.z += cInfS * 0.35;

    float tilt = sin(uTime * aSpeed * 0.9 + aPhase) * 0.24;
    float ct = cos(tilt);
    float st = sin(tilt);
    float flexBreathS = 1.0 + 0.06 * sin(uTime * aSpeed * 1.2 + aPhase);
    vec2 localQuad = position.xy * aScale * 1.18 * flexBreathS;
    vec2 rotated = vec2(localQuad.x * ct - localQuad.y * st, localQuad.x * st + localQuad.y * ct);

    vec4 mvPos = viewMatrix * modelMatrix * vec4(pos, 1.0);
    mvPos.xy += rotated;
    gl_Position = projectionMatrix * mvPos;

    float edgeFadeY = smoothstep(-5.4, -3.6, rainY) * (1.0 - smoothstep(3.8, 5.4, rainY));
    vec3 whiteRain = mix(vec3(0.86, 0.95, 1.0), vec3(1.0, 1.0, 1.0), clamp((pos.z + 2.5) * 0.25, 0.0, 1.0));
    vColor = whiteRain;
    vAlpha = localAppear * edgeFadeY * (0.55 + 0.38 * fract(aDelay * 7.3));
  }
`;

const SORRY_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float alpha = tex.a * vAlpha;
    if (alpha < 0.03) discard;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

function WordCloudEngine({ choreography }: { choreography: React.MutableRefObject<ChoreographyState> }) {
  const hnyMatRef = useRef<THREE.ShaderMaterial>(null);
  const sorryMatRef = useRef<THREE.ShaderMaterial>(null);
  const cursorSmooth = useRef(new THREE.Vector2(99, 99));
  const { size, pointer, viewport } = useThree();
  const isCompact = size.width < 768;

  const { hnyGeometry, hnyTexture, sorryGeometry, sorryTexture } = useMemo(() => {
    const hCount = ANIMATION_CONFIG.words.hnyDesktopCount;
    const sCount = ANIMATION_CONFIG.words.sorryDesktopCount;

    const hnyTex = createWordTexture("HAPPY NEW YEAR", { width: 512, height: 100, fontSize: 54, color: "#ffffff" });
    const sorryTex = createWordTexture("SORRY", { width: 320, height: 108, fontSize: 72, color: "#ffffff" });

    const hnyTargets = sampleHappyNewYearTargets(hCount);
    const hnyRand = mulberry32(101);
    const hnyGeo = new THREE.InstancedBufferGeometry();
    const baseHnyPlane = new THREE.PlaneGeometry(0.46, 0.095);
    hnyGeo.index = baseHnyPlane.index;
    hnyGeo.attributes.position = baseHnyPlane.attributes.position;
    hnyGeo.attributes.uv = baseHnyPlane.attributes.uv;

    const hnyStart = new Float32Array(hCount * 3);
    const hnyDissolve = new Float32Array(hCount * 3);
    const hnyScale = new Float32Array(hCount);
    const hnyPhase = new Float32Array(hCount);
    const hnySpeed = new Float32Array(hCount);
    const hnyDelay = new Float32Array(hCount);

    for (let i = 0; i < hCount; i++) {
      hnyStart[i * 3] = (hnyRand() - 0.5) * 20;
      hnyStart[i * 3 + 1] = (hnyRand() - 0.5) * 12;
      hnyStart[i * 3 + 2] = (hnyRand() - 0.5) * 10 - 1.2;
      const ang = hnyRand() * Math.PI * 2;
      hnyDissolve[i * 3] = Math.cos(ang);
      hnyDissolve[i * 3 + 1] = (hnyRand() - 0.5) * 1.4;
      hnyDissolve[i * 3 + 2] = Math.sin(ang) * 0.75;
      hnyScale[i] = ANIMATION_CONFIG.words.hnyMinScale + hnyRand() * ANIMATION_CONFIG.words.hnyScaleRange;
      hnyPhase[i] = hnyRand() * Math.PI * 2;
      hnySpeed[i] = 0.55 + hnyRand() * 1.15;
      hnyDelay[i] = hnyRand();
    }

    hnyGeo.setAttribute("aStartPos", new THREE.InstancedBufferAttribute(hnyStart, 3));
    hnyGeo.setAttribute("aTargetPos", new THREE.InstancedBufferAttribute(hnyTargets.positions, 3));
    hnyGeo.setAttribute("aDissolveDir", new THREE.InstancedBufferAttribute(hnyDissolve, 3));
    hnyGeo.setAttribute("aScale", new THREE.InstancedBufferAttribute(hnyScale, 1));
    hnyGeo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(hnyPhase, 1));
    hnyGeo.setAttribute("aSpeed", new THREE.InstancedBufferAttribute(hnySpeed, 1));
    hnyGeo.setAttribute("aDelay", new THREE.InstancedBufferAttribute(hnyDelay, 1));
    hnyGeo.instanceCount = hCount;

    const sorryTextData = sampleSorryTextTargets(sCount);
    const pandaData = samplePandaSurfaceTargets(sCount);
    const sRand = mulberry32(202);
    const sGeo = new THREE.InstancedBufferGeometry();
    const baseSorryPlane = new THREE.PlaneGeometry(0.26, 0.09);
    sGeo.index = baseSorryPlane.index;
    sGeo.attributes.position = baseSorryPlane.attributes.position;
    sGeo.attributes.uv = baseSorryPlane.attributes.uv;

    const sStart = new Float32Array(sCount * 3);
    const sScale = new Float32Array(sCount);
    const sPhase = new Float32Array(sCount);
    const sSpeed = new Float32Array(sCount);
    const sDelay = new Float32Array(sCount);

    for (let i = 0; i < sCount; i++) {
      const radius = 5.5 + sRand() * 8.5;
      const theta = sRand() * Math.PI * 2;
      const phi = (sRand() - 0.5) * Math.PI * 0.78;
      sStart[i * 3] = Math.cos(theta) * Math.cos(phi) * radius * 1.2;
      sStart[i * 3 + 1] = Math.sin(phi) * radius * 0.75;
      sStart[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * radius * 0.7;
      sScale[i] = ANIMATION_CONFIG.words.sorryMinScale + sRand() * ANIMATION_CONFIG.words.sorryScaleRange;
      sPhase[i] = sRand() * Math.PI * 2;
      sSpeed[i] = 0.6 + sRand() * 1.2;
      sDelay[i] = sRand();
    }

    sGeo.setAttribute("aStartPos", new THREE.InstancedBufferAttribute(sStart, 3));
    sGeo.setAttribute("aTextTargetPos", new THREE.InstancedBufferAttribute(sorryTextData.positions, 3));
    sGeo.setAttribute("aTargetPos", new THREE.InstancedBufferAttribute(pandaData.positions, 3));
    sGeo.setAttribute("aFurColor", new THREE.InstancedBufferAttribute(pandaData.colors, 3));
    sGeo.setAttribute("aScale", new THREE.InstancedBufferAttribute(sScale, 1));
    sGeo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(sPhase, 1));
    sGeo.setAttribute("aSpeed", new THREE.InstancedBufferAttribute(sSpeed, 1));
    sGeo.setAttribute("aDelay", new THREE.InstancedBufferAttribute(sDelay, 1));
    sGeo.instanceCount = sCount;

    return { hnyGeometry: hnyGeo, hnyTexture: hnyTex, sorryGeometry: sGeo, sorryTexture: sorryTex };
  }, []);

  useEffect(() => {
    hnyGeometry.instanceCount = isCompact
      ? ANIMATION_CONFIG.words.hnyMobileCount
      : ANIMATION_CONFIG.words.hnyDesktopCount;
    sorryGeometry.instanceCount = isCompact
      ? ANIMATION_CONFIG.words.sorryMobileCount
      : ANIMATION_CONFIG.words.sorryDesktopCount;
  }, [isCompact, hnyGeometry, sorryGeometry]);

  useEffect(() => {
    return () => {
      hnyGeometry.dispose();
      hnyTexture.dispose();
      sorryGeometry.dispose();
      sorryTexture.dispose();
    };
  }, [hnyGeometry, hnyTexture, sorryGeometry, sorryTexture]);

  useFrame((state, rawDelta) => {
    const c = choreography.current;
    const t = state.clock.elapsedTime;
    const dt = Math.min(rawDelta, 0.05);
    const targetX = (pointer.x * viewport.width) * 0.52;
    const targetY = (pointer.y * viewport.height) * 0.52;
    cursorSmooth.current.x = THREE.MathUtils.lerp(cursorSmooth.current.x, targetX, dt * 8.0);
    cursorSmooth.current.y = THREE.MathUtils.lerp(cursorSmooth.current.y, targetY, dt * 8.0);

    if (hnyMatRef.current) {
      hnyMatRef.current.uniforms.uTime.value = t;
      hnyMatRef.current.uniforms.uAppear.value = c.hnyAppear;
      hnyMatRef.current.uniforms.uForm.value = c.hnyForm;
      hnyMatRef.current.uniforms.uDissolve.value = c.hnyDissolve;
      hnyMatRef.current.uniforms.uFinaleOrbit.value = c.finaleProgress;
      hnyMatRef.current.uniforms.uCursor.value.copy(cursorSmooth.current);
    }
    if (sorryMatRef.current) {
      sorryMatRef.current.uniforms.uTime.value = t;
      sorryMatRef.current.uniforms.uAppear.value = c.sorryAppear;
      sorryMatRef.current.uniforms.uTextForm.value = c.sorryTextForm;
      sorryMatRef.current.uniforms.uTextDisperse.value = c.sorryTextDisperse;
      sorryMatRef.current.uniforms.uForm.value = c.sorryForm;
      sorryMatRef.current.uniforms.uTint.value = c.sorryTint;
      sorryMatRef.current.uniforms.uAbsorb.value = c.sorryAbsorb;
      sorryMatRef.current.uniforms.uPandaOffsetY.value = c.pandaOffsetY;
      sorryMatRef.current.uniforms.uPandaScale.value = c.pandaScale;
      sorryMatRef.current.uniforms.uCursor.value.copy(cursorSmooth.current);
    }
  });

  const hnyUniforms = useMemo(
    () => ({ uMap: { value: hnyTexture }, uTime: { value: 0 }, uAppear: { value: 0 }, uForm: { value: 0 }, uDissolve: { value: 0 }, uFinaleOrbit: { value: 0 }, uCursor: { value: new THREE.Vector2(99, 99) } }),
    [hnyTexture]
  );
  const sorryUniforms = useMemo(
    () => ({ uMap: { value: sorryTexture }, uTime: { value: 0 }, uAppear: { value: 0 }, uTextForm: { value: 0 }, uTextDisperse: { value: 0 }, uForm: { value: 0 }, uTint: { value: 0 }, uAbsorb: { value: 0 }, uPandaOffsetY: { value: 0 }, uPandaScale: { value: 1 }, uCursor: { value: new THREE.Vector2(99, 99) } }),
    [sorryTexture]
  );

  return (
    <group>
      <mesh geometry={hnyGeometry} frustumCulled={false}>
        <shaderMaterial ref={hnyMatRef} uniforms={hnyUniforms} vertexShader={HNY_VERTEX_SHADER} fragmentShader={HNY_FRAGMENT_SHADER} transparent depthWrite={false} />
      </mesh>
      <mesh geometry={sorryGeometry} frustumCulled={false}>
        <shaderMaterial ref={sorryMatRef} uniforms={sorryUniforms} vertexShader={SORRY_VERTEX_SHADER} fragmentShader={SORRY_FRAGMENT_SHADER} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

// ==================== REALISTIC 3D RED PANDA ====================

function RedPanda({
  choreography,
  happyPulseRef,
  isFinale,
  reaction = "hopeful",
  questionIndex = 0,
}: {
  choreography: React.MutableRefObject<ChoreographyState>;
  happyPulseRef: React.MutableRefObject<number>;
  isFinale: boolean;
  reaction?: PandaReaction;
  questionIndex?: number;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const bodyGroupRef = useRef<THREE.Group>(null);
  const headGroupRef = useRef<THREE.Group>(null);
  const earLRef = useRef<THREE.Group>(null);
  const earRRef = useRef<THREE.Group>(null);
  const tailGroupRef = useRef<THREE.Group>(null);
  const tailMidRef = useRef<THREE.Group>(null);
  const tailTipRef = useRef<THREE.Group>(null);
  const placardGroupRef = useRef<THREE.Group>(null);
  const eyeLidUpperL = useRef<THREE.Mesh>(null);
  const eyeLidUpperR = useRef<THREE.Mesh>(null);
  const eyeLidLowerL = useRef<THREE.Mesh>(null);
  const eyeLidLowerR = useRef<THREE.Mesh>(null);
  const browLRef = useRef<THREE.Mesh>(null);
  const browRRef = useRef<THREE.Mesh>(null);
  const tearLRef = useRef<THREE.Mesh>(null);
  const tearRRef = useRef<THREE.Mesh>(null);
  const placardFrontMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const bodyMatRefs = useRef<Array<THREE.Material | null>>([]);
  const headMatRefs = useRef<Array<THREE.Material | null>>([]);
  const earMatRefs = useRef<Array<THREE.Material | null>>([]);
  const limbMatRefs = useRef<Array<THREE.Material | null>>([]);
  const tailMatRefs = useRef<Array<THREE.Material | null>>([]);

  const blinkState = useRef({ nextBlink: 2.2, timer: 0, closing: false, value: 0, doubleBlink: false });
  const lookSmooth = useRef({ x: 0, y: 0 });
  const reactionSmooth = useRef({ mood: 0.35, tiltZ: 0, pitchX: 0, earDroop: 0.05 });
  const { pointer } = useThree();

  const assets = useMemo(() => {
    const rustFur = createFurPBRTextures("#c45521", "#e57d3f", "#8a2f10", 111, { repeatX: 2.5, repeatY: 2.5 });
    const creamFur = createFurPBRTextures("#f8efe2", "#ffffff", "#deccb4", 222, { repeatX: 2, repeatY: 2 });
    const espressoFur = createFurPBRTextures("#2d1b15", "#4c2f23", "#160c09", 333, { repeatX: 2, repeatY: 2 });
    const furShellAlpha = createFurShellAlphaTexture(909);
    const faceMask = createFaceMaskTexture();
    const eyeIris = createEyeIrisTexture();
    const happyNewYearCard = createPlacardTexture("HAPPY NEW YEAR", "for every moment");
    const sorryCard = createPlacardTexture("SORRY", "from my whole heart");
    return { rustFur, creamFur, espressoFur, furShellAlpha, faceMask, eyeIris, happyNewYearCard, sorryCard };
  }, []);

  useEffect(() => {
    return () => {
      assets.rustFur.dispose();
      assets.creamFur.dispose();
      assets.espressoFur.dispose();
      assets.furShellAlpha.dispose();
      assets.faceMask.dispose();
      assets.eyeIris.dispose();
      assets.happyNewYearCard.dispose();
      assets.sorryCard.dispose();
    };
  }, [assets]);

  useEffect(() => {
    if (placardFrontMatRef.current) {
      placardFrontMatRef.current.map = isFinale ? assets.sorryCard : assets.happyNewYearCard;
      placardFrontMatRef.current.needsUpdate = true;
    }
  }, [isFinale, assets]);

  // Subtle acknowledgment bounce whenever moving to a new question
  useEffect(() => {
    if (!isFinale) {
      happyPulseRef.current = Math.max(happyPulseRef.current, 0.52);
    }
  }, [questionIndex, isFinale, happyPulseRef]);

  const shellLayers = useMemo(() => [1.022, 1.042, 1.062, 1.084], []);
  const tailSegments = useMemo(
    () => [
      { pos: [0.22, -0.78, -0.52] as [number, number, number], r: 0.27, espresso: false },
      { pos: [0.48, -0.76, -0.66] as [number, number, number], r: 0.3, espresso: true },
      { pos: [0.76, -0.68, -0.74] as [number, number, number], r: 0.32, espresso: false },
      { pos: [1.02, -0.52, -0.72] as [number, number, number], r: 0.33, espresso: true },
      { pos: [1.24, -0.32, -0.64] as [number, number, number], r: 0.31, espresso: false },
      { pos: [1.38, -0.09, -0.52] as [number, number, number], r: 0.28, espresso: true },
      { pos: [1.42, 0.14, -0.4] as [number, number, number], r: 0.24, espresso: false },
      { pos: [1.38, 0.34, -0.3] as [number, number, number], r: 0.19, espresso: true },
    ],
    []
  );

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const c = choreography.current;

    const rBody = partReveal(c.pandaReveal, 0.0, 0.42);
    const rHead = partReveal(c.pandaReveal, 0.12, 0.44);
    const rLimbs = partReveal(c.pandaReveal, 0.16, 0.42);
    const rEars = partReveal(c.pandaReveal, 0.28, 0.42);
    const rTail = partReveal(c.pandaReveal, 0.34, 0.46);

    const applyReveal = (mats: Array<THREE.Material | null>, alpha: number, baseOp = 1) => {
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m) continue;
        const shellFactor = m.userData.shellOpacity ?? baseOp;
        const finalOp = shellFactor * alpha;
        const wantTransparent = finalOp < 0.999 || Boolean(m.userData.alwaysTransparent);
        m.opacity = finalOp;
        if (m.transparent !== wantTransparent) {
          m.transparent = wantTransparent;
          m.needsUpdate = true;
        }
        m.visible = finalOp > 0.01;
        m.depthWrite = m.userData.alwaysTransparent ? false : finalOp > 0.55;
      }
    };

    if (rootRef.current) {
      rootRef.current.visible = c.pandaReveal > 0.005;
      rootRef.current.position.y = c.pandaOffsetY;
      rootRef.current.scale.setScalar(c.pandaScale * THREE.MathUtils.lerp(0.92, 1.0, rBody));
    }

    applyReveal(bodyMatRefs.current, rBody);
    applyReveal(headMatRefs.current, rHead);
    applyReveal(limbMatRefs.current, rLimbs);
    applyReveal(earMatRefs.current, rEars);
    applyReveal(tailMatRefs.current, rTail);

    if (c.pandaReveal <= 0.005) return;

    if (happyPulseRef.current > 0) happyPulseRef.current = Math.max(0, happyPulseRef.current - dt * 1.15);

    // Distinct expressive variation per question index (normalized for -1/negative indices) + live interaction reaction
    const qIdx = ((Math.trunc(Number.isFinite(questionIndex) ? questionIndex : 0) % 7) + 7) % 7;
    const qVariantTilt = [0.06, -0.1, 0.14, -0.05, 0.09, -0.13, 0.04][qIdx] ?? 0;
    const qVariantPitch = [-0.03, 0.04, -0.06, 0.02, -0.04, 0.06, 0.0][qIdx] ?? 0;
    const qVariantYaw = [0.08, -0.09, 0.05, -0.12, 0.1, -0.04, 0.06][qIdx] ?? 0;
    const qVariantEar = [0.0, 0.12, -0.05, 0.08, -0.04, 0.14, 0.03][qIdx] ?? 0;
    const qVariantMood = [0.42, 0.65, 0.3, 0.78, 0.5, 0.25, 0.7][qIdx] ?? 0.42;

    const safePandaMood = Number.isFinite(c.pandaMood) ? c.pandaMood : 0.35;

    // Smooth per-question expressive reactions during questions stage
    let targetMood = safePandaMood;
    let targetTiltZ = 0;
    let targetPitchX = 0;
    let targetYawY = 0;
    let targetEarDroop = THREE.MathUtils.lerp(0.2, 0.0, safePandaMood);

    if (!isFinale) {
      switch (reaction) {
        case "happy":
          targetMood = 1.0;
          targetTiltZ = 0.09 + qVariantTilt * 0.3;
          targetPitchX = -0.06;
          targetYawY = qVariantYaw * 0.5;
          targetEarDroop = -0.08;
          break;
        case "sad":
          targetMood = 0.0;
          targetTiltZ = -0.22;
          targetPitchX = 0.14;
          targetYawY = -0.08;
          targetEarDroop = 0.36;
          break;
        case "listening":
          targetMood = (0.48 + qVariantMood) * 0.5;
          targetTiltZ = 0.15 + qVariantTilt * 0.4;
          targetPitchX = 0.04 + qVariantPitch * 0.5;
          targetYawY = qVariantYaw;
          targetEarDroop = 0.04 + qVariantEar * 0.4;
          break;
        case "warm":
          targetMood = 0.84;
          targetTiltZ = 0.05 + qVariantTilt * 0.4;
          targetPitchX = -0.02 + qVariantPitch * 0.4;
          targetYawY = qVariantYaw;
          targetEarDroop = -0.02;
          break;
        case "hopeful":
        default:
          targetMood = qVariantMood;
          targetTiltZ = qVariantTilt;
          targetPitchX = qVariantPitch;
          targetYawY = qVariantYaw;
          targetEarDroop = qVariantEar;
          break;
      }
    }

    const rs = reactionSmooth.current;
    if (!Number.isFinite(rs.mood)) rs.mood = targetMood;
    if (!Number.isFinite(rs.tiltZ)) rs.tiltZ = targetTiltZ;
    if (!Number.isFinite(rs.pitchX)) rs.pitchX = targetPitchX;
    if (!Number.isFinite(rs.earDroop)) rs.earDroop = targetEarDroop;

    rs.mood = THREE.MathUtils.lerp(rs.mood, targetMood, dt * 4.5);
    rs.tiltZ = THREE.MathUtils.lerp(rs.tiltZ, targetTiltZ, dt * 4.5);
    rs.pitchX = THREE.MathUtils.lerp(rs.pitchX, targetPitchX, dt * 4.5);
    rs.earDroop = THREE.MathUtils.lerp(rs.earDroop, targetEarDroop, dt * 4.5);

    const joy = Math.max(Number.isFinite(rs.mood) ? rs.mood : 0.35, happyPulseRef.current);

    const pCfg = ANIMATION_CONFIG.panda;
    const targetLookX = Number.isFinite(pointer.x) ? pointer.x : 0;
    const targetLookY = Number.isFinite(pointer.y) ? pointer.y : 0;
    if (!Number.isFinite(lookSmooth.current.x)) lookSmooth.current.x = 0;
    if (!Number.isFinite(lookSmooth.current.y)) lookSmooth.current.y = 0;
    lookSmooth.current.x = THREE.MathUtils.lerp(lookSmooth.current.x, targetLookX, dt * pCfg.gazeFollowSpeed);
    lookSmooth.current.y = THREE.MathUtils.lerp(lookSmooth.current.y, targetLookY, dt * pCfg.gazeFollowSpeed);

    const breathe = Math.sin(t * pCfg.breathingSpeed) * 0.5 + 0.5;
    if (bodyGroupRef.current) {
      bodyGroupRef.current.scale.set(
        1 + breathe * (pCfg.breathingIntensity * 0.9),
        1 + breathe * pCfg.breathingIntensity,
        1 + breathe * (pCfg.breathingIntensity * 1.15)
      );
      bodyGroupRef.current.position.y = -0.18 + breathe * 0.022 + happyPulseRef.current * 0.08;
    }

    if (headGroupRef.current) {
      const baseTiltZ = isFinale
        ? THREE.MathUtils.lerp(pCfg.sadHeadTiltZ, pCfg.happyHeadTiltZ, joy)
        : rs.tiltZ;
      const basePitchX = isFinale
        ? THREE.MathUtils.lerp(pCfg.sadHeadPitchX, pCfg.happyHeadPitchX, joy)
        : rs.pitchX;
      const idleSway = Math.sin(t * 0.85) * 0.035;
      const nodHappy = Math.sin(t * 12) * 0.06 * happyPulseRef.current;

      headGroupRef.current.rotation.z = baseTiltZ + idleSway + lookSmooth.current.x * -0.04;
      headGroupRef.current.rotation.y =
        (isFinale ? 0 : targetYawY * 0.65) + lookSmooth.current.x * 0.22 + Math.sin(t * 0.52) * 0.03;
      headGroupRef.current.rotation.x = basePitchX - lookSmooth.current.y * 0.14 + (breathe - 0.5) * 0.03 + nodHappy;
      headGroupRef.current.position.y = 0.88 + breathe * 0.028 + happyPulseRef.current * 0.05;
    }

    const earTwitch = Math.pow(Math.max(0, Math.sin(t * 0.9 + Math.sin(t * 0.37) * 2.0)), 18) * 0.08;
    if (earLRef.current && earRRef.current) {
      const droop = isFinale ? THREE.MathUtils.lerp(0.2, 0.0, joy) : rs.earDroop;
      earLRef.current.rotation.z = 0.42 + droop + earTwitch;
      earRRef.current.rotation.z = -0.42 - droop - earTwitch * 0.5;
    }

    const bs = blinkState.current;
    bs.timer += dt;
    if (!bs.closing && bs.timer >= bs.nextBlink) {
      bs.closing = true;
      bs.timer = 0;
      if (Math.random() < 0.35) void audioManager.playSfx("panda_blink");
    }
    if (bs.closing) {
      const p = bs.timer / pCfg.blinkDuration;
      if (p < 0.5) bs.value = p * 2;
      else if (p < 1.0) bs.value = (1 - p) * 2;
      else {
        bs.value = 0;
        bs.closing = false;
        bs.timer = 0;
        if (bs.doubleBlink) {
          bs.doubleBlink = false;
          bs.nextBlink = pCfg.blinkMinInterval + Math.random() * pCfg.blinkIntervalRange;
        } else {
          bs.doubleBlink = Math.random() < pCfg.doubleBlinkChance;
          bs.nextBlink = bs.doubleBlink ? 0.18 : pCfg.blinkMinInterval + Math.random() * pCfg.blinkIntervalRange;
        }
      }
    }

    const blinkAngle = bs.value * 1.15;
    const sadLidDrop = THREE.MathUtils.lerp(0.32, 0.02, joy);
    if (eyeLidUpperL.current && eyeLidUpperR.current) {
      eyeLidUpperL.current.rotation.x = -0.62 + sadLidDrop + blinkAngle;
      eyeLidUpperL.current.rotation.z = THREE.MathUtils.lerp(-0.22, 0.0, joy);
      eyeLidUpperR.current.rotation.x = -0.62 + sadLidDrop + blinkAngle;
      eyeLidUpperR.current.rotation.z = THREE.MathUtils.lerp(0.22, 0.0, joy);
    }
    if (eyeLidLowerL.current && eyeLidLowerR.current) {
      eyeLidLowerL.current.rotation.x = 0.72 - bs.value * 0.48 - joy * 0.24;
      eyeLidLowerR.current.rotation.x = 0.72 - bs.value * 0.48 - joy * 0.24;
    }

    if (browLRef.current && browRRef.current) {
      browLRef.current.rotation.z = THREE.MathUtils.lerp(0.46, 0.14, joy);
      browRRef.current.rotation.z = THREE.MathUtils.lerp(-0.46, -0.14, joy);
      browLRef.current.position.y = THREE.MathUtils.lerp(0.255, 0.275, joy);
      browRRef.current.position.y = THREE.MathUtils.lerp(0.255, 0.275, joy);
    }

    const tearOp = THREE.MathUtils.lerp(0.75, 0.0, joy) * rHead * (0.7 + 0.3 * Math.sin(t * 2.4));
    if (tearLRef.current && tearRRef.current) {
      (tearLRef.current.material as THREE.MeshPhysicalMaterial).opacity = tearOp;
      (tearRRef.current.material as THREE.MeshPhysicalMaterial).opacity = tearOp * 0.85;
      tearLRef.current.visible = tearOp > 0.02;
      tearRRef.current.visible = tearOp > 0.02;
    }

    if (placardGroupRef.current) {
      placardGroupRef.current.position.y = -0.09 + breathe * 0.024 + happyPulseRef.current * 0.06;
      placardGroupRef.current.rotation.z = Math.sin(t * 1.1) * 0.022;
      placardGroupRef.current.rotation.x = -0.05 + (breathe - 0.5) * 0.025;
    }

    if (tailGroupRef.current) {
      const swaySpeed = THREE.MathUtils.lerp(pCfg.sadTailSwaySpeed, pCfg.happyTailSwaySpeed, joy);
      const swayAmp = THREE.MathUtils.lerp(pCfg.sadTailSwayAmp, pCfg.happyTailSwayAmp, joy);
      tailGroupRef.current.rotation.y = Math.sin(t * swaySpeed) * swayAmp;
      tailGroupRef.current.rotation.z = Math.cos(t * swaySpeed * 0.7) * swayAmp * 0.55;
    }
    if (tailMidRef.current && tailTipRef.current) {
      tailMidRef.current.rotation.z = Math.sin(t * 1.4 - 0.5) * 0.05;
      tailTipRef.current.rotation.y = Math.cos(t * 1.7 - 1.0) * 0.07;
    }
  });

  bodyMatRefs.current = [];
  headMatRefs.current = [];
  earMatRefs.current = [];
  limbMatRefs.current = [];
  tailMatRefs.current = [];

  const registerMat = (arr: Array<THREE.Material | null>, shellOpacity?: number, alwaysTransparent = false) => {
    return (mat: THREE.Material | null) => {
      if (mat) {
        if (shellOpacity !== undefined) mat.userData.shellOpacity = shellOpacity;
        if (alwaysTransparent) mat.userData.alwaysTransparent = true;
        arr.push(mat);
      }
    };
  };

  return (
    <group
      ref={rootRef}
      position={[0, 0, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (choreography.current.pandaReveal > 0.75) void audioManager.playSfx("cursor_hover");
      }}
    >
      {/* TORSO & BELLY */}
      <group ref={bodyGroupRef} position={[0, -0.18, -0.06]}>
        <mesh castShadow receiveShadow scale={[0.98, 1.18, 0.9]}>
          <sphereGeometry args={[0.66, 48, 48]} />
          <meshStandardMaterial ref={registerMat(bodyMatRefs.current)} map={assets.rustFur.map} bumpMap={assets.rustFur.bumpMap} bumpScale={0.032} roughnessMap={assets.rustFur.roughnessMap} roughness={0.86} />
        </mesh>
        {shellLayers.map((scale, i) => (
          <mesh key={`body-shell-${i}`} scale={[0.98 * scale, 1.18 * scale, 0.9 * scale]}>
            <sphereGeometry args={[0.66, 36, 36]} />
            <meshStandardMaterial ref={registerMat(bodyMatRefs.current, 0.36 - i * 0.075, true)} map={assets.rustFur.map} alphaMap={assets.furShellAlpha} alphaTest={0.22 - i * 0.03} roughness={0.95} transparent depthWrite={false} />
          </mesh>
        ))}
        <mesh position={[0, -0.16, 0.34]} scale={[0.74, 0.92, 0.56]} castShadow receiveShadow>
          <sphereGeometry args={[0.56, 36, 36]} />
          <meshStandardMaterial ref={registerMat(bodyMatRefs.current)} map={assets.espressoFur.map} bumpMap={assets.espressoFur.bumpMap} bumpScale={0.025} roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.56, 0.24]} scale={[1.15, 0.56, 0.72]}>
          <sphereGeometry args={[0.38, 32, 32]} />
          <meshStandardMaterial ref={registerMat(bodyMatRefs.current)} map={assets.creamFur.map} bumpMap={assets.creamFur.bumpMap} bumpScale={0.022} roughness={0.9} />
        </mesh>
      </group>

      {/* HEAD, FACE MASK, EARS, EYES */}
      <group ref={headGroupRef} position={[0, 0.88, 0.14]}>
        <mesh rotation={[0, -Math.PI / 2, 0]} scale={[0.92, 0.96, 1.06]} castShadow receiveShadow>
          <sphereGeometry args={[0.64, 56, 56]} />
          <meshStandardMaterial ref={registerMat(headMatRefs.current)} map={assets.faceMask} bumpMap={assets.rustFur.bumpMap} bumpScale={0.028} roughness={0.84} />
        </mesh>
        {shellLayers.map((scale, i) => (
          <mesh key={`head-shell-${i}`} rotation={[0, -Math.PI / 2, 0]} scale={[0.92 * scale, 0.96 * scale, 1.06 * scale]}>
            <sphereGeometry args={[0.64, 40, 40]} />
            <meshStandardMaterial ref={registerMat(headMatRefs.current, 0.34 - i * 0.072, true)} map={assets.faceMask} alphaMap={assets.furShellAlpha} alphaTest={0.22 - i * 0.025} roughness={0.95} transparent depthWrite={false} />
          </mesh>
        ))}

        {[-1, 1].map((side) => (
          <group key={`cheek-${side}`} position={[side * 0.48, -0.1, 0.25]}>
            <mesh scale={[1.15, 0.82, 0.78]} castShadow>
              <sphereGeometry args={[0.28, 32, 32]} />
              <meshStandardMaterial ref={registerMat(headMatRefs.current)} map={assets.creamFur.map} bumpMap={assets.creamFur.bumpMap} bumpScale={0.024} roughness={0.9} />
            </mesh>
            <mesh scale={[1.24, 0.9, 0.85]}>
              <sphereGeometry args={[0.28, 24, 24]} />
              <meshStandardMaterial ref={registerMat(headMatRefs.current, 0.28, true)} map={assets.creamFur.map} alphaMap={assets.furShellAlpha} alphaTest={0.2} roughness={0.95} transparent depthWrite={false} />
            </mesh>
          </group>
        ))}

        <mesh position={[0, -0.14, 0.56]} scale={[1.08, 0.8, 0.9]} castShadow>
          <sphereGeometry args={[0.24, 36, 36]} />
          <meshStandardMaterial ref={registerMat(headMatRefs.current)} map={assets.creamFur.map} bumpMap={assets.creamFur.bumpMap} bumpScale={0.018} roughness={0.88} />
        </mesh>
        <mesh position={[0, -0.07, 0.75]} scale={[1.15, 0.82, 0.9]}>
          <sphereGeometry args={[0.095, 28, 28]} />
          <meshPhysicalMaterial ref={registerMat(headMatRefs.current)} color="#150d0c" roughness={0.18} clearcoat={1.0} clearcoatRoughness={0.08} />
        </mesh>
        <mesh position={[0, -0.21, 0.72]} rotation={[0.15, 0, Math.PI]}>
          <torusGeometry args={[0.068, 0.012, 12, 24, Math.PI * 0.75]} />
          <meshStandardMaterial ref={registerMat(headMatRefs.current)} color="#2c1914" roughness={0.65} />
        </mesh>

        <mesh ref={browLRef} position={[-0.21, 0.255, 0.51]} rotation={[0.18, -0.26, 0.46]} scale={[1.3, 0.75, 0.48]}>
          <sphereGeometry args={[0.085, 20, 20]} />
          <meshStandardMaterial ref={registerMat(headMatRefs.current)} map={assets.creamFur.map} roughness={0.9} />
        </mesh>
        <mesh ref={browRRef} position={[0.21, 0.255, 0.51]} rotation={[0.18, 0.26, -0.46]} scale={[1.3, 0.75, 0.48]}>
          <sphereGeometry args={[0.085, 20, 20]} />
          <meshStandardMaterial ref={registerMat(headMatRefs.current)} map={assets.creamFur.map} roughness={0.9} />
        </mesh>

        {[-1, 1].map((side) => (
          <group key={`eye-${side}`} position={[side * 0.25, 0.06, 0.51]} rotation={[0, side * 0.14, 0]}>
            <mesh>
              <sphereGeometry args={[0.118, 32, 32]} />
              <meshPhysicalMaterial ref={registerMat(headMatRefs.current)} map={assets.eyeIris} roughness={0.04} metalness={0.05} clearcoat={1.0} clearcoatRoughness={0.02} reflectivity={1.0} />
            </mesh>
            <mesh position={[side * 0.028 + 0.01, 0.042, 0.106]}>
              <sphereGeometry args={[0.026, 14, 14]} />
              <meshBasicMaterial ref={registerMat(headMatRefs.current)} color="#ffffff" />
            </mesh>
            <mesh position={[-0.032, -0.028, 0.109]}>
              <sphereGeometry args={[0.013, 12, 12]} />
              <meshBasicMaterial ref={registerMat(headMatRefs.current)} color="#e8f6ff" />
            </mesh>
            <mesh ref={side < 0 ? eyeLidUpperL : eyeLidUpperR} scale={[1.08, 1.08, 1.08]} rotation={[-0.35, 0, 0]}>
              <sphereGeometry args={[0.121, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
              <meshStandardMaterial ref={registerMat(headMatRefs.current)} color="#8e3514" roughness={0.86} />
            </mesh>
            <mesh ref={side < 0 ? eyeLidLowerL : eyeLidLowerR} scale={[1.06, 1.06, 1.06]} rotation={[0.72, 0, 0]}>
              <sphereGeometry args={[0.12, 24, 16, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44]} />
              <meshStandardMaterial ref={registerMat(headMatRefs.current)} color="#6e240d" roughness={0.88} />
            </mesh>
            <mesh ref={side < 0 ? tearLRef : tearRRef} position={[side * 0.045, -0.088, 0.092]} scale={[1.2, 0.72, 0.72]}>
              <sphereGeometry args={[0.024, 14, 14]} />
              <meshPhysicalMaterial color="#dff4ff" roughness={0.04} metalness={0.18} clearcoat={1.0} clearcoatRoughness={0.02} transparent opacity={0.7} />
            </mesh>
          </group>
        ))}

        {[-1, 1].map((side) => (
          <group key={`ear-${side}`} ref={side < 0 ? earLRef : earRRef} position={[side * 0.52, 0.52, -0.02]} rotation={[0.06, side * -0.15, side * -0.42]}>
            <mesh scale={[1.0, 1.24, 0.52]} castShadow>
              <sphereGeometry args={[0.24, 32, 32]} />
              <meshStandardMaterial ref={registerMat(earMatRefs.current)} map={assets.rustFur.map} bumpMap={assets.rustFur.bumpMap} bumpScale={0.025} roughness={0.88} />
            </mesh>
            <mesh scale={[1.09, 1.32, 0.58]}>
              <sphereGeometry args={[0.24, 24, 24]} />
              <meshStandardMaterial ref={registerMat(earMatRefs.current, 0.3, true)} map={assets.rustFur.map} alphaMap={assets.furShellAlpha} alphaTest={0.22} roughness={0.95} transparent depthWrite={false} />
            </mesh>
            <mesh position={[0, -0.02, 0.088]} scale={[0.74, 0.94, 0.3]}>
              <sphereGeometry args={[0.2, 24, 24]} />
              <meshStandardMaterial ref={registerMat(earMatRefs.current)} map={assets.creamFur.map} roughness={0.92} />
            </mesh>
            <mesh position={[0, 0.22, 0.01]} scale={[0.58, 0.36, 0.36]}>
              <sphereGeometry args={[0.16, 20, 20]} />
              <meshStandardMaterial ref={registerMat(earMatRefs.current)} map={assets.espressoFur.map} roughness={0.92} />
            </mesh>
          </group>
        ))}
      </group>

      {/* FRONT ARMS & PAWS HOLDING "SORRY" PLACARD */}
      {[-1, 1].map((side) => (
        <group key={`arm-${side}`}>
          <mesh position={[side * 0.56, 0.08, 0.18]} rotation={[0.68, side * 0.25, side * -0.32]} castShadow>
            <capsuleGeometry args={[0.165, 0.36, 12, 20]} />
            <meshStandardMaterial ref={registerMat(limbMatRefs.current)} map={assets.rustFur.map} bumpMap={assets.rustFur.bumpMap} bumpScale={0.024} roughness={0.88} />
          </mesh>
          <mesh position={[side * 0.62, -0.08, 0.67]} rotation={[0.2, side * -0.2, side * 0.12]} scale={[0.92, 1.05, 0.78]} castShadow>
            <sphereGeometry args={[0.155, 24, 24]} />
            <meshStandardMaterial ref={registerMat(limbMatRefs.current)} map={assets.espressoFur.map} bumpMap={assets.espressoFur.bumpMap} bumpScale={0.02} roughness={0.9} />
          </mesh>
          {[-0.055, 0, 0.055].map((fy, idx) => (
            <mesh key={`finger-${side}-${idx}`} position={[side * 0.545, -0.08 + fy, 0.76]}>
              <sphereGeometry args={[0.036, 12, 12]} />
              <meshStandardMaterial ref={registerMat(limbMatRefs.current)} color="#261611" roughness={0.86} />
            </mesh>
          ))}
        </group>
      ))}

      {/* SEATED HIND LEGS & PAWS */}
      {[-1, 1].map((side) => (
        <group key={`hind-${side}`} position={[side * 0.45, -0.92, 0.2]}>
          <mesh scale={[1.0, 0.72, 1.28]} castShadow receiveShadow>
            <sphereGeometry args={[0.26, 28, 28]} />
            <meshStandardMaterial ref={registerMat(limbMatRefs.current)} map={assets.espressoFur.map} bumpMap={assets.espressoFur.bumpMap} bumpScale={0.024} roughness={0.9} />
          </mesh>
        </group>
      ))}

      {/* PHYSICAL "SORRY" MESSAGE PLACARD */}
      <group
        ref={placardGroupRef}
        position={[0, -0.09, 0.71]}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (choreography.current.pandaReveal > 0.75) void audioManager.playSfx("placard_chime");
        }}
      >
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.22, 0.67, 0.048]} />
          <meshStandardMaterial ref={registerMat(limbMatRefs.current)} color="#b5835a" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0, 0.026]}>
          <planeGeometry args={[1.17, 0.62]} />
          <meshStandardMaterial
            ref={(m) => {
              placardFrontMatRef.current = m;
              if (m) limbMatRefs.current.push(m);
            }}
            map={assets.sorryCard}
            roughness={0.72}
            metalness={0.02}
          />
        </mesh>
      </group>

      {/* LUSH RINGED BUSHY TAIL */}
      <group ref={tailGroupRef}>
        {tailSegments.slice(0, 3).map((seg, i) => (
          <group key={`tail-base-${i}`} position={seg.pos}>
            <mesh castShadow receiveShadow>
              <sphereGeometry args={[seg.r, 28, 28]} />
              <meshStandardMaterial ref={registerMat(tailMatRefs.current)} map={seg.espresso ? assets.espressoFur.map : assets.rustFur.map} bumpMap={seg.espresso ? assets.espressoFur.bumpMap : assets.rustFur.bumpMap} bumpScale={0.03} roughness={0.9} />
            </mesh>
            <mesh scale={1.08}>
              <sphereGeometry args={[seg.r, 20, 20]} />
              <meshStandardMaterial ref={registerMat(tailMatRefs.current, 0.28, true)} map={seg.espresso ? assets.espressoFur.map : assets.rustFur.map} alphaMap={assets.furShellAlpha} alphaTest={0.22} roughness={0.96} transparent depthWrite={false} />
            </mesh>
          </group>
        ))}
        <group ref={tailMidRef}>
          {tailSegments.slice(3, 6).map((seg, i) => (
            <group key={`tail-mid-${i}`} position={seg.pos}>
              <mesh castShadow receiveShadow>
                <sphereGeometry args={[seg.r, 28, 28]} />
                <meshStandardMaterial ref={registerMat(tailMatRefs.current)} map={seg.espresso ? assets.espressoFur.map : assets.rustFur.map} bumpMap={seg.espresso ? assets.espressoFur.bumpMap : assets.rustFur.bumpMap} bumpScale={0.03} roughness={0.9} />
              </mesh>
              <mesh scale={1.08}>
                <sphereGeometry args={[seg.r, 20, 20]} />
                <meshStandardMaterial ref={registerMat(tailMatRefs.current, 0.28, true)} map={seg.espresso ? assets.espressoFur.map : assets.rustFur.map} alphaMap={assets.furShellAlpha} alphaTest={0.22} roughness={0.96} transparent depthWrite={false} />
              </mesh>
            </group>
          ))}
        </group>
        <group ref={tailTipRef}>
          {tailSegments.slice(6).map((seg, i) => (
            <group key={`tail-tip-${i}`} position={seg.pos}>
              <mesh castShadow receiveShadow>
                <sphereGeometry args={[seg.r, 26, 26]} />
                <meshStandardMaterial ref={registerMat(tailMatRefs.current)} map={seg.espresso ? assets.espressoFur.map : assets.rustFur.map} bumpMap={seg.espresso ? assets.espressoFur.bumpMap : assets.rustFur.bumpMap} bumpScale={0.03} roughness={0.9} />
              </mesh>
              <mesh scale={1.09}>
                <sphereGeometry args={[seg.r, 20, 20]} />
                <meshStandardMaterial ref={registerMat(tailMatRefs.current, 0.28, true)} map={seg.espresso ? assets.espressoFur.map : assets.rustFur.map} alphaMap={assets.furShellAlpha} alphaTest={0.22} roughness={0.96} transparent depthWrite={false} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}

// ==================== SAKURA GARDEN ====================

function createBlossomGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / 5;
  shape.moveTo(0, 0);
  for (let i = 0; i < 5; i++) {
    const a = i * step;
    const point = (angle: number, r: number) => [Math.cos(angle) * r, Math.sin(angle) * r] as const;
    shape.bezierCurveTo(...point(a - 0.62, 0.17), ...point(a - 0.2, 0.2), ...point(a, 0.15));
    shape.bezierCurveTo(...point(a + 0.2, 0.2), ...point(a + 0.62, 0.17), 0, 0);
  }
  return new THREE.ShapeGeometry(shape, 5);
}

function SakuraGarden({ choreography }: { choreography: React.MutableRefObject<ChoreographyState> }) {
  const groupRef = useRef<THREE.Group>(null);
  const blossomRef = useRef<THREE.InstancedMesh>(null);
  const petalRef = useRef<THREE.InstancedMesh>(null);
  const lanternLightRef = useRef<THREE.PointLight>(null);
  const bedRef = useRef<THREE.InstancedMesh>(null);
  const pathMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const { size } = useThree();
  const isCompact = size.width < 768;

  const blossomCount = isCompact ? 2200 : ANIMATION_CONFIG.sakura.blossomCount;
  const bedCount = isCompact ? 280 : ANIMATION_CONFIG.sakura.bedCount;
  const petalCount = isCompact ? 56 : ANIMATION_CONFIG.sakura.petalCount;

  const gardenData = useMemo(() => {
    const rand = mulberry32(8080);

    const groundGeo = new THREE.PlaneGeometry(42, 42, 64, 64);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const pathCenterX = Math.sin(z * 0.19) * 1.35;
      const distFromPath = Math.abs(x - pathCenterX);
      const hill =
        Math.max(0, distFromPath - 1.1) * 0.16 +
        Math.sin(x * 0.35) * Math.cos(z * 0.3) * 0.22;
      pos.setY(i, -1.08 + hill * Math.min(1, distFromPath * 0.4));
    }
    groundGeo.computeVertexNormals();

    const pathCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.45, 0, 12.5),
      new THREE.Vector3(0.15, 0, 7.5),
      new THREE.Vector3(-0.35, 0, 4.2),
      new THREE.Vector3(0.25, 0, 1.0),
      new THREE.Vector3(-0.55, 0, -2.5),
      new THREE.Vector3(-1.25, 0, -6.5),
      new THREE.Vector3(-0.4, 0, -11.5),
      new THREE.Vector3(0.6, 0, -16.5),
    ]);
    const pathGeo = new THREE.TubeGeometry(pathCurve, 84, 0.78, 8, false);
    pathGeo.scale(1, 0.08, 1);
    pathGeo.translate(0, -1.09, 0);

    const stones: Array<{ pos: [number, number, number]; rotY: number; scale: [number, number, number] }> = [];
    for (let i = 0; i < 30; i++) {
      const t = i / 29;
      const pt = pathCurve.getPoint(t);
      stones.push({
        pos: [pt.x + (rand() - 0.5) * 0.36, -1.01, pt.z + (rand() - 0.5) * 0.2],
        rotY: rand() * Math.PI,
        scale: [0.34 + rand() * 0.18, 0.055, 0.26 + rand() * 0.14],
      });
    }

    const treeSpecs = [
      { base: [-3.1, -1.05, -1.4], lean: [1.3, 3.2, 0.6], scale: 1.05 },
      { base: [3.2, -1.05, -1.8], lean: [-1.4, 3.3, 0.5], scale: 1.08 },
      { base: [-4.4, -1.02, -5.8], lean: [1.6, 3.8, 0.9], scale: 1.2 },
      { base: [4.3, -1.02, -6.2], lean: [-1.5, 3.7, 0.8], scale: 1.15 },
      { base: [-2.8, -1.02, -10.5], lean: [1.2, 3.4, 0.5], scale: 1.0 },
      { base: [3.4, -1.02, -11.0], lean: [-1.3, 3.5, 0.4], scale: 1.05 },
      // Extra Sakura trees directly behind and framing the Red Panda
      { base: [-2.1, -1.04, -3.9], lean: [1.05, 3.35, 0.4], scale: 1.12 },
      { base: [2.25, -1.04, -4.1], lean: [-1.0, 3.4, 0.45], scale: 1.14 },
      { base: [-0.35, -1.02, -8.4], lean: [0.55, 3.9, 0.5], scale: 1.22 },
      { base: [-6.1, -1.02, -3.5], lean: [1.4, 3.6, 0.6], scale: 1.12 },
      { base: [6.0, -1.02, -3.7], lean: [-1.35, 3.5, 0.55], scale: 1.12 },
      { base: [0.4, -1.02, -13.6], lean: [-0.45, 4.0, 0.6], scale: 1.25 },
      // Surrounding outer-ring Sakura trees for full 360° 3D camera orbit depth (kept clear of center front view)
      { base: [-5.8, -1.04, 4.2], lean: [1.1, 3.5, -0.7], scale: 1.08 },
      { base: [5.9, -1.04, 3.9], lean: [-1.2, 3.4, -0.6], scale: 1.06 },
      { base: [-4.2, -1.02, 9.2], lean: [1.3, 3.6, -1.0], scale: 1.12 },
      { base: [4.5, -1.02, 9.4], lean: [-1.2, 3.5, -0.9], scale: 1.1 },
    ];

    const trunkGeos: THREE.BufferGeometry[] = [];
    const canopyCenters: Array<{ pos: THREE.Vector3; radius: number }> = [];

    for (const spec of treeSpecs) {
      const b = new THREE.Vector3(...spec.base);
      const mid = b.clone().add(new THREE.Vector3(spec.lean[0] * 0.35, spec.lean[1] * 0.52, spec.lean[2] * 0.3));
      const top = b.clone().add(new THREE.Vector3(spec.lean[0], spec.lean[1], spec.lean[2]));
      const trunkCurve = new THREE.CatmullRomCurve3([b, mid, top]);
      trunkGeos.push(new THREE.TubeGeometry(trunkCurve, 14, 0.21 * spec.scale, 8, false));

      const b1End = top.clone().add(new THREE.Vector3(spec.lean[0] * 0.65, 0.55, 0.6));
      const b2End = mid.clone().add(new THREE.Vector3(-spec.lean[0] * 0.55, 1.05, -0.4));
      trunkGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([mid, top, b1End]), 10, 0.1 * spec.scale, 6, false));
      trunkGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([mid, b2End]), 8, 0.09 * spec.scale, 6, false));

      canopyCenters.push({ pos: top, radius: 1.55 * spec.scale });
      canopyCenters.push({ pos: b1End, radius: 1.25 * spec.scale });
      canopyCenters.push({ pos: b2End, radius: 1.15 * spec.scale });
    }

    for (const side of [-1, 1]) {
      const from = new THREE.Vector3(side * 6.2, 2.0, -0.6);
      const elbow = new THREE.Vector3(side * 4.6, 2.75, -0.5);
      const tip = new THREE.Vector3(side * 3.3, 2.45, -0.4);
      trunkGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from, elbow, tip]), 12, 0.08, 6, false));
      canopyCenters.push({ pos: elbow, radius: 0.75 }, { pos: tip, radius: 0.55 });
    }

    const beds: Array<{ pos: [number, number, number]; rot: number; scale: number; color: THREE.Color }> = [];
    const bedPalette = ["#ffb7c5", "#ff69b4", "#ffe4ec", "#dcc6f2", "#ffd6c0"].map((h) => new THREE.Color(h));
    for (let i = 0; i < bedCount; i++) {
      const pt = pathCurve.getPoint(rand());
      const side = i % 2 === 0 ? -1 : 1;
      beds.push({
        pos: [pt.x + side * (0.95 + rand() * 0.9), -0.98 + rand() * 0.14, pt.z + (rand() - 0.5) * 0.6],
        rot: rand() * Math.PI,
        scale: 0.35 + rand() * 0.4,
        color: bedPalette[Math.floor(rand() * bedPalette.length)],
      });
    }

    const blossomGeo = createBlossomGeometry();
    const blossomTransforms: Array<{ pos: THREE.Vector3; scale: number; rot: THREE.Euler; color: THREE.Color }> = [];
    const blossomPalette = ["#ffb7c5", "#ffc0cb", "#ffe4ec", "#ffb7c5", "#ffd1e4", "#ff8fc0", "#fff0f5"].map(
      (h) => new THREE.Color(h)
    );

    for (let i = 0; i < blossomCount; i++) {
      const center = canopyCenters[i % canopyCenters.length];
      const u = rand();
      const v = rand();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = Math.pow(rand(), 0.45) * center.radius;
      const p = new THREE.Vector3(
        center.pos.x + r * Math.sin(phi) * Math.cos(theta) * 1.18,
        center.pos.y + r * Math.cos(phi) * 0.68,
        center.pos.z + r * Math.sin(phi) * Math.sin(theta) * 1.08
      );
      blossomTransforms.push({
        pos: p,
        scale: 0.6 + rand() * 0.75,
        rot: new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI),
        color: blossomPalette[Math.floor(rand() * blossomPalette.length)],
      });
    }

    // Tiny 5-petal cherry blossom flowers gently falling across the scene after New Year animation
    const petalGeo = blossomGeo;
    const petals = Array.from({ length: petalCount }, (_, i) => ({
      toCamera: i % 4 === 0 ? 1 : 0,
      x: (rand() - 0.5) * 14.0,
      y: rand() * 6.4 - 0.5,
      z: (rand() - 0.5) * 8.5 + 0.4,
      speedY: ANIMATION_CONFIG.sakura.petalBaseSpeedY + rand() * ANIMATION_CONFIG.sakura.petalSpeedRangeY,
      swayAmp: ANIMATION_CONFIG.sakura.petalSwayAmp + rand() * 0.45,
      swayFreq: 0.6 + rand() * 0.8,
      phase: rand() * Math.PI * 2,
      rotSpeed: 0.6 + rand() * 1.2,
      scale: ANIMATION_CONFIG.sakura.petalScale * (0.78 + rand() * 0.52),
      color: blossomPalette[Math.floor(rand() * blossomPalette.length)],
    }));

    return { groundGeo, pathGeo, stones, beds, trunkGeos, blossomGeo, blossomTransforms, petalGeo, petals };
  }, [blossomCount, bedCount, petalCount]);

  useEffect(() => {
    const mesh = blossomRef.current;
    if (!mesh) return;
    gardenData.blossomTransforms.forEach((b, i) => {
      dummy.position.copy(b.pos);
      dummy.rotation.copy(b.rot);
      dummy.scale.setScalar(b.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, b.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    const pMesh = petalRef.current;
    if (pMesh) {
      gardenData.petals.forEach((p, i) => {
        pMesh.setColorAt(i, p.color);
      });
      if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
    }

    const bed = bedRef.current;
    if (!bed) return;
    gardenData.beds.forEach((b, i) => {
      dummy.position.set(...b.pos);
      dummy.rotation.set(-Math.PI / 2 + 0.5, 0, b.rot);
      dummy.scale.setScalar(b.scale);
      dummy.updateMatrix();
      bed.setMatrixAt(i, dummy.matrix);
      bed.setColorAt(i, b.color);
    });
    bed.instanceMatrix.needsUpdate = true;
    if (bed.instanceColor) bed.instanceColor.needsUpdate = true;
  }, [gardenData, dummy]);

  useEffect(() => {
    return () => {
      gardenData.groundGeo.dispose();
      gardenData.pathGeo.dispose();
      gardenData.trunkGeos.forEach((g) => g.dispose());
      gardenData.blossomGeo.dispose();
      gardenData.petalGeo.dispose();
    };
  }, [gardenData]);

  useFrame((state) => {
    const c = choreography.current;
    const t = state.clock.elapsedTime;
    const sakura = c.sakuraProgress;

    const gardenVisible = sakura > 0.08;
    if (groupRef.current) {
      groupRef.current.visible = gardenVisible;
      const rise = THREE.MathUtils.smoothstep(sakura, 0.08, 0.55);
      groupRef.current.position.y = THREE.MathUtils.lerp(-2.2, 0, rise);
      groupRef.current.position.z = THREE.MathUtils.lerp(-4.5, 0, c.journey);
    }

    if (pathMatRef.current) {
      pathMatRef.current.roughness = THREE.MathUtils.lerp(0.92, 0.45, c.night);
    }

    if (lanternLightRef.current) {
      const glow = THREE.MathUtils.smoothstep(sakura, 0.45, 0.95);
      lanternLightRef.current.intensity = glow * (1.8 + Math.sin(t * 2.5) * 0.15);
    }

    const pMesh = petalRef.current;
    if (pMesh && gardenVisible) {
      const petalOpacity = THREE.MathUtils.smoothstep(sakura, 0.12, 0.48);
      (pMesh.material as THREE.MeshBasicMaterial).opacity = petalOpacity * 0.92;
      gardenData.petals.forEach((p, i) => {
        const fall = (((p.y - t * p.speedY) % 6.4) + 6.4) % 6.4;
        const y = fall - 1.05;
        const x = p.x + Math.sin(t * p.swayFreq + p.phase) * p.swayAmp;
        const z = p.z + Math.cos(t * p.swayFreq * 0.7 + p.phase) * 0.25 + p.toCamera * (1 - fall / 6.4) * 3.0;
        const flutter = 0.82 + 0.18 * Math.sin(t * 1.1 + p.phase);
        dummy.position.set(x, y, z);
        dummy.rotation.set(t * p.rotSpeed + p.phase, t * p.rotSpeed * 0.8, Math.sin(t + p.phase) * 0.85);
        dummy.scale.setScalar(p.scale * flutter);
        dummy.updateMatrix();
        pMesh.setMatrixAt(i, dummy.matrix);
      });
      pMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <mesh geometry={gardenData.groundGeo} receiveShadow>
        <meshStandardMaterial color="#74705f" roughness={0.96} metalness={0.0} />
      </mesh>
      <mesh geometry={gardenData.pathGeo} receiveShadow>
        <meshStandardMaterial ref={pathMatRef} color="#ecd9d6" roughness={0.92} />
      </mesh>
      {gardenData.stones.map((s, i) => (
        <mesh key={`stone-${i}`} position={s.pos} rotation={[0, s.rotY, 0]} scale={s.scale} receiveShadow>
          <cylinderGeometry args={[1, 1.08, 1, 12]} />
          <meshStandardMaterial color="#b4aba6" roughness={0.9} />
        </mesh>
      ))}
      {gardenData.trunkGeos.map((geo, i) => (
        <mesh key={`trunk-${i}`} geometry={geo} castShadow receiveShadow>
          <meshStandardMaterial color="#3c2a27" roughness={0.92} />
        </mesh>
      ))}
      <instancedMesh ref={blossomRef} args={[gardenData.blossomGeo, undefined, blossomCount]} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.78} side={THREE.DoubleSide} emissive="#6b2a45" emissiveIntensity={0.35} />
      </instancedMesh>
      <instancedMesh ref={bedRef} args={[gardenData.blossomGeo, undefined, bedCount]}>
        <meshStandardMaterial roughness={0.8} side={THREE.DoubleSide} emissive="#4a2035" emissiveIntensity={0.3} />
      </instancedMesh>
      {[
        [-9, 8, 2.6, "#8d6f92", -17, 0],
        [1, 11, 1.7, "#a583a4", -17, 0],
        [10, 9, 2.9, "#806689", -17, 0],
        [-7, 9, 2.4, "#86688c", 18, 0],
        [7, 10, 2.2, "#97789d", 18, 0],
        [-17, 8, 2.5, "#836689", 0, Math.PI / 2],
        [17, 8, 2.5, "#8a6d90", 0, Math.PI / 2],
      ].map(([x, w, h, color, z, rotY], idx) => (
        <mesh key={`hill-${idx}`} position={[x as number, -1.2, z as number]} rotation={[0, rotY as number, 0]} scale={[w as number, h as number, 2]}>
          <sphereGeometry args={[1, 32, 16]} />
          <meshStandardMaterial color={color as string} roughness={1} />
        </mesh>
      ))}
      <group position={[-1.75, -1.04, -1.2]}>
        <mesh position={[0, 0.16, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.24, 0.32, 6]} />
          <meshStandardMaterial color="#9e9692" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.48, 0]} castShadow>
          <cylinderGeometry args={[0.1, 0.12, 0.36, 6]} />
          <meshStandardMaterial color="#9e9692" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.76, 0]}>
          <boxGeometry args={[0.24, 0.24, 0.24]} />
          <meshStandardMaterial color="#ffe5b8" emissive="#ffb86b" emissiveIntensity={1.4} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.98, 0]} castShadow>
          <coneGeometry args={[0.32, 0.2, 6]} />
          <meshStandardMaterial color="#8d8480" roughness={0.9} />
        </mesh>
        <pointLight ref={lanternLightRef} position={[0, 0.78, 0.1]} color="#ffca88" intensity={0} distance={5.5} decay={2} />
      </group>
      <group position={[2.6, -1.04, 4.4]}>
        <mesh position={[0, 0.16, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.22, 0.32, 6]} />
          <meshStandardMaterial color="#9e9692" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.48, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.11, 0.36, 6]} />
          <meshStandardMaterial color="#9e9692" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.76, 0]}>
          <boxGeometry args={[0.22, 0.22, 0.22]} />
          <meshStandardMaterial color="#ffe5b8" emissive="#ffb86b" emissiveIntensity={1.3} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.98, 0]} castShadow>
          <coneGeometry args={[0.3, 0.19, 6]} />
          <meshStandardMaterial color="#8d8480" roughness={0.9} />
        </mesh>
        <pointLight position={[0, 0.78, 0.1]} color="#ffca88" intensity={0.9} distance={5.0} decay={2} />
      </group>
      <instancedMesh ref={petalRef} args={[gardenData.petalGeo, undefined, petalCount]} frustumCulled={false}>
        <meshBasicMaterial color="#ffc8de" side={THREE.DoubleSide} transparent opacity={0} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}

// ==================== BEAT-REACTIVE 3D WAVE RIBBONS (BEHIND PANDA) ====================

interface RibbonSpec {
  freq: number;
  speedMul: number;
  phaseOffset: number;
  yOffset: number;
  halfWidth: number;
  color: string;
  baseOpacity: number;
  ampScale: number;
}

const BEAT_RIBBONS: RibbonSpec[] = [
  {
    freq: 0.42,
    speedMul: 0.75,
    phaseOffset: 0.0,
    yOffset: 0.06,
    halfWidth: 0.014,
    color: "#ffffff",
    baseOpacity: 0.78,
    ampScale: 1.0,
  },
  {
    freq: 0.34,
    speedMul: 0.56,
    phaseOffset: 1.9,
    yOffset: -0.04,
    halfWidth: 0.022,
    color: "#ffd6ec",
    baseOpacity: 0.42,
    ampScale: 0.85,
  },
  {
    freq: 0.52,
    speedMul: 0.64,
    phaseOffset: 3.7,
    yOffset: 0.14,
    halfWidth: 0.036,
    color: "#cfefff",
    baseOpacity: 0.22,
    ampScale: 0.72,
  },
];

function BeatWaveRibbons({ choreography }: { choreography: React.MutableRefObject<ChoreographyState> }) {
  const groupRef = useRef<THREE.Group>(null);
  const matRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const freqData = useMemo(() => new Uint8Array(128), []);
  const timeData = useMemo(() => new Uint8Array(128), []);
  const smoothRef = useRef({ phase: 0, energy: 0, beat: 0 });
  const dirVec = useMemo(() => new THREE.Vector3(), []);

  const SEGMENTS = 120;
  const SPAN = 12.5;

  const geometries = useMemo(() => {
    return BEAT_RIBBONS.map(() => {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array((SEGMENTS + 1) * 2 * 3);
      const indices: number[] = [];
      for (let i = 0; i < SEGMENTS; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setIndex(indices);
      return geo;
    });
  }, []);

  useEffect(() => {
    return () => {
      geometries.forEach((g) => g.dispose());
    };
  }, [geometries]);

  useFrame((state) => {
    const grp = groupRef.current;
    if (!grp) return;
    const c = choreography.current;
    const vis = THREE.MathUtils.smoothstep(c.sakuraProgress, 0.15, 0.55);
    grp.visible = vis > 0.01;
    if (!grp.visible) return;

    // Anchor 1.95 units behind the Red Panda relative to the active camera angle
    state.camera.getWorldDirection(dirVec);
    grp.position.set(0, 0.25, 0).addScaledVector(dirVec, 1.95);
    grp.quaternion.copy(state.camera.quaternion);

    const { bass, mid, beat, active } = audioManager.getBeatMetrics(freqData, timeData);
    const sm = smoothRef.current;
    const targetEnergy = active ? Math.min(1, bass * 0.65 + mid * 0.45) : 0;
    sm.energy += (targetEnergy - sm.energy) * 0.16;
    sm.beat += (beat - sm.beat) * 0.24;
    sm.phase += active ? 0.018 + sm.beat * 0.032 : 0.007;

    const baseAmp = active ? 0.22 + sm.energy * 0.36 + sm.beat * 0.26 : 0.14;

    BEAT_RIBBONS.forEach((spec, rIdx) => {
      const geo = geometries[rIdx];
      const attr = geo.getAttribute("position") as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const hw = spec.halfWidth * (1 + (active ? sm.beat * 0.35 : 0));

      for (let i = 0; i <= SEGMENTS; i++) {
        const u = i / SEGMENTS;
        const x = (u - 0.5) * SPAN;
        const env = 0.28 + 0.72 * Math.sin(u * Math.PI);

        let audioSample = 0;
        if (active) {
          const idx = Math.min(timeData.length - 1, Math.floor(u * (timeData.length - 1)));
          audioSample = (timeData[idx] - 128) / 128;
        }

        const wave1 = Math.sin(x * spec.freq + sm.phase * spec.speedMul + spec.phaseOffset);
        const wave2 = 0.42 * Math.sin(x * spec.freq * 1.65 - sm.phase * spec.speedMul * 0.7 + spec.phaseOffset * 1.4);
        const y =
          spec.yOffset +
          env * ((wave1 + wave2) * baseAmp * spec.ampScale + audioSample * (0.14 + sm.beat * 0.22));

        const vIdx = i * 6;
        arr[vIdx] = x;
        arr[vIdx + 1] = y + hw;
        arr[vIdx + 2] = -rIdx * 0.08;

        arr[vIdx + 3] = x;
        arr[vIdx + 4] = y - hw;
        arr[vIdx + 5] = -rIdx * 0.08;
      }
      attr.needsUpdate = true;

      const mat = matRefs.current[rIdx];
      if (mat) {
        mat.opacity = vis * (spec.baseOpacity + (active ? sm.beat * 0.22 : 0));
      }
    });
  });

  return (
    <group ref={groupRef} visible={false}>
      {BEAT_RIBBONS.map((spec, idx) => (
        <mesh key={`beat-ribbon-${idx}`} geometry={geometries[idx]} frustumCulled={false}>
          <meshBasicMaterial
            ref={(m) => {
              matRefs.current[idx] = m;
            }}
            color={spec.color}
            transparent
            opacity={0}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}
    </group>
  );
}

// ==================== AMBIENT SPARKLES ====================

function AmbientSparkles({
  choreography,
  happyPulseRef,
}: {
  choreography: React.MutableRefObject<ChoreographyState>;
  happyPulseRef: React.MutableRefObject<number>;
}) {
  const matRef = useRef<THREE.PointsMaterial>(null);
  const pointsRef = useRef<THREE.Points>(null);

  const { geometry, glowTex, speeds, basePositions } = useMemo(() => {
    const tex = createSoftGlowTexture();
    const count = ANIMATION_CONFIG.sparkles.count;
    const pos = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const spd = new Float32Array(count);

    const palette = [new THREE.Color("#ffffff"), new THREE.Color("#e4f5ff"), new THREE.Color("#c8ebff"), new THREE.Color("#f5fbff")];
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 11;
      const y = (Math.random() - 0.5) * 7.5;
      const z = (Math.random() - 0.5) * 5.5 - 0.8;
      pos[i * 3] = base[i * 3] = x;
      pos[i * 3 + 1] = base[i * 3 + 1] = y;
      pos[i * 3 + 2] = base[i * 3 + 2] = z;
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      spd[i] = ANIMATION_CONFIG.sparkles.baseSpeed + Math.random() * ANIMATION_CONFIG.sparkles.speedRange;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return { geometry: geo, glowTex: tex, speeds: spd, basePositions: base };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      glowTex.dispose();
    };
  }, [geometry, glowTex]);

  useFrame((state) => {
    const c = choreography.current;
    const t = state.clock.elapsedTime;
    const visibility = Math.max(c.finaleProgress * 0.95, happyPulseRef.current * 0.85, 0.14);
    if (matRef.current) {
      matRef.current.opacity = visibility;
      matRef.current.size = THREE.MathUtils.lerp(
        ANIMATION_CONFIG.sparkles.baseSize,
        ANIMATION_CONFIG.sparkles.finaleSize,
        Math.max(c.finaleProgress, happyPulseRef.current)
      );
    }
    if (pointsRef.current) {
      const attr = geometry.getAttribute("position") as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < ANIMATION_CONFIG.sparkles.count; i++) {
        const s = speeds[i];
        arr[i * 3] = basePositions[i * 3] + Math.sin(t * s + i) * 0.35;
        arr[i * 3 + 1] = ((basePositions[i * 3 + 1] + t * s * (0.35 + c.finaleProgress * 0.6) + 4) % 8) - 4;
        arr[i * 3 + 2] = basePositions[i * 3 + 2] + Math.cos(t * s * 0.7 + i) * 0.25;
      }
      attr.needsUpdate = true;
    }
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial ref={matRef} map={glowTex} vertexColors transparent opacity={0.14} size={0.16} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

// ==================== CAMERA & TIMELINE CONTROLLER ====================

function CameraRig({
  choreography,
  stage,
}: {
  choreography: React.MutableRefObject<ChoreographyState>;
  stage: ExperienceStage;
}) {
  const { camera, size } = useThree();
  const camCfg = ANIMATION_CONFIG.camera;
  const orbitRef = useRef<OrbitControlsImpl | null>(null);
  const interactive = stage === "questions" || stage === "final_surprise";

  useEffect(() => {
    if (interactive && orbitRef.current) {
      if (stage === "final_surprise") {
        camera.position.set(0, 0.34, ANIMATION_CONFIG.camera.finaleDistance);
      }
      orbitRef.current.target.set(0, 0.46, 0);
      orbitRef.current.update();
    }
  }, [interactive, stage, camera]);

  useFrame((state) => {
    // Allow full 360° interactive OrbitControls rotation during questions & SORRY finale
    if (interactive) return;

    const t = state.clock.elapsedTime;
    const c = choreography.current;
    const aspect = size.width / Math.max(1, size.height);
    const responsiveDist = aspect < 1 ? THREE.MathUtils.clamp(1.0 / Math.max(0.48, aspect), 1.0, 1.92) : 1.0;

    const targetZ = THREE.MathUtils.lerp(camCfg.introDistance, camCfg.pandaDistance, Math.max(c.pandaReveal, c.sorryForm * 0.65));
    const finalZ = THREE.MathUtils.lerp(targetZ, camCfg.finaleDistance, c.finaleProgress) * responsiveDist;
    const targetY = THREE.MathUtils.lerp(0.18, 0.28, c.pandaReveal);

    const baseX = Math.sin(t * 0.22) * camCfg.breatheAmpX;
    const baseY = targetY + Math.cos(t * 0.28) * camCfg.breatheAmpY;
    const baseZ = finalZ + Math.sin(t * 0.35) * camCfg.breatheAmpZ;

    const r = c.orbitRadius * responsiveDist;
    const orbitX = Math.sin(c.orbitAngle) * r;
    const orbitZ = Math.cos(c.orbitAngle) * r;
    const orbitY = c.orbitHeight;

    const desiredX = THREE.MathUtils.lerp(baseX, orbitX, c.orbitBlend);
    const desiredY = THREE.MathUtils.lerp(baseY, orbitY, c.orbitBlend);
    const desiredZ = THREE.MathUtils.lerp(baseZ, orbitZ, c.orbitBlend);

    const trackSpeed = THREE.MathUtils.lerp(camCfg.lerpSpeed, 0.16, c.orbitBlend);
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, desiredX, trackSpeed);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, desiredY, trackSpeed);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, desiredZ, trackSpeed);

    const lookY = THREE.MathUtils.lerp(c.pandaOffsetY * 0.45 + 0.12, 0.38, c.orbitBlend);
    camera.lookAt(0, lookY, 0);
  });

  return (
    <OrbitControls
      ref={orbitRef}
      enabled={interactive}
      enableDamping
      dampingFactor={0.055}
      enablePan={false}
      minDistance={3.0}
      maxDistance={12.5}
      minPolarAngle={0.14}
      maxPolarAngle={Math.PI * 0.56}
      rotateSpeed={0.78}
      zoomSpeed={0.85}
    />
  );
}

function SceneController({
  stage,
  currentQuestionIndex = 0,
  pandaReaction = "hopeful",
  happyPulseRef,
  replaySignal,
  onOrbitComplete,
  onSorryFinaleComplete,
  photos = [],
  flowerPhotoIndex = 0,
  flowerPaused = false,
  onFlowerPhotoIndexChange,
  onAllFlowerPhotosViewed,
  onFlowerUserInteract,
}: ExperienceCanvasProps) {
  const choreography = useRef<ChoreographyState>({
    hnyAppear: 0,
    hnyForm: 0,
    hnyDissolve: 1,
    sakuraProgress: 0.48,
    night: 0.18,
    journey: 0,
    hearts: 0.25,
    orbitAngle: 0,
    orbitBlend: 1,
    orbitRadius: 7.5,
    orbitHeight: 1.9,
    sorryAppear: 0,
    sorryTextForm: 0,
    sorryTextDisperse: 0,
    sorryForm: 0,
    sorryTint: 0,
    sorryAbsorb: 0,
    pandaReveal: 0,
    pandaMood: 0.35,
    pandaOffsetY: 0.78,
    pandaScale: 0.82,
    finaleProgress: 0,
  });

  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const onOrbitCompleteRef = useRef(onOrbitComplete);
  onOrbitCompleteRef.current = onOrbitComplete;
  const onSorryFinaleCompleteRef = useRef(onSorryFinaleComplete);
  onSorryFinaleCompleteRef.current = onSorryFinaleComplete;

  const prepareIntroBackdrop = () => {
    if (timelineRef.current) timelineRef.current.kill();
    gsap.set(choreography.current, {
      hnyAppear: 0,
      hnyForm: 0,
      hnyDissolve: 1,
      sakuraProgress: 0.48,
      night: 0.18,
      journey: 0,
      hearts: 0.25,
      orbitAngle: 0,
      orbitBlend: 1,
      orbitRadius: 7.5,
      orbitHeight: 1.9,
      sorryAppear: 0,
      sorryTextForm: 0,
      sorryTextDisperse: 0,
      sorryForm: 0,
      sorryTint: 0,
      sorryAbsorb: 0,
      pandaReveal: 0,
      pandaMood: 0.35,
      pandaOffsetY: 0.78,
      pandaScale: 0.82,
      finaleProgress: 0,
    });
  };

  useEffect(() => {
    if (replaySignal === 0) return;
    prepareIntroBackdrop();
  }, [replaySignal]);

  useEffect(() => {
    const c = choreography.current;

    if (stage === "intro") {
      prepareIntroBackdrop();
      return;
    }

    if (stage === "garden_orbit") {
      if (timelineRef.current) timelineRef.current.kill();
      // Start Question #1 song immediately when the New Year animation ends
      void audioManager.setMusicStage(
        currentQuestionIndex >= 23 ? "questions_after_23" : "questions"
      );

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (prefersReduced) {
        gsap.to(c, {
          hnyDissolve: 1,
          sakuraProgress: 1,
          night: 1,
          journey: 1,
          hearts: 1,
          orbitBlend: 0,
          pandaReveal: 1,
          pandaOffsetY: 0.78,
          pandaScale: 0.82,
          pandaMood: 0.35,
          duration: 0.9,
          ease: "power2.out",
          onComplete: () => {
            onOrbitCompleteRef.current?.();
          },
        });
        return;
      }

      // Reset orbit angle to 0 (front-facing wide scenic arc) and sweep a genuine 360° around the 3D Sakura garden
      gsap.set(c, {
        hnyDissolve: 1,
        sakuraProgress: 0.48,
        night: 0.18,
        journey: 0,
        hearts: 0.25,
        orbitAngle: 0,
        orbitBlend: 1,
        orbitRadius: 7.5,
        orbitHeight: 1.9,
        pandaReveal: 0,
        pandaMood: 0.35,
        pandaOffsetY: 0.78,
        pandaScale: 0.82,
        finaleProgress: 0,
      });

      const orbitTl = gsap.timeline({
        onComplete: () => {
          onOrbitCompleteRef.current?.();
        },
      });

      orbitTl
        .to(
          c,
          {
            orbitAngle: Math.PI * 2,
            duration: 8.0,
            ease: "power2.inOut",
          },
          0
        )
        .to(
          c,
          {
            sakuraProgress: 1,
            night: 1,
            journey: 1,
            hearts: 1,
            duration: 4.2,
            ease: "power1.inOut",
          },
          0
        )
        .to(
          c,
          {
            pandaReveal: 1,
            duration: 2.8,
            ease: "power2.out",
            onStart: () => {
              void audioManager.playSfx("panda_appearance");
            },
          },
          2.6
        )
        .to(
          c,
          {
            orbitRadius: ANIMATION_CONFIG.camera.pandaDistance,
            orbitHeight: 0.28,
            duration: 2.8,
            ease: "power2.inOut",
          },
          4.8
        )
        .to(
          c,
          {
            orbitBlend: 0,
            duration: 0.85,
            ease: "power2.out",
          },
          7.15
        );

      timelineRef.current = orbitTl;
      return () => {
        orbitTl.kill();
      };
    }

    if (stage === "questions") {
      if (timelineRef.current) timelineRef.current.kill();
      void audioManager.setMusicStage(
        currentQuestionIndex >= 23 ? "questions_after_23" : "questions"
      );
      gsap.to(c, {
        hnyDissolve: 1,
        sakuraProgress: 1,
        night: 1,
        journey: 1,
        hearts: 1,
        orbitBlend: 0,
        pandaReveal: 1,
        pandaOffsetY: 0.78,
        pandaScale: 0.82,
        pandaMood: 0.35,
        finaleProgress: 0,
        duration: 1.4,
        ease: "power3.inOut",
      });
    } else if (stage === "final_surprise") {
      if (timelineRef.current) timelineRef.current.kill();
      gsap.set(c, { orbitBlend: 0 });
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (prefersReduced) {
        void audioManager.setMusicStage("final_surprise");
        void audioManager.playSfx("final_effect");
        gsap.to(c, {
          hnyDissolve: 1,
          sakuraProgress: 1,
          night: 1,
          journey: 1,
          hearts: 1,
          sorryAppear: 0,
          pandaReveal: 1,
          pandaOffsetY: 0.44,
          pandaScale: 0.98,
          pandaMood: 0.85,
          duration: 0.9,
          onComplete: () => {
            onSorryFinaleCompleteRef.current?.();
          },
        });
        return;
      }

      // First show the Red Panda holding SORRY centered in the Sakura garden; once complete, transition seamlessly into the 3D Floating Flower Garden
      const finaleTl = gsap.timeline({
        onComplete: () => {
          onSorryFinaleCompleteRef.current?.();
        },
      });
      finaleTl
        .to(c, {
          hnyDissolve: 1,
          sakuraProgress: 1,
          night: 1,
          journey: 1,
          hearts: 1,
          pandaReveal: 1,
          pandaOffsetY: 0.42,
          pandaScale: 0.98,
          pandaMood: 0.0,
          sorryAppear: 0,
          sorryTextForm: 0,
          sorryTextDisperse: 0,
          sorryForm: 0,
          sorryTint: 0,
          sorryAbsorb: 0,
          duration: 1.4,
          ease: "power3.inOut",
          onStart: () => {
            void audioManager.setMusicStage("sorry_animation");
            void audioManager.playSfx("sorry_transition");
          },
        })
        // Hold the panda clearly displaying SORRY before entering the 3D Floating Flower Garden
        .to({}, { duration: 3.4 })
        .to(c, {
          pandaReveal: 0,
          finaleProgress: 1,
          duration: 1.0,
          ease: "power2.inOut",
          onStart: () => {
            void audioManager.setMusicStage("final_surprise");
            void audioManager.playSfx("final_effect");
          },
        });

      timelineRef.current = finaleTl;
    }
  }, [stage, currentQuestionIndex]);

  if (stage === "flower_garden") {
    return (
      <FloatingFlowerGarden3D
        photos={photos}
        activePhotoIndex={flowerPhotoIndex}
        paused={flowerPaused}
        onActivePhotoIndexChange={onFlowerPhotoIndexChange ?? (() => {})}
        onAllPhotosViewed={onAllFlowerPhotosViewed}
        onUserInteract={onFlowerUserInteract}
      />
    );
  }

  return (
    <>
      <fog attach="fog" args={["#90D5FF", 12, 30]} />
      <Atmosphere choreography={choreography} />

      <Environment resolution={256} frames={1}>
        <Lightformer form="ring" intensity={1.5} color="#ffffff" scale={8} position={[0, 6, 4]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.8} color="#fff4e4" scale={[6, 4, 1]} position={[5, 2, 5]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.0} color="#d6efff" scale={[8, 6, 1]} position={[-5, 1, -4]} target={[0, 0, 0]} />
      </Environment>

      <CameraRig choreography={choreography} stage={stage} />
      <SakuraGarden choreography={choreography} />
      <BeatWaveRibbons choreography={choreography} />
      <WordCloudEngine choreography={choreography} />
      <RedPanda
        choreography={choreography}
        happyPulseRef={happyPulseRef}
        isFinale={stage === "final_surprise"}
        reaction={pandaReaction}
        questionIndex={currentQuestionIndex}
      />
      <AmbientSparkles choreography={choreography} happyPulseRef={happyPulseRef} />
      <FloatingHearts choreography={choreography} />

      <ContactShadows
        position={[
          0,
          -1.04 +
            (stage === "questions" || stage === "garden_orbit"
              ? 0.64
              : stage === "final_surprise"
                ? 0.42
                : 0.08),
          0,
        ]}
        opacity={stage === "intro" ? 0.0 : 0.24}
        scale={6.5}
        blur={2.6}
        far={3.5}
        color="#2a1838"
      />
    </>
  );
}

export default function ExperienceCanvas(props: ExperienceCanvasProps) {
  return (
    <div className="fixed inset-0 z-10 w-full h-full bg-transparent" aria-hidden="true">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 0.18, 7.6], fov: 40, near: 0.1, far: 220 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
      >
        <SceneController {...props} />
      </Canvas>
    </div>
  );
}
