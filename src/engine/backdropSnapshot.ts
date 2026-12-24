import * as THREE from 'three';

/**
 * Renders the static vermilion background and monumental "GENTLE CHAOS"
 * typography (zero fish) into an offscreen CanvasTexture aligned to the live
 * viewport. Used exclusively inside active liquid-glass ripple patches so
 * moving water waves genuinely refract the underlying ivory letters and
 * vermilion surface with zero seam and zero idle overlay.
 */
export function renderBackdropSnapshot(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  includeHeadlineWords = true
): void {
  const scale = Math.min(window.devicePixelRatio || 1, 1.5);
  const cw = Math.max(2, Math.round(width * scale));
  const ch = Math.max(2, Math.round(height * scale));
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(scale, scale);

  // Organic tonal vermilion ground matching .vermilion-canvas (#B80D09)
  const bgGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.46,
    0,
    width * 0.5,
    height * 0.46,
    Math.hypot(width, height) * 0.64
  );
  bgGrad.addColorStop(0, '#C1100B');
  bgGrad.addColorStop(0.56, '#B80D09');
  bgGrad.addColorStop(1, '#9E0905');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Pure fine-grain paper stipple (zero geometric pattern) so water ripples match the matte paper texture seamlessly
  const tile = document.createElement('canvas');
  tile.width = 128;
  tile.height = 128;
  const tCtx = tile.getContext('2d');
  if (tCtx) {
    const imgData = tCtx.createImageData(128, 128);
    const data = imgData.data;
    let seed = 0x51a7c3d1;
    for (let i = 0; i < data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const n = (seed >>> 24) / 255;
      // Subtle dark-crimson and warm-vermilion micro-tooth matching .vermilion-canvas
      if (n < 0.5) {
        data[i] = 70;
        data[i + 1] = 3;
        data[i + 2] = 2;
        data[i + 3] = Math.round((0.5 - n) * 44);
      } else {
        data[i] = 235;
        data[i + 1] = 68;
        data[i + 2] = 52;
        data[i + 3] = Math.round((n - 0.5) * 20);
      }
    }
    tCtx.putImageData(imgData, 0, 0);
    const pattern = ctx.createPattern(tile, 'repeat');
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width, height);
    }
  }

  const isDesktop = width >= 768;
  const ivory = '#f2ecdf';
  const serifFamily = '"Noto Serif Display", "Bodoni Moda", Georgia, serif';
  const jpFamily = '"Noto Serif JP", "Hiragino Mincho ProN", serif';

  ctx.fillStyle = ivory;
  ctx.textBaseline = 'alphabetic';

  if (isDesktop) {
    if (includeHeadlineWords) {
      const padX = width * 0.044;
      const targetW = width - padX * 2;

      const drawStretchedWord = (
        word: string,
        topRatio: number,
        heightRatio: number,
        baseFontSize: number,
        viewW: number,
        viewH: number,
        baselineY: number
      ) => {
        const boxTop = height * topRatio;
        const boxH = height * heightRatio;
        const sx = targetW / viewW;
        const sy = boxH / viewH;

        ctx.save();
        ctx.translate(padX, boxTop);
        ctx.scale(sx, sy);
        ctx.font = `632 ${baseFontSize}px ${serifFamily}`;
        const measured = ctx.measureText(word).width || viewW;
        const letterScaleX = (viewW - 4) / measured;
        ctx.scale(letterScaleX, 1);
        ctx.fillText(word, 0, baselineY);
        ctx.restore();
      };

      drawStretchedWord('GENTLE', 0.106, 0.342, 365, 1320, 290, 274);
      drawStretchedWord('CHAOS', 0.474, 0.402, 365, 1320, 290, 274);
    }

    // Vertical Japanese annotation inside the O of CHAOS
    const jpChars = ['生', 'き', 'て', 'い', 'る', '芸', '術'];
    const jpX = width * 0.712;
    const jpCenterY = height * 0.676;
    const jpStep = 15.8;
    const jpStartY = jpCenterY - ((jpChars.length - 1) * jpStep) * 0.5;
    ctx.save();
    ctx.font = `500 12px ${jpFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(242, 236, 223, 0.95)';
    for (let i = 0; i < jpChars.length; i++) {
      ctx.fillText(jpChars[i], jpX, jpStartY + i * jpStep);
    }
    ctx.restore();
  } else if (includeHeadlineWords) {
    const padX = width * 0.07;
    const targetW = width - padX * 2;

    const drawCondensedMobileWord = (word: string, topRatio: number, heightRatio: number) => {
      const boxTop = height * topRatio;
      const boxH = height * heightRatio;
      const sx = targetW / 600;
      const sy = boxH / 400;

      ctx.save();
      ctx.translate(padX, boxTop);
      ctx.scale(sx, sy);
      ctx.font = `632 495px ${serifFamily}`;
      const measured = ctx.measureText(word).width || 600;
      ctx.scale(598 / measured, 1);
      ctx.fillText(word, 0, 376);
      ctx.restore();
    };

    drawCondensedMobileWord('GENTLE', 0.126, 0.298);
    drawCondensedMobileWord('CHAOS', 0.454, 0.298);
  }

  ctx.restore();
}

export function createBackdropSnapshotTexture(
  width: number,
  height: number,
  includeHeadlineWords = true
): {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  renderBackdropSnapshot(canvas, width, height, includeHeadlineWords);
  const texture = new THREE.CanvasTexture(canvas);
  // Keep in raw display sRGB (NoColorSpace) so ShaderMaterial samples exact #B80D09 without darkening
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return { canvas, texture };
}
