import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { RegisterSW } from "@/components/RegisterSW";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Caronas Tocantins", template: "%s · Caronas Tocantins" },
  description: "Caronas intermunicipais com divisão de custos, verificação de motoristas e foco em segurança.",
  applicationName: "Caronas Tocantins",
  appleWebApp: { capable: true, title: "Caronas", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0b6e66" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1116" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${geist.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">
          Ir para o conteúdo
        </a>
        <main id="conteudo" className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
          {children}
        </main>
        <RegisterSW />
      </body>
    </html>
  );
}
