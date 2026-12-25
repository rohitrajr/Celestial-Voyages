import { DESTINATION_BY_ID, type DestinationId } from '../data/destinations';
import { MOON_BY_KEY, type MoonKey } from '../data/planetsExtended';
import { getOrbitalReference, getReferenceVista } from '../data/referenceMedia';
import type { HoverPayload } from '../three/solarSystemScene';

interface MagneticReticleProps {
  hover: HoverPayload | null;
  autoHoverEnabled: boolean;
}

export function MagneticReticle({ hover, autoHoverEnabled }: MagneticReticleProps) {
  if (!hover) return null;

  const isMoon = hover.isMoon && hover.id in MOON_BY_KEY;
  const moon = isMoon ? MOON_BY_KEY[hover.id as MoonKey] : null;
  const dest = !isMoon ? DESTINATION_BY_ID[hover.id as DestinationId] : null;
  const title = moon ? moon.name : dest?.name ?? '';
  const subtitle = moon ? `${moon.parentLabel} Moon · ${moon.classification}` : dest?.classification ?? '';
  const distText = moon ? moon.distanceFromParent : dest?.distanceFromSun ?? '';
  const accent = moon ? moon.accentHex : dest?.accentHex ?? '#D4A85F';
  const orbital = getOrbitalReference(hover.id);
  const vista = getReferenceVista(hover.id);
  const thumbSrc = orbital?.src ?? vista?.src ?? null;

  const r = Math.max(30, Math.min(110, hover.targetRadius));
  const svgSize = r * 2 + 28;
  const half = svgSize / 2;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - hover.lockProgress);

  const cardLeft = Math.min(window.innerWidth - 260, Math.max(16, hover.targetX + r + 18));
  const cardTop = Math.min(window.innerHeight - 140, Math.max(76, hover.targetY - 42));

  return (
    <div className="pointer-events-none fixed inset-0 z-40 hidden md:block" aria-live="polite">
      {/* Spacecraft Targeting Reticle + 1.5s Circular Dwell Progress */}
      <svg
        width={svgSize}
        height={svgSize}
        style={{
          transform: `translate(${Math.round(hover.targetX - half)}px, ${Math.round(hover.targetY - half)}px)`,
        }}
        className="absolute left-0 top-0"
        aria-hidden="true"
      >
        {/* Subtle outer guide circle */}
        <circle
          cx={half}
          cy={half}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1"
          strokeDasharray="4 6"
        />

        {/* Circular corner brackets */}
        <path
          d={`M ${half - r - 6} ${half - 10} L ${half - r - 6} ${half + 10} M ${half + r + 6} ${half - 10} L ${half + r + 6} ${half + 10}`}
          stroke="#D4A85F"
          strokeWidth="1.4"
          strokeLinecap="round"
        />

        {/* Progress arc filling over 1.5s hover dwell */}
        {autoHoverEnabled && hover.lockProgress > 0.01 && (
          <circle
            cx={half}
            cy={half}
            r={r}
            fill="none"
            stroke="#D4A85F"
            strokeWidth="2.2"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            transform={`rotate(-90 ${half} ${half})`}
          />
        )}
      </svg>

      {/* Minimal Floating Preview Card */}
      <div
        style={{ transform: `translate(${Math.round(cardLeft)}px, ${Math.round(cardTop)}px)` }}
        className="glass-panel absolute left-0 top-0 w-60 rounded-lg px-3.5 py-2.5"
      >
        <div className="flex items-center gap-3">
          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border border-white/15 bg-[#020306]" aria-hidden="true">
            {thumbSrc ? (
              <img
                src={thumbSrc}
                alt=""
                draggable={false}
                className="h-full w-full object-cover"
                style={{
                  transform: orbital ? `scale(${orbital.hasRings ? 1.15 : 1.78})` : 'scale(1.25)',
                  objectPosition: orbital ? orbital.objectPosition : '35% 42%',
                }}
              />
            ) : (
              <span
                className="block h-full w-full rounded-full"
                style={{
                  background: `radial-gradient(circle at 32% 32%, ${accent}, #0d121d 80%)`,
                }}
              />
            )}
            {(hover.id === 'saturn' || hover.id === 'uranus') && !thumbSrc && (
              <span
                className="pointer-events-none absolute left-1/2 top-1/2 h-3 w-12 -translate-x-1/2 -translate-y-1/2 -rotate-12 rounded-full border"
                style={{ borderColor: accent, opacity: 0.7 }}
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[10px] tracking-[0.06em] text-[#9AA3B2]">{subtitle}</p>
            <h3 className="font-display truncate text-2xl font-medium leading-tight text-[#F5F7FB]">
              {title}
            </h3>
            <p className="font-mono-data text-[11px] text-[#C8CFDC]">{distText}</p>
          </div>
        </div>
        <p className="mt-2 border-t border-white/10 pt-1.5 text-[11px] text-[#E6C68A]">
          {autoHoverEnabled && hover.lockProgress > 0.04
            ? `Locking entry · ${Math.round(hover.lockProgress * 100)}%`
            : 'Click to enter environment'}
        </p>
      </div>
    </div>
  );
}
