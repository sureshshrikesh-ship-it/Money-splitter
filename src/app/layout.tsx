import type { Metadata, Viewport } from "next";
import "./globals.css";
import { TripProvider } from "@/components/TripProvider";

export const metadata: Metadata = {
  title: "Barcelona Splitter",
  description: "Split trip expenses between friends, fast.",
  appleWebApp: { capable: true, title: "BCN Split", statusBarStyle: "default" },
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#d9480f",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        <TripProvider>
          <div className="mx-auto min-h-dvh w-full max-w-md">{children}</div>
        </TripProvider>
      </body>
    </html>
  );
}
