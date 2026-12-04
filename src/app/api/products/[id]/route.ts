import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { validateProductInput } from "@/lib/product-validation";

type RouteContext = { params: Promise<{ id: string }> };

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function notFound() {
  return NextResponse.json({ message: "Product not found." }, { status: 404 });
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) {
    return NextResponse.json({ message: "Invalid product id." }, { status: 400 });
  }
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      _count: { select: { purchaseOrderItems: true, inventoryTransactions: true } },
    },
  });
  if (!product) return notFound();
  return NextResponse.json(product);
}

export async function PUT(request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) {
    return NextResponse.json({ message: "Invalid product id." }, { status: 400 });
  }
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
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) return notFound();
  const clash = await prisma.product.findFirst({
    where: { sku: data.sku, id: { not: id } },
  });
  if (clash) {
    return NextResponse.json(
      { message: `SKU "${data.sku}" is already used by "${clash.name}". Pick a different SKU.` },
      { status: 409 }
    );
  }
  try {
    const product = await prisma.product.update({ where: { id }, data });
    return NextResponse.json(product);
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

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) {
    return NextResponse.json({ message: "Invalid product id." }, { status: 400 });
  }
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      _count: { select: { purchaseOrderItems: true, inventoryTransactions: true } },
    },
  });
  if (!product) return notFound();

  const { purchaseOrderItems, inventoryTransactions } = product._count;
  if (purchaseOrderItems > 0 || inventoryTransactions > 0) {
    const reasons: string[] = [];
    if (purchaseOrderItems > 0) reasons.push(`${purchaseOrderItems} purchase order line(s)`);
    if (inventoryTransactions > 0) reasons.push(`${inventoryTransactions} inventory record(s)`);
    return NextResponse.json(
      {
        message:
          `Cannot delete "${product.name}": it appears in ${reasons.join(" and ")}. ` +
          "Deleting it would leave purchase history and the stock ledger pointing at nothing, " +
          "so records would no longer be traceable. Products with any purchase or stock " +
          "history must be kept.",
      },
      { status: 409 }
    );
  }

  try {
    await prisma.product.delete({ where: { id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return NextResponse.json(
        { message: "Cannot delete this product: it is referenced by purchase or inventory records." },
        { status: 409 }
      );
    }
    throw error;
  }
  return NextResponse.json({ ok: true });
}
