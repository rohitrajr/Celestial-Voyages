import { useState } from 'react';
import { Check, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { NAV_DESTINATIONS, type DestinationId } from '../data/destinations';
import { MOONS, type BodyId } from '../data/planetsExtended';

interface SolarMapModalProps {
  open: boolean;
  activeBodyId: BodyId;
  visitedIds: BodyId[];
  onClose: () => void;
  onSelectBody: (id: BodyId, enterDirect: boolean) => void;
}

const ORBIT_MAP_RADII: Partial<Record<DestinationId, number>> = {
  sun: 0,
  mercury: 46,
  venus: 68,
  earth: 94,
  mars: 122,
  'asteroid-belt': 148,
  jupiter: 184,
  saturn: 226,
  uranus: 266,
  neptune: 300,
};

export function SolarMapModal({
  open,
  activeBodyId,
  visitedIds,
  onClose,
  onSelectBody,
}: SolarMapModalProps) {
  const [zoom, setZoom] = useState(1);

  if (!open) return null;

  const mapBodies = NAV_DESTINATIONS.filter((d) => d.id !== 'asteroid-belt');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="solar-map-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel relative w-full max-w-4xl rounded-xl p-5 md:p-7 animate-subtle-rise">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3">
          <div>
            <p className="text-[11px] tracking-[0.08em] text-[#E6C68A]">
              Visually Scaled Orbital Map · Not to Scale
            </p>
            <h2 id="solar-map-title" className="font-display text-3xl font-medium text-[#F5F7FB]">
              Solar System Navigation
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out map"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-white/12 text-[#C8CFDC] hover:text-white cursor-pointer"
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.65, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in map"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-white/12 text-[#C8CFDC] hover:text-white cursor-pointer"
            >
              <Plus size={14} />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Reset map zoom"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-white/12 text-[#C8CFDC] hover:text-white cursor-pointer"
            >
              <RotateCcw size={13} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close solar map"
              className="ml-2 flex h-8 w-8 items-center justify-center rounded-md text-[#9AA3B2] hover:bg-white/8 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-hidden rounded-lg border border-white/8 bg-[#04060c]">
          <svg
            viewBox="-350 -200 700 400"
            className="h-[340px] w-full md:h-[400px]"
            aria-label="Interactive Solar System Orbital Map"
          >
            <g transform={`scale(${zoom})`}>
              {/* Concentric orbital ellipses */}
              {mapBodies.map((dest) => {
                const r = ORBIT_MAP_RADII[dest.id] ?? 0;
                if (r === 0) return null;
                return (
                  <ellipse
                    key={`orb-${dest.id}`}
                    cx={0}
                    cy={0}
                    rx={r}
                    ry={r * 0.54}
                    fill="none"
                    stroke="rgba(186,200,224,0.16)"
                    strokeWidth="1"
                  />
                );
              })}

              {/* Asteroid belt dotted ellipse */}
              <ellipse
                cx={0}
                cy={0}
                rx={148}
                ry={148 * 0.54}
                fill="none"
                stroke="rgba(170,162,150,0.22)"
                strokeWidth="7"
                strokeDasharray="2 7"
              />

              {/* Selectable Planets */}
              {mapBodies.map((dest, idx) => {
                const r = ORBIT_MAP_RADII[dest.id] ?? 0;
                const angle = r === 0 ? 0 : idx * 0.72 - 0.5;
                const x = Math.cos(angle) * r;
                const y = Math.sin(angle) * r * 0.54;
                const visited = visitedIds.includes(dest.id);
                const active = activeBodyId === dest.id;
                const dotR = dest.id === 'sun' ? 14 : dest.id === 'jupiter' ? 8.5 : dest.id === 'saturn' ? 7.5 : 5.5;

                return (
                  <g
                    key={dest.id}
                    transform={`translate(${x}, ${y})`}
                    className="cursor-pointer"
                    onClick={() => {
                      onSelectBody(dest.id, dest.id !== 'sun');
                      onClose();
                    }}
                  >
                    {active && (
                      <circle r={dotR + 6} fill="none" stroke="#D4A85F" strokeWidth="1.5" />
                    )}
                    {dest.id === 'saturn' && (
                      <ellipse
                        rx={14}
                        ry={4}
                        transform="rotate(-18)"
                        fill="none"
                        stroke="#E0C78E"
                        strokeWidth="1.8"
                        opacity="0.7"
                      />
                    )}
                    <circle r={dotR} fill={dest.accentHex} />
                    <text
                      y={dotR + 13}
                      textAnchor="middle"
                      fontSize="10"
                      fill={active ? '#F6E4C2' : '#D5DBE6'}
                      fontFamily="DM Sans, sans-serif"
                    >
                      {dest.shortLabel}
                      {visited ? ' ✓' : ''}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* Selectable Moons Quick Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] text-[#8E98A8]">Moons:</span>
            {MOONS.map((m) => {
              const visited = visitedIds.includes(m.key);
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    onSelectBody(m.key, true);
                    onClose();
                  }}
                  className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-[#DCE1EC] hover:border-[#D4A85F]/60 hover:text-[#F6E4C2] cursor-pointer"
                >
                  {visited && <Check size={10} className="text-[#D4A85F]" />}
                  <span>{m.name}</span>
                </button>
              );
            })}
          </div>
          <span className="text-[11px] text-[#8E98A8]">
            Visited: {visitedIds.length} / {mapBodies.length + MOONS.length}
          </span>
        </div>
      </div>
    </div>
  );
}
