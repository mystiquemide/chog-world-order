import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Rubik_Mono_One } from "next/font/google";
import "maplibre-gl/dist/maplibre-gl.css";
import "@rainbow-me/rainbowkit/styles.css";
import "./globals.css";
import { Providers } from "@/components/Providers";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], weight: ["400", "500", "600"] });
const rubik = Rubik_Mono_One({ variable: "--font-rubik-mono", subsets: ["latin"], weight: "400" });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://chog-world-order.midelabs.xyz"),
  title: "Chog World Order",
  description: "Your Chog runs this city. Claim, raid, and hold real districts on Monad.",
  icons: { icon: "/logo.svg" },
  openGraph: { title: "Chog World Order", images: ["/hero.png"] },
};

export const viewport: Viewport = { themeColor: "#0E0B16", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${rubik.variable} ${jetbrains.variable} antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
