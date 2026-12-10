'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from '@phosphor-icons/react';
import { useJourney } from '@/context/JourneyContext';
import { requestMotionAndCompassPermission } from '@/lib/sensors';

export function OnboardingProgress({
  step,
  total = 3,
  backHref,
}: {
  step: 1 | 2 | 3;
  total?: number;
  backHref?: string;
}) {
  const router = useRouter();
  const { theme, engagement, initVisitorAndRoute } = useJourney();

  async function handleSkip() {
    const sensorPermPromise = requestMotionAndCompassPermission().catch(() => undefined);
    await Promise.all([initVisitorAndRoute(theme, engagement), sensorPermPromise]);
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
              className="w-8 h-8 rounded-full bg-surface border border-hairline flex items-center justify-center text-ink cursor-pointer"
            >
              <ArrowLeft size={16} weight="regular" aria-hidden="true" />
            </button>
          )}
          <span className="text-[12px] uppercase tracking-[0.12em] text-ink-muted font-medium">
            {step} / {total}
          </span>
        </div>
        <button
          type="button"
          onClick={handleSkip}
          className="min-h-[36px] px-2 text-[13px] font-medium text-ink-muted hover:text-ink cursor-pointer"
        >
          Skip
        </button>
      </div>
      <div
        className="h-1 w-full rounded-full bg-surface-alt overflow-hidden"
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
