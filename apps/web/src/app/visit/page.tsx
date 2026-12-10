'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle, Compass, Sparkle } from '@phosphor-icons/react';
import { HelpDock } from '@/components/HelpDock';
import { IndoorMap } from '@/components/IndoorMap';
import { NavBanner } from '@/components/NavBanner';
import { OfferCard } from '@/components/OfferCard';
import { VisitHeader } from '@/components/VisitHeader';
import {
  Button,
  CrowdStatusBadge,
  ErrorBanner,
  LevelUpCard,
  LoadingSkeleton,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { GALLERY_POLYGONS, SIDE_AREAS } from '@/data/floorplan';
import { SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
import { loadMapViewportState } from '@/lib/mapState';
import { getLegDirections, getRemainingRouteStats } from '@/lib/navigation';
import type { FacilityType, Floor } from '@/lib/types';

/**
 * Map-first Visit Home (/visit) — Section 5.4 #1.
 */
export default function VisitMapPage() {
  const router = useRouter();
  const {
    ready,
    route,
    quests,
    checkedInArtifacts,
    clearedSideAreas,
    engagementConfig,
    ensureRoute,
    performCheckIn,
    levelUpBanner,
    dismissLevelUp,
    errorMessage,
    clearError,
  } = useJourney();

  const [floor, setFloor] = useState<Floor>(0);
  const [facilityFilter, setFacilityFilter] = useState<FacilityType[] | null>(null);
  const [selectedSideAreaId, setSelectedSideAreaId] = useState<string | null>(null);
  const [clearingFog, setClearingFog] = useState(false);

  useEffect(() => {
    setFloor(loadMapViewportState().floor);
  }, []);

  useEffect(() => {
    if (ready && !route) {
      ensureRoute();
    }
  }, [ready, route, ensureRoute]);

  const currentStop = useMemo(() => {
    if (!route || route.stops.length === 0) return null;
    return (
      route.stops.find((s) => !checkedInArtifacts.includes(s.artifactId)) ??
      route.stops[route.stops.length - 1]!
    );
  }, [route, checkedInArtifacts]);

  const currentArtifact = currentStop
    ? SEED_ARTIFACTS.find((a) => a.id === currentStop.artifactId)
    : null;
  const currentGallery = currentStop
    ? SEED_GALLERIES.find((g) => g.id === currentStop.galleryId)
    : null;
  const currentQuest = currentStop?.questId
    ? quests.find((q) => q.id === currentStop.questId)
    : null;

  const legDirections = useMemo(
    () => getLegDirections({ route, checkedInArtifacts, activeStop: currentStop }),
    [route, checkedInArtifacts, currentStop],
  );
  const remainingStats = useMemo(
    () => getRemainingRouteStats(route, checkedInArtifacts),
    [route, checkedInArtifacts],
  );

  const selectedSideArea = selectedSideAreaId
    ? SIDE_AREAS.find((s) => s.id === selectedSideAreaId)
    : null;

  const allStopsVisited =
    Boolean(route && route.stops.length > 0) &&
    route!.stops.every((s) => checkedInArtifacts.includes(s.artifactId));

  async function handleClearSideArea(areaId: string, artifactId: string) {
    setClearingFog(true);
    await performCheckIn({
      artifactId,
      sideAreaId: areaId,
      method: 'manual',
    });
    setClearingFog(false);
    setSelectedSideAreaId(null);
  }

  return (
    <div className="flex-1 flex flex-col pb-24">
      <VisitHeader activeScreen="map" />

      <div className="py-4 space-y-4">
        {/* Crowd status + quick route link */}
        <div className="px-gutter flex items-center justify-between gap-2">
          <CrowdStatusBadge status={route?.crowdStatus ?? 'estimated'} />
          <Link
            href="/route"
            className="min-h-[44px] inline-flex items-center text-label text-ink-muted hover:text-ink underline-offset-4 hover:underline"
          >
            Route overview
          </Link>
        </div>

        {/* Reroute banner if congestion shifted the route */}
        {route?.explainer.toLowerCase().includes('busy') && (
          <div className="px-gutter">
            <div className="rounded-control bg-surface border border-warn p-3 text-label text-ink">
              {route.explainer}
            </div>
          </div>
        )}

        <div className="px-gutter">
          <ErrorBanner
            message={errorMessage}
            actionLabel="Dismiss"
            onAction={clearError}
          />
          <LevelUpCard level={levelUpBanner} onDismiss={dismissLevelUp} />
        </div>

        {/* Google Maps-style Turn-by-Turn Indoor Navigation Banner */}
        {route && legDirections && (
          <NavBanner directions={legDirections} onJumpToFloor={setFloor} />
        )}

        {/* Live Indoor Dead-Reckoning Virtual Museum Map (Phone Step Counter + Compass) */}
        {!route ? (
          <div className="px-gutter">
            <LoadingSkeleton rows={2} />
          </div>
        ) : (
          <IndoorMap
            route={route}
            floor={floor}
            onFloorChange={setFloor}
            activeFacilityFilter={facilityFilter}
            onSelectArtifact={(artifactId) => router.push(`/visit/stop/${artifactId}`)}
            onSelectSideArea={setSelectedSideAreaId}
            returnPath="/visit"
          />
        )}

        {/* Google Maps-style Live Trip ETA Summary Strip */}
        {route && remainingStats.stopsLeft > 0 && (
          <div className="px-gutter">
            <div className="rounded-control bg-surface border border-hairline px-4 py-2.5 flex items-center justify-between gap-2 text-label">
              <span className="font-semibold text-ink">
                {remainingStats.remainingMinutes} min left
              </span>
              <span className="text-ink-muted">
                {(remainingStats.remainingMetres / 1000).toFixed(1)} km · {remainingStats.stopsLeft} stops · Ends ~{remainingStats.finishTime}
              </span>
            </div>
          </div>
        )}

        {/* Selected Side Area (Four Caves) preview card */}
        {selectedSideArea && (
          <div className="px-gutter">
            <div className="rounded-card bg-surface border border-gold p-4 space-y-3 animate-sheet-in">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-label uppercase tracking-[0.08em] text-gold-ink font-medium">
                    {engagementConfig.showFog &&
                    !clearedSideAreas.includes(selectedSideArea.id)
                      ? 'Fogged side alcove'
                      : 'Quiet side alcove'}
                  </p>
                  <h2 className="font-display text-subhead text-ink">
                    {selectedSideArea.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSideAreaId(null)}
                  className="text-label text-ink-muted min-h-[44px] px-2 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <p className="text-body text-ink-muted">
                {selectedSideArea.description}
              </p>
              <div className="flex items-center gap-2">
                {!clearedSideAreas.includes(selectedSideArea.id) ? (
                  <Button
                    variant="primary"
                    fullWidth
                    disabled={clearingFog}
                    onClick={() =>
                      handleClearSideArea(
                        selectedSideArea.id,
                        selectedSideArea.artifactId,
                      )
                    }
                  >
                    {engagementConfig.showFog
                      ? `Explore & clear fog (+${selectedSideArea.points} pts)`
                      : 'Check in at this alcove'}
                  </Button>
                ) : (
                  <Link
                    href={`/visit/stop/${selectedSideArea.artifactId}`}
                    className="w-full min-h-[48px] rounded-control bg-accent text-accent-ink flex items-center justify-center text-body font-medium"
                  >
                    Read artifact notes
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        {/* THE OFFER CARD — Appears once after Ramses first quest, never blocking the map */}
        <div className="px-gutter">
          <OfferCard />
        </div>

        {/* Peeking Current Stop / Quest Sheet */}
        {currentStop && currentArtifact && (
          <div className="px-gutter">
            <section
              aria-label="Current stop"
              className="rounded-card bg-surface border border-hairline overflow-hidden shadow-soft"
            >
              <div className="aspect-[16/9] w-full bg-surface-alt overflow-hidden relative">
                <img
                  src={currentArtifact.photoUrl}
                  alt={currentArtifact.name}
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-granite/85 text-bone text-label font-medium">
                  Stop {currentStop.order} of {route?.stops.length}
                </span>
              </div>

              <div className="p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-label text-ink-muted">
                    {currentGallery?.name} ·{' '}
                    {currentStop.walkingMinutesFromPrevious > 0
                      ? `${currentStop.walkingMinutesFromPrevious} min walk`
                      : 'Right at the entrance'}
                  </p>
                  <h1 className="font-display text-title text-ink">
                    {currentArtifact.name}
                  </h1>
                </div>

                {engagementConfig.copyDensity !== 'terse' && (
                  <p className="text-body text-ink-muted">
                    {engagementConfig.reframeQuestsAsNotes && currentQuest
                      ? `Look for this: ${currentQuest.objective}`
                      : currentArtifact.shortNote}
                  </p>
                )}

                {engagementConfig.showQuestLayer &&
                  currentQuest &&
                  currentQuest.state !== 'done' && (
                    <div className="rounded-control bg-bg border border-gold/70 p-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Sparkle
                          size={18}
                          weight="regular"
                          className="text-gold-ink shrink-0"
                          aria-hidden="true"
                        />
                        <p className="text-label text-ink truncate">
                          {currentQuest.objective}
                        </p>
                      </div>
                      <span className="text-label font-semibold text-gold-ink shrink-0">
                        +{currentQuest.points}
                      </span>
                    </div>
                  )}

                {/* Single Primary Action */}
                <div className="flex items-center gap-2 pt-1">
                  {currentQuest &&
                  currentQuest.state !== 'done' &&
                  (currentQuest.id === 'quest-ramses-entrance' ||
                    engagementConfig.showQuestLayer) ? (
                    <Button
                      variant="primary"
                      fullWidth
                      onClick={() => router.push(`/visit/quest/${currentQuest.id}`)}
                    >
                      <span>
                        {currentQuest.id === 'quest-ramses-entrance'
                          ? 'Take Ramses entrance photo'
                          : 'Open quest'}
                      </span>
                      <ArrowRight size={18} weight="regular" aria-hidden="true" />
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      fullWidth
                      onClick={() =>
                        router.push(`/visit/stop/${currentArtifact.id}`)
                      }
                    >
                      <span>Open stop & check in</span>
                      <ArrowRight size={18} weight="regular" aria-hidden="true" />
                    </Button>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const targetFloor =
                        GALLERY_POLYGONS[currentStop.galleryId]?.floor ?? 0;
                      setFloor(targetFloor);
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 text-label text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <Compass size={16} weight="regular" aria-hidden="true" />
                    <span>Show on floor {currentGallery?.floor ?? 0}</span>
                  </button>

                  {allStopsVisited && (
                    <Link
                      href="/wrapped"
                      className="min-h-[44px] inline-flex items-center gap-1.5 text-label font-medium text-gold-ink hover:underline"
                    >
                      <CheckCircle size={16} weight="regular" aria-hidden="true" />
                      <span>Open GEM Wrapped</span>
                    </Link>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
      </div>

      <HelpDock
        currentFloor={floor}
        activeFacilityFilter={facilityFilter}
        onSelectFacilityFilter={setFacilityFilter}
        onJumpToFloor={(f) => setFloor(f)}
      />
    </div>
  );
}
