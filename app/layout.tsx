import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  ),
  title: 'ClickAtlas',
  description: 'Painel privado de Bridge, VSL, checkout e vendas por página.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'ClickAtlas',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [{ url: '/clickatlas-logo.png', type: 'image/png' }],
    apple: '/clickatlas-logo.png',
  },
  openGraph: {
    title: 'ClickAtlas',
    description: 'Acompanhe passagem, fuga, checkout e vendas por página.',
    images: [{ url: '/og.png', width: 1200, height: 630 }],
    type: 'website',
    locale: 'pt_BR',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ClickAtlas',
    description: 'Acompanhe passagem, fuga, checkout e vendas por página.',
    images: ['/og.png'],
  },
};

const themeScript = `
(() => {
  try {
    const savedTheme = localStorage.getItem('clickatlas-theme');
    const theme = savedTheme === 'light' || savedTheme === 'dark'
      ? savedTheme
      : 'dark';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  } catch {
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.style.colorScheme = 'dark';
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
