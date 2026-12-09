'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BackBar,
  Button,
  LevelUpCard,
  SectionHeading,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { PHARAOH_MATCHES, PHARAOH_QUIZ_QUESTIONS } from '@/data/seed';
import { STRINGS } from '@/lib/strings';
import type { PharaohMatch } from '@/lib/types';

/**
 * Deferred Profile 3/4: "Which pharaoh are you?" — 3 illustrated questions, 4 options each,
 * zero typing, ends in portrait + 2-line taste blurb stored for Wrapped (+1,500 pts).
 */
export default function ProfileQuizPage() {
  const router = useRouter();
  const {
    visitor,
    updateProfile,
    completeProfileTask,
    effectiveHomeMode,
    levelUpBanner,
    dismissLevelUp,
  } = useJourney();

  const [stepIndex, setStepIndex] = useState(0);
  const [picks, setPicks] = useState<string[]>([]);
  const [result, setResult] = useState<PharaohMatch | null>(
    visitor?.pharaohMatch ?? null,
  );
  const [awarded, setAwarded] = useState<number | null>(null);

  const homeHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';
  const currentQ = PHARAOH_QUIZ_QUESTIONS[stepIndex]!;

  async function pickOption(matchId: string) {
    const nextPicks = [...picks, matchId];
    if (stepIndex + 1 < PHARAOH_QUIZ_QUESTIONS.length) {
      setPicks(nextPicks);
      setStepIndex(stepIndex + 1);
      return;
    }

    // Tally highest-frequency match
    const counts: Record<string, number> = {};
    for (const m of nextPicks) counts[m] = (counts[m] ?? 0) + 1;
    const winnerKey =
      Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'hatshepsut';
    const match = PHARAOH_MATCHES[winnerKey] ?? PHARAOH_MATCHES.hatshepsut!;

    await updateProfile({ pharaohMatch: match });
    const res = await completeProfileTask('pharaoh-quiz');
    setResult(match);
    setAwarded(res?.pointsAwarded ?? 0);
  }

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-6">
      <BackBar
        href={homeHref}
        label="Back to visit"
        right={
          <span className="text-label font-semibold text-gold-ink">
            +1,500 pts
          </span>
        }
      />

      <LevelUpCard level={levelUpBanner} onDismiss={dismissLevelUp} />

      {result && awarded !== null ? (
        <div className="space-y-6 animate-sheet-in">
          <SectionHeading
            eyebrow="Your pharaoh match"
            title={result.name}
            as="h1"
          />

          <div className="rounded-card bg-surface border border-gold overflow-hidden">
            <div className="aspect-square w-full bg-surface-alt overflow-hidden">
              <img
                src={result.portraitUrl}
                alt={result.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-2">
              <p className="text-label uppercase tracking-[0.08em] text-gold-ink font-medium">
                {awarded > 0
                  ? `+${awarded.toLocaleString()} points earned · Saved for GEM Wrapped`
                  : 'Saved for your GEM Wrapped'}
              </p>
              <p className="text-body text-ink">{result.blurb}</p>
            </div>
          </div>

          <div className="space-y-2">
            <Button
              variant="primary"
              fullWidth
              onClick={() => router.push('/profile/avatar')}
            >
              Finish last step: Museum avatar (+1,500)
            </Button>
            <Button
              variant="tertiary"
              fullWidth
              onClick={() => router.push(homeHref)}
            >
              Return to visit
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-2">
            <SectionHeading
              eyebrow={`Question ${stepIndex + 1} of 3`}
              title={STRINGS.profile.quizTitle}
              as="h1"
            />
            <p className="text-body text-ink pt-1 font-medium">
              {currentQ.question}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {currentQ.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => pickOption(opt.match)}
                className="text-left rounded-card bg-surface border border-hairline overflow-hidden hover:border-gold transition-colors duration-quiet cursor-pointer flex flex-col"
              >
                <div className="aspect-[16/10] w-full bg-surface-alt overflow-hidden">
                  <img
                    src={opt.image}
                    alt={opt.label}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-3 space-y-0.5">
                  <p className="font-display text-body text-ink leading-snug">
                    {opt.label}
                  </p>
                  <p className="text-[12px] text-ink-muted leading-snug">
                    {opt.caption}
                  </p>
                </div>
              </button>
            ))}
          </div>

          <Button
            variant="tertiary"
            fullWidth
            onClick={() => router.push('/profile/avatar')}
          >
            Skip quiz for now
          </Button>
        </div>
      )}
    </div>
  );
}
