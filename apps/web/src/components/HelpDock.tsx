'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Armchair,
  FirstAid,
  MapPin,
  SignOut,
  Toilet,
  X,
} from '@phosphor-icons/react';
import { SEED_FACILITIES, SEED_GATES } from '@/data/seed';
import { STRINGS } from '@/lib/strings';
import type { Facility, FacilityType, Floor } from '@/lib/types';

export type HelpCategory = 'toilets' | 'rest' | 'clinic' | 'exits' | 'all';

/**
 * Fixed bottom Help Dock (Section 5.4 #7):
 * Strictly 4 icon buttons (Toilets, Seating, Clinic, Exits).
 * Clinic and Exits are one tap away from every visit screen.
 * Selecting a category reveals those facility pins on the map (not all at once).
 */
export function HelpDock({
  currentFloor = 0,
  activeFacilityFilter,
  onSelectFacilityFilter,
  onJumpToFloor,
}: {
  currentFloor?: Floor;
  activeFacilityFilter?: FacilityType[] | null;
  onSelectFacilityFilter?: (types: FacilityType[] | null) => void;
  onJumpToFloor?: (floor: Floor) => void;
}) {
  const [openCategory, setOpenCategory] = useState<HelpCategory | null>(null);

  function openDock(cat: HelpCategory, types: FacilityType[]) {
    setOpenCategory(cat);
    onSelectFacilityFilter?.(types);
  }

  function closeDock() {
    setOpenCategory(null);
  }

  const walkMinFor = (f: Facility) => {
    const floorDiff = Math.abs(f.floor - currentFloor);
    return floorDiff === 0 ? '2 min walk' : `${2 + floorDiff * 2} min via lift`;
  };

  const toiletRows = [
    SEED_FACILITIES.find((f) => f.id === 'fac-wc-m-0')!,
    SEED_FACILITIES.find((f) => f.id === 'fac-wc-w-0')!,
    SEED_FACILITIES.find(
      (f) => f.type === 'toilet-accessible' && f.floor === currentFloor,
    ) ?? SEED_FACILITIES.find((f) => f.id === 'fac-wc-acc-0')!,
  ];

  const restFacilities = SEED_FACILITIES.filter((f) =>
    ['seating', 'restaurant', 'meeting-point'].includes(f.type),
  );
  const clinicFacilities = SEED_FACILITIES.filter((f) =>
    ['clinic', 'security'].includes(f.type),
  );
  const exitFacilities = SEED_FACILITIES.filter((f) =>
    ['exit', 'shop'].includes(f.type),
  );

  const isFiltered = (types: FacilityType[]) =>
    Boolean(activeFacilityFilter?.some((t) => types.includes(t)));

  return (
    <>
      <nav
        aria-label="Help and museum facilities"
        className="fixed bottom-0 left-1/2 -translate-x-1/2 z-30 w-full max-w-[430px] bg-bg/95 backdrop-blur-md border-t border-hairline px-2.5 pt-1.5 pb-[max(6px,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-4 gap-1.5">
          <DockButton
            icon={<Toilet size={18} weight="regular" aria-hidden="true" />}
            label={STRINGS.visit.helpDock.toilets}
            active={openCategory === 'toilets' || isFiltered(['toilet', 'toilet-accessible'])}
            onClick={() => openDock('toilets', ['toilet', 'toilet-accessible'])}
          />
          <DockButton
            icon={<Armchair size={18} weight="regular" aria-hidden="true" />}
            label={STRINGS.visit.helpDock.rest}
            active={openCategory === 'rest' || isFiltered(['seating', 'restaurant', 'meeting-point'])}
            onClick={() => openDock('rest', ['seating', 'restaurant', 'meeting-point'])}
          />
          <DockButton
            icon={<FirstAid size={18} weight="regular" aria-hidden="true" />}
            label={STRINGS.visit.helpDock.help}
            urgent
            active={openCategory === 'clinic' || isFiltered(['clinic', 'security'])}
            onClick={() => openDock('clinic', ['clinic', 'security'])}
          />
          <DockButton
            icon={<SignOut size={18} weight="regular" aria-hidden="true" />}
            label={STRINGS.visit.helpDock.exits}
            urgent
            active={openCategory === 'exits' || isFiltered(['exit'])}
            onClick={() => openDock('exits', ['exit'])}
          />
        </div>
      </nav>

      {openCategory && (
        <div
          className="fixed inset-0 z-50 bg-granite/45 flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-label={STRINGS.visit.helpDock.sheetTitle}
        >
          <div className="w-full max-w-[430px] rounded-t-card bg-bg border-t border-hairline p-5 space-y-4 shadow-sheet animate-sheet-in max-h-[78dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-subhead text-ink">
                  {STRINGS.visit.helpDock.sheetTitle}
                </h2>
                <p className="text-label text-ink-muted">
                  Pins are now shown on your map.
                </p>
              </div>
              <button
                type="button"
                onClick={closeDock}
                aria-label="Close facilities sheet"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-ink cursor-pointer"
              >
                <X size={20} weight="regular" aria-hidden="true" />
              </button>
            </div>

            {/* Category switcher grid inside sheet — zero horizontal overflow */}
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['toilets', 'Toilets', ['toilet', 'toilet-accessible']],
                  ['rest', 'Seating & Café', ['seating', 'restaurant', 'meeting-point']],
                  ['clinic', 'Clinic & Security', ['clinic', 'security']],
                  ['exits', 'Exits & Gates', ['exit', 'shop']],
                ] as Array<[HelpCategory, string, FacilityType[]]>
              ).map(([id, title, types]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={openCategory === id}
                  onClick={() => {
                    setOpenCategory(id);
                    onSelectFacilityFilter?.(types);
                  }}
                  className={`min-h-[42px] px-3 rounded-control border text-label font-medium text-center cursor-pointer ${
                    openCategory === id
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline'
                  }`}
                >
                  {title}
                </button>
              ))}
            </div>

            {/* Facilities rows */}
            <ul className="divide-y divide-hairline border-y border-hairline">
              {(openCategory === 'toilets'
                ? toiletRows
                : openCategory === 'rest'
                  ? restFacilities
                  : openCategory === 'clinic'
                    ? clinicFacilities
                    : exitFacilities
              ).map((fac) => (
                <li
                  key={fac.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-body text-ink font-medium">{fac.label}</p>
                    <p className="text-label text-ink-muted">
                      Floor {fac.floor === 0 ? 'Ground' : fac.floor} · {walkMinFor(fac)}
                      {fac.accessible ? ' · Step-free' : ''}
                    </p>
                  </div>
                  {onJumpToFloor && (
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToFloor(fac.floor);
                        closeDock();
                      }}
                      className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline text-label text-ink shrink-0 cursor-pointer"
                    >
                      Show
                    </button>
                  )}
                </li>
              ))}

              {openCategory === 'exits' && (
                <li className="py-3 flex items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-body text-ink font-medium">
                      Nearest gate: {SEED_GATES[0]!.name}
                    </p>
                    <p className="text-label text-ink-muted">
                      3 min walk past the souvenir promenade
                    </p>
                  </div>
                  <Link
                    href="/map/site"
                    onClick={closeDock}
                    className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline text-label text-ink inline-flex items-center gap-1 shrink-0"
                  >
                    <MapPin size={15} weight="regular" aria-hidden="true" />
                    <span>Gates</span>
                  </Link>
                </li>
              )}
            </ul>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  onSelectFacilityFilter?.(null);
                  closeDock();
                }}
                className="min-h-[44px] text-label text-ink-muted hover:text-ink underline-offset-4 hover:underline cursor-pointer"
              >
                Clear pins from map
              </button>
              <button
                type="button"
                onClick={closeDock}
                className="min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function DockButton({
  icon,
  label,
  active,
  urgent = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  urgent?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-[42px] rounded-control flex flex-col items-center justify-center gap-0.5 border transition-colors duration-quiet cursor-pointer ${
        active
          ? 'bg-accent text-accent-ink border-accent'
          : urgent
            ? 'bg-surface border-warn/40 text-warn hover:bg-surface-alt'
            : 'bg-surface border-hairline text-ink hover:bg-surface-alt'
      }`}
    >
      {icon}
      <span className="text-[11px] leading-tight font-medium">{label}</span>
    </button>
  );
}
