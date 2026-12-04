import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { validateProductInput } from "@/lib/product-validation";

export async function GET() {
  const products = await prisma.product.findMany({
    orderBy: { name: "asc" },
    include: {
      _count: { select: { purchaseOrderItems: true, inventoryTransactions: true } },
    },
  });
  return NextResponse.json(products);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Request body must be valid JSON." }, { status: 400 });
  }
  const { errors, data } = validateProductInput(body);
  if (errors.length > 0 || data === null) {
    return NextResponse.json({ message: errors.join(" ") }, { status: 400 });
  }
  const existing = await prisma.product.findUnique({ where: { sku: data.sku } });
  if (existing) {
    return NextResponse.json(
      { message: `SKU "${data.sku}" is already used by "${existing.name}". Pick a different SKU.` },
      { status: 409 }
    );
  }
  try {
    const product = await prisma.product.create({ data: { ...data, stockQty: 0 } });
    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { message: `SKU "${data.sku}" is already used by another product. Pick a different SKU.` },
        { status: 409 }
      );
    }
    throw error;
  }
}
