import manifestData from '../../panoramas.manifest.json';
import type { Floor } from '@/lib/types';

export interface PanoramaNeighbour {
  id: string;
  label: string;
  direction: string;
  yaw: number;
  pitch: number;
}

export interface PanoramaEntry {
  id: string;
  title: string;
  description: string;
  path: string;
  thumbPath: string;
  width: number;
  height: number;
  floor: Floor;
  pin: [number, number] | null;
  neighbours: PanoramaNeighbour[];
  status: 'ok' | 'invalid-ratio';
}

const ALL_PANORAMAS = manifestData as PanoramaEntry[];

export function getAllPanoramas(): PanoramaEntry[] {
  return ALL_PANORAMAS;
}

export function getValidPinnedPanoramas(): PanoramaEntry[] {
  return ALL_PANORAMAS.filter((p) => p.status === 'ok' && p.pin !== null);
}

export function getPanoramasForFloor(floor: Floor): PanoramaEntry[] {
  return getValidPinnedPanoramas().filter((p) => p.floor === floor);
}

export function getPanoramaById(id: string): PanoramaEntry | undefined {
  return ALL_PANORAMAS.find((p) => p.id === id);
}
