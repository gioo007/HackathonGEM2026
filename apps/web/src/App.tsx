import { useEffect, useState } from 'react';
import type { AmenityCategory, NearestAmenityResponse, VisitorSession } from '@gem/shared';
import { apiClient } from './api/client.js';
import { IndoorMap } from './components/IndoorMap.js';
import { useI18n } from './i18n.js';

type SliceTab = 'previsit' | 'onboarding' | 'route' | 'map' | 'wrapped';

const UTILITY_BUTTONS: Array<{ category: AmenityCategory; label: { en: string; ar: string } }> = [
  { category: 'toilet_acc', label: { en: 'Accessible WC', ar: 'دورة ذوي الهمم' } },
  { category: 'seating', label: { en: 'Seating', ar: 'مقاعد راحة' } },
  { category: 'meeting_point', label: { en: 'Rally Point', ar: 'نقطة تجمع' } },
  { category: 'emergency_exit', label: { en: 'Emergency', ar: 'طوارئ' } },
  { category: 'clinic', label: { en: 'Clinic', ar: 'عيادة' } },
  { category: 'security', label: { en: 'Security', ar: 'الأمن' } },
  { category: 'restaurant', label: { en: 'Café / Food', ar: 'مقاهي' } },
  { category: 'gate', label: { en: 'Nearest Gate', ar: 'أقرب بوابة' } },
];

export function App() {
  const { lang, toggleLang, t } = useI18n();
  const [activeTab, setActiveTab] = useState<SliceTab>('map');
  const [session, setSession] = useState<VisitorSession | null>(null);
  const [points, setPoints] = useState<number>(0);
  const [apiStatus, setApiStatus] = useState<string>('checking...');
  const [dockOpen, setDockOpen] = useState(false);
  const [nearestResult, setNearestResult] = useState<NearestAmenityResponse | null>(null);

  useEffect(() => {
    apiClient
      .health()
      .then((res) => setApiStatus(`API ${res.status}`))
      .catch(() => setApiStatus('API offline'));

    const savedId = localStorage.getItem('gem_session_id');
    if (savedId) {
      apiClient
        .getWallet(savedId)
        .then((w) => setPoints(w.available_points))
        .catch(() => {
          // Recreate session if server restarted without snapshot
          apiClient
            .createSession({ ticket_ref: 'GEM-DEMO-298', visit_date: '2026-12-10', language: lang })
            .then((s) => {
              localStorage.setItem('gem_session_id', s.session_id);
              setSession(s);
            })
            .catch(() => undefined);
        });
    } else {
      apiClient
        .createSession({ ticket_ref: 'GEM-DEMO-298', visit_date: '2026-12-10', language: lang })
        .then((s) => {
          localStorage.setItem('gem_session_id', s.session_id);
          setSession(s);
        })
        .catch(() => undefined);
    }
  }, []);

  async function handleUtilityTap(category: AmenityCategory) {
    const sid = session?.session_id ?? localStorage.getItem('gem_session_id');
    if (!sid) return;
    try {
      const res = await apiClient.nearestUtility(sid, category);
      setNearestResult(res);
    } catch {
      setNearestResult(null);
    }
  }

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div>
          <h1 className="brand-title">
            {t({ en: 'Your GEM, Your Way', ar: 'المتحف المصري الكبير على طريقتك' })}
          </h1>
          <div className="brand-sub">
            Hack Team 298 · {apiStatus}
            {points > 0 ? ` · ${points} pts` : ''}
          </div>
        </div>
        <button className="lang-btn" onClick={toggleLang} aria-label="Toggle language">
          {lang === 'en' ? 'العربية' : 'EN'}
        </button>
      </header>

      <main className={`main-content ${activeTab === 'map' ? 'map-fullbleed' : ''}`}>
        {activeTab === 'previsit' && (
          <section className="card">
            <h2>{t({ en: 'V1: Pre-Visit Portal & Gate Planner', ar: 'بوابة ما قبل الزيارة والبوابات' })}</h2>
            <p>
              {t({
                en: 'Ready for 3D 360° Walkthrough, interactive gallery preview, daily programmes, and transport-aware Google Maps gate handoff (GET /v1/previsit/bundle).',
                ar: 'جاهز للجولة الافتراضية 360° ومعاينة القاعات والبرنامج اليومي وتوجيه البوابات عبر خرائط جوجل.',
              })}
            </p>
            <div className="pill-row">
              <span className="pill">360° Grand Hall</span>
              <span className="pill">Programmes</span>
              <span className="pill">Gate + Parking</span>
            </div>
          </section>
        )}

        {activeTab === 'onboarding' && (
          <section className="card">
            <h2>{t({ en: 'V2: 2-Page Onboarding & Pharaoh Quiz', ar: 'التعريف السريع واختبار الفرعون' })}</h2>
            <p>
              {t({
                en: 'Ready for Theme, Special Needs, Group Mode (Family/School/Club/Company), 3-question Pharaoh Quiz, and Avatar Customizer (PATCH /v1/session/:id/onboarding).',
                ar: 'جاهز لاختيار السمة واحتياجات ذوي الهمم ونوع المجموعة واختبار الفرعون وتخصيص الشخصية.',
              })}
            </p>
          </section>
        )}

        {activeTab === 'route' && (
          <section className="card">
            <h2>{t({ en: 'V3: Scenic Route & Crowd Heatmap Routing', ar: 'المسار المخصص وخريطة الازدحام' })}</h2>
            <p>
              {t({
                en: 'Powered by ScenicRouteEngine + ready-to-use CrowdCamera heatmaps. Ready for timeline cards, live heatmap overlays, and automatic crowd-reroute notifications.',
                ar: 'مدعوم بمحرك المسار المخصص وخرائط الازدحام الجاهزة مع إشعارات التعديل التلقائي للمسار.',
              })}
            </p>
          </section>
        )}

        {activeTab === 'map' && (
          <IndoorMap session={session} onPointsUpdated={(total) => setPoints(total)} />
        )}

        {activeTab === 'wrapped' && (
          <section className="card">
            <h2>{t({ en: 'V5: Points Wallet, Vouchers & GEM Wrapped', ar: 'محفظة النقاط والقسائم وملخص زيارتك' })}</h2>
            <p>
              {t({
                en: 'Ready for idempotent points ledger, 5%–10% restaurant/souvenir vouchers, swipeable GEM Wrapped story cards, and 1-tap feedback.',
                ar: 'جاهز لمحفظة النقاط وقسائم الخصم وبطاقات ملخص زيارتك والتقييم السريع.',
              })}
            </p>
          </section>
        )}

        {nearestResult && (
          <section className="card" aria-live="polite">
            <h2>{t(nearestResult.amenity.name)}</h2>
            <p>
              {nearestResult.distance_m}m · ~{nearestResult.estimated_walk_min} min ·{' '}
              {nearestResult.step_free_verified ? 'Step-free ✓' : 'Standard path'}
            </p>
          </section>
        )}
      </main>

      {activeTab !== 'map' && (
        <div className="utility-dock-wrapper">
          <div className="utility-dock">
            <button
              className="primary-btn"
              style={{ width: '100%' }}
              onClick={() => setDockOpen((v) => !v)}
              aria-expanded={dockOpen}
            >
              {dockOpen
                ? t({ en: 'Hide Essential Utilities & Safety Bar', ar: 'إخفاء شريط المرافق والأمان' })
                : t({ en: 'Essential Utilities & Safety (8 Quick Actions)', ar: 'المرافق والأمان (8 اختصارات سريعة)' })}
            </button>

            {dockOpen && (
              <div className="utility-grid">
                {UTILITY_BUTTONS.map((btn) => (
                  <button
                    key={btn.category}
                    className="utility-btn"
                    onClick={() => handleUtilityTap(btn.category)}
                  >
                    {t(btn.label)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <nav className="bottom-nav" aria-label="Primary navigation">
        {(
          [
            ['previsit', { en: 'Pre-Visit', ar: 'قبل الزيارة' }],
            ['onboarding', { en: 'Profile', ar: 'ملفي' }],
            ['route', { en: 'Route', ar: 'المسار' }],
            ['map', { en: 'Explore', ar: 'استكشف' }],
            ['wrapped', { en: 'Rewards', ar: 'المكافآت' }],
          ] as Array<[SliceTab, { en: string; ar: string }]>
        ).map(([tab, label]) => (
          <button
            key={tab}
            className={`nav-item ${activeTab === tab ? 'active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {t(label)}
          </button>
        ))}
      </nav>
    </div>
  );
}
