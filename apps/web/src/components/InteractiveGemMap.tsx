import { useEffect, useMemo, useState } from 'react';
import type {
  CrowdHeatmapPresetId,
  CrowdHeatmapSnapshot,
  LocalizedText,
  PrevisitBundleResponse,
} from '@gem/shared';
import { apiClient } from '../api/client.js';
import { useI18n } from '../i18n.js';

type EraId = 'era_early' | 'era_middle' | 'era_new' | 'era_late';
type ThemeWingId = 'society' | 'kingship' | 'beliefs';

interface GemMapZone {
  id: string;
  code: string;
  kind: 'gallery' | 'cave';
  backendGalleryId: string;
  wing: ThemeWingId;
  era: EraId;
  name: LocalizedText;
  focus: LocalizedText;
  highlights: LocalizedText;
  connectedCaves?: string[];
  connectedGalleries?: string[];
  hasAccessibleWc?: boolean;
  hasTactile?: boolean;
  /** SVG polygon points in 0..640 x 0..420 viewBox */
  points: string;
  labelX: number;
  labelY: number;
}

const ERA_META: Record<
  EraId,
  { color: string; stroke: string; years: LocalizedText; label: LocalizedText }
> = {
  era_early: {
    color: '#46644B',
    stroke: '#2E4633',
    years: { en: 'About 700,000 – 2034 BC', ar: 'حوالي 700,000 – 2034 ق.م' },
    label: { en: 'Prehistoric & Old Kingdom', ar: 'ما قبل التاريخ والدولة القديمة' },
  },
  era_middle: {
    color: '#5787BD',
    stroke: '#3A6290',
    years: { en: 'About 2034 – 1550 BC', ar: 'حوالي 2034 – 1550 ق.م' },
    label: { en: 'Middle Kingdom', ar: 'الدولة الوسطى' },
  },
  era_new: {
    color: '#C78834',
    stroke: '#96611A',
    years: { en: 'About 1550 – 1069 BC', ar: 'حوالي 1550 – 1069 ق.م' },
    label: { en: 'New Kingdom', ar: 'الدولة الحديثة' },
  },
  era_late: {
    color: '#9C3B32',
    stroke: '#70241D',
    years: { en: 'About 1069 BC – 394 AD', ar: 'حوالي 1069 ق.م – 394 م' },
    label: { en: 'Third Intermediate – Greco-Roman', ar: 'الانتقال الثالث – اليوناني الروماني' },
  },
};

const WING_META: Record<ThemeWingId, LocalizedText> = {
  society: { en: 'Society', ar: 'المجتمع' },
  kingship: { en: 'Kingship', ar: 'الملكية' },
  beliefs: { en: 'Beliefs', ar: 'المعتقدات' },
};

/**
 * Official GEM Main Galleries layout matching the Exhibition Department brochure:
 * - 3 diagonal thematic wings: Society (01, 06, 07, 12), Kingship (02, 05, 08, 11), Beliefs (03, 04, 09, 10)
 * - 4 chronological eras (Green, Blue, Ochre, Crimson)
 * - 4 official Caves:
 *   Cave 1: Priestesses of Goddess Hathor
 *   Cave 2: Valley of the Kings
 *   Cave 3: Deir El-Medina
 *   Cave 4: Underwater Cities
 */
const GEM_MAP_ZONES: GemMapZone[] = [
  // ---- SOCIETY WING (Left diagonal band: 01 -> 06 -> Cave 3 -> 07 -> Cave 4 -> 12) ----
  {
    id: 'gal-01',
    code: '01',
    kind: 'gallery',
    backendGalleryId: 'gallery-predynastic',
    wing: 'society',
    era: 'era_early',
    name: { en: 'Gallery 01 · Early Egyptian Society', ar: 'قاعة 01 · المجتمع المصري المبكر' },
    focus: {
      en: 'Everyday life, early Nile communities, farming, crafts, writing origins, and family statues from Prehistoric to Old Kingdom Egypt.',
      ar: 'الحياة اليومية والمجتمعات المبكرة على ضفاف النيل والزراعة والحرف ونشأة الكتابة وتماثيل الأسرة في الدولة القديمة.',
    },
    highlights: {
      en: 'Main Entrance & Exit · Seated Family Statues · Early Palette Reliefs',
      ar: 'المدخل والمخرج الرئيسي · تماثيل الأسرة الجالسة · لوحات ما قبل الأسرات',
    },
    connectedCaves: ['Cave 3 · Deir El-Medina'],
    hasAccessibleWc: true,
    hasTactile: true,
    points: '220,318 286,318 326,386 258,386',
    labelX: 272,
    labelY: 355,
  },
  {
    id: 'gal-06',
    code: '06',
    kind: 'gallery',
    backendGalleryId: 'gallery-middle-kingdom',
    wing: 'society',
    era: 'era_middle',
    name: { en: 'Gallery 06 · Middle Kingdom Society', ar: 'قاعة 06 · مجتمع الدولة الوسطى' },
    focus: {
      en: 'Rise of the middle class, scribes, workshops, Nile trade models, and finely painted wooden daily-life scenes.',
      ar: 'صعود الطبقة الوسطى والكتبة والورش ونماذج التجارة النيلية ومشاهد الحياة اليومية الخشبية.',
    },
    highlights: {
      en: 'Decorated Ceremonial Dishes · Scribe Workshops · Trade Models',
      ar: 'أطباق احتفالية مزخرفة · ورش الكتبة · نماذج التجارة',
    },
    connectedCaves: ['Cave 3 · Deir El-Medina'],
    hasAccessibleWc: true,
    hasTactile: true,
    points: '176,238 242,238 284,312 218,312',
    labelX: 229,
    labelY: 278,
  },
  {
    id: 'cave-3',
    code: 'Cave 3',
    kind: 'cave',
    backendGalleryId: 'four-caves',
    wing: 'society',
    era: 'era_new',
    name: { en: 'Cave 3 · Deir El-Medina', ar: 'الكهف 3 · دير المدينة' },
    focus: {
      en: 'Intimate cave gallery dedicated to the royal artisans and builders of Deir El-Medina who carved and painted the tombs of the Valley of the Kings.',
      ar: 'كهف مخصص لحرفيي وفناني دير المدينة الذين نحتوا وزينوا مقابر وادي الملوك.',
    },
    highlights: {
      en: 'Artisan Ostraca · Limestone Sketches · Workers Village Artifacts',
      ar: 'شقفات الفنانين · رسوم الحجر الجيري · آثار قرية العمال',
    },
    connectedGalleries: ['Gallery 06', 'Gallery 07'],
    points: '162,212 228,212 240,234 174,234',
    labelX: 201,
    labelY: 227,
  },
  {
    id: 'gal-07',
    code: '07',
    kind: 'gallery',
    backendGalleryId: 'gallery-new-kingdom',
    wing: 'society',
    era: 'era_new',
    name: { en: 'Gallery 07 · New Kingdom Society', ar: 'قاعة 07 · مجتمع الدولة الحديثة' },
    focus: {
      en: 'Cosmopolitan life at the height of the Egyptian Empire: luxury glass, jewelry, music, medicine, and Amarna portraiture.',
      ar: 'الحياة المزدهرة في عصر الإمبراطورية المصرية: الزجاج الفاخر والحلي والموسيقى والطب وفن العمارنة.',
    },
    highlights: {
      en: 'Polychrome Fish Glass Vessel · Amarna Reliefs · Noble Cosmetics',
      ar: 'إناء السمكة الزجاجي الملون · نقوش العمارنة · أدوات الزينة',
    },
    connectedCaves: ['Cave 3 · Deir El-Medina', 'Cave 4 · Underwater Cities'],
    hasAccessibleWc: true,
    hasTactile: true,
    points: '118,134 184,134 226,208 160,208',
    labelX: 171,
    labelY: 174,
  },
  {
    id: 'cave-4',
    code: 'Cave 4',
    kind: 'cave',
    backendGalleryId: 'four-caves',
    wing: 'society',
    era: 'era_late',
    name: { en: 'Cave 4 · Underwater Cities', ar: 'الكهف 4 · المدن الغارقة' },
    focus: {
      en: 'Atmospheric cave showcasing sunken Mediterranean treasures recovered from Thonis-Heracleion and Canopus off Alexandria.',
      ar: 'كهف يعرض كنوز المدن الغارقة في البحر المتوسط من هرقليون وكانوب قبالة الإسكندرية.',
    },
    highlights: {
      en: 'Sunken Harbour Relics · Marine Archaeology · Submerged Statuary',
      ar: 'آثار الموانئ الغارقة · الآثار البحرية · التماثيل المستخرجة من البحر',
    },
    connectedGalleries: ['Gallery 07', 'Gallery 12'],
    points: '104,108 170,108 182,130 116,130',
    labelX: 143,
    labelY: 123,
  },
  {
    id: 'gal-12',
    code: '12',
    kind: 'gallery',
    backendGalleryId: 'gallery-greco-roman',
    wing: 'society',
    era: 'era_late',
    name: { en: 'Gallery 12 · Greco-Roman Society', ar: 'قاعة 12 · المجتمع اليوناني الروماني' },
    focus: {
      en: 'Cultural fusion across Alexandria and the Fayoum: draped portraiture, multicultural households, coinage, and late antique daily life.',
      ar: 'التمازج الثقافي في الإسكندرية والفيوم: التماثيل الكلاسيكية والعملات والحياة اليومية.',
    },
    highlights: {
      en: 'Draped Classical Statues · Fayoum Portraits · Hellenistic Glass',
      ar: 'التماثيل الكلاسيكية · بورتريهات الفيوم · الزجاج الهلنستي',
    },
    connectedCaves: ['Cave 4 · Underwater Cities'],
    hasTactile: true,
    points: '64,38 130,38 168,104 102,104',
    labelX: 116,
    labelY: 74,
  },

  // ---- KINGSHIP WING (Center diagonal band: 02 -> Cave 1 -> 05 -> 08 -> 11) ----
  {
    id: 'gal-02',
    code: '02',
    kind: 'gallery',
    backendGalleryId: 'gallery-old-kingdom',
    wing: 'kingship',
    era: 'era_early',
    name: { en: 'Gallery 02 · Old Kingdom Kingship', ar: 'قاعة 02 · الملكية في الدولة القديمة' },
    focus: {
      en: 'Unification of Upper & Lower Egypt, divine monarchy, royal triads, and the pyramid-building pharaohs.',
      ar: 'توحيد مصر العليا والسفلى والملكية المقدسة وثلاثيات الملوك وبناة الأهرام.',
    },
    highlights: {
      en: 'Royal Triads · Pyramid Builders · Royal Regalia & Seals',
      ar: 'الثلاثيات الملكية · بناة الأهرام · الشارات والأختام الملكية',
    },
    connectedCaves: ['Cave 1 · Priestesses of Goddess Hathor'],
    hasAccessibleWc: true,
    hasTactile: true,
    points: '310,308 378,308 422,380 352,380',
    labelX: 365,
    labelY: 348,
  },
  {
    id: 'cave-1',
    code: 'Cave 1',
    kind: 'cave',
    backendGalleryId: 'four-caves',
    wing: 'kingship',
    era: 'era_middle',
    name: {
      en: 'Cave 1 · Priestesses of Goddess Hathor',
      ar: 'الكهف 1 · كاهنات الإلهة حتحور',
    },
    focus: {
      en: 'Sacred cave celebrating the music, sistra, rituals, and high-status priestesses devoted to Goddess Hathor.',
      ar: 'كهف يحتفي بالموسيقى والصلصل والطقوس وكاهنات الإلهة حتحور.',
    },
    highlights: {
      en: 'Hathor Ritual Sistra · Ceremonial Collars · Temple Votives',
      ar: 'صلصل طقوس حتحور · القلائد الاحتفالية · نذور المعبد',
    },
    connectedGalleries: ['Gallery 02', 'Gallery 05'],
    points: '296,282 364,282 376,304 308,304',
    labelX: 336,
    labelY: 297,
  },
  {
    id: 'gal-05',
    code: '05',
    kind: 'gallery',
    backendGalleryId: 'grand-staircase',
    wing: 'kingship',
    era: 'era_middle',
    name: { en: 'Gallery 05 · Middle Kingdom Kingship', ar: 'قاعة 05 · الملكية في الدولة الوسطى' },
    focus: {
      en: 'Reunification under Mentuhotep II and Senusret III, expressive royal portraiture, fortress frontiers, and statecraft.',
      ar: 'إعادة التوحيد في عهد منتوحتب الثاني وسنوسرت الثالث وفن البورتريه الملكي المعبر.',
    },
    highlights: {
      en: 'Royal Granite Busts · Pyramidion Stones · Court Architecture',
      ar: 'تماثيل الجرانيت الملكية · هريمات الأهرام · العمارة الملكية',
    },
    connectedCaves: ['Cave 1 · Priestesses of Goddess Hathor'],
    hasTactile: true,
    points: '254,210 322,210 362,278 294,278',
    labelX: 308,
    labelY: 247,
  },
  {
    id: 'gal-08',
    code: '08',
    kind: 'gallery',
    backendGalleryId: 'tutankhamun-main',
    wing: 'kingship',
    era: 'era_new',
    name: { en: 'Gallery 08 · New Kingdom Kingship', ar: 'قاعة 08 · الملكية في الدولة الحديثة' },
    focus: {
      en: 'Golden age of Hatshepsut, Thutmose III, Tutankhamun, and Ramses II — diplomacy, chariots, royal colossi, and imperial splendor.',
      ar: 'العصر الذهبي لحتشبسوت وتحتمس الثالث وتوت عنخ آمون ورمسيس الثاني — العجلات الحربية والتماثيل الملكية.',
    },
    highlights: {
      en: 'Imperial Pharaohs · Diplomatic Treaties · Golden Royal Insignia',
      ar: 'فراعنة الإمبراطورية · المعاهدات الدبلوماسية · الشارات الملكية الذهبية',
    },
    connectedCaves: ['Cave 2 · Valley of the Kings'],
    hasAccessibleWc: true,
    hasTactile: true,
    points: '204,124 272,124 320,206 252,206',
    labelX: 262,
    labelY: 168,
  },
  {
    id: 'gal-11',
    code: '11',
    kind: 'gallery',
    backendGalleryId: 'gallery-late-period',
    wing: 'kingship',
    era: 'era_late',
    name: { en: 'Gallery 11 · Late & Ptolemaic Kingship', ar: 'قاعة 11 · الملكية المتأخرة والبطلمية' },
    focus: {
      en: 'Nubian, Saite, and Ptolemaic rulers blending pharaonic royal traditions with Mediterranean imperial power.',
      ar: 'حكام العصر المتأخر والبطالمة ومزج التقاليد الفرعونية بالقوة المتوسطية.',
    },
    highlights: {
      en: 'Ptolemaic Royal Portraits · Dual-Script Decrees · Late Bronze Statues',
      ar: 'بورتريهات البطالمة · المراسيم ثنائية اللغة · التماثيل البرونزية',
    },
    hasTactile: true,
    points: '166,58 234,58 270,120 202,120',
    labelX: 218,
    labelY: 92,
  },

  // ---- BELIEFS WING (Right diagonal band: 03 -> 04 -> Cave 2 -> 09 -> 10) ----
  {
    id: 'gal-03',
    code: '03',
    kind: 'gallery',
    backendGalleryId: 'khufu-boat-hall',
    wing: 'beliefs',
    era: 'era_early',
    name: { en: 'Gallery 03 · Early Beliefs & Afterlife', ar: 'قاعة 03 · المعتقدات المبكرة والآخرة' },
    focus: {
      en: 'Creation myths, solar theology, false doors, mastaba chapels, and early funerary preparations for eternity.',
      ar: 'أساطير الخلق ولاهوت الشمس والأبواب الوهمية ومصاطب الدولة القديمة وطقوس الخلود.',
    },
    highlights: {
      en: 'Carved False Doors · Offering Tables · Early Pyramid Texts',
      ar: 'الأبواب الوهمية المنحوتة · موائد القرابين · نصوص الأهرام المبكرة',
    },
    hasAccessibleWc: true,
    hasTactile: true,
    points: '414,308 486,308 538,388 462,388',
    labelX: 475,
    labelY: 352,
  },
  {
    id: 'gal-04',
    code: '04',
    kind: 'gallery',
    backendGalleryId: 'gallery-middle-kingdom',
    wing: 'beliefs',
    era: 'era_middle',
    name: { en: 'Gallery 04 · Middle Kingdom Beliefs', ar: 'قاعة 04 · معتقدات الدولة الوسطى' },
    focus: {
      en: 'Democratization of the afterlife, Coffin Texts, Osiris pilgrimage at Abydos, and richly inscribed cedar coffins.',
      ar: 'نصوص التوابيت وحج أبيدوس للإله أوزوريس والتوابيت الخشبية المزخرفة.',
    },
    highlights: {
      en: 'Inscribed Coffin Texts · Canopic Jars · Sacred Pilgrim Vessels',
      ar: 'نصوص التوابيت · الأواني الكانوبية · أواني الحج المقدسة',
    },
    connectedCaves: ['Cave 2 · Valley of the Kings'],
    hasTactile: true,
    points: '364,230 436,230 484,304 412,304',
    labelX: 424,
    labelY: 270,
  },
  {
    id: 'cave-2',
    code: 'Cave 2',
    kind: 'cave',
    backendGalleryId: 'four-caves',
    wing: 'beliefs',
    era: 'era_new',
    name: { en: 'Cave 2 · Valley of the Kings', ar: 'الكهف 2 · وادي الملوك' },
    focus: {
      en: 'Immersive tomb-like cave exploring royal burial chambers, underworld books, and sacred guardian figures from the Valley of the Kings.',
      ar: 'كهف غامر يستكشف حجرات الدفن الملكية وكتب العالم الآخر وتماثيل الحراسة من وادي الملوك.',
    },
    highlights: {
      en: 'Book of the Amduat · Royal Shabtis · Underworld Guardians',
      ar: 'كتاب الإيمي دوات · تماثيل الأوشابتي الملكية · حراس العالم الآخر',
    },
    connectedGalleries: ['Gallery 04', 'Gallery 09'],
    points: '350,204 422,204 434,226 362,226',
    labelX: 392,
    labelY: 219,
  },
  {
    id: 'gal-09',
    code: '09',
    kind: 'gallery',
    backendGalleryId: 'gallery-new-kingdom',
    wing: 'beliefs',
    era: 'era_new',
    name: { en: 'Gallery 09 · New Kingdom Beliefs', ar: 'قاعة 09 · معتقدات الدولة الحديثة' },
    focus: {
      en: 'Great temple cults of Amun-Ra, the Book of the Dead, golden funerary masks, and painted anthropoid coffins.',
      ar: 'عبادات معابد آمون رع وكتاب الموتى والأقنعة الجنائزية والتوابيت الملونة.',
    },
    highlights: {
      en: 'Book of the Dead Papyri · Gilded Coffins · Temple Statues',
      ar: 'برديات كتاب الموتى · التوابيت المذهبة · تماثيل المعابد',
    },
    connectedCaves: ['Cave 2 · Valley of the Kings'],
    hasAccessibleWc: true,
    hasTactile: true,
    points: '306,126 378,126 420,200 348,200',
    labelX: 363,
    labelY: 166,
  },
  {
    id: 'gal-10',
    code: '10',
    kind: 'gallery',
    backendGalleryId: 'gallery-late-period',
    wing: 'beliefs',
    era: 'era_late',
    name: { en: 'Gallery 10 · Late & Greco-Roman Beliefs', ar: 'قاعة 10 · المعتقدات المتأخرة واليونانية الرومانية' },
    focus: {
      en: 'Sacred animal cults (Bastet cats, ibis, Apis), Serapis syncretism, gilded mummy masks, and temples of Isis.',
      ar: 'عبادة الحيوانات المقدسة (قطط باستت وأبيس) وعبادة إيزيس وسيرابيس وأقنعة المومياوات المذهبة.',
    },
    highlights: {
      en: 'Bronze Bastet Cat · Gilded Mummy Cases · Ptolemaic Coins & Amulets',
      ar: 'قطة باستت البرونزية · توابيت المومياوات المذهبة · التمائم والعملات',
    },
    hasTactile: true,
    points: '254,40 326,40 376,122 304,122',
    labelX: 315,
    labelY: 84,
  },
];

function getHeatColor(density: number): {
  fill: string;
  glow: string;
  level: 'low' | 'moderate' | 'high';
  label: LocalizedText;
} {
  if (density >= 0.75) {
    return {
      fill: 'rgba(239, 68, 68, 0.86)',
      glow: '#ef4444',
      level: 'high',
      label: { en: 'Crowded', ar: 'مزدحم' },
    };
  }
  if (density >= 0.45) {
    return {
      fill: 'rgba(245, 158, 11, 0.84)',
      glow: '#f59e0b',
      level: 'moderate',
      label: { en: 'Moderate', ar: 'متوسط' },
    };
  }
  return {
    fill: 'rgba(34, 197, 94, 0.80)',
    glow: '#22c55e',
    level: 'low',
    label: { en: 'Calm', ar: 'هادئ' },
  };
}

interface InteractiveGemMapProps {
  sessionId?: string | null;
  context?: 'previsit' | 'explore';
}

export function InteractiveGemMap({ sessionId, context = 'previsit' }: InteractiveGemMapProps) {
  const { t } = useI18n();
  const [heatMode, setHeatMode] = useState(false);
  const [activeZoneId, setActiveZoneId] = useState<string>('gal-08');
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);
  const [previsit, setPrevisit] = useState<PrevisitBundleResponse | null>(null);
  const [heatmap, setHeatmap] = useState<CrowdHeatmapSnapshot | null>(null);
  const [switchingPreset, setSwitchingPreset] = useState(false);

  async function refreshCrowdData() {
    try {
      const [bundleRes, heatRes] = await Promise.all([
        apiClient.getPrevisitBundle('2026-12-10', 'uber'),
        apiClient.getCrowdHeatmap(),
      ]);
      setPrevisit(bundleRes);
      setHeatmap(heatRes);
    } catch {
      // Keep graceful fallback densities if API is unreachable
    }
  }

  useEffect(() => {
    void refreshCrowdData();
  }, []);

  async function handlePresetSwitch(presetId: CrowdHeatmapPresetId) {
    setSwitchingPreset(true);
    try {
      const res = await apiClient.switchHeatmapPreset(presetId, sessionId ?? undefined);
      setHeatmap(res.heatmap);
      const bundleRes = await apiClient.getPrevisitBundle('2026-12-10', 'uber');
      setPrevisit(bundleRes);
    } catch {
      // ignore transient error
    } finally {
      setSwitchingPreset(false);
    }
  }

  function getZoneDensity(zone: GemMapZone): number {
    const heatEntry = heatmap?.galleries[zone.backendGalleryId];
    if (heatEntry) return heatEntry.density;
    const previsitGallery = previsit?.galleries.find(
      (g) => g.gallery_id === zone.backendGalleryId,
    );
    if (previsitGallery) return previsitGallery.crowd_density;
    return zone.kind === 'cave' ? 0.14 : 0.35;
  }

  const displayedZone = useMemo(() => {
    const id = hoveredZoneId ?? activeZoneId;
    return GEM_MAP_ZONES.find((z) => z.id === id) ?? GEM_MAP_ZONES[0]!;
  }, [hoveredZoneId, activeZoneId]);

  const displayedDensity = getZoneDensity(displayedZone);
  const displayedHeat = getHeatColor(displayedDensity);
  const displayedEra = ERA_META[displayedZone.era];

  const calmestZones = useMemo(() => {
    return [...GEM_MAP_ZONES]
      .sort((a, b) => getZoneDensity(a) - getZoneDensity(b))
      .slice(0, 3);
  }, [heatmap, previsit]);

  return (
    <section className="card map-card">
      <div className="map-header">
        <div>
          <h2>
            {context === 'previsit'
              ? t({
                  en: 'Interactive GEM Main Galleries Map',
                  ar: 'خريطة قاعات المتحف المصري الكبير التفاعلية',
                })
              : t({
                  en: 'Live Interactive Galleries & Caves Map',
                  ar: 'خريطة القاعات والكهوف التفاعلية المباشرة',
                })}
          </h2>
          <p className="map-subtitle">
            {t({
              en: 'Hover or tap any gallery (01–12) or Cave (1–4) to inspect its theme, era, focus & crowd level.',
              ar: 'مرّر المؤشر أو اضغط على أي قاعة (01–12) أو كهف (1–4) لعرض المحور والعصر ومستوى الازدحام.',
            })}
          </p>
        </div>

        <button
          type="button"
          className={`heat-toggle-btn ${heatMode ? 'active' : ''}`}
          onClick={() => setHeatMode((v) => !v)}
          aria-pressed={heatMode}
        >
          {heatMode
            ? t({ en: '🔥 Heat Signatures: ON', ar: '🔥 البصمة الحرارية: مفعّلة' })
            : t({ en: '🗺️ Switch to Heat Signatures', ar: '🔥 عرض البصمة الحرارية' })}
        </button>
      </div>

      {heatMode && (
        <div className="heat-controls">
          <div className="heat-preset-row">
            {(
              [
                ['normal_morning', { en: 'Calm Morning', ar: 'صباح هادئ' }],
                ['tutankhamun_spike', { en: 'Tutankhamun Peak', ar: 'ذروة توت عنخ آمون' }],
                ['afternoon_school_rush', { en: 'School Rush', ar: 'موجة المدارس' }],
              ] as Array<[CrowdHeatmapPresetId, LocalizedText]>
            ).map(([presetId, label]) => (
              <button
                key={presetId}
                type="button"
                disabled={switchingPreset}
                className={`preset-chip ${heatmap?.preset_id === presetId ? 'active' : ''}`}
                onClick={() => handlePresetSwitch(presetId)}
              >
                {t(label)}
              </button>
            ))}
          </div>
          <div className="heat-legend">
            <span className="legend-dot calm" />
            <span>{t({ en: 'Calm (<45%)', ar: 'هادئ' })}</span>
            <span className="legend-dot moderate" />
            <span>{t({ en: 'Moderate (45–74%)', ar: 'متوسط' })}</span>
            <span className="legend-dot crowded" />
            <span>{t({ en: 'Crowded (75%+)', ar: 'مزدحم' })}</span>
          </div>
        </div>
      )}

      {!heatMode && (
        <div className="era-legend">
          {(Object.entries(ERA_META) as Array<[EraId, (typeof ERA_META)[EraId]]>).map(
            ([id, era]) => (
              <div key={id} className="era-chip">
                <span className="era-swatch" style={{ background: era.color }} />
                <span>{t(era.years)}</span>
              </div>
            ),
          )}
        </div>
      )}

      <div className={`map-svg-wrap ${heatMode ? 'thermal' : ''}`}>
        <svg
          viewBox="0 0 580 420"
          className="gem-map-svg"
          role="img"
          aria-label={t({
            en: 'Grand Egyptian Museum Main Galleries interactive floor plan',
            ar: 'مخطط القاعات الرئيسية بالمتحف المصري الكبير',
          })}
        >
          <defs>
            <radialGradient id="heatHigh" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#ff3b30" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#ff7b00" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#ff3b30" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="heatMod" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.88" />
              <stop offset="60%" stopColor="#f59e0b" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="heatLow" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#22c55e" stopOpacity="0.82" />
              <stop offset="60%" stopColor="#10b981" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Wing labels along the bottom matching the GEM brochure */}
          <text
            x="275"
            y="408"
            textAnchor="middle"
            className={`wing-label ${heatMode ? 'dark' : ''}`}
          >
            {t(WING_META.society)}
          </text>
          <text
            x="385"
            y="408"
            textAnchor="middle"
            className={`wing-label ${heatMode ? 'dark' : ''}`}
          >
            {t(WING_META.kingship)}
          </text>
          <text
            x="498"
            y="408"
            textAnchor="middle"
            className={`wing-label ${heatMode ? 'dark' : ''}`}
          >
            {t(WING_META.beliefs)}
          </text>

          {/* Main Entrance / Exit callout next to Gallery 01 */}
          <g className="entrance-callout">
            <text
              x="166"
              y="350"
              textAnchor="end"
              className={`callout-text ${heatMode ? 'dark' : ''}`}
            >
              {t({ en: 'Exit ←', ar: '← خروج' })}
            </text>
            <text
              x="166"
              y="372"
              textAnchor="end"
              className={`callout-text strong ${heatMode ? 'dark' : ''}`}
            >
              {t({ en: 'Main Entrance →', ar: 'المدخل الرئيسي →' })}
            </text>
          </g>

          {/* Render 12 Galleries + 4 Caves */}
          {GEM_MAP_ZONES.map((zone) => {
            const density = getZoneDensity(zone);
            const heat = getHeatColor(density);
            const era = ERA_META[zone.era];
            const isSelected = displayedZone.id === zone.id;
            const fill = heatMode ? heat.fill : era.color;
            const stroke = isSelected
              ? '#ffffff'
              : heatMode
                ? 'rgba(255,255,255,0.45)'
                : era.stroke;

            return (
              <g
                key={zone.id}
                className={`map-zone ${isSelected ? 'selected' : ''}`}
                tabIndex={0}
                role="button"
                aria-label={`${t(zone.name)} (${Math.round(density * 100)}%)`}
                onMouseEnter={() => setHoveredZoneId(zone.id)}
                onMouseLeave={() => setHoveredZoneId(null)}
                onFocus={() => setHoveredZoneId(zone.id)}
                onBlur={() => setHoveredZoneId(null)}
                onClick={() => setActiveZoneId(zone.id)}
              >
                <polygon
                  points={zone.points}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isSelected ? 3 : 1.5}
                  opacity={zone.kind === 'cave' ? 0.96 : 0.9}
                />

                {/* Thermal glow halo when Heat Signatures mode is active */}
                {heatMode && (
                  <circle
                    cx={zone.labelX}
                    cy={zone.labelY}
                    r={zone.kind === 'cave' ? 22 : 34 + density * 22}
                    fill={
                      heat.level === 'high'
                        ? 'url(#heatHigh)'
                        : heat.level === 'moderate'
                          ? 'url(#heatMod)'
                          : 'url(#heatLow)'
                    }
                    className={heat.level === 'high' ? 'heat-pulse' : ''}
                    pointerEvents="none"
                  />
                )}

                {/* Gallery number circle or Cave pill */}
                {zone.kind === 'gallery' ? (
                  <>
                    <circle
                      cx={zone.labelX}
                      cy={zone.labelY - (heatMode ? 6 : 0)}
                      r="13"
                      fill={isSelected ? '#142334' : 'rgba(20, 35, 52, 0.78)'}
                      stroke="#ffffff"
                      strokeWidth="1.2"
                      pointerEvents="none"
                    />
                    <text
                      x={zone.labelX}
                      y={zone.labelY - (heatMode ? 2 : -4)}
                      textAnchor="middle"
                      className="zone-code-text"
                      pointerEvents="none"
                    >
                      {zone.code}
                    </text>
                    {heatMode && (
                      <text
                        x={zone.labelX}
                        y={zone.labelY + 18}
                        textAnchor="middle"
                        className="zone-pct-text"
                        pointerEvents="none"
                      >
                        {Math.round(density * 100)}%
                      </text>
                    )}
                  </>
                ) : (
                  <text
                    x={zone.labelX}
                    y={zone.labelY + 2}
                    textAnchor="middle"
                    className="cave-code-text"
                    pointerEvents="none"
                  >
                    {heatMode ? `${zone.code} · ${Math.round(density * 100)}%` : zone.code}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Hover / Selected Gallery & Cave Inspector */}
      <div className="zone-inspector" aria-live="polite">
        <div className="inspector-top">
          <div className="inspector-badges">
            <span
              className="inspector-badge"
              style={{ background: displayedEra.color, color: '#ffffff' }}
            >
              {displayedZone.kind === 'cave'
                ? displayedZone.code
                : `${t({ en: 'Gallery', ar: 'قاعة' })} ${displayedZone.code}`}
            </span>
            <span className="inspector-badge subtle">
              {t({ en: 'Theme:', ar: 'المحور:' })} {t(WING_META[displayedZone.wing])}
            </span>
            <span className="inspector-badge subtle">{t(displayedEra.years)}</span>
          </div>

          <span
            className={`crowd-badge ${displayedHeat.level}`}
            title={t({ en: 'Live crowd density', ar: 'مستوى الازدحام الحالي' })}
          >
            {t(displayedHeat.label)} · {Math.round(displayedDensity * 100)}%
          </span>
        </div>

        <h3 className="inspector-title">{t(displayedZone.name)}</h3>
        <p className="inspector-focus">{t(displayedZone.focus)}</p>

        <div className="inspector-meta-grid">
          <div className="inspector-meta-item">
            <strong>{t({ en: 'Gallery Focus & Star Objects', ar: 'أبرز المعروضات' })}</strong>
            <span>{t(displayedZone.highlights)}</span>
          </div>

          {displayedZone.connectedCaves && displayedZone.connectedCaves.length > 0 && (
            <div className="inspector-meta-item">
              <strong>{t({ en: 'Nearby Caves', ar: 'الكهوف القريبة' })}</strong>
              <span>{displayedZone.connectedCaves.join(' · ')}</span>
            </div>
          )}

          {displayedZone.connectedGalleries && displayedZone.connectedGalleries.length > 0 && (
            <div className="inspector-meta-item">
              <strong>{t({ en: 'Connects Galleries', ar: 'يربط القاعات' })}</strong>
              <span>{displayedZone.connectedGalleries.join(' ↔ ')}</span>
            </div>
          )}
        </div>

        <div className="inspector-footer">
          <span>
            {displayedHeat.level === 'high'
              ? t({
                  en: 'Tip: Busy right now — consider visiting the calm Caves or outer wings first.',
                  ar: 'نصيحة: مزدحم الآن — ابدأ بالكهوف الهادئة أو القاعات الأقل ازدحاماً.',
                })
              : t({
                  en: 'Tip: Great time to explore this gallery comfortably.',
                  ar: 'نصيحة: وقت مثالي لاستكشاف هذه القاعة بهدوء.',
                })}
          </span>
          {(displayedZone.hasAccessibleWc || displayedZone.hasTactile) && (
            <span className="inclusive-icons">
              {displayedZone.hasAccessibleWc ? '♿ WC' : ''}{' '}
              {displayedZone.hasTactile ? '· ✋ Tactile' : ''}
            </span>
          )}
        </div>
      </div>

      {/* Trip Planning Calm Zones Strip in Heat Signature Mode */}
      {heatMode && (
        <div className="calm-plan-strip">
          <strong>
            {t({ en: 'Calmest Zones to Plan First:', ar: 'أهدأ القاعات لبدء زيارتك الآن:' })}
          </strong>
          <div className="pill-row">
            {calmestZones.map((z) => (
              <button
                key={z.id}
                type="button"
                className="calm-pill-btn"
                onClick={() => setActiveZoneId(z.id)}
              >
                {z.code} · {Math.round(getZoneDensity(z) * 100)}%
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
