import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import "./globals.css";
import { RegisterSW } from "@/components/RegisterSW";
import { BellLink } from "@/components/BellLink";

const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"], weight: ["400", "600", "700", "800", "900"] });

const site = process.env.NEXT_PUBLIC_SITE_URL ?? process.env.URL ?? "http://localhost:3000"; // URL: endereço do site no Netlify

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "carona+ · Na mesma direção", template: "%s · carona+" },
  description: "Caronas intermunicipais com divisão de custos, verificação de motoristas e foco em segurança.",
  applicationName: "carona+",
  appleWebApp: { capable: true, title: "carona+", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fff9f4" },
    { media: "(prefers-color-scheme: dark)", color: "#17151f" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${nunito.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">
          Ir para o conteúdo
        </a>
        <header className="mx-auto flex w-full max-w-xl flex-wrap items-center justify-between gap-x-3 px-4 pt-4">
          <Link href="/" aria-label="carona+ — página inicial"><Logo size={34} /></Link>
          <nav aria-label="Principal" className="ml-auto flex gap-4 text-sm font-bold">
            <Link href="/caronas" className="py-3 hover:underline">Caronas</Link>
            <BellLink />
            <Link href="/conta" className="py-3 hover:underline">Minha conta</Link>
          </nav>
        </header>
        <main id="conteudo" className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
          {children}
        </main>
        <RegisterSW />
      </body>
    </html>
  );
}
