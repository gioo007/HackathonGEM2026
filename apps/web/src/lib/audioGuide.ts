import audioScriptsRaw from '../../../../packages/shared/src/seed/audioScripts.json';
import { SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
import { toSharedGalleryId } from '@/lib/seedGraph';
import type { Visitor } from '@/lib/types';

export type ScriptAgeTier = 'kids' | 'teens' | 'adults' | 'seniors';
export type ScriptInterestLens =
  | 'royal_power'
  | 'architecture'
  | 'mysteries'
  | 'daily_life'
  | 'craftsmanship';

interface RawScriptEntry {
  target_type: 'gallery' | 'artifact';
  target_id: string;
  age_variants: Record<
    ScriptAgeTier,
    {
      intro: { en: string; ar: string };
      core_story: { en: string; ar: string };
      closing_prompt: { en: string; ar: string };
    }
  >;
  interest_hooks: Partial<Record<ScriptInterestLens, { en: string; ar: string }>>;
}

export interface OfflineAudioSegment {
  id: string;
  label: string;
  text: string;
  estSeconds: number;
}

export interface OfflineAudioTrack {
  id: string;
  targetType: 'gallery' | 'artifact';
  targetId: string;
  webStopArtifactId: string;
  title: string;
  covers: string;
  ageTier: ScriptAgeTier;
  interestLens: ScriptInterestLens;
  segments: OfflineAudioSegment[];
  totalSeconds: number;
}

const SCRIPTS = audioScriptsRaw as RawScriptEntry[];

export const SCRIPTED_AUDIO_STOPS: Array<{
  targetType: 'gallery' | 'artifact';
  targetId: string;
  webStopArtifactId: string;
  title: string;
  covers: string;
}> = [
  {
    targetType: 'artifact',
    targetId: 'art-ramses-ii',
    webStopArtifactId: 'art-ramses-ii',
    title: 'Colossal Statue of Ramses II',
    covers: '83-ton Aswan granite colossus, Memphis origins, and royal cartouches.',
  },
  {
    targetType: 'gallery',
    targetId: 'grand-hall',
    webStopArtifactId: 'art-merenptah-column',
    title: 'Grand Hall (Atrium)',
    covers: 'Atrium architecture, daylight alignment, and entrance orientation.',
  },
  {
    targetType: 'gallery',
    targetId: 'grand-staircase',
    webStopArtifactId: 'art-hatshepsut-sphinx',
    title: 'Grand Staircase',
    covers: 'Six-story ascent of 60+ royal statues toward the Giza Pyramids window.',
  },
  {
    targetType: 'gallery',
    targetId: 'khufu-boat-hall',
    webStopArtifactId: 'art-khufu-boat',
    title: 'Khufu Solar Boat Pavilion',
    covers: '43-metre Lebanese cedar vessel built with rope lashings and zero iron nails.',
  },
  {
    targetType: 'artifact',
    targetId: 'art-tut-mask',
    webStopArtifactId: 'art-tut-mask',
    title: 'Golden Funerary Mask of Tutankhamun',
    covers: '11 kg gold alloys, Afghan lapis lazuli inlays, and Spell 151B.',
  },
  {
    targetType: 'gallery',
    targetId: 'tutankhamun-main',
    webStopArtifactId: 'art-tut-throne',
    title: 'Tutankhamun Galleries',
    covers: 'Complete KV62 tomb collection reunited since 1922.',
  },
  {
    targetType: 'gallery',
    targetId: 'four-caves',
    webStopArtifactId: 'art-artisan-ostracon',
    title: 'The Four Caves (Hidden Alcoves)',
    covers: 'Quiet alcoves: starlight ceilings, Deir el-Medina sketches, and calm acoustics.',
  },
];

function resolveAgeTier(visitor: Visitor | null): ScriptAgeTier {
  if (!visitor) return 'adults';
  if (visitor.ageBand === 'u12' || visitor.groupType === 'family') return 'kids';
  if (visitor.ageBand === '12-17') return 'teens';
  if (visitor.ageBand === '65+') return 'seniors';
  return 'adults';
}

function resolveInterestLens(visitor: Visitor | null): ScriptInterestLens {
  const interests = visitor?.interests ?? [];
  if (interests.includes('architecture') || interests.includes('photography')) return 'architecture';
  if (interests.includes('daily-life') || interests.includes('family')) return 'daily_life';
  if (interests.includes('afterlife') || interests.includes('quiet-gems')) return 'mysteries';
  if (interests.includes('royalty') || interests.includes('highlights')) return 'royal_power';
  return 'craftsmanship';
}

function estimateSeconds(text: string): number {
  const words = text.trim().split(/\s+/).length;
  return Math.max(6, Math.round((words / 150) * 60));
}

/**
 * Resolves an offline scripted audio track for the given web artifact stop.
 * Reads directly from packages/shared/src/seed/audioScripts.json (7 scripted stops).
 */
export function resolveAudioTrackForStop(
  artifactId: string,
  visitor: Visitor | null,
  overrideAgeTier?: ScriptAgeTier,
): OfflineAudioTrack | null {
  const artifact = SEED_ARTIFACTS.find((a) => a.id === artifactId);
  const sharedGalleryId = artifact
    ? toSharedGalleryId(artifact.galleryId, artifact.id)
    : undefined;

  // 1. Direct artifact match (art-ramses-ii, art-tut-mask)
  let raw = SCRIPTS.find(
    (s) => s.target_type === 'artifact' && s.target_id === artifactId,
  );
  // 2. Gallery match (grand-hall, grand-staircase, khufu-boat-hall, tutankhamun-main, four-caves)
  if (!raw && sharedGalleryId) {
    raw = SCRIPTS.find(
      (s) => s.target_type === 'gallery' && s.target_id === sharedGalleryId,
    );
  }
  if (!raw) return null;

  const meta = SCRIPTED_AUDIO_STOPS.find(
    (m) => m.targetType === raw!.target_type && m.targetId === raw!.target_id,
  );
  const ageTier = overrideAgeTier ?? resolveAgeTier(visitor);
  const lens = resolveInterestLens(visitor);
  const variant = raw.age_variants[ageTier] ?? raw.age_variants.adults;
  const hookText =
    raw.interest_hooks[lens]?.en ??
    Object.values(raw.interest_hooks)[0]?.en;

  const segments: OfflineAudioSegment[] = [
    {
      id: 'intro',
      label: 'Introduction',
      text: variant.intro.en,
      estSeconds: estimateSeconds(variant.intro.en),
    },
    {
      id: 'core',
      label: 'Story',
      text: variant.core_story.en,
      estSeconds: estimateSeconds(variant.core_story.en),
    },
  ];

  if (hookText) {
    segments.push({
      id: 'lens',
      label: 'For your interests',
      text: hookText,
      estSeconds: estimateSeconds(hookText),
    });
  }

  segments.push({
    id: 'closing',
    label: 'Look closer',
    text: variant.closing_prompt.en,
    estSeconds: estimateSeconds(variant.closing_prompt.en),
  });

  const gallery = artifact
    ? SEED_GALLERIES.find((g) => g.id === artifact.galleryId)
    : undefined;

  return {
    id: `${raw.target_type}:${raw.target_id}:${ageTier}:${lens}`,
    targetType: raw.target_type,
    targetId: raw.target_id,
    webStopArtifactId: meta?.webStopArtifactId ?? artifactId,
    title: meta?.title ?? artifact?.name ?? gallery?.name ?? raw.target_id,
    covers: meta?.covers ?? artifact?.shortNote ?? 'Curated stop narration.',
    ageTier,
    interestLens: lens,
    segments,
    totalSeconds: segments.reduce((sum, s) => sum + s.estSeconds, 0),
  };
}
