"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import gsap from "gsap";
import { audioManager } from "@/lib/audio/AudioManager";

// ==================== ANIMATION CONFIG ====================

export const ANIMATION_CONFIG = {
  timeline: {
    // Stage 1: Sakura Tunnel walk -> "HAPPY NEW YEAR" reveal at the end
    tunnelWalkDuration: 9.5,
    hnyAppearDuration: 1.8,
    hnyFormDuration: 3.0,
    hnyHoldDuration: 2.6,
    hnyFadeOutDuration: 1.2,

    // Stage 2: Framing for Questions
    questionsFramingDuration: 1.15,

    // Stage 3 (After Last Question): SORRY words -> SORRY formation -> 3D Red Panda holding SORRY placard
    sorryAppearDuration: 1.8,
    sorryTextFormDuration: 2.4,
    sorryTextHoldDuration: 1.3,
    sorryTextDisperseDuration: 1.5,
    sorryPandaFormDuration: 2.8,
    sorryPandaHoldDuration: 1.0,
    sorryTintDuration: 1.3,
    pandaRevealDuration: 2.3,
    sorryAbsorbDuration: 2.0,
  },

  camera: {
    tunnelStartZ: 10.5,
    tunnelEndZ: 4.8,
    pandaDistance: 5.1,
    breatheAmpX: 0.12,
    breatheAmpY: 0.05,
    breatheAmpZ: 0.07,
    lerpSpeed: 0.04,
  },

  words: {
    hnyDesktopCount: 2400,
    hnyMobileCount: 1350,
    sorryDesktopCount: 3400,
    sorryMobileCount: 1850,
    hnyMinScale: 0.62,
    hnyScaleRange: 0.88,
    sorryMinScale: 0.58,
    sorryScaleRange: 0.72,
  },

  tunnel: {
    blossomDesktopCount: 2800,
    blossomMobileCount: 1500,
    petalCount: 120,
    starCount: 320,
    fogHex: "#1D132F",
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

  sparkles: {
    count: 180,
    baseSpeed: 0.22,
    speedRange: 0.5,
    baseSize: 0.14,
    finaleSize: 0.24,
  },
} as const;

export type ExperienceStage = "intro" | "questions" | "final_surprise";

export interface ChoreographyState {
  tunnelProgress: number;     // 0..1 forward walk through the Sakura Tunnel
  hnyAppear: number;          // 0..1 HAPPY NEW YEAR words appear at end of tunnel
  hnyForm: number;            // 0..1 words form giant readable "HAPPY NEW YEAR"
  hnyDissolve: number;        // 0..1 fade/disperse cleanly into questions
  sorryAppear: number;        // 0..1 SORRY words appear after last question
  sorryTextForm: number;      // 0..1 SORRY words gather into "SORRY" formation
  sorryTextDisperse: number;  // 0..1 SORRY formation disperses toward Red Panda
  sorryForm: number;          // 0..1 SORRY words construct 3D Red Panda shape
  sorryTint: number;          // 0..1 SORRY words shift to Red Panda fur colors
  sorryAbsorb: number;        // 0..1 SORRY words absorb into 3D Red Panda fur
  pandaReveal: number;        // 0..1 realistic 3D Red Panda holding SORRY placard reveals
  pandaMood: number;          // 0 = sad apologetic, 1 = gentle warm appreciation
  pandaOffsetY: number;       // framing offset
  pandaScale: number;         // scale
  finaleProgress: number;     // 0..1 warm sparkles after final question
}

interface ExperienceCanvasProps {
  stage: ExperienceStage;
  isRestoredPartial: boolean;
  happyPulseRef: React.MutableRefObject<number>;
  skipSignal: number;
  replaySignal: number;
  onIntroComplete: () => void;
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
  ctx.font = `700 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;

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

function createPlacardTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 560;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const rand = mulberry32(1313);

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
  ctx.strokeStyle = "rgba(181, 73, 27, 0.34)";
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
  ctx.font = `700 210px "Space Grotesk", "Inter", system-ui, sans-serif`;
  ctx.fillText("SORRY", width / 2, height / 2 - 22);

  ctx.fillStyle = "#7e3b20";
  ctx.font = `italic 500 44px "Playfair Display", Georgia, serif`;
  ctx.fillText("from my whole heart", width / 2, height / 2 + 114);

  const hx = width / 2;
  const hy = height - 88;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.fillStyle = "#e0587e";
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

function createSoftGlowTexture(inner = "rgba(255,255,255,0.95)", mid = "rgba(255,214,230,0.4)"): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, inner);
  g.addColorStop(0.4, mid);
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createSakuraPetalGeometry(): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.052);
  s.bezierCurveTo(0.038, -0.038, 0.055, 0.008, 0.036, 0.044);
  s.bezierCurveTo(0.022, 0.062, 0.008, 0.056, 0, 0.038);
  s.bezierCurveTo(-0.008, 0.056, -0.022, 0.062, -0.036, 0.044);
  s.bezierCurveTo(-0.055, 0.008, -0.038, -0.038, 0, -0.052);
  const geo = new THREE.ShapeGeometry(s, 8);
  geo.computeVertexNormals();
  return geo;
}

// ==================== TARGET SAMPLERS ====================

interface TextFormationData {
  positions: Float32Array;
  count: number;
}

function sampleHappyNewYearTargets(count: number): TextFormationData {
  const width = 1100;
  const height = 520;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 220px "Space Grotesk", "Inter", Arial Black, system-ui, sans-serif`;
  ctx.fillText("HAPPY", width / 2, height * 0.3);
  ctx.font = `800 185px "Space Grotesk", "Inter", Arial Black, system-ui, sans-serif`;
  ctx.fillText("NEW YEAR", width / 2, height * 0.72);

  const img = ctx.getImageData(0, 0, width, height).data;
  const pixels: Array<[number, number]> = [];
  for (let y = 0; y < height; y += 3) {
    for (let x = 0; x < width; x += 3) {
      if (img[(y * width + x) * 4 + 3] > 110) pixels.push([x, y]);
    }
  }

  const rand = mulberry32(2027);
  const positions = new Float32Array(count * 3);
  const worldWidth = 8.4;
  const worldHeight = worldWidth * (height / width);

  for (let i = 0; i < count; i++) {
    const pick = pixels.length > 0 ? pixels[Math.floor(rand() * pixels.length)] : [width / 2, height / 2];
    const nx = (pick[0] + (rand() - 0.5) * 2.4) / width - 0.5;
    const ny = 0.5 - (pick[1] + (rand() - 0.5) * 2.4) / height;
    positions[i * 3] = nx * worldWidth;
    positions[i * 3 + 1] = ny * worldHeight + 0.55;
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
  const worldWidth = 7.0;
  const worldHeight = worldWidth * (height / width);

  for (let i = 0; i < count; i++) {
    const pick = pixels.length > 0 ? pixels[Math.floor(rand() * pixels.length)] : [width / 2, height / 2];
    const nx = (pick[0] + (rand() - 0.5) * 2.2) / width - 0.5;
    const ny = 0.5 - (pick[1] + (rand() - 0.5) * 2.2) / height;
    positions[i * 3] = nx * worldWidth;
    positions[i * 3 + 1] = ny * worldHeight + 0.55;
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

// ==================== SAKURA TUNNEL (ADAPTED FROM sumytsuki/sakura-tunnel) ====================

function SakuraTunnelEnvironment({ choreography }: { choreography: React.MutableRefObject<ChoreographyState> }) {
  const blossomRef = useRef<THREE.InstancedMesh>(null);
  const petalRef = useRef<THREE.InstancedMesh>(null);
  const { size } = useThree();
  const isCompact = size.width < 768;
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const tunnel = useMemo(() => {
    const rand = mulberry32(4242);

    // Moonlit plum-twilight stars
    const starPos = new Float32Array(ANIMATION_CONFIG.tunnel.starCount * 3);
    for (let i = 0; i < ANIMATION_CONFIG.tunnel.starCount; i++) {
      const th = rand() * Math.PI * 2;
      const ph = rand() * Math.PI * 0.42 + 0.08;
      const r = 28 + rand() * 14;
      starPos[i * 3] = Math.cos(th) * Math.sin(ph) * r;
      starPos[i * 3 + 1] = Math.cos(ph) * r + 1.5;
      starPos[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * r - 8.0;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));

    // Arching avenue of Sakura trees along both sides (matching sakura-tunnel/main.py layout)
    const trunkGeos: THREE.BufferGeometry[] = [];
    const canopyCenters: Array<{ pos: THREE.Vector3; rx: number; ry: number; rz: number }> = [];
    const lanterns: Array<[number, number, number]> = [];

    for (let i = 0; i < 5; i++) {
      for (const side of [-1, 1]) {
        const z0 = 6.5 - i * 5.2 + (side > 0 ? 0.8 : -1.4) + (rand() - 0.5) * 0.6;
        const base = new THREE.Vector3(side * 3.85, -1.1, z0);
        const mid = new THREE.Vector3(side * 2.95, 1.45, z0 - 0.2);
        const top = new THREE.Vector3(side * 1.45, 3.35, z0 - 0.4);
        trunkGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([base, mid, top]), 12, 0.22, 8, false));

        const arch = new THREE.Vector3(side * 0.15, 3.85, z0 - 0.2);
        const sideBr = new THREE.Vector3(side * 2.35, 2.75, z0 + 0.9);
        trunkGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([mid, top, arch]), 10, 0.11, 6, false));
        trunkGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([mid, sideBr]), 8, 0.09, 6, false));

        canopyCenters.push({ pos: top, rx: 1.7, ry: 0.95, rz: 1.65 });
        canopyCenters.push({ pos: arch, rx: 1.55, ry: 0.85, rz: 1.5 });
        canopyCenters.push({ pos: sideBr, rx: 1.45, ry: 0.85, rz: 1.4 });

        lanterns.push([side * 2.35, -1.05, z0 + 0.8]);
      }
    }

    // Pink & warm lantern-kissed Sakura blossom clusters
    const bCount = ANIMATION_CONFIG.tunnel.blossomDesktopCount;
    const blossomGeo = new THREE.DodecahedronGeometry(0.15, 1);
    const palette = [
      new THREE.Color("#EC6E9E"),
      new THREE.Color("#FFBBD6"),
      new THREE.Color("#FFF2F7"),
      new THREE.Color("#C94C84"),
      new THREE.Color("#FF802B").lerp(new THREE.Color("#FFBBD6"), 0.55), // warm lantern bounce
    ];
    const blossoms = Array.from({ length: bCount }, (_, i) => {
      const c = canopyCenters[i % canopyCenters.length];
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      const r = Math.pow(rand(), 0.45);
      return {
        pos: new THREE.Vector3(
          c.pos.x + r * c.rx * Math.sin(ph) * Math.cos(th),
          c.pos.y + r * c.ry * Math.cos(ph),
          c.pos.z + r * c.rz * Math.sin(ph) * Math.sin(th)
        ),
        scale: 0.65 + rand() * 0.95,
        rot: new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI),
        color: palette[Math.floor(rand() * palette.length)],
      };
    });

    // Vermilion Torii gates straddling the avenue (z = -2.5 and z = -11.5)
    const gateZs = [-2.5, -11.5];

    // Drifting Sakura petals in the tunnel breeze
    const petalGeo = createSakuraPetalGeometry();
    const petals = Array.from({ length: ANIMATION_CONFIG.tunnel.petalCount }, () => ({
      x: (rand() - 0.5) * 9.0,
      y: rand() * 5.8 - 0.6,
      z: 7.5 - rand() * 22.0,
      speedY: 0.25 + rand() * 0.35,
      speedX: 0.15 + rand() * 0.25,
      phase: rand() * Math.PI * 2,
      rotSpeed: 0.8 + rand() * 1.4,
      scale: 0.75 + rand() * 0.65,
    }));

    const moonGlow = createSoftGlowTexture("rgba(255,246,238,0.95)", "rgba(219,194,214,0.34)");
    return { starGeo, trunkGeos, lanterns, blossomGeo, blossoms, gateZs, petalGeo, petals, moonGlow };
  }, []);

  useEffect(() => {
    const mesh = blossomRef.current;
    if (!mesh) return;
    tunnel.blossoms.forEach((b, i) => {
      dummy.position.copy(b.pos);
      dummy.rotation.copy(b.rot);
      dummy.scale.setScalar(b.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, b.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [tunnel, dummy]);

  useEffect(() => {
    if (blossomRef.current) {
      blossomRef.current.count = isCompact
        ? ANIMATION_CONFIG.tunnel.blossomMobileCount
        : ANIMATION_CONFIG.tunnel.blossomDesktopCount;
    }
  }, [isCompact]);

  useEffect(() => {
    return () => {
      tunnel.starGeo.dispose();
      tunnel.trunkGeos.forEach((g) => g.dispose());
      tunnel.blossomGeo.dispose();
      tunnel.petalGeo.dispose();
      tunnel.moonGlow.dispose();
    };
  }, [tunnel]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pMesh = petalRef.current;
    if (pMesh) {
      tunnel.petals.forEach((p, i) => {
        const y = ((p.y - t * p.speedY + 5.8) % 6.2) - 1.0;
        const x = p.x + Math.sin(t * 0.8 + p.phase) * 0.55;
        dummy.position.set(x, y, p.z);
        dummy.rotation.set(t * p.rotSpeed + p.phase, t * p.rotSpeed * 0.7, Math.sin(t + p.phase));
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        pMesh.setMatrixAt(i, dummy.matrix);
      });
      pMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Stars & luminous twilight moon */}
      <points geometry={tunnel.starGeo}>
        <pointsMaterial color="#fff5fa" size={0.16} sizeAttenuation transparent opacity={0.82} depthWrite={false} />
      </points>
      <group position={[2.8, 4.6, -21]}>
        <mesh>
          <sphereGeometry args={[1.15, 32, 32]} />
          <meshBasicMaterial color="#fff7f0" />
        </mesh>
        <sprite scale={[7.2, 7.2, 1]}>
          <spriteMaterial map={tunnel.moonGlow} transparent opacity={0.75} depthWrite={false} />
        </sprite>
      </group>

      {/* Wet twilight ground & central stone avenue */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.1, -6]} receiveShadow>
        <planeGeometry args={[48, 48]} />
        <meshStandardMaterial color="#231630" roughness={0.62} metalness={0.15} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.08, -6]} receiveShadow>
        <planeGeometry args={[2.9, 44]} />
        <meshStandardMaterial color="#453a57" roughness={0.34} metalness={0.22} />
      </mesh>

      {/* Arching Sakura trunks */}
      {tunnel.trunkGeos.map((geo, i) => (
        <mesh key={`tr-${i}`} geometry={geo} castShadow receiveShadow>
          <meshStandardMaterial color="#2a1924" roughness={0.9} />
        </mesh>
      ))}

      {/* Dense Sakura tunnel canopies */}
      <instancedMesh ref={blossomRef} args={[tunnel.blossomGeo, undefined, ANIMATION_CONFIG.tunnel.blossomDesktopCount]} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.75} />
      </instancedMesh>

      {/* Vermilion Torii Gates */}
      {tunnel.gateZs.map((gz, i) => (
        <group key={`torii-${i}`} position={[0, -1.1, gz]}>
          <mesh position={[-1.75, 1.85, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.16, 3.7, 14]} />
            <meshStandardMaterial color="#c9231a" roughness={0.58} />
          </mesh>
          <mesh position={[1.75, 1.85, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.16, 3.7, 14]} />
            <meshStandardMaterial color="#c9231a" roughness={0.58} />
          </mesh>
          <mesh position={[0, 3.1, 0]} castShadow>
            <boxGeometry args={[4.1, 0.2, 0.22]} />
            <meshStandardMaterial color="#c9231a" roughness={0.58} />
          </mesh>
          <mesh position={[0, 3.68, 0]} castShadow>
            <boxGeometry args={[4.9, 0.26, 0.3]} />
            <meshStandardMaterial color="#b31914" roughness={0.55} />
          </mesh>
          <mesh position={[0, 3.84, 0]}>
            <boxGeometry args={[5.1, 0.1, 0.34]} />
            <meshStandardMaterial color="#18121e" roughness={0.65} />
          </mesh>
        </group>
      ))}

      {/* Glowing stone lanterns lining the avenue */}
      {tunnel.lanterns.map((pos, i) => (
        <group key={`lan-${i}`} position={pos}>
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[0.14, 0.2, 0.7, 6]} />
            <meshStandardMaterial color="#584d69" roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.85, 0]}>
            <boxGeometry args={[0.28, 0.28, 0.28]} />
            <meshStandardMaterial color="#ffe5ba" emissive="#ff9640" emissiveIntensity={1.85} roughness={0.4} />
          </mesh>
          <mesh position={[0, 1.12, 0]}>
            <coneGeometry args={[0.36, 0.22, 6]} />
            <meshStandardMaterial color="#4a405a" roughness={0.88} />
          </mesh>
          {i < 4 && (
            <pointLight position={[0, 0.9, 0]} color="#ff9d4d" intensity={1.9} distance={6.5} decay={2} />
          )}
        </group>
      ))}

      {/* Gentle drifting Sakura petals */}
      <instancedMesh ref={petalRef} args={[tunnel.petalGeo, undefined, ANIMATION_CONFIG.tunnel.petalCount]} frustumCulled={false}>
        <meshBasicMaterial color="#ffc4dc" side={THREE.DoubleSide} transparent opacity={0.88} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}

// ==================== WORD CLOUD ENGINE (CURSOR-REACTIVE HNY & SORRY) ====================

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
  uniform vec2 uCursor;

  varying vec2 vUv;
  varying float vAlpha;

  float easeInOutCubic(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
  }

  void main() {
    vUv = uv;
    float localForm = clamp((uForm - aDelay * 0.4) / max(0.001, 1.0 - aDelay * 0.4), 0.0, 1.0);
    float formEased = easeInOutCubic(localForm);
    float localDissolve = clamp((uDissolve - aDelay * 0.35) / max(0.001, 1.0 - aDelay * 0.35), 0.0, 1.0);
    float dissolveEased = easeInOutCubic(localDissolve);

    float driftAmp = mix(0.85, 0.02, formEased);
    vec3 drift = vec3(
      sin(uTime * aSpeed * 0.65 + aPhase) * 0.75,
      cos(uTime * aSpeed * 0.55 + aPhase * 1.3) * 0.5,
      sin(uTime * aSpeed * 0.4 + aPhase * 0.8) * 0.4
    ) * driftAmp;

    vec3 pos = mix(aStartPos, aTargetPos, formEased) + drift;
    pos += aDissolveDir * dissolveEased * (5.2 + aSpeed * 2.2);

    // Cursor-reactive breeze flow
    vec2 toWord = pos.xy - uCursor;
    float cDist = length(toWord);
    float cInf = smoothstep(2.4, 0.0, cDist);
    vec2 cDir = cDist > 0.001 ? toWord / cDist : vec2(0.0, 1.0);
    pos.xy += cDir * cInf * mix(1.0, 0.42, formEased);
    pos.z += cInf * 0.42;

    float tilt = (1.0 - formEased) * sin(uTime * aSpeed + aPhase) * 0.36;
    float ct = cos(tilt);
    float st = sin(tilt);
    vec2 localQuad = position.xy * aScale * mix(1.45, 0.84, formEased);
    vec2 rotated = vec2(localQuad.x * ct - localQuad.y * st, localQuad.x * st + localQuad.y * ct);

    vec4 mvPos = viewMatrix * modelMatrix * vec4(pos, 1.0);
    mvPos.xy += rotated;
    gl_Position = projectionMatrix * mvPos;

    float baseFade = smoothstep(0.0, 1.0, clamp((uAppear - aDelay * 0.5) / 0.5, 0.0, 1.0));
    float dissolveFade = 1.0 - smoothstep(0.18, 0.96, localDissolve);
    vAlpha = baseFade * dissolveFade * mix(0.84, 0.99, formEased);
  }
`;

const HNY_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying float vAlpha;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float alpha = tex.a * vAlpha;
    if (alpha < 0.03) discard;
    // Luminous soft-blush ivory glowing clearly in the moonlit Sakura tunnel
    gl_FragColor = vec4(1.0, 0.90, 0.95, alpha);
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
    float localAppear = clamp((uAppear - aDelay * 0.5) / 0.5, 0.0, 1.0);
    float localTextForm = clamp((uTextForm - aDelay * 0.36) / max(0.001, 1.0 - aDelay * 0.36), 0.0, 1.0);
    float textFormEased = easeInOutQuart(localTextForm);
    float localDisperse = clamp((uTextDisperse - aDelay * 0.32) / max(0.001, 1.0 - aDelay * 0.32), 0.0, 1.0);
    float disperseEased = easeInOutQuart(localDisperse);
    float localForm = clamp((uForm - aDelay * 0.38) / max(0.001, 1.0 - aDelay * 0.38), 0.0, 1.0);
    float formEased = easeInOutQuart(localForm);

    vec3 textPos = mix(aStartPos, aTextTargetPos, textFormEased);
    vec3 disperseTarget = vec3(
      aStartPos.x * 0.85 + sin(aPhase * 2.1) * 1.4,
      aStartPos.y * 0.75 + 0.4,
      aStartPos.z * 0.75
    );
    vec3 midSwirl = mix(textPos, disperseTarget, disperseEased);

    float vortex = sin(formEased * 3.14159265) * 1.45;
    vec3 swirl = vec3(
      cos(aPhase + uTime * 0.7 + formEased * 4.2) * vortex,
      sin(aPhase * 1.4 + uTime * 0.5 + formEased * 2.8) * vortex * 0.65,
      sin(aPhase * 0.9 + formEased * 3.6) * vortex
    );

    float inTextHold = textFormEased * (1.0 - disperseEased);
    float idleDrift = mix(1.0, 0.025, max(formEased, inTextHold));
    vec3 drift = vec3(
      sin(uTime * aSpeed * 0.8 + aPhase) * 1.05,
      cos(uTime * aSpeed * 0.65 + aPhase * 1.5) * 0.75,
      sin(uTime * aSpeed * 0.5 + aPhase * 0.7) * 0.6
    ) * idleDrift;

    vec3 targetScaled = aTargetPos * uPandaScale + vec3(0.0, uPandaOffsetY, 0.0);
    float distFromHeart = length(aTargetPos - vec3(0.0, 0.05, 0.0));
    float localAbsorb = clamp((uAbsorb * 1.55 - distFromHeart * 0.28 - aDelay * 0.16) / 0.45, 0.0, 1.0);
    float absorbEased = smoothstep(0.0, 1.0, localAbsorb);

    vec3 inwardPull = normalize(aTargetPos + vec3(0.0001)) * (-0.09 * absorbEased);
    vec3 pos = mix(midSwirl, targetScaled, formEased) + drift + swirl + inwardPull;
    pos.y += sin(uTime * 1.9) * 0.025 * formEased * smoothstep(-1.0, 1.2, aTargetPos.y);

    // Cursor-reactive breeze flow for SORRY words
    vec2 toWordS = pos.xy - uCursor;
    float cDistS = length(toWordS);
    float cInfS = smoothstep(2.3, 0.0, cDistS) * (1.0 - absorbEased);
    vec2 cDirS = cDistS > 0.001 ? toWordS / cDistS : vec2(0.0, 1.0);
    pos.xy += cDirS * cInfS * mix(0.95, 0.38, max(formEased, inTextHold));
    pos.z += cInfS * 0.42;

    float tilt = mix(sin(uTime * aSpeed + aPhase) * 0.48, 0.0, max(formEased, inTextHold));
    float ct = cos(tilt);
    float st = sin(tilt);
    float sizeFactor = mix(1.6, 0.92, max(formEased, inTextHold * 0.88)) * (1.0 - absorbEased * 0.82);
    vec2 localQuad = position.xy * aScale * sizeFactor;
    vec2 rotated = vec2(localQuad.x * ct - localQuad.y * st, localQuad.x * st + localQuad.y * ct);

    vec4 mvPos = viewMatrix * modelMatrix * vec4(pos, 1.0);
    mvPos.xy += rotated;
    gl_Position = projectionMatrix * mvPos;

    vec3 blushWord = vec3(1.0, 0.85, 0.92);
    float tintWave = clamp(uTint * 1.35 - distFromHeart * 0.18, 0.0, 1.0);
    vColor = mix(blushWord, aFurColor, smoothstep(0.0, 1.0, max(tintWave, absorbEased * 0.85)));
    vAlpha = smoothstep(0.0, 1.0, localAppear) * mix(0.85, 0.98, max(formEased, inTextHold)) * (1.0 - absorbEased);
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
      hnyStart[i * 3] = (hnyRand() - 0.5) * 18;
      hnyStart[i * 3 + 1] = (hnyRand() - 0.5) * 10 + 0.5;
      hnyStart[i * 3 + 2] = (hnyRand() - 0.5) * 10 - 1.0;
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
      sStart[i * 3 + 1] = Math.sin(phi) * radius * 0.75 + 0.3;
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
    cursorSmooth.current.x = THREE.MathUtils.lerp(cursorSmooth.current.x, pointer.x * viewport.width * 0.52, dt * 8.0);
    cursorSmooth.current.y = THREE.MathUtils.lerp(cursorSmooth.current.y, pointer.y * viewport.height * 0.52, dt * 8.0);

    if (hnyMatRef.current) {
      hnyMatRef.current.uniforms.uTime.value = t;
      hnyMatRef.current.uniforms.uAppear.value = c.hnyAppear;
      hnyMatRef.current.uniforms.uForm.value = c.hnyForm;
      hnyMatRef.current.uniforms.uDissolve.value = c.hnyDissolve;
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
    () => ({ uMap: { value: hnyTexture }, uTime: { value: 0 }, uAppear: { value: 0 }, uForm: { value: 0 }, uDissolve: { value: 0 }, uCursor: { value: new THREE.Vector2(99, 99) } }),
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
}: {
  choreography: React.MutableRefObject<ChoreographyState>;
  happyPulseRef: React.MutableRefObject<number>;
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

  const bodyMatRefs = useRef<Array<THREE.Material | null>>([]);
  const headMatRefs = useRef<Array<THREE.Material | null>>([]);
  const earMatRefs = useRef<Array<THREE.Material | null>>([]);
  const limbMatRefs = useRef<Array<THREE.Material | null>>([]);
  const tailMatRefs = useRef<Array<THREE.Material | null>>([]);

  const blinkState = useRef({ nextBlink: 2.2, timer: 0, closing: false, value: 0, doubleBlink: false });
  const lookSmooth = useRef({ x: 0, y: 0 });
  const { pointer } = useThree();

  const assets = useMemo(() => {
    const rustFur = createFurPBRTextures("#c45521", "#e57d3f", "#8a2f10", 111, { repeatX: 2.5, repeatY: 2.5 });
    const creamFur = createFurPBRTextures("#f8efe2", "#ffffff", "#deccb4", 222, { repeatX: 2, repeatY: 2 });
    const espressoFur = createFurPBRTextures("#2d1b15", "#4c2f23", "#160c09", 333, { repeatX: 2, repeatY: 2 });
    const furShellAlpha = createFurShellAlphaTexture(909);
    const faceMask = createFaceMaskTexture();
    const eyeIris = createEyeIrisTexture();
    const sorryCard = createPlacardTexture();
    return { rustFur, creamFur, espressoFur, furShellAlpha, faceMask, eyeIris, sorryCard };
  }, []);

  useEffect(() => {
    return () => {
      assets.rustFur.dispose();
      assets.creamFur.dispose();
      assets.espressoFur.dispose();
      assets.furShellAlpha.dispose();
      assets.faceMask.dispose();
      assets.eyeIris.dispose();
      assets.sorryCard.dispose();
    };
  }, [assets]);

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
    const joy = Math.max(c.pandaMood, happyPulseRef.current);

    const pCfg = ANIMATION_CONFIG.panda;
    lookSmooth.current.x = THREE.MathUtils.lerp(lookSmooth.current.x, pointer.x, dt * pCfg.gazeFollowSpeed);
    lookSmooth.current.y = THREE.MathUtils.lerp(lookSmooth.current.y, pointer.y, dt * pCfg.gazeFollowSpeed);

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
      const sadTiltZ = THREE.MathUtils.lerp(pCfg.sadHeadTiltZ, pCfg.happyHeadTiltZ, joy);
      const sadPitchX = THREE.MathUtils.lerp(pCfg.sadHeadPitchX, pCfg.happyHeadPitchX, joy);
      const idleSway = Math.sin(t * 0.85) * 0.035;
      headGroupRef.current.rotation.z = sadTiltZ + idleSway + lookSmooth.current.x * -0.04;
      headGroupRef.current.rotation.y = lookSmooth.current.x * 0.22 + Math.sin(t * 0.52) * 0.03;
      headGroupRef.current.rotation.x = sadPitchX - lookSmooth.current.y * 0.14 + (breathe - 0.5) * 0.03;
      headGroupRef.current.position.y = 0.88 + breathe * 0.028;
    }

    const earTwitch = Math.pow(Math.max(0, Math.sin(t * 0.9 + Math.sin(t * 0.37) * 2.0)), 18) * 0.08;
    if (earLRef.current && earRRef.current) {
      const droop = THREE.MathUtils.lerp(0.2, 0.0, joy);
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

    const tearOp = THREE.MathUtils.lerp(0.75, 0.35, joy) * rHead * (0.7 + 0.3 * Math.sin(t * 2.4));
    if (tearLRef.current && tearRRef.current) {
      (tearLRef.current.material as THREE.MeshPhysicalMaterial).opacity = tearOp;
      (tearRRef.current.material as THREE.MeshPhysicalMaterial).opacity = tearOp * 0.85;
      tearLRef.current.visible = tearOp > 0.02;
      tearRRef.current.visible = tearOp > 0.02;
    }

    if (placardGroupRef.current) {
      placardGroupRef.current.position.y = -0.09 + breathe * 0.024;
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

      {[-1, 1].map((side) => (
        <group key={`hind-${side}`} position={[side * 0.45, -0.92, 0.2]}>
          <mesh scale={[1.0, 0.72, 1.28]} castShadow receiveShadow>
            <sphereGeometry args={[0.26, 28, 28]} />
            <meshStandardMaterial ref={registerMat(limbMatRefs.current)} map={assets.espressoFur.map} bumpMap={assets.espressoFur.bumpMap} bumpScale={0.024} roughness={0.9} />
          </mesh>
        </group>
      ))}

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
          <meshStandardMaterial ref={registerMat(limbMatRefs.current)} map={assets.sorryCard} roughness={0.72} metalness={0.02} />
        </mesh>
      </group>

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

    const palette = [new THREE.Color("#fff7ef"), new THREE.Color("#ffd0e4"), new THREE.Color("#ff8fbe"), new THREE.Color("#ffe9bd")];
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
    const visibility = Math.max(c.finaleProgress * 0.9, happyPulseRef.current * 0.85, 0.16);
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
        arr[i * 3 + 1] = ((basePositions[i * 3 + 1] + t * s * (0.32 + c.finaleProgress * 0.55) + 4) % 8) - 4;
        arr[i * 3 + 2] = basePositions[i * 3 + 2] + Math.cos(t * s * 0.7 + i) * 0.25;
      }
      attr.needsUpdate = true;
    }
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial ref={matRef} map={glowTex} vertexColors transparent opacity={0.16} size={0.16} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

// ==================== CAMERA & TIMELINE CONTROLLER ====================

function CameraRig({ choreography }: { choreography: React.MutableRefObject<ChoreographyState> }) {
  const { camera, size } = useThree();
  const camCfg = ANIMATION_CONFIG.camera;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const c = choreography.current;
    const aspect = size.width / Math.max(1, size.height);
    const responsiveDist = aspect < 1 ? THREE.MathUtils.clamp(1.0 / Math.max(0.48, aspect), 1.0, 1.92) : 1.0;

    const tunnelZ = THREE.MathUtils.lerp(camCfg.tunnelStartZ, camCfg.tunnelEndZ, c.tunnelProgress);
    const targetZ = THREE.MathUtils.lerp(tunnelZ, camCfg.pandaDistance, c.pandaReveal) * responsiveDist;
    const targetY = THREE.MathUtils.lerp(0.55, 0.32, c.pandaReveal);

    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ + Math.sin(t * 0.35) * camCfg.breatheAmpZ, camCfg.lerpSpeed);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY + Math.cos(t * 0.28) * camCfg.breatheAmpY, camCfg.lerpSpeed);
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, Math.sin(t * 0.22) * camCfg.breatheAmpX, camCfg.lerpSpeed);
    camera.lookAt(0, c.pandaOffsetY * 0.45 + 0.35 * (1 - c.pandaReveal) + 0.12 * c.pandaReveal, 0);
  });
  return null;
}

function SceneController({
  stage,
  isRestoredPartial,
  happyPulseRef,
  skipSignal,
  replaySignal,
  onIntroComplete,
}: ExperienceCanvasProps) {
  const choreography = useRef<ChoreographyState>({
    tunnelProgress: 0,
    hnyAppear: 0,
    hnyForm: 0,
    hnyDissolve: 0,
    sorryAppear: 0,
    sorryTextForm: 0,
    sorryTextDisperse: 0,
    sorryForm: 0,
    sorryTint: 0,
    sorryAbsorb: 0,
    pandaReveal: 0,
    pandaMood: 0,
    pandaOffsetY: 0,
    pandaScale: 1,
    finaleProgress: 0,
  });

  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const completedRef = useRef(false);

  // STAGE 1: Sakura Tunnel Walk -> "HAPPY NEW YEAR" displayed at the end -> Questions
  const runIntroTimeline = (fastMode = false) => {
    if (timelineRef.current) timelineRef.current.kill();
    completedRef.current = false;
    const c = choreography.current;

    if (fastMode) {
      gsap.set(c, {
        tunnelProgress: 1,
        hnyAppear: 0,
        hnyForm: 1,
        hnyDissolve: 1,
        sorryAppear: 0,
        sorryTextForm: 0,
        sorryTextDisperse: 0,
        sorryForm: 0,
        sorryTint: 0,
        sorryAbsorb: 0,
        pandaReveal: 0,
        pandaMood: 0,
        pandaOffsetY: 0,
        pandaScale: 1,
        finaleProgress: 0,
      });
      onIntroComplete();
      return;
    }

    gsap.set(c, {
      tunnelProgress: 0,
      hnyAppear: 0,
      hnyForm: 0,
      hnyDissolve: 0,
      sorryAppear: 0,
      sorryTextForm: 0,
      sorryTextDisperse: 0,
      sorryForm: 0,
      sorryTint: 0,
      sorryAbsorb: 0,
      pandaReveal: 0,
      pandaMood: 0,
      pandaOffsetY: 0,
      pandaScale: 1,
      finaleProgress: 0,
    });

    const tc = ANIMATION_CONFIG.timeline;
    const tl = gsap.timeline({
      onComplete: () => {
        if (!completedRef.current) {
          completedRef.current = true;
          onIntroComplete();
        }
      },
    });

    // Walk forward through the moonlit Sakura Tunnel -> display ONLY "HAPPY NEW YEAR" at the end
    tl.to(c, {
      tunnelProgress: 1,
      duration: tc.tunnelWalkDuration,
      ease: "sine.inOut",
      onStart: () => {
        void audioManager.setMusicStage("intro_ambient");
        void audioManager.playSfx("floating_words");
      },
    })
      .to(
        c,
        {
          hnyAppear: 1,
          duration: tc.hnyAppearDuration,
          ease: "power2.out",
        },
        "-=2.6"
      )
      .to(
        c,
        {
          hnyForm: 1,
          duration: tc.hnyFormDuration,
          ease: "power3.inOut",
          onStart: () => {
            void audioManager.setMusicStage("new_year_formation");
            void audioManager.playSfx("word_formation");
          },
          onComplete: () => {
            void audioManager.playSfx("new_year_chime");
          },
        },
        "-=1.2"
      )
      .to({}, { duration: tc.hnyHoldDuration })
      .to(c, {
        hnyDissolve: 1,
        duration: tc.hnyDissolveDuration,
        ease: "power2.inOut",
      });

    timelineRef.current = tl;
  };

  // STAGE 3 (After Last Question): SORRY words -> SORRY formation -> 3D Red Panda holding SORRY placard!
  const runSorryFinaleTimeline = () => {
    if (timelineRef.current) timelineRef.current.kill();
    const c = choreography.current;
    const tc = ANIMATION_CONFIG.timeline;

    gsap.set(c, {
      tunnelProgress: 1,
      hnyDissolve: 1,
      sorryAppear: 0,
      sorryTextForm: 0,
      sorryTextDisperse: 0,
      sorryForm: 0,
      sorryTint: 0,
      sorryAbsorb: 0,
      pandaReveal: 0,
      pandaMood: 0,
      pandaOffsetY: 0.45,
      pandaScale: 0.94,
      finaleProgress: 0.35,
    });

    const tl = gsap.timeline();
    tl.to(c, {
      sorryAppear: 1,
      duration: tc.sorryAppearDuration,
      ease: "power2.out",
      onStart: () => {
        void audioManager.setMusicStage("sorry_animation");
        void audioManager.playSfx("sorry_transition");
      },
    })
      .to(
        c,
        {
          sorryTextForm: 1,
          duration: tc.sorryTextFormDuration,
          ease: "power3.inOut",
          onStart: () => {
            void audioManager.playSfx("word_formation");
          },
        },
        "-=0.4"
      )
      .to({}, { duration: tc.sorryTextHoldDuration })
      .to(c, {
        sorryTextDisperse: 1,
        duration: tc.sorryTextDisperseDuration,
        ease: "power2.inOut",
      })
      .to(
        c,
        {
          sorryForm: 1,
          duration: tc.sorryPandaFormDuration,
          ease: "power3.inOut",
        },
        "<+=0.4"
      )
      .to({}, { duration: tc.sorryPandaHoldDuration })
      .to(c, {
        sorryTint: 1,
        duration: tc.sorryTintDuration,
        ease: "power2.inOut",
        onStart: () => {
          void audioManager.setMusicStage("panda_transformation");
          void audioManager.playSfx("transformation");
        },
      })
      .to(
        c,
        {
          pandaReveal: 1,
          finaleProgress: 1,
          duration: tc.pandaRevealDuration,
          ease: "power2.inOut",
          onComplete: () => {
            void audioManager.setMusicStage("final_surprise");
            void audioManager.playSfx("panda_appearance");
            void audioManager.playSfx("final_effect");
          },
        },
        "<+=0.25"
      )
      .to(c, { sorryAbsorb: 1, duration: tc.sorryAbsorbDuration, ease: "power2.inOut" }, "<+=0.15");

    timelineRef.current = tl;
  };

  useEffect(() => {
    if (stage === "final_surprise") {
      runSorryFinaleTimeline();
      return () => {
        timelineRef.current?.kill();
      };
    }

    if (isRestoredPartial) {
      runIntroTimeline(true);
    } else if (stage === "intro") {
      runIntroTimeline(false);
    }

    return () => {
      timelineRef.current?.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (skipSignal === 0) return;
    if (timelineRef.current) timelineRef.current.kill();
    gsap.to(choreography.current, {
      tunnelProgress: 1,
      hnyDissolve: 1,
      duration: 0.7,
      ease: "power2.out",
      onComplete: () => {
        if (!completedRef.current) {
          completedRef.current = true;
          onIntroComplete();
        }
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skipSignal]);

  useEffect(() => {
    if (replaySignal === 0) return;
    runIntroTimeline(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replaySignal]);

  useEffect(() => {
    if (stage === "questions") {
      void audioManager.setMusicStage("questions");
      gsap.to(choreography.current, {
        tunnelProgress: 1,
        hnyDissolve: 1,
        pandaReveal: 0,
        finaleProgress: 0,
        duration: ANIMATION_CONFIG.timeline.questionsFramingDuration,
        ease: "power3.inOut",
      });
    } else if (stage === "final_surprise") {
      runSorryFinaleTimeline();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  return (
    <>
      <color attach="background" args={[ANIMATION_CONFIG.tunnel.fogHex]} />
      <fog attach="fog" args={[ANIMATION_CONFIG.tunnel.fogHex, 9, 25]} />

      <hemisphereLight args={["#ffdfed", "#231736", 1.05]} />
      <directionalLight
        position={[4.2, 5.8, 5.5]}
        intensity={1.9}
        color="#ffe6d4"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-radius={4}
      />
      <directionalLight position={[-4.5, 2.8, -3.5]} intensity={1.15} color="#ffb7d5" />
      <directionalLight position={[0, -2.5, 4]} intensity={0.45} color="#e2cbf5" />

      <Environment resolution={256} frames={1}>
        <Lightformer form="ring" intensity={1.35} color="#ffebf4" scale={8} position={[0, 6, 4]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.5} color="#ffe8d6" scale={[6, 4, 1]} position={[5, 2, 5]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.95} color="#c9b4f0" scale={[8, 6, 1]} position={[-5, 1, -4]} target={[0, 0, 0]} />
      </Environment>

      <CameraRig choreography={choreography} />
      <SakuraTunnelEnvironment choreography={choreography} />
      <WordCloudEngine choreography={choreography} />
      <RedPanda choreography={choreography} happyPulseRef={happyPulseRef} />
      <AmbientSparkles choreography={choreography} happyPulseRef={happyPulseRef} />

      <ContactShadows
        position={[0, -1.04 + (stage === "final_surprise" ? 0.45 : 0.0), 0]}
        opacity={stage === "final_surprise" ? 0.28 : 0.0}
        scale={6.5}
        blur={2.6}
        far={3.5}
        color="#120b1f"
      />
    </>
  );
}

export default function ExperienceCanvas(props: ExperienceCanvasProps) {
  return (
    <div className="fixed inset-0 z-0 w-full h-full bg-[#1D132F]" aria-hidden="true">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 0.55, 10.5], fov: 42, near: 0.1, far: 70 }}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
      >
        <SceneController {...props} />
      </Canvas>
    </div>
  );
}
