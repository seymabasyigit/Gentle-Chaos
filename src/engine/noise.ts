/**
 * Seeded PRNG (Mulberry32) and continuous 2D gradient noise / FBM
 * designed for long-duration, non-repeating procedural steering fields.
 */

export function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SeededNoise2D {
  private readonly perm: Uint8Array;
  private readonly gradX: Float32Array;
  private readonly gradY: Float32Array;

  constructor(seed: number) {
    const rand = createPrng(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }

    this.perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255];
    }

    this.gradX = new Float32Array(256);
    this.gradY = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const angle = rand() * Math.PI * 2;
      this.gradX[i] = Math.cos(angle);
      this.gradY[i] = Math.sin(angle);
    }
  }

  private fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  public sample(x: number, y: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const X = xi & 255;
    const Y = yi & 255;

    const u = this.fade(xf);
    const v = this.fade(yf);

    const aa = this.perm[this.perm[X] + Y];
    const ab = this.perm[this.perm[X] + Y + 1];
    const ba = this.perm[this.perm[X + 1] + Y];
    const bb = this.perm[this.perm[X + 1] + Y + 1];

    const dAA = this.gradX[aa] * xf + this.gradY[aa] * yf;
    const dBA = this.gradX[ba] * (xf - 1) + this.gradY[ba] * yf;
    const dAB = this.gradX[ab] * xf + this.gradY[ab] * (yf - 1);
    const dBB = this.gradX[bb] * (xf - 1) + this.gradY[bb] * (yf - 1);

    const x1 = dAA + u * (dBA - dAA);
    const x2 = dAB + u * (dBB - dAB);
    return x1 + v * (x2 - x1);
  }

  /**
   * Multi-octave smooth fractal Brownian motion in roughly [-1, 1].
   */
  public fbm(x: number, y: number, octaves = 3): number {
    let total = 0;
    let amp = 0.58;
    let freq = 1.0;
    let norm = 0;

    for (let i = 0; i < octaves; i++) {
      total += this.sample(x * freq, y * freq) * amp;
      norm += amp;
      amp *= 0.48;
      freq *= 2.03;
    }

    return total / norm;
  }
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}
