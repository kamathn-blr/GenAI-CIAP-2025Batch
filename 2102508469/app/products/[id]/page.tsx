import { notFound } from "next/navigation";
import { ProductDetailsClient } from "@/components/products/product-details-client";
import {
  getProductById,
  getProductPriceHistory,
  searchProductsCatalog,
} from "@/lib/services/product-service";

export const dynamic = "force-dynamic";

export default async function ProductDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const decodedId = decodeURIComponent(id);
  const product = await getProductById(decodedId);

  if (!product) {
    notFound();
  }

  const [historyRes, relatedRes] = await Promise.all([
    getProductPriceHistory(product.id),
    searchProductsCatalog({
      query: "",
      category: product.category,
      limit: 5,
    }),
  ]);

  const related = relatedRes.products
    .filter((p) => p.id !== product.id)
    .slice(0, 4);

  return (
    <ProductDetailsClient
      initialProduct={product}
      initialHistory={historyRes.points}
      initialHistoryStats={historyRes.stats}
      relatedProducts={related}
    />
  );
}
