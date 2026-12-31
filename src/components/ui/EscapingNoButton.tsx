"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SadFaceIcon } from "./FaceBadges";
import { audioManager } from "@/lib/audio/AudioManager";

interface EscapingNoButtonProps {
  protectedRefs: Array<React.RefObject<HTMLElement | null>>;
  resetKey: string;
}

interface RectBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const VIEWPORT_MARGIN = 30;
const TRIGGER_RADIUS = 135;
const OVERLAP_PAD = 20;

function overlaps(a: RectBox, b: RectBox, pad = OVERLAP_PAD): boolean {
  return !(
    a.right + pad < b.left ||
    a.left - pad > b.right ||
    a.bottom + pad < b.top ||
    a.top - pad > b.bottom
  );
}

/**
 * Light-pink capsule NO button with a sad face inside.
 * - Initially visible beside the YES button.
 * - Continuously evades the real mouse cursor smoothly using GPU transform.
 * - Never leaves the viewport, never overlaps protected UI elements.
 * - Never allows a successful mouse click.
 */
export function EscapingNoButton({ protectedRefs, resetKey }: EscapingNoButtonProps) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [escaped, setEscaped] = useState(false);
  const [mounted, setMounted] = useState(false);

  const posRef = useRef({ x: 0, y: 0, w: 96, h: 40 });
  const lastEscapeAt = useRef(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Reset gracefully back beside YES button when moving to a new YES/NO question
  useEffect(() => {
    setEscaped(false);
    if (btnRef.current) {
      btnRef.current.style.transform = "translate3d(0px, 0px, 0px)";
    }
  }, [resetKey]);

  const getProtectedBoxes = useCallback((): RectBox[] => {
    const boxes: RectBox[] = [];
    for (const ref of protectedRefs) {
      if (ref.current) {
        const r = ref.current.getBoundingClientRect();
        boxes.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      }
    }
    // Keep a gentle upper-center safe zone for the red panda's face and "SORRY" sign
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    boxes.push({
      left: vw * 0.34,
      top: 0,
      right: vw * 0.66,
      bottom: vh * 0.42,
    });
    return boxes;
  }, [protectedRefs]);

  const dodgeFrom = useCallback(
    (cursorX: number, cursorY: number, forceJump = false) => {
      const btn = btnRef.current;
      if (!btn) return;

      const now = performance.now();
      if (!forceJump && now - lastEscapeAt.current < 48) return;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const rect = btn.getBoundingClientRect();
      const w = rect.width || 96;
      const h = rect.height || 40;
      const currentX = rect.left;
      const currentY = rect.top;
      const cx = currentX + w / 2;
      const cy = currentY + h / 2;

      const dx = cx - cursorX;
      const dy = cy - cursorY;
      const dist = Math.hypot(dx, dy);

      if (!forceJump && dist > TRIGGER_RADIUS) return;
      lastEscapeAt.current = now;
      void audioManager.playSfx("cursor_whoosh");

      const protectedBoxes = getProtectedBoxes();

      // Primary escape direction: directly away from the approaching cursor
      let ux = dist > 1 ? dx / dist : Math.random() - 0.5;
      let uy = dist > 1 ? dy / dist : Math.random() - 0.5;
      const norm = Math.hypot(ux, uy) || 1;
      ux /= norm;
      uy /= norm;

      const minX = VIEWPORT_MARGIN;
      const maxX = Math.max(VIEWPORT_MARGIN, vw - w - VIEWPORT_MARGIN);
      const minY = VIEWPORT_MARGIN;
      const maxY = Math.max(VIEWPORT_MARGIN, vh - h - VIEWPORT_MARGIN);

      const candidates: Array<{ x: number; y: number; score: number }> = [];

      // Try directional escape candidates first
      const stepDist = forceJump ? 260 : 190;
      for (let angleOffset = -1.2; angleOffset <= 1.21; angleOffset += 0.3) {
        const baseAng = Math.atan2(uy, ux) + angleOffset;
        for (const mult of [0.85, 1.15, 1.55]) {
          const tx = Math.min(maxX, Math.max(minX, currentX + Math.cos(baseAng) * stepDist * mult));
          const ty = Math.min(maxY, Math.max(minY, currentY + Math.sin(baseAng) * stepDist * mult));
          const box: RectBox = { left: tx, top: ty, right: tx + w, bottom: ty + h };
          const hasOverlap = protectedBoxes.some((b) => overlaps(box, b));
          if (!hasOverlap) {
            const newDist = Math.hypot(tx + w / 2 - cursorX, ty + h / 2 - cursorY);
            const moveDist = Math.hypot(tx - currentX, ty - currentY);
            candidates.push({
              x: tx,
              y: ty,
              score: newDist * 1.6 + moveDist * 0.25 - Math.abs(angleOffset) * 35,
            });
          }
        }
      }

      // Corner & perimeter safe fallbacks so it can NEVER get trapped against a wall
      const safeSpots: Array<[number, number]> = [
        [minX, minY + 90],
        [maxX, minY + 90],
        [minX, maxY - 20],
        [maxX, maxY - 20],
        [minX + 60, vh * 0.56],
        [maxX - 60, vh * 0.56],
        [vw * 0.14, vh * 0.72],
        [vw * 0.82, vh * 0.72],
      ];

      for (const [sx, sy] of safeSpots) {
        const tx = Math.min(maxX, Math.max(minX, sx));
        const ty = Math.min(maxY, Math.max(minY, sy));
        const box: RectBox = { left: tx, top: ty, right: tx + w, bottom: ty + h };
        if (!protectedBoxes.some((b) => overlaps(box, b))) {
          const newDist = Math.hypot(tx + w / 2 - cursorX, ty + h / 2 - cursorY);
          candidates.push({ x: tx, y: ty, score: newDist * 1.3 });
        }
      }

      let targetX = currentX;
      let targetY = currentY;
      if (candidates.length > 0) {
        candidates.sort((a, b) => b.score - a.score);
        targetX = candidates[0].x;
        targetY = candidates[0].y;
      } else {
        targetX = cursorX < vw / 2 ? maxX : minX;
        targetY = cursorY < vh / 2 ? maxY : minY;
      }

      posRef.current = { x: targetX, y: targetY, w, h };

      if (!escaped) {
        setEscaped(true);
        // Set immediately from anchor's current position before transitioning so flight starts seamlessly
        requestAnimationFrame(() => {
          if (btnRef.current) {
            btnRef.current.style.transform = `translate3d(${Math.round(targetX)}px, ${Math.round(targetY)}px, 0)`;
          }
        });
      } else {
        btn.style.transform = `translate3d(${Math.round(targetX)}px, ${Math.round(targetY)}px, 0)`;
      }
    },
    [escaped, getProtectedBoxes]
  );

  // Track actual mouse pointer continuously across viewport
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      dodgeFrom(e.clientX, e.clientY, false);
    };

    const onResize = () => {
      if (!escaped || !btnRef.current) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const { w, h } = posRef.current;
      const clampedX = Math.min(Math.max(VIEWPORT_MARGIN, posRef.current.x), Math.max(VIEWPORT_MARGIN, vw - w - VIEWPORT_MARGIN));
      const clampedY = Math.min(Math.max(VIEWPORT_MARGIN, posRef.current.y), Math.max(VIEWPORT_MARGIN, vh - h - VIEWPORT_MARGIN));
      posRef.current.x = clampedX;
      posRef.current.y = clampedY;
      btnRef.current.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0)`;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
    };
  }, [dodgeFrom, escaped]);

  const blockClickAndEscape = (e: React.SyntheticEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    void audioManager.playSfx("button_no");
    const mouseEvent = e.nativeEvent as MouseEvent;
    const cx = typeof mouseEvent.clientX === "number" ? mouseEvent.clientX : window.innerWidth / 2;
    const cy = typeof mouseEvent.clientY === "number" ? mouseEvent.clientY : window.innerHeight / 2;
    dodgeFrom(cx, cy, true);
  };

  const buttonEl = (
    <button
      ref={btnRef}
      type="button"
      onPointerEnter={blockClickAndEscape}
      onMouseEnter={blockClickAndEscape}
      onPointerDown={blockClickAndEscape}
      onTouchStart={blockClickAndEscape}
      onMouseDown={blockClickAndEscape}
      onClick={blockClickAndEscape}
      aria-label="No — shyly runs away"
      className={[
        "no-capsule inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold tracking-wide cursor-pointer whitespace-nowrap",
        escaped
          ? "fixed left-0 top-0 z-40 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          : "relative transition-transform duration-200 ease-out",
      ].join(" ")}
      style={
        escaped
          ? {
              transform: `translate3d(${Math.round(posRef.current.x)}px, ${Math.round(posRef.current.y)}px, 0)`,
            }
          : undefined
      }
    >
      <SadFaceIcon className="w-4 h-4 shrink-0" />
      <span>NO</span>
    </button>
  );

  return (
    <div ref={anchorRef} className="inline-flex items-center justify-center min-w-[84px] min-h-[38px]">
      {escaped && mounted ? (
        <>
          <span className="inline-block w-[84px] h-[38px]" aria-hidden="true" />
          {createPortal(buttonEl, document.body)}
        </>
      ) : (
        buttonEl
      )}
    </div>
  );
}
