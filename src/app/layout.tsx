import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "StockFlow",
  description: "Inventory and purchasing for a small retail store",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <header className="site-header">
          <Link href="/" className="site-brand">
            StockFlow
          </Link>
          <nav className="site-nav">
            <Link href="/">Home</Link>
            <Link href="/products">Products</Link>
            <Link href="/suppliers">Suppliers</Link>
            <Link href="/purchase-orders">Purchase orders</Link>
            <Link href="/inventory-history">Inventory history</Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
