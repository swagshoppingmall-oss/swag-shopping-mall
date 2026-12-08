import type { MetadataRoute } from "next";
import { fetchPublicProducts } from "@/lib/public-catalog";

const siteUrl = "https://swagshoppingmall.com";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: siteUrl, priority: 1, changeFrequency: "daily" },
    { url: `${siteUrl}/products`, priority: 0.9, changeFrequency: "daily" },
    { url: `${siteUrl}/privacy-policy`, priority: 0.2, changeFrequency: "yearly" },
    { url: `${siteUrl}/terms-and-conditions`, priority: 0.2, changeFrequency: "yearly" },
  ];

  const products = await fetchPublicProducts();
  return [
    ...pages,
    ...products.map((product) => ({
      url: `${siteUrl}/product/${encodeURIComponent(product.id)}`,
      ...(product.lastModified ? { lastModified: product.lastModified } : {}),
      priority: 0.7,
      changeFrequency: "weekly" as const,
    })),
  ];
}
