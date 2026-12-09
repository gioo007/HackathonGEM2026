'use client';

import React, { useState } from 'react';
import { CheckCircle, Crown, Gift, Lock } from '@phosphor-icons/react';
import {
  BackBar,
  Button,
  EmptyState,
  ErrorBanner,
  LinkButton,
  QrGraphic,
  SectionHeading,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { VOUCHER_TIERS } from '@/data/seed';
import { getLevelMeta } from '@/lib/api';
import { STRINGS } from '@/lib/strings';

/**
 * Points & Rewards (/rewards) — Section 5.4 #8 & Section 7.
 * Balance derived strictly from append-only ledger, level tier progress,
 * 10k / 14k / 20k museum vouchers rendered with code + QR for the till.
 */
export default function RewardsPage() {
  const {
    visitor,
    events,
    vouchers,
    unlockVoucher,
    effectiveHomeMode,
    errorMessage,
    clearError,
  } = useJourney();

  const [claimingId, setClaimingId] = useState<string | null>(null);
  const balance = visitor?.points ?? 0;
  const levelMeta = getLevelMeta(visitor?.level ?? 'old-kingdom');
  const backHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';

  async function handleUnlock(tierId: string) {
    setClaimingId(tierId);
    await unlockVoucher(tierId);
    setClaimingId(null);
  }

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-6 pb-12">
      <BackBar href={backHref} label="Back to visit" />

      <div className="space-y-2">
        <SectionHeading
          eyebrow="Museum rewards"
          title={STRINGS.rewards.title}
          as="h1"
        />
        <p className="text-body text-ink-muted pt-1">
          {STRINGS.rewards.subtitle}
        </p>
      </div>

      <ErrorBanner message={errorMessage} actionLabel="Dismiss" onAction={clearError} />

      {/* Balance & Level Standing Card */}
      <section className="rounded-card bg-surface border border-gold p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-label uppercase tracking-[0.1em] text-gold-ink font-medium">
              Available standing
            </p>
            <p className="font-display text-[2.25rem] leading-none text-ink tabular-nums">
              {balance.toLocaleString()}{' '}
              <span className="text-subhead text-ink-muted">pts</span>
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-bg border border-gold text-label font-medium text-ink">
            <Crown size={15} weight="regular" className="text-gold-ink" aria-hidden="true" />
            <span>{levelMeta.label}</span>
          </span>
        </div>

        {levelMeta.nextThreshold && (
          <div className="space-y-1.5">
            <div className="h-2 rounded-full bg-surface-alt overflow-hidden">
              <div
                className="h-full bg-gold transition-all duration-quiet"
                style={{
                  width: `${Math.min(100, Math.round((balance / levelMeta.nextThreshold) * 100))}%`,
                }}
              />
            </div>
            <p className="text-label text-ink-muted">
              {(levelMeta.nextThreshold - balance).toLocaleString()} points to next tier
            </p>
          </div>
        )}
      </section>

      {/* Vouchers (10,000 / 14,000 / 20,000 pts + any post-visit thank-you voucher) */}
      <section className="space-y-3" aria-label={STRINGS.rewards.vouchersTitle}>
        <h2 className="font-display text-subhead text-ink">
          {STRINGS.rewards.vouchersTitle}
        </h2>

        {/* Unlocked / post-visit vouchers with QR */}
        {vouchers.map((voucher) => (
          <div
            key={voucher.id}
            className="rounded-card bg-surface border border-gold p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-label font-medium text-secondary">
                  <CheckCircle size={16} weight="regular" aria-hidden="true" />
                  <span>{STRINGS.rewards.redeemedLabel}</span>
                </span>
                <h3 className="font-display text-subhead text-ink">
                  {voucher.title}
                </h3>
                <p className="text-label text-ink-muted">
                  Code: <strong className="text-ink font-semibold">{voucher.code}</strong> · Valid until {voucher.validUntil}
                </p>
              </div>
              <QrGraphic value={`GEM-VOUCHER:${voucher.code}`} size={92} />
            </div>
          </div>
        ))}

        {/* Remaining voucher tiers */}
        <div className="space-y-3">
          {VOUCHER_TIERS.filter(
            (tier) => !vouchers.some((v) => v.id === tier.id),
          ).map((tier) => {
            const eligible = balance >= tier.threshold;
            return (
              <div
                key={tier.id}
                className="rounded-card bg-surface border border-hairline p-4 flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-ink">
                    {eligible ? (
                      <Gift size={17} weight="regular" className="text-gold-ink" aria-hidden="true" />
                    ) : (
                      <Lock size={17} weight="regular" className="text-ink-muted" aria-hidden="true" />
                    )}
                    <span className="font-display text-body font-medium">
                      {tier.title}
                    </span>
                  </div>
                  <p className="text-label text-ink-muted">
                    Requires {tier.threshold.toLocaleString()} points
                  </p>
                </div>

                {eligible ? (
                  <Button
                    variant="primary"
                    disabled={claimingId === tier.id}
                    onClick={() => handleUnlock(tier.id)}
                    className="shrink-0 text-label px-3"
                  >
                    {claimingId === tier.id ? 'Creating...' : STRINGS.rewards.claimCta}
                  </Button>
                ) : (
                  <span className="text-label text-ink-muted shrink-0 tabular-nums">
                    {(tier.threshold - balance).toLocaleString()} away
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Append-only Points Ledger */}
      <section className="space-y-3" aria-label={STRINGS.rewards.ledgerTitle}>
        <h2 className="font-display text-subhead text-ink">
          {STRINGS.rewards.ledgerTitle}
        </h2>

        {events.length === 0 ? (
          <EmptyState
            title="No points recorded yet. Complete the Ramses entrance stop or finish a profile step to start earning."
            action={
              <LinkButton href="/profile/interests" variant="secondary">
                Add interests (+4,000 pts)
              </LinkButton>
            }
          />
        ) : (
          <ul className="divide-y divide-hairline rounded-card bg-surface border border-hairline px-4">
            {events.map((ev) => (
              <li
                key={ev.id}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-body text-ink truncate">{ev.label}</p>
                  <p className="text-label text-ink-muted">
                    {new Date(ev.at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
                <span className="text-body font-medium text-gold-ink tabular-nums shrink-0">
                  +{ev.points.toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
