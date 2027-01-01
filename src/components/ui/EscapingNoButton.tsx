"use client";

import React, { useEffect, useRef } from "react";
import { SadFaceIcon } from "./FaceBadges";
import { audioManager } from "@/lib/audio/AudioManager";

interface EscapingNoButtonProps {
  protectedRefs: Array<React.RefObject<HTMLElement | null>>;
  resetKey: string;
  disabled?: boolean;
  onDodgingChange?: (dodging: boolean) => void;
  onSelectNo?: () => void;
}

const TRIGGER_RADIUS = 128;
const RESET_AFTER_MS = 35_000; // Returns cleanly to initial placement after 35 seconds, stays constant, and becomes clickable

/**
 * Light-pink capsule NO button with a sad face inside.
 * - Moves smoothly in all directions away from approaching cursor for up to 35 seconds.
 * - Clamped safely within the viewport and away from the YES button.
 * - After 35 seconds, returns to its initial resting place, stays constant, and allows clicking NO.
 * - Repeats cleanly for every new question (resetKey).
 */
export function EscapingNoButton({
  protectedRefs,
  resetKey,
  disabled = false,
  onDodgingChange,
  onSelectNo,
}: EscapingNoButtonProps) {
  const btnRef = useRef<HTMLButtonElement>(null);

  const offsetRef = useRef({ x: 0, y: 0, vx: 0, vy: 0 });
  const cursorRef = useRef({ x: -9999, y: -9999, active: false });
  const dodgingRef = useRef(false);
  const lockedAtRestRef = useRef(false);
  const resetTimerRef = useRef<number | null>(null);
  const resetAtRef = useRef<number | null>(null);

  const clearResetTimer = () => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  };

  // Reset immediately when moving to a new question so every question gets a fresh 20s window
  useEffect(() => {
    clearResetTimer();
    resetAtRef.current = null;
    lockedAtRestRef.current = false;
    offsetRef.current = { x: 0, y: 0, vx: 0, vy: 0 };
    dodgingRef.current = false;
    onDodgingChange?.(false);
    if (btnRef.current) {
      btnRef.current.style.transform = "translate3d(0px, 0px, 0px)";
    }
  }, [resetKey, onDodgingChange]);

  // Continuous smooth flow animation loop
  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const btn = btnRef.current;
      if (btn) {
        if (lockedAtRestRef.current) {
          btn.style.transform = "translate3d(0px, 0px, 0px)";
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        const rect = btn.getBoundingClientRect();
        const cur = offsetRef.current;

        // Resting center (without current transform offset)
        const restLeft = rect.left - cur.x;
        const restTop = rect.top - cur.y;
        const w = rect.width || 88;
        const h = rect.height || 38;
        const cx = rect.left + w / 2;
        const cy = rect.top + h / 2;

        const now = performance.now();
        const isExpired = resetAtRef.current !== null && now >= resetAtRef.current;

        if (isExpired) {
          // 20s elapsed -> smoothly return to initial placement and lock constant
          cur.vx += (0 - cur.x) * 0.11;
          cur.vy += (0 - cur.y) * 0.11;
          cur.vx *= 0.78;
          cur.vy *= 0.78;
          cur.x += cur.vx;
          cur.y += cur.vy;
          if (Math.hypot(cur.x, cur.y) < 0.7 && Math.hypot(cur.vx, cur.vy) < 0.25) {
            cur.x = 0;
            cur.y = 0;
            cur.vx = 0;
            cur.vy = 0;
            resetAtRef.current = null;
            lockedAtRestRef.current = true;
            if (dodgingRef.current) {
              dodgingRef.current = false;
              onDodgingChange?.(false);
            }
          }
        } else if (cursorRef.current.active) {
          const dx = cx - cursorRef.current.x;
          const dy = cy - cursorRef.current.y;
          const dist = Math.hypot(dx, dy);

          if (dist < TRIGGER_RADIUS) {
            if (!dodgingRef.current) {
              dodgingRef.current = true;
              onDodgingChange?.(true);
            }
            if (resetAtRef.current === null) {
              resetAtRef.current = now + RESET_AFTER_MS;
              clearResetTimer();
              resetTimerRef.current = window.setTimeout(() => {
                // Ensure return triggers cleanly after 30s
                resetAtRef.current = performance.now();
              }, RESET_AFTER_MS);
            }

            void audioManager.playSfx("cursor_whoosh");

            // Smooth 2D radial flow away from cursor in all directions (left, right, up, down, diagonal)
            const strength = (TRIGGER_RADIUS - dist) / TRIGGER_RADIUS;
            const ux = dist > 1 ? dx / dist : Math.random() - 0.5;
            const uy = dist > 1 ? dy / dist : -1;
            const force = 18 + strength * 28;

            cur.vx += ux * force * 0.24;
            cur.vy += uy * force * 0.24;
          }
        }

        // Smooth damping (keeps gliding smoothly in all directions across the screen)
        cur.vx *= 0.85;
        cur.vy *= 0.85;

        let nextX = cur.x + cur.vx;
        let nextY = cur.y + cur.vy;

        // Clamp safely inside the full viewport margins in all directions
        const margin = 24;
        const minX = margin - restLeft;
        const maxX = Math.max(minX, window.innerWidth - w - margin - restLeft);
        const minY = margin - restTop;
        const maxY = Math.max(minY, window.innerHeight - h - margin - restTop);
        nextX = Math.min(maxX, Math.max(minX, nextX));
        nextY = Math.min(maxY, Math.max(minY, nextY));

        // Bounce softly off viewport edges so it never gets pinned
        if (nextX <= minX || nextX >= maxX) cur.vx *= -0.45;
        if (nextY <= minY || nextY >= maxY) cur.vy *= -0.45;

        // Never overlap the YES button
        const yesRef = protectedRefs[1]?.current;
        if (yesRef) {
          const yr = yesRef.getBoundingClientRect();
          const nextLeft = restLeft + nextX;
          const nextRight = nextLeft + w;
          const nextTop = restTop + nextY;
          const nextBottom = nextTop + h;
          const overlapYes = !(
            nextRight + 10 < yr.left ||
            nextLeft - 10 > yr.right ||
            nextBottom + 10 < yr.top ||
            nextTop - 10 > yr.bottom
          );
          if (overlapYes) {
            const rightSideX = yr.right + 16 - restLeft;
            const leftSideX = yr.left - w - 16 - restLeft;
            nextX = rightSideX <= maxX ? rightSideX : Math.max(minX, leftSideX);
          }
        }

        cur.x = nextX;
        cur.y = nextY;
        btn.style.transform = `translate3d(${cur.x.toFixed(1)}px, ${cur.y.toFixed(1)}px, 0)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      clearResetTimer();
    };
  }, [protectedRefs, onDodgingChange]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      cursorRef.current = { x: e.clientX, y: e.clientY, active: true };
    };
    const onPointerLeave = () => {
      cursorRef.current.active = false;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  const handleDodgeInput = (e: React.SyntheticEvent<HTMLButtonElement>) => {
    if (disabled || lockedAtRestRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    void audioManager.playSfx("button_no");
    const dir = offsetRef.current.x >= 0 ? 1 : -1;
    offsetRef.current.vx += dir * 24;
    if (resetAtRef.current === null) {
      resetAtRef.current = performance.now() + RESET_AFTER_MS;
    }
  };

  const handleNoClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    if (lockedAtRestRef.current) {
      void audioManager.playSfx("button_no");
      onSelectNo?.();
      return;
    }
    handleDodgeInput(e);
  };

  return (
    <button
      ref={btnRef}
      type="button"
      disabled={disabled}
      onPointerEnter={handleDodgeInput}
      onMouseEnter={handleDodgeInput}
      onPointerDown={handleDodgeInput}
      onTouchStart={handleDodgeInput}
      onMouseDown={handleDodgeInput}
      onClick={handleNoClick}
      aria-label="No"
      className="no-capsule relative z-30 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold tracking-wide cursor-pointer whitespace-nowrap disabled:opacity-65 disabled:cursor-wait"
    >
      <SadFaceIcon className="w-4 h-4 shrink-0" />
      <span>NO</span>
    </button>
  );
}
