import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const [totalProducts, lowStockProducts] = await Promise.all([
    prisma.product.count(),
    prisma.product.findMany({
      where: { stockQty: { lte: prisma.product.fields.reorderPoint } },
      select: {
        id: true,
        name: true,
        sku: true,
        stockQty: true,
        reorderPoint: true,
        purchaseOrderItems: {
          where: { purchaseOrder: { status: "SUBMITTED" } },
          select: {
            quantity: true,
            purchaseOrder: {
              select: { id: true, supplier: { select: { name: true } } },
            },
          },
        },
      },
    }),
  ]);
  const lowStock = lowStockProducts
    .map(({ purchaseOrderItems, ...product }) => {
      const openOrders = purchaseOrderItems
        .map((item) => ({
          purchaseOrderId: item.purchaseOrder.id,
          supplierName: item.purchaseOrder.supplier.name,
          quantity: item.quantity,
        }))
        .sort((a, b) => b.quantity - a.quantity);
      const totalOnOrder = openOrders.reduce((sum, order) => sum + order.quantity, 0);
      return { ...product, openOrders, totalOnOrder };
    })
    .sort(
      (a, b) =>
        b.reorderPoint - b.stockQty - (a.reorderPoint - a.stockQty)
    );
  return NextResponse.json({ totalProducts, lowStock });
}
