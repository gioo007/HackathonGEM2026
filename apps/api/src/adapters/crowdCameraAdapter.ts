import {
  SEED_CROWD_HEATMAPS,
  SEED_GALLERIES,
  type CrowdHeatmapPreset,
  type CrowdHeatmapPresetId,
  type CrowdHeatmapSnapshot,
  type CrowdReading,
} from '@gem/shared';

/**
 * Production integration contract (Section 3 & 6.1):
 * GEM's traffic camera system supplies ready-to-use indoor heatmaps.
 * For the hackathon MVP we serve hardcoded heatmap snapshots (no live camera connection);
 * production swaps this provider for GEM's CCTV heatmap endpoint with zero route-engine changes.
 */
export interface CrowdCameraProvider {
  getActiveHeatmap(): CrowdHeatmapSnapshot;
  listPresets(): Array<Pick<CrowdHeatmapPreset, 'preset_id' | 'label' | 'description'>>;
  setActivePreset(presetId: CrowdHeatmapPresetId): CrowdHeatmapSnapshot;
  getGalleryDensity(galleryId: string): CrowdReading;
  getAllLiveDensities(): CrowdReading[];
}

/**
 * OWNER: Backend Dev B (V3: Hardcoded Ready-to-Use Crowd Camera Heatmaps)
 * TODO (Dev B): Refine hotspot coordinates/radii against the final SVG floor plan
 * and add any extra demo presets needed for the live pitch.
 */
class HardcodedGemHeatmapProvider implements CrowdCameraProvider {
  private activePresetId: CrowdHeatmapPresetId = 'normal_morning';

  private getPreset(presetId: CrowdHeatmapPresetId): CrowdHeatmapPreset {
    return (
      SEED_CROWD_HEATMAPS.find((p) => p.preset_id === presetId) ?? SEED_CROWD_HEATMAPS[0]!
    );
  }

  getActiveHeatmap(): CrowdHeatmapSnapshot {
    const preset = this.getPreset(this.activePresetId);
    return {
      preset_id: preset.preset_id,
      label: preset.label,
      camera_source: 'hardcoded_gem_heatmap',
      updated_at: new Date().toISOString(),
      galleries: preset.galleries,
      hotspots: preset.hotspots,
    };
  }

  listPresets(): Array<Pick<CrowdHeatmapPreset, 'preset_id' | 'label' | 'description'>> {
    return SEED_CROWD_HEATMAPS.map(({ preset_id, label, description }) => ({
      preset_id,
      label,
      description,
    }));
  }

  setActivePreset(presetId: CrowdHeatmapPresetId): CrowdHeatmapSnapshot {
    const exists = SEED_CROWD_HEATMAPS.some((p) => p.preset_id === presetId);
    this.activePresetId = exists ? presetId : 'normal_morning';
    return this.getActiveHeatmap();
  }

  getGalleryDensity(galleryId: string): CrowdReading {
    const preset = this.getPreset(this.activePresetId);
    const entry = preset.galleries[galleryId];
    const gallery = SEED_GALLERIES.find((g) => g.gallery_id === galleryId);
    const density = entry?.density ?? gallery?.base_crowd_density ?? 0.35;
    const level =
      entry?.level ?? (density >= 0.75 ? 'high' : density >= 0.45 ? 'moderate' : 'low');

    return {
      gallery_id: galleryId,
      density,
      level,
      camera_source: 'hardcoded_gem_heatmap',
      updated_at: new Date().toISOString(),
    };
  }

  getAllLiveDensities(): CrowdReading[] {
    return SEED_GALLERIES.map((g) => this.getGalleryDensity(g.gallery_id));
  }
}

export const crowdCameraAdapter: CrowdCameraProvider = new HardcodedGemHeatmapProvider();
