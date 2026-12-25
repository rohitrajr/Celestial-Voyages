interface FinalViewOverlayProps {
  visible: boolean;
  onReturnOverview: () => void;
  onOpenInquiry: () => void;
}

export function FinalViewOverlay({
  visible,
  onReturnOverview,
  onOpenInquiry,
}: FinalViewOverlayProps) {
  if (!visible) return null;

  return (
    <section
      aria-label="Solar System Finale"
      className="fixed inset-x-0 bottom-28 z-25 flex justify-center px-6 animate-subtle-rise"
    >
      <div className="glass-panel max-w-xl rounded-xl p-6 text-center md:p-8">
        <p className="text-[11px] tracking-[0.14em] text-[#E6C68A]">
          End of Grand Tour · 30+ AU Perspective
        </p>
        <h2
          className="font-display mt-2 text-3xl font-normal leading-tight text-[#F5F7FB] md:text-4xl"
          style={{ textWrap: 'balance' }}
        >
          Eight worlds, one luminous horizon.
        </h2>
        <p className="mt-2.5 text-xs leading-relaxed text-[#B2BAC8] md:text-sm">
          Return to the opening view or request a fictional expedition preview tailored to your
          preferred orbital destinations.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenInquiry}
            className="rounded-md bg-[#D4A85F] px-5 py-2.5 text-xs font-medium tracking-[0.02em] text-[#07090F] transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A85F]"
          >
            Reserve Preview
          </button>
          <button
            type="button"
            onClick={onReturnOverview}
            className="rounded-md border border-white/16 bg-white/[0.04] px-5 py-2.5 text-xs font-medium text-[#E5E9F0] transition-colors hover:border-white/30 hover:bg-white/[0.08] cursor-pointer whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4A85F]"
          >
            Return to Opening View
          </button>
        </div>
        <p className="mt-5 border-t border-white/10 pt-3.5 text-[11px] tracking-[0.16em] text-[#E6C68A]/90 uppercase">
          Presented by Rohitraj
        </p>
      </div>
    </section>
  );
}
