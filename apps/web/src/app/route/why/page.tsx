'use client';

import React from 'react';
import {
  Clock,
  Compass,
  ShieldCheck,
  Sparkle,
  Users,
} from '@phosphor-icons/react';
import { BackBar, LinkButton, SectionHeading } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { INTEREST_OPTIONS } from '@/data/seed';
import { STRINGS } from '@/lib/strings';

/**
 * How we built this (/route/why) — Section 5.3 pitch & transparency asset.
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

  const inputs = [
    {
      icon: Sparkle,
      label: 'Your interests',
      value: interestLabels.join(', '),
      detail: 'Directly weighted from your setup choices to pick the most relevant galleries and stories.',
    },
    {
      icon: Clock,
      label: 'Time & group',
      value: `${visitor?.timeAvailableMinutes ?? 120} min · ${groupLabels[visitor?.groupType ?? 'solo'] ?? 'Solo'}${visitor?.isReturning ? ' · Returning' : ' · First visit'}`,
      detail: 'Balances viewing time and walking transitions so you realistically enjoy every stop.',
    },
    {
      icon: ShieldCheck,
      label: 'Comfort & accessibility',
      value:
        visitor && visitor.needs.length > 0
          ? visitor.needs.join(', ')
          : 'Standard step-free friendly',
      detail:
        route?.accessibilityNote ??
        'All main galleries include step-free lift links and bench niches along the route.',
    },
    {
      icon: Users,
      label: 'Crowd awareness',
      value:
        crowd?.status === 'live'
          ? 'Live museum camera counts'
          : 'Estimated historical curves',
      detail:
        'Any gallery above 70% occupancy is pushed later and replaced with a calmer stop of similar interest weight. Stop 1 (Ramses II) stays fixed at the entrance.',
    },
    {
      icon: Compass,
      label: 'Opening hours & flow',
      value: '08:30 – 19:00 · Scenic floor progression',
      detail:
        'Follows the museum’s architectural rise from Ground Floor up the Grand Staircase to the Level 2 Giza Pyramids vista.',
    },
  ];

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-6">
      <BackBar href="/route" label="Your route" />

      <SectionHeading
        eyebrow="Transparent routing"
        title={STRINGS.route.whyTitle}
        as="h1"
      />

      <p className="text-body text-ink-muted max-w-[65ch]">
        We route visitors for discovery and comfort—not shortest-path rush. Here are the exact signals shaping your current journey.
      </p>

      <div className="space-y-3">
        {inputs.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="rounded-card bg-surface border border-hairline p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2 text-ink-muted">
                <Icon size={18} weight="regular" aria-hidden="true" />
                <span className="text-label uppercase tracking-[0.08em]">
                  {item.label}
                </span>
              </div>
              <p className="font-display text-subhead text-ink">{item.value}</p>
              <p className="text-label text-ink-muted">{item.detail}</p>
            </div>
          );
        })}
      </div>

      <div className="pt-2">
        <LinkButton href="/profile/interests" variant="primary" fullWidth>
          Refine interests (+4,000 pts)
        </LinkButton>
      </div>
    </div>
  );
}
