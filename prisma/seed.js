const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
const inDays = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000);

const SUPPLIERS = [
  {
    name: "Pacific Foods Distribution",
    contactName: "Maria Chen",
    email: "maria.chen@pacificfoods.example",
    phone: "(408) 555-0142",
  },
  {
    name: "Cascade Beverage Supply",
    contactName: "James Park",
    email: "j.park@cascadebev.example",
    phone: "(206) 555-0177",
  },
  {
    name: "Golden Valley Snacks",
    contactName: "Aisha Okafor",
    email: "a.okafor@goldenvalley.example",
    phone: "(559) 555-0129",
  },
];

const PRODUCTS = [
  { sku: "BEV-COLA-355", name: "Cola 355ml Can", stockQty: 120, reorderPoint: 48 },
  { sku: "BEV-WATER-500", name: "Spring Water 500ml", stockQty: 30, reorderPoint: 60 },
  { sku: "SNK-CHIPS-150", name: "Potato Chips 150g", stockQty: 80, reorderPoint: 40 },
  { sku: "SNK-COOKIE-12", name: "Chocolate Cookies 12pk", stockQty: 15, reorderPoint: 36 },
  { sku: "FOO-RAMEN-100", name: "Instant Ramen Bowl", stockQty: 200, reorderPoint: 50 },
  { sku: "FOO-GRANOLA-400", name: "Granola Bars 400g", stockQty: 45, reorderPoint: 30 },
];

const PURCHASE_ORDERS = [
  {
    marker: "[seed:po-1]",
    supplier: "Pacific Foods Distribution",
    status: "RECEIVED",
    orderedDaysAgo: 14,
    receivedDaysAgo: 10,
    note: "Restock ramen and granola",
    items: [
      { sku: "FOO-RAMEN-100", quantity: 100, unitCost: 0.85 },
      { sku: "FOO-GRANOLA-400", quantity: 40, unitCost: 2.1 },
    ],
  },
  {
    marker: "[seed:po-2]",
    supplier: "Cascade Beverage Supply",
    status: "RECEIVED",
    orderedDaysAgo: 9,
    receivedDaysAgo: 6,
    note: "Cola and chips restock",
    items: [
      { sku: "BEV-COLA-355", quantity: 48, unitCost: 0.55 },
      { sku: "SNK-CHIPS-150", quantity: 24, unitCost: 1.2 },
    ],
  },
  {
    marker: "[seed:po-3]",
    supplier: "Cascade Beverage Supply",
    status: "SUBMITTED",
    orderedDaysAgo: 2,
    expectedInDays: 5,
    note: "Water and cookies running low",
    items: [
      { sku: "BEV-WATER-500", quantity: 60, unitCost: 0.3 },
      { sku: "SNK-COOKIE-12", quantity: 48, unitCost: 2.4 },
    ],
  },
  {
    marker: "[seed:po-4]",
    supplier: "Golden Valley Snacks",
    status: "DRAFT",
    note: "Draft - comparing cookie prices",
    items: [
      { sku: "SNK-COOKIE-12", quantity: 36, unitCost: 2.3 },
      { sku: "FOO-GRANOLA-400", quantity: 20, unitCost: 2.1 },
    ],
  },
  {
    marker: "[seed:po-5]",
    supplier: "Pacific Foods Distribution",
    status: "CANCELLED",
    orderedDaysAgo: 20,
    note: "Supplier out of stock - cancelled",
    items: [{ sku: "FOO-RAMEN-100", quantity: 50, unitCost: 0.8 }],
  },
];

async function main() {
  const created = { suppliers: 0, products: 0, purchaseOrders: 0, transactions: 0 };
  const skipped = { suppliers: 0, products: 0, purchaseOrders: 0 };

  const supplierIdByName = {};
  for (const s of SUPPLIERS) {
    const existing = await prisma.supplier.findFirst({ where: { name: s.name } });
    if (existing) {
      supplierIdByName[s.name] = existing.id;
      skipped.suppliers++;
      continue;
    }
    const made = await prisma.supplier.create({ data: s });
    supplierIdByName[s.name] = made.id;
    created.suppliers++;
  }

  const productIdBySku = {};
  for (const p of PRODUCTS) {
    const existing = await prisma.product.findUnique({ where: { sku: p.sku } });
    if (existing) {
      productIdBySku[p.sku] = existing.id;
      skipped.products++;
      continue;
    }
    const made = await prisma.product.create({
      data: {
        sku: p.sku,
        name: p.name,
        stockQty: p.stockQty,
        reorderPoint: p.reorderPoint,
      },
    });
    productIdBySku[p.sku] = made.id;
    await prisma.inventoryTransaction.create({
      data: {
        productId: made.id,
        type: "ADJUSTMENT",
        quantityDelta: p.stockQty,
        note: "Opening stock (seed)",
      },
    });
    created.products++;
    created.transactions++;
  }

  for (const po of PURCHASE_ORDERS) {
    const existing = await prisma.purchaseOrder.findFirst({
      where: { notes: { contains: po.marker } },
    });
    if (existing) {
      skipped.purchaseOrders++;
      continue;
    }
    const data = {
      supplierId: supplierIdByName[po.supplier],
      status: po.status,
      notes: `${po.marker} ${po.note}`,
      items: {
        create: po.items.map((it) => ({
          productId: productIdBySku[it.sku],
          quantity: it.quantity,
          unitCost: it.unitCost,
        })),
      },
    };
    if (po.orderedDaysAgo !== undefined) data.orderDate = daysAgo(po.orderedDaysAgo);
    if (po.status === "RECEIVED") data.receivedAt = daysAgo(po.receivedDaysAgo);
    if (po.status === "SUBMITTED") data.expectedDate = inDays(po.expectedInDays);

    const made = await prisma.purchaseOrder.create({ data, include: { items: true } });
    created.purchaseOrders++;

    if (made.status === "RECEIVED") {
      for (const item of made.items) {
        await prisma.inventoryTransaction.create({
          data: {
            productId: item.productId,
            type: "RECEIVE",
            quantityDelta: item.quantity,
            purchaseOrderId: made.id,
            note: `Received purchase order #${made.id} (seed)`,
          },
        });
        await prisma.product.update({
          where: { id: item.productId },
          data: { stockQty: { increment: item.quantity } },
        });
        created.transactions++;
      }
    }
  }

  console.log("Seed complete.");
  console.log(
    `Created: ${created.suppliers} suppliers, ${created.products} products, ` +
      `${created.purchaseOrders} purchase orders, ${created.transactions} extra inventory transactions.`
  );
  console.log(
    `Skipped (already present): ${skipped.suppliers} suppliers, ${skipped.products} products, ` +
      `${skipped.purchaseOrders} purchase orders.`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
