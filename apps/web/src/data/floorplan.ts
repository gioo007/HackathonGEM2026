import type { CrowdSnapshot, Floor } from '@/lib/types';

/**
 * GRAND EGYPTIAN MUSEUM — 12-GALLERY ARCHITECTURAL FLOORPLAN & HEATMAP GEOMETRY
 * Three parallel slanted gallery strips (4 chronological bands × 3 thematic wings)
 * in official boustrophedon order:
 * - Left strip (bottom -> top-left):   01 -> 06 -> 07 -> 12
 * - Middle strip (bottom -> top-left): 02 -> 05 -> 08 -> 11
 * - Right strip (bottom -> top-left):  03 -> 04 -> 09 -> 10
 * Plus cross-corridor bridges, left service corridor, interior display vitrine
 * wireframes, the Four Official Caves, and thermal heatmap anchor geometry.
 *
 * ViewBox 560×658 preserves 1:1 aspect ratio with indoorPdr.ts (28m × 32.9m).
 */

export const MAP_VIEWBOX_W = 560;
export const MAP_VIEWBOX_H = 658;

type Pt = [number, number];
type Quad = [Pt, Pt, Pt, Pt]; // [topLeft, topRight, bottomRight, bottomLeft]

const CROP_X0 = 0.08;
const CROP_W = 0.64;
const CROP_Y0 = 0.02;
const CROP_H = 0.86;

export function siteToNorm(ox: number, oy: number): [number, number] {
  const nx = (ox - CROP_X0) / CROP_W;
  const ny = (oy - CROP_Y0) / CROP_H;
  return [Number(nx.toFixed(4)), Number(ny.toFixed(4))];
}

function ptsToSvg(pts: Pt[]): string {
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

function normPtsFromSvg(svgPoints: string): number[][] {
  return svgPoints
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [x = 0, y = 0] = pair.split(',').map(Number);
      return [
        Number((x / MAP_VIEWBOX_W).toFixed(4)),
        Number((y / MAP_VIEWBOX_H).toFixed(4)),
      ];
    });
}

function normCenter(x: number, y: number): [number, number] {
  return [
    Number((x / MAP_VIEWBOX_W).toFixed(4)),
    Number((y / MAP_VIEWBOX_H).toFixed(4)),
  ];
}

function diamondSvgPoints(cx: number, cy: number, radiusPx = 10): string {
  return `${cx.toFixed(1)},${(cy - radiusPx).toFixed(1)} ${(cx + radiusPx).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + radiusPx).toFixed(1)} ${(cx - radiusPx).toFixed(1)},${cy.toFixed(1)}`;
}

/**
 * Generates a slanted gallery quad along one of the 3 parallel diagonal strips.
 * Strips slant from upper-left to lower-right (~25.6° from vertical) with subtle
 * perspective widening toward the bottom and gentle isometric edge tilt.
 */
interface StripSpec {
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  widthTop: number;
  widthBot: number;
  edgeTiltY: number; // slight upward tilt on right side for isometric depth
}

function stripQuad(spec: StripSpec, t0: number, t1: number): Quad {
  const ptAt = (t: number, side: 0 | 1): Pt => {
    const lx = spec.x0 + spec.dx * t;
    const ly = spec.y0 + spec.dy * t;
    if (side === 0) return [lx, ly];
    const w = spec.widthTop + (spec.widthBot - spec.widthTop) * t;
    return [lx + w, ly + spec.edgeTiltY * (w / 70)];
  };
  return [ptAt(t0, 0), ptAt(t0, 1), ptAt(t1, 1), ptAt(t1, 0)];
}

/** Bilinear interpolation inside a quad: u in [0..1] left->right, v in [0..1] top->bottom */
function quadPoint(q: Quad, u: number, v: number): Pt {
  const [tl, tr, br, bl] = q;
  const topX = tl[0] + (tr[0] - tl[0]) * u;
  const topY = tl[1] + (tr[1] - tl[1]) * u;
  const botX = bl[0] + (br[0] - bl[0]) * u;
  const botY = bl[1] + (br[1] - bl[1]) * u;
  return [topX + (botX - topX) * v, topY + (botY - topY) * v];
}

function quadSubPoly(q: Quad, u0: number, v0: number, u1: number, v1: number): string {
  return ptsToSvg([
    quadPoint(q, u0, v0),
    quadPoint(q, u1, v0),
    quadPoint(q, u1, v1),
    quadPoint(q, u0, v1),
  ]);
}

function quadCenter(q: Quad): Pt {
  return quadPoint(q, 0.5, 0.5);
}

// Three parallel diagonal strips matching the architectural layout
const STRIP_LEFT: StripSpec = {
  x0: 66,
  y0: 146,
  dx: 186,
  dy: 388,
  widthTop: 58,
  widthBot: 68,
  edgeTiltY: -4.5,
};

const STRIP_MID: StripSpec = {
  x0: 156,
  y0: 158,
  dx: 172,
  dy: 358,
  widthTop: 62,
  widthBot: 72,
  edgeTiltY: -4.5,
};

const STRIP_RIGHT: StripSpec = {
  x0: 230,
  y0: 112,
  dx: 200,
  dy: 416,
  widthTop: 60,
  widthBot: 70,
  edgeTiltY: -4.5,
};

// Exact quads for all 12 main galleries
const Q12 = stripQuad(STRIP_LEFT, 0.0, 0.215);
const Q07 = stripQuad(STRIP_LEFT, 0.24, 0.515);
const Q06 = stripQuad(STRIP_LEFT, 0.54, 0.765);
const Q01 = stripQuad(STRIP_LEFT, 0.79, 1.0);

const Q11 = stripQuad(STRIP_MID, 0.0, 0.205);
const Q08 = stripQuad(STRIP_MID, 0.23, 0.545);
const Q05 = stripQuad(STRIP_MID, 0.57, 0.775);
const Q02 = stripQuad(STRIP_MID, 0.8, 1.0);

const Q10 = stripQuad(STRIP_RIGHT, 0.0, 0.245);
const Q09 = stripQuad(STRIP_RIGHT, 0.27, 0.515);
const Q04 = stripQuad(STRIP_RIGHT, 0.545, 0.765);
const Q03 = stripQuad(STRIP_RIGHT, 0.79, 1.0);

// Approach & auxiliary zones integrated cleanly with the architectural footprint
const Q_GRAND_HALL: Quad = [
  quadPoint(Q01, 0.0, 1.03),
  quadPoint(Q01, 0.95, 1.03),
  [quadPoint(Q01, 0.95, 1.03)[0] + 18, quadPoint(Q01, 0.95, 1.03)[1] + 36],
  [quadPoint(Q01, 0.0, 1.03)[0] + 18, quadPoint(Q01, 0.0, 1.03)[1] + 36],
];

const Q_GRAND_STAIRCASE: Quad = [
  quadPoint(Q01, 1.01, 0.16),
  quadPoint(Q02, -0.01, 0.18),
  quadPoint(Q02, -0.01, 0.84),
  quadPoint(Q01, 1.01, 0.82),
];

const Q_BOAT_MUSEUM: Quad = [
  quadPoint(Q03, 0.08, 1.05),
  quadPoint(Q03, 0.98, 1.05),
  [quadPoint(Q03, 0.98, 1.05)[0] + 16, quadPoint(Q03, 0.98, 1.05)[1] + 32],
  [quadPoint(Q03, 0.08, 1.05)[0] + 16, quadPoint(Q03, 0.08, 1.05)[1] + 32],
];

export type EraId = 'era_early' | 'era_middle' | 'era_new' | 'era_late' | 'era_atrium';
export type ThemeWingId = 'approach' | 'society' | 'kingship' | 'beliefs';

export interface EraMeta {
  color: string;
  stroke: string;
  years: string;
  label: string;
}

export const ERA_META: Record<EraId, EraMeta> = {
  era_atrium: {
    color: '#D58C3B',
    stroke: '#8F5618',
    years: 'Atrium & Spine',
    label: 'Grand Hall & Staircase',
  },
  era_early: {
    color: '#1E7A46',
    stroke: '#145530',
    years: '700,000 – 2034 BC',
    label: 'Prehistoric – Old Kingdom',
  },
  era_middle: {
    color: '#1E5AB4',
    stroke: '#143D7A',
    years: '2034 – 1550 BC',
    label: 'Middle Kingdom',
  },
  era_new: {
    color: '#C06A12',
    stroke: '#864809',
    years: '1550 – 1069 BC',
    label: 'New Kingdom',
  },
  era_late: {
    color: '#96142A',
    stroke: '#660D1C',
    years: '1069 BC – 394 AD',
    label: 'Third Intermediate – Graeco-Roman',
  },
};

export const WING_META: Record<ThemeWingId, string> = {
  approach: 'Atrium & Staircase',
  society: 'Society',
  kingship: 'Kingship',
  beliefs: 'Beliefs',
};

/** Connecting bridges & side service corridors matching the architectural floorplan */
export interface GalleryConnector {
  id: string;
  svgPoints: string;
  kind: 'corridor' | 'bridge' | 'service';
  label?: string;
  labelPos?: Pt;
}

const SERVICE_LEFT_SPEC: StripSpec = {
  x0: 44,
  y0: 148,
  dx: 186,
  dy: 388,
  widthTop: 20,
  widthBot: 22,
  edgeTiltY: -1.5,
};

const Q_SERVICE_WEST = stripQuad(SERVICE_LEFT_SPEC, 0.24, 0.78);

const Q_BRIDGE_08_09: Quad = [
  quadPoint(Q08, 1.0, 0.18),
  quadPoint(Q09, 0.0, 0.28),
  quadPoint(Q09, 0.0, 0.88),
  quadPoint(Q08, 1.0, 0.78),
];

const Q_BRIDGE_09_LOWER: Quad = [
  quadPoint(Q09, 0.02, 1.03),
  quadPoint(Q09, 0.98, 1.03),
  quadPoint(Q04, 0.98, -0.03),
  quadPoint(Q04, 0.02, -0.03),
];

const Q_BRIDGE_02_03: Quad = [
  quadPoint(Q02, 1.0, 0.18),
  quadPoint(Q03, 0.0, 0.16),
  quadPoint(Q03, 0.0, 0.82),
  quadPoint(Q02, 1.0, 0.84),
];

const Q_BRIDGE_06_05: Quad = [
  quadPoint(Q06, 1.0, 0.2),
  quadPoint(Q05, 0.0, 0.18),
  quadPoint(Q05, 0.0, 0.8),
  quadPoint(Q06, 1.0, 0.82),
];

export const GALLERY_CONNECTORS: GalleryConnector[] = [
  {
    id: 'conn-service-west',
    svgPoints: ptsToSvg(Q_SERVICE_WEST),
    kind: 'service',
  },
  {
    id: 'conn-bridge-08-09',
    svgPoints: ptsToSvg(Q_BRIDGE_08_09),
    kind: 'bridge',
  },
  {
    id: 'conn-bridge-09-lower',
    svgPoints: ptsToSvg(Q_BRIDGE_09_LOWER),
    kind: 'corridor',
  },
  {
    id: 'conn-bridge-06-05',
    svgPoints: ptsToSvg(Q_BRIDGE_06_05),
    kind: 'corridor',
  },
  {
    id: 'conn-bridge-02-03',
    svgPoints: ptsToSvg(Q_BRIDGE_02_03),
    kind: 'corridor',
  },
];

/** Subtle outer architectural plinth silhouette wrapping the 3-strip complex */
export const GEM_BUILDING_OUTLINE_SVG = ptsToSvg([
  [54, 138],
  [298, 102],
  [514, 534],
  [244, 552],
  [176, 424],
  [104, 260],
]);

/** Kept for compatibility with floorplan consumers; empty so the 12-gallery architecture stays clean */
export const GEM_SITE_GARDENS: Array<{
  id: string;
  label: string;
  svgPoints: string;
  labelX: number;
  labelY: number;
}> = [];

export const GEM_SITE_PLAZA_SVG = '';

export interface SiteLandmark {
  id: string;
  label: string;
  x: number;
  y: number;
  kind: 'gate' | 'landmark' | 'parking';
}

export const GEM_SITE_LANDMARKS: SiteLandmark[] = [];

export interface StaircaseSideRoom {
  id: string;
  label: string;
  shortLabel: string;
  level: 1 | 2;
  side: 'left' | 'right';
  svgPoints: string;
  labelX: number;
  labelY: number;
  galleryId: string;
  artifactId: string;
}

export const GEM_STAIR_ROOMS: StaircaseSideRoom[] = [];

/** Interior architectural wireframe details (vitrines, display pedestals, wall partitions) */
export interface GalleryInteriorFeature {
  kind: 'poly' | 'line' | 'circle';
  points?: string;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  cx?: number;
  cy?: number;
  r?: number;
}

function makeStandardInterior(
  q: Quad,
  pattern: 'cases' | 'pedestals' | 'partitions' | 'central-hall' | 'shrine',
): GalleryInteriorFeature[] {
  const feats: GalleryInteriorFeature[] = [];
  const addBox = (u0: number, v0: number, u1: number, v1: number) =>
    feats.push({ kind: 'poly', points: quadSubPoly(q, u0, v0, u1, v1) });
  const addLine = (u0: number, v0: number, u1: number, v1: number) => {
    const a = quadPoint(q, u0, v0);
    const b = quadPoint(q, u1, v1);
    feats.push({ kind: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
  };
  const addPedestal = (u: number, v: number, r = 3.2) => {
    const p = quadPoint(q, u, v);
    feats.push({ kind: 'circle', cx: p[0], cy: p[1], r });
  };

  if (pattern === 'pedestals') {
    addBox(0.12, 0.14, 0.34, 0.42);
    addBox(0.66, 0.16, 0.88, 0.46);
    addPedestal(0.5, 0.42, 4.2);
    addPedestal(0.5, 0.56, 4.2);
    addPedestal(0.5, 0.7, 4.2);
    addLine(0.14, 0.78, 0.44, 0.78);
    addLine(0.58, 0.78, 0.86, 0.78);
  } else if (pattern === 'cases') {
    addBox(0.12, 0.1, 0.38, 0.32);
    addBox(0.62, 0.12, 0.86, 0.36);
    addBox(0.14, 0.44, 0.4, 0.68);
    addBox(0.62, 0.52, 0.86, 0.82);
    addLine(0.12, 0.38, 0.84, 0.38);
    addPedestal(0.5, 0.82, 2.8);
  } else if (pattern === 'partitions') {
    addBox(0.12, 0.08, 0.84, 0.24);
    addBox(0.14, 0.34, 0.42, 0.58);
    addBox(0.58, 0.34, 0.86, 0.58);
    addBox(0.16, 0.68, 0.46, 0.88);
    addLine(0.56, 0.66, 0.88, 0.66);
    addLine(0.56, 0.66, 0.56, 0.9);
  } else if (pattern === 'central-hall') {
    // Detailed Tutankhamun / Gallery 08 vitrine suites
    addBox(0.12, 0.08, 0.44, 0.28);
    addBox(0.56, 0.1, 0.86, 0.3);
    addBox(0.14, 0.36, 0.38, 0.64);
    addBox(0.54, 0.38, 0.86, 0.66);
    addBox(0.16, 0.72, 0.46, 0.9);
    addBox(0.58, 0.74, 0.86, 0.9);
    addLine(0.47, 0.14, 0.47, 0.86);
  } else {
    // shrine / angled sanctuary layout (09, 04)
    addBox(0.16, 0.12, 0.82, 0.3);
    addBox(0.14, 0.42, 0.48, 0.66);
    addBox(0.58, 0.42, 0.86, 0.76);
    addLine(0.14, 0.76, 0.52, 0.76);
    addPedestal(0.32, 0.85, 3);
  }

  return feats;
}

export const GALLERY_INTERIORS: Record<string, GalleryInteriorFeature[]> = {
  'gal-01': makeStandardInterior(Q01, 'pedestals'),
  'gal-02': makeStandardInterior(Q02, 'cases'),
  'gal-03': makeStandardInterior(Q03, 'cases'),
  'gal-04': makeStandardInterior(Q04, 'shrine'),
  'gal-05': makeStandardInterior(Q05, 'cases'),
  'gal-06': makeStandardInterior(Q06, 'partitions'),
  'gal-07': makeStandardInterior(Q07, 'partitions'),
  'gal-08': makeStandardInterior(Q08, 'central-hall'),
  'gal-09': makeStandardInterior(Q09, 'shrine'),
  'gal-10': makeStandardInterior(Q10, 'partitions'),
  'gal-11': makeStandardInterior(Q11, 'cases'),
  'gal-12': makeStandardInterior(Q12, 'cases'),
};

/** Subtle corridor restroom & step-free accessibility icons matching the floorplan */
export interface GalleryAmenityIcon {
  id: string;
  kind: 'wc' | 'accessible';
  x: number;
  y: number;
}

export const GALLERY_AMENITY_ICONS: GalleryAmenityIcon[] = [
  {
    id: 'am-west-wc-1',
    kind: 'wc',
    x: quadPoint(Q_SERVICE_WEST, 0.5, 0.14)[0],
    y: quadPoint(Q_SERVICE_WEST, 0.5, 0.14)[1],
  },
  {
    id: 'am-west-acc-1',
    kind: 'accessible',
    x: quadPoint(Q_SERVICE_WEST, 0.5, 0.38)[0],
    y: quadPoint(Q_SERVICE_WEST, 0.5, 0.38)[1],
  },
  {
    id: 'am-west-acc-2',
    kind: 'accessible',
    x: quadPoint(Q_SERVICE_WEST, 0.5, 0.84)[0],
    y: quadPoint(Q_SERVICE_WEST, 0.5, 0.84)[1],
  },
  {
    id: 'am-south-acc',
    kind: 'accessible',
    x: quadPoint(Q_BRIDGE_02_03, 0.5, 0.52)[0],
    y: quadPoint(Q_BRIDGE_02_03, 0.5, 0.52)[1],
  },
];

/** Perimeter contextual callout labels matching the layout image */
export interface GalleryPerimeterLabel {
  id: string;
  lines: string[];
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  emphasizeFirst?: boolean;
}

export const GALLERY_PERIMETER_LABELS: GalleryPerimeterLabel[] = [
  {
    id: 'lbl-cave-4',
    lines: ['Cave 4:', 'Underwater', 'Cities'],
    x: 72,
    y: 194,
    anchor: 'end',
    emphasizeFirst: true,
  },
  {
    id: 'lbl-cave-1',
    lines: ['Cave 1:', 'Priestesses of', 'Goddess Hathor'],
    x: 148,
    y: 392,
    anchor: 'end',
    emphasizeFirst: true,
  },
  {
    id: 'lbl-entrance',
    lines: ['Exit', 'Entrance/Exit'],
    x: 214,
    y: 516,
    anchor: 'end',
    emphasizeFirst: true,
  },
  {
    id: 'lbl-wings',
    lines: ['Society,', 'Kingship,', 'Beliefs'],
    x: 472,
    y: 400,
    anchor: 'start',
    emphasizeFirst: true,
  },
];

export interface OfficialMapZone {
  id: string;
  code: string;
  kind: 'atrium' | 'gallery' | 'cave' | 'building';
  /** Maps to SEED_GALLERIES id for crowd & route lookup */
  galleryId: string;
  /** Primary artifact opened on inspect */
  artifactId: string;
  wing: ThemeWingId;
  era: EraId;
  name: string;
  focus: string;
  highlights: string;
  connectedCaves?: string[];
  connectedGalleries?: string[];
  hasAccessibleWc?: boolean;
  hasTactile?: boolean;
  /** Exact polygon vertices in 560x658 viewBox */
  svgPoints: string;
  labelX: number;
  labelY: number;
  /** Normalized 0..1 polygon & center */
  polygon: number[][];
  center: [number, number];
  /** Relative crowd hotspot offset so individual bays show authentic spatial gradients */
  crowdOffset?: number;
}

function buildQuadZone(
  raw: Omit<OfficialMapZone, 'polygon' | 'center' | 'svgPoints' | 'labelX' | 'labelY'> & {
    quad: Quad;
    labelUV?: [number, number];
  },
): OfficialMapZone {
  const svgPoints = ptsToSvg(raw.quad);
  const [lu, lv] = raw.labelUV ?? [0.5, 0.5];
  const [labelX, labelY] = quadPoint(raw.quad, lu, lv);
  const { quad: _q, labelUV: _luv, ...rest } = raw;
  return {
    ...rest,
    svgPoints,
    labelX: Number(labelX.toFixed(1)),
    labelY: Number(labelY.toFixed(1)),
    polygon: normPtsFromSvg(svgPoints),
    center: normCenter(labelX, labelY),
  };
}

function buildCaveZone(
  raw: Omit<OfficialMapZone, 'polygon' | 'center' | 'svgPoints' | 'labelX' | 'labelY'> & {
    pin: Pt;
  },
): OfficialMapZone {
  const [labelX, labelY] = raw.pin;
  const svgPoints = diamondSvgPoints(labelX, labelY, 10.5);
  const { pin: _p, ...rest } = raw;
  return {
    ...rest,
    svgPoints,
    labelX: Number(labelX.toFixed(1)),
    labelY: Number(labelY.toFixed(1)),
    polygon: normPtsFromSvg(svgPoints),
    center: normCenter(labelX, labelY),
  };
}

export const OFFICIAL_GEM_ZONES: OfficialMapZone[] = [
  // ---- APPROACH: GRAND HALL, GRAND STAIRCASE & KHUFU'S BOATS PAVILION ----
  buildQuadZone({
    id: 'zone-grand-hall',
    code: 'Grand Hall',
    kind: 'atrium',
    galleryId: 'gal-grand-hall',
    artifactId: 'art-ramses-ii',
    wing: 'approach',
    era: 'era_atrium',
    name: 'Grand Hall (Atrium)',
    focus: 'Sunlit entrance hall welcoming every visitor beneath the 83-ton Ramses II colossus.',
    highlights: 'Colossal Statue of Ramses II, Victory Column of Merenptah, Ptolemaic Statues',
    hasAccessibleWc: true,
    hasTactile: true,
    quad: Q_GRAND_HALL,
    crowdOffset: -0.15,
  }),
  buildQuadZone({
    id: 'zone-grand-staircase',
    code: 'Stairs',
    kind: 'atrium',
    galleryId: 'gal-grand-staircase',
    artifactId: 'art-hatshepsut-sphinx',
    wing: 'approach',
    era: 'era_atrium',
    name: 'Grand Staircase',
    focus: 'Rising processional spine flanked by royal colossi up to the 12 galleries.',
    highlights: 'Sphinx of Hatshepsut, Senusret I Statues',
    hasAccessibleWc: true,
    hasTactile: true,
    quad: Q_GRAND_STAIRCASE,
    crowdOffset: -0.12,
  }),
  buildQuadZone({
    id: 'zone-boat-museum',
    code: 'Khufu Boats',
    kind: 'building',
    galleryId: 'gal-khufu-boat',
    artifactId: 'art-khufu-boat',
    wing: 'approach',
    era: 'era_early',
    name: "Khufu's Boats Museum",
    focus: 'Dedicated pavilion beside the eastern wing housing Pharaoh Khufu’s 4,600-year-old cedarwood solar boat.',
    highlights: 'Khufu Solar Boat (nail-free cedarwood barque, 43 m)',
    hasAccessibleWc: true,
    quad: Q_BOAT_MUSEUM,
    crowdOffset: -0.08,
  }),

  // ---- ROW 1 (BOTTOM): GALLERIES 01, 02, 03 — PREHISTORIC TO OLD KINGDOM ----
  buildQuadZone({
    id: 'gal-01',
    code: '01',
    kind: 'gallery',
    galleryId: 'gal-children-pavilion',
    artifactId: 'art-hologram-kv62',
    wing: 'society',
    era: 'era_early',
    name: 'Gallery 01 · Early Society',
    focus: 'Nearest the Entrance/Exit, exploring Prehistoric to Old Kingdom communities along the Nile.',
    highlights: 'Predynastic pottery, early tools, Nile village life',
    hasAccessibleWc: true,
    quad: Q01,
    labelUV: [0.36, 0.28],
    crowdOffset: -0.12,
  }),
  buildQuadZone({
    id: 'gal-02',
    code: '02',
    kind: 'gallery',
    galleryId: 'gal-old-kingdom',
    artifactId: 'art-menkaure-triad',
    wing: 'kingship',
    era: 'era_early',
    name: 'Gallery 02 · Early Kingship',
    focus: 'Unification of Egypt and the Pyramid Builders of the Old Kingdom.',
    highlights: 'Menkaure Royal Triad, Pyramid Builders Tools, Early Dynastic kingship',
    connectedCaves: ['Cave 1 · Priestesses of Hathor'],
    quad: Q02,
    labelUV: [0.46, 0.34],
    crowdOffset: -0.14,
  }),
  buildQuadZone({
    id: 'gal-03',
    code: '03',
    kind: 'gallery',
    galleryId: 'gal-old-kingdom',
    artifactId: 'art-menkaure-triad',
    wing: 'beliefs',
    era: 'era_early',
    name: 'Gallery 03 · Early Beliefs',
    focus: 'Creation myths, solar cosmology, and early funerary architecture.',
    highlights: 'Old Kingdom offerings, solar shrines, sacred animal iconography',
    quad: Q03,
    labelUV: [0.44, 0.78],
    crowdOffset: -0.16,
  }),

  // ---- ROW 2 (LOWER-MID): GALLERIES 04, 05, 06 — MIDDLE KINGDOM ----
  buildQuadZone({
    id: 'gal-04',
    code: '04',
    kind: 'gallery',
    galleryId: 'gal-middle-kingdom',
    artifactId: 'art-scribe-models',
    wing: 'beliefs',
    era: 'era_middle',
    name: 'Gallery 04 · Middle Kingdom Beliefs',
    focus: 'Coffin texts, personal devotion, and painted afterlife models.',
    highlights: 'Painted Nile Boat & Bakery Models, Coffin Texts',
    connectedCaves: ['Cave 2 · Valley of the Kings'],
    quad: Q04,
    labelUV: [0.44, 0.3],
    crowdOffset: -0.06,
  }),
  buildQuadZone({
    id: 'gal-05',
    code: '05',
    kind: 'gallery',
    galleryId: 'gal-middle-kingdom',
    artifactId: 'art-senusret-pillars',
    wing: 'kingship',
    era: 'era_middle',
    name: 'Gallery 05 · Middle Kingdom Kingship',
    focus: 'Classical royal portraiture and the reunification of the Two Lands.',
    highlights: 'Seated Statues of Senusret I, royal sphinxes and jewelry',
    connectedCaves: ['Cave 1 · Priestesses of Hathor'],
    quad: Q05,
    labelUV: [0.32, 0.32],
    crowdOffset: -0.04,
  }),
  buildQuadZone({
    id: 'gal-06',
    code: '06',
    kind: 'gallery',
    galleryId: 'gal-middle-kingdom',
    artifactId: 'art-scribe-models',
    wing: 'society',
    era: 'era_middle',
    name: 'Gallery 06 · Middle Kingdom Society',
    focus: 'Everyday scribes, craftsmen, river trade, and painted wooden workshops.',
    highlights: 'Estate Scribe & Bakery Models, Artisan Ostracon, Senet Games',
    connectedCaves: ['Cave 1 · Priestesses of Hathor'],
    hasAccessibleWc: true,
    quad: Q06,
    labelUV: [0.42, 0.32],
    crowdOffset: -0.08,
  }),

  // ---- ROW 3 (UPPER-MID): GALLERIES 07, 08, 09 — NEW KINGDOM ----
  buildQuadZone({
    id: 'gal-07',
    code: '07',
    kind: 'gallery',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-royal-dyad',
    wing: 'society',
    era: 'era_new',
    name: 'Gallery 07 · New Kingdom Society',
    focus: 'Cosmopolitan empire life, artisans, diplomacy, and household treasures.',
    highlights: 'New Kingdom Royal Dyad, artisan sketches, gilded furniture',
    connectedCaves: ['Cave 3 · Deir El-Medina'],
    quad: Q07,
    labelUV: [0.36, 0.34],
    crowdOffset: 0.08,
  }),
  buildQuadZone({
    id: 'gal-08',
    code: '08',
    kind: 'gallery',
    galleryId: 'gal-tutankhamun',
    artifactId: 'art-tut-mask',
    wing: 'kingship',
    era: 'era_new',
    name: 'Gallery 08 · Cave 3 & Tutankhamun',
    focus: 'Peak of New Kingdom kingship and the complete unified treasures of Tomb KV62 beside Deir El-Medina.',
    highlights: 'Golden Funerary Mask of Tutankhamun, Golden Throne, Artisans of the Royal Tombs',
    connectedCaves: ['Cave 3 · Deir El-Medina'],
    hasAccessibleWc: true,
    quad: Q08,
    labelUV: [0.46, 0.84],
    crowdOffset: 0.18,
  }),
  buildQuadZone({
    id: 'gal-09',
    code: '09',
    kind: 'gallery',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-book-of-dead',
    wing: 'beliefs',
    era: 'era_new',
    name: 'Gallery 09 · New Kingdom Beliefs',
    focus: 'Great temple cults, Book of the Dead papyri, and royal afterlife rites.',
    highlights: 'Illuminated Book of the Dead, temple reliefs, canopic shrines',
    connectedCaves: ['Cave 2 · Valley of the Kings', 'Cave 3 · Deir El-Medina'],
    quad: Q09,
    labelUV: [0.48, 0.42],
    crowdOffset: 0.24,
  }),

  // ---- ROW 4 (TOP): GALLERIES 10, 11, 12 — THIRD INTERMEDIATE TO GRAECO-ROMAN ----
  buildQuadZone({
    id: 'gal-10',
    code: '10',
    kind: 'gallery',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-pyramids-vista',
    wing: 'beliefs',
    era: 'era_late',
    name: 'Gallery 10 · Late & Graeco-Roman Beliefs',
    focus: 'Pyramid-end gallery merging Egyptian temple traditions with Mediterranean cults.',
    highlights: 'Giza Pyramids Vista Corridor, Serapis & Isis reliefs, Fayoum portraits',
    quad: Q10,
    labelUV: [0.5, 0.82],
    crowdOffset: 0.06,
  }),
  buildQuadZone({
    id: 'gal-11',
    code: '11',
    kind: 'gallery',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-pyramids-vista',
    wing: 'kingship',
    era: 'era_late',
    name: 'Gallery 11 · Late & Ptolemaic Kingship',
    focus: 'Kushite, Saite, and Ptolemaic rulers facing the Giza Pyramids horizon.',
    highlights: 'Ptolemaic royal portraits, bronze statues, Pyramids Horizon Terrace',
    connectedCaves: ['Cave 4 · Underwater Cities'],
    quad: Q11,
    labelUV: [0.42, 0.72],
    crowdOffset: 0.06,
  }),
  buildQuadZone({
    id: 'gal-12',
    code: '12',
    kind: 'gallery',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-fayoum-portrait',
    wing: 'society',
    era: 'era_late',
    name: 'Gallery 12 · Graeco-Roman Society',
    focus: 'Alexandrian trade, lifelike wax mummy portraits, and multicultural daily life.',
    highlights: 'Fayoum Encaustic Portrait, sunken harbor finds, glass vessels',
    connectedCaves: ['Cave 4 · Underwater Cities'],
    quad: Q12,
    labelUV: [0.4, 0.4],
    crowdOffset: 0.24,
  }),

  // ---- THE FOUR OFFICIAL CAVES ----
  buildCaveZone({
    id: 'side-cave-1',
    code: '1',
    kind: 'cave',
    galleryId: 'gal-middle-kingdom',
    artifactId: 'art-hathor-sistrum',
    wing: 'society',
    era: 'era_middle',
    name: 'Cave 1 · Priestesses of Goddess Hathor',
    focus: 'Quiet sacred music alcove flanking Gallery 06 on the western edge.',
    highlights: 'Bronze Sistrum of Hathor, sacred musical reliefs',
    pin: quadPoint(Q06, 0.0, 0.5),
  }),
  buildCaveZone({
    id: 'side-cave-2',
    code: '2',
    kind: 'cave',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-book-of-dead',
    wing: 'beliefs',
    era: 'era_new',
    name: 'Cave 2 · Valley of the Kings',
    focus: 'Dimmed royal burial passage connecting Gallery 04 and Gallery 09.',
    highlights: 'Book of the Dead illuminated scroll, royal tomb paintings',
    pin: quadPoint(Q04, 0.52, -0.06),
  }),
  buildCaveZone({
    id: 'side-cave-3',
    code: '3',
    kind: 'cave',
    galleryId: 'gal-tutankhamun',
    artifactId: 'art-artisan-ostracon',
    wing: 'kingship',
    era: 'era_new',
    name: 'Cave 3 · Deir El-Medina',
    focus: 'Intimate tomb-builders’ village alcove at the bridge between Galleries 08 and 09.',
    highlights: 'Artisans of the Royal Tombs, Painted Artisan Ostracon, village letters',
    pin: quadPoint(Q_BRIDGE_08_09, 0.5, 0.52),
  }),
  buildCaveZone({
    id: 'side-cave-4',
    code: '4',
    kind: 'cave',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-fayoum-portrait',
    wing: 'society',
    era: 'era_late',
    name: 'Cave 4 · Underwater Cities',
    focus: 'Submerged Mediterranean harbor alcove tucked beside Gallery 12.',
    highlights: 'Fayoum Wax Portrait, sunken Heracleion & Canopus artifacts',
    pin: quadPoint(Q12, 0.0, 0.54),
  }),
];

/**
 * Single source of truth for per-zone crowd occupancy (0..1) used by BOTH the
 * crowd heatmap layer beneath the floorplan and the zone inspector badge.
 */
export function getZoneOccupancy(
  zone: OfficialMapZone,
  crowd: CrowdSnapshot | null,
): number {
  const raw = crowd?.galleries[zone.galleryId]?.occupancy ?? 0.45;
  const offset = zone.crowdOffset ?? 0;
  return Number(Math.max(0.12, Math.min(0.96, raw + offset)).toFixed(2));
}

/**
 * Thermal color palette for the crowd heatmap underneath the architectural floorplan.
 * - Quiet (< 0.45): Emerald green / cool teal glow
 * - Moderate (0.45..0.69): Warm amber / orange glow
 * - Busy (>= 0.70): Vibrant vermilion / crimson glow
 */
export function getHeatmapTone(occupancy: number): {
  band: 'quiet' | 'moderate' | 'busy';
  label: 'Quiet' | 'Moderate' | 'Busy';
  core: string;
  mid: string;
  outer: string;
  dot: string;
} {
  if (occupancy >= 0.7) {
    return {
      band: 'busy',
      label: 'Busy',
      core: '#EF4444',
      mid: '#EA580C',
      outer: '#F97316',
      dot: '#EF4444',
    };
  }
  if (occupancy >= 0.45) {
    return {
      band: 'moderate',
      label: 'Moderate',
      core: '#F59E0B',
      mid: '#FB923C',
      outer: '#FBBF24',
      dot: '#F59E0B',
    };
  }
  return {
    band: 'quiet',
    label: 'Quiet',
    core: '#22C55E',
    mid: '#10B981',
    outer: '#14B8A6',
    dot: '#22C55E',
  };
}

/** Multi-lobe radial glow anchor points per gallery for an organic thermal heatmap */
export interface ZoneHeatLobe {
  cx: number;
  cy: number;
  r: number;
}

const GALLERY_QUADS: Record<string, Quad> = {
  'gal-01': Q01,
  'gal-02': Q02,
  'gal-03': Q03,
  'gal-04': Q04,
  'gal-05': Q05,
  'gal-06': Q06,
  'gal-07': Q07,
  'gal-08': Q08,
  'gal-09': Q09,
  'gal-10': Q10,
  'gal-11': Q11,
  'gal-12': Q12,
  'zone-grand-hall': Q_GRAND_HALL,
  'zone-grand-staircase': Q_GRAND_STAIRCASE,
  'zone-boat-museum': Q_BOAT_MUSEUM,
};

export function getZoneHeatLobes(zoneId: string): ZoneHeatLobe[] {
  const q = GALLERY_QUADS[zoneId];
  if (!q) return [];
  const p1 = quadPoint(q, 0.5, 0.3);
  const p2 = quadPoint(q, 0.5, 0.72);
  const c = quadCenter(q);
  if (zoneId === 'gal-08' || zoneId === 'gal-07' || zoneId === 'gal-10') {
    return [
      { cx: p1[0], cy: p1[1], r: 54 },
      { cx: c[0], cy: c[1], r: 62 },
      { cx: p2[0], cy: p2[1], r: 54 },
    ];
  }
  return [
    { cx: p1[0], cy: p1[1], r: 48 },
    { cx: p2[0], cy: p2[1], r: 48 },
  ];
}

export interface FloorMeta {
  floor: Floor;
  name: string;
  shortLabel: string;
  outerWall: number[][];
  landmarks: Array<{ id: string; label: string; point: [number, number] }>;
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

const entranceCenter = quadCenter(Q_GRAND_HALL);
const stairCenter = quadCenter(Q_GRAND_STAIRCASE);
const pyramidCenter = quadPoint(Q10, 0.5, 0.15);

export const FLOOR_META: Record<Floor, FloorMeta> = {
  0: {
    floor: 0,
    name: 'Grand Egyptian Museum · Main Galleries Plan',
    shortLabel: 'Ground',
    outerWall: normPtsFromSvg(GEM_BUILDING_OUTLINE_SVG),
    landmarks: [
      {
        id: 'lm-entrance',
        label: 'Entrance / Exit',
        point: normCenter(entranceCenter[0], entranceCenter[1]),
      },
    ],
  },
  1: {
    floor: 1,
    name: 'Level 1 · Grand Staircase & Early Galleries',
    shortLabel: 'Level 1',
    outerWall: normPtsFromSvg(GEM_BUILDING_OUTLINE_SVG),
    landmarks: [
      {
        id: 'lm-stair-1',
        label: 'Grand Staircase',
        point: normCenter(stairCenter[0], stairCenter[1]),
      },
    ],
  },
  2: {
    floor: 2,
    name: 'Level 2 · New Kingdom, Tutankhamun & Pyramids Vista',
    shortLabel: 'Level 2',
    outerWall: normPtsFromSvg(GEM_BUILDING_OUTLINE_SVG),
    landmarks: [
      {
        id: 'lm-pyramids-view',
        label: 'Giza Pyramids Facade',
        point: normCenter(pyramidCenter[0], pyramidCenter[1]),
      },
    ],
  },
};

function zoneGeo(id: string, floor: Floor) {
  const z = OFFICIAL_GEM_ZONES.find((item) => item.id === id)!;
  return { floor, polygon: z.polygon, center: z.center };
}

/**
 * Maps every route gallery ID onto its physical zone inside the 12-gallery layout.
 */
export const GALLERY_POLYGONS: Record<
  string,
  { floor: Floor; polygon: number[][]; center: [number, number] }
> = {
  'gal-grand-hall': zoneGeo('zone-grand-hall', 0),
  'gal-grand-staircase': zoneGeo('zone-grand-staircase', 1),
  'gal-children-pavilion': zoneGeo('gal-01', 0),
  'gal-khufu-boat': zoneGeo('zone-boat-museum', 1),
  'gal-old-kingdom': zoneGeo('gal-02', 1),
  'gal-middle-kingdom': zoneGeo('gal-06', 1),
  'gal-tutankhamun': zoneGeo('gal-08', 2),
  'gal-new-kingdom': zoneGeo('gal-11', 2),
};

export const SIDE_AREAS: SideAreaZone[] = OFFICIAL_GEM_ZONES.filter(
  (z) => z.kind === 'cave',
).map((z) => ({
  id: z.id,
  galleryId: z.galleryId,
  name: z.name,
  shortTag: `Cave ${z.code}`,
  floor: 0,
  artifactId: z.artifactId,
  description: z.focus,
  polygon: z.polygon,
  center: z.center,
  points: 300,
}));
