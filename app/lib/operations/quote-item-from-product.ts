const PRODUCT_FIELD = "product";
const UNIT_PRICE_FIELD = "unit_price";

const LINE_ITEM_SCHEMA_NAMES = new Set(["Quote Items", "Deal Products"]);

export function isLineItemSchemaName(schemaName: string): boolean {
  return LINE_ITEM_SCHEMA_NAMES.has(schemaName.trim());
}

export function applyLineItemUnitPriceFromProduct(
  values: Record<string, string>,
  listPrice: string,
  options?: { overwrite?: boolean },
): Record<string, string> {
  const price = listPrice.trim();
  if (!price) {
    return values;
  }

  const overwrite = options?.overwrite ?? false;
  if (!overwrite && values[UNIT_PRICE_FIELD]?.trim()) {
    return values;
  }

  return { ...values, [UNIT_PRICE_FIELD]: price };
}

export function lineItemSchemaUsesProductField(
  schemaName: string,
  values: Record<string, string>,
): boolean {
  return isLineItemSchemaName(schemaName) && Boolean(values[PRODUCT_FIELD]?.trim());
}
