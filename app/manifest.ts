import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ClickAtlas',
    short_name: 'ClickAtlas',
    description: 'Painel de visitantes, checkout e vendas por página.',
    start_url: '/painel',
    scope: '/',
    display: 'standalone',
    background_color: '#0d1729',
    theme_color: '#0d1729',
    icons: [
      {
        src: '/clickatlas-logo.png',
        sizes: '1254x1254',
        type: 'image/png',
      },
    ],
  };
}
