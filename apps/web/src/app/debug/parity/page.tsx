'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { BackBar, VerifiedTag } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import parityFixture from '@/data/parity-fixture.json';
import { computeWalkLeg, getSharedGallery } from '@/lib/seedGraph';

interface FixtureFloorTransfer {
  type: 'lift' | 'stairs';
  from_floor: number;
  to_floor: number;
  floors: number;
  minutes: number;
}

interface FixtureStop {
  order: number;
  gallery_id: string;
  gallery_name: { en: string; ar: string };
  estimated_duration_min: number;
  walk_from_prev_min: number;
  walk_distance_m: number;
  floor_transfer?: FixtureFloorTransfer;
  step_free_verified: boolean;
}

interface FixtureVisitor {
  id: string;
  label: string;
  startTime: string;
  stepFree: boolean;
  endpoints: {
    createSession: { method: string; path: string; body: Record<string, unknown> };
    updateOnboarding: { method: string; path: string; body: Record<string, unknown> };
    generateRoute: { method: string; path: string; body: Record<string, unknown> };
  };
  apiResponse: {
    total_estimated_min: number;
    total_walk_min: number;
    total_walk_distance_m: number;
    accessible_only: boolean;
    stops: FixtureStop[];
  };
}

function galleryShortName(id: string): string {
  if (id === 'entrance-plaza') return 'Entrance Plaza';
  return getSharedGallery(id)?.name_en ?? id;
}

function formatFloorTransfer(ft?: { type: string; floors: number; minutes: number }): string {
  if (!ft || ft.floors === 0) return 'Same floor';
  const kind = ft.type === 'lift' ? 'Lift' : 'Stairs';
  return `${kind} · ${ft.floors} fl (+${ft.minutes} min)`;
}

/**
 * Engine Parity Debug Page (/debug/parity).
 * Reachable only when devFlags.enableParityDebug is on, linked exclusively from DevSwitcher.
 * Compares the web engine's per-leg walk minutes, metres, floor changes, and totals
 * against recorded /v1 API responses for Visitors A and B.
 */
export default function DebugParityPage() {
  const { devFlags } = useJourney();

  const comparisons = useMemo(() => {
    const visitors = parityFixture.visitors as FixtureVisitor[];
    return visitors.map((v) => {
      let prevId = 'entrance-plaza';
      let webTotalWalkMin = 0;
      let webTotalDistM = 0;

      const rows = v.apiResponse.stops.map((st) => {
        const fromId = prevId;
        const webLeg = computeWalkLeg(fromId, st.gallery_id, v.stepFree);
        webTotalWalkMin += webLeg.walkMinutes;
        webTotalDistM += webLeg.distanceM;
        prevId = st.gallery_id;

        const apiFt = st.floor_transfer;
        const webFt = webLeg.floorTransfer;
        const floorMatch =
          (apiFt?.type ?? null) === (webFt?.type ?? null) &&
          (apiFt?.floors ?? 0) === (webFt?.floors ?? 0) &&
          (apiFt?.minutes ?? 0) === (webFt?.minutes ?? 0);
        const minMatch = webLeg.walkMinutes === st.walk_from_prev_min;
        const distMatch = webLeg.distanceM === st.walk_distance_m;
        const exactMatch = minMatch && distMatch && floorMatch;

        let diffReason = '';
        if (!exactMatch) {
          const parts: string[] = [];
          if (!minMatch) parts.push(`walk min ${webLeg.walkMinutes} vs ${st.walk_from_prev_min}`);
          if (!distMatch) parts.push(`metres ${webLeg.distanceM} vs ${st.walk_distance_m}`);
          if (!floorMatch) parts.push('floor transfer differs');
          diffReason = parts.join('; ');
        }

        return {
          key: `${v.id}-${st.order}`,
          fromName: galleryShortName(fromId),
          toName: st.gallery_name.en,
          webMin: webLeg.walkMinutes,
          webDistM: webLeg.distanceM,
          webFloor: formatFloorTransfer(webFt),
          apiMin: st.walk_from_prev_min,
          apiDistM: st.walk_distance_m,
          apiFloor: formatFloorTransfer(apiFt),
          exactMatch,
          diffReason,
        };
      });

      const totalMatch =
        webTotalWalkMin === v.apiResponse.total_walk_min &&
        webTotalDistM === v.apiResponse.total_walk_distance_m;

      return {
        visitor: v,
        rows,
        webTotalWalkMin,
        webTotalDistM,
        apiTotalWalkMin: v.apiResponse.total_walk_min,
        apiTotalDistM: v.apiResponse.total_walk_distance_m,
        totalMatch,
      };
    });
  }, []);

  if (!devFlags.enableParityDebug) {
    return (
      <div className="flex-1 px-gutter py-6 space-y-6">
        <BackBar href="/route" label="Back to plan" />
        <header className="space-y-2">
          <p className="text-micro text-ink-muted">Developer diagnostic</p>
          <h1 className="font-display text-display text-ink">Engine parity disabled</h1>
          <p className="text-body text-ink-muted max-w-[68ch]">
            Turn on &ldquo;Enable engine parity debug&rdquo; inside Demo controls to inspect the web engine beside recorded /v1 API responses.
          </p>
        </header>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('gem:open-demo'))}
            className="min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-semibold cursor-pointer"
          >
            Open Demo controls
          </button>
          <Link
            href="/route"
            className="min-h-[44px] px-3 inline-flex items-center text-label text-ink underline underline-offset-4"
          >
            Back to plan
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 px-gutter py-6 space-y-6 pb-12">
      <BackBar href="/route" label="Back to plan" />

      <header className="space-y-2">
        <p className="text-micro text-ink-muted">Engine parity · {parityFixture.recordedAt}</p>
        <h1 className="font-display text-display text-ink">Web vs /v1 walk parity</h1>
        <p className="text-body text-ink-muted max-w-[68ch]">
          Every leg below runs the web engine&apos;s Dijkstra + floor-transfer calculation beside the recorded Fastify /v1 response for the same gallery stops.
        </p>
        <p className="text-label text-ink-muted">{parityFixture.source}</p>
      </header>

      {comparisons.map((cmp) => (
        <section key={cmp.visitor.id} className="space-y-3 border-t border-hairline pt-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <h2 className="font-display text-title text-ink">{cmp.visitor.label}</h2>
              <p className="text-label text-ink-muted tabular-nums">
                Step-free: {cmp.visitor.stepFree ? 'Yes (lifts only, 2 min/floor)' : 'No (stairs 1 min/floor, lifts 2 min/floor)'}
              </p>
            </div>
            {cmp.totalMatch ? (
              <VerifiedTag label="All legs match" />
            ) : (
              <span className="text-label font-medium text-warn">Mismatch found</span>
            )}
          </div>

          <div className="overflow-x-auto -mx-gutter px-gutter">
            <table className="w-full text-left border-collapse text-label tabular-nums">
              <thead>
                <tr className="border-b border-hairline-strong text-ink-muted">
                  <th className="py-2 pr-2 font-medium">Leg</th>
                  <th className="py-2 px-2 font-medium">Floor</th>
                  <th className="py-2 px-2 font-medium text-right">Web</th>
                  <th className="py-2 px-2 font-medium text-right">/v1 API</th>
                  <th className="py-2 pl-2 font-medium text-right">Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {cmp.rows.map((row) => (
                  <tr key={row.key}>
                    <td className="py-2.5 pr-2 text-ink align-top">
                      <span className="block font-medium">{row.fromName}</span>
                      <span className="block text-ink-muted">→ {row.toName}</span>
                    </td>
                    <td className="py-2.5 px-2 text-ink-muted align-top whitespace-nowrap">
                      {row.webFloor}
                    </td>
                    <td className="py-2.5 px-2 text-ink text-right align-top whitespace-nowrap">
                      {row.webMin} min · {row.webDistM} m
                    </td>
                    <td className="py-2.5 px-2 text-ink text-right align-top whitespace-nowrap">
                      {row.apiMin} min · {row.apiDistM} m
                    </td>
                    <td className="py-2.5 pl-2 text-right align-top whitespace-nowrap">
                      {row.exactMatch ? (
                        <span className="text-secondary font-medium">Match</span>
                      ) : (
                        <span className="text-warn font-medium">{row.diffReason}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-hairline-strong font-semibold text-ink">
                  <td className="py-2.5 pr-2" colSpan={2}>
                    Total walk
                  </td>
                  <td className="py-2.5 px-2 text-right whitespace-nowrap">
                    {cmp.webTotalWalkMin} min · {cmp.webTotalDistM} m
                  </td>
                  <td className="py-2.5 px-2 text-right whitespace-nowrap">
                    {cmp.apiTotalWalkMin} min · {cmp.apiTotalDistM} m
                  </td>
                  <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                    {cmp.totalMatch ? (
                      <span className="text-secondary">Match</span>
                    ) : (
                      <span className="text-warn">Diff</span>
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
