'use client';

import React, { useEffect, useState } from 'react';
import { ArrowsLeftRight, Trash } from '@phosphor-icons/react';
import {
  BackBar,
  Button,
  LinkButton,
  LoadingSkeleton,
  SectionHeading,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
import { STRINGS } from '@/lib/strings';

/**
 * Route detail (/route/detail) — Section 5.3:
 * Numbered stops in order with time window, walk minutes, why this stop,
 * "Swap this" (two alternatives), and "Skip" (recalculates route).
 */
export default function RouteDetailPage() {
  const { route, ensureRoute, refreshRoute } = useJourney();
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [swapOpenStopId, setSwapOpenStopId] = useState<string | null>(null);
  const [swappedMap, setSwappedMap] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!route) ensureRoute();
  }, [route, ensureRoute]);

  async function handleSkip(artifactId: string) {
    if (artifactId === 'art-ramses-ii') return; // Stop 1 is never dropped
    setBusy(true);
    const next = [...excludedIds, artifactId];
    setExcludedIds(next);
    await refreshRoute({ excludedArtifactIds: next });
    setBusy(false);
  }

  function getAlternatives(currentArtifactId: string) {
    const inRoute = new Set(route?.stops.map((s) => swappedMap[s.id] ?? s.artifactId) ?? []);
    return SEED_ARTIFACTS.filter(
      (a) => a.id !== currentArtifactId && !inRoute.has(a.id),
    ).slice(0, 2);
  }

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-6">
      <BackBar href="/route" label="Your route" />

      <SectionHeading
        eyebrow="Edit stops"
        title={STRINGS.route.detailTitle}
        as="h1"
      />

      {!route ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <ol className="space-y-4">
          {route.stops.map((stop) => {
            const activeArtifactId = swappedMap[stop.id] ?? stop.artifactId;
            const artifact = SEED_ARTIFACTS.find((a) => a.id === activeArtifactId);
            const gallery = SEED_GALLERIES.find((g) => g.id === (artifact?.galleryId ?? stop.galleryId));
            const alternatives = getAlternatives(activeArtifactId);
            const isFirst = stop.order === 1;

            return (
              <li
                key={stop.id}
                className="rounded-card bg-surface border border-hairline p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="w-7 h-7 rounded-full bg-accent text-accent-ink text-label font-semibold flex items-center justify-center shrink-0">
                      {stop.order}
                    </span>
                    <div className="space-y-1">
                      <p className="font-display text-subhead text-ink leading-snug">
                        {artifact?.name}
                      </p>
                      <p className="text-label text-ink-muted">
                        {stop.startTime} · {stop.minutes} min ·{' '}
                        {stop.walkingMinutesFromPrevious > 0
                          ? `${stop.walkingMinutesFromPrevious} min walk`
                          : 'Entrance'}
                      </p>
                      <p className="text-label text-ink-muted">{gallery?.name}</p>
                    </div>
                  </div>
                </div>

                <p className="text-body text-ink">{stop.reason}</p>

                {!isFirst && (
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      className="min-h-[44px] text-label px-3"
                      onClick={() =>
                        setSwapOpenStopId((cur) => (cur === stop.id ? null : stop.id))
                      }
                    >
                      <ArrowsLeftRight size={16} weight="regular" aria-hidden="true" />
                      <span>{STRINGS.route.swapLabel}</span>
                    </Button>
                    <Button
                      variant="tertiary"
                      className="text-label"
                      disabled={busy}
                      onClick={() => handleSkip(activeArtifactId)}
                    >
                      <Trash size={16} weight="regular" aria-hidden="true" />
                      <span>{STRINGS.route.skipLabel}</span>
                    </Button>
                  </div>
                )}

                {swapOpenStopId === stop.id && alternatives.length > 0 && (
                  <div className="pt-2 border-t border-hairline space-y-2">
                    <p className="text-label text-ink-muted">
                      Choose a nearby alternative:
                    </p>
                    {alternatives.map((alt) => (
                      <button
                        key={alt.id}
                        type="button"
                        onClick={() => {
                          setSwappedMap((prev) => ({ ...prev, [stop.id]: alt.id }));
                          setSwapOpenStopId(null);
                        }}
                        className="w-full text-left rounded-control bg-bg border border-hairline p-3 hover:border-gold cursor-pointer"
                      >
                        <p className="text-body font-medium text-ink">{alt.name}</p>
                        <p className="text-label text-ink-muted">{alt.shortNote}</p>
                      </button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      <div className="pt-2">
        <LinkButton href="/visit" variant="primary" fullWidth>
          Continue to map
        </LinkButton>
      </div>
    </div>
  );
}
