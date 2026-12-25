import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { NAV_DESTINATIONS } from '../data/destinations';
import { CURATED_EXPEDITIONS, MOONS, getEnvironmentSpec, type BodyId } from '../data/planetsExtended';

interface ExpeditionPlannerModalProps {
  open: boolean;
  onClose: () => void;
}

const SPEED_TIERS = [
  { id: 'fusion', label: 'Fusion Cruise', speedKmS: 300, note: '0.001c constant average (hypothetical)' },
  { id: 'antimatter', label: 'Antimatter Express', speedKmS: 1500, note: '0.005c constant average (hypothetical)' },
  { id: 'relativistic', label: 'Relativistic Clipper', speedKmS: 6000, note: '0.02c constant average (hypothetical)' },
];

const AU_KM = 149_597_870;

export function ExpeditionPlannerModal({ open, onClose }: ExpeditionPlannerModalProps) {
  const [travelerName, setTravelerName] = useState('');
  const [selectedStops, setSelectedStops] = useState<BodyId[]>(['earth', 'mars', 'saturn']);
  const [speedId, setSpeedId] = useState('antimatter');
  const [passCode, setPassCode] = useState<string | null>(null);

  if (!open) return null;

  const speed = SPEED_TIERS.find((s) => s.id === speedId) ?? SPEED_TIERS[1];

  const allBodies: Array<{ id: BodyId; label: string; group: string }> = [
    ...NAV_DESTINATIONS.filter((d) => d.id !== 'asteroid-belt').map((d) => ({
      id: d.id as BodyId,
      label: d.shortLabel,
      group: 'Planet',
    })),
    ...MOONS.map((m) => ({
      id: m.key as BodyId,
      label: m.name,
      group: 'Moon',
    })),
  ];

  const toggleStop = (id: BodyId) => {
    setPassCode(null);
    setSelectedStops((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Compute total approximate leg distance in AU (simplified radial differences)
  let totalAU = 0;
  for (let i = 1; i < selectedStops.length; i++) {
    const a = getEnvironmentSpec(selectedStops[i - 1]).distanceAU;
    const b = getEnvironmentSpec(selectedStops[i]).distanceAU;
    totalAU += Math.max(0.15, Math.abs(b - a));
  }
  if (selectedStops.length === 1) {
    totalAU = Math.abs(getEnvironmentSpec(selectedStops[0]).distanceAU - 1.0);
  }
  const travelDays = (totalAU * AU_KM) / (speed.speedKmS * 86400);

  const handleGeneratePass = () => {
    setPassCode(`CV-${Math.floor(100000 + Math.random() * 900000)}`);
  };

  const handleDownloadPass = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 460;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#07090F';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#D4A85F';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

    ctx.fillStyle = '#D4A85F';
    ctx.font = '500 18px sans-serif';
    ctx.fillText('CELESTIAL VOYAGES · FICTIONAL VIRTUAL EXPEDITION PASS', 58, 78);

    ctx.fillStyle = '#F5F7FB';
    ctx.font = '600 44px Georgia, serif';
    ctx.fillText(travelerName.trim() || 'Guest Explorer', 58, 146);

    ctx.fillStyle = '#9AA3B2';
    ctx.font = '400 16px monospace';
    ctx.fillText(`PASS ID: ${passCode ?? 'CV-PREVIEW'}`, 58, 186);

    ctx.fillStyle = '#E6C68A';
    ctx.font = '500 16px sans-serif';
    ctx.fillText('ITINERARY', 58, 244);

    ctx.fillStyle = '#F2F4F8';
    ctx.font = '400 22px sans-serif';
    const routeText = selectedStops.map((id) => getEnvironmentSpec(id).name).join('  →  ');
    ctx.fillText(routeText.slice(0, 68), 58, 282);

    ctx.fillStyle = '#9AA3B2';
    ctx.font = '400 16px sans-serif';
    ctx.fillText(
      `Speed Class: ${speed.label} (${speed.speedKmS.toLocaleString()} km/s avg)   ·   Est. Duration: ${travelDays.toFixed(1)} days`,
      58,
      348
    );
    ctx.fillText(
      'Fictional concept pass. Durations assume simplified constant-velocity straight-line AU intervals.',
      58,
      392
    );

    const link = document.createElement('a');
    link.download = `celestial-voyages-pass-${(passCode ?? 'preview').toLowerCase()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="planner-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl p-6 md:p-8 animate-subtle-rise">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close expedition planner"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-md text-[#9AA3B2] hover:bg-white/8 hover:text-white cursor-pointer"
        >
          <X size={18} />
        </button>

        <p className="text-[11px] tracking-[0.1em] text-[#E6C68A]">
          Fictional Space Tourism · Expedition Planner
        </p>
        <h2 id="planner-title" className="font-display mt-1 text-3xl font-medium text-[#F5F7FB]">
          Compose Your Voyage
        </h2>

        {/* Curated Journeys */}
        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {CURATED_EXPEDITIONS.map((route) => (
            <button
              key={route.id}
              type="button"
              onClick={() => {
                setSelectedStops(route.stops);
                setPassCode(null);
              }}
              className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-left transition-colors hover:border-[#D4A85F]/55 cursor-pointer"
            >
              <span className="block text-xs font-medium text-[#F2F4F8]">{route.title}</span>
              <span className="mt-1 block text-[11px] text-[#8E98A8]">{route.stops.length} stops</span>
            </button>
          ))}
        </div>

        {/* Name & Speed Selection */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="planner-name" className="block text-xs text-[#C8CFDC]">
              Passenger Name
            </label>
            <input
              id="planner-name"
              type="text"
              value={travelerName}
              onChange={(e) => setTravelerName(e.target.value)}
              placeholder="Elena Vance"
              className="mt-1.5 w-full rounded-md border border-white/14 bg-white/[0.04] px-3 py-2 text-sm text-[#F2F4F8] focus:border-[#D4A85F] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="planner-speed" className="block text-xs text-[#C8CFDC]">
              Hypothetical Drive Speed
            </label>
            <select
              id="planner-speed"
              value={speedId}
              onChange={(e) => setSpeedId(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-white/14 bg-[#0D111A] px-3 py-2 text-sm text-[#F2F4F8] focus:border-[#D4A85F] focus:outline-none"
            >
              {SPEED_TIERS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.speedKmS.toLocaleString()} km/s)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Stops selector */}
        <div className="mt-5">
          <span className="block text-xs text-[#C8CFDC]">Select Planets & Moons</span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {allBodies.map((b) => {
              const chosen = selectedStops.includes(b.id);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => toggleStop(b.id)}
                  className={`rounded-md border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                    chosen
                      ? 'border-[#D4A85F] bg-[#D4A85F]/20 text-[#F8E9CC]'
                      : 'border-white/10 bg-white/[0.02] text-[#B8C0CE] hover:border-white/25'
                  }`}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Summary & Assumptions */}
        <div className="mt-5 rounded-lg border border-white/10 bg-white/[0.03] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#9AA3B2]">Estimated Voyage Distance</span>
            <span className="font-mono-data text-[#F2F4F8]">{totalAU.toFixed(2)} AU</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#9AA3B2]">Estimated Transit Duration</span>
            <span className="font-mono-data text-[#E6C68A]">{travelDays.toFixed(1)} Earth days</span>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-[#7E8798]">
            Assumes simplified radial orbital separations and {speed.note}; ignores planetary alignment, launch windows, and acceleration/deceleration burns.
          </p>
        </div>

        {/* Digital Boarding Pass Output */}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
          {!passCode ? (
            <button
              type="button"
              disabled={selectedStops.length === 0}
              onClick={handleGeneratePass}
              className="rounded-md bg-[#D4A85F] px-5 py-2.5 text-xs font-medium text-[#07090F] hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              Generate Boarding Pass
            </button>
          ) : (
            <div className="flex w-full flex-col gap-3 rounded-lg border border-[#D4A85F]/45 bg-[#D4A85F]/10 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-mono-data text-xs text-[#E6C68A]">Boarding Pass Ready · {passCode}</p>
                <p className="mt-0.5 text-xs text-[#E5E9F0]">
                  {selectedStops.map((id) => getEnvironmentSpec(id).name).join(' → ')}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadPass}
                className="flex items-center justify-center gap-1.5 rounded-md bg-[#D4A85F] px-4 py-2 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <Download size={13} />
                <span>Download PNG</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
