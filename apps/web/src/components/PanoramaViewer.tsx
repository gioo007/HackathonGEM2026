'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Compass, X } from '@phosphor-icons/react';
import 'pannellum/build/pannellum.css';
import { useJourney } from '@/context/JourneyContext';
import type { PanoramaEntry, PanoramaNeighbour } from '@/lib/panoramas';

interface PannellumViewerInstance {
  destroy: () => void;
  getYaw: () => number;
  setYaw: (yaw: number, animated?: boolean) => void;
  getPitch: () => number;
  setPitch: (pitch: number, animated?: boolean) => void;
  on: (event: string, listener: (...args: unknown[]) => void) => void;
}

interface PannellumGlobal {
  viewer: (
    container: HTMLElement,
    config: Record<string, unknown>,
  ) => PannellumViewerInstance;
}

declare global {
  interface Window {
    pannellum?: PannellumGlobal;
  }
}

function isWebGLSupported(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

function isSaveDataEnabled(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } })
    .connection;
  return Boolean(conn?.saveData);
}

/**
 * Full-screen local Pannellum 360° equirectangular viewer.
 * - Zero external requests (Pannellum JS & CSS bundled from npm).
 * - Immediate cached thumbnail poster + thin progress bar -> fetch full JPEG with AbortController -> crossfade.
 * - Respects navigator.connection.saveData and prefers-reduced-motion.
 * - Always falls back cleanly to full-width still + title + 2-line description + "Back to map".
 * - Keyboard: Close is first in tab order, Escape closes, Arrow keys pan when viewer has focus.
 */
export function PanoramaViewer({
  panorama,
  returnTo = '/visit',
}: {
  panorama: PanoramaEntry | undefined;
  returnTo?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { reducedMotion } = useJourney();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<PannellumViewerInstance | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [saveDataHeld, setSaveDataHeld] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(8);
  const [viewerReady, setViewerReady] = useState<boolean>(false);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [userRequestedLoad, setUserRequestedLoad] = useState<boolean>(false);

  const handleClose = useCallback(() => {
    abortRef.current?.abort();
    router.push(returnTo);
  }, [router, returnTo]);

  const navigateToNeighbour = useCallback(
    (targetId: string) => {
      abortRef.current?.abort();
      const qs = returnTo !== '/visit' ? `?from=${encodeURIComponent(returnTo)}` : '';
      router.push(`/panorama/${targetId}${qs}`);
    },
    [router, returnTo],
  );

  // Check saveData on mount
  useEffect(() => {
    if (isSaveDataEnabled()) {
      setSaveDataHeld(true);
    }
  }, []);

  // Global Escape handler & arrow-key panning
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
        return;
      }
      const viewer = viewerRef.current;
      if (!viewer) return;
      const step = 12;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        viewer.setYaw(viewer.getYaw() - step, false);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        viewer.setYaw(viewer.getYaw() + step, false);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        viewer.setPitch(Math.min(85, viewer.getPitch() + step), false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        viewer.setPitch(Math.max(-85, viewer.getPitch() - step), false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose]);

  // Main loading & Pannellum boot pipeline
  useEffect(() => {
    if (!panorama || panorama.status !== 'ok') {
      setFallbackReason('This panoramic view is unavailable.');
      return;
    }

    if (saveDataHeld && !userRequestedLoad) {
      return;
    }

    let cancelled = false;
    setViewerReady(false);
    setFallbackReason(null);
    setProgress(12);

    const forceNoWebgl = searchParams.get('nowebgl') === '1';
    const forceFailImage = searchParams.get('failimage') === '1';

    if (forceNoWebgl || !isWebGLSupported()) {
      setFallbackReason('Interactive 360° WebGL is unavailable on this device.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    async function loadAndMount(entry: PanoramaEntry) {
      try {
        const fetchUrl = forceFailImage ? `${entry.path}.missing-404` : entry.path;

        // Fetch full image with real AbortController cancellation and progress tracking
        const response = await fetch(fetchUrl, { signal: controller.signal });
        if (!response.ok) {
          throw new Error(`Panorama HTTP ${response.status}`);
        }

        let blob: Blob;
        const contentLength = Number(response.headers.get('content-length') || 0);
        if (response.body && contentLength > 0) {
          const reader = response.body.getReader();
          const chunks: Uint8Array<ArrayBuffer>[] = [];
          let received = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(new Uint8Array(value));
              received += value.byteLength;
              const pct = Math.min(88, Math.round(15 + (received / contentLength) * 73));
              if (!cancelled) setProgress(pct);
            }
          }
          blob = new Blob(chunks, { type: 'image/jpeg' });
        } else {
          if (!cancelled) setProgress(65);
          blob = await response.blob();
        }

        if (cancelled) return;
        setProgress(92);

        const objectUrl = URL.createObjectURL(blob);
        objectUrlRef.current = objectUrl;

        // Dynamically load locally bundled Pannellum JS only when needed
        if (!window.pannellum) {
          await import('pannellum/build/pannellum.js');
        }
        if (cancelled || !containerRef.current || !window.pannellum) {
          throw new Error('Pannellum runtime failed to initialize');
        }

        const hotSpots = entry.neighbours.map((neighbour: PanoramaNeighbour) => ({
          pitch: neighbour.pitch,
          yaw: neighbour.yaw,
          type: 'custom',
          createTooltipFunc: (hotSpotDiv: HTMLDivElement) => {
            hotSpotDiv.style.cursor = 'pointer';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'gem-pano-hotspot';
            btn.setAttribute('aria-label', `Move to ${neighbour.label}`);
            btn.textContent = neighbour.label;
            btn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              navigateToNeighbour(neighbour.id);
            });
            hotSpotDiv.appendChild(btn);
          },
        }));

        const viewer = window.pannellum.viewer(containerRef.current, {
          type: 'equirectangular',
          panorama: objectUrl,
          autoLoad: true,
          autoRotate: 0,
          showControls: false,
          showFullscreenCtrl: false,
          compass: false,
          draggable: true,
          mouseZoom: true,
          keyboardZoom: true,
          disableKeyboardCtrl: false,
          hfov: 100,
          minHfov: 50,
          maxHfov: 120,
          hotSpots,
        });

        viewerRef.current = viewer;

        viewer.on('load', () => {
          if (!cancelled) {
            setProgress(100);
            setViewerReady(true);
            containerRef.current?.focus();
          }
        });

        viewer.on('error', () => {
          if (!cancelled) {
            setFallbackReason('Could not render interactive 360° view.');
          }
        });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setFallbackReason('Could not load the full 360° image right now.');
      }
    }

    loadAndMount(panorama);

    return () => {
      cancelled = true;
      controller.abort();
      if (viewerRef.current) {
        try {
          viewerRef.current.destroy();
        } catch {
          // ignore destroy errors
        }
        viewerRef.current = null;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [panorama, saveDataHeld, userRequestedLoad, searchParams, navigateToNeighbour]);

  const showStillMode = Boolean(fallbackReason) || (saveDataHeld && !userRequestedLoad);

  if (!panorama) {
    return (
      <div className="fixed inset-0 z-50 bg-bg text-ink flex flex-col justify-between p-gutter">
        <div className="flex justify-end">
          <button
            ref={closeBtnRef}
            type="button"
            onClick={handleClose}
            aria-label="Close 360 view and return to map"
            className="min-w-[44px] min-h-[44px] rounded-full bg-surface border border-hairline-strong text-ink flex items-center justify-center cursor-pointer"
          >
            <X size={20} weight="regular" aria-hidden="true" />
          </button>
        </div>
        <div className="max-w-[430px] mx-auto w-full space-y-4">
          <h1 className="font-display text-title text-ink">Panorama not found</h1>
          <p className="text-body text-ink-muted">
            This panoramic view could not be located on the museum map.
          </p>
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[48px] px-5 rounded-control bg-accent text-accent-ink text-body font-medium cursor-pointer"
          >
            Back to map
          </button>
        </div>
        <div />
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-granite text-bone flex flex-col overflow-hidden"
      role="region"
      aria-label={`360 degree panoramic view of ${panorama.title}`}
    >
      {/* Close button — ALWAYS FIRST in DOM and keyboard tab order (Section 7) */}
      <button
        ref={closeBtnRef}
        type="button"
        onClick={handleClose}
        aria-label="Close 360 view and return to map"
        className="fixed top-4 right-4 z-30 min-w-[44px] min-h-[44px] px-3 rounded-full bg-granite/90 border border-gold text-bone text-label font-medium inline-flex items-center justify-center gap-1.5 shadow-soft cursor-pointer"
      >
        <X size={18} weight="regular" aria-hidden="true" />
        <span>Close</span>
      </button>

      {/* Thin top loading progress bar while full panorama streams in */}
      {!showStillMode && !viewerReady && (
        <div
          className="fixed top-0 left-0 right-0 z-30 h-[3px] bg-granite/60"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Loading 360 panorama"
        >
          <div
            className="h-full bg-gold transition-all duration-quiet"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Still Fallback / Save-Data View */}
      {showStillMode ? (
        <div className="flex-1 flex flex-col justify-center bg-bg text-ink overflow-y-auto px-gutter py-16">
          <div className="max-w-[430px] mx-auto w-full space-y-5">
            <div className="w-full rounded-card overflow-hidden border border-hairline bg-surface-alt aspect-[2/1]">
              <img
                src={panorama.thumbPath}
                alt={panorama.title}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="space-y-2">
              <p className="text-label uppercase tracking-[0.12em] text-gold-ink font-medium">
                360° Area Preview
              </p>
              <h1 className="font-display text-title text-ink gem-double-rule">
                {panorama.title}
              </h1>
              <p className="text-body text-ink-muted line-clamp-2 pt-1">
                {panorama.description}
              </p>
              {fallbackReason && (
                <p className="text-label text-ink-muted">{fallbackReason}</p>
              )}
            </div>

            <div className="space-y-2.5">
              {saveDataHeld && !userRequestedLoad && !fallbackReason && (
                <button
                  type="button"
                  onClick={() => setUserRequestedLoad(true)}
                  className="w-full min-h-[48px] px-4 rounded-control bg-accent text-accent-ink text-body font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Compass size={18} weight="regular" aria-hidden="true" />
                  <span>Load the 360 view</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleClose}
                className={`w-full min-h-[48px] px-4 rounded-control text-body font-medium cursor-pointer ${
                  saveDataHeld && !userRequestedLoad && !fallbackReason
                    ? 'bg-surface border border-hairline-strong text-ink'
                    : 'bg-accent text-accent-ink'
                }`}
              >
                Back to map
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Interactive Full-Screen Panorama Surface */
        <div className="relative flex-1 w-full h-full">
          {/* Cached thumbnail painted immediately as poster until Pannellum is ready */}
          <img
            src={panorama.thumbPath}
            alt=""
            aria-hidden="true"
            className={`absolute inset-0 w-full h-full object-cover ${
              reducedMotion ? '' : 'transition-opacity duration-quiet'
            } ${viewerReady ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
          />

          {/* Pannellum WebGL canvas mount — crossfades in once ready */}
          <div
            ref={containerRef}
            tabIndex={0}
            aria-label={`Interactive 360 degree view of ${panorama.title}. Use arrow keys to look around or Escape to close.`}
            className={`absolute inset-0 w-full h-full outline-none ${
              reducedMotion ? '' : 'transition-opacity duration-quiet'
            } ${viewerReady ? 'opacity-100' : 'opacity-0'}`}
          />

          {/* Minimal accessible caption & hotspot jump bar */}
          <div className="fixed bottom-0 left-0 right-0 z-20 p-4 pb-[max(16px,env(safe-area-inset-bottom))] pointer-events-none">
            <div className="max-w-[430px] mx-auto rounded-card bg-granite/90 border border-gold/60 p-4 space-y-2.5 pointer-events-auto">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <h1 className="font-display text-subhead text-bone leading-tight">
                    {panorama.title}
                  </h1>
                  <p className="text-label text-bone/85 line-clamp-2">
                    {panorama.description}
                  </p>
                </div>
              </div>

              {/* Accessible keyboard/touch hotspot shortcuts + plain Back to map */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {panorama.neighbours.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => navigateToNeighbour(n.id)}
                    className="min-h-[44px] px-3.5 rounded-control bg-gold text-granite text-label font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{n.label}</span>
                    <ArrowRight size={14} weight="bold" aria-hidden="true" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleClose}
                  className="min-h-[44px] px-3.5 rounded-control bg-granite border border-bone/35 text-bone text-label font-medium cursor-pointer"
                >
                  Back to map
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
