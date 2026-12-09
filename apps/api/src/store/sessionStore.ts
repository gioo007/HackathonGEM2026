import crypto from 'node:crypto';
import type {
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
}

const LOCATION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours per NFR-07

/**
 * Shared SessionStore used by both Backend Dev A and Backend Dev B.
 * Keeps anonymous session-scoped state in memory for hackathon speed,
 * with a clean boundary if swapped to SQLite/Redis later.
 */
class InMemorySessionStore {
  private readonly records = new Map<string, SessionRecord>();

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
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    };

    const record: SessionRecord = {
      session,
      route: null,
      ledger: [],
      vouchers: [],
      feedback: null,
    };

    this.records.set(sessionId, record);
    return record;
  }

  get(sessionId: string): SessionRecord | undefined {
    const record = this.records.get(sessionId);
    if (!record) return undefined;
    this.purgeExpiredRawLocation(record);
    return record;
  }

  /**
   * NFR-07 Privacy enforcement: purge raw location coordinates after 24h
   * while retaining aggregated counts for GEM Wrapped.
   */
  private purgeExpiredRawLocation(record: SessionRecord): void {
    const expiresAt = Date.parse(record.session.location_expires_at);
    if (Number.isFinite(expiresAt) && Date.now() > expiresAt) {
      record.session.current_location = { x: 0, y: 0 };
    }
  }

  touch(record: SessionRecord): void {
    record.session.updated_at = new Date().toISOString();
  }

  listCount(): number {
    return this.records.size;
  }
}

export const sessionStore = new InMemorySessionStore();
