import type { Metadata, Viewport } from "next";
import { Source_Sans_3 } from "next/font/google";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import "./globals.css";

const sourceSans3 = Source_Sans_3({
  subsets: ["latin"],
  weight: ["200", "300", "400", "600", "700"],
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={sourceSans3.variable}
      data-theme="dark"
      data-user="akash"
    >
      <body className="min-h-dvh bg-[var(--metro-bg)] text-[var(--metro-fg)] antialiased">
        <NuqsAdapter>
          <ConvexClientProvider>{children}</ConvexClientProvider>
        </NuqsAdapter>
      </body>
    </html>
  );
}
