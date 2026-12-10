'use client';

import React from 'react';
import { CheckCircle, Clock, Ticket } from '@phosphor-icons/react';
import { useJourney } from '@/context/JourneyContext';
import { estimateTutankhamunQueueWait } from '@/lib/api';
import { getCrowdBand } from '@/lib/crowd';

/**
 * Virtual viewing queue control for the Tutankhamun Galleries.
 * Backed by the crowd curve / simulated congestion state; honestly labelled as
 * a simulated virtual queue for the demo so visitors can keep exploring instead of standing in line.
 */
export function TutankhamunQueueControl({
  variant = 'inline',
  lang = 'en',
}: {
  variant?: 'inline' | 'panel' | 'compact';
  lang?: 'en' | 'ar';
}) {
  const { crowd, tutankhamunQueue, joinTutankhamunQueue, leaveTutankhamunQueue } = useJourney();
  const isAr = lang === 'ar';

  const occ = crowd?.galleries['gal-tutankhamun']?.occupancy ?? 0.65;
  const band = getCrowdBand(occ);
  const estimate = estimateTutankhamunQueueWait(occ);

  if (variant === 'panel') {
    return (
      <section
        aria-label={isAr ? 'طابور عرض توت عنخ آمون' : 'Tutankhamun viewing queue'}
        className="rounded-card bg-surface border border-hairline-strong p-4 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-subhead text-ink">
              {isAr ? 'طابور عرض توت عنخ آمون' : 'Tutankhamun viewing queue'}
            </h2>
            <p className="text-label text-ink-muted tabular-nums">
              {band.isBusy
                ? isAr
                  ? `ازدحام مرتفع · انتظار تقديري ${estimate.waitMinutes} د`
                  : `Long line expected · Est. ${estimate.waitMinutes} min wait`
                : isAr
                  ? `انتظار تقديري ${estimate.waitMinutes} د`
                  : `Est. ${estimate.waitMinutes} min wait`}
            </p>
          </div>
          {band.isBusy && !tutankhamunQueue && (
            <span className="text-label font-medium text-warn shrink-0">
              {isAr ? 'صف طويل' : 'Busy line'}
            </span>
          )}
        </div>

        {tutankhamunQueue ? (
          <div className="space-y-3 pt-1 border-t border-hairline">
            <div className="flex items-center gap-2 text-secondary">
              <CheckCircle size={18} weight="fill" aria-hidden="true" />
              <span className="text-label font-semibold text-ink">
                {isAr ? 'تم حجز دورك في الطابور' : 'Viewing spot held'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-label text-ink tabular-nums" dir="ltr">
              <span>
                Ticket <strong>{tutankhamunQueue.ticketCode}</strong>
              </span>
              <span className="inline-flex items-center gap-1 text-ink-muted">
                <Clock size={14} weight="regular" aria-hidden="true" />
                Return {tutankhamunQueue.returnWindow}
              </span>
              <span className="text-ink-muted">
                ~{tutankhamunQueue.aheadCount} ahead
              </span>
            </div>
            <p className="text-label text-ink-muted">
              {isAr
                ? 'طابور افتراضي محاكى لهذا العرض — يمكنك استكشاف القاعات المجاورة حتى يحين موعد دخولك.'
                : 'Simulated virtual queue for this demo — explore nearby halls instead of waiting in line.'}
            </p>
            <button
              type="button"
              onClick={leaveTutankhamunQueue}
              className="min-h-[44px] px-3.5 rounded-control bg-bg border border-hairline text-label font-medium text-ink cursor-pointer hover:bg-surface-alt"
            >
              {isAr ? 'مغادرة الطابور' : 'Leave queue'}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-body text-ink-muted max-w-[68ch]">
              {isAr
                ? 'الطابور يطول في قاعات توت عنخ آمون. احجز دوراً افتراضياً وواصل زيارة القاعات المجاورة.'
                : 'Lines grow long at the Tutankhamun Galleries. Hold a virtual spot and explore nearby galleries while you wait.'}
            </p>
            <button
              type="button"
              onClick={joinTutankhamunQueue}
              className="w-full min-h-[44px] px-4 rounded-control bg-bg border border-hairline-strong text-label font-semibold text-ink inline-flex items-center justify-center gap-2 cursor-pointer hover:bg-surface-alt"
            >
              <Ticket size={17} weight="regular" aria-hidden="true" />
              <span>
                {isAr ? 'انضم لطابور عرض توت عنخ آمون' : 'Join Tutankhamun viewing queue'}
              </span>
            </button>
            <p className="text-label text-ink-muted">
              {isAr
                ? 'طابور افتراضي محاكى لهذا العرض.'
                : 'Simulated virtual queue for this demo.'}
            </p>
          </div>
        )}
      </section>
    );
  }

  // Inline variant for /route (indented under stop row) or compact variant for map stop popup
  const wrapperClass = variant === 'compact' ? 'pt-1' : 'ps-9 pb-3 pt-1';

  return (
    <div className={wrapperClass}>
      {tutankhamunQueue ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface border border-hairline px-3 py-2">
          <div className="space-y-0.5 min-w-0">
            <p className="inline-flex items-center gap-1.5 text-label font-medium text-ink">
              <CheckCircle size={15} weight="fill" className="text-secondary shrink-0" aria-hidden="true" />
              <span>
                {isAr ? 'في طابور توت عنخ آمون' : 'In Tutankhamun queue'}
              </span>
            </p>
            <p className="text-label text-ink-muted tabular-nums" dir="ltr">
              {tutankhamunQueue.ticketCode} · Return {tutankhamunQueue.returnWindow} · Simulated for demo
            </p>
          </div>
          <button
            type="button"
            onClick={leaveTutankhamunQueue}
            className="min-h-[44px] px-3 text-label text-ink-muted hover:text-ink underline underline-offset-4 cursor-pointer shrink-0"
          >
            {isAr ? 'مغادرة' : 'Leave'}
          </button>
        </div>
      ) : (
        <div className="space-y-1">
          <button
            type="button"
            onClick={joinTutankhamunQueue}
            className="min-h-[44px] px-3.5 rounded-control bg-surface border border-hairline-strong text-label font-medium text-ink inline-flex items-center gap-2 cursor-pointer hover:bg-surface-alt"
          >
            <Ticket size={16} weight="regular" aria-hidden="true" />
            <span>
              {isAr ? 'انضم لطابور عرض توت عنخ آمون' : 'Join Tutankhamun viewing queue'}
            </span>
            <span className="text-ink-muted tabular-nums" dir="ltr">
              (~{estimate.waitMinutes} min)
            </span>
          </button>
          <p className="text-label text-ink-muted">
            {isAr
              ? 'طابور افتراضي محاكى لهذا العرض لتجنب الانتظار الطويل.'
              : 'Simulated virtual queue for this demo — avoid waiting in line.'}
          </p>
        </div>
      )}
    </div>
  );
}
