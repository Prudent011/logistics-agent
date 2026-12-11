import type { Metadata } from "next";
import "./globals.css";
import Gate from "@/components/Gate";

export const metadata: Metadata = {
  title: "Logistics Agent",
  description: "Shipping document checker, built by Prudential Studio",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Gate>{children}</Gate>
      </body>
    </html>
  );
}