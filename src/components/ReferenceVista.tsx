import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type { ReferenceVistaSpec } from '../data/referenceMedia';
import type { EnvironmentState } from '../three/environmentScene';

export interface ReferenceVistaHandle {
  capturePng: (exposure?: number) => string | null;
}

interface ReferenceVistaProps {
  spec: ReferenceVistaSpec;
  envState: EnvironmentState;
  exposure: number;
  resetSignal: number;
  onZoomDelta?: (delta: number) => void;
  onAscendToOrbit?: () => void;
  onLoadError?: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

function makeParticles(count: number, effect: ReferenceVistaSpec['effect']): Particle[] {
  const out: Particle[] = [];
  let s = 1337;
  const rand = () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    if (effect === 'dust') {
      out.push({
        x: rand(),
        y: 0.2 + rand() * 0.8,
        vx: 0.04 + rand() * 0.09,
        vy: (rand() - 0.5) * 0.015,
        size: 1.0 + rand() * 2.4,
        alpha: 0.16 + rand() * 0.35,
        phase: rand() * Math.PI * 2,
      });
    } else if (effect === 'wind') {
      out.push({
        x: rand(),
        y: 0.1 + rand() * 0.85,
        vx: 0.22 + rand() * 0.36,
        vy: -0.02 + rand() * 0.04,
        size: 16 + rand() * 44,
        alpha: 0.08 + rand() * 0.18,
        phase: rand() * Math.PI * 2,
      });
    } else if (effect === 'embers') {
      out.push({
        x: rand(),
        y: rand(),
        vx: (rand() - 0.5) * 0.025,
        vy: -(0.04 + rand() * 0.09),
        size: 1.2 + rand() * 2.8,
        alpha: 0.22 + rand() * 0.52,
        phase: rand() * Math.PI * 2,
      });
    } else if (effect === 'stars') {
      out.push({
        x: rand(),
        y: rand() * 0.44,
        vx: 0,
        vy: 0,
        size: 0.8 + rand() * 1.6,
        alpha: 0.25 + rand() * 0.55,
        phase: rand() * Math.PI * 2,
      });
    } else if (effect === 'rings') {
      // Sparkling icy particles drifting smoothly along Saturn's arched upper ring curve
      out.push({
        x: rand(),
        y: rand(),
        vx: 0.03 + rand() * 0.07,
        vy: 0,
        size: 1.0 + rand() * 2.1,
        alpha: 0.25 + rand() * 0.55,
        phase: rand() * Math.PI * 2,
      });
    } else {
      out.push({
        x: rand(),
        y: rand(),
        vx: 0.015 + rand() * 0.03,
        vy: (rand() - 0.5) * 0.01,
        size: 1.2 + rand() * 2.2,
        alpha: 0.08 + rand() * 0.18,
        phase: rand() * Math.PI * 2,
      });
    }
  }
  return out;
}

/**
 * Computes clamped translation offsets so the scaled reference image always covers
 * the entire viewport (no black borders) while keeping the bottom-right sparkle
 * watermark strictly cropped outside the visible right/bottom edges.
 */
function computeClampedTransform(
  w: number,
  h: number,
  zoomScale: number,
  desiredPanX: number,
  desiredPanY: number
): { tx: number; ty: number; minX: number; maxX: number; minY: number; maxY: number } {
  // Positive tx shifts image RIGHT (crops right edge where watermark sits).
  // Positive ty shifts image DOWN (crops bottom edge where watermark sits).
  const extraX = Math.max(0, w * (zoomScale - 1) * 0.5);
  const extraY = Math.max(0, h * (zoomScale - 1) * 0.5);
  const watermarkCropX = Math.min(extraX, w * 0.055);
  const watermarkCropY = Math.min(extraY, h * 0.055);

  const minX = -extraX + watermarkCropX * 1.15;
  const maxX = extraX;
  const minY = -extraY + watermarkCropY * 1.15;
  const maxY = extraY;

  const tx = Math.max(minX, Math.min(maxX, watermarkCropX + desiredPanX));
  const ty = Math.max(minY, Math.min(maxY, watermarkCropY + desiredPanY));

  return { tx, ty, minX, maxX, minY, maxY };
}

export const ReferenceVista = forwardRef<ReferenceVistaHandle, ReferenceVistaProps>(
  function ReferenceVista(
    { spec, envState, exposure, resetSignal, onZoomDelta, onAscendToOrbit, onLoadError },
    ref
  ) {
    const imgRef = useRef<HTMLImageElement | null>(null);
    const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);

    const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
    const isLoaded = loadedSrc === spec.src;

    // Interactive pan + parallax state kept in refs for silky 60fps updates
    const dragRef = useRef({ active: false, lastX: 0, lastY: 0 });
    const panRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });
    const parallaxRef = useRef({ x: 0, y: 0 });
    const envRef = useRef(envState);
    const specRef = useRef(spec);
    envRef.current = envState;
    specRef.current = spec;

    // Immediately detect cached images before paint so opacity never gets stuck at 0
    useLayoutEffect(() => {
      panRef.current = { x: 0, y: 0, targetX: 0, targetY: 0 };
      const img = imgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        setLoadedSrc(spec.src);
      }
    }, [spec.src]);

    useLayoutEffect(() => {
      panRef.current.targetX = 0;
      panRef.current.targetY = 0;
    }, [resetSignal]);

    // Compute exact daytime/dusk lighting parameters from timeOfDay slider
    const sunAngle = envState.timeOfDay * Math.PI * 2 - Math.PI * 0.5;
    const elevation = Math.sin(sunAngle); // -1 midnight .. +1 noon
    const dayFactor = Math.max(0, Math.min(1, (elevation + 0.18) / 0.95));
    const twilight = Math.exp(-Math.pow((elevation + 0.04) * 5.0, 2));
    const nightAlpha = (1 - dayFactor) * spec.maxNightDarken;
    const weatherNorm = envState.weatherValue / 100;
    const hazeAlpha =
      spec.effect === 'dust'
        ? weatherNorm * 0.34
        : spec.effect === 'haze'
          ? weatherNorm * 0.28
          : spec.effect === 'wind'
            ? weatherNorm * 0.18
            : 0;

    // Preserve original colors & lighting faithfully around default daylight exposure
    const brightness = Math.max(0.55, Math.min(1.32, (exposure / 1.08) * (0.86 + dayFactor * 0.16)));

    useImperativeHandle(ref, () => ({
      capturePng: (overrideExp?: number) => {
        const img = imgRef.current;
        const container = containerRef.current;
        if (!img || !img.complete || img.naturalWidth === 0 || !container) return null;

        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const out = document.createElement('canvas');
        out.width = Math.round(w * dpr);
        out.height = Math.round(h * dpr);
        const ctx = out.getContext('2d');
        if (!ctx) return null;

        ctx.scale(dpr, dpr);
        ctx.fillStyle = '#030408';
        ctx.fillRect(0, 0, w, h);

        // Match exact crop + zoom + positive watermark-hiding bias used on screen
        const zoomScale = spec.baseCropScale * Math.max(1, 1.8 - envRef.current.zoomFactor * 0.8);
        const coverScale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoomScale;
        const drawW = img.naturalWidth * coverScale;
        const drawH = img.naturalHeight * coverScale;

        const { tx, ty } = computeClampedTransform(
          w,
          h,
          zoomScale,
          panRef.current.x,
          panRef.current.y
        );
        const baseLeft = (w - drawW) * 0.5 + tx;
        const baseTop = (h - drawH) * 0.5 + ty;

        const exp = overrideExp ?? exposure;
        ctx.filter = `brightness(${Math.max(0.55, Math.min(1.32, (exp / 1.08) * (0.86 + dayFactor * 0.16))).toFixed(2)})`;
        ctx.drawImage(img, baseLeft, baseTop, drawW, drawH);
        ctx.filter = 'none';

        if (hazeAlpha > 0.01) {
          ctx.fillStyle = spec.atmosphereHex;
          ctx.globalAlpha = hazeAlpha;
          ctx.fillRect(0, 0, w, h);
        }
        if (nightAlpha > 0.01) {
          ctx.fillStyle = spec.nightHex;
          ctx.globalAlpha = nightAlpha;
          ctx.fillRect(0, 0, w, h);
        }
        ctx.globalAlpha = 1;

        if (fxCanvasRef.current) {
          ctx.drawImage(fxCanvasRef.current, 0, 0, w, h);
        }

        return out.toDataURL('image/png');
      },
    }));

    // Live 60fps atmospheric particle & transform animation loop
    useLayoutEffect(() => {
      const fx = fxCanvasRef.current;
      const img = imgRef.current;
      const container = containerRef.current;
      if (!fx || !container) return;

      const ctx = fx.getContext('2d');
      if (!ctx) return;

      const particles = makeParticles(
        spec.effect === 'wind' ? 75 : spec.effect === 'stars' ? 95 : 85,
        spec.effect
      );

      let raf = 0;
      let simTime = 0;
      let last = performance.now();
      let flashTimer = 1.6;
      let flashAlpha = 0;

      const resize = () => {
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        fx.width = Math.round(w * dpr);
        fx.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resize();
      window.addEventListener('resize', resize);

      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;

        const st = envRef.current;
        const curSpec = specRef.current;
        const animate = !st.paused && !st.reducedMotion;
        if (animate) simTime += dt;

        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);

        const zoomScale = curSpec.baseCropScale * Math.max(1, 1.8 - st.zoomFactor * 0.8);
        const maxDriftX = w * (zoomScale - 1) * 0.25;
        const maxDriftY = h * (zoomScale - 1) * 0.22;

        if (st.viewMode === 'cinematic' && animate) {
          panRef.current.targetX = Math.sin(simTime * 0.14) * Math.min(28, maxDriftX);
          panRef.current.targetY = Math.cos(simTime * 0.1) * Math.min(14, maxDriftY);
        }

        panRef.current.x += (panRef.current.targetX - panRef.current.x) * Math.min(1, dt * 6);
        panRef.current.y += (panRef.current.targetY - panRef.current.y) * Math.min(1, dt * 6);

        const px = st.cursorLook && !st.reducedMotion ? -parallaxRef.current.x * 16 : 0;
        const py = st.cursorLook && !st.reducedMotion ? -parallaxRef.current.y * 10 : 0;

        const { tx, ty } = computeClampedTransform(
          w,
          h,
          zoomScale,
          panRef.current.x + px,
          panRef.current.y + py
        );

        if (img) {
          img.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${zoomScale.toFixed(3)})`;
        }

        // Draw dynamic atmospheric FX canvas
        ctx.clearRect(0, 0, w, h);
        const wNorm = st.weatherValue / 100;
        const sAngle = st.timeOfDay * Math.PI * 2 - Math.PI * 0.5;
        const elev = Math.sin(sAngle);
        const dayF = Math.max(0, Math.min(1, (elev + 0.18) / 0.95));

        if (curSpec.effect === 'dust') {
          ctx.fillStyle = 'rgba(226, 174, 140, 1)';
          const speedMult = 0.35 + wNorm * 1.45;
          // Occasional simulated dust-storm veil wave sweeping across the desert horizon
          const stormPulse = Math.max(0, Math.sin(simTime * 0.28) - 0.35) * (0.25 + wNorm * 0.75);
          if (stormPulse > 0.02) {
            const bandX = ((simTime * 0.09) % 1.4 - 0.2) * w;
            const stormGrad = ctx.createLinearGradient(bandX - w * 0.3, 0, bandX + w * 0.3, 0);
            stormGrad.addColorStop(0, 'rgba(204,132,96,0)');
            stormGrad.addColorStop(0.5, `rgba(204,132,96,${(stormPulse * 0.28).toFixed(3)})`);
            stormGrad.addColorStop(1, 'rgba(204,132,96,0)');
            ctx.globalAlpha = 1;
            ctx.fillStyle = stormGrad;
            ctx.fillRect(0, h * 0.25, w, h * 0.75);
          }
          ctx.fillStyle = 'rgba(226, 174, 140, 1)';
          for (const p of particles) {
            if (animate) {
              p.x = (p.x + p.vx * dt * speedMult) % 1;
              p.y += p.vy * dt + Math.sin(simTime * 1.2 + p.phase) * 0.0004;
            }
            ctx.globalAlpha = p.alpha * (0.3 + wNorm * 0.85) * Math.max(0.25, dayF);
            ctx.beginPath();
            ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (curSpec.effect === 'wind') {
          ctx.strokeStyle = 'rgba(218, 236, 255, 1)';
          ctx.lineCap = 'round';
          const speedMult = 0.35 + wNorm * 1.6;
          for (const p of particles) {
            if (animate) {
              p.x = (p.x + p.vx * dt * speedMult) % 1.15;
              p.y += p.vy * dt * 0.2;
              if (p.y < 0.05) p.y = 0.9;
              if (p.y > 0.95) p.y = 0.1;
            }
            const sx = (p.x - 0.1) * w;
            const sy = p.y * h;
            ctx.lineWidth = 1.25;
            ctx.globalAlpha = p.alpha * (0.28 + wNorm * 0.92);
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx + p.size * (0.6 + wNorm * 0.9), sy - p.size * 0.08);
            ctx.stroke();
          }
        } else if (curSpec.effect === 'rings') {
          // Saturn: gentle golden cloud layer drift + sparkling ice glints sweeping along upper arched rings
          const hazeShift = Math.sin(simTime * 0.22) * w * 0.04;
          const cloudGrad = ctx.createLinearGradient(0, h * 0.45, 0, h);
          cloudGrad.addColorStop(0, 'rgba(232,212,164,0)');
          cloudGrad.addColorStop(0.55, `rgba(232,212,164,${(0.06 + wNorm * 0.06).toFixed(3)})`);
          cloudGrad.addColorStop(1, 'rgba(216,188,128,0.03)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = cloudGrad;
          ctx.fillRect(hazeShift - 20, h * 0.45, w + 40, h * 0.55);

          ctx.fillStyle = '#fff5da';
          for (const p of particles) {
            if (animate) {
              p.x = (p.x + p.vx * dt * (0.4 + wNorm * 0.9)) % 1;
            }
            // Trace upper diagonal arched ring sweep from bottom-left horizon toward upper-right sky
            const u = p.x;
            const arcOffset = (p.y - 0.5) * 0.18;
            const rx = (0.14 + u * 0.62 + arcOffset * 0.4) * w;
            const ry = (0.44 - Math.sin(u * Math.PI * 0.72) * 0.46 + arcOffset) * h;
            const twinkle = 0.45 + 0.55 * Math.sin(simTime * 2.6 + p.phase);
            ctx.globalAlpha = p.alpha * twinkle * (0.28 + wNorm * 0.72);
            ctx.beginPath();
            ctx.arc(rx, ry, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (curSpec.effect === 'haze') {
          // Uranus: calm pale cyan high-altitude atmospheric bands drifting across the cloud sea
          const shift = Math.sin(simTime * 0.18) * 32;
          for (let band = 0; band < 3; band++) {
            const by = h * (0.46 + band * 0.14);
            const grad = ctx.createLinearGradient(0, by - 28, 0, by + 28);
            grad.addColorStop(0, 'rgba(164, 224, 232, 0)');
            grad.addColorStop(0.5, `rgba(196, 238, 244, ${(0.05 + wNorm * 0.08).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(164, 224, 232, 0)');
            ctx.globalAlpha = 1;
            ctx.fillStyle = grad;
            ctx.fillRect(shift * (band + 1) * 0.4 - 40, by - 28, w + 80, 56);
          }
        } else if (curSpec.effect === 'embers') {
          // Sun: subtle pulsing coronal glow + rising plasma embers
          const pulse = 0.06 + 0.04 * Math.sin(simTime * 1.4);
          const sunGlow = ctx.createRadialGradient(w * 0.36, h * 0.44, 0, w * 0.36, h * 0.44, w * 0.34);
          sunGlow.addColorStop(0, `rgba(255, 198, 92, ${(pulse * (0.6 + wNorm * 0.8)).toFixed(3)})`);
          sunGlow.addColorStop(1, 'rgba(255, 112, 24, 0)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = sunGlow;
          ctx.fillRect(0, 0, w, h);

          const speedMult = 0.5 + wNorm * 1.2;
          for (const p of particles) {
            if (animate) {
              p.y += p.vy * dt * speedMult;
              p.x += Math.sin(simTime * 1.5 + p.phase) * 0.0004;
              if (p.y < -0.05) {
                p.y = 1.05;
                p.x = (p.x + 0.37) % 1;
              }
            }
            ctx.fillStyle = p.alpha > 0.45 ? '#ffe6a8' : '#ff9438';
            ctx.globalAlpha = p.alpha * (0.4 + wNorm * 0.65);
            ctx.beginPath();
            ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (curSpec.effect === 'lightning') {
          // Jupiter: warm overhead god-ray shimmer + swirling golden storm lightning flashes
          const rayAlpha = (0.04 + 0.03 * Math.sin(simTime * 0.8)) * Math.max(0.2, dayF);
          const rayGrad = ctx.createRadialGradient(w * 0.52, -h * 0.05, 0, w * 0.52, h * 0.2, w * 0.48);
          rayGrad.addColorStop(0, `rgba(255, 232, 178, ${rayAlpha.toFixed(3)})`);
          rayGrad.addColorStop(1, 'rgba(255, 198, 112, 0)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = rayGrad;
          ctx.fillRect(0, 0, w, h);

          if (animate) {
            flashTimer -= dt * (0.45 + wNorm * 1.15);
            if (flashTimer <= 0) {
              flashAlpha = 0.22 + wNorm * 0.45;
              flashTimer = 1.8 + Math.abs(Math.sin(simTime * 3.7)) * 3.4;
            }
            flashAlpha = Math.max(0, flashAlpha - dt * 1.8);
          }
          if (flashAlpha > 0.01) {
            const grad = ctx.createRadialGradient(w * 0.8, h * 0.46, 0, w * 0.8, h * 0.46, w * 0.32);
            grad.addColorStop(0, `rgba(255, 224, 168, ${flashAlpha.toFixed(3)})`);
            grad.addColorStop(0.5, `rgba(255, 168, 92, ${(flashAlpha * 0.35).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(255, 168, 92, 0)');
            ctx.globalAlpha = 1;
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);
          }
        } else if (curSpec.effect === 'aurora') {
          // Earth: subtle sunlit river shimmer along center valley + gentle upper cloud drift + night aurora
          if (dayF > 0.25) {
            ctx.fillStyle = 'rgba(220, 244, 255, 1)';
            for (let i = 0; i < 18; i++) {
              const t = i / 18;
              const rx = w * (0.48 + Math.sin(t * 7.2) * 0.032 + Math.sin(simTime * 1.6 + i) * 0.008);
              const ry = h * (0.64 + t * 0.32);
              const glint = Math.max(0, Math.sin(simTime * 2.4 + i * 1.9));
              ctx.globalAlpha = glint * 0.16 * dayF;
              ctx.fillRect(rx - 6, ry, 12, 1.8);
            }
            const cloudDrift = ((simTime * 8) % (w * 0.6)) - w * 0.3;
            const cGrad = ctx.createRadialGradient(w * 0.45 + cloudDrift, h * 0.18, 0, w * 0.45 + cloudDrift, h * 0.18, w * 0.26);
            cGrad.addColorStop(0, `rgba(255,255,255,${(0.06 * (0.3 + wNorm * 0.9)).toFixed(3)})`);
            cGrad.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.globalAlpha = 1;
            ctx.fillStyle = cGrad;
            ctx.fillRect(0, 0, w, h * 0.42);
          }
          const auroraAmt = (st.secondaryWeatherValue / 100) * Math.max(0, 1 - dayF * 1.15);
          if (auroraAmt > 0.03) {
            ctx.globalAlpha = 1;
            for (let band = 0; band < 3; band++) {
              const grad = ctx.createLinearGradient(0, h * 0.05, 0, h * 0.42);
              grad.addColorStop(0, 'rgba(46, 232, 148, 0)');
              grad.addColorStop(
                0.45,
                `rgba(${band === 1 ? '122, 92, 240' : '46, 232, 148'}, ${(auroraAmt * 0.24).toFixed(3)})`
              );
              grad.addColorStop(1, 'rgba(46, 232, 148, 0)');
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.moveTo(0, h * 0.42);
              for (let x = 0; x <= w; x += 28) {
                const wave =
                  Math.sin(x * 0.006 + simTime * (0.45 + band * 0.14) + band * 2.1) * 26 +
                  Math.cos(x * 0.014 - simTime * 0.32) * 12;
                ctx.lineTo(x, h * (0.14 + band * 0.04) + wave);
              }
              ctx.lineTo(w, h * 0.42);
              ctx.closePath();
              ctx.fill();
            }
          }
        } else if (curSpec.effect === 'stars') {
          // Moon: airless pitch-black starry sky with subtle twinkle only (no wind or dust)
          ctx.fillStyle = '#eaf2ff';
          for (const p of particles) {
            const twinkle = 0.6 + 0.4 * Math.sin(simTime * 2.0 + p.phase);
            ctx.globalAlpha = p.alpha * twinkle;
            ctx.beginPath();
            ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      };

      raf = requestAnimationFrame(frame);
      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', resize);
      };
    }, [spec.effect, spec.src]);

    return (
      <div
        ref={containerRef}
        className={`fixed inset-0 z-10 overflow-hidden select-none touch-none ${
          isLoaded ? 'bg-[#030408]' : 'bg-transparent'
        }`}
        style={{ cursor: 'grab' }}
        onPointerDown={(e) => {
          dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
          (e.currentTarget as HTMLDivElement).style.cursor = 'grabbing';
        }}
        onPointerMove={(e) => {
          const w = Math.max(1, window.innerWidth);
          const h = Math.max(1, window.innerHeight);
          parallaxRef.current.x = (e.clientX / w - 0.5) * 2;
          parallaxRef.current.y = (e.clientY / h - 0.5) * 2;
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.lastX;
          const dy = e.clientY - dragRef.current.lastY;
          dragRef.current.lastX = e.clientX;
          dragRef.current.lastY = e.clientY;
          panRef.current.targetX += dx * 0.85;
          panRef.current.targetY += dy * 0.65;
        }}
        onPointerUp={(e) => {
          dragRef.current.active = false;
          (e.currentTarget as HTMLDivElement).style.cursor = 'grab';
        }}
        onPointerLeave={(e) => {
          dragRef.current.active = false;
          (e.currentTarget as HTMLDivElement).style.cursor = 'grab';
        }}
        onWheel={(e) => {
          // Scroll up past wide zoom-out limit smoothly ascends back to orbit around the 3D globe
          if (e.deltaY < 0 && envRef.current.zoomFactor >= 1.43 && onAscendToOrbit) {
            onAscendToOrbit();
            return;
          }
          if (!onZoomDelta) return;
          // Scroll down moves camera forward (zoom in -> smaller zoomFactor), scroll up moves backward
          onZoomDelta(e.deltaY > 0 ? -0.08 : 0.08);
        }}
      >
        <img
          ref={imgRef}
          src={spec.src}
          alt={spec.label}
          draggable={false}
          decoding="async"
          onLoad={() => setLoadedSrc(spec.src)}
          onError={() => onLoadError?.()}
          className={`h-full w-full object-cover transition-opacity duration-300 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            transformOrigin: 'center center',
            filter: `brightness(${brightness.toFixed(2)})`,
            willChange: 'transform',
          }}
        />

        {/* Atmospheric Weather & Twilight Grading Overlay (only once vista image is painted) */}
        {isLoaded && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundColor: spec.atmosphereHex,
                opacity: hazeAlpha,
              }}
            />
            {twilight > 0.04 && spec.maxNightDarken > 0.3 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, rgba(224,120,62,0.22) 0%, rgba(196,98,58,0.12) 45%, rgba(0,0,0,0) 80%)',
                  opacity: twilight * 0.85,
                }}
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundColor: spec.nightHex,
                opacity: nightAlpha,
              }}
            />
          </>
        )}

        {/* Live Atmospheric Particle / Aurora / Lightning / Wind Layer */}
        <canvas
          ref={fxCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      </div>
    );
  }
);
