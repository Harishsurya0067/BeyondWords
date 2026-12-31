"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  createEyeIrisTexture,
  createFaceMaskTexture,
  createFurPBRTextures,
  createFurShellAlphaTexture,
  createPlacardTexture,
} from "./textures";
import type { ChoreographyState } from "./WordCloudEngine";
import { audioManager } from "@/lib/audio/AudioManager";
import { ANIMATION_CONFIG } from "./animationConfig";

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
