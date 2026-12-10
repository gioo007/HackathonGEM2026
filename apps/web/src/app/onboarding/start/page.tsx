'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from '@phosphor-icons/react';
import { OnboardingProgress } from '@/components/OnboardingProgress';
import { Button, ErrorBanner } from '@/components/ui/Primitives';
import { ENGAGEMENT_LIST } from '@/config/engagement';
import { THEME_LIST } from '@/config/themes';
import { useJourney } from '@/context/JourneyContext';
import { requestMotionAndCompassPermission } from '@/lib/sensors';

const SHORT_MODE_DESC: Record<string, string> = {
  quiet: 'Just the route & map.',
  curious: 'Route + short stories at each stop.',
  playful: 'Live map quests, points & hidden caves.',
};

/**
 * Onboarding 3 of 3 — Compact Style Picker (Theme + Guide Mode) + Build My Route.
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
    // Request phone motion & compass permission synchronously on this tap (required by iOS Safari)
    // so live indoor walking is already authorized when the route page and live map open.
    const sensorPermPromise = requestMotionAndCompassPermission().catch(() => undefined);
    setSubmitting(true);
    setError(null);
    try {
      await Promise.all([initVisitorAndRoute(theme, engagement), sensorPermPromise]);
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
    <div className="flex-1 flex flex-col justify-between px-gutter py-4 gap-5">
      <div className="space-y-5">
        <OnboardingProgress step={3} backHref="/onboarding/engagement" />

        <div>
          <h1 className="font-display text-[1.6rem] leading-tight text-ink">
            Pick your style
          </h1>
          <p className="text-[13px] text-ink-muted mt-1">
            Switch look or mode anytime later.
          </p>
        </div>

        {/* Compact Theme Row */}
        <section className="space-y-2">
          <p className="text-[12px] uppercase tracking-[0.08em] text-ink-muted font-medium">
            Look
          </p>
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
                      ? 'bg-surface border-gold shadow-soft'
                      : 'bg-surface/60 border-hairline hover:bg-surface'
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
                  <span className="text-[13px] font-medium text-ink">{item.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Compact Guide Mode Rows */}
        <section className="space-y-2">
          <p className="text-[12px] uppercase tracking-[0.08em] text-ink-muted font-medium">
            Experience
          </p>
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
                  className={`w-full text-left px-3.5 py-3 rounded-control border flex items-center justify-between gap-3 cursor-pointer transition-colors duration-quiet ${
                    selected
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline hover:bg-surface-alt'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold leading-tight">{item.name}</p>
                    <p
                      className={`text-[12px] mt-0.5 ${
                        selected ? 'opacity-85' : 'text-ink-muted'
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
        {submitting ? 'Building your route...' : 'Build my route'}
      </Button>
    </div>
  );
}
