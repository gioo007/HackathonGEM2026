'use client';

import React, { useEffect, useState } from 'react';
import { HelpDock } from '@/components/HelpDock';
import { IndoorMap } from '@/components/IndoorMap';
import { LoadingSkeleton } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import { loadMapViewportState } from '@/lib/mapState';
import type { FacilityType, Floor } from '@/lib/types';

/**
 * Main Visit Screen (/visit) — Full-screen Pokemon GO + Google Maps live museum experience.
 * Everything happens cleanly on top of the live map with zero stacked card clutter.
 */
export default function VisitMapPage() {
  const { ready, route, ensureRoute } = useJourney();

  const [floor, setFloor] = useState<Floor>(0);
  const [facilityFilter, setFacilityFilter] = useState<FacilityType[] | null>(null);

  useEffect(() => {
    setFloor(loadMapViewportState().floor);
  }, []);

  useEffect(() => {
    if (ready && !route) {
      ensureRoute();
    }
  }, [ready, route, ensureRoute]);

  return (
    <div className="flex-1 flex flex-col relative h-[100dvh] overflow-hidden">
      {!route ? (
        <div className="p-gutter pt-10">
          <LoadingSkeleton rows={2} />
        </div>
      ) : (
        <IndoorMap
          route={route}
          floor={floor}
          onFloorChange={setFloor}
          activeFacilityFilter={facilityFilter}
          returnPath="/visit"
        />
      )}

      <HelpDock
        currentFloor={floor}
        activeFacilityFilter={facilityFilter}
        onSelectFacilityFilter={setFacilityFilter}
        onJumpToFloor={(f) => setFloor(f)}
      />
    </div>
  );
}
