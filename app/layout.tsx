import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tahoor RO Plant",
  description: "Water delivery management — customers, bottles, khata",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
