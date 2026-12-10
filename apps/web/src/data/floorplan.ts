import type { Floor } from '@/lib/types';

/**
 * GRAND EGYPTIAN MUSEUM — REAL BUILDING FOOTPRINT & FITTED GALLERIES (v3)
 * Traced 60-point closed polygon of the museum's iconic chamfered wedge with sawtooth
 * alabaster facade facing the Giza Pyramids, plus:
 * - 12 Main Galleries (01–12) in 4 era bands × 3 thematic columns inside the wedge
 * - Grand Hall Atrium & Grand Staircase at the entrance end
 * - 4 Staircase Side Rooms (Temporary Exhibition, Mixed Reality, Archaeology Study, Children's Museum)
 * - 4 Official Named Caves as numbered diamonds (Hathor, Valley of the Kings, Deir El-Medina, Underwater Cities)
 * - Khufu's Boats Museum (separate building beside the wedge) & surrounding gardens/landmarks
 *
 * Projected cleanly from the 1600×1400 site plan (crop x:[0.08..0.72], y:[0.02..0.88])
 * into a 560×658 portrait viewBox with exact 1:1 true aspect ratio (zero distortion).
 */

export const MAP_VIEWBOX_W = 560;
export const MAP_VIEWBOX_H = 658;

const CROP_X0 = 0.08;
const CROP_W = 0.64; // 0.08 -> 0.72
const CROP_Y0 = 0.02;
const CROP_H = 0.86; // 0.02 -> 0.88

function toViewBox(ox: number, oy: number): [number, number] {
  const vx = ((ox - CROP_X0) / CROP_W) * MAP_VIEWBOX_W;
  const vy = ((oy - CROP_Y0) / CROP_H) * MAP_VIEWBOX_H;
  return [Number(vx.toFixed(1)), Number(vy.toFixed(1))];
}

export function siteToNorm(ox: number, oy: number): [number, number] {
  const nx = (ox - CROP_X0) / CROP_W;
  const ny = (oy - CROP_Y0) / CROP_H;
  return [Number(nx.toFixed(4)), Number(ny.toFixed(4))];
}

function toSvgPoints(pts: Array<[number, number]>): string {
  return pts
    .map(([ox, oy]) => {
      const [vx, vy] = toViewBox(ox, oy);
      return `${vx},${vy}`;
    })
    .join(' ');
}

function diamondSvgPoints(ox: number, oy: number, radiusPx = 11): string {
  const [cx, cy] = toViewBox(ox, oy);
  return `${cx},${(cy - radiusPx).toFixed(1)} ${(cx + radiusPx).toFixed(1)},${cy} ${cx},${(cy + radiusPx).toFixed(1)} ${(cx - radiusPx).toFixed(1)},${cy}`;
}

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

/** Exact 60-point closed polygon of the GEM Main Building footprint (sawtooth alabaster facade at top) */
const RAW_BUILDING_OUTLINE: Array<[number, number]> = [
  [0.5044, 0.4343], [0.5006, 0.4429], [0.4969, 0.4514], [0.4925, 0.4593], [0.4894, 0.4679],
  [0.4863, 0.475], [0.4825, 0.4829], [0.4788, 0.4907], [0.475, 0.5], [0.4706, 0.5086],
  [0.4662, 0.5193], [0.4606, 0.53], [0.455, 0.5443], [0.4469, 0.5614], [0.4369, 0.5836],
  [0.4238, 0.6136], [0.4025, 0.6607], [0.3663, 0.7407], [0.3294, 0.7643], [0.3063, 0.735],
  [0.2794, 0.7193], [0.2662, 0.6814], [0.2475, 0.6571], [0.2556, 0.6071], [0.2625, 0.5679],
  [0.2681, 0.5364], [0.2725, 0.5107], [0.2769, 0.4886], [0.28, 0.4686], [0.2787, 0.4514],
  [0.2694, 0.4343], [0.2631, 0.4143], [0.2819, 0.3993], [0.2938, 0.3857], [0.2969, 0.3693],
  [0.2994, 0.3521], [0.3025, 0.3336], [0.3063, 0.3129], [0.31, 0.2893], [0.3144, 0.2629],
  [0.32, 0.2293], [0.3275, 0.1871], [0.3369, 0.1286], [0.3619, 0.1043], [0.3956, 0.1336],
  [0.4231, 0.1321], [0.4506, 0.1386], [0.4731, 0.1679], [0.4975, 0.1721], [0.5219, 0.1814],
  [0.5406, 0.2014], [0.5775, 0.1914], [0.5962, 0.2143], [0.575, 0.2779], [0.5531, 0.3257],
  [0.5394, 0.3571], [0.5288, 0.38], [0.5206, 0.3979], [0.5144, 0.4121], [0.5094, 0.4236],
];

export const GEM_BUILDING_OUTLINE_SVG = toSvgPoints(RAW_BUILDING_OUTLINE);

/** Subtle surrounding site gardens, entry plaza, and landmarks from the official site plan */
export const GEM_SITE_GARDENS: Array<{ id: string; label: string; svgPoints: string; labelX: number; labelY: number }> = [
  {
    id: 'sculpture-garden',
    label: 'Sculpture Garden',
    svgPoints: toSvgPoints([
      [0.195, 0.02], [0.345, 0.02], [0.312, 0.275], [0.185, 0.155],
    ]),
    labelX: toViewBox(0.255, 0.105)[0],
    labelY: toViewBox(0.255, 0.105)[1],
  },
  {
    id: 'palm-garden',
    label: 'Palm Garden',
    svgPoints: toSvgPoints([
      [0.095, 0.39], [0.268, 0.48], [0.215, 0.86], [0.10, 0.86],
    ]),
    labelX: toViewBox(0.17, 0.65)[0],
    labelY: toViewBox(0.17, 0.65)[1],
  },
  {
    id: 'terraced-gardens',
    label: 'Terraced Gardens',
    svgPoints: toSvgPoints([
      [0.538, 0.355], [0.715, 0.56], [0.715, 0.65], [0.475, 0.515],
    ]),
    labelX: toViewBox(0.58, 0.48)[0],
    labelY: toViewBox(0.58, 0.48)[1],
  },
];

export const GEM_SITE_PLAZA_SVG = toSvgPoints([
  [0.095, 0.02], [0.19, 0.02], [0.305, 0.29], [0.272, 0.475], [0.095, 0.382],
]);

export interface SiteLandmark {
  id: string;
  label: string;
  x: number;
  y: number;
  kind: 'gate' | 'landmark' | 'parking';
}

export const GEM_SITE_LANDMARKS: SiteLandmark[] = [
  { id: 'ticketing', label: 'Ticketing & Entry', ...(() => { const [x, y] = toViewBox(0.145, 0.055); return { x, y }; })(), kind: 'gate' },
  { id: 'obelisk', label: 'Hanging Obelisk', ...(() => { const [x, y] = toViewBox(0.159, 0.347); return { x, y }; })(), kind: 'landmark' },
  { id: 'pyramids-steps', label: 'Pyramids Steps', ...(() => { const [x, y] = toViewBox(0.648, 0.184); return { x, y }; })(), kind: 'landmark' },
  { id: 'events', label: 'Events Area', ...(() => { const [x, y] = toViewBox(0.249, 0.828); return { x, y }; })(), kind: 'landmark' },
  { id: 'parking-1', label: 'P', ...(() => { const [x, y] = toViewBox(0.59, 0.775); return { x, y }; })(), kind: 'parking' },
  { id: 'parking-2', label: 'P', ...(() => { const [x, y] = toViewBox(0.652, 0.785); return { x, y }; })(), kind: 'parking' },
  { id: 'parking-4', label: 'P', ...(() => { const [x, y] = toViewBox(0.428, 0.855); return { x, y }; })(), kind: 'parking' },
];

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

export const GEM_STAIR_ROOMS: StaircaseSideRoom[] = [
  {
    id: 'temp-exhibition',
    label: 'Temporary Exhibition',
    shortLabel: 'Temp. Exhib.',
    level: 1,
    side: 'left',
    svgPoints: toSvgPoints([[0.2843, 0.684], [0.318, 0.684], [0.318, 0.719], [0.2843, 0.719]]),
    labelX: toViewBox(0.3012, 0.7015)[0],
    labelY: toViewBox(0.3012, 0.7015)[1],
    galleryId: 'gal-grand-staircase',
    artifactId: 'art-senusret-pillars',
  },
  {
    id: 'mixed-reality',
    label: 'Mixed Reality Hall',
    shortLabel: 'Mixed Reality',
    level: 1,
    side: 'right',
    svgPoints: toSvgPoints([[0.3374, 0.684], [0.3711, 0.684], [0.3711, 0.719], [0.3374, 0.719]]),
    labelX: toViewBox(0.3542, 0.7015)[0],
    labelY: toViewBox(0.3542, 0.7015)[1],
    galleryId: 'gal-children-pavilion',
    artifactId: 'art-hologram-kv62',
  },
  {
    id: 'archaeology-study',
    label: 'Archaeology Study',
    shortLabel: 'Arch. Study',
    level: 2,
    side: 'left',
    svgPoints: toSvgPoints([[0.267, 0.641], [0.3155, 0.641], [0.3155, 0.676], [0.267, 0.676]]),
    labelX: toViewBox(0.2913, 0.6585)[0],
    labelY: toViewBox(0.2913, 0.6585)[1],
    galleryId: 'gal-old-kingdom',
    artifactId: 'art-menkaure-triad',
  },
  {
    id: 'childrens-museum',
    label: "Children's Museum",
    shortLabel: "Children's",
    level: 2,
    side: 'right',
    svgPoints: toSvgPoints([[0.3422, 0.641], [0.3906, 0.641], [0.3906, 0.676], [0.3422, 0.676]]),
    labelX: toViewBox(0.3664, 0.6585)[0],
    labelY: toViewBox(0.3664, 0.6585)[1],
    galleryId: 'gal-children-pavilion',
    artifactId: 'art-senet-board',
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
}

function normPts(svgPoints: string): number[][] {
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

function buildZone(
  raw: Omit<OfficialMapZone, 'polygon' | 'center' | 'svgPoints' | 'labelX' | 'labelY'> & {
    sitePoly?: Array<[number, number]>;
    sitePin: [number, number];
    isDiamond?: boolean;
  },
): OfficialMapZone {
  const [labelX, labelY] = toViewBox(raw.sitePin[0], raw.sitePin[1]);
  const svgPoints = raw.isDiamond
    ? diamondSvgPoints(raw.sitePin[0], raw.sitePin[1], 11)
    : toSvgPoints(raw.sitePoly ?? []);
  const { sitePoly: _sp, sitePin: _pin, isDiamond: _id, ...rest } = raw;
  return {
    ...rest,
    svgPoints,
    labelX,
    labelY,
    polygon: normPts(svgPoints),
    center: normCenter(labelX, labelY),
  };
}

export const OFFICIAL_GEM_ZONES: OfficialMapZone[] = [
  // ---- GROUND & APPROACH: GRAND HALL, GRAND STAIRCASE & KHUFU'S BOATS MUSEUM ----
  buildZone({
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
    sitePoly: [[0.3535, 0.7065], [0.3388, 0.7546], [0.2472, 0.7178], [0.262, 0.6698]],
    sitePin: [0.305, 0.728],
  }),
  buildZone({
    id: 'zone-grand-staircase',
    code: 'Staircase',
    kind: 'atrium',
    galleryId: 'gal-grand-staircase',
    artifactId: 'art-hatshepsut-sphinx',
    wing: 'approach',
    era: 'era_atrium',
    name: 'Grand Staircase',
    focus: 'Rising processional spine flanked by royal colossi and side halls up to the 12 galleries.',
    highlights: 'Sphinx of Hatshepsut, Senusret I Statues, Temporary Exhibition, Mixed Reality & Children’s Museum',
    hasAccessibleWc: true,
    hasTactile: true,
    sitePoly: [[0.3516, 0.6384], [0.3332, 0.6984], [0.2823, 0.678], [0.3008, 0.6179]],
    sitePin: [0.326, 0.658],
  }),
  buildZone({
    id: 'zone-boat-museum',
    code: 'Khufu Boats',
    kind: 'building',
    galleryId: 'gal-khufu-boat',
    artifactId: 'art-khufu-boat',
    wing: 'approach',
    era: 'era_early',
    name: "Khufu's Boats Museum",
    focus: 'Dedicated pavilion beside the main wedge housing Pharaoh Khufu’s 4,600-year-old cedarwood solar boat.',
    highlights: 'Khufu Solar Boat (nail-free cedarwood barque, 43 m)',
    hasAccessibleWc: true,
    sitePoly: [[0.478, 0.645], [0.618, 0.645], [0.618, 0.742], [0.478, 0.742]],
    sitePin: [0.548, 0.694],
  }),

  // ---- L1: PREHISTORIC TO FIRST INTERMEDIATE PERIOD (c. 700,000 – 2034 BC) ----
  buildZone({
    id: 'gal-01',
    code: '01',
    kind: 'gallery',
    galleryId: 'gal-children-pavilion',
    artifactId: 'art-hologram-kv62',
    wing: 'society',
    era: 'era_early',
    name: 'Gallery 01 · Early Society',
    focus: 'Nearest the Grand Staircase, exploring Prehistoric to Old Kingdom communities along the Nile.',
    highlights: 'Predynastic pottery, early tools, Nile village life',
    hasAccessibleWc: true,
    sitePoly: [[0.3964, 0.5571], [0.3716, 0.6378], [0.345, 0.6271], [0.3698, 0.5464]],
    sitePin: [0.3707, 0.5921],
  }),
  buildZone({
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
    sitePoly: [[0.3647, 0.5443], [0.3399, 0.625], [0.3132, 0.6143], [0.338, 0.5336]],
    sitePin: [0.339, 0.5793],
  }),
  buildZone({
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
    sitePoly: [[0.333, 0.5316], [0.3082, 0.6123], [0.2815, 0.6016], [0.3063, 0.5209]],
    sitePin: [0.3072, 0.5666],
  }),

  // ---- L2: MIDDLE KINGDOM & SECOND INTERMEDIATE PERIOD (c. 2034 – 1550 BC) ----
  buildZone({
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
    sitePoly: [[0.3593, 0.4343], [0.3346, 0.515], [0.3038, 0.5026], [0.3286, 0.4219]],
    sitePin: [0.3316, 0.4685],
  }),
  buildZone({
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
    sitePoly: [[0.396, 0.449], [0.3712, 0.5297], [0.3404, 0.5173], [0.3652, 0.4366]],
    sitePin: [0.3682, 0.4832],
  }),
  buildZone({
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
    connectedCaves: ['Cave 3 · Deir El-Medina'],
    hasAccessibleWc: true,
    sitePoly: [[0.4326, 0.4637], [0.4078, 0.5444], [0.377, 0.532], [0.4018, 0.4513]],
    sitePin: [0.4048, 0.4979],
  }),

  // ---- L3: NEW KINGDOM (c. 1550 – 1069 BC) ----
  buildZone({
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
    sitePoly: [[0.4621, 0.3676], [0.4373, 0.4483], [0.4065, 0.436], [0.4313, 0.3553]],
    sitePin: [0.4343, 0.4018],
  }),
  buildZone({
    id: 'gal-08',
    code: '08',
    kind: 'gallery',
    galleryId: 'gal-tutankhamun',
    artifactId: 'art-tut-mask',
    wing: 'kingship',
    era: 'era_new',
    name: 'Gallery 08 · New Kingdom & Tutankhamun',
    focus: 'Peak of New Kingdom kingship and the complete unified treasures of Tomb KV62.',
    highlights: 'Golden Funerary Mask of Tutankhamun, Golden Throne, Royal Chariots',
    connectedCaves: ['Cave 3 · Deir El-Medina'],
    hasAccessibleWc: true,
    sitePoly: [[0.4255, 0.3529], [0.4007, 0.4336], [0.3699, 0.4213], [0.3947, 0.3406]],
    sitePin: [0.3977, 0.3871],
  }),
  buildZone({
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
    connectedCaves: ['Cave 2 · Valley of the Kings'],
    sitePoly: [[0.3889, 0.3382], [0.3641, 0.4189], [0.3333, 0.4066], [0.3581, 0.3259]],
    sitePin: [0.3611, 0.3724],
  }),

  // ---- L4: THIRD INTERMEDIATE TO GRAECO-ROMAN PERIOD (c. 1069 BC – 394 AD) ----
  buildZone({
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
    sitePoly: [[0.4236, 0.2443], [0.3988, 0.325], [0.3749, 0.3154], [0.3997, 0.2347]],
    sitePin: [0.3993, 0.2798],
  }),
  buildZone({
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
    sitePoly: [[0.4521, 0.2557], [0.4273, 0.3364], [0.4034, 0.3268], [0.4282, 0.2461]],
    sitePin: [0.4277, 0.2913],
  }),
  buildZone({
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
    sitePoly: [[0.4806, 0.2672], [0.4558, 0.3478], [0.4318, 0.3382], [0.4566, 0.2576]],
    sitePin: [0.4562, 0.3027],
  }),

  // ---- THE FOUR OFFICIAL CAVES (Numbered Diamonds from PDF Page 3 & 16) ----
  buildZone({
    id: 'side-cave-1',
    code: '1',
    kind: 'cave',
    galleryId: 'gal-old-kingdom',
    artifactId: 'art-hathor-sistrum',
    wing: 'kingship',
    era: 'era_early',
    name: 'Cave 1 · Priestesses of Hathor',
    focus: 'Quiet sacred music alcove tucked between the gallery bands.',
    highlights: 'Bronze Sistrum of Hathor, sacred musical reliefs',
    sitePin: [0.402, 0.3349],
    isDiamond: true,
  }),
  buildZone({
    id: 'side-cave-2',
    code: '2',
    kind: 'cave',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-book-of-dead',
    wing: 'beliefs',
    era: 'era_new',
    name: 'Cave 2 · Valley of the Kings',
    focus: 'Dimmed royal burial passage sitting between Gallery 04 and Gallery 09.',
    highlights: 'Book of the Dead illuminated scroll, royal tomb paintings',
    sitePin: [0.2962, 0.4003],
    isDiamond: true,
  }),
  buildZone({
    id: 'side-cave-3',
    code: '3',
    kind: 'cave',
    galleryId: 'gal-middle-kingdom',
    artifactId: 'art-artisan-ostracon',
    wing: 'society',
    era: 'era_middle',
    name: 'Cave 3 · Deir El-Medina',
    focus: 'Intimate tomb-builders’ village alcove between Galleries 06 and 07.',
    highlights: 'Painted Artisan Ostracon, village letters and tools',
    sitePin: [0.4107, 0.4463],
    isDiamond: true,
  }),
  buildZone({
    id: 'side-cave-4',
    code: '4',
    kind: 'cave',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-fayoum-portrait',
    wing: 'society',
    era: 'era_late',
    name: 'Cave 4 · Underwater Cities',
    focus: 'Submerged Mediterranean harbor alcove near the pyramid-end galleries.',
    highlights: 'Fayoum Wax Portrait, sunken Heracleion & Canopus artifacts',
    sitePin: [0.4015, 0.5505],
    isDiamond: true,
  }),
];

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

export const FLOOR_META: Record<Floor, FloorMeta> = {
  0: {
    floor: 0,
    name: 'Grand Egyptian Museum · Real Footprint Plan',
    shortLabel: 'Ground',
    outerWall: RAW_BUILDING_OUTLINE.map(([ox, oy]) => siteToNorm(ox, oy)),
    landmarks: [
      { id: 'lm-entrance', label: 'Main Entrance', point: siteToNorm(0.285, 0.725) },
      { id: 'lm-obelisk', label: 'Hanging Obelisk', point: siteToNorm(0.159, 0.347) },
    ],
  },
  1: {
    floor: 1,
    name: 'Level 1 · Grand Staircase & Boats Museum',
    shortLabel: 'Level 1',
    outerWall: RAW_BUILDING_OUTLINE.map(([ox, oy]) => siteToNorm(ox, oy)),
    landmarks: [
      { id: 'lm-stair-1', label: 'Grand Staircase', point: siteToNorm(0.326, 0.658) },
    ],
  },
  2: {
    floor: 2,
    name: 'Level 2–3 · Twelve Main Galleries & Tutankhamun',
    shortLabel: 'Level 2',
    outerWall: RAW_BUILDING_OUTLINE.map(([ox, oy]) => siteToNorm(ox, oy)),
    landmarks: [
      { id: 'lm-pyramids-view', label: 'Giza Pyramids Facade', point: siteToNorm(0.45, 0.14) },
    ],
  },
};

function zoneGeo(id: string, floor: Floor) {
  const z = OFFICIAL_GEM_ZONES.find((item) => item.id === id)!;
  return { floor, polygon: z.polygon, center: z.center };
}

/**
 * Maps every route gallery ID onto its real physical zone inside the GEM footprint.
 */
export const GALLERY_POLYGONS: Record<
  string,
  { floor: Floor; polygon: number[][]; center: [number, number] }
> = {
  'gal-grand-hall': zoneGeo('zone-grand-hall', 0),
  'gal-grand-staircase': zoneGeo('zone-grand-staircase', 1),
  'gal-children-pavilion': {
    floor: 0,
    polygon: normPts(GEM_STAIR_ROOMS[3]!.svgPoints),
    center: normCenter(GEM_STAIR_ROOMS[3]!.labelX, GEM_STAIR_ROOMS[3]!.labelY),
  },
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
