'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useJourney } from '@/context/JourneyContext';
import { STRINGS } from '@/lib/strings';

export function OnboardingProgress({
  step,
  total = 3,
}: {
  step: 1 | 2 | 3;
  total?: number;
}) {
  const router = useRouter();
  const { theme, engagement, initVisitorAndRoute } = useJourney();

  async function handleSkip() {
    await initVisitorAndRoute(theme, engagement);
    router.push('/route');
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-label uppercase tracking-[0.12em] text-ink-muted font-medium">
          Step {step} of {total}
        </span>
        <button
          type="button"
          onClick={handleSkip}
          className="min-h-[44px] px-2 text-label font-medium text-ink-muted hover:text-ink underline-offset-4 hover:underline cursor-pointer"
        >
          {STRINGS.common.skip}
        </button>
      </div>
      <div
        className="h-1 w-full rounded-full bg-surface-alt overflow-hidden"
        role="progressbar"
        aria-valuenow={step}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-label={`Onboarding step ${step} of ${total}`}
      >
        <div
          className="h-full bg-gold transition-all duration-quiet"
          style={{ width: `${(step / total) * 100}%` }}
        />
      </div>
    </div>
  );
}
