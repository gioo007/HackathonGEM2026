'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  CheckCircle,
  Crown,
  LockSimple,
  Sparkle,
  WarningCircle,
  WifiSlash,
  X,
} from '@phosphor-icons/react';
import { useTheme } from '@/context/JourneyContext';
import { getLevelMeta } from '@/lib/api';
import { STRINGS } from '@/lib/strings';
import type { Avatar, VisitorLevel } from '@/lib/types';

export function Button({
  variant = 'primary',
  fullWidth = false,
  className = '',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'tertiary';
  fullWidth?: boolean;
}) {
  const base =
    'inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-control text-body font-medium transition-opacity duration-quiet ease-out disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none';

  const variants = {
    primary: 'bg-accent text-accent-ink hover:opacity-95 active:opacity-90',
    secondary:
      'bg-surface border border-hairline-strong text-ink hover:bg-surface-alt active:opacity-90',
    tertiary: 'bg-transparent text-ink underline-offset-4 hover:underline px-2 min-h-[44px]',
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function LinkButton({
  href,
  variant = 'primary',
  fullWidth = false,
  className = '',
  children,
}: {
  href: string;
  variant?: 'primary' | 'secondary' | 'tertiary';
  fullWidth?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const base =
    'inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-control text-body font-medium transition-opacity duration-quiet ease-out cursor-pointer select-none';

  const variants = {
    primary: 'bg-accent text-accent-ink hover:opacity-95 active:opacity-90',
    secondary:
      'bg-surface border border-hairline-strong text-ink hover:bg-surface-alt active:opacity-90',
    tertiary: 'bg-transparent text-ink underline-offset-4 hover:underline px-2 min-h-[44px]',
  };

  return (
    <Link
      href={href}
      className={`${base} ${variants[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {children}
    </Link>
  );
}

export function Chip({
  selected,
  onClick,
  children,
  className = '',
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full border text-label transition-opacity duration-quiet ease-out cursor-pointer ${
        selected
          ? 'bg-accent text-accent-ink border-accent'
          : 'bg-surface text-ink border-hairline-strong hover:opacity-90'
      } ${className}`}
    >
      {selected && <Check size={16} weight="bold" aria-hidden="true" />}
      <span>{children}</span>
    </button>
  );
}

/** Subtle architectural band motif — Papyrus title headers & Wrapped closing slide only */
export function HieroglyphBand({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 14"
      className={`w-full h-[14px] text-gold opacity-75 ${className}`}
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <line x1="0" y1="2" x2="320" y2="2" stroke="currentColor" strokeWidth="1" />
      <line x1="0" y1="12" x2="320" y2="12" stroke="currentColor" strokeWidth="1" />
      {Array.from({ length: 16 }).map((_, i) => {
        const x = 10 + i * 20;
        return i % 2 === 0 ? (
          <path
            key={i}
            d={`M${x} 4 L${x + 4} 7 L${x} 10 L${x - 4} 7 Z`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          />
        ) : (
          <circle
            key={i}
            cx={x}
            cy={7}
            r="2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          />
        );
      })}
    </svg>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  as = 'h2',
  className = '',
}: {
  eyebrow?: string;
  title: string;
  as?: 'h1' | 'h2';
  className?: string;
}) {
  const { themeConfig } = useTheme();
  const HeadingTag = as;
  const isScreenTitle = as === 'h1';

  return (
    <div className={`space-y-2 text-left ${className}`}>
      {eyebrow && (
        <p className="text-micro uppercase text-ink-muted">{eyebrow}</p>
      )}
      <HeadingTag
        className={`font-display text-ink ${
          isScreenTitle
            ? `text-display ${themeConfig.useHieroglyphBand ? 'pb-2' : 'pb-3 border-b border-gold/70'}`
            : 'text-title'
        }`}
      >
        {title}
      </HeadingTag>
      {isScreenTitle && themeConfig.useHieroglyphBand && <HieroglyphBand />}
    </div>
  );
}

export function MustSeeTag({ label = 'Must-see' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-label text-warn shrink-0">
      <LockSimple size={14} weight="bold" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function VerifiedTag({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-label text-secondary shrink-0">
      <CheckCircle size={14} weight="regular" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function BackBar({
  href,
  label = STRINGS.common.back,
  right,
}: {
  href: string;
  label?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 min-h-[48px]">
      <Link
        href={href}
        className="inline-flex items-center gap-2 min-h-[44px] pr-3 text-label text-ink hover:opacity-80"
      >
        <ArrowLeft size={18} weight="regular" aria-hidden="true" />
        <span>{label}</span>
      </Link>
      {right}
    </div>
  );
}

export function OfflineStrip({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <div
      role="status"
      className="flex items-center gap-2 px-gutter py-2 bg-surface-alt border-b border-hairline text-label text-ink"
    >
      <WifiSlash size={16} weight="regular" aria-hidden="true" className="shrink-0" />
      <span>{STRINGS.common.offlineStrip}</span>
    </div>
  );
}

export function ErrorBanner({
  message,
  onAction,
  actionLabel = STRINGS.common.retry,
}: {
  message: string | null;
  onAction: () => void;
  actionLabel?: string;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-card bg-surface border border-warn p-4 flex flex-col gap-3"
    >
      <div className="flex items-start gap-2 text-ink">
        <WarningCircle
          size={20}
          weight="regular"
          className="text-warn shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <p className="text-body max-w-[68ch]">{message}</p>
      </div>
      <div>
        <Button variant="secondary" onClick={onAction} className="min-h-[44px]">
          {actionLabel}
        </Button>
      </div>
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label={STRINGS.common.loading}>
      <div className="h-8 w-2/3 rounded-control gem-skeleton" />
      <div className="divide-y divide-hairline border-y border-hairline">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="py-4 space-y-2">
            <div className="h-5 w-1/2 rounded-control gem-skeleton" />
            <div className="h-4 w-5/6 rounded-control gem-skeleton" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  action,
}: {
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-card bg-surface border border-hairline p-4 space-y-4">
      <p className="text-body text-ink-muted max-w-[68ch]">{title}</p>
      {action}
    </div>
  );
}

export function AvatarEmblem({
  avatar,
  size = 44,
}: {
  avatar?: Avatar;
  size?: number;
}) {
  const colorMap: Record<string, string> = {
    lapis: '#1C3C6E',
    faience: '#2E8B87',
    gold: '#C09A3E',
    ochre: '#B4572A',
    granite: '#16171B',
    sand: '#9A835A',
  };
  const fill = colorMap[avatar?.colour ?? 'lapis'] ?? '#1C3C6E';
  const headdress = avatar?.headdress ?? 'nemes';
  const accessory = avatar?.accessory ?? 'ankh';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className="rounded-full border border-gold shrink-0"
      aria-label={`Museum avatar with ${headdress} headdress`}
    >
      <circle cx="24" cy="24" r="23" fill={fill} />
      {headdress === 'nemes' && (
        <path
          d="M14 22 C14 14 34 14 34 22 L37 35 L31 35 L29 28 L19 28 L17 35 L11 35 Z"
          fill="#F4EDDD"
          fillOpacity="0.9"
        />
      )}
      {headdress === 'crown' && (
        <path
          d="M19 20 L21 10 L24 14 L27 10 L29 20 Z M16 20 H32 V24 H16 Z"
          fill="#C09A3E"
        />
      )}
      {headdress === 'laurel' && (
        <path
          d="M15 24 C15 15 33 15 33 24"
          fill="none"
          stroke="#C09A3E"
          strokeWidth="2.5"
          strokeDasharray="3 2"
        />
      )}
      <circle cx="24" cy="24" r="6" fill="#F4EDDD" />
      <path d="M16 39 C17 33 31 33 32 39" fill="#F4EDDD" fillOpacity="0.88" />
      {accessory === 'ankh' && (
        <g stroke="#C09A3E" strokeWidth="1.6" fill="none">
          <circle cx="36" cy="14" r="2.2" />
          <line x1="36" y1="16.2" x2="36" y2="21" />
          <line x1="34" y1="18" x2="38" y2="18" />
        </g>
      )}
      {accessory === 'staff' && (
        <line x1="36" y1="12" x2="36" y2="24" stroke="#C09A3E" strokeWidth="1.8" />
      )}
      {accessory === 'fan' && (
        <path d="M33 16 Q36 11 39 16 Z" fill="#C09A3E" />
      )}
      {accessory === 'cat' && (
        <path d="M33 18 L34.5 14 L36 16 L37.5 14 L39 18 Z" fill="#C09A3E" />
      )}
    </svg>
  );
}

export function QrGraphic({ value, size = 148 }: { value: string; size?: number }) {
  const [svg, setSvg] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: 'svg',
      margin: 1,
      width: size,
      color: { dark: '#16171B', light: '#F4EDDD' },
    })
      .then((markup) => {
        if (active) setSvg(markup);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!svg) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-control gem-skeleton"
        aria-label={`QR code for ${value}`}
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-control border border-hairline bg-bone p-2.5 shrink-0 flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
      aria-label={`QR code for ${value}`}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export function LevelUpCard({
  level,
  onDismiss,
}: {
  level: VisitorLevel | null;
  onDismiss: () => void;
}) {
  if (!level) return null;
  const meta = getLevelMeta(level);
  return (
    <div
      role="status"
      className="rounded-card bg-surface border border-gold p-4 animate-sheet-in flex items-start justify-between gap-3"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full border border-gold flex items-center justify-center shrink-0">
          <Crown size={20} weight="regular" className="text-gold-ink" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="text-micro uppercase text-gold-ink">New museum standing</p>
          <p className="font-display text-title text-ink">{meta.label}</p>
          <p className="text-label text-ink-muted">
            New avatar pieces and voucher tiers are now unlocked in your profile.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss level update"
        className="min-w-[44px] min-h-[44px] flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
      >
        <X size={18} weight="regular" aria-hidden="true" />
      </button>
    </div>
  );
}

export function PointsToast({
  toast,
}: {
  toast: { points: number; label: string } | null;
}) {
  if (!toast) return null;
  return (
    <div
      role="status"
      className="fixed bottom-24 left-4 right-4 mx-auto z-50 max-w-[390px] rounded-control bg-accent text-accent-ink px-4 py-3 shadow-overlay flex items-center justify-between gap-3 animate-sheet-in"
    >
      <div className="flex items-center gap-2 min-w-0">
        <Sparkle size={18} weight="regular" aria-hidden="true" className="shrink-0" />
        <span className="text-label truncate">{toast.label}</span>
      </div>
      <span className="text-label font-semibold whitespace-nowrap tabular-nums">
        +{toast.points.toLocaleString()} pts
      </span>
    </div>
  );
}

export function CrowdStatusBadge({
  status,
}: {
  status: 'live' | 'estimated' | 'simulated' | 'unavailable';
}) {
  const label =
    status === 'simulated'
      ? 'Simulated for this demo'
      : status === 'unavailable'
        ? STRINGS.route.unavailableCrowd
        : status === 'live'
          ? STRINGS.route.liveCrowd
          : 'Estimated from typical days';

  const dotClass =
    status === 'simulated' || status === 'unavailable'
      ? 'bg-warn'
      : status === 'live'
        ? 'bg-secondary'
        : 'bg-ink-muted';

  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface border border-hairline text-label text-ink">
      <span className={`w-2 h-2 rounded-full ${dotClass}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
