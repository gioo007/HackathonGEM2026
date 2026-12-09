'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Check, Crown } from '@phosphor-icons/react';
import { Button } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { STRINGS } from '@/lib/strings';

/**
 * The Offer Card (Section 5.2.3) — Appears once after the Ramses II first quest.
 * Designed as the signature visual moment of the app: gold hairlines, generous spacing,
 * one unmistakable number (+10,000), never a modal, never blocking the map.
 */
export function OfferCard() {
  const router = useRouter();
  const { visitor, shouldShowOfferCard, dismissOfferCard } = useJourney();

  if (!shouldShowOfferCard) return null;

  const tasks = visitor?.profileTasks ?? [];
  const isDone = (id: string) => {
    if (id === 'you') {
      const ageDone = tasks.find((t) => t.id === 'age-band')?.done;
      const needsDone = tasks.find((t) => t.id === 'needs')?.done;
      return Boolean(ageDone && needsDone);
    }
    return Boolean(tasks.find((t) => t.id === id)?.done);
  };

  const remainingPoints = tasks
    .filter((t) => !t.done)
    .reduce((sum, t) => sum + t.points, 0);

  const nextRoute = !isDone('interests')
    ? '/profile/interests'
    : !isDone('you')
      ? '/profile/you'
      : !isDone('pharaoh-quiz')
        ? '/profile/quiz'
        : '/profile/avatar';

  return (
    <section
      aria-label="Finish your profile for 10,000 points"
      className="rounded-card bg-surface border border-gold p-6 shadow-soft space-y-6 animate-sheet-in"
    >
      {/* Top eyebrow + monumental single number */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-gold-ink">
          <Crown size={18} weight="regular" aria-hidden="true" />
          <span className="text-label uppercase tracking-[0.14em] font-medium">
            Visitor Profile Reward
          </span>
        </div>

        <div className="gem-double-rule pb-3 space-y-1">
          <p className="font-display text-[2.5rem] leading-[2.75rem] text-ink tracking-tight">
            +{(remainingPoints || 10000).toLocaleString()}{' '}
            <span className="text-subhead text-gold-ink">points</span>
          </p>
          <h2 className="font-display text-subhead text-ink">
            {STRINGS.offerCard.headline}
          </h2>
        </div>

        <p className="text-body text-ink-muted pt-1">
          {STRINGS.offerCard.reason}
        </p>
      </div>

      {/* Four itemised rows, biggest first */}
      <ul className="divide-y divide-hairline border-y border-hairline">
        {STRINGS.offerCard.rows.map((row) => {
          const done = isDone(row.id);
          return (
            <li
              key={row.id}
              className="py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                    done
                      ? 'bg-gold border-gold text-granite'
                      : 'border-gold/70 bg-transparent'
                  }`}
                  aria-hidden="true"
                >
                  {done && <Check size={12} weight="bold" />}
                </span>
                <span
                  className={`text-body truncate ${
                    done ? 'line-through text-ink-muted' : 'text-ink'
                  }`}
                >
                  {row.label}
                </span>
              </div>
              <span className="text-body font-medium text-gold-ink tabular-nums shrink-0">
                +{row.points.toLocaleString()}
              </span>
            </li>
          );
        })}
      </ul>

      {/* Strictly one primary button + plain text dismiss */}
      <div className="flex flex-col items-start gap-2">
        <Button
          variant="primary"
          fullWidth
          onClick={() => router.push(nextRoute)}
        >
          {STRINGS.offerCard.primaryCta}
        </Button>
        <button
          type="button"
          onClick={dismissOfferCard}
          className="min-h-[44px] px-1 text-label text-ink-muted hover:text-ink underline-offset-4 hover:underline cursor-pointer"
        >
          {STRINGS.offerCard.dismissCta}
        </button>
      </div>
    </section>
  );
}
