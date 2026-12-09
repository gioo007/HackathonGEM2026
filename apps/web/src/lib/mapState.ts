import type { Floor } from '@/lib/types';

export interface MapViewportState {
  floor: Floor;
  zoom: number;
  pan: { x: number; y: number };
}

const MAP_STATE_KEY = 'gem_map_viewport_v1';

const DEFAULT_VIEWPORT: MapViewportState = {
  floor: 0,
  zoom: 1,
  pan: { x: 0, y: 0 },
};

export function loadMapViewportState(): MapViewportState {
  if (typeof window === 'undefined') return DEFAULT_VIEWPORT;
  try {
    const raw = window.sessionStorage.getItem(MAP_STATE_KEY);
    if (!raw) return DEFAULT_VIEWPORT;
    const parsed = JSON.parse(raw) as Partial<MapViewportState>;
    const floor = parsed.floor === 0 || parsed.floor === 1 || parsed.floor === 2 ? parsed.floor : 0;
    const zoom = typeof parsed.zoom === 'number' && Number.isFinite(parsed.zoom) ? parsed.zoom : 1;
    const pan =
      parsed.pan &&
      typeof parsed.pan.x === 'number' &&
      typeof parsed.pan.y === 'number'
        ? { x: parsed.pan.x, y: parsed.pan.y }
        : { x: 0, y: 0 };
    return { floor, zoom, pan };
  } catch {
    return DEFAULT_VIEWPORT;
  }
}

export function saveMapViewportState(state: MapViewportState): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(MAP_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
