'use client';

import React, { useEffect, useState } from 'react';
import { Printer } from '@phosphor-icons/react';
import { BackBar, Button, QrGraphic, SectionHeading } from '@/components/ui/Primitives';

/**
 * Printable Entrance Desk QR Code (/qr) — Section 12 delivery requirement.
 */
export default function EntranceQrPage() {
  const [url, setUrl] = useState('https://your-gem-your-way.vercel.app/onboarding/theme');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setUrl(`${window.location.origin}/onboarding/theme`);
    }
  }, []);

  return (
    <div className="flex-1 flex flex-col px-gutter py-6 gap-6">
      <div className="print:hidden">
        <BackBar href="/" label="Home" />
      </div>

      <div className="rounded-card bg-surface border border-gold p-6 space-y-5 text-left">
        <SectionHeading
          eyebrow="Grand Egyptian Museum · Entrance Desk"
          title="Scan to start your visit"
          as="h1"
        />
        <p className="text-body text-ink-muted">
          No app download or account required. Choose your look and pace in 20 seconds for a personalised scenic route.
        </p>

        <div className="py-2 flex justify-start">
          <QrGraphic value={url} size={220} />
        </div>

        <p className="text-label text-ink-muted break-all">{url}</p>
      </div>

      <div className="print:hidden">
        <Button variant="primary" fullWidth onClick={() => window.print()}>
          <Printer size={18} weight="regular" aria-hidden="true" />
          <span>Print entrance placard</span>
        </Button>
      </div>
    </div>
  );
}
