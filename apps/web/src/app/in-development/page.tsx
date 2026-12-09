'use client';

import React, { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Compass, Wrench } from '@phosphor-icons/react';
import { BackBar, Button, LinkButton, SectionHeading } from '@/components/ui/Primitives';

function InDevelopmentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const feature = searchParams.get('feature');
  const from = searchParams.get('from') || '/visit';

  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-5 gap-6">
      <div className="space-y-6">
        <BackBar href={from} label="Back" />

        <div className="rounded-card bg-surface border border-hairline p-6 space-y-4">
          <div className="w-11 h-11 rounded-control bg-bg border border-gold flex items-center justify-center text-gold-ink">
            <Wrench size={22} weight="regular" aria-hidden="true" />
          </div>

          <SectionHeading
            eyebrow={feature || 'Coming soon'}
            title="Still in development"
            as="h1"
          />

          <p className="text-body text-ink-muted pt-1 max-w-[55ch]">
            This part of Your GEM, Your Way is still in development and will be unlocked in an upcoming release.
          </p>
        </div>
      </div>

      <div className="space-y-2 pb-4">
        <Button variant="primary" fullWidth onClick={() => router.back()}>
          Go back
        </Button>
        <LinkButton href="/visit" variant="secondary" fullWidth>
          <Compass size={18} weight="regular" aria-hidden="true" />
          <span>Return to museum navigation</span>
        </LinkButton>
      </div>
    </div>
  );
}

export default function InDevelopmentPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center p-gutter text-body text-ink-muted">
          Still in development...
        </div>
      }
    >
      <InDevelopmentContent />
    </Suspense>
  );
}
