'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowsHorizontal, Compass } from '@phosphor-icons/react';
import { BackBar, LinkButton, SectionHeading } from '@/components/ui/Primitives';
import { PANORAMA_STOPS } from '@/data/seed';

/**
 * 3D Street-View Style Panorama (/map/site/3d) — Section 2 & 5.1 #4.
 * Dynamically loads three.js ONLY on this route (zero impact on main bundle).
 * Falls back cleanly to three large editorial stills with the same captions if WebGL fails.
 */
export default function Site3DPage() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [fallbackStills, setFallbackStills] = useState(false);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const activeStop = PANORAMA_STOPS[activeIndex]!;

  useEffect(() => {
    if (fallbackStills) return;
    let disposed = false;
    let rafId = 0;
    let cleanupFns: Array<() => void> = [];

    async function bootPanorama() {
      const container = mountRef.current;
      if (!container) return;

      try {
        const THREE = await import('three');
        if (disposed) return;

        const width = container.clientWidth || 350;
        const height = container.clientHeight || 260;

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(72, width / height, 0.1, 1000);
        camera.position.set(0, 0, 0.1);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height);
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        const geometry = new THREE.SphereGeometry(40, 48, 32);
        geometry.scale(-1, 1, 1);

        const loader = new THREE.TextureLoader();
        const texture = loader.load(activeStop.imageUrl);
        texture.colorSpace = THREE.SRGBColorSpace;

        const material = new THREE.MeshBasicMaterial({ map: texture });
        const sphere = new THREE.Mesh(geometry, material);
        scene.add(sphere);

        let lon = 0;
        let lat = 0;
        let dragging = false;
        let lastX = 0;
        let lastY = 0;

        const onDown = (e: PointerEvent) => {
          dragging = true;
          lastX = e.clientX;
          lastY = e.clientY;
        };
        const onMove = (e: PointerEvent) => {
          if (!dragging) return;
          lon += (lastX - e.clientX) * 0.18;
          lat = Math.max(-35, Math.min(35, lat + (e.clientY - lastY) * 0.14));
          lastX = e.clientX;
          lastY = e.clientY;
        };
        const onUp = () => {
          dragging = false;
        };

        renderer.domElement.addEventListener('pointerdown', onDown);
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);

        const renderLoop = () => {
          if (disposed) return;
          const phi = THREE.MathUtils.degToRad(90 - lat);
          const theta = THREE.MathUtils.degToRad(lon);
          camera.lookAt(
            Math.sin(phi) * Math.cos(theta),
            Math.cos(phi),
            Math.sin(phi) * Math.sin(theta),
          );
          renderer.render(scene, camera);
          rafId = requestAnimationFrame(renderLoop);
        };
        renderLoop();

        cleanupFns = [
          () => renderer.domElement.removeEventListener('pointerdown', onDown),
          () => window.removeEventListener('pointermove', onMove),
          () => window.removeEventListener('pointerup', onUp),
          () => geometry.dispose(),
          () => material.dispose(),
          () => texture.dispose(),
          () => renderer.dispose(),
        ];
      } catch {
        if (!disposed) setFallbackStills(true);
      }
    }

    bootPanorama();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      cleanupFns.forEach((fn) => fn());
    };
  }, [activeStop.imageUrl, fallbackStills]);

  return (
    <div className="flex-1 flex flex-col px-gutter py-5 gap-5 pb-10">
      <BackBar href="/map/site" label="Site map" />

      <SectionHeading
        eyebrow="360° preview"
        title="Walk the spaces before you arrive"
        as="h1"
      />

      {fallbackStills ? (
        <div className="space-y-4">
          {PANORAMA_STOPS.map((stop) => (
            <figure
              key={stop.id}
              className="rounded-card bg-surface border border-hairline overflow-hidden"
            >
              <div className="aspect-[16/10] w-full bg-surface-alt">
                <img
                  src={stop.imageUrl}
                  alt={stop.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <figcaption className="p-4 space-y-1">
                <p className="font-display text-subhead text-ink">{stop.title}</p>
                <p className="text-label text-ink-muted">{stop.caption}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-card overflow-hidden border border-hairline bg-granite relative">
            <div
              ref={mountRef}
              className="w-full h-[280px] touch-none cursor-grab active:cursor-grabbing"
              aria-label={`Interactive 360 degree view of ${activeStop.title}`}
            />
            <span className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-granite/80 text-bone text-[12px] inline-flex items-center gap-1.5 pointer-events-none">
              <ArrowsHorizontal size={14} weight="regular" aria-hidden="true" />
              <span>Drag to look around</span>
            </span>
          </div>

          <div className="space-y-1">
            <h2 className="font-display text-subhead text-ink">{activeStop.title}</h2>
            <p className="text-body text-ink-muted">{activeStop.caption}</p>
          </div>

          {/* 3 Thumbnail Hotspots */}
          <div className="grid grid-cols-3 gap-2">
            {PANORAMA_STOPS.map((stop, idx) => (
              <button
                key={stop.id}
                type="button"
                aria-pressed={activeIndex === idx}
                onClick={() => setActiveIndex(idx)}
                className={`rounded-control overflow-hidden border text-left cursor-pointer ${
                  activeIndex === idx ? 'border-gold' : 'border-hairline opacity-80'
                }`}
              >
                <div className="aspect-[16/10] w-full bg-surface-alt">
                  <img
                    src={stop.imageUrl}
                    alt={stop.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="p-2 text-[12px] font-medium text-ink bg-surface truncate">
                  {stop.title.split('&')[0]?.trim()}
                </p>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setFallbackStills(true)}
            className="min-h-[44px] text-label text-ink-muted underline underline-offset-4 cursor-pointer"
          >
            Prefer static still photographs? Switch to stills
          </button>
        </div>
      )}

      <div className="pt-2">
        <LinkButton href="/onboarding/theme" variant="primary" fullWidth>
          <Compass size={18} weight="regular" aria-hidden="true" />
          <span>Do the 20-second setup now</span>
        </LinkButton>
      </div>
    </div>
  );
}
