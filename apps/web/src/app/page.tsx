'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Camera, Ticket } from '@phosphor-icons/react';
import { LinkButton } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { MUSEUM_HOURS } from '@/lib/museumHours';

/**
 * Landing Screen (/) — Museum handbook opening.
 * One focal photograph (no text on top of it), one title, one sentence,
 * one primary action, and a quiet footer. Linear path into the seven beats.
 */
function LandingContent() {
  const searchParams = useSearchParams();
  const ticketDate = searchParams.get('date');
  const ticketTime = searchParams.get('time');
  const { visitor, route } = useJourney();

  const hasActiveVisit = Boolean(visitor && route);

  return (
    <div className="flex-1 flex flex-col justify-between bg-bg">
      <div className="space-y-6">
        {/* Clean photograph — zero text or scrim placed over the image */}
        <div className="aspect-[16/10] w-full bg-surface-alt overflow-hidden border-b border-hairline">
          <img
            src="/images/ramses-ii.jpg"
            alt="Colossal granite statue of Ramses II in the Grand Hall"
            fetchPriority="high"
            decoding="async"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="px-gutter space-y-6">
          {(ticketDate || ticketTime) && (
            <p className="inline-flex items-center gap-1.5 text-label text-ink-muted tabular-nums">
              <Ticket size={15} weight="regular" aria-hidden="true" />
              <span>
                Entry ticket · {ticketDate ?? 'Today'}
                {ticketTime ? ` · ${ticketTime}` : ''}
              </span>
            </p>
          )}

          <header className="space-y-2">
            <p className="text-micro text-ink-muted">Grand Egyptian Museum</p>
            <h1 className="font-display text-display text-ink">
              Your GEM, your way.
            </h1>
            <p className="text-body text-ink-muted max-w-[68ch]">
              A personal route through the galleries, planned for discovery and built around your time and pace.
            </p>
          </header>

          {/* Primary action + 360° preview */}
          <div className="space-y-3">
            {hasActiveVisit ? (
              <>
                <LinkButton href="/route" variant="primary" fullWidth>
                  <span>Open my plan</span>
                  <ArrowRight size={16} weight="bold" aria-hidden="true" />
                </LinkButton>
                <LinkButton href="/map/site/3d" variant="secondary" fullWidth>
                  <Camera size={17} weight="regular" aria-hidden="true" />
                  <span>Preview in 360°</span>
                </LinkButton>
                <div className="flex items-center justify-between pt-1">
                  <Link
                    href="/onboarding/theme"
                    className="min-h-[44px] inline-flex items-center text-label font-medium text-ink underline underline-offset-4"
                  >
                    Start a new plan
                  </Link>
                  <Link
                    href="/visit"
                    className="min-h-[44px] inline-flex items-center text-label text-ink-muted hover:text-ink"
                  >
                    Go to map
                  </Link>
                </div>
              </>
            ) : (
              <>
                <LinkButton href="/onboarding/theme" variant="primary" fullWidth>
                  <span>Plan my visit</span>
                  <ArrowRight size={16} weight="bold" aria-hidden="true" />
                </LinkButton>
                <LinkButton href="/map/site/3d" variant="secondary" fullWidth>
                  <Camera size={17} weight="regular" aria-hidden="true" />
                  <span>Preview in 360°</span>
                </LinkButton>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Quiet handbook footer */}
      <footer className="px-gutter py-6 mt-6 border-t border-hairline space-y-3">
        <p className="text-label text-ink-muted">{MUSEUM_HOURS.summaryEn}</p>
        <nav
          aria-label="Museum handbook links"
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-label text-ink-muted"
        >
          <div className="flex items-center gap-4">
            <Link href="/arrival" className="min-h-[44px] inline-flex items-center hover:text-ink">
              Getting here
            </Link>
            <Link href="/galleries" className="min-h-[44px] inline-flex items-center hover:text-ink">
              Galleries
            </Link>
          </div>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('gem:open-demo'))}
            className="min-h-[44px] inline-flex items-center text-label text-ink-muted hover:text-ink cursor-pointer"
          >
            Demo controls
          </button>
        </nav>
      </footer>
    </div>
  );
}

export default function LandingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-body text-ink-muted">Loading…</div>}>
      <LandingContent />
    </Suspense>
  );
}
