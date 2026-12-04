type ProductInput = {
  name?: unknown;
  sku?: unknown;
  reorderPoint?: unknown;
  stockQty?: unknown;
};

export function validateProductInput(body: unknown) {
  const errors: string[] = [];
  const input = (body ?? {}) as ProductInput;
  const asTrimmedString = (value: unknown) => (typeof value === "string" ? value.trim() : "");

  if (input.stockQty !== undefined && input.stockQty !== null) {
    errors.push(
      "Stock cannot be set here: new products start at 0, and stock changes only when purchases are received."
    );
  }

  const name = asTrimmedString(input.name);
  if (!name) errors.push("Name is required.");
  else if (name.length > 120) errors.push("Name must be 120 characters or fewer.");

  const sku = asTrimmedString(input.sku).toUpperCase();
  if (!sku) errors.push("SKU is required.");
  else if (sku.length > 50) errors.push("SKU must be 50 characters or fewer.");

  let reorderPoint: number | null = null;
  const raw = input.reorderPoint;
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) {
    errors.push("Reorder point is required.");
  } else {
    const value = typeof raw === "number" ? raw : Number(String(raw).trim());
    if (!Number.isInteger(value) || value < 0) {
      errors.push("Reorder point must be a whole number that is 0 or more.");
    } else {
      reorderPoint = value;
    }
  }

  if (errors.length > 0 || reorderPoint === null) {
    return { errors, data: null };
  }
  return { errors, data: { name, sku, reorderPoint } };
}
