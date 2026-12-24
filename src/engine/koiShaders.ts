/**
 * Custom GLSL vertex and fragment shaders for:
 * 1. Real-time anatomically masked koi body wave, turning spine bend,
 *    asymmetrical butterfly tail trails, and independent pectoral/pelvic silk fins.
 * 2. Synchronized deformed soft feathered shadows cast onto the editorial typography.
 * 3. Subtle expanding water-surface ripples on user click/tap.
 */

const SHARED_DEFORM_GLSL = /* glsl */ `
  uniform float uTime;
  uniform float uSwimPhase;
  uniform float uFinPhase;
  uniform float uSpeedNorm;
  uniform float uCurvature;
  uniform float uBodyAmp;
  uniform float uFinAmp;
  uniform float uDepth;
  uniform float uReducedMotion;

  // 6-station trajectory-following spine bend angles (radians relative to live head heading)
  // uPathBendA: s = [0.0, 0.2, 0.4, 0.6]
  // uPathBendB: (s = 0.8, s = 1.0, delayedTailLag, meshAspectRatio)
  uniform vec4 uPathBendA;
  uniform vec4 uPathBendB;

  // Individual fish anatomical profile (calibrated from each V3 asset)
  uniform float uHeadY;
  uniform float uTailBaseY;
  uniform float uTailTipY;
  uniform vec4 uSpineX;         // 4 cubic Bezier control stations along centerline
  uniform vec2 uLeftPectoralY;  // [bottomUV, topUV]
  uniform vec2 uRightPectoralY; // [bottomUV, topUV]
  uniform vec2 uLeftPelvicY;    // [bottomUV, topUV]
  uniform vec2 uRightPelvicY;   // [bottomUV, topUV]
  uniform float uTorsoHalfWidth;
  uniform float uTailAsymmetry;
  uniform float uFinSilkPhase;

  // Evaluate fish-specific resting spine centerline x(s) using cubic Bezier
  float evalSpineX(float s) {
    float t = clamp(s, 0.0, 1.0);
    float mt = 1.0 - t;
    return mt * mt * mt * uSpineX.x
         + 3.0 * mt * mt * t * uSpineX.y
         + 3.0 * mt * t * t * uSpineX.z
         + t * t * t * uSpineX.w;
  }

  // C1-smooth Catmull-Rom interpolation helper
  float catmullRom(float a, float b, float c, float d, float t) {
    float t2 = t * t;
    float t3 = t2 * t;
    return 0.5 * (
      (2.0 * b)
      + (-a + c) * t
      + (2.0 * a - 5.0 * b + 4.0 * c - d) * t2
      + (-a + 3.0 * b - 3.0 * c + d) * t3
    );
  }

  // Smoothly sample the fish's real-time curved swimming trajectory along s in [0..1]
  float evalPathTheta(float s) {
    float p0 = uPathBendA.x;
    float p1 = uPathBendA.y;
    float p2 = uPathBendA.z;
    float p3 = uPathBendA.w;
    float p4 = uPathBendB.x;
    float p5 = uPathBendB.y;

    float u = clamp(s, 0.0, 1.0) * 5.0;
    if (u < 1.0) {
      return catmullRom(p0 + (p0 - p1), p0, p1, p2, u);
    } else if (u < 2.0) {
      return catmullRom(p0, p1, p2, p3, u - 1.0);
    } else if (u < 3.0) {
      return catmullRom(p1, p2, p3, p4, u - 2.0);
    } else if (u < 4.0) {
      return catmullRom(p2, p3, p4, p5, u - 3.0);
    } else {
      return catmullRom(p3, p4, p5, p5 + (p5 - p4), u - 4.0);
    }
  }

  // Total local spine orientation angle theta(s) combining:
  // 1) True curved swimming path trail (produces seamless C-curves & turn-reversal S-curves)
  // 2) Continuous traveling head-to-tail S-wave undulation with subtle head counter-yaw
  // 3) Extra delayed tail-wake lag past the caudal peduncle
  float evalTotalTheta(
    float s,
    float motionScale,
    float swimEnergy,
    float safeBodyAmp,
    float tailStartS
  ) {
    float pathTheta = evalPathTheta(s) * motionScale;

    // Subtle solid head counter-yaw balancing the continuous traveling S-wave
    float wHead = 1.0 - smoothstep(0.0, 0.22, s);
    float headCounter = sin(-uSwimPhase + 0.62) * wHead * 0.068 * swimEnergy * safeBodyAmp;

    // Progressive S-wave flexibility from behind the skull through midbody, peduncle & tail
    float waveEnv = smoothstep(0.05, 0.28, s) * mix(0.24, 1.0, pow(s, 1.08));
    float waveArg = s * 5.65 - uSwimPhase;
    float primaryWave = sin(waveArg);
    float secondaryWave = 0.14 * sin(s * 8.5 - uSwimPhase * 1.16 + uFinSilkPhase);
    float waveTheta = (primaryWave + secondaryWave) * waveEnv * 0.29 * swimEnergy * safeBodyAmp;

    // Delayed silk-tail follow-through behind the peduncle
    float tailLagDelta = uPathBendB.z - uPathBendB.y;
    float tailDelayTheta = tailLagDelta * smoothstep(tailStartS - 0.04, 1.0, s) * 0.68 * motionScale;

    return clamp(pathTheta + waveTheta + headCounter + tailDelayTheta, -1.52, 1.52);
  }

  struct DeformResult {
    vec3 pos;
    float waveShade;
    float finShimmer;
    float finMask;
  };

  DeformResult computeKoiDeformation(vec3 basePos, vec2 texUv) {
    float motionScale = mix(1.0, 0.22, uReducedMotion);
    float aspect = max(0.3, uPathBendB.w);

    // Longitudinal body coordinate: 0.0 at nose tip -> 1.0 at tail trailing edge
    float bodySpan = max(0.05, uHeadY - uTailTipY);
    float sRaw = (uHeadY - texUv.y) / bodySpan;
    float s = clamp(sRaw, 0.0, 1.0);

    // Distance from this individual koi's resting centerline
    float spineCenter = evalSpineX(s);
    float dx = texUv.x - spineCenter;
    float absDx = abs(dx);
    float sideSign = dx >= 0.0 ? 1.0 : -1.0;

    // ---------------------------------------------------------
    // 1. ANATOMICAL REGION WEIGHTS (smooth, seam-free masks)
    // ---------------------------------------------------------
    float wBodyWave = smoothstep(0.08, 0.34, s) * pow(s, 1.28);
    float tailStartS = clamp((uHeadY - uTailBaseY) / bodySpan, 0.48, 0.78);
    float wTailLobes = smoothstep(tailStartS - 0.02, 1.0, s);

    // Per-side left & right pectoral fins (tightly localized outside torso width)
    float leftPecV = smoothstep(uLeftPectoralY.x - 0.045, uLeftPectoralY.x + 0.035, texUv.y)
                   * (1.0 - smoothstep(uLeftPectoralY.y - 0.035, uLeftPectoralY.y + 0.045, texUv.y));
    float rightPecV = smoothstep(uRightPectoralY.x - 0.045, uRightPectoralY.x + 0.035, texUv.y)
                    * (1.0 - smoothstep(uRightPectoralY.y - 0.035, uRightPectoralY.y + 0.045, texUv.y));
    float pecLateral = smoothstep(uTorsoHalfWidth * 0.94, uTorsoHalfWidth + 0.135, absDx);
    float wLeftPec = leftPecV * pecLateral * smoothstep(0.015, -0.045, dx);
    float wRightPec = rightPecV * pecLateral * smoothstep(-0.015, 0.045, dx);

    // Per-side pelvic / ventral fins
    float leftPelvV = smoothstep(uLeftPelvicY.x - 0.045, uLeftPelvicY.x + 0.035, texUv.y)
                    * (1.0 - smoothstep(uLeftPelvicY.y - 0.035, uLeftPelvicY.y + 0.045, texUv.y));
    float rightPelvV = smoothstep(uRightPelvicY.x - 0.045, uRightPelvicY.x + 0.035, texUv.y)
                     * (1.0 - smoothstep(uRightPelvicY.y - 0.035, uRightPelvicY.y + 0.045, texUv.y));
    float pelvLateral = smoothstep(uTorsoHalfWidth * 0.88, uTorsoHalfWidth + 0.115, absDx);
    float wLeftPelv = leftPelvV * pelvLateral * smoothstep(0.015, -0.045, dx);
    float wRightPelv = rightPelvV * pelvLateral * smoothstep(-0.015, 0.045, dx);
    float wPelvic = wLeftPelv + wRightPelv;

    // ---------------------------------------------------------
    // 2. EXACT ARC-LENGTH-PRESERVING 2D SPINE INTEGRATION
    // ---------------------------------------------------------
    float strokeBreath = 0.82 + 0.18 * sin(uSwimPhase * 0.27 + uFinSilkPhase * 1.3);
    float swimEnergy = (mix(0.54, 1.14, uSpeedNorm) + abs(uCurvature) * 0.24) * strokeBreath;
    float safeBodyAmp = uBodyAmp * motionScale;

    // Integrate isotropic metric centerline from shoulder anchor sPivot = 0.24
    // (10 midpoint RK2 steps -> exact arc length preserved at any C or S curve angle!)
    float sPivot = 0.24;
    float pivotSpineX = evalSpineX(sPivot);
    vec2 spinePos = vec2((pivotSpineX - 0.5) * aspect, (uHeadY - 0.5) - sPivot * bodySpan);

    float dsStep = (s - sPivot) * 0.1;
    float sCur = sPivot;
    float restXCur = pivotSpineX;

    for (int k = 0; k < 10; k++) {
      float sNext = sCur + dsStep;
      float sMid = 0.5 * (sCur + sNext);
      float restXNext = evalSpineX(sNext);
      float thMid = evalTotalTheta(sMid, motionScale, swimEnergy, safeBodyAmp, tailStartS);
      vec2 backDir = vec2(sin(thMid), -cos(thMid));
      vec2 rightDir = vec2(cos(thMid), sin(thMid));
      spinePos += backDir * (dsStep * bodySpan) + rightDir * ((restXNext - restXCur) * aspect);
      sCur = sNext;
      restXCur = restXNext;
    }

    // Local Frenet-style 2D frame at vertex station s
    float thHere = evalTotalTheta(s, motionScale, swimEnergy, safeBodyAmp, tailStartS);
    vec2 backHere = vec2(sin(thHere), -cos(thHere));
    vec2 rightHere = vec2(cos(thHere), sin(thHere));

    // Smoothly extend margin vertices slightly past nose (sRaw < 0) or tail tip (sRaw > 1)
    float extraBack = (sRaw - s) * bodySpan;
    spinePos += backHere * extraBack;

    // Local signed spine curvature kappa = dTheta / dArcLen
    float sA = max(0.0, s - 0.03);
    float sB = min(1.0, s + 0.03);
    float thA = evalTotalTheta(sA, motionScale, swimEnergy, safeBodyAmp, tailStartS);
    float thB = evalTotalTheta(sB, motionScale, swimEnergy, safeBodyAmp, tailStartS);
    float kappa = (thB - thA) / max(0.01, (sB - sA) * bodySpan);

    // Anti-pinch hydrodynamic relief strictly on wide gossamer fins inside sharp C-bends:
    // Head & torso remain 100% rigid normal projections (zero stretch or distortion),
    // outer fins fan gracefully, and inner fins tuck silkily along the curved flank.
    float dxM = dx * aspect;
    float finExt = smoothstep(uTorsoHalfWidth * 0.90, uTorsoHalfWidth + 0.14, absDx);
    float innerCompress = max(0.0, dxM * kappa) * finExt;
    float thFrame = thHere - sideSign * min(0.30, innerCompress * 0.54);
    vec2 rightFrame = vec2(cos(thFrame), sin(thFrame));
    vec2 backFrame = vec2(sin(thFrame), -cos(thFrame));

    // Base anatomically undistorted curved body position in isotropic metric space
    vec2 finalPosM = spinePos + rightFrame * dxM + backFrame * (innerCompress * 0.045);

    // ---------------------------------------------------------
    // 3. DELAYED FLOWING BUTTERFLY TAIL SILK (IN LOCAL CURVED FRAME)
    // ---------------------------------------------------------
    float lobeLag = 1.48 + absDx * 2.85 + sideSign * uTailAsymmetry * 0.56;
    float tailSilkLat = sin(s * 6.8 - uSwimPhase * 1.04 - lobeLag) * wTailLobes
                      * (0.026 + absDx * 0.052) * (0.68 + uSpeedNorm * 0.38) * strokeBreath * uFinAmp * motionScale;
    float tailSilkBack = cos(s * 5.6 - uSwimPhase * 0.94 - lobeLag * 0.85) * wTailLobes
                       * 0.015 * uFinAmp * motionScale;
    float tailFlare = sideSign * sin(uFinPhase * 0.68 + s * 3.8 + uFinSilkPhase)
                    * wTailLobes * absDx * 0.036 * uFinAmp * motionScale;

    finalPosM += rightFrame * (tailSilkLat + tailFlare) + backFrame * tailSilkBack;

    // ---------------------------------------------------------
    // 4. INDEPENDENT FLOWING PECTORAL & PELVIC FINS (IN LOCAL CURVED FRAME)
    // ---------------------------------------------------------
    float clampedCurve = tanh(uCurvature * 1.15);
    float pecTipDist = smoothstep(0.0, 1.0, (absDx - uTorsoHalfWidth) / 0.25);
    float leftTurnBias = clamp(-clampedCurve, -0.45, 0.9);
    float rightTurnBias = clamp(clampedCurve, -0.45, 0.9);

    // Natural hydrodynamic sweep-back during faster glides + independent silky rowing strokes
    float glideSweepBack = uSpeedNorm * 0.020 * pecTipDist * motionScale;

    float leftPecBack = (sin(uFinPhase * 1.04 + uFinSilkPhase - pecTipDist * 2.25)
                      * (0.044 + 0.026 * leftTurnBias) * (0.14 + pecTipDist * 0.86)
                      + glideSweepBack) * wLeftPec * uFinAmp * motionScale;
    float rightPecBack = (sin(uFinPhase * 1.04 + uFinSilkPhase + 0.72 - pecTipDist * 2.25)
                       * (0.044 + 0.026 * rightTurnBias) * (0.14 + pecTipDist * 0.86)
                       + glideSweepBack) * wRightPec * uFinAmp * motionScale;

    float leftPecLat = cos(uFinPhase * 1.24 + uFinSilkPhase - pecTipDist * 2.4)
                     * 0.016 * wLeftPec * pecTipDist * uFinAmp * motionScale;
    float rightPecLat = -cos(uFinPhase * 1.24 + uFinSilkPhase + 0.72 - pecTipDist * 2.4)
                      * 0.016 * wRightPec * pecTipDist * uFinAmp * motionScale;

    float pelvTipDist = smoothstep(0.0, 1.0, (absDx - uTorsoHalfWidth * 0.88) / 0.22);
    float pelvBack = (sin(uFinPhase * 0.90 + uFinSilkPhase * 1.4 - pelvTipDist * 2.3 - sideSign * 0.5)
                   * 0.032 * (0.14 + pelvTipDist * 0.86) + uSpeedNorm * 0.014 * pelvTipDist)
                   * wPelvic * uFinAmp * motionScale;
    float pelvLat = (sin(uFinPhase * 1.0 + uFinSilkPhase - s * 4.5) * 0.014
                  + clampedCurve * 0.016 * pelvTipDist) * wPelvic * pelvTipDist * uFinAmp * motionScale;

    finalPosM += rightFrame * (leftPecLat + rightPecLat + pelvLat)
               + backFrame * (leftPecBack + rightPecBack + pelvBack);

    // ---------------------------------------------------------
    // 5. CONVERT BACK TO MESH LOCAL SPACE (ZERO ANATOMICAL DISTORTION)
    // ---------------------------------------------------------
    vec3 displaced = basePos;
    displaced.x = finalPosM.x / aspect;
    displaced.y = finalPosM.y;

    float waveArgShade = s * 5.65 - uSwimPhase;
    float waveDeriv = cos(waveArgShade) * wBodyWave * safeBodyAmp;
    float finRipple = (wLeftPec + wRightPec + wPelvic + wTailLobes)
                    * sin(uFinPhase * 1.05 + s * 5.4 - absDx * 4.6);

    // Localized thin-fin mask strictly for gossamer pectoral, pelvic, and butterfly tail silk
    float finRegion = clamp(
      (wLeftPec + wRightPec) * (0.25 + 0.75 * pecTipDist) +
      wPelvic * (0.3 + 0.7 * pelvTipDist) +
      wTailLobes * smoothstep(tailStartS + 0.02, 0.92, s),
      0.0,
      1.0
    );

    DeformResult res;
    res.pos = displaced;
    res.waveShade = waveDeriv * 0.52 + clamp(kappa * 0.22, -0.35, 0.35);
    res.finShimmer = finRipple;
    res.finMask = finRegion;
    return res;
  }
`;

export const KOI_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying float vWaveShade;
  varying float vFinShimmer;
  varying float vFinMask;

  ${SHARED_DEFORM_GLSL}

  void main() {
    vUv = uv;
    DeformResult d = computeKoiDeformation(position, uv);
    vWaveShade = d.waveShade;
    vFinShimmer = d.finShimmer;
    vFinMask = d.finMask;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(d.pos, 1.0);
  }
`;

export const KOI_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uDepth;
  uniform float uHighlightFocus;
  uniform float uFinAlphaHint;

  varying vec2 vUv;
  varying float vWaveShade;
  varying float vFinShimmer;
  varying float vFinMask;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.008) discard;

    // Preserve the V2 assets' baked-in warm pearlescent photographic lighting intact
    vec3 color = tex.rgb;
    float depthFactor = clamp(uDepth, 0.0, 1.0);
    float finMask = clamp(vFinMask, 0.0, 1.0);
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    float maxCh = max(color.r, max(color.g, color.b));
    float minCh = min(color.r, min(color.g, color.b));
    float sat = (maxCh - minCh) / max(maxCh, 0.001);

    // Whisper-subtle organic light nuance as body and silk fins glide (no artificial gloss)
    color *= 1.0 + vWaveShade * 0.014 + vFinShimmer * 0.010;

    // Minimal environmental color harmonization with the #B80D09 vermilion ground:
    // Applied gently to thin translucent fin membranes & soft alpha fringes only,
    // leaving opaque torso scales and baked-in highlights untouched.
    vec3 envRed = vec3(0.722, 0.051, 0.035);
    float finThinness = smoothstep(0.32, 0.88, luma) * (1.0 - sat * 0.52);
    float sssAmount = finMask * finThinness * 0.065;
    vec3 warmFinTrans = mix(envRed * 1.15, vec3(0.96, 0.62, 0.52), 0.55);
    color = mix(color, color * 0.94 + warmFinTrans * 0.14, sssAmount);

    // Subtle warm vermilion wrap strictly on semi-transparent edge pixels (eliminates sticker look)
    float edgeFringe = smoothstep(0.95, 0.15, tex.a);
    float edgeWrap = edgeFringe * 0.085 * mix(1.0, 0.7, depthFactor);
    color = mix(color, mix(color, vec3(0.82, 0.16, 0.11), 0.32), edgeWrap);

    // Very light depth immersion so deeper koi sit harmoniously inside the red medium
    float deepImmersion = (1.0 - depthFactor) * 0.045;
    color = mix(color, mix(color, envRed * 1.1, 0.22), deepImmersion);
    color *= mix(0.985, 1.015, depthFactor);

    // Gentle inspection lift when hovered/selected in the specimen index
    color *= 1.0 + uHighlightFocus * 0.055;

    // Preserve native alpha & delicate fin transparency cleanly
    float finTranslucency = mix(1.0, 1.0 - uFinAlphaHint * 0.26, finMask * finThinness);
    float alpha = tex.a * smoothstep(0.008, 0.055, tex.a) * finTranslucency;

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), clamp(alpha, 0.0, 1.0));
  }
`;

export const KOI_SHADOW_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  ${SHARED_DEFORM_GLSL}

  void main() {
    vUv = uv;
    DeformResult d = computeKoiDeformation(position, uv);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(d.pos, 1.0);
  }
`;

export const KOI_SHADOW_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uDepth;
  uniform float uShadowIntensity;
  uniform float uBlurRadius;

  varying vec2 vUv;

  void main() {
    // Broadly diffused 17-tap circular Gaussian warm crimson environmental shadow
    float r = uBlurRadius;
    float r2 = r * 1.9;
    float r3 = r * 2.85;
    float a = texture2D(uMap, vUv).a * 0.12;

    // Inner ring (4 cardinal + 4 diagonal taps)
    a += texture2D(uMap, vUv + vec2( r,       0.0     )).a * 0.075;
    a += texture2D(uMap, vUv + vec2(-r,       0.0     )).a * 0.075;
    a += texture2D(uMap, vUv + vec2( 0.0,     r       )).a * 0.075;
    a += texture2D(uMap, vUv + vec2( 0.0,    -r       )).a * 0.075;
    a += texture2D(uMap, vUv + vec2( r*0.72,  r*0.72  )).a * 0.065;
    a += texture2D(uMap, vUv + vec2(-r*0.72, -r*0.72  )).a * 0.065;
    a += texture2D(uMap, vUv + vec2(-r*0.72,  r*0.72  )).a * 0.065;
    a += texture2D(uMap, vUv + vec2( r*0.72, -r*0.72  )).a * 0.065;

    // Mid diffusion ring (4 taps)
    a += texture2D(uMap, vUv + vec2( r2,      0.0     )).a * 0.048;
    a += texture2D(uMap, vUv + vec2(-r2,      0.0     )).a * 0.048;
    a += texture2D(uMap, vUv + vec2( 0.0,     r2      )).a * 0.048;
    a += texture2D(uMap, vUv + vec2( 0.0,    -r2      )).a * 0.048;

    // Outer ultra-soft atmospheric halo ring (4 diagonal taps)
    a += texture2D(uMap, vUv + vec2( r3*0.71,  r3*0.71 )).a * 0.032;
    a += texture2D(uMap, vUv + vec2(-r3*0.71, -r3*0.71 )).a * 0.032;
    a += texture2D(uMap, vUv + vec2(-r3*0.71,  r3*0.71 )).a * 0.032;
    a += texture2D(uMap, vUv + vec2( r3*0.71, -r3*0.71 )).a * 0.032;

    // Two-zone Gaussian silhouette shadow: rich soft core under torso + delicate feathered shadow under silk fins
    float clampedA = clamp(a, 0.0, 1.0);
    float coreShadow = pow(clampedA, 1.12);
    float softHalo = smoothstep(0.02, 0.56, clampedA) * 0.22;
    float depthLift = mix(0.88, 1.14, clamp(uDepth, 0.0, 1.0));
    float shadowAlpha = clamp((coreShadow * 0.88 + softHalo) * uShadowIntensity * depthLift, 0.0, 0.72);

    if (shadowAlpha < 0.0025) discard;

    // Rich archival warm oxblood-crimson shadow (clearly dimensional against #B80D09 and ivory letters, never harsh black)
    vec3 warmCrimsonShadow = vec3(0.14, 0.006, 0.005);
    gl_FragColor = vec4(warmCrimsonShadow, shadowAlpha);
  }
`;

export const LIQUID_RIPPLE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const LIQUID_RIPPLE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uBackdropTex;
  uniform sampler2D uKoiTex;
  uniform vec2 uResolution;
  uniform int uRippleCount;
  // Each vec4: (centerUv.x, centerUv.y, progress 0..1, strength)
  uniform vec4 uRipples[8];
  uniform float uRippleRadii[8];

  varying vec2 vUv;

  // Evaluates a single fine, smooth expanding concentric wave ring.
  // Returns vec2(signedSlope, narrowWaveMask) — strictly zero inside the cleared center
  // and outside the leading edge so the center remains completely transparent.
  vec2 evalWaveRing(float r, float radius, float width, float amp) {
    float d = r - radius;
    float normD = d / width;
    if (abs(normD) > 3.2) return vec2(0.0);

    float env = exp(-normD * normD);
    // Smooth single-cycle S-wave derivative across the delicate ring (zero DC bias, no embossed disk)
    float slope = (-2.0 * normD) * env * amp;
    return vec2(slope, env * amp);
  }

  void main() {
    vec2 pixelPos = vUv * uResolution;

    vec2 totalDispPx = vec2(0.0);
    float totalCrestSpec = 0.0;
    float totalWaveMask = 0.0;

    // Directional grazing light angle for fine, soft crest specular glint only
    vec2 lightDir = normalize(vec2(-0.55, 0.83));

    for (int i = 0; i < 8; i++) {
      if (i >= uRippleCount) break;

      vec4 rip = uRipples[i];
      float p = clamp(rip.z, 0.0, 1.0);
      float strength = clamp(rip.w, 0.0, 2.0);
      float maxR = uRippleRadii[i];

      vec2 centerPx = rip.xy * uResolution;
      vec2 delta = pixelPos - centerPx;
      float r = length(delta);

      // Quick reject outside the outermost fine wave front
      float leadR = maxR * pow(p, 0.72);
      if (r > leadR + 24.0) continue;

      vec2 dir = r > 0.001 ? delta / r : vec2(0.0);

      // Smooth fade-in and progressive natural intensity fade-out as the ripple expands
      float fadeIn = smoothstep(0.0, 0.07, p);
      float fadeOut = pow(1.0 - p, 1.95);
      float life = fadeIn * fadeOut * strength;
      float radialAtten = 1.0 / (1.0 + r * 0.0085);
      float centerGuard = smoothstep(0.0, 3.5, r);

      // 3 fine concentric expanding waves (~50% thinner) whose thickness tapers
      // gently downward as each ring expands outward like a fingertip touching still water.
      float w1 = mix(4.4, 2.6, p);
      vec2 ring1 = evalWaveRing(r, leadR, w1, 1.0);

      float p2 = clamp((p - 0.11) / 0.89, 0.0, 1.0);
      float r2 = maxR * 0.74 * pow(p2, 0.74);
      float w2 = mix(3.6, 2.1, p2);
      float gate2 = smoothstep(0.11, 0.21, p);
      vec2 ring2 = evalWaveRing(r, r2, w2, 0.56 * gate2);

      float p3 = clamp((p - 0.23) / 0.77, 0.0, 1.0);
      float r3 = maxR * 0.50 * pow(p3, 0.76);
      float w3 = mix(2.9, 1.7, p3);
      float gate3 = smoothstep(0.23, 0.34, p);
      vec2 ring3 = evalWaveRing(r, r3, w3, 0.28 * gate3);

      float slope = (ring1.x + ring2.x + ring3.x) * life * radialAtten * centerGuard;
      float energy = (ring1.y + ring2.y + ring3.y) * life * radialAtten * centerGuard;

      // Delicate optical refraction displacement (~25% softer amplitude)
      totalDispPx += dir * slope * 5.7;

      // Finer, softer additive specular sheen ONLY on the sun-facing crest sliver
      // Strictly non-negative (ZERO darkening, ZERO shadows, ZERO outlines)
      float sunFacing = max(0.0, dot(dir, lightDir));
      float crestPos = max(0.0, slope);
      float glint = pow(crestPos, 2.35) * (0.14 + 0.86 * pow(sunFacing, 2.6));
      totalCrestSpec += glint;

      totalWaveMask += energy;
    }

    vec4 koiRaw = texture2D(uKoiTex, vUv);

    // Untouched pixels (including cleared ripple center) pass straight through identically
    if (totalWaveMask < 0.002) {
      gl_FragColor = koiRaw;
      return;
    }

    // Smooth radial displacement cap (~25% reduced)
    float dispLen = length(totalDispPx);
    vec2 safeDispPx = dispLen > 0.0001
      ? totalDispPx * (7.1 / (7.1 + dispLen))
      : vec2(0.0);
    vec2 refractedUv = clamp(vUv + safeDispPx / max(uResolution, vec2(1.0)), 0.001, 0.999);

    // Sample exact display sRGB scene textures (NoColorSpace = zero color shift on #B80D09)
    vec3 bgRefracted = texture2D(uBackdropTex, refractedUv).rgb;
    vec4 koiRefracted = texture2D(uKoiTex, refractedUv);

    // Composite refracted koi silhouette over refracted typography & vermilion background
    vec3 refractedScene = mix(bgRefracted, koiRefracted.rgb, koiRefracted.a);

    // Finer, softer additive crest highlight (no darkening anywhere)
    float specAmt = clamp(totalCrestSpec * 0.072, 0.0, 0.078);
    vec3 finalRefracted = clamp(refractedScene + vec3(1.0, 0.985, 0.96) * specAmt, 0.0, 1.0);

    // Exact straight-alpha blend for premultipliedAlpha:false canvas + NoBlending
    float mask = smoothstep(0.002, 0.036, totalWaveMask);
    float outAlpha = mix(koiRaw.a, 1.0, mask);
    vec3 outColor = ((1.0 - mask) * koiRaw.rgb * koiRaw.a + mask * finalRefracted) / max(outAlpha, 0.0001);

    gl_FragColor = vec4(clamp(outColor, 0.0, 1.0), clamp(outAlpha, 0.0, 1.0));
  }
`;
