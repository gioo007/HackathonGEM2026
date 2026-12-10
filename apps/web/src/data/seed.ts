import type {
  ArrivalMode,
  Artifact,
  Facility,
  Gallery,
  Gate,
  PharaohMatch,
  ProfileTask,
  Programme,
  Quest,
} from '@/lib/types';
import { GALLERY_POLYGONS } from './floorplan';

/**
 * DEMO PLACEHOLDER SEED DATASET (Section 11, Step 2)
 * Contains: 8 galleries across 3 floors, 14 artifacts, 6 quests (Ramses II = stop & quest 1),
 * 4 fogged side areas (in floorplan.ts), 4 gates, 14 facilities, and 6 programmes.
 * All names, times, and fees are demo placeholders ready to swap with live GEM CMS feeds.
 */

export const SEED_GALLERIES: Gallery[] = [
  {
    id: 'gal-grand-hall',
    name: 'Grand Hall (Atrium)',
    floor: 0,
    description:
      'The sunlit glass-and-alabaster entrance atrium where the 83-ton Colossal Statue of Ramses II welcomes every visitor.',
    typicalMinutes: 15,
    highlightArtifactIds: ['art-ramses-ii', 'art-merenptah-column'],
    accessibility: {
      stepFree: true,
      seating: true,
      quiet: false,
      sensoryNote: 'High daylight and echoing atrium acoustics; calm benches sit along the north wall.',
    },
    polygon: GALLERY_POLYGONS['gal-grand-hall']!.polygon,
  },
  {
    id: 'gal-children-pavilion',
    name: 'Living Egypt & Family Pavilion',
    floor: 0,
    description:
      'Hands-on storytelling models, holographic tomb reconstructions, and short visual stops designed for families.',
    typicalMinutes: 20,
    highlightArtifactIds: ['art-hologram-kv62', 'art-senet-board'],
    accessibility: {
      stepFree: true,
      seating: true,
      quiet: false,
      sensoryNote: 'Interactive projections and lively family voices.',
    },
    polygon: GALLERY_POLYGONS['gal-children-pavilion']!.polygon,
  },
  {
    id: 'gal-grand-staircase',
    name: 'Grand Staircase',
    floor: 1,
    description:
      'A rising processional spine lined with over 60 royal colossal statues ascending toward a panoramic window framing the Giza Pyramids.',
    typicalMinutes: 20,
    highlightArtifactIds: ['art-hatshepsut-sphinx', 'art-senusret-pillars'],
    accessibility: {
      stepFree: true,
      seating: true,
      quiet: false,
      sensoryNote: 'Parallel glass lifts and travelators provide a completely step-free ascent.',
    },
    polygon: GALLERY_POLYGONS['gal-grand-staircase']!.polygon,
  },
  {
    id: 'gal-khufu-boat',
    name: 'Khufu Solar Boat Pavilion',
    floor: 1,
    description:
      'A serene limestone pavilion housing Pharaoh Khufu’s 4,600-year-old cedarwood royal barque, assembled without a single nail.',
    typicalMinutes: 18,
    highlightArtifactIds: ['art-khufu-boat'],
    accessibility: {
      stepFree: true,
      seating: true,
      quiet: true,
      sensoryNote: 'Quiet acoustics, diffused natural skylight, and multi-tier viewing ramps.',
    },
    polygon: GALLERY_POLYGONS['gal-khufu-boat']!.polygon,
  },
  {
    id: 'gal-old-kingdom',
    name: 'Gallery 2 · Old Kingdom & Pyramid Builders',
    floor: 1,
    description:
      'Royal triads, architectural tools, and limestone portraits from the age when the Great Pyramids rose on the plateau outside.',
    typicalMinutes: 18,
    highlightArtifactIds: ['art-menkaure-triad'],
    accessibility: {
      stepFree: true,
      seating: true,
      quiet: true,
      sensoryNote: 'Even lighting and calm corridors via Lift B.',
    },
    polygon: GALLERY_POLYGONS['gal-old-kingdom']!.polygon,
  },
  {
    id: 'gal-middle-kingdom',
    name: 'Gallery 3 · Middle Kingdom Daily Life',
    floor: 1,
    description:
      'Intimate painted wooden models of Nile boats, bakeries, scribes, and artisan workshops showing everyday life along the river.',
    typicalMinutes: 16,
    highlightArtifactIds: ['art-scribe-models', 'art-artisan-ostracon'],
    accessibility: {
      stepFree: true,
      seating: true,
      quiet: true,
      sensoryNote: 'Low crowd volume with stone rest benches every 20 metres.',
    },
    polygon: GALLERY_POLYGONS['gal-middle-kingdom']!.polygon,
  },
  {
    id: 'gal-tutankhamun',
    name: 'Tutankhamun Galleries',
    floor: 2,
    description:
      'All 5,000+ objects from Tomb KV62 unified for the first time, culminating in the golden funerary mask and ceremonial throne.',
    typicalMinutes: 25,
    highlightArtifactIds: ['art-tut-mask', 'art-tut-throne'],
    accessibility: {
      stepFree: true,
      seating: true,
      quiet: false,
      sensoryNote: 'Darkened vitrine lighting; busiest between 10:30 and 13:00.',
    },
    polygon: GALLERY_POLYGONS['gal-tutankhamun']!.polygon,
  },
  {
    id: 'gal-new-kingdom',
    name: 'Gallery 4 · New Kingdom & Vista Terrace',
    floor: 2,
    description:
      'Royal statuary, temple reliefs, and quiet limestone niches opening onto an unobstructed panorama of all three Giza Pyramids.',
    typicalMinutes: 20,
    highlightArtifactIds: ['art-royal-dyad', 'art-pyramids-vista'],
    accessibility: {
      stepFree: true,
      seating: true,
      quiet: true,
      sensoryNote: 'Shaded alabaster benches along the south glass vista wall.',
    },
    polygon: GALLERY_POLYGONS['gal-new-kingdom']!.polygon,
  },
];

export const SEED_ARTIFACTS: Artifact[] = [
  {
    id: 'art-ramses-ii',
    name: 'Colossal Statue of Ramses II',
    galleryId: 'gal-grand-hall',
    era: 'New Kingdom · 19th Dynasty (c. 1250 BC)',
    photoUrl: '/images/ramses-ii.jpg',
    shortNote:
      'Carved from 83 tons of Aswan red granite over 3,200 years ago, Ramses II greets every visitor under the sunlit atrium roof.',
    longNote:
      'Quarried in Aswan and hauled north along the Nile, this 11-metre colossus originally stood before the Temple of Ptah at Memphis. After decades standing in central Cairo, conservationists engineered a custom steel cradle to move the entire monolith intact into the Grand Hall. Notice how the architect aligned the atrium roof louvers so sunlight sweeps across the pharaoh’s face on the solar anniversary of his coronation. Stand slightly to the left of the plinth to see the small carved figure of his daughter Bintanath beside his leg—a quiet personal detail on an otherwise monumental work of statecraft.',
    whatToLookFor: [
      'The pink feldspar crystals gleaming inside Aswan red granite',
      'The royal cartouche incised on his right shoulder and belt buckle',
      'The small relief figure of Princess Bintanath tucked beside his left calf',
    ],
    mustSee: true,
    minutes: 8,
  },
  {
    id: 'art-merenptah-column',
    name: 'Victory Column of Merenptah',
    galleryId: 'gal-grand-hall',
    era: 'New Kingdom · 19th Dynasty (c. 1208 BC)',
    photoUrl: '/images/grand-staircase.jpg',
    shortNote:
      'A towering granite column raised by Ramses II’s thirteenth son to celebrate defending the Nile Delta.',
    longNote:
      'Merenptah inherited the throne late in life after outliving twelve older brothers. This deeply carved granite victory column stood near Heliopolis, proclaiming his defence of Egypt’s western frontier. Notice how deeply the hieroglyphs are sunk into the stone—a deliberate technique called sunk relief designed to throw crisp dark shadows under harsh Egyptian sunlight while preventing later rulers from easily erasing the inscription.',
    whatToLookFor: [
      'Deeply incised sunk-relief hieroglyphs along the shaft',
      'Traces of ancient red-granite tooling near the base',
    ],
    mustSee: false,
    minutes: 6,
  },
  {
    id: 'art-hatshepsut-sphinx',
    name: 'Sphinx of Queen Hatshepsut',
    galleryId: 'gal-grand-staircase',
    era: 'New Kingdom · 18th Dynasty (c. 1470 BC)',
    photoUrl: '/images/hatshepsut-sphinx.jpg',
    shortNote:
      'Egypt’s visionary female pharaoh carved with the lion’s body of solar guardianship and the royal nemes headcloth.',
    longNote:
      'Hatshepsut ruled Egypt for over twenty prosperous years, launching peaceful maritime trade expeditions to the Land of Punt and commissioning Deir el-Bahari. In this granite sphinx, sculptors fused the serene, refined cheekbones of her royal portraits with the coiled strength of a crouching lion. After her death, successors attempted to erase her name from temple walls, yet her statues endured in buried caches until modern excavations restored her place in the royal line.',
    whatToLookFor: [
      'The delicate brow line paired with the traditional royal ceremonial beard',
      'The smooth polish across the lion’s forepaws and mane',
    ],
    mustSee: true,
    minutes: 10,
  },
  {
    id: 'art-senusret-pillars',
    name: 'Ten Seated Statues of Senusret I',
    galleryId: 'gal-grand-staircase',
    era: 'Middle Kingdom · 12th Dynasty (c. 1950 BC)',
    photoUrl: '/images/senusret-statues.jpg',
    shortNote:
      'Fine white limestone statues from Lisht whose carved throne sides show the symbolic binding of Upper and Lower Egypt.',
    longNote:
      'Originally lining the mortuary temple court of Senusret I at Lisht, these luminous limestone figures demonstrate Middle Kingdom restraint and precision. Unlike colossal granite monuments, fine Tura limestone allowed sculptors to render subtle folds around the knees and serene, almost smiling lips. Walk around to the side panels of the throne to inspect the sema-tawy motif: lotus and papyrus stems knotted firmly around the windpipe symbol, declaring the unity of the Two Lands.',
    whatToLookFor: [
      'The intertwined papyrus and lotus motif on the throne sides',
      'Subtle individual differences in expression from statue to statue',
    ],
    mustSee: false,
    minutes: 8,
  },
  {
    id: 'art-khufu-boat',
    name: 'Solar Boat of Pharaoh Khufu',
    galleryId: 'gal-khufu-boat',
    era: 'Old Kingdom · 4th Dynasty (c. 2560 BC)',
    photoUrl: '/images/khufu-boat.jpg',
    shortNote:
      'A 43-metre Lebanese cedarwood royal vessel built 4,600 years ago without a single iron nail, bound entirely with rope.',
    longNote:
      'Discovered in 1954 sealed inside a rock-cut pit at the foot of the Great Pyramid, Khufu’s solar barque was dismantled into 1,224 numbered cedarwood planks before burial. Master restorer Hag Ahmed Youssef spent over a decade reassembling the hull using mortise-and-tenon joinery and halfa-grass ropes—exactly as Old Kingdom shipwrights had built it. Whether it carried Khufu’s body on the Nile or awaited his soul’s voyage beside the sun god Ra, its sweeping papyrus-blossom prow remains the oldest intact large vessel on Earth.',
    whatToLookFor: [
      'Visible rope lashing channels where planks lock together without metal nails',
      'The curved deckhouse cabin and steering oars along the stern',
      'The subtle scent of ancient cedarwood preserved for four millennia',
    ],
    mustSee: true,
    minutes: 14,
  },
  {
    id: 'art-menkaure-triad',
    name: 'Royal Triad & Pyramid Builders Tools',
    galleryId: 'gal-old-kingdom',
    era: 'Old Kingdom · 4th Dynasty (c. 2490 BC)',
    photoUrl: '/images/senusret-statues.jpg',
    shortNote:
      'Greywacke royal sculpture paired with the copper chisels and plumb bobs used on the Giza plateau.',
    longNote:
      'Carved from hard dark greywacke quarried in the Eastern Desert, Old Kingdom triads depict the king stepping forward beside Goddess Hathor and a provincial deity. Placed beside the survey cords, dolerite pounders, and copper chisels recovered from the pyramid workers’ village, this room bridges royal ideology with the remarkable precision of ancient Egyptian engineering.',
    whatToLookFor: [
      'The athletic modelling of shoulders and calves in dark stone',
      'Surveyor plumb lines displayed in the adjacent vitrine',
    ],
    mustSee: false,
    minutes: 10,
  },
  {
    id: 'art-scribe-models',
    name: 'Painted Nile Boat & Bakery Models',
    galleryId: 'gal-middle-kingdom',
    era: 'Middle Kingdom · 11th–12th Dynasty (c. 1980 BC)',
    photoUrl: '/images/scribe-models.jpg',
    shortNote:
      'Lively miniature wooden scenes of Nile sailors, bakers, and estate scribes busy at everyday work.',
    longNote:
      'Middle Kingdom nobles placed intricate wooden workshop models inside their tombs to guarantee abundance in the afterlife. Peer closely into the vitrine: tiny painted figures knead dough, brew beer in tall jars, tally grain sacks on papyrus rolls, and haul rigging aboard a miniature Nile sailboat. They offer one of the warmest, most human windows into daily Egyptian life—especially engaging for younger visitors.',
    whatToLookFor: [
      'The seated scribe recording grain baskets on a tiny tablet',
      'Original mineral pigments—ochre, malachite green, and carbon black',
    ],
    mustSee: false,
    minutes: 10,
  },
  {
    id: 'art-tut-mask',
    name: 'Golden Funerary Mask of Tutankhamun',
    galleryId: 'gal-tutankhamun',
    era: 'New Kingdom · 18th Dynasty (c. 1323 BC)',
    photoUrl: '/images/tutankhamun-mask.jpg',
    shortNote:
      'Eleven kilograms of beaten gold inlaid with lapis lazuli, quartz, and obsidian—the centerpiece of Tomb KV62.',
    longNote:
      'Resting directly over the shoulders of the nineteen-year-old king inside three nested coffins, this mask was beaten from two sheets of high-karat gold joined with invisible seams. The eyebrows and cosmetic lines are inlaid with genuine Afghan lapis lazuli, while the eyes combine white quartz and volcanic obsidian. Walk behind the case as well: the back of the nemes headcloth is engraved with Spell 151B from the Book of the Dead, naming each limb of the king as a protective deity.',
    whatToLookFor: [
      'The engraved protective spell covering the back of the gold collar',
      'Both Wadjet (cobra) and Nekhbet (vulture) side by side on the brow',
      'Subtle alloy color shifts between the face gold and the striped headcloth',
    ],
    mustSee: true,
    minutes: 12,
  },
  {
    id: 'art-tut-throne',
    name: 'Golden Throne of Tutankhamun',
    galleryId: 'gal-tutankhamun',
    era: 'New Kingdom · 18th Dynasty (c. 1325 BC)',
    photoUrl: '/images/tut-throne.jpg',
    shortNote:
      'Gilded wood inlaid with colored glass and silver showing Queen Ankhesenamun tenderly anointing the young king.',
    longNote:
      'Unlike formal temple scenes of conquest, the backrest of Tutankhamun’s ceremonial throne captures a remarkably tender domestic moment. Under the outstretched sun rays of the Aten disk, Queen Ankhesenamun leans gently forward to touch scented ointment to her husband’s collar. Look down at their feet: each royal figure wears only a single sandal, suggesting an intimate shared pair. The inlays blend turquoise faience, red carnelian glass, and hammered silver.',
    whatToLookFor: [
      'The single sandal worn by each royal figure on the backrest panel',
      'Sun rays ending in tiny hands holding the ankh of life',
      'Winged cobras forming the gilded armrests',
    ],
    mustSee: true,
    minutes: 10,
  },
  {
    id: 'art-royal-dyad',
    name: 'Royal Dyad of Gallery 4',
    galleryId: 'gal-new-kingdom',
    era: 'New Kingdom · 18th–19th Dynasty (c. 1300 BC)',
    photoUrl: '/images/hatshepsut-sphinx.jpg',
    shortNote:
      'A serene limestone double statue on the far wall pairing ruler and consort with hands gently clasped.',
    longNote:
      'Standing against the far north limestone wall of Gallery 4, this paired statue exemplifies New Kingdom royal poise. Sculptors balanced strict symmetrical posture with softened drapery folds and braided ceremonial wigs. Notice how the queen’s left arm wraps calmly around the king’s shoulder—a centuries-old gesture denoting harmony and dynastic continuity.',
    whatToLookFor: [
      'The carved braided wig texture catching the gallery raking light',
      'The queen’s hand resting gently on the king’s far shoulder',
    ],
    mustSee: true,
    minutes: 9,
  },
  {
    id: 'art-pyramids-vista',
    name: 'Pyramids Vista Corridor',
    galleryId: 'gal-new-kingdom',
    era: 'Contemporary Architecture · 2025',
    photoUrl: '/images/pyramids-vista.jpg',
    shortNote:
      'A serene glass terrace aligning the museum’s interior axis directly with Khufu, Khafre, and Menkaure on the horizon.',
    longNote:
      'The architectural finale of GEM’s upper floor connects four thousand years of indoor artifacts directly to the living landscape outside. Architects Heneghan Peng aligned the chamfered triangular walls along sightlines pointing straight toward the three Great Pyramids two kilometres away. Take a seat on the shaded alabaster benches here to catch your breath before descending.',
    whatToLookFor: [
      'All three Giza Pyramids aligned cleanly inside the main glass frame',
      'Quiet shaded limestone seating benches along the south wall',
    ],
    mustSee: true,
    minutes: 8,
  },
  {
    id: 'art-hathor-sistrum',
    name: 'Hathor Sanctuary Reliefs (Cave 1)',
    galleryId: 'gal-grand-hall',
    era: 'Middle & New Kingdom (c. 1500 BC)',
    photoUrl: '/images/four-caves.jpg',
    shortNote:
      'Intimate carved reliefs and bronze sistra from the priestesses of Hathor, tucked inside quiet Cave 1.',
    longNote:
      'Hidden just off the bustling Grand Hall, Cave 1 lowers the ceiling and hushes the room. Here, delicate bronze sistra—ceremonial rattles shaken during temple festivals—sit beside painted limestone reliefs celebrating music, dance, and joy under Goddess Hathor.',
    whatToLookFor: [
      'Hathor’s serene face carved atop the bronze sistrum handles',
      'Faint ochre traces surviving inside the limestone relief background',
    ],
    mustSee: false,
    minutes: 8,
  },
  {
    id: 'art-book-of-dead',
    name: 'Illuminated Book of the Dead (Cave 2)',
    galleryId: 'gal-grand-hall',
    era: 'Third Intermediate Period (c. 950 BC)',
    photoUrl: '/images/book-of-dead.jpg',
    shortNote:
      'Fine hieroglyphic spells and Weighing of the Heart vignettes unrolled under low-glare light in Cave 2.',
    longNote:
      'Kept under gentle conservation lighting in the quiet of Cave 2, this fragile papyrus scroll guided its owner past the gates of the underworld. Follow the vignettes from right to left to spot Anubis balancing the feather of Ma’at against the human heart while Thoth records the verdict.',
    whatToLookFor: [
      'The feather of truth balanced on Anubis’s scale',
      'Red ink rubrics marking the opening title of each new spell',
    ],
    mustSee: false,
    minutes: 10,
  },
  {
    id: 'art-artisan-ostracon',
    name: 'Deir El-Medina Sketches (Cave 3)',
    galleryId: 'gal-middle-kingdom',
    era: 'New Kingdom · 19th–20th Dynasty (c. 1180 BC)',
    photoUrl: '/images/four-caves.jpg',
    shortNote:
      'Playful limestone flake sketches and workers’ notes from the village that painted the Valley of the Kings.',
    longNote:
      'Papyrus was expensive, so the royal tomb painters of Deir El-Medina practiced on flat flakes of white limestone called ostraca. Their freehand brush lines show playful animals, portrait drafts, and even absence notes explaining why an artisan missed work.',
    whatToLookFor: [
      'Confident single-stroke red and black brush corrections',
      'Satirical drawings of animals performing human tasks',
    ],
    mustSee: false,
    minutes: 8,
  },
  {
    id: 'art-fayoum-portrait',
    name: 'Fayoum Portrait & Sunken Relics (Cave 4)',
    galleryId: 'gal-new-kingdom',
    era: 'Greco-Roman Egypt (c. 150 AD)',
    photoUrl: '/images/fayoum-portrait.jpg',
    shortNote:
      'Lifelike hot-wax Fayoum portraits beside submerged statuary recovered from Alexandria’s ancient harbour.',
    longNote:
      'Where pharaonic eternity met Mediterranean realism, painters used pigmented beeswax on thin cedar panels to capture strikingly modern human gazes. Displayed alongside marine archaeology from sunken Thonis-Heracleion, Cave 4 traces Egypt’s final classical chapter.',
    whatToLookFor: [
      'Luminous beeswax brushstrokes catching light across the eyes',
      'Subtle salt-water erosion patterns on the submerged harbour marble',
    ],
    mustSee: false,
    minutes: 9,
  },
  {
    id: 'art-hologram-kv62',
    name: 'KV62 Volumetric Tomb Chamber',
    galleryId: 'gal-children-pavilion',
    era: 'Interactive Reconstruction',
    photoUrl: '/images/tut-throne.jpg',
    shortNote:
      'A short visual holographic look inside Tutankhamun’s sealed chamber as Howard Carter first saw it in 1922.',
    longNote:
      'Designed especially for young visitors and visual learners, this three-minute holographic sequence reconstructs how over five thousand objects were originally stacked floor to ceiling inside the four tiny chambers of KV62.',
    whatToLookFor: [
      'How the disassembled golden chariots fit into the Antechamber',
      'Interactive touchless timeline along the rail',
    ],
    mustSee: false,
    minutes: 10,
  },
  {
    id: 'art-senet-board',
    name: 'Royal Senet Game Table',
    galleryId: 'gal-children-pavilion',
    era: 'New Kingdom · 18th Dynasty',
    photoUrl: '/images/scribe-models.jpg',
    shortNote:
      'An inlaid ivory-and-ebony 30-square board game played across Egypt for three thousand years.',
    longNote:
      'Senet—meaning "passing"—was Egypt’s favourite pastime across palaces and villages alike. Players tossed flat throwing sticks to race spools across thirty squares toward safe passage.',
    whatToLookFor: [
      'The three protective hieroglyph squares near the end of the board',
      'Carved faience playing pieces tucked in the drawer below',
    ],
    mustSee: false,
    minutes: 7,
  },
];

// Trim exact catalog view to 14 primary artifacts while keeping side-area artifacts resolvable
export const PRIMARY_ARTIFACT_IDS = SEED_ARTIFACTS.slice(0, 14).map((a) => a.id);

export const SEED_QUESTS: Quest[] = [
  {
    id: 'quest-ramses-entrance',
    type: 'photo',
    title: 'Meet Ramses at the door',
    objective: 'Take a photo with the Colossal Statue of Ramses II at the entrance.',
    hint: 'Step ten paces past ticket control into the sunlit Grand Hall—look straight ahead.',
    points: 500,
    artifactId: 'art-ramses-ii',
    qrCode: '1001',
    state: 'active',
  },
  {
    id: 'quest-hatshepsut-puzzle',
    type: 'puzzle',
    title: 'The Queen’s Voyage',
    objective: 'Find Hatshepsut’s Sphinx on the Grand Staircase and answer the curator’s riddle.',
    hint: 'Read the limestone plaque at the base of the granite lion.',
    points: 400,
    artifactId: 'art-hatshepsut-sphinx',
    qrCode: '1002',
    puzzle: {
      question: 'Which legendary maritime trade land did Queen Hatshepsut’s fleet reach?',
      options: ['The Land of Punt', 'Carthage', 'Babylon'],
      answerIndex: 0,
    },
    state: 'locked',
  },
  {
    id: 'quest-khufu-scan',
    type: 'scan',
    title: 'Zero Iron Nails',
    objective: 'Scan the plaque code beside Khufu’s Solar Boat on Level 1.',
    hint: 'Look for code 1003 on the lower bronze handrail beside the prow.',
    points: 200,
    artifactId: 'art-khufu-boat',
    qrCode: '1003',
    state: 'locked',
  },
  {
    id: 'quest-tut-puzzle',
    type: 'puzzle',
    title: 'Stone of the Night Sky',
    objective: 'Inspect Tutankhamun’s Golden Mask and identify the blue inlay stone.',
    hint: 'Look closely at the eyebrows and curved royal stripes on the mask.',
    points: 400,
    artifactId: 'art-tut-mask',
    qrCode: '1004',
    puzzle: {
      question: 'Which deep blue stone forms the eyebrows and stripes on Tutankhamun’s mask?',
      options: ['Lapis Lazuli', 'Turquoise Clay', 'Blue Marble'],
      answerIndex: 0,
    },
    state: 'locked',
  },
  {
    id: 'quest-dyad-checkin',
    type: 'checkin',
    title: 'Find the Gallery 4 Dyad',
    objective: 'Locate the paired royal statue along the far limestone wall of Gallery 4.',
    hint: 'Enter Gallery 4 from the Tutankhamun bridge and walk past the first colonnade.',
    points: 250,
    artifactId: 'art-royal-dyad',
    qrCode: '1005',
    state: 'locked',
  },
  {
    id: 'quest-vista-photo',
    type: 'photo',
    title: 'Frame the Three Pyramids',
    objective: 'Capture the Giza Pyramids horizon from the quiet Level 2 Vista Corridor.',
    hint: 'Stand beside the central alabaster bench to line up all three silhouettes.',
    points: 250,
    artifactId: 'art-pyramids-vista',
    qrCode: '1006',
    state: 'locked',
  },
];

export const ARTIFACT_CODES: Record<string, string> = {
  '1001': 'art-ramses-ii',
  '1002': 'art-hatshepsut-sphinx',
  '1003': 'art-khufu-boat',
  '1004': 'art-tut-mask',
  '1005': 'art-royal-dyad',
  '1006': 'art-pyramids-vista',
  '1007': 'art-tut-throne',
  '1008': 'art-scribe-models',
  '1009': 'art-hathor-sistrum',
  '1010': 'art-book-of-dead',
  '1011': 'art-artisan-ostracon',
  '1012': 'art-fayoum-portrait',
};

export const SEED_GATES: Gate[] = [
  {
    id: 'gate-1',
    name: 'Gate 1 · Main Pedestrian & Obelisk Plaza',
    purpose: 'Foot entry, Metro shuttle drop-off, and priority accessible bay P0.',
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=29.9949,31.1194',
    point: [0.42, 0.62],
  },
  {
    id: 'gate-2',
    name: 'Gate 2 · Taxi & Ride-Hail Bay',
    purpose: 'Shaded express drop-off lane for taxis and Uber, 90 m from main security.',
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=29.9956,31.1206',
    point: [0.64, 0.34],
  },
  {
    id: 'gate-3',
    name: 'Gate 3 · Private Car Parking (P1 & P2)',
    purpose: 'Shaded visitor car park off Alexandria Desert Rd with step-free walkway.',
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=29.9964,31.1219',
    point: [0.78, 0.56],
  },
  {
    id: 'gate-4',
    name: 'Gate 4 · School & Tour Bus Marshaling',
    purpose: 'Dedicated bus bays B1–B24 beside the shaded assembly plaza.',
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=29.9935,31.1225',
    point: [0.24, 0.78],
  },
];

export interface GateExtraDetails {
  openingHours: string;
  inside: string;
  walkToGrandHallMinutes: number;
  dropOffPoint: string;
  entryDoor: string;
  exitDoor: string;
  parkingInfo?: string;
}

export const GATE_DETAILS: Record<string, GateExtraDetails> = {
  'gate-1': {
    openingHours: '08:30 – 19:00 daily',
    inside: 'Hanging Obelisk Plaza, Ticket Desk, Wheelchair Loan, Grand Hall',
    walkToGrandHallMinutes: 3,
    dropOffPoint: 'GEM Metro Shuttle Stop & Priority Bay P0',
    entryDoor: 'North Plaza Security Arch A',
    exitDoor: 'South Souvenir Promenade Exit',
  },
  'gate-2': {
    openingHours: '08:00 – 20:00 daily',
    inside: 'Shaded walkway straight into Main Plaza and Ticket Control',
    walkToGrandHallMinutes: 4,
    dropOffPoint: 'Express Ride-Hail Canopy (Lane 2)',
    entryDoor: 'North Plaza Security Arch B',
    exitDoor: 'Ride-Hail Pick-up Bay (South Forecourt)',
  },
  'gate-3': {
    openingHours: '08:00 – 21:00 daily',
    inside: 'Shaded pedestrian tunnel and electric buggy shuttle to Gate 1',
    walkToGrandHallMinutes: 6,
    dropOffPoint: 'Parking Zones P1 & P2 (Shaded)',
    entryDoor: 'East Forecourt Entry',
    exitDoor: 'Parking Walkway Exit (South)',
    parkingInfo: '50 EGP flat full-day car fee · Free for accessible permit holders at Bay P0 · EV bays in P1 Row A.',
  },
  'gate-4': {
    openingHours: '08:00 – 19:00 daily',
    inside: 'Assembly Court, Cloakroom, Group Restrooms, and Atrium East',
    walkToGrandHallMinutes: 5,
    dropOffPoint: 'Coach & School Bus Bays B1–B24',
    entryDoor: 'East Group Security Arch',
    exitDoor: 'Bus Marshaling Return Gate',
    parkingInfo: '100 EGP school/club buses (fee waived with pre-registration) · 150 EGP tour coaches.',
  },
};

export const ARRIVAL_GATE_MAP: Record<ArrivalMode, string> = {
  taxi: 'gate-2',
  uber: 'gate-2',
  car: 'gate-3',
  bus: 'gate-4',
  metro: 'gate-1',
};

export const SEED_FACILITIES: Facility[] = [
  { id: 'fac-wc-m-0', type: 'toilet', label: "Men's restroom · Grand Hall", floor: 0, point: [0.30, 0.79], accessible: true },
  { id: 'fac-wc-w-0', type: 'toilet', label: "Women's restroom · Grand Hall", floor: 0, point: [0.39, 0.81], accessible: true },
  { id: 'fac-wc-acc-0', type: 'toilet-accessible', label: 'Accessible restroom · Grand Hall', floor: 0, point: [0.34, 0.77], accessible: true },
  { id: 'fac-seat-0', type: 'seating', label: 'Quiet limestone benches · Atrium', floor: 0, point: [0.44, 0.66], accessible: true },
  { id: 'fac-meet-0', type: 'meeting-point', label: 'Assembly point · Hanging Obelisk Plaza', floor: 0, point: [0.18, 0.44], accessible: true },
  { id: 'fac-exit-0', type: 'exit', label: 'Main entrance & exit · Grand Hall', floor: 0, point: [0.26, 0.84], accessible: true },
  { id: 'fac-clinic-0', type: 'clinic', label: 'First Aid Clinic · Atrium West', floor: 0, point: [0.27, 0.76], accessible: true },
  { id: 'fac-sec-0', type: 'security', label: 'Security & Information Desk', floor: 0, point: [0.29, 0.82], accessible: true },
  { id: 'fac-rest-0', type: 'restaurant', label: 'Atrium Cafés & Dining Promenade', floor: 0, point: [0.45, 0.77], accessible: true },
  { id: 'fac-shop-0', type: 'shop', label: 'GEM Official Souvenir Shop', floor: 0, point: [0.41, 0.81], accessible: true },
  { id: 'fac-wc-acc-1', type: 'toilet-accessible', label: 'Accessible restroom · Grand Staircase L1', floor: 1, point: [0.41, 0.67], accessible: true },
  { id: 'fac-seat-1', type: 'seating', label: 'Gallery 06 quiet rest benches', floor: 1, point: [0.51, 0.56], accessible: true },
  { id: 'fac-wc-acc-2', type: 'toilet-accessible', label: 'Accessible restroom · Main Galleries', floor: 2, point: [0.52, 0.38], accessible: true },
  { id: 'fac-exit-2', type: 'exit', label: 'Emergency exit · Pyramids Steps', floor: 2, point: [0.59, 0.25], accessible: true },
];

export const SEED_PROGRAMMES: Programme[] = [
  {
    id: 'prog-1',
    title: 'Tutankhamun Hologram Studio',
    start: '10:30',
    durationMinutes: 35,
    place: 'Tutankhamun Digital Studio, Level 2',
    needsTicket: true,
  },
  {
    id: 'prog-2',
    title: 'Write Your Name Like a Scribe (Family Workshop)',
    start: '11:30',
    durationMinutes: 40,
    place: 'Living Egypt Pavilion, Ground Floor',
    needsTicket: false,
  },
  {
    id: 'prog-3',
    title: 'Curator Walk: Secrets of the Four Caves',
    start: '13:00',
    durationMinutes: 25,
    place: 'Cave 1 Entrance, Ground Floor',
    needsTicket: false,
  },
  {
    id: 'prog-4',
    title: 'Engineering Eternity: Khufu’s Solar Boat Talk',
    start: '14:15',
    durationMinutes: 30,
    place: 'Khufu Solar Boat Pavilion, Level 1',
    needsTicket: false,
  },
  {
    id: 'prog-5',
    title: 'Touch & Tactile Tour (Step-Free & Audio Described)',
    start: '15:15',
    durationMinutes: 45,
    place: 'Grand Hall North Desk, Ground Floor',
    needsTicket: false,
  },
  {
    id: 'prog-6',
    title: 'Golden Hour Light Walk: Grand Staircase & Pyramids',
    start: '16:30',
    durationMinutes: 35,
    place: 'Pyramids Vista Corridor, Level 2',
    needsTicket: true,
  },
];

export const DEFAULT_PROFILE_TASKS: ProfileTask[] = [
  {
    id: 'interests',
    label: 'Interests & time available',
    points: 4000,
    done: false,
    isFirstSkipped: true,
  },
  {
    id: 'needs',
    label: 'Comfort & accessibility needs',
    points: 2000,
    done: false,
  },
  {
    id: 'pharaoh-quiz',
    label: 'Which pharaoh are you? quiz',
    points: 1500,
    done: false,
  },
  {
    id: 'avatar',
    label: 'Museum emblem & avatar',
    points: 1500,
    done: false,
  },
  {
    id: 'age-band',
    label: 'Your age band',
    points: 1000,
    done: false,
  },
];

export const INTEREST_OPTIONS = [
  { id: 'highlights', label: 'Must-see icons' },
  { id: 'royalty', label: 'Pharaohs & royalty' },
  { id: 'architecture', label: 'Architecture & pyramids' },
  { id: 'daily-life', label: 'Everyday ancient life' },
  { id: 'quiet-gems', label: 'Hidden quiet alcoves' },
  { id: 'family', label: 'Visual & kid-friendly' },
  { id: 'afterlife', label: 'Myth & afterlife' },
  { id: 'photography', label: 'Light & photography' },
] as const;

export const PHARAOH_MATCHES: Record<string, PharaohMatch> = {
  hatshepsut: {
    id: 'hatshepsut',
    name: 'Queen Hatshepsut',
    falkPersona: 'explorer',
    falkLabel: 'The Explorer',
    blurb: 'Curiosity-first — drawn to sunlit sightlines, unexpected connections, and stories waiting just off the main hall.',
    routeHint: 'Prioritizes discovery stops, varied eras, and hidden-gem detours.',
    boostInterests: ['daily-life', 'quiet-gems'],
    portraitUrl: '/images/hatshepsut-sphinx.jpg',
  },
  ramses: {
    id: 'ramses',
    name: 'Ramses II',
    falkPersona: 'experience-seeker',
    falkLabel: 'The Experience Seeker',
    blurb: 'Here for the unforgettable icons — towering granite colossi, golden treasures, and sweeping Pyramid views.',
    routeHint: 'Leads with headline landmarks, monumental scale, and signature photo vistas.',
    boostInterests: ['highlights', 'royalty', 'photography'],
    portraitUrl: '/images/ramses-ii.jpg',
  },
  tutankhamun: {
    id: 'tutankhamun',
    name: 'Tutankhamun',
    falkPersona: 'facilitator',
    falkLabel: 'The Storyteller',
    blurb: 'Drawn to vivid craftsmanship and shareable wonders that spark conversation with the people you came with.',
    routeHint: 'Highlights visual, story-rich stops and engaging galleries for shared discovery.',
    boostInterests: ['family', 'daily-life', 'highlights'],
    portraitUrl: '/images/tut-throne.jpg',
  },
  khufu: {
    id: 'khufu',
    name: 'Pharaoh Khufu',
    falkPersona: 'professional-hobbyist',
    falkLabel: 'The Master Builder',
    blurb: 'Fascinated by how ancient Egypt actually worked — engineering, stone craft, and deeper historical detail.',
    routeHint: 'Favors architectural feats, maker workshops, and craft-rich galleries.',
    boostInterests: ['architecture', 'afterlife'],
    portraitUrl: '/images/khufu-boat.jpg',
  },
  akhenaten: {
    id: 'akhenaten',
    name: 'Akhenaten',
    falkPersona: 'recharger',
    falkLabel: 'The Recharger',
    blurb: 'Seeks calm light, quieter halls, and unhurried breathing room to pause and absorb the atmosphere.',
    routeHint: 'Steers toward calmer galleries, quiet alcoves, and lower-crowd pacing.',
    boostInterests: ['quiet-gems'],
    preferQuiet: true,
    portraitUrl: '/images/four-caves.jpg',
  },
};

export interface OnboardingPersonaOption {
  id: string;
  label: string;
  caption: string;
  weights: Partial<Record<keyof typeof PHARAOH_MATCHES, number>>;
}

export interface OnboardingPersonaQuestion {
  id: string;
  question: string;
  options: OnboardingPersonaOption[];
}

/**
 * Compact 3-question onboarding personality quiz grounded in John H. Falk's 5
 * Museum Visitor Identity Personas (Explorer, Experience Seeker, Facilitator,
 * Professional/Hobbyist, Recharger), paired with ancient Egyptian rulers.
 */
export const ONBOARDING_PERSONA_QUESTIONS: OnboardingPersonaQuestion[] = [
  {
    id: 'pq1',
    question: 'When you step into a great museum, what pulls you in first?',
    options: [
      {
        id: 'pq1-icons',
        label: 'The legendary icons',
        caption: 'Show me the wonders I came to see',
        weights: { ramses: 2, tutankhamun: 1 },
      },
      {
        id: 'pq1-curious',
        label: 'A curious side doorway',
        caption: 'Following clues and unexpected corners',
        weights: { hatshepsut: 2, khufu: 1 },
      },
      {
        id: 'pq1-craft',
        label: 'How it was built',
        caption: 'Engineering, tools, and ancient technique',
        weights: { khufu: 2, hatshepsut: 1 },
      },
      {
        id: 'pq1-calm',
        label: 'A quiet shaft of light',
        caption: 'Space to slow down and take it in',
        weights: { akhenaten: 2, hatshepsut: 1 },
      },
    ],
  },
  {
    id: 'pq2',
    question: 'What makes a visit feel truly memorable?',
    options: [
      {
        id: 'pq2-share',
        label: 'Sharing "look at that!" moments',
        caption: 'Vivid pieces that spark conversation',
        weights: { tutankhamun: 2, ramses: 1 },
      },
      {
        id: 'pq2-surprise',
        label: 'Uncovering something surprising',
        caption: 'Leaving with stories I never expected',
        weights: { hatshepsut: 2, akhenaten: 1 },
      },
      {
        id: 'pq2-deep',
        label: 'Going deeper on fewer pieces',
        caption: 'Real craft and historical context',
        weights: { khufu: 2, akhenaten: 1 },
      },
      {
        id: 'pq2-best',
        label: 'Seeing the masterpieces at their best',
        caption: 'Unforgettable scale and golden detail',
        weights: { ramses: 2, tutankhamun: 1 },
      },
    ],
  },
  {
    id: 'pq3',
    question: 'Pick your ideal rhythm for today:',
    options: [
      {
        id: 'pq3-still',
        label: 'Unhurried & peaceful',
        caption: 'Skip noisy crowds, savor calm halls',
        weights: { akhenaten: 2, khufu: 1 },
      },
      {
        id: 'pq3-lively',
        label: 'Lively & visual',
        caption: 'Engaging stops that keep everyone hooked',
        weights: { tutankhamun: 2, ramses: 1 },
      },
      {
        id: 'pq3-wander',
        label: 'Follow my curiosity',
        caption: 'A smart backbone with tempting detours',
        weights: { hatshepsut: 2, tutankhamun: 1 },
      },
      {
        id: 'pq3-grand',
        label: 'Hit the grand highlights',
        caption: 'Epic views and iconic landmarks',
        weights: { ramses: 2, khufu: 1 },
      },
    ],
  },
];

export function resolveOnboardingPersona(
  answers: Array<OnboardingPersonaOption['weights']>,
): PharaohMatch {
  const scores: Record<string, number> = {
    hatshepsut: 0,
    ramses: 0,
    tutankhamun: 0,
    khufu: 0,
    akhenaten: 0,
  };
  for (const weights of answers) {
    for (const [key, pts] of Object.entries(weights)) {
      scores[key] = (scores[key] ?? 0) + (pts ?? 0);
    }
  }
  const winnerKey =
    Object.entries(scores).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'hatshepsut';
  return PHARAOH_MATCHES[winnerKey] ?? PHARAOH_MATCHES.hatshepsut!;
}

export const PHARAOH_QUIZ_QUESTIONS = [
  {
    id: 'q1',
    question: 'When you step into a great hall, what catches your eye first?',
    options: [
      { id: 'a', label: 'Towering stone scale', caption: 'Monumental statues & columns', image: '/images/ramses-ii.jpg', match: 'ramses' },
      { id: 'b', label: 'Quiet light & symmetry', caption: 'Architecture & open horizons', image: '/images/grand-staircase.jpg', match: 'hatshepsut' },
      { id: 'c', label: 'Fine gold & lapis craft', caption: 'Close-up royal treasure', image: '/images/tutankhamun-mask.jpg', match: 'tutankhamun' },
      { id: 'd', label: 'Hidden side passages', caption: 'Calm reliefs few people spot', image: '/images/four-caves.jpg', match: 'akhenaten' },
    ],
  },
  {
    id: 'q2',
    question: 'Which ancient object would you spend ten extra minutes beside?',
    options: [
      { id: 'a', label: 'A 43-metre cedar boat', caption: 'Engineering across millennia', image: '/images/khufu-boat.jpg', match: 'hatshepsut' },
      { id: 'b', label: 'A gilded royal throne', caption: 'Intimate palace artistry', image: '/images/tut-throne.jpg', match: 'tutankhamun' },
      { id: 'c', label: 'A painted papyrus scroll', caption: 'Words & quiet mystery', image: '/images/book-of-dead.jpg', match: 'akhenaten' },
      { id: 'd', label: 'A royal granite sphinx', caption: 'Enduring presence', image: '/images/hatshepsut-sphinx.jpg', match: 'ramses' },
    ],
  },
  {
    id: 'q3',
    question: 'How do you like a museum morning to feel?',
    options: [
      { id: 'a', label: 'Iconic & unhurried', caption: 'Hit the legends properly', image: '/images/pyramids-vista.jpg', match: 'ramses' },
      { id: 'b', label: 'Curious & textured', caption: 'Stories of everyday makers', image: '/images/scribe-models.jpg', match: 'hatshepsut' },
      { id: 'c', label: 'Dramatic & luminous', caption: 'Treasure glowing in low light', image: '/images/tutankhamun-mask.jpg', match: 'tutankhamun' },
      { id: 'd', label: 'Still & contemplative', caption: 'Quiet benches & soft light', image: '/images/fayoum-portrait.jpg', match: 'akhenaten' },
    ],
  },
] as const;

export const AVATAR_CATALOG = {
  headdresses: [
    { id: 'bare', label: 'Bare', unlockAt: 0 },
    { id: 'nemes', label: 'Nemes', unlockAt: 0 },
    { id: 'laurel', label: 'Laurel', unlockAt: 1000 },
    { id: 'crown', label: 'Double Crown', unlockAt: 6000 },
  ],
  colours: [
    { id: 'lapis', label: 'Lapis', hex: '#1C3C6E' },
    { id: 'faience', label: 'Faience', hex: '#2E8B87' },
    { id: 'gold', label: 'Gold Leaf', hex: '#C09A3E' },
    { id: 'ochre', label: 'Ochre', hex: '#B4572A' },
    { id: 'granite', label: 'Granite', hex: '#16171B' },
    { id: 'sand', label: 'Sandstone', hex: '#9A835A' },
  ],
  accessories: [
    { id: 'ankh', label: 'Ankh', unlockAt: 0 },
    { id: 'fan', label: 'Lotus Fan', unlockAt: 3000 },
    { id: 'staff', label: 'Was Staff', unlockAt: 6000 },
    { id: 'cat', label: 'Bastet Cat', unlockAt: 12000 },
  ],
} as const;

export const VOUCHER_TIERS = [
  { id: 'tier-restaurant-5', title: '5% off any museum restaurant', percent: 5, threshold: 10000, prefix: 'GEM-CAFE' },
  { id: 'tier-shop-5', title: '5% off the souvenir shop', percent: 5, threshold: 14000, prefix: 'GEM-SHOP5' },
  { id: 'tier-shop-10', title: '10% off the souvenir shop', percent: 10, threshold: 20000, prefix: 'GEM-SHOP10' },
] as const;

export const PANORAMA_STOPS = [
  {
    id: 'pano-forecourt',
    title: 'Entrance Forecourt & Hanging Obelisk',
    caption: 'Look across the sunlit limestone plaza toward the chamfered entrance facade.',
    imageUrl: '/images/pyramids-vista.jpg',
  },
  {
    id: 'pano-grand-hall',
    title: 'Grand Hall & Ramses II',
    caption: 'Stand beneath the translucent alabaster atrium facing the 83-ton red granite colossus.',
    imageUrl: '/images/ramses-ii.jpg',
  },
  {
    id: 'pano-staircase',
    title: 'Grand Staircase & Pyramids Horizon',
    caption: 'Follow the ascending royal statuary up to the panoramic Giza Pyramids window.',
    imageUrl: '/images/grand-staircase.jpg',
  },
] as const;
