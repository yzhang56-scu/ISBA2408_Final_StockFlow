"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./page.module.css";

type Transaction = {
  id: number;
  createdAt: string;
  type: string;
  quantityDelta: number;
  note: string | null;
  product: { id: number; name: string; sku: string };
  purchaseOrder: { id: number; status: string } | null;
};

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function InventoryHistoryPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/inventory-transactions");
        if (res.ok && !cancelled) {
          setTransactions(await res.json());
        } else if (!cancelled) {
          setError("Could not load inventory history.");
        }
      } catch {
        if (!cancelled) setError("Network error while loading inventory history.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className={styles.page}>
      <h1>Inventory history</h1>
      <p className={styles.note}>
        View-only ledger: every stock movement is recorded automatically and cannot be edited or
        deleted. Records with a purchase order link show where the stock came from.
      </p>

      {error && <div className={styles.error}>{error}</div>}

      <section className={styles.card}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Date &amp; time</th>
              <th>Product</th>
              <th>SKU</th>
              <th>Movement</th>
              <th>Quantity change</th>
              <th>Purchase order</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((transaction) => (
              <tr key={transaction.id}>
                <td>{formatDateTime(transaction.createdAt)}</td>
                <td>{transaction.product.name}</td>
                <td>{transaction.product.sku}</td>
                <td>
                  <span
                    className={
                      transaction.type === "RECEIVE" ? styles.pillReceive : styles.pillAdjustment
                    }
                  >
                    {transaction.type}
                  </span>
                </td>
                <td className={transaction.quantityDelta >= 0 ? styles.positive : styles.negative}>
                  {transaction.quantityDelta > 0 ? "+" : ""}
                  {transaction.quantityDelta}
                </td>
                <td>
                  {transaction.purchaseOrder ? (
                    <Link
                      className={styles.orderLink}
                      href={`/purchase-orders?order=${transaction.purchaseOrder.id}`}
                    >
                      Order #{transaction.purchaseOrder.id} ({transaction.purchaseOrder.status})
                    </Link>
                  ) : (
                    <span className={styles.none}>-</span>
                  )}
                </td>
              </tr>
            ))}
            {transactions.length === 0 && (
              <tr>
                <td colSpan={6}>No inventory records yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}
