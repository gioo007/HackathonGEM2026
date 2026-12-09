'use client';

import React from 'react';
import { Check, Clock, MapPin, Plus, Ticket } from '@phosphor-icons/react';
import { BackBar, Button, LinkButton, SectionHeading } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { SEED_PROGRAMMES } from '@/data/seed';
import { STRINGS } from '@/lib/strings';

/**
 * On the day programmes (/programmes) — Section 5.1 #6.
 * Timeline of timed talks, tours, hologram shows, and family workshops.
 */
export default function ProgrammesPage() {
  const { pinnedProgrammes, pinProgramme } = useJourney();

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-6 pb-10">
      <BackBar href="/" label="Home" />

      <div className="space-y-2">
        <SectionHeading
          eyebrow="Today at GEM"
          title="On the day"
          as="h1"
        />
        <p className="text-body text-ink-muted pt-1">
          Guided talks, hologram sessions, and family workshops. Save any event and we will weave it into your route.
        </p>
      </div>

      <ol className="space-y-3">
        {SEED_PROGRAMMES.map((prog) => {
          const added = pinnedProgrammes.includes(prog.id);
          return (
            <li
              key={prog.id}
              className="rounded-card bg-surface border border-hairline p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 text-label">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <Clock size={15} weight="regular" aria-hidden="true" />
                  {prog.start} · {prog.durationMinutes} min
                </span>
                <span className="inline-flex items-center gap-1 text-ink-muted">
                  <Ticket size={14} weight="regular" aria-hidden="true" />
                  {prog.needsTicket ? 'Timed ticket' : 'Included'}
                </span>
              </div>

              <div className="space-y-1">
                <h2 className="font-display text-subhead text-ink">
                  {prog.title}
                </h2>
                <p className="text-label text-ink-muted inline-flex items-center gap-1">
                  <MapPin size={14} weight="regular" aria-hidden="true" />
                  <span>{prog.place}</span>
                </p>
              </div>

              <Button
                variant={added ? 'secondary' : 'tertiary'}
                onClick={() => pinProgramme(prog.id)}
                className="min-h-[44px] text-label px-3"
              >
                {added ? (
                  <>
                    <Check size={16} weight="bold" aria-hidden="true" />
                    <span>Added to my route</span>
                  </>
                ) : (
                  <>
                    <Plus size={16} weight="regular" aria-hidden="true" />
                    <span>Add to my route</span>
                  </>
                )}
              </Button>
            </li>
          );
        })}
      </ol>

      <div className="space-y-2 pt-2 border-t border-hairline">
        <LinkButton href="/onboarding/theme" variant="primary" fullWidth>
          {STRINGS.landing.quickStartCta}
        </LinkButton>
        <LinkButton href="/" variant="tertiary" fullWidth>
          {STRINGS.landing.startAtDoorCta}
        </LinkButton>
      </div>
    </div>
  );
}
