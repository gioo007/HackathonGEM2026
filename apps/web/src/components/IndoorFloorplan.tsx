'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowsOutSimple,
  Camera,
  Check,
  CrosshairSimple,
  List,
  MapTrifold,
  Minus,
  Plus,
  Question,
} from '@phosphor-icons/react';
import { useJourney } from '@/context/JourneyContext';
import { FLOOR_META, GALLERY_POLYGONS, SIDE_AREAS } from '@/data/floorplan';
import { SEED_ARTIFACTS, SEED_FACILITIES, SEED_GALLERIES } from '@/data/seed';
import { getCrowdBand } from '@/lib/crowd';
import { loadMapViewportState, saveMapViewportState } from '@/lib/mapState';
import { buildCorridorWaypoints, getLegDirections } from '@/lib/navigation';
import { getPanoramasForFloor } from '@/lib/panoramas';
import type { FacilityType, Floor, Route } from '@/lib/types';

const VIEW_W = 400;
const VIEW_H = 300;

function toSvgPoints(poly: number[][]): string {
  return poly
    .map(([x = 0, y = 0]) => `${(x * VIEW_W).toFixed(1)},${(y * VIEW_H).toFixed(1)}`)
    .join(' ');
}

/**
 * Hand-built data-driven 3-floor SVG floorplan (Section 9)
 * - Pan & zoom with reset button + floor switcher
 * - Lapis 3px route line with numbered gold pins
 * - Soft accuracy halo You-are-here marker
 * - Fogged side areas ONLY in Playful (ordinary pins in Quiet, "also worth seeing" in Curious)
 * - Facility pins revealed only when chosen from Help Dock
 * - First-class Map / List accessible toggle (Section 8)
 */
export function IndoorFloorplan({
  route,
  floor,
  onFloorChange,
  activeFacilityFilter,
  onSelectArtifact,
  onSelectSideArea,
  returnPath = '/visit',
}: {
  route: Route | null;
  floor: Floor;
  onFloorChange: (f: Floor) => void;
  activeFacilityFilter: FacilityType[] | null;
  onSelectArtifact: (artifactId: string) => void;
  onSelectSideArea?: (sideAreaId: string) => void;
  returnPath?: string;
}) {
  const router = useRouter();
  const {
    crowd,
    checkedInArtifacts,
    clearedSideAreas,
    engagementConfig,
  } = useJourney();

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  );

  // Hydrate saved zoom & pan after mount without overwriting saved floor
  useEffect(() => {
    const saved = loadMapViewportState();
    setZoom(saved.zoom);
    setPan(saved.pan);
  }, []);

  const floorMeta = FLOOR_META[floor];
  const panoramasOnFloor = useMemo(() => getPanoramasForFloor(floor), [floor]);

  function persistViewport(nextFloor: Floor, nextZoom: number, nextPan: { x: number; y: number }) {
    saveMapViewportState({ floor: nextFloor, zoom: nextZoom, pan: nextPan });
  }

  function openPanorama(panoId: string, thumbPath: string) {
    persistViewport(floor, zoom, pan);
    // Warm thumbnail on tap only (zero panorama bytes fetched before tap)
    if (typeof window !== 'undefined') {
      const img = new window.Image();
      img.src = thumbPath;
    }
    const qs = returnPath !== '/visit' ? `?from=${encodeURIComponent(returnPath)}` : '';
    router.push(`/panorama/${panoId}${qs}`);
  }
  const galleriesOnFloor = useMemo(
    () => SEED_GALLERIES.filter((g) => g.floor === floor),
    [floor],
  );
  const sideAreasOnFloor = useMemo(
    () => SIDE_AREAS.filter((s) => s.floor === floor),
    [floor],
  );
  const facilitiesOnFloor = useMemo(() => {
    if (!activeFacilityFilter || activeFacilityFilter.length === 0) return [];
    return SEED_FACILITIES.filter(
      (f) => f.floor === floor && activeFacilityFilter.includes(f.type),
    );
  }, [floor, activeFacilityFilter]);

  const stopsOnFloor = useMemo(() => {
    if (!route) return [];
    return route.stops.filter((s) => {
      const g = SEED_GALLERIES.find((gal) => gal.id === s.galleryId);
      return g?.floor === floor;
    });
  }, [route, floor]);

  // You-are-here = last checked-in stop, or Stop 1 (Ramses II)
  const currentStop = useMemo(() => {
    if (!route || route.stops.length === 0) return null;
    const nextUnchecked = route.stops.find(
      (s) => !checkedInArtifacts.includes(s.artifactId),
    );
    return nextUnchecked ?? route.stops[route.stops.length - 1]!;
  }, [route, checkedInArtifacts]);

  const activeLeg = useMemo(
    () => getLegDirections({ route, checkedInArtifacts, activeStop: currentStop }),
    [route, checkedInArtifacts, currentStop],
  );

  const youAreHerePoint = useMemo<[number, number] | null>(() => {
    if (activeLeg && activeLeg.fromFloor === floor) {
      return activeLeg.fromPoint;
    }
    const anchorStop =
      (checkedInArtifacts.length > 0
        ? route?.stops.find(
            (s) => s.artifactId === checkedInArtifacts[checkedInArtifacts.length - 1],
          )
        : route?.stops[0]) ?? null;
    if (!anchorStop) return null;
    const galGeo = GALLERY_POLYGONS[anchorStop.galleryId];
    if (!galGeo || galGeo.floor !== floor) return null;
    return [galGeo.center[0] - 0.04, galGeo.center[1] + 0.04];
  }, [activeLeg, checkedInArtifacts, route, floor]);

  // Corridor-snapped upcoming & completed legs on this floor
  const floorLegs = useMemo(() => {
    const completed: string[] = [];
    const upcoming: string[] = [];
    for (let i = 0; i < stopsOnFloor.length - 1; i++) {
      const a = stopsOnFloor[i]!;
      const b = stopsOnFloor[i + 1]!;
      const ca = GALLERY_POLYGONS[a.galleryId]?.center;
      const cb = GALLERY_POLYGONS[b.galleryId]?.center;
      if (!ca || !cb) continue;
      const pts = buildCorridorWaypoints(ca, cb)
        .map(([x, y]) => `${(x * VIEW_W).toFixed(1)},${(y * VIEW_H).toFixed(1)}`)
        .join(' ');
      if (checkedInArtifacts.includes(a.artifactId) && checkedInArtifacts.includes(b.artifactId)) {
        completed.push(pts);
      } else {
        upcoming.push(pts);
      }
    }
    return { completed, upcoming };
  }, [stopsOnFloor, checkedInArtifacts]);

  // Active next-leg corridor polyline + midpoint pill + heading angle
  const activeCorridor = useMemo(() => {
    if (!activeLeg || activeLeg.toFloor !== floor || activeLeg.corridorPath.length < 2) {
      return null;
    }
    const pts = activeLeg.corridorPath.map(
      ([x, y]) => [x * VIEW_W, y * VIEW_H] as [number, number],
    );
    const polyStr = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const pLast = pts[pts.length - 1]!;
    const pPrev = pts[pts.length - 2]!;
    const midX = (pPrev[0] + pLast[0]) / 2;
    const midY = (pPrev[1] + pLast[1]) / 2;
    const arrowDeg = (Math.atan2(pLast[1] - pPrev[1], pLast[0] - pPrev[0]) * 180) / Math.PI;
    return {
      polyStr,
      midX,
      midY,
      arrowDeg,
      pillText: `${activeLeg.walkMinutes}m · ${activeLeg.totalMetres}m`,
    };
  }, [activeLeg, floor]);

  // Heading angle from You-Are-Here toward next waypoint (works even across floor changes!)
  const youHeadingDeg = useMemo<number | null>(() => {
    if (!youAreHerePoint || !activeLeg) return null;
    const targetPt =
      activeLeg.fromFloor === activeLeg.toFloor
        ? activeLeg.toPoint
        : ([0.46, 0.50] as [number, number]); // Panoramic lifts
    return (
      (Math.atan2(
        (targetPt[1] - youAreHerePoint[1]) * VIEW_H,
        (targetPt[0] - youAreHerePoint[0]) * VIEW_W,
      ) *
        180) /
      Math.PI
    );
  }, [youAreHerePoint, activeLeg]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('button, [role="button"]')) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan({
      x: Math.max(-140, Math.min(140, dragRef.current.origX + dx)),
      y: Math.max(-110, Math.min(110, dragRef.current.origY + dy)),
    });
  }

  function handlePointerUp() {
    if (dragRef.current) {
      dragRef.current = null;
      persistViewport(floor, zoom, pan);
    }
  }

  function resetView(targetFloor: Floor = floor) {
    const resetPan = { x: 0, y: 0 };
    setZoom(1);
    setPan(resetPan);
    persistViewport(targetFloor, 1, resetPan);
  }

  return (
    <div className="space-y-3">
      {/* Top toolbar: Floor switcher + Accessible Map/List toggle */}
      <div className="flex items-center justify-between gap-2 px-gutter">
        <div
          className="inline-flex rounded-control bg-surface border border-hairline p-1 gap-1"
          role="tablist"
          aria-label="Museum floors"
        >
          {([0, 1, 2] as Floor[]).map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={floor === f}
              onClick={() => {
                onFloorChange(f);
                resetView(f);
              }}
              className={`min-h-[38px] px-3 rounded-[9px] text-label font-medium transition-colors duration-quiet cursor-pointer ${
                floor === f
                  ? 'bg-accent text-accent-ink'
                  : 'text-ink hover:bg-surface-alt'
              }`}
            >
              {FLOOR_META[f].shortLabel}
            </button>
          ))}
        </div>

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
      </div>

      {viewMode === 'list' ? (
        /* Accessible List Truth (Section 8) */
        <div className="px-gutter space-y-4">
          <p className="text-label text-ink-muted">{floorMeta.name}</p>

          <div className="space-y-2">
            <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
              Route stops on this floor
            </h2>
            {stopsOnFloor.length === 0 ? (
              <p className="text-label text-ink-muted rounded-card bg-surface border border-hairline p-4">
                No scheduled route stops on {floorMeta.shortLabel}. Switch floors to follow your path.
              </p>
            ) : (
              <ol className="space-y-2">
                {stopsOnFloor.map((stop) => {
                  const art = SEED_ARTIFACTS.find((a) => a.id === stop.artifactId);
                  const gal = SEED_GALLERIES.find((g) => g.id === stop.galleryId);
                  const done = checkedInArtifacts.includes(stop.artifactId);
                  return (
                    <li key={stop.id}>
                      <Link
                        href={`/visit/stop/${stop.artifactId}`}
                        className="flex items-center justify-between gap-3 rounded-card bg-surface border border-hairline p-4"
                      >
                        <div className="space-y-0.5">
                          <p className="text-body font-medium text-ink">
                            Stop {stop.order}: {art?.name}
                          </p>
                          <p className="text-label text-ink-muted">
                            {gal?.name} · {stop.startTime} · {stop.minutes} min
                          </p>
                        </div>
                        <span className="text-label font-medium text-gold-ink shrink-0">
                          {done ? 'Visited' : 'Open'}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          <div className="space-y-2">
            <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
              {engagementConfig.showFog
                ? 'Side alcoves to uncover'
                : 'Also worth seeing on this floor'}
            </h2>
            <ul className="space-y-2">
              {sideAreasOnFloor.map((area) => {
                const cleared = clearedSideAreas.includes(area.id);
                return (
                  <li key={area.id}>
                    <button
                      type="button"
                      onClick={() => onSelectSideArea?.(area.id)}
                      className="w-full text-left rounded-card bg-surface border border-hairline p-4 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div>
                        <p className="text-body font-medium text-ink">{area.name}</p>
                        <p className="text-label text-ink-muted">{area.description}</p>
                      </div>
                      <span className="text-label text-gold-ink font-medium shrink-0">
                        {cleared ? 'Explored' : engagementConfig.showFog ? '? +300' : 'View'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Accessible 360° Panoramas List Section (Section 7) */}
          {panoramasOnFloor.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
                360° panoramic views on {floorMeta.shortLabel}
              </h2>
              <ul className="space-y-2">
                {panoramasOnFloor.map((pano) => (
                  <li key={pano.id}>
                    <button
                      type="button"
                      onClick={() => openPanorama(pano.id, pano.thumbPath)}
                      className="w-full text-left rounded-card bg-surface border border-hairline p-4 flex items-center justify-between gap-3 hover:border-gold cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-control bg-granite text-bone border border-gold flex items-center justify-center shrink-0">
                          <Camera size={17} weight="regular" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-body font-medium text-ink truncate">
                            {pano.title}
                          </p>
                          <p className="text-label text-ink-muted truncate">
                            Interactive 360° view
                          </p>
                        </div>
                      </div>
                      <span className="text-label font-medium text-gold-ink shrink-0">
                        Open 360°
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-2">
            <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
              Facilities on {floorMeta.shortLabel}
            </h2>
            <ul className="divide-y divide-hairline rounded-card bg-surface border border-hairline px-4">
              {SEED_FACILITIES.filter((f) => f.floor === floor).map((fac) => (
                <li key={fac.id} className="py-3 flex items-center justify-between gap-2">
                  <span className="text-body text-ink">{fac.label}</span>
                  <span className="text-label text-ink-muted">
                    {fac.accessible ? 'Step-free' : 'Standard'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        /* Interactive SVG Floorplan with pan & zoom */
        <div className="relative border-y border-hairline bg-[var(--gem-map-ground)] overflow-hidden">
          <div
            className="w-full h-[275px] sm:h-[310px] touch-none select-none cursor-grab active:cursor-grabbing relative"
            style={{ overscrollBehavior: 'contain' }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
          >
            <svg
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              className="w-full h-full block"
              role="img"
              aria-label={`Grand Egyptian Museum ${floorMeta.name} interactive floorplan`}
            >
              <g
                transform={`translate(${VIEW_W / 2 + pan.x}, ${VIEW_H / 2 + pan.y}) scale(${zoom}) translate(${-VIEW_W / 2}, ${-VIEW_H / 2})`}
              >
                {/* Outer architectural perimeter */}
                <polygon
                  points={toSvgPoints(floorMeta.outerWall)}
                  fill="none"
                  stroke="var(--gem-map-stroke)"
                  strokeWidth="1.5"
                  strokeOpacity="0.45"
                />

                {/* Gallery Polygons */}
                {galleriesOnFloor.map((gal) => {
                  const geo = GALLERY_POLYGONS[gal.id];
                  if (!geo) return null;
                  const occ = crowd?.galleries[gal.id]?.occupancy;
                  const band = getCrowdBand(occ);
                  const firstArt = gal.highlightArtifactIds[0];
                  return (
                    <g
                      key={gal.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${gal.name}, ${band.label} crowd`}
                      onClick={() => firstArt && onSelectArtifact(firstArt)}
                      onKeyDown={(e) => {
                        if ((e.key === 'Enter' || e.key === ' ') && firstArt) {
                          e.preventDefault();
                          onSelectArtifact(firstArt);
                        }
                      }}
                      className="cursor-pointer outline-none"
                    >
                      <polygon
                        points={toSvgPoints(geo.polygon)}
                        fill="var(--gem-map-gallery)"
                        stroke={band.isBusy ? 'var(--gem-warn)' : 'var(--gem-map-stroke)'}
                        strokeWidth={band.isBusy ? 2 : 1.2}
                      />
                      {/* Concise label always legible; fuller detail at zoom >= 1.5 */}
                      <text
                        x={geo.center[0] * VIEW_W}
                        y={geo.center[1] * VIEW_H - (zoom >= 1.45 ? 4 : 0)}
                        textAnchor="middle"
                        fontSize={zoom >= 1.45 ? 8.5 : 9.5}
                        fontWeight="600"
                        fill="var(--gem-text)"
                        pointerEvents="none"
                      >
                        {gal.name.split('·')[0]?.split('(')[0]?.trim()}
                      </text>
                      {zoom >= 1.45 && (
                        <text
                          x={geo.center[0] * VIEW_W}
                          y={geo.center[1] * VIEW_H + 9}
                          textAnchor="middle"
                          fontSize="7.5"
                          fill="var(--gem-text-muted)"
                          pointerEvents="none"
                        >
                          {band.label} · {gal.typicalMinutes}m
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Side Areas (The Four Caves) — Fogged ONLY in Playful (Section 4.2 & 6) */}
                {sideAreasOnFloor.map((area) => {
                  const cleared = clearedSideAreas.includes(area.id);
                  const isFogged = engagementConfig.showFog && !cleared;
                  return (
                    <g
                      key={area.id}
                      role="button"
                      tabIndex={0}
                      aria-label={
                        isFogged
                          ? `Unexplored side alcove ${area.shortTag}`
                          : area.name
                      }
                      onClick={() => onSelectSideArea?.(area.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectSideArea?.(area.id);
                        }
                      }}
                      className="cursor-pointer outline-none"
                    >
                      <polygon
                        points={toSvgPoints(area.polygon)}
                        fill={isFogged ? 'var(--gem-map-fog)' : 'var(--gem-map-gallery)'}
                        fillOpacity={isFogged ? 0.84 : 0.72}
                        stroke="var(--gem-gold)"
                        strokeWidth="1.2"
                        strokeDasharray={isFogged ? '4 3' : undefined}
                      />
                      {isFogged ? (
                        <g pointerEvents="none">
                          <circle
                            cx={area.center[0] * VIEW_W}
                            cy={area.center[1] * VIEW_H}
                            r="11"
                            fill="#C09A3E"
                          />
                          <text
                            x={area.center[0] * VIEW_W}
                            y={area.center[1] * VIEW_H + 4}
                            textAnchor="middle"
                            fontSize="12"
                            fontWeight="700"
                            fill="#16171B"
                          >
                            ?
                          </text>
                        </g>
                      ) : (
                        <text
                          x={area.center[0] * VIEW_W}
                          y={area.center[1] * VIEW_H + 3}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="600"
                          fill="var(--gem-text)"
                          pointerEvents="none"
                        >
                          {area.shortTag}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Completed Route Legs (subtle dashed trail) */}
                {floorLegs.completed.map((pts, i) => (
                  <polyline
                    key={`done-${i}`}
                    points={pts}
                    fill="none"
                    stroke="#2E8B87"
                    strokeWidth="2.5"
                    strokeDasharray="4 4"
                    strokeOpacity="0.65"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}

                {/* Upcoming Corridor Route Legs (Google Maps cased path) */}
                {floorLegs.upcoming.map((pts, i) => (
                  <g key={`up-${i}`}>
                    <polyline
                      points={pts}
                      fill="none"
                      stroke="var(--gem-map-ground)"
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity="0.85"
                    />
                    <polyline
                      points={pts}
                      fill="none"
                      stroke="var(--gem-map-route)"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity="0.72"
                    />
                  </g>
                ))}

                {/* Active Navigation Leg — Bold Google Maps cased corridor + chevron + ETA pill */}
                {activeCorridor && (
                  <g pointerEvents="none">
                    <polyline
                      points={activeCorridor.polyStr}
                      fill="none"
                      stroke="var(--gem-map-ground)"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <polyline
                      points={activeCorridor.polyStr}
                      fill="none"
                      stroke="var(--gem-map-route)"
                      strokeWidth="4.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {/* Directional chevron along active leg */}
                    <g
                      transform={`translate(${activeCorridor.midX.toFixed(1)}, ${activeCorridor.midY.toFixed(1)}) rotate(${activeCorridor.arrowDeg.toFixed(1)})`}
                    >
                      <polygon
                        points="-4,-4 5,0 -4,4 -1.5,0"
                        fill="#C09A3E"
                        stroke="#16171B"
                        strokeWidth="0.7"
                      />
                    </g>
                    {/* Floating Google Maps-style walking ETA pill (positioned cleanly below pins) */}
                    <g
                      transform={`translate(${activeCorridor.midX.toFixed(1)}, ${(activeCorridor.midY + 14).toFixed(1)})`}
                    >
                      <rect
                        x="-28"
                        y="-8"
                        width="56"
                        height="16"
                        rx="8"
                        fill="#16171B"
                        stroke="#C09A3E"
                        strokeWidth="1"
                      />
                      <text
                        x="0"
                        y="3"
                        textAnchor="middle"
                        fontSize="7.5"
                        fontWeight="600"
                        fill="#F4EDDD"
                      >
                        {activeCorridor.pillText}
                      </text>
                    </g>
                  </g>
                )}

                {/* Numbered Route Stop Pins */}
                {stopsOnFloor.map((stop) => {
                  const geo = GALLERY_POLYGONS[stop.galleryId];
                  if (!geo) return null;
                  const isCurrent = currentStop?.id === stop.id;
                  const isVisited = checkedInArtifacts.includes(stop.artifactId);
                  const cx = geo.center[0] * VIEW_W;
                  const cy = geo.center[1] * VIEW_H - 18;
                  return (
                    <g
                      key={stop.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Stop ${stop.order}${isCurrent ? ' (current)' : ''}${isVisited ? ' (visited)' : ''}`}
                      onClick={() => onSelectArtifact(stop.artifactId)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectArtifact(stop.artifactId);
                        }
                      }}
                      className="cursor-pointer outline-none"
                    >
                      {isCurrent && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r="15"
                          fill="#C09A3E"
                          fillOpacity="0.24"
                          className="animate-pin-once"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r="10"
                        fill={isCurrent ? '#C09A3E' : isVisited ? '#2E8B87' : 'var(--gem-map-route)'}
                        stroke="var(--gem-map-ground)"
                        strokeWidth="1.8"
                      />
                      <text
                        x={cx}
                        y={cy + 3.5}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill={isCurrent ? '#16171B' : '#F4EDDD'}
                        pointerEvents="none"
                      >
                        {stop.order}
                      </text>
                    </g>
                  );
                })}

                {/* You-Are-Here marker with Google Maps directional heading cone + accuracy halo */}
                {youAreHerePoint && (
                  <g pointerEvents="none" aria-label="You are here">
                    {youHeadingDeg !== null && (
                      <g
                        transform={`translate(${(youAreHerePoint[0] * VIEW_W).toFixed(1)}, ${(youAreHerePoint[1] * VIEW_H).toFixed(1)}) rotate(${youHeadingDeg.toFixed(1)})`}
                      >
                        <path
                          d="M0,0 L26,-11 A28,28 0 0,1 26,11 Z"
                          fill="#2E8B87"
                          fillOpacity="0.26"
                        />
                      </g>
                    )}
                    <circle
                      cx={youAreHerePoint[0] * VIEW_W}
                      cy={youAreHerePoint[1] * VIEW_H}
                      r="12"
                      fill="#2E8B87"
                      fillOpacity="0.22"
                    />
                    <circle
                      cx={youAreHerePoint[0] * VIEW_W}
                      cy={youAreHerePoint[1] * VIEW_H}
                      r="5.5"
                      fill="#2E8B87"
                      stroke="#F4EDDD"
                      strokeWidth="2"
                    />
                  </g>
                )}

                {/* Facility Pins — ONLY revealed when selected via Help Dock */}
                {facilitiesOnFloor.map((fac) => {
                  const isUrgent = fac.type === 'clinic' || fac.type === 'exit';
                  return (
                    <g key={fac.id} pointerEvents="none">
                      <circle
                        cx={fac.point[0] * VIEW_W}
                        cy={fac.point[1] * VIEW_H}
                        r="6.5"
                        fill={isUrgent ? '#B4572A' : '#1C3C6E'}
                        stroke="#F4EDDD"
                        strokeWidth="1.5"
                      />
                    </g>
                  );
                })}

                {/* 360° Panorama Camera Markers — Manifest-driven, ABOVE fog, visible at every engagement level */}
                {panoramasOnFloor.map((pano) => {
                  if (!pano.pin) return null;
                  const cx = pano.pin[0] * VIEW_W;
                  const cy = pano.pin[1] * VIEW_H + 16;
                  return (
                    <g
                      key={pano.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Open 360 degree view: ${pano.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openPanorama(pano.id, pano.thumbPath);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openPanorama(pano.id, pano.thumbPath);
                        }
                      }}
                      className="cursor-pointer outline-none"
                    >
                      {/* Generous invisible hit area for reliable touch tapping */}
                      <circle cx={cx} cy={cy} r="16" fill="transparent" />
                      <rect
                        x={cx - 10}
                        y={cy - 9}
                        width="20"
                        height="18"
                        rx="5"
                        fill="#16171B"
                        stroke="#C09A3E"
                        strokeWidth="1.6"
                      />
                      {/* Clean thin-line camera glyph */}
                      <rect
                        x={cx - 5.5}
                        y={cy - 3.5}
                        width="11"
                        height="7.5"
                        rx="1.5"
                        fill="none"
                        stroke="#F4EDDD"
                        strokeWidth="1.2"
                        pointerEvents="none"
                      />
                      <circle
                        cx={cx}
                        cy={cy + 0.3}
                        r="2.1"
                        fill="none"
                        stroke="#C09A3E"
                        strokeWidth="1.2"
                        pointerEvents="none"
                      />
                      <path
                        d={`M${cx - 2.4} ${cy - 3.5} L${cx - 1.5} ${cy - 5.2} H${cx + 1.5} L${cx + 2.4} ${cy - 3.5}`}
                        fill="none"
                        stroke="#F4EDDD"
                        strokeWidth="1.1"
                        pointerEvents="none"
                      />
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* Map Zoom & Recenter Controls (Google Maps style) */}
            <div className="absolute right-3 bottom-3 flex flex-col gap-1.5">
              {currentStop && (
                <button
                  type="button"
                  aria-label="Recenter on active navigation stop"
                  onClick={() => {
                    const targetFloor = GALLERY_POLYGONS[currentStop.galleryId]?.floor ?? 0;
                    onFloorChange(targetFloor);
                    resetView(targetFloor);
                  }}
                  className="w-10 h-10 rounded-control bg-bg/95 border border-gold text-ink flex items-center justify-center shadow-soft cursor-pointer"
                >
                  <CrosshairSimple size={18} weight="regular" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => {
                  const next = Math.min(2.4, Number((zoom + 0.35).toFixed(2)));
                  setZoom(next);
                  persistViewport(floor, next, pan);
                }}
                className="w-10 h-10 rounded-control bg-bg/95 border border-hairline-strong text-ink flex items-center justify-center shadow-soft cursor-pointer"
              >
                <Plus size={18} weight="regular" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => {
                  const next = Math.max(0.85, Number((zoom - 0.35).toFixed(2)));
                  setZoom(next);
                  persistViewport(floor, next, pan);
                }}
                className="w-10 h-10 rounded-control bg-bg/95 border border-hairline-strong text-ink flex items-center justify-center shadow-soft cursor-pointer"
              >
                <Minus size={18} weight="regular" aria-hidden="true" />
              </button>
              {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
                <button
                  type="button"
                  aria-label="Reset map view"
                  onClick={() => resetView(floor)}
                  className="w-10 h-10 rounded-control bg-bg/95 border border-hairline-strong text-ink flex items-center justify-center shadow-soft cursor-pointer"
                >
                  <ArrowsOutSimple size={16} weight="regular" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Quiet Map Legend */}
          <div className="px-gutter py-2 bg-surface/60 border-t border-hairline flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-gold" aria-hidden="true" />
              Current stop
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-faience" aria-hidden="true" />
              You are here
            </span>
            {engagementConfig.showFog && (
              <span className="inline-flex items-center gap-1.5">
                <Question size={13} weight="bold" className="text-gold-ink" aria-hidden="true" />
                Fogged alcove
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Camera size={13} weight="regular" className="text-gold-ink" aria-hidden="true" />
              360° view
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check size={13} weight="bold" className="text-secondary" aria-hidden="true" />
              {checkedInArtifacts.length} visited
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
