'use client';

import React from 'react';
import Link from 'next/link';
import {
  CaretRight,
  Check,
  Gift,
  Sliders,
  Sparkle,
  X,
} from '@phosphor-icons/react';
import { AvatarEmblem } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { getLevelMeta } from '@/lib/api';
import { STRINGS } from '@/lib/strings';

/**
 * Profile Sheet — accessible at any time from the Visit header.
 * Features cartouche motif around visitor name, 10,000-point profile checklist,
 * rewards access (always reachable here even in Quiet/Curious), settings, and end-of-visit Wrapped.
 */
export function ProfileSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { visitor, engagementConfig, triggerEndOfVisitOffer } = useJourney();
  if (!open) return null;

  const tasks = visitor?.profileTasks ?? [];
  const levelMeta = getLevelMeta(visitor?.level ?? 'old-kingdom');

  const checklistLinks = [
    {
      href: '/profile/interests',
      label: 'Interests & time available',
      points: 4000,
      done: Boolean(tasks.find((t) => t.id === 'interests')?.done),
    },
    {
      href: '/profile/you',
      label: 'You & your needs',
      points: 3000,
      done: Boolean(
        tasks.find((t) => t.id === 'age-band')?.done &&
          tasks.find((t) => t.id === 'needs')?.done,
      ),
    },
    {
      href: '/profile/quiz',
      label: 'Pharaoh quiz',
      points: 1500,
      done: Boolean(tasks.find((t) => t.id === 'pharaoh-quiz')?.done),
    },
    {
      href: '/profile/avatar',
      label: 'Museum avatar',
      points: 1500,
      done: Boolean(tasks.find((t) => t.id === 'avatar')?.done),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-granite/50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={STRINGS.profile.sheetTitle}
    >
      <div className="w-full max-w-[430px] rounded-t-card bg-bg border-t border-hairline p-5 space-y-5 shadow-sheet animate-sheet-in max-h-[88dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AvatarEmblem avatar={visitor?.avatar} size={46} />
            <div className="space-y-1">
              {/* Cartouche motif around visitor name (Section 3) */}
              <div className="gem-cartouche inline-flex items-center px-3 py-0.5">
                <span className="font-display text-body text-ink">
                  {visitor?.name || 'Museum Visitor'}
                </span>
              </div>
              <p className="text-label text-ink-muted">
                {levelMeta.label} · {(visitor?.points ?? 0).toLocaleString()} pts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile sheet"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-ink cursor-pointer"
          >
            <X size={20} weight="regular" aria-hidden="true" />
          </button>
        </div>

        {/* Profile checklist (permanent home of the 10,000-point offer) */}
        <div className="rounded-card bg-surface border border-gold/60 p-4 space-y-3">
          <p className="text-label uppercase tracking-[0.1em] text-gold-ink font-medium">
            {STRINGS.profile.checklistTitle}
          </p>
          <ul className="divide-y divide-hairline">
            {checklistLinks.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onClose}
                  className="py-2.5 flex items-center justify-between gap-2 hover:opacity-80"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                        item.done
                          ? 'bg-gold border-gold text-granite'
                          : 'border-hairline-strong'
                      }`}
                    >
                      {item.done && <Check size={12} weight="bold" aria-hidden="true" />}
                    </span>
                    <span
                      className={`text-body ${
                        item.done ? 'line-through text-ink-muted' : 'text-ink'
                      }`}
                    >
                      {item.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-label text-gold-ink font-medium shrink-0">
                    <span>{item.done ? 'Claimed' : `+${item.points.toLocaleString()}`}</span>
                    <CaretRight size={14} weight="regular" aria-hidden="true" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Direct navigation links */}
        <div className="space-y-2">
          <Link
            href="/rewards"
            onClick={onClose}
            className="flex items-center justify-between min-h-[48px] px-4 rounded-control bg-surface border border-hairline text-body text-ink hover:bg-surface-alt"
          >
            <span className="inline-flex items-center gap-2.5">
              <Gift size={18} weight="regular" aria-hidden="true" />
              <span>Points & vouchers ({(visitor?.points ?? 0).toLocaleString()} pts)</span>
            </span>
            <CaretRight size={16} weight="regular" aria-hidden="true" />
          </Link>

          <Link
            href="/profile/settings"
            onClick={onClose}
            className="flex items-center justify-between min-h-[48px] px-4 rounded-control bg-surface border border-hairline text-body text-ink hover:bg-surface-alt"
          >
            <span className="inline-flex items-center gap-2.5">
              <Sliders size={18} weight="regular" aria-hidden="true" />
              <span>Theme, {engagementConfig.name} mode & text size</span>
            </span>
            <CaretRight size={16} weight="regular" aria-hidden="true" />
          </Link>

          <Link
            href="/wrapped"
            onClick={() => {
              triggerEndOfVisitOffer();
              onClose();
            }}
            className="flex items-center justify-between min-h-[48px] px-4 rounded-control bg-surface border border-hairline text-body text-ink hover:bg-surface-alt"
          >
            <span className="inline-flex items-center gap-2.5">
              <Sparkle size={18} weight="regular" aria-hidden="true" />
              <span>Finish visit & open GEM Wrapped</span>
            </span>
            <CaretRight size={16} weight="regular" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
