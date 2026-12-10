'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Check, Clock, Users, Wheelchair } from '@phosphor-icons/react';
import { OnboardingProgress } from '@/components/OnboardingProgress';
import { Button } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import type { GroupType, VisitorNeed } from '@/lib/types';

const TIME_OPTIONS = [
  { minutes: 60, label: '1 hr' },
  { minutes: 90, label: '1.5 hrs' },
  { minutes: 120, label: '2 hrs' },
  { minutes: 180, label: '3+ hrs' },
];

const GROUP_OPTIONS: Array<{ id: GroupType; label: string }> = [
  { id: 'solo', label: 'Solo' },
  { id: 'couple', label: 'Friends / Couple' },
  { id: 'family', label: 'Family & Kids' },
  { id: 'group', label: 'Group' },
];

const COMFORT_OPTIONS: Array<{ id: VisitorNeed; label: string; effect: string }> = [
  {
    id: 'stepFree',
    label: 'Step-free',
    effect: 'Uses lift legs only (2 min/floor) and marks step-free legs on your plan.',
  },
  {
    id: 'lowSensory',
    label: 'Quiet halls',
    effect: 'Prefers quieter galleries and avoids peak crowd corridors where possible.',
  },
  {
    id: 'avoidStairs',
    label: 'Rest often',
    effect: 'Calls out bench seating along your route and minimizes floor changes.',
  },
];

/**
 * Onboarding 1 of 3 — Time available, who is visiting, first-time vs returning,
 * and accessibility/comfort needs (Beat 7).
 */
export default function OnboardingVisitStepPage() {
  const router = useRouter();
  const { onboardingDraft, updateOnboardingDraft } = useJourney();

  function toggleNeed(need: VisitorNeed) {
    const has = onboardingDraft.needs.includes(need);
    updateOnboardingDraft({
      needs: has
        ? onboardingDraft.needs.filter((n) => n !== need)
        : [...onboardingDraft.needs, need],
    });
  }

  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-6 gap-6">
      <div className="space-y-6">
        <OnboardingProgress step={1} backHref="/" />

        <div className="space-y-1">
          <h1 className="font-display text-display text-ink">
            About your visit
          </h1>
          <p className="text-body text-ink-muted">
            Your route is planned around your time, pace, and accessibility needs.
          </p>
        </div>

        {/* 1. Time Available */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-label font-semibold text-ink">
            <Clock size={15} weight="regular" aria-hidden="true" />
            <span>Time available</span>
          </div>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Time available">
            {TIME_OPTIONS.map((opt) => {
              const selected = onboardingDraft.timeAvailableMinutes === opt.minutes;
              return (
                <button
                  key={opt.minutes}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => updateOnboardingDraft({ timeAvailableMinutes: opt.minutes })}
                  className={`min-h-[44px] rounded-control border text-label font-medium tabular-nums cursor-pointer transition-colors duration-quiet ${
                    selected
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline hover:bg-surface-alt'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Visiting With + First-Time / Returning */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-label font-semibold text-ink">
              <Users size={15} weight="regular" aria-hidden="true" />
              <span>Visiting with</span>
            </div>
            <div className="inline-flex rounded-pill bg-surface border border-hairline p-0.5 text-label">
              <button
                type="button"
                aria-pressed={!onboardingDraft.isReturning}
                onClick={() => updateOnboardingDraft({ isReturning: false })}
                className={`min-h-[36px] px-3 rounded-pill font-medium cursor-pointer ${
                  !onboardingDraft.isReturning
                    ? 'bg-accent text-accent-ink'
                    : 'text-ink-muted'
                }`}
              >
                First visit
              </button>
              <button
                type="button"
                aria-pressed={onboardingDraft.isReturning}
                onClick={() => updateOnboardingDraft({ isReturning: true })}
                className={`min-h-[36px] px-3 rounded-pill font-medium cursor-pointer ${
                  onboardingDraft.isReturning
                    ? 'bg-accent text-accent-ink'
                    : 'text-ink-muted'
                }`}
              >
                Returning
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Group type">
            {GROUP_OPTIONS.map((opt) => {
              const selected = onboardingDraft.groupType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => updateOnboardingDraft({ groupType: opt.id })}
                  className={`min-h-[44px] px-3 rounded-control border text-label font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors duration-quiet ${
                    selected
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline hover:bg-surface-alt'
                  }`}
                >
                  <span>{opt.label}</span>
                  {selected && <Check size={14} weight="bold" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Accessibility & Comfort (Beat 7) */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-label font-semibold text-ink">
            <Wheelchair size={15} weight="regular" aria-hidden="true" />
            <span>Accessibility &amp; comfort</span>
          </div>
          <div className="space-y-2">
            {COMFORT_OPTIONS.map((opt) => {
              const selected = onboardingDraft.needs.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleNeed(opt.id)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-control border text-left flex items-start justify-between gap-3 cursor-pointer transition-colors duration-quiet ${
                    selected
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline hover:bg-surface-alt'
                  }`}
                >
                  <div className="space-y-0.5">
                    <p className="text-label font-semibold">{opt.label}</p>
                    <p
                      className={`text-label ${
                        selected ? 'text-accent-ink opacity-90' : 'text-ink-muted'
                      }`}
                    >
                      {opt.effect}
                    </p>
                  </div>
                  {selected && (
                    <Check size={16} weight="bold" className="shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <Button fullWidth onClick={() => router.push('/onboarding/engagement')}>
        Continue
      </Button>
    </div>
  );
}
