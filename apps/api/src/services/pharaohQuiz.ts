import {
  SEED_GROUP_PRESETS,
  SEED_PHARAOH_QUIZ,
  type GroupType,
  type PharaohArchetypeId,
  type PharaohQuizAnswer,
} from '@gem/shared';

/**
 * OWNER: Backend Dev A (V2 Onboarding & Group Personalization)
 * Computes the visitor's Pharaoh Archetype from 3-question quiz answers.
 */
export function computePharaohMatch(answers?: PharaohQuizAnswer[]): PharaohArchetypeId {
  if (!answers || answers.length === 0) {
    return 'ramses_ii';
  }

  const scores: Record<PharaohArchetypeId, number> = {
    ramses_ii: 0,
    hatshepsut: 0,
    tutankhamun: 0,
    akhenaten: 0,
  };

  for (const answer of answers) {
    const question = SEED_PHARAOH_QUIZ.find((q) => q.id === answer.question_id);
    const option = question?.options.find((o) => o.id === answer.option_id);
    if (!option) continue;

    for (const [archetype, pts] of Object.entries(option.scores)) {
      if (archetype in scores && typeof pts === 'number') {
        scores[archetype as PharaohArchetypeId] += pts;
      }
    }
  }

  let best: PharaohArchetypeId = 'ramses_ii';
  let bestScore = -1;
  for (const [id, score] of Object.entries(scores) as Array<[PharaohArchetypeId, number]>) {
    if (score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

/**
 * Applies collective/group preference rules (FR-11):
 * - Families with kids / Schools / Orphanages auto-enable interactive hologram tags.
 * - Organized groups receive a shared assembly rally point.
 * TODO (Dev A): Expand collective multi-member vote blending if a group submits multiple preferences.
 */
export function applyGroupProfileRules(
  groupType: GroupType,
  currentInterests: string[],
): {
  interests: string[];
  rallyPointId?: string;
} {
  const preset = SEED_GROUP_PRESETS[groupType];
  const nextInterests = new Set(currentInterests);

  if (preset.auto_enable_holograms) {
    nextInterests.add('holograms');
    nextInterests.add('family');
  }

  const rallyPointId = preset.assign_rally_point ? 'am-meeting-1' : undefined;

  return {
    interests: Array.from(nextInterests),
    rallyPointId,
  };
}
