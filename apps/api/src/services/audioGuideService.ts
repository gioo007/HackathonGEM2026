import {
  SEED_ARTIFACTS,
  SEED_AUDIO_SCRIPTS,
  SEED_GALLERIES,
  type Artifact,
  type AudioAgeTier,
  type AudioGuideQueueResponse,
  type AudioInterestLens,
  type AudioPersona,
  type AudioPreferences,
  type AudioQueueItem,
  type AudioScriptSeedEntry,
  type AudioScriptSegment,
  type AudioTrackRecommendation,
  type AudioTrackTargetType,
  type AudioVoiceProfile,
  type GalleryNode,
  type Language,
  type LocalizedText,
  type PersonalizedAudioTrack,
  type ScenicRoute,
  type VisitorSession,
} from '@gem/shared';
import { ttsAdapter } from '../adapters/ttsAdapter.js';

const AGE_TIER_LABELS: Record<AudioAgeTier, LocalizedText> = {
  kids: { en: 'Young Explorer (5–11)', ar: 'المستكشف الصغير (5–11)' },
  teens: { en: 'Teen Adventurer (12–17)', ar: 'مغامر اليافعين (12–17)' },
  adults: { en: 'Curatorial Guide (18–59)', ar: 'الدليل الثقافي (18–59)' },
  seniors: { en: 'Heritage Connoisseur (60+)', ar: 'خبير التراث (60+)' },
};

const INTEREST_LENS_LABELS: Record<AudioInterestLens, LocalizedText> = {
  royal_power: { en: 'Royal Icons & Power', ar: 'أيقونات الملوك والقوة' },
  architecture: { en: 'Architecture & Engineering', ar: 'العمارة والهندسة' },
  mysteries: { en: 'Hidden Mysteries & Beliefs', ar: 'الأسرار والمعتقدات' },
  daily_life: { en: 'Daily Life & Living Egypt', ar: 'الحياة اليومية ومصر الحية' },
  craftsmanship: { en: 'Art & Craftsmanship', ar: 'الفن والحرفية' },
  general: { en: 'Essential Highlights', ar: 'أبرز المحطات' },
};

export function createDefaultAudioPreferences(session?: Partial<VisitorSession>): AudioPreferences {
  const lowSensory = Boolean(session?.special_needs?.includes('low_sensory'));
  const slowerPace = Boolean(session?.special_needs?.includes('slower_pace'));
  return {
    enabled: true,
    auto_play_on_enter: !lowSensory,
    speech_rate: slowerPace ? 0.85 : lowSensory ? 0.9 : 1.0,
    captions_enabled: true,
    ambient_sound: !lowSensory,
  };
}

export function getEffectiveAudioPreferences(session: VisitorSession): AudioPreferences {
  const defaults = createDefaultAudioPreferences(session);
  return {
    ...defaults,
    ...(session.audio_preferences ?? {}),
  };
}

export function resolveAgeTier(
  session: VisitorSession,
  override?: AudioAgeTier,
): AudioAgeTier {
  if (override) return override;
  if (session.audio_preferences?.age_tier_override) {
    return session.audio_preferences.age_tier_override;
  }

  if (typeof session.age === 'number' && Number.isFinite(session.age)) {
    if (session.age <= 11) return 'kids';
    if (session.age <= 17) return 'teens';
    if (session.age >= 60) return 'seniors';
    return 'adults';
  }

  if (
    session.group_type === 'family_kids' ||
    session.group_type === 'school' ||
    session.group_type === 'orphanage'
  ) {
    return 'kids';
  }

  return 'adults';
}

export function resolveInterestLens(
  session: VisitorSession,
  override?: AudioInterestLens,
): AudioInterestLens {
  if (override) return override;
  if (session.audio_preferences?.interest_lens_override) {
    return session.audio_preferences.interest_lens_override;
  }

  const interestTokens = (session.interests ?? []).map((i) => i.toLowerCase());
  const hasAny = (keywords: string[]) =>
    interestTokens.some((tok) => keywords.some((kw) => tok.includes(kw)));

  if (hasAny(['architect', 'engineer', 'pyramid', 'monument', 'building', 'vista'])) {
    return 'architecture';
  }
  if (hasAny(['myster', 'secret', 'belief', 'afterlife', 'cave', 'papyr', 'myth', 'magic'])) {
    return 'mysteries';
  }
  if (hasAny(['daily', 'family', 'kids', 'game', 'living', 'society', 'hologram', 'food'])) {
    return 'daily_life';
  }
  if (hasAny(['art', 'craft', 'gold', 'jewelry', 'treasure', 'sculpt', 'photo', 'statue'])) {
    return 'craftsmanship';
  }
  if (hasAny(['royal', 'king', 'pharaoh', 'queen', 'tut', 'ramses', 'dynast'])) {
    return 'royal_power';
  }

  // Fall back to journey theme + Pharaoh archetype
  if (session.theme === 'hidden_mysteries') return 'mysteries';
  if (session.theme === 'living_egypt') return 'daily_life';
  if (session.pharaoh_match === 'hatshepsut') return 'craftsmanship';
  if (session.pharaoh_match === 'akhenaten') return 'mysteries';
  if (session.pharaoh_match === 'tutankhamun') return 'craftsmanship';
  if (session.theme === 'royal_icons') return 'royal_power';

  return 'general';
}

export function resolveAudioPersona(
  session: VisitorSession,
  overrides?: { age_tier?: AudioAgeTier; interest_lens?: AudioInterestLens },
): AudioPersona {
  const ageTier = resolveAgeTier(session, overrides?.age_tier);
  const interestLens = resolveInterestLens(session, overrides?.interest_lens);
  const prefs = getEffectiveAudioPreferences(session);
  const lowSensory = session.special_needs.includes('low_sensory');
  const slowerPace = session.special_needs.includes('slower_pace');

  let baseRate =
    ageTier === 'kids' ? 0.96 : ageTier === 'teens' ? 1.04 : ageTier === 'seniors' ? 0.9 : 1.0;
  if (slowerPace) baseRate = Math.min(baseRate, 0.85);
  if (lowSensory) baseRate = Math.min(baseRate, 0.9);
  const rate = Number((baseRate * (prefs.speech_rate || 1.0)).toFixed(2));

  const pitch = ageTier === 'kids' ? 1.08 : ageTier === 'seniors' ? 0.98 : 1.0;

  const ambient_bed: AudioVoiceProfile['ambient_bed'] =
    lowSensory || !prefs.ambient_sound
      ? 'none'
      : ageTier === 'kids'
        ? 'story_adventure'
        : 'subtle_hall';

  const tone_label: LocalizedText = lowSensory
    ? { en: 'Calm & Low-Sensory', ar: 'هادئ ومريح حسياً' }
    : ageTier === 'kids'
      ? { en: 'Playful Storyteller', ar: 'راوي قصص ممتع' }
      : ageTier === 'teens'
        ? { en: 'Fast-Paced Explorer', ar: 'أسلوب استكشافي سريع' }
        : ageTier === 'seniors'
          ? { en: 'Warm & Unhurried', ar: 'دافئ وواضح ومتمهل' }
          : { en: 'Curatorial Narrative', ar: 'سرد متحفي شيّق' };

  return {
    age_tier: ageTier,
    age_tier_label: AGE_TIER_LABELS[ageTier],
    interest_lens: interestLens,
    interest_lens_label: INTEREST_LENS_LABELS[interestLens],
    low_sensory_adapted: lowSensory,
    slower_pace_adapted: slowerPace,
    voice_profile: {
      language: session.language,
      voice_lang_tag: session.language === 'ar' ? 'ar-EG' : 'en-US',
      rate: Math.max(0.75, Math.min(1.3, rate)),
      pitch,
      ambient_bed,
      tone_label,
    },
  };
}

function estimateSegmentSeconds(text: string, rate: number): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const wordsPerMinute = 135 * Math.max(0.75, rate);
  return Math.max(4, Math.round((words / wordsPerMinute) * 60));
}

function buildFallbackGalleryScript(
  gallery: GalleryNode,
  ageTier: AudioAgeTier,
  interestLens: AudioInterestLens,
  lang: Language,
): { intro: string; core_story: string; interest_hook?: string; closing_prompt: string } {
  const name = lang === 'ar' ? gallery.name_ar : gallery.name_en;
  const summary = gallery.curatorial_summary[lang];

  const intros: Record<AudioAgeTier, LocalizedText> = {
    kids: {
      en: `Welcome, explorer! You just stepped into ${gallery.name_en}—get ready for a new discovery!`,
      ar: `أهلاً أيها المستكشف! لقد دخلت الآن إلى ${gallery.name_ar}—استعد لاكتشاف جديد!`,
    },
    teens: {
      en: `You are now inside ${gallery.name_en}, one of GEM's signature spaces.`,
      ar: `أنت الآن داخل ${gallery.name_ar}، إحدى أبرز قاعات المتحف المصري الكبير.`,
    },
    adults: {
      en: `Welcome to ${gallery.name_en}.`,
      ar: `مرحباً بك في ${gallery.name_ar}.`,
    },
    seniors: {
      en: `Take a comfortable pace as you enter ${gallery.name_en}.`,
      ar: `استمتع بجولة هادئة ومريحة عند دخولك إلى ${gallery.name_ar}.`,
    },
  };

  const hooks: Record<AudioInterestLens, LocalizedText> = {
    royal_power: {
      en: `Notice how the objects in ${gallery.name_en} showcase the authority and enduring legacy of Egypt's rulers.`,
      ar: `لاحظ كيف تُبرز المعروضات في ${gallery.name_ar} هيبة ملوك مصر وإرثهم الخالد.`,
    },
    architecture: {
      en: `Pay attention to how lighting, sightlines, and stone proportions work together across this hall.`,
      ar: `تأمل كيف تتناغم الإضاءة وزوايا الرؤية ونسب الحجر المعمارية في هذه القاعة.`,
    },
    mysteries: {
      en: `Look closely at the smaller inscriptions and symbolic motifs—each carries a hidden meaning from ancient beliefs.`,
      ar: `دقّق النظر في النقوش والرموز الصغيرة؛ فكل منها يحمل دلالة عميقة من المعتقدات المصرية القديمة.`,
    },
    daily_life: {
      en: `Imagine the everyday people—artisans, scribes, and families—whose hands shaped what you see around you.`,
      ar: `تخيّل حياة المصريين اليومية—الحرفيين والكتبة والأسر—الذين صنعت أيديهم ما تراه أمامك.`,
    },
    craftsmanship: {
      en: `Step closer to admire the fine tool marks, pigments, and delicate materials preserved for millennia.`,
      ar: `اقترب قليلاً لتتأمل دقة النحت والألوان والمواد النفيسة التي صمدت لآلاف السنين.`,
    },
    general: {
      en: `This gallery is a highlight of your personalized GEM journey.`,
      ar: `تُعد هذه القاعة محطة مميزة ضمن مسارك الشخصي في المتحف المصري الكبير.`,
    },
  };

  const closings: Record<AudioAgeTier, LocalizedText> = {
    kids: {
      en: `Look around for the nearest glowing artifact marker and scan or tap it to earn explorer points!`,
      ar: `ابحث حولك عن أقرب قطعة أثرية مميزة وامسح رمزها لتربح نقاط المستكشف!`,
    },
    teens: {
      en: `Spot a hidden detail here? Tap any artifact on your map to unlock its secret backstory.`,
      ar: `هل لاحظت تفصيلاً مثيراً هنا؟ اضغط على أي قطعة أثرية في خريطتك لكشف قصتها الخفية.`,
    },
    adults: {
      en: `Take a few moments to explore the featured pieces in ${name} before continuing along your route.`,
      ar: `خذ بضع لحظات لاستكشاف أبرز القطع في ${name} قبل مواصلة مسارك.`,
    },
    seniors: {
      en: `${gallery.accessibility_notes.en} Enjoy the gallery at your own rhythm.`,
      ar: `${gallery.accessibility_notes.ar} استمتع بالقاعة على راحتك تماماً.`,
    },
  };

  return {
    intro: intros[ageTier][lang],
    core_story: summary,
    interest_hook: hooks[interestLens][lang],
    closing_prompt: closings[ageTier][lang],
  };
}

function buildFallbackArtifactScript(
  artifact: Artifact,
  ageTier: AudioAgeTier,
  interestLens: AudioInterestLens,
  lang: Language,
): { intro: string; core_story: string; interest_hook?: string; closing_prompt: string } {
  const name = lang === 'ar' ? artifact.name_ar : artifact.name_en;
  const baseStory = artifact.story_snippet[lang];

  const intros: Record<AudioAgeTier, LocalizedText> = {
    kids: {
      en: `Awesome find! You discovered ${artifact.name_en}!`,
      ar: `اكتشاف رائع! لقد وجدت ${artifact.name_ar}!`,
    },
    teens: {
      en: `Check out ${artifact.name_en}—one of the standout pieces in this gallery.`,
      ar: `تأمل ${artifact.name_ar}، إحدى أبرز القطع اللافتة في هذه القاعة.`,
    },
    adults: {
      en: `You are viewing ${artifact.name_en}.`,
      ar: `أنت تشاهد الآن ${artifact.name_ar}.`,
    },
    seniors: {
      en: `Pause to admire ${artifact.name_en}, a remarkable survival from antiquity.`,
      ar: `توقف لحظة لتأمل ${artifact.name_ar}، تحفة أثرية فريدة من العصور القديمة.`,
    },
  };

  const hooks: Record<AudioInterestLens, LocalizedText> = {
    royal_power: {
      en: `Pieces like this reinforced royal prestige and the eternal bond between pharaoh and cosmos.`,
      ar: `عززت مثل هذه القطع الهيبة الملكية والرابط المقدس بين الملك والكون.`,
    },
    architecture: {
      en: `Notice how its scale and proportions were designed to harmonize with the ancient temple or tomb space.`,
      ar: `لاحظ كيف صُممت أبعادها ونسبها لتتناغم مع المعبد أو المقبرة القديمة.`,
    },
    mysteries: {
      en: `Every symbol carved or painted here served a protective or ritual purpose in ancient Egyptian belief.`,
      ar: `كل رمز منقوش أو مرسوم هنا أدى دوراً وقائياً أو طقسياً في المعتقد المصري القديم.`,
    },
    daily_life: {
      en: `Objects like this connect us directly to the hopes, artistry, and everyday world of ancient Egypt.`,
      ar: `تربطنا هذه القطع مباشرة بعالم المصريين القدماء وأحلامهم وحياتهم اليومية.`,
    },
    craftsmanship: {
      en: `Look closely at the surface finish—ancient workshops achieved extraordinary precision with hand tools alone.`,
      ar: `تأمل تشطيب السطح عن قرب؛ فقد حققت الورش القديمة دقة مذهلة بأدوات يدوية بسيطة.`,
    },
    general: {
      en: `${artifact.is_hidden_gem ? 'This is one of GEM’s quiet hidden gems.' : 'This piece is a must-see highlight of the collection.'}`,
      ar: `${artifact.is_hidden_gem ? 'تُعد هذه القطعة من الجواهر الخفية الهادئة في المتحف.' : 'تُعد هذه القطعة من أبرز روائع المجموعة المتحفية.'}`,
    },
  };

  const closings: Record<AudioAgeTier, LocalizedText> = {
    kids: {
      en: artifact.quiz_prompt
        ? `Ready for a bonus challenge? Try the quick quiz on ${artifact.name_en} for extra points!`
        : `Great job spotting ${artifact.name_en}! Ready for your next treasure?`,
      ar: artifact.quiz_prompt
        ? `هل أنت مستعد لتحدٍ إضافي؟ أجب عن السؤال السريع حول ${artifact.name_ar} لتربح نقاطاً إضافية!`
        : `أحسنت في اكتشاف ${artifact.name_ar}! هل أنت مستعد للكنز التالي؟`,
    },
    teens: {
      en: `Tap check-in to log ${artifact.name_en} in your GEM Wrapped story.`,
      ar: `سجّل اكتشاف ${artifact.name_ar} ليظهر ضمن ملخص زيارتك في نهاية اليوم.`,
    },
    adults: {
      en: `Take a moment to appreciate ${name} from multiple angles before moving on.`,
      ar: `خذ لحظة لتأمل ${name} من عدة زوايا قبل الانتقال إلى المحطة التالية.`,
    },
    seniors: {
      en: `Whenever you are ready, your headset will guide you gently to the next stop.`,
      ar: `متى ما كنت مستعداً، سيرشدك الدليل الصوتي بهدوء إلى المحطة التالية.`,
    },
  };

  return {
    intro: intros[ageTier][lang],
    core_story: baseStory,
    interest_hook: hooks[interestLens][lang],
    closing_prompt: closings[ageTier][lang],
  };
}

function findSeedScript(
  targetType: AudioTrackTargetType,
  targetId: string,
): AudioScriptSeedEntry | undefined {
  return SEED_AUDIO_SCRIPTS.find(
    (entry) => entry.target_type === targetType && entry.target_id === targetId,
  );
}

export async function composePersonalizedTrack(
  session: VisitorSession,
  targetType: AudioTrackTargetType,
  targetId: string,
  overrides?: { age_tier?: AudioAgeTier; interest_lens?: AudioInterestLens },
): Promise<PersonalizedAudioTrack | null> {
  const lang = session.language;
  const persona = resolveAudioPersona(session, overrides);
  const { age_tier: ageTier, interest_lens: interestLens, voice_profile } = persona;

  let title: LocalizedText;
  let subtitle: LocalizedText;
  let galleryId: string;
  let parts: { intro: string; core_story: string; interest_hook?: string; closing_prompt: string };

  const seed = findSeedScript(targetType, targetId);

  if (targetType === 'gallery') {
    const gallery = SEED_GALLERIES.find((g) => g.gallery_id === targetId);
    if (!gallery) return null;
    galleryId = gallery.gallery_id;
    title = { en: gallery.name_en, ar: gallery.name_ar };
    subtitle = {
      en: `Gallery Audio Guide · ${persona.age_tier_label.en}`,
      ar: `الدليل الصوتي للقاعة · ${persona.age_tier_label.ar}`,
    };

    if (seed) {
      const variant = seed.age_variants[ageTier];
      parts = {
        intro: variant.intro[lang],
        core_story: variant.core_story[lang],
        interest_hook: seed.interest_hooks[interestLens]?.[lang],
        closing_prompt: variant.closing_prompt[lang],
      };
    } else {
      parts = buildFallbackGalleryScript(gallery, ageTier, interestLens, lang);
    }
  } else {
    const artifact = SEED_ARTIFACTS.find((a) => a.id === targetId);
    if (!artifact) return null;
    galleryId = artifact.gallery_id;
    title = { en: artifact.name_en, ar: artifact.name_ar };
    subtitle = {
      en: `Artifact Story · ${persona.interest_lens_label.en}`,
      ar: `قصة القطعة الأثرية · ${persona.interest_lens_label.ar}`,
    };

    if (seed) {
      const variant = seed.age_variants[ageTier];
      parts = {
        intro: variant.intro[lang],
        core_story: variant.core_story[lang],
        interest_hook: seed.interest_hooks[interestLens]?.[lang],
        closing_prompt: variant.closing_prompt[lang],
      };
    } else {
      parts = buildFallbackArtifactScript(artifact, ageTier, interestLens, lang);
    }
  }

  const segments: AudioScriptSegment[] = [
    {
      id: 'seg-intro',
      kind: 'intro',
      text: parts.intro,
      est_seconds: estimateSegmentSeconds(parts.intro, voice_profile.rate),
    },
    {
      id: 'seg-core',
      kind: 'core_story',
      text: parts.core_story,
      est_seconds: estimateSegmentSeconds(parts.core_story, voice_profile.rate),
    },
  ];

  // For low-sensory kids, keep tracks concise; otherwise include the personalized interest hook
  if (parts.interest_hook && !(persona.low_sensory_adapted && ageTier === 'kids')) {
    segments.push({
      id: 'seg-hook',
      kind: 'interest_hook',
      text: parts.interest_hook,
      est_seconds: estimateSegmentSeconds(parts.interest_hook, voice_profile.rate),
    });
  }

  segments.push({
    id: 'seg-closing',
    kind: 'closing_prompt',
    text: parts.closing_prompt,
    est_seconds: estimateSegmentSeconds(parts.closing_prompt, voice_profile.rate),
  });

  const script_text = segments.map((s) => s.text).join(' ');
  const duration_est_sec = segments.reduce((sum, s) => sum + s.est_seconds, 0);
  const track_id = `audio:${targetType}:${targetId}:${ageTier}:${interestLens}:${lang}`;
  const playedSet = new Set(session.played_audio_track_ids ?? []);
  const already_played =
    playedSet.has(track_id) || playedSet.has(`${targetType}:${targetId}`);

  const tts = await ttsAdapter.synthesize({ track_id, language: lang, script_text });

  return {
    track_id,
    target_type: targetType,
    target_id: targetId,
    gallery_id: galleryId,
    title,
    subtitle,
    persona,
    language: lang,
    duration_est_sec,
    script_text,
    segments,
    provider: tts.provider,
    audio_url: tts.audio_url,
    already_played,
    generated_at: new Date().toISOString(),
  };
}

export function buildAudioQueue(
  session: VisitorSession,
  route?: ScenicRoute,
): AudioGuideQueueResponse {
  const persona = resolveAudioPersona(session);
  const preferences = getEffectiveAudioPreferences(session);
  const playedSet = new Set(session.played_audio_track_ids ?? []);
  const queue: AudioQueueItem[] = [];
  const seen = new Set<string>();

  const galleryOrder = route?.stops?.length
    ? route.stops.map((s) => s.gallery_id)
    : SEED_GALLERIES.slice(0, 6).map((g) => g.gallery_id);

  // Ensure current gallery is first if not already in the route
  const orderedGalleryIds = [
    session.current_gallery_id,
    ...galleryOrder.filter((id) => id !== session.current_gallery_id),
  ];

  for (const galleryId of orderedGalleryIds) {
    const gallery = SEED_GALLERIES.find((g) => g.gallery_id === galleryId);
    if (!gallery) continue;

    const gKey = `gallery:${gallery.gallery_id}`;
    if (!seen.has(gKey)) {
      seen.add(gKey);
      queue.push({
        target_type: 'gallery',
        target_id: gallery.gallery_id,
        gallery_id: gallery.gallery_id,
        title: { en: gallery.name_en, ar: gallery.name_ar },
        duration_est_sec: persona.age_tier === 'kids' ? 32 : persona.age_tier === 'seniors' ? 58 : 45,
        already_played: playedSet.has(gKey),
        is_current_gallery: gallery.gallery_id === session.current_gallery_id,
      });
    }

    // Include up to 2 featured / must-see artifacts per gallery
    const featured = SEED_ARTIFACTS.filter(
      (a) => a.gallery_id === gallery.gallery_id && (a.is_must_see || a.is_hidden_gem),
    ).slice(0, 2);

    for (const art of featured) {
      const aKey = `artifact:${art.id}`;
      if (seen.has(aKey)) continue;
      seen.add(aKey);
      queue.push({
        target_type: 'artifact',
        target_id: art.id,
        gallery_id: art.gallery_id,
        title: { en: art.name_en, ar: art.name_ar },
        duration_est_sec: persona.age_tier === 'kids' ? 28 : 40,
        already_played: playedSet.has(aKey),
        is_current_gallery: art.gallery_id === session.current_gallery_id,
      });
    }
  }

  return {
    session_id: session.session_id,
    persona,
    preferences,
    current_gallery_id: session.current_gallery_id,
    played_count: playedSet.size,
    queue,
  };
}

export function buildLocationAudioRecommendation(
  session: VisitorSession,
  galleryId: string,
  nearbyArtifacts: Artifact[],
): AudioTrackRecommendation | undefined {
  const prefs = getEffectiveAudioPreferences(session);
  if (!prefs.enabled) return undefined;

  const playedSet = new Set(session.played_audio_track_ids ?? []);
  const persona = resolveAudioPersona(session);

  // Priority 1: Unplayed gallery intro when entering a gallery
  const gallery = SEED_GALLERIES.find((g) => g.gallery_id === galleryId);
  if (gallery && !playedSet.has(`gallery:${gallery.gallery_id}`)) {
    return {
      track_id: `audio:gallery:${gallery.gallery_id}:${persona.age_tier}:${persona.interest_lens}:${session.language}`,
      target_type: 'gallery',
      target_id: gallery.gallery_id,
      title: { en: gallery.name_en, ar: gallery.name_ar },
      duration_est_sec: persona.age_tier === 'kids' ? 32 : 45,
      auto_trigger_eligible: prefs.auto_play_on_enter && !persona.low_sensory_adapted,
      reason: {
        en: `Entered ${gallery.name_en} — tailored for ${persona.age_tier_label.en}`,
        ar: `دخول ${gallery.name_ar} — مخصص لفئة ${persona.age_tier_label.ar}`,
      },
    };
  }

  // Priority 2: Closest unplayed nearby artifact
  const nextArtifact = nearbyArtifacts.find((a) => !playedSet.has(`artifact:${a.id}`));
  if (nextArtifact) {
    return {
      track_id: `audio:artifact:${nextArtifact.id}:${persona.age_tier}:${persona.interest_lens}:${session.language}`,
      target_type: 'artifact',
      target_id: nextArtifact.id,
      title: { en: nextArtifact.name_en, ar: nextArtifact.name_ar },
      duration_est_sec: persona.age_tier === 'kids' ? 28 : 40,
      auto_trigger_eligible: prefs.auto_play_on_enter && !persona.low_sensory_adapted,
      reason: {
        en: `Nearby highlight — ${persona.interest_lens_label.en}`,
        ar: `قطعة قريبة مميزة — ${persona.interest_lens_label.ar}`,
      },
    };
  }

  return undefined;
}
