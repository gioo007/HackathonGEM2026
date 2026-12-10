'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { SlidersHorizontal, X, ArrowCounterClockwise } from '@phosphor-icons/react';
import { ENGAGEMENT_LIST } from '@/config/engagement';
import { THEME_LIST } from '@/config/themes';
import { useJourney } from '@/context/JourneyContext';

/**
 * Pitch & QA Dev Switcher (Section 4 & 12):
 * Flips Theme (Limestone / Lapis / Papyrus), Engagement (Quiet / Curious / Playful),
 * Congestion reroute simulation (0.90), Live crowd 503 fallback, Network offline mock,
 * Reduced motion, and Demo reset — all in place with zero loss of progress.
 */
export function DevSwitcher() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const isFullMap = pathname === '/visit';

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener('gem:open-demo', onOpen);
    return () => window.removeEventListener('gem:open-demo', onOpen);
  }, []);
  const {
    theme,
    setTheme,
    engagement,
    setEngagement,
    reducedMotion,
    setReducedMotion,
    devFlags,
    updateDevFlag,
    resetDemo,
    visitor,
  } = useJourney();

  return (
    <>
      {!isFullMap && (
        <div className="print:hidden flex items-center justify-between gap-2 px-gutter py-1 bg-surface/60 border-b border-hairline text-[11px]">
          <span className="uppercase tracking-[0.12em] text-ink-muted font-medium truncate">
            GEM
          </span>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open demo controls"
            className="min-h-[28px] px-2.5 rounded-full bg-bg border border-hairline-strong text-ink text-[11px] font-medium inline-flex items-center gap-1 hover:bg-surface-alt cursor-pointer shrink-0 whitespace-nowrap"
          >
            <SlidersHorizontal size={13} weight="regular" aria-hidden="true" />
            <span>Demo</span>
          </button>
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 bg-granite/50 flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Demo controls"
        >
          <div className="w-full max-w-[430px] rounded-t-card bg-bg border-t border-hairline p-5 space-y-5 shadow-sheet animate-sheet-in max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-subhead text-ink">Demo controls</h2>
                <p className="text-label text-ink-muted">
                  Instant pitch switcher — keeps route, check-ins, and points.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close demo controls"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-ink cursor-pointer"
              >
                <X size={20} weight="regular" aria-hidden="true" />
              </button>
            </div>

            {/* Theme axis */}
            <div className="space-y-2">
              <p className="text-label uppercase tracking-[0.08em] text-ink-muted">
                Theme (visual only)
              </p>
              <div className="grid grid-cols-3 gap-2">
                {THEME_LIST.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={theme === t.id}
                    onClick={() => setTheme(t.id)}
                    className={`min-h-[44px] px-2 rounded-control border text-label font-medium cursor-pointer ${
                      theme === t.id
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-surface text-ink border-hairline'
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Engagement axis */}
            <div className="space-y-2">
              <p className="text-label uppercase tracking-[0.08em] text-ink-muted">
                Engagement (depth & game layer)
              </p>
              <div className="grid grid-cols-3 gap-2">
                {ENGAGEMENT_LIST.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    aria-pressed={engagement === e.id}
                    onClick={() => setEngagement(e.id)}
                    className={`min-h-[44px] px-2 rounded-control border text-label font-medium cursor-pointer ${
                      engagement === e.id
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-surface text-ink border-hairline'
                    }`}
                  >
                    {e.name}
                  </button>
                ))}
              </div>
            </div>

            {/* System toggles */}
            <div className="space-y-2">
              <p className="text-label uppercase tracking-[0.08em] text-ink-muted">
                Live demo triggers
              </p>
              <div className="space-y-2">
                <label className="flex items-center justify-between gap-3 min-h-[44px] px-3 rounded-control bg-surface border border-hairline cursor-pointer">
                  <span className="text-label text-ink">
                    Simulate Gallery 4 congestion (0.90)
                  </span>
                  <input
                    type="checkbox"
                    checked={devFlags.simulateCongestion}
                    onChange={(e) =>
                      updateDevFlag({ simulateCongestion: e.target.checked })
                    }
                    className="w-5 h-5 accent-lapis"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 min-h-[44px] px-3 rounded-control bg-surface border border-hairline cursor-pointer">
                  <span className="text-label text-ink">
                    Live crowd 503 (fallback to estimated)
                  </span>
                  <input
                    type="checkbox"
                    checked={devFlags.simulateLiveCrowd503}
                    onChange={(e) =>
                      updateDevFlag({ simulateLiveCrowd503: e.target.checked })
                    }
                    className="w-5 h-5 accent-lapis"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 min-h-[44px] px-3 rounded-control bg-surface border border-hairline cursor-pointer">
                  <span className="text-label text-ink">
                    Simulate offline / network failure
                  </span>
                  <input
                    type="checkbox"
                    checked={devFlags.simulateNetworkFailure}
                    onChange={(e) =>
                      updateDevFlag({ simulateNetworkFailure: e.target.checked })
                    }
                    className="w-5 h-5 accent-lapis"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 min-h-[44px] px-3 rounded-control bg-surface border border-hairline cursor-pointer">
                  <span className="text-label text-ink">Reduced motion</span>
                  <input
                    type="checkbox"
                    checked={reducedMotion}
                    onChange={(e) => setReducedMotion(e.target.checked)}
                    className="w-5 h-5 accent-lapis"
                  />
                </label>
              </div>
            </div>

            <div className="pt-2 border-t border-hairline flex items-center justify-between gap-3">
              <span className="text-label text-ink-muted">
                Points: {(visitor?.points ?? 0).toLocaleString()}
              </span>
              <button
                type="button"
                onClick={() => {
                  resetDemo();
                  setOpen(false);
                  router.push('/');
                }}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-control border border-hairline-strong text-label text-ink hover:bg-surface-alt cursor-pointer"
              >
                <ArrowCounterClockwise size={16} weight="regular" aria-hidden="true" />
                <span>Reset session</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
