import * as THREE from 'three';

/**
 * Loads an original photographic butterfly koi image and performs conservative,
 * silhouette-aware matting cleanup without eroding delicate translucent fins or
 * altering the fish's original photographic colors, scales, or markings.
 *
 * Cleanup pipeline:
 * 1. Zero out imperceptible background haze (alpha < 10) and clear RGB on empty
 *    pixels so hidden gray/white background bytes never bleed into mipmaps.
 * 2. Remove detached floating background specks (isolated stray pixels in a 5x5
 *    neighborhood) while leaving continuously attached barbels & fin rays intact.
 * 3. Decontaminate bright white matte fringes ONLY on the outer 1-2px silhouette
 *    border adjacent to transparent background, pulling fringe RGB gently toward
 *    nearby solid fish pixels and trimming pure-white low-alpha halo artifacts.
 * 4. Run 3-pass premultiply-safe RGB edge dilation outward into alpha=0 pixels
 *    to eliminate gray/white mipmap halos on the #B80D09 vermilion ground.
 */
export async function loadProcessedKoiTexture(
  url: string,
  maxDimension: number,
  maxAnisotropy: number
): Promise<THREE.CanvasTexture> {
  const img = await loadImage(url);

  // Preserve exact original 2:3 aspect ratio
  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for texture preprocessing.');
  }

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const totalPixels = width * height;

  // Step 1: Remove imperceptible alpha haze and build solid occupancy mask
  const occupied = new Uint8Array(totalPixels);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const a = data[i + 3];
    if (a < 10) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 0;
    } else if (a >= 24) {
      occupied[p] = 1;
    }
  }

  // Step 2: Remove detached floating background specks (5x5 neighborhood check)
  for (let y = 2; y < height - 2; y++) {
    const rowOffset = y * width;
    for (let x = 2; x < width - 2; x++) {
      const p = rowOffset + x;
      const idx = p * 4;
      const a = data[idx + 3];
      if (a === 0) continue;

      let neighbors = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const nRow = (y + dy) * width + x;
        for (let dx = -2; dx <= 2; dx++) {
          if (dx === 0 && dy === 0) continue;
          neighbors += occupied[nRow + dx];
        }
      }

      if (neighbors <= 4 || (a < 42 && neighbors <= 7)) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      }
    }
  }

  // Step 3: Outer-boundary white-fringe decontamination (never erodes interior fin silk)
  const snapshot = new Uint8ClampedArray(data);
  for (let y = 2; y < height - 2; y++) {
    const rowOffset = y * width;
    for (let x = 2; x < width - 2; x++) {
      const p = rowOffset + x;
      const idx = p * 4;
      const a = snapshot[idx + 3];
      if (a === 0 || a >= 232) continue;

      // Check whether this semi-transparent pixel actually touches empty background within 2px
      let touchesEmpty = false;
      for (let dy = -2; dy <= 2 && !touchesEmpty; dy++) {
        const nRow = (y + dy) * width + x;
        for (let dx = -2; dx <= 2; dx++) {
          if (snapshot[(nRow + dx) * 4 + 3] === 0) {
            touchesEmpty = true;
            break;
          }
        }
      }
      if (!touchesEmpty) continue;

      const r = snapshot[idx];
      const g = snapshot[idx + 1];
      const b = snapshot[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

      // Gather interior solid/stronger fish pixels within a 5x5 window
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let wSum = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const nRow = (y + dy) * width + x;
        for (let dx = -2; dx <= 2; dx++) {
          const nIdx = (nRow + dx) * 4;
          const na = snapshot[nIdx + 3];
          if (na >= Math.max(150, a + 45)) {
            const w = na * na;
            rSum += snapshot[nIdx] * w;
            gSum += snapshot[nIdx + 1] * w;
            bSum += snapshot[nIdx + 2] * w;
            wSum += w;
          }
        }
      }

      if (wSum > 0) {
        const ir = rSum / wSum;
        const ig = gSum / wSum;
        const ib = bSum / wSum;
        const interiorLum = 0.299 * ir + 0.587 * ig + 0.114 * ib;

        // If the outer anti-aliased edge is contaminated by pale/white background matting,
        // pull its color cleanly toward the true interior fish pigment.
        if (lum > interiorLum + 14 || (lum > 226 && a < 165)) {
          const alphaNorm = a / 255;
          const decontam = Math.min(0.88, (1 - alphaNorm) * 0.92 + (lum > 235 ? 0.22 : 0));
          data[idx] = Math.round(r + (ir - r) * decontam);
          data[idx + 1] = Math.round(g + (ig - g) * decontam);
          data[idx + 2] = Math.round(b + (ib - b) * decontam);
        }
      }

      // Trim pure-white low-alpha outer fringe halo specks
      if (a < 88 && lum > 234 && sat < 0.09) {
        data[idx + 3] = Math.round(a * 0.35);
      } else if (a < 40 && lum > 220) {
        data[idx + 3] = Math.round(a * 0.55);
      }
    }
  }

  // Step 4: Premultiply-safe 3px RGB edge dilation into fully transparent pixels
  // Completely prevents gray/white mipmap halos along translucent fin outlines on #B80D09.
  const bled = new Uint8Array(totalPixels);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    if (data[i + 3] > 14) {
      bled[p] = 1;
    } else if (data[i + 3] === 0) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
    }
  }

  for (let pass = 0; pass < 3; pass++) {
    const copy = new Uint8ClampedArray(data);
    const prevBled = new Uint8Array(bled);
    for (let y = 1; y < height - 1; y++) {
      const rowOffset = y * width;
      for (let x = 1; x < width - 1; x++) {
        const p = rowOffset + x;
        if (prevBled[p] !== 0) continue;
        const idx = p * 4;

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let wSum = 0;

        for (let dy = -1; dy <= 1; dy++) {
          const nRow = (y + dy) * width + x;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const np = nRow + dx;
            if (prevBled[np] === 0) continue;
            const nIdx = np * 4;
            const na = copy[nIdx + 3] || 28;
            rSum += copy[nIdx] * na;
            gSum += copy[nIdx + 1] * na;
            bSum += copy[nIdx + 2] * na;
            wSum += na;
          }
        }

        if (wSum > 0) {
          data[idx] = Math.round(rSum / wSum);
          data[idx + 1] = Math.round(gSum / wSum);
          data[idx + 2] = Math.round(bSum / wSum);
          data[idx + 3] = 0;
          bled[p] = 1;
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.max(1, Math.min(maxAnisotropy, 8));
  texture.needsUpdate = true;

  return texture;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load koi asset: ${url}`));
    img.src = url;
  });
}
