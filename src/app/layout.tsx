import type { Metadata, Viewport } from "next";
import { Source_Sans_3 } from "next/font/google";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import "./globals.css";

const sourceSans3 = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-metro",
  display: "swap",
});

export const metadata: Metadata = {
  title: "gym",
  description: "Windows Phone Metro gym workout tracker for Akash and Achini",
  openGraph: {
    title: "gym",
    description: "Windows Phone Metro gym workout tracker for Akash and Achini",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "gym",
    description: "Windows Phone Metro gym workout tracker for Akash and Achini",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "gym",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#000000",
};

const BOOT_SCRIPT = `(function(){try{var p=new URLSearchParams(location.search).get("user");var u=p==="akash"||p==="achini"?p:localStorage.getItem("gym:user");if(u==="akash"||u==="achini"){document.documentElement.setAttribute("data-user",u)}var t=localStorage.getItem("gym:theme");if(t==="dark"||t==="light"){document.documentElement.setAttribute("data-theme",t);var c=t==="light"?"#ffffff":"#000000";var m=document.querySelector('meta[name="theme-color"]');if(m){m.setAttribute("content",c)}else{document.addEventListener("DOMContentLoaded",function(){var e=document.querySelector('meta[name="theme-color"]');if(e)e.setAttribute("content",c)},{once:true})}}}catch(_){}})();`;

function getConvexOrigin(): string | null {
  const rawUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!rawUrl) {
    return null;
  }
  try {
    return new URL(rawUrl).origin;
  } catch {
    return null;
  }
}

const convexOrigin = getConvexOrigin();

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={sourceSans3.variable}
      data-theme="dark"
      data-user="akash"
      suppressHydrationWarning
    >
      <head>
        {convexOrigin ? (
          <>
            <link
              rel="preconnect"
              href={convexOrigin}
              crossOrigin="anonymous"
            />
            <link rel="dns-prefetch" href={convexOrigin} />
          </>
        ) : null}
        <script>{BOOT_SCRIPT}</script>
      </head>
      <body className="min-h-dvh bg-[var(--metro-bg)] text-[var(--metro-fg)] antialiased">
        <ServiceWorkerRegistrar />
        <NuqsAdapter>
          <ConvexClientProvider>{children}</ConvexClientProvider>
        </NuqsAdapter>
      </body>
    </html>
  );
}
