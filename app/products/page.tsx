import type { Metadata } from "next";
import { SITE_URL } from "@/lib/site-url";
import CatalogView from "./catalog-view";

export const metadata: Metadata = {
  title: "Shop Online",
  description: "Shop everyday essentials, fashion, home, kitchen, grocery and more at Swag Shopping Mall. Browse quality products at great prices with delivery across India.",
  alternates: { canonical: "/products" },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/products`,
    title: "Shop Online | Swag Shopping Mall",
    description: "Browse everyday essentials and more at great prices.",
  },
};

export default function ProductsPage() {
  return <CatalogView />;
}
