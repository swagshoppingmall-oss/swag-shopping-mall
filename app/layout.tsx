import type { Metadata } from "next";
import { StoreProvider } from "@/components/store-provider";
import { SplashScreen } from "@/components/splash-screen";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://swagshoppingmall.com"),
  title: {
    default: "Swag Shopping Mall | Everyday Essentials at Great Prices",
    template: "%s | Swag Shopping Mall",
  },
  description: "Shop everyday essentials, fashion, home, kitchen and more at Swag Shopping Mall. Discover quality products at great prices with delivery across India.",
  applicationName: "Swag Shopping Mall",
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "Swag Shopping Mall",
    url: "https://swagshoppingmall.com",
    title: "Swag Shopping Mall | Everyday Essentials at Great Prices",
    description: "Discover quality everyday products at great prices, with convenient online shopping across India.",
  },
  twitter: {
    card: "summary",
    title: "Swag Shopping Mall | Everyday Essentials at Great Prices",
    description: "Shop everyday essentials and more at great prices.",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <StoreProvider>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "OnlineStore",
                name: "Swag Shopping Mall",
                url: "https://swagshoppingmall.com",
                description: "Online shopping for everyday essentials at great prices.",
                currenciesAccepted: "INR",
                areaServed: { "@type": "Country", name: "India" },
              }).replace(/</g, "\\u003c"),
            }}
          />
          <SplashScreen />
          <Header />
          <main>{children}</main>
          <Footer />
        </StoreProvider>
      </body>
    </html>
  );
}
