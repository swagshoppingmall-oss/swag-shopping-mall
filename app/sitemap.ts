import type { MetadataRoute } from "next";
import { fetchPublicProducts } from "@/lib/public-catalog";
import { SITE_URL } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: SITE_URL, priority: 1, changeFrequency: "daily" },
    { url: `${SITE_URL}/products`, priority: 0.9, changeFrequency: "daily" },
    { url: `${SITE_URL}/privacy-policy`, priority: 0.2, changeFrequency: "yearly" },
    { url: `${SITE_URL}/terms-and-conditions`, priority: 0.2, changeFrequency: "yearly" },
  ];

  const products = await fetchPublicProducts();
  return [
    ...pages,
    ...products.map((product) => ({
      url: `${SITE_URL}/product/${encodeURIComponent(product.id)}`,
      ...(product.lastModified ? { lastModified: product.lastModified } : {}),
      priority: 0.7,
      changeFrequency: "weekly" as const,
    })),
  ];
}
