'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from '@phosphor-icons/react';
import { useJourney } from '@/context/JourneyContext';

export function OnboardingProgress({
  step,
  total = 4,
  backHref,
}: {
  step: 1 | 2 | 3 | 4;
  total?: number;
  backHref?: string;
}) {
  const router = useRouter();
  const { theme, engagement, initVisitorAndRoute } = useJourney();

  async function handleSkip() {
    await initVisitorAndRoute(theme, engagement);
    router.push('/route');
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {backHref && (
            <button
              type="button"
              onClick={() => router.push(backHref)}
              aria-label="Go back"
              className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-ink cursor-pointer"
            >
              <ArrowLeft size={18} weight="regular" aria-hidden="true" />
            </button>
          )}
          <span className="text-label text-ink-muted font-medium tabular-nums">
            Step {step} of {total}
          </span>
        </div>
        <button
          type="button"
          onClick={handleSkip}
          className="min-h-[44px] px-2 text-label font-medium text-ink-muted hover:text-ink cursor-pointer"
        >
          Skip
        </button>
      </div>
      <div
        className="h-1 w-full rounded-pill bg-surface-alt overflow-hidden"
        role="progressbar"
        aria-valuenow={step}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-label={`Setup step ${step} of ${total}`}
      >
        <div
          className="h-full bg-gold transition-all duration-quiet"
          style={{ width: `${(step / total) * 100}%` }}
        />
      </div>
    </div>
  );
}
