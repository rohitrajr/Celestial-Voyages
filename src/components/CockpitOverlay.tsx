import { ArrowLeft, Play, Square, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { PlanetEnvironmentSpec } from '../data/planetsExtended';

interface CockpitOverlayProps {
  visible: boolean;
  spec: PlanetEnvironmentSpec;
  viewMode: 'explore' | 'cinematic';
  distanceLabel: string;
  flightStatus: string;
  onExitCockpit: () => void;
  onReturnToOrbit: () => void;
  onToggleFlyby: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
}

export function CockpitOverlay({
  visible,
  spec,
  viewMode,
  distanceLabel,
  flightStatus,
  onExitCockpit,
  onReturnToOrbit,
  onToggleFlyby,
  onZoomIn,
  onZoomOut,
}: CockpitOverlayProps) {
  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-25" aria-label="Spacecraft Cockpit View">
      {/* Subtle architectural spacecraft window frame + edge canopy sheen */}
      <div
        className="absolute inset-0"
        style={{
          boxShadow: 'inset 0 0 0 18px rgba(8,10,16,0.92), inset 0 0 120px rgba(3,4,8,0.68)',
        }}
      />

      {/* Structural upper & lower diagonal canopy struts */}
      <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 1440 900" aria-hidden="true">
        <path d="M0,0 L210,150 L210,730 L0,900 Z" fill="rgba(8,10,16,0.72)" />
        <path d="M1440,0 L1230,150 L1230,730 L1440,900 Z" fill="rgba(8,10,16,0.72)" />
        <path d="M0,0 L1440,0 L1230,150 L210,150 Z" fill="rgba(6,8,14,0.48)" />
        {/* Hairline canopy glass reflection line */}
        <line x1="210" y1="150" x2="1230" y2="150" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
        <line x1="210" y1="150" x2="210" y2="730" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
        <line x1="1230" y1="150" x2="1230" y2="730" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
        <line x1="210" y1="730" x2="1230" y2="730" stroke="rgba(212,168,95,0.22)" strokeWidth="1" />
        {/* Center minimal horizon sightline */}
        <line x1="690" y1="450" x2="710" y2="450" stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
        <line x1="730" y1="450" x2="750" y2="450" stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
        <circle cx="720" cy="450" r="2" fill="none" stroke="rgba(212,168,95,0.5)" strokeWidth="1" />
      </svg>

      {/* Bottom minimalist spacecraft instrument console */}
      <div className="pointer-events-auto absolute bottom-5 left-1/2 flex w-[min(860px,calc(100vw-32px))] flex-wrap -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-white/14 bg-[#07090F]/90 px-4 py-3 sm:px-5 sm:py-3.5">
        <div className="min-w-0">
          <p className="text-[10px] tracking-[0.12em] text-[#9AA3B2]">
            {flightStatus} · {distanceLabel}
          </p>
          <p className="font-display text-2xl font-medium text-[#F5F7FB] truncate">{spec.name}</p>
        </div>

        <div className="hidden md:flex items-center gap-6 border-x border-white/10 px-6 text-xs">
          <div>
            <span className="block text-[10px] text-[#8E98A8]">Thermal</span>
            <span className="font-mono-data text-[#F2F4F8]">{spec.heatLabel.split(' ')[0]}</span>
          </div>
          <div>
            <span className="block text-[10px] text-[#8E98A8]">Pressure</span>
            <span className="font-mono-data text-[#F2F4F8]">{spec.pressureLabel.split('(')[0].trim()}</span>
          </div>
          <div>
            <span className="block text-[10px] text-[#8E98A8]">Gravity</span>
            <span className="font-mono-data text-[#F2F4F8]">{spec.gravityMs2.toFixed(2)} m/s²</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onReturnToOrbit}
            className="hidden sm:flex items-center gap-1 rounded-md border border-white/14 px-2.5 py-2 text-[11px] text-[#C8CFDC] hover:text-white cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft size={12} />
            <span>Orbit</span>
          </button>
          <div className="hidden sm:flex items-center rounded-md border border-white/14">
            <button
              type="button"
              onClick={onZoomIn}
              aria-label="Cockpit zoom in"
              className="flex h-8 w-8 items-center justify-center text-[#C8CFDC] hover:text-white cursor-pointer"
            >
              <ZoomIn size={13} />
            </button>
            <button
              type="button"
              onClick={onZoomOut}
              aria-label="Cockpit zoom out"
              className="flex h-8 w-8 items-center justify-center border-l border-white/12 text-[#C8CFDC] hover:text-white cursor-pointer"
            >
              <ZoomOut size={13} />
            </button>
          </div>
          <button
            type="button"
            onClick={onToggleFlyby}
            className="flex items-center gap-1.5 rounded-md bg-[#D4A85F] px-3.5 py-2 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            {viewMode === 'cinematic' ? <Square size={11} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
            <span>{viewMode === 'cinematic' ? 'Manual' : 'Begin Flyby'}</span>
          </button>
          <button
            type="button"
            onClick={onExitCockpit}
            aria-label="Switch to external view"
            className="flex h-8 items-center gap-1 rounded-md border border-white/15 px-2.5 text-[11px] text-[#C8CFDC] hover:text-white cursor-pointer whitespace-nowrap"
          >
            <X size={13} />
            <span className="hidden sm:inline">External</span>
          </button>
        </div>
      </div>
    </div>
  );
}
