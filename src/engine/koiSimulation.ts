import { KOI_DEFINITIONS } from '../data/koiPresets';
import type {
  BehaviorState,
  GlobalMotionParams,
  KoiDefinition,
  KoiId,
  KoiMotionParams,
  KoiTelemetrySnapshot,
  RippleEvent,
} from '../types/koi';
import type { LetterDepthZone } from './gentleChaosLetters';
import { createPrng, damp, normalizeAngle, SeededNoise2D } from './noise';

export interface KoiAgentState {
  def: KoiDefinition;
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  angularVelocity: number;
  curvature: number;
  speed: number;
  depth: number; // Continuous 0..1 (0 deep, 1 shallow)
  targetDepth: number;
  depthVelocity: number;

  // Independent shader animation phases
  swimPhase: number;
  finPhase: number;
  speedNorm: number;

  // Behavioral state machine (smoothly interpolated, non-repeating)
  state: BehaviorState;
  stateTimer: number;
  stateDuration: number;
  speedFactor: number;
  wanderWeight: number;

  // Dynamic stochastic waypoint
  waypointX: number;
  waypointY: number;
  waypointTimer: number;

  // Independent noise field offsets & prime frequencies
  noiseOffsetX: number;
  noiseOffsetY: number;
  depthNoiseOffset: number;
  curiosityPhase: number;
  curiosityPartnerId: KoiId | null;

  // Lagged pointer perception for smooth organic curiosity
  perceivedPointerX: number;
  perceivedPointerY: number;
  pointerEngagement: number;

  // Size-dependent spatial choreography state (non-looping occasional center crossing)
  crossingActive: boolean;
  crossingBlend: number;
  centerDwellTimer: number;

  // Prolonged direct overlap tracker (prevents permanent visual stacking only)
  overlapTimers: Record<KoiId, number>;

  // Smooth filtered steering vector & organic arc drift for silky curved trajectories
  smoothSteerX: number;
  smoothSteerY: number;
  arcNoiseOffset: number;

  // Zero-GC circular path trail for true trajectory-following C-curve & S-curve spine skinning
  trailX: Float32Array;
  trailY: Float32Array;
  trailHeading: Float32Array;
  trailHead: number;
  trailCount: number;
  // Smoothed relative bending angles (radians, relative to head heading) at s = [0, 0.2, 0.4, 0.6, 0.8, 1.0]
  spineBend: Float32Array;
  // Extra delayed silk-tail wake bend for flowing butterfly tail tips
  tailLagBend: number;
}

export interface PointerInput {
  active: boolean;
  x: number;
  y: number;
  speed: number;
  lastMoveTime: number;
}

const BEHAVIOR_STATES: BehaviorState[] = [
  'gliding',
  'exploring',
  'accelerating',
  'turning',
  'resting',
  'curious',
  'wandering',
];

const TRAIL_CAPACITY = 160;
const SPINE_STATIONS = [0.0, 0.2, 0.4, 0.6, 0.8, 1.0];
const SPINE_MAX_RADIANS = [0.16, 0.36, 0.68, 1.02, 1.24, 1.38];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class KoiSimulation {
  public agents: KoiAgentState[] = [];
  public ripples: RippleEvent[] = [];
  public elapsedTime = 0;

  private viewportWidth: number;
  private viewportHeight: number;
  private noise: SeededNoise2D;
  private rand: () => number;
  private nextRippleId = 1;
  private letterZones: LetterDepthZone[] = [];

  public setLetterZones(zones: LetterDepthZone[]): void {
    this.letterZones = zones;
  }

  constructor(width: number, height: number, seed: number) {
    this.viewportWidth = Math.max(320, width);
    this.viewportHeight = Math.max(320, height);
    this.noise = new SeededNoise2D(seed);
    this.rand = createPrng(seed ^ 0x9e3779b9);
    this.initializeAgents(seed);
  }

  public resize(width: number, height: number): void {
    const prevW = this.viewportWidth;
    const prevH = this.viewportHeight;
    this.viewportWidth = Math.max(320, width);
    this.viewportHeight = Math.max(320, height);

    const sx = this.viewportWidth / prevW;
    const sy = this.viewportHeight / prevH;

    for (const agent of this.agents) {
      agent.x *= sx;
      agent.y *= sy;
      agent.waypointX *= sx;
      agent.waypointY *= sy;
      agent.perceivedPointerX *= sx;
      agent.perceivedPointerY *= sy;
      for (let k = 0; k < TRAIL_CAPACITY; k++) {
        agent.trailX[k] *= sx;
        agent.trailY[k] *= sy;
      }
    }
  }

  public regenerateSeed(newSeed: number): void {
    this.noise = new SeededNoise2D(newSeed);
    this.rand = createPrng(newSeed ^ 0x85ebca6b);

    // Smoothly re-seed noise fields, behavioral timers, and waypoints without snapping fish positions
    for (const agent of this.agents) {
      agent.noiseOffsetX = this.rand() * 1400 + agent.def.seedOffset;
      agent.noiseOffsetY = this.rand() * 1400 + agent.def.seedOffset * 1.7;
      agent.depthNoiseOffset = this.rand() * 900 + agent.def.seedOffset * 2.3;
      agent.curiosityPhase = this.rand() * Math.PI * 2;
      this.pickNewWaypoint(agent, 1.0, agent.def.defaults.baseScale, 0.85, 0.36, 0.18, 0.65);
      this.chooseNextBehavior(agent, 1.0);
    }
  }

  public addRipple(x: number, y: number, intensity: number): void {
    const diag = Math.hypot(this.viewportWidth, this.viewportHeight);
    this.ripples.push({
      id: this.nextRippleId++,
      x,
      y,
      birthTime: this.elapsedTime,
      // Delicate 1.35–1.73s natural wave dissipation with localized fingertip expansion radius
      duration: 1.35 + this.rand() * 0.38,
      maxRadius: Math.min(200, Math.max(102, diag * 0.126)),
      strength: Math.max(0.15, intensity),
    });

    // Cap active simultaneous ripples cleanly at 8
    if (this.ripples.length > 8) {
      this.ripples.shift();
    }
  }

  /**
   * Computes adaptive population scale factor so all five koi fit gracefully
   * across desktop, tablet, and mobile viewports while preserving their exact
   * relative size hierarchy (1.20, 1.00, 0.85, 0.75, 0.55).
   */
  public getViewportBaseFishHeight(): number {
    const minDim = Math.min(this.viewportWidth, this.viewportHeight);
    const isPortrait = this.viewportHeight > this.viewportWidth * 1.05;
    if (isPortrait) {
      return Math.max(255, Math.min(430, minDim * 0.86));
    }
    return Math.max(335, Math.min(620, minDim * 0.6));
  }

  /**
   * Returns the responsive elliptical central headline bounding region
   * ("POETRY in MOTION") in world coordinates centered at (0, 0).
   */
  public getHeadlineRegion(peripheralZoneWidth: number): {
    cx: number;
    cy: number;
    rx: number;
    ry: number;
  } {
    const hw = this.viewportWidth * 0.5;
    const hh = this.viewportHeight * 0.5;
    const isPortrait = this.viewportHeight > this.viewportWidth * 1.05;

    // Wider peripheralZoneWidth shrinks the inner headline exclusion ellipse slightly
    const pFactor = Math.max(0.18, Math.min(0.65, peripheralZoneWidth));
    const innerScale = Math.max(0.42, Math.min(0.84, 1.04 - pFactor * 0.85));

    if (isPortrait) {
      // Mobile: POETRY + MOTION occupies roughly top 17% to 73% -> shifted slightly above center
      return {
        cx: 0,
        cy: hh * 0.1,
        rx: hw * Math.min(0.82, innerScale * 0.96),
        ry: hh * Math.min(0.62, innerScale * 0.78),
      };
    }

    // Desktop: POETRY in MOTION sits symmetrically across center with generous peripheral margins
    return {
      cx: 0,
      cy: 0,
      rx: hw * Math.min(0.76, innerScale * 0.92),
      ry: hh * Math.min(0.68, innerScale * 0.84),
    };
  }

  /**
   * Smooth size-dependent peripheral affinity weight in [0, 1]:
   * - Dark Utsuri (0.55) -> 0.00 (full central & peripheral freedom)
   * - Orange Utsuri (0.75) -> ~0.08 (mostly free across periphery & typography)
   * - Tancho (0.85) -> ~0.33 (balanced periphery & typography crossings)
   * - Platinum (1.00) & Kohaku (1.20) -> 1.00 (predominantly peripheral framing)
   */
  private getLargeFishWeight(baseScale: number): number {
    const s = Math.max(0, Math.min(1, (baseScale - 0.65) / 0.35));
    return s * s;
  }

  private initializeAgents(seed: number): void {
    const rng = createPrng(seed + 17);
    const hw = this.viewportWidth * 0.5;
    const hh = this.viewportHeight * 0.5;

    // Opening composition frames POETRY in MOTION gracefully:
    // Large hero koi (Kohaku & Platinum) start along opposite outer flanks,
    // medium koi weave mid-outer, and agile Dark Utsuri explores near the typography.
    const openingSeeds: Array<{
      rx: number;
      ry: number;
      heading: number;
      depth: number;
      state: BehaviorState;
    }> = [
      // Kohaku (1.20) — upper-right outer flank framing GENTLE (gliding in front of letters)
      { rx: 0.72, ry: 0.56, heading: 2.74, depth: 0.78, state: 'exploring' },
      // Platinum (1.00) — lower-left peripheral sweep weaving behind & in front of CHAOS
      { rx: -0.74, ry: -0.48, heading: 1.12, depth: 0.49, state: 'gliding' },
      // Tancho (0.85) — upper-left mid-weave arc across GENTLE letters
      { rx: -0.52, ry: 0.56, heading: -0.32, depth: 0.31, state: 'wandering' },
      // Orange Utsuri (0.75) — lower-right graceful curve weaving through CHAOS
      { rx: 0.58, ry: -0.48, heading: 2.24, depth: 0.52, state: 'turning' },
      // Dark Utsuri (0.55) — agile exploration weaving directly between GENTLE & CHAOS letters
      { rx: -0.06, ry: -0.14, heading: 0.44, depth: 0.51, state: 'curious' },
    ];

    this.agents = KOI_DEFINITIONS.map((def, i) => {
      const opening = openingSeeds[i];
      const jitterX = (rng() - 0.5) * 0.08;
      const jitterY = (rng() - 0.5) * 0.08;
      const heading = opening.heading + (rng() - 0.5) * 0.32;
      const initialSpeed =
        def.defaults.minSpeed +
        (def.defaults.maxSpeed - def.defaults.minSpeed) * (0.35 + rng() * 0.35);

      const overlapTimers: Record<KoiId, number> = {
        kohaku: 0,
        platinum: 0,
        tancho: 0,
        orangeUtsuri: 0,
        darkUtsuri: 0,
      };

      const agent: KoiAgentState = {
        def,
        x: (opening.rx + jitterX) * hw,
        y: (opening.ry + jitterY) * hh,
        vx: Math.cos(heading) * initialSpeed,
        vy: Math.sin(heading) * initialSpeed,
        heading,
        angularVelocity: 0,
        curvature: 0,
        speed: initialSpeed,
        depth: opening.depth,
        targetDepth: opening.depth,
        depthVelocity: 0,
        swimPhase: rng() * Math.PI * 20,
        finPhase: rng() * Math.PI * 20,
        speedNorm: 0.5,
        state: opening.state,
        stateTimer: rng() * 2.5,
        stateDuration: 4.5 + rng() * 5.5,
        speedFactor: 0.55,
        wanderWeight: 0.7,
        waypointX: 0,
        waypointY: 0,
        waypointTimer: 2 + rng() * 4,
        noiseOffsetX: rng() * 1000 + def.seedOffset,
        noiseOffsetY: rng() * 1000 + def.seedOffset * 1.9,
        depthNoiseOffset: rng() * 800 + def.seedOffset * 3.1,
        curiosityPhase: rng() * Math.PI * 2,
        curiosityPartnerId: null,
        perceivedPointerX: 0,
        perceivedPointerY: 0,
        pointerEngagement: 0,
        crossingActive: false,
        crossingBlend: 0,
        centerDwellTimer: 0,
        overlapTimers,
        smoothSteerX: Math.cos(heading),
        smoothSteerY: Math.sin(heading),
        arcNoiseOffset: rng() * 900 + def.seedOffset * 2.7,
        trailX: new Float32Array(TRAIL_CAPACITY),
        trailY: new Float32Array(TRAIL_CAPACITY),
        trailHeading: new Float32Array(TRAIL_CAPACITY),
        trailHead: 0,
        trailCount: 0,
        spineBend: new Float32Array(6),
        tailLagBend: 0,
      };

      this.seedInitialTrail(agent, (i % 2 === 0 ? 1 : -1) * (0.18 + rng() * 0.24));
      this.pickNewWaypoint(agent, 1.0, def.defaults.baseScale, 0.85, 0.36, 0.18, 0.65);
      return agent;
    });
  }

  /**
   * Populates a graceful curved wake behind each koi on startup so frame 0
   * already exhibits organic poise and smooth C/S curvature.
   */
  private seedInitialTrail(agent: KoiAgentState, gentleTurnRate: number): void {
    const stepPx = 6.0;
    let px = agent.x;
    let py = agent.y;
    let h = agent.heading;
    const initSamples = 64;

    // Write oldest -> newest so trailHead points to current position
    const xs = new Float32Array(initSamples);
    const ys = new Float32Array(initSamples);
    const hs = new Float32Array(initSamples);

    for (let k = 0; k < initSamples; k++) {
      xs[k] = px;
      ys[k] = py;
      hs[k] = h;
      const stepHeading = normalizeAngle(h - gentleTurnRate * (stepPx / 240));
      const midH = normalizeAngle(h + normalizeAngle(stepHeading - h) * 0.5);
      px -= Math.cos(midH) * stepPx;
      py -= Math.sin(midH) * stepPx;
      h = stepHeading;
    }

    agent.trailHead = 0;
    agent.trailCount = 0;
    for (let k = initSamples - 1; k >= 0; k--) {
      const idx = agent.trailCount % TRAIL_CAPACITY;
      agent.trailX[idx] = xs[k];
      agent.trailY[idx] = ys[k];
      agent.trailHeading[idx] = hs[k];
      agent.trailHead = idx;
      agent.trailCount = Math.min(TRAIL_CAPACITY, agent.trailCount + 1);
    }

    this.sampleSpineFromTrail(agent, this.getViewportBaseFishHeight(), agent.def.defaults.baseScale, 1.0);
  }

  /**
   * Records arc-length breadcrumbs along each fish's true trajectory and samples
   * relative heading bends at 6 anatomical spine stations (s = 0..1).
   */
  private updateSpineTrail(
    agent: KoiAgentState,
    baseFishH: number,
    baseScale: number,
    dt: number
  ): void {
    const minStepPx = Math.max(3.5, Math.min(8.0, baseFishH * 0.015));
    const lastIdx = agent.trailHead;
    const dx = agent.x - agent.trailX[lastIdx];
    const dy = agent.y - agent.trailY[lastIdx];
    const dist = Math.hypot(dx, dy);

    if (dist >= minStepPx) {
      // Subdivide large jumps cleanly if needed so arc length stays accurate
      const steps = Math.min(4, Math.floor(dist / minStepPx));
      const prevX = agent.trailX[lastIdx];
      const prevY = agent.trailY[lastIdx];
      const prevH = agent.trailHeading[lastIdx];
      const dH = normalizeAngle(agent.heading - prevH);

      for (let s = 1; s <= steps; s++) {
        const frac = s / steps;
        const nextHead = (agent.trailHead + 1) % TRAIL_CAPACITY;
        agent.trailX[nextHead] = prevX + dx * frac;
        agent.trailY[nextHead] = prevY + dy * frac;
        agent.trailHeading[nextHead] = normalizeAngle(prevH + dH * frac);
        agent.trailHead = nextHead;
        if (agent.trailCount < TRAIL_CAPACITY) {
          agent.trailCount++;
        }
      }
    }

    this.sampleSpineFromTrail(agent, baseFishH, baseScale, dt);
  }

  private sampleSpineFromTrail(
    agent: KoiAgentState,
    baseFishH: number,
    baseScale: number,
    dt: number
  ): void {
    if (agent.trailCount < 2) return;

    const depthScale = 0.9 + agent.depth * 0.18;
    const bodySpan = Math.max(0.4, agent.def.anatomy.headY - agent.def.anatomy.tailTipY);
    const bodyLenPx =
      baseFishH * baseScale * agent.def.silhouetteScaleFactor * depthScale * bodySpan;
    // Sample arc slightly tighter than physical pixel span so turns read expressively along the entire spine
    const effectiveTrailSpan = Math.max(48, bodyLenPx * 0.96);

    // Subtle agile head anticipation into active turns (s = 0)
    const headLeadTarget = Math.tanh(agent.angularVelocity * 0.12) * SPINE_MAX_RADIANS[0];
    agent.spineBend[0] = damp(agent.spineBend[0], headLeadTarget, 7.2, dt);

    // Walk backward from live head position through circular trail buffer once (O(TRAIL_CAPACITY))
    let stationIdx = 1;
    let accumDist = 0;
    let prevX = agent.x;
    let prevY = agent.y;
    let prevH = agent.heading;

    const maxSamples = agent.trailCount;
    for (let step = 0; step < maxSamples && stationIdx < SPINE_STATIONS.length; step++) {
      const idx = (agent.trailHead - step + TRAIL_CAPACITY) % TRAIL_CAPACITY;
      const curX = agent.trailX[idx];
      const curY = agent.trailY[idx];
      const curH = agent.trailHeading[idx];
      const segLen = Math.hypot(curX - prevX, curY - prevY);

      if (segLen > 1e-4) {
        while (stationIdx < SPINE_STATIONS.length) {
          const targetDist = SPINE_STATIONS[stationIdx] * effectiveTrailSpan;
          if (accumDist + segLen < targetDist) break;

          const frac = Math.max(0, Math.min(1, (targetDist - accumDist) / segLen));
          const interpH = normalizeAngle(prevH + normalizeAngle(curH - prevH) * frac);
          const rawDelta = normalizeAngle(interpH - agent.heading);

          // Soft hyperbolic clamp preserves natural C/S proportions while preventing hairpin folding
          const maxRad = SPINE_MAX_RADIANS[stationIdx];
          const clampedDelta = Math.tanh(rawDelta / maxRad) * maxRad;

          // Progressive temporal smoothing: shoulders respond crisply, tail glides with silky lag
          const stationLambda = 7.4 - stationIdx * 0.88;
          agent.spineBend[stationIdx] = damp(
            agent.spineBend[stationIdx],
            clampedDelta,
            stationLambda,
            dt
          );
          stationIdx++;
        }
        accumDist += segLen;
      }

      prevX = curX;
      prevY = curY;
      prevH = curH;
    }

    // If trail hasn't yet reached the tail distance, extrapolate smoothly from oldest sample
    if (stationIdx < SPINE_STATIONS.length) {
      const oldestDelta = normalizeAngle(prevH - agent.heading);
      while (stationIdx < SPINE_STATIONS.length) {
        const maxRad = SPINE_MAX_RADIANS[stationIdx];
        const clampedDelta = Math.tanh(oldestDelta / maxRad) * maxRad;
        const stationLambda = 7.4 - stationIdx * 0.88;
        agent.spineBend[stationIdx] = damp(
          agent.spineBend[stationIdx],
          clampedDelta,
          stationLambda,
          dt
        );
        stationIdx++;
      }
    }

    // Extra delayed wake lag for the gossamer butterfly tail ribbons
    const tailTarget = agent.spineBend[5] * 1.14;
    agent.tailLagBend = damp(agent.tailLagBend, tailTarget, 2.35, dt);
  }

  private pickNewWaypoint(
    agent: KoiAgentState,
    complexity: number,
    baseScale: number,
    largeFishPeripheralPref: number,
    peripheralZoneWidth: number,
    centerCrossingProb: number,
    edgeReentryBehavior: number
  ): void {
    const hw = this.viewportWidth * 0.5;
    const hh = this.viewportHeight * 0.5;
    const largeW = this.getLargeFishWeight(baseScale) * Math.max(0, Math.min(1.2, largeFishPeripheralPref));

    // Allow partial graceful edge excursion based on edgeReentryBehavior
    const outerLimit = 0.88 + Math.min(0.24, edgeReentryBehavior * 0.18);

    if (largeW > 0.38) {
      // Decide organically whether this new destination is a rare natural center crossing
      const grantCrossing = !agent.crossingActive && this.rand() < centerCrossingProb * 0.65;
      agent.crossingActive = grantCrossing;

      if (grantCrossing) {
        // Pick a destination across the opposite flank so the fish glides naturally through once
        const currentAngle = Math.atan2(agent.y, agent.x);
        const targetAngle = currentAngle + Math.PI + (this.rand() - 0.5) * 1.15;
        const r = 0.78 + this.rand() * 0.22;
        agent.waypointX = Math.cos(targetAngle) * hw * r * outerLimit;
        agent.waypointY = Math.sin(targetAngle) * hh * r * outerLimit;
        agent.waypointTimer = 5.5 + this.rand() * 5.0;
        return;
      }

      // Non-looping asymmetric peripheral sampling:
      // Pick varied destinations across upper, lower, left, right, and diagonal peripheral bands
      // rather than monotonically stepping clockwise/counter-clockwise around the edges.
      const currentAngle = Math.atan2(agent.y, agent.x);
      // Randomly choose either an adjacent peripheral stretch (forward or reverse) or a broad flank shift
      const directionSign = this.rand() < 0.5 ? 1 : -1;
      const angleStep = directionSign * (0.45 + this.rand() * 1.35);
      const targetAngle = currentAngle + angleStep;

      // Keep radial distance inside the organic peripheral band
      const minBand = Math.max(0.68, Math.min(0.92, 1.0 - peripheralZoneWidth * 0.52));
      const radius = minBand + this.rand() * (outerLimit - minBand);

      // Slight super-elliptical softening so destinations naturally visit corners AND mid-edges
      const ca = Math.cos(targetAngle);
      const sa = Math.sin(targetAngle);
      const cornerBoost = 1.0 + 0.14 * Math.abs(ca * sa);

      agent.waypointX = Math.max(-hw * outerLimit, Math.min(hw * outerLimit, ca * hw * radius * cornerBoost));
      agent.waypointY = Math.max(-hh * outerLimit, Math.min(hh * outerLimit, sa * hh * radius * cornerBoost));
      agent.waypointTimer = 4.2 + this.rand() * 6.5;
      return;
    }

    // Medium and small fish explore freely across both central typography and peripheral areas
    agent.crossingActive = false;
    const spread = 0.84 + Math.min(0.24, complexity * 0.12);
    const angle = this.rand() * Math.PI * 2;
    // Smallest fish (largeW ~ 0) biased slightly more toward the full canvas including center
    const minR = largeW > 0.12 ? 0.34 : 0.08;
    const radius = minR + Math.sqrt(this.rand()) * (1.0 - minR);

    agent.waypointX = Math.cos(angle) * hw * spread * radius;
    agent.waypointY = Math.sin(angle) * hh * spread * radius;
    agent.waypointTimer = 4.5 + this.rand() * 7.2;
  }

  private chooseNextBehavior(agent: KoiAgentState, overlapFrequency: number): void {
    const id = agent.def.id;
    // Personality-weighted Markov transition probabilities (non-repeating)
    const weights: Record<BehaviorState, number> = {
      gliding: id === 'platinum' ? 0.34 : id === 'tancho' ? 0.24 : 0.14,
      exploring: id === 'kohaku' ? 0.28 : 0.22,
      accelerating: id === 'darkUtsuri' ? 0.24 : id === 'orangeUtsuri' ? 0.22 : 0.1,
      turning: id === 'orangeUtsuri' ? 0.22 : id === 'tancho' ? 0.18 : 0.13,
      resting: id === 'platinum' ? 0.16 : id === 'tancho' ? 0.12 : 0.06,
      curious: (id === 'darkUtsuri' ? 0.26 : 0.14) * (0.4 + overlapFrequency * 0.9),
      wandering: 0.22,
    };

    // Slightly penalize repeating the exact same state consecutively
    weights[agent.state] *= 0.35;

    let sum = 0;
    for (const st of BEHAVIOR_STATES) sum += weights[st];
    let r = this.rand() * sum;
    let chosen: BehaviorState = 'exploring';
    for (const st of BEHAVIOR_STATES) {
      r -= weights[st];
      if (r <= 0) {
        chosen = st;
        break;
      }
    }

    agent.state = chosen;
    agent.stateTimer = 0;

    // Duration tailored to state + individual personality
    const baseDur =
      chosen === 'gliding'
        ? 5.5 + this.rand() * 6.5
        : chosen === 'resting'
          ? 2.8 + this.rand() * 3.4
          : chosen === 'accelerating'
            ? 2.4 + this.rand() * 3.0
            : chosen === 'turning'
              ? 3.2 + this.rand() * 4.2
              : 4.5 + this.rand() * 6.5;

    agent.stateDuration =
      id === 'platinum' ? baseDur * 1.25 : id === 'darkUtsuri' ? baseDur * 0.8 : baseDur;

    if (chosen === 'curious') {
      const others = this.agents.filter((a) => a.def.id !== id);
      agent.curiosityPartnerId =
        others.length > 0 ? others[Math.floor(this.rand() * others.length)].def.id : null;
    } else {
      agent.curiosityPartnerId = null;
    }

    if (chosen === 'exploring' || chosen === 'wandering') {
      this.pickNewWaypoint(agent, 1.0, agent.def.defaults.baseScale, 0.85, 0.36, 0.18, 0.65);
    }
  }

  public step(
    rawDt: number,
    globalParams: GlobalMotionParams,
    koiParamsMap: Record<KoiId, KoiMotionParams>,
    pointer: PointerInput,
    reducedMotion: boolean
  ): void {
    // Clamp delta-time safely so tab switching never causes jumps
    const clampedDt = Math.min(rawDt, 0.05);
    const speedMult = globalParams.paused
      ? 0
      : globalParams.overallSpeed * (reducedMotion ? 0.32 : 1.0);
    const dt = clampedDt * speedMult;

    // Always advance ripple clock smoothly even during low speed (except full pause)
    this.elapsedTime += globalParams.paused ? 0 : clampedDt;
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      if (this.elapsedTime - this.ripples[i].birthTime >= this.ripples[i].duration) {
        this.ripples.splice(i, 1);
      }
    }

    if (dt <= 0.00001) return;

    const hw = this.viewportWidth * 0.5;
    const hh = this.viewportHeight * 0.5;
    const baseFishH = this.getViewportBaseFishHeight();
    const complexity = Math.max(0.2, globalParams.motionComplexity);
    const overlapFreq = Math.max(0.0, globalParams.overlapFrequency);
    const largePref = Math.max(0.0, Math.min(1.4, globalParams.largeFishPeripheralPref));
    const headAvoid = Math.max(0.0, Math.min(1.6, globalParams.headlineAvoidanceStrength));
    const periphWidth = Math.max(0.18, Math.min(0.65, globalParams.peripheralZoneWidth));
    const crossingProb = Math.max(0.0, Math.min(0.6, globalParams.centerCrossingProbability));
    const edgeReentry = Math.max(0.1, Math.min(1.2, globalParams.edgeReentryBehavior));

    const headline = this.getHeadlineRegion(periphWidth);

    // Viewport velocity normalization so relative speeds feel cinematic on mobile and desktop
    const viewportScale = Math.max(
      0.62,
      Math.min(1.22, Math.min(this.viewportWidth, this.viewportHeight) / 860)
    );

    for (let i = 0; i < this.agents.length; i++) {
      const agent = this.agents[i];
      const params = koiParamsMap[agent.def.id];
      const largeW = this.getLargeFishWeight(params.baseScale);
      const effectivePeriphPref = largeW * largePref;

      // 1. Behavioral timer & smooth state transitions
      agent.stateTimer += dt;
      agent.waypointTimer -= dt;
      if (agent.stateTimer >= agent.stateDuration) {
        this.chooseNextBehavior(agent, overlapFreq);
      }

      const distToWaypoint = Math.hypot(agent.waypointX - agent.x, agent.waypointY - agent.y);
      if (agent.waypointTimer <= 0 || distToWaypoint < baseFishH * 0.3) {
        this.pickNewWaypoint(
          agent,
          complexity,
          params.baseScale,
          largePref,
          periphWidth,
          crossingProb,
          edgeReentry
        );
      }

      // Smoothly interpolate occasional center-crossing permission
      agent.crossingBlend = damp(agent.crossingBlend, agent.crossingActive ? 1.0 : 0.0, 0.85, dt);

      // Target behavioral speed ratio (0..1 within [minSpeed, maxSpeed])
      let desiredSpeedRatio = 0.45;
      let desiredWander = 0.72;
      switch (agent.state) {
        case 'gliding':
          desiredSpeedRatio = 0.2;
          desiredWander = 0.45;
          break;
        case 'resting':
          desiredSpeedRatio = 0.05;
          desiredWander = 0.32;
          break;
        case 'exploring':
          desiredSpeedRatio = 0.56;
          desiredWander = 0.78;
          break;
        case 'accelerating':
          desiredSpeedRatio = 0.94;
          desiredWander = 0.64;
          break;
        case 'turning':
          desiredSpeedRatio = 0.48;
          desiredWander = 1.05;
          break;
        case 'curious':
          desiredSpeedRatio = 0.62;
          desiredWander = 0.55;
          break;
        case 'wandering':
          desiredSpeedRatio = 0.42;
          desiredWander = 0.95;
          break;
      }

      agent.speedFactor = damp(agent.speedFactor, desiredSpeedRatio, 1.05, dt);
      agent.wanderWeight = damp(agent.wanderWeight, desiredWander, 1.2, dt);

      // Smooth time-varying speed modulation with organic glide-and-stroke breathing
      const t = this.elapsedTime;
      const speedNoise = this.noise.fbm(
        agent.noiseOffsetX * 0.01 + t * 0.088 * complexity,
        agent.noiseOffsetY * 0.01 + 13.7,
        2
      );
      const glideCadence =
        0.09 * Math.sin(t * (0.42 + (i % 3) * 0.11) + agent.def.seedOffset);
      const minSpd = Math.min(params.minSpeed, params.maxSpeed) * viewportScale;
      const maxSpd = Math.max(params.minSpeed, params.maxSpeed) * viewportScale;
      const modulatedRatio = Math.max(
        0,
        Math.min(1, agent.speedFactor + speedNoise * 0.24 + glideCadence)
      );
      const targetSpeed = minSpd + (maxSpd - minSpd) * modulatedRatio;

      // 2. Steering vector synthesis (curved, sweeping, non-repeating flow trajectories)
      let steerX = 0;
      let steerY = 0;

      // (a) Independent multi-scale noise field wandering + smooth alternating S-arc drift
      const fieldAngle =
        this.noise.fbm(
          agent.x * 0.00165 * complexity + agent.noiseOffsetX,
          agent.y * 0.00165 * complexity + t * 0.082 * complexity + agent.noiseOffsetY,
          3
        ) *
        Math.PI *
        2.75;
      const wanderGain = params.wanderingIntensity * agent.wanderWeight * (0.8 + complexity * 0.4);
      steerX += Math.cos(fieldAngle) * wanderGain * 1.18;
      steerY += Math.sin(fieldAngle) * wanderGain * 1.18;

      // Continuous non-repeating lateral curve bias so koi naturally weave between
      // pronounced C-arcs and flowing S-curve transitions instead of swimming straight
      const arcBiasPrimary = this.noise.fbm(
        agent.arcNoiseOffset * 0.01 + t * 0.165 * complexity,
        agent.noiseOffsetY * 0.015 + 4.3,
        2
      );
      const arcBiasHarmonic =
        0.38 * Math.sin(t * (0.48 + (i % 3) * 0.14) * complexity + agent.arcNoiseOffset * 0.03);
      const arcBias = arcBiasPrimary + arcBiasHarmonic;
      const fwdX = Math.cos(agent.heading);
      const fwdY = Math.sin(agent.heading);
      const perpX = -fwdY;
      const perpY = fwdX;
      const arcStrength = (agent.state === 'turning' ? 1.48 : 0.86) * params.wanderingIntensity;
      steerX += (fwdX * 0.28 + perpX * arcBias * 1.65) * arcStrength;
      steerY += (fwdY * 0.28 + perpY * arcBias * 1.65) * arcStrength;

      // (b) Dynamic temporary waypoint attraction with subtle curved tangential approach
      const wpDx = agent.waypointX - agent.x;
      const wpDy = agent.waypointY - agent.y;
      const wpLen = Math.hypot(wpDx, wpDy) || 1;
      const wpNx = wpDx / wpLen;
      const wpNy = wpDy / wpLen;
      // Blend gentle lateral sweep proportional to arcBias so waypoint approaches arc elegantly
      const wpCurveBlend = Math.max(-0.42, Math.min(0.42, arcBias * 0.52));
      const wpPull = agent.state === 'turning' ? 0.52 : 0.86;
      steerX += (wpNx - wpNy * wpCurveBlend) * wpPull;
      steerY += (wpNy + wpNx * wpCurveBlend) * wpPull;

      // (c) Soft, continuous size-dependent central headline avoidance
      // Gradually curves large fish smoothly around POETRY in MOTION without abrupt repulsion
      const hx = (agent.x - headline.cx) / Math.max(80, headline.rx);
      const hy = (agent.y - headline.cy) / Math.max(80, headline.ry);
      const dHead = Math.hypot(hx, hy);

      if (dHead < 0.95) {
        agent.centerDwellTimer += dt;
      } else {
        agent.centerDwellTimer = Math.max(0, agent.centerDwellTimer - dt * 1.4);
      }

      if (effectivePeriphPref > 0.04 && headAvoid > 0.01) {
        const crossingRelax = 1.0 - agent.crossingBlend * 0.85;
        // Gradual ramp starting gently at dHead = 1.28, strengthening smoothly inside 0.95
        const intrusion = smoothstep(1.28, 0.25, dHead);
        if (intrusion > 0.001) {
          // Outward unit normal in world space
          const outRawX = (agent.x - headline.cx) / Math.max(80, headline.rx * headline.rx);
          const outRawY = (agent.y - headline.cy) / Math.max(80, headline.ry * headline.ry);
          const outLen = Math.hypot(outRawX, outRawY);
          const outX = outLen > 1e-6 ? outRawX / outLen : Math.cos(agent.heading + 0.7);
          const outY = outLen > 1e-6 ? outRawY / outLen : Math.sin(agent.heading + 0.7);

          // Tangential deflection aligned with the fish's current forward motion so it
          // arcs gracefully around the headline instead of rebounding head-on
          const crossZ = outX * agent.vy - outY * agent.vx;
          const tangSign = crossZ >= 0 ? 1 : -1;
          const tangX = -outY * tangSign;
          const tangY = outX * tangSign;

          // Gentle dwell boost prevents large fish from stalling directly on top of the headline
          const dwellBoost = 1.0 + Math.min(0.85, agent.centerDwellTimer * 0.16);
          const avoidMag =
            intrusion * effectivePeriphPref * headAvoid * crossingRelax * dwellBoost * 2.55;

          // Blend outward steering (68%) + graceful tangential curve (32%)
          steerX += (outX * 0.68 + tangX * 0.32) * avoidMag;
          steerY += (outY * 0.68 + tangY * 0.32) * avoidMag;
        }
      }

      // (d) Organic curious interaction & intentional crossings with nearby fish
      if (agent.state === 'curious' && agent.curiosityPartnerId) {
        const partner = this.agents.find((a) => a.def.id === agent.curiosityPartnerId);
        if (partner) {
          // For large fish, avoid chasing a smaller partner deep into the central headline
          const pHx = (partner.x - headline.cx) / Math.max(80, headline.rx);
          const pHy = (partner.y - headline.cy) / Math.max(80, headline.ry);
          const partnerCentrality = smoothstep(1.05, 0.45, Math.hypot(pHx, pHy));
          const partnerAtten = 1.0 - effectivePeriphPref * partnerCentrality * 0.78;

          const leadX = partner.x + Math.cos(partner.heading) * baseFishH * 0.28;
          const leadY = partner.y + Math.sin(partner.heading) * baseFishH * 0.28;
          const pDx = leadX - agent.x;
          const pDy = leadY - agent.y;
          const pDist = Math.hypot(pDx, pDy) || 1;
          const curiousWeight = (0.55 + overlapFreq * 0.65) * Math.max(0.15, partnerAtten);
          steerX += (pDx / pDist) * curiousWeight;
          steerY += (pDy / pDist) * curiousWeight;
        }
      }

      // (e) Gentle organic cross-paths & continuous depth separation (no rigid XY repulsion)
      let depthNudge = 0;
      const myBodyRadius = baseFishH * params.baseScale * 0.24;

      for (let j = 0; j < this.agents.length; j++) {
        if (i === j) continue;
        const other = this.agents[j];
        const otherParams = koiParamsMap[other.def.id];
        const dx = agent.x - other.x;
        const dy = agent.y - other.y;
        const dist = Math.hypot(dx, dy);
        const overlapZone = myBodyRadius + baseFishH * otherParams.baseScale * 0.26;

        // Smooth depth separation BEFORE silhouettes merge to eliminate layer-order popping
        const depthCheckDist = overlapZone * 1.45;
        if (dist < depthCheckDist) {
          const depthDiff = agent.depth - other.depth;
          if (Math.abs(depthDiff) < 0.16) {
            const pushSign = depthDiff === 0 ? (i > j ? 1 : -1) : Math.sign(depthDiff);
            const closeness = 1 - dist / depthCheckDist;
            depthNudge += pushSign * closeness * 0.28;
          }
        }

        // Only break up prolonged unnatural visual merging (> 3.2s directly stacked)
        if (dist < overlapZone * 0.48) {
          agent.overlapTimers[other.def.id] += dt;
          if (agent.overlapTimers[other.def.id] > 3.2) {
            const nx = dist > 0.01 ? dx / dist : Math.cos(agent.heading + 1.2);
            const ny = dist > 0.01 ? dy / dist : Math.sin(agent.heading + 1.2);
            const softSep = Math.min(0.65, (agent.overlapTimers[other.def.id] - 3.2) * 0.24);
            steerX += nx * softSep;
            steerY += ny * softSep;
          }
        } else {
          agent.overlapTimers[other.def.id] = Math.max(
            0,
            agent.overlapTimers[other.def.id] - dt * 1.5
          );
        }
      }

      // (f) Subtle, personality-differentiated cursor curiosity
      // Attenuate central cursor pull for large fish so cursor never drags giants over the headline
      const pointerRecent = pointer.active && this.elapsedTime - pointer.lastMoveTime < 3.6;
      const attentionWave =
        0.5 +
        0.5 *
          this.noise.sample(
            agent.curiosityPhase + t * 0.16,
            agent.def.seedOffset * 0.03
          );
      const individualCuriosity = params.cursorAttraction * (0.28 + attentionWave * 0.92);
      const targetEngagement = pointerRecent && individualCuriosity > 0.2 ? individualCuriosity : 0;

      const pointerLag = Math.max(0.7, 2.4 - params.steeringInertia * 1.4);
      agent.perceivedPointerX = damp(agent.perceivedPointerX, pointer.x, pointerLag, dt);
      agent.perceivedPointerY = damp(agent.perceivedPointerY, pointer.y, pointerLag, dt);
      agent.pointerEngagement = damp(agent.pointerEngagement, targetEngagement, 1.15, dt);

      if (agent.pointerEngagement > 0.02) {
        const pdx = agent.perceivedPointerX - agent.x;
        const pdy = agent.perceivedPointerY - agent.y;
        const pDist = Math.hypot(pdx, pdy);
        const senseRadius = Math.max(this.viewportWidth, this.viewportHeight) * 0.56;

        if (pDist > 26 && pDist < senseRadius) {
          const ptrHx = (agent.perceivedPointerX - headline.cx) / Math.max(80, headline.rx);
          const ptrHy = (agent.perceivedPointerY - headline.cy) / Math.max(80, headline.ry);
          const ptrCentrality = smoothstep(1.18, 0.35, Math.hypot(ptrHx, ptrHy));
          // Large fish remain curious near edges, strongly damped if cursor sits on central headline
          const centralCursorDamp = 1.0 - effectivePeriphPref * ptrCentrality * 0.84;

          const proximity = 1 - pDist / senseRadius;
          const tangentSign = i % 2 === 0 ? 1 : -1;
          const nx = pdx / pDist;
          const ny = pdy / pDist;
          const orbitBlend = pDist < 120 ? 0.65 : 0.22;
          const dirX = nx * (1 - orbitBlend) - ny * tangentSign * orbitBlend;
          const dirY = ny * (1 - orbitBlend) + nx * tangentSign * orbitBlend;

          const pull = agent.pointerEngagement * (0.55 + proximity * 1.15) * Math.max(0.08, centralCursorDamp);
          steerX += dirX * pull;
          steerY += dirY * pull;
        }
      }

      // (g) Interactive click/tap ripple attraction field (differentiated per fish)
      for (let r = 0; r < this.ripples.length; r++) {
        const rip = this.ripples[r];
        const age = this.elapsedTime - rip.birthTime;
        const life = Math.max(0, 1 - age / rip.duration);
        const rdx = rip.x - agent.x;
        const rdy = rip.y - agent.y;
        const rDist = Math.hypot(rdx, rdy);
        const influenceRadius = rip.maxRadius * 2.4;

        if (rDist > 18 && rDist < influenceRadius) {
          const ripHx = (rip.x - headline.cx) / Math.max(80, headline.rx);
          const ripHy = (rip.y - headline.cy) / Math.max(80, headline.ry);
          const ripCentrality = smoothstep(1.15, 0.35, Math.hypot(ripHx, ripHy));
          const ripCentralDamp = 1.0 - effectivePeriphPref * ripCentrality * 0.78;

          const falloff = (1 - rDist / influenceRadius) * life * rip.strength * Math.max(0.12, ripCentralDamp);
          const responseScale = 0.35 + params.cursorAttraction * 1.65;
          const swirlSign = i % 2 === 0 ? 1 : -1;
          const nx = rdx / rDist;
          const ny = rdy / rDist;
          steerX += (nx * 0.78 - ny * swirlSign * 0.38) * falloff * responseScale * 2.1;
          steerY += (ny * 0.78 + nx * swirlSign * 0.38) * falloff * responseScale * 2.1;
        }
      }

      // (h) Soft cubic viewport boundary steering with natural edge excursion & smooth re-entry
      // Larger fish can glide partially beyond edges before curving smoothly back in
      const edgeAllowance = 0.8 + edgeReentry * 0.22 + largeW * edgeReentry * 0.1;
      const marginX = hw * Math.min(1.06, edgeAllowance);
      const marginY = hh * Math.min(1.04, edgeAllowance);
      const outerPad = baseFishH * (0.18 + edgeReentry * 0.24);

      if (Math.abs(agent.x) > marginX) {
        const over = (Math.abs(agent.x) - marginX) / Math.max(80, hw * 0.24 + outerPad);
        const force = Math.min(4.4, over * over * 2.3 + over * 0.7);
        steerX -= Math.sign(agent.x) * force;
      }
      if (Math.abs(agent.y) > marginY) {
        const over = (Math.abs(agent.y) - marginY) / Math.max(80, hh * 0.24 + outerPad);
        const force = Math.min(4.4, over * over * 2.3 + over * 0.7);
        steerY -= Math.sign(agent.y) * force;
      }

      // 3. Seamless curvature-continuous steering (filtered vector + low-jerk angular inertia)
      const rawSteerMag = Math.hypot(steerX, steerY);
      const normSteerX = rawSteerMag > 0.001 ? steerX / rawSteerMag : Math.cos(agent.heading);
      const normSteerY = rawSteerMag > 0.001 ? steerY / rawSteerMag : Math.sin(agent.heading);

      // Smooth the steering direction itself so waypoint & state changes transition seamlessly
      const steerFilterLambda = Math.max(1.35, 3.6 - params.steeringInertia * 1.9);
      agent.smoothSteerX = damp(agent.smoothSteerX, normSteerX, steerFilterLambda, dt);
      agent.smoothSteerY = damp(agent.smoothSteerY, normSteerY, steerFilterLambda, dt);

      const smoothMag = Math.hypot(agent.smoothSteerX, agent.smoothSteerY);
      const desiredHeading =
        smoothMag > 0.001
          ? Math.atan2(agent.smoothSteerY, agent.smoothSteerX)
          : agent.heading;

      const angleError = normalizeAngle(desiredHeading - agent.heading);

      const effectiveRadius = Math.max(46, params.turningRadius * viewportScale);
      const maxTurnRate = Math.min(2.95, Math.max(0.68, (agent.speed / effectiveRadius) * 1.95));

      const targetAngularVel = Math.max(
        -maxTurnRate,
        Math.min(maxTurnRate, angleError * (2.18 - params.steeringInertia * 0.92))
      );

      const inertiaLambda = Math.max(1.1, 4.9 - params.steeringInertia * 3.15);
      agent.angularVelocity = damp(agent.angularVelocity, targetAngularVel, inertiaLambda, dt);

      const turnDrag = 1 - Math.min(0.18, Math.abs(agent.angularVelocity) * 0.085);
      const speedLambda = agent.state === 'accelerating' ? 1.45 : 0.85;
      agent.speed = damp(agent.speed, targetSpeed * turnDrag, speedLambda, dt);

      agent.heading = normalizeAngle(agent.heading + agent.angularVelocity * dt);
      agent.vx = Math.cos(agent.heading) * agent.speed;
      agent.vy = Math.sin(agent.heading) * agent.speed;
      agent.x += agent.vx * dt;
      agent.y += agent.vy * dt;

      // Soft outer leash accommodates graceful partial exit & re-entry without getting lost
      const maxX = hw + baseFishH * (0.28 + edgeReentry * 0.28);
      const maxY = hh + baseFishH * (0.28 + edgeReentry * 0.28);
      if (agent.x > maxX) agent.x = damp(agent.x, maxX * 0.95, 2.2, dt);
      if (agent.x < -maxX) agent.x = damp(agent.x, -maxX * 0.95, 2.2, dt);
      if (agent.y > maxY) agent.y = damp(agent.y, maxY * 0.95, 2.2, dt);
      if (agent.y < -maxY) agent.y = damp(agent.y, -maxY * 0.95, 2.2, dt);

      // Update arc-length path history & progressive 6-station spine bend angles
      this.updateSpineTrail(agent, baseFishH, params.baseScale, dt);

      const normalizedTurn = agent.angularVelocity / Math.max(0.55, maxTurnRate);
      agent.curvature = damp(agent.curvature, normalizedTurn, 2.8, dt);

      // 4. Continuous simulated depth with letter-overlap hysteresis
      // Fish drift slowly across sculptural depth planes [0.14..0.90] so they naturally
      // weave behind some GENTLE CHAOS letters and in front of neighboring ones, while
      // never flipping depth plane mid-overlap on top of a letter (zero abrupt popping).
      const depthSpan = Math.max(
        0.05,
        Math.min(1.0, params.depthVariation * globalParams.depthVariation)
      );
      const rawDepthNoise = this.noise.fbm(
        agent.depthNoiseOffset + t * 0.038,
        agent.noiseOffsetX * 0.02 + 7.1,
        2
      );
      const homeDepth = 0.28 + (i / Math.max(1, this.agents.length - 1)) * 0.44;
      const desiredDepth = Math.max(
        0.08,
        Math.min(0.96, homeDepth + rawDepthNoise * 0.48 * depthSpan + depthNudge)
      );
      agent.targetDepth = damp(agent.targetDepth, desiredDepth, 0.72, dt);
      let nextDepth = damp(agent.depth, agent.targetDepth, 1.05, dt);

      // Overlap-aware depth hysteresis: prevent crossing a letter's depth plane while
      // any part of the fish's silhouette is overlapping that specific letterform.
      if (this.letterZones.length > 0 && Math.abs(nextDepth - agent.depth) > 1e-6) {
        const fishReach = baseFishH * params.baseScale * agent.def.silhouetteScaleFactor * 0.56;
        const margin = 0.022;
        for (let l = 0; l < this.letterZones.length; l++) {
          const z = this.letterZones[l];
          if (
            agent.x + fishReach >= z.minX &&
            agent.x - fishReach <= z.maxX &&
            agent.y + fishReach >= z.minY &&
            agent.y - fishReach <= z.maxY
          ) {
            // Fish currently overlaps this letter: hold cleanly on its current side of z.depth
            if (agent.depth < z.depth && nextDepth > z.depth - margin) {
              nextDepth = Math.min(nextDepth, Math.max(agent.depth, z.depth - margin));
            } else if (agent.depth >= z.depth && nextDepth < z.depth + margin) {
              nextDepth = Math.max(nextDepth, Math.min(agent.depth, z.depth + margin));
            }
          }
        }
      }
      agent.depth = nextDepth;

      // 5. Advance continuous swim & fin deformation phases coupled organically to propulsion & curves
      const speedNorm =
        maxSpd > minSpd
          ? Math.max(0, Math.min(1, (agent.speed - minSpd) / (maxSpd - minSpd)))
          : 0.5;
      agent.speedNorm = damp(agent.speedNorm, speedNorm, 2.2, dt);

      const tailRate =
        params.tailOscillationFrequency *
        (2.2 + agent.speedNorm * 2.65 + Math.abs(agent.curvature) * 1.15);
      agent.swimPhase += dt * tailRate;

      const finRate =
        params.tailOscillationFrequency *
        (1.62 + agent.speedNorm * 1.15 + Math.abs(agent.curvature) * 0.55);
      agent.finPhase += dt * finRate;
    }
  }

  public getTelemetrySnapshots(): KoiTelemetrySnapshot[] {
    return this.agents.map((a) => ({
      id: a.def.id,
      x: a.x,
      y: a.y,
      depth: a.depth,
      speed: a.speed,
      state: a.state,
    }));
  }
}
