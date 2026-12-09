'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ChatCircleText,
  Compass,
  MapTrifold,
  QrCode,
  UserCircle,
} from '@phosphor-icons/react';
import { ProfileSheet } from '@/components/ProfileSheet';
import { AvatarEmblem } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { getLevelMeta } from '@/lib/api';

/**
 * Visit top bar shared across /visit and /visit/quests.
 * Quiet & Curious: clean, no points or avatar clutter.
 * Playful: shows avatar, points link to /rewards, XP bar, and one-tap switch between Quests & Map.
 */
export function VisitHeader({ activeScreen }: { activeScreen: 'map' | 'quests' }) {
  const [profileOpen, setProfileOpen] = useState(false);
  const { visitor, engagementConfig } = useJourney();
  const levelMeta = getLevelMeta(visitor?.level ?? 'old-kingdom');

  return (
    <>
      <header className="sticky top-0 z-20 bg-bg border-b border-hairline px-gutter py-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {engagementConfig.showAvatarHeader ? (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                aria-label="Open visitor profile"
                className="cursor-pointer rounded-full shrink-0"
              >
                <AvatarEmblem avatar={visitor?.avatar} size={38} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                aria-label="Open visitor profile"
                className="min-w-[44px] min-h-[44px] rounded-control bg-surface border border-hairline flex items-center justify-center text-ink cursor-pointer shrink-0"
              >
                <UserCircle size={22} weight="regular" aria-hidden="true" />
              </button>
            )}

            <div className="min-w-0">
              {engagementConfig.showPointsHeader ? (
                <Link href="/rewards" className="block group">
                  <p className="text-[11px] uppercase tracking-[0.06em] text-gold-ink font-medium leading-tight truncate">
                    {levelMeta.label}
                  </p>
                  <p className="font-display text-body text-ink font-medium leading-tight whitespace-nowrap group-hover:underline">
                    {(visitor?.points ?? 0).toLocaleString()} pts
                  </p>
                </Link>
              ) : (
                <div>
                  <p className="font-display text-body text-ink leading-tight truncate">
                    Your GEM
                  </p>
                  <p className="text-[12px] text-ink-muted leading-tight truncate">
                    {engagementConfig.name} mode
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {engagementConfig.showQuestLayer && (
              <Link
                href={activeScreen === 'quests' ? '/visit' : '/visit/quests'}
                className="min-h-[44px] px-2.5 rounded-control bg-surface border border-hairline text-label font-medium text-ink inline-flex items-center gap-1 whitespace-nowrap"
              >
                {activeScreen === 'quests' ? (
                  <>
                    <MapTrifold size={16} weight="regular" aria-hidden="true" />
                    <span>Map</span>
                  </>
                ) : (
                  <>
                    <Compass size={16} weight="regular" aria-hidden="true" />
                    <span>Quests</span>
                  </>
                )}
              </Link>
            )}

            <Link
              href="/visit/scan"
              aria-label="Scan artifact QR code"
              className="min-w-[44px] min-h-[44px] rounded-control bg-surface border border-hairline text-ink flex items-center justify-center shrink-0"
            >
              <QrCode size={18} weight="regular" aria-hidden="true" />
            </Link>

            <Link
              href="/visit/ask"
              aria-label="Ask AI to adjust route"
              className="min-h-[44px] px-2.5 rounded-control bg-surface border border-hairline-strong text-label font-medium text-ink inline-flex items-center gap-1 whitespace-nowrap"
            >
              <ChatCircleText size={16} weight="regular" aria-hidden="true" />
              <span>Ask AI</span>
            </Link>
          </div>
        </div>

        {engagementConfig.showPointsHeader && (
          <div className="h-1.5 w-full rounded-full bg-surface-alt overflow-hidden">
            <div
              className="h-full bg-gold transition-all duration-quiet"
              style={{
                width: `${Math.min(100, Math.max(6, ((visitor?.points ?? 0) / (levelMeta.nextThreshold ?? 20000)) * 100))}%`,
              }}
            />
          </div>
        )}
      </header>

      <ProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
}
