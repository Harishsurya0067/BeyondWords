"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import gsap from "gsap";
import type { PhotoDTO } from "@/lib/types";

interface FloatingFlowerGarden3DProps {
  photos: PhotoDTO[];
  activePhotoIndex: number;
  paused: boolean;
  onActivePhotoIndexChange: (index: number) => void;
  onAllPhotosViewed?: () => void;
}

const HEART_SIZE = 5.4;
const BLINK_SPEED = 3.0;
const FLOWER_COLORS = [
  "#ff4f8b",
  "#ffb03a",
  "#b45cff",
  "#4f8bff",
  "#ff7ad9",
  "#fff2c4",
];

function heartXY(t: number): [number, number] {
  const x = 16 * Math.pow(Math.sin(t), 3);
  const z = -(
    13 * Math.cos(t) -
    5 * Math.cos(2 * t) -
    2 * Math.cos(3 * t) -
    Math.cos(4 * t)
  );
  return [x, z];
}

function createFlowerAtlasTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const shapes: Array<[number, number]> = [
    [5, 0.42],
    [12, 0.2],
    [8, 0.3],
    [6, 0.38],
  ];
  shapes.forEach(([petals, w], i) => {
    const cx = (i % 2) * 128 + 64;
    const cy = Math.floor(i / 2) * 128 + 64;
    for (let k = 0; k < petals; k++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((k / petals) * Math.PI * 2);
      const grad = ctx.createLinearGradient(0, 0, 0, -56);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(1, "rgba(255,255,255,0.55)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -30, 56 * w, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = "#ffd36b";
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fill();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createButterflyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(1, "rgba(255,255,255,0.28)");
  ctx.fillStyle = grad;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(64 + s * 28, 46, 26, 30, s * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(64 + s * 22, 86, 18, 22, -s * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#222222";
  ctx.fillRect(61, 36, 6, 60);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface SampledPhotoData {
  targets: Float32Array;
  colors: Float32Array;
  aspect: number;
}

/**
 * Samples pixel coordinates and colors from a loaded HTMLImageElement into
 * reusable particle target & color buffers while preserving exact aspect ratio.
 */
function sampleImageToParticleData(
  img: HTMLImageElement,
  particleCount: number
): SampledPhotoData {
  const gridW = 160;
  const rawAspect = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
  const gridH = Math.max(40, Math.round(gridW / Math.max(0.25, Math.min(4, rawAspect))));

  const off = document.createElement("canvas");
  off.width = gridW;
  off.height = gridH;
  const ctx = off.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, gridW, gridH);
  const px = ctx.getImageData(0, 0, gridW, gridH).data;

  // Deterministic stratified pixel sampling so facial features remain crisp and evenly covered
  const targets = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);

  const PIC_MAX_H = 5.4;
  const PIC_MAX_W = 7.4;
  let planeW = PIC_MAX_H * rawAspect;
  let planeH = PIC_MAX_H;
  if (planeW > PIC_MAX_W) {
    planeW = PIC_MAX_W;
    planeH = PIC_MAX_W / Math.max(0.25, rawAspect);
  }

  const centerY = 3.9;

  for (let n = 0; n < particleCount; n++) {
    // Low-discrepancy / Halton-like distribution across full UV rectangle
    const gx = ((n * 0.61803398875) % 1);
    const gy = (n + 0.5) / particleCount;
    const u = Math.min(0.998, Math.max(0.002, gx));
    const v = Math.min(0.998, Math.max(0.002, gy));

    const ix = Math.floor(u * gridW);
    const iy = Math.floor(v * gridH);
    const idx = (iy * gridW + ix) * 4;

    const r = px[idx] / 255;
    const g = px[idx + 1] / 255;
    const b = px[idx + 2] / 255;
    const lum = (r + g + b) / 3;

    // Slight dimensional depth relief based on brightness
    const depthZ = (lum - 0.5) * 0.28 + (((n * 13.37) % 1) - 0.5) * 0.08;

    targets[n * 3] = (u - 0.5) * planeW;
    targets[n * 3 + 1] = centerY + (0.5 - v) * planeH;
    targets[n * 3 + 2] = depthZ;

    // Keep dark shadows rich enough to read clearly instead of vanishing
    const boost = lum < 0.08 ? 0.12 : 1.0;
    colors[n * 3] = Math.min(1, r * 1.06 + boost * 0.04);
    colors[n * 3 + 1] = Math.min(1, g * 1.06 + boost * 0.04);
    colors[n * 3 + 2] = Math.min(1, b * 1.06 + boost * 0.05);
  }

  return { targets, colors, aspect: rawAspect };
}

const GARDEN_VERTEX_SHADER = /* glsl */ `
  attribute vec4 aDat;
  uniform float uTime;
  uniform float uScale;
  uniform float uGardenGlow;
  varying vec3 vCol;
  varying vec2 vCell;
  varying float vB;

  float hash(float n) {
    return fract(sin(n) * 43758.5453123);
  }

  void main() {
    vec3 p = position;
    // Gentle breeze sway across flower meadow
    p.x += sin(uTime * 0.8 + aDat.z * 25.0) * 0.04;
    p.z += cos(uTime * 0.7 + aDat.z * 19.0) * 0.04;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aDat.x * uScale / max(0.5, -mv.z), 2.0, 68.0);

    float slot = floor(uTime * ${BLINK_SPEED.toFixed(1)} * (0.7 + aDat.z) + aDat.z * 50.0);
    float on = step(0.45, hash(slot * 13.1 + aDat.z * 91.7));
    float rim = step(0.5, aDat.w);
    float blink = mix(0.08 + 0.88 * on, 0.92 + 0.14 * sin(uTime * 3.0 + aDat.z * 20.0), rim);
    float meadowDim = aDat.w < -0.5 ? 0.58 : 1.0;

    vB = blink * meadowDim * uGardenGlow;
    vCol = color;
    vCell = vec2(mod(aDat.y, 2.0), floor(aDat.y / 2.0));
  }
`;

const GARDEN_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTex;
  varying vec3 vCol;
  varying vec2 vCell;
  varying float vB;

  void main() {
    vec2 uv = (vCell + vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y)) / 2.0;
    vec4 t = texture2D(uTex, uv);
    if (t.a < 0.05) discard;
    gl_FragColor = vec4(vCol * t.rgb * vB, t.a * min(1.0, vB + 0.15));
  }
`;

const PHOTO_PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aTarget;
  attribute vec3 aPhotoColor;
  attribute vec3 aGardenColor;
  attribute vec4 aDat; // [size, cellIndex, randSeed, orbitPhase]

  uniform float uTime;
  uniform float uScale;
  uniform float uLift;      // 0 = resting in heart meadow, 1 = swirling up in air
  uniform float uAssemble;  // 0 = swirling cloud, 1 = assembled into photograph
  uniform float uOpacity;

  varying vec3 vCol;
  varying vec2 vCell;
  varying float vAlpha;

  void main() {
    // 1. Resting meadow position
    vec3 restPos = position;

    // 2. Swirling lifted cloud position above the heart
    float swirlAngle = aDat.w * 6.2831 + uTime * (0.45 + aDat.z * 0.4);
    float swirlR = 1.4 + aDat.z * 4.4;
    vec3 swirlPos = vec3(
      cos(swirlAngle) * swirlR,
      2.2 + aDat.z * 3.8 + sin(uTime * 1.4 + aDat.w * 8.0) * 0.45,
      sin(swirlAngle) * swirlR * 0.85
    );

    float liftEased = smoothstep(aDat.z * 0.25, aDat.z * 0.25 + 0.75, uLift);
    vec3 cloudPos = mix(restPos, swirlPos, liftEased);

    // 3. Assemble smoothly from swirling cloud into exact photograph targets
    float formW = smoothstep(aDat.z * 0.36, aDat.z * 0.36 + 0.64, uAssemble);
    float formEased = formW * formW * (3.0 - 2.0 * formW);

    // Mid-flight turbulence fades cleanly to 0 as particles lock onto photo pixels
    float midFlight = sin(formEased * 3.14159265);
    vec3 arcOffset = vec3(
      sin(aDat.w * 12.0 + uTime * 1.8) * 1.1,
      midFlight * 1.35,
      cos(aDat.w * 9.0 - uTime * 1.5) * 1.2
    ) * midFlight;

    vec3 finalPos = mix(cloudPos, aTarget, formEased) + arcOffset;

    // Gentle living wave depth while photo is formed
    finalPos.z += sin(aTarget.x * 1.1 - uTime * 1.6) * 0.08 * formEased;

    vec4 mv = modelViewMatrix * vec4(finalPos, 1.0);
    gl_Position = projectionMatrix * mv;

    float ptSize = mix(0.24 + aDat.z * 0.14, aDat.x, formEased);
    gl_PointSize = clamp(ptSize * uScale / max(0.5, -mv.z), 2.5, 42.0);

    // Blend flower meadow colors cleanly into crisp photo RGB as assembly completes
    vCol = mix(aGardenColor, aPhotoColor, smoothstep(0.3, 0.95, formEased));
    vCell = vec2(mod(aDat.y, 2.0), floor(aDat.y / 2.0));
    vAlpha = uOpacity * clamp(liftEased * 0.95 + formEased, 0.0, 1.0);
  }
`;

const PHOTO_PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTex;
  varying vec3 vCol;
  varying vec2 vCell;
  varying float vAlpha;

  void main() {
    vec2 uv = (vCell + vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y)) / 2.0;
    vec4 t = texture2D(uTex, uv);
    float a = t.a * vAlpha;
    if (a < 0.04) discard;
    gl_FragColor = vec4(vCol * (0.88 + 0.18 * t.rgb), a);
  }
`;

export function FloatingFlowerGarden3D({
  photos,
  activePhotoIndex,
  paused,
  onActivePhotoIndexChange,
  onAllPhotosViewed,
}: FloatingFlowerGarden3DProps) {
  const { camera, size, gl, pointer } = useThree();
  const isCompact = size.width < 768;

  const gardenMatRef = useRef<THREE.ShaderMaterial>(null);
  const photoMatRef = useRef<THREE.ShaderMaterial>(null);
  const photoGeoRef = useRef<THREE.BufferGeometry | null>(null);
  const moonRef = useRef<THREE.Group>(null);
  const butterflyRefs = useRef<Array<THREE.Sprite | null>>([]);
  const petalPointsRef = useRef<THREE.Points>(null);

  const sampleCacheRef = useRef<Map<string, SampledPhotoData>>(new Map());
  const loadedFlagsRef = useRef<Set<string>>(new Set());

  const onPhotoChangeRef = useRef(onActivePhotoIndexChange);
  onPhotoChangeRef.current = onActivePhotoIndexChange;
  const onAllViewedRef = useRef(onAllPhotosViewed);
  onAllViewedRef.current = onAllPhotosViewed;

  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const seqState = useRef({
    gardenGlow: 0,
    lift: 0,
    assemble: 0,
    photoOpacity: 0,
    camOrbit: -Math.PI * 2,
    camRadius: 1.5,
    camHeight: 28,
    camLookY: 0.4,
    photoViewBlend: 0, // 0 = spiral orbit cam, 1 = facing photo cam
    camSpinOffset: 0,  // gentle rotation between photo transitions
    cycleStarted: false,
  });

  const [finishedNatural, setFinishedNatural] = useState(false);

  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const photoCycleTimerRef = useRef<number | null>(null);
  const introDoneRef = useRef(false);
  const lookSmoothRef = useRef({ x: 0, y: 0 });

  const photoParticleCount = isCompact ? 3800 : 7200;

  // Textures + geometries built once & disposed cleanly on unmount
  const sceneAssets = useMemo(() => {
    const flowerTex = createFlowerAtlasTexture();
    const butterflyTex = createButterflyTexture();

    // Stars dome
    const starCount = isCompact ? 1400 : 2400;
    const starArr = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(85);
      v.y = Math.abs(v.y) + 4;
      starArr[i * 3] = v.x;
      starArr[i * 3 + 1] = v.y;
      starArr[i * 3 + 2] = v.z;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starArr, 3));

    // Heart flower garden geometry (border + inner heart + surrounding meadow)
    const borderCount = 420;
    const innerCount = isCompact ? 1800 : 3400;
    const meadowCount = isCompact ? 1200 : 2400;

    const rimPts: Array<[number, number]> = [];
    for (let i = 0; i < 200; i++) {
      const [hx, hz] = heartXY((i / 200) * Math.PI * 2);
      rimPts.push([(hx * HEART_SIZE) / 16, (hz * HEART_SIZE) / 16]);
    }
    const inHeart = (x: number, z: number) => {
      let inside = false;
      for (let i = 0, j = rimPts.length - 1; i < rimPts.length; j = i++) {
        const [xi, zi] = rimPts[i];
        const [xj, zj] = rimPts[j];
        if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
          inside = !inside;
        }
      }
      return inside;
    };

    const gPos: number[] = [];
    const gCol: number[] = [];
    const gDat: number[] = [];
    const colorTmp = new THREE.Color();

    const pushFlower = (x: number, y: number, z: number, hex: string, fSize: number, rimFlag: number) => {
      colorTmp.set(hex);
      gPos.push(x, y, z);
      gCol.push(colorTmp.r, colorTmp.g, colorTmp.b);
      gDat.push(fSize, Math.floor(Math.random() * 4), Math.random(), rimFlag);
    };

    for (let i = 0; i < borderCount; i++) {
      const [hx, hz] = heartXY((i / borderCount) * Math.PI * 2);
      const s = HEART_SIZE / 16;
      pushFlower(
        hx * s + (Math.random() - 0.5) * 0.22,
        0.3,
        hz * s + (Math.random() - 0.5) * 0.22,
        "#ffffff",
        0.52,
        1
      );
    }

    let placedInner = 0;
    while (placedInner < innerCount) {
      const x = (Math.random() - 0.5) * HEART_SIZE * 2.2;
      const z = (Math.random() - 0.5) * HEART_SIZE * 2.2;
      if (!inHeart(x, z)) continue;
      pushFlower(
        x,
        0.15 + Math.random() * 0.3,
        z,
        FLOWER_COLORS[placedInner % FLOWER_COLORS.length],
        0.32 + Math.random() * 0.22,
        0
      );
      placedInner++;
    }

    let placedMeadow = 0;
    while (placedMeadow < meadowCount) {
      const a = Math.random() * Math.PI * 2;
      const r = HEART_SIZE * 1.28 + Math.random() * 20;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (inHeart(x, z)) continue;
      pushFlower(
        x,
        0.15 + Math.random() * 0.2,
        z,
        FLOWER_COLORS[placedMeadow % FLOWER_COLORS.length],
        0.3 + Math.random() * 0.16,
        -1
      );
      placedMeadow++;
    }

    const gardenGeo = new THREE.BufferGeometry();
    gardenGeo.setAttribute("position", new THREE.Float32BufferAttribute(gPos, 3));
    gardenGeo.setAttribute("color", new THREE.Float32BufferAttribute(gCol, 3));
    gardenGeo.setAttribute("aDat", new THREE.Float32BufferAttribute(gDat, 4));

    // Butterflies
    const butterflyCount = isCompact ? 34 : 60;
    const butterflies = Array.from({ length: butterflyCount }, (_, i) => ({
      r: 1.0 + Math.random() * HEART_SIZE,
      a: Math.random() * Math.PI * 2,
      h: 1.3 + Math.random() * 1.5,
      sp: (i % 2 === 0 ? 1 : -1) * (0.2 + Math.random() * 0.38),
      flapFreq: 11 + Math.random() * 7,
      color: FLOWER_COLORS[i % FLOWER_COLORS.length],
    }));

    // Floating night petals
    const floatPetalCount = 160;
    const floatPos = new Float32Array(floatPetalCount * 3);
    const floatSeed = new Float32Array(floatPetalCount);
    for (let i = 0; i < floatPetalCount; i++) {
      floatPos[i * 3] = (Math.random() - 0.5) * 18;
      floatPos[i * 3 + 1] = Math.random() * 8;
      floatPos[i * 3 + 2] = (Math.random() - 0.5) * 18;
      floatSeed[i] = Math.random() * 6.28;
    }
    const floatPetalGeo = new THREE.BufferGeometry();
    floatPetalGeo.setAttribute("position", new THREE.BufferAttribute(floatPos, 3));

    // Reusable Photo Particle BufferGeometry (assembled into each uploaded photograph)
    const pStart = new Float32Array(photoParticleCount * 3);
    const pTarget = new Float32Array(photoParticleCount * 3);
    const pPhotoCol = new Float32Array(photoParticleCount * 3);
    const pGardenCol = new Float32Array(photoParticleCount * 3);
    const pDat = new Float32Array(photoParticleCount * 4);

    for (let i = 0; i < photoParticleCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * HEART_SIZE * 1.1;
      pStart[i * 3] = Math.cos(a) * r;
      pStart[i * 3 + 1] = 0.25 + Math.random() * 0.25;
      pStart[i * 3 + 2] = Math.sin(a) * r;

      // Default fallback gentle heart swirl target before image finishes decoding
      pTarget[i * 3] = pStart[i * 3];
      pTarget[i * 3 + 1] = 3.9 + (Math.random() - 0.5) * 3.0;
      pTarget[i * 3 + 2] = 0;

      colorTmp.set(FLOWER_COLORS[i % FLOWER_COLORS.length]);
      pGardenCol[i * 3] = colorTmp.r;
      pGardenCol[i * 3 + 1] = colorTmp.g;
      pGardenCol[i * 3 + 2] = colorTmp.b;

      pPhotoCol[i * 3] = colorTmp.r;
      pPhotoCol[i * 3 + 1] = colorTmp.g;
      pPhotoCol[i * 3 + 2] = colorTmp.b;

      pDat[i * 4] = 0.145 + Math.random() * 0.055;
      pDat[i * 4 + 1] = Math.floor(Math.random() * 4);
      pDat[i * 4 + 2] = Math.random();
      pDat[i * 4 + 3] = Math.random();
    }

    const photoGeo = new THREE.BufferGeometry();
    photoGeo.setAttribute("position", new THREE.BufferAttribute(pStart, 3));
    photoGeo.setAttribute("aTarget", new THREE.BufferAttribute(pTarget, 3));
    photoGeo.setAttribute("aPhotoColor", new THREE.BufferAttribute(pPhotoCol, 3));
    photoGeo.setAttribute("aGardenColor", new THREE.BufferAttribute(pGardenCol, 3));
    photoGeo.setAttribute("aDat", new THREE.BufferAttribute(pDat, 4));
    photoGeoRef.current = photoGeo;

    return {
      flowerTex,
      butterflyTex,
      starGeo,
      gardenGeo,
      butterflies,
      floatPetalGeo,
      floatPos,
      floatSeed,
      floatPetalCount,
      photoGeo,
    };
  }, [isCompact, photoParticleCount]);

  useEffect(() => {
    return () => {
      sceneAssets.flowerTex.dispose();
      sceneAssets.butterflyTex.dispose();
      sceneAssets.starGeo.dispose();
      sceneAssets.gardenGeo.dispose();
      sceneAssets.floatPetalGeo.dispose();
      sceneAssets.photoGeo.dispose();
    };
  }, [sceneAssets]);

  // Apply cached target & color arrays into GPU BufferAttributes
  const applyPhotoToBuffers = (photoUrl: string) => {
    const cached = sampleCacheRef.current.get(photoUrl);
    const geo = photoGeoRef.current;
    if (!cached || !geo) return false;

    const targetAttr = geo.getAttribute("aTarget") as THREE.BufferAttribute;
    const colAttr = geo.getAttribute("aPhotoColor") as THREE.BufferAttribute;
    (targetAttr.array as Float32Array).set(cached.targets);
    (colAttr.array as Float32Array).set(cached.colors);
    targetAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    return true;
  };

  // Preload and pixel-sample all uploaded photos in upload order
  useEffect(() => {
    let active = true;
    photos.forEach((p, idx) => {
      if (loadedFlagsRef.current.has(p.url)) return;
      loadedFlagsRef.current.add(p.url);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (!active) return;
        const sampled = sampleImageToParticleData(img, photoParticleCount);
        sampleCacheRef.current.set(p.url, sampled);
        if (idx === activePhotoIndex) {
          applyPhotoToBuffers(p.url);
        }
      };
      img.src = p.url;
    });
    return () => {
      active = false;
    };
  }, [photos, photoParticleCount, activePhotoIndex]);

  // Stages 1-6 Initial Hyperframe Timeline: Spiral 360° Descent -> Garden Illumination -> Lift-off -> Zoom -> First Photo Formation
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (timelineRef.current) timelineRef.current.kill();
    introDoneRef.current = false;

    const st = seqState.current;

    if (prefersReduced) {
      gsap.set(st, {
        gardenGlow: 1,
        camOrbit: 0,
        camRadius: 11.4,
        camHeight: 3.9,
        camLookY: 3.9,
        photoViewBlend: 1,
        lift: photos.length > 0 ? 1 : 0,
        assemble: photos.length > 0 ? 1 : 0,
        photoOpacity: photos.length > 0 ? 1 : 0,
      });
      if (photos[0]) applyPhotoToBuffers(photos[0].url);
      introDoneRef.current = true;
      return;
    }

    gsap.set(st, {
      gardenGlow: 0,
      lift: 0,
      assemble: 0,
      photoOpacity: 0,
      camOrbit: -Math.PI * 2,
      camRadius: 1.5,
      camHeight: 28,
      camLookY: 0.4,
      photoViewBlend: 0,
      camSpinOffset: 0,
    });

    const tl = gsap.timeline();
    // Stage 1-3: Illuminate flower heart garden & spiral down full 360° from starry night sky
    tl.to(
      st,
      {
        gardenGlow: 1,
        duration: 1.8,
        ease: "power2.out",
      },
      0
    ).to(
      st,
      {
        camOrbit: 0,
        camRadius: 10.2,
        camHeight: 1.9,
        duration: 6.2,
        ease: "power2.inOut",
      },
      0
    );

    if (photos.length > 0) {
      tl.call(
        () => {
          if (photos[0]) applyPhotoToBuffers(photos[0].url);
        },
        undefined,
        5.5
      )
        // Stage 4-5: Flowers lift into floating swirl & camera dollies smoothly to face formation
        .to(
          st,
          {
            lift: 1,
            photoOpacity: 1,
            duration: 2.2,
            ease: "power2.out",
          },
          5.8
        )
        .to(
          st,
          {
            photoViewBlend: 1,
            camRadius: 11.4,
            camHeight: 3.9,
            camLookY: 3.9,
            duration: 2.4,
            ease: "power3.inOut",
          },
          6.2
        )
        // Stage 6: Assemble swirling petals into first photograph
        .to(
          st,
          {
            assemble: 1,
            duration: 2.6,
            ease: "power3.out",
            onComplete: () => {
              introDoneRef.current = true;
            },
          },
          7.6
        );
    } else {
      tl.call(
        () => {
          introDoneRef.current = true;
        },
        undefined,
        6.2
      );
    }

    timelineRef.current = tl;
    return () => {
      tl.kill();
    };
    // Run once on entering flower_garden
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stages 8-10: Dissolve -> Camera Out & Rotate -> Swirl Next Photo Formation whenever activePhotoIndex changes
  const prevPhotoIdxRef = useRef(activePhotoIndex);
  useEffect(() => {
    if (photos.length === 0) return;
    if (prevPhotoIdxRef.current === activePhotoIndex) return;
    prevPhotoIdxRef.current = activePhotoIndex;

    const targetPhoto = photos[activePhotoIndex];
    if (!targetPhoto) return;

    const st = seqState.current;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (timelineRef.current) timelineRef.current.kill();
    setFinishedNatural(false);

    if (prefersReduced) {
      applyPhotoToBuffers(targetPhoto.url);
      gsap.set(st, { lift: 1, assemble: 1, photoOpacity: 1, photoViewBlend: 1 });
      return;
    }

    // Dissolve current photo into swirling flowers -> dolly out & rotate -> assemble next photo
    const nextTl = gsap.timeline();
    nextTl
      .to(st, {
        assemble: 0,
        camRadius: 13.0,
        camSpinOffset: 0.34,
        duration: 1.45,
        ease: "power2.in",
      })
      .call(() => {
        applyPhotoToBuffers(targetPhoto.url);
      })
      .to(st, {
        camRadius: 11.4,
        camSpinOffset: 0,
        assemble: 1,
        lift: 1,
        photoOpacity: 1,
        photoViewBlend: 1,
        duration: 2.15,
        ease: "power3.out",
      });

    timelineRef.current = nextTl;
  }, [activePhotoIndex, photos]);

  // Continuous automatic photo advancement; finishes naturally after last uploaded photograph
  useEffect(() => {
    if (photos.length === 0 || paused) {
      if (photoCycleTimerRef.current !== null) {
        window.clearInterval(photoCycleTimerRef.current);
        photoCycleTimerRef.current = null;
      }
      return;
    }

    const timer = window.setInterval(() => {
      if (!introDoneRef.current || pausedRef.current) return;
      const isLast = prevPhotoIdxRef.current >= photos.length - 1;
      if (isLast) {
        if (!finishedNatural) {
          setFinishedNatural(true);
          onAllViewedRef.current?.();
          const st = seqState.current;
          if (timelineRef.current) timelineRef.current.kill();
          timelineRef.current = gsap.timeline()
            .to(st, { assemble: 0, duration: 1.8, ease: "power2.inOut" })
            .to(st, { lift: 0, photoOpacity: 0, camRadius: 10.6, camHeight: 2.6, camLookY: 0.4, duration: 2.2, ease: "power2.inOut" }, 0.8);
        }
        return;
      }
      onPhotoChangeRef.current(prevPhotoIdxRef.current + 1);
    }, 8200);

    photoCycleTimerRef.current = timer;
    return () => {
      window.clearInterval(timer);
    };
  }, [photos.length, paused, finishedNatural]);

  const gardenUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uTex: { value: sceneAssets.flowerTex },
      uScale: { value: size.height * 1.2 * gl.getPixelRatio() },
      uGardenGlow: { value: 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sceneAssets.flowerTex]
  );

  const photoUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uTex: { value: sceneAssets.flowerTex },
      uScale: { value: size.height * 1.2 * gl.getPixelRatio() },
      uLift: { value: 0 },
      uAssemble: { value: 0 },
      uOpacity: { value: 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sceneAssets.flowerTex]
  );

  useEffect(() => {
    const scaleVal = size.height * 1.2 * Math.min(gl.getPixelRatio(), 2);
    gardenUniforms.uScale.value = scaleVal;
    photoUniforms.uScale.value = scaleVal;
  }, [size.height, gl, gardenUniforms, photoUniforms]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const st = seqState.current;

    if (gardenMatRef.current) {
      gardenMatRef.current.uniforms.uTime.value = t;
      gardenMatRef.current.uniforms.uGardenGlow.value = st.gardenGlow;
    }

    if (photoMatRef.current) {
      photoMatRef.current.uniforms.uTime.value = t;
      photoMatRef.current.uniforms.uLift.value = st.lift;
      photoMatRef.current.uniforms.uAssemble.value = st.assemble;
      photoMatRef.current.uniforms.uOpacity.value = st.photoOpacity;
    }

    // Hovering butterflies circling smoothly above heart garden
    sceneAssets.butterflies.forEach((b, i) => {
      const sprite = butterflyRefs.current[i];
      if (!sprite) return;
      const a = b.a + t * b.sp;
      sprite.position.set(
        Math.cos(a) * b.r,
        b.h + Math.sin(t * 1.3 + b.a) * 0.25 + st.lift * 0.6,
        Math.sin(a) * b.r
      );
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(t * b.flapFreq));
      sprite.scale.set(0.36 * flap, 0.31, 1);
      (sprite.material as THREE.SpriteMaterial).opacity = st.gardenGlow * 0.92;
    });

    // Floating night flower petals
    if (petalPointsRef.current) {
      const attr = sceneAssets.floatPetalGeo.getAttribute("position") as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < sceneAssets.floatPetalCount; i++) {
        const s = sceneAssets.floatSeed[i];
        arr[i * 3 + 1] = ((sceneAssets.floatPos[i * 3 + 1] + t * 0.24 + s) % 8.5) - 0.2;
        arr[i * 3] = sceneAssets.floatPos[i * 3] + Math.sin(t * 0.55 + s) * 0.45;
      }
      attr.needsUpdate = true;
    }

    // Moon faces camera subtly
    if (moonRef.current) {
      moonRef.current.lookAt(camera.position);
    }

    // Genuine 3D Camera Motion: Spiral 360° Descent -> Dolly & Interactive Parallax Look
    lookSmoothRef.current.x = THREE.MathUtils.lerp(lookSmoothRef.current.x, pointer.x, dt * 3.0);
    lookSmoothRef.current.y = THREE.MathUtils.lerp(lookSmoothRef.current.y, pointer.y, dt * 3.0);

    const aspect = size.width / Math.max(1, size.height);
    const distScale = aspect < 1 ? THREE.MathUtils.clamp(1.0 / Math.max(0.5, aspect), 1.0, 1.75) : 1.0;

    const spiralX = Math.sin(st.camOrbit) * st.camRadius;
    const spiralZ = Math.cos(st.camOrbit) * st.camRadius;
    const spiralY = st.camHeight;

    const viewAngle = st.camSpinOffset + lookSmoothRef.current.x * 0.16;
    const viewR = st.camRadius * distScale;
    const viewX = Math.sin(viewAngle) * viewR + Math.sin(t * 0.25) * 0.22;
    const viewZ = Math.cos(viewAngle) * viewR + Math.cos(t * 0.22) * 0.18;
    const viewY = st.camHeight + lookSmoothRef.current.y * 0.28 + Math.sin(t * 0.35) * 0.08;

    const cx = THREE.MathUtils.lerp(spiralX, viewX, st.photoViewBlend);
    const cy = THREE.MathUtils.lerp(spiralY, viewY, st.photoViewBlend);
    const cz = THREE.MathUtils.lerp(spiralZ, viewZ, st.photoViewBlend);

    camera.position.set(cx, cy, cz);
    camera.lookAt(0, st.camLookY, 0);
  });

  return (
    <>
      <color attach="background" args={["#02030a"]} />
      <fogExp2 attach="fog" args={["#02030a", 0.024]} />

      {/* Dark night ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[58, 64]} />
        <meshBasicMaterial color="#030805" />
      </mesh>

      {/* Starry night sky dome */}
      <points geometry={sceneAssets.starGeo}>
        <pointsMaterial color="#ffffff" size={0.32} fog={false} transparent opacity={0.92} />
      </points>

      {/* Moon */}
      <group ref={moonRef} position={[22, 22, -62]}>
        <mesh>
          <circleGeometry args={[3.4, 48]} />
          <meshBasicMaterial color="#fff6e0" fog={false} />
        </mesh>
        <mesh position={[0, 0, -0.2]}>
          <circleGeometry args={[6.4, 48]} />
          <meshBasicMaterial color="#fff2d0" transparent opacity={0.14} fog={false} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </group>

      {/* Blinking Heart-Shaped Flower Garden & White Border */}
      <points geometry={sceneAssets.gardenGeo} frustumCulled={false}>
        <shaderMaterial
          ref={gardenMatRef}
          uniforms={gardenUniforms}
          vertexShader={GARDEN_VERTEX_SHADER}
          fragmentShader={GARDEN_FRAGMENT_SHADER}
          vertexColors
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Floating Ambient Petals */}
      <points ref={petalPointsRef} geometry={sceneAssets.floatPetalGeo}>
        <pointsMaterial
          color="#ffc6e8"
          size={0.18}
          transparent
          opacity={0.55}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Hovering Additive-Glow Butterflies */}
      {sceneAssets.butterflies.map((b, i) => (
        <sprite
          key={`butterfly-${i}`}
          ref={(el) => {
            butterflyRefs.current[i] = el;
          }}
        >
          <spriteMaterial
            map={sceneAssets.butterflyTex}
            color={b.color}
            transparent
            opacity={0}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      ))}

      {/* GPU Flower Particles Forming Each Uploaded Photograph */}
      <points geometry={sceneAssets.photoGeo} frustumCulled={false}>
        <shaderMaterial
          ref={photoMatRef}
          uniforms={photoUniforms}
          vertexShader={PHOTO_PARTICLE_VERTEX_SHADER}
          fragmentShader={PHOTO_PARTICLE_FRAGMENT_SHADER}
          transparent
          depthWrite={false}
        />
      </points>
    </>
  );
}
