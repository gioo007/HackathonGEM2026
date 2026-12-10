import type { Floor } from '@/lib/types';

/**
 * OFFICIAL GEM MAIN GALLERIES & ATRIUM FLOORPLAN
 * Derived directly from the Grand Egyptian Museum Exhibition Department brochure layout
 * (commit 1ffaeba `InteractiveGemMap.tsx`), normalized to 0..1 over the 580x420 viewBox:
 * - Main Entrance Atrium (Ramses II) & Grand Staircase spine on the left approach
 * - 3 diagonal thematic wings:
 *     Society  (01 -> 06 -> Cave 3 -> 07 -> Cave 4 -> 12)
 *     Kingship (02 -> Cave 1 -> 05 -> 08 -> 11)
 *     Beliefs  (03 -> 04 -> Cave 2 -> 09 -> 10)
 * - 4 chronological eras (Prehistoric–Old Kingdom, Middle Kingdom, New Kingdom, Late–Greco-Roman)
 * - 4 official Caves:
 *     Cave 1: Priestesses of Goddess Hathor
 *     Cave 2: Valley of the Kings
 *     Cave 3: Deir El-Medina
 *     Cave 4: Underwater Cities
 */

export const MAP_VIEWBOX_W = 580;
export const MAP_VIEWBOX_H = 420;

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
    color: '#CBB894',
    stroke: '#1C3C6E',
    years: 'Atrium & Spine',
    label: 'Grand Hall & Staircase',
  },
  era_early: {
    color: '#46644B',
    stroke: '#2E4633',
    years: '700,000 – 2034 BC',
    label: 'Prehistoric & Old Kingdom',
  },
  era_middle: {
    color: '#5787BD',
    stroke: '#3A6290',
    years: '2034 – 1550 BC',
    label: 'Middle Kingdom',
  },
  era_new: {
    color: '#C78834',
    stroke: '#96611A',
    years: '1550 – 1069 BC',
    label: 'New Kingdom',
  },
  era_late: {
    color: '#9C3B32',
    stroke: '#70241D',
    years: '1069 BC – 394 AD',
    label: 'Third Intermediate – Greco-Roman',
  },
};

export const WING_META: Record<ThemeWingId, string> = {
  approach: 'Atrium & Staircase',
  society: 'Society',
  kingship: 'Kingship',
  beliefs: 'Beliefs',
};

export interface OfficialMapZone {
  id: string;
  code: string;
  kind: 'atrium' | 'gallery' | 'cave';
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
  /** Exact official polygon vertices in 580x420 viewBox */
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

function zone(
  raw: Omit<OfficialMapZone, 'polygon' | 'center'>,
): OfficialMapZone {
  return {
    ...raw,
    polygon: normPts(raw.svgPoints),
    center: normCenter(raw.labelX, raw.labelY),
  };
}

export const OFFICIAL_GEM_ZONES: OfficialMapZone[] = [
  // ---- APPROACH: GRAND HALL ATRIUM & GRAND STAIRCASE ----
  zone({
    id: 'zone-grand-hall',
    code: 'Atrium',
    kind: 'atrium',
    galleryId: 'gal-grand-hall',
    artifactId: 'art-ramses-ii',
    wing: 'approach',
    era: 'era_atrium',
    name: 'Grand Hall (Atrium) · Ramses II',
    focus:
      'Sunlit glass-and-alabaster entrance hall anchored by the 83-ton Colossal Statue of Ramses II.',
    highlights: 'Colossal Statue of Ramses II · Victory Column of Merenptah · Panoramic Lifts',
    hasAccessibleWc: true,
    hasTactile: true,
    svgPoints: '26,314 148,314 176,386 52,386',
    labelX: 100,
    labelY: 352,
  }),
  zone({
    id: 'zone-grand-staircase',
    code: 'Staircase',
    kind: 'atrium',
    galleryId: 'gal-grand-staircase',
    artifactId: 'art-hatshepsut-sphinx',
    wing: 'approach',
    era: 'era_atrium',
    name: 'Grand Staircase · Royal Colossi',
    focus:
      'Ascending processional spine lined with 60+ royal statues leading up to the Main Galleries and Giza Pyramids horizon.',
    highlights: 'Sphinx of Hatshepsut · Seated Statues of Senusret I · Step-Free Travelators',
    hasAccessibleWc: true,
    hasTactile: true,
    svgPoints: '22,196 106,196 146,304 60,304',
    labelX: 84,
    labelY: 252,
  }),

  // ---- SOCIETY WING (Left diagonal band: 01 -> 06 -> Cave 3 -> 07 -> Cave 4 -> 12) ----
  zone({
    id: 'gal-01',
    code: '01',
    kind: 'gallery',
    galleryId: 'gal-children-pavilion',
    artifactId: 'art-hologram-kv62',
    wing: 'society',
    era: 'era_early',
    name: 'Gallery 01 · Early Egyptian Society',
    focus:
      'Everyday life, early Nile communities, farming, crafts, writing origins, and family statues from Prehistoric to Old Kingdom Egypt.',
    highlights: 'Main Entrance & Exit · Seated Family Statues · Early Palette Reliefs',
    connectedCaves: ['Cave 3 · Deir El-Medina'],
    hasAccessibleWc: true,
    hasTactile: true,
    svgPoints: '220,318 286,318 326,386 258,386',
    labelX: 272,
    labelY: 355,
  }),
  zone({
    id: 'gal-06',
    code: '06',
    kind: 'gallery',
    galleryId: 'gal-middle-kingdom',
    artifactId: 'art-scribe-models',
    wing: 'society',
    era: 'era_middle',
    name: 'Gallery 06 · Middle Kingdom Society',
    focus:
      'Rise of the middle class, scribes, workshops, Nile trade models, and finely painted wooden daily-life scenes.',
    highlights: 'Painted Nile Boat & Bakery Models · Scribe Workshops · Ceremonial Dishes',
    connectedCaves: ['Cave 3 · Deir El-Medina'],
    hasAccessibleWc: true,
    hasTactile: true,
    svgPoints: '176,238 242,238 284,312 218,312',
    labelX: 229,
    labelY: 278,
  }),
  zone({
    id: 'cave-deir-medina',
    code: 'Cave 3',
    kind: 'cave',
    galleryId: 'gal-middle-kingdom',
    artifactId: 'art-artisan-ostracon',
    wing: 'society',
    era: 'era_new',
    name: 'Cave 3 · Deir El-Medina',
    focus:
      'Intimate cave gallery dedicated to the royal artisans and builders who carved and painted the tombs of the Valley of the Kings.',
    highlights: 'Artisan Ostraca · Limestone Sketches · Workers Village Artifacts',
    connectedGalleries: ['Gallery 06', 'Gallery 07'],
    svgPoints: '162,212 228,212 240,234 174,234',
    labelX: 201,
    labelY: 227,
  }),
  zone({
    id: 'gal-07',
    code: '07',
    kind: 'gallery',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-royal-dyad',
    wing: 'society',
    era: 'era_new',
    name: 'Gallery 07 · New Kingdom Society',
    focus:
      'Cosmopolitan life at the height of the Egyptian Empire: luxury glass, jewelry, music, medicine, and Amarna portraiture.',
    highlights: 'Polychrome Fish Glass Vessel · Amarna Reliefs · Noble Cosmetics',
    connectedCaves: ['Cave 3 · Deir El-Medina', 'Cave 4 · Underwater Cities'],
    hasAccessibleWc: true,
    hasTactile: true,
    svgPoints: '118,134 184,134 226,208 160,208',
    labelX: 171,
    labelY: 174,
  }),
  zone({
    id: 'cave-underwater',
    code: 'Cave 4',
    kind: 'cave',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-fayoum-portrait',
    wing: 'society',
    era: 'era_late',
    name: 'Cave 4 · Underwater Cities',
    focus:
      'Atmospheric cave showcasing sunken Mediterranean treasures recovered from Thonis-Heracleion and Canopus off Alexandria.',
    highlights: 'Sunken Harbour Relics · Marine Archaeology · Submerged Statuary',
    connectedGalleries: ['Gallery 07', 'Gallery 12'],
    svgPoints: '104,108 170,108 182,130 116,130',
    labelX: 143,
    labelY: 123,
  }),
  zone({
    id: 'gal-12',
    code: '12',
    kind: 'gallery',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-fayoum-portrait',
    wing: 'society',
    era: 'era_late',
    name: 'Gallery 12 · Greco-Roman Society',
    focus:
      'Cultural fusion across Alexandria and the Fayoum: draped portraiture, multicultural households, coinage, and late antique daily life.',
    highlights: 'Draped Classical Statues · Fayoum Portraits · Hellenistic Glass',
    connectedCaves: ['Cave 4 · Underwater Cities'],
    hasTactile: true,
    svgPoints: '64,38 130,38 168,104 102,104',
    labelX: 116,
    labelY: 74,
  }),

  // ---- KINGSHIP WING (Center diagonal band: 02 -> Cave 1 -> 05 -> 08 -> 11) ----
  zone({
    id: 'gal-02',
    code: '02',
    kind: 'gallery',
    galleryId: 'gal-old-kingdom',
    artifactId: 'art-menkaure-triad',
    wing: 'kingship',
    era: 'era_early',
    name: 'Gallery 02 · Old Kingdom Kingship',
    focus:
      'Unification of Upper & Lower Egypt, divine monarchy, royal triads, and the pyramid-building pharaohs.',
    highlights: 'Royal Triads · Pyramid Builders · Royal Regalia & Seals',
    connectedCaves: ['Cave 1 · Priestesses of Goddess Hathor'],
    hasAccessibleWc: true,
    hasTactile: true,
    svgPoints: '310,308 378,308 422,380 352,380',
    labelX: 365,
    labelY: 348,
  }),
  zone({
    id: 'cave-hathor',
    code: 'Cave 1',
    kind: 'cave',
    galleryId: 'gal-grand-hall',
    artifactId: 'art-hathor-sistrum',
    wing: 'kingship',
    era: 'era_middle',
    name: 'Cave 1 · Priestesses of Goddess Hathor',
    focus:
      'Sacred cave celebrating the music, sistra, rituals, and high-status priestesses devoted to Goddess Hathor.',
    highlights: 'Hathor Ritual Sistra · Ceremonial Collars · Temple Votives',
    connectedGalleries: ['Gallery 02', 'Gallery 05'],
    svgPoints: '296,282 364,282 376,304 308,304',
    labelX: 336,
    labelY: 297,
  }),
  zone({
    id: 'gal-05',
    code: '05',
    kind: 'gallery',
    galleryId: 'gal-middle-kingdom',
    artifactId: 'art-senusret-pillars',
    wing: 'kingship',
    era: 'era_middle',
    name: 'Gallery 05 · Middle Kingdom Kingship',
    focus:
      'Reunification under Mentuhotep II and Senusret III, expressive royal portraiture, fortress frontiers, and statecraft.',
    highlights: 'Royal Granite Busts · Pyramidion Stones · Court Architecture',
    connectedCaves: ['Cave 1 · Priestesses of Goddess Hathor'],
    hasTactile: true,
    svgPoints: '254,210 322,210 362,278 294,278',
    labelX: 308,
    labelY: 247,
  }),
  zone({
    id: 'gal-08',
    code: '08',
    kind: 'gallery',
    galleryId: 'gal-tutankhamun',
    artifactId: 'art-tut-mask',
    wing: 'kingship',
    era: 'era_new',
    name: 'Gallery 08 · New Kingdom Kingship & Tutankhamun',
    focus:
      'Golden age of Hatshepsut, Tutankhamun, and Ramses II — royal tombs, golden funerary mask, throne, chariots, and imperial splendor.',
    highlights: 'Tutankhamun Golden Mask · Ceremonial Throne · Diplomatic Treaties',
    connectedCaves: ['Cave 2 · Valley of the Kings'],
    hasAccessibleWc: true,
    hasTactile: true,
    svgPoints: '204,124 272,124 320,206 252,206',
    labelX: 262,
    labelY: 168,
  }),
  zone({
    id: 'gal-11',
    code: '11',
    kind: 'gallery',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-pyramids-vista',
    wing: 'kingship',
    era: 'era_late',
    name: 'Gallery 11 · Late & Ptolemaic Kingship',
    focus:
      'Nubian, Saite, and Ptolemaic rulers blending pharaonic royal traditions with Mediterranean power, beside the Pyramids horizon.',
    highlights: 'Ptolemaic Royal Portraits · Dual-Script Decrees · Giza Vista',
    hasTactile: true,
    svgPoints: '166,58 234,58 270,120 202,120',
    labelX: 218,
    labelY: 92,
  }),

  // ---- BELIEFS WING (Right diagonal band: 03 -> 04 -> Cave 2 -> 09 -> 10) ----
  zone({
    id: 'gal-03',
    code: '03',
    kind: 'gallery',
    galleryId: 'gal-khufu-boat',
    artifactId: 'art-khufu-boat',
    wing: 'beliefs',
    era: 'era_early',
    name: 'Gallery 03 · Early Beliefs & Khufu Solar Boat',
    focus:
      'Creation myths, solar barque theology, false doors, mastaba chapels, and Pharaoh Khufu’s 4,600-year-old cedarwood Solar Boat.',
    highlights: 'Khufu Solar Boat · Carved False Doors · Early Pyramid Texts',
    hasAccessibleWc: true,
    hasTactile: true,
    svgPoints: '414,308 486,308 538,388 462,388',
    labelX: 475,
    labelY: 352,
  }),
  zone({
    id: 'gal-04',
    code: '04',
    kind: 'gallery',
    galleryId: 'gal-middle-kingdom',
    artifactId: 'art-scribe-models',
    wing: 'beliefs',
    era: 'era_middle',
    name: 'Gallery 04 · Middle Kingdom Beliefs',
    focus:
      'Democratization of the afterlife, Coffin Texts, Osiris pilgrimage at Abydos, and richly inscribed cedar coffins.',
    highlights: 'Inscribed Coffin Texts · Canopic Jars · Sacred Pilgrim Vessels',
    connectedCaves: ['Cave 2 · Valley of the Kings'],
    hasTactile: true,
    svgPoints: '364,230 436,230 484,304 412,304',
    labelX: 424,
    labelY: 270,
  }),
  zone({
    id: 'cave-valley-kings',
    code: 'Cave 2',
    kind: 'cave',
    galleryId: 'gal-grand-hall',
    artifactId: 'art-book-of-dead',
    wing: 'beliefs',
    era: 'era_new',
    name: 'Cave 2 · Valley of the Kings',
    focus:
      'Immersive tomb-like cave exploring royal burial chambers, underworld books, and sacred guardian figures from the Valley of the Kings.',
    highlights: 'Book of the Dead · Book of the Amduat · Royal Shabtis',
    connectedGalleries: ['Gallery 04', 'Gallery 09'],
    svgPoints: '350,204 422,204 434,226 362,226',
    labelX: 392,
    labelY: 219,
  }),
  zone({
    id: 'gal-09',
    code: '09',
    kind: 'gallery',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-royal-dyad',
    wing: 'beliefs',
    era: 'era_new',
    name: 'Gallery 09 · New Kingdom Beliefs & Royal Dyad',
    focus:
      'Great temple cults of Amun-Ra, royal statuary, the Book of the Dead, golden funerary masks, and painted anthropoid coffins.',
    highlights: 'Royal Dyad · Book of the Dead Papyri · Gilded Coffins',
    connectedCaves: ['Cave 2 · Valley of the Kings'],
    hasAccessibleWc: true,
    hasTactile: true,
    svgPoints: '306,126 378,126 420,200 348,200',
    labelX: 363,
    labelY: 166,
  }),
  zone({
    id: 'gal-10',
    code: '10',
    kind: 'gallery',
    galleryId: 'gal-new-kingdom',
    artifactId: 'art-pyramids-vista',
    wing: 'beliefs',
    era: 'era_late',
    name: 'Gallery 10 · Late & Greco-Roman Beliefs',
    focus:
      'Sacred animal cults (Bastet cats, ibis, Apis), temples of Isis, gilded mummy masks, and views toward the Giza Plateau.',
    highlights: 'Bronze Bastet Cat · Gilded Mummy Cases · Pyramids Vista Terrace',
    hasTactile: true,
    svgPoints: '254,40 326,40 376,122 304,122',
    labelX: 315,
    labelY: 84,
  }),
];

// Keep compatibility exports for routing, build-panoramas.mjs, and Floor tabs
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
    name: 'Grand Egyptian Museum · Full Exhibition Plan',
    shortLabel: 'Ground',
    outerWall: [
      [0.03, 0.06],
      [0.95, 0.06],
      [0.96, 0.94],
      [0.03, 0.94],
    ],
    landmarks: [
      { id: 'lm-entrance', label: 'Main Entrance', point: [0.30, 0.88] },
      { id: 'lm-lifts-0', label: 'Panoramic Lifts', point: [0.22, 0.72] },
    ],
  },
  1: {
    floor: 1,
    name: 'Level 1 · Grand Staircase & Early Kingdoms',
    shortLabel: 'Level 1',
    outerWall: [
      [0.03, 0.06],
      [0.95, 0.06],
      [0.96, 0.94],
      [0.03, 0.94],
    ],
    landmarks: [
      { id: 'lm-stair-1', label: 'Grand Staircase', point: [0.15, 0.60] },
    ],
  },
  2: {
    floor: 2,
    name: 'Level 2 · Tutankhamun & Upper Galleries',
    shortLabel: 'Level 2',
    outerWall: [
      [0.03, 0.06],
      [0.95, 0.06],
      [0.96, 0.94],
      [0.03, 0.94],
    ],
    landmarks: [
      { id: 'lm-pyramids-view', label: 'Giza Pyramids Horizon', point: [0.54, 0.08] },
    ],
  },
};

function zoneGeo(id: string, floor: Floor) {
  const z = OFFICIAL_GEM_ZONES.find((item) => item.id === id)!;
  return { floor, polygon: z.polygon, center: z.center };
}

/**
 * Maps every route gallery ID cleanly onto its exact official GEM brochure polygon!
 * Consumed by build-panoramas.mjs, navigation.ts, and IndoorFloorplan.tsx.
 */
export const GALLERY_POLYGONS: Record<
  string,
  { floor: Floor; polygon: number[][]; center: [number, number] }
> = {
  'gal-grand-hall': zoneGeo('zone-grand-hall', 0),
  'gal-grand-staircase': zoneGeo('zone-grand-staircase', 1),
  'gal-children-pavilion': zoneGeo('gal-01', 0),
  'gal-old-kingdom': zoneGeo('gal-02', 1),
  'gal-khufu-boat': zoneGeo('gal-03', 1),
  'gal-middle-kingdom': zoneGeo('gal-06', 1),
  'gal-tutankhamun': zoneGeo('gal-08', 2),
  'gal-new-kingdom': zoneGeo('gal-09', 2),
};

export const SIDE_AREAS: SideAreaZone[] = OFFICIAL_GEM_ZONES.filter(
  (z) => z.kind === 'cave',
).map((z) => ({
  id: z.id,
  galleryId: z.galleryId,
  name: z.name,
  shortTag: z.code,
  floor: 0,
  artifactId: z.artifactId,
  description: z.focus,
  polygon: z.polygon,
  center: z.center,
  points: 300,
}));
