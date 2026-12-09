'use client';

import React, { Suspense, use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CheckCircle,
  Clock,
  Crosshair,
  MapPin,
  QrCode,
  Sparkle,
} from '@phosphor-icons/react';
import { HelpDock } from '@/components/HelpDock';
import { BackBar, Button, ErrorBanner } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { ARTIFACT_CODES, SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
import { STRINGS } from '@/lib/strings';

/**
 * Stop Detail (/visit/stop/[id]) — Section 4.2 & 5.4 #3:
 * Content depth strictly adapts to Quiet / Curious / Playful.
 * Check-in: QR scan primary, GPS secondary (only if permission granted), manual code always available.
 */
function StopDetailContent({ id }: { id: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sideAreaId = searchParams.get('sideArea') ?? undefined;

  const {
    route,
    quests,
    checkedInArtifacts,
    engagementConfig,
    effectiveHomeMode,
    performCheckIn,
    errorMessage,
    clearError,
  } = useJourney();

  const artifact = SEED_ARTIFACTS.find((a) => a.id === id) ?? SEED_ARTIFACTS[0]!;
  const gallery = SEED_GALLERIES.find((g) => g.id === artifact.galleryId);
  const quest = quests.find((q) => q.artifactId === artifact.id);
  const isCheckedIn = checkedInArtifacts.includes(artifact.id);

  const expectedCode =
    Object.entries(ARTIFACT_CODES).find(([, artId]) => artId === artifact.id)?.[0] ??
    '1001';

  const [manualOpen, setManualOpen] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [gpsAvailable, setGpsAvailable] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Only show GPS check-in button when browser has granted geolocation permission (Section 5.4 #3)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('permissions' in navigator)) return;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((status) => {
        if (status.state === 'granted') setGpsAvailable(true);
      })
      .catch(() => undefined);
  }, []);

  const currentIdx = route?.stops.findIndex((s) => s.artifactId === artifact.id) ?? -1;
  const nextStop =
    currentIdx >= 0 && route && currentIdx + 1 < route.stops.length
      ? route.stops[currentIdx + 1]
      : null;
  const nextArtifact = nextStop
    ? SEED_ARTIFACTS.find((a) => a.id === nextStop.artifactId)
    : null;

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCodeError(null);
    if (!codeInput.trim()) {
      setCodeError(`Enter plaque code ${expectedCode} to check in.`);
      return;
    }
    setSubmitting(true);
    const res = await performCheckIn({
      artifactId: artifact.id,
      questId: quest?.id,
      method: 'manual',
      code: codeInput.trim(),
      sideAreaId,
    });
    setSubmitting(false);
    if (!res) {
      setCodeError(`Code not recognised. Plaque code here is ${expectedCode}.`);
      return;
    }
    if (res.firstQuestJustCompleted) {
      router.push(effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit');
    }
  }

  async function handleGpsCheckIn() {
    setSubmitting(true);
    const res = await performCheckIn({
      artifactId: artifact.id,
      questId: quest?.id,
      method: 'gps',
      sideAreaId,
    });
    setSubmitting(false);
    if (res?.firstQuestJustCompleted) {
      router.push(effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit');
    }
  }

  return (
    <div className="flex-1 flex flex-col pb-24">
      <div className="px-gutter pt-3 pb-2">
        <BackBar
          href={effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit'}
          label="Back to visit"
        />
      </div>

      {/* Full-bleed aspect-locked artifact photography */}
      <div className="aspect-[16/10] w-full bg-surface-alt overflow-hidden">
        <img
          src={artifact.photoUrl}
          alt={artifact.name}
          className="w-full h-full object-cover"
        />
      </div>

      <div className="px-gutter py-5 space-y-5">
        <div className="space-y-1.5">
          <p className="text-label uppercase tracking-[0.08em] text-ink-muted">
            {gallery?.name} · {artifact.era}
          </p>
          <h1 className="font-display text-display text-ink gem-double-rule">
            {artifact.name}
          </h1>
          <div className="flex items-center gap-4 pt-1 text-label text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <Clock size={15} weight="regular" aria-hidden="true" />
              {artifact.minutes} min suggested
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin size={15} weight="regular" aria-hidden="true" />
              Floor {gallery?.floor === 0 ? 'Ground' : gallery?.floor}
            </span>
          </div>
        </div>

        <ErrorBanner message={errorMessage} actionLabel="Dismiss" onAction={clearError} />

        {/* Content depth strictly driven by engagement level (Section 4.2) */}
        {engagementConfig.copyDensity === 'terse' && (
          <p className="text-body text-ink max-w-[65ch]">{artifact.shortNote}</p>
        )}

        {engagementConfig.showLongStopNotes && (
          <div className="space-y-4">
            <p className="text-body text-ink max-w-[68ch] leading-relaxed">
              {artifact.longNote ?? artifact.shortNote}
            </p>
            {artifact.whatToLookFor && artifact.whatToLookFor.length > 0 && (
              <div className="rounded-card bg-surface border border-hairline p-4 space-y-2.5">
                <h2 className="font-display text-subhead text-ink">
                  What to look for
                </h2>
                <ul className="space-y-2 list-disc pl-5 text-body text-ink-muted">
                  {artifact.whatToLookFor.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {engagementConfig.showQuestLayer && (
          <div className="space-y-3">
            <p className="text-body text-ink max-w-[65ch]">{artifact.shortNote}</p>
            {quest && (
              <div className="rounded-card bg-surface border border-gold p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-label font-medium text-gold-ink">
                    <Sparkle size={16} weight="regular" aria-hidden="true" />
                    <span>{quest.title}</span>
                  </span>
                  <span className="text-label font-semibold text-gold-ink">
                    +{quest.points} pts
                  </span>
                </div>
                <p className="text-body text-ink">{quest.objective}</p>
                {quest.state !== 'done' && (
                  <Link
                    href={`/visit/quest/${quest.id}`}
                    className="inline-block text-label font-medium text-ink underline underline-offset-4 pt-1"
                  >
                    Open full quest card
                  </Link>
                )}
              </div>
            )}
          </div>
        )}

        {/* Check-in Module */}
        {isCheckedIn ? (
          <div className="rounded-card bg-surface border border-secondary p-4 space-y-3">
            <div className="flex items-center gap-2 text-secondary">
              <CheckCircle size={22} weight="regular" aria-hidden="true" />
              <span className="font-display text-subhead text-ink">
                {STRINGS.visit.checkIn.checkedIn}
              </span>
            </div>
            {nextArtifact && (
              <div className="pt-1 border-t border-hairline flex items-center justify-between gap-3">
                <div>
                  <p className="text-label text-ink-muted">Next stop</p>
                  <p className="text-body font-medium text-ink">{nextArtifact.name}</p>
                </div>
                <Link
                  href={`/visit/stop/${nextArtifact.id}`}
                  className="min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-medium inline-flex items-center shrink-0"
                >
                  Next
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            {/* Primary: QR scan */}
            <Button
              variant="primary"
              fullWidth
              onClick={() =>
                router.push(
                  `/visit/scan?artifactId=${artifact.id}${sideAreaId ? `&sideArea=${sideAreaId}` : ''}`,
                )
              }
            >
              <QrCode size={18} weight="regular" aria-hidden="true" />
              <span>{STRINGS.visit.checkIn.scanPrimary}</span>
            </Button>

            {/* Secondary: GPS (only shown if permission granted) */}
            {gpsAvailable && (
              <Button
                variant="secondary"
                fullWidth
                disabled={submitting}
                onClick={handleGpsCheckIn}
              >
                <Crosshair size={18} weight="regular" aria-hidden="true" />
                <span>{STRINGS.visit.checkIn.gpsSecondary}</span>
              </Button>
            )}

            {/* Always-available manual 4-digit code fallback */}
            <div className="rounded-card bg-surface border border-hairline p-4 space-y-3">
              <button
                type="button"
                aria-expanded={manualOpen}
                onClick={() => setManualOpen((o) => !o)}
                className="w-full text-left flex items-center justify-between min-h-[44px] text-body font-medium text-ink cursor-pointer"
              >
                <span>{STRINGS.visit.checkIn.manualToggle}</span>
                <span className="text-label text-ink-muted">Plaque #{expectedCode}</span>
              </button>

              {manualOpen && (
                <form onSubmit={handleManualSubmit} className="space-y-3">
                  <div>
                    <label
                      htmlFor="manual-plaque-code"
                      className="block text-label text-ink-muted mb-1"
                    >
                      4-digit artifact plaque code (demo code: {expectedCode})
                    </label>
                    <input
                      id="manual-plaque-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value)}
                      placeholder={expectedCode}
                      className="w-full min-h-[48px] px-3 rounded-control bg-bg border border-hairline-strong text-body text-ink"
                    />
                    {codeError && (
                      <p role="alert" className="text-label text-warn mt-1">
                        {codeError}
                      </p>
                    )}
                  </div>
                  <Button
                    type="submit"
                    variant="secondary"
                    fullWidth
                    disabled={submitting}
                  >
                    {submitting ? 'Checking in...' : STRINGS.visit.checkIn.manualSubmit}
                  </Button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      <HelpDock />
    </div>
  );
}

export default function StopDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense fallback={<div className="p-5 text-body text-ink-muted">Loading artifact...</div>}>
      <StopDetailContent id={id} />
    </Suspense>
  );
}
