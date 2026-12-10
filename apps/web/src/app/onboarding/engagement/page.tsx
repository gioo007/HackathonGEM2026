'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Check } from '@phosphor-icons/react';
import { OnboardingProgress } from '@/components/OnboardingProgress';
import { Button } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { INTEREST_OPTIONS } from '@/data/seed';

/**
 * Onboarding 2 of 3 — Interests selector (tap-only 2-column grid, zero clutter).
 */
export default function OnboardingInterestsStepPage() {
  const router = useRouter();
  const { onboardingDraft, updateOnboardingDraft } = useJourney();
  const selected = onboardingDraft.interests;

  function toggleInterest(id: string) {
    const exists = selected.includes(id);
    if (exists && selected.length === 1) return;
    updateOnboardingDraft({
      interests: exists ? selected.filter((x) => x !== id) : [...selected, id],
    });
  }

  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-4 gap-5">
      <div className="space-y-5">
        <OnboardingProgress step={2} backHref="/onboarding/theme" />

        <div>
          <h1 className="font-display text-[1.6rem] leading-tight text-ink">
            What interests you?
          </h1>
          <p className="text-[13px] text-ink-muted mt-1">
            Pick one or more — we’ll prioritize these galleries.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Museum interests">
          {INTEREST_OPTIONS.map((opt) => {
            const active = selected.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleInterest(opt.id)}
                className={`min-h-[54px] px-3.5 py-2.5 rounded-control border text-left text-[13px] font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors duration-quiet ${
                  active
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-surface text-ink border-hairline hover:bg-surface-alt'
                }`}
              >
                <span className="leading-snug">{opt.label}</span>
                {active && <Check size={15} weight="bold" className="shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      <Button fullWidth onClick={() => router.push('/onboarding/start')}>
        Continue
      </Button>
    </div>
  );
}
