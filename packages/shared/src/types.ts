// ============================================================================
// Shared Domain Types & API Contracts — Your GEM, Your Way (Hack Team 298)
// ============================================================================

export type Language = 'en' | 'ar';

export interface LocalizedText {
  en: string;
  ar: string;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface GeoCoords {
  lat: number;
  lng: number;
}

// ----------------------------------------------------------------------------
// M1: Pre-Visit, 3D Walkthrough, Gates & Programmes
// ----------------------------------------------------------------------------

export type TransportMode = 'taxi' | 'uber' | 'private_car' | 'school_bus';

export interface PanoramaNode {
  id: string;
  gallery_id: string;
  title: LocalizedText;
  description: LocalizedText;
  image_url: string;
  fallback_image_url: string;
  initial_yaw: number;
  hotspots: Array<{
    target_node_id: string;
    label: LocalizedText;
    yaw: number;
    pitch: number;
  }>;
}

export interface GateInfo {
  id: string;
  name: LocalizedText;
  role: 'pedestrian_entry' | 'dropoff' | 'parking_entry' | 'bus_zone' | 'exit';
  supported_modes: TransportMode[];
  coords: GeoCoords;
  indoor_coords: Point2D;
  google_maps_url: string;
  instructions: LocalizedText;
}

export interface ParkingFeeRule {
  id: string;
  vehicle_type: 'passenger_car' | 'tour_bus' | 'school_bus' | 'accessible_permit';
  label: LocalizedText;
  zone_name: LocalizedText;
  operating_hours: string;
  fee_egp: number;
  notes: LocalizedText;
}

export interface ProgrammeEvent {
  id: string;
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
  date: string; // YYYY-MM-DD
  start_time: string; // HH:mm
  end_time: string; // HH:mm
  location: LocalizedText;
  gallery_id: string;
  tags: string[];
  family_friendly: boolean;
}

export interface PrevisitBundleResponse {
  ticket_ref?: string;
  ticket_date: string;
  transport_mode: TransportMode;
  recommended_arrival: {
    dropoff_or_parking_gate: GateInfo;
    entry_gate: GateInfo;
    exit_gate: GateInfo;
  };
  all_gates: GateInfo[];
  parking_fees: ParkingFeeRule[];
  panoramas: PanoramaNode[];
  galleries: GalleryNode[];
  programmes: ProgrammeEvent[];
}

// ----------------------------------------------------------------------------
// M2: Onboarding, Group Profiles, Pharaoh Quiz & Avatar
// ----------------------------------------------------------------------------

export type JourneyTheme = 'royal_icons' | 'hidden_mysteries' | 'living_egypt';

export type SpecialNeed =
  | 'wheelchair_ramps'
  | 'low_sensory'
  | 'slower_pace'
  | 'frequent_seating';

export type GroupType =
  | 'solo'
  | 'family_kids'
  | 'school'
  | 'orphanage'
  | 'club'
  | 'sports_team'
  | 'company';

export type PharaohArchetypeId = 'ramses_ii' | 'hatshepsut' | 'tutankhamun' | 'akhenaten';

export interface PharaohArchetype {
  id: PharaohArchetypeId;
  name: LocalizedText;
  title: LocalizedText;
  description: LocalizedText;
  route_bias_tags: string[];
  badge_color: string;
}

export interface AvatarConfig {
  base_character: 'explorer' | 'scribe' | 'archaeologist' | 'guardian';
  headwear: 'none' | 'nemes' | 'lotus_crown' | 'sun_hat';
  badge_color: string;
}

export interface PharaohQuizAnswer {
  question_id: string;
  option_id: string;
}

export interface VisitorSession {
  session_id: string;
  ticket_ref?: string;
  visit_date: string;
  name: string;
  age?: number;
  theme: JourneyTheme;
  interests: string[];
  special_needs: SpecialNeed[];
  group_type: GroupType;
  group_rally_point_id?: string;
  time_budget_min: number;
  pharaoh_match: PharaohArchetypeId;
  avatar_config: AvatarConfig;
  language: Language;
  onboarding_completed: boolean;
  saved_programme_ids: string[];
  unlocked_fog_gallery_ids: string[];
  ramses_quest_completed: boolean;
  completed_artifact_ids: string[];
  current_location: Point2D;
  current_gallery_id: string;
  location_expires_at: string; // ISO timestamp (24h TTL per NFR-07)
  gallery_dwell_seconds: Record<string, number>;
  artifact_dwell_seconds: Record<string, number>;
  audio_preferences?: AudioPreferences;
  played_audio_track_ids?: string[];
  created_at: string;
  updated_at: string;
}

export interface CreateSessionRequest {
  ticket_ref?: string;
  visit_date?: string;
  language?: Language;
}

export interface UpdateOnboardingRequest {
  name?: string;
  age?: number;
  theme?: JourneyTheme;
  interests?: string[];
  special_needs?: SpecialNeed[];
  group_type?: GroupType;
  time_budget_min?: number;
  quiz_answers?: PharaohQuizAnswer[];
  avatar_config?: Partial<AvatarConfig>;
  language?: Language;
  skip_to_defaults?: boolean;
}

export interface GroupMemberVote {
  member_label?: string;
  theme?: JourneyTheme;
  interests?: string[];
  special_needs?: SpecialNeed[];
  time_budget_min?: number;
  quiz_answers?: PharaohQuizAnswer[];
}

export interface GroupVotesRequest {
  votes: GroupMemberVote[];
}

export interface GroupVoteSummary {
  total_votes: number;
  consensus_theme: JourneyTheme;
  top_interests: string[];
  unioned_special_needs: SpecialNeed[];
  consensus_pharaoh_match: PharaohArchetypeId;
}

export interface GroupVotesResponse {
  session: VisitorSession;
  pharaoh_archetype: PharaohArchetype;
  vote_summary: GroupVoteSummary;
  route: ScenicRoute;
}

export interface DemoPreset {
  id: string;
  label: LocalizedText;
  description: LocalizedText;
  onboarding_payload: UpdateOnboardingRequest;
}

export interface DemoPresetsResponse {
  presets: DemoPreset[];
}

// ----------------------------------------------------------------------------
// M3: Indoor Graph, Crowd Camera Heatmaps & Scenic Route Engine
// ----------------------------------------------------------------------------

export interface GalleryEdge {
  to_gallery_id: string;
  distance_m: number;
  walk_minutes: number;
  scenic_weight: number; // 0.0 - 1.0 (higher = better architectural sightlines)
  step_free: boolean; // false if stairs only
  has_seating: boolean;
}

export interface GalleryNode {
  gallery_id: string;
  floor: number;
  name_en: string;
  name_ar: string;
  theme_tags: string[];
  curatorial_summary: LocalizedText;
  estimated_duration_min: number;
  center: Point2D;
  polygon: Point2D[];
  base_crowd_density: number; // 0.0 - 1.0
  crowd_density: number; // demo heatmap density 0.0 - 1.0
  is_foggy_default: boolean;
  is_hidden_gem_zone: boolean;
  accessibility_notes: LocalizedText;
  edges: GalleryEdge[];
}

export interface Artifact {
  id: string;
  name_en: string;
  name_ar: string;
  gallery_id: string;
  coords: Point2D;
  is_must_see: boolean;
  is_hidden_gem: boolean;
  is_visual_hologram: boolean;
  is_ramses_opening_quest?: boolean;
  points: number;
  qr_code: string;
  story_snippet: LocalizedText;
  quiz_prompt?: {
    question: LocalizedText;
    options: Array<{ id: string; label: LocalizedText }>;
    correct_option_id: string;
    bonus_points: number;
  };
}

/** The vertical move between two floors, charged to the stop it arrives at. */
export interface FloorTransfer {
  type: 'lift' | 'stairs';
  from_floor: number;
  to_floor: number;
  floors: number;
  minutes: number;
}

export interface RouteStop {
  order: number;
  gallery_id: string;
  gallery_name: LocalizedText;
  featured_artifact_ids: string[];
  estimated_duration_min: number;
  /** Walking minutes, including any floor transfer. */
  walk_from_prev_min: number;
  walk_distance_m?: number;
  transition_path?: string[];
  /** Set when reaching this stop changes floor. */
  floor_transfer?: FloorTransfer;
  slotted_programme_ids?: string[];
  scenic_score: number;
  crowd_level: 'low' | 'moderate' | 'high';
  crowd_density: number;
  step_free_verified: boolean;
  /** Holds a must-see artifact, so the crowd heatmap never removes or defers it. */
  must_see?: boolean;
  /** The artifacts in this gallery that cannot be skipped. */
  must_see_artifact_ids?: string[];
  deferred_due_to_crowd?: boolean;
  rationale: LocalizedText;
  status: 'pending' | 'active' | 'completed' | 'skipped';
}

export interface ScenicRoute {
  route_id: string;
  session_id: string;
  generated_at: string;
  total_estimated_min: number;
  /** Sum of every walk leg, floor transfers included. */
  total_walk_min?: number;
  total_walk_distance_m?: number;
  accessible_only: boolean;
  stops: RouteStop[];
  crowd_reroute_applied: boolean;
  crowd_alert_message?: LocalizedText;
  group_rally_point_id?: string;
  closing_time_capped?: boolean;
  preserved_completed_count?: number;
}

export interface RouteDiff {
  reordered_galleries: string[];
  deferred_galleries: string[];
  promoted_galleries: string[];
  added_galleries: string[];
  removed_galleries: string[];
  toast_message?: LocalizedText;
}

export type CrowdHeatmapPresetId =
  | 'normal_morning'
  | 'tutankhamun_spike'
  | 'afternoon_school_rush';

export interface CrowdHeatmapHotspot {
  id: string;
  gallery_id: string;
  x: number;
  y: number;
  radius: number;
  intensity: number; // 0.0 - 1.0
}

export interface CrowdHeatmapPreset {
  preset_id: CrowdHeatmapPresetId;
  label: LocalizedText;
  description: LocalizedText;
  galleries: Record<string, { density: number; level: 'low' | 'moderate' | 'high' }>;
  hotspots: CrowdHeatmapHotspot[];
}

export interface CrowdHeatmapSnapshot {
  preset_id: CrowdHeatmapPresetId;
  label: LocalizedText;
  camera_source: 'hardcoded_gem_heatmap' | 'live_gem_cctv_heatmap';
  updated_at: string;
  galleries: Record<string, { density: number; level: 'low' | 'moderate' | 'high' }>;
  hotspots: CrowdHeatmapHotspot[];
}

export interface CrowdReading {
  gallery_id: string;
  density: number; // 0.0 - 1.0
  level: 'low' | 'moderate' | 'high';
  camera_source: 'hardcoded_gem_heatmap' | 'live_gem_cctv_heatmap';
  updated_at: string;
}

export interface RouteReplanRequest {
  time_budget_min?: number;
  prefer_rest_breaks?: boolean;
  boost_kids_holograms?: boolean;
  strict_avoid_crowds?: boolean;
  force_step_free?: boolean;
  boost_hidden_gems?: boolean;
  current_time_hhmm?: string; // Optional HH:mm override for closing-time guardrail testing
  /** Galleries to leave out of the new plan (e.g. closed, or the visitor's own veto). */
  exclude_gallery_ids?: string[];
  /** Galleries the visitor has already finished; they stay in the route as completed. */
  completed_gallery_ids?: string[];
  /** Minutes the visit is running late; taken off the remaining budget. */
  minutes_behind?: number;
  /** Where the visitor is standing now. Defaults to the session's current gallery. */
  current_gallery_id?: string;
}

export type RouteChangeKind = 'added' | 'dropped' | 'moved';

/** One difference between the plan the visitor was following and the new one. */
export interface RouteReplanChange {
  gallery_id: string;
  gallery_name: LocalizedText;
  change: RouteChangeKind;
  reason: LocalizedText;
}

export interface RouteReplanResult {
  /** The gallery the new plan starts from. */
  from_gallery_id: string;
  minutes_behind: number;
  requested_budget_min: number;
  /** Budget after subtracting minutes_behind and the closing-time cap. */
  effective_budget_min: number;
  closing_time_capped: boolean;
  preserved_completed_count: number;
  changes: RouteReplanChange[];
  summary: LocalizedText;
}

export type RouteReplanResponse = ScenicRoute & {
  route_diff: RouteDiff;
  replan: RouteReplanResult;
};

// ----------------------------------------------------------------------------
// M4 & M5: Location, Fog-of-War, Quests & Persistent Utility Dock
// ----------------------------------------------------------------------------

export type AmenityCategory =
  | 'toilet_m'
  | 'toilet_f'
  | 'toilet_acc'
  | 'seating'
  | 'meeting_point'
  | 'emergency_exit'
  | 'clinic'
  | 'security'
  | 'restaurant'
  | 'gate';

export interface Amenity {
  id: string;
  category: AmenityCategory;
  name: LocalizedText;
  gallery_id: string;
  floor: number;
  coords: Point2D;
  step_free: boolean;
  notes?: LocalizedText;
}

export interface LocationUpdateRequest {
  coords: Point2D;
  source: 'indoor_ble_wifi' | 'simulated_walk' | 'qr_fallback' | 'gps';
  geo?: GeoCoords;
  accuracy_m?: number;
  dwell_seconds_delta?: number;
}

export interface GpsArtifactAnchor {
  slot: 1 | 2;
  artifact_id: string;
  lat: number;
  lng: number;
  radius_m: number;
  updated_at: string;
}

export interface GpsAnchorsResponse {
  anchors: GpsArtifactAnchor[];
  updated_at: string;
}

export interface UpdateGpsAnchorsRequest {
  anchors: Array<{
    slot: 1 | 2;
    artifact_id: string;
    lat: number;
    lng: number;
    radius_m: number;
  }>;
}

export interface SideQuestPrompt {
  quest_id: string;
  gallery_id: string;
  artifact_id: string;
  title: LocalizedText;
  prompt: LocalizedText;
  points: number;
  has_quiz: boolean;
  is_hidden_gem: boolean;
}

export interface CompletedDiscoveryHookSummary {
  offer_id: string;
  target_gallery_id: string;
  target_gallery_name: LocalizedText;
  arrival_reveal: LocalizedText;
  bonus_points_awarded: number;
  already_claimed: boolean;
}

export interface LocationUpdateResponse {
  current_gallery_id: string;
  newly_unlocked_fog_galleries: string[];
  unlocked_side_quests?: SideQuestPrompt[];
  points_awarded: number;
  total_points: number;
  nearby_artifacts: Artifact[];
  crowd_warning?: {
    gallery_id: string;
    density: number;
    message: LocalizedText;
  };
  crowd_redistribution_hook?: DiscoveryHookOffer;
  completed_discovery_hook?: CompletedDiscoveryHookSummary;
  recommended_audio_track?: AudioTrackRecommendation;
}

export type CheckinType = 'qr_scan' | 'photo_quest' | 'quiz' | 'fog_clear';

export interface CheckinRequest {
  type: CheckinType;
  artifact_id?: string;
  gallery_id?: string;
  qr_code?: string;
  quiz_option_id?: string;
  idempotency_key?: string;
}

export interface CheckinResponse {
  accepted: boolean;
  already_claimed: boolean;
  quiz_correct?: boolean;
  points_awarded: number;
  total_points: number;
  unlocked_main_route?: boolean;
  completed_route_gallery_id?: string;
  next_active_gallery_id?: string;
  next_discovery_hook?: DiscoveryHookOffer;
  completed_discovery_hook?: CompletedDiscoveryHookSummary;
  message: LocalizedText;
}

export interface FloorTransitionStep {
  from_floor: number;
  to_floor: number;
  via_gallery_id: string;
  instruction: LocalizedText;
}

export interface NearestAmenityResponse {
  amenity: Amenity;
  distance_m: number;
  estimated_walk_min: number;
  step_free_verified: boolean;
  gallery_path: string[];
  waypoints: Point2D[];
  floor_transitions?: FloorTransitionStep[];
  directions?: LocalizedText[];
}

export interface AmenityBadgeSummary {
  amenity_id: string;
  name: LocalizedText;
  distance_m: number;
  estimated_walk_min: number;
  floor: number;
  requires_floor_change: boolean;
  step_free_verified: boolean;
}

export interface AllNearestAmenitiesResponse {
  from_gallery_id: string;
  step_free_only: boolean;
  categories: Record<AmenityCategory, AmenityBadgeSummary | null>;
}

// ----------------------------------------------------------------------------
// M6: Points Ledger, Offers, Vouchers, GEM Wrapped & Feedback
// ----------------------------------------------------------------------------

export interface VisitEvent {
  event_id: string;
  idempotency_key: string;
  session_id: string;
  type: 'checkin' | 'photo_quest' | 'quiz' | 'fog_clear' | 'discovery_hook' | 'redeem';
  target_id: string;
  points_delta: number;
  timestamp: string;
}

export interface RewardOffer {
  id: string;
  vendor_type: 'restaurant' | 'cafe' | 'souvenir_shop';
  title: LocalizedText;
  description: LocalizedText;
  points_cost: number;
  discount_pct: number;
}

export interface Voucher {
  voucher_code: string;
  offer_id: string;
  title: LocalizedText;
  discount_pct: number;
  issued_at: string;
  redeemed: boolean;
  redeemed_at?: string;
  auto_converted_post_visit?: boolean;
}

export interface WalletResponse {
  session_id: string;
  total_earned_points: number;
  available_points: number;
  ledger: VisitEvent[];
  offers: RewardOffer[];
  vouchers: Voucher[];
  post_visit_projected_discount_pct: number;
}

export interface RedeemRequest {
  offer_id: string;
  idempotency_key?: string;
}

export interface MarkVoucherUsedResponse {
  ok: true;
  voucher: Voucher;
}

export interface SeedWrappedSessionRequest {
  language?: Language;
  mode?: 'short' | 'full';
  name?: string;
}

export interface SeedWrappedSessionResponse {
  session_id: string;
  session: VisitorSession;
  wrapped: GemWrappedResponse;
}

export interface GemWrappedResponse {
  session_id: string;
  visitor_name: string;
  visit_date: string;
  pharaoh_match: PharaohArchetype;
  avatar_config: AvatarConfig;
  stats: {
    galleries_visited_count: number;
    total_galleries_count: number;
    fog_cleared_pct: number;
    total_points_earned: number;
    quests_completed_count: number;
    hidden_gems_discovered: number;
  };
  top_artifact: {
    id: string;
    name: LocalizedText;
    dwell_seconds: number;
  } | null;
  post_visit_voucher: Voucher | null;
  story_cards: Array<{
    card_id: string;
    headline: LocalizedText;
    metric_value: string;
    subtext: LocalizedText;
    accent_color: string;
  }>;
  share_caption: LocalizedText;
}

export interface FeedbackRequest {
  mood_rating: 1 | 2 | 3 | 4 | 5;
  quick_tag?: 'loved_quests' | 'helpful_rerouting' | 'great_for_kids' | 'accessible_easy' | 'too_crowded';
  comment?: string;
}

export interface FeedbackResponse {
  saved: boolean;
  wrapped_unlocked: boolean;
  bonus_points_awarded: number;
  total_points: number;
}

// ----------------------------------------------------------------------------
// M7: Personalized Discovery Hooks & Curiosity-Driven Crowd Redistribution
// ----------------------------------------------------------------------------

export type DiscoveryHookTrigger =
  | 'gallery_completed'
  | 'crowd_redistribution'
  | 'manual';

export type DiscoveryHookStatus =
  | 'offered'
  | 'accepted'
  | 'declined'
  | 'completed'
  | 'expired';

export interface DiscoveryHookDefinition {
  hook_id: string;
  /** Gallery the visitor just finished, or '*' for general / crowd-relief hooks. */
  source_gallery_id: string;
  /** Destination gallery or cave this curiosity hook encourages the visitor to discover. */
  target_gallery_id: string;
  /** Optional specific artifact in the target gallery to spotlight upon arrival. */
  target_artifact_id?: string;
  /** Interest / theme / Pharaoh tags used to personalize this question angle. */
  interest_tags: string[];
  /** Authentic historical thread connecting the source and target galleries. */
  historical_connection: LocalizedText;
  /** Spoiler-free curiosity question shown to the visitor. */
  question: LocalizedText;
  /** Short enticing teaser that does not reveal the answer. */
  teaser_hint: LocalizedText;
  /** Historical payoff revealed only after the visitor reaches or completes the target. */
  arrival_reveal: LocalizedText;
  /** Whether this hook can be used for curiosity-driven crowd redistribution. */
  crowd_relief_eligible: boolean;
}

export interface DiscoveryHookOffer {
  offer_id: string;
  hook_id: string;
  trigger: DiscoveryHookTrigger;
  source_gallery_id: string;
  target_gallery_id: string;
  target_gallery_name: LocalizedText;
  target_artifact_id?: string;
  /** Set when triggered because an upcoming gallery is marked busy on the heatmap. */
  crowded_upcoming_gallery_id?: string;
  matched_interest_tags: string[];
  historical_connection: LocalizedText;
  question: LocalizedText;
  teaser_hint: LocalizedText;
  /** Populated only once status === 'completed' so the answer is never spoiled early. */
  arrival_reveal?: LocalizedText;
  estimated_walk_min: number;
  estimated_duration_min: number;
  step_free_verified: boolean;
  crowd_level: 'low' | 'moderate' | 'high';
  /** Total bonus points awarded upon verified completion of the target gallery. */
  bonus_points: number;
  is_overlooked_gem: boolean;
  status: DiscoveryHookStatus;
  offered_at: string;
  responded_at?: string;
  completed_at?: string;
  points_awarded?: number;
}

export interface DiscoveryHookNextResponse {
  hook: DiscoveryHookOffer | null;
  reason?: string;
}

export interface DiscoveryHookListResponse {
  session_id: string;
  offers: DiscoveryHookOffer[];
  active_accepted: DiscoveryHookOffer | null;
}

export interface DiscoveryHookAcceptRequest {
  current_time_hhmm?: string;
}

export interface DiscoveryHookAcceptResponse {
  offer: DiscoveryHookOffer;
  route: ScenicRoute;
  route_diff: RouteDiff;
}

export interface DiscoveryHookDeclineResponse {
  offer: DiscoveryHookOffer;
  route: ScenicRoute | null;
}

// ----------------------------------------------------------------------------
// M7: Personalized Museum Audio Guide ("Smart Headset Mode")
// ----------------------------------------------------------------------------

export type AudioAgeTier = 'kids' | 'teens' | 'adults' | 'seniors';

export type AudioInterestLens =
  | 'royal_power'
  | 'architecture'
  | 'mysteries'
  | 'daily_life'
  | 'craftsmanship'
  | 'general';

export type AudioTrackTargetType = 'gallery' | 'artifact';

export type AudioSegmentKind = 'intro' | 'core_story' | 'interest_hook' | 'closing_prompt';

export interface AudioVoiceProfile {
  language: Language;
  voice_lang_tag: string; // e.g. 'en-US' | 'ar-EG'
  rate: number; // 0.75 - 1.3
  pitch: number; // 0.85 - 1.15
  ambient_bed: 'none' | 'subtle_hall' | 'story_adventure';
  tone_label: LocalizedText;
}

export interface AudioPreferences {
  enabled: boolean;
  auto_play_on_enter: boolean;
  speech_rate: number; // 0.85 | 1.0 | 1.2
  captions_enabled: boolean;
  ambient_sound: boolean;
  age_tier_override?: AudioAgeTier;
  interest_lens_override?: AudioInterestLens;
}

export interface UpdateAudioPreferencesRequest {
  enabled?: boolean;
  auto_play_on_enter?: boolean;
  speech_rate?: number;
  captions_enabled?: boolean;
  ambient_sound?: boolean;
  age_tier_override?: AudioAgeTier | null;
  interest_lens_override?: AudioInterestLens | null;
}

export interface AudioPersona {
  age_tier: AudioAgeTier;
  age_tier_label: LocalizedText;
  interest_lens: AudioInterestLens;
  interest_lens_label: LocalizedText;
  low_sensory_adapted: boolean;
  slower_pace_adapted: boolean;
  voice_profile: AudioVoiceProfile;
}

export interface AudioScriptSegment {
  id: string;
  kind: AudioSegmentKind;
  text: string;
  est_seconds: number;
}

export interface PersonalizedAudioTrack {
  track_id: string;
  target_type: AudioTrackTargetType;
  target_id: string;
  gallery_id: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  persona: AudioPersona;
  language: Language;
  duration_est_sec: number;
  script_text: string;
  segments: AudioScriptSegment[];
  provider: 'browser_speech' | 'cloud_tts';
  audio_url?: string;
  already_played: boolean;
  generated_at: string;
}

export interface AudioTrackRecommendation {
  track_id: string;
  target_type: AudioTrackTargetType;
  target_id: string;
  title: LocalizedText;
  duration_est_sec: number;
  auto_trigger_eligible: boolean;
  reason: LocalizedText;
}

export interface AudioQueueItem {
  target_type: AudioTrackTargetType;
  target_id: string;
  gallery_id: string;
  title: LocalizedText;
  duration_est_sec: number;
  already_played: boolean;
  is_current_gallery: boolean;
}

export interface AudioGuideQueueResponse {
  session_id: string;
  persona: AudioPersona;
  preferences: AudioPreferences;
  current_gallery_id: string;
  played_count: number;
  queue: AudioQueueItem[];
}

export interface AudioProgressRequest {
  track_id: string;
  target_type: AudioTrackTargetType;
  target_id: string;
  status: 'started' | 'completed';
  listened_seconds?: number;
}

export interface AudioProgressResponse {
  recorded: boolean;
  played_audio_track_ids: string[];
  points_awarded: number;
  total_points: number;
}

export interface AudioScriptSeedEntry {
  target_type: AudioTrackTargetType;
  target_id: string;
  age_variants: Record<
    AudioAgeTier,
    {
      intro: LocalizedText;
      core_story: LocalizedText;
      closing_prompt: LocalizedText;
    }
  >;
  interest_hooks: Partial<Record<AudioInterestLens, LocalizedText>>;
}
