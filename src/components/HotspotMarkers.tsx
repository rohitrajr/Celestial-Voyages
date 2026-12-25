import { X } from 'lucide-react';
import type { ProjectedHotspot } from '../three/solarSystemScene';

interface HotspotMarkersProps {
  hotspots: ProjectedHotspot[];
  activeHotspotId: string | null;
  onSelectHotspot: (id: string | null) => void;
}

export function HotspotMarkers({
  hotspots,
  activeHotspotId,
  onSelectHotspot,
}: HotspotMarkersProps) {
  if (hotspots.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 hidden md:block" aria-live="polite">
      {hotspots.map((hs) => {
        if (!hs.visible) return null;
        const isActive = activeHotspotId === hs.id;

        return (
          <div
            key={hs.id}
            style={{
              transform: `translate(${Math.round(hs.x)}px, ${Math.round(hs.y)}px)`,
            }}
            className="pointer-events-auto absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2"
          >
            <button
              type="button"
              onClick={() => onSelectHotspot(isActive ? null : hs.id)}
              aria-expanded={isActive}
              className="group flex items-center gap-2 rounded-full border border-white/28 bg-[#07090F]/82 px-2.5 py-1 text-[11px] font-medium text-[#F2F4F8] transition-colors hover:border-[#D4A85F] hover:text-[#F6E4C2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4A85F] cursor-pointer whitespace-nowrap"
            >
              <span
                className={`inline-block h-2 w-2 rounded-full border ${
                  isActive
                    ? 'border-[#F7E7C6] bg-[#D4A85F]'
                    : 'border-[#D4A85F] bg-[#D4A85F]/40 group-hover:bg-[#D4A85F]'
                }`}
                aria-hidden="true"
              />
              <span>{hs.label}</span>
            </button>

            {isActive && (
              <div className="glass-panel mt-2 w-64 rounded-lg p-3.5 text-left animate-subtle-rise">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-xs font-medium text-[#F2F4F8]">{hs.label}</h4>
                  <button
                    type="button"
                    onClick={() => onSelectHotspot(null)}
                    aria-label={`Close ${hs.label}`}
                    className="text-[#8E98A8] hover:text-white cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#B6BECD]">
                  {hs.summary}
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
