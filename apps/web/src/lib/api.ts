import {
  ARTIFACT_CODES,
  DEFAULT_PROFILE_TASKS,
  PHARAOH_MATCHES,
  SEED_ARTIFACTS,
  SEED_FACILITIES,
  SEED_GALLERIES,
  SEED_GATES,
  SEED_PROGRAMMES,
  SEED_QUESTS,
  VOUCHER_TIERS,
} from '@/data/seed';
import { resolveCrowdSnapshot } from '@/lib/crowd';
import { integrateDiscoveryHookIntoRoute } from '@/lib/discoveryHooks';
import {
  buildStopsFromArtifacts,
  generateScenicRoute,
  isStepFreeVisitor,
  replanRouteFromPrompt,
} from '@/lib/routing';
import type {
  Artifact,
  CrowdSnapshot,
  DiscoveryHookClientOffer,
  Engagement,
  Facility,
  Gallery,
  Gate,
  PointsEvent,
  ProfileTask,
  Programme,
  Quest,
  ReplanSummary,
  Route,
  ThemeId,
  TutankhamunQueueTicket,
  Visitor,
  VisitorLevel,
  Voucher,
  Wrapped,
} from '@/lib/types';

/**
 * The ONLY module that touches the network.
 * NEXT_PUBLIC_USE_MOCK defaults to true so the app runs cleanly offline / without backend.
 */

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== 'false';
const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://localhost:3001';
const STORAGE_KEY = 'gem_your_way_mock_db_v1';

export interface DevFlags {
  simulateNetworkFailure: boolean;
  simulateCongestion: boolean;
  simulateLiveCrowd503: boolean;
  enableParityDebug: boolean;
}

interface MockDbState {
  visitor: Visitor | null;
  route: Route | null;
  quests: Quest[];
  events: PointsEvent[];
  vouchers: Voucher[];
  checkedInArtifacts: string[];
  clearedSideAreas: string[];
  pinnedGalleries: string[];
  pinnedProgrammes: string[];
  declinedHookIds: string[];
  acceptedHookIds: string[];
  tutankhamunQueue: TutankhamunQueueTicket | null;
  feedbackSubmitted: boolean;
}

let devFlags: DevFlags = {
  simulateNetworkFailure: false,
  simulateCongestion: false,
  simulateLiveCrowd503: false,
  enableParityDebug: false,
};

export function getDevFlags(): DevFlags {
  return { ...devFlags };
}

export function setDevFlags(patch: Partial<DevFlags>): DevFlags {
  devFlags = { ...devFlags, ...patch };
  return { ...devFlags };
}

export function computeLevel(points: number): VisitorLevel {
  if (points >= 20000) return 'ptolemaic';
  if (points >= 10000) return 'new-kingdom';
  if (points >= 2500) return 'middle-kingdom';
  return 'old-kingdom';
}

export function getLevelMeta(level: VisitorLevel): {
  label: string;
  min: number;
  nextThreshold: number | null;
} {
  switch (level) {
    case 'old-kingdom':
      return { label: 'Old Kingdom', min: 0, nextThreshold: 2500 };
    case 'middle-kingdom':
      return { label: 'Middle Kingdom', min: 2500, nextThreshold: 10000 };
    case 'new-kingdom':
      return { label: 'New Kingdom', min: 10000, nextThreshold: 20000 };
    case 'ptolemaic':
      return { label: 'Ptolemaic', min: 20000, nextThreshold: null };
  }
}

function deriveBalance(events: PointsEvent[]): number {
  return events.reduce((sum, ev) => sum + ev.points, 0);
}

function emptyDb(): MockDbState {
  return {
    visitor: null,
    route: null,
    quests: SEED_QUESTS.map((q) => ({ ...q })),
    events: [],
    vouchers: [],
    checkedInArtifacts: [],
    clearedSideAreas: [],
    pinnedGalleries: [],
    pinnedProgrammes: [],
    declinedHookIds: [],
    acceptedHookIds: [],
    tutankhamunQueue: null,
    feedbackSubmitted: false,
  };
}

let memCache: MockDbState | null = null;

function loadDb(): MockDbState {
  if (memCache) return memCache;
  if (typeof window === 'undefined') return emptyDb();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      memCache = emptyDb();
      return memCache;
    }
    const parsed = JSON.parse(raw) as Partial<MockDbState>;
    const base = emptyDb();
    const db: MockDbState = {
      ...base,
      ...parsed,
      quests: parsed.quests && parsed.quests.length > 0 ? parsed.quests : base.quests,
      events: parsed.events ?? [],
      vouchers: parsed.vouchers ?? [],
      checkedInArtifacts: parsed.checkedInArtifacts ?? [],
      clearedSideAreas: parsed.clearedSideAreas ?? [],
      pinnedGalleries: parsed.pinnedGalleries ?? [],
      pinnedProgrammes: parsed.pinnedProgrammes ?? [],
      declinedHookIds: parsed.declinedHookIds ?? [],
      acceptedHookIds: parsed.acceptedHookIds ?? [],
    };
    if (db.visitor) {
      const bal = deriveBalance(db.events);
      db.visitor.points = bal;
      db.visitor.level = computeLevel(bal);
    }
    memCache = db;
    return db;
  } catch {
    memCache = emptyDb();
    return memCache;
  }
}

function saveDb(db: MockDbState): void {
  memCache = db;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota issues
  }
}

async function mockLatency(): Promise<void> {
  if (devFlags.simulateNetworkFailure) {
    await new Promise((r) => setTimeout(r, 80));
    throw new Error('Museum network temporarily unreachable. Showing your saved session.');
  }
  // Snappy 20ms yield so phone interactions feel native-fast instead of sluggish
  await new Promise((r) => setTimeout(r, 20));
}

async function networkJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`API ${res.status}`);
  }
  return (await res.json()) as T;
}

export function getCachedMockState(): MockDbState {
  return loadDb();
}

export function resetMockSession(): void {
  memCache = null;
  devFlags = {
    simulateNetworkFailure: false,
    simulateCongestion: false,
    simulateLiveCrowd503: false,
    enableParityDebug: false,
  };
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(STORAGE_KEY);
    window.sessionStorage.removeItem('gem_map_viewport_v1');
  }
}

/**
 * Canonical opening demo state (gem-demo-truth):
 * 2 hours, curious engagement, limestone theme, highlights, solo, first visit,
 * no check-ins, no pinned galleries, route generated at 10:30.
 */
export async function resetToOpeningDemoState(): Promise<{
  visitor: Visitor;
  route: Route;
  crowd: CrowdSnapshot;
}> {
  resetMockSession();
  const visitor = await api.createVisitor({
    theme: 'limestone',
    engagement: 'curious',
    timeAvailableMinutes: 120,
    interests: ['highlights'],
    groupType: 'solo',
    isReturning: false,
    needs: [],
  });
  const route = await api.createRoute({
    visitorId: visitor.id,
    timeAvailableMinutes: 120,
    startTimeMinutes: 10 * 60 + 30,
  });
  const crowd = await api.getCrowdSnapshot();
  return { visitor, route, crowd };
}

export function estimateTutankhamunQueueWait(occupancy: number): {
  waitMinutes: number;
  aheadCount: number;
} {
  if (occupancy >= 0.75) {
    return { waitMinutes: 30, aheadCount: 42 };
  }
  if (occupancy >= 0.55) {
    return { waitMinutes: 18, aheadCount: 24 };
  }
  return { waitMinutes: 8, aheadCount: 10 };
}

function parseClockMinutes(clock?: string): number {
  if (!clock) return 10 * 60 + 30;
  const match = clock.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return 10 * 60 + 30;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatClockHHMM(totalMin: number): string {
  const clamped = ((totalMin % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function joinTutankhamunViewingQueue(params: {
  occupancy: number;
  crowdStatus: CrowdSnapshot['status'];
  plannedStartTime?: string;
}): TutankhamunQueueTicket {
  const db = loadDb();
  if (db.tutankhamunQueue) {
    return db.tutankhamunQueue;
  }
  const { waitMinutes, aheadCount } = estimateTutankhamunQueueWait(params.occupancy);
  const baseClock = parseClockMinutes(params.plannedStartTime);
  const returnStart = baseClock + waitMinutes;
  const returnEnd = returnStart + 15;
  const seedNum = 100 + ((aheadCount + (db.route?.stops.length ?? 4)) % 89);
  const ticket: TutankhamunQueueTicket = {
    ticketCode: `TK-${seedNum}`,
    galleryId: 'gal-tutankhamun',
    joinedAt: new Date().toISOString(),
    estimatedWaitMinutes: waitMinutes,
    returnWindow: `${formatClockHHMM(returnStart)}–${formatClockHHMM(returnEnd)}`,
    aheadCount,
    crowdStatus: params.crowdStatus,
  };
  db.tutankhamunQueue = ticket;
  saveDb(db);
  return ticket;
}

export function leaveTutankhamunViewingQueue(): void {
  const db = loadDb();
  db.tutankhamunQueue = null;
  saveDb(db);
}

export function togglePinnedGallery(galleryId: string): string[] {
  const db = loadDb();
  const exists = db.pinnedGalleries.includes(galleryId);
  db.pinnedGalleries = exists
    ? db.pinnedGalleries.filter((id) => id !== galleryId)
    : [...db.pinnedGalleries, galleryId];
  saveDb(db);
  return db.pinnedGalleries;
}

export function togglePinnedProgramme(programmeId: string): string[] {
  const db = loadDb();
  const exists = db.pinnedProgrammes.includes(programmeId);
  db.pinnedProgrammes = exists
    ? db.pinnedProgrammes.filter((id) => id !== programmeId)
    : [...db.pinnedProgrammes, programmeId];
  saveDb(db);
  return db.pinnedProgrammes;
}

export const api = {
  /** POST /api/visitors — Create or update visitor with full onboarding answers */
  async createVisitor(payload: {
    theme: ThemeId;
    engagement: Engagement;
    timeAvailableMinutes?: number;
    interests?: string[];
    groupType?: Visitor['groupType'];
    isReturning?: boolean;
    needs?: Visitor['needs'];
    pharaohMatch?: Visitor['pharaohMatch'];
  }): Promise<Visitor> {
    if (!USE_MOCK) {
      return networkJson<Visitor>('/v1/session', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    await mockLatency();
    const db = loadDb();
    const interests =
      payload.interests && payload.interests.length > 0 ? payload.interests : ['highlights'];
    const timeAvailableMinutes = payload.timeAvailableMinutes ?? 120;
    const needs = payload.needs ?? [];

    const existing = db.visitor;
    if (existing) {
      existing.theme = payload.theme;
      existing.engagement = payload.engagement;
      existing.timeAvailableMinutes = timeAvailableMinutes;
      existing.interests = interests;
      if (payload.groupType) existing.groupType = payload.groupType;
      if (typeof payload.isReturning === 'boolean') existing.isReturning = payload.isReturning;
      existing.needs = needs;
      if (payload.pharaohMatch) {
        existing.pharaohMatch = payload.pharaohMatch;
        const quizTask = existing.profileTasks?.find((t) => t.id === 'pharaoh-quiz');
        if (quizTask) quizTask.done = true;
      }
      saveDb(db);
      return existing;
    }

    const visitor: Visitor = {
      id: `vis-${Date.now().toString(36)}`,
      groupType: payload.groupType ?? 'solo',
      isReturning: payload.isReturning ?? false,
      needs,
      theme: payload.theme,
      engagement: payload.engagement,
      interests,
      timeAvailableMinutes,
      pharaohMatch: payload.pharaohMatch,
      points: 0,
      level: 'old-kingdom',
      profileTasks: DEFAULT_PROFILE_TASKS.map((t) =>
        payload.pharaohMatch && t.id === 'pharaoh-quiz' ? { ...t, done: true } : { ...t },
      ),
      createdAt: new Date().toISOString(),
    };
    db.visitor = visitor;
    saveDb(db);
    return visitor;
  },

  /** PATCH /api/visitors/:id */
  async updateVisitor(
    id: string,
    patch: Partial<
      Pick<
        Visitor,
        | 'name'
        | 'ageBand'
        | 'groupType'
        | 'isReturning'
        | 'theme'
        | 'engagement'
        | 'homeMode'
        | 'needs'
        | 'interests'
        | 'avatar'
        | 'pharaohMatch'
        | 'timeAvailableMinutes'
      >
    >,
  ): Promise<Visitor> {
    if (!USE_MOCK) {
      return networkJson<Visitor>(`/v1/session/${id}/onboarding`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    }
    await mockLatency();
    const db = loadDb();
    const visitor =
      db.visitor ??
      ({
        id,
        needs: [],
        theme: 'limestone',
        engagement: 'curious',
        interests: ['highlights'],
        timeAvailableMinutes: 120,
        points: deriveBalance(db.events),
        level: computeLevel(deriveBalance(db.events)),
        profileTasks: DEFAULT_PROFILE_TASKS.map((t) => ({ ...t })),
        createdAt: new Date().toISOString(),
      } satisfies Visitor);

    Object.assign(visitor, patch);
    visitor.points = deriveBalance(db.events);
    visitor.level = computeLevel(visitor.points);
    db.visitor = visitor;
    saveDb(db);
    return visitor;
  },

  /** Profile tasks (local session state) */
  async getProfileTasks(_visitorId: string): Promise<ProfileTask[]> {
    await mockLatency();
    const db = loadDb();
    const tasks = db.visitor?.profileTasks ?? DEFAULT_PROFILE_TASKS.map((t) => ({ ...t }));
    return [...tasks].sort((a, b) => b.points - a.points);
  },

  /** Complete profile task — Idempotent: second call pays 0 */
  async completeProfileTask(
    taskId: ProfileTask['id'],
    visitorId?: string,
  ): Promise<{ task: ProfileTask; pointsAwarded: number; balance: number; leveledUpTo?: VisitorLevel }> {
    await mockLatency();
    const db = loadDb();
    if (!db.visitor) {
      db.visitor = {
        id: visitorId ?? `vis-${Date.now().toString(36)}`,
        needs: [],
        theme: 'limestone',
        engagement: 'curious',
        interests: ['highlights'],
        timeAvailableMinutes: 120,
        points: 0,
        level: 'old-kingdom',
        profileTasks: DEFAULT_PROFILE_TASKS.map((t) => ({ ...t })),
        createdAt: new Date().toISOString(),
      };
    }

    const tasks = db.visitor.profileTasks ?? DEFAULT_PROFILE_TASKS.map((t) => ({ ...t }));
    const task = tasks.find((t) => t.id === taskId);
    if (!task) {
      throw new Error(`Unknown profile task ${taskId}`);
    }

    const prevLevel = computeLevel(deriveBalance(db.events));
    let pointsAwarded = 0;

    if (!task.done) {
      task.done = true;
      pointsAwarded = task.points;
      db.events.push({
        id: `ev-profile-${taskId}`,
        kind: `profile:${taskId}`,
        points: task.points,
        at: new Date().toISOString(),
        label: `Completed profile: ${task.label}`,
      });
    }

    const balance = deriveBalance(db.events);
    const nextLevel = computeLevel(balance);
    db.visitor.profileTasks = tasks;
    db.visitor.points = balance;
    db.visitor.level = nextLevel;
    saveDb(db);

    return {
      task: { ...task },
      pointsAwarded,
      balance,
      leveledUpTo: nextLevel !== prevLevel ? nextLevel : undefined,
    };
  },

  /** Seeded museum galleries */
  async getGalleries(): Promise<Gallery[]> {
    await mockLatency();
    return SEED_GALLERIES;
  },

  /** Seeded gallery + artifacts */
  async getGallery(id: string): Promise<{ gallery: Gallery; artifacts: Artifact[] }> {
    await mockLatency();
    const gallery = SEED_GALLERIES.find((g) => g.id === id) ?? SEED_GALLERIES[0]!;
    const artifacts = SEED_ARTIFACTS.filter((a) => a.galleryId === gallery.id);
    return { gallery, artifacts };
  },

  /** Seeded artifact by id */
  async getArtifact(id: string): Promise<Artifact> {
    await mockLatency();
    const artifact = SEED_ARTIFACTS.find((a) => a.id === id);
    if (!artifact) throw new Error('Artifact not found');
    return artifact;
  },

  /** Seeded museum gates */
  async getGates(): Promise<Gate[]> {
    await mockLatency();
    return SEED_GATES;
  },

  /** Seeded museum facilities */
  async getFacilities(): Promise<Facility[]> {
    await mockLatency();
    return SEED_FACILITIES;
  },

  /** Seeded programmes */
  async getProgrammes(_date?: string): Promise<Programme[]> {
    await mockLatency();
    return SEED_PROGRAMMES;
  },

  /** Crowd snapshot (estimated curve or simulated congestion; /v1 heatmap when USE_MOCK=false) */
  async getCrowdSnapshot(): Promise<CrowdSnapshot> {
    return resolveCrowdSnapshot({
      useMock: USE_MOCK,
      simulateCongestion: devFlags.simulateCongestion,
      simulateLive503: devFlags.simulateLiveCrowd503,
    });
  },

  /** POST /v1/session/:id/route/generate (or local web scenic engine when USE_MOCK=true) */
  async createRoute(payload: {
    visitorId: string;
    timeAvailableMinutes?: number;
    startTimeMinutes?: number;
    excludedArtifactIds?: string[];
  }): Promise<Route> {
    if (!USE_MOCK) {
      return networkJson<Route>(`/v1/session/${payload.visitorId}/route/generate`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    await mockLatency();
    const db = loadDb();
    const visitor =
      db.visitor ??
      ({
        id: payload.visitorId,
        needs: [],
        theme: 'limestone',
        engagement: 'curious',
        interests: ['highlights'],
        timeAvailableMinutes: payload.timeAvailableMinutes ?? 120,
        points: deriveBalance(db.events),
        level: computeLevel(deriveBalance(db.events)),
        profileTasks: DEFAULT_PROFILE_TASKS.map((t) => ({ ...t })),
        createdAt: new Date().toISOString(),
      } satisfies Visitor);

    const crowd = await resolveCrowdSnapshot({
      useMock: true,
      simulateCongestion: devFlags.simulateCongestion,
      simulateLive503: devFlags.simulateLiveCrowd503,
    });

    const { route } = generateScenicRoute({
      visitor,
      crowd,
      startTimeMinutes: payload.startTimeMinutes,
      maxMinutes: payload.timeAvailableMinutes ?? visitor.timeAvailableMinutes,
      pinnedGalleryIds: db.pinnedGalleries,
      excludedArtifactIds: payload.excludedArtifactIds,
      completedArtifactIds: db.checkedInArtifacts,
    });

    db.route = route;
    saveDb(db);
    return route;
  },

  /** POST /v1/session/:id/route/replan */
  async replanRoute(
    routeId: string,
    payload: { situation: string; currentStopId?: string; minutesLeft?: number },
  ): Promise<{ route: Route; reason: string; replan: ReplanSummary }> {
    if (!USE_MOCK) {
      return networkJson(`/v1/session/${routeId}/route/replan`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    await mockLatency();
    const db = loadDb();
    if (!db.visitor) throw new Error('No active visitor');
    const crowd = await resolveCrowdSnapshot({
      useMock: true,
      simulateCongestion: devFlags.simulateCongestion,
      simulateLive503: devFlags.simulateLiveCrowd503,
    });
    const baseRoute =
      db.route ??
      generateScenicRoute({
        visitor: db.visitor,
        crowd,
      }).route;

    const result = replanRouteFromPrompt({
      visitor: db.visitor,
      currentRoute: baseRoute,
      crowd,
      prompt: payload.situation,
      completedArtifactIds: db.checkedInArtifacts,
    });
    db.route = result.route;
    saveDb(db);
    return result;
  },

  /** Persist a stop swap on /route/detail and recalculate graph walk legs */
  async swapRouteStop(stopId: string, replacementArtifactId: string): Promise<Route | null> {
    await mockLatency();
    const db = loadDb();
    if (!db.route || !db.visitor) return db.route;
    const replacement = SEED_ARTIFACTS.find((a) => a.id === replacementArtifactId);
    if (!replacement) return db.route;

    const crowd = await resolveCrowdSnapshot({
      useMock: true,
      simulateCongestion: devFlags.simulateCongestion,
      simulateLive503: devFlags.simulateLiveCrowd503,
    });

    const nextArtifacts = db.route.stops
      .map((s) =>
        s.id === stopId
          ? replacement
          : SEED_ARTIFACTS.find((a) => a.id === s.artifactId),
      )
      .filter((a): a is Artifact => Boolean(a));

    const built = buildStopsFromArtifacts({
      artifacts: nextArtifacts,
      crowd,
      accessibleOnly: Boolean(db.route.accessibleOnly) || isStepFreeVisitor(db.visitor.needs),
      startTimeMinutes: 10 * 60 + 30,
    });

    db.route = {
      ...db.route,
      stops: built.stops,
      walkMinutes: built.walkMinutes,
      lookMinutes: built.lookMinutes,
      totalMinutes: built.totalMinutes,
      walkingMetres: built.walkingMetres,
    };
    saveDb(db);
    return db.route;
  },

  /** Accept a Beat 5 discovery hook and fold target gallery into active route */
  async acceptDiscoveryHook(offer: DiscoveryHookClientOffer): Promise<Route | null> {
    await mockLatency();
    const db = loadDb();
    if (!db.visitor || !db.route) return db.route;
    const crowd = await resolveCrowdSnapshot({
      useMock: true,
      simulateCongestion: devFlags.simulateCongestion,
      simulateLive503: devFlags.simulateLiveCrowd503,
    });
    const updated = integrateDiscoveryHookIntoRoute({
      route: db.route,
      offer,
      visitor: db.visitor,
      crowd,
      checkedInArtifacts: db.checkedInArtifacts,
    });
    if (!db.acceptedHookIds.includes(offer.hookId)) {
      db.acceptedHookIds = [...db.acceptedHookIds, offer.hookId];
    }
    db.route = updated;
    saveDb(db);
    return updated;
  },

  /** Decline a Beat 5 discovery hook without altering the route */
  declineDiscoveryHook(hookId: string): string[] {
    const db = loadDb();
    if (!db.declinedHookIds.includes(hookId)) {
      db.declinedHookIds = [...db.declinedHookIds, hookId];
      saveDb(db);
    }
    return db.declinedHookIds;
  },

  /** Session quests */
  async getQuests(_routeId?: string): Promise<Quest[]> {
    await mockLatency();
    const db = loadDb();
    return db.quests;
  },

  /** POST /v1/session/:id/checkin (local mock ledger by default) */
  async checkIn(payload: {
    questId?: string;
    artifactId?: string;
    method: 'qr' | 'gps' | 'manual';
    code?: string;
    sideAreaId?: string;
  }): Promise<{
    quest?: Quest;
    artifactId: string;
    pointsAwarded: number;
    balance: number;
    firstQuestJustCompleted: boolean;
    leveledUpTo?: VisitorLevel;
  }> {
    if (!USE_MOCK) {
      const db = loadDb();
      if (db.visitor) {
        return networkJson(`/v1/session/${db.visitor.id}/checkin`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
    }
    await mockLatency();
    const db = loadDb();
    const prevLevel = computeLevel(deriveBalance(db.events));

    let resolvedArtifactId = payload.artifactId;
    if (!resolvedArtifactId && payload.code) {
      const cleaned = payload.code.trim();
      resolvedArtifactId = ARTIFACT_CODES[cleaned];
    }
    let matchedQuest = payload.questId
      ? db.quests.find((q) => q.id === payload.questId)
      : db.quests.find((q) => q.artifactId === resolvedArtifactId);

    if (!resolvedArtifactId && matchedQuest?.artifactId) {
      resolvedArtifactId = matchedQuest.artifactId;
    }
    if (!resolvedArtifactId) {
      throw new Error('Code not recognised. Try 1001 for Ramses II or 1004 for Tutankhamun.');
    }

    const artifact = SEED_ARTIFACTS.find((a) => a.id === resolvedArtifactId);
    let pointsAwarded = 0;
    let firstQuestJustCompleted = false;

    // 1. Check in artifact stop (+100 pts if not already checked in and not quest-only)
    const alreadyChecked = db.checkedInArtifacts.includes(resolvedArtifactId);
    if (!alreadyChecked) {
      db.checkedInArtifacts.push(resolvedArtifactId);
      // If Ramses first quest is completed right here, pay the 500-point first quest reward
      if (matchedQuest && matchedQuest.state !== 'done') {
        matchedQuest.state = 'done';
        pointsAwarded += matchedQuest.points;
        db.events.push({
          id: `ev-quest-${matchedQuest.id}`,
          kind: `quest:${matchedQuest.type}`,
          points: matchedQuest.points,
          at: new Date().toISOString(),
          label: `${matchedQuest.title} (${artifact?.name ?? 'Stop'})`,
        });

        if (matchedQuest.id === 'quest-ramses-entrance') {
          firstQuestJustCompleted = true;
          // Unlock the rest of the quest chain (Section 6)
          db.quests = db.quests.map((q) =>
            q.state === 'locked' ? { ...q, state: 'active' } : q,
          );
        }
      } else {
        pointsAwarded += 100;
        db.events.push({
          id: `ev-stop-${resolvedArtifactId}`,
          kind: 'checkin:stop',
          points: 100,
          at: new Date().toISOString(),
          label: `Checked in at ${artifact?.name ?? resolvedArtifactId}`,
        });
      }
    } else if (matchedQuest && matchedQuest.state !== 'done') {
      matchedQuest.state = 'done';
      pointsAwarded += matchedQuest.points;
      db.events.push({
        id: `ev-quest-${matchedQuest.id}`,
        kind: `quest:${matchedQuest.type}`,
        points: matchedQuest.points,
        at: new Date().toISOString(),
        label: matchedQuest.title,
      });
      if (matchedQuest.id === 'quest-ramses-entrance') {
        firstQuestJustCompleted = true;
        db.quests = db.quests.map((q) =>
          q.state === 'locked' ? { ...q, state: 'active' } : q,
        );
      }
    }

    // 2. Side area fog clear (+300 pts)
    if (payload.sideAreaId && !db.clearedSideAreas.includes(payload.sideAreaId)) {
      db.clearedSideAreas.push(payload.sideAreaId);
      pointsAwarded += 300;
      db.events.push({
        id: `ev-fog-${payload.sideAreaId}`,
        kind: 'fog:clear',
        points: 300,
        at: new Date().toISOString(),
        label: 'Explored a quiet side alcove',
      });
    }

    // 3. Complete whole route bonus (+600 pts)
    if (db.route && db.route.stops.length > 0) {
      const allDone = db.route.stops.every((s) => db.checkedInArtifacts.includes(s.artifactId));
      const alreadyAwarded = db.events.some((e) => e.kind === 'route:complete');
      if (allDone && !alreadyAwarded) {
        pointsAwarded += 600;
        db.route.completedAt = new Date().toISOString();
        db.events.push({
          id: 'ev-route-complete',
          kind: 'route:complete',
          points: 600,
          at: new Date().toISOString(),
          label: 'Completed your entire scenic route',
        });
      }
    }

    const balance = deriveBalance(db.events);
    const nextLevel = computeLevel(balance);
    if (db.visitor) {
      db.visitor.points = balance;
      db.visitor.level = nextLevel;
    }
    saveDb(db);

    return {
      quest: matchedQuest ? { ...matchedQuest } : undefined,
      artifactId: resolvedArtifactId,
      pointsAwarded,
      balance,
      firstQuestJustCompleted,
      leveledUpTo: nextLevel !== prevLevel ? nextLevel : undefined,
    };
  },

  /** Append points event to deterministic local ledger */
  async appendPointsEvent(payload: {
    id?: string;
    kind: string;
    points: number;
    label: string;
  }): Promise<{ balance: number; awarded: number; leveledUpTo?: VisitorLevel }> {
    await mockLatency();
    const db = loadDb();
    const prevLevel = computeLevel(deriveBalance(db.events));
    const eventId = payload.id ?? `ev-${payload.kind}-${Date.now()}`;
    let awarded = 0;

    if (!db.events.some((e) => e.id === eventId)) {
      db.events.push({
        id: eventId,
        kind: payload.kind,
        points: payload.points,
        at: new Date().toISOString(),
        label: payload.label,
      });
      awarded = payload.points;
    }

    const balance = deriveBalance(db.events);
    const nextLevel = computeLevel(balance);
    if (db.visitor) {
      db.visitor.points = balance;
      db.visitor.level = nextLevel;
    }
    saveDb(db);
    return {
      balance,
      awarded,
      leveledUpTo: nextLevel !== prevLevel ? nextLevel : undefined,
    };
  },

  /** Local points ledger */
  async getPointsEvents(_visitorId: string): Promise<PointsEvent[]> {
    await mockLatency();
    const db = loadDb();
    return [...db.events].reverse();
  },

  /** Local vouchers */
  async getVouchers(_visitorId: string): Promise<Voucher[]> {
    await mockLatency();
    const db = loadDb();
    return db.vouchers;
  },

  /** POST /v1/session/:id/redeem (local ledger by default) */
  async createVoucher(tierId: string): Promise<Voucher> {
    if (!USE_MOCK) {
      const db = loadDb();
      if (db.visitor) {
        return networkJson<Voucher>(`/v1/session/${db.visitor.id}/redeem`, {
          method: 'POST',
          body: JSON.stringify({ tierId }),
        });
      }
    }
    await mockLatency();
    const db = loadDb();
    const tier = VOUCHER_TIERS.find((t) => t.id === tierId);
    if (!tier) throw new Error('Voucher tier not found');

    const existing = db.vouchers.find((v) => v.id === tier.id);
    if (existing) return existing;

    const balance = deriveBalance(db.events);
    if (balance < tier.threshold) {
      throw new Error(`You need ${tier.threshold.toLocaleString()} points to unlock this voucher.`);
    }

    const validUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const voucher: Voucher = {
      id: tier.id,
      title: tier.title,
      percent: tier.percent,
      code: `${tier.prefix}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      validUntil,
      redeemedAt: new Date().toISOString(),
    };
    db.vouchers.push(voucher);
    saveDb(db);
    return voucher;
  },

  /** POST /v1/session/:id/feedback — Awards 300 points + creates post-visit souvenir voucher */
  async submitFeedback(payload: {
    rating: number;
    wouldRecommend: 'yes' | 'maybe' | 'no';
    wishToAdd: string;
    comment?: string;
  }): Promise<{ pointsAwarded: number; balance: number; voucher: Voucher }> {
    if (!USE_MOCK) {
      const db = loadDb();
      if (db.visitor) {
        return networkJson(`/v1/session/${db.visitor.id}/feedback`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
    }
    await mockLatency();
    const db = loadDb();
    let pointsAwarded = 0;

    if (!db.feedbackSubmitted) {
      db.feedbackSubmitted = true;
      pointsAwarded = 300;
      db.events.push({
        id: 'ev-feedback-submit',
        kind: 'feedback:submit',
        points: 300,
        at: new Date().toISOString(),
        label: 'Shared post-visit feedback',
      });
    }

    const balance = deriveBalance(db.events);
    if (db.visitor) {
      db.visitor.points = balance;
      db.visitor.level = computeLevel(balance);
    }

    // Ensure post-visit thank-you voucher exists
    let voucher = db.vouchers.find((v) => v.id === 'voucher-postvisit-shop');
    if (!voucher) {
      const percent = balance >= 20000 ? 10 : 5;
      voucher = {
        id: 'voucher-postvisit-shop',
        title: `${percent}% off the GEM Souvenir Shop`,
        percent,
        code: `GEM-THANK-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        redeemedAt: new Date().toISOString(),
      };
      db.vouchers.push(voucher);
    }

    saveDb(db);
    return { pointsAwarded, balance, voucher };
  },

  /** GET /v1/session/:id/wrapped */
  async getWrapped(visitorId: string): Promise<Wrapped> {
    if (!USE_MOCK) {
      return networkJson<Wrapped>(
        `/v1/session/${encodeURIComponent(visitorId)}/wrapped`,
      );
    }
    await mockLatency();
    const db = loadDb();

    // Award 150 points once for opening GEM Wrapped (Section 7.1)
    if (!db.events.some((e) => e.id === 'ev-wrapped-open')) {
      db.events.push({
        id: 'ev-wrapped-open',
        kind: 'wrapped:open',
        points: 150,
        at: new Date().toISOString(),
        label: 'Opened GEM Wrapped',
      });
      const bal = deriveBalance(db.events);
      if (db.visitor) {
        db.visitor.points = bal;
        db.visitor.level = computeLevel(bal);
      }
      saveDb(db);
    }

    const artifactsSeen = db.checkedInArtifacts.length;
    const galleriesCleared = new Set(
      db.checkedInArtifacts
        .map((id) => SEED_ARTIFACTS.find((a) => a.id === id)?.galleryId)
        .filter(Boolean),
    ).size;
    const distanceMetres = db.route?.walkingMetres ?? 0;
    const pointsEarned = deriveBalance(db.events);
    const mostVisitedArtifact =
      SEED_ARTIFACTS.find((a) => a.id === db.checkedInArtifacts[0]) ??
      SEED_ARTIFACTS.find((a) => a.id === db.route?.stops[0]?.artifactId) ??
      SEED_ARTIFACTS[0]!;
    const pharaohMatch = db.visitor?.pharaohMatch ?? PHARAOH_MATCHES.hatshepsut!;
    const plannedStops = db.route?.stops.length ?? 0;
    const compareToAverage =
      db.acceptedHookIds.length > 0
        ? `You followed ${db.acceptedHookIds.length} discovery detour${db.acceptedHookIds.length > 1 ? 's' : ''} off the main loop.`
        : `Your plan covered ${plannedStops} stops with ${db.route?.walkMinutes ?? 0} min walking and ${db.route?.lookMinutes ?? 0} min looking.`;

    return {
      visitorId,
      artifactsSeen,
      galleriesCleared,
      distanceMetres,
      pointsEarned,
      mostVisitedArtifact,
      pharaohMatch,
      compareToAverage,
      slides: [
        {
          id: 'slide-artifacts',
          headline: 'Objects you checked into',
          value: String(artifactsSeen),
          subline:
            artifactsSeen > 0
              ? `Out of ${plannedStops} stops in your plan.`
              : 'Check in at any stop on your plan to record it here.',
          imageUrl: '/images/ramses-ii.jpg',
        },
        {
          id: 'slide-galleries',
          headline: 'Galleries visited',
          value: `${galleriesCleared} of ${SEED_GALLERIES.length}`,
          subline: 'Across Ground Floor, Level 1, and Level 2.',
          imageUrl: '/images/grand-staircase.jpg',
        },
        {
          id: 'slide-distance',
          headline: 'Planned scenic walk',
          value: `${(distanceMetres / 1000).toFixed(2)} km`,
          subline: 'Computed from the GEM gallery graph, chosen for discovery.',
          imageUrl: '/images/pyramids-vista.jpg',
        },
        {
          id: 'slide-favorite',
          headline: 'Opening highlight',
          value: mostVisitedArtifact.name,
          subline: mostVisitedArtifact.era,
          imageUrl: mostVisitedArtifact.photoUrl,
        },
        {
          id: 'slide-points',
          headline: 'Discovery points earned',
          value: pointsEarned.toLocaleString(),
          subline: `Reached ${getLevelMeta(computeLevel(pointsEarned)).label} standing.`,
        },
        {
          id: 'slide-pharaoh',
          headline: 'Your pharaoh match',
          value: pharaohMatch.name,
          subline: pharaohMatch.blurb,
          imageUrl: pharaohMatch.portraitUrl,
        },
        {
          id: 'slide-compare',
          headline: 'Your route summary',
          value: `${db.route?.totalMinutes ?? 0} min`,
          subline: compareToAverage,
        },
      ],
    };
  },
};
