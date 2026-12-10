import type { ThemeId } from '@/lib/types';

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  description: string;
  feelsLike: string;
  swatches: [string, string, string];
  previewBg: string;
  previewInk: string;
  ornament: 'minimal' | 'low' | 'tactile';
  useFiberTexture: boolean;
  useHieroglyphBand: boolean;
  displayWeightClass: string;
}

export const THEMES: Record<ThemeId, ThemeConfig> = {
  limestone: {
    id: 'limestone',
    name: 'Limestone',
    description: 'Light, airy, quiet. Bone and sand with thin lapis lines.',
    feelsLike: 'A quiet gallery in daylight',
    swatches: ['#F4EDDD', '#E2D2B4', '#1C3C6E'],
    previewBg: '#F4EDDD',
    previewInk: '#1C3C6E',
    ornament: 'minimal',
    useFiberTexture: false,
    useHieroglyphBand: false,
    displayWeightClass: 'font-normal',
  },
  lapis: {
    id: 'lapis',
    name: 'Lapis',
    description: 'Deep blue and gold. Rich and dramatic.',
    feelsLike: 'The museum at night',
    swatches: ['#16171B', '#1D273B', '#C09A3E'],
    previewBg: '#16171B',
    previewInk: '#F4EDDD',
    ornament: 'low',
    useFiberTexture: false,
    useHieroglyphBand: false,
    displayWeightClass: 'font-normal',
  },
  papyrus: {
    id: 'papyrus',
    name: 'Papyrus',
    description: 'Warm beige and cream with rich brown ink, gold lines, and purple highlights.',
    feelsLike: 'Your custom GEM palette',
    swatches: ['#E9D8B4', '#DAB567', '#7B2FF7'],
    previewBg: '#E9D8B4',
    previewInk: '#5D4B31',
    ornament: 'tactile',
    useFiberTexture: false,
    useHieroglyphBand: true,
    displayWeightClass: 'font-normal',
  },
};

export const THEME_LIST: ThemeConfig[] = [
  THEMES.limestone,
  THEMES.lapis,
  THEMES.papyrus,
];
