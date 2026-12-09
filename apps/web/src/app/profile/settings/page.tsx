'use client';

import React from 'react';
import { BackBar, Chip, SectionHeading } from '@/components/ui/Primitives';
import { ENGAGEMENT_LIST } from '@/config/engagement';
import { THEME_LIST } from '@/config/themes';
import { useJourney } from '@/context/JourneyContext';
import { STRINGS } from '@/lib/strings';
import type { TextScale } from '@/lib/types';

/**
 * Profile Settings (/profile/settings) — Free, not part of 10,000-pt total.
 * Controls Theme, Engagement, Home Screen override (only when Playful is active),
 * Text Size (3 steps, persisted), and Reduced Motion.
 */
export default function ProfileSettingsPage() {
  const {
    theme,
    setTheme,
    engagement,
    setEngagement,
    engagementConfig,
    effectiveHomeMode,
    setHomeModeOverride,
    textScale,
    setTextScale,
    reducedMotion,
    setReducedMotion,
  } = useJourney();

  const backHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-6">
      <BackBar href={backHref} label="Back to visit" />

      <SectionHeading
        eyebrow="Display & pace"
        title={STRINGS.profile.settingsTitle}
        as="h1"
      />

      {/* Theme */}
      <section className="space-y-2.5">
        <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
          Theme (visual look only)
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {THEME_LIST.map((item) => (
            <Chip
              key={item.id}
              selected={theme === item.id}
              onClick={() => setTheme(item.id)}
              className="justify-center"
            >
              {item.name}
            </Chip>
          ))}
        </div>
      </section>

      {/* Engagement */}
      <section className="space-y-2.5">
        <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
          How much the app talks to you
        </h2>
        <div className="space-y-2">
          {ENGAGEMENT_LIST.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={engagement === item.id}
              onClick={() => setEngagement(item.id)}
              className={`w-full text-left rounded-card p-4 border cursor-pointer ${
                engagement === item.id
                  ? 'bg-surface border-gold'
                  : 'bg-surface/60 border-hairline'
              }`}
            >
              <p className="font-display text-subhead text-ink">{item.name}</p>
              <p className="text-label text-ink-muted">{item.oneLine}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Home screen override — ONLY shown when Playful quest layer is on (Section 4.2) */}
      {engagementConfig.showQuestLayer && (
        <section className="space-y-2.5">
          <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
            Home screen
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <Chip
              selected={effectiveHomeMode === 'quests'}
              onClick={() => setHomeModeOverride('quests')}
              className="justify-center"
            >
              Quests first
            </Chip>
            <Chip
              selected={effectiveHomeMode === 'map'}
              onClick={() => setHomeModeOverride('map')}
              className="justify-center"
            >
              Map first
            </Chip>
          </div>
        </section>
      )}

      {/* Text size control (3 steps, persists — Section 8) */}
      <section className="space-y-2.5">
        <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
          Text size
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['normal', 'Standard'],
              ['large', 'Large'],
              ['xlarge', 'Extra large'],
            ] as Array<[TextScale, string]>
          ).map(([id, label]) => (
            <Chip
              key={id}
              selected={textScale === id}
              onClick={() => setTextScale(id)}
              className="justify-center"
            >
              {label}
            </Chip>
          ))}
        </div>
      </section>

      {/* Motion toggle */}
      <section className="space-y-2.5">
        <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
          Motion
        </h2>
        <label className="flex items-center justify-between gap-3 rounded-card bg-surface border border-hairline p-4 cursor-pointer">
          <div>
            <p className="text-body font-medium text-ink">Reduce motion</p>
            <p className="text-label text-ink-muted">
              Turns off slide transitions and pin animations.
            </p>
          </div>
          <input
            type="checkbox"
            checked={reducedMotion}
            onChange={(e) => setReducedMotion(e.target.checked)}
            className="w-5 h-5 accent-lapis"
          />
        </label>
      </section>
    </div>
  );
}
