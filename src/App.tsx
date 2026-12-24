import { useCallback, useEffect, useState } from 'react';
import { EditorialBackdrop } from './components/EditorialBackdrop';
import { EditorialNav, type EditorialSection } from './components/EditorialNav';
import { KoiCanvas } from './components/KoiCanvas';
import { MotionControlPanel, type ControlTab } from './components/MotionControlPanel';
import {
  createDefaultKoiParamsMap,
  DEFAULT_GLOBAL_PARAMS,
} from './data/koiPresets';
import type {
  GlobalMotionParams,
  KoiId,
  KoiMotionParams,
} from './types/koi';

export default function App() {
  const [globalParams, setGlobalParams] = useState<GlobalMotionParams>({
    ...DEFAULT_GLOBAL_PARAMS,
  });
  const [koiParams, setKoiParams] = useState<Record<KoiId, KoiMotionParams>>(() =>
    createDefaultKoiParamsMap()
  );
  const [controlsOpen, setControlsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ControlTab>('global');
  const [activeSection, setActiveSection] = useState<EditorialSection>(null);
  const [focusedKoiId, setFocusedKoiId] = useState<KoiId | null>(null);
  const [presentationMode, setPresentationMode] = useState(false);
  const [webglLettersActive, setWebglLettersActive] = useState(false);
  const [assetError, setAssetError] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  // Sync reduced-motion preference dynamically
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const handleGlobalChange = useCallback((patch: Partial<GlobalMotionParams>) => {
    setGlobalParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleKoiChange = useCallback((id: KoiId, patch: Partial<KoiMotionParams>) => {
    setKoiParams((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  }, []);

  const handleRegenerateSeed = useCallback(() => {
    const nextSeed = Math.floor(100000 + Math.random() * 899999);
    setGlobalParams((prev) => ({ ...prev, seed: nextSeed }));
  }, []);

  const handleResetDefaults = useCallback(() => {
    setGlobalParams({ ...DEFAULT_GLOBAL_PARAMS });
    setKoiParams(createDefaultKoiParamsMap());
  }, []);

  const handleInspectKoi = useCallback((id: KoiId) => {
    setActiveTab(id);
    setControlsOpen(true);
    setFocusedKoiId(id);
  }, []);

  const handleReady = useCallback(() => {
    setAssetError(null);
  }, []);

  const handleAssetError = useCallback((msg: string) => {
    setAssetError(msg);
  }, []);

  // Keyboard shortcuts for curatorial viewing and creative tuning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'Escape') {
        if (activeSection) setActiveSection(null);
        else if (presentationMode) setPresentationMode(false);
        else if (controlsOpen) setControlsOpen(false);
      } else if (e.key === ' ') {
        e.preventDefault();
        setGlobalParams((prev) => ({ ...prev, paused: !prev.paused }));
      } else if (e.key === 'c' || e.key === 'C' || e.key === 'h' || e.key === 'H') {
        if (!presentationMode) {
          setControlsOpen((prev) => !prev);
        }
      } else if (e.key === 'p' || e.key === 'P') {
        setPresentationMode((prev) => {
          const next = !prev;
          if (next) {
            setControlsOpen(false);
            setActiveSection(null);
          }
          return next;
        });
      } else if (e.key === 'r' || e.key === 'R') {
        handleRegenerateSeed();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSection, controlsOpen, presentationMode, handleRegenerateSeed]);

  const effectiveFocusedKoi: KoiId | null =
    focusedKoiId ?? (controlsOpen && activeTab !== 'global' ? activeTab : null);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#B80D09]">
      {/* Layer 1: Static GENTLE CHAOS Editorial Backdrop */}
      <EditorialBackdrop
        presentationMode={presentationMode}
        webglLettersActive={webglLettersActive}
      />

      {/* Layer 2: Real-Time Three.js WebGL Living Koi, Interleaved Letters & Ripples */}
      <KoiCanvas
        globalParams={globalParams}
        koiParams={koiParams}
        focusedKoiId={effectiveFocusedKoi}
        reducedMotion={reducedMotion}
        onReady={handleReady}
        onAssetError={handleAssetError}
        onWebglLettersChange={setWebglLettersActive}
      />

      {/* Layer 3: Minimal Editorial Navigation & Bottom Index */}
      <EditorialNav
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        focusedKoiId={effectiveFocusedKoi}
        onHoverKoi={setFocusedKoiId}
        onInspectKoi={handleInspectKoi}
        controlsOpen={controlsOpen}
        onToggleControls={() => setControlsOpen((v) => !v)}
        presentationMode={presentationMode}
        onExitPresentation={() => setPresentationMode(false)}
      />

      {/* Layer 4: Discreet Collapsible Creative Motion Control Panel */}
      {!presentationMode && (
        <MotionControlPanel
          open={controlsOpen}
          onClose={() => {
            setControlsOpen(false);
            setFocusedKoiId(null);
          }}
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            setFocusedKoiId(tab === 'global' ? null : tab);
          }}
          globalParams={globalParams}
          onChangeGlobal={handleGlobalChange}
          koiParams={koiParams}
          onChangeKoi={handleKoiChange}
          onRegenerateSeed={handleRegenerateSeed}
          onResetDefaults={handleResetDefaults}
          onEnterPresentation={() => {
            setControlsOpen(false);
            setActiveSection(null);
            setFocusedKoiId(null);
            setPresentationMode(true);
          }}
        />
      )}

      {/* Layer 5: Global Tactile Fine-Art Paper & Print Grain Overlay */}
      <div
        className="fixed inset-0 z-50 pointer-events-none select-none editorial-paper-grain"
        aria-hidden="true"
      />

      {/* Explicit asset error reporting (never silently substitutes placeholder graphics) */}
      {assetError && (
        <div
          data-ui-interactive="true"
          role="alert"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-3 bg-[#150605]/95 textured-ink-panel border border-[#f2ecdf]/30 text-[13px] text-[#f2ecdf]"
        >
          {assetError}
        </div>
      )}
    </main>
  );
}
