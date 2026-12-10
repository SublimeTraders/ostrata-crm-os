import "server-only";

import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { getPilotRecord } from "@/lib/workspace/pilot-records";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  applyLineItemUnitPriceFromProduct,
  isLineItemSchemaName,
} from "@/lib/operations/quote-item-from-product";

const LIST_PRICE_FIELD = "list_price";

/**
 * Copies product list price onto a quote / deal line item unit price field.
 */
export async function resolveLineItemUnitPriceFromProduct(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schemas: CustomObjectSchemaListItem[];
    lineItemSchema: CustomObjectSchemaListItem;
    productRecordId: string;
    values: Record<string, string>;
    overwrite?: boolean;
  },
): Promise<{ ok: true; values: Record<string, string> } | { ok: false; error: string }> {
  const productId = input.productRecordId.trim();
  if (!productId || !isLineItemSchemaName(input.lineItemSchema.name)) {
    return { ok: true, values: input.values };
  }

  const productsSchema = input.schemas.find((schema) => schema.name === "Products");
  if (!productsSchema) {
    return { ok: true, values: input.values };
  }

  const productResult = await getPilotRecord(supabase, {
    organizationId: input.organizationId,
    schema: productsSchema,
    recordId: productId,
  });

  if (!productResult.ok) {
    return { ok: false, error: productResult.error };
  }

  const listPrice = String(productResult.record.customData[LIST_PRICE_FIELD] ?? "").trim();
  const next = applyLineItemUnitPriceFromProduct(input.values, listPrice, {
    overwrite: input.overwrite,
  });

  return { ok: true, values: next };
}
