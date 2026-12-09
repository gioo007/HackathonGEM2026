'use client';

import React, { useState } from 'react';
import {
  ArrowSquareOut,
  Bus,
  Car,
  Check,
  MapPin,
  Taxi,
  Train,
} from '@phosphor-icons/react';
import { BackBar, LinkButton, SectionHeading } from '@/components/ui/Primitives';
import { ARRIVAL_GATE_MAP, GATE_DETAILS, SEED_GATES } from '@/data/seed';
import { STRINGS } from '@/lib/strings';
import type { ArrivalMode } from '@/lib/types';

const MODES: Array<{ id: ArrivalMode; label: string; icon: React.ComponentType<{ size?: number; weight?: 'regular' }> }> = [
  { id: 'taxi', label: STRINGS.arrival.modes.taxi, icon: Taxi },
  { id: 'uber', label: STRINGS.arrival.modes.uber, icon: Car },
  { id: 'car', label: STRINGS.arrival.modes.car, icon: Car },
  { id: 'bus', label: STRINGS.arrival.modes.bus, icon: Bus },
  { id: 'metro', label: STRINGS.arrival.modes.metro, icon: Train },
];

/**
 * Arrival Planner (/arrival) — Section 5.1 #2.
 * Five large tappable transport options updating the recommended gate in place.
 */
export default function ArrivalPage() {
  const [mode, setMode] = useState<ArrivalMode>('uber');

  const gateId = ARRIVAL_GATE_MAP[mode];
  const gate = SEED_GATES.find((g) => g.id === gateId) ?? SEED_GATES[0]!;
  const detail = GATE_DETAILS[gate.id]!;

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-6 pb-10">
      <BackBar href="/" label="Home" />

      <div className="space-y-2">
        <SectionHeading
          eyebrow="Before you arrive"
          title={STRINGS.arrival.title}
          as="h1"
        />
        <p className="text-body text-ink-muted pt-1">{STRINGS.arrival.subtitle}</p>
      </div>

      {/* 5 large tappable transport cards */}
      <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Transport mode">
        {MODES.map((item) => {
          const Icon = item.icon;
          const selected = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setMode(item.id)}
              className={`min-h-[56px] px-3.5 py-3 rounded-control border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors duration-quiet ${
                selected
                  ? 'bg-accent text-accent-ink border-accent'
                  : 'bg-surface text-ink border-hairline hover:bg-surface-alt'
              }`}
            >
              <span className="inline-flex items-center gap-2 text-label font-medium">
                <Icon size={18} weight="regular" />
                <span>{item.label}</span>
              </span>
              {selected && <Check size={15} weight="bold" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {/* Recommended Gate Card — updates in place */}
      <section
        aria-live="polite"
        className="rounded-card bg-surface border border-gold p-5 space-y-4"
      >
        <div className="space-y-1">
          <p className="text-label uppercase tracking-[0.1em] text-gold-ink font-medium">
            Recommended gate
          </p>
          <h2 className="font-display text-title text-ink">{gate.name}</h2>
          <p className="text-body text-ink-muted">{gate.purpose}</p>
        </div>

        <dl className="divide-y divide-hairline border-y border-hairline text-label">
          <div className="py-2.5 flex justify-between gap-3">
            <dt className="text-ink-muted">Drop-off point</dt>
            <dd className="text-ink font-medium text-right">{detail.dropOffPoint}</dd>
          </div>
          <div className="py-2.5 flex justify-between gap-3">
            <dt className="text-ink-muted">Entry door</dt>
            <dd className="text-ink font-medium text-right">{detail.entryDoor}</dd>
          </div>
          <div className="py-2.5 flex justify-between gap-3">
            <dt className="text-ink-muted">Exit door</dt>
            <dd className="text-ink font-medium text-right">{detail.exitDoor}</dd>
          </div>
          <div className="py-2.5 flex justify-between gap-3">
            <dt className="text-ink-muted">Walk to Grand Hall</dt>
            <dd className="text-ink font-medium text-right">
              {detail.walkToGrandHallMinutes} min (step-free)
            </dd>
          </div>
        </dl>

        {detail.parkingInfo && (
          <p className="rounded-control bg-bg border border-hairline p-3 text-label text-ink">
            <strong>Parking & fees:</strong> {detail.parkingInfo}
          </p>
        )}

        <div className="space-y-2 pt-1">
          <a
            href={gate.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[48px] px-4 rounded-control bg-accent text-accent-ink text-body font-medium inline-flex items-center justify-center gap-2 hover:opacity-95"
          >
            <span>{STRINGS.arrival.openMaps}</span>
            <ArrowSquareOut size={18} weight="regular" aria-hidden="true" />
          </a>
          <LinkButton href={`/map/site?gate=${gate.id}`} variant="secondary" fullWidth>
            <MapPin size={17} weight="regular" aria-hidden="true" />
            <span>{STRINGS.arrival.siteMapCta}</span>
          </LinkButton>
        </div>
      </section>

      <div className="pt-2 border-t border-hairline flex items-center justify-between gap-2">
        <LinkButton href="/onboarding/theme" variant="tertiary">
          {STRINGS.landing.quickStartCta}
        </LinkButton>
      </div>
    </div>
  );
}
