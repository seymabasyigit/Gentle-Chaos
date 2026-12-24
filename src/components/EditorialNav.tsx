import React from 'react';
import { X } from 'lucide-react';
import { KOI_DEFINITIONS } from '../data/koiPresets';
import type { KoiId } from '../types/koi';

export type EditorialSection = 'artist' | 'contact' | null;

interface EditorialNavProps {
  activeSection: EditorialSection;
  onSelectSection: (section: EditorialSection) => void;
  focusedKoiId: KoiId | null;
  onHoverKoi: (id: KoiId | null) => void;
  onInspectKoi: (id: KoiId) => void;
  controlsOpen: boolean;
  onToggleControls: () => void;
  presentationMode: boolean;
  onExitPresentation: () => void;
}

const REFERENCE_INDEX_ITEMS: Array<{
  num: string;
  jp: string;
  label: string;
  koiId: KoiId;
}> = [
  { num: '1', jp: '紅白', label: 'Kohaku', koiId: 'kohaku' },
  { num: '2', jp: '白金', label: 'Platinum', koiId: 'platinum' },
  { num: '3', jp: '黄写り', label: 'Ki utsuri', koiId: 'orangeUtsuri' },
];

export const EditorialNav: React.FC<EditorialNavProps> = ({
  activeSection,
  onSelectSection,
  focusedKoiId,
  onHoverKoi,
  onInspectKoi,
  controlsOpen,
  onToggleControls,
  presentationMode,
  onExitPresentation,
}) => {
  if (presentationMode) {
    return (
      <div
        data-ui-interactive="true"
        className="fixed bottom-5 right-6 z-40 opacity-25 hover:opacity-100 transition-opacity duration-200"
      >
        <button
          type="button"
          onClick={onExitPresentation}
          className="px-3 py-1.5 text-[11px] tracking-[0.14em] uppercase text-[#f2ecdf] bg-[#160706]/82 border border-[#f2ecdf]/20 hover:border-[#f2ecdf]/55 transition-colors whitespace-nowrap cursor-pointer"
        >
          Exit Presentation
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Minimal Top Navigation: ŞEYMA BAŞYİĞİT (left), THE BEAUTY OF THE UNPREDICTABLE (desktop center), CONTACT (right) */}
      <header
        data-ui-interactive="true"
        className="fixed top-0 left-0 right-0 z-30 flex items-center justify-between px-[7.2%] pt-[3.4vh] md:px-[4.4%] md:pt-[3.8vh] pointer-events-none"
      >
        <button
          type="button"
          onClick={() => onSelectSection(activeSection === 'artist' ? null : 'artist')}
          className={`pointer-events-auto text-[12px] md:text-[12.5px] font-medium tracking-[0.03em] uppercase transition-opacity whitespace-nowrap cursor-pointer ${
            activeSection === 'artist'
              ? 'text-[#f2ecdf] underline underline-offset-4'
              : 'text-[#f2ecdf]/95 hover:text-[#f2ecdf] hover:underline underline-offset-4'
          }`}
        >
          ŞEYMA BAŞYİĞİT
        </button>

        <div className="hidden md:block absolute left-1/2 -translate-x-1/2 text-[11px] font-medium tracking-[0.025em] uppercase text-[#f2ecdf]/96 whitespace-nowrap select-none">
          THE BEAUTY OF THE UNPREDICTABLE
        </div>

        <button
          type="button"
          onClick={() => onSelectSection(activeSection === 'contact' ? null : 'contact')}
          className={`pointer-events-auto text-[12px] md:text-[12.5px] font-medium tracking-[0.03em] uppercase transition-opacity whitespace-nowrap cursor-pointer ${
            activeSection === 'contact'
              ? 'text-[#f2ecdf] underline underline-offset-4'
              : 'text-[#f2ecdf]/95 hover:text-[#f2ecdf] hover:underline underline-offset-4'
          }`}
        >
          CONTACT
        </button>
      </header>

      {/* Bottom Editorial Micro-Typography Bar — Desktop */}
      <footer
        data-ui-interactive="true"
        className={`hidden md:block fixed bottom-0 left-0 right-0 z-30 h-[9.5vh] pointer-events-none transition-opacity duration-200 ${
          controlsOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {/* Bottom-left: Poetry in motion. (italic Bodoni Moda) */}
        <div
          className="absolute bottom-[3.2vh] font-editorial italic font-medium text-[20px] lg:text-[23px] leading-[1.06] tracking-[-0.01em] text-[#f2ecdf]"
          style={{ left: '4.4%' }}
        >
          <div>Poetry in</div>
          <div>motion.</div>
        </div>

        {/* Lower-left-center: FIVE SOULS. INFINITE PATHS. */}
        <div
          className="absolute bottom-[3.6vh] text-[10.5px] font-medium leading-[1.42] tracking-[0.025em] uppercase text-[#f2ecdf]/96"
          style={{ left: '31.4%' }}
        >
          <div>FIVE SOULS.</div>
          <div>INFINITE PATHS.</div>
        </div>

        {/* Center: Explore ──── */}
        <div className="absolute bottom-[3.9vh] left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            onClick={onToggleControls}
            className="group flex items-center gap-3 text-[12px] font-medium tracking-[0.015em] text-[#f2ecdf]/95 hover:text-[#f2ecdf] transition-colors cursor-pointer py-1"
            aria-expanded={controlsOpen}
          >
            <span>Explore</span>
            <span
              className="block h-px w-8 bg-[#f2ecdf]/75 group-hover:w-11 group-hover:bg-[#f2ecdf] transition-all duration-200"
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Lower-right-center: No choreography. No repetition. Just the quiet beauty of the unpredictable. */}
        <div
          className="absolute bottom-[3.4vh] text-[10.5px] font-medium leading-[1.42] tracking-[0.01em] text-[#f2ecdf]/96"
          style={{ left: '60.0%' }}
        >
          <div>No choreography. No repetition.</div>
          <div>Just the quiet beauty</div>
          <div>of the unpredictable.</div>
        </div>

        {/* Bottom-right: Stacked Specimen Index matching reference */}
        <div
          className="absolute bottom-[3.5vh] flex flex-col items-start gap-[2px] text-[10.5px] font-medium leading-[1.35] tracking-[0.015em] text-[#f2ecdf]/95 pointer-events-auto"
          style={{ right: '4.4%' }}
        >
          {REFERENCE_INDEX_ITEMS.map((item) => {
            const isFocused = focusedKoiId === item.koiId;
            return (
              <button
                key={item.num}
                type="button"
                onMouseEnter={() => onHoverKoi(item.koiId)}
                onMouseLeave={() => onHoverKoi(null)}
                onClick={() => onInspectKoi(item.koiId)}
                className={`text-left transition-opacity whitespace-nowrap cursor-pointer ${
                  isFocused
                    ? 'text-[#f2ecdf] underline underline-offset-4'
                    : 'text-[#f2ecdf]/92 hover:text-[#f2ecdf]'
                }`}
              >
                <span className="tabular-nums mr-1">{item.num}</span>
                <span className="font-jp mr-1">{item.jp}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </footer>

      {/* Bottom Editorial Bar — Mobile (< 768px) */}
      <footer
        data-ui-interactive="true"
        className={`flex md:hidden fixed bottom-0 left-0 right-0 z-30 items-center justify-between px-[7.2%] pb-[3.2vh] pointer-events-none transition-opacity duration-200 ${
          controlsOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div className="text-[10.5px] font-medium leading-none tracking-[0.025em] uppercase text-[#f2ecdf]/96 whitespace-nowrap">
          FIVE SOULS.
        </div>

        <button
          type="button"
          onClick={onToggleControls}
          className="pointer-events-auto group flex items-center gap-2.5 text-[12px] font-medium tracking-[0.015em] text-[#f2ecdf]/95 hover:text-[#f2ecdf] transition-colors cursor-pointer py-0.5"
          aria-expanded={controlsOpen}
        >
          <span>Explore</span>
          <span
            className="block h-px w-6 bg-[#f2ecdf]/75 group-hover:w-8 transition-all duration-200"
            aria-hidden="true"
          />
        </button>

        <div className="text-[10.5px] font-medium leading-none tracking-[0.025em] uppercase text-[#f2ecdf]/96 text-right whitespace-nowrap">
          INFINITE PATHS.
        </div>
      </footer>

      {/* Quiet Curatorial Editorial Sheet for Top Navigation */}
      {activeSection && (
        <div
          data-ui-interactive="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-5 md:p-10 bg-[#180403]/55"
          onClick={() => onSelectSection(null)}
          role="dialog"
          aria-modal="true"
          aria-label={activeSection === 'artist' ? 'About Gentle Chaos' : 'Contact'}
        >
          <div
            className="w-full max-w-2xl max-h-[82vh] overflow-y-auto koi-scroll bg-[#160605]/95 textured-ink-panel border border-[#f2ecdf]/18 text-[#f2ecdf] p-7 md:p-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-6 pb-5 border-b border-[#f2ecdf]/14">
              <div>
                <p className="text-[11px] tracking-[0.18em] uppercase text-[#f2ecdf]/55 mb-1.5">
                  Gentle Chaos · 生きている芸術
                </p>
                <h2 className="font-editorial text-3xl md:text-4xl font-normal tracking-tight text-[#f2ecdf]">
                  {activeSection === 'artist' ? 'Şeyma Başyiğit' : 'Contact'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSelectSection(null)}
                aria-label="Close panel"
                className="p-2 text-[#f2ecdf]/70 hover:text-[#f2ecdf] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeSection === 'artist' && (
              <div className="pt-6 space-y-5">
                <p className="text-[14px] leading-relaxed text-[#f2ecdf]/82">
                  Poetry in motion. Five souls, infinite paths—no choreography, no repetition, just
                  the quiet beauty of the unpredictable. Five butterfly koi inhabit monumental
                  editorial typography through independent non-repeating swimming trajectories and
                  real-time GLSL body and fin deformation.
                </p>

                <div className="divide-y divide-[#f2ecdf]/12">
                  {KOI_DEFINITIONS.map((koi) => (
                    <div
                      key={koi.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-baseline gap-2.5">
                          <span className="text-[11px] tabular-nums text-[#f2ecdf]/50">
                            0{koi.index}
                          </span>
                          <span className="font-editorial text-lg text-[#f2ecdf]">
                            {koi.name}
                          </span>
                          <span className="font-jp text-xs text-[#f2ecdf]/65">
                            {koi.japaneseName}
                          </span>
                          <span className="text-[11px] tabular-nums text-[#f2ecdf]/50">
                            · Scale {koi.defaults.baseScale.toFixed(2)}
                          </span>
                        </div>
                        <p className="text-[12.5px] leading-relaxed text-[#f2ecdf]/70 max-w-lg">
                          {koi.personalityNote}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSection(null);
                          onInspectKoi(koi.id);
                        }}
                        className="self-start sm:self-center px-3.5 py-1.5 text-[11px] tracking-[0.06em] text-[#f2ecdf] border border-[#f2ecdf]/28 hover:border-[#f2ecdf] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Tune Motion
                      </button>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#f2ecdf]/14 flex flex-wrap gap-x-5 gap-y-1.5 text-[11.5px] text-[#f2ecdf]/60">
                  <span>Click or tap water to disturb the surface</span>
                  <span>·</span>
                  <span>C for controls</span>
                  <span>·</span>
                  <span>P for presentation mode</span>
                  <span>·</span>
                  <span>Space to pause</span>
                </div>
              </div>
            )}

            {activeSection === 'contact' && (
              <div className="pt-6 space-y-5 text-[14px] leading-relaxed text-[#f2ecdf]/82">
                <p>
                  For interactive digital installations, creative direction, exhibitions, and
                  editorial commissions:
                </p>
                <div className="space-y-2 text-[13.5px]">
                  <p className="text-[#f2ecdf]">nseyma.basyigit@gmail.com</p>
                  <p className="text-[#f2ecdf]/65">Şeyma Başyiğit · Creative Direction &amp; Digital Art</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
