"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { ChoreographyState } from "./ExperienceCanvas";

type Props = { choreography: React.MutableRefObject<ChoreographyState> };

const col = (hex: string) => new THREE.Color(hex);

// Smooth progression: #90D5FF sky -> warm pink/peach sunset -> lavender twilight -> moonlit night
const SKY = {
  skyBlue: [col("#90D5FF"), col("#90D5FF")],
  sunset: [col("#e9a0b8"), col("#ffd6c0")],
  twilight: [col("#8f7cc4"), col("#dcb6e0")],
  night: [col("#100e26"), col("#3d2d5c")],
};

function radialTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

// ==================== SKY, STARS, MOON, LIGHT HALOS, LIGHTING ====================

export function Atmosphere({ choreography }: Props) {
  const { scene } = useThree();
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const keyRef = useRef<THREE.DirectionalLight>(null);
  const moonRef = useRef<THREE.Group>(null);
  const moonMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const moonGlowRef = useRef<THREE.SpriteMaterial>(null);
  const starMatRef = useRef<THREE.PointsMaterial>(null);
  const textHaloRef = useRef<THREE.SpriteMaterial>(null);
  const pandaHaloRef = useRef<THREE.SpriteMaterial>(null);

  const assets = useMemo(() => {
    const glow = radialTexture();
    const skyUniforms = {
      uTop: { value: SKY.skyBlue[0].clone() },
      uHorizon: { value: SKY.skyBlue[1].clone() },
      uOpacity: { value: 0 },
    };
    const starPos = new Float32Array(420 * 3);
    for (let i = 0; i < 420; i++) {
      const theta = Math.random() * Math.PI * 2;
      const dist = 22 + Math.random() * 8;
      starPos[i * 3] = Math.cos(theta) * dist;
      starPos[i * 3 + 1] = Math.random() * 18 - 1;
      starPos[i * 3 + 2] = Math.sin(theta) * dist;
    }
    const stars = new THREE.BufferGeometry();
    stars.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    return { glow, skyUniforms, stars };
  }, []);

  useEffect(
    () => () => {
      assets.glow.dispose();
      assets.stars.dispose();
    },
    [assets]
  );

  const colors = useMemo(
    () => ({
      top: new THREE.Color(),
      horizon: new THREE.Color(),
      keyDay: col("#fff6ea"),
      keyWarm: col("#ffd9b0"),
      keyMoon: col("#dfe6ff"),
      keyCol: new THREE.Color(),
    }),
    []
  );

  useFrame((state) => {
    const c = choreography.current;
    const t = state.clock.elapsedTime;
    const s = c.sakuraProgress;
    const { top, horizon } = colors;

    const sunsetK = THREE.MathUtils.smoothstep(s, 0, 0.48);
    const twilightK = THREE.MathUtils.smoothstep(s, 0.48, 1);

    top
      .copy(SKY.skyBlue[0])
      .lerp(SKY.sunset[0], sunsetK)
      .lerp(SKY.twilight[0], twilightK)
      .lerp(SKY.night[0], c.night);
    horizon
      .copy(SKY.skyBlue[1])
      .lerp(SKY.sunset[1], sunsetK)
      .lerp(SKY.twilight[1], twilightK)
      .lerp(SKY.night[1], c.night);

    assets.skyUniforms.uTop.value.copy(top);
    assets.skyUniforms.uHorizon.value.copy(horizon);
    // Keep Sky Dome transparent during #90D5FF New Year opening so liquid-glass wave visualizer shines through cleanly
    assets.skyUniforms.uOpacity.value = THREE.MathUtils.smoothstep(s, 0.02, 0.35);

    if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(horizon);

    if (hemiRef.current) hemiRef.current.intensity = THREE.MathUtils.lerp(1.15, 0.85, c.night);
    if (keyRef.current) {
      keyRef.current.intensity = THREE.MathUtils.lerp(2.15, 1.55, c.night);
      colors.keyCol
        .copy(colors.keyDay)
        .lerp(colors.keyWarm, sunsetK)
        .lerp(colors.keyMoon, c.night);
      keyRef.current.color.copy(colors.keyCol);
    }

    // Gentle stars appear softly as twilight deepens into night
    if (starMatRef.current) {
      starMatRef.current.opacity = c.night * (0.7 + 0.15 * Math.sin(t * 1.3));
    }

    const aspect = state.size.width / Math.max(1, state.size.height);
    if (moonRef.current) {
      moonRef.current.position.x = Math.min(3.9, 3.9 * aspect * 0.6);
      moonRef.current.position.y = THREE.MathUtils.lerp(1.4, 3.1, c.night);
    }
    if (moonMatRef.current) moonMatRef.current.opacity = c.night;
    if (moonGlowRef.current) moonGlowRef.current.opacity = c.night * 0.5;
    if (textHaloRef.current) textHaloRef.current.opacity = c.hnyForm * (1 - c.hnyDissolve) * 0.24;
    if (pandaHaloRef.current) pandaHaloRef.current.opacity = c.pandaReveal * c.night * 0.3;
  });

  return (
    <>
      <hemisphereLight ref={hemiRef} args={["#eef8ff", "#78a5c4", 1.15]} />
      <directionalLight
        ref={keyRef}
        position={[4.2, 5.8, 5.5]}
        intensity={2.15}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-radius={4}
      />
      <directionalLight position={[-4.5, 2.8, -3.5]} intensity={1.25} color="#ffdcc4" />
      <directionalLight position={[0, -2.5, 4]} intensity={0.42} color="#ccebff" />

      <mesh renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[40, 32, 24]} />
        <shaderMaterial
          side={THREE.BackSide}
          transparent
          depthWrite={false}
          uniforms={assets.skyUniforms}
          vertexShader={/* glsl */ `
            varying float vH;
            void main() {
              vH = normalize(position).y;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={/* glsl */ `
            uniform vec3 uTop;
            uniform vec3 uHorizon;
            uniform float uOpacity;
            varying float vH;
            void main() {
              gl_FragColor = vec4(mix(uHorizon, uTop, smoothstep(-0.05, 0.32, vH)), uOpacity);
              #include <colorspace_fragment>
            }
          `}
        />
      </mesh>

      <points geometry={assets.stars}>
        <pointsMaterial
          ref={starMatRef}
          map={assets.glow}
          size={0.16}
          transparent
          opacity={0}
          depthWrite={false}
          fog={false}
        />
      </points>

      <group ref={moonRef} position={[4, 4.3, -15]}>
        <mesh>
          <circleGeometry args={[0.62, 48]} />
          <meshBasicMaterial
            ref={moonMatRef}
            color="#fff6e6"
            transparent
            opacity={0}
            fog={false}
            depthWrite={false}
          />
        </mesh>
        <sprite scale={[4.6, 4.6, 1]}>
          <spriteMaterial
            ref={moonGlowRef}
            map={assets.glow}
            color="#cfd4ff"
            transparent
            opacity={0}
            fog={false}
            depthWrite={false}
          />
        </sprite>
      </group>

      <sprite position={[0, 0.2, -1.4]} scale={[11, 6, 1]}>
        <spriteMaterial
          ref={textHaloRef}
          map={assets.glow}
          color="#d8f4ff"
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>
      <sprite position={[0, 0.6, -1.8]} scale={[5.5, 5.5, 1]}>
        <spriteMaterial
          ref={pandaHaloRef}
          map={assets.glow}
          color="#ffd3ea"
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>
    </>
  );
}

// ==================== FLOATING HEARTS ====================

const HEART_COUNT = 16;

function heartShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.75, 0, -0.55, 0.62, 0, 0.26);
  s.bezierCurveTo(0.55, 0.62, 0.75, 0, 0, -0.5);
  return s;
}

export function FloatingHearts({ choreography }: Props) {
  const fillRef = useRef<THREE.InstancedMesh>(null);
  const glowRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const geometry = useMemo(() => new THREE.ShapeGeometry(heartShape(), 16), []);
  const hearts = useMemo(
    () =>
      Array.from({ length: HEART_COUNT }, (_, i) => ({
        side: i % 2 === 0 ? -1 : 1,
        spread: Math.random(),
        z: -1.6 + Math.random() * 2,
        speed: 0.05 + Math.random() * 0.05,
        offset: i / HEART_COUNT,
        size: 0.11 + Math.random() * 0.1,
      })),
    []
  );

  useEffect(() => () => geometry.dispose(), [geometry]);

  useEffect(() => {
    const white = new THREE.Color("#fff4f8");
    const pink = new THREE.Color("#ff8fbf");
    for (let i = 0; i < HEART_COUNT; i++) {
      fillRef.current?.setColorAt(i, i % 5 === 0 ? white : pink);
      glowRef.current?.setColorAt(i, i % 5 === 0 ? white : pink);
    }
  }, []);

  useFrame((state) => {
    const fill = fillRef.current;
    const glow = glowRef.current;
    if (!fill || !glow) return;
    const amount = choreography.current.hearts;
    fill.visible = glow.visible = amount > 0.01;
    if (!fill.visible) return;

    const t = state.clock.elapsedTime;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const edge = THREE.MathUtils.clamp(aspect * 1.9, 1.0, 3.4);

    hearts.forEach((h, i) => {
      const life = (t * h.speed + h.offset) % 1;
      const size = h.size * Math.sin(life * Math.PI) * amount;
      const x =
        h.side * THREE.MathUtils.lerp(edge * 0.55, edge, h.spread) +
        Math.sin(t * 0.7 + i) * 0.18;
      dummy.position.set(x, -0.9 + life * 3.6, h.z);
      dummy.rotation.set(0, 0, Math.sin(t * 0.9 + i) * 0.2);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      fill.setMatrixAt(i, dummy.matrix);
      dummy.position.z -= 0.01;
      dummy.scale.setScalar(size * 1.45);
      dummy.updateMatrix();
      glow.setMatrixAt(i, dummy.matrix);
    });
    fill.instanceMatrix.needsUpdate = true;
    glow.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={glowRef} args={[geometry, undefined, HEART_COUNT]} frustumCulled={false}>
        <meshBasicMaterial
          transparent
          opacity={0.25}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </instancedMesh>
      <instancedMesh ref={fillRef} args={[geometry, undefined, HEART_COUNT]} frustumCulled={false}>
        <meshBasicMaterial transparent opacity={0.85} depthWrite={false} />
      </instancedMesh>
    </>
  );
}
