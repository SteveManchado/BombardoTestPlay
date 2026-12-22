import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/config';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, priority: 1 },
    { url: `${SITE_URL}/reglas`, priority: 0.6 },
    { url: `${SITE_URL}/tienda`, priority: 0.7 },
    { url: `${SITE_URL}/ranking`, priority: 0.7 },
    { url: `${SITE_URL}/retos`, priority: 0.5 },
    { url: `${SITE_URL}/privacidad`, priority: 0.2 },
    { url: `${SITE_URL}/terminos`, priority: 0.2 },
  ];
}
