import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateSupplierInput } from "@/lib/supplier-validation";

export async function GET() {
  const suppliers = await prisma.supplier.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { purchaseOrders: true } } },
  });
  return NextResponse.json(suppliers);
}

export async function POST(request: Request) {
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
  const supplier = await prisma.supplier.create({ data });
  return NextResponse.json(supplier, { status: 201 });
}
