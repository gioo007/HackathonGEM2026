import {
  SEED_GROUP_PRESETS,
  SEED_PHARAOH_QUIZ,
  type GroupMemberVote,
  type GroupType,
  type GroupVoteSummary,
  type JourneyTheme,
  type PharaohArchetypeId,
  type PharaohQuizAnswer,
  type SpecialNeed,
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

/**
 * Blends multi-member preferences for organized groups (schools, orphanages,
 * clubs, sports teams, companies, families):
 * - Plurality consensus theme
 * - Frequency-ranked blended interests + group preset rules
 * - Union of all special needs so accessibility requirements of any member are respected
 * - Conservative minimum time budget if members specify time constraints
 * - Collective Pharaoh match across all submitted quiz answers
 */
export function blendGroupVotes(params: {
  groupType: GroupType;
  fallbackTheme: JourneyTheme;
  existingInterests: string[];
  existingSpecialNeeds: SpecialNeed[];
  votes: GroupMemberVote[];
}): {
  theme: JourneyTheme;
  interests: string[];
  specialNeeds: SpecialNeed[];
  pharaohMatch: PharaohArchetypeId;
  rallyPointId?: string;
  timeBudgetMin?: number;
  summary: GroupVoteSummary;
} {
  const themeCounts = new Map<JourneyTheme, number>();
  const interestCounts = new Map<string, number>();
  const specialNeedsSet = new Set<SpecialNeed>(params.existingSpecialNeeds);
  const allQuizAnswers: PharaohQuizAnswer[] = [];
  const timeBudgets: number[] = [];

  for (const vote of params.votes) {
    if (vote.theme) {
      themeCounts.set(vote.theme, (themeCounts.get(vote.theme) ?? 0) + 1);
    }
    if (vote.interests) {
      for (const rawTag of vote.interests) {
        const tag = rawTag.trim().toLowerCase();
        if (tag) {
          interestCounts.set(tag, (interestCounts.get(tag) ?? 0) + 1);
        }
      }
    }
    if (vote.special_needs) {
      for (const need of vote.special_needs) {
        specialNeedsSet.add(need);
      }
    }
    if (vote.quiz_answers && vote.quiz_answers.length > 0) {
      allQuizAnswers.push(...vote.quiz_answers);
    }
    if (typeof vote.time_budget_min === 'number' && Number.isFinite(vote.time_budget_min)) {
      timeBudgets.push(Math.max(30, Math.min(480, Math.round(vote.time_budget_min))));
    }
  }

  let consensusTheme: JourneyTheme = params.fallbackTheme;
  let bestThemeCount = -1;
  for (const [theme, count] of themeCounts.entries()) {
    if (count > bestThemeCount) {
      bestThemeCount = count;
      consensusTheme = theme;
    }
  }

  const rankedInterests = Array.from(interestCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag]) => tag)
    .slice(0, 6);

  const baseInterests = rankedInterests.length > 0 ? rankedInterests : params.existingInterests;
  const groupAdjusted = applyGroupProfileRules(params.groupType, baseInterests);
  const consensusPharaoh = computePharaohMatch(allQuizAnswers);
  const unionedSpecialNeeds = Array.from(specialNeedsSet);
  const timeBudgetMin = timeBudgets.length > 0 ? Math.min(...timeBudgets) : undefined;

  return {
    theme: consensusTheme,
    interests: groupAdjusted.interests,
    specialNeeds: unionedSpecialNeeds,
    pharaohMatch: consensusPharaoh,
    rallyPointId: groupAdjusted.rallyPointId,
    timeBudgetMin,
    summary: {
      total_votes: params.votes.length,
      consensus_theme: consensusTheme,
      top_interests: groupAdjusted.interests,
      unioned_special_needs: unionedSpecialNeeds,
      consensus_pharaoh_match: consensusPharaoh,
    },
  };
}
