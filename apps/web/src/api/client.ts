import type {
  AllNearestAmenitiesResponse,
  AmenityCategory,
  Artifact,
  CheckinRequest,
  CheckinResponse,
  CreateSessionRequest,
  CrowdHeatmapPresetId,
  CrowdHeatmapSnapshot,
  GalleryNode,
  GemWrappedResponse,
  GpsAnchorsResponse,
  LocationUpdateRequest,
  LocationUpdateResponse,
  NearestAmenityResponse,
  PrevisitBundleResponse,
  RouteDiff,
  RouteReplanResponse,
  RouteReplanRequest,
  ScenicRoute,
  TransportMode,
  UpdateGpsAnchorsRequest,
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
    }>('/v1/demo/heatmap-preset', {
      method: 'POST',
      body: JSON.stringify({ preset_id: presetId, session_id: sessionId }),
    }),

  getArtifacts: () =>
    requestJson<{ artifacts: Artifact[]; galleries: GalleryNode[] }>('/v1/artifacts'),

  getGpsAnchors: () => requestJson<GpsAnchorsResponse>('/v1/gps/anchors'),

  saveGpsAnchors: (payload: UpdateGpsAnchorsRequest) =>
    requestJson<GpsAnchorsResponse>('/v1/gps/anchors', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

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
