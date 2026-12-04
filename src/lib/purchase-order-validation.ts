type LineInput = { productId?: unknown; quantity?: unknown; unitCost?: unknown };

type PurchaseOrderInput = {
  supplierId?: unknown;
  items?: unknown;
  notes?: unknown;
};

const MAX_COST = 99999999;
const MAX_QUANTITY = 1000000;

export function validatePurchaseOrderInput(body: unknown) {
  const errors: string[] = [];
  const input = (body ?? {}) as PurchaseOrderInput;

  const supplierId = Number(input.supplierId);
  if (!Number.isInteger(supplierId) || supplierId <= 0) {
    errors.push("Choose a supplier.");
  }

  const rawItems = Array.isArray(input.items) ? input.items : [];
  if (rawItems.length === 0) {
    errors.push("Add at least one product to the order.");
  }

  const seenProducts = new Set<number>();
  const lines: { productId: number; quantity: number; unitCost: number }[] = [];

  for (let index = 0; index < rawItems.length; index++) {
    const line = (rawItems[index] ?? {}) as LineInput;
    const label = `Line ${index + 1}`;

    const productId = Number(line.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      errors.push(`${label}: choose a product.`);
    } else if (seenProducts.has(productId)) {
      errors.push("Each product can appear only once per order.");
    } else {
      seenProducts.add(productId);
    }

    const quantity = Number(line.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > MAX_QUANTITY) {
      errors.push(`${label}: quantity must be a positive whole number.`);
    }

    const costIsEmpty =
      line.unitCost === null ||
      line.unitCost === undefined ||
      (typeof line.unitCost === "string" && line.unitCost.trim() === "");
    const unitCost = costIsEmpty ? NaN : Number(line.unitCost);
    if (!Number.isFinite(unitCost) || unitCost < 0 || unitCost > MAX_COST) {
      errors.push(`${label}: unit cost must be a number from 0 to ${MAX_COST}.`);
    }

    if (
      Number.isInteger(productId) &&
      productId > 0 &&
      Number.isInteger(quantity) &&
      quantity > 0 &&
      quantity <= MAX_QUANTITY &&
      Number.isFinite(unitCost) &&
      unitCost >= 0 &&
      unitCost <= MAX_COST
    ) {
      lines.push({
        productId,
        quantity,
        unitCost: Math.round(unitCost * 100) / 100,
      });
    }
  }

  if (errors.length > 0 || lines.length === 0) {
    return { errors, data: null };
  }
  const notes =
    typeof input.notes === "string" && input.notes.trim() !== "" ? input.notes.trim() : null;
  return { errors, data: { supplierId, notes, items: lines } };
}
