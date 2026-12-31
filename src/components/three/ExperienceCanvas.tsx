"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import gsap from "gsap";
import { audioManager } from "@/lib/audio/AudioManager";

// ==================== ANIMATION CONFIG ====================

/**
 * Central Animation Control Configuration for Beyond Words
 * Adjust timings, counts, colors, speeds, and panda expressions in one place.
 */
export const ANIMATION_CONFIG = {
  timeline: {
    // Stage 1: Dark Midnight Opening & HAPPY NEW YEAR Formation
    openingDelay: 0.9,
    hnyAppearDuration: 2.6,
    hnyFormDelay: 0.35,
    hnyFormDuration: 4.8,
    hnyHoldDuration: 2.6,

    // Stage 2: Transition into Sakura Garden (Warm Sunset)
    hnyDissolveDuration: 2.8,
    sunsetRiseDuration: 4.5,

    // Stage 3: Sakura Pathway Journey -> Twilight -> Night
    pathwayJourneyDuration: 6.2,
    twilightTransitionDuration: 6.0,
    nightTransitionDuration: 5.5,

    // Stage 4: Floating Hearts & Delicate Falling Petals
    heartsBuildDuration: 3.4,

    // Stage 5: Emotional Panda Arrival & Raising Physical SORRY Board
    sorrySwirlDuration: 2.6,
    pandaAppearDuration: 3.8,
    boardRaiseDuration: 2.4,
    pandaFinalHoldDuration: 3.2,

    // Stage 6: Framing transitions into existing Questions & Final Surprise
    questionsFramingDuration: 1.35,
    finaleFramingDuration: 2.0,
  },

  camera: {
    introDistance: 8.6,
    pathwayStartZ: 7.4,
    pathwayMidZ: 5.9,
    pandaHeroZ: 4.7,
    finaleZ: 4.6,
    breatheAmpX: 0.14,
    breatheAmpY: 0.06,
    breatheAmpZ: 0.08,
    lerpSpeed: 0.032,
  },

  words: {
    hnyDesktopCount: 2600,
    hnyMobileCount: 1450,
    sorryDesktopCount: 1400,
    sorryMobileCount: 750,
    hnyMinScale: 0.64,
    hnyScaleRange: 0.92,
    sorryMinScale: 0.62,
    sorryScaleRange: 0.65,
  },

  sakura: {
    blossomDesktopCount: 2800,
    blossomMobileCount: 1500,
    flowerBedCount: 950,
    petalCount: 42, // Deliberately small, graceful spring breeze
    starCount: 380,
    heartCount: 24, // Subtle floating hearts during night stage
    petalBaseSpeedY: 0.18,
    petalSpeedRangeY: 0.19,
    petalSwayAmp: 0.42,
    colors: {
      cherryBlossom: "#FFB7C5",
      sakuraPink: "#FFC0CB",
      deepBlossomPink: "#FF69B4",
      softBlush: "#FFE4EC",
      warmPeach: "#FFD6C0",
      lavender: "#DCC6F2",
      eveningSky: "#E9A0B8",
      nightSky: "#17152F",
      midnightDark: "#0B0A1A",
    },
  },

  panda: {
    gazeFollowSpeed: 2.6,
    breathingSpeed: 1.65,
    breathingIntensity: 0.024,
    sadHeadTiltZ: -0.14,
    happyHeadTiltZ: 0.06,
    sadHeadPitchX: 0.10,
    happyHeadPitchX: -0.02,
    blinkDuration: 0.19,
    blinkMinInterval: 2.7,
    blinkIntervalRange: 2.6,
    doubleBlinkChance: 0.25,
    swayAmp: 0.028,
  },

  sparkles: {
    count: 180,
    baseSpeed: 0.18,
    speedRange: 0.36,
    baseSize: 0.12,
    finaleSize: 0.22,
  },
} as const;

export type ExperienceStage = "intro" | "questions" | "final_surprise";

export interface ChoreographyState {
  hnyAppear: number;       // 0..1 tiny HAPPY NEW YEAR words emerge in midnight sky
  hnyForm: number;         // 0..1 words assemble into giant readable HAPPY NEW YEAR
  hnyGlow: number;         // 0..1 warm volumetric backlight glow behind formed text
  hnyDissolve: number;     // 0..1 words disperse smoothly into the Sakura garden
  gardenReveal: number;    // 0..1 Sakura garden fades/rises gently into view
  skyPhase: number;        // 0 = midnight, 1 = sunset, 2 = twilight, 3 = magical night
  cameraJourney: number;   // 0..1 continuous smooth glide forward along the pathway
  petalsOpacity: number;   // 0..1 delicate falling Sakura petals
  heartsOpacity: number;   // 0..1 subtle floating glowing hearts during night stage
  sorrySwirl: number;      // 0..1 gentle luminous SORRY particles swirl toward panda
  sorryAbsorb: number;     // 0..1 SORRY particles knit softly into the panda
  pandaReveal: number;     // 0..1 adorable giant panda appears in center of garden
  boardRaise: number;      // 0..1 both paws raise the physical blush-pink SORRY board
  pandaMood: number;       // 0 = shy apologetic, 1 = gentle warm happy finale
  pandaOffsetY: number;    // vertical framing shift (leaves room for Question card)
  pandaScale: number;      // scale shift for clean framing across devices
  finaleProgress: number;  // 0..1 warm emotional finale sparkles & celebration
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
  const height = options?.height ?? 108;
  const fontSize = options?.fontSize ?? 56;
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
  const maxWidth = width * 0.92;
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
  const repeatX = options?.repeatX ?? 2.2;
  const repeatY = options?.repeatY ?? 2.2;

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
  bCtx.fillStyle = "#707070";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#d8d8d8";
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 360; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 16 + rand() * 38;
    const g = aCtx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rand() > 0.5 ? highlightHex + "1f" : shadowHex + "20");
    g.addColorStop(1, "rgba(0,0,0,0)");
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(x, y, rad, 0, Math.PI * 2);
    aCtx.fill();
  }

  for (let i = 0; i < 6200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 10 + rand() * 24;
    const sway = (rand() - 0.5) * 6;
    const lw = 0.7 + rand() * 1.4;
    const tone = rand();
    const color = tone < 0.3 ? shadowHex : tone < 0.74 ? baseHex : highlightHex;

    aCtx.strokeStyle = color;
    aCtx.globalAlpha = 0.38 + rand() * 0.45;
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

    const roughVal = Math.floor(185 + (1 - tone) * 60);
    rCtx.strokeStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
    rCtx.globalAlpha = 0.36;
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

function createEyeIrisTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const rand = mulberry32(777);

  ctx.fillStyle = "#110b0c";
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const g = ctx.createRadialGradient(cx, cy, 18, cx, cy, 118);
  g.addColorStop(0, "#050304");
  g.addColorStop(0.5, "#191014");
  g.addColorStop(0.78, "#3e272f");
  g.addColorStop(0.92, "#1f1218");
  g.addColorStop(1, "#0b0608");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 120, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 140; i++) {
    const a = (i / 140) * Math.PI * 2;
    ctx.strokeStyle = rand() > 0.5 ? "rgba(120, 82, 98, 0.24)" : "rgba(10, 6, 8, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
    ctx.lineTo(cx + Math.cos(a) * (88 + rand() * 24), cy + Math.sin(a) * (88 + rand() * 24));
    ctx.stroke();
  }

  ctx.fillStyle = "#030203";
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Physical blush-pink signboard held by both panda paws.
 * - Soft blush pink background (#FFE4EC)
 * - Thin crisp white border
 * - Elegant dark-pink lettering (#B81D60): SORRY is the only prominent text.
 */
function createSorryBoardTexture(mode: "SORRY" | "THANK YOU"): THREE.CanvasTexture {
  const width = 1024;
  const height = 528;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const rand = mulberry32(mode === "SORRY" ? 2027 : 3037);

  // Soft blush pink surface (#FFE4EC) with delicate warm satin highlight
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#fff0f5");
  bg.addColorStop(0.5, "#ffe4ec");
  bg.addColorStop(1, "#fbd3e1");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Ultra-fine matte paper/ceramic grain
  for (let i = 0; i < 800; i++) {
    const x = rand() * width;
    const y = rand() * height;
    ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.14)" : "rgba(184,29,96,0.035)";
    ctx.fillRect(x, y, 2 + rand() * 5, 1 + rand() * 1.5);
  }

  // Thin crisp white inner border
  const drawRoundRect = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  drawRoundRect(26, 26, width - 52, height - 52, 48);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 10;
  ctx.stroke();

  // Subtle inner hairline accent
  drawRoundRect(46, 46, width - 92, height - 92, 34);
  ctx.strokeStyle = "rgba(184, 29, 96, 0.16)";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Main elegant dark-pink lettering — SORRY is the only prominent text on the board
  ctx.fillStyle = "#b81d60";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (mode === "SORRY") {
    ctx.font = `700 228px "Playfair Display", Georgia, serif`;
    ctx.fillText("SORRY", width / 2, height / 2 + 8);
  } else {
    ctx.font = `700 132px "Playfair Display", Georgia, serif`;
    ctx.fillText("THANK YOU", width / 2, height / 2 - 14);
    ctx.fillStyle = "rgba(184, 29, 96, 0.72)";
    ctx.font = `italic 500 42px "Playfair Display", Georgia, serif`;
    ctx.fillText("happy new year", width / 2, height / 2 + 96);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createSoftGlowTexture(inner = "rgba(255,228,236,0.95)", mid = "rgba(255,183,197,0.38)"): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 124);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, mid);
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createHeartOutlineTexture(isWhite = false): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(64, 66);

  const traceHeart = (s: number) => {
    ctx.beginPath();
    ctx.moveTo(0, 26 * s);
    ctx.bezierCurveTo(-44 * s, -4 * s, -44 * s, -42 * s, 0, -18 * s);
    ctx.bezierCurveTo(44 * s, -42 * s, 44 * s, -4 * s, 0, 26 * s);
    ctx.closePath();
  };

  // Soft outer glow halo
  ctx.shadowColor = isWhite ? "rgba(255, 245, 250, 0.9)" : "rgba(255, 165, 200, 0.95)";
  ctx.shadowBlur = 18;
  traceHeart(0.95);
  ctx.fillStyle = isWhite ? "rgba(255, 250, 252, 0.55)" : "rgba(255, 183, 197, 0.42)";
  ctx.fill();

  // Crisp glowing outline
  traceHeart(0.95);
  ctx.strokeStyle = isWhite ? "#ffffff" : "#ffd6e6";
  ctx.lineWidth = 4.2;
  ctx.stroke();

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRoundedBoardGeometry(w: number, h: number, r: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 4,
    curveSegments: 12,
  });
  geo.center();
  return geo;
}

function createSakuraPetalGeometry(): THREE.ShapeGeometry {
  // Authentic delicate notched cherry blossom petal silhouette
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
  const width = 1120;
  const height = 520;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 225px "Space Grotesk", "Inter", Arial Black, system-ui, sans-serif`;
  ctx.fillText("HAPPY", width / 2, height * 0.29);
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
  const worldWidth = 9.4;
  const worldHeight = worldWidth * (height / width);

  for (let i = 0; i < count; i++) {
    const pick = pixels.length > 0 ? pixels[Math.floor(rand() * pixels.length)] : [width / 2, height / 2];
    const nx = (pick[0] + (rand() - 0.5) * 2.1) / width - 0.5;
    const ny = 0.5 - (pick[1] + (rand() - 0.5) * 2.1) / height;
    positions[i * 3] = nx * worldWidth;
    positions[i * 3 + 1] = ny * worldHeight + 0.14;
    positions[i * 3 + 2] = (rand() - 0.5) * 0.34;
  }
  return { positions, count };
}

function samplePandaSilhouetteTargets(count: number): Float32Array {
  const rand = mulberry32(4141);
  const positions = new Float32Array(count * 3);

  const sampleEllipsoid = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const sp = Math.sin(phi);
    const sh = 0.88 + rand() * 0.18;
    return [cx + rx * sh * sp * Math.cos(theta), cy + ry * sh * Math.cos(phi), cz + rz * sh * sp * Math.sin(theta)];
  };

  for (let i = 0; i < count; i++) {
    const r = rand();
    let p: number[];
    if (r < 0.36) {
      p = sampleEllipsoid(0, 0.86, 0.12, 0.67, 0.58, 0.60);
    } else if (r < 0.48) {
      const side = rand() > 0.5 ? 1 : -1;
      p = sampleEllipsoid(side * 0.49, 1.34, 0.08, 0.21, 0.21, 0.16);
    } else if (r < 0.80) {
      p = sampleEllipsoid(0, -0.22, -0.05, 0.65, 0.70, 0.58);
    } else {
      const side = rand() > 0.5 ? 1 : -1;
      p = sampleEllipsoid(side * 0.46, -0.82, 0.22, 0.24, 0.20, 0.28);
    }
    positions[i * 3] = p[0];
    positions[i * 3 + 1] = p[1];
    positions[i * 3 + 2] = p[2];
  }
  return positions;
}

// ==================== CINEMATIC SKY DOME (MIDNIGHT -> SUNSET -> TWILIGHT -> NIGHT) ====================

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uSkyPhase; // 0 = midnight, 1 = sunset, 2 = twilight, 3 = magical night
  varying vec3 vWorldPos;

  void main() {
    float h = normalize(vWorldPos).y;
    float grad = clamp(h * 0.85 + 0.28, 0.0, 1.0);

    // Phase 0: Deep midnight opening
    vec3 p0Zenith = vec3(0.035, 0.032, 0.095);
    vec3 p0Horizon = vec3(0.095, 0.085, 0.195);

    // Phase 1: Warm golden peach & Sakura pink sunset
    vec3 p1Zenith = vec3(0.66, 0.51, 0.72);
    vec3 p1Mid = vec3(0.91, 0.63, 0.72);   // #E9A0B8
    vec3 p1Horizon = vec3(1.0, 0.84, 0.75); // #FFD6C0

    // Phase 2: Lavender & purple twilight
    vec3 p2Zenith = vec3(0.16, 0.14, 0.34);
    vec3 p2Mid = vec3(0.49, 0.41, 0.64);
    vec3 p2Horizon = vec3(0.86, 0.78, 0.95); // #DCC6F2

    // Phase 3: Deep navy-blue magical night
    vec3 p3Zenith = vec3(0.06, 0.055, 0.15);
    vec3 p3Horizon = vec3(0.14, 0.13, 0.28); // #17152F softened slightly

    vec3 c0 = mix(p0Horizon, p0Zenith, pow(grad, 0.72));
    vec3 c1 = mix(p1Horizon, p1Mid, smoothstep(0.0, 0.42, grad));
    c1 = mix(c1, p1Zenith, smoothstep(0.38, 1.0, grad));
    vec3 c2 = mix(p2Horizon, p2Mid, smoothstep(0.0, 0.45, grad));
    c2 = mix(c2, p2Zenith, smoothstep(0.4, 1.0, grad));
    vec3 c3 = mix(p3Horizon, p3Zenith, pow(grad, 0.75));

    vec3 color;
    if (uSkyPhase < 1.0) {
      color = mix(c0, c1, smoothstep(0.0, 1.0, uSkyPhase));
    } else if (uSkyPhase < 2.0) {
      color = mix(c1, c2, smoothstep(0.0, 1.0, uSkyPhase - 1.0));
    } else {
      color = mix(c2, c3, smoothstep(0.0, 1.0, uSkyPhase - 2.0));
    }

    // Subtle sunset solar glow near horizon in Stage A
    vec3 dir = normalize(vWorldPos);
    vec3 sunDir = normalize(vec3(0.08, 0.12, -1.0));
    float sunDot = max(dot(dir, sunDir), 0.0);
    float sunAmt = exp(-abs(uSkyPhase - 1.0) * 2.1);
    color += vec3(1.0, 0.85, 0.68) * pow(sunDot, 22.0) * 0.55 * sunAmt;
    color += vec3(1.0, 0.96, 0.88) * pow(sunDot, 180.0) * 0.75 * sunAmt;

    gl_FragColor = vec4(color, 1.0);
  }
`;

function SkyAtmosphere({ choreography }: { choreography: React.MutableRefObject<ChoreographyState> }) {
  const skyMatRef = useRef<THREE.ShaderMaterial>(null);
  const starMatRef = useRef<THREE.PointsMaterial>(null);
  const moonGroupRef = useRef<THREE.Group>(null);
  const moonGlowRef = useRef<THREE.SpriteMaterial>(null);
  const { scene } = useThree();

  const { starGeo, moonGlowTex } = useMemo(() => {
    const rand = mulberry32(1999);
    const count = ANIMATION_CONFIG.sakura.starCount;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = rand() * Math.PI * 0.44 + 0.08;
      const rad = 28 + rand() * 14;
      pos[i * 3] = Math.cos(theta) * Math.sin(phi) * rad;
      pos[i * 3 + 1] = Math.cos(phi) * rad + 2.0;
      pos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * rad - 4.0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const glow = createSoftGlowTexture("rgba(244,248,255,0.92)", "rgba(214,226,255,0.28)");
    return { starGeo: geo, moonGlowTex: glow };
  }, []);

  useEffect(() => {
    return () => {
      starGeo.dispose();
      moonGlowTex.dispose();
    };
  }, [starGeo, moonGlowTex]);

  const skyUniforms = useMemo(() => ({ uSkyPhase: { value: 0 } }), []);

  const fogMidnight = useMemo(() => new THREE.Color("#14122B"), []);
  const fogSunset = useMemo(() => new THREE.Color("#EAB2BB"), []);
  const fogTwilight = useMemo(() => new THREE.Color("#8B7AB0"), []);
  const fogNight = useMemo(() => new THREE.Color("#1A1836"), []);

  useFrame((state) => {
    const c = choreography.current;
    const t = state.clock.elapsedTime;
    const phase = c.skyPhase;

    if (skyMatRef.current) {
      skyMatRef.current.uniforms.uSkyPhase.value = phase;
    }

    // Keep fog matched smoothly to the vertical horizon
    if (scene.fog instanceof THREE.Fog) {
      if (phase < 1) {
        scene.fog.color.copy(fogMidnight).lerp(fogSunset, THREE.MathUtils.smoothstep(phase, 0, 1));
      } else if (phase < 2) {
        scene.fog.color.copy(fogSunset).lerp(fogTwilight, THREE.MathUtils.smoothstep(phase - 1, 0, 1));
      } else {
        scene.fog.color.copy(fogTwilight).lerp(fogNight, THREE.MathUtils.smoothstep(phase - 2, 0, 1));
      }
    }

    // Twinkling stars visible softly during midnight intro AND magical night stage
    const introStarVis = Math.max(0, 1 - THREE.MathUtils.smoothstep(phase, 0.15, 0.7)) * 0.42;
    const nightStarVis = THREE.MathUtils.smoothstep(phase, 1.75, 2.7) * 0.88;
    const twinkle = 0.85 + 0.15 * Math.sin(t * 1.8);
    if (starMatRef.current) {
      starMatRef.current.opacity = Math.max(introStarVis, nightStarVis) * twinkle;
    }

    // Luminous gentle moon rises during twilight -> night
    const moonVis = THREE.MathUtils.smoothstep(phase, 1.9, 2.85);
    if (moonGroupRef.current) {
      moonGroupRef.current.visible = moonVis > 0.01;
      moonGroupRef.current.position.y = THREE.MathUtils.lerp(4.0, 5.2, moonVis);
    }
    if (moonGlowRef.current) {
      moonGlowRef.current.opacity = moonVis * 0.72;
    }
  });

  return (
    <group>
      <mesh>
        <sphereGeometry args={[48, 32, 32]} />
        <shaderMaterial
          ref={skyMatRef}
          uniforms={skyUniforms}
          vertexShader={SKY_VERTEX_SHADER}
          fragmentShader={SKY_FRAGMENT_SHADER}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      <points geometry={starGeo}>
        <pointsMaterial
          ref={starMatRef}
          color="#fff7fb"
          size={0.18}
          sizeAttenuation
          transparent
          opacity={0.42}
          depthWrite={false}
        />
      </points>

      <group ref={moonGroupRef} position={[3.6, 5.2, -16]} visible={false}>
        <mesh>
          <sphereGeometry args={[1.05, 32, 32]} />
          <meshBasicMaterial color="#fff9ef" />
        </mesh>
        <sprite scale={[7.2, 7.2, 1]}>
          <spriteMaterial ref={moonGlowRef} map={moonGlowTex} transparent opacity={0} depthWrite={false} />
        </sprite>
      </group>
    </group>
  );
}

// ==================== WORD CLOUD ENGINE (MIDNIGHT HNY + SOFT SORRY SWIRL) ====================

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

  varying vec2 vUv;
  varying float vAlpha;
  varying float vTint;

  float easeInOutCubic(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
  }

  void main() {
    vUv = uv;
    vTint = fract(aDelay * 11.7);

    float localForm = clamp((uForm - aDelay * 0.42) / max(0.001, 1.0 - aDelay * 0.42), 0.0, 1.0);
    float formEased = easeInOutCubic(localForm);

    float localDissolve = clamp((uDissolve - aDelay * 0.36) / max(0.001, 1.0 - aDelay * 0.36), 0.0, 1.0);
    float dissolveEased = easeInOutCubic(localDissolve);

    float driftAmp = mix(1.0, 0.02, formEased);
    vec3 drift = vec3(
      sin(uTime * aSpeed * 0.55 + aPhase) * 0.85 + cos(uTime * 0.25 + aPhase * 1.7) * 0.32,
      cos(uTime * aSpeed * 0.48 + aPhase * 1.3) * 0.58,
      sin(uTime * aSpeed * 0.36 + aPhase * 0.8) * 0.45
    ) * driftAmp;

    float arc = sin(formEased * 3.14159265) * 1.15;
    vec3 swirlOffset = vec3(
      sin(aPhase + formEased * 3.0) * arc,
      cos(aPhase * 1.3 + formEased * 2.2) * arc * 0.55,
      sin(aPhase * 2.1) * arc * 0.72
    );

    vec3 pos = mix(aStartPos, aTargetPos, formEased) + drift + swirlOffset;
    pos += aDissolveDir * dissolveEased * (5.6 + aSpeed * 2.4);

    float tilt = (1.0 - formEased) * sin(uTime * aSpeed * 0.8 + aPhase) * 0.36;
    tilt += dissolveEased * aDelay * 0.9;
    float ct = cos(tilt);
    float st = sin(tilt);
    vec2 localQuad = position.xy * aScale * mix(1.55, 0.82, formEased) * (1.0 - 0.18 * dissolveEased);
    vec2 rotated = vec2(localQuad.x * ct - localQuad.y * st, localQuad.x * st + localQuad.y * ct);

    vec4 mvPos = viewMatrix * modelMatrix * vec4(pos, 1.0);
    mvPos.xy += rotated;
    gl_Position = projectionMatrix * mvPos;

    float baseFade = smoothstep(0.0, 1.0, clamp((uAppear - aDelay * 0.55) / 0.45, 0.0, 1.0));
    float dissolveFade = 1.0 - smoothstep(0.22, 0.96, localDissolve);
    vAlpha = baseFade * dissolveFade * mix(0.78, 0.98, formEased);
  }
`;

const HNY_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vTint;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float alpha = tex.a * vAlpha;
    if (alpha < 0.03) discard;
    // Soft pearl-white, blush-pink & gentle champagne shimmer on midnight sky
    vec3 whiteCol = vec3(1.0, 0.97, 0.98);
    vec3 blushCol = vec3(1.0, 0.79, 0.87);
    vec3 peachCol = vec3(1.0, 0.88, 0.80);
    vec3 col = mix(whiteCol, mix(blushCol, peachCol, step(0.55, vTint)), 0.42);
    gl_FragColor = vec4(col, alpha);
  }
`;

const SORRY_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aStartPos;
  attribute vec3 aTargetPos;
  attribute float aScale;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aDelay;

  uniform float uTime;
  uniform float uSwirl;
  uniform float uAbsorb;
  uniform float uPandaOffsetY;
  uniform float uPandaScale;

  varying vec2 vUv;
  varying float vAlpha;

  float easeInOutCubic(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
  }

  void main() {
    vUv = uv;
    float localSwirl = clamp((uSwirl - aDelay * 0.35) / max(0.001, 1.0 - aDelay * 0.35), 0.0, 1.0);
    float sEased = easeInOutCubic(localSwirl);
    float localAbsorb = clamp((uAbsorb - aDelay * 0.35) / max(0.001, 1.0 - aDelay * 0.35), 0.0, 1.0);
    float aEased = smoothstep(0.0, 1.0, localAbsorb);

    vec3 targetScaled = aTargetPos * uPandaScale + vec3(0.0, uPandaOffsetY, 0.0);
    float vortex = sin(sEased * 3.14159265) * 1.15;
    vec3 swirlOff = vec3(
      cos(aPhase + uTime * 0.7) * vortex,
      sin(aPhase * 1.3 + uTime * 0.6) * vortex * 0.6,
      sin(aPhase * 0.9) * vortex * 0.8
    );

    vec3 pos = mix(aStartPos, targetScaled, sEased) + swirlOff;
    vec2 localQuad = position.xy * aScale * mix(1.3, 0.75, sEased) * (1.0 - aEased * 0.85);
    vec4 mvPos = viewMatrix * modelMatrix * vec4(pos, 1.0);
    mvPos.xy += localQuad;
    gl_Position = projectionMatrix * mvPos;

    vAlpha = smoothstep(0.0, 0.3, sEased) * (1.0 - aEased) * 0.68;
  }
`;

const SORRY_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying float vAlpha;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float alpha = tex.a * vAlpha;
    if (alpha < 0.03) discard;
    gl_FragColor = vec4(1.0, 0.88, 0.93, alpha);
  }
`;

function WordCloudEngine({ choreography }: { choreography: React.MutableRefObject<ChoreographyState> }) {
  const hnyMatRef = useRef<THREE.ShaderMaterial>(null);
  const sorryMatRef = useRef<THREE.ShaderMaterial>(null);
  const hnyGlowMatRef = useRef<THREE.SpriteMaterial>(null);
  const { size } = useThree();

  const isCompact = size.width < 768;

  const { hnyGeo, hnyTex, sorryGeo, sorryTex, backlightTex } = useMemo(() => {
    const hCount = ANIMATION_CONFIG.words.hnyDesktopCount;
    const sCount = ANIMATION_CONFIG.words.sorryDesktopCount;

    const hTex = createWordTexture("HAPPY NEW YEAR", { width: 512, height: 100, fontSize: 54, color: "#ffffff" });
    const sTex = createWordTexture("SORRY", { width: 320, height: 108, fontSize: 70, color: "#ffffff" });
    const glowTex = createSoftGlowTexture("rgba(255,214,228,0.68)", "rgba(255,183,197,0.22)");

    const hnyTargets = sampleHappyNewYearTargets(hCount);
    const hRand = mulberry32(101);
    const geoH = new THREE.InstancedBufferGeometry();
    const baseH = new THREE.PlaneGeometry(0.46, 0.095);
    geoH.index = baseH.index;
    geoH.attributes.position = baseH.attributes.position;
    geoH.attributes.uv = baseH.attributes.uv;

    const hStart = new Float32Array(hCount * 3);
    const hDissolve = new Float32Array(hCount * 3);
    const hScale = new Float32Array(hCount);
    const hPhase = new Float32Array(hCount);
    const hSpeed = new Float32Array(hCount);
    const hDelay = new Float32Array(hCount);

    for (let i = 0; i < hCount; i++) {
      hStart[i * 3] = (hRand() - 0.5) * 22;
      hStart[i * 3 + 1] = (hRand() - 0.5) * 13;
      hStart[i * 3 + 2] = (hRand() - 0.5) * 11 - 1.4;
      const ang = hRand() * Math.PI * 2;
      hDissolve[i * 3] = Math.cos(ang);
      hDissolve[i * 3 + 1] = (hRand() - 0.5) * 1.4;
      hDissolve[i * 3 + 2] = Math.sin(ang) * 0.72;
      hScale[i] = ANIMATION_CONFIG.words.hnyMinScale + hRand() * ANIMATION_CONFIG.words.hnyScaleRange;
      hPhase[i] = hRand() * Math.PI * 2;
      hSpeed[i] = 0.55 + hRand() * 1.05;
      hDelay[i] = hRand();
    }

    geoH.setAttribute("aStartPos", new THREE.InstancedBufferAttribute(hStart, 3));
    geoH.setAttribute("aTargetPos", new THREE.InstancedBufferAttribute(hnyTargets.positions, 3));
    geoH.setAttribute("aDissolveDir", new THREE.InstancedBufferAttribute(hDissolve, 3));
    geoH.setAttribute("aScale", new THREE.InstancedBufferAttribute(hScale, 1));
    geoH.setAttribute("aPhase", new THREE.InstancedBufferAttribute(hPhase, 1));
    geoH.setAttribute("aSpeed", new THREE.InstancedBufferAttribute(hSpeed, 1));
    geoH.setAttribute("aDelay", new THREE.InstancedBufferAttribute(hDelay, 1));
    geoH.instanceCount = hCount;

    const pTargets = samplePandaSilhouetteTargets(sCount);
    const sRand = mulberry32(202);
    const geoS = new THREE.InstancedBufferGeometry();
    const baseS = new THREE.PlaneGeometry(0.24, 0.085);
    geoS.index = baseS.index;
    geoS.attributes.position = baseS.attributes.position;
    geoS.attributes.uv = baseS.attributes.uv;

    const sStart = new Float32Array(sCount * 3);
    const sScale = new Float32Array(sCount);
    const sPhase = new Float32Array(sCount);
    const sSpeed = new Float32Array(sCount);
    const sDelay = new Float32Array(sCount);

    for (let i = 0; i < sCount; i++) {
      const r = 4.6 + sRand() * 5.2;
      const th = sRand() * Math.PI * 2;
      const ph = (sRand() - 0.5) * Math.PI * 0.7;
      sStart[i * 3] = Math.cos(th) * Math.cos(ph) * r;
      sStart[i * 3 + 1] = Math.sin(ph) * r * 0.65;
      sStart[i * 3 + 2] = Math.sin(th) * Math.cos(ph) * r * 0.55;
      sScale[i] = ANIMATION_CONFIG.words.sorryMinScale + sRand() * ANIMATION_CONFIG.words.sorryScaleRange;
      sPhase[i] = sRand() * Math.PI * 2;
      sSpeed[i] = 0.5 + sRand() * 0.9;
      sDelay[i] = sRand();
    }

    geoS.setAttribute("aStartPos", new THREE.InstancedBufferAttribute(sStart, 3));
    geoS.setAttribute("aTargetPos", new THREE.InstancedBufferAttribute(pTargets, 3));
    geoS.setAttribute("aScale", new THREE.InstancedBufferAttribute(sScale, 1));
    geoS.setAttribute("aPhase", new THREE.InstancedBufferAttribute(sPhase, 1));
    geoS.setAttribute("aSpeed", new THREE.InstancedBufferAttribute(sSpeed, 1));
    geoS.setAttribute("aDelay", new THREE.InstancedBufferAttribute(sDelay, 1));
    geoS.instanceCount = sCount;

    return { hnyGeo: geoH, hnyTex: hTex, sorryGeo: geoS, sorryTex: sTex, backlightTex: glowTex };
  }, []);

  // Adaptive GPU particle density for mobile smoothness without altering desktop quality
  useEffect(() => {
    hnyGeo.instanceCount = isCompact
      ? ANIMATION_CONFIG.words.hnyMobileCount
      : ANIMATION_CONFIG.words.hnyDesktopCount;
    sorryGeo.instanceCount = isCompact
      ? ANIMATION_CONFIG.words.sorryMobileCount
      : ANIMATION_CONFIG.words.sorryDesktopCount;
  }, [isCompact, hnyGeo, sorryGeo]);

  useEffect(() => {
    return () => {
      hnyGeo.dispose();
      hnyTex.dispose();
      sorryGeo.dispose();
      sorryTex.dispose();
      backlightTex.dispose();
    };
  }, [hnyGeo, hnyTex, sorryGeo, sorryTex, backlightTex]);

  useFrame((state) => {
    const c = choreography.current;
    const t = state.clock.elapsedTime;
    if (hnyMatRef.current) {
      hnyMatRef.current.uniforms.uTime.value = t;
      hnyMatRef.current.uniforms.uAppear.value = c.hnyAppear;
      hnyMatRef.current.uniforms.uForm.value = c.hnyForm;
      hnyMatRef.current.uniforms.uDissolve.value = c.hnyDissolve;
    }
    if (hnyGlowMatRef.current) {
      hnyGlowMatRef.current.opacity = c.hnyGlow * (1 - c.hnyDissolve) * 0.65;
    }
    if (sorryMatRef.current) {
      sorryMatRef.current.uniforms.uTime.value = t;
      sorryMatRef.current.uniforms.uSwirl.value = c.sorrySwirl;
      sorryMatRef.current.uniforms.uAbsorb.value = c.sorryAbsorb;
      sorryMatRef.current.uniforms.uPandaOffsetY.value = c.pandaOffsetY;
      sorryMatRef.current.uniforms.uPandaScale.value = c.pandaScale;
    }
  });

  const hnyUniforms = useMemo(
    () => ({ uMap: { value: hnyTex }, uTime: { value: 0 }, uAppear: { value: 0 }, uForm: { value: 0 }, uDissolve: { value: 0 } }),
    [hnyTex]
  );
  const sorryUniforms = useMemo(
    () => ({ uMap: { value: sorryTex }, uTime: { value: 0 }, uSwirl: { value: 0 }, uAbsorb: { value: 0 }, uPandaOffsetY: { value: 0 }, uPandaScale: { value: 1 } }),
    [sorryTex]
  );

  return (
    <group>
      {/* Cinematic soft backlight behind formed HAPPY NEW YEAR typography */}
      <sprite position={[0, 0.2, -1.2]} scale={[13.5, 6.2, 1]}>
        <spriteMaterial ref={hnyGlowMatRef} map={backlightTex} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>

      <mesh geometry={hnyGeo} frustumCulled={false}>
        <shaderMaterial ref={hnyMatRef} uniforms={hnyUniforms} vertexShader={HNY_VERTEX_SHADER} fragmentShader={HNY_FRAGMENT_SHADER} transparent depthWrite={false} />
      </mesh>
      <mesh geometry={sorryGeo} frustumCulled={false}>
        <shaderMaterial ref={sorryMatRef} uniforms={sorryUniforms} vertexShader={SORRY_VERTEX_SHADER} fragmentShader={SORRY_FRAGMENT_SHADER} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

// ==================== JAPANESE SAKURA GARDEN (TREES, PATHWAY, FLOWER BEDS, PETALS) ====================

function SakuraGarden({ choreography }: { choreography: React.MutableRefObject<ChoreographyState> }) {
  const groupRef = useRef<THREE.Group>(null);
  const blossomRef = useRef<THREE.InstancedMesh>(null);
  const bedRef = useRef<THREE.InstancedMesh>(null);
  const petalRef = useRef<THREE.InstancedMesh>(null);
  const lanternLightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const groundMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const pathMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const { size } = useThree();
  const isCompact = size.width < 768;
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const garden = useMemo(() => {
    const rand = mulberry32(9191);

    // 1. Gently undulating mossy garden terrain with valley carved along the winding path
    const groundGeo = new THREE.PlaneGeometry(52, 54, 72, 72);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const pathX = Math.sin(z * 0.16) * 1.15;
      const dist = Math.abs(x - pathX);
      const mound = Math.max(0, dist - 1.25) * 0.17 + Math.sin(x * 0.34) * Math.cos(z * 0.28) * 0.22;
      pos.setY(i, -1.08 + mound * Math.min(1, dist * 0.42));
    }
    groundGeo.computeVertexNormals();

    // 2. Winding stone pathway guiding the eye into the distant horizon
    const pathCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.4, -1.04, 10.5),
      new THREE.Vector3(-0.35, -1.04, 6.2),
      new THREE.Vector3(0.18, -1.04, 2.0),
      new THREE.Vector3(-0.32, -1.04, -2.5),
      new THREE.Vector3(-0.98, -1.04, -7.2),
      new THREE.Vector3(-0.22, -1.04, -12.5),
      new THREE.Vector3(0.65, -1.04, -19.5),
    ]);
    const pathGeo = new THREE.TubeGeometry(pathCurve, 96, 0.88, 10, false);
    pathGeo.scale(1, 0.06, 1);

    const stones: Array<{ pos: [number, number, number]; rotY: number; scale: [number, number, number] }> = [];
    for (let i = 0; i < 30; i++) {
      const pt = pathCurve.getPoint(i / 29);
      stones.push({
        pos: [pt.x + (rand() - 0.5) * 0.42, -1.015, pt.z + (rand() - 0.5) * 0.2],
        rotY: rand() * Math.PI,
        scale: [0.36 + rand() * 0.22, 0.048, 0.28 + rand() * 0.16],
      });
    }

    // 3. Unique, irregular sculptural cherry blossom trees arching across the pathway
    const treeSpecs = [
      { base: [-3.35, -1.05, 2.2], lean: [1.55, 3.1, -0.3], s: 1.02, seed: 11 },
      { base: [3.45, -1.05, 1.4], lean: [-1.62, 3.3, -0.2], s: 1.08, seed: 22 },
      { base: [-3.7, -1.03, -2.6], lean: [1.75, 3.6, 0.65], s: 1.18, seed: 33 },
      { base: [3.55, -1.03, -3.2], lean: [-1.65, 3.5, 0.45], s: 1.14, seed: 44 },
      { base: [-4.6, -1.02, -7.2], lean: [1.9, 3.9, 0.85], s: 1.24, seed: 55 },
      { base: [4.4, -1.02, -7.8], lean: [-1.85, 4.0, 0.72], s: 1.2, seed: 66 },
      { base: [-3.1, -1.02, -12.8], lean: [1.45, 3.7, 0.4], s: 1.1, seed: 77 },
      { base: [3.5, -1.02, -13.6], lean: [-1.55, 3.8, 0.5], s: 1.12, seed: 88 },
    ];

    const trunkGeos: THREE.BufferGeometry[] = [];
    const canopyCenters: Array<{ pos: THREE.Vector3; rx: number; ry: number; rz: number }> = [];

    for (const spec of treeSpecs) {
      const tr = mulberry32(spec.seed);
      const b = new THREE.Vector3(...spec.base);
      const mid = b.clone().add(new THREE.Vector3(spec.lean[0] * (0.28 + tr() * 0.14), spec.lean[1] * 0.48, spec.lean[2] * 0.3));
      const top = b.clone().add(new THREE.Vector3(spec.lean[0], spec.lean[1], spec.lean[2]));
      trunkGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([b, mid, top]), 14, 0.22 * spec.s, 8, false));

      // Three asymmetrical arching branches per tree for organic silhouette
      const br1 = top.clone().add(new THREE.Vector3(spec.lean[0] * (0.55 + tr() * 0.25), 0.32 + tr() * 0.38, 0.65));
      const br2 = mid.clone().add(new THREE.Vector3(-spec.lean[0] * 0.45, 1.15 + tr() * 0.35, -0.55));
      const br3 = top.clone().add(new THREE.Vector3(spec.lean[0] * 0.15, 0.85 + tr() * 0.25, -0.85));
      trunkGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([mid, top, br1]), 10, 0.105 * spec.s, 6, false));
      trunkGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([mid, br2]), 8, 0.088 * spec.s, 6, false));
      trunkGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([top, br3]), 8, 0.082 * spec.s, 6, false));

      canopyCenters.push({ pos: top, rx: 1.75 * spec.s, ry: 0.92 * spec.s, rz: 1.48 * spec.s });
      canopyCenters.push({ pos: br1, rx: 1.45 * spec.s, ry: 0.78 * spec.s, rz: 1.25 * spec.s });
      canopyCenters.push({ pos: br2, rx: 1.25 * spec.s, ry: 0.72 * spec.s, rz: 1.15 * spec.s });
      canopyCenters.push({ pos: br3, rx: 1.32 * spec.s, ry: 0.75 * spec.s, rz: 1.22 * spec.s });
    }

    // 4. Dense pink Sakura blossom clusters across all canopies
    const bCount = ANIMATION_CONFIG.sakura.blossomDesktopCount;
    const blossomGeo = new THREE.DodecahedronGeometry(0.145, 1);
    const blossomPalette = [
      new THREE.Color("#FFB7C5"),
      new THREE.Color("#FFC0CB"),
      new THREE.Color("#FFE4EC"),
      new THREE.Color("#FF9CC2"),
      new THREE.Color("#FF69B4").lerp(new THREE.Color("#FFE4EC"), 0.45),
    ];
    const blossoms = Array.from({ length: bCount }, (_, i) => {
      const c = canopyCenters[i % canopyCenters.length];
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      const r = Math.pow(rand(), 0.46);
      return {
        pos: new THREE.Vector3(
          c.pos.x + r * c.rx * Math.sin(ph) * Math.cos(th),
          c.pos.y + r * c.ry * Math.cos(ph),
          c.pos.z + r * c.rz * Math.sin(ph) * Math.sin(th)
        ),
        scale: 0.65 + rand() * 0.95,
        rot: new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI),
        color: blossomPalette[Math.floor(rand() * blossomPalette.length)],
      };
    });

    // 5. Dense flower beds alongside both edges of the winding pathway
    const fCount = ANIMATION_CONFIG.sakura.flowerBedCount;
    const bedGeo = new THREE.DodecahedronGeometry(0.088, 0);
    const bedPalette = [
      new THREE.Color("#FFB7C5"),
      new THREE.Color("#FFE4EC"),
      new THREE.Color("#FF69B4").lerp(new THREE.Color("#ffffff"), 0.35),
      new THREE.Color("#DCC6F2"),
    ];
    const beds = Array.from({ length: fCount }, () => {
      const t = rand();
      const pt = pathCurve.getPoint(t);
      const side = rand() > 0.5 ? 1 : -1;
      const offset = 0.98 + Math.pow(rand(), 0.7) * 1.95;
      return {
        pos: new THREE.Vector3(pt.x + side * offset, -1.0 + rand() * 0.14, pt.z + (rand() - 0.5) * 0.5),
        scale: 0.75 + rand() * 1.15,
        rot: new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI),
        color: bedPalette[Math.floor(rand() * bedPalette.length)],
      };
    });

    // 6. Small, delicate notched Sakura petals falling gently across foreground/mid/back depth
    const petalGeo = createSakuraPetalGeometry();
    const petals = Array.from({ length: ANIMATION_CONFIG.sakura.petalCount }, () => ({
      x: (rand() - 0.5) * 10.5,
      y: rand() * 6.0 - 0.6,
      z: (rand() - 0.5) * 11.5 - 0.8,
      speedY: ANIMATION_CONFIG.sakura.petalBaseSpeedY + rand() * ANIMATION_CONFIG.sakura.petalSpeedRangeY,
      swayAmp: ANIMATION_CONFIG.sakura.petalSwayAmp + rand() * 0.35,
      swayFreq: 0.45 + rand() * 0.65,
      phase: rand() * Math.PI * 2,
      rotSpeed: 0.45 + rand() * 0.9,
      scale: 0.72 + rand() * 0.55,
    }));

    return { groundGeo, pathGeo, stones, trunkGeos, blossomGeo, blossoms, bedGeo, beds, petalGeo, petals };
  }, []);

  useEffect(() => {
    const bMesh = blossomRef.current;
    if (bMesh) {
      garden.blossoms.forEach((b, i) => {
        dummy.position.copy(b.pos);
        dummy.rotation.copy(b.rot);
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        bMesh.setMatrixAt(i, dummy.matrix);
        bMesh.setColorAt(i, b.color);
      });
      bMesh.instanceMatrix.needsUpdate = true;
      if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
    }

    const fMesh = bedRef.current;
    if (fMesh) {
      garden.beds.forEach((f, i) => {
        dummy.position.copy(f.pos);
        dummy.rotation.copy(f.rot);
        dummy.scale.setScalar(f.scale);
        dummy.updateMatrix();
        fMesh.setMatrixAt(i, dummy.matrix);
        fMesh.setColorAt(i, f.color);
      });
      fMesh.instanceMatrix.needsUpdate = true;
      if (fMesh.instanceColor) fMesh.instanceColor.needsUpdate = true;
    }
  }, [garden, dummy]);

  useEffect(() => {
    if (blossomRef.current) {
      blossomRef.current.count = isCompact
        ? ANIMATION_CONFIG.sakura.blossomMobileCount
        : ANIMATION_CONFIG.sakura.blossomDesktopCount;
    }
  }, [isCompact]);

  useEffect(() => {
    return () => {
      garden.groundGeo.dispose();
      garden.pathGeo.dispose();
      garden.trunkGeos.forEach((g) => g.dispose());
      garden.blossomGeo.dispose();
      garden.bedGeo.dispose();
      garden.petalGeo.dispose();
    };
  }, [garden]);

  const groundSunset = useMemo(() => new THREE.Color("#6b635e"), []);
  const groundNight = useMemo(() => new THREE.Color("#2b2944"), []);
  const pathSunset = useMemo(() => new THREE.Color("#e8d3c9"), []);
  const pathNight = useMemo(() => new THREE.Color("#8d8aa8"), []);

  useFrame((state) => {
    const c = choreography.current;
    const t = state.clock.elapsedTime;
    const visible = c.gardenReveal > 0.01;

    if (groupRef.current) {
      groupRef.current.visible = visible;
      groupRef.current.position.y = THREE.MathUtils.lerp(-2.4, 0, THREE.MathUtils.smoothstep(c.gardenReveal, 0, 1));
    }

    // Naturally shift ground & pathway reflections from warm sunset to cool moonlight
    const nightLerp = THREE.MathUtils.smoothstep(c.skyPhase, 1.0, 2.8);
    if (groundMatRef.current) groundMatRef.current.color.copy(groundSunset).lerp(groundNight, nightLerp);
    if (pathMatRef.current) {
      pathMatRef.current.color.copy(pathSunset).lerp(pathNight, nightLerp);
      pathMatRef.current.roughness = THREE.MathUtils.lerp(0.84, 0.42, nightLerp); // soft moonlight sheen
    }

    // Warm stone lantern glow turns on gracefully in twilight -> night
    const lanternGlow = THREE.MathUtils.smoothstep(c.skyPhase, 1.35, 2.4);
    lanternLightRefs.current.forEach((l, idx) => {
      if (l) l.intensity = lanternGlow * (1.75 + Math.sin(t * 2.2 + idx * 1.3) * 0.16);
    });

    // Only a few tiny Sakura petals drifting gently
    const pMesh = petalRef.current;
    if (pMesh) {
      pMesh.visible = c.petalsOpacity > 0.01;
      (pMesh.material as THREE.MeshBasicMaterial).opacity = c.petalsOpacity * 0.85;
      if (pMesh.visible) {
        garden.petals.forEach((p, i) => {
          const y = ((p.y - t * p.speedY + 6.0) % 6.2) - 1.0;
          const x = p.x + Math.sin(t * p.swayFreq + p.phase) * p.swayAmp;
          const z = p.z + Math.cos(t * p.swayFreq * 0.72 + p.phase) * 0.32;
          dummy.position.set(x, y, z);
          dummy.rotation.set(t * p.rotSpeed + p.phase, t * p.rotSpeed * 0.7, Math.sin(t + p.phase) * 0.85);
          dummy.scale.setScalar(p.scale);
          dummy.updateMatrix();
          pMesh.setMatrixAt(i, dummy.matrix);
        });
        pMesh.instanceMatrix.needsUpdate = true;
      }
    }
  });

  const lanterns: Array<[number, number, number]> = [
    [-1.72, -1.04, 0.8],
    [1.68, -1.04, -4.4],
    [-2.05, -1.04, -9.8],
  ];

  return (
    <group ref={groupRef} visible={false}>
      <mesh geometry={garden.groundGeo} receiveShadow>
        <meshStandardMaterial ref={groundMatRef} color="#6b635e" roughness={0.95} />
      </mesh>

      <mesh geometry={garden.pathGeo} receiveShadow>
        <meshStandardMaterial ref={pathMatRef} color="#e8d3c9" roughness={0.78} metalness={0.08} />
      </mesh>

      {garden.stones.map((s, i) => (
        <mesh key={`st-${i}`} position={s.pos} rotation={[0, s.rotY, 0]} scale={s.scale} receiveShadow>
          <cylinderGeometry args={[1, 1.08, 1, 10]} />
          <meshStandardMaterial color="#b9b0b5" roughness={0.72} metalness={0.06} />
        </mesh>
      ))}

      {garden.trunkGeos.map((geo, i) => (
        <mesh key={`trk-${i}`} geometry={geo} castShadow receiveShadow>
          <meshStandardMaterial color="#3a272a" roughness={0.92} />
        </mesh>
      ))}

      <instancedMesh ref={blossomRef} args={[garden.blossomGeo, undefined, ANIMATION_CONFIG.sakura.blossomDesktopCount]} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.72} metalness={0.02} />
      </instancedMesh>

      <instancedMesh ref={bedRef} args={[garden.bedGeo, undefined, ANIMATION_CONFIG.sakura.flowerBedCount]} receiveShadow>
        <meshStandardMaterial roughness={0.82} />
      </instancedMesh>

      {lanterns.map((pos, idx) => (
        <group key={`lan-${idx}`} position={pos}>
          <mesh position={[0, 0.16, 0]} castShadow>
            <cylinderGeometry args={[0.17, 0.23, 0.32, 6]} />
            <meshStandardMaterial color="#969099" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.46, 0]} castShadow>
            <cylinderGeometry args={[0.095, 0.115, 0.34, 6]} />
            <meshStandardMaterial color="#969099" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.72, 0]}>
            <boxGeometry args={[0.22, 0.22, 0.22]} />
            <meshStandardMaterial color="#fff0cf" emissive="#ffc478" emissiveIntensity={1.55} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.94, 0]} castShadow>
            <coneGeometry args={[0.31, 0.19, 6]} />
            <meshStandardMaterial color="#837d88" roughness={0.9} />
          </mesh>
          <pointLight
            ref={(el) => { lanternLightRefs.current[idx] = el; }}
            position={[0, 0.74, 0.12]}
            color="#ffd199"
            intensity={0}
            distance={6.2}
            decay={2}
          />
        </group>
      ))}

      <instancedMesh ref={petalRef} args={[garden.petalGeo, undefined, ANIMATION_CONFIG.sakura.petalCount]} frustumCulled={false}>
        <meshBasicMaterial color="#ffd0e1" side={THREE.DoubleSide} transparent opacity={0} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}

// ==================== SUBTLE FLOATING HEARTS (NIGHT STAGE) ====================

function FloatingHearts({ choreography }: { choreography: React.MutableRefObject<ChoreographyState> }) {
  const spriteRefs = useRef<Array<THREE.Sprite | null>>([]);
  const { pinkTex, whiteTex, hearts } = useMemo(() => {
    const rand = mulberry32(6060);
    const pTex = createHeartOutlineTexture(false);
    const wTex = createHeartOutlineTexture(true);
    const arr = Array.from({ length: ANIMATION_CONFIG.sakura.heartCount }, (_, i) => ({
      x: (rand() - 0.5) * 8.4,
      yBase: -1.2 + rand() * 4.5,
      z: -1.2 - rand() * 5.2,
      speed: 0.18 + rand() * 0.22,
      swayAmp: 0.22 + rand() * 0.28,
      phase: rand() * Math.PI * 2,
      scale: 0.22 + rand() * 0.2,
      isWhite: i % 4 === 0,
    }));
    return { pinkTex: pTex, whiteTex: wTex, hearts: arr };
  }, []);

  useEffect(() => {
    return () => {
      pinkTex.dispose();
      whiteTex.dispose();
    };
  }, [pinkTex, whiteTex]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const baseOp = choreography.current.heartsOpacity;
    spriteRefs.current.forEach((sp, i) => {
      if (!sp) return;
      if (baseOp <= 0.01) {
        sp.visible = false;
        return;
      }
      sp.visible = true;
      const h = hearts[i];
      const cycle = ((h.yBase + t * h.speed + 1.4) % 5.4) - 1.4;
      const edgeFade = Math.sin(THREE.MathUtils.clamp((cycle + 1.4) / 5.4, 0, 1) * Math.PI);
      sp.position.set(h.x + Math.sin(t * 0.7 + h.phase) * h.swayAmp, cycle, h.z);
      (sp.material as THREE.SpriteMaterial).opacity = baseOp * edgeFade * 0.76;
    });
  });

  return (
    <group>
      {hearts.map((h, i) => (
        <sprite
          key={`hrt-${i}`}
          ref={(el) => { spriteRefs.current[i] = el; }}
          scale={[h.scale, h.scale, 1]}
          visible={false}
        >
          <spriteMaterial
            map={h.isWhite ? whiteTex : pinkTex}
            transparent
            opacity={0}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>
      ))}
    </group>
  );
}

// ==================== ADORABLE BLACK-AND-WHITE PANDA + PHYSICAL SORRY BOARD ====================

function CuteGiantPanda({
  choreography,
  happyPulseRef,
  isFinale,
}: {
  choreography: React.MutableRefObject<ChoreographyState>;
  happyPulseRef: React.MutableRefObject<number>;
  isFinale: boolean;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const boardPivotRef = useRef<THREE.Group>(null);
  const armLRef = useRef<THREE.Mesh>(null);
  const armRRef = useRef<THREE.Mesh>(null);
  const eyeLidUpperL = useRef<THREE.Mesh>(null);
  const eyeLidUpperR = useRef<THREE.Mesh>(null);
  const eyeLidLowerL = useRef<THREE.Mesh>(null);
  const eyeLidLowerR = useRef<THREE.Mesh>(null);
  const blushLRef = useRef<THREE.Mesh>(null);
  const blushRRef = useRef<THREE.Mesh>(null);
  const tearLRef = useRef<THREE.Mesh>(null);
  const tearRRef = useRef<THREE.Mesh>(null);
  const mouthRef = useRef<THREE.Mesh>(null);
  const boardFrontMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const blinkState = useRef({ nextBlink: 2.3, timer: 0, closing: false, value: 0, doubleBlink: false });
  const lookSmooth = useRef({ x: 0, y: 0 });
  const { pointer } = useThree();

  const assets = useMemo(() => {
    const whiteFur = createFurPBRTextures("#f9f6f8", "#ffffff", "#e2dae0", 121, { repeatX: 2.4, repeatY: 2.4 });
    const blackFur = createFurPBRTextures("#1d1c22", "#35333d", "#0e0d12", 242, { repeatX: 2.2, repeatY: 2.2 });
    const furShellAlpha = createFurShellAlphaTexture(717);
    const eyeIris = createEyeIrisTexture();
    const sorryBoardTex = createSorryBoardTexture("SORRY");
    const thankYouBoardTex = createSorryBoardTexture("THANK YOU");
    const boardGeo = createRoundedBoardGeometry(1.22, 0.61, 0.085, 0.048);
    return { whiteFur, blackFur, furShellAlpha, eyeIris, sorryBoardTex, thankYouBoardTex, boardGeo };
  }, []);

  useEffect(() => {
    return () => {
      assets.whiteFur.dispose();
      assets.blackFur.dispose();
      assets.furShellAlpha.dispose();
      assets.eyeIris.dispose();
      assets.sorryBoardTex.dispose();
      assets.thankYouBoardTex.dispose();
      assets.boardGeo.dispose();
    };
  }, [assets]);

  useEffect(() => {
    if (boardFrontMatRef.current) {
      boardFrontMatRef.current.map = isFinale ? assets.thankYouBoardTex : assets.sorryBoardTex;
      boardFrontMatRef.current.needsUpdate = true;
    }
  }, [isFinale, assets]);

  // Ref lists for smooth reveal fade-in
  const matRefs = useRef<Array<THREE.Material | null>>([]);
  matRefs.current = [];
  const regMat = (shellOp?: number, alwaysTrans = false) => (m: THREE.Material | null) => {
    if (m) {
      if (shellOp !== undefined) m.userData.shellOpacity = shellOp;
      if (alwaysTrans) m.userData.alwaysTransparent = true;
      matRefs.current.push(m);
    }
  };

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const c = choreography.current;
    const pCfg = ANIMATION_CONFIG.panda;

    const reveal = partReveal(c.pandaReveal, 0.0, 0.85);
    if (rootRef.current) {
      rootRef.current.visible = reveal > 0.005;
      rootRef.current.position.y = c.pandaOffsetY + THREE.MathUtils.lerp(-0.35, 0.0, reveal);
      rootRef.current.scale.setScalar(c.pandaScale * THREE.MathUtils.lerp(0.88, 1.0, reveal));
    }

    for (let i = 0; i < matRefs.current.length; i++) {
      const m = matRefs.current[i];
      if (!m) continue;
      const base = m.userData.shellOpacity ?? 1;
      const op = base * reveal;
      const wantTrans = op < 0.999 || Boolean(m.userData.alwaysTransparent);
      m.opacity = op;
      if (m.transparent !== wantTrans) {
        m.transparent = wantTrans;
        m.needsUpdate = true;
      }
      m.visible = op > 0.01;
      m.depthWrite = m.userData.alwaysTransparent ? false : op > 0.52;
    }

    if (reveal <= 0.01) return;

    if (happyPulseRef.current > 0) happyPulseRef.current = Math.max(0, happyPulseRef.current - dt * 1.1);
    const joy = Math.max(c.pandaMood, happyPulseRef.current);

    lookSmooth.current.x = THREE.MathUtils.lerp(lookSmooth.current.x, pointer.x, dt * pCfg.gazeFollowSpeed);
    lookSmooth.current.y = THREE.MathUtils.lerp(lookSmooth.current.y, pointer.y, dt * pCfg.gazeFollowSpeed);

    // Natural gentle breathing & adorable shy body sway
    const breathe = Math.sin(t * pCfg.breathingSpeed) * 0.5 + 0.5;
    if (bodyRef.current) {
      bodyRef.current.scale.set(
        1 + breathe * (pCfg.breathingIntensity * 0.85),
        1 + breathe * pCfg.breathingIntensity,
        1 + breathe * (pCfg.breathingIntensity * 1.1)
      );
      bodyRef.current.position.y = -0.22 + breathe * 0.018 + happyPulseRef.current * 0.06;
      bodyRef.current.rotation.z = Math.sin(t * 0.9) * pCfg.swayAmp;
    }

    // Sweet shy apologetic head tilt + cursor gaze tracking
    if (headRef.current) {
      const tiltZ = THREE.MathUtils.lerp(pCfg.sadHeadTiltZ, pCfg.happyHeadTiltZ, joy);
      const pitchX = THREE.MathUtils.lerp(pCfg.sadHeadPitchX, pCfg.happyHeadPitchX, joy);
      headRef.current.rotation.z = tiltZ + Math.sin(t * 0.82) * 0.032 - lookSmooth.current.x * 0.035;
      headRef.current.rotation.y = lookSmooth.current.x * 0.19 + Math.sin(t * 0.5) * 0.025;
      headRef.current.rotation.x = pitchX - lookSmooth.current.y * 0.12 + (breathe - 0.5) * 0.025;
      headRef.current.position.y = 0.86 + breathe * 0.022 + happyPulseRef.current * 0.045;
    }

    // Raise the physical blush-pink SORRY board cleanly (arms move locked to the board!)
    const raise = THREE.MathUtils.smoothstep(c.boardRaise, 0, 1);
    const boardY = THREE.MathUtils.lerp(-0.46, -0.10, raise) + breathe * 0.016 + happyPulseRef.current * 0.04;
    if (boardPivotRef.current) {
      boardPivotRef.current.position.y = boardY;
      boardPivotRef.current.rotation.x = THREE.MathUtils.lerp(0.28, -0.04, raise);
      boardPivotRef.current.rotation.z = Math.sin(t * 0.95) * 0.018;
    }

    // Upper arms stretch smoothly from shoulder (x=±0.54, y=0.22, z=0.06) to wrists gripping board edges (x=±0.64, y=boardY, z=0.70)
    const updateArm = (mesh: THREE.Mesh | null, side: number) => {
      if (!mesh) return;
      const start = new THREE.Vector3(side * 0.53, 0.18 + breathe * 0.01, 0.06);
      const end = new THREE.Vector3(side * 0.635, boardY + 0.01, 0.67);
      const mid = start.clone().lerp(end, 0.5);
      mesh.position.copy(mid);
      const dir = end.clone().sub(start).normalize();
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      mesh.scale.set(1, start.distanceTo(end) / 0.62, 1);
    };
    updateArm(armLRef.current, -1);
    updateArm(armRRef.current, 1);

    // Natural blinking + occasional double blink
    const bs = blinkState.current;
    bs.timer += dt;
    if (!bs.closing && bs.timer >= bs.nextBlink) {
      bs.closing = true;
      bs.timer = 0;
      if (Math.random() < 0.32) void audioManager.playSfx("panda_blink");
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

    const blinkAng = bs.value * 1.15;
    const shyDrop = THREE.MathUtils.lerp(0.28, 0.0, joy);
    if (eyeLidUpperL.current && eyeLidUpperR.current) {
      eyeLidUpperL.current.rotation.x = -0.62 + shyDrop + blinkAng;
      eyeLidUpperL.current.rotation.z = THREE.MathUtils.lerp(-0.2, 0.0, joy);
      eyeLidUpperR.current.rotation.x = -0.62 + shyDrop + blinkAng;
      eyeLidUpperR.current.rotation.z = THREE.MathUtils.lerp(0.2, 0.0, joy);
    }
    if (eyeLidLowerL.current && eyeLidLowerR.current) {
      eyeLidLowerL.current.rotation.x = 0.72 - bs.value * 0.45 - joy * 0.2;
      eyeLidLowerR.current.rotation.x = 0.72 - bs.value * 0.45 - joy * 0.2;
    }

    // Flip shy pout gently into sweet smile on YES / finale
    if (mouthRef.current) {
      mouthRef.current.rotation.z = THREE.MathUtils.lerp(0.32, Math.PI + 0.32, joy);
      mouthRef.current.position.y = THREE.MathUtils.lerp(-0.22, -0.19, joy);
    }

    // Soft blush glow on panda cheeks
    const blushOp = THREE.MathUtils.lerp(0.26, 0.56, joy) * reveal;
    if (blushLRef.current && blushRRef.current) {
      (blushLRef.current.material as THREE.MeshBasicMaterial).opacity = blushOp;
      (blushRRef.current.material as THREE.MeshBasicMaterial).opacity = blushOp;
    }

    // Very subtle glistening lower-eye rim when apologetic
    const tearOp = THREE.MathUtils.lerp(0.62, 0.0, joy) * reveal;
    if (tearLRef.current && tearRRef.current) {
      (tearLRef.current.material as THREE.MeshPhysicalMaterial).opacity = tearOp;
      (tearRRef.current.material as THREE.MeshPhysicalMaterial).opacity = tearOp * 0.85;
      tearLRef.current.visible = tearOp > 0.02;
      tearRRef.current.visible = tearOp > 0.02;
    }
  });

  const shells = [1.022, 1.044, 1.066];

  return (
    <group
      ref={rootRef}
      position={[0, 0, 0]}
      visible={false}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (choreography.current.pandaReveal > 0.7) void audioManager.playSfx("cursor_hover");
      }}
    >
      {/* ============ PLUMP TORSO (SNOW-WHITE + VELVETY BLACK SHOULDER CAPE) ============ */}
      <group ref={bodyRef} position={[0, -0.22, -0.05]}>
        <mesh castShadow receiveShadow scale={[1.06, 1.12, 0.94]}>
          <sphereGeometry args={[0.62, 48, 48]} />
          <meshStandardMaterial ref={regMat()} map={assets.whiteFur.map} bumpMap={assets.whiteFur.bumpMap} bumpScale={0.028} roughnessMap={assets.whiteFur.roughnessMap} roughness={0.88} />
        </mesh>
        {shells.map((s, i) => (
          <mesh key={`ws-${i}`} scale={[1.06 * s, 1.12 * s, 0.94 * s]}>
            <sphereGeometry args={[0.62, 32, 32]} />
            <meshStandardMaterial ref={regMat(0.3 - i * 0.08, true)} map={assets.whiteFur.map} alphaMap={assets.furShellAlpha} alphaTest={0.22 - i * 0.03} roughness={0.95} transparent depthWrite={false} />
          </mesh>
        ))}

        {/* Iconic black panda shoulder band / chest cape */}
        <mesh position={[0, 0.36, -0.04]} scale={[1.1, 0.44, 0.92]} castShadow>
          <sphereGeometry args={[0.58, 36, 36]} />
          <meshStandardMaterial ref={regMat()} map={assets.blackFur.map} bumpMap={assets.blackFur.bumpMap} bumpScale={0.026} roughness={0.9} />
        </mesh>
      </group>

      {/* ============ ADORABLE ROUND PANDA HEAD ============ */}
      <group ref={headRef} position={[0, 0.86, 0.12]}>
        <mesh scale={[1.12, 0.96, 1.0]} castShadow receiveShadow>
          <sphereGeometry args={[0.60, 56, 56]} />
          <meshStandardMaterial ref={regMat()} map={assets.whiteFur.map} bumpMap={assets.whiteFur.bumpMap} bumpScale={0.026} roughnessMap={assets.whiteFur.roughnessMap} roughness={0.86} />
        </mesh>
        {shells.map((s, i) => (
          <mesh key={`hs-${i}`} scale={[1.12 * s, 0.96 * s, s]}>
            <sphereGeometry args={[0.60, 36, 36]} />
            <meshStandardMaterial ref={regMat(0.3 - i * 0.08, true)} map={assets.whiteFur.map} alphaMap={assets.furShellAlpha} alphaTest={0.22 - i * 0.03} roughness={0.95} transparent depthWrite={false} />
          </mesh>
        ))}

        {/* Round velvety black ears */}
        {[-1, 1].map((side) => (
          <group key={`ear-${side}`} position={[side * 0.49, 0.46, -0.02]}>
            <mesh castShadow scale={[1.0, 1.0, 0.78]}>
              <sphereGeometry args={[0.205, 32, 32]} />
              <meshStandardMaterial ref={regMat()} map={assets.blackFur.map} bumpMap={assets.blackFur.bumpMap} bumpScale={0.024} roughness={0.92} />
            </mesh>
            <mesh scale={[1.08, 1.08, 0.85]}>
              <sphereGeometry args={[0.205, 22, 22]} />
              <meshStandardMaterial ref={regMat(0.26, true)} map={assets.blackFur.map} alphaMap={assets.furShellAlpha} alphaTest={0.2} roughness={0.95} transparent depthWrite={false} />
            </mesh>
          </group>
        ))}

        {/* Iconic tilted black eye patches + soulful glossy eyes */}
        {[-1, 1].map((side) => (
          <group key={`eye-${side}`}>
            <mesh position={[side * 0.23, 0.03, 0.495]} rotation={[0.08, side * 0.28, side * -0.34]} scale={[1.22, 0.92, 0.45]}>
              <sphereGeometry args={[0.16, 28, 28]} />
              <meshStandardMaterial ref={regMat()} map={assets.blackFur.map} roughness={0.9} />
            </mesh>

            <group position={[side * 0.225, 0.055, 0.548]} rotation={[0, side * 0.14, 0]}>
              <mesh>
                <sphereGeometry args={[0.104, 32, 32]} />
                <meshPhysicalMaterial ref={regMat()} map={assets.eyeIris} roughness={0.04} clearcoat={1.0} clearcoatRoughness={0.02} reflectivity={1.0} />
              </mesh>
              {/* Luminous moonlight catchlights */}
              <mesh position={[0.025, 0.038, 0.095]}>
                <sphereGeometry args={[0.025, 12, 12]} />
                <meshBasicMaterial ref={regMat()} color="#ffffff" />
              </mesh>
              <mesh position={[-0.028, -0.025, 0.097]}>
                <sphereGeometry args={[0.012, 10, 10]} />
                <meshBasicMaterial ref={regMat()} color="#ffe9f1" />
              </mesh>
              <mesh ref={side < 0 ? eyeLidUpperL : eyeLidUpperR} scale={[1.07, 1.07, 1.07]} rotation={[-0.34, 0, 0]}>
                <sphereGeometry args={[0.107, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
                <meshStandardMaterial ref={regMat()} color="#1c1b22" roughness={0.9} />
              </mesh>
              <mesh ref={side < 0 ? eyeLidLowerL : eyeLidLowerR} scale={[1.05, 1.05, 1.05]} rotation={[0.72, 0, 0]}>
                <sphereGeometry args={[0.106, 22, 14, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44]} />
                <meshStandardMaterial ref={regMat()} color="#17161c" roughness={0.9} />
              </mesh>
              <mesh ref={side < 0 ? tearLRef : tearRRef} position={[side * 0.036, -0.076, 0.082]} scale={[1.2, 0.7, 0.7]}>
                <sphereGeometry args={[0.021, 12, 12]} />
                <meshPhysicalMaterial color="#e6f5ff" roughness={0.05} metalness={0.18} clearcoat={1.0} transparent opacity={0.6} />
              </mesh>
            </group>

            {/* Sweet soft blush cheek */}
            <mesh ref={side < 0 ? blushLRef : blushRRef} position={[side * 0.36, -0.085, 0.49]} rotation={[0, side * 0.48, 0]} scale={[1.35, 0.75, 1]}>
              <circleGeometry args={[0.078, 20]} />
              <meshBasicMaterial color="#ff9ec4" transparent opacity={0.28} depthWrite={false} />
            </mesh>
          </group>
        ))}

        {/* Soft snow-white snout */}
        <mesh position={[0, -0.14, 0.54]} scale={[1.12, 0.78, 0.76]} castShadow>
          <sphereGeometry args={[0.20, 32, 32]} />
          <meshStandardMaterial ref={regMat()} map={assets.whiteFur.map} roughness={0.88} />
        </mesh>

        {/* Wet glossy black button nose */}
        <mesh position={[0, -0.08, 0.70]} scale={[1.18, 0.78, 0.85]}>
          <sphereGeometry args={[0.078, 26, 26]} />
          <meshPhysicalMaterial ref={regMat()} color="#151318" roughness={0.16} clearcoat={1.0} clearcoatRoughness={0.08} />
        </mesh>

        {/* Gentle shy / happy mouth arc */}
        <mesh ref={mouthRef} position={[0, -0.22, 0.675]} rotation={[0.14, 0, 0.32]}>
          <torusGeometry args={[0.055, 0.011, 10, 22, Math.PI * 0.78]} />
          <meshStandardMaterial ref={regMat()} color="#262028" roughness={0.7} />
        </mesh>
      </group>

      {/* ============ ARTICULATED BLACK ARMS (LOCKED TO BOARD EDGES) ============ */}
      <mesh ref={armLRef} castShadow>
        <capsuleGeometry args={[0.135, 0.36, 12, 20]} />
        <meshStandardMaterial ref={regMat()} map={assets.blackFur.map} bumpMap={assets.blackFur.bumpMap} bumpScale={0.024} roughness={0.9} />
      </mesh>
      <mesh ref={armRRef} castShadow>
        <capsuleGeometry args={[0.135, 0.36, 12, 20]} />
        <meshStandardMaterial ref={regMat()} map={assets.blackFur.map} bumpMap={assets.blackFur.bumpMap} bumpScale={0.024} roughness={0.9} />
      </mesh>

      {/* ============ PHYSICAL BLUSH-PINK "SORRY" BOARD + GRIPPING PAWS ============ */}
      <group
        ref={boardPivotRef}
        position={[0, -0.10, 0.72]}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (choreography.current.pandaReveal > 0.7) void audioManager.playSfx("placard_chime");
        }}
      >
        {/* Rounded extruded physical board */}
        <mesh geometry={assets.boardGeo} castShadow receiveShadow>
          <meshStandardMaterial ref={regMat()} color="#ffe4ec" roughness={0.58} metalness={0.02} />
        </mesh>
        {/* Crisp front printed face (SORRY / THANK YOU) */}
        <mesh position={[0, 0, 0.041]}>
          <planeGeometry args={[1.18, 0.57]} />
          <meshStandardMaterial
            ref={(m) => {
              boardFrontMatRef.current = m;
              if (m) matRefs.current.push(m);
            }}
            map={assets.sorryBoardTex}
            roughness={0.62}
            metalness={0.02}
          />
        </mesh>

        {/* Both fluffy black paws visibly gripping left & right board edges */}
        {[-1, 1].map((side) => (
          <group key={`paw-${side}`} position={[side * 0.625, 0.0, 0.015]}>
            {/* Main paw gripping the side rim */}
            <mesh scale={[0.92, 1.05, 0.88]} castShadow>
              <sphereGeometry args={[0.145, 24, 24]} />
              <meshStandardMaterial ref={regMat()} map={assets.blackFur.map} roughness={0.92} />
            </mesh>
            {/* Three curled finger tips firmly holding the FRONT face */}
            {[-0.055, 0, 0.055].map((fy, idx) => (
              <mesh key={`fg-${side}-${idx}`} position={[side * -0.072, fy, 0.052]} scale={[1.15, 0.85, 0.75]}>
                <sphereGeometry args={[0.042, 14, 14]} />
                <meshStandardMaterial ref={regMat()} color="#1b1a20" roughness={0.86} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* ============ CHUBBY SEATED HIND LEGS & PINK TOE BEANS ============ */}
      {[-1, 1].map((side) => (
        <group key={`hind-${side}`} position={[side * 0.44, -0.84, 0.26]}>
          <mesh scale={[1.0, 0.8, 1.18]} castShadow receiveShadow>
            <sphereGeometry args={[0.24, 28, 28]} />
            <meshStandardMaterial ref={regMat()} map={assets.blackFur.map} bumpMap={assets.blackFur.bumpMap} bumpScale={0.022} roughness={0.92} />
          </mesh>
          {/* Cute soft pink sole pad facing gently toward viewer */}
          <mesh position={[0, -0.04, 0.275]} scale={[0.95, 0.78, 0.35]}>
            <sphereGeometry args={[0.072, 16, 16]} />
            <meshStandardMaterial ref={regMat()} color="#f7b2ca" roughness={0.8} />
          </mesh>
          {[-0.068, 0, 0.068].map((bx, k) => (
            <mesh key={`tb-${side}-${k}`} position={[bx, 0.055, 0.27]} scale={[0.9, 1.0, 0.4]}>
              <sphereGeometry args={[0.028, 12, 12]} />
              <meshStandardMaterial ref={regMat()} color="#f7b2ca" roughness={0.8} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

// ==================== AMBIENT SPARKLES (FINAL SURPRISE) ====================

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
    const tex = createSoftGlowTexture("rgba(255,250,252,0.95)", "rgba(255,190,214,0.4)");
    const count = ANIMATION_CONFIG.sparkles.count;
    const pos = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const spd = new Float32Array(count);

    const palette = [new THREE.Color("#fff7fa"), new THREE.Color("#ffd0e4"), new THREE.Color("#ffe5c8"), new THREE.Color("#dcc6f2")];
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 12;
      const y = (Math.random() - 0.5) * 8;
      const z = (Math.random() - 0.5) * 7 - 1.0;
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
    const vis = Math.max(c.finaleProgress * 0.9, happyPulseRef.current * 0.85, 0.24);
    if (matRef.current) {
      matRef.current.opacity = vis;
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
        arr[i * 3] = basePositions[i * 3] + Math.sin(t * s + i) * 0.32;
        arr[i * 3 + 1] = ((basePositions[i * 3 + 1] + t * s * (0.28 + c.finaleProgress * 0.48) + 4) % 8) - 4;
        arr[i * 3 + 2] = basePositions[i * 3 + 2] + Math.cos(t * s * 0.7 + i) * 0.24;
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
        opacity={0.24}
        size={0.14}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

// ==================== CINEMATIC CAMERA JOURNEY (RESPONSIVE) ====================

function CameraRig({ choreography }: { choreography: React.MutableRefObject<ChoreographyState> }) {
  const { camera, size } = useThree();
  const camCfg = ANIMATION_CONFIG.camera;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const c = choreography.current;
    const aspect = size.width / Math.max(1, size.height);
    // Gracefully adapt distance on portrait/tablet/mobile without scaling down desktop framing
    const responsiveDist = aspect < 1 ? THREE.MathUtils.clamp(1.0 / Math.max(0.48, aspect), 1.0, 1.92) : 1.0;

    // Continuous smooth forward journey along the winding Sakura pathway
    let z: number = camCfg.introDistance;
    if (c.cameraJourney < 0.55) {
      z = THREE.MathUtils.lerp(camCfg.introDistance, camCfg.pathwayMidZ, c.cameraJourney / 0.55);
    } else {
      z = THREE.MathUtils.lerp(camCfg.pathwayMidZ, camCfg.pandaHeroZ, (c.cameraJourney - 0.55) / 0.45);
    }
    z = THREE.MathUtils.lerp(z, camCfg.finaleZ, c.finaleProgress) * responsiveDist;

    // Gentle S-curve horizontal parallax following the winding stones
    const pathSway = Math.sin(c.cameraJourney * Math.PI * 1.6) * 0.35 * (1 - c.pandaReveal * 0.85);
    const targetX = pathSway + Math.sin(t * 0.22) * camCfg.breatheAmpX;
    const targetY = THREE.MathUtils.lerp(0.24, 0.32, c.pandaReveal) + Math.cos(t * 0.28) * camCfg.breatheAmpY;

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, camCfg.lerpSpeed);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, camCfg.lerpSpeed);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, z + Math.sin(t * 0.35) * camCfg.breatheAmpZ, camCfg.lerpSpeed);
    camera.lookAt(0, c.pandaOffsetY * 0.42 + 0.12, 0);
  });

  return null;
}

// ==================== DYNAMIC LIGHTING (SUNSET -> TWILIGHT -> MOONLIGHT) ====================

function DynamicLighting({ choreography }: { choreography: React.MutableRefObject<ChoreographyState> }) {
  const keyRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const rimRef = useRef<THREE.DirectionalLight>(null);

  const keySunset = useMemo(() => new THREE.Color("#ffd9b8"), []);
  const keyNight = useMemo(() => new THREE.Color("#d2dcff"), []);
  const rimSunset = useMemo(() => new THREE.Color("#ffb7c5"), []);
  const rimNight = useMemo(() => new THREE.Color("#ffcbe0"), []);

  useFrame(() => {
    const phase = choreography.current.skyPhase;
    const toNight = THREE.MathUtils.smoothstep(phase, 1.0, 2.75);
    if (keyRef.current) {
      keyRef.current.color.copy(keySunset).lerp(keyNight, toNight);
      keyRef.current.intensity = THREE.MathUtils.lerp(2.1, 1.55, toNight);
    }
    if (hemiRef.current) {
      hemiRef.current.intensity = THREE.MathUtils.lerp(0.95, 0.68, toNight);
    }
    if (rimRef.current) {
      rimRef.current.color.copy(rimSunset).lerp(rimNight, toNight);
      rimRef.current.intensity = THREE.MathUtils.lerp(1.25, 1.05, toNight);
    }
  });

  return (
    <>
      <hemisphereLight ref={hemiRef} args={["#ffeaf4", "#353054", 0.9]} />
      <directionalLight
        ref={keyRef}
        position={[4.2, 6.2, 5.4]}
        intensity={2.0}
        color="#ffd9b8"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-radius={4}
      />
      <directionalLight ref={rimRef} position={[-4.5, 3.2, -3.5]} intensity={1.2} color="#ffc8dc" />
      <directionalLight position={[0, -1.8, 4.0]} intensity={0.48} color="#f5d8e8" />
    </>
  );
}

// ==================== SCENE CONTROLLER & MASTER TIMELINE ====================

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
    hnyGlow: 0,
    hnyDissolve: 0,
    gardenReveal: 0,
    skyPhase: 0,
    cameraJourney: 0,
    petalsOpacity: 0,
    heartsOpacity: 0,
    sorrySwirl: 0,
    sorryAbsorb: 0,
    pandaReveal: 0,
    boardRaise: 0,
    pandaMood: 0,
    pandaOffsetY: 0.08,
    pandaScale: 1.0,
    finaleProgress: 0,
  });

  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const completedRef = useRef(false);

  const runIntroTimeline = (fastMode = false) => {
    if (timelineRef.current) timelineRef.current.kill();
    completedRef.current = false;
    const c = choreography.current;

    if (fastMode) {
      gsap.set(c, {
        hnyAppear: 0,
        hnyForm: 1,
        hnyGlow: 0,
        hnyDissolve: 1,
        gardenReveal: 1,
        skyPhase: 3,
        cameraJourney: 1,
        petalsOpacity: 1,
        heartsOpacity: 1,
        sorrySwirl: 1,
        sorryAbsorb: 1,
        pandaReveal: 1,
        boardRaise: 1,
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
      hnyGlow: 0,
      hnyDissolve: 0,
      gardenReveal: 0,
      skyPhase: 0,
      cameraJourney: 0,
      petalsOpacity: 0,
      heartsOpacity: 0,
      sorrySwirl: 0,
      sorryAbsorb: 0,
      pandaReveal: 0,
      boardRaise: 0,
      pandaMood: 0,
      pandaOffsetY: 0.0,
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
      tl.to(c, { hnyAppear: 1, hnyForm: 1, hnyGlow: 1, duration: 0.9 })
        .to({}, { duration: 1.2 })
        .to(c, { hnyDissolve: 1, gardenReveal: 1, skyPhase: 3, cameraJourney: 1, petalsOpacity: 1, heartsOpacity: 1, duration: 1.2 })
        .to(c, { pandaReveal: 1, boardRaise: 1, duration: 1.0 })
        .to({}, { duration: 0.8 });
      timelineRef.current = tl;
      return;
    }

    const tc = ANIMATION_CONFIG.timeline;

    // 1. Dark cinematic opening -> thousands of HAPPY NEW YEAR particles emerge
    tl.to({}, { duration: tc.openingDelay })
      .to(c, {
        hnyAppear: 1,
        duration: tc.hnyAppearDuration,
        ease: "power2.out",
        onStart: () => {
          void audioManager.setMusicStage("intro_ambient");
          void audioManager.playSfx("floating_words");
        },
      })
      // 2. Thousands of words assemble into readable HAPPY NEW YEAR + warm backlight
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
        `+=${tc.hnyFormDelay}`
      )
      .to(c, { hnyGlow: 1, duration: 1.8, ease: "power2.out" }, "-=1.4")
      // 3. Hold completed New Year composition
      .to({}, { duration: tc.hnyHoldDuration })

      // 4. Transition into Sakura Garden (Warm Sunset)
      .to(c, {
        hnyDissolve: 1,
        duration: tc.hnyDissolveDuration,
        ease: "power2.inOut",
        onStart: () => {
          void audioManager.setMusicStage("sorry_animation");
          void audioManager.playSfx("sorry_transition");
        },
      })
      .to(
        c,
        {
          skyPhase: 1.0, // Midnight -> Warm Golden Sunset
          gardenReveal: 1.0,
          petalsOpacity: 1.0,
          duration: tc.sunsetRiseDuration,
          ease: "power2.inOut",
        },
        "<+=0.4"
      )

      // 5. Cherry blossom pathway journey -> Sunset to Twilight
      .to(c, {
        cameraJourney: 0.62,
        duration: tc.pathwayJourneyDuration,
        ease: "sine.inOut",
      })
      .to(
        c,
        {
          skyPhase: 2.0, // Sunset -> Lavender Twilight (lanterns softly light up!)
          duration: tc.twilightTransitionDuration,
          ease: "sine.inOut",
        },
        "-=2.6"
      )

      // 6. Magical Night sky (stars + moon) + subtle floating hearts
      .to(c, {
        skyPhase: 3.0, // Twilight -> Deep Navy Night
        cameraJourney: 0.88,
        duration: tc.nightTransitionDuration,
        ease: "sine.inOut",
      })
      .to(
        c,
        {
          heartsOpacity: 1.0,
          duration: tc.heartsBuildDuration,
          ease: "power2.out",
        },
        "-=2.2"
      )

      // 7. Gentle luminous SORRY particles swirl -> adorable panda emerges
      .to(c, {
        sorrySwirl: 1.0,
        duration: tc.sorrySwirlDuration,
        ease: "power2.inOut",
        onStart: () => {
          void audioManager.setMusicStage("panda_transformation");
          void audioManager.playSfx("transformation");
        },
      })
      .to(
        c,
        {
          pandaReveal: 1.0,
          cameraJourney: 1.0,
          duration: tc.pandaAppearDuration,
          ease: "power2.inOut",
          onComplete: () => {
            void audioManager.setMusicStage("panda_appearance");
            void audioManager.playSfx("panda_appearance");
          },
        },
        "-=1.1"
      )
      .to(c, { sorryAbsorb: 1.0, duration: 2.0, ease: "power2.inOut" }, "<+=0.3")

      // 8. Panda physically raises blush-pink SORRY board with both paws!
      .to(c, {
        boardRaise: 1.0,
        duration: tc.boardRaiseDuration,
        ease: "power3.out",
      })
      // 9. Hold emotional SORRY moment cleanly before questions
      .to({}, { duration: tc.pandaFinalHoldDuration });

    timelineRef.current = tl;
  };

  useEffect(() => {
    if (stage === "final_surprise") {
      gsap.set(choreography.current, {
        hnyAppear: 0,
        hnyForm: 1,
        hnyGlow: 0,
        hnyDissolve: 1,
        gardenReveal: 1,
        skyPhase: 3,
        cameraJourney: 1,
        petalsOpacity: 1,
        heartsOpacity: 1,
        sorrySwirl: 1,
        sorryAbsorb: 1,
        pandaReveal: 1,
        boardRaise: 1,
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

  useEffect(() => {
    if (skipSignal === 0) return;
    if (timelineRef.current) timelineRef.current.kill();
    gsap.to(choreography.current, {
      hnyDissolve: 1,
      hnyGlow: 0,
      gardenReveal: 1,
      skyPhase: 3,
      cameraJourney: 1,
      petalsOpacity: 1,
      heartsOpacity: 1,
      sorrySwirl: 1,
      sorryAbsorb: 1,
      pandaReveal: 1,
      boardRaise: 1,
      pandaOffsetY: 0.72,
      pandaScale: 0.86,
      duration: 1.0,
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

  useEffect(() => {
    if (replaySignal === 0) return;
    runIntroTimeline(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replaySignal]);

  useEffect(() => {
    const c = choreography.current;
    if (stage === "questions") {
      void audioManager.setMusicStage("questions");
      gsap.to(c, {
        pandaOffsetY: 0.76,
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
        gardenReveal: 1,
        skyPhase: 3,
        cameraJourney: 1,
        petalsOpacity: 1,
        heartsOpacity: 1,
        sorryAbsorb: 1,
        pandaReveal: 1,
        boardRaise: 1,
        pandaOffsetY: 0.44,
        pandaScale: 0.96,
        pandaMood: 1,
        finaleProgress: 1,
        duration: ANIMATION_CONFIG.timeline.finaleFramingDuration,
        ease: "power3.inOut",
      });
    }
  }, [stage]);

  return (
    <>
      <color attach="background" args={["#0B0A1A"]} />
      <fog attach="fog" args={["#14122B", 11, 30]} />

      <SkyAtmosphere choreography={choreography} />
      <DynamicLighting choreography={choreography} />

      <Environment resolution={256} frames={1}>
        <Lightformer form="ring" intensity={1.4} color="#ffeef5" scale={8} position={[0, 6, 4]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.5} color="#fff2e6" scale={[6, 4, 1]} position={[5, 2, 5]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.95} color="#d4dcff" scale={[8, 6, 1]} position={[-5, 1, -4]} target={[0, 0, 0]} />
      </Environment>

      <CameraRig choreography={choreography} />
      <SakuraGarden choreography={choreography} />
      <FloatingHearts choreography={choreography} />
      <WordCloudEngine choreography={choreography} />
      <CuteGiantPanda choreography={choreography} happyPulseRef={happyPulseRef} isFinale={stage === "final_surprise"} />
      <AmbientSparkles choreography={choreography} happyPulseRef={happyPulseRef} />

      <ContactShadows
        position={[0, -1.04 + (stage === "questions" ? 0.64 : stage === "final_surprise" ? 0.42 : 0.0), 0]}
        opacity={stage === "intro" ? 0.14 : 0.28}
        scale={6.2}
        blur={2.8}
        far={3.5}
        color="#120f24"
      />
    </>
  );
}

export default function ExperienceCanvas(props: ExperienceCanvasProps) {
  return (
    <div className="fixed inset-0 z-0 w-full h-full bg-[#0B0A1A]" aria-hidden="true">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 0.24, 8.6], fov: 40, near: 0.1, far: 80 }}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.04,
        }}
      >
        <SceneController {...props} />
      </Canvas>
    </div>
  );
}
