import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { StoreProvider } from '@/lib/store';
import { RegisterSW } from '@/components/RegisterSW';

const inter = Inter({ subsets: ['latin'], weight: ['400', '600', '700', '800'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  title: 'Casa em Dia',
  description: 'Controle financeiro da casa: contas, cartões, parcelas e mercado.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Casa em Dia', statusBarStyle: 'default' },
  icons: {
    icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f6f8' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1220' },
  ],
};

// Aplica o tema (claro/escuro) antes de desenhar a tela, para não piscar
const themeScript = `(function(){try{var t=localStorage.getItem('tema')||'auto';var d=t==='escuro'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <StoreProvider>{children}</StoreProvider>
        <RegisterSW />
      </body>
    </html>
  );
}
