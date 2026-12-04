"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import styles from "./page.module.css";

type SupplierOption = { id: number; name: string };
type ProductOption = { id: number; name: string; sku: string };

type OrderListItem = {
  id: number;
  status: string;
  orderDate: string;
  supplier: { id: number; name: string };
  itemCount: number;
  total: number;
};

type DetailItem = {
  id: number;
  quantity: number;
  unitCost: string | number;
  lineTotal: number;
  product: { id: number; name: string; sku: string };
};

type OrderDetail = {
  id: number;
  status: string;
  orderDate: string;
  expectedDate: string | null;
  receivedAt: string | null;
  notes: string | null;
  total: number;
  supplier: { id: number; name: string; contactName: string | null };
  items: DetailItem[];
};

type LineDraft = { productId: string; quantity: string; unitCost: string };

type Banner = { kind: "success" | "error"; text: string } | null;

const emptyLine: LineDraft = { productId: "", quantity: "", unitCost: "" };

const statusPill: Record<string, string> = {
  DRAFT: styles.pillDraft,
  SUBMITTED: styles.pillSubmitted,
  RECEIVED: styles.pillReceived,
  CANCELLED: styles.pillCancelled,
};

const money = (value: number) => `$${value.toFixed(2)}`;

export default function PurchaseOrdersPage() {
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([{ ...emptyLine }]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [banner, setBanner] = useState<Banner>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [ordersRes, suppliersRes, productsRes] = await Promise.all([
        fetch("/api/purchase-orders"),
        fetch("/api/suppliers"),
        fetch("/api/products"),
      ]);
      if (ordersRes.ok) setOrders(await ordersRes.json());
      else setBanner({ kind: "error", text: "Could not load purchase orders." });
      if (suppliersRes.ok) setSuppliers(await suppliersRes.json());
      if (productsRes.ok) setProducts(await productsRes.json());
    } catch {
      setBanner({ kind: "error", text: "Network error while loading data." });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [ordersData, suppliersData, productsData] = await Promise.all([
          fetch("/api/purchase-orders").then(async (res) => (res.ok ? await res.json() : null)),
          fetch("/api/suppliers").then(async (res) => (res.ok ? await res.json() : null)),
          fetch("/api/products").then(async (res) => (res.ok ? await res.json() : null)),
        ]);
        if (cancelled) return;
        if (ordersData === null) {
          setBanner({ kind: "error", text: "Could not load purchase orders." });
        } else {
          setOrders(ordersData);
        }
        if (suppliersData !== null) setSuppliers(suppliersData);
        if (productsData !== null) setProducts(productsData);

        const params = new URLSearchParams(window.location.search);
        const orderParam = params.get("order");
        if (orderParam && /^\d+$/.test(orderParam)) {
          const detailRes = await fetch(`/api/purchase-orders/${Number(orderParam)}`);
          if (!cancelled && detailRes.ok) {
            setDetail(await detailRes.json());
          }
        }
        const reorderParam = params.get("reorder");
        if (reorderParam && /^\d+$/.test(reorderParam) && Array.isArray(productsData)) {
          const product = productsData.find(
            (item: ProductOption) => item.id === Number(reorderParam)
          );
          if (product) {
            setLines([{ productId: String(product.id), quantity: "", unitCost: "" }]);
            setEditingId(null);
            setBanner({
              kind: "success",
              text: `${product.name} (${product.sku}) is ready below - choose a supplier, enter quantity and unit cost, then save the draft.`,
            });
          } else {
            setBanner({ kind: "error", text: "That product no longer exists." });
          }
          window.history.replaceState(null, "", "/purchase-orders");
        }
      } catch {
        if (!cancelled) setBanner({ kind: "error", text: "Network error while loading data." });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const resetForm = () => {
    setSupplierId("");
    setNotes("");
    setLines([{ ...emptyLine }]);
    setEditingId(null);
  };

  const updateLine = (index: number, field: keyof LineDraft) =>
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setLines((current) =>
        current.map((line, i) => (i === index ? { ...line, [field]: event.target.value } : line))
      );

  const addLine = () => setLines((current) => [...current, { ...emptyLine }]);

  const removeLine = (index: number) =>
    setLines((current) => current.filter((_, i) => i !== index));

  const startEdit = async (orderId: number) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/purchase-orders/${orderId}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setBanner({ kind: "error", text: data?.message ?? "Could not load the order." });
        return;
      }
      setEditingId(data.id);
      setSupplierId(String(data.supplier.id));
      setNotes(data.notes ?? "");
      setLines(
        data.items.map((item: DetailItem) => ({
          productId: String(item.product.id),
          quantity: String(item.quantity),
          unitCost: String(item.unitCost),
        }))
      );
      setDetail(null);
      setBanner(null);
    } catch {
      setBanner({ kind: "error", text: "Network error - please try again." });
    } finally {
      setBusy(false);
    }
  };

  const showDetail = async (orderId: number) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/purchase-orders/${orderId}`);
      const data = await res.json().catch(() => null);
      if (res.ok) setDetail(data);
      else setBanner({ kind: "error", text: data?.message ?? "Could not load the order." });
    } catch {
      setBanner({ kind: "error", text: "Network error - please try again." });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (order: OrderListItem) => {
    const confirmed = window.confirm(`Delete draft order #${order.id}? This cannot be undone.`);
    if (!confirmed) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/purchase-orders/${order.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setBanner({ kind: "success", text: `Draft order #${order.id} deleted.` });
        if (editingId === order.id) resetForm();
        if (detail?.id === order.id) setDetail(null);
        await load();
      } else {
        setBanner({ kind: "error", text: data?.message ?? `Delete failed (${res.status}).` });
      }
    } catch {
      setBanner({ kind: "error", text: "Network error - please try again." });
    } finally {
      setBusy(false);
    }
  };

  const submitOrder = async (order: OrderListItem) => {
    const confirmed = window.confirm(
      `Submit order #${order.id} to ${order.supplier.name}? After submitting it can no longer be edited or deleted.`
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/purchase-orders/${order.id}/submit`, { method: "POST" });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setBanner({
          kind: "success",
          text: `Order #${order.id} submitted to ${order.supplier.name}. Stock will update when it is received.`,
        });
        if (editingId === order.id) resetForm();
        if (detail?.id === order.id) setDetail(null);
        await load();
      } else {
        setBanner({ kind: "error", text: data?.message ?? `Submit failed (${res.status}).` });
      }
    } catch {
      setBanner({ kind: "error", text: "Network error - please try again." });
    } finally {
      setBusy(false);
    }
  };

  const receiveOrder = async (order: OrderListItem) => {
    const confirmed = window.confirm(
      `Receive order #${order.id} from ${order.supplier.name}? All items will be added to stock. This cannot be undone.`
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/purchase-orders/${order.id}/receive`, { method: "POST" });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setBanner({
          kind: "success",
          text: `Order #${order.id} received. Stock updated and inventory records saved.`,
        });
        if (detail?.id === order.id) setDetail(null);
        await load();
      } else {
        setBanner({ kind: "error", text: data?.message ?? `Receive failed (${res.status}).` });
      }
    } catch {
      setBanner({ kind: "error", text: "Network error - please try again." });
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supplierId) {
      setBanner({ kind: "error", text: "Choose a supplier." });
      return;
    }
    const seenProducts = new Set<string>();
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      const label = `Line ${index + 1}`;
      if (!line.productId) {
        setBanner({ kind: "error", text: `${label}: choose a product.` });
        return;
      }
      if (seenProducts.has(line.productId)) {
        setBanner({ kind: "error", text: "Each product can appear only once per order." });
        return;
      }
      seenProducts.add(line.productId);
      if (!Number.isInteger(Number(line.quantity)) || Number(line.quantity) <= 0) {
        setBanner({ kind: "error", text: `${label}: quantity must be a positive whole number.` });
        return;
      }
      if (line.unitCost.trim() === "" || Number(line.unitCost) < 0 || !Number.isFinite(Number(line.unitCost))) {
        setBanner({ kind: "error", text: `${label}: unit cost must be 0 or more.` });
        return;
      }
    }
    setBusy(true);
    try {
      const res = await fetch(
        editingId ? `/api/purchase-orders/${editingId}` : "/api/purchase-orders",
        {
          method: editingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            supplierId: Number(supplierId),
            notes,
            items: lines.map((line) => ({
              productId: Number(line.productId),
              quantity: Number(line.quantity),
              unitCost: Number(line.unitCost),
            })),
          }),
        }
      );
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setBanner({
          kind: "success",
          text: editingId ? `Draft order #${editingId} updated.` : `Draft order #${data.id} saved.`,
        });
        resetForm();
        if (detail) setDetail(null);
        await load();
      } else {
        setBanner({ kind: "error", text: data?.message ?? `Request failed (${res.status}).` });
      }
    } catch {
      setBanner({ kind: "error", text: "Network error - please try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className={styles.page}>
      <h1>Purchase orders</h1>

      {banner && (
        <div className={banner.kind === "success" ? styles.success : styles.error} role="status">
          {banner.text}
        </div>
      )}

      <section className={styles.card}>
        <h2>{editingId ? `Edit draft order #${editingId}` : "New draft order"}</h2>
        <form onSubmit={submit}>
          <div className={styles.topRow}>
            <label>
              Supplier *
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Choose a supplier...</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Notes
              <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={255} />
            </label>
          </div>

          <h3>Products</h3>
          {lines.map((line, index) => (
            <div className={styles.lineRow} key={index}>
              <select
                value={line.productId}
                onChange={updateLine(index, "productId")}
                aria-label={`Line ${index + 1} product`}
              >
                <option value="">Choose a product...</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} ({product.sku})
                  </option>
                ))}
              </select>
              <input
                value={line.quantity}
                onChange={updateLine(index, "quantity")}
                placeholder="Quantity"
                inputMode="numeric"
                aria-label={`Line ${index + 1} quantity`}
              />
              <input
                value={line.unitCost}
                onChange={updateLine(index, "unitCost")}
                placeholder="Unit cost"
                inputMode="decimal"
                aria-label={`Line ${index + 1} unit cost`}
              />
              <button
                type="button"
                onClick={() => removeLine(index)}
                disabled={busy || lines.length === 1}
              >
                Remove
              </button>
            </div>
          ))}
          <button type="button" onClick={addLine} disabled={busy} className={styles.addLine}>
            Add product line
          </button>

          <div className={styles.actions}>
            <button type="submit" disabled={busy}>
              {editingId ? "Save changes" : "Save draft"}
            </button>
            {editingId && (
              <button type="button" onClick={resetForm} disabled={busy}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      {detail && (
        <section className={styles.card}>
          <div className={styles.detailHeader}>
            <h2>
              Order #{detail.id} <span className={statusPill[detail.status]}>{detail.status}</span>
            </h2>
            <button type="button" onClick={() => setDetail(null)} disabled={busy}>
              Close
            </button>
          </div>
          <p className={styles.detailMeta}>
            Supplier: <strong>{detail.supplier.name}</strong>
            {detail.supplier.contactName ? ` (${detail.supplier.contactName})` : ""} · Ordered:{" "}
            {new Date(detail.orderDate).toLocaleDateString()}
            {detail.expectedDate
              ? ` · Expected: ${new Date(detail.expectedDate).toLocaleDateString()}`
              : ""}
            {detail.receivedAt
              ? ` · Received: ${new Date(detail.receivedAt).toLocaleDateString()}`
              : ""}
          </p>
          {detail.notes && <p className={styles.detailMeta}>Notes: {detail.notes}</p>}
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU</th>
                <th>Quantity</th>
                <th>Unit cost</th>
                <th>Line total</th>
              </tr>
            </thead>
            <tbody>
              {detail.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.product.name}</td>
                  <td>{item.product.sku}</td>
                  <td>{item.quantity}</td>
                  <td>{money(Number(item.unitCost))}</td>
                  <td>{money(item.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={styles.orderTotal}>Order total: {money(detail.total)}</p>
        </section>
      )}

      <section className={styles.card}>
        <h2>All orders ({orders.length})</h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Order #</th>
              <th>Supplier</th>
              <th>Status</th>
              <th>Lines</th>
              <th>Total</th>
              <th>Order date</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <td>{order.id}</td>
                <td>{order.supplier.name}</td>
                <td>
                  <span className={statusPill[order.status]}>{order.status}</span>
                </td>
                <td>{order.itemCount}</td>
                <td>{money(order.total)}</td>
                <td>{new Date(order.orderDate).toLocaleDateString()}</td>
                <td className={styles.rowActions}>
                  <button onClick={() => showDetail(order.id)} disabled={busy}>
                    View
                  </button>
                  {order.status === "DRAFT" && (
                    <>
                      <button
                        className={styles.primary}
                        onClick={() => submitOrder(order)}
                        disabled={busy}
                      >
                        Submit
                      </button>
                      <button onClick={() => startEdit(order.id)} disabled={busy}>
                        Edit
                      </button>
                      <button onClick={() => remove(order)} disabled={busy}>
                        Delete
                      </button>
                    </>
                  )}
                  {order.status === "SUBMITTED" && (
                    <button
                      className={styles.receive}
                      onClick={() => receiveOrder(order)}
                      disabled={busy}
                    >
                      Receive
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr>
                <td colSpan={7}>No purchase orders yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}
