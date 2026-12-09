import crypto from 'node:crypto';
import {
  SEED_ARTIFACTS,
  SEED_GALLERIES,
  SEED_PHARAOH_ARCHETYPES,
  type GemWrappedResponse,
  type Voucher,
} from '@gem/shared';
import type { SessionRecord } from '../store/sessionStore.js';
import { calculatePostVisitDiscountPct, getPointsSummary } from './pointsLedger.js';

/**
 * OWNER: Backend Dev A (V5 Post-Visit "GEM Wrapped" Aggregator)
 * Aggregates visit telemetry into Spotify Wrapped-style swipeable story cards (FR-25).
 */
export function buildGemWrapped(record: SessionRecord): GemWrappedResponse {
  const { session } = record;
  const { totalEarned, availablePoints } = getPointsSummary(record);

  const totalFogZones = SEED_GALLERIES.filter((g) => g.is_foggy_default).length;
  const fogClearedPct =
    totalFogZones > 0
      ? Math.min(100, Math.round((session.unlocked_fog_gallery_ids.length / totalFogZones) * 100))
      : 100;

  const galleriesVisitedCount = Object.keys(session.gallery_dwell_seconds).length;

  // Determine longest-dwelled or most recently discovered artifact
  let topArtifact: GemWrappedResponse['top_artifact'] = null;
  let maxDwell = -1;
  for (const [artifactId, seconds] of Object.entries(session.artifact_dwell_seconds)) {
    if (seconds > maxDwell) {
      const art = SEED_ARTIFACTS.find((a) => a.id === artifactId);
      if (art) {
        maxDwell = seconds;
        topArtifact = {
          id: art.id,
          name: { en: art.name_en, ar: art.name_ar },
          dwell_seconds: seconds,
        };
      }
    }
  }

  if (!topArtifact && session.completed_artifact_ids.length > 0) {
    const firstArt = SEED_ARTIFACTS.find((a) => a.id === session.completed_artifact_ids[0]);
    if (firstArt) {
      topArtifact = {
        id: firstArt.id,
        name: { en: firstArt.name_en, ar: firstArt.name_ar },
        dwell_seconds: 120,
      };
    }
  }

  const hiddenGemsDiscovered = session.completed_artifact_ids.filter((id) =>
    SEED_ARTIFACTS.some((a) => a.id === id && a.is_hidden_gem),
  ).length;

  const pharaoh = SEED_PHARAOH_ARCHETYPES[session.pharaoh_match];

  // Auto-convert remaining unspent points into a post-visit souvenir voucher if eligible (FR-24)
  let postVisitVoucher: Voucher | null =
    record.vouchers.find((v) => v.auto_converted_post_visit) ?? null;

  const projectedPct = calculatePostVisitDiscountPct(availablePoints);
  if (!postVisitVoucher && projectedPct > 0) {
    postVisitVoucher = {
      voucher_code: `GEM-WRAPPED-${projectedPct}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      offer_id: 'post-visit-auto-conversion',
      title: {
        en: `${projectedPct}% Off GEM Souvenir Shop (Post-Visit Reward)`,
        ar: `خصم ${projectedPct}% في متجر هدايا المتحف (مكافأة ما بعد الزيارة)`,
      },
      discount_pct: projectedPct,
      issued_at: new Date().toISOString(),
      redeemed: false,
      auto_converted_post_visit: true,
    };
    record.vouchers.push(postVisitVoucher);
  }

  const questsCompletedCount =
    session.completed_artifact_ids.length + (session.ramses_quest_completed ? 1 : 0);

  const lang = session.language === 'ar' ? 'ar' : 'en';
  const isShortVisit = galleriesVisitedCount <= 2;

  const fallbackTreasure =
    lang === 'ar' ? 'تمثال رمسيس الثاني العملاق' : 'Colossal Statue of Ramses II';
  const topArtifactMetric = topArtifact ? topArtifact.name[lang] : fallbackTreasure;
  const pharaohMetric = pharaoh.name[lang];
  const pointsMetric = lang === 'ar' ? `${totalEarned} نقطة` : `${totalEarned} pts`;

  const footprintSubtext = isShortVisit
    ? {
        en: `Express highlights tour — ${galleriesVisitedCount} iconic ${galleriesVisitedCount === 1 ? 'gallery' : 'galleries'} explored & ${fogClearedPct}% hidden fog cleared!`,
        ar: `جولة أبرز المعالم السريعة — استكشفت ${galleriesVisitedCount} قاعات أيقونية وكشفت ${fogClearedPct}% من الضباب!`,
      }
    : {
        en: `Grand explorer journey — ${galleriesVisitedCount} galleries explored & ${fogClearedPct}% of hidden museum fog cleared!`,
        ar: `رحلة مستكشف كبير — استكشفت ${galleriesVisitedCount} قاعات وكشفت ${fogClearedPct}% من المناطق المخفية!`,
      };

  const rewardsSubtext = postVisitVoucher
    ? {
        en: `${questsCompletedCount} quests completed, ${hiddenGemsDiscovered} hidden gems unlocked & ${postVisitVoucher.discount_pct}% souvenir reward ready!`,
        ar: `أتممت ${questsCompletedCount} مهام واكتشفت ${hiddenGemsDiscovered} جواهر مخفية، ومكافأة خصم ${postVisitVoucher.discount_pct}% جاهزة!`,
      }
    : {
        en: `${questsCompletedCount} quests completed & ${hiddenGemsDiscovered} hidden gems unlocked.`,
        ar: `أتممت ${questsCompletedCount} مهام واكتشفت ${hiddenGemsDiscovered} جواهر مخفية.`,
      };

  return {
    session_id: session.session_id,
    visitor_name: session.name,
    visit_date: session.visit_date,
    pharaoh_match: pharaoh,
    avatar_config: session.avatar_config,
    stats: {
      galleries_visited_count: galleriesVisitedCount,
      total_galleries_count: SEED_GALLERIES.length,
      fog_cleared_pct: fogClearedPct,
      total_points_earned: totalEarned,
      quests_completed_count: questsCompletedCount,
      hidden_gems_discovered: hiddenGemsDiscovered,
    },
    top_artifact: topArtifact,
    post_visit_voucher: postVisitVoucher,
    story_cards: [
      {
        card_id: 'card-galleries',
        headline: { en: 'Your GEM Footprint', ar: 'بصمتك في المتحف المصري الكبير' },
        metric_value: `${galleriesVisitedCount}/${SEED_GALLERIES.length}`,
        subtext: footprintSubtext,
        accent_color: '#1E6B7B',
      },
      {
        card_id: 'card-top-artifact',
        headline: { en: 'Your Favorite Treasure', ar: 'كنزك المفضل' },
        metric_value: topArtifactMetric,
        subtext: {
          en: topArtifact
            ? `You spent ${Math.max(1, Math.round(topArtifact.dwell_seconds / 60))} mins admiring it.`
            : 'An unforgettable opening encounter in the Grand Hall.',
          ar: topArtifact
            ? `قضيت ${Math.max(1, Math.round(topArtifact.dwell_seconds / 60))} دقائق في تأمله.`
            : 'لقاء افتتاحي لا يُنسى في البهو العظيم.',
        },
        accent_color: '#C88A2E',
      },
      {
        card_id: 'card-pharaoh',
        headline: { en: 'Your Inner Pharaoh', ar: 'الفرعون الأقرب لشخصيتك' },
        metric_value: pharaohMetric,
        subtext: pharaoh.title,
        accent_color: pharaoh.badge_color,
      },
      {
        card_id: 'card-rewards',
        headline: { en: 'Discovery Points Earned', ar: 'نقاط الاستكشاف المكتسبة' },
        metric_value: pointsMetric,
        subtext: rewardsSubtext,
        accent_color: '#6E4C9E',
      },
    ],
    share_caption: {
      en: `I explored the Grand Egyptian Museum as ${pharaoh.name.en}, cleared ${fogClearedPct}% of hidden fog zones, and earned ${totalEarned} discovery points with Your GEM, Your Way!`,
      ar: `استكشفت المتحف المصري الكبير بشخصية ${pharaoh.name.ar}، وكشفت ${fogClearedPct}% من المناطق المخفية وجمعت ${totalEarned} نقطة استكشاف!`,
    },
  };
}
