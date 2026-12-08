import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchPublicProduct } from "@/lib/public-catalog";
import ProductView from "./product-view";

type ProductPageProps = {
  params: Promise<{ id: string }>;
};

const siteUrl = "https://swagshoppingmall.com";

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { id } = await params;
  const product = await fetchPublicProduct(id);
  if (!product || !product.active) {
    return {
      title: "Product not found",
      robots: { index: false, follow: true },
    };
  }

  const url = `${siteUrl}/product/${encodeURIComponent(product.id)}`;
  const description = product.description || `Shop ${product.name} at Swag Shopping Mall. Quality everyday products at great prices.`;
  return {
    title: product.name,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      url,
      title: `${product.name} | Swag Shopping Mall`,
      description,
      ...(product.image ? { images: [{ url: product.image, alt: product.name }] } : {}),
    },
    twitter: {
      card: product.image ? "summary_large_image" : "summary",
      title: `${product.name} | Swag Shopping Mall`,
      description,
      ...(product.image ? { images: [product.image] } : {}),
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { id } = await params;
  const product = await fetchPublicProduct(id);
  if (!product || !product.active) notFound();

  const productUrl = `${siteUrl}/product/${encodeURIComponent(product.id)}`;
  const productStructuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.image ? [product.image] : undefined,
    category: product.category || undefined,
    sku: product.id,
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "INR",
      price: (product.price / 100).toFixed(2),
      availability: product.stock > 0
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      seller: { "@type": "Organization", name: "Swag Shopping Mall" },
    },
    ...(product.reviews > 0 && product.rating > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: product.rating,
            reviewCount: product.reviews,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productStructuredData).replace(/</g, "\\u003c") }}
      />
      <ProductView />
    </>
  );
}
