import type {
  AllNearestAmenitiesResponse,
  AmenityCategory,
  CheckinRequest,
  CheckinResponse,
  CreateSessionRequest,
  CrowdHeatmapPresetId,
  CrowdHeatmapSnapshot,
  DiscoveryHookAcceptResponse,
  DiscoveryHookDeclineResponse,
  DiscoveryHookListResponse,
  DiscoveryHookNextResponse,
  DiscoveryHookOffer,
  DiscoveryHookTrigger,
  GemWrappedResponse,
  LocationUpdateRequest,
  LocationUpdateResponse,
  NearestAmenityResponse,
  PrevisitBundleResponse,
  RouteDiff,
  RouteReplanResponse,
  RouteReplanRequest,
  ScenicRoute,
  TransportMode,
  UpdateOnboardingRequest,
  VisitorSession,
  WalletResponse,
} from '@gem/shared';

const API_BASE = '';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }
  return (await res.json()) as T;
}

export const apiClient = {
  health: () => requestJson<{ status: string; active_sessions: number }>('/health'),

  getPrevisitBundle: (date: string, transport: TransportMode) =>
    requestJson<PrevisitBundleResponse>(
      `/v1/previsit/bundle?date=${encodeURIComponent(date)}&transport=${encodeURIComponent(transport)}`,
    ),

  createSession: (payload: CreateSessionRequest) =>
    requestJson<VisitorSession>('/v1/session', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateOnboarding: (sessionId: string, payload: UpdateOnboardingRequest) =>
    requestJson<{ session: VisitorSession; route: ScenicRoute }>(
      `/v1/session/${sessionId}/onboarding`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    ),

  getRoute: (sessionId: string) => requestJson<ScenicRoute>(`/v1/session/${sessionId}/route`),

  replanRoute: (sessionId: string, payload: RouteReplanRequest) =>
    requestJson<RouteReplanResponse>(`/v1/session/${sessionId}/route/replan`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCrowdHeatmap: () => requestJson<CrowdHeatmapSnapshot>('/v1/crowd/heatmap'),

  switchHeatmapPreset: (presetId: CrowdHeatmapPresetId, sessionId?: string) =>
    requestJson<{
      heatmap: CrowdHeatmapSnapshot;
      replanned_route: ScenicRoute | null;
      route_diff: RouteDiff | null;
      redistribution_hook?: DiscoveryHookOffer | null;
    }>('/v1/demo/heatmap-preset', {
      method: 'POST',
      body: JSON.stringify({ preset_id: presetId, session_id: sessionId }),
    }),

  listDiscoveryHooks: (sessionId: string) =>
    requestJson<DiscoveryHookListResponse>(`/v1/session/${sessionId}/discovery-hooks`),

  getNextDiscoveryHook: (
    sessionId: string,
    params?: {
      source_gallery_id?: string;
      trigger?: DiscoveryHookTrigger;
      crowded_gallery_id?: string;
      current_time_hhmm?: string;
      force_fresh?: boolean;
    },
  ) => {
    const query = new URLSearchParams();
    if (params?.source_gallery_id) query.set('source_gallery_id', params.source_gallery_id);
    if (params?.trigger) query.set('trigger', params.trigger);
    if (params?.crowded_gallery_id) query.set('crowded_gallery_id', params.crowded_gallery_id);
    if (params?.current_time_hhmm) query.set('current_time_hhmm', params.current_time_hhmm);
    if (params?.force_fresh) query.set('force_fresh', 'true');
    const qs = query.toString();
    return requestJson<DiscoveryHookNextResponse>(
      `/v1/session/${sessionId}/discovery-hooks/next${qs ? `?${qs}` : ''}`,
    );
  },

  acceptDiscoveryHook: (sessionId: string, offerId: string) =>
    requestJson<DiscoveryHookAcceptResponse>(
      `/v1/session/${sessionId}/discovery-hooks/${offerId}/accept`,
      { method: 'POST', body: JSON.stringify({ current_time_hhmm: '10:30' }) },
    ),

  declineDiscoveryHook: (sessionId: string, offerId: string) =>
    requestJson<DiscoveryHookDeclineResponse>(
      `/v1/session/${sessionId}/discovery-hooks/${offerId}/decline`,
      { method: 'POST' },
    ),

  updateLocation: (sessionId: string, payload: LocationUpdateRequest) =>
    requestJson<LocationUpdateResponse>(`/v1/session/${sessionId}/location`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  checkin: (sessionId: string, payload: CheckinRequest) =>
    requestJson<CheckinResponse>(`/v1/session/${sessionId}/checkin`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  nearestUtility: (sessionId: string, category: AmenityCategory) =>
    requestJson<NearestAmenityResponse>(
      `/v1/session/${sessionId}/utilities/nearest?category=${encodeURIComponent(category)}`,
    ),

  allNearestUtilities: (sessionId: string) =>
    requestJson<AllNearestAmenitiesResponse>(`/v1/session/${sessionId}/utilities/all-nearest`),

  getWallet: (sessionId: string) => requestJson<WalletResponse>(`/v1/session/${sessionId}/wallet`),

  getWrapped: (sessionId: string) =>
    requestJson<GemWrappedResponse>(`/v1/session/${sessionId}/wrapped`),
};
