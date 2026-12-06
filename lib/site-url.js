import { headers } from 'next/headers';

/**
 * The site's own origin, resolved at request time.
 *
 * Hardcoding a deployment URL breaks the moment the project is aliased: canonical, OG and
 * sitemap links kept pointing at the old host. Vercel exposes the public host through
 * x-forwarded-host/proto, so derive it, and fall back to the env var or the production alias.
 */
export async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  try {
    const h = await headers();
    const host = h.get('x-forwarded-host') || h.get('host');
    const proto = h.get('x-forwarded-proto') || 'https';
    if (host && !host.startsWith('localhost') && !/^(127\.|0\.0\.0\.0)/.test(host)) {
      return `${proto}://${host}`;
    }
  } catch {
    /* not in a request scope (build time) */
  }
  return 'https://jobintel-v2.vercel.app';
}
