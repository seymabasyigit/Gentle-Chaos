import type {
  GlobalMotionParams,
  KoiDefinition,
  KoiId,
  KoiMotionParams,
} from '../types/koi';

const BASE_URL = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

const withBase = (assetRelativePath: string): string =>
  `${BASE_URL}${assetRelativePath.replace(/^\/+/, '')}`;

export const DEFAULT_GLOBAL_PARAMS: GlobalMotionParams = {
  overallSpeed: 1.0,
  motionComplexity: 1.0,
  overlapFrequency: 0.72,
  depthVariation: 1.0,
  rippleIntensity: 1.0,
  largeFishPeripheralPref: 0.82,
  headlineAvoidanceStrength: 0.68,
  peripheralZoneWidth: 0.36,
  centerCrossingProbability: 0.24,
  edgeReentryBehavior: 0.65,
  paused: false,
  seed: 202604,
};

/**
 * Five V3 photorealistic straight-poised butterfly koi assets (1664x2496, 2:3, RGBA).
 * Previous V1 & V2 textures remain preserved untouched on disk.
 * Relative visual sizes (normalized to visible fish silhouette):
 * - KOHAKU:        1.44 (monumental hero, broad confident peripheral glides)
 * - PLATINUM:      1.22 (large, majestic, floating glides)
 * - TANCHO:        1.00 (generous, calm, luminous symmetry)
 * - ORANGE UTSURI: 0.84 (energetic, expressive ribbon-fin arcs)
 * - DARK UTSURI:   0.62 (smallest, most agile, weaves freely through typography)
 */
export const KOI_DEFINITIONS: KoiDefinition[] = [
  {
    id: 'kohaku',
    index: 1,
    name: 'Kohaku',
    japaneseName: '紅白',
    varietyLabel: '1 紅白 Kohaku',
    assetPath: withBase('assets/aistudio/koi-kohaku-v3.png'),
    backupAssetPath: withBase(
      'assets/aistudio/Gemini_Generated_Image_dd5e0b462dacecd0_07c3fd83.png'
    ),
    aspectRatio: 1664 / 2496,
    silhouetteScaleFactor: 0.953,
    personalityNote:
      'Dominant hero fish with broad, confident trajectories and strong graceful undulation along the outer framing and occasional weaves through the headline.',
    seedOffset: 101.37,
    anatomy: {
      headY: 0.92,
      tailBaseY: 0.305,
      tailTipY: 0.037,
      // Measured V3 poised straight spine with gentle organic caudal flow
      spineX: [0.499, 0.499, 0.478, 0.545],
      leftPectoralY: [0.58, 0.75],
      rightPectoralY: [0.56, 0.75],
      leftPelvicY: [0.4, 0.56],
      rightPelvicY: [0.41, 0.56],
      torsoHalfWidth: 0.106,
      tailAsymmetry: 0.16,
      finSilkPhase: 0.4,
      headAngleOffset: 0.0,
      finAlphaHint: 0.14,
    },
    defaults: {
      baseScale: 1.44,
      minSpeed: 50,
      maxSpeed: 122,
      turningRadius: 205,
      steeringInertia: 0.72,
      wanderingIntensity: 0.9,
      bodyDeformationAmplitude: 1.08,
      tailOscillationFrequency: 1.0,
      finMovementAmplitude: 1.0,
      cursorAttraction: 0.28,
      depthVariation: 0.82,
      shadowIntensity: 0.56,
    },
  },
  {
    id: 'platinum',
    index: 2,
    name: 'Platinum',
    japaneseName: '白金',
    varietyLabel: '2 白金 Platinum',
    assetPath: withBase('assets/aistudio/koi-platinum-v3.png'),
    backupAssetPath: withBase(
      'assets/aistudio/Gemini_Generated_Image_a688d9d6d2d0ba67_2376ed30.png'
    ),
    aspectRatio: 1664 / 2496,
    silhouetteScaleFactor: 1.0,
    personalityNote:
      'Slow, majestic, floating movement with large turning arcs, long gentle glides, and gossamer pearlescent fins.',
    seedOffset: 239.81,
    anatomy: {
      headY: 0.902,
      tailBaseY: 0.295,
      tailTipY: 0.061,
      // Measured V3 symmetrical poised centerline
      spineX: [0.499, 0.497, 0.492, 0.506],
      leftPectoralY: [0.58, 0.72],
      rightPectoralY: [0.58, 0.72],
      leftPelvicY: [0.41, 0.55],
      rightPelvicY: [0.41, 0.55],
      torsoHalfWidth: 0.105,
      tailAsymmetry: 0.1,
      finSilkPhase: 1.65,
      headAngleOffset: 0.0,
      finAlphaHint: 0.24,
    },
    defaults: {
      baseScale: 1.22,
      minSpeed: 34,
      maxSpeed: 82,
      turningRadius: 245,
      steeringInertia: 0.78,
      wanderingIntensity: 0.78,
      bodyDeformationAmplitude: 0.98,
      tailOscillationFrequency: 0.84,
      finMovementAmplitude: 1.12,
      cursorAttraction: 0.12,
      depthVariation: 0.88,
      shadowIntensity: 0.52,
    },
  },
  {
    id: 'tancho',
    index: 3,
    name: 'Tancho',
    japaneseName: '丹頂',
    varietyLabel: '3 丹頂 Tancho',
    assetPath: withBase('assets/aistudio/koi-tancho-v3.png'),
    backupAssetPath: withBase(
      'assets/aistudio/Gemini_Generated_Image_4b6360a68a047fc8_c53b5eb4.png'
    ),
    aspectRatio: 1664 / 2496,
    silhouetteScaleFactor: 0.976,
    personalityNote:
      'Calm, precise, and refined with smooth directional glides and luminous balanced tail grace.',
    seedOffset: 389.19,
    anatomy: {
      headY: 0.905,
      tailBaseY: 0.275,
      tailTipY: 0.042,
      // Measured V3 poised straight centerline
      spineX: [0.5, 0.499, 0.495, 0.485],
      leftPectoralY: [0.58, 0.72],
      rightPectoralY: [0.58, 0.72],
      leftPelvicY: [0.4, 0.56],
      rightPelvicY: [0.4, 0.56],
      torsoHalfWidth: 0.108,
      tailAsymmetry: -0.08,
      finSilkPhase: 2.9,
      headAngleOffset: 0.0,
      finAlphaHint: 0.24,
    },
    defaults: {
      baseScale: 1.0,
      minSpeed: 40,
      maxSpeed: 98,
      turningRadius: 178,
      steeringInertia: 0.68,
      wanderingIntensity: 0.88,
      bodyDeformationAmplitude: 1.04,
      tailOscillationFrequency: 0.98,
      finMovementAmplitude: 1.08,
      cursorAttraction: 0.22,
      depthVariation: 0.86,
      shadowIntensity: 0.5,
    },
  },
  {
    id: 'orangeUtsuri',
    index: 4,
    name: 'Orange Utsuri',
    japaneseName: '緋写り',
    varietyLabel: '4 緋写り Orange Utsuri',
    assetPath: withBase('assets/aistudio/koi-orange-utsuri-v3.png'),
    backupAssetPath: withBase(
      'assets/aistudio/Gemini_Generated_Image_1eac740d6f613838_7250515a.png'
    ),
    aspectRatio: 1664 / 2496,
    silhouetteScaleFactor: 0.976,
    personalityNote:
      'Energetic yet elegant with expressive curved trajectories and long flowing butterfly silk fins.',
    seedOffset: 547.63,
    anatomy: {
      headY: 0.886,
      tailBaseY: 0.29,
      tailTipY: 0.04,
      // Measured V3 slender straight torso with delicate flowing tail ribbons
      spineX: [0.497, 0.498, 0.495, 0.515],
      leftPectoralY: [0.54, 0.73],
      rightPectoralY: [0.57, 0.73],
      leftPelvicY: [0.39, 0.53],
      rightPelvicY: [0.4, 0.53],
      torsoHalfWidth: 0.088,
      tailAsymmetry: 0.22,
      finSilkPhase: 4.15,
      headAngleOffset: 0.0,
      finAlphaHint: 0.16,
    },
    defaults: {
      baseScale: 0.84,
      minSpeed: 62,
      maxSpeed: 152,
      turningRadius: 142,
      steeringInertia: 0.58,
      wanderingIntensity: 1.1,
      bodyDeformationAmplitude: 1.15,
      tailOscillationFrequency: 1.22,
      finMovementAmplitude: 1.12,
      cursorAttraction: 0.46,
      depthVariation: 0.92,
      shadowIntensity: 0.48,
    },
  },
  {
    id: 'darkUtsuri',
    index: 5,
    name: 'Dark Utsuri',
    japaneseName: '黒写り',
    varietyLabel: '5 黒写り Dark Utsuri',
    assetPath: withBase('assets/aistudio/koi-dark-utsuri-v3.png'),
    backupAssetPath: withBase(
      'assets/aistudio/Gemini_Generated_Image_ada15bbed9ea17aa_801be508.png'
    ),
    aspectRatio: 1664 / 2496,
    silhouetteScaleFactor: 0.953,
    personalityNote:
      'Smallest and most agile—curious, variable in pace, weaving freely between the monumental letters and larger koi.',
    seedOffset: 719.41,
    anatomy: {
      headY: 0.923,
      tailBaseY: 0.295,
      tailTipY: 0.05,
      // Measured V3 poised head & torso with graceful left peduncle arc and sweeping butterfly tail
      spineX: [0.498, 0.494, 0.422, 0.495],
      leftPectoralY: [0.56, 0.74],
      rightPectoralY: [0.55, 0.74],
      leftPelvicY: [0.4, 0.56],
      rightPelvicY: [0.39, 0.56],
      torsoHalfWidth: 0.106,
      tailAsymmetry: 0.26,
      finSilkPhase: 5.3,
      headAngleOffset: 0.0,
      finAlphaHint: 0.06,
    },
    defaults: {
      baseScale: 0.62,
      minSpeed: 72,
      maxSpeed: 184,
      turningRadius: 106,
      steeringInertia: 0.48,
      wanderingIntensity: 1.24,
      bodyDeformationAmplitude: 1.18,
      tailOscillationFrequency: 1.42,
      finMovementAmplitude: 1.16,
      cursorAttraction: 0.64,
      depthVariation: 1.0,
      shadowIntensity: 0.46,
    },
  },
];

export function createDefaultKoiParamsMap(): Record<KoiId, KoiMotionParams> {
  return KOI_DEFINITIONS.reduce(
    (acc, def) => {
      acc[def.id] = { ...def.defaults };
      return acc;
    },
    {} as Record<KoiId, KoiMotionParams>
  );
}
