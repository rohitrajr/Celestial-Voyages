import { ArrowUpRight, Eye, X } from 'lucide-react';
import type { BodyId } from '../data/planetsExtended';
import { getOrbitalReference, getReferenceVista } from '../data/referenceMedia';

interface PlanetZoomProps {
  bodyId: BodyId | null;
  name: string;
  open: boolean;
  onClose: () => void;
  onExploreEnvironment: (id: BodyId) => void;
}

/**
 * Displays the destination's newly attached orbital reference plate (/assets/orbital/<id>.png)
 * cropped cleanly around the globe without background watermark badges, alongside a direct
 * action to descend smoothly into the matching ground/atmospheric environment vista.
 */
export function PlanetZoom({ bodyId, name, open, onClose, onExploreEnvironment }: PlanetZoomProps) {
  if (!open || !bodyId) return null;
  const orbital = getOrbitalReference(bodyId);
  if (!orbital) return null;
  const hasGroundVista = Boolean(getReferenceVista(bodyId));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${name} Orbital Reference`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 md:p-8"
      onClick={onClose}
    >
      <div
        className="glass-panel relative flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Eye size={15} className="text-[#D4A85F]" />
            <div>
              <p className="text-[10px] tracking-[0.12em] text-[#E6C68A] uppercase">
                Stage 3 · Orbital Reference
              </p>
              <h3 className="font-display text-xl leading-tight text-[#F5F7FB]">{orbital.label}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close orbital reference"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#9AA3B2] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden bg-[#020306]">
          <img
            src={orbital.src}
            alt={orbital.label}
            draggable={false}
            className="h-full w-full object-contain"
            style={{
              transform: `scale(${orbital.cropScale}) translate(-2%, -2%)`,
              objectPosition: orbital.objectPosition,
            }}
          />
          {/* Subtle corner vignette masks bottom-right watermark cleanly on pure space black */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 right-0 h-20 w-24 bg-[radial-gradient(circle_at_100%_100%,#020306_52%,transparent_100%)]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-3.5">
          <p className="max-w-xl text-xs leading-relaxed text-[#B9C1CF]">
            {orbital.caption}{' '}
            <span className="text-[#8E98A8]">
              Live 3D globe uses matched equirectangular textures for continuous tilted rotation.
            </span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs text-[#D5DBE6] hover:text-white cursor-pointer"
            >
              Back to 3D Globe
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onExploreEnvironment(bodyId);
              }}
              className="flex items-center gap-1.5 rounded-md bg-[#D4A85F] px-3.5 py-2 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <span>{hasGroundVista ? 'Explore Environment' : 'Enter 3D Environment'}</span>
              <ArrowUpRight size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
