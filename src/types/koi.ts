export type KoiId =
  | 'kohaku'
  | 'platinum'
  | 'tancho'
  | 'orangeUtsuri'
  | 'darkUtsuri';

export type BehaviorState =
  | 'gliding'
  | 'exploring'
  | 'accelerating'
  | 'turning'
  | 'resting'
  | 'curious'
  | 'wandering';

/**
 * Individual anatomical geometry and deformation mask parameters calibrated
 * to the exact pixel silhouette of each original photographic butterfly koi.
 * All Y values are in WebGL UV space (1.0 = top/nose, 0.0 = bottom/tail tip).
 */
export interface KoiAnatomyProfile {
  /** UV.y of nose tip (near 0.89) */
  headY: number;
  /** UV.y where tail peduncle begins (near 0.36) */
  tailBaseY: number;
  /** UV.y of trailing tail lobe tip (near 0.07) */
  tailTipY: number;
  /** Resting centerline X at 4 cubic Bezier stations from head to tail tip */
  spineX: [number, number, number, number];
  /** Left pectoral fin vertical UV bounds [bottom, top] */
  leftPectoralY: [number, number];
  /** Right pectoral fin vertical UV bounds [bottom, top] */
  rightPectoralY: [number, number];
  /** Left pelvic / ventral fin vertical UV bounds [bottom, top] */
  leftPelvicY: [number, number];
  /** Right pelvic / ventral fin vertical UV bounds [bottom, top] */
  rightPelvicY: [number, number];
  /** Half-width of main torso in UV units (separates fins from body) */
  torsoHalfWidth: number;
  /** Asymmetry bias for left/right butterfly tail lobes (-1..1) */
  tailAsymmetry: number;
  /** Secondary dorsal/anal silk trail bias */
  finSilkPhase: number;
  /** Visual heading offset in radians if the resting fish head tilts slightly */
  headAngleOffset: number;
  /** Subtle extra silk translucency hint for assets with denser native fin alpha (0..1) */
  finAlphaHint: number;
}

export interface KoiMotionParams {
  baseScale: number;
  minSpeed: number;
  maxSpeed: number;
  turningRadius: number;
  steeringInertia: number;
  wanderingIntensity: number;
  bodyDeformationAmplitude: number;
  tailOscillationFrequency: number;
  finMovementAmplitude: number;
  cursorAttraction: number;
  depthVariation: number;
  shadowIntensity: number;
}

export interface KoiDefinition {
  id: KoiId;
  index: number;
  name: string;
  japaneseName: string;
  varietyLabel: string;
  assetPath: string;
  /** Original V1 asset retained as backup */
  backupAssetPath: string;
  aspectRatio: number; // width / height (1664 / 2496 = 2/3)
  /** Scale compensation so visible fish silhouettes match exact relative baseScale ratios */
  silhouetteScaleFactor: number;
  personalityNote: string;
  seedOffset: number;
  anatomy: KoiAnatomyProfile;
  defaults: KoiMotionParams;
}

export interface GlobalMotionParams {
  overallSpeed: number;
  motionComplexity: number;
  overlapFrequency: number;
  depthVariation: number;
  rippleIntensity: number;
  largeFishPeripheralPref: number;
  headlineAvoidanceStrength: number;
  peripheralZoneWidth: number;
  centerCrossingProbability: number;
  edgeReentryBehavior: number;
  paused: boolean;
  seed: number;
}

export interface RippleEvent {
  id: number;
  x: number; // World coordinates in orthographic plane
  y: number;
  birthTime: number;
  duration: number;
  maxRadius: number;
  strength: number;
}

export interface KoiTelemetrySnapshot {
  id: KoiId;
  x: number;
  y: number;
  depth: number;
  speed: number;
  state: BehaviorState;
}
