"use client";

import React, { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { audioManager } from "@/lib/audio/AudioManager";

interface NewYearFireworksIntroProps {
  skipSignal: number;
  onComplete: (skipped?: boolean) => void;
}

const SANS = '"Space Grotesk", Inter, system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const DURATION = 18.2;

type BurstShape = "peony" | "dense" | "ring" | "heart";
type BurstSpec = [number, number, number, number, string, BurstShape?];

// Complete 45-burst fireworks choreography normalized from 1080x1920 reference
const RAW_BURSTS: BurstSpec[] = [
  [3.50, 540, 700, 500, "#ffbe3d"],
  [4.10, 235, 560, 165, "#ff6fae", "dense"],
  [4.75, 270, 430, 300, "#ff2f62"],
  [4.85, 815, 630, 290, "#35c8f0"],
  [5.15, 780, 660, 170, "#ff9a3c"],
  [5.65, 500, 1010, 230, "#fff1d6", "dense"],
  [6.00, 430, 370, 190, "#ffc93c", "dense"],
  [6.15, 780, 230, 300, "#e24bd8"],
  [6.30, 590, 880, 360, "#f2ede4"],
  [6.35, 300, 850, 250, "#2ff59a", "ring"],
  [6.90, 560, 470, 400, "#ffbe3d"],
  [7.10, 710, 460, 185, "#ffd455", "dense"],
  [7.25, 190, 1080, 250, "#4c7dff", "dense"],
  [7.40, 790, 1090, 280, "#ff9a62"],
  [7.80, 260, 830, 340, "#34e58a"],
  [7.95, 720, 500, 330, "#ffbe3d"],
  [8.15, 500, 830, 330, "#ff3f6e", "heart"],
  [8.40, 890, 1190, 150, "#ffe9a8", "ring"],
  [8.70, 260, 400, 290, "#8a5cff"],
  [8.95, 760, 720, 270, "#ff7d2a"],
  [9.15, 360, 990, 140, "#ffffff", "dense"],
  [9.30, 800, 1190, 210, "#ffcf4a", "ring"],
  [9.65, 640, 340, 320, "#e93fb4"],
  [9.80, 850, 560, 215, "#ff4fc0", "dense"],
  [9.90, 220, 720, 290, "#3fd4ff", "dense"],
  [10.05, 430, 1130, 300, "#f2ede4"],
  [10.20, 500, 920, 170, "#ffe08a", "dense"],
  [10.60, 240, 430, 320, "#35e57f"],
  [10.75, 560, 620, 440, "#ffc43d"],
  [10.85, 830, 960, 330, "#a85cff"],
  [10.95, 360, 850, 300, "#36c4ff"],
  [11.05, 540, 760, 150, "#fff6dc", "dense"],
  [11.65, 130, 520, 180, "#ff6fae", "dense"],
  [11.80, 560, 760, 480, "#f4ead2"],
  [12.50, 830, 430, 240, "#e24bd8", "dense"],
  [12.75, 700, 1170, 250, "#35c8f0"],
  [12.70, 250, 300, 230, "#ff2f62"],
  [13.25, 200, 250, 210, "#a477ff", "dense"],
  [13.35, 850, 280, 320, "#e93fb4"],
  [13.45, 150, 1230, 270, "#ff8a35"],
  [13.65, 920, 1300, 170, "#2ff5b0", "ring"],
  [14.20, 200, 590, 260, "#3fb8ff", "dense"],
  [14.30, 870, 500, 250, "#ffc43d", "dense"],
  [14.55, 520, 250, 280, "#8a5cff"],
  [15.00, 540, 800, 380, "#ffbe3d"],
];

const INK: Record<"t" | "f" | "k" | "n", string> = {
  t: "#eef0ff",
  f: "#86c5ff",
  k: "#ff8fc3",
  n: "#cfaaff",
};

const CODE: Array<[number, number, Array<[string, "t" | "f" | "k" | "n"]>]> = [
  [0.25, 1.0, [["sky = ", "t"], ["night", "f"], ["()", "t"]]],
  [1.0, 1.75, [["while", "k"], [" year == ", "t"], ["2026", "n"], [":", "t"]]],
  [2.05, 2.55, [["    ", "t"], ["wait", "f"], ["()", "t"]]],
  [2.75, 3.4, [["sky.", "t"], ["ignite", "f"], ["()", "t"]]],
];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

interface PrebakedLettering {
  img: HTMLCanvasElement;
  y: number;
}

export function NewYearFireworksIntro({ skipSignal, onComplete }: NewYearFireworksIntroProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const initialSkipRef = useRef(skipSignal);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (skipSignal !== initialSkipRef.current && skipSignal > 0 && !completedRef.current) {
      completedRef.current = true;
      onCompleteRef.current(true);
    }
  }, [skipSignal]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const g = cv.getContext("2d", { alpha: false });
    if (!g) return;

    completedRef.current = false;
    audioManager.preloadSfx();
    void audioManager.setMusicStage("intro_ambient");
    void audioManager.playSfx("floating_words");

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const CW = 4;
    const CH = 8;
    const RAMP = ".:-=+*o%#@";

    // Pre-build ASCII glyph bitmasks once across viewport resizes
    const cGlyph = makeCanvas(CW, CH);
    const gx = cGlyph.getContext("2d", { willReadFrequently: true })!;
    const glyphs = [...RAMP].map((ch) => {
      gx.clearRect(0, 0, CW, CH);
      gx.fillStyle = "#fff";
      gx.font = `700 ${CH}px ${MONO}`;
      gx.textAlign = "center";
      gx.textBaseline = "middle";
      gx.fillText(ch, CW / 2, CH / 2);
      const d = gx.getImageData(0, 0, CW, CH).data;
      return Uint8Array.from({ length: CW * CH }, (_, i) => (d[i * 4 + 3] > 36 ? 1 : 0));
    });

    interface SceneResources {
      W: number;
      H: number;
      COLS: number;
      ROWS: number;
      WATER: number;
      WATER_LINE: number;
      sx: number;
      sy: number;
      sr: number;
      BURSTS: BurstSpec[];
      city: HTMLCanvasElement;
      scene: HTMLCanvasElement;
      s: CanvasRenderingContext2D;
      frame: ImageData;
      out: Uint32Array;
      words: PrebakedLettering[];
      digits: Array<PrebakedLettering | null>;
    }

    const buildResources = (): SceneResources => {
      const vw = Math.max(320, window.innerWidth || 1280);
      const vh = Math.max(320, window.innerHeight || 720);
      const aspect = vw / vh;

      // Balanced crisp ASCII resolution matching exact viewport aspect (avoids 2M-pixel CPU bottleneck & edge cropping)
      let rawW: number;
      let rawH: number;
      if (aspect >= 1) {
        rawH = Math.min(720, Math.max(544, Math.round(vh * 0.72)));
        rawW = Math.round(rawH * aspect);
        if (rawW > 1440) {
          rawW = 1440;
          rawH = Math.round(rawW / aspect);
        }
      } else {
        rawW = Math.min(720, Math.max(480, Math.round(vw * 0.85)));
        rawH = Math.round(rawW / aspect);
        if (rawH > 1280) {
          rawH = 1280;
          rawW = Math.round(rawH * aspect);
        }
      }

      const COLS = Math.max(80, Math.round(rawW / CW));
      const ROWS = Math.max(60, Math.round(rawH / CH));
      const W = COLS * CW;
      const H = ROWS * CH;
      const WATER = Math.round(H * (1557 / 1920));
      const WATER_LINE = Math.round(WATER / CH);

      cv.width = W;
      cv.height = H;

      const sx = W / 1080;
      const sy = H / 1920;
      const sr = Math.min(sx, sy);

      // Map 9:16 burst sky coordinates naturally into any aspect ratio sky
      const BURSTS: BurstSpec[] = RAW_BURSTS.map(([bt, rx, ry, r, col, shape]) => {
        const mappedX = (rx / 1080) * W;
        const mappedY = (ry / 1557) * (WATER * 0.94);
        return [bt, mappedX, mappedY, r * (aspect >= 1 ? sy * 1.15 : sr), col, shape];
      });

      // Build dual-layer illuminated skyline once
      const city = makeCanvas(W, H);
      const cCtx = city.getContext("2d")!;
      const layerSpecs: Array<[number, string, string, number, number]> = [
        [0, "#1d2250", "#4b559e", Math.round(WATER * 0.74), Math.round(WATER * 0.17)],
        [1, "#0d1030", "#2b3170", Math.round(WATER * 0.88), Math.round(WATER * 0.09)],
      ];
      layerSpecs.forEach(([layer, body, edge, top, range]) => {
        let x = -20;
        let i = layer * 500;
        while (x < W) {
          const w = (30 + rnd(i) * 52) * Math.max(0.85, Math.min(1.4, W / 1100));
          const y = top + rnd(i + 0.3) * range;
          cCtx.fillStyle = body;
          cCtx.fillRect(x, y, w, WATER - y);
          cCtx.fillStyle = edge;
          const stepL = Math.max(8, Math.round(14 * sy));
          for (let ly = y; ly < WATER - 8; ly += stepL) {
            cCtx.fillRect(x, ly, w, 2);
          }
          if (layer === 0 && rnd(i + 0.5) > 0.55) {
            const ax = x + w / 2;
            const ah = (26 + rnd(i + 0.6) * 48) * Math.max(0.75, sy * 1.3);
            cCtx.fillStyle = "#6b74c4";
            cCtx.fillRect(ax - 2, y - ah, 4, ah);
            cCtx.fillStyle = "#ff3b46";
            cCtx.fillRect(ax - 4.5, y - ah - 7, 9, 7);
          }
          const winStepY = Math.max(8, Math.round(13 * Math.max(0.7, sy * 1.4)));
          const winStepX = Math.max(8, Math.round(11 * Math.max(0.7, W / 1100)));
          for (let wy = y + 8, r = 0; wy < WATER - 10; wy += winStepY, r++) {
            for (let wx = x + 5, k = 0; wx < x + w - 7; wx += winStepX, k++) {
              const v = rnd(i * 31 + r * 7 + k * 3);
              if (v > (layer ? 0.7 : 0.84)) {
                cCtx.fillStyle = v > 0.93 ? "#8fd0ff" : "#ffc15c";
                cCtx.fillRect(wx, wy, 4, 6);
              }
            }
          }
          x += w + rnd(i + 0.8) * 9;
          i++;
        }
      });
      cCtx.fillStyle = "#7f86c9";
      cCtx.fillRect(0, WATER - 3, W, 4);
      for (let x = 20; x < W; x += 52) {
        cCtx.fillStyle = "#ffe2a8";
        cCtx.fillRect(x, WATER - 10, 7, 8);
      }

      const scene = makeCanvas(COLS, ROWS);
      const s = scene.getContext("2d", { willReadFrequently: true })!;
      const frame = g.createImageData(W, H);
      const out = new Uint32Array(frame.data.buffer);

      // Pre-bake ASCII character lettering WITH soft dark drop-shadow + warm golden glow so draw loop uses zero shadowBlur
      const lettering = (
        word: string,
        size: number,
        y: number,
        targetWidth: number,
        color: string
      ): PrebakedLettering => {
        const padY = 44;
        const innerH = Math.ceil(size * 1.3);
        const totalH = innerH + padY * 2;

        const textLayer = makeCanvas(W, innerH);
        const x = textLayer.getContext("2d")!;
        const mid = innerH / 2;
        x.fillStyle = color;
        x.font = `700 ${Math.max(8, Math.round(size * 0.055))}px ${MONO}`;
        x.textBaseline = "top";
        const fill = "HAPPYNEWYEAR2027".repeat(32);
        const lineStep = Math.max(7, Math.round(size * 0.05));
        for (let ly = 0, r = 0; ly < innerH; ly += lineStep, r++) {
          x.fillText(fill.slice((r * 5) % 16), 0, ly);
        }

        const mask = makeCanvas(W, innerH);
        const m = mask.getContext("2d")!;
        m.font = `900 ${size}px ${SANS}`;
        m.textAlign = "center";
        m.textBaseline = "middle";
        const measuredW = Math.max(1, m.measureText(word).width);
        const sxMask = targetWidth / measuredW;
        m.translate(W / 2, mid);
        m.scale(sxMask, 1);
        m.fillText(word, 0, 0);

        x.globalCompositeOperation = "destination-over";
        x.globalAlpha = 0.6;
        x.fillRect(0, 0, W, innerH);
        x.globalAlpha = 1;
        x.globalCompositeOperation = "destination-in";
        x.drawImage(mask, 0, 0);

        const glowCanvas = makeCanvas(W, totalH);
        const gc = glowCanvas.getContext("2d")!;
        gc.shadowColor = "rgba(0,0,0,0.82)";
        gc.shadowBlur = 28;
        gc.drawImage(textLayer, 0, padY);
        gc.shadowColor = "#ffb54a";
        gc.shadowBlur = 18;
        gc.globalAlpha = 0.55;
        gc.drawImage(textLayer, 0, padY);
        gc.globalAlpha = 1;
        gc.shadowBlur = 0;
        gc.drawImage(textLayer, 0, padY);

        return { img: glowCanvas, y: y - totalH / 2 };
      };

      const isLandscape = W >= H;
      const baseUnit = isLandscape ? H : W;

      const words = [
        lettering(
          "HAPPY",
          Math.round(baseUnit * (isLandscape ? 0.19 : 0.21)),
          Math.round(WATER * 0.28),
          Math.round(W * (isLandscape ? 0.44 : 0.72)),
          "#ffe9bd"
        ),
        lettering(
          "NEW YEAR",
          Math.round(baseUnit * (isLandscape ? 0.155 : 0.165)),
          Math.round(WATER * 0.48),
          Math.round(W * (isLandscape ? 0.54 : 0.85)),
          "#ffe9bd"
        ),
        lettering(
          "2027",
          Math.round(baseUnit * (isLandscape ? 0.28 : 0.33)),
          Math.round(WATER * 0.74),
          Math.round(W * (isLandscape ? 0.48 : 0.82)),
          "#ffb625"
        ),
      ];

      const digits: Array<PrebakedLettering | null> = [
        null,
        ...["1", "2", "3"].map((d, i) =>
          lettering(
            d,
            Math.round(baseUnit * (isLandscape ? 0.38 : 0.44)),
            Math.round(WATER * 0.42),
            Math.round(W * ([0.11, 0.17, 0.17][i] * (isLandscape ? 1.0 : 1.7))),
            "#f0d09a"
          )
        ),
      ];

      return {
        W,
        H,
        COLS,
        ROWS,
        WATER,
        WATER_LINE,
        sx,
        sy,
        sr,
        BURSTS,
        city,
        scene,
        s,
        frame,
        out,
        words,
        digits,
      };
    };

    let res = buildResources();
    let resizeTimer: number | null = null;
    const handleResize = () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (!cancelled) {
          res = buildResources();
        }
      }, 140);
    };
    window.addEventListener("resize", handleResize);

    const rocket = (r: SceneResources, t: number, i: number, b: BurstSpec) => {
      const [bt, x, y, , col] = b;
      const p = prog(t, bt - 0.75, bt);
      if (p <= 0 || p >= 1) return;
      const from = x + (rnd(i) - 0.5) * 90 * (r.W / 1080);
      const launchY = r.WATER - 32;
      const at = (q: number): [number, number] => {
        const e = 1 - (1 - q) * (1 - q);
        return [
          from + (x - from) * e + Math.sin(q * 22 + i) * 4,
          launchY + (y - launchY) * e,
        ];
      };
      const { s } = r;
      s.strokeStyle = "#ffe2b0";
      s.lineWidth = 6;
      s.beginPath();
      const [sx0, sy0] = at(Math.max(0, p - 0.22));
      s.moveTo(sx0, sy0);
      for (let k = 1; k <= 5; k++) {
        const [kx, ky] = at(Math.max(0, p - 0.22 + 0.044 * k));
        s.lineTo(kx, ky);
      }
      s.stroke();
      s.fillStyle = col;
      for (let k = 0; k < 12; k++) {
        const [px, py] = at(Math.max(0, p - rnd(k + i) * 0.35));
        s.fillRect(px + (rnd(k * 3 + i) - 0.5) * 30, py + rnd(k * 5 + i) * 20, 5, 7);
      }
    };

    const burst = (r: SceneResources, t: number, i: number, b: BurstSpec) => {
      const [bt, x, y, R, col, shape = "peony"] = b;
      const age = t - bt;
      const LIFE = 3.1;
      if (age < 0 || age > LIFE) return;
      const fade = 1 - prog(age, 1.3, LIFE);
      const grow = (a: number) => 1 - Math.exp(-3.2 * Math.max(0, a));
      const n = shape === "dense" ? 260 : shape === "peony" ? Math.max(120, Math.round(R * 1.45)) : 210;
      const tail =
        shape === "ring" || shape === "heart" ? 0.03 : shape === "dense" ? 0.14 : 0.22;

      const point = (k: number, a: number): [number, number] => {
        const u = rnd(i * 977 + k);
        const v = rnd(i * 131 + k * 3);
        let dx: number;
        let dy: number;
        if (shape === "ring") {
          const th = (k / n) * 6.283;
          const ex = Math.cos(th);
          const ey = Math.sin(th) * 0.36;
          const tilt = -0.45;
          dx = ex * Math.cos(tilt) - ey * Math.sin(tilt);
          dy = ex * Math.sin(tilt) + ey * Math.cos(tilt);
        } else if (shape === "heart") {
          const th = (k / n) * 6.283;
          dx = Math.pow(Math.sin(th), 3);
          dy =
            -(
              13 * Math.cos(th) -
              5 * Math.cos(2 * th) -
              2 * Math.cos(3 * th) -
              Math.cos(4 * th)
            ) / 16;
        } else {
          const th = u * 6.283;
          const m = Math.sqrt(1 - Math.pow(v * 2 - 1, 2)) * (0.85 + rnd(k + i) * 0.2);
          dx = Math.cos(th) * m;
          dy = Math.sin(th) * m;
        }
        const d = R * grow(a);
        return [x + dx * d, y + dy * d + 24 * a * a];
      };

      const { s } = r;
      for (let grp = 0; grp < 3; grp++) {
        const tw = age > 1 ? (rnd(grp + Math.floor(t * 12) * 3 + i) > 0.35 ? 1 : 0.35) : 1;
        s.globalAlpha = fade * tw * (grp === 0 ? 1 : 0.85) * (shape === "dense" ? 0.6 : 1);
        s.strokeStyle = grp === 0 && age < 0.45 && shape !== "dense" ? "#fff0c8" : col;
        s.lineWidth = shape === "heart" || shape === "ring" ? 9 : 5;
        s.beginPath();
        for (let k = grp; k < n; k += 3) {
          const [x1, y1] = point(k, age - tail);
          const [x2, y2] = point(k, age);
          s.moveTo(x1, y1);
          s.lineTo(x2, y2);
        }
        s.stroke();
      }
      const core = 1 - prog(age, 0, shape === "dense" ? 1.1 : 0.45);
      if (core > 0) {
        const rad = R * (shape === "dense" ? 0.45 : 0.2) * (0.35 + grow(age));
        const gr = s.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, "#fff");
        gr.addColorStop(0.2, col);
        gr.addColorStop(1, "#0000");
        s.globalAlpha = core * 0.55;
        s.fillStyle = gr;
        s.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      s.globalAlpha = 1;
    };

    const drawScene = (r: SceneResources, t: number) => {
      const { s, W, H, WATER, WATER_LINE, COLS, ROWS, BURSTS, city, scene } = r;
      s.setTransform(1 / CW, 0, 0, 1 / CH, 0, 0);
      s.globalCompositeOperation = "source-over";
      const lit = prog(t, 3.5, 3.9);
      const sky = s.createLinearGradient(0, 0, 0, WATER);
      sky.addColorStop(0, "#010104");
      sky.addColorStop(0.55, "#03040f");
      sky.addColorStop(1, "#111a48");
      s.fillStyle = sky;
      s.fillRect(0, 0, W, H);

      // Twinkling night sky stars
      s.fillStyle = "#9aa4d8";
      for (let i = 0; i < 90; i++) {
        const tw = 0.72 + 0.28 * Math.sin(t * (1.2 + rnd(i + 0.9) * 2.0) + i);
        s.globalAlpha = (0.16 + rnd(i + 0.2) * 0.32) * tw;
        s.fillRect(rnd(i) * W, rnd(i + 0.7) * WATER * 0.74, 5, 8);
      }
      s.globalAlpha = 1;

      s.globalCompositeOperation = "lighter";
      for (let i = 0; i < BURSTS.length; i++) {
        const b = BURSTS[i];
        rocket(r, t, i, b);
        burst(r, t, i, b);
      }

      s.globalCompositeOperation = "source-over";
      s.globalAlpha = 0.72 + 0.28 * lit;
      s.drawImage(city, 0, 0);
      s.globalAlpha = 1;

      // River water + rippled reflections of skyline and fireworks
      s.setTransform(1, 0, 0, 1, 0, 0);
      s.fillStyle = "#05081f";
      s.fillRect(0, WATER_LINE, COLS, ROWS - WATER_LINE);
      const waterRows = Math.max(1, ROWS - WATER_LINE);
      for (let row = 0; row < waterRows; row++) {
        const from = WATER_LINE - 1 - Math.round(row * 1.5);
        if (from < 0) break;
        s.globalAlpha = 0.85 * (1 - (0.7 * row) / waterRows);
        s.drawImage(
          scene,
          0,
          from,
          COLS,
          1,
          Math.round(Math.sin(row * 1.3 + t * 4) * 1.4),
          WATER_LINE + row,
          COLS,
          1
        );
      }
      s.globalAlpha = 1;
    };

    const ascii = (r: SceneResources, flash: number) => {
      const { s, COLS, ROWS, W, frame, out } = r;
      const d = s.getImageData(0, 0, COLS, ROWS).data;
      const flashR = flash * 190;
      const flashG = flash * 180;
      const flashB = flash * 165;
      const glyphLen = glyphs.length - 1;

      for (let row = 0; row < ROWS; row++) {
        const baseP = row * CH * W;
        const rowOffset = row * COLS;
        for (let col = 0; col < COLS; col++) {
          const i = (rowOffset + col) * 4;
          const rv = d[i] + flashR;
          const gv = d[i + 1] + flashG;
          const bv = d[i + 2] + flashB;
          const lum = rv > gv ? (rv > bv ? rv : bv) : gv > bv ? gv : bv;
          let gIdx = (lum / 22) | 0;
          if (gIdx > glyphLen) gIdx = glyphLen;
          const glyph = glyphs[gIdx];

          const br = Math.min(255, (rv * 0.6) | 0);
          const bg = Math.min(255, (gv * 0.6) | 0);
          const bb = Math.min(255, (bv * 0.6) | 0);
          const back = 0xff000000 | (bb << 16) | (bg << 8) | br;

          const ir = Math.min(255, (rv * 1.42 + 5) | 0);
          const ig = Math.min(255, (gv * 1.42 + 5) | 0);
          const ib = Math.min(255, (bv * 1.42 + 9) | 0);
          const ink = 0xff000000 | (ib << 16) | (ig << 8) | ir;

          let p = baseP + col * CW;
          for (let y = 0, k = 0; y < CH; y++, p += W) {
            for (let x = 0; x < CW; x++, k++) {
              out[p + x] = glyph[k] ? ink : back;
            }
          }
        }
      }
      g.putImageData(frame, 0, 0);
    };

    const put = (l: PrebakedLettering | null, alpha: number) => {
      if (!l || alpha <= 0.005) return;
      g.save();
      g.globalAlpha = clamp(alpha, 0, 1);
      g.drawImage(l.img, 0, l.y);
      g.restore();
    };

    const codeBox = (r: SceneResources, t: number) => {
      const { W, WATER } = r;
      const boxW = Math.min(W * 0.82, Math.max(360, W * 0.42));
      const boxH = Math.max(108, Math.round(WATER * 0.2));
      const boxX = (W - boxW) / 2;
      const boxY = Math.round(WATER * 0.72);
      g.fillStyle = "rgba(8,10,20,0.88)";
      g.strokeStyle = "rgba(136,145,184,0.42)";
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(boxX, boxY, boxW, boxH, 16);
      g.fill();
      g.stroke();

      const fontSize = Math.max(15, Math.round(boxH * 0.175));
      g.font = `500 ${fontSize}px ${MONO}`;
      g.textAlign = "left";
      g.textBaseline = "middle";
      const padX = boxX + Math.round(boxW * 0.06);
      const startY = boxY + Math.round(boxH * 0.22);
      const rowStep = (boxH * 0.66) / 3.1;
      CODE.forEach(([a, b, parts], row) => {
        let left = Math.floor(
          prog(t, a, b) * parts.reduce((n, p) => n + p[0].length, 0)
        );
        let x = padX;
        for (const [txt, kind] of parts) {
          const show = txt.slice(0, Math.max(0, left));
          left -= txt.length;
          if (show.length > 0) {
            g.fillStyle = INK[kind];
            g.fillText(show, x, startY + row * rowStep);
            x += g.measureText(show).width;
          }
        }
      });
    };

    let cancelled = false;
    let stageTriggered = false;
    let burstSfxTriggered = false;
    let headlineSfxTriggered = false;
    let elapsed = prefersReduced ? 12.6 : 0;
    let lastNow = performance.now();
    let rafId = 0;

    const endTime = prefersReduced ? 15.2 : DURATION;

    const tick = (now: number) => {
      if (cancelled) return;
      const dt = document.hidden ? 0 : Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;
      elapsed += dt;

      if (!burstSfxTriggered && elapsed >= 3.5) {
        burstSfxTriggered = true;
        void audioManager.setMusicStage("new_year_formation");
        void audioManager.playSfx("new_year_chime");
      }

      if (!headlineSfxTriggered && elapsed >= 11.85) {
        headlineSfxTriggered = true;
        void audioManager.playSfx("word_formation");
      }

      drawScene(res, elapsed);
      ascii(res, elapsed >= 3.5 ? Math.pow(1 - prog(elapsed, 3.5, 4.1), 2) * 0.55 : 0);

      if (elapsed < 3.5) {
        const n = elapsed < 1 ? 0 : elapsed < 1.9 ? 3 : elapsed < 2.75 ? 2 : 1;
        if (n) {
          const a = elapsed - [0, 2.75, 1.9, 1][n];
          put(res.digits[n], prog(a, 0, 0.1) * (1 - prog(a, 0.6, 0.9) * (n > 1 ? 0.85 : 0.2)));
        }
        codeBox(res, elapsed);
      }

      put(res.words[0], prog(elapsed, 11.85, 12.4));
      put(res.words[1], prog(elapsed, 12.0, 12.6));
      put(res.words[2], prog(elapsed, 12.2, 12.8));

      if (!stageTriggered && elapsed >= endTime) {
        stageTriggered = true;
        if (!completedRef.current) {
          completedRef.current = true;
          onCompleteRef.current(false);
        }
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const fontLoads = [`900 40px ${SANS}`, `700 11px ${MONO}`].map((f) =>
      document.fonts.load(f)
    );
    Promise.race([Promise.allSettled(fontLoads), new Promise((r) => setTimeout(r, 500))]).then(
      () => {
        if (cancelled) return;
        res = buildResources();
        lastNow = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    );

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 1.35, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[15] bg-[#010104] overflow-hidden pointer-events-none"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </motion.div>
  );
}
