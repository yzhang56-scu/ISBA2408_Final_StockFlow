"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./page.module.css";

type OpenOrder = { purchaseOrderId: number; supplierName: string; quantity: number };

type LowStockProduct = {
  id: number;
  name: string;
  sku: string;
  stockQty: number;
  reorderPoint: number;
  totalOnOrder: number;
  openOrders: OpenOrder[];
};

type DashboardData = { totalProducts: number; lowStock: LowStockProduct[] };

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/dashboard/low-stock");
        if (cancelled) return;
        if (res.ok) {
          setData(await res.json());
          setError(null);
        } else {
          setError("Could not load the dashboard.");
        }
      } catch {
        if (!cancelled) setError("Network error while loading the dashboard.");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className={styles.page}>
      <h1>Dashboard</h1>
      <p className={styles.subtitle}>
        Products at or below their reorder point, with orders already on the way so you do not
        order twice.
      </p>

      {error && <div className={styles.error}>{error}</div>}

      {loaded && data && (
        <>
          <p className={styles.summary}>
            {data.lowStock.length === 0
              ? `All ${data.totalProducts} products are healthy.`
              : `${data.lowStock.length} of ${data.totalProducts} products need reordering.`}
          </p>

          {data.lowStock.length === 0 ? (
            <section className={styles.allGood}>
              No low-stock products right now. Nothing to reorder.
            </section>
          ) : (
            <section className={styles.card}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU</th>
                    <th>Stock</th>
                    <th>Reorder point</th>
                    <th>Already on order (submitted)</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {data.lowStock.map((product) => (
                    <tr key={product.id}>
                      <td>{product.name}</td>
                      <td>{product.sku}</td>
                      <td className={styles.stockLow}>{product.stockQty}</td>
                      <td>{product.reorderPoint}</td>
                      <td>
                        {product.openOrders.length === 0 ? (
                          <span className={styles.none}>Nothing on order</span>
                        ) : (
                          <div>
                            <strong>{product.totalOnOrder} units on order</strong>
                            {product.openOrders.map((order) => (
                              <div className={styles.openLine} key={order.purchaseOrderId}>
                                <Link href={`/purchase-orders?order=${order.purchaseOrderId}`}>
                                  {order.supplierName} ×{order.quantity} (Order #
                                  {order.purchaseOrderId})
                                </Link>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td>
                        <Link
                          className={styles.reorderButton}
                          href={`/purchase-orders?reorder=${product.id}`}
                        >
                          Reorder
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </main>
  );
}
