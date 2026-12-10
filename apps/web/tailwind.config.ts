import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Raw museum material palette (Section 3)
        bone: '#F4EDDD',
        sand: '#E2D2B4',
        limestone: '#CBB894',
        lapis: '#1C3C6E',
        faience: '#2E8B87',
        gold: '#C09A3E',
        granite: '#16171B',
        ochre: '#B4572A',

        // Semantic theme-aware tokens (Limestone / Lapis / Papyrus)
        bg: 'var(--gem-bg)',
        surface: 'var(--gem-surface)',
        'surface-alt': 'var(--gem-surface-alt)',
        ink: 'var(--gem-text)',
        'ink-muted': 'var(--gem-text-muted)',
        accent: 'var(--gem-accent)',
        'accent-ink': 'var(--gem-accent-text)',
        secondary: 'var(--gem-secondary)',
        'gold-ink': 'var(--gem-gold-ink)',
        hairline: 'var(--gem-border)',
        'hairline-strong': 'var(--gem-border-strong)',
        warn: 'var(--gem-warn)',
      },
      fontFamily: {
        display: ['var(--font-marcellus)', 'Georgia', 'serif'],
        sans: ['var(--font-inter)', 'system-ui', '-apple-system', 'sans-serif'],
      },
      fontSize: {
        display: ['2.125rem', { lineHeight: '2.375rem', letterSpacing: '-0.01em', fontWeight: '400' }], // 34/38 Marcellus
        title: ['1.5rem', { lineHeight: '1.875rem', letterSpacing: '-0.01em', fontWeight: '400' }], // 24/30 Marcellus
        subhead: ['1.25rem', { lineHeight: '1.625rem', fontWeight: '600' }], // 20/26 Inter 600
        body: ['1rem', { lineHeight: '1.5rem', fontWeight: '400' }], // 16/24 Inter 400
        label: ['0.8125rem', { lineHeight: '1.125rem', fontWeight: '500' }], // 13/18 Inter 500
        micro: ['0.6875rem', { lineHeight: '0.875rem', letterSpacing: '0.08em', fontWeight: '600' }], // 11/14 Inter 600 uppercase
      },
      spacing: {
        // Strict 8px grid tokens + 20px screen gutter
        gutter: '20px',
      },
      borderRadius: {
        card: '16px',
        control: '12px',
      },
      boxShadow: {
        // One shadow, for sheets, overlays and toasts only (never cards)
        sheet: '0 -6px 24px rgba(22, 23, 27, 0.14)',
        overlay: '0 6px 24px rgba(22, 23, 27, 0.14)',
      },
      transitionDuration: {
        quiet: '240ms',
      },
    },
  },
  plugins: [],
};

export default config;
