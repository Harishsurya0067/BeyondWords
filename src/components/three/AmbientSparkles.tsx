"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { createSoftGlowTexture } from "./textures";
import type { ChoreographyState } from "./WordCloudEngine";
import { ANIMATION_CONFIG } from "./animationConfig";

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
