import * as THREE from "three";

export interface FurPBRSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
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

export function createWordTexture(
  phrase: string,
  options?: { width?: number; height?: number; fontSize?: number; color?: string }
): THREE.CanvasTexture {
  const width = options?.width ?? 512;
  const height = options?.height ?? 112;
  const fontSize = options?.fontSize ?? 58;
  const color = options?.color ?? "#0a0d14";

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;

  const metrics = ctx.measureText(phrase);
  const maxWidth = width * 0.9;
  if (metrics.width > maxWidth) {
    const scale = maxWidth / metrics.width;
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, 1);
    ctx.fillText(phrase, 0, 2);
    ctx.restore();
  } else {
    ctx.fillText(phrase, width / 2, height / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createFurPBRTextures(
  baseHex: string,
  highlightHex: string,
  shadowHex: string,
  seed: number,
  options?: { repeatX?: number; repeatY?: number; horizontal?: boolean }
): FurPBRSet {
  const size = 512;
  const rand = mulberry32(seed);
  const repeatX = options?.repeatX ?? 2;
  const repeatY = options?.repeatY ?? 2;
  const horizontal = options?.horizontal ?? false;

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d")!;

  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = "#6e6e6e";
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = "#cfcfcf";
  rCtx.fillRect(0, 0, size, size);

  // Subtle undercoat mottling for organic depth
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 14 + rand() * 38;
    const g = aCtx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rand() > 0.5 ? highlightHex + "1f" : shadowHex + "24");
    g.addColorStop(1, "rgba(0,0,0,0)");
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(x, y, rad, 0, Math.PI * 2);
    aCtx.fill();
  }

  const strandCount = 6500;
  for (let i = 0; i < strandCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 12 + rand() * 26;
    const sway = (rand() - 0.5) * 6;
    const lw = 0.7 + rand() * 1.45;
    const tone = rand();
    const color =
      tone < 0.3 ? shadowHex : tone < 0.76 ? baseHex : highlightHex;
    const alpha = 0.35 + rand() * 0.48;

    const dx = horizontal ? len : sway;
    const dy = horizontal ? sway : len;

    aCtx.strokeStyle = color;
    aCtx.globalAlpha = alpha;
    aCtx.lineWidth = lw;
    aCtx.lineCap = "round";
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.quadraticCurveTo(x + dx * 0.5 + (rand() - 0.5) * 2.5, y + dy * 0.5, x + dx, y + dy);
    aCtx.stroke();

    const bumpVal = Math.floor(110 + tone * 135);
    bCtx.strokeStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
    bCtx.globalAlpha = 0.45;
    bCtx.lineWidth = lw * 0.9;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + dx, y + dy);
    bCtx.stroke();

    const roughVal = Math.floor(175 + (1 - tone) * 65);
    rCtx.strokeStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
    rCtx.globalAlpha = 0.38;
    rCtx.lineWidth = lw;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + dx, y + dy);
    rCtx.stroke();
  }

  aCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  rCtx.globalAlpha = 1;

  const configure = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = 4;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  const map = configure(albedoCanvas, true);
  const bumpMap = configure(bumpCanvas, false);
  const roughnessMap = configure(roughCanvas, false);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createFurShellAlphaTexture(seed = 909): THREE.CanvasTexture {
  const size = 256;
  const rand = mulberry32(seed);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, size, size);

  // Fine scattered hair tips for layered shell fur silhouettes
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.0 + rand() * 2.2;
    const lum = Math.floor(205 + rand() * 50);
    ctx.fillStyle = `rgba(${lum},${lum},${lum},${0.45 + rand() * 0.5})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (1.2 + rand() * 1.1), (rand() - 0.5) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.needsUpdate = true;
  return tex;
}

export function createFaceMaskTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const rand = mulberry32(4242);

  // Rich auburn base
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#9e3f18");
  grad.addColorStop(0.35, "#c55622");
  grad.addColorStop(0.7, "#b6491b");
  grad.addColorStop(1, "#7a2c11");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Front face center aligns around UV x=0.5 (or rotated properly in Three.js SphereGeometry)
  const drawSoftOval = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string,
    rot = 0,
    alpha = 1
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(0.72, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Warm cream forehead eyebrow spots (iconic red panda teardrop brows)
  drawSoftOval(214, 196, 26, 16, "#fbf1e3", -0.28, 0.96);
  drawSoftOval(298, 196, 26, 16, "#fbf1e3", 0.28, 0.96);

  // Plump creamy cheek patches
  drawSoftOval(190, 290, 58, 44, "#fff6eb", -0.22, 0.97);
  drawSoftOval(322, 290, 58, 44, "#fff6eb", 0.22, 0.97);

  // Soft cream muzzle bridge & chin
  drawSoftOval(256, 308, 44, 34, "#fff6eb", 0, 0.97);
  drawSoftOval(256, 342, 34, 24, "#f6e7d4", 0, 0.9);

  // Dark rust tear stripes from eye corners toward mouth
  drawSoftOval(222, 286, 13, 46, "#6f250d", 0.18, 0.85);
  drawSoftOval(290, 286, 13, 46, "#6f250d", -0.18, 0.85);

  // Subtle forehead darkening between ears
  drawSoftOval(256, 152, 68, 36, "#8c3211", 0, 0.55);

  // Hair strokes over the entire mask so transitions look furry & natural
  for (let i = 0; i < 4200; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const px = ctx.getImageData(Math.min(511, Math.floor(x)), Math.min(511, Math.floor(y)), 1, 1).data;
    const bright = rand() > 0.5 ? 16 : -16;
    const r = Math.min(255, Math.max(0, px[0] + bright));
    const g = Math.min(255, Math.max(0, px[1] + bright));
    const b = Math.min(255, Math.max(0, px[2] + bright));
    ctx.strokeStyle = `rgba(${r},${g},${b},0.42)`;
    ctx.lineWidth = 0.8 + rand() * 1.1;
    const ang = Math.atan2(y - 240, x - 256);
    const len = 6 + rand() * 10;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createEyeIrisTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const rand = mulberry32(777);

  ctx.fillStyle = "#160d09";
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const g = ctx.createRadialGradient(cx, cy, 18, cx, cy, 118);
  g.addColorStop(0, "#090504");
  g.addColorStop(0.45, "#23120b");
  g.addColorStop(0.75, "#4c2716");
  g.addColorStop(0.92, "#2a140a");
  g.addColorStop(1, "#0d0604");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 120, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2;
    ctx.strokeStyle = rand() > 0.5 ? "rgba(130, 72, 42, 0.25)" : "rgba(15, 7, 4, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
    ctx.lineTo(cx + Math.cos(a) * (88 + rand() * 24), cy + Math.sin(a) * (88 + rand() * 24));
    ctx.stroke();
  }

  // Deep pupil center
  ctx.fillStyle = "#040202";
  ctx.beginPath();
  ctx.arc(cx, cy, 46, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPlacardTexture(
  title: "SORRY" | "THANK YOU",
  subtitle?: string
): THREE.CanvasTexture {
  const width = 1024;
  const height = 560;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const rand = mulberry32(title === "SORRY" ? 1313 : 2424);

  // Warm handmade cream cotton paper card
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#fffdf9");
  bg.addColorStop(0.5, "#fbf5ea");
  bg.addColorStop(1, "#f2e7d5");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Delicate paper fiber grain
  for (let i = 0; i < 1200; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const alpha = 0.02 + rand() * 0.035;
    ctx.fillStyle = rand() > 0.5 ? `rgba(120,86,56,${alpha})` : `rgba(255,255,255,${alpha * 2})`;
    ctx.fillRect(x, y, 2 + rand() * 6, 1 + rand() * 1.5);
  }

  // Fine stitched inner border
  ctx.save();
  ctx.strokeStyle = title === "SORRY" ? "rgba(181, 73, 27, 0.34)" : "rgba(232, 68, 134, 0.38)";
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 12]);
  ctx.strokeRect(38, 38, width - 76, height - 76);
  ctx.restore();

  // Solid outer trim
  ctx.strokeStyle = "rgba(72, 42, 24, 0.22)";
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Corner pin rivets
  const pins = [
    [64, 64],
    [width - 64, 64],
    [64, height - 64],
    [width - 64, height - 64],
  ];
  for (const [px, py] of pins) {
    ctx.fillStyle = "#c98b55";
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f2c99b";
    ctx.beginPath();
    ctx.arc(px - 2.5, py - 2.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Main message
  ctx.fillStyle = "#0b0e14";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const fontSize = title === "SORRY" ? 210 : 128;
  ctx.font = `700 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
  ctx.fillText(title, width / 2, subtitle ? height / 2 - 22 : height / 2 + 8);

  if (subtitle) {
    ctx.fillStyle = title === "SORRY" ? "#7e3b20" : "#b81d60";
    ctx.font = `italic 500 44px "Playfair Display", Georgia, serif`;
    ctx.fillText(subtitle, width / 2, height / 2 + 114);
  }

  // Tiny soft heart emblem near bottom center
  const hx = width / 2;
  const hy = height - 88;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.fillStyle = title === "SORRY" ? "#e0587e" : "#ff4f97";
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.bezierCurveTo(-22, -4, -22, -22, 0, -10);
  ctx.bezierCurveTo(22, -22, 22, -4, 0, 12);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.4, "rgba(255,244,230,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
