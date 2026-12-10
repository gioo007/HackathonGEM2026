'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from '@phosphor-icons/react';
import { OnboardingProgress } from '@/components/OnboardingProgress';
import { Button, ErrorBanner } from '@/components/ui/Primitives';
import { ENGAGEMENT_LIST } from '@/config/engagement';
import { THEME_LIST } from '@/config/themes';
import { useJourney } from '@/context/JourneyContext';

const SHORT_MODE_DESC: Record<string, string> = {
  quiet: 'Just the route and map.',
  curious: 'Route plus short stories at each stop.',
  playful: 'Map quests, points, and off-route alcoves.',
};

/**
 * Onboarding 3 of 3 — Theme & Engagement Picker + Build My Route.
 */
export default function OnboardingStyleStepPage() {
  const router = useRouter();
  const {
    theme,
    setTheme,
    engagement,
    setEngagement,
    initVisitorAndRoute,
  } = useJourney();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleBuildRoute() {
    setSubmitting(true);
    setError(null);
    try {
      await initVisitorAndRoute(theme, engagement);
      router.push('/route');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach the server. Your route is ready locally.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-6 gap-6">
      <div className="space-y-6">
        <OnboardingProgress step={3} backHref="/onboarding/engagement" />

        <div className="space-y-1">
          <h1 className="font-display text-display text-ink">
            Pick your style
          </h1>
          <p className="text-body text-ink-muted">
            Switch theme or guide depth anytime later.
          </p>
        </div>

        {/* Theme Row */}
        <section className="space-y-2.5">
          <p className="text-label font-semibold text-ink">Look</p>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Visual theme">
            {THEME_LIST.map((item) => {
              const selected = theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setTheme(item.id)}
                  className={`min-h-[56px] px-2.5 py-2 rounded-control border flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors duration-quiet ${
                    selected
                      ? 'bg-surface border-accent text-ink'
                      : 'bg-surface border-hairline text-ink hover:bg-surface-alt'
                  }`}
                >
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {item.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="w-3 h-3 rounded-full border border-black/20"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <span className="text-label font-medium text-ink">{item.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Guide Mode Rows */}
        <section className="space-y-2.5">
          <p className="text-label font-semibold text-ink">Experience</p>
          <div className="space-y-2" role="radiogroup" aria-label="Guide style">
            {ENGAGEMENT_LIST.map((item) => {
              const selected = engagement === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setEngagement(item.id)}
                  className={`w-full min-h-[44px] text-left px-3.5 py-3 rounded-control border flex items-center justify-between gap-3 cursor-pointer transition-colors duration-quiet ${
                    selected
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline hover:bg-surface-alt'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-body font-semibold leading-tight">{item.name}</p>
                    <p
                      className={`text-label mt-0.5 ${
                        selected ? 'text-accent-ink opacity-90' : 'text-ink-muted'
                      }`}
                    >
                      {SHORT_MODE_DESC[item.id] ?? item.oneLine}
                    </p>
                  </div>
                  {selected && <Check size={16} weight="bold" className="shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </section>

        <ErrorBanner
          message={error}
          actionLabel="Continue with saved route"
          onAction={() => router.push('/route')}
        />
      </div>

      <Button fullWidth onClick={handleBuildRoute} disabled={submitting}>
        {submitting ? 'Building your route…' : 'Build my route'}
      </Button>
    </div>
  );
}
