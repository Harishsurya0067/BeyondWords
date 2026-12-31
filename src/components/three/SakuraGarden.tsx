"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { ChoreographyState } from "./WordCloudEngine";
import { ANIMATION_CONFIG } from "./animationConfig";

interface SakuraGardenProps {
  choreography: React.MutableRefObject<ChoreographyState>;
}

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
