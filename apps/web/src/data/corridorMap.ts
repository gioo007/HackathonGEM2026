import { OFFICIAL_GEM_ZONES, MAP_VIEWBOX_W, MAP_VIEWBOX_H } from './floorplan';

/**
 * Walkable Indoor Street / Corridor Network for the Google Maps-style Visit Map (/visit).
 * Four longitudinal avenues + five transverse concourses run cleanly through the channels
 * between the 12 gallery blocks, with crisp short perpendicular gallery entrances and
 * clean exploratory walkways to the 4 Official Caves.
 * Coordinates are in the 560x658 floorplan viewBox space.
 */

export interface CorridorNode {
  id: string;
  x: number;
  y: number;
}

export interface CorridorStreet {
  id: string;
  name?: string;
  kind: 'avenue' | 'crosswalk' | 'spur' | 'exploratory';
  nodeIds: string[];
  labelSegmentIndex?: number;
}

function zonePt(zoneId: string): [number, number] {
  const z = OFFICIAL_GEM_ZONES.find((item) => item.id === zoneId);
  if (!z) return [280, 329];
  return [z.center[0] * MAP_VIEWBOX_W, z.center[1] * MAP_VIEWBOX_H];
}

function lerp(a: [number, number], b: [number, number], t: number): [number, number] {
  return [
    Number((a[0] + (b[0] - a[0]) * t).toFixed(1)),
    Number((a[1] + (b[1] - a[1]) * t).toFixed(1)),
  ];
}

const P_HALL = zonePt('zone-grand-hall');
const P_STAIRS = zonePt('zone-grand-staircase');
const P_BOAT = zonePt('zone-boat-museum');

// Longitudinal Avenue A (West Promenade along outer-west edge)
const W_TOP: [number, number] = [48, 146];
const W_R3: [number, number] = [88, 236];
const W_R2: [number, number] = [146, 354];
const W_R1: [number, number] = [198, 456];
const W_BOT: [number, number] = [242, 540];

// Longitudinal Avenue B (Central-West Gallery Spine between Strip 1 and Strip 2)
const CW_TOP: [number, number] = [138, 146];
const CW_R3: [number, number] = [174, 238];
const CW_R2: [number, number] = [232, 354];
const CW_R1: [number, number] = [284, 456];
const CW_BOT: [number, number] = [326, 536];

// Longitudinal Avenue C (Central-East Royal Avenue between Strip 2 and Strip 3)
const CE_TOP: [number, number] = [212, 126];
const CE_R3: [number, number] = [260, 234];
const CE_R2: [number, number] = [318, 348];
const CE_R1: [number, number] = [372, 450];
const CE_BOT: [number, number] = [416, 532];

// Longitudinal Avenue D (East Promenade along outer-east edge)
const E_TOP: [number, number] = [302, 110];
const E_R3: [number, number] = [354, 224];
const E_R2: [number, number] = [412, 340];
const E_R1: [number, number] = [466, 444];
const E_BOT: [number, number] = [508, 526];

// Mid-block avenue doorway nodes (so gallery hubs sit right along the corridor edge, zero diagonal cutting!)
const CW_MID_4 = lerp(CW_TOP, CW_R3, 0.52); // beside Gal 12 & 11
const CW_MID_3 = lerp(CW_R3, CW_R2, 0.5); // beside Gal 07 & 08
const CW_MID_2 = lerp(CW_R2, CW_R1, 0.48); // beside Gal 06 & 05
const CW_MID_1 = lerp(CW_R1, CW_BOT, 0.45); // beside Gal 01 & 02 (Grand Staircase)

const CE_MID_4 = lerp(CE_TOP, CE_R3, 0.52); // beside Gal 11 & 10
const CE_MID_3 = lerp(CE_R3, CE_R2, 0.52); // beside Gal 08 & 09 (Cave 3 Bridge)
const CE_MID_2 = lerp(CE_R2, CE_R1, 0.5); // beside Gal 05 & 04
const CE_MID_1 = lerp(CE_R1, CE_BOT, 0.48); // beside Gal 02 & 03

const W_MID_4 = lerp(W_TOP, W_R3, 0.45); // beside Cave 4
const W_MID_2 = lerp(W_R2, W_R1, 0.45); // beside Cave 1

// Approach & Entrance Nodes along Entrance Concourse
const S_HALL: [number, number] = [P_HALL[0], P_HALL[1] - 12];
const S_BOAT: [number, number] = [P_BOAT[0], P_BOAT[1] - 12];

export const CORRIDOR_NODES: Record<string, CorridorNode> = {
  // West Promenade
  'w-top': { id: 'w-top', x: W_TOP[0], y: W_TOP[1] },
  'w-mid-4': { id: 'w-mid-4', x: W_MID_4[0], y: W_MID_4[1] },
  'w-r3': { id: 'w-r3', x: W_R3[0], y: W_R3[1] },
  'w-r2': { id: 'w-r2', x: W_R2[0], y: W_R2[1] },
  'w-mid-2': { id: 'w-mid-2', x: W_MID_2[0], y: W_MID_2[1] },
  'w-r1': { id: 'w-r1', x: W_R1[0], y: W_R1[1] },
  'w-bot': { id: 'w-bot', x: W_BOT[0], y: W_BOT[1] },

  // Central-West Gallery Spine
  'cw-top': { id: 'cw-top', x: CW_TOP[0], y: CW_TOP[1] },
  'cw-mid-4': { id: 'cw-mid-4', x: CW_MID_4[0], y: CW_MID_4[1] },
  'cw-r3': { id: 'cw-r3', x: CW_R3[0], y: CW_R3[1] },
  'cw-mid-3': { id: 'cw-mid-3', x: CW_MID_3[0], y: CW_MID_3[1] },
  'cw-r2': { id: 'cw-r2', x: CW_R2[0], y: CW_R2[1] },
  'cw-mid-2': { id: 'cw-mid-2', x: CW_MID_2[0], y: CW_MID_2[1] },
  'cw-r1': { id: 'cw-r1', x: CW_R1[0], y: CW_R1[1] },
  'hub-stairs': { id: 'hub-stairs', x: CW_MID_1[0], y: CW_MID_1[1] },
  'cw-bot': { id: 'cw-bot', x: CW_BOT[0], y: CW_BOT[1] },

  // Central-East Royal Avenue
  'ce-top': { id: 'ce-top', x: CE_TOP[0], y: CE_TOP[1] },
  'ce-mid-4': { id: 'ce-mid-4', x: CE_MID_4[0], y: CE_MID_4[1] },
  'ce-r3': { id: 'ce-r3', x: CE_R3[0], y: CE_R3[1] },
  'ce-mid-3': { id: 'ce-mid-3', x: CE_MID_3[0], y: CE_MID_3[1] },
  'ce-r2': { id: 'ce-r2', x: CE_R2[0], y: CE_R2[1] },
  'ce-mid-2': { id: 'ce-mid-2', x: CE_MID_2[0], y: CE_MID_2[1] },
  'ce-r1': { id: 'ce-r1', x: CE_R1[0], y: CE_R1[1] },
  'ce-mid-1': { id: 'ce-mid-1', x: CE_MID_1[0], y: CE_MID_1[1] },
  'ce-bot': { id: 'ce-bot', x: CE_BOT[0], y: CE_BOT[1] },

  // East Promenade
  'e-top': { id: 'e-top', x: E_TOP[0], y: E_TOP[1] },
  'e-r3': { id: 'e-r3', x: E_R3[0], y: E_R3[1] },
  'e-r2': { id: 'e-r2', x: E_R2[0], y: E_R2[1] },
  'e-r1': { id: 'e-r1', x: E_R1[0], y: E_R1[1] },
  'e-bot': { id: 'e-bot', x: E_BOT[0], y: E_BOT[1] },

  // Entrance & Pavilion Hubs (sitting cleanly on the South Entrance Concourse)
  'hub-grand-hall': { id: 'hub-grand-hall', x: S_HALL[0], y: S_HALL[1] },
  'hub-boat-museum': { id: 'hub-boat-museum', x: S_BOAT[0], y: S_BOAT[1] },

  // Crisp short perpendicular gallery doorway hubs (16–20px into each bay from its avenue)
  'hub-01': { id: 'hub-01', x: Number((CW_MID_1[0] - 20).toFixed(1)), y: Number((CW_MID_1[1] + 2).toFixed(1)) },
  'hub-02': { id: 'hub-02', x: Number((CW_MID_1[0] + 22).toFixed(1)), y: Number((CW_MID_1[1] - 2).toFixed(1)) },
  'hub-03': { id: 'hub-03', x: Number((CE_MID_1[0] + 22).toFixed(1)), y: Number((CE_MID_1[1] - 2).toFixed(1)) },
  'hub-04': { id: 'hub-04', x: Number((CE_MID_2[0] + 22).toFixed(1)), y: Number((CE_MID_2[1] - 2).toFixed(1)) },
  'hub-05': { id: 'hub-05', x: Number((CW_MID_2[0] + 22).toFixed(1)), y: Number((CW_MID_2[1] - 2).toFixed(1)) },
  'hub-06': { id: 'hub-06', x: Number((CW_MID_2[0] - 22).toFixed(1)), y: Number((CW_MID_2[1] + 2).toFixed(1)) },
  'hub-07': { id: 'hub-07', x: Number((CW_MID_3[0] - 22).toFixed(1)), y: Number((CW_MID_3[1] + 2).toFixed(1)) },
  'hub-08': { id: 'hub-08', x: Number((CE_MID_3[0] - 24).toFixed(1)), y: Number((CE_MID_3[1] + 2).toFixed(1)) },
  'hub-09': { id: 'hub-09', x: Number((CE_MID_3[0] + 24).toFixed(1)), y: Number((CE_MID_3[1] - 2).toFixed(1)) },
  'hub-10': { id: 'hub-10', x: Number((CE_MID_4[0] + 22).toFixed(1)), y: Number((CE_MID_4[1] - 2).toFixed(1)) },
  'hub-11': { id: 'hub-11', x: Number((CW_MID_4[0] + 22).toFixed(1)), y: Number((CW_MID_4[1] - 2).toFixed(1)) },
  'hub-12': { id: 'hub-12', x: Number((CW_MID_4[0] - 22).toFixed(1)), y: Number((CW_MID_4[1] + 2).toFixed(1)) },

  // Clean outer-alcove / bridge side-quest exploratory nodes (zero hairpins!)
  'cave-1': { id: 'cave-1', x: Number((W_MID_2[0] - 28).toFixed(1)), y: Number((W_MID_2[1] + 2).toFixed(1)) },
  'cave-2': { id: 'cave-2', x: Number((E_R2[0] + 26).toFixed(1)), y: Number((E_R2[1] - 2).toFixed(1)) },
  'cave-3': { id: 'cave-3', x: Number((CE_MID_3[0] + 2).toFixed(1)), y: Number((CE_MID_3[1] - 2).toFixed(1)) },
  'cave-4': { id: 'cave-4', x: Number((W_MID_4[0] - 28).toFixed(1)), y: Number((W_MID_4[1] + 2).toFixed(1)) },
};

// Keep P_STAIRS referenced cleanly if needed
void P_STAIRS;

/** Physical walkable streets rendered like Google Maps indoor walkways/avenues */
export const CORRIDOR_STREETS: CorridorStreet[] = [
  // 4 Longitudinal Avenues
  {
    id: 'st-west-promenade',
    name: 'West Walk',
    kind: 'avenue',
    nodeIds: ['w-top', 'w-mid-4', 'w-r3', 'w-r2', 'w-mid-2', 'w-r1', 'w-bot'],
    labelSegmentIndex: 2,
  },
  {
    id: 'st-society-avenue',
    name: 'Gallery Spine',
    kind: 'avenue',
    nodeIds: ['cw-top', 'cw-mid-4', 'cw-r3', 'cw-mid-3', 'cw-r2', 'cw-mid-2', 'cw-r1', 'hub-stairs', 'cw-bot'],
    labelSegmentIndex: 4,
  },
  {
    id: 'st-royal-spine',
    name: 'Royal Avenue',
    kind: 'avenue',
    nodeIds: ['ce-top', 'ce-mid-4', 'ce-r3', 'ce-mid-3', 'ce-r2', 'ce-mid-2', 'ce-r1', 'ce-mid-1', 'ce-bot'],
    labelSegmentIndex: 2,
  },
  {
    id: 'st-east-walk',
    kind: 'avenue',
    nodeIds: ['e-top', 'e-r3', 'e-r2', 'e-r1', 'e-bot'],
  },

  // 5 Transverse Crosswalks & Concourses
  {
    id: 'st-vista-blvd',
    name: 'Pyramids Vista Walk',
    kind: 'crosswalk',
    nodeIds: ['w-top', 'cw-top', 'ce-top', 'e-top'],
    labelSegmentIndex: 1,
  },
  {
    id: 'st-new-kingdom-cross',
    name: 'Artisan Bridge',
    kind: 'crosswalk',
    nodeIds: ['w-r3', 'cw-r3', 'ce-r3', 'e-r3'],
    labelSegmentIndex: 1,
  },
  {
    id: 'st-middle-cross',
    name: 'Middle Concourse',
    kind: 'crosswalk',
    nodeIds: ['w-r2', 'cw-r2', 'ce-r2', 'e-r2'],
    labelSegmentIndex: 1,
  },
  {
    id: 'st-early-cross',
    kind: 'crosswalk',
    nodeIds: ['w-r1', 'cw-r1', 'ce-r1', 'e-r1'],
  },
  {
    id: 'st-entrance-concourse',
    name: 'Entrance Concourse',
    kind: 'crosswalk',
    nodeIds: ['w-bot', 'hub-grand-hall', 'cw-bot', 'ce-bot', 'hub-boat-museum', 'e-bot'],
    labelSegmentIndex: 2,
  },

  // Short perpendicular Gallery Doorway Entrances
  { id: 'spur-01', kind: 'spur', nodeIds: ['hub-stairs', 'hub-01'] },
  { id: 'spur-02', kind: 'spur', nodeIds: ['hub-stairs', 'hub-02'] },
  { id: 'spur-03', kind: 'spur', nodeIds: ['ce-mid-1', 'hub-03'] },
  { id: 'spur-04', kind: 'spur', nodeIds: ['ce-mid-2', 'hub-04'] },
  { id: 'spur-05', kind: 'spur', nodeIds: ['cw-mid-2', 'hub-05'] },
  { id: 'spur-06', kind: 'spur', nodeIds: ['cw-mid-2', 'hub-06'] },
  { id: 'spur-07', kind: 'spur', nodeIds: ['cw-mid-3', 'hub-07'] },
  { id: 'spur-08', kind: 'spur', nodeIds: ['ce-mid-3', 'hub-08'] },
  { id: 'spur-09', kind: 'spur', nodeIds: ['ce-mid-3', 'hub-09'] },
  { id: 'spur-10', kind: 'spur', nodeIds: ['ce-mid-4', 'hub-10'] },
  { id: 'spur-11', kind: 'spur', nodeIds: ['cw-mid-4', 'hub-11'] },
  { id: 'spur-12', kind: 'spur', nodeIds: ['cw-mid-4', 'hub-12'] },

  // Clean Exploratory Side-Quest Alcove Spurs (4 Official Caves)
  { id: 'exp-cave-1', kind: 'exploratory', nodeIds: ['w-mid-2', 'cave-1'] },
  { id: 'exp-cave-2', kind: 'exploratory', nodeIds: ['e-r2', 'cave-2'] },
  { id: 'exp-cave-3', kind: 'exploratory', nodeIds: ['ce-mid-3', 'cave-3'] },
  { id: 'exp-cave-4', kind: 'exploratory', nodeIds: ['w-mid-4', 'cave-4'] },
];

// Build undirected weighted adjacency list from CORRIDOR_STREETS
const ADJ: Record<string, Array<{ to: string; weight: number }>> = {};

function addEdge(a: string, b: string) {
  const na = CORRIDOR_NODES[a];
  const nb = CORRIDOR_NODES[b];
  if (!na || !nb) return;
  const w = Math.hypot(nb.x - na.x, nb.y - na.y);
  (ADJ[a] ??= []).push({ to: b, weight: w });
  (ADJ[b] ??= []).push({ to: a, weight: w });
}

for (const st of CORRIDOR_STREETS) {
  for (let i = 0; i < st.nodeIds.length - 1; i++) {
    addEdge(st.nodeIds[i]!, st.nodeIds[i + 1]!);
  }
}

/** Map galleryId (from SEED_GALLERIES / route stops) to its corridor hub node */
export const GALLERY_TO_CORRIDOR_NODE: Record<string, string> = {
  'gal-grand-hall': 'hub-grand-hall',
  'gal-grand-staircase': 'hub-stairs',
  'gal-children-pavilion': 'hub-01',
  'gal-old-kingdom': 'hub-02',
  'gal-khufu-boat': 'hub-boat-museum',
  'gal-middle-kingdom': 'hub-06',
  'gal-tutankhamun': 'hub-08',
  'gal-new-kingdom': 'hub-11',
  // Shared gallery IDs used by discovery hooks
  'grand-hall': 'hub-grand-hall',
  'grand-staircase': 'hub-stairs',
  'khufu-boat': 'hub-boat-museum',
  'gallery-old-kingdom': 'hub-02',
  'gallery-middle-kingdom': 'hub-06',
  'tutankhamun-main': 'hub-08',
  'gallery-new-kingdom': 'hub-11',
  'gallery-greco-roman': 'hub-12',
  'children-museum': 'hub-01',
  'gal-01': 'hub-01',
  'gal-02': 'hub-02',
  'gal-03': 'hub-03',
  'gal-04': 'hub-04',
  'gal-05': 'hub-05',
  'gal-06': 'hub-06',
  'gal-07': 'hub-07',
  'gal-08': 'hub-08',
  'gal-09': 'hub-09',
  'gal-10': 'hub-10',
  'gal-11': 'hub-11',
  'gal-12': 'hub-12',
};

export const CAVE_TO_CORRIDOR_NODE: Record<string, { anchorNode: string; caveNode: string }> = {
  'side-cave-1': { anchorNode: 'cw-r2', caveNode: 'cave-1' },
  'side-cave-2': { anchorNode: 'ce-r2', caveNode: 'cave-2' },
  'side-cave-3': { anchorNode: 'ce-mid-3', caveNode: 'hub-09' },
  'side-cave-4': { anchorNode: 'cw-top', caveNode: 'cave-4' },
};

/**
 * Shortest walkable path along the indoor corridor street network (Dijkstra).
 * Returns polyline coordinates in the 560x658 floorplan viewBox.
 */
export function findCorridorPath(
  fromNodeId: string,
  toNodeId: string,
): Array<[number, number]> {
  if (!CORRIDOR_NODES[fromNodeId] || !CORRIDOR_NODES[toNodeId]) return [];
  if (fromNodeId === toNodeId) {
    const n = CORRIDOR_NODES[fromNodeId]!;
    return [[n.x, n.y]];
  }

  const dist: Record<string, number> = { [fromNodeId]: 0 };
  const prev: Record<string, string | null> = { [fromNodeId]: null };
  const visited = new Set<string>();
  const queue = new Set<string>([fromNodeId]);

  while (queue.size > 0) {
    let cur: string | null = null;
    let bestD = Infinity;
    for (const id of queue) {
      const d = dist[id] ?? Infinity;
      if (d < bestD) {
        bestD = d;
        cur = id;
      }
    }
    if (!cur || cur === toNodeId) break;
    queue.delete(cur);
    visited.add(cur);

    for (const edge of ADJ[cur] ?? []) {
      if (visited.has(edge.to)) continue;
      const nd = bestD + edge.weight;
      if (nd < (dist[edge.to] ?? Infinity)) {
        dist[edge.to] = nd;
        prev[edge.to] = cur;
        queue.add(edge.to);
      }
    }
  }

  if (prev[toNodeId] === undefined) return [];
  const path: Array<[number, number]> = [];
  let step: string | null = toNodeId;
  while (step) {
    const n = CORRIDOR_NODES[step];
    if (n) path.unshift([n.x, n.y]);
    step = prev[step] ?? null;
  }
  return path;
}

/**
 * Finds the nearest corridor node to an arbitrary [vx, vy] point in 560x658 space.
 */
export function nearestCorridorNode(vx: number, vy: number): string {
  let bestId = 'cw-r1';
  let bestD = Infinity;
  for (const node of Object.values(CORRIDOR_NODES)) {
    const d = Math.hypot(node.x - vx, node.y - vy);
    if (d < bestD) {
      bestD = d;
      bestId = node.id;
    }
  }
  return bestId;
}

/**
 * Resolves a galleryId to its corridor hub coordinates [vx, vy] in 560x658 space.
 */
export function getGalleryCorridorPoint(galleryId: string): [number, number] | null {
  const nodeId = GALLERY_TO_CORRIDOR_NODE[galleryId];
  if (!nodeId) return null;
  const n = CORRIDOR_NODES[nodeId];
  return n ? [n.x, n.y] : null;
}
