import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { DestinationId } from '../data/destinations';
import type { BodyId } from '../data/planetsExtended';
import type { DeploymentSnapshot, EnvironmentState, ProjectedLandmark } from '../three/environmentScene';
import type { SpaceplaneCameraMode } from '../data/spaceplaneTours';
import {
  SolarSystemEngine,
  isWebGLAvailable,
  type HoverPayload,
  type ProjectedHotspot,
  type SceneMode,
} from '../three/solarSystemScene';

export interface SolarCanvasHandle {
  resetView: () => void;
  enterBody: (id: BodyId) => void;
  skipTransition: () => void;
  exitEnvironment: () => void;
  setEnvironmentKey: (code: string, down: boolean) => void;
  clearEnvironmentKeys: () => void;
  capturePng: (exposure?: number) => string | null;
  deploySpaceplane: () => void;
  startBoarding: () => void;
  startTourTakeoff: () => void;
  setDeploymentPaused: (paused: boolean) => void;
  setFlightCameraMode: (mode: SpaceplaneCameraMode) => void;
  resetDeployment: () => void;
}

interface SolarCanvasProps {
  paused: boolean;
  reducedMotion: boolean;
  showHotspots: boolean;
  scrollProgress: number;
  zoomFactor: number;
  exposure: number;
  flybyDestination: DestinationId | null;
  autoHoverEnter: boolean;
  spinSpeedMultiplier?: number;
  envState: EnvironmentState;
  onHoverChange: (hover: HoverPayload | null) => void;
  onSelectDestination: (id: DestinationId) => void;
  onAutoEnterBody: (id: BodyId) => void;
  onHotspotsUpdate: (hotspots: ProjectedHotspot[]) => void;
  onLandmarksUpdate: (landmarks: ProjectedLandmark[]) => void;
  onModeChange: (mode: SceneMode, fadeAlpha: number, stageLabel: string) => void;
  onEnvironmentZoomDelta?: (delta: number) => void;
  onAscendToOrbit?: () => void;
  onOrientationChange?: (headingDeg: number, pitchDeg: number) => void;
  onDeploymentUpdate?: (snapshot: DeploymentSnapshot) => void;
  onSelectSpaceplane?: () => void;
  onFlybyComplete: () => void;
  onReady: () => void;
}

export const SolarCanvas = forwardRef<SolarCanvasHandle, SolarCanvasProps>(function SolarCanvas(
  {
    paused,
    reducedMotion,
    showHotspots,
    scrollProgress,
    zoomFactor,
    exposure,
    flybyDestination,
    autoHoverEnter,
    spinSpeedMultiplier = 1,
    envState,
    onHoverChange,
    onSelectDestination,
    onAutoEnterBody,
    onHotspotsUpdate,
    onLandmarksUpdate,
    onModeChange,
    onEnvironmentZoomDelta,
    onAscendToOrbit,
    onOrientationChange,
    onDeploymentUpdate,
    onSelectSpaceplane,
    onFlybyComplete,
    onReady,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SolarSystemEngine | null>(null);
  const [fallbackReason, setFallbackReason] = useState<'unsupported' | 'lost' | null>(null);

  const callbacksRef = useRef({
    onHoverChange,
    onSelectDestination,
    onAutoEnterBody,
    onHotspotsUpdate,
    onLandmarksUpdate,
    onModeChange,
    onEnvironmentZoomDelta,
    onAscendToOrbit,
    onOrientationChange,
    onDeploymentUpdate,
    onSelectSpaceplane,
    onFlybyComplete,
    onReady,
  });

  useEffect(() => {
    callbacksRef.current = {
      onHoverChange,
      onSelectDestination,
      onAutoEnterBody,
      onHotspotsUpdate,
      onLandmarksUpdate,
      onModeChange,
      onEnvironmentZoomDelta,
      onAscendToOrbit,
      onOrientationChange,
      onDeploymentUpdate,
      onSelectSpaceplane,
      onFlybyComplete,
      onReady,
    };
  }, [
    onHoverChange,
    onSelectDestination,
    onAutoEnterBody,
    onHotspotsUpdate,
    onLandmarksUpdate,
    onModeChange,
    onEnvironmentZoomDelta,
    onAscendToOrbit,
    onOrientationChange,
    onDeploymentUpdate,
    onSelectSpaceplane,
    onFlybyComplete,
    onReady,
  ]);

  useImperativeHandle(ref, () => ({
    resetView: () => engineRef.current?.resetViewOffsets(),
    enterBody: (id: BodyId) => engineRef.current?.enterBody(id),
    skipTransition: () => engineRef.current?.skipTransition(),
    exitEnvironment: () => engineRef.current?.exitEnvironment(),
    setEnvironmentKey: (code: string, down: boolean) => engineRef.current?.setEnvironmentKey(code, down),
    clearEnvironmentKeys: () => engineRef.current?.clearEnvironmentKeys(),
    capturePng: (exp?: number) => engineRef.current?.capturePng(exp) ?? null,
    deploySpaceplane: () => engineRef.current?.deploySpaceplane(),
    startBoarding: () => engineRef.current?.startBoarding(),
    startTourTakeoff: () => engineRef.current?.startTourTakeoff(),
    setDeploymentPaused: (p: boolean) => engineRef.current?.setDeploymentPaused(p),
    setFlightCameraMode: (m: SpaceplaneCameraMode) => engineRef.current?.setFlightCameraMode(m),
    resetDeployment: () => engineRef.current?.resetDeployment(),
  }));

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    if (!isWebGLAvailable()) {
      setFallbackReason('unsupported');
      callbacksRef.current.onReady();
      return;
    }

    let engine: SolarSystemEngine | null = null;
    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      if (cancelled) return;
      try {
        engine = new SolarSystemEngine(
          el,
          {
            paused,
            reducedMotion,
            showHotspots,
            scrollProgress,
            zoomFactor,
            exposure,
            flybyDestination,
            autoHoverEnter,
            spinSpeedMultiplier,
            envState,
          },
          {
            onHoverChange: (h) => callbacksRef.current.onHoverChange(h),
            onSelectDestination: (id) => callbacksRef.current.onSelectDestination(id),
            onAutoEnterBody: (id) => callbacksRef.current.onAutoEnterBody(id),
            onHotspotsUpdate: (hs) => callbacksRef.current.onHotspotsUpdate(hs),
            onLandmarksUpdate: (lms) => callbacksRef.current.onLandmarksUpdate(lms),
            onModeChange: (m, fade, stage) => callbacksRef.current.onModeChange(m, fade, stage),
            onEnvironmentZoomDelta: (delta) => callbacksRef.current.onEnvironmentZoomDelta?.(delta),
            onAscendToOrbit: () => callbacksRef.current.onAscendToOrbit?.(),
            onOrientationChange: (h, p) => callbacksRef.current.onOrientationChange?.(h, p),
            onDeploymentUpdate: (snap) => callbacksRef.current.onDeploymentUpdate?.(snap),
            onSelectSpaceplane: () => callbacksRef.current.onSelectSpaceplane?.(),
            onFlybyComplete: () => callbacksRef.current.onFlybyComplete(),
            onContextLost: () => setFallbackReason('lost'),
            onContextRestored: () => setFallbackReason(null),
            onReady: () => callbacksRef.current.onReady(),
          }
        );
      } catch {
        setFallbackReason('unsupported');
        callbacksRef.current.onReady();
        return;
      }

      engineRef.current = engine;
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      engine?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.updateOptions({
      paused,
      reducedMotion,
      showHotspots,
      scrollProgress,
      zoomFactor,
      exposure,
      flybyDestination,
      autoHoverEnter,
      spinSpeedMultiplier,
      envState,
    });
  }, [
    paused,
    reducedMotion,
    showHotspots,
    scrollProgress,
    zoomFactor,
    exposure,
    flybyDestination,
    autoHoverEnter,
    spinSpeedMultiplier,
    envState,
  ]);

  return (
    <div className="fixed inset-0 z-0 h-screen w-screen overflow-hidden bg-[#030408]">
      <div ref={mountRef} className="h-full w-full" aria-label="Interactive 3D Solar System Canvas" />

      {fallbackReason && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#030408] p-6">
          <div className="glass-panel max-w-md rounded-xl p-8 text-center">
            <h2 className="font-display text-3xl text-[#F2F4F8]">
              {fallbackReason === 'unsupported'
                ? 'Interactive 3D Preview Unavailable'
                : 'Graphics Context Interrupted'}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#9AA3B2]">
              {fallbackReason === 'unsupported'
                ? 'This browser environment does not expose WebGL acceleration. You can still browse every destination itinerary, scientific explorer, and expedition planner.'
                : 'The display driver briefly paused the 3D viewport. Reload the page to restore rendering.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-md bg-[#D4A85F] px-5 py-2.5 text-xs font-medium text-[#07090F] transition-opacity hover:opacity-90 cursor-pointer"
            >
              Reload Viewport
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
