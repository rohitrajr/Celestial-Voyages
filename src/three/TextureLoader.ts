import * as THREE from 'three';
import type { PlanetKey } from '../data/destinations';
import type { BodyId } from '../data/planetsExtended';
import { preloadOrbitalReference, preloadReferenceVista } from '../data/referenceMedia';

/**
 * Coordinates progressive planetary texture upgrades (fast 512px boot →
 * prioritized 2048px/1024px HD upgrade for whichever planet is focused),
 * enforces maximum GPU anisotropic filtering, and preloads orbital +
 * environment reference assets before descent transitions.
 */
export class PlanetTextureManager {
  private queue: PlanetKey[] = [];
  private tasks = new Map<PlanetKey, () => void>();
  private timer: number | null = null;
  private disposed = false;

  public enqueue(key: PlanetKey, task: () => void, highPriority = false): void {
    this.tasks.set(key, task);
    if (highPriority) {
      this.queue.unshift(key);
    } else {
      this.queue.push(key);
    }
  }

  public prioritize(key: PlanetKey): void {
    if (!this.tasks.has(key)) return;
    const idx = this.queue.indexOf(key);
    if (idx > 0) {
      this.queue.splice(idx, 1);
      this.queue.unshift(key);
    }
  }

  public startQueue(onScenePassComplete: () => void, delayMs = 1200): void {
    if (this.disposed || this.queue.length === 0) return;
    const runNext = () => {
      this.timer = null;
      if (this.disposed) return;
      if (typeof document !== 'undefined' && document.hidden) {
        this.startQueue(onScenePassComplete, 1500);
        return;
      }
      const nextKey = this.queue.shift();
      if (nextKey) {
        const task = this.tasks.get(nextKey);
        this.tasks.delete(nextKey);
        if (task) task();
        onScenePassComplete();
      }
      if (this.queue.length > 0) {
        this.startQueue(onScenePassComplete, 520);
      }
    };
    this.timer = window.setTimeout(() => {
      if (this.disposed) return;
      const idleCb = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
      if (typeof idleCb === 'function') {
        idleCb(runNext, { timeout: 900 });
      } else {
        runNext();
      }
    }, delayMs);
  }

  public preloadDestinationAssets(id: BodyId | null): void {
    if (!id) return;
    preloadOrbitalReference(id);
    preloadReferenceVista(id);
  }

  public static enforceMaxAnisotropy(targetScene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
    const maxAniso = Math.max(1, renderer.capabilities.getMaxAnisotropy());
    const visited = new Set<THREE.Texture>();
    const mapKeys = ['map', 'normalMap', 'bumpMap', 'roughnessMap', 'emissiveMap', 'alphaMap', 'metalnessMap'] as const;

    const applyTexture = (tex: unknown) => {
      if (!(tex instanceof THREE.Texture) || visited.has(tex)) return;
      visited.add(tex);
      let changed = false;
      const isMipMapped = tex.generateMipmaps || (Array.isArray(tex.mipmaps) && tex.mipmaps.length > 0);
      if (isMipMapped && tex.minFilter !== THREE.LinearMipmapLinearFilter) {
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        changed = true;
      }
      if (tex.magFilter !== THREE.LinearFilter) {
        tex.magFilter = THREE.LinearFilter;
        changed = true;
      }
      if (tex.anisotropy !== maxAniso) {
        tex.anisotropy = maxAniso;
        changed = true;
      }
      if (changed) {
        tex.needsUpdate = true;
      }
    };

    targetScene.traverse((obj) => {
      const matField = (obj as THREE.Mesh).material;
      if (!matField) return;
      const mats = Array.isArray(matField) ? matField : [matField];
      for (const mat of mats) {
        const rec = mat as unknown as Record<string, unknown>;
        for (const key of mapKeys) {
          applyTexture(rec[key]);
        }
        if (mat instanceof THREE.ShaderMaterial && mat.uniforms) {
          for (const uniform of Object.values(mat.uniforms)) {
            if (uniform) applyTexture(uniform.value);
          }
        }
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.queue = [];
    this.tasks.clear();
  }
}
