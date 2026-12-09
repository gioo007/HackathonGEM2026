'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle, ChatCircleText } from '@phosphor-icons/react';
import { BackBar, Button, ErrorBanner, SectionHeading } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { SEED_ARTIFACTS } from '@/data/seed';
import { STRINGS } from '@/lib/strings';
import type { Route } from '@/lib/types';

/**
 * Ask AI Replan Sheet (/visit/ask) — Section 5.4 #6.
 * Text field + 4 suggestion chips -> returns new route + one-sentence diff reason.
 */
export default function AskAiPage() {
  const router = useRouter();
  const { replanWithPrompt, effectiveHomeMode, errorMessage, clearError } =
    useJourney();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ route: Route; reason: string } | null>(null);

  const homeHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';

  async function runReplan(promptText: string) {
    if (!promptText.trim()) return;
    setLoading(true);
    setInput(promptText);
    const res = await replanWithPrompt(promptText);
    setLoading(false);
    if (res) setResult(res);
  }

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-6">
      <BackBar href={homeHref} label="Back to visit" />

      <div className="space-y-2">
        <SectionHeading
          eyebrow="Route companion"
          title={STRINGS.visit.ask.title}
          as="h1"
        />
        <p className="text-body text-ink-muted pt-1">
          {STRINGS.visit.ask.subtitle}
        </p>
      </div>

      <ErrorBanner message={errorMessage} actionLabel="Dismiss" onAction={clearError} />

      {/* Four one-tap suggestion chips (Section 5.4 #6) */}
      <div className="space-y-2">
        <p className="text-label uppercase tracking-[0.08em] text-ink-muted">
          Quick adjustments
        </p>
        <div className="flex flex-wrap gap-2">
          {STRINGS.visit.ask.chips.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={loading}
              onClick={() => runReplan(chip)}
              className="min-h-[44px] px-4 rounded-control bg-surface border border-hairline-strong text-label font-medium text-ink hover:bg-surface-alt cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Free-text prompt form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runReplan(input);
        }}
        className="space-y-3"
      >
        <label htmlFor="ask-ai-input" className="block text-label text-ink-muted">
          Or tell us in your own words
        </label>
        <textarea
          id="ask-ai-input"
          rows={3}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={STRINGS.visit.ask.placeholder}
          className="w-full p-3 rounded-control bg-surface border border-hairline-strong text-body text-ink resize-none"
        />
        <Button type="submit" variant="primary" fullWidth disabled={loading || !input.trim()}>
          <ChatCircleText size={18} weight="regular" aria-hidden="true" />
          <span>{loading ? 'Reshaping your route...' : STRINGS.visit.ask.submit}</span>
        </Button>
      </form>

      {/* Diff Result */}
      {result && (
        <section
          aria-live="polite"
          className="rounded-card bg-surface border border-gold p-5 space-y-4 animate-sheet-in"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle
              size={22}
              weight="regular"
              className="text-secondary shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-label uppercase tracking-[0.08em] text-gold-ink font-medium">
                Route updated · {result.route.totalMinutes} min · {result.route.stops.length} stops
              </p>
              <p className="text-body text-ink font-medium">{result.reason}</p>
            </div>
          </div>

          <ol className="space-y-2 border-t border-hairline pt-3">
            {result.route.stops.map((stop) => {
              const art = SEED_ARTIFACTS.find((a) => a.id === stop.artifactId);
              return (
                <li key={stop.id} className="flex items-center justify-between text-label">
                  <span className="text-ink font-medium">
                    {stop.order}. {art?.name}
                  </span>
                  <span className="text-ink-muted">{stop.startTime}</span>
                </li>
              );
            })}
          </ol>

          <Button
            variant="secondary"
            fullWidth
            onClick={() => router.push(homeHref)}
          >
            <span>Return to updated route</span>
            <ArrowRight size={17} weight="regular" aria-hidden="true" />
          </Button>
        </section>
      )}
    </div>
  );
}
