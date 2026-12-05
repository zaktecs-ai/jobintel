import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import './globals.css';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://jobintel-pi.vercel.app';
const TITLE = 'JobIntel — live LinkedIn job intelligence';
const DESCRIPTION =
  'Search live LinkedIn job postings by keyword, location, seniority and remote policy. Streaming results, full job detail, and one-click CSV, JSON or PDF export.';

export const metadata = {
  metadataBase: new URL(SITE_URL),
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
