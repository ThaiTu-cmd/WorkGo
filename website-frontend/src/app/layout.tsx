import type { Metadata } from "next";
import Script from "next/script";
import { Be_Vietnam_Pro, Newsreader } from "next/font/google";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  weight: ["200", "300", "400", "500", "600", "700", "800"],
  subsets: ["latin", "vietnamese"],
  variable: "--font-be-vietnam-pro",
  display: "swap",
});

// Newsreader — display serif from the approved Home preview
// (docs/html preview/home-preview.html loads opsz 6..72 at weights 500/600).
// next/font/google only accepts extra axes on the full variable font, so
// weight is left unset and CSS `font-weight: 500/600` selects the same faces.
// It ships a `vietnamese` subset, so the hero title renders in one consistent
// face. Instrument Serif (400 only, no vietnamese subset) forced faux-bold
// synthesis and per-glyph Georgia fallback.
const newsreader = Newsreader({
  subsets: ["latin", "vietnamese"],
  axes: ["opsz"],
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata: Metadata = { title: "WorkGo" };

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={`${beVietnamPro.variable} ${newsreader.variable} antialiased`} suppressHydrationWarning>
      <head>
        <Script
          id="workgo-theme"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var r=document.documentElement;r.lang=location.pathname.split('/')[1]==='en'?'en':'vi';r.classList.remove('dark');r.classList.add('light');r.setAttribute('data-theme','light');r.style.colorScheme='light';localStorage.removeItem('workgo_theme');}catch(e){}})();`,
          }}
        />
        <noscript>
          <style
            dangerouslySetInnerHTML={{
              __html: `.reveal,.reveal-visible{opacity:1!important;transform:none!important}`,
            }}
          />
        </noscript>
      </head>
      <body className="min-h-screen bg-app text-fg flex flex-col font-sans">
        {children}
      </body>
    </html>
  );
}
