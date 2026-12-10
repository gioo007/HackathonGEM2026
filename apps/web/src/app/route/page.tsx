'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import {
  Clock,
  Elevator,
  Footprints,
  Info,
  MapPin,
  Sparkle,
  Users,
  Wheelchair,
} from '@phosphor-icons/react';
import {
  AvatarEmblem,
  CrowdStatusBadge,
  ErrorBanner,
  LinkButton,
  LoadingSkeleton,
  SectionHeading,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
import { getLevelMeta } from '@/lib/api';
import { getCrowdBand } from '@/lib/crowd';
import {
  getMotionPermissionState,
  requestMotionAndCompassPermission,
} from '@/lib/sensors';
import { STRINGS } from '@/lib/strings';

/**
 * Route reveal (/route) — renders across ALL 9 Theme x Engagement combinations
 * from config alone (Section 4.2 & 5.3).
 */
export default function RouteRevealPage() {
  const {
    ready,
    visitor,
    route,
    quests,
    engagementConfig,
    effectiveHomeMode,
    ensureRoute,
    errorMessage,
    clearError,
  } = useJourney();

  useEffect(() => {
    if (ready && !route) {
      ensureRoute();
    }
  }, [ready, route, ensureRoute]);

  // Ask for phone motion & compass permission as soon as the route page opens
  // (immediately on mount where allowed, and on the very first tap on iOS Safari).
  useEffect(() => {
    if (getMotionPermissionState() !== 'idle') return;
    void requestMotionAndCompassPermission();

    const onFirstTap = () => {
      if (getMotionPermissionState() === 'idle') {
        void requestMotionAndCompassPermission();
      }
      window.removeEventListener('click', onFirstTap, true);
    };
    window.addEventListener('click', onFirstTap, true);
    return () => {
      window.removeEventListener('click', onFirstTap, true);
    };
  }, []);

  const startHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';
  const levelMeta = getLevelMeta(visitor?.level ?? 'old-kingdom');

  return (
    <div className="flex-1 flex flex-col px-gutter py-6 gap-6">
      {/* Header + Crowd Honesty Badge */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <CrowdStatusBadge status={route?.crowdStatus ?? 'estimated'} />
          <Link
            href="/route/why"
            className="inline-flex items-center gap-1.5 min-h-[44px] text-label text-ink-muted hover:text-ink underline-offset-4 hover:underline"
          >
            <Info size={16} weight="regular" aria-hidden="true" />
            <span>How we built this</span>
          </Link>
        </div>

        <SectionHeading
          eyebrow={STRINGS.museumName}
          title={
            engagementConfig.showQuestLayer
              ? 'Your discovery questline'
              : STRINGS.route.title
          }
          as="h1"
        />
      </div>

      <ErrorBanner
        message={errorMessage}
        actionLabel={STRINGS.common.errorAction}
        onAction={clearError}
      />

      {!route ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          {/* Route Stats Strip */}
          <div className="grid grid-cols-3 gap-2 rounded-card bg-surface border border-hairline p-4">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1 text-ink-muted">
                <Clock size={15} weight="regular" aria-hidden="true" />
                <span className="text-label">Duration</span>
              </div>
              <p className="font-display text-subhead text-ink">
                {route.totalMinutes} min
              </p>
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center gap-1 text-ink-muted">
                <MapPin size={15} weight="regular" aria-hidden="true" />
                <span className="text-label">Stops</span>
              </div>
              <p className="font-display text-subhead text-ink">
                {route.stops.length} stops
              </p>
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center gap-1 text-ink-muted">
                <Footprints size={15} weight="regular" aria-hidden="true" />
                <span className="text-label">Walk</span>
              </div>
              <p className="font-display text-subhead text-ink">
                {(route.walkingMetres / 1000).toFixed(1)} km
              </p>
            </div>
          </div>

          {/* Playful engagement: XP bar & first objective header */}
          {engagementConfig.showQuestLayer && (
            <div className="rounded-card bg-surface border border-gold p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <AvatarEmblem avatar={visitor?.avatar} size={42} />
                  <div>
                    <p className="text-label uppercase tracking-[0.08em] text-gold-ink font-medium">
                      {levelMeta.label}
                    </p>
                    <p className="text-body font-medium text-ink">
                      {(visitor?.points ?? 0).toLocaleString()} points
                    </p>
                  </div>
                </div>
                <span className="text-label text-ink-muted">
                  {quests.filter((q) => q.state === 'done').length}/{quests.length} quests
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface-alt overflow-hidden">
                <div
                  className="h-full bg-gold transition-all duration-quiet"
                  style={{
                    width: `${Math.min(100, Math.max(8, ((visitor?.points ?? 0) / (levelMeta.nextThreshold ?? 20000)) * 100))}%`,
                  }}
                />
              </div>
              <p className="text-label text-ink">
                First objective: Photo with Ramses II at the entrance (+500 points).
              </p>
            </div>
          )}

          {/* Explainer depth driven by engagement config (never duplicates crowd note) */}
          <div className="space-y-3">
            {route.explainer.toLowerCase().includes('busy') ? (
              <>
                {engagementConfig.copyDensity === 'explanatory' && route.explainerLong && (
                  <p className="text-body text-ink max-w-[68ch]">
                    {route.explainerLong.replace(route.explainer, '').trim()}
                  </p>
                )}
                <div className="rounded-control bg-surface border border-warn p-3 flex items-start gap-2.5">
                  <Users
                    size={18}
                    weight="regular"
                    className="text-warn shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p className="text-label text-ink">{route.explainer}</p>
                </div>
              </>
            ) : (
              <p className="text-body text-ink max-w-[68ch]">
                {engagementConfig.copyDensity === 'explanatory'
                  ? route.explainerLong ?? route.explainer
                  : route.explainer}
              </p>
            )}

            {/* Accessibility note when any constraint applied */}
            {route.accessibilityNote && (
              <div className="rounded-control bg-surface border border-secondary p-3 flex items-start gap-2.5">
                <Wheelchair
                  size={18}
                  weight="regular"
                  className="text-secondary shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="text-label text-ink">{route.accessibilityNote}</p>
              </div>
            )}
          </div>

          {/* Primary / Secondary / Tertiary CTA stack — strictly ONE primary action */}
          <div className="space-y-2">
            <LinkButton href={startHref} variant="primary" fullWidth>
              {STRINGS.route.startCta}
            </LinkButton>
            <div className="flex items-center gap-2">
              <LinkButton href="/visit" variant="secondary" className="flex-1 whitespace-nowrap text-label px-3">
                {STRINGS.route.mapCta}
              </LinkButton>
              <LinkButton href="/route/detail" variant="tertiary" className="whitespace-nowrap text-label px-3">
                {STRINGS.route.changeCta}
              </LinkButton>
            </div>
          </div>

          {/* Stops Preview — Google Maps-style Indoor Navigation Timeline */}
          <div className="space-y-3 pt-2">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-subhead text-ink">
                {engagementConfig.showQuestLayer ? 'Quest route & legs' : 'Turn-by-turn stops'}
              </h2>
              <span className="text-label text-ink-muted">
                Ground → Level 1 → Level 2
              </span>
            </div>

            <ol className="space-y-1">
              {route.stops.map((stop, idx) => {
                const artifact = SEED_ARTIFACTS.find((a) => a.id === stop.artifactId);
                const gallery = SEED_GALLERIES.find((g) => g.id === stop.galleryId);
                const prevStop = idx > 0 ? route.stops[idx - 1] : null;
                const prevGallery = prevStop
                  ? SEED_GALLERIES.find((g) => g.id === prevStop.galleryId)
                  : null;
                const floorChanged =
                  prevGallery && gallery && prevGallery.floor !== gallery.floor;
                const quest = quests.find((q) => q.id === stop.questId);
                const crowdBand = getCrowdBand(stop.crowdAtArrival);
                const walkMetres = Math.max(45, stop.walkingMinutesFromPrevious * 65);

                return (
                  <li key={stop.id} className="space-y-1">
                    {/* Walking-leg connector between stops (Google Maps transit style) */}
                    {idx > 0 && (
                      <div className="flex items-center gap-3 pl-5 py-1.5">
                        <span
                          className="w-0.5 h-6 border-l-2 border-dotted border-gold shrink-0"
                          aria-hidden="true"
                        />
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-ink-muted">
                          {floorChanged ? (
                            <span className="inline-flex items-center gap-1 font-medium text-ink">
                              <Elevator size={13} weight="regular" aria-hidden="true" />
                              Panoramic Lift to Floor {gallery.floor === 0 ? 'Ground' : gallery.floor}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <Footprints size={13} weight="regular" aria-hidden="true" />
                              Walk {walkMetres} m ({stop.walkingMinutesFromPrevious} min)
                            </span>
                          )}
                          <span>· Step-free</span>
                        </div>
                      </div>
                    )}

                    <Link
                      href={`/visit/stop/${stop.artifactId}`}
                      className="block rounded-card bg-surface border border-hairline p-4 hover:border-gold transition-colors duration-quiet"
                    >
                      <div className="flex items-start gap-3">
                        <span className="w-7 h-7 rounded-full bg-accent text-accent-ink text-label font-semibold flex items-center justify-center shrink-0 mt-0.5">
                          {stop.order}
                        </span>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-display text-body text-ink font-medium">
                              {artifact?.name ?? stop.artifactId}
                            </span>
                            <span className="text-label text-ink-muted shrink-0 tabular-nums">
                              {stop.startTime}
                            </span>
                          </div>

                          <p className="text-label text-ink-muted">
                            {gallery?.name} · Floor {gallery?.floor === 0 ? 'Ground' : gallery?.floor} · {stop.minutes} min
                            {crowdBand.isBusy ? ' · Busy' : ''}
                          </p>

                          {engagementConfig.showStopReasons && (
                            <p className="text-label text-ink pt-1">
                              {engagementConfig.reframeQuestsAsNotes && quest
                                ? `Look for this: ${quest.objective}`
                                : stop.reason}
                            </p>
                          )}

                          {engagementConfig.showQuestLayer && quest && (
                            <div className="inline-flex items-center gap-1.5 pt-1 text-label font-medium text-gold-ink">
                              <Sparkle size={14} weight="regular" aria-hidden="true" />
                              <span>
                                {quest.title} · +{quest.points} pts
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </div>
        </>
      )}
    </div>
  );
}
