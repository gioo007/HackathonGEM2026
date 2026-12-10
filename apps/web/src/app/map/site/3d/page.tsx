'use client';

import React from 'react';
import Link from 'next/link';
import { Camera } from '@phosphor-icons/react';
import { BackBar, LinkButton } from '@/components/ui/Primitives';
import { getValidPinnedPanoramas } from '@/lib/panoramas';

/**
 * Compact 2-column 360° Preview Directory (/map/site/3d).
 */
export default function Site3DPage() {
  const panoramas = getValidPinnedPanoramas();

  return (
    <div className="flex-1 flex flex-col px-gutter py-4 gap-4 pb-8">
      <BackBar href="/" label="Home" />

      <div>
        <h1 className="font-display text-[1.55rem] leading-tight text-ink">
          360° Preview
        </h1>
        <p className="text-[13px] text-ink-muted mt-0.5">
          Tap any hall to look around.
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-2.5">
        {panoramas.map((pano) => (
          <li key={pano.id}>
            <Link
              href={`/panorama/${pano.id}?from=${encodeURIComponent('/map/site/3d')}`}
              className="block rounded-card bg-surface border border-hairline overflow-hidden hover:border-gold transition-colors duration-quiet h-full"
            >
              <div className="aspect-[16/10] w-full bg-surface-alt overflow-hidden relative">
                <img
                  src={pano.thumbPath}
                  alt={pano.title}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-granite/80 border border-gold/80 text-bone flex items-center justify-center">
                  <Camera size={13} weight="regular" aria-hidden="true" />
                </span>
              </div>
              <div className="p-2.5">
                <p className="text-[13px] font-semibold text-ink leading-snug line-clamp-2">
                  {pano.title.split('—').pop()?.trim() || pano.title}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <div className="pt-1">
        <LinkButton href="/onboarding/theme" variant="primary" fullWidth>
          Plan my visit
        </LinkButton>
      </div>
    </div>
  );
}
