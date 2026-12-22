import type { Metadata, Viewport } from 'next';
import { Jersey_15, Rubik } from 'next/font/google';
import { SITE_URL } from '@/lib/config';
import { AccountSync } from '@/components/AccountSync';
import './globals.css';

const title = Jersey_15({ subsets: ['latin'], variable: '--font-jersey', weight: '400' });
const body = Rubik({ subsets: ['latin'], variable: '--font-rubik', weight: ['400', '500', '700'] });

const description =
  'Juego de bombas multijugador gratis en el navegador: crea una sala, comparte el enlace y juega con hasta 8 jugadores, en el celular o en el computador';

// el nombre del sitio en los resultados de Google
const site = { '@type': 'WebSite', name: 'Bombardo', url: `${SITE_URL}/`, inLanguage: 'es', publisher: { '@type': 'Organization', name: 'V3D1', url: 'https://www.v3d1.com/' } };

const game = {
  '@type': 'VideoGame',
  name: 'Bombardo',
  url: SITE_URL,
  image: `${SITE_URL}/opengraph-image.jpg`,
  description,
  inLanguage: 'es',
  genre: ['Arcade', 'Multijugador'],
  gamePlatform: ['Navegador web'],
  applicationCategory: 'GameApplication',
  playMode: ['MultiPlayer', 'CoOp', 'SinglePlayer'],
  numberOfPlayers: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 8 },
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Bombardo · Juego de bombas multijugador gratis', template: '%s · Bombardo' },
  description,
  applicationName: 'Bombardo',
  openGraph: { title: 'Bombardo', siteName: 'Bombardo', description, type: 'website', locale: 'es' },
  twitter: { card: 'summary_large_image' },
  appleWebApp: { capable: true, title: 'Bombardo', statusBarStyle: 'black' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#222034',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${title.variable} ${body.variable}`}>
      <head>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@graph': [site, game] }).replace(/</g, '\\u003c') }} />
      </head>
      <body>
        <AccountSync />
        {children}
      </body>
    </html>
  );
}
