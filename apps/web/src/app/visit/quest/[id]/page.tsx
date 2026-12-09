'use client';

import React, { use, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, CheckCircle, Lightbulb, QrCode } from '@phosphor-icons/react';
import { HelpDock } from '@/components/HelpDock';
import { BackBar, Button } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { SEED_ARTIFACTS } from '@/data/seed';

/**
 * Quest Card (/visit/quest/[id]) — Section 5.4 #4.
 * Objective in one sentence, reward, one hint on tap, and redeem action:
 * - photo (client-only 1s "Checking..." state — accepts any photo or one-tap demo shutter!)
 * - scan (QR scanner / 4-digit code)
 * - puzzle (3 multiple-choice options)
 * - checkin (confirm arrival)
 */
export default function QuestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { quests, performCheckIn, effectiveHomeMode } = useJourney();

  const quest = quests.find((q) => q.id === id) ?? quests[0]!;
  const artifact = SEED_ARTIFACTS.find((a) => a.id === quest.artifactId);

  const [hintOpen, setHintOpen] = useState(false);
  const [checkingPhoto, setCheckingPhoto] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [puzzleFeedback, setPuzzleFeedback] = useState<string | null>(null);
  const [completedNow, setCompletedNow] = useState(false);

  const homeHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';

  async function completePhotoQuest() {
    setCheckingPhoto(true);
    // 1-second client-side checking state (Section 5.4 #4)
    await new Promise((r) => setTimeout(r, 950));
    const res = await performCheckIn({
      questId: quest.id,
      artifactId: quest.artifactId,
      method: 'manual',
    });
    setCheckingPhoto(false);
    setCompletedNow(true);
    if (res?.firstQuestJustCompleted) {
      // Return immediately so the OfferCard money-shot shines on the visit home screen!
      router.push(homeHref);
    }
  }

  async function handlePuzzleSubmit() {
    if (selectedOption === null || !quest.puzzle) return;
    if (selectedOption !== quest.puzzle.answerIndex) {
      setPuzzleFeedback('Not quite — tap the hint below and try another choice.');
      return;
    }
    setPuzzleFeedback(null);
    await performCheckIn({
      questId: quest.id,
      artifactId: quest.artifactId,
      method: 'manual',
    });
    setCompletedNow(true);
  }

  const isDone = quest.state === 'done' || completedNow;

  return (
    <div className="flex-1 flex flex-col pb-28">
      <div className="px-gutter pt-3 pb-2">
        <BackBar href={homeHref} label="Back to visit" />
      </div>

      {artifact && (
        <div className="aspect-[16/8] w-full bg-surface-alt overflow-hidden">
          <img
            src={artifact.photoUrl}
            alt={artifact.name}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="px-gutter py-5 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-label uppercase tracking-[0.1em] text-gold-ink font-medium">
            {quest.type === 'photo'
              ? 'Photo quest'
              : quest.type === 'puzzle'
                ? 'Curator riddle'
                : quest.type === 'scan'
                  ? 'Plaque scan'
                  : 'Discovery check-in'}
          </span>
          <span className="text-body font-semibold text-gold-ink">
            +{quest.points.toLocaleString()} pts
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-display text-ink gem-double-rule">
            {quest.title}
          </h1>
          <p className="text-body text-ink pt-1">{quest.objective}</p>
        </div>

        {/* One hint revealed on tap */}
        <div className="rounded-card bg-surface border border-hairline p-4">
          <button
            type="button"
            aria-expanded={hintOpen}
            onClick={() => setHintOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 min-h-[44px] text-body font-medium text-ink cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Lightbulb size={18} weight="regular" className="text-gold-ink" aria-hidden="true" />
              <span>{hintOpen ? 'Hide hint' : 'Need a hint?'}</span>
            </span>
          </button>
          {hintOpen && (
            <p className="text-body text-ink-muted pt-2 border-t border-hairline mt-2">
              {quest.hint}
            </p>
          )}
        </div>

        {/* Redeem controls */}
        {isDone ? (
          <div className="rounded-card bg-surface border border-gold p-5 space-y-3">
            <div className="flex items-center gap-2 text-secondary">
              <CheckCircle size={22} weight="regular" aria-hidden="true" />
              <span className="font-display text-subhead text-ink">
                Quest completed · +{quest.points.toLocaleString()} points
              </span>
            </div>
            <Button variant="primary" fullWidth onClick={() => router.push(homeHref)}>
              Return to your journey
            </Button>
          </div>
        ) : quest.type === 'photo' ? (
          <div className="space-y-3">
            <Button
              variant="primary"
              fullWidth
              disabled={checkingPhoto}
              onClick={completePhotoQuest}
            >
              <Camera size={18} weight="regular" aria-hidden="true" />
              <span>
                {checkingPhoto
                  ? 'Checking your photo...'
                  : 'Snap photo & claim points'}
              </span>
            </Button>
            <label className="inline-block text-left text-label text-ink-muted underline underline-offset-4 py-2 cursor-pointer">
              <span>Or choose a photo from your phone</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={() => completePhotoQuest()}
              />
            </label>
          </div>
        ) : quest.type === 'puzzle' && quest.puzzle ? (
          <div className="space-y-4">
            <p className="font-display text-subhead text-ink">
              {quest.puzzle.question}
            </p>
            <div className="space-y-2" role="radiogroup" aria-label={quest.puzzle.question}>
              {quest.puzzle.options.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={selectedOption === idx}
                  onClick={() => {
                    setSelectedOption(idx);
                    setPuzzleFeedback(null);
                  }}
                  className={`w-full text-left min-h-[48px] px-4 py-3 rounded-control border text-body cursor-pointer ${
                    selectedOption === idx
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline hover:bg-surface-alt'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
            {puzzleFeedback && (
              <p role="alert" className="text-label text-warn">
                {puzzleFeedback}
              </p>
            )}
            <Button
              variant="primary"
              fullWidth
              disabled={selectedOption === null}
              onClick={handlePuzzleSubmit}
            >
              Submit answer
            </Button>
          </div>
        ) : quest.type === 'scan' ? (
          <Button
            variant="primary"
            fullWidth
            onClick={() =>
              router.push(`/visit/scan?artifactId=${quest.artifactId ?? ''}`)
            }
          >
            <QrCode size={18} weight="regular" aria-hidden="true" />
            <span>Open QR scanner or enter code {quest.qrCode}</span>
          </Button>
        ) : (
          <Button
            variant="primary"
            fullWidth
            onClick={async () => {
              await performCheckIn({
                questId: quest.id,
                artifactId: quest.artifactId,
                method: 'manual',
              });
              setCompletedNow(true);
            }}
          >
            Confirm I found it (+{quest.points} pts)
          </Button>
        )}
      </div>

      <HelpDock />
    </div>
  );
}
