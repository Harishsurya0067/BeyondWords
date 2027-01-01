"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import gsap from "gsap";
import type { PhotoDTO } from "@/lib/types";

interface FloatingFlowerGarden3DProps {
  photos: PhotoDTO[];
  activePhotoIndex: number;
  paused: boolean;
  onActivePhotoIndexChange: (index: number) => void;
  onAllPhotosViewed?: () => void;
  onUserInteract?: () => void;
}

const HEART_SIZE = 6.2;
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
 * full-scale 3D sculptural flower-particle buffers with curved depth relief.
 */
function sampleImageToParticleData(
  img: HTMLImageElement,
  particleCount: number
): SampledPhotoData {
  const gridW = 192;
  const rawAspect = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
  const gridH = Math.max(48, Math.round(gridW / Math.max(0.25, Math.min(4, rawAspect))));

  const off = document.createElement("canvas");
  off.width = gridW;
  off.height = gridH;
  const ctx = off.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, gridW, gridH);
  const px = ctx.getImageData(0, 0, gridW, gridH).data;

  const targets = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);

  const PIC_MAX_H = 5.4;
  const PIC_MAX_W = 8.6;
  let planeW = PIC_MAX_H * rawAspect;
  let planeH = PIC_MAX_H;
  if (planeW > PIC_MAX_W) {
    planeW = PIC_MAX_W;
    planeH = PIC_MAX_W / Math.max(0.25, rawAspect);
  }

  const centerY = 3.55;

  for (let n = 0; n < particleCount; n++) {
    const gx = (n * 0.61803398875) % 1;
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

    const xPos = (u - 0.5) * planeW;
    const yPos = centerY + (0.5 - v) * planeH;
    // Gentle 3D curved arc + luminance relief so orbiting reveals true volumetric depth
    const arcCurve = Math.cos((u - 0.5) * 1.45) * 0.42 - 0.25;
    const depthZ = arcCurve + (lum - 0.5) * 0.34 + (((n * 13.37) % 1) - 0.5) * 0.1;

    targets[n * 3] = xPos;
    targets[n * 3 + 1] = yPos;
    targets[n * 3 + 2] = depthZ;

    const boost = lum < 0.08 ? 0.12 : 1.0;
    colors[n * 3] = Math.min(1, r * 1.08 + boost * 0.04);
    colors[n * 3 + 1] = Math.min(1, g * 1.08 + boost * 0.04);
    colors[n * 3 + 2] = Math.min(1, b * 1.08 + boost * 0.05);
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
    p.x += sin(uTime * 0.8 + aDat.z * 25.0) * 0.05;
    p.z += cos(uTime * 0.7 + aDat.z * 19.0) * 0.05;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aDat.x * uScale / max(0.5, -mv.z), 2.2, 74.0);

    float slot = floor(uTime * ${BLINK_SPEED.toFixed(1)} * (0.7 + aDat.z) + aDat.z * 50.0);
    float on = step(0.45, hash(slot * 13.1 + aDat.z * 91.7));
    float rim = step(0.5, aDat.w);
    float blink = mix(0.08 + 0.9 * on, 0.94 + 0.14 * sin(uTime * 3.0 + aDat.z * 20.0), rim);
    float meadowDim = aDat.w < -0.5 ? 0.62 : 1.0;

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
    vec3 restPos = position;

    float swirlAngle = aDat.w * 6.2831 + uTime * (0.45 + aDat.z * 0.4);
    float swirlR = 1.6 + aDat.z * 5.2;
    vec3 swirlPos = vec3(
      cos(swirlAngle) * swirlR,
      1.8 + aDat.z * 4.2 + sin(uTime * 1.4 + aDat.w * 8.0) * 0.5,
      sin(swirlAngle) * swirlR * 0.85
    );

    float liftEased = smoothstep(aDat.z * 0.25, aDat.z * 0.25 + 0.75, uLift);
    vec3 cloudPos = mix(restPos, swirlPos, liftEased);

    float formW = smoothstep(aDat.z * 0.36, aDat.z * 0.36 + 0.64, uAssemble);
    float formEased = formW * formW * (3.0 - 2.0 * formW);

    float midFlight = sin(formEased * 3.14159265);
    vec3 arcOffset = vec3(
      sin(aDat.w * 12.0 + uTime * 1.8) * 1.25,
      midFlight * 1.4,
      cos(aDat.w * 9.0 - uTime * 1.5) * 1.3
    ) * midFlight;

    vec3 finalPos = mix(cloudPos, aTarget, formEased) + arcOffset;
    finalPos.z += sin(aTarget.x * 1.0 - uTime * 1.5) * 0.09 * formEased;

    vec4 mv = modelViewMatrix * vec4(finalPos, 1.0);
    gl_Position = projectionMatrix * mv;

    float ptSize = mix(0.26 + aDat.z * 0.14, aDat.x, formEased);
    gl_PointSize = clamp(ptSize * uScale / max(0.5, -mv.z), 2.5, 44.0);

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
    gl_FragColor = vec4(vCol * (0.9 + 0.16 * t.rgb), a);
  }
`;

export function FloatingFlowerGarden3D({
  photos,
  activePhotoIndex,
  paused,
  onActivePhotoIndexChange,
  onAllPhotosViewed,
  onUserInteract,
}: FloatingFlowerGarden3DProps) {
  const { camera, size, gl, pointer } = useThree();
  const isCompact = size.width < 768;

  const gardenMatRef = useRef<THREE.ShaderMaterial>(null);
  const photoMatRef = useRef<THREE.ShaderMaterial>(null);
  const photoGeoRef = useRef<THREE.BufferGeometry | null>(null);
  const moonRef = useRef<THREE.Group>(null);
  const butterflyRefs = useRef<Array<THREE.Sprite | null>>([]);
  const petalPointsRef = useRef<THREE.Points>(null);
  const orbitControlsRef = useRef<OrbitControlsImpl | null>(null);

  const sampleCacheRef = useRef<Map<string, SampledPhotoData>>(new Map());
  const loadedFlagsRef = useRef<Set<string>>(new Set());

  const onPhotoChangeRef = useRef(onActivePhotoIndexChange);
  onPhotoChangeRef.current = onActivePhotoIndexChange;
  const onAllViewedRef = useRef(onAllPhotosViewed);
  onAllViewedRef.current = onAllPhotosViewed;
  const onUserInteractRef = useRef(onUserInteract);
  onUserInteractRef.current = onUserInteract;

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
    photoViewBlend: 0,
    camSpinOffset: 0,
  });

  const [controlsEnabled, setControlsEnabled] = useState(false);
  const [finishedNatural, setFinishedNatural] = useState(false);
  const userDraggingRef = useRef(false);

  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const photoCycleTimerRef = useRef<number | null>(null);
  const introDoneRef = useRef(false);
  const lookSmoothRef = useRef({ x: 0, y: 0 });

  const photoParticleCount = isCompact ? 5400 : 11200;

  const sceneAssets = useMemo(() => {
    const flowerTex = createFlowerAtlasTexture();
    const butterflyTex = createButterflyTexture();

    // Full 360° upper sky stars dome
    const starCount = isCompact ? 1800 : 3200;
    const starArr = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(92);
      v.y = Math.abs(v.y) + 2.5;
      starArr[i * 3] = v.x;
      starArr[i * 3 + 1] = v.y;
      starArr[i * 3 + 2] = v.z;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starArr, 3));

    const borderCount = 520;
    const innerCount = isCompact ? 2200 : 4200;
    const meadowCount = isCompact ? 1800 : 3600;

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
        hx * s + (Math.random() - 0.5) * 0.24,
        0.3,
        hz * s + (Math.random() - 0.5) * 0.24,
        "#ffffff",
        0.55,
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
        0.15 + Math.random() * 0.32,
        z,
        FLOWER_COLORS[placedInner % FLOWER_COLORS.length],
        0.34 + Math.random() * 0.24,
        0
      );
      placedInner++;
    }

    let placedMeadow = 0;
    while (placedMeadow < meadowCount) {
      const a = Math.random() * Math.PI * 2;
      const r = HEART_SIZE * 1.25 + Math.random() * 28;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (inHeart(x, z)) continue;
      pushFlower(
        x,
        0.14 + Math.random() * 0.22,
        z,
        FLOWER_COLORS[placedMeadow % FLOWER_COLORS.length],
        0.32 + Math.random() * 0.18,
        -1
      );
      placedMeadow++;
    }

    const gardenGeo = new THREE.BufferGeometry();
    gardenGeo.setAttribute("position", new THREE.Float32BufferAttribute(gPos, 3));
    gardenGeo.setAttribute("color", new THREE.Float32BufferAttribute(gCol, 3));
    gardenGeo.setAttribute("aDat", new THREE.Float32BufferAttribute(gDat, 4));

    const butterflyCount = isCompact ? 38 : 70;
    const butterflies = Array.from({ length: butterflyCount }, (_, i) => ({
      r: 1.0 + Math.random() * HEART_SIZE * 1.05,
      a: Math.random() * Math.PI * 2,
      h: 1.3 + Math.random() * 1.7,
      sp: (i % 2 === 0 ? 1 : -1) * (0.2 + Math.random() * 0.38),
      flapFreq: 11 + Math.random() * 7,
      color: FLOWER_COLORS[i % FLOWER_COLORS.length],
    }));

    // Floating 3D blossom petals across foreground, midground & background
    const floatPetalCount = 280;
    const floatPos = new Float32Array(floatPetalCount * 3);
    const floatSeed = new Float32Array(floatPetalCount);
    for (let i = 0; i < floatPetalCount; i++) {
      floatPos[i * 3] = (Math.random() - 0.5) * 26;
      floatPos[i * 3 + 1] = Math.random() * 10;
      floatPos[i * 3 + 2] = (Math.random() - 0.5) * 24;
      floatSeed[i] = Math.random() * 6.28;
    }
    const floatPetalGeo = new THREE.BufferGeometry();
    floatPetalGeo.setAttribute("position", new THREE.BufferAttribute(floatPos, 3));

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

      pTarget[i * 3] = pStart[i * 3];
      pTarget[i * 3 + 1] = 3.55 + (Math.random() - 0.5) * 3.0;
      pTarget[i * 3 + 2] = 0;

      colorTmp.set(FLOWER_COLORS[i % FLOWER_COLORS.length]);
      pGardenCol[i * 3] = colorTmp.r;
      pGardenCol[i * 3 + 1] = colorTmp.g;
      pGardenCol[i * 3 + 2] = colorTmp.b;

      pPhotoCol[i * 3] = colorTmp.r;
      pPhotoCol[i * 3 + 1] = colorTmp.g;
      pPhotoCol[i * 3 + 2] = colorTmp.b;

      pDat[i * 4] = 0.132 + Math.random() * 0.048;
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

  // Initial Hyperframe Sequence: Spiral 360° Descent -> Garden Illumination -> Lift-off -> Frame both Heart Garden & First Photo
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (timelineRef.current) timelineRef.current.kill();
    introDoneRef.current = false;
    setFinishedNatural(false);
    setControlsEnabled(false);

    const st = seqState.current;

    if (prefersReduced) {
      gsap.set(st, {
        gardenGlow: 1,
        camOrbit: 0,
        camRadius: 10.6,
        camHeight: 4.35,
        camLookY: 2.55,
        photoViewBlend: 1,
        lift: photos.length > 0 ? 1 : 0,
        assemble: photos.length > 0 ? 1 : 0,
        photoOpacity: photos.length > 0 ? 1 : 0,
      });
      if (photos[0]) applyPhotoToBuffers(photos[0].url);
      introDoneRef.current = true;
      setControlsEnabled(true);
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
      camLookY: 0.5,
      photoViewBlend: 0,
      camSpinOffset: 0,
    });

    const tl = gsap.timeline();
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
        camRadius: 10.6,
        camHeight: 2.2,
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
            camRadius: 10.6,
            camHeight: 4.35,
            camLookY: 2.55,
            duration: 2.4,
            ease: "power3.inOut",
          },
          6.2
        )
        .to(
          st,
          {
            assemble: 1,
            duration: 2.5,
            ease: "power3.out",
            onComplete: () => {
              introDoneRef.current = true;
              setControlsEnabled(true);
            },
          },
          7.6
        );
    } else {
      tl.call(
        () => {
          introDoneRef.current = true;
          setControlsEnabled(true);
        },
        undefined,
        6.2
      );
    }

    timelineRef.current = tl;
    return () => {
      tl.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dissolve -> Orbit & Dolly Out -> Form Next Photo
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

    if (prefersReduced) {
      applyPhotoToBuffers(targetPhoto.url);
      gsap.set(st, { lift: 1, assemble: 1, photoOpacity: 1, photoViewBlend: 1 });
      return;
    }

    setControlsEnabled(false);
    const nextTl = gsap.timeline({
      onComplete: () => {
        setControlsEnabled(true);
      },
    });
    nextTl
      .to(st, {
        assemble: 0,
        camRadius: 12.6,
        camSpinOffset: 0.42,
        duration: 1.45,
        ease: "power2.in",
      })
      .call(() => {
        applyPhotoToBuffers(targetPhoto.url);
      })
      .to(st, {
        camRadius: 10.6,
        camHeight: 4.35,
        camLookY: 2.55,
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

  // Continuous auto-advance; finishes naturally back into heart garden after last photograph
  useEffect(() => {
    if (photos.length === 0 || paused) {
      if (photoCycleTimerRef.current !== null) {
        window.clearInterval(photoCycleTimerRef.current);
        photoCycleTimerRef.current = null;
      }
      return;
    }

    const timer = window.setInterval(() => {
      if (!introDoneRef.current || pausedRef.current || userDraggingRef.current) return;
      const isLast = prevPhotoIdxRef.current >= photos.length - 1;
      if (isLast) {
        if (!finishedNatural) {
          setFinishedNatural(true);
          onAllViewedRef.current?.();
          const st = seqState.current;
          if (timelineRef.current) timelineRef.current.kill();
          timelineRef.current = gsap
            .timeline()
            .to(st, { assemble: 0, duration: 1.8, ease: "power2.inOut" })
            .to(
              st,
              {
                lift: 0,
                photoOpacity: 0,
                camRadius: 10.8,
                camHeight: 2.8,
                camLookY: 0.8,
                duration: 2.2,
                ease: "power2.inOut",
              },
              0.8
            );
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

  // Sync OrbitControls target cleanly whenever controls enable
  useEffect(() => {
    if (controlsEnabled && orbitControlsRef.current) {
      orbitControlsRef.current.target.set(0, seqState.current.camLookY, 0);
      orbitControlsRef.current.update();
    }
  }, [controlsEnabled]);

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

    sceneAssets.butterflies.forEach((b, i) => {
      const sprite = butterflyRefs.current[i];
      if (!sprite) return;
      const a = b.a + t * b.sp;
      sprite.position.set(
        Math.cos(a) * b.r,
        b.h + Math.sin(t * 1.3 + b.a) * 0.28 + st.lift * 0.5,
        Math.sin(a) * b.r
      );
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(t * b.flapFreq));
      sprite.scale.set(0.38 * flap, 0.32, 1);
      (sprite.material as THREE.SpriteMaterial).opacity = st.gardenGlow * 0.94;
    });

    if (petalPointsRef.current) {
      const attr = sceneAssets.floatPetalGeo.getAttribute("position") as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < sceneAssets.floatPetalCount; i++) {
        const s = sceneAssets.floatSeed[i];
        arr[i * 3 + 1] = ((sceneAssets.floatPos[i * 3 + 1] + t * 0.28 + s) % 10.5) - 0.2;
        arr[i * 3] = sceneAssets.floatPos[i * 3] + Math.sin(t * 0.55 + s) * 0.5;
      }
      attr.needsUpdate = true;
    }

    if (moonRef.current) {
      moonRef.current.lookAt(camera.position);
    }

    // Only programmatically position camera during automated spiral descent / transitions (hand off to OrbitControls once settled)
    if (!controlsEnabled) {
      lookSmoothRef.current.x = THREE.MathUtils.lerp(lookSmoothRef.current.x, pointer.x, dt * 3.0);
      lookSmoothRef.current.y = THREE.MathUtils.lerp(lookSmoothRef.current.y, pointer.y, dt * 3.0);

      const aspect = size.width / Math.max(1, size.height);
      const distScale = aspect < 1 ? THREE.MathUtils.clamp(1.0 / Math.max(0.5, aspect), 1.0, 1.7) : 1.0;

      const spiralX = Math.sin(st.camOrbit) * st.camRadius;
      const spiralZ = Math.cos(st.camOrbit) * st.camRadius;
      const spiralY = st.camHeight;

      const viewAngle = st.camSpinOffset + lookSmoothRef.current.x * 0.14;
      const viewR = st.camRadius * distScale;
      const viewX = Math.sin(viewAngle) * viewR + Math.sin(t * 0.25) * 0.18;
      const viewZ = Math.cos(viewAngle) * viewR + Math.cos(t * 0.22) * 0.14;
      const viewY = st.camHeight + lookSmoothRef.current.y * 0.22;

      const cx = THREE.MathUtils.lerp(spiralX, viewX, st.photoViewBlend);
      const cy = THREE.MathUtils.lerp(spiralY, viewY, st.photoViewBlend);
      const cz = THREE.MathUtils.lerp(spiralZ, viewZ, st.photoViewBlend);

      camera.position.set(cx, cy, cz);
      camera.lookAt(0, st.camLookY, 0);
    }
  });

  return (
    <>
      <color attach="background" args={["#02030a"]} />
      <fogExp2 attach="fog" args={["#02030a", 0.021]} />

      <OrbitControls
        ref={orbitControlsRef}
        enabled={controlsEnabled}
        enableDamping
        dampingFactor={0.055}
        enablePan={false}
        minDistance={5.5}
        maxDistance={22}
        minPolarAngle={0.22}
        maxPolarAngle={Math.PI * 0.49}
        rotateSpeed={0.68}
        zoomSpeed={0.8}
        onStart={() => {
          userDraggingRef.current = true;
          onUserInteractRef.current?.();
        }}
        onEnd={() => {
          userDraggingRef.current = false;
        }}
      />

      {/* Full-page dark night meadow floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[72, 64]} />
        <meshBasicMaterial color="#030805" />
      </mesh>

      {/* 360° starry night sky dome */}
      <points geometry={sceneAssets.starGeo}>
        <pointsMaterial color="#ffffff" size={0.34} fog={false} transparent opacity={0.94} />
      </points>

      {/* Glowing Moon */}
      <group ref={moonRef} position={[22, 22, -62]}>
        <mesh>
          <circleGeometry args={[3.6, 48]} />
          <meshBasicMaterial color="#fff6e0" fog={false} />
        </mesh>
        <mesh position={[0, 0, -0.2]}>
          <circleGeometry args={[7.2, 48]} />
          <meshBasicMaterial
            color="#fff2d0"
            transparent
            opacity={0.16}
            fog={false}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Blinking Heart Flower Garden & White Border */}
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

      {/* 3D Floating Petals across Depth Layers */}
      <points ref={petalPointsRef} geometry={sceneAssets.floatPetalGeo}>
        <pointsMaterial
          color="#ffc6e8"
          size={0.2}
          transparent
          opacity={0.62}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Hovering Butterflies */}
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

      {/* Sculpted 3D Flower Particles Assembling Into Each Uploaded Photograph */}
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
