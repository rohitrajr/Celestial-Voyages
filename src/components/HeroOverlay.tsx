import { ArrowDown } from 'lucide-react';

interface HeroOverlayProps {
  /** 0 = fully at opening view, 1 = scrolled away */
  opacity: number;
  onStartExplore: () => void;
}

export function HeroOverlay({ opacity, onStartExplore }: HeroOverlayProps) {
  if (opacity <= 0.01) return null;

  return (
    <section
      aria-label="Celestial Voyages Opening"
      style={{
        opacity,
        transform: `translateY(${(1 - opacity) * -28}px)`,
        pointerEvents: opacity > 0.35 ? 'auto' : 'none',
      }}
      className="fixed inset-0 z-20 flex flex-col justify-between px-6 pt-20 pb-28 sm:pb-32 md:px-10 md:pt-[100px] lg:pt-[118px] transition-opacity duration-150"
    >
      {/* Compact centered lockup tucked into the upper black sky so the full Sun-to-Neptune arc stays 100% clear */}
      <div className="mx-auto flex w-full max-w-[920px] flex-col items-center text-center">
        <p className="text-[11px] tracking-[0.14em] text-[#C8CFDC] uppercase">
          Virtual Space Tourism · Solar System Expedition
        </p>
        <h1
          className="font-display mt-2 font-normal leading-[1.05] tracking-[-0.015em] text-[#F5F7FB]"
          style={{
            fontSize: 'clamp(2rem, 3.8vw, 3.4rem)',
            textWrap: 'balance',
          }}
        >
          Discover the Solar System.
        </h1>
        <p className="mt-2 max-w-xl text-xs sm:text-[13px] leading-relaxed text-[#B2BAC8]">
          Private atmospheric flybys and scientific voyages spanning the glowing solar corona to
          the deep sapphire frontier of Neptune.
        </p>
        <p className="mt-2.5 text-[11px] font-medium tracking-[0.18em] text-[#E6C68A] uppercase">
          Presented by Rohitraj
        </p>
      </div>

      {/* Bottom balanced cue & scale disclosure */}
      <div className="mx-auto flex w-full max-w-[1440px] items-end justify-between gap-6">
        <p className="hidden sm:block text-xs tracking-[0.04em] text-[#8F99AA]">
          Overview orbits and planetary radii are artistically scaled and not to scale.
        </p>

        <button
          type="button"
          onClick={onStartExplore}
          className="group flex flex-col items-center gap-2.5 text-[#E5E9F0] transition-opacity hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D4A85F] cursor-pointer sm:ml-auto"
        >
          <span className="text-xs font-medium tracking-[0.12em] text-[#E6C68A]">
            Scroll to Explore
          </span>
          <span className="relative flex h-9 w-[1px] overflow-hidden bg-white/15">
            <span className="animate-scroll-cue absolute inset-x-0 top-0 h-5 bg-[#D4A85F]" />
          </span>
          <ArrowDown
            size={13}
            className="text-[#D4A85F] transition-transform duration-200 group-hover:translate-y-0.5"
          />
        </button>
      </div>
    </section>
  );
}
