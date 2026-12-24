import React from 'react';
import {
  ChevronDown,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import { KOI_DEFINITIONS } from '../data/koiPresets';
import type {
  GlobalMotionParams,
  KoiId,
  KoiMotionParams,
} from '../types/koi';

export type ControlTab = 'global' | KoiId;

interface MotionControlPanelProps {
  open: boolean;
  onClose: () => void;
  activeTab: ControlTab;
  onSelectTab: (tab: ControlTab) => void;
  globalParams: GlobalMotionParams;
  onChangeGlobal: (patch: Partial<GlobalMotionParams>) => void;
  koiParams: Record<KoiId, KoiMotionParams>;
  onChangeKoi: (id: KoiId, patch: Partial<KoiMotionParams>) => void;
  onRegenerateSeed: () => void;
  onResetDefaults: () => void;
  onEnterPresentation: () => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (val: number) => string;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}) => {
  const display = format ? format(value) : value.toFixed(2);
  return (
    <label className="block space-y-1.5">
      <div className="flex items-center justify-between text-[11px] tracking-[0.02em]">
        <span className="text-[#f2ecdf]/75">{label}</span>
        <span className="tabular-nums text-[#f2ecdf] font-medium">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="koi-slider"
      />
    </label>
  );
};

export const MotionControlPanel: React.FC<MotionControlPanelProps> = ({
  open,
  onClose,
  activeTab,
  onSelectTab,
  globalParams,
  onChangeGlobal,
  koiParams,
  onChangeKoi,
  onRegenerateSeed,
  onResetDefaults,
  onEnterPresentation,
}) => {
  if (!open) return null;

  const selectedKoiDef =
    activeTab === 'global'
      ? null
      : KOI_DEFINITIONS.find((k) => k.id === activeTab) || null;
  const selectedKoiParams =
    activeTab === 'global' ? null : koiParams[activeTab];

  return (
    <aside
      data-ui-interactive="true"
      aria-label="Creative Motion Control Panel"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(940px,95vw)] bg-[#150605]/94 textured-ink-panel border border-[#f2ecdf]/18 text-[#f2ecdf] shadow-2xl"
    >
      {/* Top Bar: Tabs + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#f2ecdf]/14">
        <div
          className="flex items-center gap-1 overflow-x-auto koi-scroll max-w-full"
          role="tablist"
          aria-label="Motion parameter scope"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'global'}
            onClick={() => onSelectTab('global')}
            className={`px-2.5 py-1 text-[11.5px] tracking-[0.03em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'global'
                ? 'bg-[#f2ecdf] text-[#150605] font-medium'
                : 'text-[#f2ecdf]/75 hover:text-[#f2ecdf]'
            }`}
          >
            Global
          </button>

          {KOI_DEFINITIONS.map((koi) => {
            const isSelected = activeTab === koi.id;
            return (
              <button
                key={koi.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectTab(koi.id)}
                className={`px-2.5 py-1 text-[11.5px] tracking-[0.02em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-[#f2ecdf] text-[#150605] font-medium'
                    : 'text-[#f2ecdf]/72 hover:text-[#f2ecdf]'
                }`}
              >
                <span className="tabular-nums opacity-70 mr-1">{koi.index}</span>
                {koi.name}
              </button>
            );
          })}
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onChangeGlobal({ paused: !globalParams.paused })}
            title={globalParams.paused ? 'Resume animation (Space)' : 'Pause animation (Space)'}
            className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-[#f2ecdf]/90 border border-[#f2ecdf]/20 hover:border-[#f2ecdf]/60 transition-colors whitespace-nowrap cursor-pointer"
          >
            {globalParams.paused ? (
              <>
                <Play className="w-3 h-3" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="w-3 h-3" />
                <span>Pause</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onRegenerateSeed}
            title="Regenerate non-repeating motion seed (R)"
            className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-[#f2ecdf]/90 border border-[#f2ecdf]/20 hover:border-[#f2ecdf]/60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Shuffle className="w-3 h-3" />
            <span className="hidden sm:inline">New Seed</span>
          </button>

          <button
            type="button"
            onClick={onResetDefaults}
            title="Reset all motion parameters to defaults"
            className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-[#f2ecdf]/90 border border-[#f2ecdf]/20 hover:border-[#f2ecdf]/60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            type="button"
            onClick={onEnterPresentation}
            title="Hide UI completely for Presentation Mode (P)"
            className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-[#f2ecdf]/90 border border-[#f2ecdf]/20 hover:border-[#f2ecdf]/60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <EyeOff className="w-3 h-3" />
            <span className="hidden md:inline">Presentation</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Collapse motion control panel"
            title="Collapse panel (C)"
            className="p-1.5 text-[#f2ecdf]/70 hover:text-[#f2ecdf] transition-colors cursor-pointer"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="p-4 max-h-[38vh] overflow-y-auto koi-scroll">
        {activeTab === 'global' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#f2ecdf]/60">
              <span>Autonomous generative steering across all five butterfly koi</span>
              <span className="tabular-nums">Seed {globalParams.seed}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-4">
              <SliderRow
                label="Animation Speed"
                value={globalParams.overallSpeed}
                min={0.15}
                max={2.2}
                step={0.05}
                format={(v) => `${v.toFixed(2)}×`}
                onChange={(v) => onChangeGlobal({ overallSpeed: v })}
              />
              <SliderRow
                label="Motion Complexity"
                value={globalParams.motionComplexity}
                min={0.25}
                max={2.0}
                step={0.05}
                onChange={(v) => onChangeGlobal({ motionComplexity: v })}
              />
              <SliderRow
                label="Overlap Frequency"
                value={globalParams.overlapFrequency}
                min={0.0}
                max={1.5}
                step={0.05}
                onChange={(v) => onChangeGlobal({ overlapFrequency: v })}
              />
              <SliderRow
                label="Depth Variation"
                value={globalParams.depthVariation}
                min={0.1}
                max={1.6}
                step={0.05}
                onChange={(v) => onChangeGlobal({ depthVariation: v })}
              />
              <SliderRow
                label="Ripple Intensity"
                value={globalParams.rippleIntensity}
                min={0.0}
                max={2.0}
                step={0.05}
                onChange={(v) => onChangeGlobal({ rippleIntensity: v })}
              />
              <SliderRow
                label="Large Fish Peripheral"
                value={globalParams.largeFishPeripheralPref}
                min={0.0}
                max={1.25}
                step={0.05}
                onChange={(v) => onChangeGlobal({ largeFishPeripheralPref: v })}
              />
              <SliderRow
                label="Headline Avoidance"
                value={globalParams.headlineAvoidanceStrength}
                min={0.0}
                max={1.4}
                step={0.05}
                onChange={(v) => onChangeGlobal({ headlineAvoidanceStrength: v })}
              />
              <SliderRow
                label="Peripheral Zone Width"
                value={globalParams.peripheralZoneWidth}
                min={0.2}
                max={0.6}
                step={0.02}
                onChange={(v) => onChangeGlobal({ peripheralZoneWidth: v })}
              />
              <SliderRow
                label="Center Crossing Prob."
                value={globalParams.centerCrossingProbability}
                min={0.0}
                max={0.5}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChangeGlobal({ centerCrossingProbability: v })}
              />
              <SliderRow
                label="Edge Re-Entry Margin"
                value={globalParams.edgeReentryBehavior}
                min={0.15}
                max={1.15}
                step={0.05}
                onChange={(v) => onChangeGlobal({ edgeReentryBehavior: v })}
              />
            </div>
          </div>
        ) : (
          selectedKoiDef &&
          selectedKoiParams && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-editorial text-lg text-[#f2ecdf]">
                    {selectedKoiDef.name}
                  </span>
                  <span className="font-jp text-[11.5px] text-[#f2ecdf]/65">
                    {selectedKoiDef.japaneseName}
                  </span>
                  <span className="text-[11px] text-[#f2ecdf]/55 hidden md:inline">
                    · {selectedKoiDef.personalityNote}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onChangeKoi(selectedKoiDef.id, { ...selectedKoiDef.defaults })
                  }
                  className="text-[11px] text-[#f2ecdf]/65 hover:text-[#f2ecdf] underline underline-offset-4 cursor-pointer"
                >
                  Reset {selectedKoiDef.name}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-3.5">
                <SliderRow
                  label="Base Scale"
                  value={selectedKoiParams.baseScale}
                  min={0.35}
                  max={1.85}
                  step={0.05}
                  format={(v) => v.toFixed(2)}
                  onChange={(v) => onChangeKoi(selectedKoiDef.id, { baseScale: v })}
                />
                <SliderRow
                  label="Min Swimming Speed"
                  value={selectedKoiParams.minSpeed}
                  min={15}
                  max={160}
                  step={2}
                  format={(v) => `${Math.round(v)} px/s`}
                  onChange={(v) =>
                    onChangeKoi(selectedKoiDef.id, {
                      minSpeed: v,
                      maxSpeed: Math.max(v + 12, selectedKoiParams.maxSpeed),
                    })
                  }
                />
                <SliderRow
                  label="Max Swimming Speed"
                  value={selectedKoiParams.maxSpeed}
                  min={40}
                  max={260}
                  step={2}
                  format={(v) => `${Math.round(v)} px/s`}
                  onChange={(v) =>
                    onChangeKoi(selectedKoiDef.id, {
                      maxSpeed: v,
                      minSpeed: Math.min(selectedKoiParams.minSpeed, v - 12),
                    })
                  }
                />
                <SliderRow
                  label="Turning Radius"
                  value={selectedKoiParams.turningRadius}
                  min={80}
                  max={480}
                  step={5}
                  format={(v) => `${Math.round(v)} px`}
                  onChange={(v) => onChangeKoi(selectedKoiDef.id, { turningRadius: v })}
                />
                <SliderRow
                  label="Steering Inertia"
                  value={selectedKoiParams.steeringInertia}
                  min={0.2}
                  max={0.96}
                  step={0.02}
                  onChange={(v) => onChangeKoi(selectedKoiDef.id, { steeringInertia: v })}
                />
                <SliderRow
                  label="Wandering Intensity"
                  value={selectedKoiParams.wanderingIntensity}
                  min={0.15}
                  max={1.8}
                  step={0.05}
                  onChange={(v) =>
                    onChangeKoi(selectedKoiDef.id, { wanderingIntensity: v })
                  }
                />
                <SliderRow
                  label="Body Deformation"
                  value={selectedKoiParams.bodyDeformationAmplitude}
                  min={0.2}
                  max={1.8}
                  step={0.05}
                  onChange={(v) =>
                    onChangeKoi(selectedKoiDef.id, { bodyDeformationAmplitude: v })
                  }
                />
                <SliderRow
                  label="Tail Frequency"
                  value={selectedKoiParams.tailOscillationFrequency}
                  min={0.35}
                  max={2.4}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)} Hz`}
                  onChange={(v) =>
                    onChangeKoi(selectedKoiDef.id, { tailOscillationFrequency: v })
                  }
                />
                <SliderRow
                  label="Fin Amplitude"
                  value={selectedKoiParams.finMovementAmplitude}
                  min={0.1}
                  max={1.8}
                  step={0.05}
                  onChange={(v) =>
                    onChangeKoi(selectedKoiDef.id, { finMovementAmplitude: v })
                  }
                />
                <SliderRow
                  label="Cursor Attraction"
                  value={selectedKoiParams.cursorAttraction}
                  min={0.0}
                  max={1.2}
                  step={0.04}
                  onChange={(v) =>
                    onChangeKoi(selectedKoiDef.id, { cursorAttraction: v })
                  }
                />
                <SliderRow
                  label="Depth Variation"
                  value={selectedKoiParams.depthVariation}
                  min={0.1}
                  max={1.4}
                  step={0.05}
                  onChange={(v) => onChangeKoi(selectedKoiDef.id, { depthVariation: v })}
                />
                <SliderRow
                  label="Shadow Intensity"
                  value={selectedKoiParams.shadowIntensity}
                  min={0.0}
                  max={0.85}
                  step={0.02}
                  onChange={(v) => onChangeKoi(selectedKoiDef.id, { shadowIntensity: v })}
                />
              </div>
            </div>
          )
        )}
      </div>
    </aside>
  );
};
