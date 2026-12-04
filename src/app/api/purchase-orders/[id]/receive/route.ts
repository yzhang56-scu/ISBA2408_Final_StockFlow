import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

class ReceiveProblem extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function POST(_request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ message: "Invalid purchase order id." }, { status: 400 });
  }
  try {
    const order = await prisma.$transaction(async (tx) => {
      const claimed = await tx.purchaseOrder.updateMany({
        where: { id, status: "SUBMITTED" },
        data: { status: "RECEIVED", receivedAt: new Date() },
      });
      if (claimed.count === 0) {
        const existing = await tx.purchaseOrder.findUnique({
          where: { id },
          select: { status: true },
        });
        if (!existing) {
          throw new ReceiveProblem(404, "Purchase order not found.");
        }
        throw new ReceiveProblem(
          409,
          `Only submitted orders can be received. Order #${id} is ${existing.status}.`
        );
      }
      const received = await tx.purchaseOrder.findUnique({
        where: { id },
        include: { items: true },
      });
      if (!received) {
        throw new ReceiveProblem(404, "Purchase order not found.");
      }
      for (const item of received.items) {
        await tx.inventoryTransaction.create({
          data: {
            productId: item.productId,
            type: "RECEIVE",
            quantityDelta: item.quantity,
            purchaseOrderId: id,
            note: `Received purchase order #${id}`,
          },
        });
        await tx.product.update({
          where: { id: item.productId },
          data: { stockQty: { increment: item.quantity } },
        });
      }
      return tx.purchaseOrder.findUnique({
        where: { id },
        include: {
          supplier: { select: { id: true, name: true } },
          items: { include: { product: { select: { id: true, name: true, sku: true } } } },
        },
      });
    });
    return NextResponse.json(order);
  } catch (error) {
    if (error instanceof ReceiveProblem) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json(
      { message: "Receiving failed. Nothing was changed - please try again." },
      { status: 500 }
    );
  }
}
