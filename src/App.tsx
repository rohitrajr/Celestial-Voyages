/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import gsap from 'gsap';
import { DESTINATIONS, NAV_DESTINATIONS, type DestinationId } from './data/destinations';
import { auth, isFirebaseConfigured } from './firebase/client';
import { MOONS, getEnvironmentSpec, type BodyId } from './data/planetsExtended';
import { getOrbitalReference, getReferenceVista, preloadOrbitalReference, preloadReferenceVista } from './data/referenceMedia';
import { spaceAudio } from './three/audioEngine';
import type { DeploymentSnapshot, EnvironmentState, ProjectedLandmark } from './three/environmentScene';
import type { HoverPayload, ProjectedHotspot, SceneMode } from './three/solarSystemScene';
import {
  getTourRoute,
  type BookingInquiryRecord,
  type SpaceplaneCameraMode,
  type TourRouteId,
} from './data/spaceplaneTours';
import { SolarCanvas, type SolarCanvasHandle } from './components/SolarCanvas';
import { ReferenceVista, type ReferenceVistaHandle } from './components/ReferenceVista';
import { PlanetZoom } from './components/PlanetZoom';
import { ScrollJourney, type JourneyStageId } from './components/ScrollJourney';
import { Header } from './components/Header';
import { HeroOverlay } from './components/HeroOverlay';
import { DestinationPanel } from './components/DestinationPanel';
import { HotspotMarkers } from './components/HotspotMarkers';
import { ControlDock } from './components/ControlDock';
import { MagneticReticle } from './components/MagneticReticle';
import { EnvironmentHUD } from './components/EnvironmentHUD';
import { FlightHUD } from './components/FlightHUD';
import { SpaceplaneModal } from './components/SpaceplaneModal';
import { CockpitOverlay } from './components/CockpitOverlay';
import { SolarMapModal } from './components/SolarMapModal';
import { ExpeditionPlannerModal } from './components/ExpeditionPlannerModal';
import { JournalModal, type SavedLandmarkEntry } from './components/JournalModal';
import { PhotoModeBar } from './components/PhotoModeBar';
import { InquiryModal } from './components/InquiryModal';
import { AdminPanel } from './components/AdminPanel';
import { FinalViewOverlay } from './components/FinalViewOverlay';

const NUM_STOPS = DESTINATIONS.length - 1;
const VH_PER_STOP = 115;
const STORAGE_VISITED = 'cv_visited_worlds_v1';
const STORAGE_LANDMARKS = 'cv_saved_landmarks_v1';
const STORAGE_FAVORITES = 'cv_favorite_worlds_v1';
const STORAGE_PREFS = 'cv_prefs_v1';
const STORAGE_INQUIRIES = 'cv_booking_inquiries_v1';
const STORAGE_SEATS = 'cv_selected_seats_v1';
const STORAGE_SAVED_ROUTES = 'cv_saved_routes_v1';

const DEFAULT_DEPLOYMENT_SNAP: DeploymentSnapshot = {
  phase: 'idle',
  stepIndex: 0,
  stepLabel: 'Lunar Pad Ready — Awaiting Spaceplane',
  boardedCount: 0,
  progress: 0,
  paused: false,
  cameraMode: 'external',
  gearDeployed: false,
  doorOpen: false,
  stairsExtended: false,
};

interface UserPrefs {
  autoHoverEnter?: boolean;
  reducedMotion?: boolean;
}

const TOTAL_DISCOVERABLE = NAV_DESTINATIONS.filter((d) => d.id !== 'asteroid-belt').length + MOONS.length;
const ENV_CYCLE_ORDER: BodyId[] = [
  'sun',
  'mercury',
  'venus',
  'earth',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'moon',
  'io',
  'europa',
  'ganymede',
  'titan',
  'enceladus',
  'triton',
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function isAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.replace(/\/+$/, '') === '/admin';
}

export default function App() {
  const canvasRef = useRef<SolarCanvasHandle | null>(null);
  const vistaRef = useRef<ReferenceVistaHandle | null>(null);
  const scrollTweenRef = useRef<gsap.core.Tween | null>(null);
  const savedScrollYRef = useRef(0);
  const sceneModeRef = useRef<SceneMode>('solar');

  const [sceneReady, setSceneReady] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const paused = false;
  const [reducedMotion, setReducedMotion] = useState(() => {
    const saved = loadJson<UserPrefs>(STORAGE_PREFS, {});
    if (typeof saved.reducedMotion === 'boolean') return saved.reducedMotion;
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [showHotspots, setShowHotspots] = useState(true);
  const autoHoverEnter = false;
  const [audioMuted, setAudioMuted] = useState(true);
  const [zoomFactor, setZoomFactor] = useState(1);
  const [exposure, setExposure] = useState(1.08);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  // Scene & transition state
  const [sceneMode, setSceneMode] = useState<SceneMode>('solar');
  useEffect(() => {
    sceneModeRef.current = sceneMode;
  }, [sceneMode]);
  const [transitionFade, setTransitionFade] = useState(0);
  const [transitionStage, setTransitionStage] = useState('');
  const [enteredBodyId, setEnteredBodyId] = useState<BodyId | null>(null);
  const [vistaMode, setVistaMode] = useState(false);
  const [vistaResetSignal, setVistaResetSignal] = useState(0);
  const [cockpitMode, setCockpitMode] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [hideInterface, setHideInterface] = useState(false);
  const [envOrientation, setEnvOrientation] = useState({ heading: 0, pitch: 0 });

  // Environment interactive state
  const [envState, setEnvState] = useState<EnvironmentState>({
    timeOfDay: 0.42,
    weatherValue: 55,
    secondaryWeatherValue: 65,
    viewMode: 'explore',
    cursorLook: true,
    zoomFactor: 1,
    cameraSpeed: 1,
    paused: false,
    reducedMotion: false,
  });

  // Modals & menus
  const [destinationsMenuOpen, setDestinationsMenuOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState<boolean>(isAdminRoute);

  useEffect(() => {
    const syncRoute = () => setAdminOpen(isAdminRoute());
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);
  const [inquiryDestination, setInquiryDestination] = useState<DestinationId>('saturn');
  const [spaceplaneOpen, setSpaceplaneOpen] = useState(false);
  const [spaceplaneTab, setSpaceplaneTab] = useState<'exterior' | 'cabin'>('exterior');
  const [flybyDestination, setFlybyDestination] = useState<DestinationId | null>(null);
  const [orbitalRefBodyId, setOrbitalRefBodyId] = useState<BodyId | null>(null);

  // Spaceplane deployment & sightseeing tour state
  const [deploymentSnap, setDeploymentSnap] = useState<DeploymentSnapshot>(DEFAULT_DEPLOYMENT_SNAP);
  const [tourActive, setTourActive] = useState(false);
  const [activeRouteId, setActiveRouteId] = useState<TourRouteId>('grand-solar');
  const [tourStopIndex, setTourStopIndex] = useState(0);

  // Hover, hotspots & environment landmarks
  const [hoverInfo, setHoverInfo] = useState<HoverPayload | null>(null);
  const [hotspots, setHotspots] = useState<ProjectedHotspot[]>([]);
  const [landmarks, setLandmarks] = useState<ProjectedLandmark[]>([]);
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null);

  // Persistent Discovery Journal & Customer Dashboard (localStorage)
  const [visitedIds, setVisitedIds] = useState<BodyId[]>(() => loadJson<BodyId[]>(STORAGE_VISITED, []));
  const [savedLandmarks, setSavedLandmarks] = useState<SavedLandmarkEntry[]>(() =>
    loadJson<SavedLandmarkEntry[]>(STORAGE_LANDMARKS, [])
  );
  const [favoriteIds, setFavoriteIds] = useState<BodyId[]>(() => loadJson<BodyId[]>(STORAGE_FAVORITES, []));
  const [inquiries, setInquiries] = useState<BookingInquiryRecord[]>(() =>
    loadJson<BookingInquiryRecord[]>(STORAGE_INQUIRIES, [])
  );
  const [selectedSeats, setSelectedSeats] = useState<string[]>(() =>
    loadJson<string[]>(STORAGE_SEATS, ['1A'])
  );
  const [savedRouteIds, setSavedRouteIds] = useState<TourRouteId[]>(() =>
    loadJson<TourRouteId[]>(STORAGE_SAVED_ROUTES, ['grand-solar'])
  );
  const [customerUser, setCustomerUser] = useState<User | null>(null);
  const [bookingsRefreshToken, setBookingsRefreshToken] = useState(0);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    return onAuthStateChanged(auth, (u) => {
      setCustomerUser(u);
    });
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_VISITED, JSON.stringify(visitedIds));
    } catch {
      // ignore storage quota errors
    }
  }, [visitedIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_LANDMARKS, JSON.stringify(savedLandmarks));
    } catch {
      // ignore storage quota errors
    }
  }, [savedLandmarks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_FAVORITES, JSON.stringify(favoriteIds));
    } catch {
      // ignore storage quota errors
    }
  }, [favoriteIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_PREFS,
        JSON.stringify({ reducedMotion } satisfies UserPrefs)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [reducedMotion]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_INQUIRIES, JSON.stringify(inquiries));
    } catch {
      // ignore storage quota errors
    }
  }, [inquiries]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_SEATS, JSON.stringify(selectedSeats));
    } catch {
      // ignore storage quota errors
    }
  }, [selectedSeats]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_SAVED_ROUTES, JSON.stringify(savedRouteIds));
    } catch {
      // ignore storage quota errors
    }
  }, [savedRouteIds]);

  const toggleSeat = useCallback((seatId: string) => {
    setSelectedSeats((prev) =>
      prev.includes(seatId) ? prev.filter((s) => s !== seatId) : [...prev, seatId].sort()
    );
  }, []);

  const toggleSavedRoute = useCallback((routeId: TourRouteId) => {
    setSavedRouteIds((prev) =>
      prev.includes(routeId) ? prev.filter((r) => r !== routeId) : [...prev, routeId]
    );
  }, []);

  const toggleFavorite = useCallback((id: BodyId) => {
    if (id === 'overview' || id === 'finale' || id === 'asteroid-belt') return;
    setFavoriteIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }, []);

  const activeIndex = useMemo(
    () => Math.min(NUM_STOPS, Math.max(0, Math.round(scrollProgress * NUM_STOPS))),
    [scrollProgress]
  );
  const activeDest = DESTINATIONS[activeIndex];
  const anyModalOpen =
    inquiryOpen ||
    adminOpen ||
    spaceplaneOpen ||
    mapOpen ||
    plannerOpen ||
    journalOpen ||
    destinationsMenuOpen ||
    Boolean(orbitalRefBodyId);

  // Keep envState synced with global pause & reduced motion
  const effectiveEnvState = useMemo<EnvironmentState>(
    () => ({ ...envState, paused, reducedMotion }),
    [envState, paused, reducedMotion]
  );

  const recordVisit = useCallback((id: BodyId) => {
    if (id === 'overview' || id === 'finale' || id === 'asteroid-belt') return;
    setVisitedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const prepareBodyEntry = useCallback(
    (id: BodyId) => {
      if (id === 'overview' || id === 'finale' || id === 'asteroid-belt') return;
      if (sceneModeRef.current === 'solar') {
        savedScrollYRef.current = window.scrollY;
      }
      const spec = getEnvironmentSpec(id);
      preloadReferenceVista(id);
      setEnteredBodyId(id);
      // Enter full 360° real-3D environment by default (Reference Photo stays one click away)
      setVistaMode(false);
      setHideInterface(false);
      setCockpitMode(false);
      setFlybyDestination(null);
      setHoverInfo(null);
      setEnvState((prev) => ({
        ...prev,
        weatherValue: spec.weather?.defaultVal ?? 50,
        secondaryWeatherValue: spec.secondaryWeather?.defaultVal ?? 65,
        timeOfDay: 0.42,
        viewMode: 'explore',
        zoomFactor: 1,
      }));
      recordVisit(id);
    },
    [recordVisit]
  );

  const handleEnterBody = useCallback(
    (id: BodyId) => {
      if (id === 'overview' || id === 'finale' || id === 'asteroid-belt') return;
      const spec = getEnvironmentSpec(id);
      prepareBodyEntry(id);
      spaceAudio.playUiChime('enter');
      spaceAudio.narrate(`Approaching ${spec.name}. ${spec.terrainNote}`);
      canvasRef.current?.enterBody(id);
    },
    [prepareBodyEntry]
  );

  const handleReturnToOrbit = useCallback(() => {
    setCockpitMode(false);
    setTourActive(false);
    setDeploymentSnap(DEFAULT_DEPLOYMENT_SNAP);
    spaceAudio.playUiChime('exit');
    spaceAudio.stopNarration();
    canvasRef.current?.exitEnvironment();
  }, []);

  const handleStartRouteTour = useCallback(
    (routeId: TourRouteId) => {
      const route = getTourRoute(routeId);
      setActiveRouteId(routeId);
      setTourStopIndex(0);
      setTourActive(true);
      const firstStop = route.stops[0] ?? 'moon';
      handleEnterBody(firstStop);
    },
    [handleEnterBody]
  );

  const handleSkipTourDestination = useCallback(() => {
    const route = getTourRoute(activeRouteId);
    const nextIdx = tourStopIndex + 1;
    if (nextIdx >= route.stops.length) {
      setTourActive(false);
      setTourStopIndex(0);
      handleReturnToOrbit();
      return;
    }
    setTourStopIndex(nextIdx);
    handleEnterBody(route.stops[nextIdx]);
  }, [activeRouteId, handleEnterBody, handleReturnToOrbit, tourStopIndex]);

  const handleEndTour = useCallback(() => {
    setTourActive(false);
    setTourStopIndex(0);
    setDeploymentSnap(DEFAULT_DEPLOYMENT_SNAP);
    canvasRef.current?.resetDeployment();
  }, []);

  const handleStepEnvironment = useCallback(
    (delta: number) => {
      if (!enteredBodyId) return;
      const idx = ENV_CYCLE_ORDER.indexOf(enteredBodyId);
      const start = idx >= 0 ? idx : 0;
      const nextId = ENV_CYCLE_ORDER[(start + delta + ENV_CYCLE_ORDER.length) % ENV_CYCLE_ORDER.length];
      handleEnterBody(nextId);
    },
    [enteredBodyId, handleEnterBody]
  );

  const navigateToIndex = useCallback(
    (index: number) => {
      const clamped = Math.min(NUM_STOPS, Math.max(0, index));
      if (sceneModeRef.current !== 'solar') {
        const expectedMaxScroll = Math.max(
          1,
          ((DESTINATIONS.length * VH_PER_STOP - 100) / 100) * window.innerHeight
        );
        savedScrollYRef.current = (clamped / NUM_STOPS) * expectedMaxScroll;
        setFlybyDestination(null);
        canvasRef.current?.resetView();
        canvasRef.current?.exitEnvironment();
        return;
      }
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const targetY = (clamped / NUM_STOPS) * maxScroll;
      setFlybyDestination(null);
      canvasRef.current?.resetView();

      if (scrollTweenRef.current) scrollTweenRef.current.kill();
      if (reducedMotion) {
        window.scrollTo({ top: targetY, behavior: 'auto' });
        return;
      }
      const proxy = { y: window.scrollY };
      scrollTweenRef.current = gsap.to(proxy, {
        y: targetY,
        duration: 1.15,
        ease: 'power3.inOut',
        onUpdate: () => window.scrollTo(0, proxy.y),
        onComplete: () => {
          scrollTweenRef.current = null;
        },
      });
    },
    [reducedMotion]
  );

  const navigateToId = useCallback(
    (id: DestinationId) => {
      const idx = DESTINATIONS.findIndex((d) => d.id === id);
      if (idx >= 0) navigateToIndex(idx);
    },
    [navigateToIndex]
  );

  const handleReturnToSolarSystem = useCallback(() => {
    savedScrollYRef.current = 0;
    setCockpitMode(false);
    spaceAudio.playUiChime('exit');
    spaceAudio.stopNarration();
    canvasRef.current?.exitEnvironment();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Scroll tracking (active when in solar mode)
  useEffect(() => {
    const syncScroll = () => {
      if (sceneModeRef.current !== 'solar') return;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrollProgress(Math.min(1, Math.max(0, window.scrollY / maxScroll)));
    };
    window.addEventListener('scroll', syncScroll, { passive: true });
    window.addEventListener('resize', syncScroll);
    syncScroll();
    return () => {
      window.removeEventListener('scroll', syncScroll);
      window.removeEventListener('resize', syncScroll);
    };
  }, []);

  useEffect(() => {
    const cancelTween = () => {
      if (scrollTweenRef.current) {
        scrollTweenRef.current.kill();
        scrollTweenRef.current = null;
      }
    };
    window.addEventListener('wheel', cancelTween, { passive: true });
    window.addEventListener('touchstart', cancelTween, { passive: true });
    return () => {
      window.removeEventListener('wheel', cancelTween);
      window.removeEventListener('touchstart', cancelTween);
    };
  }, []);

  useEffect(() => {
    setActiveHotspotId(null);
    setZoomFactor(1);
    if (activeDest.id !== 'overview' && activeDest.id !== 'finale' && activeDest.id !== 'asteroid-belt') {
      preloadOrbitalReference(activeDest.id);
      preloadReferenceVista(activeDest.id);
    }
  }, [activeDest.id]);

  // Keyboard navigation + WASD movement inside planet environments
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (anyModalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (sceneMode === 'environment') {
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
          e.preventDefault();
          canvasRef.current?.setEnvironmentKey(e.code, true);
          return;
        }
        if (e.key === 'Escape') {
          if (photoMode) setPhotoMode(false);
          else if (hideInterface) setHideInterface(false);
          else if (cockpitMode) setCockpitMode(false);
          else handleReturnToOrbit();
        }
        if (e.key === 'h' || e.key === 'H') {
          setHideInterface((v) => !v);
        }
        return;
      }

      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
          e.preventDefault();
          navigateToIndex(activeIndex + 1);
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          e.preventDefault();
          navigateToIndex(activeIndex - 1);
          break;
        case 'h':
        case 'H':
          setDockCollapsed((c) => !c);
          break;
        case '0':
          navigateToIndex(0);
          break;
        case 'Escape':
          setFlybyDestination(null);
          setActiveHotspotId(null);
          setPhotoMode(false);
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      canvasRef.current?.setEnvironmentKey(e.code, false);
    };

    const onBlur = () => canvasRef.current?.clearEnvironmentKeys();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [activeIndex, anyModalOpen, cockpitMode, handleReturnToOrbit, hideInterface, navigateToIndex, photoMode, sceneMode]);

  useEffect(() => () => spaceAudio.dispose(), []);

  const handleToggleAudio = () => {
    const nextMuted = !audioMuted;
    setAudioMuted(nextMuted);
    spaceAudio.setMuted(nextMuted);
    if (!nextMuted) spaceAudio.playUiChime('click');
  };

  const handleSaveLandmark = (lm: ProjectedLandmark) => {
    if (!enteredBodyId) return;
    const spec = getEnvironmentSpec(enteredBodyId);
    setSavedLandmarks((prev) => {
      if (prev.some((p) => p.id === lm.id)) {
        return prev.filter((p) => p.id !== lm.id);
      }
      return [
        {
          id: lm.id,
          bodyId: enteredBodyId,
          bodyName: spec.name,
          label: lm.label,
          scientificNote: lm.scientificNote,
          savedAt: new Date().toISOString(),
        },
        ...prev,
      ];
    });
  };

  const handleCapturePhoto = () => {
    const activeVista =
      sceneMode === 'environment' && vistaMode && getReferenceVista(enteredBodyId)
        ? vistaRef.current
        : null;
    const url = activeVista
      ? activeVista.capturePng(exposure)
      : canvasRef.current?.capturePng(exposure);
    if (!url) return;
    const link = document.createElement('a');
    link.download = `celestial-voyages-${enteredBodyId ?? activeDest.id}.png`;
    link.href = url;
    link.click();
  };

  const handleOpenInquiryFor = useCallback(
    (id?: DestinationId) => {
      if (id && id !== 'overview' && id !== 'finale') setInquiryDestination(id);
      else if (activeDest.id !== 'overview' && activeDest.id !== 'finale') setInquiryDestination(activeDest.id);
      else setInquiryDestination('saturn');
      setInquiryOpen(true);
    },
    [activeDest.id]
  );

  const heroOpacity = sceneMode === 'solar' ? Math.max(0, Math.min(1, 1 - scrollProgress * NUM_STOPS * 1.45)) : 0;
  const distFromStop = Math.abs(scrollProgress * NUM_STOPS - activeIndex);
  const showDestinationPanel =
    sceneMode === 'solar' &&
    !photoMode &&
    activeDest.id !== 'overview' &&
    activeDest.id !== 'finale' &&
    distFromStop < 0.36 &&
    !flybyDestination;
  const showFinale = sceneMode === 'solar' && !photoMode && activeDest.id === 'finale' && distFromStop < 0.42;
  const currentEnvSpec = enteredBodyId ? getEnvironmentSpec(enteredBodyId) : null;
  const currentVistaSpec = enteredBodyId ? getReferenceVista(enteredBodyId) : null;
  const showingVista = sceneMode === 'environment' && Boolean(currentVistaSpec) && vistaMode;
  const canEnterActive =
    activeDest.id !== 'overview' && activeDest.id !== 'finale' && activeDest.id !== 'asteroid-belt';
  const journeyStage: JourneyStageId =
    sceneMode === 'environment'
      ? 5
      : sceneMode === 'entering' || sceneMode === 'returning'
        ? 4
        : activeDest.id === 'overview' || activeDest.id === 'finale'
          ? 1
          : distFromStop > 0.22
            ? 2
            : 3;

  if (adminOpen) {
    return (
      <AdminPanel
        open={true}
        onClose={() => {
          if (typeof window !== 'undefined' && isAdminRoute()) {
            window.history.pushState(null, '', '/');
          }
          setAdminOpen(false);
        }}
      />
    );
  }

  return (
    <div className="relative min-h-screen w-full bg-[#030408]">
      {/* Persistent Single-Context 3D WebGL Engine */}
      <SolarCanvas
        ref={canvasRef}
        paused={paused}
        reducedMotion={reducedMotion}
        showHotspots={showHotspots && showDestinationPanel}
        scrollProgress={scrollProgress}
        zoomFactor={zoomFactor}
        exposure={exposure}
        flybyDestination={flybyDestination}
        autoHoverEnter={autoHoverEnter && !anyModalOpen && !photoMode && sceneMode === 'solar'}
        spinSpeedMultiplier={1}
        envState={effectiveEnvState}
        onHoverChange={(h) => {
          setHoverInfo(h);
          if (h) preloadReferenceVista(h.id);
        }}
        onSelectDestination={navigateToId}
        onAutoEnterBody={(id) => {
          prepareBodyEntry(id);
          const spec = getEnvironmentSpec(id);
          spaceAudio.playUiChime('enter');
          spaceAudio.narrate(`Entering ${spec.name}.`);
        }}
        onHotspotsUpdate={setHotspots}
        onLandmarksUpdate={setLandmarks}
        onModeChange={(mode, fade, stage) => {
          const prevMode = sceneModeRef.current;
          sceneModeRef.current = mode;
          setSceneMode(mode);
          setTransitionFade(fade);
          setTransitionStage(stage);
          if (mode === 'solar') {
            setEnteredBodyId(null);
            setCockpitMode(false);
            setHideInterface(false);
            if (prevMode !== 'solar') {
              const targetY = savedScrollYRef.current;
              requestAnimationFrame(() => {
                window.scrollTo({ top: targetY, behavior: 'auto' });
                const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
                setScrollProgress(Math.min(1, Math.max(0, targetY / maxScroll)));
              });
            }
          }
        }}
        onEnvironmentZoomDelta={(delta) =>
          setEnvState((prev) => ({
            ...prev,
            zoomFactor: Math.max(0.55, Math.min(1.55, Number((prev.zoomFactor + delta).toFixed(2)))),
          }))
        }
        onAscendToOrbit={handleReturnToOrbit}
        onOrientationChange={(heading, pitch) => setEnvOrientation({ heading, pitch })}
        onDeploymentUpdate={setDeploymentSnap}
        onSelectSpaceplane={() => {
          setSpaceplaneTab('exterior');
          setSpaceplaneOpen(true);
        }}
        onFlybyComplete={() => setFlybyDestination(null)}
        onReady={() => setSceneReady(true)}
      />

      {/* Live Photorealistic Reference Vista (matches uploaded planet imagery with parallax, day/night & FX) */}
      {showingVista && currentVistaSpec && (
        <ReferenceVista
          key={currentVistaSpec.src}
          ref={vistaRef}
          spec={currentVistaSpec}
          envState={effectiveEnvState}
          exposure={exposure}
          resetSignal={vistaResetSignal}
          onZoomDelta={(delta) =>
            setEnvState((prev) => ({
              ...prev,
              zoomFactor: Math.max(0.65, Math.min(1.45, Number((prev.zoomFactor + delta).toFixed(2)))),
            }))
          }
          onAscendToOrbit={handleReturnToOrbit}
          onLoadError={() => setVistaMode(false)}
        />
      )}

      {/* Initial Loading Indicator while 3D Engine Builds */}
      {!sceneReady && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#030408] p-6"
        >
          <p className="font-display text-2xl tracking-[0.14em] text-[#F5F7FB] uppercase">
            Celestial Voyages
          </p>
          <div className="mt-4 h-[2px] w-40 overflow-hidden rounded-full bg-white/12">
            <div className="h-full w-3/4 animate-pulse rounded-full bg-[#D4A85F]" />
          </div>
        </div>
      )}

      {/* Continuous Entry / Return Transition Scrim & Skip Button */}
      {(sceneMode === 'entering' || sceneMode === 'returning') && (
        <>
          <div
            aria-hidden="true"
            style={{ opacity: transitionFade }}
            className="pointer-events-none fixed inset-0 z-40 bg-[#030408] transition-opacity duration-150"
          />
          <div className="fixed bottom-10 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-full border border-[#D4A85F]/45 bg-[#07090F]/88 px-5 py-2.5">
            <span className="text-xs tracking-[0.06em] text-[#F2E3C4] whitespace-nowrap">
              {transitionStage || 'Transitioning'}
            </span>
            <button
              type="button"
              onClick={() => canvasRef.current?.skipTransition()}
              className="text-xs font-medium text-[#D4A85F] underline underline-offset-4 hover:text-white cursor-pointer whitespace-nowrap"
            >
              Skip Transition
            </button>
          </div>
        </>
      )}

      {/* Top Navigation Bar */}
      <Header
        activeDestinationId={activeDest.id}
        destinationsMenuOpen={destinationsMenuOpen}
        hidden={photoMode || cockpitMode || hideInterface}
        onToggleDestinationsMenu={() => setDestinationsMenuOpen((v) => !v)}
        onCloseDestinationsMenu={() => setDestinationsMenuOpen(false)}
        onNavigateTo={navigateToId}
        onEnterBody={handleEnterBody}
        onOpenMap={() => setMapOpen(true)}
        onOpenPlanner={() => setPlannerOpen(true)}
        onOpenSpaceplane={() => {
          setSpaceplaneTab('exterior');
          setSpaceplaneOpen(true);
        }}
        onOpenJournal={() => setJournalOpen(true)}
        onOpenInquiry={() => handleOpenInquiryFor()}
      />

      {/* Opening Viewport Hero Overlay */}
      {!photoMode && sceneMode === 'solar' && (
        <HeroOverlay opacity={heroOpacity} onStartExplore={() => navigateToId('sun')} />
      )}

      {/* 5-Stage Journey Indicator */}
      <ScrollJourney
        stage={journeyStage}
        activeName={currentEnvSpec?.name ?? activeDest.name}
        canEnterBody={canEnterActive || sceneMode === 'environment'}
        hidden={photoMode || cockpitMode || anyModalOpen || hideInterface || sceneMode !== 'solar'}
        onJumpOverview={() => {
          if (sceneMode !== 'solar') handleReturnToSolarSystem();
          else navigateToId('overview');
        }}
        onJumpOrbital={() => {
          if (sceneMode !== 'solar') handleReturnToOrbit();
          else if (activeDest.id === 'overview' || activeDest.id === 'finale') navigateToId('earth');
        }}
        onJumpEnvironment={() => {
          if (sceneMode === 'solar' && canEnterActive) handleEnterBody(activeDest.id);
        }}
      />

      {/* Orbital Destination Briefing Panel */}
      <DestinationPanel
        destination={activeDest}
        visible={showDestinationPanel}
        isFlybyActive={flybyDestination === activeDest.id}
        isFavorite={favoriteIds.includes(activeDest.id as BodyId)}
        onToggleFavorite={() => toggleFavorite(activeDest.id as BodyId)}
        onEnterPlanet={handleEnterBody}
        onOpenOrbitalRef={(id) => {
          if (getOrbitalReference(id)) setOrbitalRefBodyId(id);
        }}
        onPreviewExpedition={() => setFlybyDestination(activeDest.id)}
        onStopFlyby={() => setFlybyDestination(null)}
        onInquireDestination={handleOpenInquiryFor}
        activeHotspotId={activeHotspotId}
        onSelectHotspot={(hsId) => setActiveHotspotId((curr) => (curr === hsId ? null : hsId))}
      />

      {/* Magnetic Spacecraft Targeting Reticle (1.5s Auto-Entry) */}
      {sceneMode === 'solar' && !anyModalOpen && !photoMode && (
        <MagneticReticle hover={hoverInfo} autoHoverEnabled={autoHoverEnter} />
      )}

      {/* Projected Orbital Hotspots */}
      {sceneMode === 'solar' && !photoMode && (
        <HotspotMarkers
          hotspots={hotspots}
          activeHotspotId={activeHotspotId}
          onSelectHotspot={setActiveHotspotId}
        />
      )}

      {/* Flyby Mode Banner */}
      {sceneMode === 'solar' && flybyDestination && !photoMode && (
        <div className="fixed left-1/2 top-20 z-30 flex -translate-x-1/2 items-center gap-4 rounded-full border border-[#D4A85F]/45 bg-[#07090F]/86 px-5 py-2 animate-subtle-rise lg:top-[112px]">
          <span className="text-xs tracking-[0.06em] text-[#F2E3C4] whitespace-nowrap">
            Previewing {DESTINATIONS.find((d) => d.id === flybyDestination)?.name} Flyby
          </span>
          <button
            type="button"
            onClick={() => setFlybyDestination(null)}
            className="text-xs font-medium text-[#D4A85F] underline underline-offset-4 hover:text-white cursor-pointer whitespace-nowrap"
          >
            Exit Preview
          </button>
        </div>
      )}

      {/* Dedicated Immersive 360° Environment HUD */}
      {sceneMode === 'environment' && currentEnvSpec && !photoMode && !hideInterface && (
        <EnvironmentHUD
          spec={currentEnvSpec}
          envState={effectiveEnvState}
          landmarks={landmarks}
          savedLandmarkIds={savedLandmarks.map((l) => l.id)}
          isFavorite={favoriteIds.includes(currentEnvSpec.id)}
          cockpitMode={cockpitMode}
          hasReferenceVista={Boolean(currentVistaSpec)}
          vistaMode={showingVista}
          headingDeg={envOrientation.heading}
          pitchDeg={envOrientation.pitch}
          onChangeEnvState={(patch) => setEnvState((prev) => ({ ...prev, ...patch }))}
          onToggleVistaMode={() => setVistaMode((v) => !v)}
          onToggleFavorite={() => toggleFavorite(currentEnvSpec.id)}
          onToggleCockpit={() => setCockpitMode((c) => !c)}
          onEnterMoonOrParent={handleEnterBody}
          onPrevDestination={() => handleStepEnvironment(-1)}
          onNextDestination={() => handleStepEnvironment(1)}
          onReturnToOrbit={handleReturnToOrbit}
          onReturnToSolarSystem={handleReturnToSolarSystem}
          onResetCamera={() => {
            canvasRef.current?.resetView();
            setVistaResetSignal((n) => n + 1);
          }}
          onSaveLandmark={handleSaveLandmark}
          onHideInterface={() => setHideInterface(true)}
          onEnterPhotoMode={() => setPhotoMode(true)}
        />
      )}

      {/* Spaceplane Deployment & Sightseeing Tour Flight Controls */}
      {sceneMode === 'environment' && !photoMode && !hideInterface && (enteredBodyId === 'moon' || tourActive) && (
        <FlightHUD
          isMoon={enteredBodyId === 'moon'}
          deployment={deploymentSnap}
          tourActive={tourActive}
          activeRouteId={activeRouteId}
          tourStopIndex={tourStopIndex}
          nextDestinationName={(() => {
            const route = getTourRoute(activeRouteId);
            const nextId = route.stops[tourStopIndex + 1];
            return nextId ? getEnvironmentSpec(nextId).name : null;
          })()}
          onDeploySpaceplane={() => {
            spaceAudio.playUiChime('enter');
            canvasRef.current?.deploySpaceplane();
          }}
          onStartBoarding={() => canvasRef.current?.startBoarding()}
          onStartTour={() => {
            setTourActive(true);
            setTourStopIndex(0);
            canvasRef.current?.startTourTakeoff();
          }}
          onChangeCamera={(mode: SpaceplaneCameraMode) => {
            canvasRef.current?.setFlightCameraMode(mode);
            setDeploymentSnap((prev) => ({ ...prev, cameraMode: mode }));
          }}
          onSkipDestination={handleSkipTourDestination}
          onReturnToMoon={() => handleEnterBody('moon')}
          onEndTour={handleEndTour}
          onOpenInspector={() => {
            setSpaceplaneTab('exterior');
            setSpaceplaneOpen(true);
          }}
        />
      )}

      {/* Minimal Floating Show Interface Pill when HUD is hidden inside 360° Mode */}
      {sceneMode === 'environment' && hideInterface && !photoMode && (
        <button
          type="button"
          onClick={() => setHideInterface(false)}
          className="glass-panel fixed right-5 top-5 z-40 rounded-full px-4 py-2 text-xs font-medium text-[#F2E3C4] hover:border-[#D4A85F]/70 cursor-pointer"
        >
          Show Interface
        </button>
      )}

      {/* Spacecraft Cockpit Overlay */}
      {sceneMode === 'environment' && currentEnvSpec && cockpitMode && !photoMode && (
        <CockpitOverlay
          visible={true}
          spec={currentEnvSpec}
          viewMode={effectiveEnvState.viewMode}
          distanceLabel={`${currentEnvSpec.distanceAU.toFixed(2)} AU`}
          flightStatus={currentEnvSpec.hasSolidSurface ? 'Low Approach' : 'Atmospheric Cruise'}
          onExitCockpit={() => setCockpitMode(false)}
          onReturnToOrbit={handleReturnToOrbit}
          onToggleFlyby={() =>
            setEnvState((prev) => ({
              ...prev,
              viewMode: prev.viewMode === 'cinematic' ? 'explore' : 'cinematic',
            }))
          }
          onZoomIn={() =>
            setEnvState((prev) => ({
              ...prev,
              zoomFactor: Math.max(0.65, Number((prev.zoomFactor - 0.12).toFixed(2))),
            }))
          }
          onZoomOut={() =>
            setEnvState((prev) => ({
              ...prev,
              zoomFactor: Math.min(1.45, Number((prev.zoomFactor + 0.12).toFixed(2))),
            }))
          }
        />
      )}

      {/* Finale Pullback Overlay */}
      <FinalViewOverlay
        visible={showFinale}
        onReturnOverview={() => navigateToId('overview')}
        onOpenInquiry={() => handleOpenInquiryFor('saturn')}
      />

      {/* Collapsible Bottom Dock (Solar Mode) */}
      {sceneMode === 'solar' && !photoMode && (
        <ControlDock
          activeIndex={activeIndex}
          showHotspots={showHotspots}
          audioMuted={audioMuted}
          zoomFactor={zoomFactor}
          canEnterActive={canEnterActive}
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((v) => !v)}
          onPrev={() => navigateToIndex(activeIndex - 1)}
          onNext={() => navigateToIndex(activeIndex + 1)}
          onJumpTo={navigateToId}
          onToggleHotspots={() => setShowHotspots((h) => !h)}
          onToggleAudio={handleToggleAudio}
          onEnterPhotoMode={() => setPhotoMode(true)}
          onZoomIn={() => {
            if (zoomFactor <= 0.58 && canEnterActive) {
              handleEnterBody(activeDest.id);
              return;
            }
            setZoomFactor((z) => Math.max(0.56, Number((z - 0.14).toFixed(2))));
          }}
          onZoomOut={() => setZoomFactor((z) => Math.min(1.6, Number((z + 0.14).toFixed(2))))}
          onResetView={() => {
            setZoomFactor(1);
            canvasRef.current?.resetView();
          }}
        />
      )}

      {/* Cinematic Photography Mode Floating Bar */}
      <PhotoModeBar
        visible={photoMode}
        exposure={exposure}
        onChangeExposure={setExposure}
        onCapture={handleCapturePhoto}
        onExit={() => setPhotoMode(false)}
      />

      {/* Interactive Modals Suite */}
      <SolarMapModal
        open={mapOpen}
        activeBodyId={enteredBodyId ?? activeDest.id}
        visitedIds={visitedIds}
        onClose={() => setMapOpen(false)}
        onSelectBody={(id, enterDirect) => {
          if (enterDirect) {
            handleEnterBody(id);
          } else {
            navigateToId(id as DestinationId);
          }
        }}
      />

      <ExpeditionPlannerModal open={plannerOpen} onClose={() => setPlannerOpen(false)} />

      <JournalModal
        open={journalOpen}
        visitedIds={visitedIds}
        favoriteIds={favoriteIds}
        savedLandmarks={savedLandmarks}
        savedRouteIds={savedRouteIds}
        inquiries={inquiries}
        selectedSeats={selectedSeats}
        totalDiscoverable={TOTAL_DISCOVERABLE}
        customerUser={customerUser}
        bookingsRefreshToken={bookingsRefreshToken}
        onClose={() => setJournalOpen(false)}
        onEnterBody={handleEnterBody}
        onToggleFavorite={toggleFavorite}
        onToggleSavedRoute={toggleSavedRoute}
        onStartRoute={handleStartRouteTour}
        onOpenCabinSeats={() => {
          setSpaceplaneTab('cabin');
          setSpaceplaneOpen(true);
        }}
        onOpenInquiry={() => handleOpenInquiryFor()}
        onDeleteLandmark={(id) => setSavedLandmarks((prev) => prev.filter((item) => item.id !== id))}
        onClearVisited={() => setVisitedIds([])}
      />

      <SpaceplaneModal
        open={spaceplaneOpen}
        initialTab={spaceplaneTab}
        currentDestinationName={currentEnvSpec?.name ?? activeDest.name}
        selectedSeats={selectedSeats}
        onToggleSeat={toggleSeat}
        onClose={() => setSpaceplaneOpen(false)}
        onBookWithSeats={() => {
          const target = enteredBodyId
            ? ((getEnvironmentSpec(enteredBodyId).parentKey ?? enteredBodyId) as DestinationId)
            : activeDest.id;
          handleOpenInquiryFor(target);
        }}
      />

      <InquiryModal
        open={inquiryOpen}
        initialDestinationId={inquiryDestination}
        selectedSeats={selectedSeats}
        customerUser={customerUser}
        onToggleSeat={toggleSeat}
        onSaveInquiry={(rec) => setInquiries((prev) => [rec, ...prev].slice(0, 25))}
        onReservationCreated={() => setBookingsRefreshToken((n) => n + 1)}
        onClose={() => setInquiryOpen(false)}
      />

      <PlanetZoom
        bodyId={orbitalRefBodyId}
        name={orbitalRefBodyId ? getEnvironmentSpec(orbitalRefBodyId).name : ''}
        open={Boolean(orbitalRefBodyId)}
        onClose={() => setOrbitalRefBodyId(null)}
        onExploreEnvironment={(id) => handleEnterBody(id)}
      />

      {/* Scroll Runway (hidden/locked cleanly when inside a planet environment so WASD doesn't scroll) */}
      <main
        aria-label="Solar System Scroll Journey"
        style={{
          height: sceneMode === 'solar' ? `${DESTINATIONS.length * VH_PER_STOP}vh` : '100vh',
        }}
        className="pointer-events-none relative z-10 w-full"
      >
        {sceneMode === 'solar' &&
          DESTINATIONS.map((dest) => (
            <section
              key={dest.id}
              id={`chapter-${dest.id}`}
              style={{ height: `${VH_PER_STOP}vh` }}
              aria-hidden="true"
            />
          ))}
      </main>
    </div>
  );
}
