'use client';

import {
  useAudioGuide,
  type AudioAgeTier,
  type AudioInterestLens,
  type LocalizedText,
} from '@/audio/AudioGuideContext';

const AGE_TIER_OPTIONS: Array<{ id: AudioAgeTier; label: LocalizedText }> = [
  { id: 'kids', label: { en: 'Kids (5–11)', ar: 'أطفال (5–11)' } },
  { id: 'teens', label: { en: 'Teens (12–17)', ar: 'يافعون (12–17)' } },
  { id: 'adults', label: { en: 'Adults (18–59)', ar: 'بالغون (18–59)' } },
  { id: 'seniors', label: { en: 'Seniors (60+)', ar: 'كبار السن (60+)' } },
];

const LENS_OPTIONS: Array<{ id: AudioInterestLens; label: LocalizedText }> = [
  { id: 'royal_power', label: { en: 'Royal Icons', ar: 'الملوك' } },
  { id: 'architecture', label: { en: 'Architecture', ar: 'العمارة' } },
  { id: 'mysteries', label: { en: 'Mysteries', ar: 'الأسرار' } },
  { id: 'daily_life', label: { en: 'Daily Life', ar: 'الحياة اليومية' } },
  { id: 'craftsmanship', label: { en: 'Craftsmanship', ar: 'الحرفية' } },
];

const SPEED_OPTIONS = [0.85, 1.0, 1.2];

export function AudioHeadsetPlayer({ lang = 'en' }: { lang?: 'en' | 'ar' }) {
  const t = (text: LocalizedText) => (lang === 'ar' ? text.ar : text.en);
  const {
    guide,
    currentTrack,
    status,
    activeSegmentIndex,
    drawerOpen,
    error,
    setDrawerOpen,
    playTarget,
    togglePlayPause,
    replaySegment,
    playNextInQueue,
    updatePreferences,
  } = useAudioGuide();

  const activePersona = currentTrack?.persona ?? guide?.persona;
  const prefs = guide?.preferences;

  async function handleQuickStart() {
    if (currentTrack) {
      togglePlayPause();
      return;
    }
    const first = guide?.queue[0];
    if (first) {
      await playTarget(first.target_type, first.target_id);
    } else {
      await playTarget('gallery', 'grand-hall');
    }
  }

  return (
    <div
      className="fixed bottom-20 inset-x-0 max-w-md mx-auto px-3 z-40 pointer-events-none"
      aria-label={t({ en: 'Smart Audio Headset', ar: 'السماعة الصوتية الذكية' })}
    >
      {drawerOpen && (
        <section
          className="pointer-events-auto mb-2 max-h-[60vh] overflow-y-auto rounded-2xl bg-white border border-stone-200 p-4 shadow-xl flex flex-col gap-3 text-slate-900"
          aria-live="polite"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                🎧 {t({ en: 'Smart Museum Headset', ar: 'السماعة المتحفية الذكية' })}
              </div>
              <h3 className="text-base font-semibold mt-0.5">
                {currentTrack
                  ? t(currentTrack.title)
                  : t({
                      en: 'Ready for Your Personalized Tour',
                      ar: 'جاهز لجولتك الصوتية المخصصة',
                    })}
              </h3>
            </div>
            <button
              type="button"
              className="w-8 h-8 rounded-full border border-stone-200 bg-stone-50 text-slate-700"
              onClick={() => setDrawerOpen(false)}
              aria-label={t({ en: 'Minimize audio player', ar: 'تصغير المشغل الصوتي' })}
            >
              ✕
            </button>
          </div>

          {activePersona && (
            <div className="flex flex-wrap gap-1.5">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900">
                {t(activePersona.age_tier_label)}
              </span>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-sky-100 text-sky-900">
                {t(activePersona.interest_lens_label)}
              </span>
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-stone-100 text-stone-700">
                {t(activePersona.voice_profile.tone_label)}
              </span>
            </div>
          )}

          {currentTrack && (prefs?.captions_enabled ?? true) && (
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 max-h-36 overflow-y-auto flex flex-col gap-1.5">
              {currentTrack.segments.map((seg, idx) => (
                <p
                  key={seg.id}
                  className={`text-xs leading-relaxed px-2 py-1 rounded-lg ${
                    idx === activeSegmentIndex && status === 'playing'
                      ? 'bg-amber-100 text-slate-900 font-semibold'
                      : 'text-slate-600'
                  }`}
                >
                  {seg.text}
                </p>
              ))}
            </div>
          )}

          {error && <p className="text-xs text-red-700">{error}</p>}

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              className="py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-semibold disabled:opacity-50"
              onClick={replaySegment}
              disabled={!currentTrack}
            >
              ↺ {t({ en: 'Prev', ar: 'السابق' })}
            </button>
            <button
              type="button"
              className="py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold disabled:opacity-50"
              onClick={() => void handleQuickStart()}
              disabled={status === 'loading'}
            >
              {status === 'loading'
                ? '…'
                : status === 'playing'
                  ? `⏸ ${t({ en: 'Pause', ar: 'إيقاف مؤقت' })}`
                  : `▶ ${t({ en: 'Play', ar: 'تشغيل' })}`}
            </button>
            <button
              type="button"
              className="py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-semibold"
              onClick={() => void playNextInQueue()}
            >
              ⏭ {t({ en: 'Next', ar: 'التالي' })}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-semibold">
                {t({ en: 'Speed:', ar: 'السرعة:' })}
              </span>
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  className={`px-2 py-1 rounded-full border ${
                    (prefs?.speech_rate ?? 1.0) === spd
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-stone-200'
                  }`}
                  onClick={() => void updatePreferences({ speech_rate: spd })}
                >
                  {spd}x
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs?.auto_play_on_enter ?? true}
                onChange={(e) =>
                  void updatePreferences({ auto_play_on_enter: e.target.checked })
                }
              />
              <span>{t({ en: 'Auto-play', ar: 'تشغيل تلقائي' })}</span>
            </label>
          </div>

          <div className="border-t border-stone-200 pt-2">
            <div className="text-xs font-semibold text-slate-500 mb-1">
              {t({ en: 'Customize Age Style:', ar: 'تخصيص أسلوب العمر:' })}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {AGE_TIER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`text-xs px-2.5 py-1 rounded-full border ${
                    activePersona?.age_tier === opt.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-stone-200'
                  }`}
                  onClick={() => void updatePreferences({ age_tier_override: opt.id })}
                >
                  {t(opt.label)}
                </button>
              ))}
            </div>

            <div className="text-xs font-semibold text-slate-500 mt-2 mb-1">
              {t({ en: 'Interest Lens:', ar: 'زاوية الاهتمام:' })}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LENS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`text-xs px-2.5 py-1 rounded-full border ${
                    activePersona?.interest_lens === opt.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-stone-200'
                  }`}
                  onClick={() => void updatePreferences({ interest_lens_override: opt.id })}
                >
                  {t(opt.label)}
                </button>
              ))}
            </div>
          </div>

          {guide && guide.queue.length > 0 && (
            <div className="border-t border-stone-200 pt-2">
              <div className="text-xs font-semibold text-slate-500 mb-1.5">
                {t({ en: 'Your Personalized Audio Stops:', ar: 'محطاتك الصوتية المخصصة:' })}
              </div>
              <div className="flex flex-col gap-1">
                {guide.queue.slice(0, 6).map((item) => {
                  const isCurrent =
                    currentTrack?.target_type === item.target_type &&
                    currentTrack?.target_id === item.target_id;
                  return (
                    <button
                      key={`${item.target_type}:${item.target_id}`}
                      type="button"
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs text-start ${
                        isCurrent
                          ? 'border-amber-600 bg-amber-50 font-semibold'
                          : 'border-stone-200 bg-stone-50'
                      }`}
                      onClick={() => void playTarget(item.target_type, item.target_id)}
                    >
                      <span className="truncate">
                        {item.target_type === 'gallery' ? '🏛' : '🏺'} {t(item.title)}
                      </span>
                      <span className="text-slate-500 shrink-0">
                        ~{item.duration_est_sec}s {item.already_played ? '✓' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-slate-900 text-white border border-amber-500/50 shadow-lg">
        <button
          type="button"
          className="w-10 h-10 rounded-full bg-amber-600 text-white font-bold shrink-0"
          onClick={() => void handleQuickStart()}
          aria-label={
            status === 'playing'
              ? t({ en: 'Pause audio guide', ar: 'إيقاف الدليل الصوتي' })
              : t({ en: 'Play personalized audio guide', ar: 'تشغيل الدليل الصوتي المخصص' })
          }
        >
          {status === 'loading' ? '…' : status === 'playing' ? '⏸' : '▶'}
        </button>

        <button
          type="button"
          className="flex-1 min-w-0 text-start flex flex-col"
          onClick={() => setDrawerOpen(!drawerOpen)}
        >
          <span className="text-xs font-semibold truncate">
            🎧{' '}
            {currentTrack
              ? t(currentTrack.title)
              : t({
                  en: 'Smart Audio Headset · Tap to Listen',
                  ar: 'السماعة الذكية · اضغط للاستماع',
                })}
          </span>
          <span className="text-[11px] text-slate-300 truncate">
            {activePersona
              ? `${t(activePersona.age_tier_label)} · ${t(activePersona.interest_lens_label)}`
              : t({ en: 'Tailored to your age & interests', ar: 'مخصصة لعمرك واهتماماتك' })}
          </span>
        </button>

        <button
          type="button"
          className="w-9 h-9 rounded-full bg-white/10 text-white shrink-0"
          onClick={() => setDrawerOpen(!drawerOpen)}
          aria-expanded={drawerOpen}
        >
          {drawerOpen ? '▾' : '▴'}
        </button>
      </div>
    </div>
  );
}
