'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, SlidersHorizontal, Warning } from '@phosphor-icons/react';
import {
  BackBar,
  Button,
  ErrorBanner,
  MustSeeTag,
  SectionHeading,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { STRINGS } from '@/lib/strings';
import type { ReplanChange, ReplanSummary, Route } from '@/lib/types';

function changeTag(change: ReplanChange['change']): {
  label: string;
  className: string;
} {
  switch (change) {
    case 'dropped':
      return { label: 'Dropped', className: 'text-warn font-medium' };
    case 'moved':
      return { label: 'Moved', className: 'text-ink font-medium' };
    case 'added':
      return { label: 'Added', className: 'text-secondary font-medium' };
    default:
      return { label: 'Kept', className: 'text-ink-muted' };
  }
}

/**
 * Beat 2 — Adjust My Route (/visit/ask).
 * Rule-based replan with an explicit change log comparing old vs. new totals
 * and showing every dropped, moved, added, and kept stop with its reason.
 */
export default function AdjustRoutePage() {
  const router = useRouter();
  const { route, replanWithPrompt, errorMessage, clearError } = useJourney();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    route: Route;
    reason: string;
    replan: ReplanSummary;
  } | null>(
    route?.lastReplan
      ? {
          route,
          reason: route.lastReplan.headline,
          replan: route.lastReplan,
        }
      : null,
  );

  async function runReplan(promptText: string) {
    if (!promptText.trim()) return;
    setLoading(true);
    setInput(promptText);
    const res = await replanWithPrompt(promptText);
    setLoading(false);
    if (res) setResult(res);
  }

  return (
    <div className="flex-1 flex flex-col px-gutter py-6 gap-6">
      <BackBar href="/route" label="Your plan" />

      <header className="space-y-2">
        <SectionHeading title={STRINGS.visit.ask.title} as="h1" />
        <p className="text-body text-ink-muted max-w-[68ch]">
          {STRINGS.visit.ask.subtitle}
        </p>
      </header>

      <ErrorBanner message={errorMessage} actionLabel="Dismiss" onAction={clearError} />

      {/* Four one-tap rule chips (Beat 2: "I'm 40 minutes behind" first) */}
      <section aria-label="Quick adjustments" className="space-y-3">
        <p className="text-label text-ink-muted">Quick adjustments</p>
        <div className="flex flex-wrap gap-2">
          {STRINGS.visit.ask.chips.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={loading}
              onClick={() => runReplan(chip)}
              className="min-h-[44px] px-4 rounded-full bg-surface border border-hairline-strong text-label text-ink hover:opacity-85 cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>
      </section>

      {/* Rule-matched text input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runReplan(input);
        }}
        className="space-y-3"
      >
        <label htmlFor="adjust-route-input" className="block text-label text-ink-muted">
          Or type what changed
        </label>
        <textarea
          id="adjust-route-input"
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={STRINGS.visit.ask.placeholder}
          className="w-full p-3 rounded-control bg-surface border border-hairline-strong text-body text-ink resize-none"
        />
        <p className="text-label text-ink-muted max-w-[68ch]">
          We match your words to a rule and show you the change.
        </p>
        <Button type="submit" variant="primary" fullWidth disabled={loading || !input.trim()}>
          <SlidersHorizontal size={18} weight="regular" aria-hidden="true" />
          <span>{loading ? 'Updating your plan...' : STRINGS.visit.ask.submit}</span>
        </Button>
      </form>

      {/* Replan Change Log — old total beside new total, every change with its reason */}
      {result && (
        <section
          aria-live="polite"
          aria-label="Route change log"
          className="space-y-4 pt-2 border-t border-hairline animate-sheet-in"
        >
          {/* Old total vs. New total */}
          <div className="space-y-2">
            <h2 className="font-display text-title text-ink">What changed</h2>
            <dl className="grid grid-cols-2 gap-3 border-b border-hairline pb-3">
              <div className="space-y-0.5">
                <dt className="text-label text-ink-muted">Previous total</dt>
                <dd className="text-subhead text-ink-muted line-through tabular-nums">
                  {result.replan.previousTotalMinutes} min
                </dd>
              </div>
              <div className="space-y-0.5">
                <dt className="text-label text-ink-muted">New total</dt>
                <dd className="text-subhead text-accent tabular-nums">
                  {result.replan.newTotalMinutes} min
                  <span className="text-label text-ink-muted font-normal block">
                    {result.replan.newWalkMinutes} min walk · {result.replan.newLookMinutes} min look
                  </span>
                </dd>
              </div>
            </dl>
            <p className="text-body text-ink max-w-[68ch]">{result.reason}</p>
          </div>

          {/* Unfit must-see warning if budget genuinely cannot hold one */}
          {result.replan.unfitMustSees.length > 0 && (
            <div className="border-s-2 border-warn ps-3 py-1 space-y-1">
              <div className="flex items-center gap-1.5 text-label font-medium text-warn">
                <Warning size={15} weight="bold" aria-hidden="true" />
                <span>Could not fit in this budget</span>
              </div>
              <ul className="space-y-1">
                {result.replan.unfitMustSees.map((item) => (
                  <li key={item.artifactId} className="text-label text-ink-muted">
                    <span className="text-ink font-medium">{item.artifactName}</span> — {item.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Per-stop change log (dropped stops explicitly shown as dropped) */}
          <ol className="divide-y divide-hairline border-y border-hairline">
            {result.replan.changes.map((item) => {
              const badge = changeTag(item.change);
              const isDropped = item.change === 'dropped';
              return (
                <li
                  key={`${item.change}-${item.artifactId}`}
                  className={`py-3 space-y-1 ${
                    item.mustSee && !isDropped ? 'border-s-2 border-warn ps-3 -ms-3' : ''
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p
                      className={`text-body font-medium ${
                        isDropped ? 'line-through text-ink-muted' : 'text-ink'
                      }`}
                    >
                      {item.artifactName}
                    </p>
                    <span className={`text-label shrink-0 ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 text-label text-ink-muted">
                    <span>{item.galleryName}</span>
                    {item.mustSee && !isDropped && (
                      <>
                        <span>·</span>
                        <MustSeeTag />
                      </>
                    )}
                  </div>
                  <p className="text-label text-ink-muted max-w-[68ch]">{item.reason}</p>
                </li>
              );
            })}
          </ol>

          <div className="flex items-center justify-between gap-3 pt-1">
            <Button
              variant="secondary"
              fullWidth
              onClick={() => router.push('/route')}
            >
              <span>Review updated plan</span>
              <ArrowRight size={17} weight="regular" aria-hidden="true" />
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
