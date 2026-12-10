'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowCounterClockwise, ArrowRight, Sparkle } from '@phosphor-icons/react';
import { OnboardingProgress } from '@/components/OnboardingProgress';
import { Button, ErrorBanner } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import {
  ONBOARDING_PERSONA_QUESTIONS,
  resolveOnboardingPersona,
  type OnboardingPersonaOption,
} from '@/data/seed';
import type { PharaohMatch } from '@/lib/types';

/**
 * Onboarding 4 of 4 — Quick 3-question "Which Pharaoh Are You?" personality quiz
 * grounded in John H. Falk's 5 Museum Visitor Identity Personas (Explorer,
 * Experience Seeker, Facilitator, Professional/Hobbyist, Recharger).
 * Feeds directly into route personalization.
 */
export default function OnboardingPersonaStepPage() {
  const router = useRouter();
  const {
    theme,
    engagement,
    onboardingDraft,
    updateOnboardingDraft,
    initVisitorAndRoute,
  } = useJourney();

  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Array<OnboardingPersonaOption['weights']>>([]);
  const [result, setResult] = useState<PharaohMatch | null>(
    onboardingDraft.pharaohMatch ?? null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentQuestion = ONBOARDING_PERSONA_QUESTIONS[questionIndex]!;
  const totalQuestions = ONBOARDING_PERSONA_QUESTIONS.length;

  function handleSelectOption(option: OnboardingPersonaOption) {
    const nextAnswers = [...answers.slice(0, questionIndex), option.weights];
    setAnswers(nextAnswers);

    if (questionIndex + 1 < totalQuestions) {
      setQuestionIndex(questionIndex + 1);
      return;
    }

    const match = resolveOnboardingPersona(nextAnswers);
    setResult(match);
    updateOnboardingDraft({ pharaohMatch: match });
  }

  function handleRetake() {
    setResult(null);
    setAnswers([]);
    setQuestionIndex(0);
    updateOnboardingDraft({ pharaohMatch: undefined });
  }

  async function handleBuildRoute() {
    setSubmitting(true);
    setError(null);
    try {
      await initVisitorAndRoute(theme, engagement, {
        pharaohMatch: result ?? undefined,
      });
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
      <div className="space-y-5">
        <OnboardingProgress step={4} backHref="/onboarding/start" />

        {result ? (
          <div className="space-y-5 animate-sheet-in">
            <div className="space-y-1">
              <p className="text-micro uppercase text-gold-ink inline-flex items-center gap-1.5">
                <Sparkle size={13} weight="fill" aria-hidden="true" />
                <span>Your museum persona</span>
              </p>
              <h1 className="font-display text-display text-ink">
                {result.name}
              </h1>
              {result.falkLabel && (
                <p className="text-body font-medium text-ink-muted">
                  {result.falkLabel}
                </p>
              )}
            </div>

            <div className="rounded-card bg-surface border border-hairline-strong overflow-hidden">
              <div className="aspect-[16/9] w-full bg-surface-alt overflow-hidden border-b border-hairline">
                <img
                  src={result.portraitUrl}
                  alt={result.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 space-y-3">
                <p className="text-body text-ink leading-relaxed">{result.blurb}</p>
                {result.routeHint && (
                  <div className="pt-3 border-t border-hairline space-y-0.5">
                    <p className="text-micro uppercase text-ink-muted">
                      How this shapes your route
                    </p>
                    <p className="text-label text-ink">{result.routeHint}</p>
                  </div>
                )}
              </div>
            </div>

            <ErrorBanner
              message={error}
              actionLabel="Continue with saved route"
              onAction={() => router.push('/route')}
            />
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-micro uppercase text-gold-ink inline-flex items-center gap-1.5">
                  <Sparkle size={13} weight="fill" aria-hidden="true" />
                  <span>Quick persona · {questionIndex + 1} of {totalQuestions}</span>
                </p>
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {ONBOARDING_PERSONA_QUESTIONS.map((q, idx) => (
                    <span
                      key={q.id}
                      className={`h-1.5 rounded-full transition-all duration-quiet ${
                        idx === questionIndex
                          ? 'w-5 bg-accent'
                          : idx < questionIndex
                            ? 'w-2 bg-gold'
                            : 'w-2 bg-surface-alt'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <h1 className="font-display text-display text-ink">
                Which pharaoh are you?
              </h1>
              <p className="text-body text-ink-muted">
                Three quick taps to match your museum style and fine-tune your stops.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <h2 className="text-subhead text-ink leading-snug">
                {currentQuestion.question}
              </h2>

              <div className="space-y-2.5" role="group" aria-label={currentQuestion.question}>
                {currentQuestion.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectOption(opt)}
                    className="w-full min-h-[56px] px-4 py-3 rounded-control bg-surface border border-hairline hover:border-accent hover:bg-surface-alt text-left flex items-center justify-between gap-3 cursor-pointer transition-colors duration-quiet"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-body font-semibold text-ink leading-tight">
                        {opt.label}
                      </p>
                      <p className="text-label text-ink-muted leading-snug">
                        {opt.caption}
                      </p>
                    </div>
                    <ArrowRight
                      size={16}
                      weight="regular"
                      className="text-ink-muted shrink-0"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </div>

            {questionIndex > 0 && (
              <button
                type="button"
                onClick={() => setQuestionIndex((i) => Math.max(0, i - 1))}
                className="min-h-[44px] inline-flex items-center gap-1.5 text-label font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                <span>Previous question</span>
              </button>
            )}
          </div>
        )}
      </div>

      {result ? (
        <div className="space-y-2">
          <Button fullWidth onClick={handleBuildRoute} disabled={submitting}>
            <span>{submitting ? 'Building your route…' : 'Build my route'}</span>
            {!submitting && <ArrowRight size={16} weight="bold" aria-hidden="true" />}
          </Button>
          <button
            type="button"
            onClick={handleRetake}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 text-label font-medium text-ink-muted hover:text-ink cursor-pointer"
          >
            <ArrowCounterClockwise size={14} weight="regular" aria-hidden="true" />
            <span>Retake 3 questions</span>
          </button>
        </div>
      ) : (
        <Button
          variant="tertiary"
          fullWidth
          onClick={handleBuildRoute}
          disabled={submitting}
        >
          {submitting ? 'Building your route…' : 'Skip quiz and build my route'}
        </Button>
      )}
    </div>
  );
}
