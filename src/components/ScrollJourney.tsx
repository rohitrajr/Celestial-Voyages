export type JourneyStageId = 1 | 2 | 3 | 4 | 5;

interface ScrollJourneyProps {
  stage: JourneyStageId;
  activeName: string;
  onJumpOverview: () => void;
  onJumpOrbital: () => void;
  onJumpEnvironment: () => void;
  canEnterBody: boolean;
  hidden?: boolean;
}

const STAGES: Array<{ id: JourneyStageId; label: string }> = [
  { id: 1, label: 'Solar System' },
  { id: 2, label: 'Approach' },
  { id: 3, label: 'Orbital View' },
  { id: 4, label: 'Descent' },
  { id: 5, label: 'Environment' },
];

/**
 * Displays the live 5-stage journey sequence from heliocentric Solar System
 * through orbital globe inspection, descent, and full-screen environment vista.
 */
export function ScrollJourney({
  stage,
  activeName,
  onJumpOverview,
  onJumpOrbital,
  onJumpEnvironment,
  canEnterBody,
  hidden = false,
}: ScrollJourneyProps) {
  if (hidden) return null;

  const handleStageClick = (id: JourneyStageId) => {
    if (id === 1) onJumpOverview();
    else if (id === 2 || id === 3) onJumpOrbital();
    else if ((id === 4 || id === 5) && canEnterBody) onJumpEnvironment();
  };

  return (
    <nav
      aria-label="Orbital to Environment Journey"
      className="fixed left-1/2 top-[68px] z-30 hidden -translate-x-1/2 items-center gap-1 rounded-full border border-white/12 bg-[#07090F]/84 px-2.5 py-1.5 lg:flex"
    >
      {STAGES.map((item, idx) => {
        const active = item.id === stage;
        const passed = item.id < stage;
        const disabled = (item.id === 4 || item.id === 5) && !canEnterBody;
        return (
          <div key={item.id} className="flex items-center">
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleStageClick(item.id)}
              title={active ? `${item.label}: ${activeName}` : `Jump to ${item.label}`}
              className={`rounded-full px-2.5 py-0.5 text-[10px] tracking-[0.06em] transition-colors cursor-pointer whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-35 ${
                active
                  ? 'bg-[#D4A85F]/24 font-medium text-[#F7E7C6]'
                  : passed
                    ? 'text-[#D4A85F]/80 hover:text-white'
                    : 'text-[#8E98A8] hover:text-white'
              }`}
            >
              {item.label}
            </button>
            {idx < STAGES.length - 1 && (
              <span
                aria-hidden="true"
                className={`mx-0.5 h-px w-3 ${passed ? 'bg-[#D4A85F]/55' : 'bg-white/14'}`}
              />
            )}
          </div>
        );
      })}
    </nav>
  );
}
