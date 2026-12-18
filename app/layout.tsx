import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hallo Sobatku — Smart Assistant ASN & Pelayanan Publik",
  description:
    "Asisten cerdas berbasis dokumen resmi untuk mendukung pekerjaan ASN dan menyediakan informasi pelayanan publik secara akurat dan transparan.",
  icons: {
    icon: "/images/sobatku-avatar.jpg",
    apple: "/images/sobatku-avatar.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#f4f9ff] text-slate-900">
        {children}
      </body>
    </html>
  );
}
