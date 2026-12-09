import type { AskAiRequest, AskAiResponse, ScenicRoute, VisitorSession } from '@gem/shared';
import { generateScenicRoute, type RouteGenerationOverrides } from './scenicRouteEngine.js';

interface ParsedIntent {
  intentName: string;
  overrides: RouteGenerationOverrides;
  explanation: { en: string; ar: string };
  restBreakInserted: boolean;
}

/**
 * OWNER: Backend Dev B (V3: "Ask AI" Conversational Rerouter — FR-16 & NFR-02)
 * Guarantees <= 2.0s p95 latency (and works offline/airplane mode!) by pairing an optional
 * fast LLM intent call with a deterministic local natural-language parser fallback.
 *
 * TODO (Dev B):
 * 1. Optionally add Gemini / OpenAI lightweight JSON intent call with AbortController timeout (1200ms),
 *    falling back seamlessly to `parseIntentDeterministic()` if API key is absent or latency > 1.2s.
 * 2. Expand Arabic natural language keyword matching ("تعبان", "30 دقيقة", "أطفال", "زحمة", "كرسي متحرك").
 */
export async function runAskAiReroute(
  session: VisitorSession,
  previousRoute: ScenicRoute | null,
  request: AskAiRequest,
): Promise<AskAiResponse> {
  const startMs = performance.now();

  const parsed = parseIntentDeterministic(request.prompt, request.quick_intent);

  const updatedRoute = generateScenicRoute(session, parsed.overrides);

  const prevIds = new Set((previousRoute?.stops ?? []).map((s) => s.gallery_id));
  const nextIds = new Set(updatedRoute.stops.map((s) => s.gallery_id));

  const removed = Array.from(prevIds).filter((id) => !nextIds.has(id));
  const added = Array.from(nextIds).filter((id) => !prevIds.has(id));
  const reordered =
    previousRoute !== null &&
    previousRoute.stops.map((s) => s.gallery_id).join(',') !==
      updatedRoute.stops.map((s) => s.gallery_id).join(',');

  const latencyMs = Math.max(1, Math.round(performance.now() - startMs));

  return {
    intent_detected: parsed.intentName,
    parser_mode: 'deterministic_fallback',
    latency_ms: latencyMs,
    explanation: parsed.explanation,
    diff_summary: {
      removed_gallery_ids: removed,
      added_gallery_ids: added,
      reordered,
      rest_break_inserted: parsed.restBreakInserted,
    },
    updated_route: updatedRoute,
  };
}

function parseIntentDeterministic(
  prompt: string,
  quickIntent?: AskAiRequest['quick_intent'],
): ParsedIntent {
  const lower = prompt.toLowerCase();

  // 1. Time compression ("I have 30 minutes left", "30 mins", "ربع ساعة", "نص ساعة")
  const minuteMatch = lower.match(/(\d+)\s*(min|mins|minute|minutes|دقيقة)/);
  if (quickIntent === 'compress_30m' || minuteMatch || lower.includes('hurry') || lower.includes('نص ساعة')) {
    const mins = minuteMatch ? Math.max(25, Math.min(90, Number(minuteMatch[1]))) : 30;
    return {
      intentName: 'compress_time_budget',
      overrides: { time_budget_min: mins },
      explanation: {
        en: `Compressed your remaining itinerary to ~${mins} minutes, preserving top scenic icons with zero wasted walking.`,
        ar: `تم ضغط مسارك المتبقي إلى حوالي ${mins} دقيقة مع الحفاظ على أهم الأيقونات المعمارية.`,
      },
      restBreakInserted: false,
    };
  }

  // 2. Fatigue / rest break ("I'm tired", "rest", "sit", "تعبان", "استراحة")
  if (
    quickIntent === 'tired_rest' ||
    lower.includes('tired') ||
    lower.includes('rest') ||
    lower.includes('sit') ||
    lower.includes('تعبان') ||
    lower.includes('استراحة')
  ) {
    return {
      intentName: 'add_rest_and_low_effort',
      overrides: {
        prefer_rest_breaks: true,
        force_step_free: true,
        strict_avoid_crowds: true,
        time_budget_min: 75,
      },
      explanation: {
        en: 'Switched to a gentler step-free pace prioritizing shaded seating niches, the quiet Four Caves, and nearby café breaks.',
        ar: 'تم التحويل إلى مسار مريح بدون درجات يركز على مقاعد الاستراحة الهادئة والكهوف الأربعة والمقاهي القريبة.',
      },
      restBreakInserted: true,
    };
  }

  // 3. Kids / Fun / Holograms
  if (
    quickIntent === 'kids_fun' ||
    lower.includes('kid') ||
    lower.includes('child') ||
    lower.includes('fun') ||
    lower.includes('hologram') ||
    lower.includes('أطفال')
  ) {
    return {
      intentName: 'boost_family_holograms',
      overrides: { boost_kids_holograms: true },
      explanation: {
        en: 'Prioritized interactive 3D Hologram stations, the Children’s Pavilion, and Khufu’s Solar Boat animation!',
        ar: 'تمت إضافة محطات الهولوجرام التفاعلية ثلاثية الأبعاد ومتحف الطفل وعرض مركب خوفو!',
      },
      restBreakInserted: false,
    };
  }

  // 4. Avoid crowds
  if (
    quickIntent === 'avoid_crowds' ||
    lower.includes('crowd') ||
    lower.includes('busy') ||
    lower.includes('quiet') ||
    lower.includes('زحمة') ||
    lower.includes('هادي')
  ) {
    return {
      intentName: 'avoid_crowds',
      overrides: { strict_avoid_crowds: true, boost_hidden_gems: true },
      explanation: {
        en: 'Rerouted around busy galleries using live GEM traffic cameras—highlighting the tranquil Four Caves and Pyramids Vista Corridor.',
        ar: 'تم تعديل المسار بعيداً عن القاعات المزدحمة اعتماداً على كاميرات المتحف نحو الكهوف الأربعة وممر الإطلالة الهادئ.',
      },
      restBreakInserted: false,
    };
  }

  // 5. Step-free / Wheelchair
  if (
    quickIntent === 'step_free' ||
    lower.includes('wheelchair') ||
    lower.includes('stroller') ||
    lower.includes('ramp') ||
    lower.includes('lift') ||
    lower.includes('كرسي')
  ) {
    return {
      intentName: 'enforce_step_free',
      overrides: { force_step_free: true },
      explanation: {
        en: 'Locked pathfinding strictly to step-free ramps, panoramic elevators, and wide accessible corridors.',
        ar: 'تم قصر المسار بالكامل على المنحدرات والمصاعد البانورامية والممرات الواسعة بدون درجات.',
      },
      restBreakInserted: false,
    };
  }

  // 6. Default: Hidden gems / scenic refresh
  return {
    intentName: 'scenic_hidden_gems_refresh',
    overrides: { boost_hidden_gems: true },
    explanation: {
      en: 'Refreshed your scenic route to highlight overlooked gems like the Four Caves and quiet photo vistas.',
      ar: 'تم تحديث مسارك لإبراز الجواهر المخفية مثل الكهوف الأربعة وأجمل زوايا التصوير الهادئة.',
    },
    restBreakInserted: false,
  };
}
