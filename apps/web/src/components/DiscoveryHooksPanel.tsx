import { useEffect, useState } from 'react';
import type {
  CompletedDiscoveryHookSummary,
  DiscoveryHookOffer,
  RouteStop,
  ScenicRoute,
} from '@gem/shared';
import { apiClient } from '../api/client.js';
import { useI18n } from '../i18n.js';

interface Props {
  sessionId?: string;
}

/**
 * Clean visitor journey view for the Route tab.
 * Finishing a gallery pops up a focused, visually clear Curator Discovery popup
 * (and a celebratory Mystery Solved popup when completing an accepted discovery).
 */
export function DiscoveryHooksPanel({ sessionId }: Props) {
  const { t } = useI18n();
  const [route, setRoute] = useState<ScenicRoute | null>(null);
  const [walletPoints, setWalletPoints] = useState<number>(0);
  const [pendingHook, setPendingHook] = useState<DiscoveryHookOffer | null>(null);
  const [acceptedHook, setAcceptedHook] = useState<DiscoveryHookOffer | null>(null);
  const [revealed, setRevealed] = useState<CompletedDiscoveryHookSummary | null>(null);
  const [busy, setBusy] = useState(false);

  const [resolvedSessionId, setResolvedSessionId] = useState<string | undefined>(
    sessionId ?? localStorage.getItem('gem_session_id') ?? undefined,
  );
  const effectiveSessionId = resolvedSessionId;

  async function loadJourney(sid: string) {
    const [r, w, hooks] = await Promise.all([
      apiClient.getRoute(sid),
      apiClient.getWallet(sid),
      apiClient.listDiscoveryHooks(sid),
    ]);
    setRoute(r);
    setWalletPoints(w.available_points);
    setAcceptedHook(hooks.active_accepted);
    if (!hooks.active_accepted) {
      const latestOffered = [...hooks.offers].reverse().find((o) => o.status === 'offered') ?? null;
      setPendingHook(latestOffered);
    } else {
      setPendingHook(null);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function init() {
      let sid = sessionId ?? localStorage.getItem('gem_session_id') ?? undefined;
      if (sid) {
        try {
          await loadJourney(sid);
          if (!cancelled) setResolvedSessionId(sid);
          return;
        } catch {
          localStorage.removeItem('gem_session_id');
          sid = undefined;
        }
      }
      const created = await apiClient.createSession({
        ticket_ref: 'GEM-DEMO-298',
        visit_date: '2026-12-10',
        language: 'en',
      });
      if (cancelled) return;
      localStorage.setItem('gem_session_id', created.session_id);
      setResolvedSessionId(created.session_id);
      await loadJourney(created.session_id);
    }
    init().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const activeStop: RouteStop | undefined = route?.stops.find((s) => s.status === 'active');

  async function handleFinishGallery(stop: RouteStop) {
    if (!effectiveSessionId) return;
    setBusy(true);
    try {
      const artifactId = stop.featured_artifact_ids[0];
      const checkinRes = artifactId
        ? await apiClient.checkin(effectiveSessionId, {
            type: stop.gallery_id === 'grand-hall' ? 'photo_quest' : 'qr_scan',
            artifact_id: artifactId,
          })
        : await apiClient.checkin(effectiveSessionId, {
            type: 'fog_clear',
            gallery_id: stop.gallery_id,
          });

      setWalletPoints(checkinRes.total_points);

      if (checkinRes.completed_discovery_hook) {
        setRevealed(checkinRes.completed_discovery_hook);
        setAcceptedHook(null);
      }

      if (checkinRes.next_discovery_hook) {
        setPendingHook(checkinRes.next_discovery_hook);
      } else {
        const next = await apiClient.getNextDiscoveryHook(effectiveSessionId, {
          source_gallery_id: stop.gallery_id,
          trigger: 'gallery_completed',
        });
        setPendingHook(next.hook);
      }

      const updatedRoute = await apiClient.getRoute(effectiveSessionId);
      setRoute(updatedRoute);
    } finally {
      setBusy(false);
    }
  }

  async function handleAcceptHook() {
    if (!effectiveSessionId || !pendingHook) return;
    setBusy(true);
    try {
      const res = await apiClient.acceptDiscoveryHook(effectiveSessionId, pendingHook.offer_id);
      setAcceptedHook(res.offer);
      setPendingHook(null);
      setRoute(res.route);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeclineHook() {
    if (!effectiveSessionId || !pendingHook) return;
    setBusy(true);
    try {
      const res = await apiClient.declineDiscoveryHook(effectiveSessionId, pendingHook.offer_id);
      if (res.route) setRoute(res.route);
      setPendingHook(null);
    } finally {
      setBusy(false);
    }
  }

  if (!effectiveSessionId || !route) {
    return (
      <section className="card">
        <p>{t({ en: 'Loading your museum route...', ar: 'جاري تحميل مسارك في المتحف...' })}</p>
      </section>
    );
  }

  const showRevealPopup = Boolean(revealed);
  const showHookPopup = !showRevealPopup && Boolean(pendingHook);

  return (
    <>
      <section className="card">
        <div className="dh-header-row">
          <h2>{t({ en: 'Your Museum Journey', ar: 'رحلتك داخل المتحف' })}</h2>
          <span className="pill dh-points-pill">★ {walletPoints} pts</span>
        </div>

        {activeStop && (
          <div
            className={`dh-current-stop-box ${
              acceptedHook?.target_gallery_id === activeStop.gallery_id ? 'dh-stop-discovery-glow' : ''
            }`}
          >
            <div className="dh-header-row">
              <div className="dh-control-label" style={{ marginBlockStart: 0 }}>
                {acceptedHook?.target_gallery_id === activeStop.gallery_id
                  ? t({ en: '✨ Next Discovery Stop', ar: '✨ محطة الاستكشاف التالية' })
                  : t({ en: 'Currently Visiting', ar: 'تزور الآن' })}
              </div>
              <span className="pill">
                {activeStop.crowd_level === 'low'
                  ? t({ en: 'Calm', ar: 'هادئة' })
                  : activeStop.crowd_level}
              </span>
            </div>
            <div className="dh-stop-top" style={{ marginBlockStart: 6 }}>
              <strong>{t(activeStop.gallery_name)}</strong>
            </div>
            {acceptedHook && acceptedHook.target_gallery_id === activeStop.gallery_id && (
              <p className="dh-status-note">
                {t({
                  en: `Finish this gallery to unlock the story & earn +${acceptedHook.bonus_points} pts`,
                  ar: `أتمم هذه القاعة لكشف القصة وكسب +${acceptedHook.bonus_points} نقطة`,
                })}
              </p>
            )}
            <button
              type="button"
              className="primary-btn"
              style={{ width: '100%', marginBlockStart: 10 }}
              disabled={busy}
              onClick={() => handleFinishGallery(activeStop)}
            >
              {t({
                en: `Finish ${activeStop.gallery_name.en} ✓`,
                ar: `أتممت زيارة ${activeStop.gallery_name.ar} ✓`,
              })}
            </button>
          </div>
        )}

        <ol className="dh-route-list">
          {route.stops.map((stop) => {
            const isAcceptedDiscovery = acceptedHook?.target_gallery_id === stop.gallery_id;
            return (
              <li
                key={stop.gallery_id}
                className={`dh-stop dh-stop-${stop.status} ${
                  isAcceptedDiscovery ? 'dh-stop-discovery-glow' : ''
                }`}
              >
                <div className="dh-stop-top">
                  <strong>
                    {stop.order}. {t(stop.gallery_name)}
                  </strong>
                  <span className="dh-stop-status">
                    {isAcceptedDiscovery
                      ? t({ en: 'DISCOVERY ✨', ar: 'استكشاف ✨' })
                      : stop.status.toUpperCase()}
                  </span>
                </div>
                <div className="dh-stop-meta">
                  {stop.walk_from_prev_min} min walk · {stop.estimated_duration_min} min ·{' '}
                  {stop.crowd_level}
                  {stop.must_see ? ' · MUST-SEE' : ''}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {showRevealPopup && revealed && (
        <div
          className="dh-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setRevealed(null)}
        >
          <div className="dh-modal-sheet dh-modal-v2" onClick={(e) => e.stopPropagation()}>
            <div className="dh-modal-banner dh-banner-reveal">
              <div className="dh-banner-left">
                <span className="dh-banner-icon" aria-hidden="true">
                  ✦
                </span>
                <div>
                  <div className="dh-banner-title">
                    {t({ en: 'Discovery Unlocked', ar: 'تم كشف القصة' })}
                  </div>
                  <div className="dh-banner-sub">
                    {t(revealed.target_gallery_name)}
                  </div>
                </div>
              </div>
              <span className="dh-bonus-badge dh-bonus-glow">
                +{revealed.bonus_points_awarded} pts
              </span>
            </div>

            <div className="dh-modal-content">
              <p className="dh-modal-body" style={{ marginBlockEnd: 18 }}>
                {t(revealed.arrival_reveal)}
              </p>
              <button
                type="button"
                className="primary-btn dh-cta-btn"
                onClick={() => setRevealed(null)}
              >
                {t({ en: 'Continue Journey →', ar: 'متابعة الرحلة ←' })}
              </button>
            </div>
          </div>
        </div>
      )}

      {showHookPopup && pendingHook && (
        <div
          className="dh-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={handleDeclineHook}
        >
          <div className="dh-modal-sheet dh-modal-v2" onClick={(e) => e.stopPropagation()}>
            <div className="dh-modal-banner">
              <div className="dh-banner-left">
                <span className="dh-banner-icon" aria-hidden="true">
                  {pendingHook.trigger === 'crowd_redistribution' ? '🌿' : '✨'}
                </span>
                <div>
                  <div className="dh-banner-title">
                    {pendingHook.trigger === 'crowd_redistribution'
                      ? t({ en: 'Skip the Crowd Ahead', ar: 'تجنّب الازدحام أمامك' })
                      : t({ en: 'Hidden Gem Nearby', ar: 'جوهرة مخفية قريبة منك' })}
                  </div>
                  <div className="dh-banner-sub">
                    {t({ en: 'Picked for your interests', ar: 'مختارة حسب اهتماماتك' })}
                  </div>
                </div>
              </div>
              <span className="dh-bonus-badge dh-bonus-glow">
                +{pendingHook.bonus_points} pts
              </span>
            </div>

            <div className="dh-modal-content">
              <h3 className="dh-hero-hook">{t(pendingHook.question)}</h3>

              <div className="dh-dest-card">
                <div className="dh-dest-title">{t(pendingHook.target_gallery_name)}</div>
                <div className="dh-dest-badges">
                  <span className="dh-mini-badge">🚶 {pendingHook.estimated_walk_min} min</span>
                  {pendingHook.crowd_level === 'low' && (
                    <span className="dh-mini-badge dh-badge-calm">
                      ● {t({ en: 'Calm now', ar: 'هادئة الآن' })}
                    </span>
                  )}
                  {pendingHook.step_free_verified && (
                    <span className="dh-mini-badge">
                      ✓ {t({ en: 'Step-free', ar: 'بدون درجات' })}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                className="primary-btn dh-cta-btn"
                disabled={busy}
                onClick={handleAcceptHook}
              >
                {t({ en: 'Take Me There →', ar: 'خذني إلى هناك ←' })}
              </button>

              <button
                type="button"
                className="dh-skip-link"
                disabled={busy}
                onClick={handleDeclineHook}
              >
                {t({ en: 'No thanks, keep my route', ar: 'لا شكراً، أبقِ مساري' })}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
