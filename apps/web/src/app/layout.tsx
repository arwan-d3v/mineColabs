import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/auth-context';
import { DeviceProvider } from '@/lib/device-context';
import { FeedbackProvider } from '@/lib/feedback-context';
import { I18nProvider } from '@/lib/i18n-context';
import { OfflineSyncProvider } from '@/lib/offline-sync-context';
import { PwaProvider } from '@/lib/pwa-context';
import { ThemeProvider } from '@/lib/theme-context';
import { PwaRegister } from '@/components/PwaRegister';

export const metadata: Metadata = {
  title: 'MineColabs — Mining FMS Collaboration Platform',
  description: 'Industrial operational ticketing, workforce structure, and live FMS collaboration platform',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'MineColabs',
  },
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F2F5F9' },
    { media: '(prefers-color-scheme: dark)', color: '#111820' },
  ],
  width: 'device-width',
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var t = localStorage.getItem('mc_theme');
    if (t === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    var loc = localStorage.getItem('mc_locale') || 'id';
    document.documentElement.lang = loc;
    document.documentElement.dataset.locale = loc;
    var w = window.innerWidth;
    var isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || !!window.navigator.standalone;
    var isApk = document.referrer.indexOf('android-app://') === 0 || /; wv\\)/i.test(navigator.userAgent) || !!window.Capacitor;
    var ov = localStorage.getItem('mc_view_override') || 'auto';
    var isMob = w < 768 || ov === 'mobile' || ((isStandalone || isApk) && w < 1024 && ov !== 'desktop');
    document.documentElement.dataset.shell = isApk ? 'apk' : (isStandalone ? 'pwa' : 'web');
    document.documentElement.dataset.layout = isMob ? 'mobile' : 'desktop';
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen w-full max-w-full overflow-x-clip font-sans antialiased">
        <ThemeProvider>
          <I18nProvider>
            <DeviceProvider>
              <FeedbackProvider>
                <PwaProvider>
                  <PwaRegister />
                  <AuthProvider>
                    <OfflineSyncProvider>{children}</OfflineSyncProvider>
                  </AuthProvider>
                </PwaProvider>
              </FeedbackProvider>
            </DeviceProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
