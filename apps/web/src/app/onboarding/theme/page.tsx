'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Check } from '@phosphor-icons/react';
import { OnboardingProgress } from '@/components/OnboardingProgress';
import { Button } from '@/components/ui/Primitives';
import { THEME_LIST } from '@/config/themes';
import { useTheme } from '@/context/JourneyContext';
import { STRINGS } from '@/lib/strings';

/**
 * Onboarding 1 of 3 — Pick your look (Section 4.1 & 5.2.1)
 * Designed to fit cleanly without scrolling on a 360px phone.
 */
export default function OnboardingThemePage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  return (
    <div className="flex-1 flex flex-col justify-between px-gutter py-5 gap-4">
      <div className="space-y-5">
        <OnboardingProgress step={1} />

        <div className="space-y-1">
          <h1 className="font-display text-title text-ink gem-double-rule">
            {STRINGS.onboarding.themeTitle}
          </h1>
          <p className="text-label text-ink-muted pt-1">
            {STRINGS.onboarding.themeHint}
          </p>
        </div>

        <div className="space-y-3" role="radiogroup" aria-label="Choose visual theme">
          {THEME_LIST.map((item) => {
            const selected = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setTheme(item.id)}
                className={`w-full text-left rounded-card p-4 border transition-colors duration-quiet cursor-pointer flex items-center gap-4 ${
                  selected
                    ? 'bg-surface border-gold shadow-soft'
                    : 'bg-surface/70 border-hairline hover:bg-surface'
                }`}
              >
                {/* Compact swatch preview: three chips + "Aa" */}
                <div
                  className="w-16 h-16 rounded-control border border-hairline shrink-0 flex flex-col items-center justify-center gap-1.5"
                  style={{
                    backgroundColor: item.previewBg,
                    color: item.previewInk,
                  }}
                  aria-hidden="true"
                >
                  <span className="font-display text-subhead leading-none">Aa</span>
                  <div className="flex items-center gap-1">
                    {item.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="w-2.5 h-2.5 rounded-full border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-subhead text-ink">
                      {item.name}
                    </span>
                    {selected && (
                      <span className="w-6 h-6 rounded-full bg-gold/20 border border-gold flex items-center justify-center shrink-0">
                        <Check size={14} weight="bold" className="text-gold-ink" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <p className="text-label text-ink-muted leading-[18px]">
                    {item.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-2">
        <Button
          fullWidth
          onClick={() => router.push('/onboarding/engagement')}
        >
          {STRINGS.common.continue}
        </Button>
      </div>
    </div>
  );
}
