import { Camera, Plane, RotateCcw, SkipForward, Users } from 'lucide-react';
import {
  CAMERA_MODES,
  getTourRoute,
  type SpaceplaneCameraMode,
  type TourRouteId,
} from '../data/spaceplaneTours';
import type { DeploymentSnapshot } from '../three/environmentScene';

interface FlightHUDProps {
  isMoon: boolean;
  deployment: DeploymentSnapshot;
  tourActive: boolean;
  activeRouteId: TourRouteId;
  tourStopIndex: number;
  nextDestinationName: string | null;
  onDeploySpaceplane: () => void;
  onStartBoarding: () => void;
  onStartTour: () => void;
  onChangeCamera: (mode: SpaceplaneCameraMode) => void;
  onSkipDestination: () => void;
  onReturnToMoon: () => void;
  onEndTour: () => void;
  onOpenInspector: () => void;
}

export function FlightHUD({
  isMoon,
  deployment,
  tourActive,
  activeRouteId,
  tourStopIndex,
  nextDestinationName,
  onDeploySpaceplane,
  onStartBoarding,
  onStartTour,
  onChangeCamera,
  onSkipDestination,
  onReturnToMoon,
  onEndTour,
  onOpenInspector,
}: FlightHUDProps) {
  const route = getTourRoute(activeRouteId);
  const deployActive = isMoon && deployment.phase !== 'idle';
  const showPanel = isMoon || tourActive;
  if (!showPanel) return null;

  const progressPct = tourActive
    ? Math.round(((tourStopIndex + 1) / Math.max(1, route.stops.length)) * 100)
    : Math.round(((deployment.stepIndex + deployment.progress) / 12) * 100);

  return (
    <aside
      aria-label="Spaceplane Deployment and Tour Controls"
      className="fixed bottom-4 left-1/2 z-30 w-[min(920px,calc(100vw-24px))] -translate-x-1/2"
    >
      <div className="glass-panel rounded-xl px-4 py-3.5 md:px-5">
        {/* Status Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Plane size={15} className="text-[#D4A85F] shrink-0" />
            <div>
              <p className="text-xs font-medium text-[#F5F7FB]">
                {tourActive
                  ? `${route.name} · Stop ${tourStopIndex + 1}/${route.stops.length}`
                  : deployment.stepLabel}
              </p>
              <p className="text-[10px] text-[#9AA3B2]">
                {tourActive
                  ? nextDestinationName
                    ? `Next Destination: ${nextDestinationName}`
                    : 'Final Expedition Stop'
                  : deployActive
                    ? `Sequence Step ${Math.max(1, deployment.stepIndex)}/12 · Drag to look around`
                    : 'Lunar Landing Pad Ready · Deploy Celestial A350-S'}
              </p>
            </div>
          </div>

          {/* Live Passenger Counter 0/20 -> 20/20 */}
          <div className="flex items-center gap-2 rounded-md border border-white/12 bg-white/[0.04] px-3 py-1">
            <Users size={13} className="text-[#D4A85F]" />
            <span className="font-mono-data text-xs font-medium text-[#F7E7C6]">
              {tourActive ? '20/20' : `${deployment.boardedCount}/20`}
            </span>
            <span className="hidden text-[10px] text-[#9AA3B2] sm:inline">Passengers</span>
          </div>
        </div>

        {/* Progress Bar */}
        {(deployActive || tourActive) && (
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[#D4A85F] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(4, progressPct))}%` }}
            />
          </div>
        )}

        {/* Controls Row */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {isMoon && deployment.phase === 'idle' && (
              <button
                type="button"
                onClick={onDeploySpaceplane}
                className="rounded-md bg-[#D4A85F] px-3.5 py-1.5 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer"
              >
                Deploy Spaceplane
              </button>
            )}

            {isMoon && deployment.phase !== 'idle' && deployment.phase !== 'boarding' && deployment.phase !== 'tour_flight' && (
              <button
                type="button"
                onClick={onStartBoarding}
                className="rounded-md border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs text-[#E0E5EE] hover:border-[#D4A85F]/60 cursor-pointer"
              >
                Board Passengers
              </button>
            )}

            {(deployment.phase === 'tour_flight' || (isMoon && deployment.boardedCount >= 20)) && !tourActive && (
              <button
                type="button"
                onClick={onStartTour}
                className="rounded-md bg-[#D4A85F] px-3.5 py-1.5 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer"
              >
                Start Tour
              </button>
            )}

            {/* 5 Flight Camera Modes */}
            {deployActive && (
              <div className="flex items-center gap-1 rounded-md border border-white/12 bg-black/30 p-0.5">
                <Camera size={12} className="mx-1.5 text-[#D4A85F]" />
                {CAMERA_MODES.map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => onChangeCamera(cam.id)}
                    title={cam.label}
                    className={`rounded px-2 py-1 text-[10px] font-medium transition-colors cursor-pointer ${
                      deployment.cameraMode === cam.id
                        ? 'bg-[#D4A85F] text-[#07090F]'
                        : 'text-[#C8CFDC] hover:text-white'
                    }`}
                  >
                    {cam.shortLabel}
                  </button>
                ))}
              </div>
            )}

            {tourActive && (
              <>
                <button
                  type="button"
                  onClick={onSkipDestination}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#D4A85F] px-3 py-1.5 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer"
                >
                  <SkipForward size={12} />
                  <span>{nextDestinationName ? 'Skip Destination' : 'Finish Tour'}</span>
                </button>
                {!isMoon && (
                  <button
                    type="button"
                    onClick={onReturnToMoon}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs text-[#E0E5EE] hover:border-[#D4A85F]/60 cursor-pointer"
                  >
                    <RotateCcw size={12} />
                    <span>Return to Moon</span>
                  </button>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenInspector}
              className="rounded-md border border-[#D4A85F]/45 bg-[#D4A85F]/12 px-3 py-1.5 text-[11px] font-medium text-[#F2E3C4] hover:bg-[#D4A85F]/24 cursor-pointer"
            >
              Inspect & Cabin
            </button>
            {(deployActive || tourActive) && (
              <button
                type="button"
                onClick={onEndTour}
                className="rounded-md border border-white/15 bg-white/[0.04] px-3 py-1.5 text-[11px] text-[#B8C0CE] hover:border-[#F29E80]/60 hover:text-[#F29E80] cursor-pointer"
              >
                End Tour
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
