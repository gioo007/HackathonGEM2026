import type {
  AmenityCategory,
  AskAiRequest,
  AskAiResponse,
  CheckinRequest,
  CheckinResponse,
  CreateSessionRequest,
  GemWrappedResponse,
  LocationUpdateRequest,
  LocationUpdateResponse,
  NearestAmenityResponse,
  PrevisitBundleResponse,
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

  askAi: (sessionId: string, payload: AskAiRequest) =>
    requestJson<AskAiResponse>(`/v1/session/${sessionId}/ask-ai`, {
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

  getWallet: (sessionId: string) => requestJson<WalletResponse>(`/v1/session/${sessionId}/wallet`),

  getWrapped: (sessionId: string) =>
    requestJson<GemWrappedResponse>(`/v1/session/${sessionId}/wrapped`),
};
