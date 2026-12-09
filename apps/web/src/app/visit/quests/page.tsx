'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Camera,
  Check,
  Lock,
  MapPin,
  QrCode,
  Question,
} from '@phosphor-icons/react';
import { HelpDock } from '@/components/HelpDock';
import { OfferCard } from '@/components/OfferCard';
import { VisitHeader } from '@/components/VisitHeader';
import {
  Button,
  LevelUpCard,
  LoadingSkeleton,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { SIDE_AREAS } from '@/data/floorplan';
import { SEED_ARTIFACTS } from '@/data/seed';
import type { Quest } from '@/lib/types';

/**
 * Quest-first Visit Home (/visit/quests) — Default home screen in Playful mode (Section 5.4 #2).
 * Current objective in a large card, OfferCard right after Ramses quest, next 3 objectives below.
 */
export default function VisitQuestsPage() {
  const router = useRouter();
  const {
    ready,
    route,
    quests,
    clearedSideAreas,
    ensureRoute,
    levelUpBanner,
    dismissLevelUp,
  } = useJourney();

  useEffect(() => {
    if (ready && !route) {
      ensureRoute();
    }
  }, [ready, route, ensureRoute]);

  const activeQuest =
    quests.find((q) => q.state === 'active') ??
    quests.find((q) => q.state !== 'done') ??
    null;

  const upcomingQuests = quests
    .filter((q) => q.id !== activeQuest?.id && q.state !== 'done')
    .slice(0, 3);

  const completedCount = quests.filter((q) => q.state === 'done').length;

  function QuestIcon({ type }: { type: Quest['type'] }) {
    if (type === 'photo') return <Camera size={18} weight="regular" aria-hidden="true" />;
    if (type === 'scan') return <QrCode size={18} weight="regular" aria-hidden="true" />;
    if (type === 'puzzle') return <Question size={18} weight="regular" aria-hidden="true" />;
    return <MapPin size={18} weight="regular" aria-hidden="true" />;
  }

  return (
    <div className="flex-1 flex flex-col pb-28">
      <VisitHeader activeScreen="quests" />

      <div className="px-gutter py-5 space-y-6">
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="font-display text-title text-ink gem-double-rule">
            Your quest chain
          </h1>
          <span className="text-label text-ink-muted shrink-0">
            {completedCount} of {quests.length} done
          </span>
        </div>

        <LevelUpCard level={levelUpBanner} onDismiss={dismissLevelUp} />

        {/* THE MONEY-SHOT OFFER CARD right after Ramses quest */}
        <OfferCard />

        {!route ? (
          <LoadingSkeleton rows={3} />
        ) : activeQuest ? (
          <section
            aria-label="Current objective"
            className="rounded-card bg-surface border border-gold overflow-hidden shadow-soft"
          >
            {activeQuest.artifactId && (
              <div className="aspect-[16/8] w-full bg-surface-alt overflow-hidden">
                <img
                  src={
                    SEED_ARTIFACTS.find((a) => a.id === activeQuest.artifactId)
                      ?.photoUrl ?? '/images/ramses-ii.jpg'
                  }
                  alt={activeQuest.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-label uppercase tracking-[0.1em] text-gold-ink font-medium">
                  <QuestIcon type={activeQuest.type} />
                  <span>Current objective</span>
                </span>
                <span className="text-label font-semibold text-gold-ink">
                  +{activeQuest.points.toLocaleString()} pts
                </span>
              </div>

              <div className="space-y-1">
                <h2 className="font-display text-title text-ink">
                  {activeQuest.title}
                </h2>
                <p className="text-body text-ink-muted">
                  {activeQuest.objective}
                </p>
              </div>

              <Button
                variant="primary"
                fullWidth
                onClick={() => router.push(`/visit/quest/${activeQuest.id}`)}
              >
                <span>
                  {activeQuest.type === 'photo'
                    ? 'Take photo to complete'
                    : activeQuest.type === 'scan'
                      ? 'Scan plaque code'
                      : 'Start objective'}
                </span>
                <ArrowRight size={18} weight="regular" aria-hidden="true" />
              </Button>
            </div>
          </section>
        ) : (
          <div className="rounded-card bg-surface border border-gold p-5 space-y-3">
            <h2 className="font-display text-title text-ink">
              All main quests complete
            </h2>
            <p className="text-body text-ink-muted">
              Your GEM Wrapped story and souvenir vouchers are ready.
            </p>
            <Button
              variant="primary"
              fullWidth
              onClick={() => router.push('/wrapped')}
            >
              Open GEM Wrapped
            </Button>
          </div>
        )}

        {/* Next 3 objectives */}
        {upcomingQuests.length > 0 && (
          <section className="space-y-3" aria-label="Upcoming quests">
            <h2 className="font-display text-subhead text-ink">Up next</h2>
            <ol className="space-y-2.5">
              {upcomingQuests.map((q) => {
                const isLocked = q.state === 'locked';
                return (
                  <li key={q.id}>
                    <Link
                      href={isLocked ? '/visit/quest/quest-ramses-entrance' : `/visit/quest/${q.id}`}
                      className={`block rounded-card bg-surface border border-hairline p-4 ${
                        isLocked ? 'opacity-75' : 'hover:bg-surface-alt'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-ink">
                            {isLocked ? (
                              <Lock size={16} weight="regular" aria-hidden="true" />
                            ) : (
                              <QuestIcon type={q.type} />
                            )}
                            <span className="font-display text-body font-medium">
                              {q.title}
                            </span>
                          </div>
                          <p className="text-label text-ink-muted">
                            {isLocked
                              ? 'Unlocks right after the Ramses entrance photo.'
                              : q.objective}
                          </p>
                        </div>
                        <span className="text-label font-medium text-gold-ink shrink-0">
                          +{q.points}
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {/* Fogged Side Alcoves (Four Caves) */}
        <section className="space-y-3" aria-label="Hidden side alcoves">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-subhead text-ink">
              Uncharted caves
            </h2>
            <Link
              href="/visit"
              className="text-label text-ink-muted hover:text-ink underline-offset-4 hover:underline"
            >
              See fog on map
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {SIDE_AREAS.map((cave) => {
              const cleared = clearedSideAreas.includes(cave.id);
              return (
                <Link
                  key={cave.id}
                  href={`/visit/stop/${cave.artifactId}?sideArea=${cave.id}`}
                  className="rounded-card bg-surface border border-hairline p-3.5 space-y-1.5 hover:bg-surface-alt"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-label font-medium text-gold-ink">
                      {cave.shortTag}
                    </span>
                    {cleared ? (
                      <Check size={15} weight="bold" className="text-secondary" aria-hidden="true" />
                    ) : (
                      <span className="text-label text-ink-muted">+{cave.points}</span>
                    )}
                  </div>
                  <p className="text-label text-ink leading-snug">
                    {cleared ? cave.name.split('·')[1]?.trim() : 'Fogged alcove · tap to explore'}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      </div>

      <HelpDock />
    </div>
  );
}
