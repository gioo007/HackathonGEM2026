'use client';

import React, { useState } from 'react';
import { CheckCircle, Star } from '@phosphor-icons/react';
import {
  BackBar,
  Button,
  Chip,
  LinkButton,
  QrGraphic,
  SectionHeading,
} from '@/components/ui/Primitives';
import { api } from '@/lib/api';
import { STRINGS } from '@/lib/strings';
import type { Voucher } from '@/lib/types';

const ADD_OPTIONS = [
  'More audio stories',
  'Longer kids quests',
  'Cafe queue times',
  'More quiet benches',
];

/**
 * 15-Second Post-Visit Feedback (/wrapped/feedback) — Section 5.5 #2.
 * One screen, 3 tap questions + optional free-text box -> awards 300 pts + shows voucher QR.
 */
export default function WrappedFeedbackPage() {
  const [rating, setRating] = useState<number>(5);
  const [recommend, setRecommend] = useState<'yes' | 'maybe' | 'no'>('yes');
  const [wishToAdd, setWishToAdd] = useState<string>(ADD_OPTIONS[0]!);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    pointsAwarded: number;
    balance: number;
    voucher: Voucher;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await api.submitFeedback({
      rating,
      wouldRecommend: recommend,
      wishToAdd,
      comment: comment.trim() || undefined,
    });
    setSubmitting(false);
    setResult(res);
  }

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-6 pb-10">
      <BackBar href="/wrapped" label="GEM Wrapped" />

      {result ? (
        <div className="space-y-6 animate-sheet-in">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-secondary">
              <CheckCircle size={22} weight="regular" aria-hidden="true" />
              <span className="text-label uppercase tracking-[0.1em] font-medium">
                {result.pointsAwarded > 0
                  ? `+${result.pointsAwarded} points awarded`
                  : 'Feedback received'}
              </span>
            </div>
            <SectionHeading title="Thank you for visiting GEM" as="h1" />
            <p className="text-body text-ink-muted pt-1">
              Show this code at the GEM Souvenir Shop before you leave.
            </p>
          </div>

          <div className="rounded-card bg-surface border border-gold p-5 flex items-center justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-label uppercase tracking-[0.08em] text-gold-ink font-medium">
                Your souvenir voucher
              </p>
              <h2 className="font-display text-subhead text-ink">
                {result.voucher.title}
              </h2>
              <p className="text-label text-ink">
                Code: <strong>{result.voucher.code}</strong>
              </p>
              <p className="text-label text-ink-muted">
                Valid until {result.voucher.validUntil}
              </p>
            </div>
            <QrGraphic value={`GEM-VOUCHER:${result.voucher.code}`} size={104} />
          </div>

          <div className="space-y-2">
            <LinkButton href="/rewards" variant="primary" fullWidth>
              Open all vouchers ({result.balance.toLocaleString()} pts)
            </LinkButton>
            <LinkButton href="/" variant="tertiary" fullWidth>
              Return to start
            </LinkButton>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <SectionHeading
              eyebrow="15-second check-out"
              title={STRINGS.wrapped.feedbackTitle}
              as="h1"
            />
            <p className="text-body text-ink-muted pt-1">
              {STRINGS.wrapped.feedbackSubtitle}
            </p>
          </div>

          {/* Question 1: Rating 1 to 5 */}
          <fieldset className="space-y-2.5">
            <legend className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
              1. Overall visit rating
            </legend>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  aria-label={`Rate ${num} out of 5`}
                  aria-pressed={rating === num}
                  onClick={() => setRating(num)}
                  className={`flex-1 min-h-[48px] rounded-control border flex items-center justify-center gap-1 cursor-pointer ${
                    num <= rating
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline'
                  }`}
                >
                  <Star
                    size={17}
                    weight={num <= rating ? 'fill' : 'regular'}
                    aria-hidden="true"
                  />
                  <span className="text-label font-medium">{num}</span>
                </button>
              ))}
            </div>
          </fieldset>

          {/* Question 2: Would you recommend? */}
          <fieldset className="space-y-2.5">
            <legend className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
              2. Would you recommend this companion?
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['yes', 'Yes'],
                  ['maybe', 'Maybe'],
                  ['no', 'Not yet'],
                ] as Array<['yes' | 'maybe' | 'no', string]>
              ).map(([val, label]) => (
                <Chip
                  key={val}
                  selected={recommend === val}
                  onClick={() => setRecommend(val)}
                  className="justify-center"
                >
                  {label}
                </Chip>
              ))}
            </div>
          </fieldset>

          {/* Question 3: What should we add? */}
          <fieldset className="space-y-2.5">
            <legend className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
              3. What should we add next?
            </legend>
            <div className="flex flex-wrap gap-2">
              {ADD_OPTIONS.map((opt) => (
                <Chip
                  key={opt}
                  selected={wishToAdd === opt}
                  onClick={() => setWishToAdd(opt)}
                >
                  {opt}
                </Chip>
              ))}
            </div>
          </fieldset>

          {/* Optional free-text box */}
          <div className="space-y-1.5">
            <label
              htmlFor="feedback-comment"
              className="block text-label uppercase tracking-[0.08em] text-ink-muted font-medium"
            >
              Anything else? (optional)
            </label>
            <textarea
              id="feedback-comment"
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="One line for the museum team..."
              className="w-full p-3 rounded-control bg-surface border border-hairline-strong text-body text-ink resize-none"
            />
          </div>

          <Button type="submit" variant="primary" fullWidth disabled={submitting}>
            {submitting ? 'Sending...' : STRINGS.wrapped.feedbackSubmit}
          </Button>
        </form>
      )}
    </div>
  );
}
