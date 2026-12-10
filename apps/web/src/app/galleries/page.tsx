'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Check,
  Clock,
  List,
  MapTrifold,
  Wheelchair,
} from '@phosphor-icons/react';
import { IndoorFloorplan } from '@/components/IndoorFloorplan';
import { BackBar, LinkButton, SectionHeading } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
import { getCrowdBand } from '@/lib/crowd';
import type { Floor } from '@/lib/types';

/**
 * Museum Map & Galleries (/galleries) — Section 5.1 #5.
 * Browsable without profile. Supports List + Map view, crowd badges, and pinning galleries.
 */
function GalleriesPageContent() {
  const searchParams = useSearchParams();
  const { crowd, route, pinnedGalleries } = useJourney();
  const [viewMode, setViewMode] = useState<'list' | 'map'>(() =>
    searchParams.get('view') === 'map' ? 'map' : 'list',
  );
  const [floorFilter, setFloorFilter] = useState<'all' | Floor>('all');
  const [mapFloor, setMapFloor] = useState<Floor>(0);

  useEffect(() => {
    if (searchParams.get('view') === 'map') {
      setViewMode('map');
    }
  }, [searchParams]);

  const visibleGalleries =
    floorFilter === 'all'
      ? SEED_GALLERIES
      : SEED_GALLERIES.filter((g) => g.floor === floorFilter);

  return (
    <div className="flex-1 flex flex-col py-5 gap-5 pb-10">
      <div className="px-gutter space-y-4">
        <BackBar
          href="/"
          label="Home"
          right={
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === 'list' ? 'map' : 'list'))}
              aria-pressed={viewMode === 'map'}
              className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline-strong text-label font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
            >
              {viewMode === 'list' ? (
                <>
                  <MapTrifold size={17} weight="regular" aria-hidden="true" />
                  <span>Map</span>
                </>
              ) : (
                <>
                  <List size={17} weight="regular" aria-hidden="true" />
                  <span>List</span>
                </>
              )}
            </button>
          }
        />

        <SectionHeading
          eyebrow="Explore the collection"
          title="Galleries & floorplan"
          as="h1"
        />
      </div>

      {viewMode === 'map' ? (
        <IndoorFloorplan
          route={route}
          floor={mapFloor}
          onFloorChange={setMapFloor}
          activeFacilityFilter={null}
          returnPath="/galleries"
          onSelectArtifact={(artId) => {
            const art = SEED_ARTIFACTS.find((a) => a.id === artId);
            if (art) window.location.href = `/galleries/${art.galleryId}`;
          }}
        />
      ) : (
        <div className="px-gutter space-y-4">
          {/* Floor filter chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(
              [
                ['all', 'All floors'],
                [0, 'Ground'],
                [1, 'Level 1'],
                [2, 'Level 2'],
              ] as Array<['all' | Floor, string]>
            ).map(([val, label]) => (
              <button
                key={String(val)}
                type="button"
                aria-pressed={floorFilter === val}
                onClick={() => setFloorFilter(val)}
                className={`min-h-[40px] px-3.5 rounded-control border text-label font-medium whitespace-nowrap cursor-pointer ${
                  floorFilter === val
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-surface text-ink border-hairline'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Gallery Cards */}
          <ul className="space-y-3">
            {visibleGalleries.map((gal) => {
              const band = getCrowdBand(crowd?.galleries[gal.id]?.occupancy);
              const pinned = pinnedGalleries.includes(gal.id);
              const coverArt = SEED_ARTIFACTS.find(
                (a) => a.id === gal.highlightArtifactIds[0],
              );

              return (
                <li key={gal.id}>
                  <Link
                    href={`/galleries/${gal.id}`}
                    className="block rounded-card bg-surface border border-hairline overflow-hidden hover:border-gold transition-colors duration-quiet"
                  >
                    {coverArt && (
                      <div className="aspect-[16/8] w-full bg-surface-alt overflow-hidden">
                        <img
                          src={coverArt.photoUrl}
                          alt={gal.name}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-label">
                        <span className="text-ink-muted">
                          Floor {gal.floor === 0 ? 'Ground' : gal.floor} ·{' '}
                          <Clock size={13} className="inline -mt-0.5" aria-hidden="true" />{' '}
                          {gal.typicalMinutes} min
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-pill text-label font-medium border ${
                            band.isBusy
                              ? 'border-warn text-warn bg-bg'
                              : 'border-hairline text-ink bg-bg'
                          }`}
                        >
                          {band.label}
                        </span>
                      </div>

                      <h2 className="font-display text-subhead text-ink">
                        {gal.name}
                      </h2>
                      <p className="text-label text-ink-muted">{gal.description}</p>

                      <div className="flex items-center justify-between pt-1 text-label text-ink-muted">
                        <span className="inline-flex items-center gap-1">
                          <Wheelchair size={14} weight="regular" aria-hidden="true" />
                          <span>
                            {gal.accessibility.stepFree ? 'Step-free' : 'Stairs'}
                            {gal.accessibility.quiet ? ' · Quiet' : ''}
                          </span>
                        </span>
                        {pinned && (
                          <span className="inline-flex items-center gap-1 text-gold-ink font-medium">
                            <Check size={13} weight="bold" aria-hidden="true" />
                            Added to route
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="px-gutter pt-2">
        <LinkButton href="/onboarding/theme" variant="primary" fullWidth>
          Plan my visit
        </LinkButton>
      </div>
    </div>
  );
}

export default function GalleriesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-body text-ink-muted">Loading galleries…</div>}>
      <GalleriesPageContent />
    </Suspense>
  );
}
