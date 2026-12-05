import localFont from 'next/font/local';

/*
 * Self-hosted fonts of the adopted UI (docs/design/ui/README.md): IBM Plex Sans for Latin text and
 * IBM Plex Sans Arabic for Arabic, weights 400, 500, 600 and 700. The files are copied from
 * Fontsource 5.3.0 under the SIL Open Font License 1.1 (fonts/LICENSE-*; docs/decisions.md).
 */
const arabic = localFont({
  src: [
    { path: '../fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2', weight: '400' },
    { path: '../fonts/ibm-plex-sans-arabic-arabic-500-normal.woff2', weight: '500' },
    { path: '../fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2', weight: '600' },
    { path: '../fonts/ibm-plex-sans-arabic-arabic-700-normal.woff2', weight: '700' },
  ],
  variable: '--font-arabic',
  display: 'swap',
  adjustFontFallback: false,
});

const latin = localFont({
  src: [
    { path: '../fonts/ibm-plex-sans-latin-400-normal.woff2', weight: '400' },
    { path: '../fonts/ibm-plex-sans-latin-500-normal.woff2', weight: '500' },
    { path: '../fonts/ibm-plex-sans-latin-600-normal.woff2', weight: '600' },
    { path: '../fonts/ibm-plex-sans-latin-700-normal.woff2', weight: '700' },
  ],
  variable: '--font-latin',
  display: 'swap',
  // The generated fallback is a local font with Arabic letters, so Arabic text would
  // stop there and never reach the Arabic file above.
  adjustFontFallback: false,
});

/** Self-hosted IBM Plex Sans and IBM Plex Sans Arabic. Set this class on <html>. */
export const fontClassName = `${arabic.variable} ${latin.variable}`;
