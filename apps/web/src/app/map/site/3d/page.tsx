'use client';

import React from 'react';
import Link from 'next/link';
import { Camera, Compass } from '@phosphor-icons/react';
import { BackBar, LinkButton, SectionHeading } from '@/components/ui/Primitives';
import { getValidPinnedPanoramas } from '@/lib/panoramas';

/**
 * 360° Preview Directory (/map/site/3d) — Powered directly by the real Pannellum 360°
 * panoramas from panoramas.manifest.json (zero three.js overhead on mobile).
 */
export default function Site3DPage() {
  const panoramas = getValidPinnedPanoramas();

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-5 pb-10">
      <BackBar href="/map/site" label="Site map" />

      <div className="space-y-2">
        <SectionHeading
          eyebrow="360° Museum Preview"
          title="Walk the spaces before you arrive"
          as="h1"
        />
        <p className="text-body text-ink-muted pt-1">
          Tap any area below to open a full-screen 360° panoramic view and step between connected museum halls.
        </p>
      </div>

      <ul className="space-y-3">
        {panoramas.map((pano) => (
          <li key={pano.id}>
            <Link
              href={`/panorama/${pano.id}?from=${encodeURIComponent('/map/site/3d')}`}
              className="block rounded-card bg-surface border border-hairline overflow-hidden hover:border-gold transition-colors duration-quiet"
            >
              <div className="aspect-[2/1] w-full bg-surface-alt overflow-hidden relative">
                <img
                  src={pano.thumbPath}
                  alt={pano.title}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-full bg-granite/90 border border-gold text-bone text-[12px] font-medium inline-flex items-center gap-1.5">
                  <Camera size={13} weight="regular" aria-hidden="true" />
                  <span>360° view · Floor {pano.floor === 0 ? 'Ground' : pano.floor}</span>
                </span>
              </div>
              <div className="p-4 space-y-1">
                <h2 className="font-display text-subhead text-ink">{pano.title}</h2>
                <p className="text-label text-ink-muted line-clamp-2">{pano.description}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <div className="pt-2">
        <LinkButton href="/onboarding/theme" variant="primary" fullWidth>
          <Compass size={18} weight="regular" aria-hidden="true" />
          <span>Do the 20-second setup now</span>
        </LinkButton>
      </div>
    </div>
  );
}
