import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PrismLocal — AI-Assisted LaTeX Studio",
  description: "Local Overleaf/Prism-style LaTeX IDE powered by Antigravity & local TeX",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="h-screen w-screen overflow-hidden antialiased selection:bg-blue-500/30">
        {children}
      </body>
    </html>
  );
}
