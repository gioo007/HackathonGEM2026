'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Translate,
  Warning,
  Wheelchair,
} from '@phosphor-icons/react';
import { DiscoveryHookCard } from '@/components/DiscoveryHookCard';
import { TutankhamunQueueControl } from '@/components/TutankhamunQueueControl';
import {
  ErrorBanner,
  LinkButton,
  LoadingSkeleton,
  MustSeeTag,
  SectionHeading,
  VerifiedTag,
} from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
import { getLevelMeta } from '@/lib/api';
import { formatCrowdSourceLabel, getCrowdBand } from '@/lib/crowd';
import { MUSEUM_HOURS } from '@/lib/museumHours';
import { getArtifactNameAr, getGalleryNameAr } from '@/lib/seedGraph';
import {
  getMotionPermissionState,
  requestMotionAndCompassPermission,
} from '@/lib/sensors';
import { STRINGS } from '@/lib/strings';

function formatFloorLabel(floor: number | undefined, isAr: boolean): string {
  if (isAr) {
    if (floor === 0) return 'الطابق الأرضي';
    if (floor === 1) return 'الطابق 1';
    if (floor === 2) return 'الطابق 2';
    return 'قاعة';
  }
  if (floor === 0) return 'Ground floor';
  if (floor === 1) return 'Level 1';
  if (floor === 2) return 'Level 2';
  return 'Gallery';
}

/**
 * The Plan (/route) — Visual system reference screen & Beats 1, 3, 4, 5, 7 + Arabic RTL surface.
 */
export default function RouteRevealPage() {
  const {
    ready,
    visitor,
    route,
    quests,
    engagementConfig,
    effectiveHomeMode,
    currentDiscoveryHook,
    acceptDiscoveryHook,
    declineDiscoveryHook,
    ensureRoute,
    errorMessage,
    clearError,
  } = useJourney();

  const [lang, setLang] = useState<'en' | 'ar'>('en');
  const isAr = lang === 'ar';

  useEffect(() => {
    if (ready && !route) {
      ensureRoute();
    }
  }, [ready, route, ensureRoute]);

  useEffect(() => {
    if (getMotionPermissionState() !== 'idle') return;
    void requestMotionAndCompassPermission();

    const onFirstTap = () => {
      if (getMotionPermissionState() === 'idle') {
        void requestMotionAndCompassPermission();
      }
      window.removeEventListener('click', onFirstTap, true);
    };
    window.addEventListener('click', onFirstTap, true);
    return () => {
      window.removeEventListener('click', onFirstTap, true);
    };
  }, []);

  const startHref = effectiveHomeMode === 'quests' ? '/visit/quests' : '/visit';
  const levelMeta = getLevelMeta(visitor?.level ?? 'old-kingdom');

  const walkMinutes =
    route?.walkMinutes ??
    (route
      ? route.stops.reduce((sum, st) => sum + st.walkingMinutesFromPrevious, 0)
      : 0);
  const lookMinutes =
    route?.lookMinutes ??
    (route ? route.stops.reduce((sum, st) => sum + st.minutes, 0) : 0);
  const totalMinutes = walkMinutes + lookMinutes;
  const crowdSourceLabel = formatCrowdSourceLabel(route?.crowdStatus);
  const showSeatingCallout = Boolean(
    visitor?.needs.includes('avoidStairs') || visitor?.needs.includes('wheelchair'),
  );
  const showQuietCallout = Boolean(visitor?.needs.includes('lowSensory'));
  const showStepFreeBadges = Boolean(route?.accessibleOnly);
  const unfitMustSees = route?.unfitMustSees ?? [];

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      lang={isAr ? 'ar' : 'en'}
      className="flex-1 flex flex-col px-gutter py-6 gap-6"
    >
      {/* Header: at most one micro label, language toggle, and one display title */}
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-micro uppercase text-ink-muted">
            {isAr ? 'المتحف المصري الكبير' : STRINGS.museumName}
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setLang((cur) => (cur === 'en' ? 'ar' : 'en'))}
              aria-label={isAr ? 'Switch plan to English' : 'Switch plan to Arabic'}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-label text-ink hover:opacity-80 cursor-pointer"
            >
              <Translate size={16} weight="regular" aria-hidden="true" />
              <span>{isAr ? 'English' : 'العربية'}</span>
            </button>
            <Link
              href="/route/why"
              className="min-h-[44px] inline-flex items-center text-label text-ink-muted hover:text-ink underline-offset-4 hover:underline"
            >
              {isAr ? 'كيف بُني المسار' : 'How we built this'}
            </Link>
          </div>
        </div>

        <SectionHeading
          title={
            isAr
              ? 'مسارك في المتحف'
              : engagementConfig.showQuestLayer
                ? 'Your discovery route'
                : STRINGS.route.title
          }
          as="h1"
        />
      </header>

      <ErrorBanner
        message={errorMessage}
        actionLabel={STRINGS.common.errorAction}
        onAction={clearError}
      />

      {!route ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          {/* Three numbers on one line: walk, look, total (tabular LTR figures; total in accent) */}
          <section aria-label={isAr ? 'ملخص وقت المسار' : 'Route time summary'} className="space-y-2">
            <dl className="grid grid-cols-3 gap-3 border-b border-hairline pb-4">
              <div className="space-y-1">
                <dt className="text-label text-ink-muted">{isAr ? 'المشي' : 'Walk'}</dt>
                <dd className="text-subhead text-ink tabular-nums">
                  <span dir="ltr" className="inline-block">
                    {walkMinutes}
                  </span>{' '}
                  <span className="text-label text-ink-muted font-medium">
                    {isAr ? 'د' : 'min'}
                  </span>
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-label text-ink-muted">{isAr ? 'المشاهدة' : 'Look'}</dt>
                <dd className="text-subhead text-ink tabular-nums">
                  <span dir="ltr" className="inline-block">
                    {lookMinutes}
                  </span>{' '}
                  <span className="text-label text-ink-muted font-medium">
                    {isAr ? 'د' : 'min'}
                  </span>
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-label text-ink-muted">{isAr ? 'الإجمالي' : 'Total'}</dt>
                <dd className="text-subhead text-accent tabular-nums">
                  <span dir="ltr" className="inline-block">
                    {totalMinutes}
                  </span>{' '}
                  <span className="text-label text-accent font-medium">
                    {isAr ? 'د' : 'min'}
                  </span>
                </dd>
              </div>
            </dl>
            <p className="text-label text-ink-muted max-w-[68ch] tabular-nums">
              {isAr ? (
                <>
                  <span dir="ltr" className="inline-block">
                    {route.stops.length}
                  </span>{' '}
                  محطات ·{' '}
                  <span dir="ltr" className="inline-block">
                    {(route.walkingMetres / 1000).toFixed(2)} km
                  </span>{' '}
                  مشي محسوبة من شبكة قاعات المتحف (دقيقتان لكل طابق بالمصعد، دقيقة بالدرج)؛
                  الازدحام تقديري من الأيام المعتادة.
                </>
              ) : (
                <>
                  {route.stops.length} stops · {(route.walkingMetres / 1000).toFixed(2)} km walk
                  {' '}— computed from the GEM gallery graph (2 min/floor lift, 1 min/floor stairs);
                  look time per artifact. Crowd: {crowdSourceLabel}.
                </>
              )}
            </p>
          </section>

          {/* Route notes, crowd reroute signal, closing-time notice, and accessibility summary */}
          <section aria-label={isAr ? 'ملاحظات المسار' : 'Route notes'} className="space-y-3">
            {route.crowdAlertMessage ? (
              <div className="border-s-2 border-warn ps-3 py-1 flex items-start gap-2">
                <Warning
                  size={16}
                  weight="bold"
                  className="text-warn shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="text-body text-ink max-w-[68ch]">
                    {isAr
                      ? 'تم تعديل ترتيب القاعات المزدحمة مع الإبقاء على المحطات التي لا يمكن تفويتها.'
                      : route.crowdAlertMessage}
                  </p>
                  <p className="text-label text-ink-muted">
                    {isAr ? 'مصدر الازدحام: بيانات تقديرية أو محاكاة للعرض' : crowdSourceLabel}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-body text-ink-muted max-w-[68ch]">
                {isAr
                  ? 'مسار مصمم للاكتشاف والتدرج المعماري من البهو العظيم حتى إطلالة الأهرامات، وليس أقصر طريق.'
                  : engagementConfig.copyDensity === 'explanatory'
                    ? route.explainerLong ?? route.explainer
                    : route.explainer}
              </p>
            )}

            {route.lastReplan && !isAr && (
              <div className="border-s-2 border-hairline-strong ps-3 py-1 space-y-1">
                <p className="text-label text-ink font-medium">{route.lastReplan.headline}</p>
                <Link
                  href="/visit/ask"
                  className="text-label text-ink-muted underline underline-offset-4 hover:text-ink"
                >
                  View change log
                </Link>
              </div>
            )}

            {route.closingTimeCapped && (
              <p className="text-label text-warn max-w-[68ch]">
                {isAr
                  ? `تم تقليص المسار لينتهي قبل إغلاق المتحف. ${MUSEUM_HOURS.summaryAr}`
                  : `Plan capped to finish before closing. ${MUSEUM_HOURS.summaryEn}`}
              </p>
            )}

            {route.accessibilityNote && (
              <div className="border-s-2 border-secondary ps-3 py-1 flex items-start gap-2">
                <Wheelchair
                  size={16}
                  weight="regular"
                  className="text-secondary shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="text-label text-ink max-w-[68ch]">
                  {isAr
                    ? 'مسار ميسّر عبر المصاعد والمنحدرات المتحققة على شبكة القاعات.'
                    : route.accessibilityNote}
                </p>
              </div>
            )}

            {engagementConfig.showQuestLayer && !isAr && (
              <p className="text-label text-ink-muted tabular-nums">
                {levelMeta.label} · {(visitor?.points ?? 0).toLocaleString()} pts ·{' '}
                {quests.filter((q) => q.state === 'done').length} of {quests.length} quests
                complete
              </p>
            )}
          </section>

          {/* Must-see items that could not fit in the current budget (never silently dropped) */}
          {unfitMustSees.length > 0 && (
            <section
              aria-label={isAr ? 'محطات لم يتسع لها الوقت' : 'Could not fit in this budget'}
              className="border-s-2 border-warn ps-3 py-1 space-y-2"
            >
              <p className="text-label font-medium text-warn">
                {isAr
                  ? 'لم يتسع الوقت لهذه المحطات الأساسية (لم تُحذف بصمت):'
                  : 'Could not fit in your current time budget:'}
              </p>
              <ul className="space-y-1">
                {unfitMustSees.map((item) => (
                  <li key={item.artifactId} className="text-label text-ink-muted max-w-[68ch]">
                    <span className="text-ink font-medium">
                      {isAr ? getArtifactNameAr(item.artifactId, item.artifactName) : item.artifactName}
                    </span>{' '}
                    — {item.reason}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Stops list on bare ground with hairlines between rows */}
          <section aria-label={isAr ? 'المحطات بالترتيب' : 'Stops in order'} className="space-y-3">
            <h2 className="font-display text-title text-ink">
              {isAr ? 'المحطات بالترتيب' : 'Stops in order'}
            </h2>

            <ol className="divide-y divide-hairline border-y border-hairline">
              {route.stops.map((stop, idx) => {
                const artifact = SEED_ARTIFACTS.find((a) => a.id === stop.artifactId);
                const gallery = SEED_GALLERIES.find((g) => g.id === stop.galleryId);
                const quest = quests.find((q) => q.id === stop.questId);
                const crowdBand = getCrowdBand(stop.crowdAtArrival);
                const isMustSee = Boolean(stop.mustSee ?? artifact?.mustSee);
                const walkMetres = stop.walkDistanceM ?? 0;

                const artifactLabel = isAr
                  ? getArtifactNameAr(stop.artifactId, artifact?.name ?? stop.artifactId)
                  : artifact?.name ?? stop.artifactId;
                const galleryLabel = isAr
                  ? getGalleryNameAr(stop.galleryId, stop.artifactId)
                  : gallery?.name ?? 'Gallery';

                return (
                  <li key={stop.id}>
                    {/* Quiet single-line walk leg between stops */}
                    {idx > 0 && (
                      <div className="pt-3 pb-1 text-label text-ink-muted tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span dir="ltr" className="inline-block">
                          {walkMetres} m · {stop.walkingMinutesFromPrevious}{' '}
                          {isAr ? 'د' : 'min'}
                        </span>
                        {stop.floorTransfer && (
                          <span>
                            ·{' '}
                            {isAr
                              ? `${stop.floorTransfer.type === 'lift' ? 'مصعد' : 'درج'} إلى ${formatFloorLabel(stop.floorTransfer.toFloor, true)}`
                              : `${stop.floorTransfer.type === 'lift' ? 'Lift' : 'Stairs'} to ${formatFloorLabel(stop.floorTransfer.toFloor, false)} (${stop.floorTransfer.minutes} min)`}
                          </span>
                        )}
                        {showStepFreeBadges && stop.stepFreeVerified && (
                          <>
                            <span>·</span>
                            <VerifiedTag label={isAr ? 'خالٍ من الدرجات' : 'Step-free'} />
                          </>
                        )}
                      </div>
                    )}

                    <Link
                      href={`/visit/stop/${stop.artifactId}`}
                      className={`flex items-start gap-3 py-3 min-h-[44px] hover:opacity-85 transition-opacity duration-quiet ease-out ${
                        isMustSee ? 'border-s-2 border-warn ps-3 -ms-3' : ''
                      }`}
                    >
                      <span
                        dir="ltr"
                        className={`w-6 shrink-0 pt-1 text-label tabular-nums ${
                          isMustSee ? 'text-ink font-semibold' : 'text-ink-muted'
                        }`}
                      >
                        {String(stop.order).padStart(2, '0')}
                      </span>

                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="text-subhead text-ink leading-snug">{artifactLabel}</p>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-label text-ink-muted">
                          <span>{galleryLabel}</span>
                          <span>·</span>
                          <span>{formatFloorLabel(gallery?.floor, isAr)}</span>
                          {isMustSee && (
                            <>
                              <span>·</span>
                              <MustSeeTag label={isAr ? 'لا يمكن تفويتها' : 'Must-see'} />
                            </>
                          )}
                          {crowdBand.isBusy && (
                            <>
                              <span>·</span>
                              <span className="text-warn font-medium">
                                {isAr ? 'مزدحم' : 'Busy'}
                              </span>
                            </>
                          )}
                          {showSeatingCallout && stop.hasSeating && (
                            <>
                              <span>·</span>
                              <span className="text-secondary">
                                {isAr ? 'مقاعد متوفرة' : 'Seating'}
                              </span>
                            </>
                          )}
                          {showQuietCallout && stop.isQuietGallery && (
                            <>
                              <span>·</span>
                              <span className="text-secondary">
                                {isAr ? 'قاعة هادئة' : 'Quiet hall'}
                              </span>
                            </>
                          )}
                        </div>

                        {!isAr && engagementConfig.showStopReasons && (
                          <p className="text-body text-ink-muted max-w-[68ch] pt-1">
                            {engagementConfig.reframeQuestsAsNotes && quest
                              ? `Look for this: ${quest.objective}`
                              : stop.reason}
                          </p>
                        )}
                      </div>

                      {/* Clock time and look minutes: always tabular LTR */}
                      <div
                        dir="ltr"
                        className="shrink-0 text-right tabular-nums pt-1 space-y-0.5"
                      >
                        <p className="text-label text-ink">{stop.startTime}</p>
                        <p className="text-label text-ink-muted">
                          {stop.minutes} {isAr ? 'د' : 'min'}
                        </p>
                      </div>
                    </Link>

                    {/* Virtual queue action shown once for the Tutankhamun Galleries */}
                    {stop.galleryId === 'gal-tutankhamun' &&
                      route.stops.findIndex((s) => s.galleryId === 'gal-tutankhamun') === idx && (
                        <TutankhamunQueueControl variant="inline" lang={lang} />
                      )}
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Beat 5 — Personalized Discovery Hook (1 tap to fold a quiet gallery into the route) */}
          {!isAr && currentDiscoveryHook && (
            <DiscoveryHookCard
              offer={currentDiscoveryHook}
              reasonContext={`Picked from 21 curated GEM hooks for your interests (${(visitor?.interests ?? ['highlights']).join(', ')}).`}
              onAccept={async (offer) => {
                await acceptDiscoveryHook(offer);
              }}
              onDecline={declineDiscoveryHook}
            />
          )}

          {/* One primary accent action at the bottom + quiet secondary links */}
          <footer className="space-y-3 pt-2 pb-4">
            <LinkButton href={startHref} variant="primary" fullWidth>
              <span>{isAr ? 'ابدأ الزيارة' : STRINGS.route.startCta}</span>
              <ArrowRight
                size={18}
                weight="regular"
                className={isAr ? 'rotate-180' : ''}
                aria-hidden="true"
              />
            </LinkButton>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <LinkButton href="/visit/ask" variant="tertiary" className="text-label px-0">
                {isAr ? 'تعديل المسار' : STRINGS.visit.adjustRouteLabel}
              </LinkButton>
              <LinkButton href="/galleries?view=map" variant="tertiary" className="text-label px-0">
                {isAr ? 'عرض خريطة القاعات' : STRINGS.route.mapCta}
              </LinkButton>
              <LinkButton href="/onboarding/theme" variant="tertiary" className="text-label px-0">
                {isAr ? 'إعدادات الزيارة' : 'Accessibility & pace'}
              </LinkButton>
            </div>

            <div className="pt-3 border-t border-hairline flex items-center justify-between text-label text-ink-muted">
              <Link href="/route/why" className="min-h-[44px] inline-flex items-center hover:text-ink">
                {isAr ? 'كيف نخطط المسار' : 'How this plan is built'}
              </Link>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event('gem:open-demo'))}
                className="min-h-[44px] inline-flex items-center text-label text-ink-muted hover:text-ink cursor-pointer"
              >
                {isAr ? 'أدوات العرض' : 'Demo controls'}
              </button>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
