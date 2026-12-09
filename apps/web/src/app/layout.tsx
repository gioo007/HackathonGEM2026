import type { Metadata, Viewport } from 'next';
import { Inter, Marcellus } from 'next/font/google';
import { AppShell } from '@/components/AppShell';
import { JourneyProvider } from '@/context/JourneyContext';
import '@/styles/globals.css';

const marcellus = Marcellus({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-marcellus',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Your GEM, Your Way — Grand Egyptian Museum',
  description:
    'A personalised visitor journey of discovery through the Grand Egyptian Museum.',
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1C3C6E',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${marcellus.variable} ${inter.variable}`}>
      <body className="font-sans bg-bg text-ink antialiased">
        <JourneyProvider>
          <AppShell>{children}</AppShell>
        </JourneyProvider>
      </body>
    </html>
  );
}
