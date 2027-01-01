"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import type { PhotoDTO } from "@/lib/types";

interface FloatingFlowerPhotoViewerProps {
  photos: PhotoDTO[];
}

const FLOWER_COLORS = [
  "#ff4f8b",
  "#ffb03a",
  "#b45cff",
  "#4f8bff",
  "#ff7ad9",
  "#fff2c4",
  "#ffffff",
];

interface FlowerParticle {
  angle: number;
  orbitRx: number;
  orbitRy: number;
  orbitSpeed: number;
  size: number;
  shapeIdx: number;
  color: string;
  blinkPhase: number;
  blinkFreq: number;
  rot: number;
  rotSpeed: number;
  depth: number;
  bobAmp: number;
  bobFreq: number;
}

interface ButterflyParticle {
  angle: number;
  rx: number;
  ry: number;
  speed: number;
  flapFreq: number;
  size: number;
  color: string;
  bobPhase: number;
}

/**
 * Floating Flower Garden Photo Viewer
 * Renders one uploaded photo at a time floating with gentle 3D depth/parallax,
 * surrounded by animated glowing fairy-light flowers and fluttering butterflies.
 */
export function FloatingFlowerPhotoViewer({ photos }: FloatingFlowerPhotoViewerProps) {
  const [photoIdx, setPhotoIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [hovered, setHovered] = useState(false);
  const [manualPaused, setManualPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Smooth 3D cursor parallax tilt for the floating photo
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 120, damping: 22 });
  const smoothY = useSpring(mouseY, { stiffness: 120, damping: 22 });
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-9, 9]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [7, -7]);
  const shiftX = useTransform(smoothX, [-0.5, 0.5], [-12, 12]);
  const shiftY = useTransform(smoothY, [-0.5, 0.5], [-8, 8]);

  const count = photos.length;
  const activeIdx = count > 0 ? ((photoIdx % count) + count) % count : 0;
  const activePhoto = count > 0 ? photos[activeIdx] : null;
  const isPaused = hovered || manualPaused;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Automatic continuous transition to the next photo in uploaded order
  useEffect(() => {
    if (count <= 1 || isPaused) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setPhotoIdx((i) => (i + 1) % count);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [count, isPaused]);

  // Animated flower atlas + glowing butterflies orbiting the floating photo
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = stageRef.current;
    if (!canvas || !container || count === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Build 4 delicate multi-petal flower sprites (matching 5, 12, 8, and 6-petal styles)
    const buildFlowerSprites = (color: string) => {
      const shapes: Array<[number, number]> = [
        [5, 0.42],
        [12, 0.2],
        [8, 0.3],
        [6, 0.38],
      ];
      return shapes.map(([petals, widthRatio]) => {
        const off = document.createElement("canvas");
        off.width = 64;
        off.height = 64;
        const octx = off.getContext("2d")!;
        const cx = 32;
        const cy = 32;
        for (let k = 0; k < petals; k++) {
          octx.save();
          octx.translate(cx, cy);
          octx.rotate((k / petals) * Math.PI * 2);
          const grad = octx.createLinearGradient(0, 0, 0, -25);
          grad.addColorStop(0, "#ffffff");
          grad.addColorStop(0.35, color);
          grad.addColorStop(1, "rgba(255,255,255,0)");
          octx.fillStyle = grad;
          octx.beginPath();
          octx.moveTo(0, 0);
          octx.quadraticCurveTo(25 * widthRatio, -13, 0, -25);
          octx.quadraticCurveTo(-25 * widthRatio, -13, 0, 0);
          octx.fill();
          octx.restore();
        }
        octx.fillStyle = "#fff8dc";
        octx.beginPath();
        octx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        octx.fill();
        return off;
      });
    };

    const spriteCache = new Map<string, HTMLCanvasElement[]>();
    FLOWER_COLORS.forEach((c) => spriteCache.set(c, buildFlowerSprites(c)));

    const flowerCount = 54;
    const flowers: FlowerParticle[] = Array.from({ length: flowerCount }, (_, i) => {
      const ring = i < 32 ? 0 : 1;
      return {
        angle: (i / flowerCount) * Math.PI * 2 + Math.random() * 0.4,
        orbitRx: ring === 0 ? 0.34 + Math.random() * 0.12 : 0.41 + Math.random() * 0.08,
        orbitRy: ring === 0 ? 0.36 + Math.random() * 0.11 : 0.42 + Math.random() * 0.08,
        orbitSpeed: (ring === 0 ? 0.08 : -0.055) * (0.7 + Math.random() * 0.6),
        size: 15 + Math.random() * 16,
        shapeIdx: i % 4,
        color: FLOWER_COLORS[i % FLOWER_COLORS.length],
        blinkPhase: Math.random() * Math.PI * 2,
        blinkFreq: 1.6 + Math.random() * 2.2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.45,
        depth: 0.65 + Math.random() * 0.55,
        bobAmp: 4 + Math.random() * 8,
        bobFreq: 0.8 + Math.random() * 0.9,
      };
    });

    const butterflies: ButterflyParticle[] = Array.from({ length: 10 }, (_, i) => ({
      angle: (i / 10) * Math.PI * 2,
      rx: 0.32 + Math.random() * 0.14,
      ry: 0.32 + Math.random() * 0.12,
      speed: (i % 2 === 0 ? 1 : -1) * (0.18 + Math.random() * 0.18),
      flapFreq: 9 + Math.random() * 6,
      size: 9 + Math.random() * 5,
      color: FLOWER_COLORS[i % FLOWER_COLORS.length],
      bobPhase: Math.random() * Math.PI * 2,
    }));

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    let rafId = 0;
    const t0 = performance.now();

    const draw = (now: number) => {
      if (document.hidden) {
        rafId = window.requestAnimationFrame(draw);
        return;
      }

      const rect = container.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w > 0 && h > 0) {
        ctx.clearRect(0, 0, w, h);
        const t = reducedMotion ? 0 : (now - t0) / 1000;
        const cx = w / 2;
        const cy = h / 2;

        // Subtle pointer parallax offset for the surrounding flowers
        const px = smoothX.get() * 18;
        const py = smoothY.get() * 14;

        for (let i = 0; i < flowers.length; i++) {
          const f = flowers[i];
          const a = f.angle + t * f.orbitSpeed;
          const x = cx + Math.cos(a) * w * f.orbitRx + px * f.depth;
          const y =
            cy +
            Math.sin(a) * h * f.orbitRy +
            Math.sin(t * f.bobFreq + f.blinkPhase) * f.bobAmp +
            py * f.depth;
          const blink = 0.55 + 0.45 * Math.sin(t * f.blinkFreq + f.blinkPhase);
          const sprites = spriteCache.get(f.color);
          const sprite = sprites?.[f.shapeIdx];
          if (!sprite) continue;

          const drawSize = f.size * f.depth * (0.9 + blink * 0.16);
          ctx.save();
          ctx.globalAlpha = 0.45 + blink * 0.5;
          ctx.translate(x, y);
          ctx.rotate(f.rot + t * f.rotSpeed);
          ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
          ctx.restore();
        }

        // Delicate fluttering butterflies
        for (let i = 0; i < butterflies.length; i++) {
          const b = butterflies[i];
          const a = b.angle + t * b.speed;
          const bx = cx + Math.cos(a) * w * b.rx + px * 1.1;
          const by = cy + Math.sin(a) * h * b.ry + Math.sin(t * 1.4 + b.bobPhase) * 10 + py * 1.1;
          const flap = 0.35 + 0.65 * Math.abs(Math.sin(t * b.flapFreq));

          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(a + Math.PI / 2);
          ctx.globalAlpha = 0.78;
          ctx.fillStyle = b.color;
          ctx.shadowColor = b.color;
          ctx.shadowBlur = 8;

          // Left & right wings
          ctx.beginPath();
          ctx.ellipse(-b.size * 0.35 * flap, 0, b.size * 0.45 * flap, b.size * 0.62, -0.25, 0, Math.PI * 2);
          ctx.ellipse(b.size * 0.35 * flap, 0, b.size * 0.45 * flap, b.size * 0.62, 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [count, reducedMotion, smoothX, smoothY]);

  if (!activePhoto) return null;

  const goPrev = () => {
    if (count <= 1) return;
    setDirection(-1);
    setPhotoIdx((i) => (i - 1 + count) % count);
  };

  const goNext = () => {
    if (count <= 1) return;
    setDirection(1);
    setPhotoIdx((i) => (i + 1) % count);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    mouseX.set(nx);
    mouseY.set(ny);
  };

  const handlePointerLeave = () => {
    setHovered(false);
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <div
      ref={stageRef}
      onMouseEnter={() => setHovered(true)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative mb-5 mx-auto w-full max-w-[820px] min-h-[290px] sm:min-h-[380px] flex flex-col items-center justify-center py-4 px-6 select-none"
      style={{ perspective: "1200px" }}
    >
      {/* Orbiting Fairy-Light Flowers & Fluttering Butterflies */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full z-0"
      />

      {/* Single Floating 3D-Perspective Photo (preserving original aspect ratio & uncropped quality) */}
      <motion.div
        style={
          reducedMotion
            ? undefined
            : {
                rotateX,
                rotateY,
                x: shiftX,
                y: shiftY,
                transformStyle: "preserve-3d",
              }
        }
        animate={
          reducedMotion
            ? undefined
            : {
                y: [0, -7, 0],
                rotateZ: [-0.6, 0.6, -0.6],
              }
        }
        transition={{
          duration: 6.2,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="relative z-10 flex flex-col items-center"
      >
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={activePhoto.id}
            custom={direction}
            initial={{
              opacity: 0,
              scale: 0.88,
              y: 26,
              x: direction > 0 ? 42 : -42,
              rotateX: 8,
              filter: "blur(6px)",
            }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              x: 0,
              rotateX: 0,
              filter: "blur(0px)",
            }}
            exit={{
              opacity: 0,
              scale: 0.9,
              y: -22,
              x: direction > 0 ? -42 : 42,
              rotateX: -6,
              filter: "blur(6px)",
            }}
            transition={{ duration: 0.68, ease: [0.22, 1, 0.36, 1] }}
            className="relative overflow-hidden rounded-[22px] border-2 border-white/95 bg-white/85 p-1.5 shadow-[0_22px_56px_rgba(255,95,165,0.22),0_10px_28px_rgba(11,14,20,0.12)]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activePhoto.url}
              alt={activePhoto.caption || `Memory ${activeIdx + 1}`}
              className="block w-auto h-auto max-w-[min(82vw,520px)] max-h-[42vh] rounded-[16px] object-contain"
            />
            {activePhoto.caption && (
              <p className="mt-1.5 px-3 py-1 text-xs sm:text-sm font-medium text-[#0b0e14]/85 bg-white/75 rounded-b-[14px]">
                {activePhoto.caption}
              </p>
            )}
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {/* Previous / Next Navigation & Auto-Transition Pause Controls */}
      {count > 1 && (
        <div className="relative z-10 mt-4 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous photo"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/80 hover:bg-white text-[#0b0e14] shadow-sm transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-1.5 rounded-full bg-white/65 px-2.5 py-1.5 backdrop-blur-sm">
            {photos.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setDirection(idx >= activeIdx ? 1 : -1);
                  setPhotoIdx(idx);
                }}
                aria-label={`Go to photo ${idx + 1}`}
                className={[
                  "h-1.5 rounded-full transition-all cursor-pointer",
                  idx === activeIdx
                    ? "w-4 bg-[#ff4f97]"
                    : "w-1.5 bg-[#0b0e14]/25 hover:bg-[#0b0e14]/45",
                ].join(" ")}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={goNext}
            aria-label="Next photo"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/80 hover:bg-white text-[#0b0e14] shadow-sm transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setManualPaused((p) => !p)}
            aria-label={isPaused ? "Resume slideshow" : "Pause slideshow"}
            title={isPaused ? "Resume auto-advance" : "Pause auto-advance"}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/80 hover:bg-white text-[#0b0e14]/80 shadow-sm transition cursor-pointer"
          >
            {isPaused ? (
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      )}
    </div>
  );
}
