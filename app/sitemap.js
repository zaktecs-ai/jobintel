import { siteUrl } from '@/lib/site-url';

export default async function sitemap() {
  const base = await siteUrl();
  return [
    {
      url: `${base}/`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
  ];
}
