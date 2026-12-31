"use client";


import React, { useEffect, useMemo, useRef } from "react";

import { Canvas, useFrame, useThree } from "@react-three/fiber";

import { Environment, Lightformer, ContactShadows } from "@react-three/drei";

import * as THREE from "three";

import gsap from "gsap";

import { audioManager } from "@/lib/audio/AudioManager";


// ==================== ANIMATION CONFIG ====================

/**
 * Central Animation Control File for Beyond Words
 * Edit any timing, speed, count, color, or motion intensity here in one place.
 */
export const ANIMATION_CONFIG = {
  // 1. Overall Sequence & Timing (seconds)
  timeline: {
    hnyAppearDuration: 1.5,
    hnyFormDelay: 0.35,
    hnyFormDuration: 3.1,
    hnyHoldDuration: 2.0,

    hnyDissolveDuration: 2.0,
    sunsetTransitionDuration: 2.8,
    sunsetTargetProgress: 0.52,

    sorryAppearDuration: 1.8,
    sorryTextFormDuration: 2.4,
    sorryTextHoldDuration: 1.25,
    sorryTextDisperseDuration: 1.75,
    twilightTransitionDuration: 3.4,

    sorryPandaFormDuration: 2.8,
    sorryPandaHoldDuration: 1.0,
    sorryTintDuration: 1.35,
    pandaRevealDuration: 2.35,
    sorryAbsorbDuration: 2.1,
    pandaFinalHoldDuration: 1.9,

    questionsFramingDuration: 1.15,
    finaleFramingDuration: 1.8,
  },

  // Camera zoom & gentle floating
  camera: {
    introDistance: 7.6,
    pandaDistance: 5.2,
    finaleDistance: 4.9,
    breatheAmpZ: 0.08,
    breatheAmpY: 0.05,
    breatheAmpX: 0.14,
    lerpSpeed: 0.04,
  },

  // 2. Floating "HAPPY NEW YEAR" & "SORRY" Words
  words: {
    hnyCount: 2600,
    sorryCount: 3400,
    hnyMinScale: 0.62,
    hnyScaleRange: 0.92,
    sorryMinScale: 0.58,
    sorryScaleRange: 0.72,
  },

  // 3. Sakura Garden, Falling Petals & Sky Shift
  sakura: {
    blossomCount: 2200,
    petalCount: 48,
    petalBaseSpeedY: 0.22,
    petalSpeedRangeY: 0.24,
    petalSwayAmp: 0.35,
    petalScale: 0.85,
    skyHnyHex: "#90D5FF",
    skySunsetHex: "#F6B5A8",
    skyTwilightHex: "#BDB0E6",
  },

  // 4. 3D Red Panda Expressions & Motion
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

  // 5. Final Surprise Sparkles
  sparkles: {
    count: 220,
    baseSpeed: 0.25,
    speedRange: 0.6,
    baseSize: 0.14,
    finaleSize: 0.24,
  },
} as const;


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


// ==================== PROCEDURAL TEXTURES ====================

export interface FurPBRSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}


export function createWordTexture(
  phrase: string,
  options?: { width?: number; height?: number; fontSize?: number; color?: string }
): THREE.CanvasTexture {
  const width = options?.width ?? 512;
  const height = options?.height ?? 112;
  const fontSize = options?.fontSize ?? 58;
  const color = options?.color ?? "#0a0d14";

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

export function createFurPBRTextures(
  baseHex: string,
  highlightHex: string,
  shadowHex: string,
  seed: number,
  options?: { repeatX?: number; repeatY?: number; horizontal?: boolean }
): FurPBRSet {
  const size = 512;
  const rand = mulberry32(seed);
  const repeatX = options?.repeatX ?? 2;
  const repeatY = options?.repeatY ?? 2;
  const horizontal = options?.horizontal ?? false;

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

  // Subtle undercoat mottling for organic depth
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

  const strandCount = 6500;
  for (let i = 0; i < strandCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 12 + rand() * 26;
    const sway = (rand() - 0.5) * 6;
    const lw = 0.7 + rand() * 1.45;
    const tone = rand();
    const color =
      tone < 0.3 ? shadowHex : tone < 0.76 ? baseHex : highlightHex;
    const alpha = 0.35 + rand() * 0.48;

    const dx = horizontal ? len : sway;
    const dy = horizontal ? sway : len;

    aCtx.strokeStyle = color;
    aCtx.globalAlpha = alpha;
    aCtx.lineWidth = lw;
    aCtx.lineCap = "round";
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.quadraticCurveTo(x + dx * 0.5 + (rand() - 0.5) * 2.5, y + dy * 0.5, x + dx, y + dy);
    aCtx.stroke();

    const bumpVal = Math.floor(110 + tone * 135);
    bCtx.strokeStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
    bCtx.globalAlpha = 0.45;
    bCtx.lineWidth = lw * 0.9;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + dx, y + dy);
    bCtx.stroke();

    const roughVal = Math.floor(175 + (1 - tone) * 65);
    rCtx.strokeStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
    rCtx.globalAlpha = 0.38;
    rCtx.lineWidth = lw;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + dx, y + dy);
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

export function createFurShellAlphaTexture(seed = 909): THREE.CanvasTexture {
  const size = 256;
  const rand = mulberry32(seed);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, size, size);

  // Fine scattered hair tips for layered shell fur silhouettes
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

export function createFaceMaskTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const rand = mulberry32(4242);

  // Rich auburn base
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#9e3f18");
  grad.addColorStop(0.35, "#c55622");
  grad.addColorStop(0.7, "#b6491b");
  grad.addColorStop(1, "#7a2c11");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Front face center aligns around UV x=0.5 (or rotated properly in Three.js SphereGeometry)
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

  // Warm cream forehead eyebrow spots (iconic red panda teardrop brows)
  drawSoftOval(214, 196, 26, 16, "#fbf1e3", -0.28, 0.96);
  drawSoftOval(298, 196, 26, 16, "#fbf1e3", 0.28, 0.96);

  // Plump creamy cheek patches
  drawSoftOval(190, 290, 58, 44, "#fff6eb", -0.22, 0.97);
  drawSoftOval(322, 290, 58, 44, "#fff6eb", 0.22, 0.97);

  // Soft cream muzzle bridge & chin
  drawSoftOval(256, 308, 44, 34, "#fff6eb", 0, 0.97);
  drawSoftOval(256, 342, 34, 24, "#f6e7d4", 0, 0.9);

  // Dark rust tear stripes from eye corners toward mouth
  drawSoftOval(222, 286, 13, 46, "#6f250d", 0.18, 0.85);
  drawSoftOval(290, 286, 13, 46, "#6f250d", -0.18, 0.85);

  // Subtle forehead darkening between ears
  drawSoftOval(256, 152, 68, 36, "#8c3211", 0, 0.55);

  // Hair strokes over the entire mask so transitions look furry & natural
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

export function createEyeIrisTexture(): THREE.CanvasTexture {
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

  // Deep pupil center
  ctx.fillStyle = "#040202";
  ctx.beginPath();
  ctx.arc(cx, cy, 46, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPlacardTexture(
  title: "SORRY" | "THANK YOU",
  subtitle?: string
): THREE.CanvasTexture {
  const width = 1024;
  const height = 560;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const rand = mulberry32(title === "SORRY" ? 1313 : 2424);

  // Warm handmade cream cotton paper card
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#fffdf9");
  bg.addColorStop(0.5, "#fbf5ea");
  bg.addColorStop(1, "#f2e7d5");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Delicate paper fiber grain
  for (let i = 0; i < 1200; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const alpha = 0.02 + rand() * 0.035;
    ctx.fillStyle = rand() > 0.5 ? `rgba(120,86,56,${alpha})` : `rgba(255,255,255,${alpha * 2})`;
    ctx.fillRect(x, y, 2 + rand() * 6, 1 + rand() * 1.5);
  }

  // Fine stitched inner border
  ctx.save();
  ctx.strokeStyle = title === "SORRY" ? "rgba(181, 73, 27, 0.34)" : "rgba(232, 68, 134, 0.38)";
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 12]);
  ctx.strokeRect(38, 38, width - 76, height - 76);
  ctx.restore();

  // Solid outer trim
  ctx.strokeStyle = "rgba(72, 42, 24, 0.22)";
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Corner pin rivets
  const pins = [
    [64, 64],
    [width - 64, 64],
    [64, height - 64],
    [width - 64, height - 64],
  ];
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

  // Main message
  ctx.fillStyle = "#0b0e14";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const fontSize = title === "SORRY" ? 210 : 128;
  ctx.font = `700 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
  ctx.fillText(title, width / 2, subtitle ? height / 2 - 22 : height / 2 + 8);

  if (subtitle) {
    ctx.fillStyle = title === "SORRY" ? "#7e3b20" : "#b81d60";
    ctx.font = `italic 500 44px "Playfair Display", Georgia, serif`;
    ctx.fillText(subtitle, width / 2, height / 2 + 114);
  }

  // Tiny soft heart emblem near bottom center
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

export function createSoftGlowTexture(): THREE.CanvasTexture {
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


export interface TextFormationData {
  positions: Float32Array;
  count: number;
}

/**
 * Samples pixel coordinates from an offscreen canvas rendering "HAPPY NEW YEAR"
 * so thousands of tiny word particles physically assemble into giant readable text.
 */
export function sampleHappyNewYearTargets(count: number): TextFormationData {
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

  // Two monumental balanced lines so composition reads clearly across desktop/laptop screens
  ctx.font = `800 220px "Space Grotesk", "Inter", Arial Black, system-ui, sans-serif`;
  ctx.fillText("HAPPY", width / 2, height * 0.3);

  ctx.font = `800 185px "Space Grotesk", "Inter", Arial Black, system-ui, sans-serif`;
  ctx.fillText("NEW YEAR", width / 2, height * 0.72);

  const img = ctx.getImageData(0, 0, width, height).data;
  const pixels: Array<[number, number]> = [];
  const step = 3;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const alpha = img[(y * width + x) * 4 + 3];
      if (alpha > 110) {
        pixels.push([x, y]);
      }
    }
  }

  const rand = mulberry32(2027);
  const positions = new Float32Array(count * 3);
  const worldWidth = 9.4;
  const worldHeight = worldWidth * (height / width);

  for (let i = 0; i < count; i++) {
    const pick = pixels.length > 0 ? pixels[Math.floor(rand() * pixels.length)] : [width / 2, height / 2];
    const jitterX = (rand() - 0.5) * 2.4;
    const jitterY = (rand() - 0.5) * 2.4;
    const nx = (pick[0] + jitterX) / width - 0.5;
    const ny = 0.5 - (pick[1] + jitterY) / height;

    positions[i * 3] = nx * worldWidth;
    positions[i * 3 + 1] = ny * worldHeight + 0.15;
    positions[i * 3 + 2] = (rand() - 0.5) * 0.38;
  }

  return { positions, count };
}

/**
 * Samples pixel coordinates from an offscreen canvas rendering "SORRY"
 * so thousands of floating "SORRY" words form giant readable typography
 * in the Sakura garden before dispersing and sculpting the 3D red panda.
 */
export function sampleSorryTextTargets(count: number): TextFormationData {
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
  const step = 3;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (img[(y * width + x) * 4 + 3] > 110) {
        pixels.push([x, y]);
      }
    }
  }

  const rand = mulberry32(3031);
  const positions = new Float32Array(count * 3);
  const worldWidth = 7.4;
  const worldHeight = worldWidth * (height / width);

  for (let i = 0; i < count; i++) {
    const pick = pixels.length > 0 ? pixels[Math.floor(rand() * pixels.length)] : [width / 2, height / 2];
    const jitterX = (rand() - 0.5) * 2.2;
    const jitterY = (rand() - 0.5) * 2.2;
    const nx = (pick[0] + jitterX) / width - 0.5;
    const ny = 0.5 - (pick[1] + jitterY) / height;

    positions[i * 3] = nx * worldWidth;
    positions[i * 3 + 1] = ny * worldHeight + 0.35;
    positions[i * 3 + 2] = (rand() - 0.5) * 0.35;
  }

  return { positions, count };
}

export interface PandaFormationData {
  positions: Float32Array;
  colors: Float32Array;
  count: number;
}

/**
 * Samples exact 3D surface positions + authentic red panda fur colors matching the
 * sculpted 3D RedPanda rig (head, ears, plump cheeks, torso, limbs, paws, and ringed bushy tail).
 */
export function samplePandaSurfaceTargets(count: number): PandaFormationData {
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
    // Slight natural fur hue jitter
    const v = (rand() - 0.5) * 0.08;
    colors[i * 3] = Math.min(1, Math.max(0, rgb[0] + v));
    colors[i * 3 + 1] = Math.min(1, Math.max(0, rgb[1] + v * 0.8));
    colors[i * 3 + 2] = Math.min(1, Math.max(0, rgb[2] + v * 0.6));
  };

  const sampleEllipsoid = (
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number
  ) => {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const shell = 0.86 + rand() * 0.22;
    const sp = Math.sin(phi);
    return [
      cx + rx * shell * sp * Math.cos(theta),
      cy + ry * shell * Math.cos(phi),
      cz + rz * shell * sp * Math.sin(theta),
    ];
  };

  // Weighted anatomical regions so the silhouette reads cleanly as a red panda immediately
  for (let i = 0; i < count; i++) {
    const r = rand();

    if (r < 0.29) {
      // Head & plump cheeks (shifted slightly forward & tilted gently)
      const [x, y, z] = sampleEllipsoid(0, 0.92, 0.12, 0.72, 0.61, 0.62);
      const isCheekCream = z > 0.36 && y > 0.66 && y < 1.0 && Math.abs(x) > 0.22;
      const isBrowCream = z > 0.52 && y > 1.08 && y < 1.24 && Math.abs(x) > 0.12 && Math.abs(x) < 0.36;
      const isMuzzle = z > 0.52 && y > 0.68 && y < 0.9 && Math.abs(x) < 0.26;
      writePoint(
        i,
        x,
        y,
        z,
        isCheekCream || isBrowCream || isMuzzle ? CREAM : RUST
      );
    } else if (r < 0.39) {
      // Rounded upright ears (left / right)
      const side = rand() > 0.5 ? 1 : -1;
      const [x, y, z] = sampleEllipsoid(side * 0.56, 1.46, 0.04, 0.22, 0.27, 0.12);
      const isInner = z > 0.08 && Math.abs(x - side * 0.54) < 0.13 && y < 1.56;
      writePoint(i, x, y, z, isInner ? CREAM : y > 1.58 ? ESPRESSO : RUST_DEEP);
    } else if (r < 0.66) {
      // Rounded apologetic torso & belly
      const [x, y, z] = sampleEllipsoid(0, -0.18, -0.05, 0.68, 0.84, 0.6);
      const isBelly = z > 0.28 && y < 0.25 && Math.abs(x) < 0.44;
      writePoint(i, x, y, z, isBelly ? ESPRESSO : RUST);
    } else if (r < 0.74) {
      // Front arms & paws gripping placard
      const side = rand() > 0.5 ? 1 : -1;
      const [x, y, z] = sampleEllipsoid(side * 0.52, -0.06, 0.44, 0.21, 0.36, 0.26);
      writePoint(i, x, y, z, y < -0.16 ? ESPRESSO : RUST_DEEP);
    } else if (r < 0.81) {
      // Seated hind legs / dark paws
      const side = rand() > 0.5 ? 1 : -1;
      const [x, y, z] = sampleEllipsoid(side * 0.46, -0.92, 0.24, 0.26, 0.22, 0.34);
      writePoint(i, x, y, z, ESPRESSO);
    } else if (r < 0.85) {
      // Front placard silhouette (held cleanly in front of chest)
      const px = (rand() - 0.5) * 1.18;
      const py = -0.08 + (rand() - 0.5) * 0.62;
      const pz = 0.78 + (rand() - 0.5) * 0.04;
      writePoint(i, px, py, pz, PLACARD);
    } else {
      // Iconic lush ringed bushy tail curving out to the right-side silhouette!
      const t = rand(); // 0 = base behind body, 1 = fluffy tail tip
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
      const isTip = t > 0.88;
      writePoint(i, px, py, pz, isTip || ringIdx % 2 === 1 ? ESPRESSO : RUST);
    }
  }

  return { positions, colors, count };
}


// ==================== WORD CLOUD ENGINE ====================

export interface ChoreographyState {
  hnyAppear: number;          // 0..1 words fade/spawn scattered across sky
  hnyForm: number;            // 0..1 words fly to center and form readable "HAPPY NEW YEAR"
  hnyDissolve: number;        // 0..1 formation breaks apart gracefully outward
  sakuraProgress: number;     // 0 = #90D5FF HNY sky, 0.48 = warm sunset + Sakura garden, 1.0 = lavender twilight
  sorryAppear: number;        // 0..1 thousands of "SORRY" words fill the screen
  sorryTextForm: number;      // 0..1 "SORRY" words form giant readable "SORRY" typography
  sorryTextDisperse: number;  // 0..1 "SORRY" typography disperses into flowing particles
  sorryForm: number;          // 0..1 "SORRY" words construct 3D red panda shape
  sorryTint: number;          // 0..1 "SORRY" words shift from ink-black to fur colors
  sorryAbsorb: number;        // 0..1 words knit/shrink into the real fur coat
  pandaReveal: number;        // 0..1 real 3D red panda shell fur reveals from heart outward
  pandaMood: number;          // 0 = sad/apologetic, 1 = soft joyful/warm finale
  pandaOffsetY: number;       // vertical framing shift
  pandaScale: number;         // scale shift for framing
  finaleProgress: number;     // 0..1 warm lantern/word celebration halo in finale
}

interface WordCloudEngineProps {
  choreography: React.MutableRefObject<ChoreographyState>;
}

const HNY_COUNT = ANIMATION_CONFIG.words.hnyCount;
const SORRY_COUNT = ANIMATION_CONFIG.words.sorryCount;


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

  varying vec2 vUv;
  varying float vAlpha;

  float easeInOutCubic(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
  }

  void main() {
    vUv = uv;

    // Staggered arrival so words flow organically rather than moving like a rigid grid
    float localForm = clamp((uForm - aDelay * 0.42) / max(0.001, 1.0 - aDelay * 0.42), 0.0, 1.0);
    float formEased = easeInOutCubic(localForm);

    float localDissolve = clamp((uDissolve - aDelay * 0.35) / max(0.001, 1.0 - aDelay * 0.35), 0.0, 1.0);
    float dissolveEased = easeInOutCubic(localDissolve);

    // Floating drift in sky before forming
    float driftAmp = mix(0.95, 0.025, formEased);
    vec3 drift = vec3(
      sin(uTime * aSpeed * 0.65 + aPhase) * 0.8 + cos(uTime * 0.3 + aPhase * 1.7) * 0.35,
      cos(uTime * aSpeed * 0.55 + aPhase * 1.3) * 0.55,
      sin(uTime * aSpeed * 0.4 + aPhase * 0.8) * 0.45
    ) * driftAmp;

    // Subtle swirling arc mid-flight toward center
    float arc = sin(formEased * 3.14159265) * 1.1;
    vec3 swirlOffset = vec3(
      sin(aPhase + formEased * 3.2) * arc,
      cos(aPhase * 1.3 + formEased * 2.4) * arc * 0.6,
      sin(aPhase * 2.1) * arc * 0.8
    );

    vec3 pos = mix(aStartPos, aTargetPos, formEased) + drift + swirlOffset;
    pos += aDissolveDir * dissolveEased * (5.2 + aSpeed * 2.2);

    // Gentle finale distant ring behind panda
    if (uFinaleOrbit > 0.001) {
      float ang = aPhase + uTime * (0.08 + aSpeed * 0.05);
      float rad = 4.6 + fract(aDelay * 7.1) * 3.4;
      vec3 orbitPos = vec3(
        cos(ang) * rad,
        sin(ang * 0.6 + aPhase) * 2.2 + 0.6,
        -3.2 - fract(aPhase) * 2.5
      );
      pos = mix(pos, orbitPos, smoothstep(0.0, 1.0, uFinaleOrbit));
    }

    // Billboard quad facing the viewer with delicate tilt when scattered
    float tilt = (1.0 - formEased) * sin(uTime * aSpeed + aPhase) * 0.42;
    tilt += dissolveEased * aDelay * 1.2;
    float ct = cos(tilt);
    float st = sin(tilt);
    vec2 localQuad = position.xy * aScale * mix(1.65, 0.82, formEased) * (1.0 - 0.15 * dissolveEased);
    if (uFinaleOrbit > 0.001) {
      localQuad *= mix(1.0, 1.1, uFinaleOrbit);
    }
    vec2 rotated = vec2(localQuad.x * ct - localQuad.y * st, localQuad.x * st + localQuad.y * ct);

    vec4 worldCenter = modelMatrix * vec4(pos, 1.0);
    vec4 mvPos = viewMatrix * worldCenter;
    mvPos.xy += rotated;
    gl_Position = projectionMatrix * mvPos;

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

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float alpha = tex.a * vAlpha;
    if (alpha < 0.03) discard;
    gl_FragColor = vec4(0.04, 0.055, 0.085, alpha);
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

    // Stage A: Scattered SORRY words -> giant readable "SORRY" typography
    vec3 textPos = mix(aStartPos, aTextTargetPos, textFormEased);

    // Stage B: Disperse "SORRY" typography into swirling breeze trajectories
    vec3 disperseTarget = vec3(
      aStartPos.x * 0.85 + sin(aPhase * 2.1) * 1.4,
      aStartPos.y * 0.75 + 0.6,
      aStartPos.z * 0.75
    );
    vec3 midSwirl = mix(textPos, disperseTarget, disperseEased);

    // Organic vortex swirl while rushing from dispersed breeze -> 3D red panda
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

    // Subtle radial pull inward right as words knit into the fur coat
    float distFromHeart = length(aTargetPos - vec3(0.0, 0.05, 0.0));
    float localAbsorb = clamp((uAbsorb * 1.55 - distFromHeart * 0.28 - aDelay * 0.16) / 0.45, 0.0, 1.0);
    float absorbEased = smoothstep(0.0, 1.0, localAbsorb);

    vec3 inwardPull = normalize(aTargetPos + vec3(0.0001)) * (-0.09 * absorbEased);
    vec3 pos = mix(midSwirl, targetScaled, formEased) + drift + swirl + inwardPull;

    // Tiny breathing motion once assembled into the panda silhouette
    float breathe = sin(uTime * 1.9) * 0.025 * formEased;
    pos.y += breathe * smoothstep(-1.0, 1.2, aTargetPos.y);

    float tilt = mix(sin(uTime * aSpeed + aPhase) * 0.48, 0.0, max(formEased, inTextHold));
    float ct = cos(tilt);
    float st = sin(tilt);
    float sizeFactor = mix(1.6, 0.92, max(formEased, inTextHold * 0.88)) * (1.0 - absorbEased * 0.82);
    vec2 localQuad = position.xy * aScale * sizeFactor;
    vec2 rotated = vec2(localQuad.x * ct - localQuad.y * st, localQuad.x * st + localQuad.y * ct);

    vec4 mvPos = viewMatrix * modelMatrix * vec4(pos, 1.0);
    mvPos.xy += rotated;
    gl_Position = projectionMatrix * mvPos;

    // Shift smoothly from ink-black word typography -> authentic red panda fur tones!
    vec3 inkColor = vec3(0.04, 0.055, 0.085);
    float tintWave = clamp(uTint * 1.35 - distFromHeart * 0.18, 0.0, 1.0);
    vColor = mix(inkColor, aFurColor, smoothstep(0.0, 1.0, max(tintWave, absorbEased * 0.85)));

    float alpha = smoothstep(0.0, 1.0, localAppear) * mix(0.85, 0.98, max(formEased, inTextHold)) * (1.0 - absorbEased);
    vAlpha = alpha;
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

export function WordCloudEngine({ choreography }: WordCloudEngineProps) {
  const hnyMatRef = useRef<THREE.ShaderMaterial>(null);
  const sorryMatRef = useRef<THREE.ShaderMaterial>(null);

  const { hnyGeometry, hnyTexture, sorryGeometry, sorryTexture } = useMemo(() => {
    const hnyTex = createWordTexture("HAPPY NEW YEAR", {
      width: 512,
      height: 100,
      fontSize: 54,
      color: "#ffffff", // multiplied in fragment shader
    });

    const sorryTex = createWordTexture("SORRY", {
      width: 320,
      height: 108,
      fontSize: 72,
      color: "#ffffff",
    });

    // --- Build HNY Instanced Geometry ---
    const hnyTargets = sampleHappyNewYearTargets(HNY_COUNT);
    const hnyRand = mulberry32(101);
    const hnyGeo = new THREE.InstancedBufferGeometry();
    const baseHnyPlane = new THREE.PlaneGeometry(0.46, 0.095);
    hnyGeo.index = baseHnyPlane.index;
    hnyGeo.attributes.position = baseHnyPlane.attributes.position;
    hnyGeo.attributes.uv = baseHnyPlane.attributes.uv;

    const hnyStart = new Float32Array(HNY_COUNT * 3);
    const hnyDissolve = new Float32Array(HNY_COUNT * 3);
    const hnyScale = new Float32Array(HNY_COUNT);
    const hnyPhase = new Float32Array(HNY_COUNT);
    const hnySpeed = new Float32Array(HNY_COUNT);
    const hnyDelay = new Float32Array(HNY_COUNT);

    for (let i = 0; i < HNY_COUNT; i++) {
      hnyStart[i * 3] = (hnyRand() - 0.5) * 20;
      hnyStart[i * 3 + 1] = (hnyRand() - 0.5) * 12;
      hnyStart[i * 3 + 2] = (hnyRand() - 0.5) * 10 - 1.2;

      const ang = hnyRand() * Math.PI * 2;
      const elev = (hnyRand() - 0.5) * 1.4;
      hnyDissolve[i * 3] = Math.cos(ang);
      hnyDissolve[i * 3 + 1] = elev;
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
    hnyGeo.instanceCount = HNY_COUNT;

    // --- Build SORRY Instanced Geometry ---
    const sorryTextData = sampleSorryTextTargets(SORRY_COUNT);
    const pandaData = samplePandaSurfaceTargets(SORRY_COUNT);
    const sRand = mulberry32(202);
    const sGeo = new THREE.InstancedBufferGeometry();
    const baseSorryPlane = new THREE.PlaneGeometry(0.26, 0.09);
    sGeo.index = baseSorryPlane.index;
    sGeo.attributes.position = baseSorryPlane.attributes.position;
    sGeo.attributes.uv = baseSorryPlane.attributes.uv;

    const sStart = new Float32Array(SORRY_COUNT * 3);
    const sScale = new Float32Array(SORRY_COUNT);
    const sPhase = new Float32Array(SORRY_COUNT);
    const sSpeed = new Float32Array(SORRY_COUNT);
    const sDelay = new Float32Array(SORRY_COUNT);

    for (let i = 0; i < SORRY_COUNT; i++) {
      // Spawn across full sky dome / edges for sweeping cinematic entry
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
    sGeo.instanceCount = SORRY_COUNT;

    return {
      hnyGeometry: hnyGeo,
      hnyTexture: hnyTex,
      sorryGeometry: sGeo,
      sorryTexture: sorryTex,
    };
  }, []);

  useEffect(() => {
    return () => {
      hnyGeometry.dispose();
      hnyTexture.dispose();
      sorryGeometry.dispose();
      sorryTexture.dispose();
    };
  }, [hnyGeometry, hnyTexture, sorryGeometry, sorryTexture]);

  useFrame((state) => {
    const c = choreography.current;
    const t = state.clock.elapsedTime;

    if (hnyMatRef.current) {
      hnyMatRef.current.uniforms.uTime.value = t;
      hnyMatRef.current.uniforms.uAppear.value = c.hnyAppear;
      hnyMatRef.current.uniforms.uForm.value = c.hnyForm;
      hnyMatRef.current.uniforms.uDissolve.value = c.hnyDissolve;
      hnyMatRef.current.uniforms.uFinaleOrbit.value = c.finaleProgress;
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
    }
  });

  const hnyUniforms = useMemo(
    () => ({
      uMap: { value: hnyTexture },
      uTime: { value: 0 },
      uAppear: { value: 0 },
      uForm: { value: 0 },
      uDissolve: { value: 0 },
      uFinaleOrbit: { value: 0 },
    }),
    [hnyTexture]
  );

  const sorryUniforms = useMemo(
    () => ({
      uMap: { value: sorryTexture },
      uTime: { value: 0 },
      uAppear: { value: 0 },
      uTextForm: { value: 0 },
      uTextDisperse: { value: 0 },
      uForm: { value: 0 },
      uTint: { value: 0 },
      uAbsorb: { value: 0 },
      uPandaOffsetY: { value: 0 },
      uPandaScale: { value: 1 },
    }),
    [sorryTexture]
  );

  return (
    <group>
      <mesh geometry={hnyGeometry} frustumCulled={false}>
        <shaderMaterial
          ref={hnyMatRef}
          uniforms={hnyUniforms}
          vertexShader={HNY_VERTEX_SHADER}
          fragmentShader={HNY_FRAGMENT_SHADER}
          transparent
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={sorryGeometry} frustumCulled={false}>
        <shaderMaterial
          ref={sorryMatRef}
          uniforms={sorryUniforms}
          vertexShader={SORRY_VERTEX_SHADER}
          fragmentShader={SORRY_FRAGMENT_SHADER}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}


// ==================== 3D RED PANDA ====================

interface RedPandaProps {
  choreography: React.MutableRefObject<ChoreographyState>;
  happyPulseRef: React.MutableRefObject<number>;
  isFinale: boolean;
}

/**
 * Helper to create a smooth radial reveal multiplier per anatomical part
 * so the panda visibly knits into fur from its chest/heart outward during word-to-fur morph!
 */
function partReveal(globalProgress: number, delay: number, spread = 0.42): number {
  const t = THREE.MathUtils.clamp((globalProgress - delay) / spread, 0, 1);
  return t * t * (3 - 2 * t);
}

export function RedPanda({ choreography, happyPulseRef, isFinale }: RedPandaProps) {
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

  // Store material refs for organic wave morph reveal
  const bodyMatRefs = useRef<Array<THREE.Material | null>>([]);
  const headMatRefs = useRef<Array<THREE.Material | null>>([]);
  const earMatRefs = useRef<Array<THREE.Material | null>>([]);
  const limbMatRefs = useRef<Array<THREE.Material | null>>([]);
  const tailMatRefs = useRef<Array<THREE.Material | null>>([]);

  // Smooth blink & gaze state
  const blinkState = useRef({ nextBlink: 2.2, timer: 0, closing: false, value: 0, doubleBlink: false });
  const lookSmooth = useRef({ x: 0, y: 0 });

  const { pointer } = useThree();

  const assets = useMemo(() => {
    const rustFur = createFurPBRTextures("#c45521", "#e57d3f", "#8a2f10", 111, {
      repeatX: 2.5,
      repeatY: 2.5,
    });
    const creamFur = createFurPBRTextures("#f8efe2", "#ffffff", "#deccb4", 222, {
      repeatX: 2,
      repeatY: 2,
    });
    const espressoFur = createFurPBRTextures("#2d1b15", "#4c2f23", "#160c09", 333, {
      repeatX: 2,
      repeatY: 2,
    });
    const furShellAlpha = createFurShellAlphaTexture(909);
    const faceMask = createFaceMaskTexture();
    const eyeIris = createEyeIrisTexture();
    const sorryCard = createPlacardTexture("SORRY", "from my whole heart");
    const thankYouCard = createPlacardTexture("THANK YOU", "happy new year");

    return {
      rustFur,
      creamFur,
      espressoFur,
      furShellAlpha,
      faceMask,
      eyeIris,
      sorryCard,
      thankYouCard,
    };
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
      assets.thankYouCard.dispose();
    };
  }, [assets]);

  // Update placard texture seamlessly when entering finale
  useEffect(() => {
    if (placardFrontMatRef.current) {
      placardFrontMatRef.current.map = isFinale ? assets.thankYouCard : assets.sorryCard;
      placardFrontMatRef.current.needsUpdate = true;
    }
  }, [isFinale, assets]);

  // Layered fur shell parameters (adds soft fluffy velvety halo silhouette!)
  const shellLayers = useMemo(() => [1.022, 1.042, 1.062, 1.084], []);

  const tailSegments = useMemo(
    () => [
      { pos: [0.22, -0.78, -0.52] as [number, number, number], r: 0.27, espresso: false },
      { pos: [0.48, -0.76, -0.66] as [number, number, number], r: 0.30, espresso: true },
      { pos: [0.76, -0.68, -0.74] as [number, number, number], r: 0.32, espresso: false },
      { pos: [1.02, -0.52, -0.72] as [number, number, number], r: 0.33, espresso: true },
      { pos: [1.24, -0.32, -0.64] as [number, number, number], r: 0.31, espresso: false },
      { pos: [1.38, -0.09, -0.52] as [number, number, number], r: 0.28, espresso: true },
      { pos: [1.42, 0.14, -0.40] as [number, number, number], r: 0.24, espresso: false },
      { pos: [1.38, 0.34, -0.30] as [number, number, number], r: 0.19, espresso: true },
    ],
    []
  );

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const c = choreography.current;

    // Visibility & reveal wave sync with SORRY word cloud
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

    // Decay happy reaction pulse when user clicks YES
    if (happyPulseRef.current > 0) {
      happyPulseRef.current = Math.max(0, happyPulseRef.current - dt * 1.15);
    }
    const joy = Math.max(c.pandaMood, happyPulseRef.current);

    // Smooth cursor gaze tracking
    const pCfg = ANIMATION_CONFIG.panda;
    lookSmooth.current.x = THREE.MathUtils.lerp(lookSmooth.current.x, pointer.x, dt * pCfg.gazeFollowSpeed);
    lookSmooth.current.y = THREE.MathUtils.lerp(lookSmooth.current.y, pointer.y, dt * pCfg.gazeFollowSpeed);

    // Natural breathing motion
    const breathe = Math.sin(t * pCfg.breathingSpeed) * 0.5 + 0.5;
    if (bodyGroupRef.current) {
      bodyGroupRef.current.scale.set(
        1 + breathe * (pCfg.breathingIntensity * 0.9),
        1 + breathe * pCfg.breathingIntensity,
        1 + breathe * (pCfg.breathingIntensity * 1.15)
      );
      bodyGroupRef.current.position.y = -0.18 + breathe * 0.022 + happyPulseRef.current * 0.08;
    }

    // Head acting: sad apologetic tilt when mood=0, bright tender lift when joyful
    if (headGroupRef.current) {
      const sadTiltZ = THREE.MathUtils.lerp(pCfg.sadHeadTiltZ, pCfg.happyHeadTiltZ, joy);
      const sadPitchX = THREE.MathUtils.lerp(pCfg.sadHeadPitchX, pCfg.happyHeadPitchX, joy);
      const idleSway = Math.sin(t * 0.85) * 0.035;
      const nodHappy = Math.sin(t * 12) * 0.06 * happyPulseRef.current;

      headGroupRef.current.rotation.z = sadTiltZ + idleSway + lookSmooth.current.x * -0.04;
      headGroupRef.current.rotation.y = lookSmooth.current.x * 0.22 + Math.sin(t * 0.52) * 0.03;
      headGroupRef.current.rotation.x =
        sadPitchX - lookSmooth.current.y * 0.14 + (breathe - 0.5) * 0.03 + nodHappy;
      headGroupRef.current.position.y = 0.88 + breathe * 0.028 + happyPulseRef.current * 0.05;
    }

    // Ear micro-twitches & apologetic droop vs happy perk
    const earTwitch = Math.pow(Math.max(0, Math.sin(t * 0.9 + Math.sin(t * 0.37) * 2.0)), 18) * 0.08;
    if (earLRef.current && earRRef.current) {
      const droop = THREE.MathUtils.lerp(0.2, 0.0, joy);
      earLRef.current.rotation.z = 0.42 + droop + earTwitch;
      earRRef.current.rotation.z = -0.42 - droop - earTwitch * 0.5;
    }

    // Natural randomized blinking (with occasional double blink)
    const bs = blinkState.current;
    bs.timer += dt;
    if (!bs.closing && bs.timer >= bs.nextBlink) {
      bs.closing = true;
      bs.timer = 0;
      if (Math.random() < 0.35) {
        void audioManager.playSfx("panda_blink");
      }
    }
    if (bs.closing) {
      const blinkDuration = pCfg.blinkDuration;
      const p = bs.timer / blinkDuration;
      if (p < 0.5) {
        bs.value = p * 2;
      } else if (p < 1.0) {
        bs.value = (1 - p) * 2;
      } else {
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

    // Expressive apologetic eyebrows (angled inward-upward when sad, relaxed soft arc when happy)
    if (browLRef.current && browRRef.current) {
      browLRef.current.rotation.z = THREE.MathUtils.lerp(0.46, 0.14, joy);
      browRRef.current.rotation.z = THREE.MathUtils.lerp(-0.46, -0.14, joy);
      browLRef.current.position.y = THREE.MathUtils.lerp(0.255, 0.275, joy);
      browRRef.current.position.y = THREE.MathUtils.lerp(0.255, 0.275, joy);
    }

    // Delicate glistening lower-eye teardrop glint (fades away cleanly when happy)
    const tearOp = THREE.MathUtils.lerp(0.75, 0.0, joy) * rHead * (0.7 + 0.3 * Math.sin(t * 2.4));
    if (tearLRef.current && tearRRef.current) {
      const mL = tearLRef.current.material as THREE.MeshPhysicalMaterial;
      const mR = tearRRef.current.material as THREE.MeshPhysicalMaterial;
      mL.opacity = tearOp;
      mR.opacity = tearOp * 0.85;
      tearLRef.current.visible = tearOp > 0.02;
      tearRRef.current.visible = tearOp > 0.02;
    }

    // Gentle sway on placard matching breathing
    if (placardGroupRef.current) {
      placardGroupRef.current.position.y = -0.09 + breathe * 0.024 + happyPulseRef.current * 0.06;
      placardGroupRef.current.rotation.z = Math.sin(t * 1.1) * 0.022;
      placardGroupRef.current.rotation.x = -0.05 + (breathe - 0.5) * 0.025;
    }

    // Ringed bushy tail apologetic sway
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

  // Reset ref arrays cleanly on render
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
        if (choreography.current.pandaReveal > 0.75) {
          void audioManager.playSfx("cursor_hover");
        }
      }}
    >
      {/* ============ TORSO & BELLY ============ */}
      <group ref={bodyGroupRef} position={[0, -0.18, -0.06]}>
        <mesh castShadow receiveShadow scale={[0.98, 1.18, 0.9]}>
          <sphereGeometry args={[0.66, 48, 48]} />
          <meshStandardMaterial
            ref={registerMat(bodyMatRefs.current)}
            map={assets.rustFur.map}
            bumpMap={assets.rustFur.bumpMap}
            bumpScale={0.032}
            roughnessMap={assets.rustFur.roughnessMap}
            roughness={0.86}
            metalness={0.0}
          />
        </mesh>

        {/* Fur shell silhouette layers on torso */}
        {shellLayers.map((scale, i) => (
          <mesh key={`body-shell-${i}`} scale={[0.98 * scale, 1.18 * scale, 0.9 * scale]}>
            <sphereGeometry args={[0.66, 36, 36]} />
            <meshStandardMaterial
              ref={registerMat(bodyMatRefs.current, 0.36 - i * 0.075, true)}
              map={assets.rustFur.map}
              alphaMap={assets.furShellAlpha}
              alphaTest={0.22 - i * 0.03}
              roughness={0.95}
              transparent
              depthWrite={false}
            />
          </mesh>
        ))}

        {/* Dark espresso chest & belly patch */}
        <mesh position={[0, -0.16, 0.34]} scale={[0.74, 0.92, 0.56]} castShadow receiveShadow>
          <sphereGeometry args={[0.56, 36, 36]} />
          <meshStandardMaterial
            ref={registerMat(bodyMatRefs.current)}
            map={assets.espressoFur.map}
            bumpMap={assets.espressoFur.bumpMap}
            bumpScale={0.025}
            roughness={0.9}
          />
        </mesh>

        {/* Soft cream collar ruff right under the chin */}
        <mesh position={[0, 0.56, 0.24]} scale={[1.15, 0.56, 0.72]}>
          <sphereGeometry args={[0.38, 32, 32]} />
          <meshStandardMaterial
            ref={registerMat(bodyMatRefs.current)}
            map={assets.creamFur.map}
            bumpMap={assets.creamFur.bumpMap}
            bumpScale={0.022}
            roughness={0.9}
          />
        </mesh>
      </group>

      {/* ============ HEAD, FACE MASK, EARS, EYES ============ */}
      <group ref={headGroupRef} position={[0, 0.88, 0.14]}>
        {/* Main head with detailed anatomical facial mask texture rotated to face +Z */}
        <mesh rotation={[0, -Math.PI / 2, 0]} scale={[0.92, 0.96, 1.06]} castShadow receiveShadow>
          <sphereGeometry args={[0.64, 56, 56]} />
          <meshStandardMaterial
            ref={registerMat(headMatRefs.current)}
            map={assets.faceMask}
            bumpMap={assets.rustFur.bumpMap}
            bumpScale={0.028}
            roughness={0.84}
          />
        </mesh>

        {/* Fluffy layered fur shells over head */}
        {shellLayers.map((scale, i) => (
          <mesh key={`head-shell-${i}`} rotation={[0, -Math.PI / 2, 0]} scale={[0.92 * scale, 0.96 * scale, 1.06 * scale]}>
            <sphereGeometry args={[0.64, 40, 40]} />
            <meshStandardMaterial
              ref={registerMat(headMatRefs.current, 0.34 - i * 0.072, true)}
              map={assets.faceMask}
              alphaMap={assets.furShellAlpha}
              alphaTest={0.22 - i * 0.025}
              roughness={0.95}
              transparent
              depthWrite={false}
            />
          </mesh>
        ))}

        {/* Plump cream cheek tufts (gives unmistakable red panda silhouette!) */}
        {[-1, 1].map((side) => (
          <group key={`cheek-${side}`} position={[side * 0.48, -0.1, 0.25]}>
            <mesh scale={[1.15, 0.82, 0.78]} castShadow>
              <sphereGeometry args={[0.28, 32, 32]} />
              <meshStandardMaterial
                ref={registerMat(headMatRefs.current)}
                map={assets.creamFur.map}
                bumpMap={assets.creamFur.bumpMap}
                bumpScale={0.024}
                roughness={0.9}
              />
            </mesh>
            {/* Fluffy outer cheek shell */}
            <mesh scale={[1.24, 0.9, 0.85]}>
              <sphereGeometry args={[0.28, 24, 24]} />
              <meshStandardMaterial
                ref={registerMat(headMatRefs.current, 0.28, true)}
                map={assets.creamFur.map}
                alphaMap={assets.furShellAlpha}
                alphaTest={0.2}
                roughness={0.95}
                transparent
                depthWrite={false}
              />
            </mesh>
          </group>
        ))}

        {/* Cream snout & muzzle */}
        <mesh position={[0, -0.14, 0.56]} scale={[1.08, 0.8, 0.9]} castShadow>
          <sphereGeometry args={[0.24, 36, 36]} />
          <meshStandardMaterial
            ref={registerMat(headMatRefs.current)}
            map={assets.creamFur.map}
            bumpMap={assets.creamFur.bumpMap}
            bumpScale={0.018}
            roughness={0.88}
          />
        </mesh>

        {/* Wet glossy black button nose */}
        <mesh position={[0, -0.07, 0.75]} scale={[1.15, 0.82, 0.9]}>
          <sphereGeometry args={[0.095, 28, 28]} />
          <meshPhysicalMaterial
            ref={registerMat(headMatRefs.current)}
            color="#150d0c"
            roughness={0.18}
            clearcoat={1.0}
            clearcoatRoughness={0.08}
          />
        </mesh>
        {/* Subtle mouth smile/pout curve */}
        <mesh position={[0, -0.21, 0.72]} rotation={[0.15, 0, Math.PI]}>
          <torusGeometry args={[0.068, 0.012, 12, 24, Math.PI * 0.75]} />
          <meshStandardMaterial ref={registerMat(headMatRefs.current)} color="#2c1914" roughness={0.65} />
        </mesh>

        {/* Cream teardrop eyebrow patches (animated to look deeply apologetic -> warm happy) */}
        <mesh ref={browLRef} position={[-0.21, 0.255, 0.51]} rotation={[0.18, -0.26, 0.46]} scale={[1.3, 0.75, 0.48]}>
          <sphereGeometry args={[0.085, 20, 20]} />
          <meshStandardMaterial ref={registerMat(headMatRefs.current)} map={assets.creamFur.map} roughness={0.9} />
        </mesh>
        <mesh ref={browRRef} position={[0.21, 0.255, 0.51]} rotation={[0.18, 0.26, -0.46]} scale={[1.3, 0.75, 0.48]}>
          <sphereGeometry args={[0.085, 20, 20]} />
          <meshStandardMaterial ref={registerMat(headMatRefs.current)} map={assets.creamFur.map} roughness={0.9} />
        </mesh>

        {/* Expressive soulful glossy eyes + animated eyelids + subtle tear glints */}
        {[-1, 1].map((side) => (
          <group key={`eye-${side}`} position={[side * 0.25, 0.06, 0.51]} rotation={[0, side * 0.14, 0]}>
            {/* Deep glossy iris sphere */}
            <mesh>
              <sphereGeometry args={[0.118, 32, 32]} />
              <meshPhysicalMaterial
                ref={registerMat(headMatRefs.current)}
                map={assets.eyeIris}
                roughness={0.04}
                metalness={0.05}
                clearcoat={1.0}
                clearcoatRoughness={0.02}
                reflectivity={1.0}
              />
            </mesh>
            {/* Primary bright sky-window catchlight (makes eyes come alive!) */}
            <mesh position={[side * 0.028 + 0.01, 0.042, 0.106]}>
              <sphereGeometry args={[0.026, 14, 14]} />
              <meshBasicMaterial ref={registerMat(headMatRefs.current)} color="#ffffff" />
            </mesh>
            <mesh position={[-0.032, -0.028, 0.109]}>
              <sphereGeometry args={[0.013, 12, 12]} />
              <meshBasicMaterial ref={registerMat(headMatRefs.current)} color="#e8f6ff" />
            </mesh>
            {/* Animated upper eyelid */}
            <mesh
              ref={side < 0 ? eyeLidUpperL : eyeLidUpperR}
              scale={[1.08, 1.08, 1.08]}
              rotation={[-0.35, 0, 0]}
            >
              <sphereGeometry args={[0.121, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
              <meshStandardMaterial ref={registerMat(headMatRefs.current)} color="#8e3514" roughness={0.86} />
            </mesh>
            {/* Animated lower eyelid */}
            <mesh
              ref={side < 0 ? eyeLidLowerL : eyeLidLowerR}
              scale={[1.06, 1.06, 1.06]}
              rotation={[0.72, 0, 0]}
            >
              <sphereGeometry args={[0.12, 24, 16, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44]} />
              <meshStandardMaterial ref={registerMat(headMatRefs.current)} color="#6e240d" roughness={0.88} />
            </mesh>
            {/* Subtle shimmering tear glint resting on lower rim when sad */}
            <mesh
              ref={side < 0 ? tearLRef : tearRRef}
              position={[side * 0.045, -0.088, 0.092]}
              scale={[1.2, 0.72, 0.72]}
            >
              <sphereGeometry args={[0.024, 14, 14]} />
              <meshPhysicalMaterial
                color="#dff4ff"
                roughness={0.04}
                metalness={0.18}
                clearcoat={1.0}
                clearcoatRoughness={0.02}
                transparent
                opacity={0.7}
              />
            </mesh>
          </group>
        ))}

        {/* Rounded upright ears with cream inner fluff & rust back */}
        {[-1, 1].map((side) => (
          <group
            key={`ear-${side}`}
            ref={side < 0 ? earLRef : earRRef}
            position={[side * 0.52, 0.52, -0.02]}
            rotation={[0.06, side * -0.15, side * -0.42]}
          >
            {/* Outer auburn rounded triangular ear */}
            <mesh scale={[1.0, 1.24, 0.52]} castShadow>
              <sphereGeometry args={[0.24, 32, 32]} />
              <meshStandardMaterial
                ref={registerMat(earMatRefs.current)}
                map={assets.rustFur.map}
                bumpMap={assets.rustFur.bumpMap}
                bumpScale={0.025}
                roughness={0.88}
              />
            </mesh>
            {/* Outer fluffy ear shell */}
            <mesh scale={[1.09, 1.32, 0.58]}>
              <sphereGeometry args={[0.24, 24, 24]} />
              <meshStandardMaterial
                ref={registerMat(earMatRefs.current, 0.3, true)}
                map={assets.rustFur.map}
                alphaMap={assets.furShellAlpha}
                alphaTest={0.22}
                roughness={0.95}
                transparent
                depthWrite={false}
              />
            </mesh>
            {/* Cream inner ear tuft */}
            <mesh position={[0, -0.02, 0.088]} scale={[0.74, 0.94, 0.3]}>
              <sphereGeometry args={[0.2, 24, 24]} />
              <meshStandardMaterial
                ref={registerMat(earMatRefs.current)}
                map={assets.creamFur.map}
                roughness={0.92}
              />
            </mesh>
            {/* Dark tip accent */}
            <mesh position={[0, 0.22, 0.01]} scale={[0.58, 0.36, 0.36]}>
              <sphereGeometry args={[0.16, 20, 20]} />
              <meshStandardMaterial
                ref={registerMat(earMatRefs.current)}
                map={assets.espressoFur.map}
                roughness={0.92}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* ============ FRONT ARMS & PAWS HOLDING "SORRY" SIGN ============ */}
      {[-1, 1].map((side) => (
        <group key={`arm-${side}`}>
          {/* Upper shoulder/arm */}
          <mesh position={[side * 0.56, 0.08, 0.18]} rotation={[0.68, side * 0.25, side * -0.32]} castShadow>
            <capsuleGeometry args={[0.165, 0.36, 12, 20]} />
            <meshStandardMaterial
              ref={registerMat(limbMatRefs.current)}
              map={assets.rustFur.map}
              bumpMap={assets.rustFur.bumpMap}
              bumpScale={0.024}
              roughness={0.88}
            />
          </mesh>
          {/* Dark espresso paw wrapping gently onto the edge of the sign */}
          <mesh position={[side * 0.62, -0.08, 0.67]} rotation={[0.2, side * -0.2, side * 0.12]} scale={[0.92, 1.05, 0.78]} castShadow>
            <sphereGeometry args={[0.155, 24, 24]} />
            <meshStandardMaterial
              ref={registerMat(limbMatRefs.current)}
              map={assets.espressoFur.map}
              bumpMap={assets.espressoFur.bumpMap}
              bumpScale={0.02}
              roughness={0.9}
            />
          </mesh>
          {/* Little gripping finger pads facing viewer */}
          {[-0.055, 0, 0.055].map((fy, idx) => (
            <mesh key={`finger-${side}-${idx}`} position={[side * 0.545, -0.08 + fy, 0.76]}>
              <sphereGeometry args={[0.036, 12, 12]} />
              <meshStandardMaterial ref={registerMat(limbMatRefs.current)} color="#261611" roughness={0.86} />
            </mesh>
          ))}
        </group>
      ))}

      {/* ============ SEATED HIND LEGS & PAWS ============ */}
      {[-1, 1].map((side) => (
        <group key={`hind-${side}`} position={[side * 0.45, -0.92, 0.2]}>
          <mesh scale={[1.0, 0.72, 1.28]} castShadow receiveShadow>
            <sphereGeometry args={[0.26, 28, 28]} />
            <meshStandardMaterial
              ref={registerMat(limbMatRefs.current)}
              map={assets.espressoFur.map}
              bumpMap={assets.espressoFur.bumpMap}
              bumpScale={0.024}
              roughness={0.9}
            />
          </mesh>
        </group>
      ))}

      {/* ============ PHYSICAL "SORRY" MESSAGE PLACARD ============ */}
      <group
        ref={placardGroupRef}
        position={[0, -0.09, 0.71]}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (choreography.current.pandaReveal > 0.75) {
            void audioManager.playSfx("placard_chime");
          }
        }}
      >
        {/* Wooden thin backing board */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.22, 0.67, 0.048]} />
          <meshStandardMaterial ref={registerMat(limbMatRefs.current)} color="#b5835a" roughness={0.78} />
        </mesh>
        {/* Crisp front card face */}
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

      {/* ============ LUSH RINGED BUSHY TAIL ============ */}
      <group ref={tailGroupRef}>
        {tailSegments.slice(0, 3).map((seg, i) => (
          <group key={`tail-base-${i}`} position={seg.pos}>
            <mesh castShadow receiveShadow>
              <sphereGeometry args={[seg.r, 28, 28]} />
              <meshStandardMaterial
                ref={registerMat(tailMatRefs.current)}
                map={seg.espresso ? assets.espressoFur.map : assets.rustFur.map}
                bumpMap={seg.espresso ? assets.espressoFur.bumpMap : assets.rustFur.bumpMap}
                bumpScale={0.03}
                roughness={0.9}
              />
            </mesh>
            <mesh scale={1.08}>
              <sphereGeometry args={[seg.r, 20, 20]} />
              <meshStandardMaterial
                ref={registerMat(tailMatRefs.current, 0.28, true)}
                map={seg.espresso ? assets.espressoFur.map : assets.rustFur.map}
                alphaMap={assets.furShellAlpha}
                alphaTest={0.22}
                roughness={0.96}
                transparent
                depthWrite={false}
              />
            </mesh>
          </group>
        ))}
        <group ref={tailMidRef}>
          {tailSegments.slice(3, 6).map((seg, i) => (
            <group key={`tail-mid-${i}`} position={seg.pos}>
              <mesh castShadow receiveShadow>
                <sphereGeometry args={[seg.r, 28, 28]} />
                <meshStandardMaterial
                  ref={registerMat(tailMatRefs.current)}
                  map={seg.espresso ? assets.espressoFur.map : assets.rustFur.map}
                  bumpMap={seg.espresso ? assets.espressoFur.bumpMap : assets.rustFur.bumpMap}
                  bumpScale={0.03}
                  roughness={0.9}
                />
              </mesh>
              <mesh scale={1.08}>
                <sphereGeometry args={[seg.r, 20, 20]} />
                <meshStandardMaterial
                  ref={registerMat(tailMatRefs.current, 0.28, true)}
                  map={seg.espresso ? assets.espressoFur.map : assets.rustFur.map}
                  alphaMap={assets.furShellAlpha}
                  alphaTest={0.22}
                  roughness={0.96}
                  transparent
                  depthWrite={false}
                />
              </mesh>
            </group>
          ))}
        </group>
        <group ref={tailTipRef}>
          {tailSegments.slice(6).map((seg, i) => (
            <group key={`tail-tip-${i}`} position={seg.pos}>
              <mesh castShadow receiveShadow>
                <sphereGeometry args={[seg.r, 26, 26]} />
                <meshStandardMaterial
                  ref={registerMat(tailMatRefs.current)}
                  map={seg.espresso ? assets.espressoFur.map : assets.rustFur.map}
                  bumpMap={seg.espresso ? assets.espressoFur.bumpMap : assets.rustFur.bumpMap}
                  bumpScale={0.03}
                  roughness={0.9}
                />
              </mesh>
              <mesh scale={1.09}>
                <sphereGeometry args={[seg.r, 20, 20]} />
                <meshStandardMaterial
                  ref={registerMat(tailMatRefs.current, 0.28, true)}
                  map={seg.espresso ? assets.espressoFur.map : assets.rustFur.map}
                  alphaMap={assets.furShellAlpha}
                  alphaTest={0.22}
                  roughness={0.96}
                  transparent
                  depthWrite={false}
                />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}


// ==================== SAKURA GARDEN ====================

interface SakuraGardenProps {
  choreography: React.MutableRefObject<ChoreographyState>;
}


const BLOSSOM_COUNT = ANIMATION_CONFIG.sakura.blossomCount;
const PETAL_COUNT = ANIMATION_CONFIG.sakura.petalCount;

const SKY_HNY = new THREE.Color(ANIMATION_CONFIG.sakura.skyHnyHex);
const SKY_SUNSET = new THREE.Color(ANIMATION_CONFIG.sakura.skySunsetHex);
const SKY_TWILIGHT = new THREE.Color(ANIMATION_CONFIG.sakura.skyTwilightHex);

export function SakuraGarden({ choreography }: SakuraGardenProps) {
  const groupRef = useRef<THREE.Group>(null);
  const blossomRef = useRef<THREE.InstancedMesh>(null);
  const petalRef = useRef<THREE.InstancedMesh>(null);
  const lanternLightRef = useRef<THREE.PointLight>(null);

  const { scene } = useThree();
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // Build winding pathway, rolling mossy hills, and sculptural cherry blossom trees
  const gardenData = useMemo(() => {
    const rand = mulberry32(8080);

    // 1. Soft rolling ground terrain with a sunken winding valley for the pathway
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

    // 2. Winding stone pathway curve
    const pathCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.45, -1.04, 7.5),
      new THREE.Vector3(-0.35, -1.04, 4.2),
      new THREE.Vector3(0.25, -1.04, 1.0),
      new THREE.Vector3(-0.55, -1.04, -2.5),
      new THREE.Vector3(-1.25, -1.04, -6.5),
      new THREE.Vector3(-0.4, -1.04, -11.5),
      new THREE.Vector3(0.6, -1.04, -16.5),
    ]);
    const pathGeo = new THREE.TubeGeometry(pathCurve, 72, 0.78, 8, false);
    pathGeo.scale(1, 0.08, 1);

    // Stepping stones along the winding path
    const stones: Array<{ pos: [number, number, number]; rotY: number; scale: [number, number, number] }> = [];
    for (let i = 0; i < 24; i++) {
      const t = i / 23;
      const pt = pathCurve.getPoint(t);
      stones.push({
        pos: [
          pt.x + (rand() - 0.5) * 0.36,
          -1.01,
          pt.z + (rand() - 0.5) * 0.2,
        ],
        rotY: rand() * Math.PI,
        scale: [0.34 + rand() * 0.18, 0.055, 0.26 + rand() * 0.14],
      });
    }

    // 3. Sculptural Sakura trees (trunks & main branches) flanking the garden
    const treeSpecs = [
      { base: [-3.1, -1.05, -1.4], lean: [1.3, 3.2, 0.6], scale: 1.05 },
      { base: [3.2, -1.05, -1.8], lean: [-1.4, 3.3, 0.5], scale: 1.08 },
      { base: [-4.4, -1.02, -5.8], lean: [1.6, 3.8, 0.9], scale: 1.2 },
      { base: [4.3, -1.02, -6.2], lean: [-1.5, 3.7, 0.8], scale: 1.15 },
      { base: [-2.8, -1.02, -10.5], lean: [1.2, 3.4, 0.5], scale: 1.0 },
      { base: [3.4, -1.02, -11.0], lean: [-1.3, 3.5, 0.4], scale: 1.05 },
    ];

    const trunkGeos: THREE.BufferGeometry[] = [];
    const canopyCenters: Array<{ pos: THREE.Vector3; radius: number }> = [];

    for (const spec of treeSpecs) {
      const b = new THREE.Vector3(...spec.base);
      const mid = b.clone().add(new THREE.Vector3(spec.lean[0] * 0.35, spec.lean[1] * 0.52, spec.lean[2] * 0.3));
      const top = b.clone().add(new THREE.Vector3(spec.lean[0], spec.lean[1], spec.lean[2]));
      const trunkCurve = new THREE.CatmullRomCurve3([b, mid, top]);
      trunkGeos.push(new THREE.TubeGeometry(trunkCurve, 14, 0.21 * spec.scale, 8, false));

      // Secondary reaching branches
      const b1End = top.clone().add(new THREE.Vector3(spec.lean[0] * 0.65, 0.55, 0.6));
      const b2End = mid.clone().add(new THREE.Vector3(-spec.lean[0] * 0.55, 1.05, -0.4));
      trunkGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([mid, top, b1End]), 10, 0.1 * spec.scale, 6, false));
      trunkGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([mid, b2End]), 8, 0.09 * spec.scale, 6, false));

      canopyCenters.push({ pos: top, radius: 1.55 * spec.scale });
      canopyCenters.push({ pos: b1End, radius: 1.25 * spec.scale });
      canopyCenters.push({ pos: b2End, radius: 1.15 * spec.scale });
    }

    // 4. Dense instanced Sakura flower clusters covering the trees
    const blossomGeo = new THREE.DodecahedronGeometry(0.14, 1);
    const blossomTransforms: Array<{ pos: THREE.Vector3; scale: number; rot: THREE.Euler; color: THREE.Color }> = [];
    const blossomPalette = [
      new THREE.Color("#ffb7d5"),
      new THREE.Color("#ffd1e4"),
      new THREE.Color("#ff96c0"),
      new THREE.Color("#ffeaf2"),
      new THREE.Color("#ffa8cb"),
    ];

    for (let i = 0; i < BLOSSOM_COUNT; i++) {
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
        scale: 0.68 + rand() * 0.95,
        rot: new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI),
        color: blossomPalette[Math.floor(rand() * blossomPalette.length)],
      });
    }

    // 5. Only a few tiny Sakura petals falling gently
    const petalGeo = new THREE.PlaneGeometry(0.085, 0.055);
    const petals = Array.from({ length: PETAL_COUNT }, () => ({
      x: (rand() - 0.5) * 9.5,
      y: rand() * 5.2 - 0.4,
      z: (rand() - 0.5) * 8.0 - 0.5,
      speedY: ANIMATION_CONFIG.sakura.petalBaseSpeedY + rand() * ANIMATION_CONFIG.sakura.petalSpeedRangeY,
      swayAmp: ANIMATION_CONFIG.sakura.petalSwayAmp + rand() * 0.45,
      swayFreq: 0.6 + rand() * 0.8,
      phase: rand() * Math.PI * 2,
      rotSpeed: 0.6 + rand() * 1.2,
    }));

    return {
      groundGeo,
      pathGeo,
      stones,
      trunkGeos,
      blossomGeo,
      blossomTransforms,
      petalGeo,
      petals,
    };
  }, []);

  // Populate static blossom instances & colors once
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
    const sakura = c.sakuraProgress; // 0 = HNY sky, 0.45 = warm sunset, 1.0 = lavender twilight

    // Smoothly blend sky & fog: #90D5FF -> Warm Sunset -> Lavender Twilight
    const skyColor = new THREE.Color();
    if (sakura <= 0.48) {
      const k = THREE.MathUtils.smoothstep(sakura / 0.48, 0, 1);
      skyColor.copy(SKY_HNY).lerp(SKY_SUNSET, k);
    } else {
      const k = THREE.MathUtils.smoothstep((sakura - 0.48) / 0.52, 0, 1);
      skyColor.copy(SKY_SUNSET).lerp(SKY_TWILIGHT, k);
    }

    if (scene.background instanceof THREE.Color) {
      scene.background.copy(skyColor);
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(skyColor);
    }

    // Reveal the Sakura garden gently during sunset transition
    const gardenVisible = sakura > 0.08;
    if (groupRef.current) {
      groupRef.current.visible = gardenVisible;
      const rise = THREE.MathUtils.smoothstep(sakura, 0.08, 0.55);
      groupRef.current.position.y = THREE.MathUtils.lerp(-2.2, 0, rise);
    }

    if (lanternLightRef.current) {
      const glow = THREE.MathUtils.smoothstep(sakura, 0.45, 0.95);
      lanternLightRef.current.intensity = glow * (1.8 + Math.sin(t * 2.5) * 0.15);
    }

    // Gentle falling Sakura petals (only a few tiny petals!)
    const pMesh = petalRef.current;
    if (pMesh && gardenVisible) {
      const petalOpacity = THREE.MathUtils.smoothstep(sakura, 0.25, 0.65);
      (pMesh.material as THREE.MeshBasicMaterial).opacity = petalOpacity * 0.85;
      gardenData.petals.forEach((p, i) => {
        const y = ((p.y - t * p.speedY + 5.2) % 5.6) - 0.9;
        const x = p.x + Math.sin(t * p.swayFreq + p.phase) * p.swayAmp;
        const z = p.z + Math.cos(t * p.swayFreq * 0.7 + p.phase) * 0.25;
        dummy.position.set(x, y, z);
        dummy.rotation.set(
          t * p.rotSpeed + p.phase,
          t * p.rotSpeed * 0.8,
          Math.sin(t + p.phase) * 0.7
        );
        dummy.scale.setScalar(ANIMATION_CONFIG.sakura.petalScale);
        dummy.updateMatrix();
        pMesh.setMatrixAt(i, dummy.matrix);
      });
      pMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      {/* Soft mossy twilight garden floor */}
      <mesh geometry={gardenData.groundGeo} receiveShadow>
        <meshStandardMaterial color="#6b7a6e" roughness={0.96} metalness={0.0} />
      </mesh>

      {/* Winding gravel pathway */}
      <mesh geometry={gardenData.pathGeo} receiveShadow>
        <meshStandardMaterial color="#d8cec4" roughness={0.92} />
      </mesh>

      {/* Natural stepping stones along the winding path */}
      {gardenData.stones.map((s, i) => (
        <mesh
          key={`stone-${i}`}
          position={s.pos}
          rotation={[0, s.rotY, 0]}
          scale={s.scale}
          receiveShadow
        >
          <cylinderGeometry args={[1, 1.08, 1, 12]} />
          <meshStandardMaterial color="#b4aba6" roughness={0.9} />
        </mesh>
      ))}

      {/* Dark cherry tree trunks & branches */}
      {gardenData.trunkGeos.map((geo, i) => (
        <mesh key={`trunk-${i}`} geometry={geo} castShadow receiveShadow>
          <meshStandardMaterial color="#3c2a27" roughness={0.92} />
        </mesh>
      ))}

      {/* Dense pink Sakura blossom canopies */}
      <instancedMesh
        ref={blossomRef}
        args={[gardenData.blossomGeo, undefined, BLOSSOM_COUNT]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial roughness={0.78} metalness={0.02} />
      </instancedMesh>

      {/* Traditional Japanese stone lantern (Toro) beside the winding path */}
      <group position={[-1.75, -1.04, -1.2]}>
        <mesh position={[0, 0.16, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.24, 0.32, 6]} />
          <meshStandardMaterial color="#9e9692" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.48, 0]} castShadow>
          <cylinderGeometry args={[0.1, 0.12, 0.36, 6]} />
          <meshStandardMaterial color="#9e9692" roughness={0.9} />
        </mesh>
        {/* Warm glowing paper-window firebox */}
        <mesh position={[0, 0.76, 0]}>
          <boxGeometry args={[0.24, 0.24, 0.24]} />
          <meshStandardMaterial
            color="#ffe5b8"
            emissive="#ffb86b"
            emissiveIntensity={1.4}
            roughness={0.5}
          />
        </mesh>
        <mesh position={[0, 0.98, 0]} castShadow>
          <coneGeometry args={[0.32, 0.2, 6]} />
          <meshStandardMaterial color="#8d8480" roughness={0.9} />
        </mesh>
        <pointLight
          ref={lanternLightRef}
          position={[0, 0.78, 0.1]}
          color="#ffca88"
          intensity={0}
          distance={5.5}
          decay={2}
        />
      </group>

      {/* Only a few tiny Sakura petals falling gently */}
      <instancedMesh
        ref={petalRef}
        args={[gardenData.petalGeo, undefined, PETAL_COUNT]}
        frustumCulled={false}
      >
        <meshBasicMaterial color="#ffc8de" side={THREE.DoubleSide} transparent opacity={0} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}


// ==================== AMBIENT SPARKLES ====================

interface AmbientSparklesProps {
  choreography: React.MutableRefObject<ChoreographyState>;
  happyPulseRef: React.MutableRefObject<number>;
}

const SPARKLE_COUNT = ANIMATION_CONFIG.sparkles.count;

export function AmbientSparkles({ choreography, happyPulseRef }: AmbientSparklesProps) {
  const matRef = useRef<THREE.PointsMaterial>(null);
  const pointsRef = useRef<THREE.Points>(null);

  const { geometry, glowTex, speeds, basePositions } = useMemo(() => {
    const tex = createSoftGlowTexture();
    const pos = new Float32Array(SPARKLE_COUNT * 3);
    const base = new Float32Array(SPARKLE_COUNT * 3);
    const colors = new Float32Array(SPARKLE_COUNT * 3);
    const spd = new Float32Array(SPARKLE_COUNT);

    const palette = [
      new THREE.Color("#fff7ef"),
      new THREE.Color("#ffd0e4"),
      new THREE.Color("#ff8fbe"),
      new THREE.Color("#ffe9bd"),
    ];

    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const x = (Math.random() - 0.5) * 11;
      const y = (Math.random() - 0.5) * 7.5;
      const z = (Math.random() - 0.5) * 5.5 - 0.8;
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      base[i * 3] = x;
      base[i * 3 + 1] = y;
      base[i * 3 + 2] = z;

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
      for (let i = 0; i < SPARKLE_COUNT; i++) {
        const s = speeds[i];
        const rise = ((basePositions[i * 3 + 1] + t * s * (0.35 + c.finaleProgress * 0.6) + 4) % 8) - 4;
        arr[i * 3] = basePositions[i * 3] + Math.sin(t * s + i) * 0.35;
        arr[i * 3 + 1] = rise;
        arr[i * 3 + 2] = basePositions[i * 3 + 2] + Math.cos(t * s * 0.7 + i) * 0.25;
      }
      attr.needsUpdate = true;
    }
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        ref={matRef}
        map={glowTex}
        vertexColors
        transparent
        opacity={0.14}
        size={0.16}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}


// ==================== EXPERIENCE CANVAS & TIMELINE ====================

export type ExperienceStage =
  | "intro"
  | "questions"
  | "final_surprise";

interface ExperienceCanvasProps {
  stage: ExperienceStage;
  isRestoredPartial: boolean;
  happyPulseRef: React.MutableRefObject<number>;
  skipSignal: number;
  replaySignal: number;
  onIntroComplete: () => void;
  onPhaseLabel?: (label: string) => void;
}

function CameraRig({ choreography }: { choreography: React.MutableRefObject<ChoreographyState> }) {
  const { camera } = useThree();
  const camCfg = ANIMATION_CONFIG.camera;
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const c = choreography.current;
    // Gentle cinematic camera breathing & subtle push-in as panda appears
    const targetZ = THREE.MathUtils.lerp(
      camCfg.introDistance,
      camCfg.pandaDistance,
      Math.max(c.pandaReveal, c.sorryForm * 0.65)
    );
    const finalZ = THREE.MathUtils.lerp(targetZ, camCfg.finaleDistance, c.finaleProgress);
    const targetY = THREE.MathUtils.lerp(0.18, 0.28, c.pandaReveal);

    camera.position.z = THREE.MathUtils.lerp(camera.position.z, finalZ + Math.sin(t * 0.35) * camCfg.breatheAmpZ, camCfg.lerpSpeed);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY + Math.cos(t * 0.28) * camCfg.breatheAmpY, camCfg.lerpSpeed);
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, Math.sin(t * 0.22) * camCfg.breatheAmpX, camCfg.lerpSpeed);
    camera.lookAt(0, c.pandaOffsetY * 0.45 + 0.12, 0);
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
  onPhaseLabel,
}: ExperienceCanvasProps) {
  const choreography = useRef<ChoreographyState>({
    hnyAppear: 0,
    hnyForm: 0,
    hnyDissolve: 0,
    sakuraProgress: 0,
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

  const runIntroTimeline = (fastMode = false) => {
    if (timelineRef.current) {
      timelineRef.current.kill();
    }
    completedRef.current = false;
    const c = choreography.current;

    if (fastMode) {
      gsap.set(c, {
        hnyAppear: 0,
        hnyForm: 1,
        hnyDissolve: 1,
        sakuraProgress: 1,
        sorryAppear: 1,
        sorryTextForm: 1,
        sorryTextDisperse: 1,
        sorryForm: 1,
        sorryTint: 1,
        sorryAbsorb: 1,
        pandaReveal: 1,
        pandaMood: 0,
        pandaOffsetY: 0.72,
        pandaScale: 0.86,
        finaleProgress: 0,
      });
      onPhaseLabel?.("");
      onIntroComplete();
      return;
    }

    gsap.set(c, {
      hnyAppear: 0,
      hnyForm: 0,
      hnyDissolve: 0,
      sakuraProgress: 0,
      sorryAppear: 0,
      sorryTextForm: 0,
      sorryTextDisperse: 0,
      sorryForm: 0,
      sorryTint: 0,
      sorryAbsorb: 0,
      pandaReveal: 0,
      pandaMood: 0,
      pandaOffsetY: 0.08,
      pandaScale: 1.0,
      finaleProgress: 0,
    });

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const tl = gsap.timeline({
      onComplete: () => {
        if (!completedRef.current) {
          completedRef.current = true;
          onPhaseLabel?.("");
          onIntroComplete();
        }
      },
    });

    if (prefersReduced) {
      tl.to(c, { hnyAppear: 1, hnyForm: 1, duration: 0.8, ease: "power2.out" })
        .to({}, { duration: 1.4 })
        .to(c, { hnyDissolve: 1, sakuraProgress: 0.65, sorryAppear: 1, sorryTextForm: 1, duration: 0.9 })
        .to(c, { sorryTextDisperse: 1, sorryForm: 1, sakuraProgress: 1, duration: 0.9 })
        .to(c, { sorryTint: 1, sorryAbsorb: 1, pandaReveal: 1, duration: 1.0 })
        .to({}, { duration: 0.6 });
      timelineRef.current = tl;
      return;
    }

    const tlCfg = ANIMATION_CONFIG.timeline;

    // STAGE 1: HAPPY NEW YEAR PARTICLE INTRODUCTION (Preserved untouched!)
    tl.to(c, {
      hnyAppear: 1,
      duration: tlCfg.hnyAppearDuration,
      ease: "power2.out",
      onStart: () => {
        onPhaseLabel?.("");
        void audioManager.setMusicStage("intro_ambient");
        void audioManager.playSfx("floating_words");
      },
    })
      .to(
        c,
        {
          hnyForm: 1,
          duration: tlCfg.hnyFormDuration,
          ease: "power3.inOut",
          onStart: () => {
            void audioManager.setMusicStage("new_year_formation");
            void audioManager.playSfx("word_formation");
          },
          onComplete: () => {
            void audioManager.playSfx("new_year_chime");
          },
        },
        `+=${tlCfg.hnyFormDelay}`
      )
      // Hold completed HAPPY NEW YEAR composition briefly
      .to({}, { duration: tlCfg.hnyHoldDuration })

      // STAGE 2: TRANSITION FROM NEW YEAR TO SAKURA GARDEN & SORRY
      .to(c, {
        hnyDissolve: 1,
        duration: tlCfg.hnyDissolveDuration,
        ease: "power2.inOut",
        onStart: () => {
          void audioManager.setMusicStage("sorry_animation");
          void audioManager.playSfx("sorry_transition");
        },
      })
      .to(
        c,
        {
          sakuraProgress: tlCfg.sunsetTargetProgress, // #90D5FF -> warm golden-pink sunset + Sakura garden rising
          duration: tlCfg.sunsetTransitionDuration,
          ease: "power2.inOut",
        },
        "<+=0.3"
      )

      // STAGE 3: CHERRY BLOSSOM SORRY EXPERIENCE
      .to(
        c,
        {
          sorryAppear: 1,
          duration: tlCfg.sorryAppearDuration,
          ease: "power2.out",
          onStart: () => {
            void audioManager.playSfx("floating_words");
          },
        },
        "<+=0.6"
      )
      // Form giant readable "SORRY" typography in the Sakura garden
      .to(c, {
        sorryTextForm: 1,
        duration: tlCfg.sorryTextFormDuration,
        ease: "power3.inOut",
        onStart: () => {
          void audioManager.playSfx("word_formation");
        },
      })
      .to({}, { duration: tlCfg.sorryTextHoldDuration })
      // Disperse "SORRY" typography while sunset deepens into lavender twilight
      .to(c, {
        sorryTextDisperse: 1,
        duration: tlCfg.sorryTextDisperseDuration,
        ease: "power2.inOut",
      })
      .to(
        c,
        {
          sakuraProgress: 1.0, // Warm sunset -> dreamy lavender twilight
          duration: tlCfg.twilightTransitionDuration,
          ease: "power2.inOut",
        },
        "<"
      )
      // Converge dispersed SORRY words into the 3D red panda silhouette
      .to(
        c,
        {
          sorryForm: 1,
          duration: tlCfg.sorryPandaFormDuration,
          ease: "power3.inOut",
        },
        "<+=0.55"
      )
      .to({}, { duration: tlCfg.sorryPandaHoldDuration })
      // Physical word-to-fur morph: words shift to auburn/cream/espresso as red panda emerges
      .to(c, {
        sorryTint: 1,
        duration: tlCfg.sorryTintDuration,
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
          duration: tlCfg.pandaRevealDuration,
          ease: "power2.inOut",
          onComplete: () => {
            void audioManager.setMusicStage("panda_appearance");
            void audioManager.playSfx("panda_appearance");
          },
        },
        "<+=0.25"
      )
      .to(
        c,
        {
          sorryAbsorb: 1,
          duration: tlCfg.sorryAbsorbDuration,
          ease: "power2.inOut",
        },
        "<+=0.15"
      )
      // Hold sad apologetic 3D red panda in Sakura garden holding "SORRY" placard
      .to({}, { duration: tlCfg.pandaFinalHoldDuration });

    timelineRef.current = tl;
  };

  // Run initial sequence (or resume directly into questions if restored partial session)
  useEffect(() => {
    if (stage === "final_surprise") {
      gsap.set(choreography.current, {
        hnyAppear: 0,
        hnyForm: 1,
        hnyDissolve: 1,
        sakuraProgress: 1,
        sorryAppear: 1,
        sorryTextForm: 1,
        sorryTextDisperse: 1,
        sorryForm: 1,
        sorryTint: 1,
        sorryAbsorb: 1,
        pandaReveal: 1,
        pandaMood: 1,
        pandaOffsetY: 0.42,
        pandaScale: 0.96,
        finaleProgress: 1,
      });
      return;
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

  // Respond to explicit Skip button during intro
  useEffect(() => {
    if (skipSignal === 0) return;
    if (timelineRef.current) {
      timelineRef.current.kill();
    }
    const c = choreography.current;
    gsap.to(c, {
      hnyDissolve: 1,
      sakuraProgress: 1,
      sorryAppear: 1,
      sorryTextForm: 1,
      sorryTextDisperse: 1,
      sorryForm: 1,
      sorryTint: 1,
      sorryAbsorb: 1,
      pandaReveal: 1,
      pandaOffsetY: 0.72,
      pandaScale: 0.86,
      duration: 0.9,
      ease: "power3.inOut",
      onComplete: () => {
        if (!completedRef.current) {
          completedRef.current = true;
          onIntroComplete();
        }
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skipSignal]);

  // Respond to explicit Replay Story button
  useEffect(() => {
    if (replaySignal === 0) return;
    runIntroTimeline(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replaySignal]);

  // Smooth stage framing shifts when entering Questions or Final Surprise
  useEffect(() => {
    const c = choreography.current;
    if (stage === "questions") {
      void audioManager.setMusicStage("questions");
      gsap.to(c, {
        pandaOffsetY: 0.78,
        pandaScale: 0.82,
        pandaMood: 0.08,
        finaleProgress: 0,
        duration: ANIMATION_CONFIG.timeline.questionsFramingDuration,
        ease: "power3.inOut",
      });
    } else if (stage === "final_surprise") {
      void audioManager.setMusicStage("final_surprise");
      void audioManager.playSfx("final_effect");
      gsap.to(c, {
        hnyDissolve: 1,
        sakuraProgress: 1,
        sorryTextForm: 1,
        sorryTextDisperse: 1,
        sorryAbsorb: 1,
        pandaReveal: 1,
        pandaOffsetY: 0.44,
        pandaScale: 0.98,
        pandaMood: 1,
        finaleProgress: 1,
        duration: ANIMATION_CONFIG.timeline.finaleFramingDuration,
        ease: "power3.inOut",
      });
    }
  }, [stage]);

  return (
    <>
      {/* Exact required background color #90D5FF */}
      <color attach="background" args={["#90D5FF"]} />
      <fog attach="fog" args={["#90D5FF", 12, 26]} />

      {/* Soft cinematic studio lighting matched to light-blue sky */}
      <hemisphereLight args={["#eef8ff", "#78a5c4", 1.15]} />
      <directionalLight
        position={[4.2, 5.8, 5.5]}
        intensity={2.15}
        color="#fff6ea"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-radius={4}
      />
      {/* Warm-cool rim light tracing the fluffy auburn fur halo against #90D5FF */}
      <directionalLight position={[-4.5, 2.8, -3.5]} intensity={1.15} color="#ffdcc4" />
      <directionalLight position={[0, -2.5, 4]} intensity={0.42} color="#ccebff" />

      {/* Procedural lightformer reflections for glossy wet eyes & silky fur sheen */}
      <Environment resolution={256} frames={1}>
        <Lightformer
          form="ring"
          intensity={1.5}
          color="#ffffff"
          scale={8}
          position={[0, 6, 4]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.8}
          color="#fff4e4"
          scale={[6, 4, 1]}
          position={[5, 2, 5]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.0}
          color="#d6efff"
          scale={[8, 6, 1]}
          position={[-5, 1, -4]}
          target={[0, 0, 0]}
        />
      </Environment>

      <CameraRig choreography={choreography} />
      <SakuraGarden choreography={choreography} />
      <WordCloudEngine choreography={choreography} />
      <RedPanda
        choreography={choreography}
        happyPulseRef={happyPulseRef}
        isFinale={stage === "final_surprise"}
      />
      <AmbientSparkles choreography={choreography} happyPulseRef={happyPulseRef} />

      {/* Seamless contact shadow beneath seated red panda (no harsh square floor!) */}
      <ContactShadows
        position={[0, -1.04 + (stage === "questions" ? 0.64 : stage === "final_surprise" ? 0.42 : 0.08), 0]}
        opacity={stage === "intro" ? 0.0 : 0.24}
        scale={6.5}
        blur={2.6}
        far={3.5}
        color="#234866"
      />
    </>
  );
}

export default function ExperienceCanvas(props: ExperienceCanvasProps) {
  return (
    <div
      className="fixed inset-0 z-0 w-full h-full bg-[#90D5FF]"
      aria-hidden="true"
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 0.18, 7.6], fov: 40, near: 0.1, far: 60 }}
        gl={{
          antialias: true,
          alpha: false,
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
