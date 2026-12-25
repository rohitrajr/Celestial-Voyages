import { Camera, X } from 'lucide-react';

interface PhotoModeBarProps {
  visible: boolean;
  exposure: number;
  onChangeExposure: (val: number) => void;
  onCapture: () => void;
  onExit: () => void;
}

export function PhotoModeBar({
  visible,
  exposure,
  onChangeExposure,
  onCapture,
  onExit,
}: PhotoModeBarProps) {
  if (!visible) return null;

  return (
    <div
      className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-xl border border-white/16 bg-[#07090F]/88 px-5 py-3 animate-subtle-rise"
      role="region"
      aria-label="Photography Mode Controls"
    >
      <div className="flex items-center gap-2.5 text-xs text-[#C8CFDC]">
        <label htmlFor="photo-exposure" className="whitespace-nowrap">
          Exposure
        </label>
        <input
          id="photo-exposure"
          type="range"
          min={0.6}
          max={1.7}
          step={0.05}
          value={exposure}
          onChange={(e) => onChangeExposure(Number(e.target.value))}
          className="w-28 accent-[#D4A85F]"
        />
        <span className="font-mono-data w-9 text-[#E6C68A]">{exposure.toFixed(2)}</span>
      </div>

      <button
        type="button"
        onClick={onCapture}
        className="flex items-center gap-1.5 rounded-md bg-[#D4A85F] px-4 py-2 text-xs font-medium text-[#07090F] hover:opacity-90 cursor-pointer whitespace-nowrap"
      >
        <Camera size={13} />
        <span>Capture PNG</span>
      </button>

      <button
        type="button"
        onClick={onExit}
        className="flex items-center gap-1 rounded-md border border-white/15 px-3 py-2 text-xs text-[#E5E9F0] hover:text-white cursor-pointer whitespace-nowrap"
      >
        <X size={13} />
        <span>Exit</span>
      </button>
    </div>
  );
}
