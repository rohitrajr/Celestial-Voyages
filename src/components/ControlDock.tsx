import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Minus,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DESTINATIONS, type DestinationId } from '../data/destinations';

interface ControlDockProps {
  activeIndex: number;
  showHotspots: boolean;
  audioMuted: boolean;
  zoomFactor: number;
  canEnterActive?: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onPrev: () => void;
  onNext: () => void;
  onJumpTo: (id: DestinationId) => void;
  onToggleHotspots: () => void;
  onToggleAudio: () => void;
  onEnterPhotoMode: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
}

export function ControlDock({
  activeIndex,
  showHotspots,
  audioMuted,
  zoomFactor,
  canEnterActive = false,
  collapsed,
  onToggleCollapse,
  onPrev,
  onNext,
  onJumpTo,
  onToggleHotspots,
  onToggleAudio,
  onEnterPhotoMode,
  onZoomIn,
  onZoomOut,
  onResetView,
}: ControlDockProps) {
  const activeDest = DESTINATIONS[activeIndex] ?? DESTINATIONS[0];
  const isCloseView = activeDest.id !== 'overview' && activeDest.id !== 'finale';

  return (
    <div
      className="fixed bottom-4 left-1/2 z-30 flex max-w-[min(1040px,calc(100vw-20px))] -translate-x-1/2 flex-col items-center"
      role="region"
      aria-label="Voyage Controls"
    >
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        className="glass-panel-subtle mb-1.5 flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] tracking-[0.04em] text-[#B8C0CE] hover:text-white cursor-pointer whitespace-nowrap"
      >
        {collapsed ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
      </button>

      {!collapsed && (
        <div className="glass-panel flex flex-wrap items-center justify-center gap-x-2.5 gap-y-2 rounded-xl px-3 py-2 md:flex-nowrap md:gap-x-3 md:px-4">
          {/* Prev / Label / Next */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onPrev}
              disabled={activeIndex === 0}
              aria-label="Previous destination"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#C8CFDC] hover:bg-white/8 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="min-w-[86px] text-center text-xs font-medium text-[#F2F4F8] whitespace-nowrap">
              {activeDest.shortLabel}
            </span>
            <button
              type="button"
              onClick={onNext}
              disabled={activeIndex === DESTINATIONS.length - 1}
              aria-label="Next destination"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#C8CFDC] hover:bg-white/8 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* 12-Chapter Scrubber Dots */}
          <div
            className="hidden xl:flex items-center gap-1 border-x border-white/10 px-3"
            role="tablist"
            aria-label="Solar System Journey Stops"
          >
            {DESTINATIONS.map((dest, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={dest.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={dest.name}
                  onClick={() => onJumpTo(dest.id)}
                  className="flex h-6 w-3.5 items-center justify-center cursor-pointer"
                >
                  <span
                    className={`block rounded-full transition-all duration-200 ${
                      active ? 'h-2.5 w-2.5 bg-[#D4A85F]' : 'h-1.5 w-1.5 bg-white/25 hover:bg-white/60'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Camera & View Controls */}
          <div className="flex items-center gap-0.5">
            {isCloseView && (
              <>
                <button
                  type="button"
                  onClick={onZoomIn}
                  disabled={zoomFactor <= 0.56 && !canEnterActive}
                  title={
                    zoomFactor <= 0.58 && canEnterActive
                      ? `Descend into ${activeDest.shortLabel}`
                      : 'Zoom in'
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-md text-[#C8CFDC] hover:bg-white/8 hover:text-white disabled:opacity-30 cursor-pointer"
                >
                  <Plus size={14} />
                </button>
                <button
                  type="button"
                  onClick={onZoomOut}
                  disabled={zoomFactor >= 1.58}
                  title="Zoom out"
                  className="flex h-8 w-8 items-center justify-center rounded-md text-[#C8CFDC] hover:bg-white/8 hover:text-white disabled:opacity-30 cursor-pointer"
                >
                  <Minus size={14} />
                </button>
                <button
                  type="button"
                  onClick={onResetView}
                  title="Reset view"
                  className="flex h-8 w-8 items-center justify-center rounded-md text-[#C8CFDC] hover:bg-white/8 hover:text-white cursor-pointer"
                >
                  <RotateCcw size={13} />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onToggleHotspots}
              aria-pressed={showHotspots}
              title="Toggle environment hotspots"
              className={`hidden md:flex h-8 w-8 items-center justify-center rounded-md cursor-pointer ${
                showHotspots ? 'bg-white/10 text-[#F2F4F8]' : 'text-[#8E98A8] hover:text-white'
              }`}
            >
              <Compass size={13} />
            </button>

            <button
              type="button"
              onClick={onToggleAudio}
              aria-pressed={!audioMuted}
              title={audioMuted ? 'Enable subtle space audio' : 'Mute audio'}
              className={`flex h-8 w-8 items-center justify-center rounded-md cursor-pointer ${
                !audioMuted ? 'bg-[#D4A85F]/18 text-[#F5E4C2]' : 'text-[#9AA3B2] hover:text-white'
              }`}
            >
              {audioMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>

            <button
              type="button"
              onClick={onEnterPhotoMode}
              title="Photography Mode"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#C8CFDC] hover:bg-white/8 hover:text-white cursor-pointer"
            >
              <Camera size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
