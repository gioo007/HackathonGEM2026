'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Headphones,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from '@phosphor-icons/react';
import {
  resolveAudioTrackForStop,
  SCRIPTED_AUDIO_STOPS,
  type ScriptAgeTier,
} from '@/lib/audioGuide';
import type { Visitor } from '@/lib/types';

const TONE_OPTIONS: Array<{ id: ScriptAgeTier; label: string }> = [
  { id: 'adults', label: 'Standard' },
  { id: 'kids', label: 'Kids' },
  { id: 'teens', label: 'Teens' },
  { id: 'seniors', label: 'Unhurried' },
];

/**
 * Beat 6 — Offline Audio Guide integrated directly into the stop detail screen.
 * Reads the 7 scripted stops from packages/shared/src/seed/audioScripts.json.
 * Uses browser speechSynthesis when available, and gracefully advances segmented
 * captions offline when voice synthesis is unavailable.
 */
export function StopAudioPlayer({
  artifactId,
  visitor,
}: {
  artifactId: string;
  visitor: Visitor | null;
}) {
  const [toneOverride, setToneOverride] = useState<ScriptAgeTier | undefined>(undefined);
  const track = resolveAudioTrackForStop(artifactId, visitor, toneOverride);

  const [status, setStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [segmentIdx, setSegmentIdx] = useState(0);
  const [showAllStops, setShowAllStops] = useState(false);

  const runIdRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const stopSpeech = useCallback(() => {
    runIdRef.current += 1;
    if (timerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore browser synthesis errors
      }
    }
  }, []);

  useEffect(() => {
    stopSpeech();
    setStatus('idle');
    setSegmentIdx(0);
    return () => stopSpeech();
  }, [artifactId, toneOverride, stopSpeech]);

  const speakFrom = useCallback(
    (startIndex: number) => {
      if (!track) return;
      stopSpeech();
      const runId = runIdRef.current;
      const clamped = Math.max(0, Math.min(startIndex, track.segments.length - 1));
      setStatus('playing');
      setSegmentIdx(clamped);

      const hasSpeech =
        typeof window !== 'undefined' &&
        typeof window.speechSynthesis !== 'undefined' &&
        typeof window.SpeechSynthesisUtterance !== 'undefined';

      const playStep = (idx: number) => {
        if (runIdRef.current !== runId) return;
        if (idx >= track.segments.length) {
          setStatus('idle');
          setSegmentIdx(0);
          return;
        }
        const seg = track.segments[idx]!;
        setSegmentIdx(idx);

        if (hasSpeech) {
          try {
            const utterance = new SpeechSynthesisUtterance(seg.text);
            utterance.lang = 'en-US';
            utterance.rate = track.ageTier === 'seniors' ? 0.88 : 1.0;
            utterance.onend = () => {
              if (runIdRef.current !== runId) return;
              playStep(idx + 1);
            };
            utterance.onerror = () => {
              if (runIdRef.current !== runId) return;
              // Fallback to timed caption progression if voice engine declines
              timerRef.current = window.setTimeout(
                () => playStep(idx + 1),
                seg.estSeconds * 1000,
              );
            };
            window.speechSynthesis.speak(utterance);
            return;
          } catch {
            // Fall through to caption timer
          }
        }

        timerRef.current = window.setTimeout(
          () => playStep(idx + 1),
          seg.estSeconds * 1000,
        );
      };

      playStep(clamped);
    },
    [track, stopSpeech],
  );

  function togglePlay() {
    if (!track) return;
    if (status === 'playing') {
      stopSpeech();
      setStatus('paused');
    } else {
      speakFrom(segmentIdx);
    }
  }

  if (!track) {
    return (
      <section
        aria-label="Audio guide"
        className="border-y border-hairline py-4 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-label text-ink">
            <Headphones size={16} weight="regular" aria-hidden="true" />
            <span>Audio guide · 7 stops, scripted for the demo</span>
          </span>
        </div>
        <p className="text-label text-ink-muted">
          This stop does not have a scripted audio track yet. Jump to one of the 7 scripted stops:
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          {SCRIPTED_AUDIO_STOPS.slice(0, 4).map((s) => (
            <Link
              key={`${s.targetType}:${s.targetId}`}
              href={`/visit/stop/${s.webStopArtifactId}`}
              className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline text-label text-ink inline-flex items-center"
            >
              {s.title}
            </Link>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Stop audio guide"
      className="border-y border-hairline py-4 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-2 text-label text-ink">
            <Headphones size={16} weight="regular" aria-hidden="true" />
            <span>Audio guide · 7 stops, scripted for the demo</span>
          </div>
          <p className="text-label text-ink-muted max-w-[68ch]">
            Covers: {track.covers}
          </p>
        </div>
        <span className="text-label text-ink-muted tabular-nums shrink-0">
          ~{track.totalSeconds}s
        </span>
      </div>

      {/* Controls row */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={togglePlay}
          className="min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-medium inline-flex items-center gap-2 cursor-pointer"
        >
          {status === 'playing' ? (
            <>
              <Pause size={16} weight="bold" aria-hidden="true" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play size={16} weight="fill" aria-hidden="true" />
              <span>{status === 'paused' ? 'Resume' : 'Listen to this stop'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => speakFrom(Math.max(0, segmentIdx - 1))}
          disabled={segmentIdx === 0 && status === 'idle'}
          aria-label="Previous audio section"
          className="min-w-[44px] min-h-[44px] rounded-control bg-surface border border-hairline-strong text-ink flex items-center justify-center disabled:opacity-40 cursor-pointer"
        >
          <SkipBack size={16} weight="regular" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() =>
            speakFrom(Math.min(track.segments.length - 1, segmentIdx + 1))
          }
          disabled={segmentIdx >= track.segments.length - 1 && status !== 'idle'}
          aria-label="Next audio section"
          className="min-w-[44px] min-h-[44px] rounded-control bg-surface border border-hairline-strong text-ink flex items-center justify-center disabled:opacity-40 cursor-pointer"
        >
          <SkipForward size={16} weight="regular" aria-hidden="true" />
        </button>

        <span className="ml-auto text-label text-ink-muted tabular-nums">
          {segmentIdx + 1} / {track.segments.length}
        </span>
      </div>

      {/* Tone selector (scripts adapt by visitor profile) */}
      <div className="flex flex-wrap items-center gap-2">
        {TONE_OPTIONS.map((opt) => {
          const active = track.ageTier === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => setToneOverride(opt.id)}
              className={`min-h-[36px] px-3 rounded-full border text-label cursor-pointer ${
                active
                  ? 'bg-surface-alt border-hairline-strong text-ink font-semibold'
                  : 'bg-bg border-hairline text-ink-muted'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Script transcript with active segment highlighted */}
      <ol className="space-y-2">
        {track.segments.map((seg, idx) => {
          const isCurrent = idx === segmentIdx && status === 'playing';
          return (
            <li
              key={seg.id}
              className={`pl-3 border-l-2 py-0.5 ${
                isCurrent ? 'border-accent text-ink' : 'border-hairline text-ink-muted'
              }`}
            >
              <p className="text-label font-medium text-ink">{seg.label}</p>
              <p className="text-body max-w-[68ch]">{seg.text}</p>
            </li>
          );
        })}
      </ol>

      {/* Expandable directory of all 7 scripted stops */}
      <div>
        <button
          type="button"
          aria-expanded={showAllStops}
          onClick={() => setShowAllStops((v) => !v)}
          className="min-h-[44px] text-label text-ink-muted hover:text-ink underline-offset-4 hover:underline cursor-pointer"
        >
          {showAllStops
            ? 'Hide all 7 scripted audio stops'
            : 'Browse all 7 scripted audio stops'}
        </button>

        {showAllStops && (
          <ul className="mt-2 divide-y divide-hairline border-t border-hairline">
            {SCRIPTED_AUDIO_STOPS.map((item) => {
              const isHere =
                item.targetType === track.targetType && item.targetId === track.targetId;
              return (
                <li key={`${item.targetType}:${item.targetId}`} className="py-2.5">
                  <Link
                    href={`/visit/stop/${item.webStopArtifactId}`}
                    className="flex items-center justify-between gap-3 text-label"
                  >
                    <span className={isHere ? 'text-ink font-semibold' : 'text-ink'}>
                      {item.title}
                    </span>
                    <span className="text-ink-muted shrink-0">
                      {isHere ? 'Playing stop' : 'Open'}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
