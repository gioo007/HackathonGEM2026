'use client';

import React from 'react';
import {
  Clock,
  Compass,
  LockSimple,
  ShieldCheck,
  Sparkle,
  Users,
} from '@phosphor-icons/react';
import { BackBar, LinkButton, SectionHeading } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { INTEREST_OPTIONS } from '@/data/seed';
import { formatCrowdSourceLabel } from '@/lib/crowd';
import { MUSEUM_HOURS } from '@/lib/museumHours';
import { STRINGS } from '@/lib/strings';

/**
 * How we built this (/route/why) — Transparent breakdown of every real signal
 * backing the current route. Zero invented claims, zero "live camera" lies.
 */
export default function RouteWhyPage() {
  const { visitor, route, crowd } = useJourney();

  const interestLabels = (visitor?.interests ?? ['highlights']).map(
    (id) => INTEREST_OPTIONS.find((opt) => opt.id === id)?.label ?? id,
  );

  const groupLabels: Record<string, string> = {
    solo: 'Solo explorer',
    couple: 'Friends / Couple',
    family: 'Family & Kids',
    group: 'Group visit',
  };

  const crowdSource = formatCrowdSourceLabel(route?.crowdStatus ?? crowd?.status);

  const inputs = [
    {
      icon: Sparkle,
      label: 'Walk & look minutes',
      value: `${route?.walkMinutes ?? 0} min walk · ${route?.lookMinutes ?? 0} min look (${((route?.walkingMetres ?? 0) / 1000).toFixed(2)} km)`,
      detail:
        'Walk distances and minutes are computed with Dijkstra over the GEM gallery graph (packages/shared/src/seed/galleries.json), plus 2 min per floor by lift or 1 min per floor by stairs. Look time comes from per-artifact durations.',
    },
    {
      icon: LockSimple,
      label: 'Must-see protection',
      value: 'Pinned before optional stops',
      detail:
        'Must-see stops (from our short list in the seed dataset) are locked before the time cut and never deferred for crowds. If your time budget genuinely cannot hold one, the plan names it explicitly instead of dropping it silently.',
    },
    {
      icon: Users,
      label: 'Crowd source',
      value: crowdSource,
      detail:
        'Busy optional galleries (at or above 70% occupancy) are moved later in your loop. Must-see stops stay locked in place. In mock mode, crowd comes from typical-day historical curves or the demo simulation toggle — never live cameras.',
    },
    {
      icon: ShieldCheck,
      label: 'Accessibility & comfort',
      value:
        visitor && visitor.needs.length > 0
          ? visitor.needs.join(', ')
          : 'Standard route (stairs allowed where shorter)',
      detail:
        route?.accessibilityNote ??
        'Selecting Step-free excludes stairs-only edges in the graph and uses panoramic lifts for every floor change.',
    },
    {
      icon: Clock,
      label: 'Interests, group & time',
      value: `${visitor?.timeAvailableMinutes ?? 120} min · ${groupLabels[visitor?.groupType ?? 'solo'] ?? 'Solo'} · ${interestLabels.join(', ')}`,
      detail: 'Shapes optional gallery selection and selects personalized discovery questions from 21 curated hooks.',
    },
    {
      icon: Compass,
      label: 'Opening hours & closing rule',
      value: MUSEUM_HOURS.summaryEn,
      detail:
        'The planner stops adding stops once the next stop would run past closing time.',
    },
  ];

  return (
    <div className="flex-1 flex flex-col px-gutter py-6 gap-6">
      <BackBar href="/route" label="Your plan" />

      <header className="space-y-2">
        <SectionHeading title={STRINGS.route.whyTitle} as="h1" />
        <p className="text-body text-ink-muted max-w-[68ch]">
          The route is planned for discovery, not shortest path. Every number on your plan traces to the inputs below.
        </p>
      </header>

      <ol className="divide-y divide-hairline border-y border-hairline">
        {inputs.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.label} className="py-4 space-y-1.5">
              <div className="flex items-center gap-2 text-ink-muted">
                <Icon size={16} weight="regular" aria-hidden="true" />
                <span className="text-label">{item.label}</span>
              </div>
              <p className="text-subhead text-ink tabular-nums">{item.value}</p>
              <p className="text-body text-ink-muted max-w-[68ch]">{item.detail}</p>
            </li>
          );
        })}
      </ol>

      <div className="pt-2 pb-4">
        <LinkButton href="/onboarding/theme" variant="secondary" fullWidth>
          Change visit time or accessibility
        </LinkButton>
      </div>
    </div>
  );
}
