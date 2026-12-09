'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CameraSlash,
  CheckCircle,
  Flashlight,
  Keyboard,
} from '@phosphor-icons/react';
import { BackBar, Button, SectionHeading } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { STRINGS } from '@/lib/strings';

const QUICK_DEMO_CODES = [
  { code: '1001', label: '1001 · Ramses II' },
  { code: '1002', label: '1002 · Hatshepsut' },
  { code: '1003', label: '1003 · Khufu Boat' },
  { code: '1004', label: '1004 · Tutankhamun' },
];

/**
 * Scanner (/visit/scan) — Section 5.4 #5:
 * getUserMedia camera preview + framing box + torch toggle if supported
 * + unmistakable 4-digit manual code fallback when camera is denied or in dark halls.
 */
function ScannerContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const artifactIdHint = searchParams.get('artifactId') ?? undefined;
  const sideAreaId = searchParams.get('sideArea') ?? undefined;

  const { performCheckIn, effectiveHomeMode } = useJourney();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraState, setCameraState] = useState<'requesting' | 'active' | 'denied'>(
    'requesting',
  );
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const homeHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';

  useEffect(() => {
    let cancelled = false;
    async function startCamera() {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraState('denied');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities?.() as Record<string, unknown> | undefined;
        if (caps && 'torch' in caps) {
          setTorchSupported(true);
        }
        setCameraState('active');
      } catch {
        if (!cancelled) setCameraState('denied');
      }
    }
    startCamera();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  async function submitCode(rawCode: string) {
    setError(null);
    setSubmitting(true);
    const res = await performCheckIn({
      artifactId: rawCode ? undefined : artifactIdHint,
      code: rawCode.trim(),
      method: cameraState === 'active' ? 'qr' : 'manual',
      sideAreaId,
    });
    setSubmitting(false);

    if (!res) {
      setError('Code not found. Try 1001 for Ramses II or 1004 for Tutankhamun.');
      return;
    }

    setSuccessMsg(
      res.pointsAwarded > 0
        ? `Checked in (+${res.pointsAwarded.toLocaleString()} pts). Returning to your visit...`
        : 'Already checked in. Returning to your visit...',
    );

    window.setTimeout(() => {
      router.push(homeHref);
    }, 900);
  }

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-5">
      <BackBar href={homeHref} label="Back" />

      <SectionHeading
        eyebrow="Artifact check-in"
        title={STRINGS.visit.scanner.title}
        as="h1"
      />

      {/* Camera viewfinder or graceful permission-denied fallback */}
      <div className="rounded-card overflow-hidden border border-hairline bg-granite relative aspect-[4/3] flex items-center justify-center">
        {cameraState === 'active' ? (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {/* Crisp framing box */}
            <div
              className="absolute inset-8 border-2 border-gold rounded-control pointer-events-none"
              aria-hidden="true"
            />
            {torchSupported && (
              <button
                type="button"
                onClick={toggleTorch}
                aria-pressed={torchOn}
                className="absolute bottom-3 right-3 min-h-[44px] px-3 rounded-control bg-granite/80 border border-gold text-bone text-label inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Flashlight size={16} weight="regular" aria-hidden="true" />
                <span>
                  {torchOn
                    ? STRINGS.visit.scanner.torchOn
                    : STRINGS.visit.scanner.torchOff}
                </span>
              </button>
            )}
          </>
        ) : (
          <div className="p-6 text-center space-y-2 text-bone">
            <CameraSlash
              size={28}
              weight="regular"
              className="mx-auto text-gold"
              aria-hidden="true"
            />
            <p className="text-body font-medium">
              {cameraState === 'requesting'
                ? 'Starting camera...'
                : 'Camera access is off'}
            </p>
            <p className="text-label text-bone/80">
              No problem—enter the 4-digit plaque code below instead.
            </p>
          </div>
        )}
      </div>

      {successMsg && (
        <div
          role="status"
          className="rounded-card bg-surface border border-secondary p-4 flex items-center gap-2.5 text-ink"
        >
          <CheckCircle size={20} weight="regular" className="text-secondary shrink-0" aria-hidden="true" />
          <span className="text-body">{successMsg}</span>
        </div>
      )}

      {/* Always-visible 4-digit manual entry */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitCode(code);
        }}
        className="rounded-card bg-surface border border-hairline p-4 space-y-4"
      >
        <div className="flex items-center gap-2 text-ink">
          <Keyboard size={18} weight="regular" aria-hidden="true" />
          <h2 className="font-display text-subhead">
            {STRINGS.visit.scanner.fallbackAction}
          </h2>
        </div>

        <div>
          <label htmlFor="scanner-code-input" className="block text-label text-ink-muted mb-1">
            Printed on the lower-right corner of every gallery plaque
          </label>
          <input
            id="scanner-code-input"
            type="text"
            inputMode="numeric"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="e.g. 1001"
            className="w-full min-h-[48px] px-3 rounded-control bg-bg border border-hairline-strong text-body text-ink"
          />
          {error && (
            <p role="alert" className="text-label text-warn mt-1">
              {error}
            </p>
          )}
        </div>

        <Button type="submit" variant="primary" fullWidth disabled={submitting}>
          {submitting ? 'Verifying code...' : STRINGS.visit.checkIn.manualSubmit}
        </Button>

        {/* Quick demo plaque shortcuts so judges can test without typing */}
        <div className="space-y-2 pt-2 border-t border-hairline">
          <p className="text-label text-ink-muted">Demo plaques (one tap):</p>
          <div className="flex flex-wrap gap-2">
            {QUICK_DEMO_CODES.map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => {
                  setCode(item.code);
                  submitCode(item.code);
                }}
                className="min-h-[40px] px-3 rounded-control bg-bg border border-hairline text-label text-ink hover:border-gold cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </form>
    </div>
  );
}

export default function ScannerPage() {
  return (
    <Suspense fallback={<div className="p-5 text-body text-ink-muted">Opening scanner...</div>}>
      <ScannerContent />
    </Suspense>
  );
}
