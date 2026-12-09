'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  CalendarBlank,
  Compass,
  Cube,
  MapPin,
  MapTrifold,
  Ticket,
} from '@phosphor-icons/react';
import { LinkButton } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { STRINGS } from '@/lib/strings';

/**
 * Landing (/) — First-class cold entry for both QR at door and ticket PDF link (Section 2 & 5.1).
 * Faint papyrus fiber texture (4-6% opacity, landing page only). Strictly ONE primary action.
 */
function LandingContent() {
  const searchParams = useSearchParams();
  const ticketDate = searchParams.get('date');
  const ticketTime = searchParams.get('time');
  const { visitor, route, effectiveHomeMode } = useJourney();

  const hasActiveVisit = Boolean(visitor && route);
  const resumeHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';

  return (
    <div className="flex-1 flex flex-col gem-papyrus-fiber gem-lapis-vignette">
      {/* Full-bleed architectural hero photograph with reserved aspect ratio (zero CLS) */}
      <div className="aspect-[16/11] w-full bg-surface-alt overflow-hidden relative">
        <img
          src="/images/ramses-ii.jpg"
          alt="Colossal red granite statue of Ramses II in the sunlit Grand Hall of the Grand Egyptian Museum"
          fetchPriority="high"
          decoding="async"
          className="w-full h-full object-cover"
        />
        {(ticketDate || ticketTime) && (
          <div className="absolute bottom-3 left-gutter inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-granite/85 text-bone text-label">
            <Ticket size={15} weight="regular" aria-hidden="true" />
            <span>
              {STRINGS.landing.ticketBadgePrefix}: {ticketDate ?? 'Today'}
              {ticketTime ? ` · ${ticketTime}` : ''}
            </span>
          </div>
        )}
      </div>

      <div className="flex-1 px-gutter py-6 flex flex-col justify-between gap-8">
        <div className="space-y-6">
          <div className="space-y-2">
            <p className="text-label uppercase tracking-[0.14em] text-ink-muted font-medium">
              {STRINGS.landing.eyebrow}
            </p>
            <h1 className="font-display text-display text-ink gem-double-rule">
              {STRINGS.landing.headline}
            </h1>
            <p className="text-body text-ink-muted pt-2 max-w-[60ch]">
              {STRINGS.landing.subhead}
            </p>
          </div>

          {/* Strict 1-Primary / 1-Secondary / 1-Tertiary CTA hierarchy (Section 3 & 5.1) */}
          <div className="space-y-2.5">
            {hasActiveVisit ? (
              <LinkButton href={resumeHref} variant="primary" fullWidth>
                <span>Resume your visit</span>
                <ArrowRight size={18} weight="regular" aria-hidden="true" />
              </LinkButton>
            ) : (
              <LinkButton href="/onboarding/theme" variant="primary" fullWidth>
                <span>{STRINGS.landing.primaryCta}</span>
                <ArrowRight size={18} weight="regular" aria-hidden="true" />
              </LinkButton>
            )}

            <div className="flex items-center gap-2">
              <LinkButton href="/programmes" variant="secondary" className="flex-1 whitespace-nowrap text-label px-3">
                <CalendarBlank size={16} weight="regular" aria-hidden="true" />
                <span>{STRINGS.landing.secondaryCta}</span>
              </LinkButton>
              <LinkButton href="/arrival" variant="tertiary" className="whitespace-nowrap text-label px-3">
                {STRINGS.landing.tertiaryCta}
              </LinkButton>
            </div>
          </div>

          {/* Pre-visit exploration links (no profile required) */}
          <nav
            aria-label="Explore the museum before you arrive"
            className="border-t border-hairline pt-4 divide-y divide-hairline"
          >
            <Link
              href="/galleries"
              className="py-3 flex items-center justify-between gap-3 text-body text-ink hover:opacity-80"
            >
              <span className="inline-flex items-center gap-2.5">
                <MapTrifold size={19} weight="regular" className="text-ink-muted" aria-hidden="true" />
                <span>{STRINGS.landing.exploreGalleries}</span>
              </span>
              <ArrowRight size={16} weight="regular" className="text-ink-muted" aria-hidden="true" />
            </Link>

            <Link
              href="/map/site"
              className="py-3 flex items-center justify-between gap-3 text-body text-ink hover:opacity-80"
            >
              <span className="inline-flex items-center gap-2.5">
                <MapPin size={19} weight="regular" className="text-ink-muted" aria-hidden="true" />
                <span>{STRINGS.landing.siteMapLink}</span>
              </span>
              <ArrowRight size={16} weight="regular" className="text-ink-muted" aria-hidden="true" />
            </Link>

            <Link
              href="/map/site/3d"
              className="py-3 flex items-center justify-between gap-3 text-body text-ink hover:opacity-80"
            >
              <span className="inline-flex items-center gap-2.5">
                <Cube size={19} weight="regular" className="text-ink-muted" aria-hidden="true" />
                <span>{STRINGS.landing.view3dLink}</span>
              </span>
              <ArrowRight size={16} weight="regular" className="text-ink-muted" aria-hidden="true" />
            </Link>

            {hasActiveVisit && (
              <Link
                href="/onboarding/theme"
                className="py-3 flex items-center justify-between gap-3 text-body text-ink-muted hover:text-ink"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Compass size={19} weight="regular" aria-hidden="true" />
                  <span>Change look or pace</span>
                </span>
                <ArrowRight size={16} weight="regular" aria-hidden="true" />
              </Link>
            )}
          </nav>
        </div>

        <p className="text-label text-ink-muted">
          No account or download needed. Your visit stays saved on this phone.
        </p>
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-body text-ink-muted">Loading Grand Egyptian Museum...</div>}>
      <LandingContent />
    </Suspense>
  );
}
