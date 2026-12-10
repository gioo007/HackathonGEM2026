'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle, Lock } from '@phosphor-icons/react';
import {
  AvatarEmblem,
  BackBar,
  Button,
  LevelUpCard,
  SectionHeading,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { AVATAR_CATALOG } from '@/data/seed';
import { STRINGS } from '@/lib/strings';

/**
 * Deferred Profile 4/4: Avatar Editor — Headdress, 6 colours, 1 accessory (+1,500 pts).
 * Locked items show their point threshold (1,000 / 3,000 / 6,000 / 12,000). No purchases.
 */
export default function ProfileAvatarPage() {
  const router = useRouter();
  const {
    visitor,
    updateProfile,
    completeProfileTask,
    effectiveHomeMode,
    levelUpBanner,
    dismissLevelUp,
  } = useJourney();

  const points = visitor?.points ?? 0;
  const [headdress, setHeaddress] = useState(visitor?.avatar?.headdress ?? 'nemes');
  const [colour, setColour] = useState(visitor?.avatar?.colour ?? 'lapis');
  const [accessory, setAccessory] = useState(visitor?.avatar?.accessory ?? 'ankh');
  const [savedAward, setSavedAward] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);

  const homeHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';

  async function handleSave() {
    setSaving(true);
    const unlocked = [
      ...AVATAR_CATALOG.headdresses.filter((h) => points >= h.unlockAt).map((h) => h.id),
      ...AVATAR_CATALOG.accessories.filter((a) => points >= a.unlockAt).map((a) => a.id),
    ];
    await updateProfile({
      avatar: { headdress, colour, accessory, unlocked },
    });
    const res = await completeProfileTask('avatar');
    setSaving(false);
    setSavedAward(res?.pointsAwarded ?? 0);
  }

  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-5 gap-6">
      <div className="space-y-6">
        <BackBar
          href={homeHref}
          label="Back to visit"
          right={
            <span className="text-label font-semibold text-gold-ink">
              +1,500 pts
            </span>
          }
        />

        <div className="space-y-2">
          <SectionHeading
            eyebrow="Profile · 4 of 4"
            title={STRINGS.profile.avatarTitle}
            as="h1"
          />
          <p className="text-body text-ink-muted pt-1">
            {STRINGS.profile.avatarSubtitle}
          </p>
        </div>

        <LevelUpCard level={levelUpBanner} onDismiss={dismissLevelUp} />

        {/* Live Emblem Preview */}
        <div className="rounded-card bg-surface border border-hairline p-5 flex items-center gap-4">
          <AvatarEmblem
            avatar={{ headdress, colour, accessory, unlocked: [] }}
            size={72}
          />
          <div className="space-y-1">
            <div className="gem-cartouche inline-flex px-3 py-0.5">
              <span className="font-display text-body text-ink">
                {visitor?.name || 'Museum Visitor'}
              </span>
            </div>
            <p className="text-label text-ink-muted">
              Current balance: {points.toLocaleString()} points
            </p>
          </div>
        </div>

        {/* Headdress */}
        <div className="space-y-2.5">
          <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
            Headdress
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {AVATAR_CATALOG.headdresses.map((item) => {
              const locked = points < item.unlockAt;
              const selected = headdress === item.id;
              return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      if (locked) {
                        setLockedNotice(
                          `${item.label} unlocks at ${item.unlockAt.toLocaleString()} points.`,
                        );
                        return;
                      }
                      setLockedNotice(null);
                      setHeaddress(item.id);
                    }}
                    className={`min-h-[48px] px-3 rounded-control border text-left flex items-center justify-between gap-2 cursor-pointer ${
                      locked
                        ? 'opacity-65 bg-surface text-ink border-hairline'
                        : selected
                          ? 'bg-accent text-accent-ink border-accent'
                          : 'bg-surface text-ink border-hairline'
                    }`}
                  >
                  <span className="text-label font-medium">{item.label}</span>
                  {locked && (
                    <span className="inline-flex items-center gap-1 text-label text-ink-muted tabular-nums">
                      <Lock size={13} weight="regular" aria-hidden="true" />
                      {item.unlockAt.toLocaleString()}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Six museum colours */}
        <div className="space-y-2.5">
          <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
            Palette
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {AVATAR_CATALOG.colours.map((c) => {
              const selected = colour === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setColour(c.id)}
                  className={`min-h-[44px] px-3 rounded-control border flex items-center gap-2 cursor-pointer ${
                    selected
                      ? 'bg-surface border-gold'
                      : 'bg-surface/60 border-hairline'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: c.hex }}
                    aria-hidden="true"
                  />
                  <span className="text-label text-ink">{c.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* One accessory */}
        <div className="space-y-2.5">
          <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
            Accessory
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {AVATAR_CATALOG.accessories.map((item) => {
              const locked = points < item.unlockAt;
              const selected = accessory === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    if (locked) {
                      setLockedNotice(
                        `${item.label} unlocks at ${item.unlockAt.toLocaleString()} points.`,
                      );
                      return;
                    }
                    setLockedNotice(null);
                    setAccessory(item.id);
                  }}
                  className={`min-h-[48px] px-3 rounded-control border text-left flex items-center justify-between gap-2 cursor-pointer ${
                    locked
                      ? 'opacity-65 bg-surface text-ink border-hairline'
                      : selected
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-surface text-ink border-hairline'
                  }`}
                >
                  <span className="text-label font-medium">{item.label}</span>
                  {locked && (
                    <span className="inline-flex items-center gap-1 text-label text-ink-muted tabular-nums">
                      <Lock size={13} weight="regular" aria-hidden="true" />
                      {item.unlockAt.toLocaleString()}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {lockedNotice && (
          <p role="status" className="text-label text-ink-muted border-t border-hairline pt-3">
            {lockedNotice}
          </p>
        )}

        {savedAward !== null && (
          <div
            role="status"
            className="rounded-card bg-surface border border-gold p-4 space-y-3 animate-sheet-in"
          >
            <div className="flex items-center gap-2 text-ink">
              <CheckCircle size={20} weight="regular" className="text-secondary" aria-hidden="true" />
              <p className="text-body font-medium">
                {savedAward > 0
                  ? `+${savedAward.toLocaleString()} points earned! Your emblem is saved.`
                  : 'Emblem updated.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => router.push('/rewards')}
              >
                See your vouchers
              </Button>
              <Button variant="tertiary" onClick={() => router.push(homeHref)}>
                Visit
              </Button>
            </div>
          </div>
        )}
      </div>

      {savedAward === null && (
        <Button variant="primary" fullWidth disabled={saving} onClick={handleSave}>
          {saving ? 'Saving emblem...' : 'Save emblem (+1,500 pts)'}
        </Button>
      )}
    </div>
  );
}
