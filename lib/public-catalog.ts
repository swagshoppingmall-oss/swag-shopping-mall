type FirestoreField = {
  stringValue?: unknown;
  booleanValue?: unknown;
  integerValue?: unknown;
  doubleValue?: unknown;
};

type FirestoreDocument = {
  name?: string;
  updateTime?: string;
  fields?: Record<string, FirestoreField>;
};

export type PublicProduct = {
  id: string;
  name: string;
  description: string;
  category: string;
  image: string;
  price: number;
  stock: number;
  rating: number;
  reviews: number;
  active: boolean;
  lastModified?: Date;
};

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "swag-shopping-mall";
const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

function documentUrl(path: string) {
  if (!projectId) return null;
  const url = new URL(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path}`);
  if (apiKey) url.searchParams.set("key", apiKey);
  return url;
}

function fieldString(fields: Record<string, FirestoreField>, name: string) {
  const value = fields[name]?.stringValue;
  return typeof value === "string" ? value : "";
}

function fieldNumber(fields: Record<string, FirestoreField>, name: string) {
  const value = fields[name]?.integerValue ?? fields[name]?.doubleValue;
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}

function fieldBoolean(fields: Record<string, FirestoreField>, name: string, defaultValue: boolean) {
  const value = fields[name]?.booleanValue;
  return typeof value === "boolean" ? value : defaultValue;
}

function toPublicProduct(document: FirestoreDocument): PublicProduct | null {
  const fields = document.fields ?? {};
  const id = document.name?.split("/").pop();
  const name = fieldString(fields, "name");
  if (!id || !name) return null;

  const updateTime = document.updateTime ? new Date(document.updateTime) : undefined;
  return {
    id,
    name,
    description: fieldString(fields, "description"),
    category: fieldString(fields, "category"),
    image: fieldString(fields, "image"),
    price: fieldNumber(fields, "price"),
    stock: fieldNumber(fields, "stock"),
    rating: fieldNumber(fields, "rating"),
    reviews: fieldNumber(fields, "reviews"),
    active: fieldBoolean(fields, "active", true),
    lastModified: updateTime && Number.isFinite(updateTime.getTime()) ? updateTime : undefined,
  };
}

export async function fetchPublicProduct(id: string): Promise<PublicProduct | null> {
  const url = documentUrl(`products/${encodeURIComponent(id)}`);
  if (!url) return null;

  const response = await fetch(url, { next: { revalidate: 3600 } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Could not load product metadata from Firestore (${response.status}).`);

  return toPublicProduct(await response.json() as FirestoreDocument);
}

export async function fetchPublicProducts(): Promise<PublicProduct[]> {
  const baseUrl = documentUrl("products");
  if (!baseUrl) return [];

  const products: PublicProduct[] = [];
  let pageToken: string | undefined;
  do {
    const url = new URL(baseUrl);
    url.searchParams.set("pageSize", "1000");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const response = await fetch(url, { next: { revalidate: 3600 } });
    if (!response.ok) throw new Error(`Could not load product URLs from Firestore (${response.status}).`);

    const page = await response.json() as { documents?: FirestoreDocument[]; nextPageToken?: string };
    for (const document of page.documents ?? []) {
      const product = toPublicProduct(document);
      if (product?.active) products.push(product);
    }
    pageToken = page.nextPageToken;
  } while (pageToken);

  return products;
}
