"use client";

import React, { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { audioManager } from "@/lib/audio/AudioManager";

interface NewYearFireworksIntroProps {
  skipSignal: number;
  onComplete: () => void;
}

const SANS = '"Space Grotesk", Inter, system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const DURATION = 18.2;

type BurstSpec = [number, number, number, number, string, ("peony" | "dense" | "ring" | "heart")?];

// Original 1080x1920 burst layout (automatically scaled to cover desktop/laptop viewports cleanly)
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

export function NewYearFireworksIntro({ skipSignal, onComplete }: NewYearFireworksIntroProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (skipSignal > 0 && !completedRef.current) {
      completedRef.current = true;
      onCompleteRef.current();
    }
  }, [skipSignal]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const g = cv.getContext("2d");
    if (!g) return;

    completedRef.current = false;
    void audioManager.setMusicStage("intro_ambient");

    // Full-viewport widescreen resolution for crisp ASCII cells on desktop/laptop
    const isPortrait = window.innerHeight > window.innerWidth;
    const CW = 5;
    const CH = 10;
    const W = isPortrait ? 1080 : 1920;
    const H = isPortrait ? 1920 : 1080;
    const COLS = Math.floor(W / CW);
    const ROWS = Math.floor(H / CH);
    const WATER = Math.round(H * (1557 / 1920));

    cv.width = W;
    cv.height = H;

    const sx = W / 1080;
    const sy = H / 1920;
    const sr = Math.min(sx, sy);

    const BURSTS: BurstSpec[] = RAW_BURSTS.map(([bt, x, y, r, col, shape]) => [
      bt,
      x * sx,
      y * sy,
      r * (isPortrait ? 1 : 0.72),
      col,
      shape,
    ]);

    // Build city skyline once
    const city = makeCanvas(W, H);
    const cCtx = city.getContext("2d")!;
    const layerSpecs: Array<[number, string, string, number, number]> = [
      [0, "#1d2250", "#4b559e", Math.round(1180 * sy), Math.round(260 * sy)],
      [1, "#0d1030", "#2b3170", Math.round(1390 * sy), Math.round(130 * sy)],
    ];
    layerSpecs.forEach(([layer, body, edge, top, range]) => {
      let x = -20;
      let i = layer * 500;
      while (x < W) {
        const w = (34 + rnd(i) * 56) * (isPortrait ? 1 : 1.15);
        const y = top + rnd(i + 0.3) * range;
        cCtx.fillStyle = body;
        cCtx.fillRect(x, y, w, WATER - y);
        cCtx.fillStyle = edge;
        for (let ly = y; ly < WATER - 10; ly += 14) {
          cCtx.fillRect(x, ly, w, 2.5);
        }
        if (layer === 0 && rnd(i + 0.5) > 0.55) {
          const ax = x + w / 2;
          const ah = (28 + rnd(i + 0.6) * 54) * sy;
          cCtx.fillStyle = "#6b74c4";
          cCtx.fillRect(ax - 2.5, y - ah, 5, ah);
          cCtx.fillStyle = "#ff3b46";
          cCtx.fillRect(ax - 5, y - ah - 8, 10, 8);
        }
        for (let wy = y + 12, r = 0; wy < WATER - 16; wy += 16, r++) {
          for (let wx = x + 7, k = 0; wx < x + w - 10; wx += 12, k++) {
            const v = rnd(i * 31 + r * 7 + k * 3);
            if (v > (layer ? 0.7 : 0.84)) {
              cCtx.fillStyle = v > 0.93 ? "#8fd0ff" : "#ffc15c";
              cCtx.fillRect(wx, wy, 5, 8);
            }
          }
        }
        x += w + rnd(i + 0.8) * 10;
        i++;
      }
    });
    cCtx.fillStyle = "#7f86c9";
    cCtx.fillRect(0, WATER - 4, W, 5);
    for (let x = 24; x < W; x += 62) {
      cCtx.fillStyle = "#ffe2a8";
      cCtx.fillRect(x, WATER - 12, 9, 10);
    }

    const scene = makeCanvas(COLS, ROWS);
    const s = scene.getContext("2d", { willReadFrequently: true })!;

    const rocket = (t: number, i: number, b: BurstSpec) => {
      const [bt, x, y, , col] = b;
      const p = prog(t, bt - 0.75, bt);
      if (p <= 0 || p >= 1) return;
      const from = x + (rnd(i) - 0.5) * 120 * sx;
      const at = (q: number): [number, number] => {
        const e = 1 - (1 - q) * (1 - q);
        return [
          from + (x - from) * e + Math.sin(q * 22 + i) * 5,
          WATER - 140 * sy + (y - WATER + 140 * sy) * e,
        ];
      };
      s.strokeStyle = "#ffe2b0";
      s.lineWidth = 7;
      s.beginPath();
      const [sx0, sy0] = at(Math.max(0, p - 0.22));
      s.moveTo(sx0, sy0);
      for (let k = 1; k <= 5; k++) {
        const [kx, ky] = at(Math.max(0, p - 0.22 + 0.044 * k));
        s.lineTo(kx, ky);
      }
      s.stroke();
      s.fillStyle = col;
      for (let k = 0; k < 14; k++) {
        const [px, py] = at(Math.max(0, p - rnd(k + i) * 0.35));
        s.fillRect(px + (rnd(k * 3 + i) - 0.5) * 38, py + rnd(k * 5 + i) * 26, 6, 9);
      }
    };

    const burst = (t: number, i: number, b: BurstSpec) => {
      const [bt, x, y, R, col, shape = "peony"] = b;
      const age = t - bt;
      const LIFE = 3.1;
      if (age < 0 || age > LIFE) return;
      const fade = 1 - prog(age, 1.3, LIFE);
      const grow = (a: number) => 1 - Math.exp(-3.2 * Math.max(0, a));
      const n = shape === "dense" ? 280 : shape === "peony" ? Math.round(R * 1.45) : 220;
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
        return [x + dx * d, y + dy * d + 28 * a * a];
      };

      for (let grp = 0; grp < 3; grp++) {
        const tw = age > 1 ? (rnd(grp + Math.floor(t * 12) * 3 + i) > 0.35 ? 1 : 0.35) : 1;
        s.globalAlpha = fade * tw * (grp === 0 ? 1 : 0.85) * (shape === "dense" ? 0.6 : 1);
        s.strokeStyle = grp === 0 && age < 0.45 && shape !== "dense" ? "#fff0c8" : col;
        s.lineWidth = shape === "heart" || shape === "ring" ? 10 : 5.5;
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
        const r = R * (shape === "dense" ? 0.45 : 0.2) * (0.35 + grow(age));
        const gr = s.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, "#fff");
        gr.addColorStop(0.2, col);
        gr.addColorStop(1, "#0000");
        s.globalAlpha = core * 0.55;
        s.fillStyle = gr;
        s.fillRect(x - r, y - r, r * 2, r * 2);
      }
      s.globalAlpha = 1;
    };

    const drawScene = (t: number) => {
      s.setTransform(1 / CW, 0, 0, 1 / CH, 0, 0);
      s.globalCompositeOperation = "source-over";
      const lit = prog(t, 3.5, 3.9);
      const sky = s.createLinearGradient(0, 0, 0, WATER);
      sky.addColorStop(0, "#010104");
      sky.addColorStop(0.55, "#03040f");
      sky.addColorStop(1, "#111a48");
      s.fillStyle = sky;
      s.fillRect(0, 0, W, H);
      s.fillStyle = "#9aa4d8";
      for (let i = 0; i < 90; i++) {
        s.globalAlpha = 0.15 + rnd(i + 0.2) * 0.3;
        s.fillRect(rnd(i) * W, rnd(i + 0.7) * WATER * 0.7, 6, 10);
      }
      s.globalAlpha = 1;
      s.globalCompositeOperation = "lighter";
      BURSTS.forEach((b, i) => {
        rocket(t, i, b);
        burst(t, i, b);
      });
      s.globalCompositeOperation = "source-over";
      s.globalAlpha = 0.72 + 0.28 * lit;
      s.drawImage(city, 0, 0);
      s.globalAlpha = 1;

      s.setTransform(1, 0, 0, 1, 0, 0);
      const wl = Math.round(WATER / CH);
      s.fillStyle = "#05081f";
      s.fillRect(0, wl, COLS, ROWS - wl);
      for (let r = 0; r < ROWS - wl; r++) {
        const from = wl - 1 - Math.round(r * 1.5);
        if (from < 0) break;
        s.globalAlpha = 0.85 * (1 - (0.7 * r) / (ROWS - wl));
        s.drawImage(
          scene,
          0,
          from,
          COLS,
          1,
          Math.round(Math.sin(r * 1.3 + t * 4) * 1.6),
          wl + r,
          COLS,
          1
        );
      }
      s.globalAlpha = 1;
    };

    const RAMP = ".:-=+*o%#@";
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
      return Uint8Array.from({ length: CW * CH }, (_, i) => (d[i * 4 + 3] > 40 ? 1 : 0));
    });
    const frame = g.createImageData(W, H);
    const out = new Uint32Array(frame.data.buffer);

    const ascii = (flash: number) => {
      const d = s.getImageData(0, 0, COLS, ROWS).data;
      const pack = (r: number, gr: number, b: number) =>
        0xff000000 |
        (Math.min(255, b) << 16) |
        (Math.min(255, gr) << 8) |
        Math.min(255, r);
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          const i = (row * COLS + col) * 4;
          const r = d[i] + flash * 190;
          const gr = d[i + 1] + flash * 180;
          const b = d[i + 2] + flash * 165;
          const lum = Math.max(r, gr, b);
          const glyph = glyphs[Math.min(RAMP.length - 1, (lum / 22) | 0)];
          const back = pack(r * 0.6, gr * 0.6, b * 0.6);
          const ink = pack(r * 1.42 + 5, gr * 1.42 + 5, b * 1.42 + 9);
          let p = row * CH * W + col * CW;
          for (let y = 0, k = 0; y < CH; y++, p += W) {
            for (let x = 0; x < CW; x++, k++) {
              out[p + x] = glyph[k] ? ink : back;
            }
          }
        }
      }
      g.putImageData(frame, 0, 0);
    };

    const lettering = (
      word: string,
      size: number,
      y: number,
      width: number,
      color: string
    ) => {
      const c = makeCanvas(W, Math.ceil(size * 1.3));
      const x = c.getContext("2d")!;
      const mid = c.height / 2;
      x.fillStyle = color;
      x.font = `700 11px ${MONO}`;
      x.textBaseline = "top";
      const fill = "HAPPYNEWYEAR2027".repeat(26);
      for (let ly = 0, r = 0; ly < c.height; ly += 10, r++) {
        x.fillText(fill.slice((r * 5) % 16), 0, ly);
      }
      const mask = makeCanvas(W, c.height);
      const m = mask.getContext("2d")!;
      m.font = `900 ${size}px ${SANS}`;
      m.textAlign = "center";
      m.textBaseline = "middle";
      const sxMask = width / m.measureText(word).width;
      m.translate(W / 2, mid);
      m.scale(sxMask, 1);
      m.fillText(word, 0, 0);
      x.globalCompositeOperation = "destination-over";
      x.globalAlpha = 0.6;
      x.fillRect(0, 0, W, c.height);
      x.globalAlpha = 1;
      x.globalCompositeOperation = "destination-in";
      x.drawImage(mask, 0, 0);
      return { img: c, y: y - mid };
    };

    const words = [
      lettering(
        "HAPPY",
        isPortrait ? 228 : 185,
        isPortrait ? 430 * sy : 260,
        isPortrait ? 760 * sr * 1.2 : W * 0.52,
        "#ffe9bd"
      ),
      lettering(
        "NEW YEAR",
        isPortrait ? 180 : 148,
        isPortrait ? 670 * sy : 430,
        isPortrait ? 920 * sr * 1.2 : W * 0.64,
        "#ffe9bd"
      ),
      lettering(
        "2027",
        isPortrait ? 360 : 275,
        isPortrait ? 1020 * sy : 645,
        isPortrait ? 900 * sr * 1.15 : W * 0.56,
        "#ffb625"
      ),
    ];
    const digits = [
      null,
      ...["1", "2", "3"].map((d, i) =>
        lettering(
          d,
          isPortrait ? 480 : 380,
          isPortrait ? 740 * sy : 430,
          isPortrait ? [190, 300, 300][i] * sr * 1.1 : [170, 260, 260][i],
          "#f0d09a"
        )
      ),
    ];

    const put = (l: { img: HTMLCanvasElement; y: number } | null, alpha: number) => {
      if (!l || alpha <= 0) return;
      g.save();
      g.globalAlpha = alpha;
      g.shadowColor = "#000c";
      g.shadowBlur = 40;
      g.drawImage(l.img, 0, l.y);
      g.shadowColor = "#ffb54a";
      g.shadowBlur = 24;
      g.globalAlpha = alpha * 0.5;
      g.drawImage(l.img, 0, l.y);
      g.restore();
    };

    const codeBox = (t: number) => {
      const boxW = 620 * Math.min(1.15, sx * 0.8);
      const boxH = 196 * (isPortrait ? sy : 1);
      const boxX = (W - boxW) / 2;
      const boxY = Math.round(1230 * sy);
      g.fillStyle = "rgba(8,10,20,.88)";
      g.strokeStyle = "#8891b866";
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(boxX, boxY, boxW, boxH, 20);
      g.fill();
      g.stroke();
      g.font = `500 ${Math.round(32 * (isPortrait ? 1 : 0.9))}px ${MONO}`;
      g.textAlign = "left";
      g.textBaseline = "middle";
      const padX = boxX + 34;
      const startY = boxY + 38;
      const rowStep = (boxH - 56) / 3.4;
      CODE.forEach(([a, b, parts], row) => {
        let left = Math.floor(
          prog(t, a, b) * parts.reduce((n, p) => n + p[0].length, 0)
        );
        let x = padX;
        for (const [txt, kind] of parts) {
          const show = txt.slice(0, Math.max(0, left));
          left -= txt.length;
          g.fillStyle = INK[kind];
          g.fillText(show, x, startY + row * rowStep);
          x += g.measureText(show).width;
        }
      });
    };

    let cancelled = false;
    let stageTriggered = false;
    let burstSfxTriggered = false;
    let t0 = performance.now();
    let rafId = 0;

    const tick = () => {
      if (cancelled) return;
      if (document.hidden) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const t = (performance.now() - t0) / 1000;

      if (!burstSfxTriggered && t >= 3.5) {
        burstSfxTriggered = true;
        void audioManager.setMusicStage("new_year_formation");
        void audioManager.playSfx("new_year_chime");
      }

      drawScene(t);
      ascii(t >= 3.5 ? Math.pow(1 - prog(t, 3.5, 4.1), 2) * 0.55 : 0);

      if (t < 3.5) {
        const n = t < 1 ? 0 : t < 1.9 ? 3 : t < 2.75 ? 2 : 1;
        if (n) {
          const a = t - [0, 2.75, 1.9, 1][n];
          put(digits[n], prog(a, 0, 0.1) * (1 - prog(a, 0.6, 0.9) * (n > 1 ? 0.85 : 0.2)));
        }
        codeBox(t);
      }

      put(words[0], prog(t, 11.85, 12.4));
      put(words[1], prog(t, 12.0, 12.6));
      put(words[2], prog(t, 12.2, 12.8));

      if (!stageTriggered && t >= DURATION) {
        stageTriggered = true;
        if (!completedRef.current) {
          completedRef.current = true;
          onCompleteRef.current();
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    // Wait briefly for fonts so lettering & code render cleanly, then start from t = 0
    const fontLoads = [
      `900 40px ${SANS}`,
      `700 11px ${MONO}`,
    ].map((f) => document.fonts.load(f));
    Promise.race([Promise.allSettled(fontLoads), new Promise((r) => setTimeout(r, 600))]).then(
      () => {
        if (cancelled) return;
        t0 = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    );

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[15] bg-[#010104] overflow-hidden pointer-events-none"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="w-full h-full object-cover block" />
    </motion.div>
  );
}
