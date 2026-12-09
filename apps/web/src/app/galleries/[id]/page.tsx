'use client';

import React, { use } from 'react';
import Link from 'next/link';
import { Check, Clock, Plus, Wheelchair } from '@phosphor-icons/react';
import { BackBar, Button, SectionHeading } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
import { getCrowdBand } from '@/lib/crowd';

/**
 * Gallery Detail (/galleries/[id]) — Section 5.1 #5.
 * Photo, description, highlight artifacts, and "Add to my route" (pre-onboarding intent).
 */
export default function GalleryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { crowd, pinnedGalleries, pinGallery } = useJourney();

  const gallery = SEED_GALLERIES.find((g) => g.id === id) ?? SEED_GALLERIES[0]!;
  const artifacts = SEED_ARTIFACTS.filter((a) => a.galleryId === gallery.id);
  const heroArt = artifacts[0] ?? SEED_ARTIFACTS[0]!;
  const band = getCrowdBand(crowd?.galleries[gallery.id]?.occupancy);
  const isPinned = pinnedGalleries.includes(gallery.id);

  return (
    <div className="flex-1 flex flex-col pb-10">
      <div className="px-gutter pt-4 pb-2">
        <BackBar href="/galleries" label="All galleries" />
      </div>

      <div className="aspect-[16/10] w-full bg-surface-alt overflow-hidden">
        <img
          src={heroArt.photoUrl}
          alt={gallery.name}
          className="w-full h-full object-cover"
        />
      </div>

      <div className="px-gutter py-5 space-y-5">
        <div className="space-y-2">
          <div className="flex items-center gap-3 text-label text-ink-muted">
            <span>Floor {gallery.floor === 0 ? 'Ground' : gallery.floor}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Clock size={14} weight="regular" aria-hidden="true" />
              {gallery.typicalMinutes} min
            </span>
            <span>·</span>
            <span>{band.label} crowd</span>
          </div>
          <SectionHeading title={gallery.name} as="h1" />
          <p className="text-body text-ink pt-1">{gallery.description}</p>
        </div>

        {/* Accessibility Note */}
        <div className="rounded-control bg-surface border border-hairline p-3.5 flex items-start gap-2.5 text-label text-ink">
          <Wheelchair size={18} weight="regular" className="text-secondary shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            {gallery.accessibility.sensoryNote ??
              'Step-free access with bench seating available.'}
          </span>
        </div>

        {/* One primary action: Add to my route */}
        <Button
          variant={isPinned ? 'secondary' : 'primary'}
          fullWidth
          onClick={() => pinGallery(gallery.id)}
        >
          {isPinned ? (
            <>
              <Check size={18} weight="bold" aria-hidden="true" />
              <span>Added to my route intent</span>
            </>
          ) : (
            <>
              <Plus size={18} weight="regular" aria-hidden="true" />
              <span>Add to my route</span>
            </>
          )}
        </Button>

        {/* Highlight Artifacts */}
        <section className="space-y-3 pt-2">
          <h2 className="font-display text-subhead text-ink">
            Highlight objects inside
          </h2>
          <ul className="space-y-3">
            {artifacts.map((art) => (
              <li key={art.id}>
                <Link
                  href={`/visit/stop/${art.id}`}
                  className="flex items-center gap-3 rounded-card bg-surface border border-hairline p-3 hover:border-gold"
                >
                  <div className="w-20 h-16 rounded-control bg-surface-alt overflow-hidden shrink-0">
                    <img
                      src={art.photoUrl}
                      alt={art.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-display text-body text-ink font-medium truncate">
                      {art.name}
                    </p>
                    <p className="text-label text-ink-muted line-clamp-2">
                      {art.shortNote}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
