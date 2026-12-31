"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { createWordTexture } from "./textures";
import {
  sampleHappyNewYearTargets,
  samplePandaSurfaceTargets,
  sampleSorryTextTargets,
} from "./samplers";
import { ANIMATION_CONFIG } from "./animationConfig";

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
