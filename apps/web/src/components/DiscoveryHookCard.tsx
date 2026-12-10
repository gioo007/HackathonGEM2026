'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle, Compass } from '@phosphor-icons/react';
import { Button, VerifiedTag } from '@/components/ui/Primitives';
import type { DiscoveryHookClientOffer } from '@/lib/types';

/**
 * Beat 5 — Personalized Discovery Hook Card.
 * Backed by the 21 seeded hooks in packages/shared/src/seed/discoveryHooks.json.
 * Museum-handbook styling: bare border-top/bottom or single quiet bordered card,
 * no competing accents, strict type scale, tabular numbers.
 */
export function DiscoveryHookCard({
  offer,
  reasonContext,
  onAccept,
  onDecline,
  acceptedNow = false,
}: {
  offer: DiscoveryHookClientOffer | null;
  reasonContext?: string;
  onAccept: (offer: DiscoveryHookClientOffer) => Promise<void> | void;
  onDecline: (offer: DiscoveryHookClientOffer) => void;
  acceptedNow?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [justAccepted, setJustAccepted] = useState(acceptedNow);

  if (!offer) return null;

  async function handleAccept() {
    if (!offer || busy) return;
    setBusy(true);
    await onAccept(offer);
    setBusy(false);
    setJustAccepted(true);
  }

  return (
    <section
      aria-label="Discovery question"
      className="rounded-card bg-surface border border-hairline-strong p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-label text-ink-muted">
          <Compass size={16} weight="regular" aria-hidden="true" />
          <span>Discovery question for your visit</span>
        </span>
        <span className="text-label text-ink-muted tabular-nums">
          +{offer.walkMinutes} min walk · {offer.walkDistanceM} m
        </span>
      </div>

      <p className="text-subhead text-ink leading-snug">{offer.question}</p>

      <p className="text-body text-ink-muted max-w-[68ch]">{offer.teaserHint}</p>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-ink-muted">
        <span>{offer.targetGalleryName}</span>
        <span>·</span>
        <span>{offer.crowdBand}</span>
        {offer.stepFreeVerified && (
          <>
            <span>·</span>
            <VerifiedTag label="Step-free" />
          </>
        )}
      </div>

      {reasonContext && (
        <p className="text-label text-ink-muted max-w-[68ch]">{reasonContext}</p>
      )}

      {justAccepted ? (
        <div className="pt-2 border-t border-hairline flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-label text-secondary font-medium">
            <CheckCircle size={16} weight="regular" aria-hidden="true" />
            <span>Added to your route (must-sees kept)</span>
          </span>
          <Link
            href={`/visit/stop/${offer.targetArtifactId}`}
            className="min-h-[44px] inline-flex items-center gap-1 text-label text-ink underline underline-offset-4 shrink-0"
          >
            <span>Open stop</span>
            <ArrowRight size={14} weight="regular" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="flex items-center gap-3 pt-1">
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={handleAccept}
            className="flex-1"
          >
            {busy ? 'Updating route...' : 'Add to my route'}
          </Button>
          <Button
            type="button"
            variant="tertiary"
            disabled={busy}
            onClick={() => onDecline(offer)}
          >
            Keep current plan
          </Button>
        </div>
      )}
    </section>
  );
}
