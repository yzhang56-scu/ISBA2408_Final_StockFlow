"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import styles from "./page.module.css";

type Supplier = {
  id: number;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  _count: { purchaseOrders: number };
};

type Banner = { kind: "success" | "error"; text: string } | null;

const emptyForm = { name: "", contactName: "", email: "", phone: "" };

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [banner, setBanner] = useState<Banner>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/suppliers");
      if (res.ok) {
        setSuppliers(await res.json());
      } else {
        setBanner({ kind: "error", text: "Could not load suppliers." });
      }
    } catch {
      setBanner({ kind: "error", text: "Network error while loading suppliers." });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/suppliers");
        if (cancelled) return;
        if (res.ok) {
          setSuppliers(await res.json());
        } else {
          setBanner({ kind: "error", text: "Could not load suppliers." });
        }
      } catch {
        if (!cancelled) setBanner({ kind: "error", text: "Network error while loading suppliers." });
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
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setBanner({ kind: "error", text: "Name is required." });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(editingId ? `/api/suppliers/${editingId}` : "/api/suppliers", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setBanner({
          kind: "success",
          text: editingId ? "Supplier updated." : "Supplier added.",
        });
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

  const startEdit = (supplier: Supplier) => {
    setEditingId(supplier.id);
    setForm({
      name: supplier.name,
      contactName: supplier.contactName ?? "",
      email: supplier.email ?? "",
      phone: supplier.phone ?? "",
    });
    setBanner(null);
  };

  const remove = async (supplier: Supplier) => {
    const confirmed = window.confirm(`Delete supplier "${supplier.name}"? This cannot be undone.`);
    if (!confirmed) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/suppliers/${supplier.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setBanner({ kind: "success", text: `Supplier "${supplier.name}" deleted.` });
        if (editingId === supplier.id) resetForm();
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
      <h1>Suppliers</h1>

      {banner && (
        <div className={banner.kind === "success" ? styles.success : styles.error} role="status">
          {banner.text}
        </div>
      )}

      <section className={styles.card}>
        <h2>{editingId ? `Edit supplier #${editingId}` : "Add supplier"}</h2>
        <form onSubmit={submit} className={styles.form}>
          <label>
            Name *
            <input value={form.name} onChange={setField("name")} maxLength={120} />
          </label>
          <label>
            Contact person
            <input value={form.contactName} onChange={setField("contactName")} maxLength={120} />
          </label>
          <label>
            Email
            <input value={form.email} onChange={setField("email")} maxLength={200} />
          </label>
          <label>
            Phone
            <input value={form.phone} onChange={setField("phone")} maxLength={40} />
          </label>
          <div className={styles.actions}>
            <button type="submit" disabled={busy}>
              {editingId ? "Save changes" : "Add supplier"}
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
        <h2>All suppliers ({suppliers.length})</h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Contact</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Purchase orders</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((supplier) => (
              <tr key={supplier.id}>
                <td>{supplier.name}</td>
                <td>{supplier.contactName ?? "-"}</td>
                <td>{supplier.email ?? "-"}</td>
                <td>{supplier.phone ?? "-"}</td>
                <td>{supplier._count.purchaseOrders}</td>
                <td className={styles.rowActions}>
                  <button onClick={() => startEdit(supplier)} disabled={busy}>
                    Edit
                  </button>
                  <button
                    onClick={() => remove(supplier)}
                    disabled={busy}
                    title={
                      supplier._count.purchaseOrders > 0
                        ? "Has purchase orders - deletion is blocked"
                        : undefined
                    }
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {suppliers.length === 0 && (
              <tr>
                <td colSpan={6}>No suppliers yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}
