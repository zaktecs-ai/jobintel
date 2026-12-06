import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { siteUrl } from '@/lib/site-url';
import './globals.css';

const TITLE = 'JobIntel — live LinkedIn job intelligence';
const DESCRIPTION =
  'Search live LinkedIn job postings by keyword, location, seniority and remote policy. Streaming results, full job detail, and one-click CSV, JSON or PDF export.';

export async function generateMetadata() {
  const base = await siteUrl();
  return {
    metadataBase: new URL(base),
    title: TITLE,
    description: DESCRIPTION,
    applicationName: 'JobIntel',
    alternates: { canonical: '/' },
    robots: { index: true, follow: true },
    openGraph: {
      title: 'JobIntel — every live posting, read in seconds',
      description: DESCRIPTION,
      type: 'website',
      url: '/',
      siteName: 'JobIntel',
      locale: 'en_US',
    },
    twitter: {
      card: 'summary_large_image',
      title: 'JobIntel — live LinkedIn job intelligence',
      description: DESCRIPTION,
    },
  };
}

export const viewport = {
  themeColor: '#fbfbfd',
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'light',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
