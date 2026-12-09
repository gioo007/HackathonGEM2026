'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  DownloadSimple,
  X,
} from '@phosphor-icons/react';
import { OfferCard } from '@/components/OfferCard';
import {
  Button,
  HieroglyphBand,
  LoadingSkeleton,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { api } from '@/lib/api';
import { STRINGS } from '@/lib/strings';
import type { Wrapped } from '@/lib/types';

/**
 * GEM Wrapped (/wrapped) — Section 5.5 #1.
 * Quiet museum-grade story of 8 full-screen slides. Advances on tap/button, NEVER on a timer.
 * Closing slide uses cartouche outline around visitor's name + single Hieroglyph band divider.
 */
export default function WrappedPage() {
  const router = useRouter();
  const { visitor, triggerEndOfVisitOffer, effectiveHomeMode } = useJourney();
  const [wrapped, setWrapped] = useState<Wrapped | null>(null);
  const [index, setIndex] = useState(0);
  const [savedCardNotice, setSavedCardNotice] = useState(false);

  const exitHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';

  useEffect(() => {
    triggerEndOfVisitOffer();
    api
      .getWrapped(visitor?.id ?? 'guest')
      .then((data) => setWrapped(data))
      .catch(() => undefined);
  }, [visitor?.id, triggerEndOfVisitOffer]);

  if (!wrapped) {
    return (
      <div className="flex-1 p-gutter py-8">
        <LoadingSkeleton rows={3} />
      </div>
    );
  }

  const totalSlides = wrapped.slides.length + 1; // +1 closing shareable card
  const isClosing = index === wrapped.slides.length;
  const currentSlide = !isClosing ? wrapped.slides[index]! : null;

  function goNext() {
    setIndex((i) => Math.min(totalSlides - 1, i + 1));
  }
  function goPrev() {
    setIndex((i) => Math.max(0, i - 1));
  }

  function downloadShareCard() {
    if (!wrapped) return;
    const canvas = document.createElement('canvas');
    canvas.width = 780;
    canvas.height = 1040;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#16171B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#C09A3E';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

    ctx.fillStyle = '#C09A3E';
    ctx.font = '500 22px Inter, sans-serif';
    ctx.fillText('GRAND EGYPTIAN MUSEUM · GEM WRAPPED', 72, 120);

    ctx.fillStyle = '#F4EDDD';
    ctx.font = '400 54px Georgia, serif';
    ctx.fillText(visitor?.name || 'Museum Visitor', 72, 210);

    ctx.font = '400 32px Georgia, serif';
    ctx.fillText(`${wrapped.artifactsSeen} artifacts stood beside`, 72, 340);
    ctx.fillText(`${wrapped.galleriesCleared} galleries explored`, 72, 410);
    ctx.fillText(`${(wrapped.distanceMetres / 1000).toFixed(2)} km scenic walk`, 72, 480);
    ctx.fillText(`${wrapped.pointsEarned.toLocaleString()} discovery points`, 72, 550);

    if (wrapped.pharaohMatch) {
      ctx.fillStyle = '#C09A3E';
      ctx.font = '500 24px Inter, sans-serif';
      ctx.fillText('PHARAOH MATCH', 72, 670);
      ctx.fillStyle = '#F4EDDD';
      ctx.font = '400 44px Georgia, serif';
      ctx.fillText(wrapped.pharaohMatch.name, 72, 730);
    }

    ctx.fillStyle = '#CBB894';
    ctx.font = '400 22px Inter, sans-serif';
    ctx.fillText('Your GEM, Your Way · A journey of discovery', 72, 950);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gem-wrapped-summary.png';
    a.click();
    setSavedCardNotice(true);
  }

  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-5 min-h-[100dvh] bg-bg text-ink">
      {/* Top progress segments + close */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {Array.from({ length: totalSlides }).map((_, i) => (
            <span
              key={i}
              className={`h-1 flex-1 rounded-full transition-colors duration-quiet ${
                i <= index ? 'bg-gold' : 'bg-surface-alt'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between">
          <span className="text-label uppercase tracking-[0.12em] text-ink-muted">
            {STRINGS.wrapped.title} · {index + 1} / {totalSlides}
          </span>
          <button
            type="button"
            onClick={() => router.push(exitHref)}
            aria-label="Close GEM Wrapped"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-ink cursor-pointer"
          >
            <X size={20} weight="regular" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Slide Body */}
      {!isClosing && currentSlide ? (
        <div
          onClick={goNext}
          className="flex-1 flex flex-col justify-center gap-6 py-6 cursor-pointer select-none"
        >
          {currentSlide.imageUrl && (
            <div className="aspect-[16/10] w-full rounded-card overflow-hidden border border-hairline bg-surface-alt">
              <img
                src={currentSlide.imageUrl}
                alt={currentSlide.headline}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="space-y-3">
            <p className="text-label uppercase tracking-[0.12em] text-gold-ink font-medium">
              {currentSlide.headline}
            </p>
            <h1 className="font-display text-[2.5rem] leading-[2.85rem] text-ink gem-double-rule pb-3">
              {currentSlide.value}
            </h1>
            <p className="text-body text-ink-muted pt-1 max-w-[60ch]">
              {currentSlide.subline}
            </p>
          </div>
        </div>
      ) : (
        /* Closing Slide with Cartouche, Hieroglyph Band Divider, and Shareable Export */
        <div className="flex-1 flex flex-col justify-center gap-5 py-4">
          <div className="rounded-card bg-surface border border-gold p-6 space-y-5">
            <div className="space-y-3">
              <p className="text-label uppercase tracking-[0.14em] text-gold-ink font-medium">
                Grand Egyptian Museum · Visit Summary
              </p>
              <div className="gem-cartouche inline-flex px-4 py-1">
                <h1 className="font-display text-title text-ink">
                  {visitor?.name || 'Museum Visitor'}
                </h1>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-left">
              <div>
                <p className="text-label text-ink-muted">Objects seen</p>
                <p className="font-display text-title text-ink">
                  {wrapped.artifactsSeen}
                </p>
              </div>
              <div>
                <p className="text-label text-ink-muted">Scenic walk</p>
                <p className="font-display text-title text-ink">
                  {(wrapped.distanceMetres / 1000).toFixed(2)} km
                </p>
              </div>
              <div>
                <p className="text-label text-ink-muted">Points earned</p>
                <p className="font-display text-title text-ink">
                  {wrapped.pointsEarned.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-label text-ink-muted">Pharaoh match</p>
                <p className="font-display text-subhead text-ink">
                  {wrapped.pharaohMatch?.name ?? 'Queen Hatshepsut'}
                </p>
              </div>
            </div>

            {/* Single hieroglyph band divider on Wrapped closing slide (Section 3) */}
            <HieroglyphBand />

            <p className="text-label text-ink-muted">
              {wrapped.compareToAverage}
            </p>

            <Button
              variant="secondary"
              fullWidth
              onClick={downloadShareCard}
            >
              <DownloadSimple size={18} weight="regular" aria-hidden="true" />
              <span>
                {savedCardNotice ? 'Summary card saved' : STRINGS.wrapped.shareCta}
              </span>
            </Button>
          </div>

          {/* One final re-offer if visitor dismissed the offer card earlier */}
          <OfferCard />

          <div className="space-y-2">
            <Button
              variant="primary"
              fullWidth
              onClick={() => router.push('/wrapped/feedback')}
            >
              {STRINGS.wrapped.feedbackCta}
            </Button>
            <Button
              variant="tertiary"
              fullWidth
              onClick={() => router.push('/rewards')}
            >
              View souvenir vouchers
            </Button>
          </div>
        </div>
      )}

      {/* Manual Previous / Next Controls (never auto-advances on timer) */}
      <div className="flex items-center justify-between gap-3 pt-3 border-t border-hairline">
        <button
          type="button"
          onClick={goPrev}
          disabled={index === 0}
          className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline text-label text-ink inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
        >
          <ArrowLeft size={16} weight="regular" aria-hidden="true" />
          <span>Previous</span>
        </button>

        {!isClosing ? (
          <button
            type="button"
            onClick={goNext}
            className="min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Next slide</span>
            <ArrowRight size={16} weight="regular" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => router.push('/wrapped/feedback')}
            className="min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Feedback</span>
            <ArrowRight size={16} weight="regular" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
