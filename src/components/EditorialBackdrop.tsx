import React from 'react';

interface EditorialBackdropProps {
  presentationMode: boolean;
  webglLettersActive?: boolean;
}

/**
 * Static visual reconstruction of the Claude Design "GENTLE CHAOS" desktop and
 * mobile editorial references. Pure vermilion ground (#B80D09), monumental
 * two-line Bodoni Moda ivory serif typography (#f2ecdf), vertical Japanese
 * micro-type ("生きている芸術"), and minimal registration crosshairs.
 */
const SparkleIcon: React.FC<{
  size: number;
  className?: string;
  style?: React.CSSProperties;
}> = ({ size, className = '', style }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={`absolute pointer-events-none sparkle-glint ${className}`}
    style={style}
  >
    <path
      d="M12 0C12.35 7.4 16.6 11.65 24 12C16.6 12.35 12.35 16.6 12 24C11.65 16.6 7.4 12.35 0 12C7.4 11.65 11.65 7.4 12 0Z"
      fill="#fffdf8"
    />
  </svg>
);

const DESKTOP_SPARKLES: Array<{
  left?: string;
  right?: string;
  top?: string;
  bottom?: string;
  size: number;
  opacity: number;
  delay: string;
}> = [
  { left: '9.5%', top: '12.5%', size: 12, opacity: 0.85, delay: '0s' },
  { right: '11.5%', top: '19.5%', size: 14, opacity: 0.9, delay: '1.1s' },
  { left: '3.2%', top: '48.5%', size: 10, opacity: 0.78, delay: '2.2s' },
  { right: '3.0%', top: '46.0%', size: 11, opacity: 0.82, delay: '0.6s' },
  { left: '49.2%', top: '45.2%', size: 9, opacity: 0.72, delay: '1.8s' },
  { left: '19.5%', bottom: '18.5%', size: 13, opacity: 0.86, delay: '2.7s' },
  { left: '43.5%', bottom: '14.0%', size: 9, opacity: 0.74, delay: '0.4s' },
  { right: '16.5%', bottom: '17.0%', size: 11, opacity: 0.8, delay: '1.5s' },
];

const MOBILE_SPARKLES: Array<{
  left?: string;
  right?: string;
  top?: string;
  bottom?: string;
  size: number;
  opacity: number;
  delay: string;
}> = [
  { left: '46%', top: '8.6%', size: 13, opacity: 0.9, delay: '0s' },
  { right: '11%', top: '11.2%', size: 9, opacity: 0.75, delay: '1.4s' },
  { left: '8.2%', top: '43.2%', size: 11, opacity: 0.82, delay: '0.7s' },
  { right: '9.5%', top: '43.8%', size: 8, opacity: 0.72, delay: '2.1s' },
  { right: '14%', top: '78.5%', size: 10, opacity: 0.8, delay: '1.1s' },
  { left: '50%', bottom: '8.8%', size: 12, opacity: 0.88, delay: '2.6s' },
];

export const EditorialBackdrop: React.FC<EditorialBackdropProps> = ({
  webglLettersActive = false,
}) => {
  const headlineVisibilityClass = webglLettersActive ? 'opacity-0' : 'opacity-100';
  return (
    <div
      className="fixed inset-0 z-10 overflow-hidden select-none pointer-events-none vermilion-canvas"
      aria-hidden="true"
    >
      {/* DESKTOP EDITORIAL COMPOSITION (>= 768px) */}
      <div className="hidden md:block relative w-full h-full">
        {/* Top Row: GENTLE */}
        <div
          className={`absolute left-[4.4%] right-[4.4%] ${headlineVisibilityClass}`}
          style={{ top: '10.6%', height: '34.2%' }}
        >
          <svg
            viewBox="0 0 1320 290"
            className="w-full h-full overflow-visible"
            preserveAspectRatio="none"
          >
            <text
              x="0"
              y="274"
              textLength="1316"
              lengthAdjust="spacingAndGlyphs"
              fill="#f2ecdf"
              style={{
                fontFamily: '"Noto Serif Display", "Bodoni Moda", Georgia, serif',
                fontSize: '365px',
                fontWeight: 632,
                fontStretch: '80%',
                fontVariationSettings: '"wght" 632, "wdth" 80',
              }}
            >
              GENTLE
            </text>
          </svg>
        </div>

        {/* Bottom Row: CHAOS */}
        <div
          className={`absolute left-[4.4%] right-[4.4%] ${headlineVisibilityClass}`}
          style={{ top: '47.4%', height: '40.2%' }}
        >
          <svg
            viewBox="0 0 1320 290"
            className="w-full h-full overflow-visible"
            preserveAspectRatio="none"
          >
            <text
              x="0"
              y="274"
              textLength="1316"
              lengthAdjust="spacingAndGlyphs"
              fill="#f2ecdf"
              style={{
                fontFamily: '"Noto Serif Display", "Bodoni Moda", Georgia, serif',
                fontSize: '365px',
                fontWeight: 632,
                fontStretch: '80%',
                fontVariationSettings: '"wght" 632, "wdth" 80',
              }}
            >
              CHAOS
            </text>
          </svg>
        </div>

        {/* Vertical Japanese annotation nested cleanly inside the O of CHAOS */}
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2 text-[#f2ecdf]/95"
          style={{ left: '71.2%', top: '67.6%' }}
        >
          <span className="font-jp writing-vertical-rl text-[12px] tracking-[0.36em] font-medium">
            生きている芸術
          </span>
        </div>

        {/* Delicate white sparkle accents across the vermilion background */}
        {DESKTOP_SPARKLES.map((sp, idx) => (
          <SparkleIcon
            key={idx}
            size={sp.size}
            className="-translate-x-1/2 -translate-y-1/2"
            style={{
              left: sp.left,
              right: sp.right,
              top: sp.top,
              bottom: sp.bottom,
              opacity: sp.opacity,
              animationDelay: sp.delay,
            }}
          />
        ))}
      </div>

      {/* MOBILE EDITORIAL COMPOSITION (< 768px) */}
      <div className="block md:hidden relative w-full h-full">
        {/* Upper subtitle beneath ŞEYMA BAŞYİĞİT */}
        <div
          className="absolute text-[11px] leading-none tracking-[0.025em] uppercase text-[#f2ecdf]/96 font-medium"
          style={{ left: '7.2%', top: '6.4%' }}
        >
          THE BEAUTY OF THE UNPREDICTABLE
        </div>

        {/* Tall Condensed Upper Row: GENTLE */}
        <div
          className={`absolute left-[7.0%] right-[7.0%] ${headlineVisibilityClass}`}
          style={{ top: '12.6%', height: '29.8%' }}
        >
          <svg
            viewBox="0 0 600 400"
            className="w-full h-full overflow-visible"
            preserveAspectRatio="none"
          >
            <text
              x="0"
              y="376"
              textLength="598"
              lengthAdjust="spacingAndGlyphs"
              fill="#f2ecdf"
              style={{
                fontFamily: '"Noto Serif Display", "Bodoni Moda", Georgia, serif',
                fontSize: '495px',
                fontWeight: 632,
                fontStretch: '80%',
                fontVariationSettings: '"wght" 632, "wdth" 80',
              }}
            >
              GENTLE
            </text>
          </svg>
        </div>

        {/* Tall Condensed Lower Row: CHAOS */}
        <div
          className={`absolute left-[7.0%] right-[7.0%] ${headlineVisibilityClass}`}
          style={{ top: '45.4%', height: '29.8%' }}
        >
          <svg
            viewBox="0 0 600 400"
            className="w-full h-full overflow-visible"
            preserveAspectRatio="none"
          >
            <text
              x="0"
              y="376"
              textLength="598"
              lengthAdjust="spacingAndGlyphs"
              fill="#f2ecdf"
              style={{
                fontFamily: '"Noto Serif Display", "Bodoni Moda", Georgia, serif',
                fontSize: '495px',
                fontWeight: 632,
                fontStretch: '80%',
                fontVariationSettings: '"wght" 632, "wdth" 80',
              }}
            >
              CHAOS
            </text>
          </svg>
        </div>

        {/* Below-headline editorial copy: vertical Japanese + Poetry in motion. + poetic note */}
        <div
          className="absolute flex items-start gap-3.5 text-[#f2ecdf]/96"
          style={{ left: '7.2%', top: '76.2%' }}
        >
          <span className="font-jp writing-vertical-rl text-[11px] tracking-[0.26em] leading-none pt-1 font-medium">
            生きている芸術
          </span>
          <div>
            <div className="font-editorial italic font-medium text-[22px] sm:text-[24px] leading-[1.12] tracking-[-0.01em] text-[#f2ecdf]">
              Poetry in motion.
            </div>
            <div className="mt-2.5 text-[11.5px] leading-[1.45] tracking-[0.01em] font-medium text-[#f2ecdf]/96">
              <div>No choreography.</div>
              <div>No repetition.</div>
              <div>Just the quiet beauty</div>
              <div>of the unpredictable.</div>
            </div>
          </div>
        </div>

        {/* Delicate white sparkle accents across the mobile vermilion background */}
        {MOBILE_SPARKLES.map((sp, idx) => (
          <SparkleIcon
            key={idx}
            size={sp.size}
            className="-translate-x-1/2 -translate-y-1/2"
            style={{
              left: sp.left,
              right: sp.right,
              top: sp.top,
              bottom: sp.bottom,
              opacity: sp.opacity,
              animationDelay: sp.delay,
            }}
          />
        ))}
      </div>
    </div>
  );
};
