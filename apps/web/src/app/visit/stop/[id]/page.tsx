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
import { DiscoveryHookCard } from '@/components/DiscoveryHookCard';
import { HelpDock } from '@/components/HelpDock';
import { StopAudioPlayer } from '@/components/StopAudioPlayer';
import { TutankhamunQueueControl } from '@/components/TutankhamunQueueControl';
import {
  BackBar,
  Button,
  ErrorBanner,
  MustSeeTag,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { ARTIFACT_CODES, SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
import { STRINGS } from '@/lib/strings';

/**
 * Stop Detail (/visit/stop/[id]) — Beat 6 (Audio Guide) + Beat 5 (Discovery Hook) + Check-in.
 */
function StopDetailContent({ id }: { id: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sideAreaId = searchParams.get('sideArea') ?? undefined;

  const {
    visitor,
    route,
    quests,
    checkedInArtifacts,
    engagementConfig,
    effectiveHomeMode,
    performCheckIn,
    getDiscoveryHookForStop,
    acceptDiscoveryHook,
    declineDiscoveryHook,
    errorMessage,
    clearError,
  } = useJourney();

  const artifact = SEED_ARTIFACTS.find((a) => a.id === id) ?? SEED_ARTIFACTS[0]!;
  const gallery = SEED_GALLERIES.find((g) => g.id === artifact.galleryId);
  const quest = quests.find((q) => q.artifactId === artifact.id);
  const isCheckedIn = checkedInArtifacts.includes(artifact.id);
  const stopHook = getDiscoveryHookForStop(artifact.id);

  const expectedCode =
    Object.entries(ARTIFACT_CODES).find(([, artId]) => artId === artifact.id)?.[0] ??
    '1001';

  const [manualOpen, setManualOpen] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [gpsAvailable, setGpsAvailable] = useState(false);
  const [submitting, setSubmitting] = useState(false);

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
        <BackBar href="/route" label="Your plan" />
      </div>

      {/* Full-bleed aspect-locked artifact photograph — zero text over photo */}
      <div className="aspect-[16/10] w-full bg-surface-alt overflow-hidden">
        <img
          src={artifact.photoUrl}
          alt={artifact.name}
          className="w-full h-full object-cover"
        />
      </div>

      <div className="px-gutter py-6 space-y-6">
        <header className="space-y-2">
          <p className="text-label text-ink-muted">
            {gallery?.name} · {artifact.era}
          </p>
          <h1 className="font-display text-display text-ink pb-3 border-b border-gold/70">
            {artifact.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-label text-ink-muted tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Clock size={15} weight="regular" aria-hidden="true" />
              {artifact.minutes} min look
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin size={15} weight="regular" aria-hidden="true" />
              {gallery?.floor === 0 ? 'Ground floor' : `Level ${gallery?.floor}`}
            </span>
            {artifact.mustSee && <MustSeeTag />}
          </div>
        </header>

        <ErrorBanner message={errorMessage} actionLabel="Dismiss" onAction={clearError} />

        {/* Beat 6 — Integrated offline audio guide for this stop */}
        <StopAudioPlayer artifactId={artifact.id} visitor={visitor} />

        {/* Virtual viewing queue for Tutankhamun Galleries */}
        {artifact.galleryId === 'gal-tutankhamun' && (
          <TutankhamunQueueControl variant="panel" />
        )}

        {/* Curatorial notes driven by engagement level */}
        {engagementConfig.copyDensity === 'terse' && (
          <p className="text-body text-ink max-w-[68ch]">{artifact.shortNote}</p>
        )}

        {engagementConfig.showLongStopNotes && (
          <div className="space-y-4">
            <p className="text-body text-ink max-w-[68ch]">{artifact.longNote ?? artifact.shortNote}</p>
            {artifact.whatToLookFor && artifact.whatToLookFor.length > 0 && (
              <div className="space-y-2 border-t border-hairline pt-4">
                <h2 className="font-display text-title text-ink">What to look for</h2>
                <ul className="space-y-2 list-disc pl-5 text-body text-ink-muted max-w-[68ch]">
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
            <p className="text-body text-ink max-w-[68ch]">{artifact.shortNote}</p>
            {quest && (
              <div className="border-s-2 border-gold ps-3 py-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-label font-medium text-ink">
                    <Sparkle size={16} weight="regular" aria-hidden="true" />
                    <span>{quest.title}</span>
                  </span>
                  <span className="text-label text-ink-muted tabular-nums">
                    +{quest.points} pts
                  </span>
                </div>
                <p className="text-body text-ink-muted">{quest.objective}</p>
                {quest.state !== 'done' && (
                  <Link
                    href={`/visit/quest/${quest.id}`}
                    className="inline-block text-label text-ink underline underline-offset-4"
                  >
                    Open quest card
                  </Link>
                )}
              </div>
            )}
          </div>
        )}

        {/* Beat 5 — Contextual discovery hook from this stop */}
        {stopHook && (
          <DiscoveryHookCard
            offer={stopHook}
            reasonContext={`Because you are at ${artifact.name} and selected ${(visitor?.interests ?? ['highlights']).join(', ')}.`}
            onAccept={async (offer) => {
              await acceptDiscoveryHook(offer);
            }}
            onDecline={declineDiscoveryHook}
          />
        )}

        {/* Check-in Module */}
        {isCheckedIn ? (
          <div className="border-t border-hairline pt-4 space-y-3">
            <div className="flex items-center gap-2 text-secondary">
              <CheckCircle size={20} weight="regular" aria-hidden="true" />
              <span className="text-subhead text-ink">{STRINGS.visit.checkIn.checkedIn}</span>
            </div>
            {nextArtifact && (
              <div className="flex items-center justify-between gap-3 pt-1">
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
          <div className="space-y-3 pt-2 border-t border-hairline">
            <Button
              variant="secondary"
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

            <div className="space-y-2">
              <button
                type="button"
                aria-expanded={manualOpen}
                onClick={() => setManualOpen((o) => !o)}
                className="w-full text-left flex items-center justify-between min-h-[44px] text-label text-ink-muted hover:text-ink cursor-pointer"
              >
                <span>{STRINGS.visit.checkIn.manualToggle}</span>
                <span className="tabular-nums">Demo plaque #{expectedCode}</span>
              </button>

              {manualOpen && (
                <form onSubmit={handleManualSubmit} className="space-y-3">
                  <input
                    id="manual-plaque-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    placeholder={expectedCode}
                    className="w-full min-h-[48px] px-3 rounded-control bg-surface border border-hairline-strong text-body text-ink"
                  />
                  {codeError && (
                    <p role="alert" className="text-label text-warn">
                      {codeError}
                    </p>
                  )}
                  <Button type="submit" variant="secondary" fullWidth disabled={submitting}>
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
    <Suspense fallback={<div className="p-5 text-body text-ink-muted">Loading stop...</div>}>
      <StopDetailContent id={id} />
    </Suspense>
  );
}
