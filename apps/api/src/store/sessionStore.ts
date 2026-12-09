import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  DiscoveryHookOffer,
  FeedbackRequest,
  ScenicRoute,
  VisitEvent,
  VisitorSession,
  Voucher,
} from '@gem/shared';

export interface StoredFeedback extends FeedbackRequest {
  submitted_at: string;
}

export interface SessionRecord {
  session: VisitorSession;
  route: ScenicRoute | null;
  ledger: VisitEvent[];
  vouchers: Voucher[];
  feedback: StoredFeedback | null;
  discovery_hooks: DiscoveryHookOffer[];
}

interface SnapshotPayload {
  version: 1;
  saved_at: string;
  records: SessionRecord[];
}

const LOCATION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours per NFR-07

function resolveDefaultSnapshotPath(): string | null {
  if (process.env.SESSION_SNAPSHOT_PATH !== undefined) {
    const trimmed = process.env.SESSION_SNAPSHOT_PATH.trim();
    return trimmed.length > 0 ? path.resolve(trimmed) : null;
  }
  const isTestRun =
    process.env.NODE_ENV === 'test' ||
    process.argv.some((arg) => arg === '--test' || arg.includes('.test.'));
  if (isTestRun) {
    return null;
  }
  return path.resolve(process.cwd(), 'data', 'sessions.json');
}

/**
 * Shared SessionStore used by both Backend Dev A and Backend Dev B.
 * Keeps anonymous session-scoped state in memory with lightweight JSON-file
 * snapshot persistence so server restarts during demo/dev don't wipe sessions.
 */
export class SessionStore {
  private readonly records = new Map<string, SessionRecord>();
  private readonly snapshotPath: string | null;

  constructor(snapshotPath?: string | null) {
    this.snapshotPath = snapshotPath === undefined ? resolveDefaultSnapshotPath() : snapshotPath;
    this.loadFromDisk();
  }

  create(params: {
    ticket_ref?: string;
    visit_date?: string;
    language?: 'en' | 'ar';
  }): SessionRecord {
    const now = new Date();
    const sessionId = `gem_${crypto.randomBytes(6).toString('hex')}`;
    const visitDate = params.visit_date ?? '2026-12-10';

    const session: VisitorSession = {
      session_id: sessionId,
      ticket_ref: params.ticket_ref,
      visit_date: visitDate,
      name: 'Explorer',
      theme: 'royal_icons',
      interests: ['royal_icons', 'architecture'],
      special_needs: [],
      group_type: 'solo',
      time_budget_min: 120,
      pharaoh_match: 'ramses_ii',
      avatar_config: {
        base_character: 'explorer',
        headwear: 'nemes',
        badge_color: '#C88A2E',
      },
      language: params.language ?? 'en',
      onboarding_completed: false,
      saved_programme_ids: [],
      unlocked_fog_gallery_ids: [],
      ramses_quest_completed: false,
      completed_artifact_ids: [],
      current_location: { x: 110, y: 500 }, // Grand Hall entrance
      current_gallery_id: 'grand-hall',
      location_expires_at: new Date(now.getTime() + LOCATION_TTL_MS).toISOString(),
      gallery_dwell_seconds: { 'grand-hall': 30 },
      artifact_dwell_seconds: {},
      audio_preferences: {
        enabled: true,
        auto_play_on_enter: true,
        speech_rate: 1.0,
        captions_enabled: true,
        ambient_sound: true,
      },
      played_audio_track_ids: [],
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    };

    const record: SessionRecord = {
      session,
      route: null,
      ledger: [],
      vouchers: [],
      feedback: null,
      discovery_hooks: [],
    };

    this.records.set(sessionId, record);
    this.saveToDisk();
    return record;
  }

  get(sessionId: string): SessionRecord | undefined {
    const record = this.records.get(sessionId);
    if (!record) return undefined;
    const purged = this.purgeExpiredRawLocation(record);
    if (purged) {
      this.saveToDisk();
    }
    return record;
  }

  /**
   * NFR-07 Privacy enforcement: purge raw location coordinates after 24h
   * while retaining aggregated counts for GEM Wrapped.
   */
  private purgeExpiredRawLocation(record: SessionRecord): boolean {
    const expiresAt = Date.parse(record.session.location_expires_at);
    if (
      Number.isFinite(expiresAt) &&
      Date.now() > expiresAt &&
      (record.session.current_location.x !== 0 || record.session.current_location.y !== 0)
    ) {
      record.session.current_location = { x: 0, y: 0 };
      return true;
    }
    return false;
  }

  touch(record: SessionRecord): void {
    record.session.updated_at = new Date().toISOString();
    this.saveToDisk();
  }

  listCount(): number {
    return this.records.size;
  }

  getSnapshotPath(): string | null {
    return this.snapshotPath;
  }

  saveToDisk(): void {
    if (!this.snapshotPath) return;
    try {
      const dir = path.dirname(this.snapshotPath);
      fs.mkdirSync(dir, { recursive: true });
      const payload: SnapshotPayload = {
        version: 1,
        saved_at: new Date().toISOString(),
        records: Array.from(this.records.values()),
      };
      const tmpPath = `${this.snapshotPath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.snapshotPath);
    } catch {
      // Non-fatal in hackathon/dev environments (e.g., read-only FS)
    }
  }

  loadFromDisk(): void {
    if (!this.snapshotPath || !fs.existsSync(this.snapshotPath)) return;
    try {
      const raw = fs.readFileSync(this.snapshotPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<SnapshotPayload>;
      if (!Array.isArray(parsed.records)) return;
      this.records.clear();
      for (const rec of parsed.records) {
        if (rec?.session?.session_id) {
          if (!Array.isArray(rec.discovery_hooks)) {
            rec.discovery_hooks = [];
          }
          this.purgeExpiredRawLocation(rec);
          this.records.set(rec.session.session_id, rec);
        }
      }
    } catch {
      // Ignore corrupt snapshot and start cleanly
    }
  }
}

export const sessionStore = new SessionStore();
