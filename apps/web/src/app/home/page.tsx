'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  CalendarBlank,
  Car,
  Compass,
  Cube,
  MapTrifold,
  SlidersHorizontal,
  Ticket,
} from '@phosphor-icons/react';
import { useJourney } from '@/context/JourneyContext';

/**
 * Classic GEM Home Hub (/home) — Dedicated standalone route preserving the
 * hero-scrim landing screen with Featured 360° Preview card and 3-tile quick row.
 */
function HomeHubContent() {
  const searchParams = useSearchParams();
  const ticketDate = searchParams.get('date');
  const ticketTime = searchParams.get('time');
  const { visitor, route } = useJourney();

  const hasActiveVisit = Boolean(visitor && route);

  return (
    <div className="flex-1 flex flex-col bg-bg">
      {/* Compact Top Bar matching screenshot */}
      <header className="px-gutter py-2.5 flex items-center justify-between gap-2 bg-bg border-b border-hairline">
        <span className="text-[13px] font-semibold tracking-[0.14em] text-ink uppercase">
          GEM
        </span>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('gem:open-demo'))}
          className="min-h-[34px] px-3 rounded-full bg-surface border border-hairline-strong text-ink text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-surface-alt transition-colors"
        >
          <SlidersHorizontal size={14} weight="regular" aria-hidden="true" />
          <span>Demo</span>
        </button>
      </header>

      {/* Compact Architectural Hero */}
      <div className="aspect-[16/9] w-full bg-surface-alt overflow-hidden relative shrink-0">
        <img
          src="/images/ramses-ii.jpg"
          alt="Colossal statue of Ramses II in the Grand Hall"
          fetchPriority="high"
          decoding="async"
          className="w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-granite/90 via-granite/30 to-transparent"
          aria-hidden="true"
        />

        {(ticketDate || ticketTime) && (
          <div className="absolute top-3 left-gutter inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-granite/80 text-bone text-[12px] font-medium border border-gold/40">
            <Ticket size={14} weight="regular" aria-hidden="true" />
            <span>
              {ticketDate ?? 'Today'}
              {ticketTime ? ` · ${ticketTime}` : ''}
            </span>
          </div>
        )}

        <div className="absolute bottom-3.5 left-gutter right-gutter">
          <p className="text-[11px] uppercase tracking-[0.14em] text-gold font-semibold">
            Grand Egyptian Museum
          </p>
          <h1 className="font-display text-[1.9rem] leading-tight text-bone mt-0.5">
            Your GEM, your way.
          </h1>
        </div>
      </div>

      {/* Clear Action Hierarchy */}
      <div className="flex-1 px-gutter py-5 flex flex-col justify-between gap-5">
        <div className="space-y-3.5">
          {/* #1 MOST EMPHASIZED PRIMARY CTA */}
          {hasActiveVisit ? (
            <div className="space-y-2">
              <Link
                href="/visit"
                className="w-full min-h-[60px] px-5 py-3.5 rounded-2xl bg-accent text-accent-ink border-2 border-gold shadow-sheet flex items-center justify-between gap-3 active:scale-[0.99] transition-transform"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
                    <Compass size={22} weight="bold" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[16px] font-semibold leading-tight">Resume live map</p>
                    <p className="text-[12px] opacity-85 mt-0.5">Continue your guided visit</p>
                  </div>
                </div>
                <ArrowRight size={20} weight="bold" className="shrink-0" aria-hidden="true" />
              </Link>
              <Link
                href="/onboarding/theme"
                className="w-full min-h-[42px] px-4 rounded-xl bg-surface border border-hairline-strong text-ink text-[13px] font-medium flex items-center justify-center"
              >
                Re-plan my visit
              </Link>
            </div>
          ) : (
            <Link
              href="/onboarding/theme"
              className="w-full min-h-[64px] px-5 py-4 rounded-2xl bg-accent text-accent-ink border-2 border-gold shadow-sheet flex items-center justify-between gap-3 active:scale-[0.99] transition-transform"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
                  <Compass size={24} weight="bold" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[17px] font-semibold leading-tight">Plan my visit</p>
                  <p className="text-[12px] opacity-85 mt-0.5">Build your personal route in 20s</p>
                </div>
              </div>
              <ArrowRight size={22} weight="bold" className="shrink-0" aria-hidden="true" />
            </Link>
          )}

          {/* #2 BIG FEATURED 360° PREVIEW BUTTON */}
          <Link
            href="/map/site/3d"
            className="block w-full rounded-2xl overflow-hidden border-2 border-gold/80 shadow-overlay relative min-h-[104px] group active:scale-[0.99] transition-transform"
          >
            <img
              src="/panoramas/thumbs/ramses-ii.jpg"
              alt="360 degree museum preview"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-granite/90 via-granite/70 to-granite/35"
              aria-hidden="true"
            />
            <div className="relative z-10 p-4 min-h-[104px] flex items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gold text-granite text-[11px] font-bold uppercase tracking-[0.06em]">
                  <Cube size={13} weight="bold" aria-hidden="true" />
                  <span>Interactive 360°</span>
                </span>
                <p className="font-display text-[20px] leading-tight text-bone">
                  Preview in 360°
                </p>
                <p className="text-[12px] text-bone/85">
                  Step inside 8 museum halls now
                </p>
              </div>
              <span className="w-10 h-10 rounded-full bg-bone/15 border border-gold/80 text-bone flex items-center justify-center shrink-0">
                <ArrowRight size={19} weight="bold" aria-hidden="true" />
              </span>
            </div>
          </Link>

          {/* #3 CLEAR COMPACT PRE-VISIT BUTTON ROW */}
          <nav aria-label="Quick museum tools" className="grid grid-cols-3 gap-2 pt-1">
            <Link
              href="/arrival"
              className="rounded-xl bg-surface border border-hairline-strong px-2 py-3.5 flex flex-col items-center justify-center gap-1.5 text-center hover:border-gold transition-colors"
            >
              <Car size={21} weight="regular" className="text-ink" aria-hidden="true" />
              <span className="text-[12px] font-semibold text-ink leading-tight">Getting here</span>
            </Link>

            <Link
              href="/programmes"
              className="rounded-xl bg-surface border border-hairline-strong px-2 py-3.5 flex flex-col items-center justify-center gap-1.5 text-center hover:border-gold transition-colors"
            >
              <CalendarBlank size={21} weight="regular" className="text-ink" aria-hidden="true" />
              <span className="text-[12px] font-semibold text-ink leading-tight">Today</span>
            </Link>

            <Link
              href="/galleries"
              className="rounded-xl bg-surface border border-hairline-strong px-2 py-3.5 flex flex-col items-center justify-center gap-1.5 text-center hover:border-gold transition-colors"
            >
              <MapTrifold size={21} weight="regular" className="text-ink" aria-hidden="true" />
              <span className="text-[12px] font-semibold text-ink leading-tight">Galleries</span>
            </Link>
          </nav>
        </div>

        <p className="text-[12px] text-ink-muted text-center">
          No account or app download needed.
        </p>
      </div>
    </div>
  );
}

export default function HomeHubPage() {
  return (
    <Suspense fallback={<div className="p-6 text-body text-ink-muted">Loading...</div>}>
      <HomeHubContent />
    </Suspense>
  );
}
