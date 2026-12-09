import crypto from 'node:crypto';
import {
  SEED_OFFERS,
  type VisitEvent,
  type Voucher,
} from '@gem/shared';
import type { SessionRecord } from '../store/sessionStore.js';

/**
 * OWNER: Backend Dev A (V5 Points Wallet, Idempotent Ledger & Vouchers)
 */
export function getPointsSummary(record: SessionRecord): {
  totalEarned: number;
  availablePoints: number;
} {
  let totalEarned = 0;
  let availablePoints = 0;

  for (const ev of record.ledger) {
    if (ev.points_delta > 0) {
      totalEarned += ev.points_delta;
    }
    availablePoints += ev.points_delta;
  }

  return {
    totalEarned,
    availablePoints: Math.max(0, availablePoints),
  };
}

/**
 * Idempotent points award — double-tapping a quest or rescanning a QR cannot duplicate points (FR-23).
 */
export function awardPointsIdempotent(
  record: SessionRecord,
  params: {
    idempotency_key: string;
    type: Exclude<VisitEvent['type'], 'redeem'>;
    target_id: string;
    points: number;
  },
): { awarded: number; alreadyClaimed: boolean; totalAvailable: number } {
  const existing = record.ledger.find((e) => e.idempotency_key === params.idempotency_key);
  if (existing) {
    return {
      awarded: 0,
      alreadyClaimed: true,
      totalAvailable: getPointsSummary(record).availablePoints,
    };
  }

  const event: VisitEvent = {
    event_id: `ev_${crypto.randomBytes(5).toString('hex')}`,
    idempotency_key: params.idempotency_key,
    session_id: record.session.session_id,
    type: params.type,
    target_id: params.target_id,
    points_delta: params.points,
    timestamp: new Date().toISOString(),
  };

  record.ledger.push(event);
  return {
    awarded: params.points,
    alreadyClaimed: false,
    totalAvailable: getPointsSummary(record).availablePoints,
  };
}

/**
 * Redeems available points for a single-use restaurant/souvenir offer voucher (FR-23).
 */
export function redeemOfferVoucher(
  record: SessionRecord,
  offerId: string,
): { ok: true; voucher: Voucher; availablePoints: number } | { ok: false; error: string } {
  const offer = SEED_OFFERS.find((o) => o.id === offerId);
  if (!offer) {
    return { ok: false, error: 'Offer not found' };
  }

  const { availablePoints } = getPointsSummary(record);
  if (availablePoints < offer.points_cost) {
    return {
      ok: false,
      error: `Insufficient points: need ${offer.points_cost}, have ${availablePoints}`,
    };
  }

  const codeSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const voucher: Voucher = {
    voucher_code: `GEM-${offer.discount_pct}OFF-${codeSuffix}`,
    offer_id: offer.id,
    title: offer.title,
    discount_pct: offer.discount_pct,
    issued_at: new Date().toISOString(),
    redeemed: false,
  };

  const event: VisitEvent = {
    event_id: `ev_${crypto.randomBytes(5).toString('hex')}`,
    idempotency_key: `redeem:${offer.id}:${codeSuffix}`,
    session_id: record.session.session_id,
    type: 'redeem',
    target_id: offer.id,
    points_delta: -offer.points_cost,
    timestamp: new Date().toISOString(),
  };

  record.ledger.push(event);
  record.vouchers.push(voucher);

  return {
    ok: true,
    voucher,
    availablePoints: getPointsSummary(record).availablePoints,
  };
}

/**
 * FR-24: Automatically calculates tiered post-visit souvenir shop discount from unspent points.
 * TODO (Dev A): Wire optional automatic voucher issuance when visitor finishes visit / opens Wrapped.
 */
export function calculatePostVisitDiscountPct(unspentPoints: number): number {
  if (unspentPoints >= 100) return 15;
  if (unspentPoints >= 60) return 10;
  if (unspentPoints >= 25) return 5;
  return 0;
}
