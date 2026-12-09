'use client';

import React from 'react';
import { Compass, Wrench } from '@phosphor-icons/react';
import { LinkButton, SectionHeading } from '@/components/ui/Primitives';

/**
 * Fallback route — renders a clean "Still in development" museum page instead of a bare 404.
 */
export default function NotFoundPage() {
  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-8 gap-6">
      <div className="rounded-card bg-surface border border-hairline p-6 space-y-4">
        <div className="w-11 h-11 rounded-control bg-bg border border-gold flex items-center justify-center text-gold-ink">
          <Wrench size={22} weight="regular" aria-hidden="true" />
        </div>
        <SectionHeading
          eyebrow="Grand Egyptian Museum"
          title="Still in development"
          as="h1"
        />
        <p className="text-body text-ink-muted pt-1">
          This screen is still in development. Head back to your live museum map or start page.
        </p>
      </div>

      <div className="space-y-2">
        <LinkButton href="/visit" variant="primary" fullWidth>
          <Compass size={18} weight="regular" aria-hidden="true" />
          <span>Open museum navigation</span>
        </LinkButton>
        <LinkButton href="/" variant="tertiary" fullWidth>
          Return home
        </LinkButton>
      </div>
    </div>
  );
}
