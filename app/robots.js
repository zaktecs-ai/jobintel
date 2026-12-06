import { siteUrl } from '@/lib/site-url';

export default async function robots() {
  const base = await siteUrl();
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/'] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
