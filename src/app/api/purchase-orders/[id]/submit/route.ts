import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ message: "Invalid purchase order id." }, { status: 400 });
  }
  const existing = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: { _count: { select: { items: true } } },
  });
  if (!existing) {
    return NextResponse.json({ message: "Purchase order not found." }, { status: 404 });
  }
  if (existing._count.items === 0) {
    return NextResponse.json(
      { message: `Order #${id} has no products and cannot be submitted.` },
      { status: 400 }
    );
  }
  const result = await prisma.purchaseOrder.updateMany({
    where: { id, status: "DRAFT" },
    data: { status: "SUBMITTED" },
  });
  if (result.count === 0) {
    return NextResponse.json(
      { message: `Only draft orders can be submitted. Order #${id} is ${existing.status}.` },
      { status: 409 }
    );
  }
  const order = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      supplier: { select: { id: true, name: true } },
      items: { include: { product: { select: { id: true, name: true, sku: true } } } },
    },
  });
  return NextResponse.json(order);
}
