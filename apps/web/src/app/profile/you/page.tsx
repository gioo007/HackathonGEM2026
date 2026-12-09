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
import { STRINGS } from '@/lib/strings';
import type { AgeBand, VisitorNeed } from '@/lib/types';

const AGE_BANDS: Array<{ id: AgeBand; label: string }> = [
  { id: 'u12', label: 'Under 12' },
  { id: '12-17', label: '12–17' },
  { id: '18-24', label: '18–24' },
  { id: '25-44', label: '25–44' },
  { id: '45-64', label: '45–64' },
  { id: '65+', label: '65+' },
];

const NEEDS_OPTIONS: Array<{ id: VisitorNeed; label: string }> = [
  { id: 'wheelchair', label: 'Wheelchair' },
  { id: 'stepFree', label: 'Step-free lifts' },
  { id: 'avoidStairs', label: 'Avoid stairs & rest often' },
  { id: 'lowSensory', label: 'Quiet / low-sensory route' },
  { id: 'hearing', label: 'Hearing / visual captions' },
  { id: 'vision', label: 'Vision / tactile stops' },
];

/**
 * Deferred Profile 2/4: Name, Age Band (+1,000), Needs (+2,000) — Total +3,000 pts (Section 5.2.2)
 */
export default function ProfileYouPage() {
  const router = useRouter();
  const {
    visitor,
    updateProfile,
    completeProfileTask,
    effectiveHomeMode,
    levelUpBanner,
    dismissLevelUp,
  } = useJourney();

  const [name, setName] = useState(visitor?.name ?? '');
  const [ageBand, setAgeBand] = useState<AgeBand | undefined>(visitor?.ageBand);
  const [needs, setNeeds] = useState<VisitorNeed[]>(visitor?.needs ?? []);
  const [noSpecialNeeds, setNoSpecialNeeds] = useState(false);
  const [saving, setSaving] = useState(false);
  const [earnedTotal, setEarnedTotal] = useState<number | null>(null);

  const homeHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';

  function toggleNeed(id: VisitorNeed) {
    setNoSpecialNeeds(false);
    setNeeds((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    );
  }

  async function handleSave() {
    setSaving(true);
    await updateProfile({
      name: name.trim() || undefined,
      ageBand,
      needs: noSpecialNeeds ? [] : needs,
    });

    let total = 0;
    if (ageBand) {
      const r1 = await completeProfileTask('age-band');
      total += r1?.pointsAwarded ?? 0;
    }
    if (needs.length > 0 || noSpecialNeeds) {
      const r2 = await completeProfileTask('needs');
      total += r2?.pointsAwarded ?? 0;
    }
    setSaving(false);
    setEarnedTotal(total);
  }

  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-5 gap-6">
      <div className="space-y-6">
        <BackBar
          href={homeHref}
          label="Back to visit"
          right={
            <span className="text-label font-semibold text-gold-ink">
              Up to +3,000 pts
            </span>
          }
        />

        <div className="space-y-2">
          <SectionHeading
            eyebrow="Profile · 2 of 4"
            title={STRINGS.profile.youTitle}
            as="h1"
          />
          <p className="text-body text-ink-muted pt-1">
            {STRINGS.profile.youSubtitle}
          </p>
        </div>

        <LevelUpCard level={levelUpBanner} onDismiss={dismissLevelUp} />

        {/* Optional Name for Cartouche & Wrapped */}
        <div className="space-y-1.5">
          <label htmlFor="visitor-name-input" className="block text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
            First name (optional · shown in your cartouche)
          </label>
          <input
            id="visitor-name-input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Nadia"
            className="w-full min-h-[48px] px-3 rounded-control bg-surface border border-hairline-strong text-body text-ink"
          />
        </div>

        {/* Age band (+1,000 pts) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
              Age band
            </h2>
            <span className="text-label text-gold-ink font-medium">+1,000 pts</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {AGE_BANDS.map((band) => (
              <Chip
                key={band.id}
                selected={ageBand === band.id}
                onClick={() => setAgeBand(band.id)}
              >
                {band.label}
              </Chip>
            ))}
          </div>
        </div>

        {/* Accessibility & Comfort needs (+2,000 pts) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
              Accessibility & comfort
            </h2>
            <span className="text-label text-gold-ink font-medium">+2,000 pts</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {NEEDS_OPTIONS.map((item) => (
              <Chip
                key={item.id}
                selected={!noSpecialNeeds && needs.includes(item.id)}
                onClick={() => toggleNeed(item.id)}
              >
                {item.label}
              </Chip>
            ))}
            <Chip
              selected={noSpecialNeeds}
              onClick={() => {
                setNoSpecialNeeds((v) => !v);
                setNeeds([]);
              }}
            >
              No specific needs
            </Chip>
          </div>

          {needs.includes('lowSensory') && (
            <p className="rounded-control bg-surface border border-secondary p-3 text-label text-ink">
              Quiet route enabled: we avoid the loudest halls and busiest peak windows, with shaded benches every 15 minutes.
            </p>
          )}
        </div>

        {earnedTotal !== null && (
          <div
            role="status"
            className="rounded-card bg-surface border border-gold p-4 space-y-3 animate-sheet-in"
          >
            <div className="flex items-center gap-2 text-ink">
              <CheckCircle size={20} weight="regular" className="text-secondary" aria-hidden="true" />
              <p className="text-body font-medium">
                {earnedTotal > 0
                  ? `+${earnedTotal.toLocaleString()} points added and comfort settings applied.`
                  : 'Saved to your profile.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => router.push('/profile/quiz')}
              >
                Next: Pharaoh quiz (+1,500)
              </Button>
              <Button variant="tertiary" onClick={() => router.push(homeHref)}>
                Map
              </Button>
            </div>
          </div>
        )}
      </div>

      {earnedTotal === null && (
        <div className="space-y-2 pt-2">
          <Button variant="primary" fullWidth disabled={saving} onClick={handleSave}>
            {saving ? 'Saving...' : 'Save & claim points'}
          </Button>
          <Button
            variant="tertiary"
            fullWidth
            onClick={() => router.push('/profile/quiz')}
          >
            Skip for now
          </Button>
        </div>
      )}
    </div>
  );
}
