"use client";

import React, { useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import gsap from "gsap";
import { WordCloudEngine, type ChoreographyState } from "./WordCloudEngine";
import { RedPanda } from "./RedPanda";
import { AmbientSparkles } from "./AmbientSparkles";
import { SakuraGarden } from "./SakuraGarden";
import { audioManager } from "@/lib/audio/AudioManager";
import { ANIMATION_CONFIG } from "./animationConfig";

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
