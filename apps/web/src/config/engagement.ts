import type { Engagement, HomeMode } from '@/lib/types';

export interface EngagementConfig {
  id: Engagement;
  name: string;
  oneLine: string;
  sampleLine: string;
  defaultHomeMode: HomeMode;
  showQuestLayer: boolean;
  reframeQuestsAsNotes: boolean;
  showFog: boolean;
  showPointsHeader: boolean;
  showAvatarHeader: boolean;
  showLongStopNotes: boolean;
  showStopReasons: boolean;
  motionLevel: 'minimal' | 'standard' | 'celebratory';
  copyDensity: 'terse' | 'explanatory' | 'playful';
}

export const ENGAGEMENTS: Record<Engagement, EngagementConfig> = {
  quiet: {
    id: 'quiet',
    name: 'Quiet',
    oneLine: 'Just the route. Tell me where to go.',
    sampleLine: 'Next: Gallery 4, 3 min walk.',
    defaultHomeMode: 'map',
    showQuestLayer: false,
    reframeQuestsAsNotes: false,
    showFog: false,
    showPointsHeader: false,
    showAvatarHeader: false,
    showLongStopNotes: false,
    showStopReasons: false,
    motionLevel: 'minimal',
    copyDensity: 'terse',
  },
  curious: {
    id: 'curious',
    name: 'Curious',
    oneLine: "Show me what I'm looking at, and why.",
    sampleLine: 'Gallery 4 holds the royal statuary. Look for the dyad at the far wall.',
    defaultHomeMode: 'map',
    showQuestLayer: false,
    reframeQuestsAsNotes: true,
    showFog: false,
    showPointsHeader: false,
    showAvatarHeader: false,
    showLongStopNotes: true,
    showStopReasons: true,
    motionLevel: 'standard',
    copyDensity: 'explanatory',
  },
  playful: {
    id: 'playful',
    name: 'Playful',
    oneLine: 'Live map quests, points & hidden caves.',
    sampleLine: 'Walk near Ramses II to pop up your first quest.',
    defaultHomeMode: 'map',
    showQuestLayer: true,
    reframeQuestsAsNotes: false,
    showFog: true,
    showPointsHeader: true,
    showAvatarHeader: true,
    showLongStopNotes: false,
    showStopReasons: true,
    motionLevel: 'celebratory',
    copyDensity: 'playful',
  },
};

export const ENGAGEMENT_LIST: EngagementConfig[] = [
  ENGAGEMENTS.quiet,
  ENGAGEMENTS.curious,
  ENGAGEMENTS.playful,
];
