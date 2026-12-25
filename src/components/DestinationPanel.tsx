import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Info,
  Moon,
  Play,
  Square,
  Star,
  X,
} from 'lucide-react';
import type { DestinationInfo, PlanetKey } from '../data/destinations';
import { MOONS_BY_PARENT, type BodyId } from '../data/planetsExtended';
import { getOrbitalReference } from '../data/referenceMedia';

interface DestinationPanelProps {
  destination: DestinationInfo;
  visible: boolean;
  isFlybyActive: boolean;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onEnterPlanet: (id: BodyId) => void;
  onPreviewExpedition: () => void;
  onStopFlyby: () => void;
  onInquireDestination: (destId: DestinationInfo['id']) => void;
  onSelectHotspot: (hotspotId: string) => void;
  onOpenOrbitalRef?: (id: BodyId) => void;
  activeHotspotId: string | null;
}

export function DestinationPanel({
  destination,
  visible,
  isFlybyActive,
  isFavorite,
  onToggleFavorite,
  onEnterPlanet,
  onPreviewExpedition,
  onStopFlyby,
  onInquireDestination,
  onSelectHotspot,
  onOpenOrbitalRef,
  activeHotspotId,
}: DestinationPanelProps) {
  const [specsOpen, setSpecsOpen] = useState(false);
  const [expandedBriefing, setExpandedBriefing] = useState(false);

  // Reset specification drawer to closed whenever switching planets
  useEffect(() => {
    setSpecsOpen(false);
    setExpandedBriefing(false);
  }, [destination.id]);

  if (!visible || destination.id === 'overview' || destination.id === 'finale') return null;

  const canEnter = destination.id !== 'asteroid-belt';
  const moons = destination.planetConfig ? MOONS_BY_PARENT[destination.planetConfig.key as PlanetKey] ?? [] : [];
  const orbitalRef = canEnter ? getOrbitalReference(destination.id as BodyId) : null;

  return (
    <div className="fixed right-4 top-20 z-30 flex flex-col items-end md:right-10 lg:top-[112px]">
      {/* Compact Top-Right Corner Toggle & Quick Enter Button */}
      <div className="flex items-center gap-2">
        {canEnter && (
          <button
            type="button"
            onClick={() => onEnterPlanet(destination.id)}
            className="flex items-center gap-1.5 rounded-md bg-[#D4A85F] px-3.5 py-2 text-xs font-medium tracking-[0.02em] text-[#07090F] shadow-lg transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            <span>Enter {destination.shortLabel}</span>
            <ArrowUpRight size={13} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setSpecsOpen((v) => !v)}
          aria-expanded={specsOpen}
          aria-label={specsOpen ? `Hide ${destination.name} specifications` : `Show ${destination.name} specifications`}
          className={`glass-panel flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            specsOpen
              ? 'border-[#D4A85F]/70 bg-[#D4A85F]/20 text-[#F7E7C6]'
              : 'text-[#F2F4F8] hover:border-[#D4A85F]/60'
          }`}
        >
          {specsOpen ? <X size={13} /> : <Info size={13} className="text-[#D4A85F]" />}
          <span>{specsOpen ? 'Close Specs' : `${destination.shortLabel} Specs`}</span>
        </button>
      </div>

      {/* Expandable Specification Drawer (opens on tap below top-right button) */}
      {specsOpen && (
        <aside
          aria-label={`${destination.name} Destination Specifications`}
          className="mt-2.5 max-h-[calc(100vh-176px)] w-[min(392px,calc(100vw-32px))] overflow-y-auto animate-subtle-rise"
        >
          <div className="glass-panel rounded-xl p-5 md:p-6">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tracking-[0.06em] text-[#9AA3B2]">
              <span className="font-mono-data text-[#E6C68A]">
                {String(destination.index).padStart(2, '0')} / 10
              </span>
              <span aria-hidden="true">·</span>
              <span>{destination.classification}</span>
              <span aria-hidden="true">·</span>
              <span>{destination.experienceMode}</span>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-3">
              <h2 className="font-display text-4xl font-medium leading-[1.05] text-[#F5F7FB]">
                {destination.name}
              </h2>
              {canEnter && (
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  aria-label={isFavorite ? `Remove ${destination.name} from favorites` : `Save ${destination.name} as favorite`}
                  aria-pressed={isFavorite}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                    isFavorite
                      ? 'border-[#D4A85F]/60 bg-[#D4A85F]/18 text-[#E6C68A]'
                      : 'border-white/12 bg-white/[0.03] text-[#9AA3B2] hover:text-white'
                  }`}
                >
                  <Star size={15} fill={isFavorite ? 'currentColor' : 'none'} />
                </button>
              )}
            </div>

            <p className="mt-2.5 text-[13px] leading-relaxed text-[#C4CBD8]">{destination.tagline}</p>

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-white/10 pt-4 text-xs">
              <div>
                <dt className="text-[11px] text-[#8E98A8]">Distance from Sun</dt>
                <dd className="font-mono-data mt-0.5 text-[12px] text-[#F2F4F8]">
                  {destination.distanceFromSun}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#8E98A8]">Temperature</dt>
                <dd className="font-mono-data mt-0.5 text-[12px] text-[#F2F4F8]">
                  {destination.temperatureRange}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#8E98A8]">Gravity</dt>
                <dd className="font-mono-data mt-0.5 text-[12px] text-[#F2F4F8]">
                  {destination.gravity}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#8E98A8]">Day Length</dt>
                <dd className="font-mono-data mt-0.5 text-[12px] text-[#F2F4F8]">
                  {destination.dayLength}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[11px] text-[#8E98A8]">Atmosphere</dt>
                <dd className="mt-0.5 text-[12px] text-[#E6EAF2]">{destination.atmosphere}</dd>
              </div>
            </dl>

            {/* Expandable Environment & Hazards */}
            <button
              type="button"
              onClick={() => setExpandedBriefing((v) => !v)}
              className="mt-3.5 flex w-full items-center justify-between border-t border-white/10 pt-3 text-xs font-medium text-[#D5DBE6] hover:text-white cursor-pointer"
              aria-expanded={expandedBriefing}
            >
              <span>Conditions, Hazards & Experience</span>
              {expandedBriefing ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {expandedBriefing && (
              <div className="mt-2.5 space-y-2.5 text-xs leading-relaxed text-[#B9C1CF]">
                <p>{destination.conditions}</p>
                <p className="flex items-start gap-1.5 text-[#E6B87A]">
                  <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                  <span>{destination.hazards}</span>
                </p>
                <p className="text-[#C8CFDC]">{destination.recommendedExperience}</p>
              </div>
            )}

            {/* Orbiting Moons Selector */}
            {moons.length > 0 && (
              <div className="mt-3.5 border-t border-white/10 pt-3">
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] text-[#8E98A8]">
                  <Moon size={12} />
                  <span>Selectable Moons</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {moons.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => onEnterPlanet(m.key)}
                      className="rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-[#DCE1EC] hover:border-[#D4A85F]/60 hover:text-[#F6E4C2] cursor-pointer"
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Hotspots */}
            {destination.hotspots.length > 0 && (
              <div className="mt-3.5 border-t border-white/10 pt-3">
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] text-[#8E98A8]">
                  <Compass size={12} />
                  <span>Orbital Hotspots</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {destination.hotspots.map((hs) => {
                    const active = activeHotspotId === hs.id;
                    return (
                      <button
                        key={hs.id}
                        type="button"
                        onClick={() => onSelectHotspot(hs.id)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] cursor-pointer whitespace-nowrap ${
                          active
                            ? 'border-[#D4A85F]/70 bg-[#D4A85F]/18 text-[#F7E7C6]'
                            : 'border-white/10 bg-white/[0.03] text-[#C6CDD9] hover:border-white/24'
                        }`}
                      >
                        {hs.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Orbital Reference Comparison Strip */}
            {orbitalRef && onOpenOrbitalRef && (
              <div className="mt-3.5 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => onOpenOrbitalRef(destination.id as BodyId)}
                  className="group flex w-full items-center gap-3 rounded-lg border border-white/10 bg-[#020306]/80 p-2 text-left transition-colors hover:border-[#D4A85F]/55 cursor-pointer"
                >
                  <div className="relative h-11 w-14 shrink-0 overflow-hidden rounded bg-[#020306]">
                    <img
                      src={orbitalRef.src}
                      alt={orbitalRef.label}
                      draggable={false}
                      className="h-full w-full object-cover"
                      style={{
                        transform: `scale(${orbitalRef.hasRings ? 1.15 : 1.38})`,
                        objectPosition: orbitalRef.objectPosition,
                      }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 text-[10px] tracking-[0.06em] text-[#E6C68A] uppercase">
                      <Eye size={11} />
                      <span>Orbital Reference</span>
                    </p>
                    <p className="truncate text-[11px] text-[#C4CBD8] group-hover:text-white">
                      Compare full-size {destination.shortLabel} plate
                    </p>
                  </div>
                </button>
              </div>
            )}

            {/* Primary Action Stack: Enter Planet + Preview Flyby + Inquire */}
            <div className="mt-4 space-y-2 border-t border-white/10 pt-4">
              {canEnter && (
                <button
                  type="button"
                  onClick={() => onEnterPlanet(destination.id)}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-[#D4A85F] px-4 py-2.5 text-xs font-medium tracking-[0.03em] text-[#07090F] transition-opacity hover:opacity-90 cursor-pointer"
                >
                  <span>
                    Enter 360° {destination.shortLabel}
                  </span>
                  <ArrowUpRight size={14} />
                </button>
              )}

              <div className="flex items-center gap-2">
                {isFlybyActive ? (
                  <button
                    type="button"
                    onClick={onStopFlyby}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[#D4A85F] bg-[#D4A85F]/18 px-3 py-2 text-xs font-medium text-[#F8E9CC] cursor-pointer"
                  >
                    <Square size={11} fill="currentColor" />
                    <span>Stop Flyby</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onPreviewExpedition}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#E5E9F0] hover:border-white/28 cursor-pointer"
                  >
                    <Play size={11} fill="currentColor" />
                    <span>Preview Expedition</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onInquireDestination(destination.id)}
                  className="rounded-md border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-[#E5E9F0] hover:border-white/28 cursor-pointer whitespace-nowrap"
                >
                  Inquire
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
