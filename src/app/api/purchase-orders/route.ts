import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validatePurchaseOrderInput } from "@/lib/purchase-order-validation";

export async function GET() {
  const orders = await prisma.purchaseOrder.findMany({
    orderBy: [{ orderDate: "desc" }, { id: "desc" }],
    include: {
      supplier: { select: { id: true, name: true } },
      items: { select: { quantity: true, unitCost: true } },
    },
  });
  const withTotals = orders.map(({ items, ...order }) => ({
    ...order,
    itemCount: items.length,
    total:
      Math.round(
        items.reduce((sum, item) => sum + Number(item.unitCost) * item.quantity, 0) * 100
      ) / 100,
  }));
  return NextResponse.json(withTotals);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Request body must be valid JSON." }, { status: 400 });
  }
  const { errors, data } = validatePurchaseOrderInput(body);
  if (errors.length > 0 || data === null) {
    return NextResponse.json({ message: errors.join(" ") }, { status: 400 });
  }
  const supplier = await prisma.supplier.findUnique({ where: { id: data.supplierId } });
  if (!supplier) {
    return NextResponse.json({ message: "Choose a supplier." }, { status: 400 });
  }
  const productIds = data.items.map((item) => item.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true },
  });
  if (products.length !== productIds.length) {
    return NextResponse.json(
      { message: "One of the chosen products no longer exists." },
      { status: 400 }
    );
  }
  const order = await prisma.purchaseOrder.create({
    data: {
      supplierId: data.supplierId,
      status: "DRAFT",
      notes: data.notes,
      items: {
        create: data.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitCost: item.unitCost,
        })),
      },
    },
    include: { items: true },
  });
  return NextResponse.json(order, { status: 201 });
}
