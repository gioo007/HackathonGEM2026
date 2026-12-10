'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowCounterClockwise, X } from '@phosphor-icons/react';
import { ENGAGEMENT_LIST } from '@/config/engagement';
import { THEME_LIST } from '@/config/themes';
import { useJourney } from '@/context/JourneyContext';

/**
 * Deliberate-entry Demo Controls Sheet (never sits as a persistent strip above screens).
 * Opened via the `gem:open-demo` custom event (quiet footer button on / and /route)
 * or Shift+D keyboard shortcut.
 * The only place demo state is forced: theme, engagement, congestion simulation,
 * crowd 503 fallback, network failure, reduced motion, parity flag, and canonical reset.
 */
export function DevSwitcher() {
  const [open, setOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const router = useRouter();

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

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('gem:open-demo', onOpen);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('gem:open-demo', onOpen);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!open) return null;

  async function handleReset() {
    setResetting(true);
    await resetDemo();
    setResetting(false);
    setOpen(false);
    router.push('/route');
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-granite/50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Demo controls"
    >
      <div className="w-full max-w-[430px] rounded-t-card bg-bg border-t border-hairline p-5 space-y-5 shadow-sheet animate-sheet-in max-h-[85dvh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-title text-ink">Demo controls</h2>
            <p className="text-label text-ink-muted">
              Switch state in place, or reset to the 10:30 opening demo.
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
          <p className="text-label font-semibold text-ink">Theme</p>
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
          <p className="text-label font-semibold text-ink">Engagement</p>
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

        {/* Demo triggers */}
        <div className="space-y-2">
          <p className="text-label font-semibold text-ink">Demo triggers</p>
          <div className="space-y-2">
            <label className="flex items-center justify-between gap-3 min-h-[44px] px-3 rounded-control bg-surface border border-hairline cursor-pointer">
              <span className="text-label text-ink">
                Simulate gallery congestion (0.90)
              </span>
              <input
                type="checkbox"
                checked={devFlags.simulateCongestion}
                onChange={(e) =>
                  updateDevFlag({ simulateCongestion: e.target.checked })
                }
                className="w-5 h-5"
              />
            </label>

            <label className="flex items-center justify-between gap-3 min-h-[44px] px-3 rounded-control bg-surface border border-hairline cursor-pointer">
              <span className="text-label text-ink">
                Simulated crowd 503 (fallback to estimated)
              </span>
              <input
                type="checkbox"
                checked={devFlags.simulateLiveCrowd503}
                onChange={(e) =>
                  updateDevFlag({ simulateLiveCrowd503: e.target.checked })
                }
                className="w-5 h-5"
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
                className="w-5 h-5"
              />
            </label>

            <label className="flex items-center justify-between gap-3 min-h-[44px] px-3 rounded-control bg-surface border border-hairline cursor-pointer">
              <span className="text-label text-ink">Reduced motion</span>
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
                className="w-5 h-5"
              />
            </label>

            <label className="flex items-center justify-between gap-3 min-h-[44px] px-3 rounded-control bg-surface border border-hairline cursor-pointer">
              <span className="text-label text-ink">Enable engine parity debug</span>
              <input
                type="checkbox"
                checked={devFlags.enableParityDebug}
                onChange={(e) =>
                  updateDevFlag({ enableParityDebug: e.target.checked })
                }
                className="w-5 h-5"
              />
            </label>

            {devFlags.enableParityDebug && (
              <Link
                href="/debug/parity"
                onClick={() => setOpen(false)}
                className="min-h-[44px] px-3 rounded-control bg-surface-alt border border-hairline-strong text-label font-medium text-ink flex items-center justify-between"
              >
                <span>Open engine parity check</span>
                <span className="text-ink-muted">/debug/parity</span>
              </Link>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-hairline flex items-center justify-between gap-3">
          <span className="text-label text-ink-muted tabular-nums">
            Points: {(visitor?.points ?? 0).toLocaleString()}
          </span>
          <button
            type="button"
            disabled={resetting}
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-control bg-surface border border-hairline-strong text-label font-medium text-ink hover:bg-surface-alt cursor-pointer"
          >
            <ArrowCounterClockwise size={16} weight="regular" aria-hidden="true" />
            <span>{resetting ? 'Resetting…' : 'Reset to 10:30 demo'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
