import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validatePurchaseOrderInput } from "@/lib/purchase-order-validation";

type RouteContext = { params: Promise<{ id: string }> };

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function notFound() {
  return NextResponse.json({ message: "Purchase order not found." }, { status: 404 });
}

const detailInclude = {
  supplier: { select: { id: true, name: true, contactName: true } },
  items: { include: { product: { select: { id: true, name: true, sku: true } } } },
} as const;

export async function GET(_request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) {
    return NextResponse.json({ message: "Invalid purchase order id." }, { status: 400 });
  }
  const order = await prisma.purchaseOrder.findUnique({ where: { id }, include: detailInclude });
  if (!order) return notFound();
  const items = order.items.map((item) => ({
    ...item,
    lineTotal: Math.round(Number(item.unitCost) * item.quantity * 100) / 100,
  }));
  const total = Math.round(items.reduce((sum, item) => sum + item.lineTotal, 0) * 100) / 100;
  return NextResponse.json({ ...order, items, total });
}

export async function PUT(request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) {
    return NextResponse.json({ message: "Invalid purchase order id." }, { status: 400 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Request body must be valid JSON." }, { status: 400 });
  }
  const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!existing) return notFound();
  if (existing.status !== "DRAFT") {
    return NextResponse.json(
      { message: `Only draft orders can be edited. Order #${id} is ${existing.status}.` },
      { status: 409 }
    );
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
  const updated = await prisma.$transaction(async (tx) => {
    await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
    return tx.purchaseOrder.update({
      where: { id },
      data: {
        supplierId: data.supplierId,
        notes: data.notes,
        items: {
          create: data.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitCost: item.unitCost,
          })),
        },
      },
      include: detailInclude,
    });
  });
  return NextResponse.json(updated);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) {
    return NextResponse.json({ message: "Invalid purchase order id." }, { status: 400 });
  }
  const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!existing) return notFound();
  if (existing.status !== "DRAFT") {
    return NextResponse.json(
      { message: `Only draft orders can be deleted. Order #${id} is ${existing.status}.` },
      { status: 409 }
    );
  }
  await prisma.$transaction(async (tx) => {
    await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
    await tx.purchaseOrder.delete({ where: { id } });
  });
  return NextResponse.json({ ok: true });
}
