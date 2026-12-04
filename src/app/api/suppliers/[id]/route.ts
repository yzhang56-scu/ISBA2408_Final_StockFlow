import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { validateSupplierInput } from "@/lib/supplier-validation";

type RouteContext = { params: Promise<{ id: string }> };

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function notFound() {
  return NextResponse.json({ message: "Supplier not found." }, { status: 404 });
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) {
    return NextResponse.json({ message: "Invalid supplier id." }, { status: 400 });
  }
  const supplier = await prisma.supplier.findUnique({
    where: { id },
    include: { _count: { select: { purchaseOrders: true } } },
  });
  if (!supplier) return notFound();
  return NextResponse.json(supplier);
}

export async function PUT(request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) {
    return NextResponse.json({ message: "Invalid supplier id." }, { status: 400 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Request body must be valid JSON." }, { status: 400 });
  }
  const { errors, data } = validateSupplierInput(body);
  if (errors.length > 0) {
    return NextResponse.json({ message: errors.join(" ") }, { status: 400 });
  }
  const existing = await prisma.supplier.findUnique({ where: { id } });
  if (!existing) return notFound();
  const supplier = await prisma.supplier.update({ where: { id }, data });
  return NextResponse.json(supplier);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) {
    return NextResponse.json({ message: "Invalid supplier id." }, { status: 400 });
  }
  const supplier = await prisma.supplier.findUnique({
    where: { id },
    include: { _count: { select: { purchaseOrders: true } } },
  });
  if (!supplier) return notFound();

  if (supplier._count.purchaseOrders > 0) {
    return NextResponse.json(
      {
        message:
          `Cannot delete "${supplier.name}": it has ${supplier._count.purchaseOrders} purchase ` +
          "order(s) in the purchase history. Deleting the supplier would leave those orders " +
          "pointing at nothing, so history would no longer be traceable. The database blocks " +
          "this too as a safety net. Keep the record and simply stop creating new orders for it.",
      },
      { status: 409 }
    );
  }

  try {
    await prisma.supplier.delete({ where: { id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return NextResponse.json(
        { message: "Cannot delete this supplier: it is referenced by purchase records." },
        { status: 409 }
      );
    }
    throw error;
  }
  return NextResponse.json({ ok: true });
}
