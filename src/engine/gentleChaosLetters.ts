import * as THREE from 'three';

export interface LetterDepthZone {
  id: string;
  char: string;
  depth: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface LetterRenderSprite {
  id: string;
  char: string;
  depth: number;
  worldX: number;
  worldY: number;
  worldW: number;
  worldH: number;
  zone: LetterDepthZone;
  texture: THREE.CanvasTexture;
}

interface WordLayoutSpec {
  word: string;
  depths: number[];
  padXRatio: number;
  topRatio: number;
  heightRatio: number;
  viewW: number;
  viewH: number;
  baselineY: number;
  fontSize: number;
  fontWeight: number;
  targetTextLen: number;
}

const IVORY_HEX = '#f2ecdf';
const SERIF_FAMILY = '"Noto Serif Display", "Bodoni Moda", Georgia, serif';

/**
 * Individual sculptural depth planes for each letterform of "GENTLE CHAOS".
 * Adjacent horizontal AND vertical letters alternate cleanly between lower
 * (~0.36-0.44) and upper (~0.58-0.66) depth bands so swimming koi weave
 * seamlessly behind some letterforms and in front of neighboring ones.
 */
const GENTLE_DEPTHS = [0.36, 0.62, 0.4, 0.66, 0.44, 0.58];
const CHAOS_DEPTHS = [0.58, 0.38, 0.64, 0.42, 0.6];

function getWordSpecs(width: number): WordLayoutSpec[] {
  const isDesktop = width >= 768;
  if (isDesktop) {
    return [
      {
        word: 'GENTLE',
        depths: GENTLE_DEPTHS,
        padXRatio: 0.044,
        topRatio: 0.106,
        heightRatio: 0.342,
        viewW: 1320,
        viewH: 290,
        baselineY: 274,
        fontSize: 365,
        fontWeight: 632,
        targetTextLen: 1316,
      },
      {
        word: 'CHAOS',
        depths: CHAOS_DEPTHS,
        padXRatio: 0.044,
        topRatio: 0.474,
        heightRatio: 0.402,
        viewW: 1320,
        viewH: 290,
        baselineY: 274,
        fontSize: 365,
        fontWeight: 632,
        targetTextLen: 1316,
      },
    ];
  }

  return [
    {
      word: 'GENTLE',
      depths: GENTLE_DEPTHS,
      padXRatio: 0.07,
      topRatio: 0.126,
      heightRatio: 0.298,
      viewW: 600,
      viewH: 400,
      baselineY: 376,
      fontSize: 495,
      fontWeight: 632,
      targetTextLen: 598,
    },
    {
      word: 'CHAOS',
      depths: CHAOS_DEPTHS,
      padXRatio: 0.07,
      topRatio: 0.454,
      heightRatio: 0.298,
      viewW: 600,
      viewH: 400,
      baselineY: 376,
      fontSize: 495,
      fontWeight: 632,
      targetTextLen: 598,
    },
  ];
}

/**
 * Builds crisp, Retina-resolution individual CanvasTexture sprites for every
 * letter of "GENTLE" and "CHAOS", aligned precisely to the viewport typography
 * coordinates and assigned alternating sculptural Z-depth planes for seamless
 * koi-letter weaving inside Three.js.
 */
export function buildGentleChaosLetterSprites(
  viewportW: number,
  viewportH: number,
  dpr: number
): LetterRenderSprite[] {
  const specs = getWordSpecs(viewportW);
  const effectiveDpr = Math.max(1, Math.min(dpr, 2));

  // Lightweight scratch context for exact glyph advance & kerning measurement
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = 4;
  measureCanvas.height = 4;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) return [];

  const sprites: LetterRenderSprite[] = [];
  let globalIdx = 0;

  for (const spec of specs) {
    const padX = viewportW * spec.padXRatio;
    const targetW = viewportW - padX * 2;
    const boxTop = viewportH * spec.topRatio;
    const boxH = viewportH * spec.heightRatio;

    const sx = targetW / spec.viewW;
    const sy = boxH / spec.viewH;

    mCtx.font = `${spec.fontWeight} ${spec.fontSize}px ${SERIF_FAMILY}`;
    const fullMeasured = mCtx.measureText(spec.word).width || spec.viewW;
    const letterScaleX = spec.targetTextLen / fullMeasured;
    const totalScaleX = sx * letterScaleX;

    // Generous vertical padding in screen px so tall Bodoni ascenders/descenders never clip
    const vPadTop = boxH * 0.14;
    const vPadBottom = boxH * 0.14;
    const spriteScreenH = boxH + vPadTop + vPadBottom;
    const spriteScreenTop = boxTop - vPadTop;

    for (let i = 0; i < spec.word.length; i++) {
      const ch = spec.word[i];
      const prefixW = i === 0 ? 0 : mCtx.measureText(spec.word.slice(0, i)).width;
      const nextPrefixW = mCtx.measureText(spec.word.slice(0, i + 1)).width;
      const charAdvance = Math.max(1, nextPrefixW - prefixW);

      const charScreenLeft = padX + prefixW * totalScaleX;
      const charScreenW = charAdvance * totalScaleX;

      // Pad horizontally for italic/serif overhang without clipping neighboring letters
      const hPad = Math.max(10, charScreenW * 0.24);
      const spriteScreenLeft = charScreenLeft - hPad;
      const spriteScreenW = charScreenW + hPad * 2;

      const cw = Math.max(4, Math.ceil(spriteScreenW * effectiveDpr));
      const chPx = Math.max(4, Math.ceil(spriteScreenH * effectiveDpr));

      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = chPx;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.clearRect(0, 0, cw, chPx);
        ctx.save();
        ctx.scale(effectiveDpr, effectiveDpr);
        ctx.translate(hPad, vPadTop);
        ctx.scale(totalScaleX, sy);
        ctx.font = `${spec.fontWeight} ${spec.fontSize}px ${SERIF_FAMILY}`;
        ctx.fillStyle = IVORY_HEX;
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(ch, 0, spec.baselineY);
        ctx.restore();
      }

      const texture = new THREE.CanvasTexture(canvas);
      // Keep raw display sRGB so ShaderMaterial renders exact #f2ecdf on both screen and ripple RT
      texture.colorSpace = THREE.NoColorSpace;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      texture.needsUpdate = true;

      // Convert screen coordinates (origin top-left) to OrthographicCamera world coordinates
      const worldCenterX = spriteScreenLeft + spriteScreenW * 0.5 - viewportW * 0.5;
      const worldCenterY = viewportH * 0.5 - (spriteScreenTop + spriteScreenH * 0.5);

      const zoneMinX = charScreenLeft - viewportW * 0.5;
      const zoneMaxX = charScreenLeft + charScreenW - viewportW * 0.5;
      const zoneMaxY = viewportH * 0.5 - boxTop;
      const zoneMinY = viewportH * 0.5 - (boxTop + boxH);

      const depth = spec.depths[i] ?? 0.5;
      const id = `${ch}${globalIdx++}`;

      sprites.push({
        id,
        char: ch,
        depth,
        worldX: worldCenterX,
        worldY: worldCenterY,
        worldW: spriteScreenW,
        worldH: spriteScreenH,
        zone: {
          id,
          char: ch,
          depth,
          minX: zoneMinX,
          maxX: zoneMaxX,
          minY: zoneMinY,
          maxY: zoneMaxY,
        },
        texture,
      });
    }
  }

  return sprites;
}
