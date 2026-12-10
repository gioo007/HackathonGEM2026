'use client';

import React from 'react';
import { LinkButton } from '@/components/ui/Primitives';

/**
 * Fallback route — calm museum handbook 404 returning visitors to their plan or start page.
 */
export default function NotFoundPage() {
  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-8 gap-6">
      <div className="space-y-3 pt-4">
        <p className="text-micro text-ink-muted">Grand Egyptian Museum</p>
        <h1 className="font-display text-display text-ink">Page not found</h1>
        <p className="text-body text-ink-muted max-w-[68ch]">
          We could not find that screen. Return to your route plan or the start page to continue your visit.
        </p>
      </div>

      <div className="space-y-2">
        <LinkButton href="/route" variant="primary" fullWidth>
          Back to my plan
        </LinkButton>
        <LinkButton href="/" variant="tertiary" fullWidth>
          Return home
        </LinkButton>
      </div>
    </div>
  );
}
