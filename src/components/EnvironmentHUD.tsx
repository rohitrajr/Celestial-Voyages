import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Camera,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Info,
  Layers,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DROP_OBJECTS,
  MOONS_BY_PARENT,
  type BodyId,
  type PlanetEnvironmentSpec,
} from '../data/planetsExtended';
import type { PlanetKey } from '../data/destinations';
import type { EnvironmentState, ProjectedLandmark } from '../three/environmentScene';

interface EnvironmentHUDProps {
  spec: PlanetEnvironmentSpec;
  envState: EnvironmentState;
  landmarks: ProjectedLandmark[];
  savedLandmarkIds: string[];
  isFavorite: boolean;
  cockpitMode: boolean;
  hasReferenceVista: boolean;
  vistaMode: boolean;
  headingDeg?: number;
  pitchDeg?: number;
  onChangeEnvState: (patch: Partial<EnvironmentState>) => void;
  onToggleVistaMode: () => void;
  onToggleFavorite: () => void;
  onToggleCockpit: () => void;
  onEnterMoonOrParent: (id: BodyId) => void;
  onPrevDestination: () => void;
  onNextDestination: () => void;
  onReturnToOrbit: () => void;
  onReturnToSolarSystem: () => void;
  onResetCamera: () => void;
  onSaveLandmark: (landmark: ProjectedLandmark) => void;
  onHideInterface: () => void;
  onEnterPhotoMode: () => void;
}

type ToolTab = 'briefing' | 'atmosphere' | 'weather' | 'daynight' | 'gravity';

export function EnvironmentHUD({
  spec,
  envState,
  landmarks,
  savedLandmarkIds,
  isFavorite,
  cockpitMode,
  hasReferenceVista,
  vistaMode,
  headingDeg = 0,
  pitchDeg = 0,
  onChangeEnvState,
  onToggleVistaMode,
  onToggleFavorite,
  onToggleCockpit,
  onEnterMoonOrParent,
  onPrevDestination,
  onNextDestination,
  onReturnToOrbit,
  onReturnToSolarSystem,
  onResetCamera,
  onSaveLandmark,
  onHideInterface,
  onEnterPhotoMode,
}: EnvironmentHUDProps) {
  const [activeTab, setActiveTab] = useState<ToolTab>('briefing');
  const [specsOpen, setSpecsOpen] = useState(false);
  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string | null>(null);
  const [selectedLayerIdx, setSelectedLayerIdx] = useState(0);

  // Start clean on every world entry; user opens Specs from the top-right button when needed
  useEffect(() => {
    setSpecsOpen(false);
    setSelectedLandmarkId(null);
  }, [spec.id]);

  // Gravity drop simulator state
  const [dropHeight, setDropHeight] = useState(25);
  const [dropObject, setDropObject] = useState(DROP_OBJECTS[0].id);
  const [dropRunning, setDropRunning] = useState(false);
  const [dropTime, setDropTime] = useState(0);

  const moons = !spec.isMoon ? MOONS_BY_PARENT[spec.id as PlanetKey] ?? [] : [];
  const earthG = 9.81;
  const targetFallTime = Math.sqrt((2 * dropHeight) / Math.max(0.05, spec.gravityMs2));
  const earthFallTime = Math.sqrt((2 * dropHeight) / earthG);
  const targetImpactSpeed = Math.sqrt(2 * spec.gravityMs2 * dropHeight);
  const earthImpactSpeed = Math.sqrt(2 * earthG * dropHeight);

  const runDropSim = () => {
    setDropRunning(true);
    setDropTime(0);
    const start = performance.now();
    const maxT = Math.max(targetFallTime, earthFallTime);
    const step = () => {
      const elapsed = (performance.now() - start) / 1000;
      if (elapsed >= maxT) {
        setDropTime(maxT);
        setDropRunning(false);
        return;
      }
      setDropTime(elapsed);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const targetDropPct = Math.min(100, (0.5 * spec.gravityMs2 * dropTime * dropTime * 100) / dropHeight);
  const earthDropPct = Math.min(100, (0.5 * earthG * dropTime * dropTime * 100) / dropHeight);

  const activeLayer = spec.atmosphericLayers[Math.min(selectedLayerIdx, spec.atmosphericLayers.length - 1)];

  const formatTimeLabel = (t: number) => {
    const hrs = Math.floor(t * 24) % 24;
    const mins = Math.floor((t * 24 - Math.floor(t * 24)) * 60);
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  };

  return (
    <>
      {/* Top Return & View Action Bar inside Environment */}
      {!cockpitMode && (
        <div className="fixed inset-x-0 top-[72px] z-30 mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 md:px-10 xl:flex-nowrap">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReturnToOrbit}
              className="glass-panel flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-[#F2F4F8] transition-colors hover:border-[#D4A85F]/60 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft size={13} />
              <span>Return to Orbit</span>
            </button>
            <button
              type="button"
              onClick={onReturnToSolarSystem}
              className="glass-panel-subtle hidden sm:inline-flex items-center rounded-md px-3.5 py-2 text-xs text-[#C8CFDC] transition-colors hover:text-white cursor-pointer whitespace-nowrap"
            >
              Solar System
            </button>
            <div className="flex items-center rounded-md border border-white/12 bg-[#07090F]/80">
              <button
                type="button"
                onClick={onPrevDestination}
                aria-label="Previous destination"
                title="Previous destination"
                className="flex h-8 w-8 items-center justify-center text-[#C8CFDC] hover:text-white cursor-pointer"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={onNextDestination}
                aria-label="Next destination"
                title="Next destination"
                className="flex h-8 w-8 items-center justify-center border-l border-white/10 text-[#C8CFDC] hover:text-white cursor-pointer"
              >
                <ChevronRight size={14} />
              </button>
            </div>
            {spec.isMoon && spec.parentKey && (
              <button
                type="button"
                onClick={() => onEnterMoonOrParent(spec.parentKey!)}
                className="glass-panel-subtle rounded-md px-3 py-2 text-xs text-[#E6C68A] hover:text-white cursor-pointer whitespace-nowrap"
              >
                Visit {spec.parentKey.charAt(0).toUpperCase() + spec.parentKey.slice(1)}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!vistaMode && (
              <span
                className="font-mono-data hidden md:inline-flex items-center rounded-md border border-white/12 bg-[#07090F]/80 px-2.5 py-2 text-[11px] text-[#C8CFDC] whitespace-nowrap"
                title="360° camera compass heading and pitch angle"
              >
                {String(headingDeg).padStart(3, '0')}°{' '}
                {['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(headingDeg / 45) % 8]} ·{' '}
                {pitchDeg >= 0 ? `+${pitchDeg}` : pitchDeg}°
              </span>
            )}
            {hasReferenceVista && (
              <button
                type="button"
                onClick={onToggleVistaMode}
                className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  !vistaMode
                    ? 'border-[#D4A85F]/65 bg-[#D4A85F]/20 text-[#F7E7C6]'
                    : 'border-white/14 bg-[#07090F]/80 text-[#C8CFDC] hover:text-white'
                }`}
              >
                {vistaMode ? 'Enter 360° Mode' : 'Reference Photo'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSpecsOpen((v) => !v)}
              aria-expanded={specsOpen}
              aria-label={specsOpen ? `Hide ${spec.name} specifications` : `Show ${spec.name} specifications`}
              className={`flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                specsOpen
                  ? 'border-[#D4A85F]/70 bg-[#D4A85F]/20 text-[#F7E7C6]'
                  : 'border-white/14 bg-[#07090F]/80 text-[#F2F4F8] hover:border-[#D4A85F]/60'
              }`}
            >
              {specsOpen ? <X size={13} /> : <Info size={13} className="text-[#D4A85F]" />}
              <span>{specsOpen ? 'Close Specs' : 'Specs'}</span>
            </button>
            <button
              type="button"
              onClick={onResetCamera}
              aria-label="Reset camera viewpoint"
              title="Reset camera viewpoint"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-white/12 bg-[#07090F]/80 text-[#C8CFDC] hover:text-white cursor-pointer"
            >
              <RotateCcw size={12} />
            </button>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? `Remove ${spec.name} from favorites` : `Save ${spec.name} as favorite`}
              aria-pressed={isFavorite}
              className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                isFavorite
                  ? 'border-[#D4A85F]/60 bg-[#D4A85F]/18 text-[#E6C68A]'
                  : 'border-white/12 bg-[#07090F]/80 text-[#C8CFDC] hover:text-white'
              }`}
            >
              <Star size={13} fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
            <div className="hidden sm:flex items-center rounded-md border border-white/12 bg-[#07090F]/80">
              <button
                type="button"
                onClick={() =>
                  onChangeEnvState({
                    zoomFactor: Math.max(0.55, Number((envState.zoomFactor - 0.12).toFixed(2))),
                  })
                }
                aria-label="Zoom in"
                className="flex h-8 w-8 items-center justify-center text-[#C8CFDC] hover:text-white cursor-pointer"
              >
                <ZoomIn size={13} />
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeEnvState({
                    zoomFactor: Math.min(1.55, Number((envState.zoomFactor + 0.12).toFixed(2))),
                  })
                }
                aria-label="Zoom out"
                className="flex h-8 w-8 items-center justify-center border-l border-white/10 text-[#C8CFDC] hover:text-white cursor-pointer"
              >
                <ZoomOut size={13} />
              </button>
            </div>
            <button
              type="button"
              onClick={onToggleCockpit}
              className="glass-panel-subtle flex items-center gap-1.5 rounded-md px-3 py-2 text-xs text-[#C8CFDC] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Eye size={13} />
              <span className="hidden sm:inline">Cockpit</span>
            </button>
            <button
              type="button"
              onClick={onHideInterface}
              aria-label="Hide interface"
              title="Hide interface (H)"
              className="glass-panel-subtle flex items-center gap-1.5 rounded-md px-3 py-2 text-xs text-[#C8CFDC] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <EyeOff size={13} />
              <span className="hidden lg:inline">Hide UI</span>
            </button>
            <button
              type="button"
              onClick={onEnterPhotoMode}
              className="glass-panel-subtle hidden xl:flex items-center gap-1.5 rounded-md px-3 py-2 text-xs text-[#C8CFDC] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Camera size={13} />
              <span>Photo Mode</span>
            </button>
          </div>
        </div>
      )}

      {/* Projected 3D Environment Landmarks */}
      {!cockpitMode && !vistaMode && (
        <div className="pointer-events-none fixed inset-0 z-20 hidden md:block">
          {landmarks.map((lm) => {
            if (!lm.visible) return null;
            const open = selectedLandmarkId === lm.id;
            const saved = savedLandmarkIds.includes(lm.id);
            return (
              <div
                key={lm.id}
                style={{ transform: `translate(${Math.round(lm.x)}px, ${Math.round(lm.y)}px)` }}
                className="pointer-events-auto absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2"
              >
                <button
                  type="button"
                  onClick={() => setSelectedLandmarkId(open ? null : lm.id)}
                  className="flex items-center gap-1.5 rounded-full border border-white/28 bg-[#07090F]/84 px-2.5 py-1 text-[11px] font-medium text-[#F2F4F8] transition-colors hover:border-[#D4A85F] cursor-pointer whitespace-nowrap"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D4A85F]" />
                  <span>{lm.label}</span>
                </button>
                {open && (
                  <div className="glass-panel mt-2 w-64 rounded-lg p-3.5 text-left animate-subtle-rise">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] tracking-[0.06em] text-[#E6C68A]">{lm.kind}</span>
                        <h4 className="text-xs font-medium text-[#F2F4F8]">{lm.label}</h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedLandmarkId(null)}
                        className="text-[#8E98A8] hover:text-white cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#C4CBD8]">{lm.summary}</p>
                    <p className="mt-1.5 text-[10px] leading-relaxed text-[#8E98A8]">{lm.scientificNote}</p>
                    <button
                      type="button"
                      onClick={() => onSaveLandmark(lm)}
                      className="mt-2.5 flex items-center gap-1.5 text-[11px] font-medium text-[#E6C68A] hover:text-white cursor-pointer"
                    >
                      {saved ? <BookmarkCheck size={13} /> : <Bookmark size={13} />}
                      <span>{saved ? 'Saved to Journal' : 'Save to Discovery Journal'}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Top-Right Specifications & Scientific Explorer Drawer (opens on tap) */}
      {!cockpitMode && specsOpen && (
        <aside
          aria-label={`${spec.name} Environment Specifications`}
          className="fixed right-4 top-[124px] z-30 max-h-[calc(100vh-148px)] w-[min(390px,calc(100vw-32px))] overflow-y-auto md:right-10 animate-subtle-rise"
        >
          <div className="glass-panel overflow-hidden rounded-xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div>
                <p className="text-[10px] tracking-[0.1em] text-[#E6C68A]">
                  {spec.hasSolidSurface ? 'Surface Exploration' : 'Atmospheric Flyby · No Landing'}
                </p>
                <h2 className="font-display text-2xl font-medium leading-none text-[#F5F7FB]">
                  {spec.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSpecsOpen(false)}
                aria-label="Close specifications"
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#9AA3B2] hover:bg-white/8 hover:text-white cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <>
                {/* Tab Bar */}
                <div className="flex items-center gap-1 overflow-x-auto border-b border-white/10 px-3 py-2 text-[11px]">
                  {[
                    { id: 'briefing' as const, label: 'Briefing' },
                    { id: 'atmosphere' as const, label: 'Layers', icon: Layers },
                    { id: 'weather' as const, label: 'Weather', icon: SlidersHorizontal },
                    { id: 'daynight' as const, label: 'Sun', icon: Sun },
                    { id: 'gravity' as const, label: 'Gravity' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`rounded-md px-2.5 py-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        activeTab === tab.id
                          ? 'bg-[#D4A85F]/20 text-[#F7E7C6]'
                          : 'text-[#9AA3B2] hover:bg-white/6 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="max-h-[290px] overflow-y-auto p-4 text-xs">
                  {activeTab === 'briefing' && (
                    <div className="space-y-3">
                      <dl className="grid grid-cols-2 gap-3 text-[11px]">
                        <div>
                          <dt className="text-[#8E98A8]">Surface Heat</dt>
                          <dd className="font-mono-data mt-0.5 text-[#F2F4F8]">{spec.heatLabel}</dd>
                        </div>
                        <div>
                          <dt className="text-[#8E98A8]">Pressure</dt>
                          <dd className="font-mono-data mt-0.5 text-[#F2F4F8]">{spec.pressureLabel}</dd>
                        </div>
                        <div>
                          <dt className="text-[#8E98A8]">Gravity</dt>
                          <dd className="font-mono-data mt-0.5 text-[#F2F4F8]">{spec.gravityMs2.toFixed(2)} m/s²</dd>
                        </div>
                        <div>
                          <dt className="text-[#8E98A8]">Controls</dt>
                          <dd className="mt-0.5 text-[#C8CFDC]">
                            {vistaMode ? 'Drag pan · Limited view' : 'Drag 360° · Scroll fly'}
                          </dd>
                        </div>
                      </dl>

                      <p className="text-[11px] leading-relaxed text-[#9AA3B2]">{spec.terrainNote}</p>
                      <p className="text-[10px] leading-relaxed text-[#7E8798]">{spec.datasetNote}</p>

                      <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeEnvState({
                              viewMode: envState.viewMode === 'explore' ? 'cinematic' : 'explore',
                            })
                          }
                          className="rounded-md border border-white/14 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-[#E5E9F0] hover:bg-white/[0.08] cursor-pointer"
                        >
                          {envState.viewMode === 'explore' ? 'Cinematic Drift' : 'Free Explore'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeEnvState({ cursorLook: !envState.cursorLook })}
                          className={`rounded-md border px-2.5 py-1.5 text-[11px] cursor-pointer ${
                            envState.cursorLook
                              ? 'border-[#D4A85F]/45 bg-[#D4A85F]/12 text-[#F5E4C2]'
                              : 'border-white/10 text-[#9AA3B2]'
                          }`}
                        >
                          Cursor Look: {envState.cursorLook ? 'On' : 'Off'}
                        </button>
                        <button
                          type="button"
                          onClick={onResetCamera}
                          className="flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] text-[#9AA3B2] hover:text-white cursor-pointer"
                        >
                          <RotateCcw size={12} />
                          <span>Reset</span>
                        </button>
                      </div>

                      {spec.landmarks.length > 0 && (
                        <div className="border-t border-white/10 pt-3">
                          <span className="mb-1.5 block text-[11px] text-[#9AA3B2]">
                            Key Landmarks
                          </span>
                          <div className="space-y-1.5">
                            {spec.landmarks.map((lm) => {
                              const open = selectedLandmarkId === lm.id;
                              const saved = savedLandmarkIds.includes(lm.id);
                              const projected = landmarks.find((p) => p.id === lm.id) ?? {
                                ...lm,
                                x: 0,
                                y: 0,
                                visible: false,
                              };
                              return (
                                <div key={lm.id} className="rounded-md border border-white/10 bg-white/[0.02]">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedLandmarkId(open ? null : lm.id)}
                                    className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[11px] text-[#E6EAF2] hover:text-white cursor-pointer"
                                  >
                                    <span>{lm.label}</span>
                                    <span className="text-[10px] text-[#E6C68A]">{lm.kind}</span>
                                  </button>
                                  {open && (
                                    <div className="border-t border-white/8 px-2.5 pb-2.5 pt-2">
                                      <p className="text-[11px] leading-relaxed text-[#C4CBD8]">{lm.summary}</p>
                                      <p className="mt-1 text-[10px] leading-relaxed text-[#8E98A8]">{lm.scientificNote}</p>
                                      <button
                                        type="button"
                                        onClick={() => onSaveLandmark(projected)}
                                        className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#E6C68A] hover:text-white cursor-pointer"
                                      >
                                        {saved ? <BookmarkCheck size={12} /> : <Bookmark size={12} />}
                                        <span>{saved ? 'Saved to Journal' : 'Save Landmark'}</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {moons.length > 0 && (
                        <div className="border-t border-white/10 pt-3">
                          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] text-[#9AA3B2]">
                            <Moon size={12} />
                            <span>Explore Orbiting Moons</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {moons.map((m) => (
                              <button
                                key={m.key}
                                type="button"
                                onClick={() => onEnterMoonOrParent(m.key)}
                                className="rounded-md border border-white/12 bg-white/[0.03] px-2.5 py-1 text-[11px] text-[#E6EAF2] hover:border-[#D4A85F]/60 hover:text-[#F6E4C2] cursor-pointer"
                              >
                                {m.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'atmosphere' && (
                    <div className="space-y-3">
                      <p className="text-[10px] text-[#8E98A8]">
                        Scientifically grounded layers for {spec.name}. Select any stratum below.
                      </p>
                      <div className="space-y-1.5">
                        {spec.atmosphericLayers.map((layer, idx) => (
                          <button
                            key={layer.name}
                            type="button"
                            onClick={() => setSelectedLayerIdx(idx)}
                            className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left transition-colors cursor-pointer ${
                              selectedLayerIdx === idx
                                ? 'border-[#D4A85F]/60 bg-white/[0.08]'
                                : 'border-white/8 bg-white/[0.02] hover:border-white/18'
                            }`}
                          >
                            <span className="flex items-center gap-2 font-medium text-[#F2F4F8]">
                              <span
                                className="inline-block h-2.5 w-2.5 rounded-sm"
                                style={{ backgroundColor: layer.colorHex }}
                              />
                              {layer.name}
                            </span>
                            <span className="font-mono-data text-[10px] text-[#9AA3B2]">
                              {layer.altitude}
                            </span>
                          </button>
                        ))}
                      </div>

                      {activeLayer && (
                        <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[#8E98A8]">Temp</span>
                            <span className="font-mono-data text-[#F2F4F8]">{activeLayer.temperature}</span>
                          </div>
                          <div className="mt-1 flex justify-between text-[11px]">
                            <span className="text-[#8E98A8]">Composition</span>
                            <span className="text-right text-[#E6EAF2]">{activeLayer.composition}</span>
                          </div>
                          <p className="mt-2 text-[11px] leading-relaxed text-[#B6BECD]">
                            {activeLayer.description}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'weather' && (
                    <div className="space-y-4">
                      <p className="text-[10px] tracking-[0.04em] text-[#E6C68A]">
                        Interactive Simulation · Not Live Telemetry
                      </p>
                      {spec.weather ? (
                        <div>
                          <div className="flex items-center justify-between">
                            <label htmlFor="weather-primary" className="text-[#E5E9F0]">
                              {spec.weather.label}
                            </label>
                            <span className="font-mono-data text-[#E6C68A]">
                              {envState.weatherValue}
                              {spec.weather.unit}
                            </span>
                          </div>
                          <input
                            id="weather-primary"
                            type="range"
                            min={spec.weather.min}
                            max={spec.weather.max}
                            step={spec.weather.step}
                            value={envState.weatherValue}
                            onChange={(e) => onChangeEnvState({ weatherValue: Number(e.target.value) })}
                            className="mt-2 w-full accent-[#D4A85F]"
                          />
                          <p className="mt-1 text-[11px] text-[#8E98A8]">{spec.weather.description}</p>
                        </div>
                      ) : (
                        <p className="text-[11px] leading-relaxed text-[#9AA3B2]">
                          {spec.name} lacks a dense weather-bearing atmosphere; skies remain crisp and unchanging.
                        </p>
                      )}

                      {spec.secondaryWeather && (
                        <div className="border-t border-white/10 pt-3">
                          <div className="flex items-center justify-between">
                            <label htmlFor="weather-secondary" className="text-[#E5E9F0]">
                              {spec.secondaryWeather.label}
                            </label>
                            <span className="font-mono-data text-[#E6C68A]">
                              {envState.secondaryWeatherValue}
                              {spec.secondaryWeather.unit}
                            </span>
                          </div>
                          <input
                            id="weather-secondary"
                            type="range"
                            min={spec.secondaryWeather.min}
                            max={spec.secondaryWeather.max}
                            step={spec.secondaryWeather.step}
                            value={envState.secondaryWeatherValue}
                            onChange={(e) =>
                              onChangeEnvState({ secondaryWeatherValue: Number(e.target.value) })
                            }
                            className="mt-2 w-full accent-[#D4A85F]"
                          />
                          <p className="mt-1 text-[11px] text-[#8E98A8]">
                            {spec.secondaryWeather.description}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'daynight' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[#E5E9F0]">Local Solar Time (Simulated)</span>
                        <span className="font-mono-data text-[#E6C68A]">
                          {formatTimeLabel(envState.timeOfDay)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={envState.timeOfDay}
                        onChange={(e) => onChangeEnvState({ timeOfDay: Number(e.target.value) })}
                        className="w-full accent-[#D4A85F]"
                      />
                      <div className="flex justify-between text-[10px] text-[#8E98A8]">
                        <span>Midnight</span>
                        <span>Sunrise</span>
                        <span>Noon</span>
                        <span>Sunset</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onChangeEnvState({ timeOfDay: 0.42 })}
                        className="rounded-md border border-white/14 px-3 py-1.5 text-[11px] text-[#C8CFDC] hover:text-white cursor-pointer"
                      >
                        Reset to Mid-Morning
                      </button>
                    </div>
                  )}

                  {activeTab === 'gravity' && (
                    <div className="space-y-3">
                      <p className="text-[10px] text-[#8E98A8]">
                        Simplified vacuum drop comparison assuming constant gravity and zero air resistance.
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={dropObject}
                          onChange={(e) => setDropObject(e.target.value)}
                          className="rounded-md border border-white/14 bg-[#0D111A] px-2 py-1.5 text-[11px] text-[#F2F4F8]"
                        >
                          {DROP_OBJECTS.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[#8E98A8]">Height</span>
                          <input
                            type="number"
                            min={1}
                            max={200}
                            value={dropHeight}
                            onChange={(e) => setDropHeight(Math.max(1, Math.min(200, Number(e.target.value) || 10)))}
                            className="w-16 rounded-md border border-white/14 bg-[#0D111A] px-2 py-1 text-[11px] font-mono-data text-[#F2F4F8]"
                          />
                          <span className="text-[10px] text-[#8E98A8]">m</span>
                        </div>
                      </div>

                      {/* Side-by-side drop animation */}
                      <div className="grid grid-cols-2 gap-3 rounded-lg border border-white/10 bg-white/[0.02] p-3">
                        <div className="flex flex-col items-center">
                          <span className="text-[10px] text-[#E6C68A]">{spec.name}</span>
                          <div className="relative mt-2 h-24 w-10 rounded border border-white/10 bg-black/30">
                            <span
                              style={{ top: `${Math.min(82, targetDropPct * 0.82)}%` }}
                              className="absolute left-1/2 h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-[#D4A85F]"
                            />
                          </div>
                          <span className="font-mono-data mt-2 text-[10px] text-[#F2F4F8]">
                            {targetFallTime.toFixed(2)}s · {targetImpactSpeed.toFixed(1)} m/s
                          </span>
                        </div>
                        <div className="flex flex-col items-center">
                          <span className="text-[10px] text-[#63A4E8]">Earth</span>
                          <div className="relative mt-2 h-24 w-10 rounded border border-white/10 bg-black/30">
                            <span
                              style={{ top: `${Math.min(82, earthDropPct * 0.82)}%` }}
                              className="absolute left-1/2 h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-[#63A4E8]"
                            />
                          </div>
                          <span className="font-mono-data mt-2 text-[10px] text-[#F2F4F8]">
                            {earthFallTime.toFixed(2)}s · {earthImpactSpeed.toFixed(1)} m/s
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={runDropSim}
                        disabled={dropRunning}
                        className="w-full rounded-md bg-[#D4A85F] py-2 text-xs font-medium text-[#07090F] hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        {dropRunning ? 'Simulating Drop...' : 'Drop Both Objects'}
                      </button>
                    </div>
                  )}
                </div>
              </>
          </div>
        </aside>
      )}
    </>
  );
}
