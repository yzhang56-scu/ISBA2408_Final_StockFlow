import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const transactions = await prisma.inventoryTransaction.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      product: { select: { id: true, name: true, sku: true } },
      purchaseOrder: { select: { id: true, status: true } },
    },
  });
  return NextResponse.json(transactions);
}
