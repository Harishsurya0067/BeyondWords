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

export interface TextFormationData {
  positions: Float32Array;
  count: number;
}

/**
 * Samples pixel coordinates from an offscreen canvas rendering "HAPPY NEW YEAR"
 * so thousands of tiny word particles physically assemble into giant readable text.
 */
export function sampleHappyNewYearTargets(count: number): TextFormationData {
  const width = 1100;
  const height = 520;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Two monumental balanced lines so composition reads clearly across desktop/laptop screens
  ctx.font = `800 220px "Space Grotesk", "Inter", Arial Black, system-ui, sans-serif`;
  ctx.fillText("HAPPY", width / 2, height * 0.3);

  ctx.font = `800 185px "Space Grotesk", "Inter", Arial Black, system-ui, sans-serif`;
  ctx.fillText("NEW YEAR", width / 2, height * 0.72);

  const img = ctx.getImageData(0, 0, width, height).data;
  const pixels: Array<[number, number]> = [];
  const step = 3;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const alpha = img[(y * width + x) * 4 + 3];
      if (alpha > 110) {
        pixels.push([x, y]);
      }
    }
  }

  const rand = mulberry32(2027);
  const positions = new Float32Array(count * 3);
  const worldWidth = 9.4;
  const worldHeight = worldWidth * (height / width);

  for (let i = 0; i < count; i++) {
    const pick = pixels.length > 0 ? pixels[Math.floor(rand() * pixels.length)] : [width / 2, height / 2];
    const jitterX = (rand() - 0.5) * 2.4;
    const jitterY = (rand() - 0.5) * 2.4;
    const nx = (pick[0] + jitterX) / width - 0.5;
    const ny = 0.5 - (pick[1] + jitterY) / height;

    positions[i * 3] = nx * worldWidth;
    positions[i * 3 + 1] = ny * worldHeight + 0.15;
    positions[i * 3 + 2] = (rand() - 0.5) * 0.38;
  }

  return { positions, count };
}

/**
 * Samples pixel coordinates from an offscreen canvas rendering "SORRY"
 * so thousands of floating "SORRY" words form giant readable typography
 * in the Sakura garden before dispersing and sculpting the 3D red panda.
 */
export function sampleSorryTextTargets(count: number): TextFormationData {
  const width = 960;
  const height = 340;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 220px "Space Grotesk", "Inter", Arial Black, system-ui, sans-serif`;
  ctx.fillText("SORRY", width / 2, height / 2);

  const img = ctx.getImageData(0, 0, width, height).data;
  const pixels: Array<[number, number]> = [];
  const step = 3;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (img[(y * width + x) * 4 + 3] > 110) {
        pixels.push([x, y]);
      }
    }
  }

  const rand = mulberry32(3031);
  const positions = new Float32Array(count * 3);
  const worldWidth = 7.4;
  const worldHeight = worldWidth * (height / width);

  for (let i = 0; i < count; i++) {
    const pick = pixels.length > 0 ? pixels[Math.floor(rand() * pixels.length)] : [width / 2, height / 2];
    const jitterX = (rand() - 0.5) * 2.2;
    const jitterY = (rand() - 0.5) * 2.2;
    const nx = (pick[0] + jitterX) / width - 0.5;
    const ny = 0.5 - (pick[1] + jitterY) / height;

    positions[i * 3] = nx * worldWidth;
    positions[i * 3 + 1] = ny * worldHeight + 0.35;
    positions[i * 3 + 2] = (rand() - 0.5) * 0.35;
  }

  return { positions, count };
}

export interface PandaFormationData {
  positions: Float32Array;
  colors: Float32Array;
  count: number;
}

/**
 * Samples exact 3D surface positions + authentic red panda fur colors matching the
 * sculpted 3D RedPanda rig (head, ears, plump cheeks, torso, limbs, paws, and ringed bushy tail).
 */
export function samplePandaSurfaceTargets(count: number): PandaFormationData {
  const rand = mulberry32(5150);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const RUST = [0.79, 0.34, 0.13];
  const RUST_DEEP = [0.58, 0.21, 0.08];
  const CREAM = [0.98, 0.94, 0.87];
  const ESPRESSO = [0.19, 0.11, 0.08];
  const PLACARD = [0.96, 0.92, 0.84];

  const writePoint = (i: number, x: number, y: number, z: number, rgb: number[]) => {
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    // Slight natural fur hue jitter
    const v = (rand() - 0.5) * 0.08;
    colors[i * 3] = Math.min(1, Math.max(0, rgb[0] + v));
    colors[i * 3 + 1] = Math.min(1, Math.max(0, rgb[1] + v * 0.8));
    colors[i * 3 + 2] = Math.min(1, Math.max(0, rgb[2] + v * 0.6));
  };

  const sampleEllipsoid = (
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number
  ) => {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const shell = 0.86 + rand() * 0.22;
    const sp = Math.sin(phi);
    return [
      cx + rx * shell * sp * Math.cos(theta),
      cy + ry * shell * Math.cos(phi),
      cz + rz * shell * sp * Math.sin(theta),
    ];
  };

  // Weighted anatomical regions so the silhouette reads cleanly as a red panda immediately
  for (let i = 0; i < count; i++) {
    const r = rand();

    if (r < 0.29) {
      // Head & plump cheeks (shifted slightly forward & tilted gently)
      const [x, y, z] = sampleEllipsoid(0, 0.92, 0.12, 0.72, 0.61, 0.62);
      const isCheekCream = z > 0.36 && y > 0.66 && y < 1.0 && Math.abs(x) > 0.22;
      const isBrowCream = z > 0.52 && y > 1.08 && y < 1.24 && Math.abs(x) > 0.12 && Math.abs(x) < 0.36;
      const isMuzzle = z > 0.52 && y > 0.68 && y < 0.9 && Math.abs(x) < 0.26;
      writePoint(
        i,
        x,
        y,
        z,
        isCheekCream || isBrowCream || isMuzzle ? CREAM : RUST
      );
    } else if (r < 0.39) {
      // Rounded upright ears (left / right)
      const side = rand() > 0.5 ? 1 : -1;
      const [x, y, z] = sampleEllipsoid(side * 0.56, 1.46, 0.04, 0.22, 0.27, 0.12);
      const isInner = z > 0.08 && Math.abs(x - side * 0.54) < 0.13 && y < 1.56;
      writePoint(i, x, y, z, isInner ? CREAM : y > 1.58 ? ESPRESSO : RUST_DEEP);
    } else if (r < 0.66) {
      // Rounded apologetic torso & belly
      const [x, y, z] = sampleEllipsoid(0, -0.18, -0.05, 0.68, 0.84, 0.6);
      const isBelly = z > 0.28 && y < 0.25 && Math.abs(x) < 0.44;
      writePoint(i, x, y, z, isBelly ? ESPRESSO : RUST);
    } else if (r < 0.74) {
      // Front arms & paws gripping placard
      const side = rand() > 0.5 ? 1 : -1;
      const [x, y, z] = sampleEllipsoid(side * 0.52, -0.06, 0.44, 0.21, 0.36, 0.26);
      writePoint(i, x, y, z, y < -0.16 ? ESPRESSO : RUST_DEEP);
    } else if (r < 0.81) {
      // Seated hind legs / dark paws
      const side = rand() > 0.5 ? 1 : -1;
      const [x, y, z] = sampleEllipsoid(side * 0.46, -0.92, 0.24, 0.26, 0.22, 0.34);
      writePoint(i, x, y, z, ESPRESSO);
    } else if (r < 0.85) {
      // Front placard silhouette (held cleanly in front of chest)
      const px = (rand() - 0.5) * 1.18;
      const py = -0.08 + (rand() - 0.5) * 0.62;
      const pz = 0.78 + (rand() - 0.5) * 0.04;
      writePoint(i, px, py, pz, PLACARD);
    } else {
      // Iconic lush ringed bushy tail curving out to the right-side silhouette!
      const t = rand(); // 0 = base behind body, 1 = fluffy tail tip
      const angle = t * Math.PI * 0.82;
      const tx = 0.42 + Math.sin(angle) * 1.25;
      const ty = -0.78 + t * 0.68 - Math.cos(angle * 2) * 0.14;
      const tz = -0.58 - Math.sin(t * Math.PI) * 0.34;
      const radius = 0.2 + Math.sin(t * Math.PI * 0.88) * 0.18;

      const phi = rand() * Math.PI * 2;
      const off = radius * (0.75 + rand() * 0.32);
      const px = tx + Math.cos(phi) * off * 0.55;
      const py = ty + Math.sin(phi) * off;
      const pz = tz + Math.cos(phi) * off * 0.85;

      const ringIdx = Math.floor(t * 7);
      const isTip = t > 0.88;
      writePoint(i, px, py, pz, isTip || ringIdx % 2 === 1 ? ESPRESSO : RUST);
    }
  }

  return { positions, colors, count };
}
