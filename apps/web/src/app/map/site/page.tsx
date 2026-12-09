'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowSquareOut,
  List,
  MapTrifold,
  X,
} from '@phosphor-icons/react';
import { BackBar, LinkButton, SectionHeading } from '@/components/ui/Primitives';
import { GATE_DETAILS, SEED_GATES } from '@/data/seed';

/**
 * Museum & Streets Site Map (/map/site) — Section 5.1 #3 & Section 8.
 * Static styled museum map image with interactive gate pins + full accessible List view toggle.
 */
function SiteMapContent() {
  const searchParams = useSearchParams();
  const recommendedGateId = searchParams.get('gate') ?? 'gate-2';
  const [selectedGateId, setSelectedGateId] = useState<string | null>(recommendedGateId);
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');

  const selectedGate = selectedGateId
    ? SEED_GATES.find((g) => g.id === selectedGateId)
    : null;
  const selectedDetail = selectedGate ? GATE_DETAILS[selectedGate.id] : null;

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-5 pb-10">
      <BackBar
        href="/arrival"
        label="Arrival"
        right={
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'map' ? 'list' : 'map'))}
            aria-pressed={viewMode === 'list'}
            className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline-strong text-label font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
          >
            {viewMode === 'map' ? (
              <>
                <List size={17} weight="regular" aria-hidden="true" />
                <span>List</span>
              </>
            ) : (
              <>
                <MapTrifold size={17} weight="regular" aria-hidden="true" />
                <span>Map</span>
              </>
            )}
          </button>
        }
      />

      <SectionHeading
        eyebrow="Exterior approach"
        title="Museum & streets"
        as="h1"
      />

      {viewMode === 'list' ? (
        <ul className="space-y-3">
          {SEED_GATES.map((gate) => {
            const det = GATE_DETAILS[gate.id]!;
            const isRec = gate.id === recommendedGateId;
            return (
              <li
                key={gate.id}
                className={`rounded-card bg-surface border p-4 space-y-2 ${
                  isRec ? 'border-gold' : 'border-hairline'
                }`}
              >
                {isRec && (
                  <p className="text-label uppercase tracking-[0.08em] text-gold-ink font-medium">
                    Recommended gate
                  </p>
                )}
                <h2 className="font-display text-subhead text-ink">{gate.name}</h2>
                <p className="text-body text-ink-muted">{gate.purpose}</p>
                <p className="text-label text-ink">
                  Hours: {det.openingHours} · {det.walkToGrandHallMinutes} min walk to Grand Hall
                </p>
                <a
                  href={gate.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[44px] text-label font-medium text-ink underline underline-offset-4"
                >
                  <span>Open in Google Maps</span>
                  <ArrowSquareOut size={15} weight="regular" aria-hidden="true" />
                </a>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="space-y-4">
          {/* Static styled street map + accessible overlaid gate pins */}
          <div className="rounded-card overflow-hidden border border-hairline relative aspect-[16/10] bg-surface-alt">
            <img
              src="/images/gem-site-map.jpg"
              alt="Illustrated site map of the Grand Egyptian Museum building and surrounding Cairo approach roads"
              className="w-full h-full object-cover"
            />
            {SEED_GATES.map((gate, idx) => {
              const isRec = gate.id === recommendedGateId;
              const isSelected = gate.id === selectedGateId;
              return (
                <button
                  key={gate.id}
                  type="button"
                  onClick={() => setSelectedGateId(gate.id)}
                  aria-label={`${gate.name}${isRec ? ' (recommended)' : ''}`}
                  style={{
                    left: `${gate.point[0] * 100}%`,
                    top: `${gate.point[1] * 100}%`,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer`}
                >
                  <span
                    className={`px-2.5 py-1 rounded-full text-[12px] font-semibold border shadow-soft whitespace-nowrap ${
                      isSelected || isRec
                        ? 'bg-gold text-granite border-granite'
                        : 'bg-lapis text-bone border-bone'
                    }`}
                  >
                    Gate {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Gate detail sheet */}
          {selectedGate && selectedDetail && (
            <section
              aria-live="polite"
              className="rounded-card bg-surface border border-gold p-5 space-y-3 animate-sheet-in"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  {selectedGate.id === recommendedGateId && (
                    <p className="text-label uppercase tracking-[0.08em] text-gold-ink font-medium">
                      Recommended for your arrival
                    </p>
                  )}
                  <h2 className="font-display text-subhead text-ink">
                    {selectedGate.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedGateId(null)}
                  aria-label="Close gate details"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-ink-muted cursor-pointer"
                >
                  <X size={18} weight="regular" aria-hidden="true" />
                </button>
              </div>
              <p className="text-body text-ink-muted">{selectedGate.purpose}</p>
              <div className="text-label text-ink space-y-1 border-t border-hairline pt-2.5">
                <p>
                  <strong>Hours:</strong> {selectedDetail.openingHours}
                </p>
                <p>
                  <strong>Inside:</strong> {selectedDetail.inside}
                </p>
                <p>
                  <strong>Walk to Grand Hall:</strong>{' '}
                  {selectedDetail.walkToGrandHallMinutes} minutes
                </p>
              </div>
              <a
                href={selectedGate.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] px-4 rounded-control bg-accent text-accent-ink text-body font-medium inline-flex items-center justify-center gap-2"
              >
                <span>Open gate in Google Maps</span>
                <ArrowSquareOut size={18} weight="regular" aria-hidden="true" />
              </a>
            </section>
          )}
        </div>
      )}

      <div className="flex items-center justify-between pt-2 border-t border-hairline">
        <LinkButton href="/map/site/3d" variant="secondary">
          Preview in 360°
        </LinkButton>
        <LinkButton href="/onboarding/theme" variant="tertiary">
          20-second setup
        </LinkButton>
      </div>
    </div>
  );
}

export default function SiteMapPage() {
  return (
    <Suspense fallback={<div className="p-5 text-body text-ink-muted">Loading site map...</div>}>
      <SiteMapContent />
    </Suspense>
  );
}
