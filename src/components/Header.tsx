import { useEffect, useRef } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { NAV_DESTINATIONS, type DestinationId } from '../data/destinations';
import { MOONS, type BodyId } from '../data/planetsExtended';

interface HeaderProps {
  activeDestinationId: DestinationId;
  destinationsMenuOpen: boolean;
  hidden?: boolean;
  onToggleDestinationsMenu: () => void;
  onCloseDestinationsMenu: () => void;
  onNavigateTo: (id: DestinationId) => void;
  onEnterBody: (id: BodyId) => void;
  onOpenMap: () => void;
  onOpenPlanner: () => void;
  onOpenSpaceplane: () => void;
  onOpenJournal: () => void;
  onOpenInquiry: () => void;
}

export function Header({
  activeDestinationId,
  destinationsMenuOpen,
  hidden = false,
  onToggleDestinationsMenu,
  onCloseDestinationsMenu,
  onNavigateTo,
  onEnterBody,
  onOpenMap,
  onOpenPlanner,
  onOpenSpaceplane,
  onOpenJournal,
  onOpenInquiry,
}: HeaderProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!destinationsMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseDestinationsMenu();
    };
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onCloseDestinationsMenu();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, [destinationsMenuOpen, onCloseDestinationsMenu]);

  if (hidden) return null;

  return (
    <header
      ref={menuRef}
      className="fixed inset-x-0 top-0 z-40 h-16 bg-gradient-to-b from-[#030408]/94 via-[#030408]/62 to-transparent"
    >
      <div className="mx-auto flex h-full w-full max-w-[1440px] items-center justify-between gap-8 px-5 md:px-10">
        {/* Zone 1: Single-line Brand Logo & Wordmark */}
        <button
          type="button"
          onClick={() => {
            onCloseDestinationsMenu();
            onNavigateTo('overview');
          }}
          className="flex items-center gap-2.5 text-left text-[#F2F4F8] transition-opacity hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D4A85F]"
          aria-label="Celestial Voyages Home"
        >
          <svg width="24" height="24" viewBox="0 0 28 28" fill="none" aria-hidden="true" className="shrink-0">
            <circle cx="14" cy="14" r="5" stroke="#D4A85F" strokeWidth="1.25" />
            <ellipse
              cx="14"
              cy="14"
              rx="12.5"
              ry="4.5"
              transform="rotate(-24 14 14)"
              stroke="#F2F4F8"
              strokeOpacity="0.82"
              strokeWidth="1.1"
            />
            <circle cx="24" cy="9.5" r="1.4" fill="#D4A85F" />
          </svg>
          <span className="font-display text-xl font-medium tracking-[0.04em] whitespace-nowrap shrink-0">
            Celestial Voyages
          </span>
        </button>

        {/* Zone 2: 4 Clean Single-Line Nav Links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-[13px] font-normal tracking-[0.02em] text-[#C8CFDC]"
        >
          <button
            type="button"
            onClick={onToggleDestinationsMenu}
            aria-expanded={destinationsMenuOpen}
            aria-controls="destinations-dropdown"
            className={`flex items-center gap-1 transition-colors hover:text-white whitespace-nowrap shrink-0 cursor-pointer ${
              destinationsMenuOpen ? 'text-[#E6C68A]' : ''
            }`}
          >
            <span>Destinations</span>
            <ChevronDown
              size={14}
              className={`transition-transform duration-200 ${destinationsMenuOpen ? 'rotate-180' : ''}`}
            />
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseDestinationsMenu();
              onOpenMap();
            }}
            className="transition-colors hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Map
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseDestinationsMenu();
              onOpenPlanner();
            }}
            className="transition-colors hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Planner
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseDestinationsMenu();
              onOpenSpaceplane();
            }}
            className="transition-colors hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Spaceplane
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseDestinationsMenu();
              onOpenJournal();
            }}
            className="transition-colors hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dashboard
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleDestinationsMenu}
            className="md:hidden px-2.5 py-2 text-xs text-[#E0E5EE] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Explore
          </button>
          <button
            type="button"
            onClick={() => {
              onCloseDestinationsMenu();
              onOpenInquiry();
            }}
            className="rounded-md border border-[#D4A85F]/60 bg-[#D4A85F]/12 px-4 py-2 text-xs font-medium tracking-[0.03em] text-[#F2E3C4] transition-colors hover:border-[#D4A85F] hover:bg-[#D4A85F]/24 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Book Tour
          </button>
        </div>
      </div>

      {/* Explore Destinations Slide-Down Directory */}
      {destinationsMenuOpen && (
        <div
          id="destinations-dropdown"
          className="glass-panel mx-auto mt-2 w-[min(940px,calc(100vw-24px))] rounded-xl p-5 md:p-7 animate-subtle-rise"
        >
          <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display text-2xl font-medium text-[#F2F4F8]">
                Explore Destinations
              </h2>
              <p className="text-xs text-[#9AA3B2]">
                Select any planet or moon to travel directly into its environment. Orbits are visually scaled.
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseDestinationsMenu}
              aria-label="Close destinations menu"
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#9AA3B2] hover:bg-white/8 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 md:grid-cols-5">
            {NAV_DESTINATIONS.map((dest) => {
              const isActive = dest.id === activeDestinationId;
              return (
                <button
                  key={dest.id}
                  type="button"
                  onClick={() => {
                    onNavigateTo(dest.id);
                    onCloseDestinationsMenu();
                  }}
                  className={`flex flex-col items-start rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#D4A85F]/55 bg-[#D4A85F]/12'
                      : 'border-white/6 bg-white/[0.02] hover:border-white/18 hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="font-mono-data text-[10px] text-[#9AA3B2]">
                    {String(dest.index).padStart(2, '0')}
                  </span>
                  <span className="mt-0.5 flex items-center gap-2 text-sm font-medium text-[#F2F4F8]">
                    <span
                      className="inline-block h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: dest.accentHex }}
                    />
                    <span className="truncate">{dest.shortLabel}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Direct Moon Shortcuts */}
          <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-3">
            <span className="mr-1.5 text-[11px] text-[#8E98A8]">Selectable Moons:</span>
            {MOONS.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  onEnterBody(m.key);
                  onCloseDestinationsMenu();
                }}
                className="rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-[#DCE1EC] hover:border-[#D4A85F]/60 hover:text-[#F6E4C2] cursor-pointer"
              >
                {m.name}
              </button>
            ))}
          </div>

          {/* Mobile Shortcuts to Map / Planner / Journal */}
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-white/10 pt-3 md:hidden">
            <button
              type="button"
              onClick={() => {
                onCloseDestinationsMenu();
                onOpenMap();
              }}
              className="text-xs text-[#E6C68A]"
            >
              Map
            </button>
            <button
              type="button"
              onClick={() => {
                onCloseDestinationsMenu();
                onOpenPlanner();
              }}
              className="text-xs text-[#E6C68A]"
            >
              Planner
            </button>
            <button
              type="button"
              onClick={() => {
                onCloseDestinationsMenu();
                onOpenSpaceplane();
              }}
              className="text-xs text-[#E6C68A]"
            >
              Spaceplane
            </button>
            <button
              type="button"
              onClick={() => {
                onCloseDestinationsMenu();
                onOpenJournal();
              }}
              className="text-xs text-[#E6C68A]"
            >
              Dashboard
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
