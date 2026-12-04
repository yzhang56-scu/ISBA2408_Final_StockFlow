"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import styles from "./page.module.css";

type Product = {
  id: number;
  name: string;
  sku: string;
  stockQty: number;
  reorderPoint: number;
  _count: { purchaseOrderItems: number; inventoryTransactions: number };
};

type Banner = { kind: "success" | "error"; text: string } | null;

const emptyForm = { name: "", sku: "", reorderPoint: "" };

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingStock, setEditingStock] = useState<number | null>(null);
  const [banner, setBanner] = useState<Banner>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/products");
      if (res.ok) {
        setProducts(await res.json());
      } else {
        setBanner({ kind: "error", text: "Could not load products." });
      }
    } catch {
      setBanner({ kind: "error", text: "Network error while loading products." });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/products");
        if (cancelled) return;
        if (res.ok) {
          setProducts(await res.json());
        } else {
          setBanner({ kind: "error", text: "Could not load products." });
        }
      } catch {
        if (!cancelled) setBanner({ kind: "error", text: "Network error while loading products." });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setField =
    (field: keyof typeof emptyForm) => (event: ChangeEvent<HTMLInputElement>) =>
      setForm((current) => ({ ...current, [field]: event.target.value }));

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setEditingStock(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setBanner({ kind: "error", text: "Name is required." });
      return;
    }
    if (!form.sku.trim()) {
      setBanner({ kind: "error", text: "SKU is required." });
      return;
    }
    if (!/^\d+$/.test(form.reorderPoint.trim())) {
      setBanner({ kind: "error", text: "Reorder point must be a whole number that is 0 or more." });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(editingId ? `/api/products/${editingId}` : "/api/products", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          sku: form.sku,
          reorderPoint: form.reorderPoint.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setBanner({ kind: "success", text: editingId ? "Product updated." : "Product added." });
        resetForm();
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

  const startEdit = (product: Product) => {
    setEditingId(product.id);
    setEditingStock(product.stockQty);
    setForm({ name: product.name, sku: product.sku, reorderPoint: String(product.reorderPoint) });
    setBanner(null);
  };

  const remove = async (product: Product) => {
    const confirmed = window.confirm(`Delete product "${product.name}"? This cannot be undone.`);
    if (!confirmed) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/products/${product.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setBanner({ kind: "success", text: `Product "${product.name}" deleted.` });
        if (editingId === product.id) resetForm();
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

  return (
    <main className={styles.page}>
      <h1>Products</h1>

      {banner && (
        <div className={banner.kind === "success" ? styles.success : styles.error} role="status">
          {banner.text}
        </div>
      )}

      <section className={styles.card}>
        <h2>{editingId ? `Edit product #${editingId}` : "Add product"}</h2>
        {editingId && editingStock !== null && (
          <p className={styles.stockNote}>
            Current stock: {editingStock} - stock is read-only here and changes only when
            purchases are received.
          </p>
        )}
        <form onSubmit={submit} className={styles.form}>
          <label>
            Name *
            <input value={form.name} onChange={setField("name")} maxLength={120} />
          </label>
          <label>
            SKU *
            <input value={form.sku} onChange={setField("sku")} maxLength={50} />
          </label>
          <label>
            Reorder point *
            <input
              value={form.reorderPoint}
              onChange={setField("reorderPoint")}
              inputMode="numeric"
            />
          </label>
          <div className={styles.actions}>
            <button type="submit" disabled={busy}>
              {editingId ? "Save changes" : "Add product"}
            </button>
            {editingId && (
              <button type="button" onClick={resetForm} disabled={busy}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className={styles.card}>
        <h2>All products ({products.length})</h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>SKU</th>
              <th>Current stock</th>
              <th>Reorder point</th>
              <th>PO lines</th>
              <th>Inventory records</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id}>
                <td>{product.name}</td>
                <td>{product.sku}</td>
                <td>
                  {product.stockQty}
                  {product.stockQty <= product.reorderPoint && (
                    <span className={styles.pillLow}>LOW</span>
                  )}
                </td>
                <td>{product.reorderPoint}</td>
                <td>{product._count.purchaseOrderItems}</td>
                <td>{product._count.inventoryTransactions}</td>
                <td className={styles.rowActions}>
                  <button onClick={() => startEdit(product)} disabled={busy}>
                    Edit
                  </button>
                  <button
                    onClick={() => remove(product)}
                    disabled={busy}
                    title={
                      product._count.purchaseOrderItems > 0 ||
                      product._count.inventoryTransactions > 0
                        ? "Has purchase or inventory records - deletion is blocked"
                        : undefined
                    }
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {products.length === 0 && (
              <tr>
                <td colSpan={7}>No products yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}
