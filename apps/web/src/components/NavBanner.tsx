'use client';

import React, { useState } from 'react';
import {
  ArrowBendUpLeft,
  ArrowBendUpRight,
  ArrowUp,
  CaretDown,
  CaretUp,
  Elevator,
  FlagCheckered,
} from '@phosphor-icons/react';
import type { LegDirections, ManeuverType } from '@/lib/navigation';
import type { Floor } from '@/lib/types';

function ManeuverIcon({
  maneuver,
  size = 24,
}: {
  maneuver: ManeuverType;
  size?: number;
}) {
  switch (maneuver) {
    case 'left':
      return <ArrowBendUpLeft size={size} weight="bold" aria-hidden="true" />;
    case 'right':
      return <ArrowBendUpRight size={size} weight="bold" aria-hidden="true" />;
    case 'lift-up':
    case 'lift-down':
      return <Elevator size={size} weight="bold" aria-hidden="true" />;
    case 'arrive':
      return <FlagCheckered size={size} weight="bold" aria-hidden="true" />;
    default:
      return <ArrowUp size={size} weight="bold" aria-hidden="true" />;
  }
}

/**
 * Google Maps-inspired turn-by-turn indoor museum navigation header.
 * High-contrast museum accent card with maneuver glyph, distance, next step preview,
 * and expandable step-by-step walking directions.
 */
export function NavBanner({
  directions,
  onJumpToFloor,
}: {
  directions: LegDirections | null;
  onJumpToFloor: (floor: Floor) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  if (!directions || directions.steps.length === 0) return null;

  const primaryStep = directions.steps[0]!;
  const nextStep = directions.steps[1];

  return (
    <section
      aria-label="Turn-by-turn museum navigation"
      className="mx-gutter rounded-card overflow-hidden border border-gold/60 shadow-soft"
    >
      {/* Primary Turn-by-Turn Bar (Google Maps style) */}
      <div className="bg-accent text-accent-ink px-4 py-3.5 flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-control bg-black/15 border border-white/20 flex items-center justify-center shrink-0">
          <ManeuverIcon maneuver={primaryStep.maneuver} size={24} />
        </div>

        <div className="flex-1 min-w-0">
          <p className="font-display text-body leading-snug font-medium">
            {primaryStep.instruction}
          </p>
          <p className="text-[12px] opacity-85 truncate mt-0.5">
            {directions.totalMetres} m · {directions.walkMinutes} min walk · Step-free
          </p>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? 'Hide walking steps' : 'Show all walking steps'}
          onClick={() => setExpanded((v) => !v)}
          className="min-w-[44px] min-h-[44px] rounded-control bg-black/15 border border-white/20 flex flex-col items-center justify-center text-[11px] font-medium shrink-0 cursor-pointer"
        >
          {expanded ? (
            <CaretUp size={16} weight="bold" aria-hidden="true" />
          ) : (
            <CaretDown size={16} weight="bold" aria-hidden="true" />
          )}
          <span>Steps</span>
        </button>
      </div>

      {/* "Then..." secondary strip */}
      {nextStep && !expanded && (
        <div className="bg-surface px-4 py-2 border-t border-hairline flex items-center justify-between gap-2 text-label text-ink">
          <span className="truncate">
            <strong className="text-gold-ink font-semibold">Then:</strong>{' '}
            {nextStep.instruction}
          </span>
          {directions.fromFloor !== directions.toFloor && (
            <button
              type="button"
              onClick={() => onJumpToFloor(directions.toFloor)}
              className="text-[12px] font-medium text-ink underline underline-offset-2 shrink-0 cursor-pointer"
            >
              Floor {directions.toFloor}
            </button>
          )}
        </div>
      )}

      {/* Expanded Step-by-Step Walking Directions */}
      {expanded && (
        <ol className="bg-surface divide-y divide-hairline border-t border-hairline">
          {directions.steps.map((step, idx) => (
            <li key={step.id}>
              <button
                type="button"
                onClick={() => {
                  onJumpToFloor(step.floor);
                  setExpanded(false);
                }}
                className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-surface-alt cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-bg border border-hairline text-ink flex items-center justify-center shrink-0 mt-0.5">
                  <ManeuverIcon maneuver={step.maneuver} size={15} />
                </span>
                <div className="flex-1 min-w-0 space-y-0.5">
                  <p className="text-label font-medium text-ink leading-snug">
                    {idx + 1}. {step.instruction}
                  </p>
                  <p className="text-[12px] text-ink-muted">{step.detail}</p>
                </div>
                {step.distanceMetres > 0 && (
                  <span className="text-[12px] font-medium text-gold-ink shrink-0 tabular-nums">
                    {step.distanceMetres} m
                  </span>
                )}
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
