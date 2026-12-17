import type { Metadata, Viewport } from 'next';
import '@fontsource/montserrat/500.css';
import '@fontsource/montserrat/600.css';
import '@fontsource/montserrat/700.css';
import '@fontsource/oswald/500.css';
import '@fontsource/oswald/700.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Olimpiadas ARV TRAINER',
  description: 'Apunta tus marcas de las Olimpiadas ARV TRAINER',
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0b1d40' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
