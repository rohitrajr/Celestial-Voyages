import {
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Globe2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface PlanetControlsProps {
  mode: 'orbital' | 'environment';
  canEnter: boolean;
  onEnterPlanet?: () => void;
  onExploreEnvironment?: () => void;
  onReturnToOrbit?: () => void;
  onReturnToSolarSystem: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetCamera: () => void;
  onPrevPlanet: () => void;
  onNextPlanet: () => void;
}

/**
 * Reusable PlanetControls action cluster exposing consistent orbital and
 * environment controls across desktop and mobile viewports.
 */
export function PlanetControls({
  mode,
  canEnter,
  onEnterPlanet,
  onExploreEnvironment,
  onReturnToOrbit,
  onReturnToSolarSystem,
  onZoomIn,
  onZoomOut,
  onResetCamera,
  onPrevPlanet,
  onNextPlanet,
}: PlanetControlsProps) {
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="toolbar"
      aria-label="Planet Camera and Journey Controls"
    >
      {mode === 'environment' && onReturnToOrbit && (
        <button
          type="button"
          onClick={onReturnToOrbit}
          className="glass-panel flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs text-[#F2F4F8] hover:border-[#D4A85F]/60 cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft size={13} />
          <span>Return to Orbit</span>
        </button>
      )}
      <button
        type="button"
        onClick={onReturnToSolarSystem}
        className="glass-panel-subtle flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs text-[#C8CFDC] hover:text-white cursor-pointer whitespace-nowrap"
      >
        <Globe2 size={13} />
        <span>Return to Solar System</span>
      </button>
      <button
        type="button"
        onClick={onPrevPlanet}
        aria-label="Previous Planet"
        title="Previous Planet"
        className="flex h-8 w-8 items-center justify-center rounded-md border border-white/12 bg-[#07090F]/80 text-[#C8CFDC] hover:text-white cursor-pointer"
      >
        <ChevronLeft size={14} />
      </button>
      <button
        type="button"
        onClick={onNextPlanet}
        aria-label="Next Planet"
        title="Next Planet"
        className="flex h-8 w-8 items-center justify-center rounded-md border border-white/12 bg-[#07090F]/80 text-[#C8CFDC] hover:text-white cursor-pointer"
      >
        <ChevronRight size={14} />
      </button>
      <button
        type="button"
        onClick={onZoomIn}
        aria-label="Zoom In"
        title="Zoom In"
        className="flex h-8 w-8 items-center justify-center rounded-md border border-white/12 bg-[#07090F]/80 text-[#C8CFDC] hover:text-white cursor-pointer"
      >
        <ZoomIn size={13} />
      </button>
      <button
        type="button"
        onClick={onZoomOut}
        aria-label="Zoom Out"
        title="Zoom Out"
        className="flex h-8 w-8 items-center justify-center rounded-md border border-white/12 bg-[#07090F]/80 text-[#C8CFDC] hover:text-white cursor-pointer"
      >
        <ZoomOut size={13} />
      </button>
      <button
        type="button"
        onClick={onResetCamera}
        aria-label="Reset Camera"
        title="Reset Camera"
        className="flex h-8 w-8 items-center justify-center rounded-md border border-white/12 bg-[#07090F]/80 text-[#C8CFDC] hover:text-white cursor-pointer"
      >
        <RotateCcw size={12} />
      </button>
      {mode === 'orbital' && canEnter && (onExploreEnvironment || onEnterPlanet) && (
        <button
          type="button"
          onClick={onExploreEnvironment ?? onEnterPlanet}
          className="flex items-center gap-1.5 rounded-md bg-[#D4A85F] px-3 py-1.5 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer whitespace-nowrap"
        >
          <span>Explore Environment</span>
          <ArrowUpRight size={13} />
        </button>
      )}
    </div>
  );
}
