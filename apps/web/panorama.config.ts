/**
 * Single source of configuration for the 360° panorama pipeline.
 * This is the ONLY file in the repository that declares the panorama input folder path.
 * Chosen by scanning the repository for the folder containing the most 2:1 equirectangular JPEGs (8/8 valid 4160x2080).
 */
export const PANORAMA_CONFIG = {
  inputDir: '../../files',
  publicOutputDir: 'public/panoramas',
  thumbOutputDir: 'public/panoramas/thumbs',
  manifestPath: 'panoramas.manifest.json',
  reportPath: '../../panorama-report.md',
  ratioMin: 1.98,
  ratioMax: 2.02,
  maxWidth: 6000,
  thumbWidth: 480,
  thumbHeight: 240,
  thumbQuality: 70,
} as const;
