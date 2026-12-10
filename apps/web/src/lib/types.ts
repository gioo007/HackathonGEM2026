// Section 10 — Exact backend API contract types

export type ThemeId = 'limestone' | 'lapis' | 'papyrus';
export type Engagement = 'quiet' | 'curious' | 'playful';
export type HomeMode = 'map' | 'quests';
export type GroupType = 'solo' | 'couple' | 'family' | 'group';
export type Floor = 0 | 1 | 2;

export type AgeBand = 'u12' | '12-17' | '18-24' | '25-44' | '45-64' | '65+';
export type VisitorNeed =
  | 'wheelchair'
  | 'stepFree'
  | 'avoidStairs'
  | 'lowSensory'
  | 'hearing'
  | 'vision';

export type VisitorLevel =
  | 'old-kingdom'
  | 'middle-kingdom'
  | 'new-kingdom'
  | 'ptolemaic';

export interface PharaohMatch {
  id: string;
  name: string;
  blurb: string;
  portraitUrl: string;
}

export interface Avatar {
  headdress: string;
  colour: string;
  accessory?: string;
  unlocked: string[];
}

export interface ProfileTask {
  id: 'interests' | 'age-band' | 'needs' | 'pharaoh-quiz' | 'avatar';
  label: string;
  points: number; // 4000, 1000, 2000, 1500, 1500
  done: boolean;
  isFirstSkipped?: boolean; // true on 'interests', drives the offer card ordering
}

export interface Visitor {
  id: string;
  name?: string;
  ageBand?: AgeBand;
  groupType?: GroupType;
  isReturning?: boolean;
  needs: VisitorNeed[];
  theme: ThemeId;
  engagement: Engagement;
  homeMode?: HomeMode; // set only when the visitor overrides the default
  interests: string[];
  timeAvailableMinutes: number;
  pharaohMatch?: PharaohMatch;
  avatar?: Avatar;
  points: number;
  level: VisitorLevel;
  profileTasks?: ProfileTask[];
  createdAt: string;
}

export interface Gallery {
  id: string;
  name: string;
  floor: Floor;
  description: string;
  typicalMinutes: number;
  highlightArtifactIds: string[];
  accessibility: {
    stepFree: boolean;
    seating: boolean;
    quiet: boolean;
    sensoryNote?: string;
  };
  polygon: number[][]; // normalized 0..1 coordinates on the floorplan
}

export interface Artifact {
  id: string;
  name: string;
  galleryId: string;
  era: string;
  photoUrl: string;
  shortNote: string;
  longNote?: string;
  whatToLookFor?: string[];
  mustSee: boolean;
  minutes: number;
}

export interface Gate {
  id: string;
  name: string;
  purpose: string;
  mapsUrl: string;
  point: [number, number];
}

export type FacilityType =
  | 'toilet'
  | 'toilet-accessible'
  | 'seating'
  | 'exit'
  | 'clinic'
  | 'security'
  | 'restaurant'
  | 'shop'
  | 'meeting-point';

export interface Facility {
  id: string;
  type: FacilityType;
  label: string;
  floor: Floor;
  point: [number, number];
  accessible: boolean;
}

export interface Programme {
  id: string;
  title: string;
  start: string;
  durationMinutes: number;
  place: string;
  needsTicket: boolean;
}

export interface Stop {
  id: string;
  order: number;
  artifactId: string;
  galleryId: string;
  startTime: string;
  minutes: number;
  walkingMinutesFromPrevious: number;
  reason: string;
  questId?: string;
  isSideArea: boolean;
  crowdAtArrival?: number;
}

export interface Route {
  id: string;
  visitorId: string;
  stops: Stop[];
  totalMinutes: number;
  walkingMetres: number;
  explainer: string;
  explainerLong?: string;
  crowdStatus: 'live' | 'estimated' | 'unavailable';
  accessibilityNote?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface Quest {
  id: string;
  type: 'checkin' | 'photo' | 'scan' | 'puzzle';
  title: string;
  objective: string;
  hint: string;
  points: number;
  artifactId?: string;
  qrCode?: string;
  puzzle?: {
    question: string;
    options: string[];
    answerIndex: number;
  };
  state: 'locked' | 'active' | 'done';
}

export interface CrowdSnapshot {
  status: 'live' | 'estimated';
  takenAt: string;
  galleries: Record<
    string,
    {
      occupancy: number;
      trend: 'rising' | 'falling' | 'flat';
    }
  >;
}

export interface PointsEvent {
  id: string;
  kind: string;
  points: number;
  at: string;
  label: string;
}

export interface Voucher {
  id: string;
  title: string;
  percent: number;
  code: string;
  validUntil: string;
  redeemedAt?: string;
}

export interface WrappedSlide {
  id: string;
  headline: string;
  value: string;
  subline: string;
  imageUrl?: string;
}

export interface Wrapped {
  visitorId: string;
  artifactsSeen: number;
  galleriesCleared: number;
  distanceMetres: number;
  pointsEarned: number;
  mostVisitedArtifact?: Artifact;
  pharaohMatch?: PharaohMatch;
  compareToAverage?: string;
  slides: WrappedSlide[];
}

export interface CrowdProvider {
  getSnapshot(): Promise<CrowdSnapshot>;
}

export type ArrivalMode = 'taxi' | 'uber' | 'car' | 'bus' | 'metro';
export type TextScale = 'normal' | 'large' | 'xlarge';
