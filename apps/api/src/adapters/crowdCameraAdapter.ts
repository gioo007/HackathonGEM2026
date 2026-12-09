import { SEED_GALLERIES, type CrowdReading } from '@gem/shared';

/**
 * Clean production integration contract (Section 3 & 6.1):
 * Hackathon MVP runs on simulated GEM camera curves + live presenter spike override;
 * production swaps in GEM's CCTV/computer-vision crowd density API without touching routing logic.
 */
export interface CrowdCameraProvider {
  getGalleryDensity(galleryId: string): CrowdReading;
  getAllLiveDensities(): CrowdReading[];
  spikeGalleryCrowd(galleryId: string, density?: number): CrowdReading;
  resetOverrides(): void;
}

function classifyDensity(density: number): 'low' | 'moderate' | 'high' {
  if (density >= 0.75) return 'high';
  if (density >= 0.45) return 'moderate';
  return 'low';
}

/**
 * OWNER: Backend Dev B (V3: GEM Traffic Camera Crowd Integration)
 * TODO (Dev B): Refine hourly curve simulation (morning calm -> midday peak -> sunset wave)
 * and expose optional webhook/polling hook for live GEM CCTV JSON feed.
 */
class SimulatedGemCrowdCameraAdapter implements CrowdCameraProvider {
  private readonly overrides = new Map<string, number>();

  private getHourlyMultiplier(): number {
    const hour = new Date().getHours();
    // Typical museum crowd curve: quieter early morning & late evening, busier 11:00-15:00
    if (hour >= 11 && hour <= 15) return 1.12;
    if (hour < 10 || hour >= 18) return 0.78;
    return 1.0;
  }

  getGalleryDensity(galleryId: string): CrowdReading {
    const gallery = SEED_GALLERIES.find((g) => g.gallery_id === galleryId);
    const base = gallery?.base_crowd_density ?? 0.35;
    const override = this.overrides.get(galleryId);

    const density =
      override !== undefined
        ? Math.max(0, Math.min(1, override))
        : Math.max(0.05, Math.min(0.95, Number((base * this.getHourlyMultiplier()).toFixed(2))));

    return {
      gallery_id: galleryId,
      density,
      level: classifyDensity(density),
      camera_source: 'simulated_gem_cctv',
      updated_at: new Date().toISOString(),
      is_spiked: override !== undefined,
    };
  }

  getAllLiveDensities(): CrowdReading[] {
    return SEED_GALLERIES.map((g) => this.getGalleryDensity(g.gallery_id));
  }

  spikeGalleryCrowd(galleryId: string, density = 0.92): CrowdReading {
    const clamped = Math.max(0, Math.min(1, density));
    this.overrides.set(galleryId, clamped);
    return this.getGalleryDensity(galleryId);
  }

  resetOverrides(): void {
    this.overrides.clear();
  }
}

export const crowdCameraAdapter: CrowdCameraProvider = new SimulatedGemCrowdCameraAdapter();
