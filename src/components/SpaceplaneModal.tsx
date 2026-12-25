import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Lightbulb, Plane, Sparkles, X } from 'lucide-react';
import {
  CABIN_SEATS,
  SPACEPLANE_REFERENCE_IMG,
  type SeatSpec,
} from '../data/spaceplaneTours';
import { buildSpaceplaneModel, type SpaceplaneRig } from '../three/SpaceplaneModel';

interface SpaceplaneModalProps {
  open: boolean;
  initialTab?: 'exterior' | 'cabin';
  currentDestinationName: string;
  selectedSeats: string[];
  onToggleSeat: (seatId: string) => void;
  onClose: () => void;
  onBookWithSeats: () => void;
}

export function SpaceplaneModal({
  open,
  initialTab = 'exterior',
  currentDestinationName,
  selectedSeats,
  onToggleSeat,
  onClose,
  onBookWithSeats,
}: SpaceplaneModalProps) {
  const [tab, setTab] = useState<'exterior' | 'cabin'>(initialTab);
  const [gearDown, setGearDown] = useState(true);
  const [doorOpen, setDoorOpen] = useState(false);
  const [stairsDown, setStairsDown] = useState(false);
  const [thrustOn, setThrustOn] = useState(true);
  const [cabinLighting, setCabinLighting] = useState<'orbit' | 'warm' | 'dawn'>('orbit');
  const [previewSeatId, setPreviewSeatId] = useState<string>(selectedSeats[0] ?? '1A');

  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<SpaceplaneRig | null>(null);
  const flagsRef = useRef({ gearDown, doorOpen, stairsDown, thrustOn });

  useEffect(() => {
    flagsRef.current = { gearDown, doorOpen, stairsDown, thrustOn };
  }, [gearDown, doorOpen, stairsDown, thrustOn]);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      if (selectedSeats[0]) setPreviewSeatId(selectedSeats[0]);
    }
  }, [open, initialTab, selectedSeats]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Dedicated lightweight Three.js 360° turntable for the Exterior Inspector tab
  useEffect(() => {
    if (!open || tab !== 'exterior') return;
    const el = mountRef.current;
    if (!el) return;

    const width = Math.max(1, el.clientWidth);
    const height = Math.max(1, el.clientHeight);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x060a14, 1);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060a14);

    // Subtle studio lighting matching sunlight reflections on white/blue fuselage
    scene.add(new THREE.HemisphereLight(0xc2dcff, 0x162238, 0.95));
    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.5);
    keyLight.position.set(16, 18, -14);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x5da4ff, 1.35);
    rimLight.position.set(-18, 6, 16);
    scene.add(rimLight);

    // Ground turntable reference grid disc
    const discGeo = new THREE.CircleGeometry(14, 64);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.78, metalness: 0.25 });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -2.28;
    scene.add(disc);
    const ringGeo = new THREE.RingGeometry(11.6, 11.82, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xd4a85f, transparent: true, opacity: 0.48 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = -2.26;
    scene.add(ring);

    const rig = buildSpaceplaneModel(renderer.capabilities.getMaxAnisotropy());
    scene.add(rig.root);
    rigRef.current = rig;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 200);
    camera.position.set(-18, 7.5, -18);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 8;
    controls.maxDistance = 42;
    controls.target.set(0, 0.2, 0);
    controls.update();

    const onResize = () => {
      if (!el) return;
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const t0 = performance.now();
    const tick = () => {
      rafId = requestAnimationFrame(tick);
      const elapsed = (performance.now() - t0) / 1000;
      const f = flagsRef.current;
      rig.setGearDeployment(f.gearDown ? 1 : 0);
      rig.setDoorOpen(f.doorOpen ? 1 : 0);
      rig.setStairsExtended(f.stairsDown ? 1 : 0);
      rig.setThrust(f.thrustOn ? 0.85 : 0.05, elapsed);
      controls.update();
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      rig.dispose();
      discGeo.dispose();
      discMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
      rigRef.current = null;
    };
  }, [open, tab]);

  if (!open) return null;

  const previewSeat: SeatSpec = CABIN_SEATS.find((s) => s.id === previewSeatId) ?? CABIN_SEATS[0];
  const cabinBg =
    cabinLighting === 'warm'
      ? 'from-[#281b12] via-[#121622] to-[#0a0e18]'
      : cabinLighting === 'dawn'
        ? 'from-[#1a2238] via-[#131d2f] to-[#0c111d]'
        : 'from-[#070b14] via-[#0c1324] to-[#060910]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/84 p-3 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spaceplane-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl animate-subtle-rise">
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 md:px-7">
          <div className="flex items-center gap-3">
            <Plane size={20} className="text-[#D4A85F]" />
            <div>
              <h2 id="spaceplane-modal-title" className="font-display text-2xl font-medium text-[#F5F7FB]">
                Celestial A350-S Spaceplane
              </h2>
              <p className="text-[11px] text-[#9AA3B2]">
                Fictional hybrid-plasma spacecraft inspired by the uploaded Airbus reference · 20 Passenger Capacity
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-white/12 bg-white/[0.03] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab('exterior')}
                className={`rounded-md px-3.5 py-1.5 font-medium transition-colors cursor-pointer ${
                  tab === 'exterior'
                    ? 'bg-[#D4A85F] text-[#07090F]'
                    : 'text-[#C8CFDC] hover:text-white'
                }`}
              >
                360° Exterior Inspector
              </button>
              <button
                type="button"
                onClick={() => setTab('cabin')}
                className={`rounded-md px-3.5 py-1.5 font-medium transition-colors cursor-pointer ${
                  tab === 'cabin'
                    ? 'bg-[#D4A85F] text-[#07090F]'
                    : 'text-[#C8CFDC] hover:text-white'
                }`}
              >
                20-Seat Cabin ({selectedSeats.length} selected)
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close spaceplane inspector"
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#9AA3B2] hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="overflow-y-auto p-5 md:p-7">
          {tab === 'exterior' ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_280px]">
              {/* Live 360° Three.js Turntable */}
              <div className="relative h-[340px] w-full overflow-hidden rounded-lg border border-white/12 bg-[#060a14] md:h-[420px]">
                <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
                <div className="pointer-events-none absolute left-3 top-3 rounded-md bg-[#060a14]/78 px-3 py-1.5 text-[11px] text-[#DCE2EC]">
                  Drag to inspect 360° · Scroll to zoom
                </div>

                {/* Live Subsystems Toggle Bar */}
                <div className="absolute bottom-3 left-3 right-3 flex flex-wrap gap-2">
                  {[
                    { label: gearDown ? 'Gear Down' : 'Gear Stowed', active: gearDown, toggle: () => setGearDown((v) => !v) },
                    { label: doorOpen ? 'Door Open' : 'Door Closed', active: doorOpen, toggle: () => setDoorOpen((v) => !v) },
                    { label: stairsDown ? 'Stairs Out' : 'Stairs Stowed', active: stairsDown, toggle: () => setStairsDown((v) => !v) },
                    { label: thrustOn ? 'Thrusters Active' : 'Thrusters Idle', active: thrustOn, toggle: () => setThrustOn((v) => !v) },
                  ].map((btn) => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={btn.toggle}
                      className={`rounded-md border px-3 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        btn.active
                          ? 'border-[#D4A85F]/75 bg-[#D4A85F]/22 text-[#F7E7C6]'
                          : 'border-white/15 bg-[#060a14]/82 text-[#C8CFDC] hover:border-white/35'
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reference Image & Key Specs */}
              <div className="flex flex-col gap-4">
                <div className="rounded-lg border border-white/12 bg-white/[0.03] p-3.5">
                  <p className="text-[11px] font-medium tracking-[0.06em] text-[#E6C68A] uppercase">
                    Uploaded Design Reference
                  </p>
                  <div className="mt-2.5 flex h-28 items-center justify-center rounded-md bg-white/[0.94] p-2">
                    <img
                      src={SPACEPLANE_REFERENCE_IMG}
                      alt="Uploaded Airbus A350 reference design"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <p className="mt-2.5 text-[11px] leading-relaxed text-[#9AA3B2]">
                    White composite fuselage, signature black cockpit visor, Airbus-blue underside and tail livery, dual hybrid plasma-turbofans, 20 observation windows, and retractable boarding stairs.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  {[
                    { k: 'Capacity', v: '20 Seats' },
                    { k: 'Layout', v: '5 × 4 Cabin' },
                    { k: 'Propulsion', v: 'Hybrid Plasma*' },
                    { k: 'Status', v: 'Fictional Concept' },
                  ].map((item) => (
                    <div key={item.k} className="rounded-md border border-white/10 bg-white/[0.03] px-3 py-2.5">
                      <p className="text-[10px] text-[#8E98A8]">{item.k}</p>
                      <p className="mt-0.5 font-medium text-[#F2F4F8]">{item.v}</p>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setTab('cabin')}
                  className="mt-auto w-full rounded-md bg-[#D4A85F] px-4 py-2.5 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer"
                >
                  Open 20-Seat Cabin Selector
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.05fr_0.95fr]">
              {/* Interactive 5x4 Passenger Cabin Floorplan */}
              <div className={`rounded-xl border border-white/12 bg-gradient-to-b ${cabinBg} p-5`}>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-[#F2F4F8]">
                      Cabin Deck · 5 Rows × 4 Seats (20 Total)
                    </p>
                    <p className="text-[11px] text-[#9AA3B2]">
                      Columns A & D are panoramic observation window seats
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-md border border-white/12 bg-black/30 p-0.5 text-[10px]">
                    <Lightbulb size={12} className="mx-1.5 text-[#D4A85F]" />
                    {(['orbit', 'warm', 'dawn'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setCabinLighting(mode)}
                        className={`rounded px-2 py-1 capitalize cursor-pointer ${
                          cabinLighting === mode
                            ? 'bg-[#D4A85F]/25 text-[#F7E7C6]'
                            : 'text-[#9AA3B2] hover:text-white'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cockpit Nose Indicator */}
                <div className="mx-auto mb-3 flex w-44 items-center justify-center rounded-t-full border border-white/15 bg-white/[0.04] py-2 text-[10px] tracking-[0.12em] text-[#9AA3B2] uppercase">
                  Flight Deck (Forward)
                </div>

                <div className="space-y-2.5">
                  {[1, 2, 3, 4, 5].map((row) => {
                    const rowSeats = CABIN_SEATS.filter((s) => s.row === row);
                    const zoneLabel = rowSeats[0]?.cabinZone;
                    return (
                      <div key={row} className="flex items-center justify-center gap-2 sm:gap-3">
                        <span className="w-4 text-right font-mono-data text-[11px] text-[#8E98A8]">{row}</span>
                        {rowSeats.slice(0, 2).map((seat) => {
                          const isSelected = selectedSeats.includes(seat.id);
                          const isPreview = previewSeatId === seat.id;
                          return (
                            <button
                              key={seat.id}
                              type="button"
                              onClick={() => {
                                setPreviewSeatId(seat.id);
                                onToggleSeat(seat.id);
                              }}
                              className={`flex h-12 w-16 flex-col items-center justify-center rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                                isSelected
                                  ? 'border-[#D4A85F] bg-[#D4A85F]/28 text-[#FFF4DC]'
                                  : isPreview
                                    ? 'border-[#6EA8FE] bg-[#6EA8FE]/18 text-white'
                                    : seat.isWindow
                                      ? 'border-[#6EA8FE]/35 bg-[#11203b]/65 text-[#DCE8FF] hover:border-[#6EA8FE]'
                                      : 'border-white/12 bg-white/[0.04] text-[#C8CFDC] hover:border-white/30'
                              }`}
                            >
                              <span>{seat.id}</span>
                              <span className="text-[9px] text-[#9AA3B2]">
                                {seat.isWindow ? 'Window' : 'Aisle'}
                              </span>
                            </button>
                          );
                        })}

                        <div className="flex w-10 flex-col items-center justify-center text-[9px] text-[#6B7689]">
                          <span className="h-5 w-[1px] bg-white/12" />
                        </div>

                        {rowSeats.slice(2, 4).map((seat) => {
                          const isSelected = selectedSeats.includes(seat.id);
                          const isPreview = previewSeatId === seat.id;
                          return (
                            <button
                              key={seat.id}
                              type="button"
                              onClick={() => {
                                setPreviewSeatId(seat.id);
                                onToggleSeat(seat.id);
                              }}
                              className={`flex h-12 w-16 flex-col items-center justify-center rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                                isSelected
                                  ? 'border-[#D4A85F] bg-[#D4A85F]/28 text-[#FFF4DC]'
                                  : isPreview
                                    ? 'border-[#6EA8FE] bg-[#6EA8FE]/18 text-white'
                                    : seat.isWindow
                                      ? 'border-[#6EA8FE]/35 bg-[#11203b]/65 text-[#DCE8FF] hover:border-[#6EA8FE]'
                                      : 'border-white/12 bg-white/[0.04] text-[#C8CFDC] hover:border-white/30'
                              }`}
                            >
                              <span>{seat.id}</span>
                              <span className="text-[9px] text-[#9AA3B2]">
                                {seat.isWindow ? 'Window' : 'Aisle'}
                              </span>
                            </button>
                          );
                        })}
                        <span className="hidden w-24 text-[10px] text-[#8E98A8] sm:inline">{zoneLabel}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Cabin Legend */}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-4 border-t border-white/10 pt-3 text-[11px] text-[#9AA3B2]">
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded border border-[#6EA8FE]/60 bg-[#11203b]" />
                    Window Seat (A / D)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded border border-white/20 bg-white/[0.06]" />
                    Available Aisle
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded border border-[#D4A85F] bg-[#D4A85F]/35" />
                    Your Selection
                  </span>
                </div>
              </div>

              {/* Seat View Preview & Destination Readout */}
              <div className="flex flex-col gap-4">
                <div className="rounded-lg border border-white/12 bg-white/[0.03] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] tracking-[0.06em] text-[#E6C68A] uppercase">
                      Seat View Preview · {previewSeat.id}
                    </span>
                    <span className="text-[11px] text-[#9AA3B2]">{previewSeat.cabinZone}</span>
                  </div>

                  {/* Stylized Oval Observation Window Preview */}
                  <div className="relative mt-3 flex h-44 items-center justify-center overflow-hidden rounded-lg bg-[#050811] p-4">
                    <div className="relative h-32 w-56 overflow-hidden rounded-[999px] border-4 border-[#1f293b] bg-gradient-to-b from-[#061229] via-[#102e5e] to-[#0a1324] shadow-inner">
                      <div className="absolute -bottom-8 left-1/2 h-24 w-48 -translate-x-1/2 rounded-full bg-gradient-to-t from-[#d4a85f]/55 via-[#4e78b8]/35 to-transparent" />
                      <div className="absolute left-6 top-6 h-1 w-1 rounded-full bg-white/90" />
                      <div className="absolute right-10 top-9 h-1 w-1 rounded-full bg-white/75" />
                      <div className="absolute left-1/2 top-4 h-0.5 w-0.5 rounded-full bg-white/80" />
                      <div className="absolute inset-x-0 bottom-3 text-center">
                        <span className="text-[11px] font-medium text-[#F5F7FB] drop-shadow">
                          {currentDestinationName}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-xs font-medium text-[#F2F4F8]">{previewSeat.viewAngleLabel}</p>
                  <p className="mt-1 text-[11px] text-[#9AA3B2]">
                    Current Cabin Display: <span className="text-[#DCE2EC]">{currentDestinationName}</span> · Side:{' '}
                    <span className="capitalize text-[#DCE2EC]">{previewSeat.side}</span>
                  </p>
                </div>

                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex items-center gap-2 text-xs text-[#E6C68A]">
                    <Sparkles size={14} />
                    <span>Selected Seats ({selectedSeats.length} / 20)</span>
                  </div>
                  <p className="mt-2 min-h-[20px] font-mono-data text-xs text-[#F2F4F8]">
                    {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'Click any seat above to reserve your preference'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onBookWithSeats();
                    }}
                    className="mt-4 w-full rounded-md bg-[#D4A85F] px-4 py-2.5 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer"
                  >
                    Book a Space Tour with Selected Seats
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
