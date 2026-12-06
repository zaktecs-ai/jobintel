const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://jobintel-pi.vercel.app';

export default function sitemap() {
  return [
    {
      url: `${SITE_URL}/`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
  ];
}
