'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Check } from '@phosphor-icons/react';
import { OnboardingProgress } from '@/components/OnboardingProgress';
import { Button } from '@/components/ui/Primitives';
import { ENGAGEMENT_LIST } from '@/config/engagement';
import { useEngagement } from '@/context/JourneyContext';
import { STRINGS } from '@/lib/strings';

/**
 * Onboarding 2 of 3 — Engagement level (Section 4.2 & 5.2.1)
 */
export default function OnboardingEngagementPage() {
  const router = useRouter();
  const { engagement, setEngagement } = useEngagement();

  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-4 gap-3">
      <div className="space-y-4">
        <OnboardingProgress step={2} />

        <div className="space-y-1">
          <h1 className="font-display text-title text-ink gem-double-rule">
            {STRINGS.onboarding.engagementTitle}
          </h1>
          <p className="text-label text-ink-muted pt-0.5">
            {STRINGS.onboarding.engagementHint}
          </p>
        </div>

        <div
          className="space-y-2.5"
          role="radiogroup"
          aria-label="Choose how much the app talks to you"
        >
          {ENGAGEMENT_LIST.map((item) => {
            const selected = engagement === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setEngagement(item.id)}
                className={`w-full text-left rounded-card p-3.5 border transition-colors duration-quiet cursor-pointer space-y-1.5 ${
                  selected
                    ? 'bg-surface border-gold shadow-soft'
                    : 'bg-surface/70 border-hairline hover:bg-surface'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-subhead text-ink leading-tight">
                    {item.name}
                  </span>
                  {selected && (
                    <span className="w-6 h-6 rounded-full bg-gold/20 border border-gold flex items-center justify-center shrink-0">
                      <Check size={14} weight="bold" className="text-gold-ink" aria-hidden="true" />
                    </span>
                  )}
                </div>
                <p className="text-body text-ink leading-snug">{item.oneLine}</p>
                <p className="text-label text-ink-muted border-l-2 border-gold pl-3 py-0.5 leading-snug">
                  &ldquo;{item.sampleLine}&rdquo;
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-1">
        <Button
          fullWidth
          onClick={() => router.push('/onboarding/start')}
        >
          {STRINGS.common.continue}
        </Button>
      </div>
    </div>
  );
}
