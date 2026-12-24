import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { KOI_DEFINITIONS } from '../data/koiPresets';
import {
  createBackdropSnapshotTexture,
  renderBackdropSnapshot,
} from '../engine/backdropSnapshot';
import {
  buildGentleChaosLetterSprites,
  type LetterRenderSprite,
} from '../engine/gentleChaosLetters';
import {
  KOI_FRAGMENT_SHADER,
  KOI_SHADOW_FRAGMENT_SHADER,
  KOI_SHADOW_VERTEX_SHADER,
  KOI_VERTEX_SHADER,
  LIQUID_RIPPLE_FRAGMENT_SHADER,
  LIQUID_RIPPLE_VERTEX_SHADER,
} from '../engine/koiShaders';
import { KoiSimulation, type PointerInput } from '../engine/koiSimulation';
import { loadProcessedKoiTexture } from '../engine/textureProcessor';
import type {
  GlobalMotionParams,
  KoiId,
  KoiMotionParams,
} from '../types/koi';

const LETTER_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LETTER_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.004) discard;
    gl_FragColor = tex;
  }
`;

interface KoiCanvasProps {
  globalParams: GlobalMotionParams;
  koiParams: Record<KoiId, KoiMotionParams>;
  focusedKoiId: KoiId | null;
  reducedMotion: boolean;
  onReady?: () => void;
  onAssetError?: (message: string) => void;
  onWebglLettersChange?: (active: boolean) => void;
}

interface FishRenderUnit {
  id: KoiId;
  geometry: THREE.PlaneGeometry;
  material: THREE.ShaderMaterial;
  shadowMaterial: THREE.ShaderMaterial;
  mesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  texture: THREE.Texture | null;
  focusSmooth: number;
}

interface LetterRenderUnit {
  sprite: LetterRenderSprite;
  material: THREE.ShaderMaterial;
  mesh: THREE.Mesh;
}

interface DepthSortableItem {
  kind: 'fish' | 'letter';
  index: number;
  depth: number;
}

function detectWebGLSupport(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return { supported: false, isSoftwareGl: false };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: false };
  }
}

export const KoiCanvas: React.FC<KoiCanvasProps> = ({
  globalParams,
  koiParams,
  focusedKoiId,
  reducedMotion,
  onReady,
  onAssetError,
  onWebglLettersChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [useFallback2D, setUseFallback2D] = useState(false);

  // Store reactive props in refs so WebGL lifecycle never tears down on UI updates
  const globalParamsRef = useRef(globalParams);
  const koiParamsRef = useRef(koiParams);
  const focusedKoiRef = useRef<KoiId | null>(focusedKoiId);
  const reducedMotionRef = useRef(reducedMotion);
  const simRef = useRef<KoiSimulation | null>(null);
  const lastSeedRef = useRef(globalParams.seed);

  globalParamsRef.current = globalParams;
  koiParamsRef.current = koiParams;
  focusedKoiRef.current = focusedKoiId;
  reducedMotionRef.current = reducedMotion;

  // Smoothly re-seed procedural steering when user clicks "Regenerate Motion Seed"
  useEffect(() => {
    if (globalParams.seed !== lastSeedRef.current) {
      lastSeedRef.current = globalParams.seed;
      simRef.current?.regenerateSeed(globalParams.seed);
    }
  }, [globalParams.seed]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { supported, isSoftwareGl } = detectWebGLSupport();
    if (!supported) {
      onWebglLettersChange?.(false);
      setUseFallback2D(true);
      return;
    }

    let disposed = false;
    let frameId = 0;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const isMobileViewport = Math.min(width, height) < 640;

    const sim = new KoiSimulation(width, height, globalParamsRef.current.seed);
    simRef.current = sim;

    // Renderer configured for transparent compositing over the editorial backdrop
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
      premultipliedAlpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isMobileViewport ? 1.75 : 2)
    );
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(
      -width * 0.5,
      width * 0.5,
      height * 0.5,
      -height * 0.5,
      -100,
      100
    );
    camera.position.z = 20;

    // 1x1 transparent placeholder while original textures preprocess asynchronously
    const blankPixel = new Uint8Array([0, 0, 0, 0]);
    const blankTex = new THREE.DataTexture(blankPixel, 1, 1, THREE.RGBAFormat);
    blankTex.needsUpdate = true;

    const segX = isMobileViewport ? 36 : 56;
    const segY = isMobileViewport ? 54 : 84;

    const fishUnits: FishRenderUnit[] = KOI_DEFINITIONS.map((def) => {
      const geometry = new THREE.PlaneGeometry(1, 1, segX, segY);
      const a = def.anatomy;

      const sharedUniforms = () => ({
        uMap: { value: blankTex as THREE.Texture },
        uTime: { value: 0 },
        uSwimPhase: { value: 0 },
        uFinPhase: { value: 0 },
        uSpeedNorm: { value: 0.4 },
        uCurvature: { value: 0 },
        uBodyAmp: { value: def.defaults.bodyDeformationAmplitude },
        uFinAmp: { value: def.defaults.finMovementAmplitude },
        uDepth: { value: 0.5 },
        uReducedMotion: { value: reducedMotionRef.current ? 1.0 : 0.0 },
        uPathBendA: { value: new THREE.Vector4(0, 0, 0, 0) },
        uPathBendB: { value: new THREE.Vector4(0, 0, 0, def.aspectRatio) },
        uHeadY: { value: a.headY },
        uTailBaseY: { value: a.tailBaseY },
        uTailTipY: { value: a.tailTipY },
        uSpineX: {
          value: new THREE.Vector4(a.spineX[0], a.spineX[1], a.spineX[2], a.spineX[3]),
        },
        uLeftPectoralY: { value: new THREE.Vector2(a.leftPectoralY[0], a.leftPectoralY[1]) },
        uRightPectoralY: { value: new THREE.Vector2(a.rightPectoralY[0], a.rightPectoralY[1]) },
        uLeftPelvicY: { value: new THREE.Vector2(a.leftPelvicY[0], a.leftPelvicY[1]) },
        uRightPelvicY: { value: new THREE.Vector2(a.rightPelvicY[0], a.rightPelvicY[1]) },
        uTorsoHalfWidth: { value: a.torsoHalfWidth },
        uTailAsymmetry: { value: a.tailAsymmetry },
        uFinSilkPhase: { value: a.finSilkPhase },
      });

      const material = new THREE.ShaderMaterial({
        uniforms: {
          ...sharedUniforms(),
          uHighlightFocus: { value: 0 },
          uFinAlphaHint: { value: a.finAlphaHint },
        },
        vertexShader: KOI_VERTEX_SHADER,
        fragmentShader: KOI_FRAGMENT_SHADER,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

      const shadowMaterial = new THREE.ShaderMaterial({
        uniforms: {
          ...sharedUniforms(),
          uShadowIntensity: { value: def.defaults.shadowIntensity },
          uBlurRadius: { value: 0.012 },
        },
        vertexShader: KOI_SHADOW_VERTEX_SHADER,
        fragmentShader: KOI_SHADOW_FRAGMENT_SHADER,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

      const shadowMesh = new THREE.Mesh(geometry, shadowMaterial);
      shadowMesh.frustumCulled = false;
      shadowMesh.visible = false;

      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.visible = false;

      scene.add(shadowMesh);
      scene.add(mesh);

      return {
        id: def.id,
        geometry,
        material,
        shadowMaterial,
        mesh,
        shadowMesh,
        texture: null,
        focusSmooth: 0,
      };
    });

    // On-demand Liquid-Glass Optical Refraction Pass (active ONLY while ripples exist)
    let viewportW = width;
    let viewportH = height;
    const getRenderPixelRatio = (w: number, h: number) =>
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, Math.min(w, h) < 640 ? 1.75 : 2);

    const initialDpr = getRenderPixelRatio(width, height);
    const koiRenderTarget = new THREE.WebGLRenderTarget(
      Math.max(2, Math.round(width * initialDpr)),
      Math.max(2, Math.round(height * initialDpr)),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: false,
        stencilBuffer: false,
      }
    );
    // Raw display sRGB pass-through so ShaderMaterial never darkens koi inside ripple zones
    koiRenderTarget.texture.colorSpace = THREE.NoColorSpace;

    const backdropSnap = createBackdropSnapshotTexture(width, height, false);

    // Sculptural depth-layered GENTLE CHAOS individual letter sprites
    const letterGeometry = new THREE.PlaneGeometry(1, 1);
    let letterUnits: LetterRenderUnit[] = [];
    const depthItems: DepthSortableItem[] = [];

    const clearLetterUnits = () => {
      for (const lu of letterUnits) {
        scene.remove(lu.mesh);
        lu.material.dispose();
        lu.sprite.texture.dispose();
      }
      letterUnits = [];
    };

    const rebuildLetterUnits = (w: number, h: number) => {
      clearLetterUnits();
      const dpr = getRenderPixelRatio(w, h);
      const sprites = buildGentleChaosLetterSprites(w, h, dpr);
      letterUnits = sprites.map((sprite) => {
        const material = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: sprite.texture },
          },
          vertexShader: LETTER_VERTEX_SHADER,
          fragmentShader: LETTER_FRAGMENT_SHADER,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(letterGeometry, material);
        mesh.position.set(sprite.worldX, sprite.worldY, sprite.depth * 10);
        mesh.scale.set(sprite.worldW, sprite.worldH, 1);
        mesh.frustumCulled = false;
        scene.add(mesh);
        return { sprite, material, mesh };
      });

      sim.setLetterZones(sprites.map((s) => s.zone));

      // Rebuild pre-allocated zero-GC sort list (5 fish + 11 individual letters)
      depthItems.length = 0;
      for (let i = 0; i < fishUnits.length; i++) {
        depthItems.push({ kind: 'fish', index: i, depth: 0.5 });
      }
      for (let i = 0; i < letterUnits.length; i++) {
        depthItems.push({ kind: 'letter', index: i, depth: letterUnits[i].sprite.depth });
      }

      onWebglLettersChange?.(letterUnits.length > 0);
    };

    rebuildLetterUnits(width, height);

    // Explicitly ensure Noto Serif Display (wdth 80, wght 632) & Noto Serif JP are loaded before building final letter sprites
    if (typeof document !== 'undefined' && document.fonts) {
      Promise.all([
        document.fonts.load('632 120px "Noto Serif Display"').catch(() => []),
        document.fonts.ready,
      ]).then(() => {
        if (disposed) return;
        rebuildLetterUnits(viewportW, viewportH);
        renderBackdropSnapshot(backdropSnap.canvas, viewportW, viewportH, false);
        backdropSnap.texture.needsUpdate = true;
      });
    }

    const rippleUniformVecs = Array.from({ length: 8 }, () => new THREE.Vector4(0.5, 0.5, 1, 0));
    const rippleUniformRadii = new Float32Array(8);

    const rippleScene = new THREE.Scene();
    const rippleCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
    const rippleGeometry = new THREE.PlaneGeometry(2, 2);
    const rippleMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uBackdropTex: { value: backdropSnap.texture },
        uKoiTex: { value: koiRenderTarget.texture },
        uResolution: { value: new THREE.Vector2(width, height) },
        uRippleCount: { value: 0 },
        uRipples: { value: rippleUniformVecs },
        uRippleRadii: { value: rippleUniformRadii },
      },
      vertexShader: LIQUID_RIPPLE_VERTEX_SHADER,
      fragmentShader: LIQUID_RIPPLE_FRAGMENT_SHADER,
      transparent: false,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    const rippleQuad = new THREE.Mesh(rippleGeometry, rippleMaterial);
    rippleQuad.frustumCulled = false;
    rippleScene.add(rippleQuad);

    // Load all 5 original transparent koi textures with conservative alpha cleanup
    const maxTexDim = isMobileViewport ? 1024 : 1536;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    Promise.all(
      KOI_DEFINITIONS.map(async (def, idx) => {
        const tex = await loadProcessedKoiTexture(def.assetPath, maxTexDim, maxAniso);
        if (disposed) {
          tex.dispose();
          return;
        }
        const unit = fishUnits[idx];
        unit.texture = tex;
        unit.material.uniforms.uMap.value = tex;
        unit.shadowMaterial.uniforms.uMap.value = tex;
        unit.mesh.visible = true;
        unit.shadowMesh.visible = koiParamsRef.current[def.id].shadowIntensity > 0.002;
      })
    )
      .then(() => {
        if (!disposed) {
          if (!isSoftwareGl) {
            renderer.compile(scene, camera);
          }
          onReady?.();
        }
      })
      .catch((err) => {
        if (!disposed) {
          onAssetError?.(err instanceof Error ? err.message : 'Unable to load koi assets.');
        }
      });

    // Pointer & touch interaction state (mouse, trackpad, touch)
    const pointer: PointerInput = {
      active: false,
      x: 0,
      y: 0,
      speed: 0,
      lastMoveTime: -999,
    };

    const toWorldCoords = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      const nx = clientX - rect.left - rect.width * 0.5;
      const ny = -(clientY - rect.top - rect.height * 0.5);
      return { x: nx, y: ny };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const { x, y } = toWorldCoords(e.clientX, e.clientY);
      const dist = Math.hypot(x - pointer.x, y - pointer.y);
      pointer.x = x;
      pointer.y = y;
      pointer.speed = dist;
      pointer.active = true;
      pointer.lastMoveTime = sim.elapsedTime;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    const handlePointerDown = (e: PointerEvent) => {
      // Ignore clicks originating inside interactive UI navigation or controls
      const target = e.target as HTMLElement | null;
      if (target && target.closest('[data-ui-interactive="true"]')) {
        return;
      }
      const { x, y } = toWorldCoords(e.clientX, e.clientY);
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;
      pointer.lastMoveTime = sim.elapsedTime;
      sim.addRipple(x, y, globalParamsRef.current.rippleIntensity);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);

    // Responsive orthographic resize
    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      viewportW = w;
      viewportH = h;
      camera.left = -w * 0.5;
      camera.right = w * 0.5;
      camera.top = h * 0.5;
      camera.bottom = -h * 0.5;
      camera.updateProjectionMatrix();

      const dpr = getRenderPixelRatio(w, h);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      koiRenderTarget.setSize(Math.max(2, Math.round(w * dpr)), Math.max(2, Math.round(h * dpr)));
      rippleMaterial.uniforms.uResolution.value.set(w, h);
      rebuildLetterUnits(w, h);
      renderBackdropSnapshot(backdropSnap.canvas, w, h, false);
      backdropSnap.texture.needsUpdate = true;
      sim.resize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let lastTimestamp = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      const gParams = globalParamsRef.current;
      const kParams = koiParamsRef.current;
      const reduced = reducedMotionRef.current;
      const focusedId = focusedKoiRef.current;

      sim.step(dt, gParams, kParams, pointer, reduced);

      const baseFishHeight = sim.getViewportBaseFishHeight();

      // Refresh fish depths inside pre-allocated unified sort buffer (fish + individual letters)
      for (let i = 0; i < depthItems.length; i++) {
        const item = depthItems[i];
        if (item.kind === 'fish') {
          item.depth = sim.agents[item.index].depth;
        }
      }
      depthItems.sort((a, b) => a.depth - b.depth);

      for (let rank = 0; rank < depthItems.length; rank++) {
        const item = depthItems[rank];
        if (item.kind === 'letter') {
          const lu = letterUnits[item.index];
          lu.mesh.renderOrder = rank * 4 + 2;
          continue;
        }

        const idx = item.index;
        const agent = sim.agents[idx];
        const unit = fishUnits[idx];
        const params = kParams[agent.def.id];

        // Subtle depth-dependent scaling normalized to visible fish silhouette dimensions
        const depthScale = 0.9 + agent.depth * 0.18;
        const fishH =
          baseFishHeight * params.baseScale * agent.def.silhouetteScaleFactor * depthScale;
        const fishW = fishH * agent.def.aspectRatio;

        // Head of PNG points +Y; simulation heading=0 points +X
        const rotZ = agent.heading - Math.PI * 0.5 + agent.def.anatomy.headAngleOffset;

        // Smooth focus luminance feedback when user inspects a koi
        const targetFocus = focusedId === agent.def.id ? 1.0 : 0.0;
        unit.focusSmooth += (targetFocus - unit.focusSmooth) * (1 - Math.exp(-5 * dt));

        // Update fish mesh transform
        unit.mesh.position.set(agent.x, agent.y, agent.depth * 10);
        unit.mesh.rotation.z = rotZ;
        unit.mesh.scale.set(fishW, fishH, 1);
        unit.mesh.renderOrder = rank * 4 + 2;

        // Soft, diffused warm crimson shadow following swimming movement & body deformation
        const showShadow = unit.mesh.visible && params.shadowIntensity > 0.002;
        unit.shadowMesh.visible = showShadow;
        if (showShadow) {
          const sizeRatio = Math.max(0.65, Math.min(1.65, fishH / 380));
          const shadowOffsetX = (14 + agent.depth * 24) * sizeRatio;
          const shadowOffsetY = -(18 + agent.depth * 28) * sizeRatio;
          const shadowSpread = 1.02 + agent.depth * 0.045;
          unit.shadowMesh.position.set(
            agent.x + shadowOffsetX,
            agent.y + shadowOffsetY,
            agent.depth * 10 - 0.2
          );
          unit.shadowMesh.rotation.z = rotZ;
          unit.shadowMesh.scale.set(fishW * shadowSpread, fishH * shadowSpread, 1);
          unit.shadowMesh.renderOrder = rank * 4 + 1;
        }

        // Negate curvature so left turn (+angularVelocity) bends tail naturally along the left arc (-X in head frame)
        const shaderCurvature = -agent.curvature;
        const sb = agent.spineBend;

        // Sync uniforms on both fish and shadow shaders
        const u = unit.material.uniforms;
        u.uTime.value = sim.elapsedTime;
        u.uSwimPhase.value = agent.swimPhase;
        u.uFinPhase.value = agent.finPhase;
        u.uSpeedNorm.value = agent.speedNorm;
        u.uCurvature.value = shaderCurvature;
        u.uBodyAmp.value = params.bodyDeformationAmplitude;
        u.uFinAmp.value = params.finMovementAmplitude;
        u.uDepth.value = agent.depth;
        u.uReducedMotion.value = reduced ? 1.0 : 0.0;
        u.uHighlightFocus.value = unit.focusSmooth;
        (u.uPathBendA.value as THREE.Vector4).set(sb[0], sb[1], sb[2], sb[3]);
        (u.uPathBendB.value as THREE.Vector4).set(
          sb[4],
          sb[5],
          agent.tailLagBend,
          agent.def.aspectRatio
        );

        const su = unit.shadowMaterial.uniforms;
        su.uTime.value = sim.elapsedTime;
        su.uSwimPhase.value = agent.swimPhase;
        su.uFinPhase.value = agent.finPhase;
        su.uSpeedNorm.value = agent.speedNorm;
        su.uCurvature.value = shaderCurvature;
        su.uBodyAmp.value = params.bodyDeformationAmplitude;
        su.uFinAmp.value = params.finMovementAmplitude;
        su.uDepth.value = agent.depth;
        su.uReducedMotion.value = reduced ? 1.0 : 0.0;
        (su.uPathBendA.value as THREE.Vector4).set(sb[0], sb[1], sb[2], sb[3]);
        (su.uPathBendB.value as THREE.Vector4).set(
          sb[4],
          sb[5],
          agent.tailLagBend,
          agent.def.aspectRatio
        );
        su.uShadowIntensity.value = params.shadowIntensity;
        su.uBlurRadius.value = 0.016 + agent.depth * 0.022;
      }

      // On-demand liquid-glass optical refraction pass:
      // Idle frames render koi directly onto transparent canvas with ZERO post-processing overhead.
      const activeRippleCount = Math.min(8, sim.ripples.length);
      if (activeRippleCount > 0 && gParams.rippleIntensity > 0.01) {
        const invW = 1 / Math.max(1, viewportW);
        const invH = 1 / Math.max(1, viewportH);

        for (let i = 0; i < activeRippleCount; i++) {
          const rip = sim.ripples[i];
          const progress = Math.min(1, Math.max(0, (sim.elapsedTime - rip.birthTime) / rip.duration));
          const uX = rip.x * invW + 0.5;
          const uY = rip.y * invH + 0.5;
          rippleUniformVecs[i].set(uX, uY, progress, rip.strength);
          rippleUniformRadii[i] = rip.maxRadius;
        }
        rippleMaterial.uniforms.uRippleCount.value = activeRippleCount;

        // Pass 1: Render live swimming koi + shadows to transparent offscreen target
        renderer.setRenderTarget(koiRenderTarget);
        renderer.clear();
        renderer.render(scene, camera);

        // Pass 2: Optical liquid-glass refraction over active ripple zones only
        renderer.setRenderTarget(null);
        renderer.clear();
        renderer.render(rippleScene, rippleCamera);
      } else {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('mouseleave', handlePointerLeave);

      for (const unit of fishUnits) {
        scene.remove(unit.mesh);
        scene.remove(unit.shadowMesh);
        unit.geometry.dispose();
        unit.material.dispose();
        unit.shadowMaterial.dispose();
        unit.texture?.dispose();
      }

      clearLetterUnits();
      letterGeometry.dispose();
      onWebglLettersChange?.(false);

      rippleScene.remove(rippleQuad);
      rippleGeometry.dispose();
      rippleMaterial.dispose();
      koiRenderTarget.dispose();
      backdropSnap.texture.dispose();
      blankTex.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onReady, onAssetError, onWebglLettersChange]);

  // Graceful Canvas 2D fallback for devices without WebGL
  useEffect(() => {
    if (!useFallback2D) return;
    const canvas = fallbackCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let disposed = false;
    let rafId = 0;

    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    const sim = new KoiSimulation(width, height, globalParamsRef.current.seed);
    simRef.current = sim;

    const images: (HTMLImageElement | null)[] = KOI_DEFINITIONS.map(() => null);
    Promise.all(
      KOI_DEFINITIONS.map(
        (def, idx) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              images[idx] = img;
              resolve();
            };
            img.onerror = () => resolve();
            img.src = def.assetPath;
          })
      )
    ).then(() => {
      if (!disposed) onReady?.();
    });

    const pointer: PointerInput = {
      active: false,
      x: 0,
      y: 0,
      speed: 0,
      lastMoveTime: -999,
    };

    const onMove = (e: PointerEvent) => {
      pointer.x = e.clientX - canvas.width * 0.5;
      pointer.y = -(e.clientY - canvas.height * 0.5);
      pointer.active = true;
      pointer.lastMoveTime = sim.elapsedTime;
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-ui-interactive="true"]')) return;
      sim.addRipple(
        e.clientX - canvas.width * 0.5,
        -(e.clientY - canvas.height * 0.5),
        globalParamsRef.current.rippleIntensity
      );
    };
    const onResize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      sim.resize(canvas.width, canvas.height);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('resize', onResize);

    let last = performance.now();
    const loop = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      sim.step(dt, globalParamsRef.current, koiParamsRef.current, pointer, reducedMotionRef.current);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width * 0.5;
      const cy = canvas.height * 0.5;
      const baseH = sim.getViewportBaseFishHeight();

      const order = [0, 1, 2, 3, 4].sort((a, b) => sim.agents[a].depth - sim.agents[b].depth);
      for (const idx of order) {
        const agent = sim.agents[idx];
        const img = images[idx];
        if (!img) continue;
        const params = koiParamsRef.current[agent.def.id];
        const depthScale = 0.9 + agent.depth * 0.18;
        const fh = baseH * params.baseScale * agent.def.silhouetteScaleFactor * depthScale;
        const fw = fh * agent.def.aspectRatio;
        const angle = -(agent.heading - Math.PI * 0.5 + agent.def.anatomy.headAngleOffset);

        ctx.save();
        ctx.translate(cx + agent.x, cy - agent.y);
        ctx.rotate(angle);
        if (params.shadowIntensity > 0.002) {
          ctx.shadowColor = `rgba(60, 4, 2, ${params.shadowIntensity})`;
          ctx.shadowBlur = 18;
          ctx.shadowOffsetX = 14 + agent.depth * 18;
          ctx.shadowOffsetY = 16 + agent.depth * 20;
        }
        ctx.drawImage(img, -fw * 0.5, -fh * 0.5, fw, fh);
        ctx.restore();
      }

      rafId = requestAnimationFrame(loop);
    };
    loop();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('resize', onResize);
    };
  }, [useFallback2D, onReady]);

  if (useFallback2D) {
    return (
      <canvas
        ref={fallbackCanvasRef}
        className="fixed inset-0 h-full w-full pointer-events-none z-20"
        aria-label="Interactive swimming butterfly koi artwork"
      />
    );
  }

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 h-full w-full pointer-events-none z-20"
      aria-label="Interactive WebGL butterfly koi installation"
    />
  );
};
