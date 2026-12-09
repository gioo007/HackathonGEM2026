import {
  type LocalizedText,
  type RouteDiff,
  type RouteReplanChange,
  type RouteReplanRequest,
  type RouteReplanResult,
  type RouteReplanResponse,
  type RouteStop,
  type ScenicRoute,
  type VisitorSession,
} from '@gem/shared';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';
import {
  computeRouteDiff,
  generateScenicRoute,
  resolveClosingTimeBudget,
  type RouteGenerationOverrides,
} from './scenicRouteEngine.js';

/** The engine refuses to plan a visit shorter than this, so the replan does too. */
const MIN_BUDGET_MIN = 25;

export interface ReplanInput {
  session: VisitorSession;
  beforeRoute: ScenicRoute | null;
  request: RouteReplanRequest;
}

/**
 * Mid-visit replan.
 *
 * Wraps `generateScenicRoute` rather than duplicating it: the engine already starts
 * from `session.current_gallery_id`, keeps completed stops at the head of the route,
 * honours `exclude_gallery_ids` and applies the GEM closing-time guardrail. What a
 * replan adds on top is the visitor's own state (how late they are, where they are
 * standing, what they have finished) and a per-stop explanation of what changed.
 */
export function replanScenicRoute({ session, beforeRoute, request }: ReplanInput): RouteReplanResponse {
  const minutesBehind = Math.max(0, Math.round(request.minutes_behind ?? 0));
  const requestedBudget = Math.max(
    MIN_BUDGET_MIN,
    request.time_budget_min ?? session.time_budget_min ?? 120,
  );
  const budgetAfterDelay = Math.max(MIN_BUDGET_MIN, requestedBudget - minutesBehind);

  const currentGalleryId = request.current_gallery_id || session.current_gallery_id || 'grand-hall';
  const replanSession: VisitorSession = { ...session, current_gallery_id: currentGalleryId };

  // The visitor reports what they have finished; the engine freezes completed stops,
  // so marking them here is enough to keep them at the top of the new route.
  const finished = new Set(request.completed_gallery_ids ?? []);
  const frozenRoute: ScenicRoute | null = beforeRoute
    ? {
        ...beforeRoute,
        stops: beforeRoute.stops.map((stop) =>
          finished.has(stop.gallery_id) && stop.status !== 'completed'
            ? { ...stop, status: 'completed' as const }
            : stop,
        ),
      }
    : null;

  const overrides: RouteGenerationOverrides = {
    time_budget_min: budgetAfterDelay,
    prefer_rest_breaks: request.prefer_rest_breaks,
    boost_kids_holograms: request.boost_kids_holograms,
    strict_avoid_crowds: request.strict_avoid_crowds,
    force_step_free: request.force_step_free,
    boost_hidden_gems: request.boost_hidden_gems,
    exclude_gallery_ids: request.exclude_gallery_ids,
    current_time_hhmm: request.current_time_hhmm,
  };

  const route = generateScenicRoute(replanSession, overrides, frozenRoute);
  const routeDiff = computeRouteDiff(beforeRoute, route);
  const { effectiveBudgetMin } = resolveClosingTimeBudget(budgetAfterDelay, request.current_time_hhmm);

  const changes = buildChanges(beforeRoute, route, {
    minutesBehind,
    requestedBudget,
    effectiveBudgetMin,
    excluded: new Set(request.exclude_gallery_ids ?? []),
    finished,
  });

  const replan: RouteReplanResult = {
    from_gallery_id: currentGalleryId,
    minutes_behind: minutesBehind,
    requested_budget_min: requestedBudget,
    effective_budget_min: budgetAfterDelay,
    closing_time_capped: Boolean(route.closing_time_capped),
    preserved_completed_count: route.preserved_completed_count ?? 0,
    changes,
    summary: buildSummary(changes, minutesBehind, route),
  };

  return { ...route, route_diff: routeDiff, replan };
}

interface ChangeContext {
  minutesBehind: number;
  requestedBudget: number;
  effectiveBudgetMin: number;
  excluded: Set<string>;
  finished: Set<string>;
}

function buildChanges(
  beforeRoute: ScenicRoute | null,
  afterRoute: ScenicRoute,
  context: ChangeContext,
): RouteReplanChange[] {
  const before = beforeRoute?.stops ?? [];
  const beforeIndex = new Map(before.map((stop, index) => [stop.gallery_id, index]));
  const afterIndex = new Map(afterRoute.stops.map((stop, index) => [stop.gallery_id, index]));
  const changes: RouteReplanChange[] = [];

  for (const stop of afterRoute.stops) {
    const was = beforeIndex.get(stop.gallery_id);
    if (was === undefined) {
      changes.push(changeOf(stop, 'added', reasonForAdded(stop)));
    } else if (was !== afterIndex.get(stop.gallery_id) && stop.status !== 'completed') {
      changes.push(changeOf(stop, 'moved', reasonForMoved(stop, was, afterRoute)));
    }
  }

  for (const stop of before) {
    if (!afterIndex.has(stop.gallery_id)) {
      changes.push(changeOf(stop, 'dropped', reasonForDropped(stop, context)));
    }
  }

  return changes;
}

function changeOf(
  stop: RouteStop,
  change: RouteReplanChange['change'],
  reason: LocalizedText,
): RouteReplanChange {
  return { gallery_id: stop.gallery_id, gallery_name: stop.gallery_name, change, reason };
}

function reasonForAdded(stop: RouteStop): LocalizedText {
  if (stop.slotted_programme_ids?.length) {
    return {
      en: 'Added for your saved programme session in this gallery.',
      ar: 'أُضيفت لحضور فعاليتك المحفوظة في هذه القاعة.',
    };
  }
  if (stop.deferred_due_to_crowd) {
    return {
      en: 'Added because the crowd heatmap now has room for it later in the loop.',
      ar: 'أُضيفت لأن خريطة الازدحام تسمح بزيارتها لاحقاً في المسار.',
    };
  }
  if (stop.crowd_level === 'low') {
    return {
      en: 'Added: it is calm right now and fits the time you have left.',
      ar: 'أُضيفت: هادئة الآن وتناسب الوقت المتبقي لديك.',
    };
  }
  return {
    en: 'Added because it fits the time you have left and your interests.',
    ar: 'أُضيفت لأنها تناسب الوقت المتبقي واهتماماتك.',
  };
}

function reasonForMoved(stop: RouteStop, wasIndex: number, afterRoute: ScenicRoute): LocalizedText {
  const nowIndex = afterRoute.stops.findIndex((s) => s.gallery_id === stop.gallery_id);
  const later = nowIndex > wasIndex;
  if (stop.deferred_due_to_crowd) {
    return {
      en: 'Moved later in the loop: the crowd heatmap has this gallery busy.',
      ar: 'تم تأجيلها في المسار: خريطة الازدحام تُظهر ازدحاماً في هذه القاعة.',
    };
  }
  return later
    ? {
        en: 'Moved later so the walk between stops stays short.',
        ar: 'تم تأجيلها قليلاً ليبقى المشي بين المحطات قصيراً.',
      }
    : {
        en: 'Moved earlier: it now fits sooner in the visit.',
        ar: 'تم تقديمها: أصبحت مناسبة أبكر في الزيارة.',
      };
}

function reasonForDropped(stop: RouteStop, context: ChangeContext): LocalizedText {
  if (context.excluded.has(stop.gallery_id)) {
    return { en: 'Dropped because you asked to skip it.', ar: 'أُلغيت لأنك طلبت تخطيها.' };
  }
  if (context.minutesBehind > 0) {
    return {
      en: `Dropped because you are ${context.minutesBehind} min behind, so the plan was trimmed to what still fits.`,
      ar: `أُلغيت لأنك متأخر ${context.minutesBehind} دقيقة، فتم تقليص المسار لما يناسب الوقت المتبقي.`,
    };
  }
  if (stop.deferred_due_to_crowd || crowdCameraAdapter.getGalleryDensity(stop.gallery_id).density >= 0.78) {
    return {
      en: 'Dropped: the crowd heatmap has it marked busy and it no longer fits the time left.',
      ar: 'أُلغيت: خريطة الازدحام تُظهرها مزدحمة ولم يعد الوقت المتبقي يتسع لها.',
    };
  }
  return {
    en: `Dropped because the remaining ${context.effectiveBudgetMin} min no longer cover it.`,
    ar: `أُلغيت لأن الوقت المتبقي (${context.effectiveBudgetMin} دقيقة) لم يعد يكفيها.`,
  };
}

function buildSummary(
  changes: RouteReplanChange[],
  minutesBehind: number,
  route: ScenicRoute,
): LocalizedText {
  const added = changes.filter((c) => c.change === 'added').length;
  const dropped = changes.filter((c) => c.change === 'dropped').length;
  const moved = changes.filter((c) => c.change === 'moved').length;

  const head =
    added === 0 && dropped === 0 && moved === 0
      ? 'Your plan still fits, so nothing changed'
      : `${added} added, ${dropped} dropped, ${moved} moved`;
  const tail = route.closing_time_capped
    ? ', trimmed to fit before the museum closes at 21:00.'
    : '.';
  const late = minutesBehind > 0 ? ` You are ${minutesBehind} min behind.` : '';

  return {
    en: `${head}${tail}${late}`,
    ar: `المسار الجديد: ${route.stops.length} محطة.${minutesBehind > 0 ? ` أنت متأخر ${minutesBehind} دقيقة.` : ''}`,
  };
}
