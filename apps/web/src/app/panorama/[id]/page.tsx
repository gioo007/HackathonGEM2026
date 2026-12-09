'use client';

import React, { Suspense, use } from 'react';
import { useSearchParams } from 'next/navigation';
import { PanoramaViewer } from '@/components/PanoramaViewer';
import { getPanoramaById } from '@/lib/panoramas';

function PanoramaRouteContent({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const returnTo = searchParams.get('from') || '/visit';
  const panorama = getPanoramaById(id);

  return <PanoramaViewer panorama={panorama} returnTo={returnTo} />;
}

export default function PanoramaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 z-50 bg-granite text-bone flex items-center justify-center text-body">
          Opening 360° view...
        </div>
      }
    >
      <PanoramaRouteContent id={id} />
    </Suspense>
  );
}
