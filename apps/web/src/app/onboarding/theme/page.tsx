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

const COMFORT_OPTIONS: Array<{ id: VisitorNeed; label: string }> = [
  { id: 'stepFree', label: 'Step-free' },
  { id: 'lowSensory', label: 'Quiet halls' },
  { id: 'avoidStairs', label: 'Rest often' },
];

/**
 * Onboarding 1 of 3 — Time available, who is visiting, first-time vs returning, and comfort needs.
 * Compact, tap-only, zero clutter — directly feeds the personalized scenic routing engine.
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
    <div className="flex-1 flex flex-col justify-between px-gutter py-4 gap-5">
      <div className="space-y-5">
        <OnboardingProgress step={1} backHref="/" />

        <div>
          <h1 className="font-display text-[1.6rem] leading-tight text-ink">
            About your visit
          </h1>
          <p className="text-[13px] text-ink-muted mt-1">
            So your route fits your time and pace.
          </p>
        </div>

        {/* 1. Time Available */}
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.08em] text-ink-muted font-medium">
            <Clock size={14} weight="regular" aria-hidden="true" />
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
                  className={`min-h-[44px] rounded-control border text-[13px] font-medium cursor-pointer transition-colors duration-quiet ${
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
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.08em] text-ink-muted font-medium">
              <Users size={14} weight="regular" aria-hidden="true" />
              <span>Visiting with</span>
            </div>
            <div className="inline-flex rounded-full bg-surface border border-hairline p-0.5 text-[11px]">
              <button
                type="button"
                aria-pressed={!onboardingDraft.isReturning}
                onClick={() => updateOnboardingDraft({ isReturning: false })}
                className={`px-2.5 py-1 rounded-full font-medium cursor-pointer ${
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
                className={`px-2.5 py-1 rounded-full font-medium cursor-pointer ${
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
                  className={`min-h-[44px] px-3 rounded-control border text-[13px] font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors duration-quiet ${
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

        {/* 3. Optional Comfort & Accessibility */}
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.08em] text-ink-muted font-medium">
            <Wheelchair size={14} weight="regular" aria-hidden="true" />
            <span>Comfort (optional)</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {COMFORT_OPTIONS.map((opt) => {
              const selected = onboardingDraft.needs.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleNeed(opt.id)}
                  className={`min-h-[42px] px-2 rounded-control border text-[12px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer transition-colors duration-quiet ${
                    selected
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline hover:bg-surface-alt'
                  }`}
                >
                  {selected && <Check size={12} weight="bold" aria-hidden="true" />}
                  <span>{opt.label}</span>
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
