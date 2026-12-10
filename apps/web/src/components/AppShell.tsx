'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { DevSwitcher } from '@/components/DevSwitcher';
import { OfflineStrip, PointsToast } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';

/**
 * Centered phone-first column shell:
 * Readable at 390px without horizontal scroll, usable at 360px, centered column on desktop.
 * Full-screen 360° panorama routes (/panorama/*) bypass app chrome.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { offline, lastPointsToast } = useJourney();

  if (pathname?.startsWith('/panorama')) {
    return <>{children}</>;
  }

  if (pathname === '/visit') {
    return (
      <div className="w-screen h-[100dvh] bg-bg text-ink relative overflow-hidden flex flex-col">
        <DevSwitcher />
        <OfflineStrip visible={offline} />
        <main className="w-full flex-1 flex flex-col min-w-0 min-h-0">{children}</main>
        <PointsToast toast={lastPointsToast} />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full bg-bg flex justify-center overflow-x-clip">
      <div className="w-full max-w-[430px] min-w-0 min-h-[100dvh] bg-bg text-ink flex flex-col relative overflow-x-clip md:border-x md:border-hairline">
        <DevSwitcher />
        <OfflineStrip visible={offline} />
        <main className="flex-1 flex flex-col min-w-0">{children}</main>
        <PointsToast toast={lastPointsToast} />
      </div>
    </div>
  );
}
