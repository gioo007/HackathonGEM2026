'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, Compass, MapPin } from '@phosphor-icons/react';
import { OnboardingProgress } from '@/components/OnboardingProgress';
import { Button, ErrorBanner } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { STRINGS } from '@/lib/strings';

/**
 * Onboarding 3 of 3 — Hard cap screen (Section 5.2.1).
 * No name, age, needs, interests, quiz, or avatar asked here.
 * One primary button "Start my visit", and one quiet hook line underneath.
 */
export default function OnboardingStartPage() {
  const router = useRouter();
  const { theme, themeConfig, engagement, engagementConfig, initVisitorAndRoute } =
    useJourney();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStart() {
    setSubmitting(true);
    setError(null);
    try {
      await initVisitorAndRoute(theme, engagement);
      router.push('/route');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach the server. Your default route is ready locally.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-5 gap-6">
      <div className="space-y-6">
        <OnboardingProgress step={3} />

        <div className="space-y-2">
          <h1 className="font-display text-display text-ink gem-double-rule">
            {STRINGS.onboarding.startTitle}
          </h1>
          <p className="text-body text-ink-muted pt-2 max-w-[65ch]">
            {STRINGS.onboarding.startDefaultsSummary}
          </p>
        </div>

        {/* Clean architectural summary of defaults */}
        <div className="rounded-card bg-surface border border-hairline p-4 space-y-3">
          <div className="flex items-center gap-3">
            <Clock size={20} weight="regular" className="text-ink shrink-0" aria-hidden="true" />
            <div>
              <p className="text-body text-ink font-medium">2 hours</p>
              <p className="text-label text-ink-muted">Paced for scenic viewing, not rushing</p>
            </div>
          </div>
          <div className="border-t border-hairline" />
          <div className="flex items-center gap-3">
            <MapPin size={20} weight="regular" className="text-ink shrink-0" aria-hidden="true" />
            <div>
              <p className="text-body text-ink font-medium">Starting at the Grand Hall</p>
              <p className="text-label text-ink-muted">First stop: Ramses II at the entrance</p>
            </div>
          </div>
          <div className="border-t border-hairline" />
          <div className="flex items-center gap-3">
            <Compass size={20} weight="regular" className="text-ink shrink-0" aria-hidden="true" />
            <div>
              <p className="text-body text-ink font-medium">
                {themeConfig.name} · {engagementConfig.name}
              </p>
              <p className="text-label text-ink-muted">
                {engagementConfig.oneLine}
              </p>
            </div>
          </div>
        </div>

        <ErrorBanner
          message={error}
          actionLabel="Continue with saved route"
          onAction={() => router.push('/route')}
        />
      </div>

      <div className="space-y-3 pt-2">
        <Button fullWidth onClick={handleStart} disabled={submitting}>
          {submitting ? 'Building your route...' : STRINGS.onboarding.startPrimaryCta}
        </Button>
        <p className="text-label text-ink-muted text-left">
          {STRINGS.onboarding.startHookLine}
        </p>
      </div>
    </div>
  );
}
