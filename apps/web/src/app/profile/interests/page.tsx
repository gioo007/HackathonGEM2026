'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle } from '@phosphor-icons/react';
import {
  BackBar,
  Button,
  Chip,
  LevelUpCard,
  SectionHeading,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { INTEREST_OPTIONS } from '@/data/seed';
import { STRINGS } from '@/lib/strings';

const TIME_OPTIONS = [
  { minutes: 60, label: '1 hour' },
  { minutes: 90, label: '1.5 hours' },
  { minutes: 120, label: '2 hours' },
  { minutes: 180, label: '3 hours' },
];

/**
 * Deferred Profile 1/4: Interests & Time Available — Pays 4,000 points (Section 5.2.2)
 */
export default function ProfileInterestsPage() {
  const router = useRouter();
  const {
    visitor,
    updateProfile,
    completeProfileTask,
    effectiveHomeMode,
    levelUpBanner,
    dismissLevelUp,
  } = useJourney();

  const [selectedInterests, setSelectedInterests] = useState<string[]>(
    visitor?.interests ?? ['highlights'],
  );
  const [minutes, setMinutes] = useState<number>(
    visitor?.timeAvailableMinutes ?? 120,
  );
  const [saving, setSaving] = useState(false);
  const [awarded, setAwarded] = useState<number | null>(null);

  const alreadyClaimed = Boolean(
    visitor?.profileTasks?.find((t) => t.id === 'interests')?.done,
  );
  const homeHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';

  function toggleInterest(id: string) {
    setSelectedInterests((cur) =>
      cur.includes(id)
        ? cur.length > 1
          ? cur.filter((x) => x !== id)
          : cur
        : [...cur, id],
    );
  }

  async function handleSave() {
    setSaving(true);
    await updateProfile({
      interests: selectedInterests,
      timeAvailableMinutes: minutes,
    });
    const res = await completeProfileTask('interests');
    setSaving(false);
    setAwarded(res?.pointsAwarded ?? 0);
  }

  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-5 gap-6">
      <div className="space-y-6">
        <BackBar
          href={homeHref}
          label="Back to visit"
          right={
            <span className="text-label font-semibold text-gold-ink">
              {alreadyClaimed ? 'Claimed' : '+4,000 pts'}
            </span>
          }
        />

        <div className="space-y-2">
          <SectionHeading
            eyebrow="Profile · 1 of 4"
            title={STRINGS.profile.interestsTitle}
            as="h1"
          />
          <p className="text-body text-ink-muted pt-1">
            {STRINGS.profile.interestsSubtitle}
          </p>
        </div>

        <LevelUpCard level={levelUpBanner} onDismiss={dismissLevelUp} />

        {/* Interest chips */}
        <div className="space-y-3">
          <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
            Topics
          </h2>
          <div className="flex flex-wrap gap-2">
            {INTEREST_OPTIONS.map((opt) => (
              <Chip
                key={opt.id}
                selected={selectedInterests.includes(opt.id)}
                onClick={() => toggleInterest(opt.id)}
              >
                {opt.label}
              </Chip>
            ))}
          </div>
        </div>

        {/* Time available */}
        <div className="space-y-3">
          <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
            Time available today
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {TIME_OPTIONS.map((opt) => (
              <Chip
                key={opt.minutes}
                selected={minutes === opt.minutes}
                onClick={() => setMinutes(opt.minutes)}
                className="justify-center"
              >
                {opt.label}
              </Chip>
            ))}
          </div>
        </div>

        {awarded !== null && (
          <div
            role="status"
            className="rounded-card bg-surface border border-gold p-4 space-y-3 animate-sheet-in"
          >
            <div className="flex items-center gap-2 text-ink">
              <CheckCircle size={20} weight="regular" className="text-secondary" aria-hidden="true" />
              <p className="text-body font-medium">
                {awarded > 0
                  ? `+${awarded.toLocaleString()} points earned and your route has been updated.`
                  : 'Your route preferences are updated.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => router.push('/profile/you')}
              >
                Next: You & needs (+3,000)
              </Button>
              <Button
                variant="tertiary"
                onClick={() => router.push(homeHref)}
              >
                Map
              </Button>
            </div>
          </div>
        )}
      </div>

      {awarded === null && (
        <div className="space-y-2 pt-2">
          <Button variant="primary" fullWidth disabled={saving} onClick={handleSave}>
            {saving
              ? 'Updating route...'
              : alreadyClaimed
                ? 'Save & update route'
                : 'Save interests (+4,000 pts)'}
          </Button>
          <Button
            variant="tertiary"
            fullWidth
            onClick={() => router.push('/profile/you')}
          >
            Skip for now
          </Button>
        </div>
      )}
    </div>
  );
}
