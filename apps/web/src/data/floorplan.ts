import type { Floor } from '@/lib/types';

/**
 * DEMO PLACEHOLDER FLOORPLAN — normalized 0..1 coordinates per floor.
 * Derived from the Grand Egyptian Museum's published triangular chamfered plan
 * (Grand Hall ground level, Grand Staircase ascending spine, 3 gallery floors,
 * and 4 side-area alcoves including the Four Caves).
 * Swap coordinates here when official CAD polygons are supplied.
 */

export interface FloorMeta {
  floor: Floor;
  name: string;
  shortLabel: string;
  outerWall: number[][];
  landmarks: Array<{
    id: string;
    label: string;
    point: [number, number];
  }>;
}

export interface SideAreaZone {
  id: string;
  galleryId: string;
  name: string;
  shortTag: string;
  floor: Floor;
  artifactId: string;
  description: string;
  polygon: number[][];
  center: [number, number];
  points: number;
}

export const FLOOR_META: Record<Floor, FloorMeta> = {
  0: {
    floor: 0,
    name: 'Ground Floor — Grand Hall & Alcoves',
    shortLabel: 'Ground',
    outerWall: [
      [0.05, 0.22],
      [0.88, 0.08],
      [0.95, 0.84],
      [0.08, 0.92],
    ],
    landmarks: [
      { id: 'lm-entrance', label: 'Main Entrance', point: [0.12, 0.56] },
      { id: 'lm-obelisk', label: 'Hanging Obelisk Plaza', point: [0.06, 0.72] },
      { id: 'lm-lifts-0', label: 'Panoramic Lifts', point: [0.46, 0.50] },
    ],
  },
  1: {
    floor: 1,
    name: 'Level 1 — Grand Staircase & Early Kingdoms',
    shortLabel: 'Level 1',
    outerWall: [
      [0.06, 0.16],
      [0.90, 0.08],
      [0.94, 0.88],
      [0.10, 0.90],
    ],
    landmarks: [
      { id: 'lm-stair-1', label: 'Grand Staircase Spine', point: [0.24, 0.50] },
      { id: 'lm-lifts-1', label: 'Step-Free Travelators', point: [0.42, 0.50] },
    ],
  },
  2: {
    floor: 2,
    name: 'Level 2 — Tutankhamun & Pyramids Vista',
    shortLabel: 'Level 2',
    outerWall: [
      [0.08, 0.14],
      [0.92, 0.10],
      [0.94, 0.86],
      [0.12, 0.88],
    ],
    landmarks: [
      { id: 'lm-pyramids-view', label: 'Giza Pyramids Horizon →', point: [0.78, 0.16] },
      { id: 'lm-lifts-2', label: 'Upper Terrace Lifts', point: [0.40, 0.52] },
    ],
  },
};

export const GALLERY_POLYGONS: Record<string, { floor: Floor; polygon: number[][]; center: [number, number] }> = {
  'gal-grand-hall': {
    floor: 0,
    polygon: [
      [0.12, 0.34],
      [0.44, 0.30],
      [0.46, 0.72],
      [0.14, 0.74],
    ],
    center: [0.29, 0.52],
  },
  'gal-children-pavilion': {
    floor: 0,
    polygon: [
      [0.50, 0.58],
      [0.86, 0.56],
      [0.88, 0.82],
      [0.52, 0.84],
    ],
    center: [0.69, 0.70],
  },
  'gal-grand-staircase': {
    floor: 1,
    polygon: [
      [0.12, 0.38],
      [0.44, 0.35],
      [0.45, 0.65],
      [0.14, 0.67],
    ],
    center: [0.29, 0.51],
  },
  'gal-old-kingdom': {
    floor: 1,
    polygon: [
      [0.48, 0.16],
      [0.86, 0.14],
      [0.88, 0.44],
      [0.49, 0.46],
    ],
    center: [0.68, 0.30],
  },
  'gal-middle-kingdom': {
    floor: 1,
    polygon: [
      [0.49, 0.52],
      [0.86, 0.50],
      [0.88, 0.82],
      [0.50, 0.84],
    ],
    center: [0.68, 0.67],
  },
  'gal-khufu-boat': {
    floor: 1,
    polygon: [
      [0.14, 0.14],
      [0.43, 0.12],
      [0.44, 0.32],
      [0.15, 0.34],
    ],
    center: [0.29, 0.23],
  },
  'gal-tutankhamun': {
    floor: 2,
    polygon: [
      [0.14, 0.18],
      [0.52, 0.16],
      [0.54, 0.54],
      [0.16, 0.56],
    ],
    center: [0.34, 0.36],
  },
  'gal-new-kingdom': {
    floor: 2,
    polygon: [
      [0.56, 0.22],
      [0.88, 0.20],
      [0.90, 0.58],
      [0.57, 0.60],
    ],
    center: [0.73, 0.40],
  },
};

/**
 * Four optional side areas (the Four Caves) that begin fogged in Playful mode.
 * Fog covers only these optional side areas — never main galleries, route lines,
 * facilities, or exits (Section 6).
 */
export const SIDE_AREAS: SideAreaZone[] = [
  {
    id: 'cave-hathor',
    galleryId: 'gal-grand-hall',
    name: 'Cave 1 · Priestesses of Hathor',
    shortTag: 'Cave 1',
    floor: 0,
    artifactId: 'art-hathor-sistrum',
    description:
      'A hushed limestone alcove tucked off the north atrium wall, dedicated to ritual music and the temple priestesses of Hathor.',
    polygon: [
      [0.50, 0.16],
      [0.68, 0.14],
      [0.69, 0.34],
      [0.51, 0.36],
    ],
    center: [0.59, 0.25],
    points: 300,
  },
  {
    id: 'cave-valley-kings',
    galleryId: 'gal-grand-hall',
    name: 'Cave 2 · Valley of the Kings',
    shortTag: 'Cave 2',
    floor: 0,
    artifactId: 'art-book-of-dead',
    description:
      'Dimmed conservation chambers showcasing illuminated Book of the Dead scrolls and royal tomb astronomy.',
    polygon: [
      [0.71, 0.14],
      [0.87, 0.12],
      [0.88, 0.34],
      [0.72, 0.35],
    ],
    center: [0.79, 0.24],
    points: 300,
  },
  {
    id: 'cave-deir-medina',
    galleryId: 'gal-middle-kingdom',
    name: 'Cave 3 · Deir El-Medina Artisans',
    shortTag: 'Cave 3',
    floor: 1,
    artifactId: 'art-artisan-ostracon',
    description:
      'Limestone sketches, satirical drawings, and daily letters left by the craftsmen who built the royal tombs.',
    polygon: [
      [0.14, 0.71],
      [0.44, 0.70],
      [0.45, 0.86],
      [0.16, 0.87],
    ],
    center: [0.30, 0.79],
    points: 300,
  },
  {
    id: 'cave-underwater',
    galleryId: 'gal-new-kingdom',
    name: 'Cave 4 · Underwater Cities & Vista',
    shortTag: 'Cave 4',
    floor: 2,
    artifactId: 'art-fayoum-portrait',
    description:
      'Submerged relics from Alexandria and Fayoum portraits beside a quiet glass terrace framing all three Giza Pyramids.',
    polygon: [
      [0.18, 0.62],
      [0.86, 0.64],
      [0.87, 0.82],
      [0.20, 0.82],
    ],
    center: [0.53, 0.73],
    points: 300,
  },
];
