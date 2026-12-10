'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowsOutSimple,
  Camera,
  Check,
  CrosshairSimple,
  Fire,
  List,
  MapTrifold,
  Minus,
  Plus,
  Question,
  Wheelchair,
} from '@phosphor-icons/react';
import { useJourney } from '@/context/JourneyContext';
import {
  ERA_META,
  GALLERY_AMENITY_ICONS,
  GALLERY_CONNECTORS,
  GALLERY_INTERIORS,
  GALLERY_PERIMETER_LABELS,
  GALLERY_POLYGONS,
  getHeatmapTone,
  getZoneHeatLobes,
  getZoneOccupancy,
  MAP_VIEWBOX_H,
  MAP_VIEWBOX_W,
  OFFICIAL_GEM_ZONES,
  SIDE_AREAS,
  WING_META,
  type OfficialMapZone,
  type ThemeWingId,
} from '@/data/floorplan';
import { SEED_ARTIFACTS, SEED_FACILITIES, SEED_GALLERIES } from '@/data/seed';
import { loadMapViewportState, saveMapViewportState } from '@/lib/mapState';
import { buildCorridorWaypoints, getLegDirections } from '@/lib/navigation';
import { getValidPinnedPanoramas } from '@/lib/panoramas';
import type { FacilityType, Floor, Route } from '@/lib/types';

/**
 * Official Grand Egyptian Museum Interactive Floorplan (Section 9 + Brochure Layout)
 * - Uses the exact 12 Main Galleries (01–12), 4 Caves (Cave 1–4), 3 Diagonal Thematic Wings
 *   (Society, Kingship, Beliefs), Grand Hall Atrium, and Grand Staircase from commit 1ffaeba.
 * - Full Google Maps-style navigation overlays: cased corridor route legs, active directional
 *   chevron + floating ETA pill, You-Are-Here directional heading cone, Recenter, Pan & Zoom.
 * - Manifest-driven 360° camera markers above fog at every engagement level.
 * - Fog-of-War on the 4 official Caves in Playful mode.
 * - Help Dock facility pins + Zone Inspector + full accessible List view.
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
  const [wingFilter, setWingFilter] = useState<'all' | ThemeWingId>('all');
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  );

  // Hydrate saved zoom & pan after mount so closing /panorama/[id] returns to exact state
  useEffect(() => {
    const saved = loadMapViewportState();
    setZoom(saved.zoom);
    setPan(saved.pan);
  }, []);

  const allPinnedPanoramas = useMemo(() => getValidPinnedPanoramas(), []);

  function persistViewport(nextFloor: Floor, nextZoom: number, nextPan: { x: number; y: number }) {
    saveMapViewportState({ floor: nextFloor, zoom: nextZoom, pan: nextPan });
  }

  function openPanorama(panoId: string, thumbPath: string) {
    persistViewport(floor, zoom, pan);
    // Warm thumbnail only on tap (zero panorama bytes fetched before tap)
    if (typeof window !== 'undefined') {
      const img = new window.Image();
      img.src = thumbPath;
    }
    const qs = returnPath !== '/visit' ? `?from=${encodeURIComponent(returnPath)}` : '';
    router.push(`/panorama/${panoId}${qs}`);
  }

  const facilitiesVisible = useMemo(() => {
    if (!activeFacilityFilter || activeFacilityFilter.length === 0) return [];
    return SEED_FACILITIES.filter((f) => activeFacilityFilter.includes(f.type));
  }, [activeFacilityFilter]);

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

  const youAreHerePoint = useMemo<[number, number]>(() => {
    if (activeLeg) return activeLeg.fromPoint;
    return [0.18, 0.85];
  }, [activeLeg]);

  // All continuous route legs across the official museum plan
  const routeLegs = useMemo(() => {
    const completed: string[] = [];
    const upcoming: string[] = [];
    if (!route) return { completed, upcoming };
    for (let i = 0; i < route.stops.length - 1; i++) {
      const a = route.stops[i]!;
      const b = route.stops[i + 1]!;
      const ca = GALLERY_POLYGONS[a.galleryId]?.center;
      const cb = GALLERY_POLYGONS[b.galleryId]?.center;
      if (!ca || !cb) continue;
      const pts = buildCorridorWaypoints(ca, cb)
        .map(
          ([x, y]) =>
            `${(x * MAP_VIEWBOX_W).toFixed(1)},${(y * MAP_VIEWBOX_H).toFixed(1)}`,
        )
        .join(' ');
      if (
        checkedInArtifacts.includes(a.artifactId) &&
        checkedInArtifacts.includes(b.artifactId)
      ) {
        completed.push(pts);
      } else {
        upcoming.push(pts);
      }
    }
    return { completed, upcoming };
  }, [route, checkedInArtifacts]);

  // Active next-leg corridor + directional chevron + floating ETA pill
  const activeCorridor = useMemo(() => {
    if (!activeLeg || activeLeg.corridorPath.length < 2) return null;
    const pts = activeLeg.corridorPath.map(
      ([x, y]) => [x * MAP_VIEWBOX_W, y * MAP_VIEWBOX_H] as [number, number],
    );
    const polyStr = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const pLast = pts[pts.length - 1]!;
    const pPrev = pts[pts.length - 2]!;
    const midX = (pPrev[0] + pLast[0]) / 2;
    const midY = (pPrev[1] + pLast[1]) / 2;
    const arrowDeg =
      (Math.atan2(pLast[1] - pPrev[1], pLast[0] - pPrev[0]) * 180) / Math.PI;
    return {
      polyStr,
      midX,
      midY,
      arrowDeg,
      pillText: `${activeLeg.walkMinutes}m · ${activeLeg.totalMetres}m`,
    };
  }, [activeLeg]);

  const youHeadingDeg = useMemo<number | null>(() => {
    if (!activeLeg) return null;
    return (
      (Math.atan2(
        (activeLeg.toPoint[1] - youAreHerePoint[1]) * MAP_VIEWBOX_H,
        (activeLeg.toPoint[0] - youAreHerePoint[0]) * MAP_VIEWBOX_W,
      ) *
        180) /
      Math.PI
    );
  }, [activeLeg, youAreHerePoint]);

  const selectedZone: OfficialMapZone | null = useMemo(
    () => OFFICIAL_GEM_ZONES.find((z) => z.id === selectedZoneId) ?? null,
    [selectedZoneId],
  );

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
      x: Math.max(-180, Math.min(180, dragRef.current.origX + dx)),
      y: Math.max(-140, Math.min(140, dragRef.current.origY + dy)),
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
    setWingFilter('all');
    persistViewport(targetFloor, 1, resetPan);
  }

  function focusWing(next: 'all' | ThemeWingId) {
    setWingFilter(next);
    if (next === 'all') {
      resetView(floor);
      return;
    }
    const targetPan =
      next === 'society'
        ? { x: 65, y: 10 }
        : next === 'kingship'
          ? { x: 0, y: 10 }
          : next === 'beliefs'
            ? { x: -75, y: 10 }
            : { x: 95, y: -45 };
    setZoom(1.25);
    setPan(targetPan);
    persistViewport(floor, 1.25, targetPan);
  }

  function handleZoneTap(zone: OfficialMapZone) {
    if (zone.kind === 'cave' && onSelectSideArea) {
      onSelectSideArea(zone.id);
      setSelectedZoneId(zone.id);
      return;
    }
    setSelectedZoneId((cur) => (cur === zone.id ? null : zone.id));
  }

  return (
    <div className="space-y-3">
      {/* Top toolbar: Official Thematic Wing Focus + Accessible Map/List toggle */}
      <div className="flex items-center justify-between gap-2 px-gutter">
        <div
          className="inline-flex rounded-control bg-surface border border-hairline p-1 gap-0.5 overflow-x-auto"
          role="tablist"
          aria-label="Museum wings"
        >
          {(
            [
              ['all', 'Full Plan'],
              ['society', 'Society'],
              ['kingship', 'Kingship'],
              ['beliefs', 'Beliefs'],
            ] as Array<['all' | ThemeWingId, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={wingFilter === id}
              onClick={() => focusWing(id)}
              className={`min-h-[38px] px-2.5 rounded-control text-label font-medium whitespace-nowrap transition-colors duration-quiet cursor-pointer ${
                wingFilter === id
                  ? 'bg-accent text-accent-ink'
                  : 'text-ink hover:bg-surface-alt'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setViewMode((m) => (m === 'map' ? 'list' : 'map'))}
          aria-pressed={viewMode === 'list'}
          className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline-strong text-label font-medium text-ink inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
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
          <div className="space-y-2">
            <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
              Your route stops in order
            </h2>
            {!route || route.stops.length === 0 ? (
              <p className="text-label text-ink-muted rounded-card bg-surface border border-hairline p-4">
                No scheduled route stops yet.
              </p>
            ) : (
              <ol className="space-y-2">
                {route.stops.map((stop) => {
                  const art = SEED_ARTIFACTS.find((a) => a.id === stop.artifactId);
                  const gal = SEED_GALLERIES.find((g) => g.id === stop.galleryId);
                  const done = checkedInArtifacts.includes(stop.artifactId);
                  return (
                    <li key={stop.id}>
                      <Link
                        href={`/visit/stop/${stop.artifactId}`}
                        className="flex items-center justify-between gap-3 rounded-card bg-surface border border-hairline p-4"
                      >
                        <div className="space-y-0.5 min-w-0">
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
                ? 'Four Caves to uncover'
                : 'The Four Official Caves'}
            </h2>
            <ul className="space-y-2">
              {SIDE_AREAS.map((area) => {
                const cleared = clearedSideAreas.includes(area.id);
                return (
                  <li key={area.id}>
                    <button
                      type="button"
                      onClick={() => onSelectSideArea?.(area.id)}
                      className="w-full text-left rounded-card bg-surface border border-hairline p-4 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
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

          {allPinnedPanoramas.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
                360° panoramic views across GEM
              </h2>
              <ul className="space-y-2">
                {allPinnedPanoramas.map((pano) => (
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
                            Interactive 360° Street View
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
              Museum facilities
            </h2>
            <ul className="divide-y divide-hairline rounded-card bg-surface border border-hairline px-4">
              {SEED_FACILITIES.slice(0, 10).map((fac) => (
                <li key={fac.id} className="py-3 flex items-center justify-between gap-2">
                  <span className="text-body text-ink">{fac.label}</span>
                  <span className="text-label text-ink-muted shrink-0">
                    {fac.accessible ? 'Step-free' : 'Standard'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        /* 12-Gallery Architectural Layout SVG with Crowd Heatmap Underneath */
        <div className="space-y-3">
          {/* Heatmap toggle switch + Crowd legend strip */}
          <div className="px-gutter flex flex-wrap items-center justify-between gap-2 text-label text-ink-muted">
            <button
              type="button"
              role="switch"
              aria-checked={showHeatmap}
              onClick={() => setShowHeatmap((v) => !v)}
              className={`min-h-[38px] inline-flex items-center gap-2 px-3 py-1.5 rounded-control border text-label font-semibold cursor-pointer transition-colors duration-quiet ${
                showHeatmap
                  ? 'bg-accent text-accent-ink border-accent'
                  : 'bg-surface text-ink border-hairline-strong'
              }`}
            >
              <Fire size={15} weight={showHeatmap ? 'fill' : 'regular'} aria-hidden="true" />
              <span>Heatmap</span>
              <span
                aria-hidden="true"
                className={`w-7 h-4 rounded-full p-0.5 flex items-center transition-colors duration-quiet ${
                  showHeatmap ? 'bg-bg/30 justify-end' : 'bg-surface-alt justify-start'
                }`}
              >
                <span
                  className={`w-3 h-3 rounded-full block ${
                    showHeatmap ? 'bg-accent-ink' : 'bg-ink-muted'
                  }`}
                />
              </span>
            </button>

            {showHeatmap && (
              <div className="inline-flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E]" aria-hidden="true" />
                  <span>Quiet</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                  <span>Moderate</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" aria-hidden="true" />
                  <span>Busy</span>
                </span>
              </div>
            )}
          </div>

          <div className="relative border-y border-hairline bg-[var(--gem-map-ground)] overflow-hidden">
            <div
              className="w-full h-[470px] sm:h-[520px] touch-none select-none cursor-grab active:cursor-grabbing relative"
              style={{ overscrollBehavior: 'contain' }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
            >
              <svg
                viewBox="-8 84 576 510"
                className="w-full h-full block"
                role="img"
                aria-label="Grand Egyptian Museum 12-gallery architectural floorplan with crowd heatmap"
              >
                <defs>
                  <filter
                    id="gem-fp-heatmap-blur"
                    x="-35%"
                    y="-35%"
                    width="170%"
                    height="170%"
                  >
                    <feGaussianBlur stdDeviation="15" />
                  </filter>

                  <radialGradient id="gem-fp-heat-quiet" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#22C55E" stopOpacity="0.88" />
                    <stop offset="52%" stopColor="#10B981" stopOpacity="0.54" />
                    <stop offset="100%" stopColor="#14B8A6" stopOpacity="0" />
                  </radialGradient>

                  <radialGradient id="gem-fp-heat-moderate" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.92" />
                    <stop offset="52%" stopColor="#FB923C" stopOpacity="0.58" />
                    <stop offset="100%" stopColor="#FBBF24" stopOpacity="0" />
                  </radialGradient>

                  <radialGradient id="gem-fp-heat-busy" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#EF4444" stopOpacity="0.94" />
                    <stop offset="52%" stopColor="#EA580C" stopOpacity="0.64" />
                    <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
                  </radialGradient>

                  <clipPath id="gem-fp-heat-clip">
                    {OFFICIAL_GEM_ZONES.filter((z) => z.kind !== 'cave').map((z) => (
                      <polygon key={`fp-clip-${z.id}`} points={z.svgPoints} />
                    ))}
                    {GALLERY_CONNECTORS.filter((c) => c.kind !== 'service').map((c) => (
                      <polygon key={`fp-clip-${c.id}`} points={c.svgPoints} />
                    ))}
                  </clipPath>
                </defs>

                <g
                  transform={`translate(${MAP_VIEWBOX_W / 2 + pan.x}, ${MAP_VIEWBOX_H / 2 + pan.y}) scale(${zoom}) translate(${-MAP_VIEWBOX_W / 2}, ${-MAP_VIEWBOX_H / 2})`}
                >
                  {/* Base architectural gallery slabs */}
                  <g pointerEvents="none">
                    {GALLERY_CONNECTORS.map((conn) => (
                      <polygon
                        key={`fp-base-${conn.id}`}
                        points={conn.svgPoints}
                        fill="var(--gem-map-gallery)"
                        fillOpacity={conn.kind === 'service' ? 0.35 : 0.52}
                      />
                    ))}
                    {OFFICIAL_GEM_ZONES.filter((z) => z.kind !== 'cave').map((zone) => (
                      <polygon
                        key={`fp-base-${zone.id}`}
                        points={zone.svgPoints}
                        fill="var(--gem-map-gallery)"
                        fillOpacity={0.55}
                      />
                    ))}
                  </g>

                  {/* Thermal Crowd Heatmap rendered UNDERNEATH the architectural floorplan */}
                  {showHeatmap && (
                    <g clipPath="url(#gem-fp-heat-clip)" pointerEvents="none">
                      {OFFICIAL_GEM_ZONES.filter((z) => z.kind !== 'cave').map((zone) => {
                        const occ = getZoneOccupancy(zone, crowd);
                        const tone = getHeatmapTone(occ);
                        return (
                          <polygon
                            key={`fp-wash-${zone.id}`}
                            points={zone.svgPoints}
                            fill={tone.core}
                            fillOpacity={
                              tone.band === 'busy' ? 0.48 : tone.band === 'moderate' ? 0.42 : 0.34
                            }
                          />
                        );
                      })}
                      <g filter="url(#gem-fp-heatmap-blur)">
                        {OFFICIAL_GEM_ZONES.filter((z) => z.kind !== 'cave').map((zone) => {
                          const occ = getZoneOccupancy(zone, crowd);
                          const tone = getHeatmapTone(occ);
                          return getZoneHeatLobes(zone.id).map((lobe, idx) => (
                            <circle
                              key={`fp-heat-${zone.id}-${idx}`}
                              cx={lobe.cx}
                              cy={lobe.cy}
                              r={lobe.r}
                              fill={`url(#gem-fp-heat-${tone.band})`}
                            />
                          ));
                        })}
                      </g>
                    </g>
                  )}

                  {/* Connecting bridges, service corridors & amenity icons */}
                  <g pointerEvents="none">
                    {GALLERY_CONNECTORS.map((conn) => (
                      <g key={`fp-conn-${conn.id}`}>
                        <polygon
                          points={conn.svgPoints}
                          fill="var(--gem-bg)"
                          fillOpacity={conn.kind === 'service' ? 0.22 : 0.08}
                          stroke="var(--gem-map-stroke)"
                          strokeOpacity={conn.kind === 'service' ? 0.45 : 0.65}
                          strokeWidth={conn.kind === 'service' ? 0.9 : 1.15}
                          strokeLinejoin="round"
                        />
                        {conn.label && conn.labelPos && (
                          <text
                            x={conn.labelPos[0]}
                            y={conn.labelPos[1]}
                            textAnchor="middle"
                            fontSize="10"
                            fontWeight="700"
                            fill="var(--gem-text)"
                            stroke="var(--gem-bg)"
                            strokeWidth="2.5"
                            strokeOpacity="0.72"
                            paintOrder="stroke"
                          >
                            {conn.label}
                          </text>
                        )}
                      </g>
                    ))}
                    {GALLERY_AMENITY_ICONS.map((am) => (
                      <g
                        key={`fp-${am.id}`}
                        transform={`translate(${am.x.toFixed(1)}, ${am.y.toFixed(1)})`}
                        opacity={0.72}
                      >
                        <circle
                          r={7}
                          fill="var(--gem-bg)"
                          fillOpacity={0.68}
                          stroke="var(--gem-map-stroke)"
                          strokeWidth="0.7"
                          strokeOpacity={0.5}
                        />
                        <text
                          x={0}
                          y={2.8}
                          textAnchor="middle"
                          fontSize="6.5"
                          fontWeight="700"
                          fill="var(--gem-text)"
                        >
                          {am.kind === 'wc' ? 'WC' : '♿'}
                        </text>
                      </g>
                    ))}
                  </g>

                  {/* Render 12 Main Galleries + Approach Zones ON TOP of heatmap */}
                  {OFFICIAL_GEM_ZONES.filter((z) => z.kind !== 'cave').map((zone) => {
                    const occ = getZoneOccupancy(zone, crowd);
                    const tone = getHeatmapTone(occ);
                    const isSelected = selectedZoneId === zone.id;
                    const isGallery = zone.kind === 'gallery';
                    const interiors = GALLERY_INTERIORS[zone.id] ?? [];
                    const dimmedByWing =
                      wingFilter !== 'all' &&
                      zone.wing !== wingFilter &&
                      zone.wing !== 'approach';

                    return (
                      <g
                        key={zone.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`${zone.name}, ${tone.label} crowd`}
                        onClick={() => handleZoneTap(zone)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleZoneTap(zone);
                          }
                        }}
                        className="cursor-pointer outline-none"
                        opacity={dimmedByWing ? 0.3 : 1}
                      >
                        <polygon
                          points={zone.svgPoints}
                          fill="var(--gem-bg)"
                          fillOpacity={showHeatmap ? (isSelected ? 0.16 : 0.08) : 0.72}
                          stroke={isSelected ? 'var(--gem-gold)' : 'var(--gem-map-stroke)'}
                          strokeOpacity={isSelected ? 1 : 0.82}
                          strokeWidth={isSelected ? 2.6 : 1.35}
                          strokeLinejoin="round"
                        />

                        {interiors.length > 0 && (
                          <g
                            pointerEvents="none"
                            stroke="var(--gem-map-stroke)"
                            strokeOpacity={0.44}
                            strokeWidth="0.85"
                            fill="var(--gem-bg)"
                            fillOpacity={0.14}
                          >
                            {interiors.map((feat, idx) =>
                              feat.kind === 'poly' && feat.points ? (
                                <polygon
                                  key={`fp-int-${idx}`}
                                  points={feat.points}
                                  strokeLinejoin="round"
                                />
                              ) : feat.kind === 'line' ? (
                                <line
                                  key={`fp-int-${idx}`}
                                  x1={feat.x1}
                                  y1={feat.y1}
                                  x2={feat.x2}
                                  y2={feat.y2}
                                />
                              ) : (
                                <circle
                                  key={`fp-int-${idx}`}
                                  cx={feat.cx}
                                  cy={feat.cy}
                                  r={feat.r ?? 3}
                                />
                              ),
                            )}
                          </g>
                        )}

                        {isSelected && (
                          <ellipse
                            cx={zone.labelX}
                            cy={zone.labelY}
                            rx={34}
                            ry={26}
                            fill="none"
                            stroke="var(--gem-gold)"
                            strokeWidth="2.4"
                            strokeOpacity="0.95"
                            pointerEvents="none"
                          />
                        )}

                        {isGallery ? (
                          <g pointerEvents="none">
                            <rect
                              x={zone.labelX - 16}
                              y={zone.labelY - 12}
                              width={32}
                              height={24}
                              rx={7}
                              fill="var(--gem-bg)"
                              fillOpacity={0.92}
                              stroke={isSelected ? 'var(--gem-gold)' : 'var(--gem-map-stroke)'}
                              strokeOpacity={isSelected ? 1 : 0.7}
                              strokeWidth={isSelected ? 1.8 : 1.15}
                            />
                            <text
                              x={zone.labelX}
                              y={zone.labelY + 5.5}
                              textAnchor="middle"
                              fontSize="15"
                              fontWeight="800"
                              fill="var(--gem-text)"
                              style={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {zone.code}
                            </text>
                          </g>
                        ) : (
                          <g pointerEvents="none">
                            <rect
                              x={zone.labelX - Math.max(22, zone.code.length * 3.6 + 6)}
                              y={zone.labelY - 8.5}
                              width={Math.max(44, zone.code.length * 7.2 + 12)}
                              height={17}
                              rx={5}
                              fill="var(--gem-bg)"
                              fillOpacity={0.9}
                              stroke="var(--gem-map-stroke)"
                              strokeOpacity={0.55}
                              strokeWidth="0.9"
                            />
                            <text
                              x={zone.labelX}
                              y={zone.labelY + 3.2}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill="var(--gem-text)"
                            >
                              {zone.code}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* Perimeter labels */}
                  <g pointerEvents="none">
                    {GALLERY_PERIMETER_LABELS.map((lbl) => (
                      <text
                        key={`fp-${lbl.id}`}
                        x={lbl.x}
                        y={lbl.y}
                        textAnchor={lbl.anchor}
                        fontSize="11"
                        fill="var(--gem-text-muted)"
                        stroke="var(--gem-map-ground)"
                        strokeWidth="3"
                        strokeOpacity="0.85"
                        paintOrder="stroke"
                      >
                        {lbl.lines.map((line, i) => (
                          <tspan
                            key={line}
                            x={lbl.x}
                            dy={i === 0 ? 0 : 13.5}
                            fontWeight={lbl.emphasizeFirst && i === 0 ? '700' : '500'}
                            fill={
                              lbl.emphasizeFirst && i === 0
                                ? 'var(--gem-text)'
                                : 'var(--gem-text-muted)'
                            }
                          >
                            {line}
                          </tspan>
                        ))}
                      </text>
                    ))}
                  </g>

                  {/* 4 Numbered Diamond Caves */}
                  {OFFICIAL_GEM_ZONES.filter((z) => z.kind === 'cave').map((zone) => {
                    const isFogged =
                      engagementConfig.showFog && !clearedSideAreas.includes(zone.id);
                    const isSelected = selectedZoneId === zone.id;
                    return (
                      <g
                        key={zone.id}
                        role="button"
                        tabIndex={0}
                        aria-label={isFogged ? `Fogged cave ${zone.code}` : zone.name}
                        onClick={() => handleZoneTap(zone)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleZoneTap(zone);
                          }
                        }}
                        className="cursor-pointer outline-none"
                      >
                        <polygon
                          points={zone.svgPoints}
                          fill={isFogged ? '#16171B' : '#2E8B87'}
                          stroke={isSelected || isFogged ? '#C09A3E' : '#FFFFFF'}
                          strokeWidth={isSelected ? 2.4 : 1.5}
                        />
                        <text
                          x={zone.labelX}
                          y={zone.labelY + 3.2}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="800"
                          fill="#FFFFFF"
                          pointerEvents="none"
                        >
                          {isFogged ? '?' : zone.code}
                        </text>
                      </g>
                    );
                  })}

                  {/* Completed Route Legs (dashed teal) */}
                  {routeLegs.completed.map((pts, i) => (
                    <polyline
                      key={`done-${i}`}
                      points={pts}
                      fill="none"
                      stroke="#2E8B87"
                      strokeWidth="3"
                      strokeDasharray="5 5"
                      strokeOpacity="0.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pointerEvents="none"
                    />
                  ))}

                  {/* Upcoming Route Legs (Google Maps cased corridor stroke) */}
                  {routeLegs.upcoming.map((pts, i) => (
                    <g key={`up-${i}`} pointerEvents="none">
                      <polyline
                        points={pts}
                        fill="none"
                        stroke="#F4EDDD"
                        strokeWidth="6.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeOpacity="0.92"
                      />
                      <polyline
                        points={pts}
                        fill="none"
                        stroke="#1C3C6E"
                        strokeWidth="3.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  ))}

                  {/* Active Navigation Leg — Bold Google Maps path + directional chevron + ETA pill */}
                  {activeCorridor && (
                    <g pointerEvents="none">
                      <polyline
                        points={activeCorridor.polyStr}
                        fill="none"
                        stroke="#F4EDDD"
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <polyline
                        points={activeCorridor.polyStr}
                        fill="none"
                        stroke="#1C3C6E"
                        strokeWidth="4.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <g
                        transform={`translate(${activeCorridor.midX.toFixed(1)}, ${activeCorridor.midY.toFixed(1)}) rotate(${activeCorridor.arrowDeg.toFixed(1)})`}
                      >
                        <polygon
                          points="-5,-5 6,0 -5,5 -2,0"
                          fill="#C09A3E"
                          stroke="#16171B"
                          strokeWidth="0.9"
                        />
                      </g>
                      <g
                        transform={`translate(${activeCorridor.midX.toFixed(1)}, ${(activeCorridor.midY + 18).toFixed(1)})`}
                      >
                        <rect
                          x="-36"
                          y="-10"
                          width="72"
                          height="20"
                          rx="10"
                          fill="#16171B"
                          stroke="#C09A3E"
                          strokeWidth="1.2"
                        />
                        <text
                          x="0"
                          y="3.5"
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight="700"
                          fill="#F4EDDD"
                        >
                          {activeCorridor.pillText}
                        </text>
                      </g>
                    </g>
                  )}

                  {/* Numbered Route Stop Pins */}
                  {route?.stops.map((stop) => {
                    const geo = GALLERY_POLYGONS[stop.galleryId];
                    if (!geo) return null;
                    const isCurrent = currentStop?.id === stop.id;
                    const isVisited = checkedInArtifacts.includes(stop.artifactId);
                    const cx = geo.center[0] * MAP_VIEWBOX_W;
                    const cy = geo.center[1] * MAP_VIEWBOX_H - 22;
                    return (
                      <g
                        key={stop.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Stop ${stop.order}${isCurrent ? ' (current)' : ''}${isVisited ? ' (visited)' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectArtifact(stop.artifactId);
                        }}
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
                            r="18"
                            fill="#C09A3E"
                            fillOpacity="0.28"
                            className="animate-pin-once"
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r="12"
                          fill={
                            isCurrent
                              ? '#C09A3E'
                              : isVisited
                                ? '#2E8B87'
                                : '#1C3C6E'
                          }
                          stroke="#F4EDDD"
                          strokeWidth="2"
                        />
                        <text
                          x={cx}
                          y={cy + 4}
                          textAnchor="middle"
                          fontSize="11.5"
                          fontWeight="700"
                          fill={isCurrent ? '#16171B' : '#F4EDDD'}
                          pointerEvents="none"
                        >
                          {stop.order}
                        </text>
                      </g>
                    );
                  })}

                  {/* You-Are-Here Blue/Teal Dot + Google Maps Directional Heading Cone */}
                  <g pointerEvents="none" aria-label="You are here">
                    {youHeadingDeg !== null && (
                      <g
                        transform={`translate(${(youAreHerePoint[0] * MAP_VIEWBOX_W).toFixed(1)}, ${(youAreHerePoint[1] * MAP_VIEWBOX_H).toFixed(1)}) rotate(${youHeadingDeg.toFixed(1)})`}
                      >
                        <path
                          d="M0,0 L34,-14 A36,36 0 0,1 34,14 Z"
                          fill="#2E8B87"
                          fillOpacity="0.32"
                        />
                      </g>
                    )}
                    <circle
                      cx={youAreHerePoint[0] * MAP_VIEWBOX_W}
                      cy={youAreHerePoint[1] * MAP_VIEWBOX_H}
                      r="14"
                      fill="#2E8B87"
                      fillOpacity="0.25"
                    />
                    <circle
                      cx={youAreHerePoint[0] * MAP_VIEWBOX_W}
                      cy={youAreHerePoint[1] * MAP_VIEWBOX_H}
                      r="7"
                      fill="#2E8B87"
                      stroke="#F4EDDD"
                      strokeWidth="2.4"
                    />
                  </g>

                  {/* Facility Pins — ONLY revealed when selected via Help Dock */}
                  {facilitiesVisible.map((fac) => {
                    const isUrgent = fac.type === 'clinic' || fac.type === 'exit';
                    return (
                      <g key={fac.id} pointerEvents="none">
                        <circle
                          cx={fac.point[0] * MAP_VIEWBOX_W}
                          cy={fac.point[1] * MAP_VIEWBOX_H}
                          r="8"
                          fill={isUrgent ? '#B4572A' : '#1C3C6E'}
                          stroke="#F4EDDD"
                          strokeWidth="1.8"
                        />
                      </g>
                    );
                  })}

                  {/* 360° Panorama Camera Markers — Manifest-driven, ABOVE fog, all engagement levels */}
                  {allPinnedPanoramas.map((pano) => {
                    if (!pano.pin) return null;
                    const cx = pano.pin[0] * MAP_VIEWBOX_W + 16;
                    const cy = pano.pin[1] * MAP_VIEWBOX_H + 14;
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
                        <circle cx={cx} cy={cy} r="20" fill="transparent" />
                        <rect
                          x={cx - 12}
                          y={cy - 11}
                          width="24"
                          height="22"
                          rx="6"
                          fill="#16171B"
                          stroke="#C09A3E"
                          strokeWidth="1.8"
                        />
                        <rect
                          x={cx - 6.5}
                          y={cy - 4}
                          width="13"
                          height="9"
                          rx="1.8"
                          fill="none"
                          stroke="#F4EDDD"
                          strokeWidth="1.4"
                          pointerEvents="none"
                        />
                        <circle
                          cx={cx}
                          cy={cy + 0.5}
                          r="2.5"
                          fill="none"
                          stroke="#C09A3E"
                          strokeWidth="1.4"
                          pointerEvents="none"
                        />
                        <path
                          d={`M${cx - 3} ${cy - 4} L${cx - 1.8} ${cy - 6} H${cx + 1.8} L${cx + 3} ${cy - 4}`}
                          fill="none"
                          stroke="#F4EDDD"
                          strokeWidth="1.3"
                          pointerEvents="none"
                        />
                      </g>
                    );
                  })}
                </g>
              </svg>

              {/* Map Recenter & Zoom Controls (Google Maps style) */}
              <div className="absolute right-3 bottom-3 flex flex-col gap-1.5">
                {currentStop && (
                  <button
                    type="button"
                    aria-label="Recenter on active navigation stop"
                    onClick={() => {
                      const targetFloor =
                        GALLERY_POLYGONS[currentStop.galleryId]?.floor ?? 0;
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
            <div className="px-gutter py-2 bg-surface/60 border-t border-hairline flex flex-wrap items-center gap-x-4 gap-y-1 text-label text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-gold" aria-hidden="true" />
                Next stop
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-faience" aria-hidden="true" />
                You are here
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Camera size={13} weight="regular" className="text-gold-ink" aria-hidden="true" />
                360° view
              </span>
              {engagementConfig.showFog && (
                <span className="inline-flex items-center gap-1.5">
                  <Question size={13} weight="bold" className="text-gold-ink" aria-hidden="true" />
                  Cave fog
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Check size={13} weight="bold" className="text-secondary" aria-hidden="true" />
                {checkedInArtifacts.length} visited
              </span>
            </div>
          </div>

          {/* Interactive Official Gallery / Cave Inspector when user taps any zone */}
          {selectedZone && selectedZone.kind !== 'cave' && (
            <div className="px-gutter">
              <div className="rounded-card bg-surface border border-gold p-4 space-y-2.5 animate-sheet-in">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="text-micro text-gold-ink">
                      {WING_META[selectedZone.wing]} Wing · {ERA_META[selectedZone.era].years}
                    </p>
                    <h3 className="font-display text-subhead text-ink">
                      {selectedZone.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedZoneId(null)}
                    className="min-h-[40px] px-2 text-label text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <p className="text-label text-ink-muted">{selectedZone.focus}</p>
                <p className="text-label text-ink">
                  <strong>Highlights:</strong> {selectedZone.highlights}
                </p>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="inline-flex items-center gap-1.5 text-label text-ink-muted">
                    {selectedZone.hasAccessibleWc && (
                      <>
                        <Wheelchair size={14} weight="regular" aria-hidden="true" />
                        <span>Step-free & WC nearby</span>
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectArtifact(selectedZone.artifactId)}
                    className="min-h-[44px] px-3.5 rounded-control bg-accent text-accent-ink text-label font-medium cursor-pointer"
                  >
                    Open gallery stop
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
