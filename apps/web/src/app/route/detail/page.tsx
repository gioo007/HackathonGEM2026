'use client';

import React, { useEffect, useState } from 'react';
import { ArrowsLeftRight, Trash } from '@phosphor-icons/react';
import {
  BackBar,
  Button,
  LinkButton,
  LoadingSkeleton,
  MustSeeTag,
  SectionHeading,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
import { STRINGS } from '@/lib/strings';

/**
 * Route detail (/route/detail) — Persists swaps into JourneyContext & protects must-see stops.
 */
export default function RouteDetailPage() {
  const { route, ensureRoute, refreshRoute, swapRouteStop } = useJourney();
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [swapOpenStopId, setSwapOpenStopId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!route) ensureRoute();
  }, [route, ensureRoute]);

  async function handleSkip(artifactId: string, isMustSee: boolean) {
    if (artifactId === 'art-ramses-ii' || isMustSee) return;
    setBusy(true);
    const next = [...excludedIds, artifactId];
    setExcludedIds(next);
    await refreshRoute({ excludedArtifactIds: next });
    setBusy(false);
  }

  async function handleSwap(stopId: string, altArtifactId: string) {
    setBusy(true);
    await swapRouteStop(stopId, altArtifactId);
    setSwapOpenStopId(null);
    setBusy(false);
  }

  function getAlternatives(currentArtifactId: string) {
    const inRoute = new Set(route?.stops.map((s) => s.artifactId) ?? []);
    return SEED_ARTIFACTS.filter(
      (a) => a.id !== currentArtifactId && !inRoute.has(a.id),
    ).slice(0, 2);
  }

  return (
    <div className="flex-1 flex flex-col px-gutter py-6 gap-6">
      <BackBar href="/route" label="Your plan" />

      <SectionHeading title={STRINGS.route.detailTitle} as="h1" />

      {!route ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <ol className="divide-y divide-hairline border-y border-hairline">
          {route.stops.map((stop) => {
            const artifact = SEED_ARTIFACTS.find((a) => a.id === stop.artifactId);
            const gallery = SEED_GALLERIES.find((g) => g.id === stop.galleryId);
            const alternatives = getAlternatives(stop.artifactId);
            const isLocked = stop.order === 1 || Boolean(stop.mustSee ?? artifact?.mustSee);

            return (
              <li
                key={stop.id}
                className={`py-4 space-y-2 ${
                  isLocked ? 'border-s-2 border-warn ps-3 -ms-3' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <p className="text-subhead text-ink leading-snug">
                      {stop.order}. {artifact?.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 text-label text-ink-muted tabular-nums">
                      <span>{stop.startTime}</span>
                      <span>·</span>
                      <span>{stop.minutes} min look</span>
                      <span>·</span>
                      <span>
                        {stop.walkingMinutesFromPrevious > 0
                          ? `${stop.walkingMinutesFromPrevious} min walk (${stop.walkDistanceM ?? 0} m)`
                          : 'Entrance'}
                      </span>
                      {isLocked && (
                        <>
                          <span>·</span>
                          <MustSeeTag />
                        </>
                      )}
                    </div>
                    <p className="text-label text-ink-muted">{gallery?.name}</p>
                  </div>
                </div>

                <p className="text-body text-ink-muted max-w-[68ch]">{stop.reason}</p>

                {!isLocked && (
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      className="min-h-[44px] text-label px-3"
                      disabled={busy}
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
                      onClick={() => void handleSkip(stop.artifactId, isLocked)}
                    >
                      <Trash size={16} weight="regular" aria-hidden="true" />
                      <span>{STRINGS.route.skipLabel}</span>
                    </Button>
                  </div>
                )}

                {swapOpenStopId === stop.id && alternatives.length > 0 && (
                  <div className="pt-2 border-t border-hairline space-y-2">
                    <p className="text-label text-ink-muted">Choose an alternative stop:</p>
                    {alternatives.map((alt) => (
                      <button
                        key={alt.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSwap(stop.id, alt.id)}
                        className="w-full text-left rounded-control bg-surface border border-hairline-strong p-3 hover:opacity-90 cursor-pointer"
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

      <div className="pt-2 pb-4">
        <LinkButton href="/route" variant="primary" fullWidth>
          Back to your plan
        </LinkButton>
      </div>
    </div>
  );
}
