import type { VisitorSession } from '@gem/shared';

/** A family-with-kids session used by the route and replan tests. */
export function makeSession(overrides: Partial<VisitorSession> = {}): VisitorSession {
  return {
    session_id: 'gem_test_session',
    visit_date: '2026-12-10',
    name: 'Test Family',
    theme: 'living_egypt',
    interests: ['living_egypt', 'holograms'],
    special_needs: [],
    group_type: 'family_kids',
    time_budget_min: 180,
    pharaoh_match: 'ramses_ii',
    avatar_config: { base_character: 'explorer', headwear: 'nemes', badge_color: '#C88A2E' },
    language: 'en',
    onboarding_completed: true,
    saved_programme_ids: [],
    unlocked_fog_gallery_ids: [],
    ramses_quest_completed: false,
    completed_artifact_ids: [],
    current_location: { x: 110, y: 500 },
    current_gallery_id: 'grand-hall',
    location_expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    gallery_dwell_seconds: { 'grand-hall': 30 },
    artifact_dwell_seconds: {},
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}
