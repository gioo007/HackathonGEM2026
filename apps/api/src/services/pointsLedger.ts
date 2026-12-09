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
 * Rejects non-positive / non-finite point grants to protect ledger integrity.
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
  const safePoints = Math.floor(params.points);
  if (!Number.isFinite(safePoints) || safePoints <= 0) {
    return {
      awarded: 0,
      alreadyClaimed: false,
      totalAvailable: getPointsSummary(record).availablePoints,
    };
  }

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
    points_delta: safePoints,
    timestamp: new Date().toISOString(),
  };

  record.ledger.push(event);
  return {
    awarded: safePoints,
    alreadyClaimed: false,
    totalAvailable: getPointsSummary(record).availablePoints,
  };
}

/**
 * Redeems available points for a single-use restaurant/souvenir offer voucher (FR-23).
 * Hardened against negative-point balances and duplicate redemption keys (double-spend).
 */
export function redeemOfferVoucher(
  record: SessionRecord,
  offerId: string,
  idempotencyKey?: string,
): { ok: true; voucher: Voucher; availablePoints: number } | { ok: false; error: string } {
  const offer = SEED_OFFERS.find((o) => o.id === offerId);
  if (!offer) {
    return { ok: false, error: 'Offer not found' };
  }
  if (!Number.isFinite(offer.points_cost) || offer.points_cost <= 0) {
    return { ok: false, error: 'Invalid offer point cost' };
  }

  // Prevent double-spend if client retries the same redemption request with an idempotency key
  const normalizedKey = idempotencyKey?.trim();
  if (normalizedKey) {
    const existingEvent = record.ledger.find((e) => e.idempotency_key === normalizedKey);
    if (existingEvent) {
      return { ok: false, error: 'Redemption request already processed (duplicate idempotency key)' };
    }
  }

  const { availablePoints } = getPointsSummary(record);
  if (availablePoints < offer.points_cost || availablePoints - offer.points_cost < 0) {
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
    idempotency_key: normalizedKey || `redeem:${offer.id}:${codeSuffix}`,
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
 * Simulates souvenir shop / café POS scan marking a single-use voucher as redeemed.
 * Rejects unknown codes (404) and double-use attempts (409).
 */
export function markVoucherUsed(
  record: SessionRecord,
  voucherCode: string,
):
  | { ok: true; voucher: Voucher }
  | { ok: false; status: 404 | 409; error: string } {
  const normalized = voucherCode.trim().toUpperCase();
  const voucher = record.vouchers.find((v) => v.voucher_code.toUpperCase() === normalized);
  if (!voucher) {
    return { ok: false, status: 404, error: 'Voucher not found' };
  }
  if (voucher.redeemed) {
    return { ok: false, status: 409, error: 'Voucher has already been redeemed' };
  }

  voucher.redeemed = true;
  voucher.redeemed_at = new Date().toISOString();
  return { ok: true, voucher };
}

/**
 * FR-24: Automatically calculates tiered post-visit souvenir shop discount from unspent points.
 */
export function calculatePostVisitDiscountPct(unspentPoints: number): number {
  if (unspentPoints >= 100) return 15;
  if (unspentPoints >= 60) return 10;
  if (unspentPoints >= 25) return 5;
  return 0;
}
